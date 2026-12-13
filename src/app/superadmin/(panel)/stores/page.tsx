import Link from 'next/link'
import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { date } from '@/lib/format'
import { storeStatus } from '@/locales/mn'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead, Pager, pageOf } from '@/components/ui'
import { newStore } from '../actions'

export default async function Stores({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireSuper()
  const s = await searchParams
  const page = pageOf(s.page)
  const where = s.q ? { OR: [{ name: { contains: s.q } }, { slug: { contains: s.q } }] } : {}
  const [total, stores, plans] = await Promise.all([
    db.store.count({ where }),
    db.store.findMany({ where, include: { subscription: { include: { plan: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 40, take: 40 }),
    db.subscriptionPlan.findMany({ orderBy: { priceMonthly: 'asc' } }),
  ])
  const ids = { storeId: { in: stores.map((x) => x.id) } }
  const [products, orders, members] = await Promise.all([
    db.product.groupBy({ by: ['storeId'], where: ids, _count: true }),
    db.order.groupBy({ by: ['storeId'], where: ids, _count: true }),
    db.storeMember.groupBy({ by: ['storeId'], where: ids, _count: true }),
  ])
  const n = (rows: { storeId: string; _count: number }[], id: string) => rows.find((r) => r.storeId === id)?._count ?? 0
  return (
    <>
      <PageHead title="Дэлгүүрүүд" />
      <details className="card mb-3"><summary className="cursor-pointer font-semibold">Шинэ дэлгүүр үүсгэх</summary>
        <ActionForm action={newStore} reset className="mt-3 grid gap-3 sm:grid-cols-5">
          <label className="label">Нэр<input className="input" name="name" required /></label>
          <label className="label">Холбоос (slug)<input className="input" name="slug" /></label>
          <label className="label">Эзэмшигчийн и-мэйл<input className="input" type="email" name="owner" required /></label>
          <label className="label">Багц<select className="input" name="plan" defaultValue="FREE">{plans.map((p) => <option key={p.id} value={p.key}>{p.name}</option>)}</select></label>
          <div className="flex items-end"><Submit>Үүсгэх</Submit></div>
        </ActionForm>
      </details>
      <form className="mb-3 flex gap-2"><input className="input !w-64" name="q" defaultValue={s.q} placeholder="Нэр, холбоос" aria-label="Хайх" /><button className="btn">Хайх</button></form>
      <div className="card scroll !p-2">
        <table className="table"><thead><tr><th>Дэлгүүр</th><th>Холбоос</th><th>Төлөв</th><th>Багц</th><th>Бараа</th><th>Захиалга</th><th>Ажилтан</th><th>Үүссэн</th></tr></thead>
          <tbody>{stores.map((x) => <tr key={x.id}><td><Link className="font-semibold text-primary" href={`/superadmin/stores/${x.id}`}>{x.name}</Link></td><td>{x.slug}</td><td><span className="badge">{storeStatus[x.status]}</span></td><td>{x.subscription?.plan.name ?? '—'}</td><td>{n(products, x.id)}</td><td>{n(orders, x.id)}</td><td>{n(members, x.id)}</td><td>{date(x.createdAt)}</td></tr>)}</tbody></table>
      </div>
      <Pager page={page} total={total} size={40} path="/superadmin/stores" params={s} />
    </>
  )
}
