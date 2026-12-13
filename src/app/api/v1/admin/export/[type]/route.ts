import type { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { dateTime, parseLocalDate } from '@/lib/format'
import { currentUser, getCookie, myStores, STORE_COOKIE } from '@/lib/web'
import { env } from '@/lib/env'
import type { Permission } from '@/lib/permissions'
import { fulfillmentMethod, fulfillmentStatus, orderSource, orderStatus, paymentMethod, paymentRowStatus, paymentStatus } from '@/locales/mn'
import { rangeFor, report } from '@/modules/analytics/service'
import { audit } from '@/modules/audit'
import { orderWhere } from '@/modules/orders/filter'
import { productRows, toSheet } from '@/modules/products/sheet'

export const dynamic = 'force-dynamic'

const NEED: Record<string, Permission> = { orders: 'orders.export', products: 'products.export', customers: 'customers.export', payments: 'payments.export', report: 'reports.export' }

export async function GET(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params
  if (!Object.hasOwn(NEED, type)) return new Response(null, { status: 404 })
  const user = await currentUser()
  if (!user) return new Response(null, { status: 401 })
  const members = await myStores(user.id)
  const slug = await getCookie(STORE_COOKIE)
  const m = members.find((x) => x.store.slug === slug) ?? members.find((x) => x.store.slug === env.defaultStore) ?? members[0]
  if (!m || m.store.status === 'SUSPENDED' || !m.role.perms.some((p) => p.permissionKey === NEED[type])) return new Response(null, { status: 403 })
  const storeId = m.storeId
  const q = Object.fromEntries(req.nextUrl.searchParams)
  const format = q.format === 'csv' ? 'csv' : 'xlsx'
  let rows: Record<string, unknown>[]

  if (type === 'orders') {
    const orders = await db.order.findMany({ where: orderWhere(storeId, q), include: { items: true }, orderBy: { createdAt: 'desc' }, take: 10_000 })
    rows = orders.map((o) => ({
      'Дугаар': o.number, 'Огноо': dateTime(o.createdAt), 'Овог': o.lastName, 'Нэр': o.firstName, 'Утас': o.phone,
      'Бараа': o.items.map((i) => `${i.name} ${i.variant ?? ''} x${i.quantity}`).join('; '), 'Нийт': o.total, 'Төлсөн': o.paid, 'Буцаасан': o.refunded,
      'Төлбөрийн төлөв': paymentStatus[o.paymentStatus], 'Төлбөрийн хэлбэр': paymentMethod[o.paymentMethod], 'Хүлээн авах': fulfillmentMethod[o.fulfillmentMethod],
      'Захиалгын төлөв': orderStatus[o.status], 'Хүргэлтийн төлөв': fulfillmentStatus[o.fulfillmentStatus], 'Эх сурвалж': orderSource[o.source],
      'Хаяг': [o.city, o.district, o.khoroo, o.street, o.door, o.address].filter(Boolean).join(', '),
    }))
  } else if (type === 'products') rows = await productRows(storeId)
  else if (type === 'customers') {
    const list = await db.customer.findMany({ where: { storeId }, include: { orders: { select: { total: true, status: true } } }, take: 20_000 })
    rows = list.map((c) => ({
      'Овог': c.lastName, 'Нэр': c.firstName, 'Утас': c.phone, 'И-мэйл': c.email ?? '', 'Бүртгэсэн': dateTime(c.createdAt), 'Захиалга': c.orders.length,
      'Нийт дүн': c.orders.filter((o) => !['CANCELLED', 'RETURNED'].includes(o.status)).reduce((a, o) => a + o.total, 0), 'Шошго': c.tags ?? '',
    }))
  } else if (type === 'payments') {
    const list = await db.payment.findMany({ where: { storeId }, include: { order: { select: { number: true } } }, orderBy: { createdAt: 'desc' }, take: 20_000 })
    rows = list.map((p) => ({ 'Огноо': dateTime(p.createdAt), 'Захиалга': p.order.number, 'Төрөл': p.type === 'REFUND' ? 'Буцаалт' : 'Орлого', 'Хэлбэр': paymentMethod[p.method] ?? p.method, 'Дүн': p.amount, 'Төлөв': paymentRowStatus[p.status], 'Тайлбар': p.note ?? '' }))
  } else {
    const r = rangeFor(q.range || '30d', parseLocalDate(q.from), parseLocalDate(q.to, true))
    const d = await report(storeId, r.from, r.to)
    rows = [
      ['Захиалгын дүн', d.orderValue], ['Цуглуулсан төлбөр', d.collected], ['Үлдэгдэл', d.outstanding], ['Буцаалт', d.refunds], ['Цэвэр борлуулалт', d.netSales],
      ['Захиалгын тоо', d.orderCount], ['Шинэ харилцагч', d.customerCount], ...d.daily.map((x) => [`Борлуулалт ${x.name}`, x.value]),
      ...d.topProducts.map((x) => [`Бараа: ${x.name}`, x.value]),
    ].map(([name, value]) => ({ 'Үзүүлэлт': name, 'Утга': value }))
  }

  await audit({ userId: user.id, name: user.name, ip: req.headers.get('x-real-ip') ?? 'local' }, { storeId, action: `export.${type}`, entity: 'Export', detail: { rows: rows.length, format } })
  const body = await toSheet(rows, format)
  return new Response(new Uint8Array(body), {
    headers: {
      'content-type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.${format}"`,
      'cache-control': 'no-store',
    },
  })
}
