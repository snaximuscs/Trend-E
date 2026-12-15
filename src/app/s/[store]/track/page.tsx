import Link from 'next/link'
import { Smartphone } from 'lucide-react'
import { db } from '@/lib/db'
import { base, getStore, verifiedPhone, verifyHref } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { ActionForm, Submit } from '@/components/forms'
import { Badge } from '@/components/ui'
import { findOrder } from '../actions'

export const metadata = { title: 'Захиалга шалгах', robots: { index: false } }

export default async function Track({ params }: { params: Promise<{ store: string }> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  const b = base(slug)
  // orders are listed by phone only after the visitor proved that phone by SMS
  const phone = await verifiedPhone()
  const orders = phone ? await db.order.findMany({ where: { storeId: store.id, phone }, orderBy: { createdAt: 'desc' }, take: 50 }) : []

  return (
    <div className="wrap grid max-w-3xl gap-6 py-10">
      <div>
        <p className="num">ЗАХИАЛГА</p>
        <h1 className="!text-3xl font-extrabold">Захиалга шалгах</h1>
      </div>

      <section className="panel grid gap-4 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-lime text-night"><Smartphone size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="!text-lg font-bold">Утасны дугаараар</h2>
            <p className="text-sm text-muted">{phone ? <><b className="tracking-wider text-ink">{phone}</b> дугаартай бүх захиалга</> : 'Утасаа SMS-ээр баталгаажуулаад бүх захиалгаа харна.'}</p>
          </div>
          {phone
            ? <Link href={`${b}/verify-phone?change=1&next=${encodeURIComponent(`${b}/track`)}`} className="text-sm text-primary hover:underline">Өөр дугаар</Link>
            : <Link href={verifyHref(`${b}/track`)} className="btn btn-primary !rounded-full">Утасаар харах</Link>}
        </div>
        {phone && !orders.length && <p className="rounded-xl bg-bg p-4 text-sm text-muted">Энэ дугаараар захиалга олдсонгүй.</p>}
        {orders.length > 0 && (
          <div className="grid gap-2">
            {orders.map((o) => (
              <Link key={o.id} href={`${b}/track/${o.trackingToken}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 transition-colors hover:border-primary">
                <div><b>{o.number}</b><p className="text-xs text-muted">{dateTime(o.createdAt)}</p></div>
                <div className="flex flex-wrap gap-2"><Badge kind="order" value={o.status} /><Badge kind="payment" value={o.paymentStatus} /></div>
                <b>{money(o.total)}</b>
              </Link>
            ))}
          </div>
        )}
      </section>

      <ActionForm action={findOrder.bind(null, slug)} className="panel grid gap-3 p-6 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <h2 className="!text-lg font-bold sm:col-span-3">Захиалгын дугаараар</h2>
        <label className="label">Захиалгын дугаар<input className="input" name="number" required placeholder="TRD-2026-000001" /></label>
        <label className="label">Захиалгад өгсөн утас<input className="input" name="phone" required inputMode="tel" /></label>
        <Submit className="btn !rounded-full">Шалгах</Submit>
      </ActionForm>
    </div>
  )
}
