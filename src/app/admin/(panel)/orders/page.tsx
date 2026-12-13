import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { date, dateTime, money } from '@/lib/format'
import { fulfillmentMethod, fulfillmentStatus, orderStatus, paymentStatus } from '@/locales/mn'
import { ORDER_SORTS, orderWhere, QUICK, type OrderQuery } from '@/modules/orders/filter'
import { Badge, Empty, PageHead, Pager, pageOf } from '@/components/ui'
import { ActionForm, Submit } from '@/components/forms'
import { bulkOrders } from '../actions'

const SIZE = 30
const COLS = {
  date: 'Огноо', time: 'Цаг', name: 'Харилцагч', phone: 'Утас', count: 'Тоо', total: 'Нийт', paid: 'Төлсөн', due: 'Үлдэгдэл',
  pay: 'Төлбөр', method: 'Хүлээн авах', status: 'Захиалга', fulfil: 'Хүргэлт', staff: 'Ажилтан',
}

export default async function Orders({ searchParams }: { searchParams: Promise<OrderQuery> }) {
  const ctx = await requireAdmin('orders.view')
  const s = await searchParams
  const where = orderWhere(ctx.storeId, s)
  const page = pageOf(s.page)
  const [total, orders, members] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({ where, include: { items: { select: { quantity: true } } }, orderBy: (ORDER_SORTS[s.sort ?? ''] ?? ORDER_SORTS.new)[1], skip: (page - 1) * SIZE, take: SIZE }),
    db.storeMember.findMany({ where: { storeId: ctx.storeId }, include: { user: { select: { id: true, name: true } } } }),
  ])
  const hidden = new Set((s.cols ?? '').split(',').filter(Boolean))
  const show = (k: keyof typeof COLS) => !hidden.has(k)
  const staff = (id: string | null) => members.find((m) => m.userId === id)?.user.name ?? '—'
  const exportQuery = new URLSearchParams(Object.entries(s).filter((e): e is [string, string] => !!e[1]))
  const select = (name: keyof OrderQuery, label: string, list: [string, string][]) => (
    <label className="label">{label}<select className="input" name={name} defaultValue={s[name] ?? ''}><option value="">Бүгд</option>{list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  )
  const cell = (o: (typeof orders)[number], k: keyof typeof COLS) => ({
    date: date(o.createdAt), time: dateTime(o.createdAt).slice(11), name: `${o.lastName} ${o.firstName}`.trim(),
    phone: <a href={`tel:${o.phone}`} className="text-primary">{o.phone}</a>,
    count: o.items.reduce((a, i) => a + i.quantity, 0), total: money(o.total), paid: money(o.paid), due: money(['CANCELLED', 'RETURNED'].includes(o.status) ? 0 : o.total - o.paid),
    pay: <Badge kind="payment" value={o.paymentStatus} />, method: fulfillmentMethod[o.fulfillmentMethod],
    status: <Badge kind="order" value={o.status} />, fulfil: <Badge kind="fulfillment" value={o.fulfillmentStatus} />, staff: staff(o.assigneeId),
  })[k]

  return (
    <>
      <PageHead title="Захиалга">
        {ctx.can('orders.create') && <Link className="btn btn-primary" href="/admin/orders/new">Захиалга үүсгэх</Link>}
        {ctx.can('orders.export') && <>
          <a className="btn" href={`/api/v1/admin/export/orders?format=xlsx&${exportQuery}`}>Excel</a>
          <a className="btn" href={`/api/v1/admin/export/orders?format=csv&${exportQuery}`}>CSV</a>
        </>}
      </PageHead>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {Object.entries(QUICK).map(([k, [label]]) => <Link key={k} href={k === 'all' ? '/admin/orders' : `/admin/orders?quick=${k}`} className={`chip ${(s.quick ?? 'all') === k ? 'chip-on' : ''}`}>{label}</Link>)}
      </div>

      <details className="card mb-3 !p-3">
        <summary className="cursor-pointer text-sm font-semibold">Дэлгэрэнгүй шүүлтүүр ба багана</summary>
        <form className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {s.quick && <input type="hidden" name="quick" value={s.quick} />}
          <label className="label">Хайх (дугаар, утас, нэр, бараа)<input className="input" name="q" defaultValue={s.q} /></label>
          {select('status', 'Захиалгын төлөв', Object.entries(orderStatus))}
          {select('payment', 'Төлбөрийн төлөв', Object.entries(paymentStatus))}
          {select('fulfillment', 'Хүргэлтийн төлөв', Object.entries(fulfillmentStatus))}
          {select('method', 'Хүлээн авах хэлбэр', Object.entries(fulfillmentMethod))}
          {select('assignee', 'Ажилтан', members.map((m) => [m.userId, m.user.name]))}
          <label className="label">Эхлэх өдөр<input className="input" type="date" name="from" defaultValue={s.from} /></label>
          <label className="label">Дуусах өдөр<input className="input" type="date" name="to" defaultValue={s.to} /></label>
          {select('sort', 'Эрэмбэ', Object.entries(ORDER_SORTS).map(([k, v]) => [k, v[0]]))}
          <label className="label">Нуух багана ({Object.keys(COLS).join(', ')})<input className="input" name="cols" defaultValue={s.cols} placeholder="time,staff" /></label>
          <div className="flex items-end gap-2"><button className="btn btn-primary">Шүүх</button><Link className="btn" href="/admin/orders">Цэвэрлэх</Link></div>
        </form>
      </details>

      {!orders.length ? <div className="card"><Empty>Захиалга олдсонгүй.</Empty></div> : <>
        <ActionForm action={bulkOrders.bind(null, ctx.storeId)} confirm="Сонгосон захиалгуудын төлөвийг өөрчлөх үү?">
          <div className="card scroll hidden !p-2 md:block">
            <table className="table">
              <thead><tr><th><span className="sr-only">Сонгох</span></th><th>Дугаар</th>{Object.entries(COLS).map(([k, l]) => show(k as keyof typeof COLS) && <th key={k}>{l}</th>)}<th>Үйлдэл</th></tr></thead>
              <tbody>{orders.map((o) => (
                <tr key={o.id}>
                  <td><input type="checkbox" name="ids" value={o.id} aria-label={o.number} /></td>
                  <td className="font-semibold whitespace-nowrap"><Link className="text-primary" href={`/admin/orders/${o.id}`}>{o.number}</Link></td>
                  {(Object.keys(COLS) as (keyof typeof COLS)[]).filter(show).map((k) => <td key={k} className="whitespace-nowrap">{cell(o, k)}</td>)}
                  <td><Link className="btn btn-sm" href={`/admin/orders/${o.id}`}>Нээх</Link></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="grid gap-2 md:hidden">
            {orders.map((o) => (
              <div key={o.id} className="card !p-3 text-sm">
                <div className="flex justify-between gap-2"><Link className="font-bold text-primary" href={`/admin/orders/${o.id}`}>{o.number}</Link><b>{money(o.total)}</b></div>
                <p>{o.firstName} · <a className="text-primary" href={`tel:${o.phone}`}>{o.phone}</a></p>
                <p className="text-muted">{dateTime(o.createdAt)} · {fulfillmentMethod[o.fulfillmentMethod]}</p>
                <div className="mt-1 flex flex-wrap gap-1"><Badge kind="order" value={o.status} /><Badge kind="payment" value={o.paymentStatus} /><Badge kind="fulfillment" value={o.fulfillmentStatus} /></div>
              </div>
            ))}
          </div>
          {ctx.can('orders.update') && (
            <div className="mt-3 hidden items-center gap-2 md:flex">
              <select className="input !w-52" name="to" aria-label="Шинэ төлөв" defaultValue=""><option value="">Сонгосонд хийх үйлдэл</option>{['CONFIRMED', 'PROCESSING', 'READY', 'COMPLETED', 'CANCELLED'].map((k) => <option key={k} value={k}>{orderStatus[k]}</option>)}</select>
              <Submit className="btn">Хэрэгжүүлэх</Submit>
            </div>
          )}
        </ActionForm>
        <Pager page={page} total={total} size={SIZE} path="/admin/orders" params={s} />
      </>}
    </>
  )
}
