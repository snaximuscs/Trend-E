import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { date, money } from '@/lib/format'
import { Empty, PageHead, Pager, pageOf } from '@/components/ui'

const SIZE = 40

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; tag?: string; page?: string }> }) {
  const ctx = await requireAdmin('customers.view')
  const s = await searchParams
  const page = pageOf(s.page)
  const where = {
    storeId: ctx.storeId,
    ...(s.tag ? { tags: { contains: s.tag } } : {}),
    ...(s.q ? { OR: [{ phone: { contains: s.q } }, { firstName: { contains: s.q } }, { lastName: { contains: s.q } }, { email: { contains: s.q } }] } : {}),
  }
  const [total, rows] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({ where, include: { orders: { select: { total: true, paid: true, status: true, createdAt: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * SIZE, take: SIZE }),
  ])
  return (
    <>
      <PageHead title="Харилцагчид">{ctx.can('customers.export') && <><a className="btn" href="/api/v1/admin/export/customers?format=xlsx">Excel</a><a className="btn" href="/api/v1/admin/export/customers?format=csv">CSV</a></>}</PageHead>
      <form className="mb-3 flex flex-wrap gap-2">
        <input className="input !w-64" name="q" defaultValue={s.q} placeholder="Нэр, утас, и-мэйл" aria-label="Хайх" />
        <input className="input !w-40" name="tag" defaultValue={s.tag} placeholder="Шошго" aria-label="Шошго" />
        <button className="btn">Хайх</button>
      </form>
      <div className="card scroll !p-2">
        {!rows.length ? <Empty>Харилцагч алга.</Empty> : (
          <table className="table"><thead><tr><th>Нэр</th><th>Утас</th><th>Бүртгэсэн</th><th>Захиалга</th><th>Нийт худалдан авалт</th><th>Үлдэгдэл</th><th>Сүүлд</th><th>Шошго</th></tr></thead>
            <tbody>{rows.map((c) => {
              const live = c.orders.filter((o) => !['CANCELLED', 'RETURNED'].includes(o.status))
              const last = c.orders.reduce<Date | null>((a, o) => (!a || o.createdAt > a ? o.createdAt : a), null)
              return (
                <tr key={c.id}>
                  <td><Link className="font-semibold text-primary" href={`/admin/customers/${c.id}`}>{c.lastName} {c.firstName}</Link>{!c.userId && <span className="badge ml-2">Зочин</span>}</td>
                  <td><a href={`tel:${c.phone}`}>{c.phone}</a></td><td>{date(c.createdAt)}</td><td>{c.orders.length}</td>
                  <td>{money(live.reduce((a, o) => a + o.total, 0))}</td><td>{money(live.reduce((a, o) => a + Math.max(0, o.total - o.paid), 0))}</td><td>{date(last)}</td><td>{c.tags}</td>
                </tr>
              )
            })}</tbody></table>
        )}
      </div>
      <Pager page={page} total={total} size={SIZE} path="/admin/customers" params={s} />
    </>
  )
}
