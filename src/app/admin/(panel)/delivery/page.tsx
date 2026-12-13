import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { fulfillmentStatus } from '@/locales/mn'
import { fulfillmentNext } from '@/modules/orders/service'
import { ActionForm, Submit } from '@/components/forms'
import { Badge, Empty, PageHead } from '@/components/ui'
import { orderAction } from '../actions'

export default async function Delivery() {
  const ctx = await requireAdmin('delivery.view')
  // without the right to see all orders, a courier sees only their own assignments
  const orders = await db.order.findMany({
    where: {
      storeId: ctx.storeId, fulfillmentMethod: { in: ['DELIVERY', 'INTERCITY'] }, status: { notIn: ['CANCELLED', 'RETURNED', 'COMPLETED'] },
      ...(ctx.can('orders.view') ? {} : { courierId: ctx.user.id }),
    },
    include: { items: true }, orderBy: { createdAt: 'asc' }, take: 200,
  })
  const couriers = await db.user.findMany({ where: { id: { in: orders.flatMap((o) => (o.courierId ? [o.courierId] : [])) } }, select: { id: true, name: true } })
  return (
    <>
      <PageHead title="Хүргэлт">
        {ctx.can('delivery.manage') && <><Link className="btn" href="/admin/zones">Тариф</Link><Link className="btn" href="/admin/pickup">Ирж авах цэг</Link></>}
      </PageHead>
      {!orders.length && <div className="card"><Empty>Хүргэх захиалга алга.</Empty></div>}
      <div className="grid gap-3 lg:grid-cols-2">
        {orders.map((o) => (
          <article key={o.id} className="card text-sm">
            <div className="flex flex-wrap justify-between gap-2"><Link className="font-bold text-primary" href={`/admin/orders/${o.id}`}>{o.number}</Link><Badge kind="fulfillment" value={o.fulfillmentStatus} /></div>
            <p className="text-muted">{dateTime(o.createdAt)} · Хүргэгч: {couriers.find((c) => c.id === o.courierId)?.name ?? 'оноогоогүй'}</p>
            <p className="mt-2 font-semibold">{o.lastName} {o.firstName} · <a className="text-primary" href={`tel:${o.phone}`}>{o.phone}</a></p>
            <p>{[o.city, o.district, o.khoroo, o.street, o.door, o.address].filter(Boolean).join(', ')}</p>
            <p className="mt-1">{o.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}</p>
            <p className="mt-1 font-bold">Авах төлбөр: {money(o.total - o.paid)}</p>
            <ActionForm action={orderAction.bind(null, ctx.storeId, o.id)} className="mt-2 flex flex-wrap gap-2">
              <input type="hidden" name="op" value="fulfillment" /><input type="hidden" name="version" value={o.version} />
              {fulfillmentNext(o.fulfillmentMethod, o.fulfillmentStatus).filter((t) => t !== 'RETURNED').map((t) => <Submit key={t} className={`btn btn-sm ${t === 'DELIVERY_FAILED' ? 'btn-danger' : 'btn-primary'}`} name="to" value={t}>{fulfillmentStatus[t]}</Submit>)}
            </ActionForm>
            <ActionForm action={orderAction.bind(null, ctx.storeId, o.id)} reset className="mt-2 flex gap-2">
              <input type="hidden" name="op" value="note" />
              <input className="input !min-h-8" name="text" required placeholder="Хүргэлтийн тэмдэглэл" aria-label="Тэмдэглэл" />
              <Submit className="btn btn-sm">Нэмэх</Submit>
            </ActionForm>
          </article>
        ))}
      </div>
    </>
  )
}
