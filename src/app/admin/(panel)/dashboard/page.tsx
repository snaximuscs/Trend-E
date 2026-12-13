import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { fulfillmentMethod, orderStatus, paymentMethod } from '@/locales/mn'
import { rangeFor, report } from '@/modules/analytics/service'
import { lowStock } from '@/modules/inventory/service'
import { ChartCard } from '@/components/charts'
import { Badge, Empty, PageHead } from '@/components/ui'

export default async function Dashboard() {
  const ctx = await requireAdmin('dashboard.view')
  const storeId = ctx.storeId
  const full = ctx.can('analytics.view')
  const period = (k: string) => { const r = rangeFor(k); return report(storeId, r.from, r.to) }
  const [today, yesterday, week, month, all, recent, low, counts] = await Promise.all([
    period('today'), period('yesterday'), period('7d'), period('month'),
    report(storeId, new Date(0), new Date()),
    db.order.findMany({ where: { storeId }, orderBy: { createdAt: 'desc' }, take: 8 }),
    lowStock(storeId, 8),
    Promise.all([
      db.order.count({ where: { storeId, status: 'PENDING' } }),
      db.order.count({ where: { storeId, status: 'CONFIRMED' } }),
      db.order.count({ where: { storeId, fulfillmentMethod: 'PICKUP', fulfillmentStatus: { in: ['PENDING', 'READY_FOR_PICKUP'] }, status: { notIn: ['CANCELLED', 'RETURNED'] } } }),
      db.customer.count({ where: { storeId } }),
      db.inventory.aggregate({ where: { storeId }, _sum: { quantity: true } }),
    ]),
  ])
  const [pending, confirmed, waiting, customers, stock] = counts
  const stats: [string, string][] = [
    ...(full ? [
      ['Өнөөдрийн борлуулалт', money(today.netSales)], ['Өчигдрийн борлуулалт', money(yesterday.netSales)],
      ['Сүүлийн 7 хоног', money(week.netSales)], ['Энэ сар', money(month.netSales)], ['Нийт борлуулалт', money(all.netSales)],
      ['Хүлээн авсан төлбөр', money(all.collected)], ['Төлөгдөөгүй үлдэгдэл', money(all.outstanding)], ['Буцаалтын дүн', money(all.refunds)],
      ['Нийт ашиг (тооцоолсон)', all.profit === null ? 'Өртөг оруулаагүй' : money(all.profit)],
    ] as [string, string][] : []),
    ['Нийт захиалга', String(all.orderCount)], ['Шинэ захиалга', String(pending)], ['Баталгаажсан', String(confirmed)],
    ['Ирж аваагүй', String(waiting)], ['Нийт харилцагч', String(customers)], ['Барааны үлдэгдэл', String(stock._sum.quantity ?? 0)],
  ]
  const label = (rows: { name: string; value: number }[], dict: Record<string, string>) => rows.map((r) => ({ name: dict[r.name] ?? r.name, value: r.value }))
  return (
    <>
      <PageHead title="Хяналтын самбар"><Link className="btn" href="/admin/analytics">Дэлгэрэнгүй тайлан</Link></PageHead>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {stats.map(([k, v], i) => (
          <div key={k} data-i={i} className={`stat rise ${i === 0 ? 'stat-hero' : i === 1 ? 'stat-lime' : ''}`} style={{ animationDelay: `${i * 45}ms` }}>
            <dt className="text-[11px] font-bold tracking-wider text-muted uppercase">{k}</dt><dd className={`mt-2 break-words ${/\d/.test(v) ? 'text-xl' : 'text-sm'}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {full && (
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <ChartCard title="Борлуулалт (энэ сар)" type="area" data={month.daily} />
          <ChartCard title="Захиалгын тоо (энэ сар)" data={month.dailyOrders} />
          <ChartCard title="Их зарагдсан бараа" type="rows" data={all.topProducts} />
          <ChartCard title="Ангиллын борлуулалт" type="rows" data={all.byCategory} />
          <ChartCard title="Төлбөрийн хэлбэр" type="rows" data={label(all.byPayment, paymentMethod)} />
          <ChartCard title="Захиалгын төлөв" type="rows" data={label(all.byStatus, orderStatus)} />
          <ChartCard title="Хүлээн авах хэлбэр" type="rows" data={label(all.byMethod, fulfillmentMethod)} />
          <ChartCard title="Шинэ харилцагч (энэ сар)" data={month.dailyCustomers} />
        </div>
      )}
      <div className="mt-4 grid gap-4 xl:grid-cols-[2fr_1fr]">
        <section className="card min-w-0">
          <h3 className="mb-2">Сүүлийн захиалга</h3>
          {!recent.length ? <Empty>Захиалга байхгүй.</Empty> : (
            <div className="scroll"><table className="table"><tbody>{recent.map((o) => (
              <tr key={o.id}><td><Link className="font-semibold text-primary" href={`/admin/orders/${o.id}`}>{o.number}</Link></td><td>{o.firstName}</td><td className="whitespace-nowrap">{dateTime(o.createdAt)}</td><td><Badge kind="order" value={o.status} /></td><td className="text-right whitespace-nowrap">{money(o.total)}</td></tr>
            ))}</tbody></table></div>
          )}
        </section>
        <section className="card">
          <h3 className="mb-2">Дуусаж буй бараа</h3>
          {!low.length && <p className="text-sm text-muted">Бүх бараа хангалттай байна.</p>}
          {low.map((r) => <p key={r.id} className="flex justify-between gap-2 border-b border-line py-1.5 text-sm"><Link href={`/admin/products/${r.variant.productId}`}>{r.variant.product.name}</Link><b className={r.quantity <= 0 ? 'text-bad' : 'text-warn'}>{r.quantity}</b></p>)}
        </section>
      </div>
    </>
  )
}
