// QPay merchant V2 (developer.qpay.mn, Merchant V2). Checked against merchant-sandbox.qpay.mn:
// /auth/token, /invoice, /payment/check. `npm run qpay:check` repeats that check with your own .env.
// Every unexpected shape fails closed: an order is only paid after /payment/check reports PAID rows.
import { db, transaction } from '@/lib/db'
import { env } from '@/lib/env'
import { AppError, notFound } from '@/lib/errors'
import { decrypt, randomToken } from '@/lib/crypto'
import { notifyStore } from '@/modules/notifications/service'
import { recordPayment } from './service'

export type QPayCreds = { username: string; password: string; invoiceCode: string; baseUrl: string }
/** What the admin panel stores, encrypted, in PaymentProvider.secret. */
export type QPaySaved = { username: string; password: string; invoiceCode: string; sandbox?: boolean }

export const QPAY_URL = { production: 'https://merchant.qpay.mn/v2', sandbox: 'https://merchant-sandbox.qpay.mn/v2' }

export async function savedQPay(storeId: string): Promise<QPaySaved | null> {
  const p = await db.paymentProvider.findUnique({ where: { storeId_key: { storeId, key: 'QPAY' } } })
  return p?.secret ? (JSON.parse(decrypt(p.secret)) as QPaySaved) : null
}

export const credsOf = (s: QPaySaved): QPayCreds =>
  ({ username: s.username, password: s.password, invoiceCode: s.invoiceCode, baseUrl: s.sandbox ? QPAY_URL.sandbox : QPAY_URL.production })

/** Store's own credentials from the admin panel; the .env credentials apply to the default store only. */
export async function qpayCreds(storeId: string, ignoreEnabled = false): Promise<QPayCreds | null> {
  const [p, store] = await Promise.all([
    db.paymentProvider.findUnique({ where: { storeId_key: { storeId, key: 'QPAY' } } }),
    db.store.findUniqueOrThrow({ where: { id: storeId } }),
  ])
  if (!p || (!p.enabled && !ignoreEnabled)) return null
  const fallback = env.qpay()
  if (p.secret) return credsOf(JSON.parse(decrypt(p.secret)) as QPaySaved)
  if (store.slug === env.defaultStore && fallback.enabled && fallback.username && fallback.invoiceCode) return fallback
  return null
}

// Tokens live in memory only (QPay's advice); keyed by endpoint and merchant so sandbox and live never mix.
const tokens = new Map<string, { value: string; until: number }>()

