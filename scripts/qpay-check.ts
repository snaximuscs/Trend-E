// QPay readiness check with the credentials in .env: token, a 10₮ test invoice, payment/check, then the
// invoice is cancelled. Nothing is paid. Prints statuses only, never the credentials or tokens.
//   npm run qpay:check            (uses QPAY_BASE_URL; set it to the sandbox first to try safely)
import { env } from '../src/lib/env'
import { call } from '../src/modules/payments/qpay'

async function main() {
  const q = env.qpay()
  const sandbox = q.baseUrl.includes('sandbox')
  console.log(`QPay: ${q.baseUrl} (${sandbox ? 'sandbox' : 'PRODUCTION'}), enabled=${q.enabled}`)
  if (!q.username || !q.password || !q.invoiceCode) throw new Error('Set QPAY_USERNAME, QPAY_PASSWORD and QPAY_INVOICE_CODE in .env')
  const c = { baseUrl: q.baseUrl, username: q.username, password: q.password, invoiceCode: q.invoiceCode }
  const no = `CHECK${Date.now()}`
  const inv = await call<{ invoice_id?: string; urls?: unknown[]; qPay_shortUrl?: string }>(c, '/invoice', {
    invoice_code: c.invoiceCode, sender_invoice_no: no, invoice_receiver_code: 'check', invoice_description: `Trend Shop check ${no}`, amount: 10,
  })
  if (!inv.invoice_id) throw new Error('No invoice_id in the response')
  console.log(`✓ token and invoice OK (${inv.urls?.length ?? 0} bank links${inv.qPay_shortUrl ? ', short URL' : ''})`)
  const chk = await call<{ count?: number; rows?: unknown[] }>(c, '/payment/check', { object_type: 'INVOICE', object_id: inv.invoice_id, offset: { page_number: 1, page_limit: 100 } })
  console.log(`✓ payment/check OK (rows: ${chk.rows?.length ?? 0}, expected 0)`)
  await call(c, `/invoice/${inv.invoice_id}`, undefined, 'DELETE').then(() => console.log('✓ test invoice cancelled'), (e: Error) => console.log(`! cancel: ${e.message}`))
  console.log(`Callback URL QPay will call: ${env.appUrl}/api/v1/payments/qpay/callback/<token>`)
  if (!env.appUrl.startsWith('https://')) console.log('! APP_URL is not https: QPay cannot reach the callback; payments are then confirmed by the "check" button and the reconcile job only.')
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1) })
