import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { getStore } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { fulfillmentMethod, fulfillmentStatus, orderStatus, paymentMethod, paymentRowStatus } from '@/locales/mn'
import { qpayCreds } from '@/modules/payments/qpay'
import { ActionForm, Submit } from '@/components/forms'
import { Badge } from '@/components/ui'
import { Countdown, PayWatch } from '@/components/shop-client'
import { expireUnpaid } from '@/modules/orders/expiry'
import { PAY_MINUTES } from '@/modules/orders/service'
import Link from 'next/link'
import { base } from '@/lib/web'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { qpayCheck, qpayStart, uploadReceipt } from '../../actions'

export const metadata = { title: 'Миний захиалга', robots: { index: false, follow: false }, referrer: 'no-referrer' }

const label = (field: string, v: string | null) =>
  field === 'status' ? orderStatus[v ?? ''] : field === 'fulfillment' ? fulfillmentStatus[v ?? ''] : v

export default async function TrackOrder({ params, searchParams }: { params: Promise<{ store: string; token: string }>; searchParams: Promise<{ new?: string }> }) {
  const { store: slug, token } = await params
  const store = await getStore(slug)
  const load = () => db.order.findUnique({
    where: { trackingToken: token },
    include: { items: true, payments: { orderBy: { createdAt: 'asc' } }, history: { where: { public: true }, orderBy: { createdAt: 'asc' } } },
  })
  let o = await load()
  if (!o || o.storeId !== store.id) notFound()
  // time ran out while nobody was looking: close it now rather than wait for the worker
  if (o.status === 'PENDING' && o.paid === 0 && o.payDeadline && o.payDeadline < new Date() && (await expireUnpaid({ id: o.id }))) o = (await load())!
  const due = ['CANCELLED', 'RETURNED'].includes(o.status) ? 0 : o.total - o.paid
  const [banks, invoice, qpay, pickup] = await Promise.all([
    due > 0 && o.paymentMethod === 'BANK' ? db.bankAccount.findMany({ where: { storeId: store.id, active: true } }) : [],
    db.providerInvoice.findFirst({ where: { orderId: o.id, status: 'OPEN', expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } }),
    qpayCreds(store.id),
    o.pickupLocationId ? db.pickupLocation.findFirst({ where: { id: o.pickupLocationId, storeId: store.id } }) : null,
  ])
  const links: { name: string; link: string }[] = invoice?.links ? JSON.parse(invoice.links) : []
  const fresh = Boolean((await searchParams).new)
  const b = base(slug)
  // QPay orders: waiting (counting down), paid, or cancelled because the time ran out
  const waiting = o.paymentMethod === 'QPAY' && o.status === 'PENDING' && due > 0 && o.payDeadline ? o.payDeadline.getTime() : null
  const lapsed = o.paymentMethod === 'QPAY' && o.status === 'CANCELLED' && o.paid === 0 && o.payDeadline != null
  const paidOnline = o.paymentMethod === 'QPAY' && o.paid >= o.total && !['CANCELLED', 'RETURNED'].includes(o.status)

  const qpayCard = due > 0 && o.paymentMethod === 'QPAY' && !lapsed && (
    <div className="card grid justify-items-center gap-3 text-center">
      <h2>QPay төлбөр</h2>
      {!qpay ? <p className="text-muted">QPay одоогоор идэвхгүй байна. Дэлгүүртэй холбогдоно уу.</p> : invoice ? <>
        <p className="text-sm text-muted">Банкны аппаараа QR кодыг уншуулах эсвэл банкаа сонгоно уу.</p>
        {invoice.qrImage && <img src={`data:image/png;base64,${invoice.qrImage}`} alt="QPay QR код" className="size-56" />}
        <div className="flex flex-wrap justify-center gap-2">{links.filter((l) => !/^\s*(javascript|data):/i.test(l.link)).map((l) => <a key={l.name} className="btn btn-sm" href={l.link}>{l.name}</a>)}</div>
        <ActionForm action={qpayCheck.bind(null, slug, token)}><Submit>Төлбөр шалгах</Submit></ActionForm>
        {waiting && <p className="text-xs text-muted">Төлбөр ормогц энэ хуудас өөрөө шинэчлэгдэнэ.</p>}
      </> : <ActionForm action={qpayStart.bind(null, slug, token)}><Submit>QR код үүсгэх</Submit></ActionForm>}
    </div>
  )

  return (
    <div className="wrap grid max-w-3xl gap-4 py-8">
      {waiting ? <>
        <PayWatch slug={slug} token={token} until={waiting} />
        <div className="card grid gap-2 !border-warn" role="status">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="flex items-center gap-2 text-warn"><Clock size={24} />Төлбөр хүлээгдэж байна</h1>
            <Countdown to={waiting} className="display rounded-lg bg-warn/15 px-3 py-1 text-xl font-bold text-warn" />
          </div>
          <p className="text-sm">Захиалга {PAY_MINUTES} минутын дотор төлөгдвөл баталгаажна. Хугацаа дуусвал захиалга цуцлагдах ч бараанууд сагсанд тань хэвээр үлдэнэ.</p>
        </div>
        {qpayCard}
      </> : lapsed ? (
        <div className="card grid gap-2 !border-bad">
          <h1 className="flex items-center gap-2 text-bad"><XCircle size={24} />Захиалга цуцлагдлаа</h1>
          <p className="text-sm">Төлбөр хугацаандаа төлөгдөөгүй тул захиалга цуцлагдсан. Бараанууд сагсанд тань байгаа, дахин захиалж болно.</p>
          <Link href={`${b}/cart`} className="btn btn-primary w-fit">Сагс руу очих</Link>
        </div>
      ) : paidOnline ? (
        <div className="card !border-ok"><h1 className="flex items-center gap-2 text-ok"><CheckCircle2 size={24} />Захиалга амжилттай!</h1><p className="mt-1 text-sm">Төлбөр баталгаажлаа. Энэ хуудасны холбоосыг хадгалаарай. Үүгээр захиалгаа хянана.</p></div>
      ) : fresh && !['CANCELLED', 'RETURNED'].includes(o.status) && (
        <div className="card !border-ok"><h1 className="flex items-center gap-2 text-ok"><CheckCircle2 size={24} />Захиалга хүлээн авлаа</h1><p className="mt-1 text-sm">{o.paymentMethod === 'BANK' && due > 0 ? 'Доорх дансанд төлбөрөө шилжүүлж баримтаа илгээнэ үү. Төлбөр шалгагдсаны дараа захиалга баталгаажна.' : 'Энэ хуудасны холбоосыг хадгалаарай. Үүгээр захиалгаа хянана.'}</p></div>
      )}
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2>{o.number}</h2><span className="text-sm text-muted">{dateTime(o.createdAt)}</span></div>
        <div className="mt-2 flex flex-wrap gap-2"><Badge kind="order" value={o.status} /><Badge kind="payment" value={o.paymentStatus} /><Badge kind="fulfillment" value={o.fulfillmentStatus} /></div>
        <p className="mt-3 text-sm">{fulfillmentMethod[o.fulfillmentMethod]} · {paymentMethod[o.paymentMethod]}</p>
        {pickup && <p className="text-sm">{pickup.name}: {pickup.address} {pickup.hours}</p>}
        {o.fulfillmentMethod !== 'PICKUP' && <p className="text-sm">{[o.city, o.district, o.khoroo, o.street, o.door, o.address].filter(Boolean).join(', ')}</p>}
      </div>

      <div className="card text-sm">
        {o.items.map((i) => <div key={i.id} className="flex justify-between gap-3 border-b border-line py-2"><span>{i.name} {i.variant && `(${i.variant})`} × {i.quantity}</span><b>{money(i.unitPrice * i.quantity)}</b></div>)}
        <div className="mt-2 grid gap-1">
          {o.discount > 0 && <div className="flex justify-between"><span>Хөнгөлөлт</span><span>-{money(o.discount)}</span></div>}
          <div className="flex justify-between"><span>Хүргэлт</span><span>{money(o.deliveryFee)}</span></div>
          <div className="flex justify-between text-base font-bold"><span>Нийт</span><span>{money(o.total)}</span></div>
          <div className="flex justify-between"><span>Төлсөн</span><span>{money(o.paid)}</span></div>
          {due > 0 && <div className="flex justify-between font-bold"><span>Үлдэгдэл</span><span>{money(due)}</span></div>}
        </div>
      </div>

      {banks.length > 0 && (
        <div className="card grid gap-3 text-sm">
          <h2>Дансаар шилжүүлэх</h2>
          {banks.map((b) => (
            <div key={b.id} className="rounded-xl bg-tint p-3">
              <b>{b.bankName}</b> — {b.holder}
              <p className="text-lg font-bold select-all">{b.number}</p>
              {b.iban && <p className="select-all">IBAN: {b.iban}</p>}
            </div>
          ))}
          <p>Гүйлгээний утга: <b className="select-all">{o.number}</b></p>
          <ActionForm action={uploadReceipt.bind(null, slug, token)} reset className="grid gap-2 sm:grid-cols-[1fr_140px_auto] sm:items-end">
            <label className="label">Төлбөрийн баримтын зураг<input className="input" type="file" name="receipt" accept="image/*" required /></label>
            <label className="label">Дүн<input className="input" type="number" name="amount" defaultValue={due} min={1} max={due} required /></label>
            <Submit>Илгээх</Submit>
          </ActionForm>
        </div>
      )}

      {!waiting && qpayCard}

      {o.payments.length > 0 && (
        <div className="card text-sm"><h2 className="mb-1">Төлбөрийн түүх</h2>
          {o.payments.map((p) => <div key={p.id} className="flex justify-between border-b border-line py-1.5"><span>{p.type === 'REFUND' ? 'Буцаалт' : paymentMethod[p.method]} · {paymentRowStatus[p.status]}</span><span>{money(p.amount)}</span></div>)}
        </div>
      )}

      <div className="card text-sm"><h2 className="mb-1">Явц</h2>
        {o.history.map((h) => <p key={h.id} className="border-b border-line py-1.5"><span className="text-muted">{dateTime(h.createdAt)}</span> — {h.field === 'created' ? 'Захиалга үүссэн' : h.field === 'note' ? h.newValue : label(h.field, h.newValue)}</p>)}
      </div>
    </div>
  )
}