async function token(c: QPayCreds) {
  const key = `${c.baseUrl}|${c.username}`
  const t = tokens.get(key)
  if (t && t.until > Date.now()) return t.value
  const res = await fetch(`${c.baseUrl}/auth/token`, {
    method: 'POST', signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Basic ${Buffer.from(`${c.username}:${c.password}`).toString('base64')}` },
  })
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; message?: string }
  if (!res.ok || !json.access_token) throw new AppError(`QPay нэвтрэлт амжилтгүй (${json.message ?? res.status}). Тохиргоогоо шалгана уу.`, 502)
  // expires_in is a Unix timestamp in seconds, not a duration; renew a minute early
  const until = json.expires_in && json.expires_in > 1e9 ? json.expires_in * 1000 - 60_000 : Date.now() + 10 * 60_000
  tokens.set(key, { value: json.access_token, until: Math.min(until, Date.now() + 23 * 3600_000) })
  return json.access_token
}

/** One request; on 401/403 the cached token is dropped and the request is sent once more, as QPay asks. */
export async function call<T>(c: QPayCreds, path: string, body?: unknown, method = 'POST', retried = false): Promise<T> {
  const res = await fetch(`${c.baseUrl}${path}`, {
    method, signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${await token(c)}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if ((res.status === 401 || res.status === 403) && !retried) {
    tokens.delete(`${c.baseUrl}|${c.username}`)
    return call(c, path, body, method, true)
  }
  const json = (await res.json().catch(() => ({}))) as T & { message?: string }
  if (!res.ok) throw new AppError(`QPay алдаа буцаалаа (${res.status}${json.message ? ` ${json.message}` : ''}).`, 502)
  return json
}

/** Invoice fields must not carry special characters. */
const plain = (v: string) => v.replace(/[^A-Za-z0-9 ]/g, '')

export async function createInvoice(storeId: string, orderId: string) {
  const o = await db.order.findFirst({ where: { id: orderId, storeId } })
  if (!o) throw notFound('Захиалга')
  const due = o.total - o.paid
  if (due <= 0 || ['CANCELLED', 'RETURNED'].includes(o.status)) throw new AppError('Төлөх дүн алга.')
  if (o.payDeadline && o.payDeadline < new Date()) throw new AppError('Төлбөр төлөх хугацаа дууссан байна.')
  const open = await db.providerInvoice.findFirst({ where: { orderId, status: 'OPEN', amount: due, expiresAt: { gt: new Date() } } })
  if (open) return open
  const c = await qpayCreds(storeId)
  if (!c) throw new AppError('QPay тохируулаагүй байна.')
  const callback = randomToken(24)
  const r = await call<{ invoice_id?: string; qr_image?: string; qPay_shortUrl?: string; urls?: { name: string; link: string }[] }>(c, '/invoice', {
    invoice_code: c.invoiceCode, sender_invoice_no: plain(`${o.number}${callback.slice(0, 6)}`).slice(0, 45), invoice_receiver_code: o.phone,
    invoice_description: plain(`Order ${o.number}`).slice(0, 255), amount: due, callback_url: `${env.appUrl}/api/v1/payments/qpay/callback/${callback}`,
  })
  if (!r.invoice_id) throw new AppError('QPay нэхэмжлэх үүсгэж чадсангүй.', 502)
  return db.providerInvoice.create({
    data: {
      storeId, orderId, provider: 'QPAY', externalId: r.invoice_id, amount: due, callback,
      qrImage: r.qr_image,
      links: JSON.stringify([...(r.qPay_shortUrl ? [{ name: 'qPay', link: r.qPay_shortUrl }] : []), ...(r.urls ?? []).map((u) => ({ name: u.name, link: u.link }))]),
      // the invoice lives exactly as long as the order waits for it
      expiresAt: o.payDeadline ?? new Date(Date.now() + 3600_000),
    },
  })
}

type Check = { rows?: { payment_id: string; payment_status: string; payment_amount: string | number; payment_currency?: string }[] }

/** Asks QPay itself what was paid. Used by the callback, the "check" button and reconciliation. */
export async function checkInvoice(invoiceId: string) {
  const inv = await db.providerInvoice.findUnique({ where: { id: invoiceId } })
  if (!inv || inv.status === 'PAID') return inv?.status === 'PAID'
  const c = await qpayCreds(inv.storeId)
  if (!c) return false
  try {
    const r = await call<Check>(c, '/payment/check', { object_type: 'INVOICE', object_id: inv.externalId, offset: { page_number: 1, page_limit: 100 } })
    const paid = (r.rows ?? []).filter((x) => x.payment_status === 'PAID' && (x.payment_currency ?? 'MNT') === 'MNT')
    let settled = 0
    let late: string[] = []
    await transaction(async (tx) => {
      settled = 0
      late = []
      const actor = { name: 'QPay' }
      for (const row of paid) {
        const amount = Math.floor(Number(row.payment_amount))
        if (!row.payment_id || !(amount > 0)) continue
        const order = await tx.order.findFirstOrThrow({ where: { id: inv.orderId, storeId: inv.storeId } })
        const key = `qpay:${row.payment_id}`
        const seen = await tx.payment.findUnique({ where: { storeId_idempotencyKey: { storeId: inv.storeId, idempotencyKey: key } } })
        settled += amount
        if (seen) continue
        const apply = Math.min(amount, order.total - order.paid)
        if (['CANCELLED', 'RETURNED'].includes(order.status)) {
          // money that arrived after the order was closed: kept on record once, for staff to refund
          await tx.payment.create({ data: { storeId: inv.storeId, orderId: order.id, method: 'QPAY', amount, status: 'REJECTED', reference: row.payment_id, idempotencyKey: key, note: 'Цуцлагдсан захиалгад төлбөр орсон, буцаан олгоно уу.' } })
          late.push(order.number)
        } else if (apply > 0) {
          await recordPayment(inv.storeId, inv.orderId, actor, { type: 'PAYMENT', method: 'QPAY', amount: apply, reference: row.payment_id, idempotencyKey: key }, tx)
        }
      }
      if (settled >= inv.amount) await tx.providerInvoice.update({ where: { id: inv.id }, data: { status: 'PAID', lastError: null } })
    })
    for (const number of late) await notifyStore(inv.storeId, 'payment.late', `${number}: цуцлагдсан захиалгад QPay төлбөр орлоо`, `/admin/orders/${inv.orderId}`)
    return settled >= inv.amount
  } catch (e) {
    await db.providerInvoice.update({ where: { id: inv.id }, data: { lastError: (e as Error).message.slice(0, 500) } })
    throw e
  }
}

/** Closes an unpaid invoice at QPay (best effort) so it can no longer be paid. */
export async function cancelInvoice(invoiceId: string) {
  const inv = await db.providerInvoice.findUnique({ where: { id: invoiceId } })
  if (!inv || inv.status !== 'OPEN') return
  const c = await qpayCreds(inv.storeId, true)
  if (c) await call(c, `/invoice/${inv.externalId}`, undefined, 'DELETE').catch(() => {})
  await db.providerInvoice.update({ where: { id: inv.id }, data: { status: 'EXPIRED' } })
}

/**
 * Connection check from the admin panel or `npm run qpay:check`: token, a 10₮ invoice, payment/check, then the
 * invoice is cancelled. Nothing is paid.
 */
export async function testConnection(c: QPayCreds) {
  const no = `CHECK${Date.now()}`
  const inv = await call<{ invoice_id?: string; urls?: unknown[] }>(c, '/invoice', {
    invoice_code: c.invoiceCode, sender_invoice_no: no, invoice_receiver_code: 'check', invoice_description: `Connection check ${no}`, amount: 10,
  })
  if (!inv.invoice_id) throw new AppError('QPay нэхэмжлэх үүсгэсэнгүй.', 502)
  await call(c, '/payment/check', { object_type: 'INVOICE', object_id: inv.invoice_id, offset: { page_number: 1, page_limit: 100 } })
  const cancelled = await call(c, `/invoice/${inv.invoice_id}`, undefined, 'DELETE').then(() => true, () => false)
  return { banks: inv.urls?.length ?? 0, cancelled, sandbox: c.baseUrl.includes('sandbox') }
}

export async function reconcile() {
  const open = await db.providerInvoice.findMany({ where: { status: 'OPEN', createdAt: { gt: new Date(Date.now() - 3 * 86400_000) } }, take: 50 })
  for (const i of open) {
    const paid = await checkInvoice(i.id).catch(() => false)
    if (!paid && i.expiresAt < new Date(Date.now() - 86400_000)) await db.providerInvoice.update({ where: { id: i.id }, data: { status: 'EXPIRED' } })
  }
}
