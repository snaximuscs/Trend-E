import { db } from '@/lib/db'
import { dayStart, monthStart } from '@/lib/format'

const DEAD = ['CANCELLED']

export function rangeFor(key: string, from?: Date, to?: Date) {
  const today = dayStart()
  const day = 86400_000
  const now = new Date()
  switch (key) {
    case 'today': return { from: today, to: now }
    case 'yesterday': return { from: new Date(today.getTime() - day), to: new Date(today.getTime() - 1) }
    case '7d': return { from: new Date(today.getTime() - 6 * day), to: now }
    case 'month': return { from: monthStart(), to: now }
    case 'prev': return { from: monthStart(new Date(monthStart().getTime() - day)), to: new Date(monthStart().getTime() - 1) }
    case 'year': return { from: new Date(Date.UTC(new Date(now.getTime() + 8 * 3600_000).getUTCFullYear(), 0, 1) - 8 * 3600_000), to: now }
    case 'custom': if (from && to) return { from, to }
  }
  return { from: new Date(today.getTime() - 29 * day), to: now }
}

/** All figures come from stored orders and the payment ledger. */
export async function report(storeId: string, from: Date, to: Date) {
  const [orders, payments, customers] = await Promise.all([
    // ponytail-style ceiling: aggregated in memory; move to SQL GROUP BY beyond ~50k orders per range
    db.order.findMany({ where: { storeId, createdAt: { gte: from, lte: to } }, include: { items: true }, take: 50_000 }),
    db.payment.findMany({ where: { storeId, status: 'CONFIRMED', confirmedAt: { gte: from, lte: to } }, take: 50_000 }),
    db.customer.findMany({ where: { storeId, createdAt: { gte: from, lte: to } }, select: { createdAt: true } }),
  ])
  const live = orders.filter((o) => !DEAD.includes(o.status))
  const kept = live.filter((o) => o.status !== 'RETURNED')
  const sum = <T>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0)
  const day = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10)
  const group = <T>(a: T[], key: (x: T) => string, value: (x: T) => number) => {
    const m = new Map<string, number>()
    for (const x of a) m.set(key(x), (m.get(key(x)) ?? 0) + value(x))
    return [...m].map(([name, v]) => ({ name, value: v }))
  }
  const items = kept.flatMap((o) => o.items)
  // gross profit is only meaningful for lines whose purchase cost is known
  const costed = items.filter((i) => i.unitCost !== null)
  const products = await db.product.findMany({ where: { storeId, id: { in: items.map((i) => i.productId) } }, select: { id: true, categoryId: true } })
  const cats = await db.category.findMany({ where: { storeId } })
  const catName = (pid: string) => cats.find((c) => c.id === products.find((p) => p.id === pid)?.categoryId)?.name ?? 'Ангилалгүй'
  const staff = await db.user.findMany({ where: { id: { in: live.flatMap((o) => (o.assigneeId ? [o.assigneeId] : [])) } }, select: { id: true, name: true } })

  const collected = sum(payments.filter((p) => p.type === 'PAYMENT'), (p) => p.amount)
  const refunds = sum(payments.filter((p) => p.type === 'REFUND'), (p) => p.amount)
  return {
    orderValue: sum(live, (o) => o.total),
    netSales: sum(kept, (o) => o.total - o.refunded),
    collected, refunds,
    outstanding: sum(kept, (o) => Math.max(0, o.total - o.paid)),
    orderCount: orders.length,
    customerCount: customers.length,
    profit: costed.length ? sum(costed, (i) => (i.unitPrice - i.unitCost!) * i.quantity) - sum(kept, (o) => o.discount) : null,
    profitCoverage: items.length ? Math.round((costed.length / items.length) * 100) : 0,
    byStatus: group(orders, (o) => o.status, () => 1),
    byMethod: group(orders, (o) => o.fulfillmentMethod, () => 1),
    byPayment: group(payments.filter((p) => p.type === 'PAYMENT'), (p) => p.method, (p) => p.amount),
    bySource: group(live, (o) => o.source, (o) => o.total),
    byStaff: group(live.filter((o) => o.assigneeId), (o) => staff.find((s) => s.id === o.assigneeId)?.name ?? '—', (o) => o.total),
    byCategory: group(items, (i) => catName(i.productId), (i) => i.unitPrice * i.quantity),
    topProducts: group(items, (i) => i.name, (i) => i.quantity).sort((a, b) => b.value - a.value).slice(0, 10),
    daily: group(live, (o) => day(o.createdAt), (o) => o.total).sort((a, b) => a.name.localeCompare(b.name)),
    dailyOrders: group(orders, (o) => day(o.createdAt), () => 1).sort((a, b) => a.name.localeCompare(b.name)),
    dailyCustomers: group(customers, (c) => day(c.createdAt), () => 1).sort((a, b) => a.name.localeCompare(b.name)),
  }
}
