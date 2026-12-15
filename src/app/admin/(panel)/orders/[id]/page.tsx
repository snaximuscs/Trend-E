import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { randomToken } from '@/lib/crypto'
import { fulfillmentMethod, fulfillmentStatus, orderSource, orderStatus, paymentMethod, paymentRowStatus, paymentStatus } from '@/locales/mn'
import { fulfillmentNext, ORDER_NEXT } from '@/modules/orders/service'
import { ActionForm, Submit } from '@/components/forms'
import { Badge, PageHead } from '@/components/ui'
import { orderAction, reviewPaymentAction } from '../../actions'
import { mediaUrl } from '@/lib/media-url'

const FIELDS: Record<string, string> = {
  created: 'Үүсгэсэн', status: 'Захиалгын төлөв', fulfillment: 'Хүргэлтийн төлөв', payment: 'Төлбөрийн төлөв', receipt: 'Төлбөр авсан',
  refund: 'Буцаалт', assignee: 'Хариуцагч', courier: 'Хүргэгч', note: 'Тэмдэглэл', firstName: 'Нэр', lastName: 'Овог', phone: 'Утас',
  phone2: 'Нэмэлт утас', email: 'И-мэйл', city: 'Хот', district: 'Дүүрэг', khoroo: 'Хороо', street: 'Байр', door: 'Тоот', address: 'Хаяг',
  customerNote: 'Харилцагчийн тайлбар', scheduledFor: 'Товлосон цаг', transportInfo: 'Унаа',
}
const DICTS: Record<string, Record<string, string>> = { status: orderStatus, fulfillment: fulfillmentStatus, payment: paymentStatus }

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin()
  const full = ctx.can('orders.view')
  if (!full && !ctx.can('delivery.view')) notFound()
  const o = await db.order.findFirst({
    // delivery staff can open only the orders assigned to them
    where: { id: (await params).id, storeId: ctx.storeId, ...(full ? {} : { courierId: ctx.user.id }) },
    include: { items: true, history: { orderBy: { createdAt: 'desc' } }, payments: { orderBy: { createdAt: 'asc' } } },
  })
  if (!o) notFound()
  const [members, pickup] = await Promise.all([
    full ? db.storeMember.findMany({ where: { storeId: ctx.storeId, disabled: false }, include: { user: { select: { id: true, name: true } } } }) : [],
    o.pickupLocationId ? db.pickupLocation.findFirst({ where: { id: o.pickupLocationId, storeId: ctx.storeId } }) : null,
  ])
  const action = orderAction.bind(null, ctx.storeId, o.id)
  const hidden = (op: string) => <><input type="hidden" name="op" value={op} /><input type="hidden" name="version" value={o.version} /></>
  const open = !['CANCELLED', 'RETURNED'].includes(o.status)
  const due = open ? o.total - o.paid : 0
  const refundable = o.paid - o.refunded
  const nextStatus = (ORDER_NEXT[o.status] ?? []).filter((t) => (t === 'CANCELLED' || t === 'RETURNED' ? ctx.can('orders.cancel') : t === 'CONFIRMED' ? ctx.can('orders.confirm') : ctx.can('orders.update')))
  const nextFulfil = (open ? fulfillmentNext(o.fulfillmentMethod, o.fulfillmentStatus) : [])
    .filter((t) => ctx.can('orders.update') || (ctx.can('delivery.view') && ['DELIVERED', 'DELIVERY_FAILED', 'OUT_FOR_DELIVERY'].includes(t)))
  const address = [o.city, o.district, o.khoroo, o.street, o.door, o.address].filter(Boolean).join(', ')
  const staffSelect = (op: 'assign' | 'courier', label: string, value: string | null) => (
    <ActionForm action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="op" value={op} />
      <label className="label flex-1">{label}<select className="input" name="userId" defaultValue={value ?? ''}><option value="">—</option>{members.map((m) => <option key={m.id} value={m.userId}>{m.user.name}</option>)}</select></label>
      <Submit className="btn">Оноох</Submit>
    </ActionForm>
  )

  return (
    <>
      <PageHead title={o.number}>
        {ctx.can('orders.print') && ['invoice', 'receipt', 'label'].map((t) => <Link key={t} className="btn" target="_blank" href={`/admin/print/${o.id}?type=${t}`}>{{ invoice: 'Нэхэмжлэх', receipt: 'Баримт', label: 'Хүргэлтийн хуудас' }[t as 'invoice']}</Link>)}
        {ctx.can('orders.create') && <Link className="btn" href={`/admin/orders/new?from=${o.id}`}>Хуулах</Link>}
      </PageHead>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Badge kind="order" value={o.status} /><Badge kind="payment" value={o.paymentStatus} /><Badge kind="fulfillment" value={o.fulfillmentStatus} />
        <span className="text-muted">{dateTime(o.createdAt)} · {orderSource[o.source]} · {fulfillmentMethod[o.fulfillmentMethod]} · {paymentMethod[o.paymentMethod]}</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-4">
          {(nextStatus.length > 0 || nextFulfil.length > 0) && (
            <section className="card grid gap-3">
              <h2>Үйлдэл</h2>
              {nextFulfil.length > 0 && (
                <ActionForm action={action} className="flex flex-wrap gap-2">
                  {hidden('fulfillment')}
                  {nextFulfil.map((t) => <Submit key={t} className={`btn ${t === 'DELIVERY_FAILED' ? 'btn-danger' : 'btn-primary'}`} name="to" value={t}>{fulfillmentStatus[t]}</Submit>)}
                </ActionForm>
              )}
              {nextStatus.length > 0 && (
                <ActionForm action={action} className="flex flex-wrap items-center gap-2">
                  {hidden('status')}
                  <input className="input !w-56" name="reason" placeholder="Шалтгаан (сонголтоор)" aria-label="Шалтгаан" />
                  {o.status === 'COMPLETED' && <label className="check"><input type="checkbox" name="restock" defaultChecked />Үлдэгдэлд буцаах</label>}
                  {nextStatus.map((t) => <Submit key={t} className={`btn ${t === 'CANCELLED' || t === 'RETURNED' ? 'btn-danger' : ''}`} name="to" value={t}>{orderStatus[t]}</Submit>)}
                </ActionForm>
              )}
            </section>
          )}

          <section className="card scroll">
            <h2 className="mb-2">Захиалсан бараа</h2>
            <table className="table">
              <thead><tr><th>Бараа</th><th>SKU</th><th>Нэгж үнэ</th><th>Тоо</th><th className="text-right">Дүн</th></tr></thead>
              <tbody>{o.items.map((i) => (
                <tr key={i.id}>
                  <td><div className="flex items-center gap-2">{i.imageId && <img src={mediaUrl(i.imageId, true)} alt="" className="size-10 rounded-lg bg-tint object-contain" />}<span>{i.name}{i.variant && <span className="block text-xs text-muted">{i.variant}</span>}</span></div></td>
                  <td>{i.sku}</td><td className="whitespace-nowrap">{money(i.unitPrice)}</td><td>{i.quantity}</td><td className="text-right whitespace-nowrap">{money(i.unitPrice * i.quantity)}</td>
                </tr>
              ))}</tbody>
            </table>
            <dl className="mt-3 ml-auto grid max-w-64 grid-cols-2 gap-1 text-sm">
              <dt>Барааны дүн</dt><dd className="text-right">{money(o.subtotal)}</dd>
              <dt>Хөнгөлөлт {o.couponCode}</dt><dd className="text-right">-{money(o.discount)}</dd>
              <dt>Хүргэлт</dt><dd className="text-right">{money(o.deliveryFee)}</dd>
              <dt className="font-bold">Нийт</dt><dd className="text-right font-bold">{money(o.total)}</dd>
              <dt>Төлсөн</dt><dd className="text-right">{money(o.paid)}</dd>
              <dt>Буцаасан</dt><dd className="text-right">{money(o.refunded)}</dd>
              <dt className="font-bold">Үлдэгдэл</dt><dd className="text-right font-bold">{money(due)}</dd>
            </dl>
          </section>

          {ctx.can('payments.view') && (
            <section className="card grid gap-3">
              <h2>Төлбөр</h2>
              {o.payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-sm">
                  <span>{dateTime(p.createdAt)} · {p.type === 'REFUND' ? 'Буцаалт' : 'Орлого'} · {paymentMethod[p.method] ?? p.method} · <b>{money(p.amount)}</b> · {paymentRowStatus[p.status]} {p.note && `· ${p.note}`}</span>
                  <span className="flex gap-2">
                    {p.receiptId && <a className="btn btn-sm" href={`/media/${p.receiptId}`} target="_blank">Баримт харах</a>}
                    {p.status === 'PENDING' && ctx.can('payments.confirm') && (
                      <ActionForm action={reviewPaymentAction.bind(null, ctx.storeId, p.id)} className="flex gap-2">
                        <Submit className="btn btn-sm btn-primary" name="op" value="approve">Баталгаажуулах</Submit>
                        <Submit className="btn btn-sm btn-danger" name="op" value="reject">Татгалзах</Submit>
                      </ActionForm>
                    )}
                  </span>
                </div>
              ))}
              {!o.payments.length && <p className="text-sm text-muted">Төлбөр бүртгэгдээгүй.</p>}
              {([['payment', due, 'Төлбөр бүртгэх', ctx.can('payments.confirm')], ['refund', refundable, 'Буцаалт бүртгэх', ctx.can('payments.refund')]] as const).map(([op, max, label, allowed]) => allowed && max > 0 && (
                <ActionForm key={`${op}-${o.version}`} action={action} className="flex flex-wrap items-end gap-2" confirm={`${label}: итгэлтэй байна уу?`}>
                  <input type="hidden" name="op" value={op} /><input type="hidden" name="key" value={randomToken(16)} />
                  <label className="label">Дүн<input className="input !w-32" type="number" name="amount" min={1} max={max} defaultValue={max} required /></label>
                  <label className="label">Хэлбэр<select className="input !w-44" name="method" defaultValue={o.paymentMethod}>{Object.entries(paymentMethod).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                  <label className="label flex-1">Тайлбар<input className="input" name="note" /></label>
                  <Submit className={`btn ${op === 'refund' ? 'btn-danger' : 'btn-primary'}`}>{label}</Submit>
                </ActionForm>
              ))}
            </section>
          )}

          <section className="card">
            <h2 className="mb-2">Түүх</h2>
            {o.history.map((h) => (
              <p key={h.id} className="border-b border-line py-1.5 text-sm">
                <span className="text-muted">{dateTime(h.createdAt)} · {h.actor}</span> — <b>{FIELDS[h.field] ?? h.field}</b>:{' '}
                {h.oldValue && <><s className="text-muted">{DICTS[h.field]?.[h.oldValue] ?? h.oldValue}</s> → </>}{DICTS[h.field]?.[h.newValue ?? ''] ?? h.newValue}
                {h.reason && ` (${h.reason})`} {h.field === 'note' && h.public && <span className="badge">харилцагчид харагдана</span>}
              </p>
            ))}
          </section>
        </div>

        <div className="grid content-start gap-4">
          <section className="card text-sm">
            <h2 className="mb-2">Харилцагч</h2>
            <p className="font-semibold">{o.lastName} {o.firstName}</p>
            <p><a className="btn btn-sm mt-1" href={`tel:${o.phone}`}>Залгах {o.phone}</a></p>
            {o.phone2 && <p>Нэмэлт: <a href={`tel:${o.phone2}`}>{o.phone2}</a></p>}
            {o.email && <p>{o.email}</p>}
            {address && <p className="mt-2">{address}</p>}
            {pickup && <p className="mt-2">Ирж авах: {pickup.name}</p>}
            {o.scheduledFor && <p>Товлосон: {o.scheduledFor.replace('T', ' ')}</p>}
            {o.transportInfo && <p>Унаа: {o.transportInfo}</p>}
            {o.customerNote && <p className="mt-2 rounded-lg bg-tint p-2">{o.customerNote}</p>}
            {full && ctx.can('customers.view') && <Link className="mt-2 inline-block text-primary" href={`/admin/customers/${o.customerId}`}>Харилцагчийн түүх</Link>}
          </section>

          {(ctx.can('orders.assign') || ctx.can('delivery.assign')) && (
            <section className="card grid gap-3">
              {ctx.can('orders.assign') && staffSelect('assign', 'Хариуцсан ажилтан', o.assigneeId)}
              {ctx.can('delivery.assign') && o.fulfillmentMethod !== 'PICKUP' && staffSelect('courier', 'Хүргэлтийн ажилтан', o.courierId)}
            </section>
          )}

          <ActionForm action={action} reset className="card grid gap-2">
            <h2>Тэмдэглэл нэмэх</h2>
            <input type="hidden" name="op" value="note" />
            <textarea className="input" name="text" required maxLength={1000} aria-label="Тэмдэглэл" />
            <label className="check"><input type="checkbox" name="public" />Харилцагчид харуулах</label>
            <Submit className="btn">Нэмэх</Submit>
          </ActionForm>

          {ctx.can('orders.update') && open && o.status !== 'COMPLETED' && (
            <details className="card">
              <summary className="cursor-pointer font-semibold">Мэдээлэл засах</summary>
              <ActionForm action={action} className="mt-3 grid gap-2">
                {hidden('edit')}
                {(['lastName', 'firstName', 'phone', 'phone2', 'email', 'city', 'district', 'khoroo', 'street', 'door', 'address', 'scheduledFor', 'transportInfo', 'customerNote'] as const).map((k) => (
                  <label key={k} className="label">{FIELDS[k]}<input className="input" name={k} defaultValue={o[k] ?? ''} /></label>
                ))}
                <Submit>Хадгалах</Submit>
              </ActionForm>
            </details>
          )}
        </div>
      </div>
    </>
  )
}
