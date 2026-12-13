import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { date } from '@/lib/format'
import { ChartCard } from '@/components/charts'
import { PageHead } from '@/components/ui'

export default async function Analytics() {
  await requireSuper()
  const since = new Date(Date.now() - 365 * 86400_000)
  const [stores, grouped, invoices] = await Promise.all([
    db.store.findMany({ select: { id: true, name: true, createdAt: true, subscription: { select: { plan: { select: { name: true } } } } } }),
    db.order.groupBy({ by: ['storeId'], where: { status: { notIn: ['CANCELLED', 'RETURNED'] } }, _count: true, _sum: { total: true } }),
    db.billingInvoice.findMany({ where: { status: 'PAID', paidAt: { gte: since } } }),
  ])
  const sum = (rows: [string, number][]) => {
    const m = new Map<string, number>()
    for (const [k, v] of rows) m.set(k, (m.get(k) ?? 0) + v)
    return [...m].map(([name, value]) => ({ name, value }))
  }
  const month = (d: Date) => date(d).slice(0, 7)
  const top = (f: (g: (typeof grouped)[number]) => number) => grouped.map((g) => ({ name: stores.find((s) => s.id === g.storeId)?.name ?? '—', value: f(g) })).sort((a, b) => b.value - a.value).slice(0, 10)
  return (
    <>
      <PageHead title="Платформын тайлан" />
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Захиалгын дүнгээр тэргүүлэх дэлгүүр" type="rows" data={top((g) => g._sum.total ?? 0)} />
        <ChartCard title="Захиалгын тоогоор" type="rows" data={top((g) => g._count)} />
        <ChartCard title="Шинэ дэлгүүр сараар" data={sum(stores.filter((s) => s.createdAt >= since).map((s) => [month(s.createdAt), 1] as [string, number])).sort((a, b) => a.name.localeCompare(b.name))} />
        <ChartCard title="Багцын орлого сараар" type="area" data={sum(invoices.map((i) => [month(i.paidAt!), i.amount])).sort((a, b) => a.name.localeCompare(b.name))} />
        <ChartCard title="Багцаар" type="rows" data={sum(stores.map((s) => [s.subscription?.plan.name ?? '—', 1]))} />
      </div>
    </>
  )
}
