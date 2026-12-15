import Link from 'next/link'
import { db } from '@/lib/db'
import { base, getStore, requireUser, verifiedPhone } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { Badge, Empty } from '@/components/ui'

export const metadata = { title: 'Миний захиалгууд', robots: { index: false } }

export default async function MyOrders({ params }: { params: Promise<{ store: string }> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  const b = base(slug)
  const user = await requireUser(`${b}/orders`)
  // the account's orders plus every order placed with its SMS-verified number (including as a guest)
  const phone = await verifiedPhone(user)
  const orders = await db.order.findMany({ where: { storeId: store.id, OR: [{ userId: user.id }, ...(phone ? [{ phone }] : [])] }, orderBy: { createdAt: 'desc' }, take: 100 })
  return (
    <div className="wrap max-w-3xl py-6">
      <h1 className="mb-4">Миний захиалгууд</h1>
      {!orders.length && <Empty>Захиалга алга. {phone ? 'Энэ дугаараар хийсэн захиалга ч алга.' : <>Утасаа <Link className="text-primary" href={`${b}/verify-phone?next=${encodeURIComponent(`${b}/orders`)}`}>баталгаажуулбал</Link> зочноор хийсэн захиалга ч энд гарна.</>}</Empty>}
      <div className="grid gap-3">
        {orders.map((o) => (
          <Link key={o.id} href={o.userId === user.id ? `${b}/orders/${o.number}` : `${b}/track/${o.trackingToken}`} className="card flex flex-wrap items-center justify-between gap-2">
            <div><b>{o.number}</b><p className="text-sm text-muted">{dateTime(o.createdAt)}</p></div>
            <div className="flex flex-wrap gap-2"><Badge kind="order" value={o.status} /><Badge kind="payment" value={o.paymentStatus} /></div>
            <b>{money(o.total)}</b>
          </Link>
        ))}
      </div>
    </div>
  )
}
