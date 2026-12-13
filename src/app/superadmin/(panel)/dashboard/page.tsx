import Link from 'next/link'
import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { dateTime, money, monthStart } from '@/lib/format'
import { storeStatus } from '@/locales/mn'
import { PageHead } from '@/components/ui'

export default async function Dashboard() {
  await requireSuper()
  const [stores, active, users, orders, value, revenue, month, open, recent] = await Promise.all([
    db.store.count(), db.store.count({ where: { status: 'ACTIVE' } }), db.user.count(), db.order.count(),
    db.order.aggregate({ where: { status: { notIn: ['CANCELLED', 'RETURNED'] } }, _sum: { total: true } }),
    db.billingInvoice.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
    db.billingInvoice.aggregate({ where: { status: 'PAID', paidAt: { gte: monthStart() } }, _sum: { amount: true } }),
    db.billingInvoice.count({ where: { status: 'OPEN' } }),
    db.store.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
  ])
  const stats = [['Нийт дэлгүүр', stores], ['Идэвхтэй', active], ['Хэрэглэгч', users], ['Нийт захиалга', orders], ['Захиалгын нийт дүн', money(value._sum.total ?? 0)], ['Багцын орлого', money(revenue._sum.amount ?? 0)], ['Энэ сарын орлого', money(month._sum.amount ?? 0)], ['Төлөгдөөгүй нэхэмжлэх', open]]
  return (
    <>
      <PageHead title="Платформын хяналтын самбар" />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([k, v]) => <div key={k} className="card !p-3"><dt className="text-xs text-muted">{k}</dt><dd className="text-lg font-bold">{v}</dd></div>)}</dl>
      <div className="card scroll mt-4"><h2 className="mb-2">Шинэ дэлгүүрүүд</h2>
        <table className="table"><tbody>{recent.map((s) => <tr key={s.id}><td><Link className="text-primary" href={`/superadmin/stores/${s.id}`}>{s.name}</Link></td><td>{s.slug}</td><td>{storeStatus[s.status]}</td><td>{dateTime(s.createdAt)}</td></tr>)}</tbody></table>
      </div>
    </>
  )
}
