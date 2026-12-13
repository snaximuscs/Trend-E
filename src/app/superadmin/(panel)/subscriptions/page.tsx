import Link from 'next/link'
import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { date } from '@/lib/format'
import { PageHead } from '@/components/ui'

export default async function Subscriptions() {
  await requireSuper()
  const rows = await db.subscription.findMany({ include: { plan: true, store: true }, orderBy: { endsAt: 'asc' }, take: 500 })
  const now = new Date()
  return (
    <>
      <PageHead title="Захиалгат үйлчилгээ" />
      <div className="card scroll !p-2"><table className="table"><thead><tr><th>Дэлгүүр</th><th>Багц</th><th>Төрөл</th><th>Дуусах</th><th>Төлөв</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td><Link className="text-primary" href={`/superadmin/stores/${r.storeId}`}>{r.store.name}</Link></td><td>{r.plan.name}</td><td>{r.status === 'TRIAL' ? 'Туршилт' : r.cycle === 'YEARLY' ? 'Жилээр' : 'Сараар'}</td><td>{r.endsAt ? date(r.endsAt) : 'хугацаагүй'}</td><td>{r.endsAt && r.endsAt < now ? <span className="badge badge-bad">Хугацаа дууссан</span> : <span className="badge badge-ok">Идэвхтэй</span>}</td></tr>)}</tbody></table></div>
    </>
  )
}
