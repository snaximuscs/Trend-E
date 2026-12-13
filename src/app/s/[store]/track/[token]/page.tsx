import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { getStore } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { fulfillmentMethod, fulfillmentStatus, orderStatus, paymentMethod, paymentRowStatus } from '@/locales/mn'
import { qpayCreds } from '@/modules/payments/qpay'
import { ActionForm, Submit } from '@/components/forms'
import { Badge } from '@/components/ui'
import { qpayCheck, qpayStart, uploadReceipt } from '../../actions'

export const metadata = { title: 'Миний захиалга', robots: { index: false, follow: false }, referrer: 'no-referrer' }

const label = (field: string, v: string | null) =>
  field === 'status' ? orderStatus[v ?? ''] : field === 'fulfillment' ? fulfillmentStatus[v ?? ''] : v

export default async function TrackOrder({ params, searchParams }: { params: Promise<{ store: string; token: string }>; searchParams: Promise<{ new?: string }> }) {
  const { store: slug, token } = await params
  const store = await getStore(slug)
  const o = await db.order.findUnique({
    where: { trackingToken: token },
    include: { items: true, payments: { orderBy: { createdAt: 'asc' } }, history: { where: { public: true }, orderBy: { createdAt: 'asc' } } },
  })
  if (!o || o.storeId !== store.id) notFound()
  const due = ['CANCELLED', 'RETURNED'].includes(o.status) ? 0 : o.total - o.paid
  const [banks, invoice, qpay, pickup] = await Promise.all([
    due > 0 && o.paymentMethod === 'BANK' ? db.bankAccount.findMany({ where: { storeId: store.id, active: true } }) : [],
    db.providerInvoice.findFirst({ where: { orderId: o.id, status: 'OPEN', expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } }),
    qpayCreds(store.id),
    o.pickupLocationId ? db.pickupLocation.findFirst({ where: { id: o.pickupLocationId, storeId: store.id } }) : null,
  ])
  const links: { name: string; link: string }[] = invoice?.links ? JSON.parse(invoice.links) : []

  return (
    <div className="wrap grid max-w-3xl gap-4 py-8">
      {(await searchParams).new && <div className="card !border-ok"><h1 className="text-ok">Захиалга амжилттай!</h1><p className="mt-1 text-sm">Энэ хуудасны холбоосыг хадгалаарай. Үүгээр захиалгаа хянана.</p></div>}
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

      {due > 0 && o.paymentMethod === 'QPAY' && (
        <div className="card grid justify-items-center gap-3 text-center">
          <h2>QPay төлбөр</h2>
          {!qpay ? <p className="text-muted">QPay одоогоор идэвхгүй байна. Дэлгүүртэй холбогдоно уу.</p> : invoice ? <>
            {invoice.qrImage && <img src={`data:image/png;base64,${invoice.qrImage}`} alt="QPay QR код" className="size-56" />}
            <div className="flex flex-wrap justify-center gap-2">{links.filter((l) => !/^\s*(javascript|data):/i.test(l.link)).map((l) => <a key={l.name} className="btn btn-sm" href={l.link}>{l.name}</a>)}</div>
            <ActionForm action={qpayCheck.bind(null, slug, token)}><Submit>Төлбөр шалгах</Submit></ActionForm>
          </> : <ActionForm action={qpayStart.bind(null, slug, token)}><Submit>QR код үүсгэх</Submit></ActionForm>}
        </div>
      )}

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
