import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime } from '@/lib/format'
import { Empty, PageHead } from '@/components/ui'
import { markRead } from '../actions'

export default async function Notifications() {
  const ctx = await requireAdmin('dashboard.view')
  const rows = await db.notification.findMany({ where: { storeId: ctx.storeId }, orderBy: { createdAt: 'desc' }, take: 200 })
  return (
    <>
      <PageHead title="Мэдэгдэл"><form action={markRead.bind(null, ctx.storeId)}><button className="btn">Бүгдийг уншсан болгох</button></form></PageHead>
      <div className="card">
        {!rows.length && <Empty>Мэдэгдэл алга.</Empty>}
        {rows.map((n) => <p key={n.id} className={`border-b border-line py-2 text-sm last:border-0 ${n.readAt ? 'text-muted' : 'font-semibold'}`}>{dateTime(n.createdAt)} · {n.link ? <Link className="text-primary" href={n.link}>{n.title}</Link> : n.title}</p>)}
      </div>
    </>
  )
}
