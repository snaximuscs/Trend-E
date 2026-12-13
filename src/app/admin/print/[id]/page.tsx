import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { fulfillmentMethod, paymentMethod, paymentStatus } from '@/locales/mn'
import { PrintButton } from '@/components/print-button'

export const metadata = { title: 'Хэвлэх', robots: { index: false } }

export default async function Print({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> }) {
  const ctx = await requireAdmin('orders.print')
  const o = await db.order.findFirst({ where: { id: (await params).id, storeId: ctx.storeId }, include: { items: true } })
  if (!o) notFound()
  const type = (await searchParams).type ?? 'invoice'
  const due = ['CANCELLED', 'RETURNED'].includes(o.status) ? 0 : o.total - o.paid
  const address = [o.city, o.district, o.khoroo, o.street, o.door, o.address].filter(Boolean).join(', ')
  return (
    <main className={`mx-auto bg-white p-6 text-black ${type === 'invoice' ? 'max-w-3xl' : 'max-w-sm'}`}>
      <PrintButton />
      <h1>{ctx.store.name}</h1>
      <p className="text-sm">{ctx.store.address} {ctx.store.phone}</p>
      <h2 className="mt-4">{type === 'label' ? 'Хүргэлтийн хуудас' : type === 'receipt' ? 'Баримт' : 'Нэхэмжлэх'} · {o.number}</h2>
      <p className="text-sm">{dateTime(o.createdAt)}</p>
      <p className="mt-3"><b>{o.lastName} {o.firstName}</b><br />{o.phone}{o.phone2 && `, ${o.phone2}`}<br />{fulfillmentMethod[o.fulfillmentMethod]}{address && `: ${address}`}</p>
      {o.customerNote && <p className="text-sm">Тайлбар: {o.customerNote}</p>}
      <table className="table mt-4">
        <thead><tr><th>Бараа</th><th>Тоо</th>{type !== 'label' && <th className="text-right">Дүн</th>}</tr></thead>
        <tbody>{o.items.map((i) => <tr key={i.id}><td>{i.name} {i.variant}</td><td>{i.quantity}</td>{type !== 'label' && <td className="text-right">{money(i.unitPrice * i.quantity)}</td>}</tr>)}</tbody>
      </table>
      {type === 'label' ? <p className="mt-4 text-xl font-bold">Авах төлбөр: {money(due)}</p> : (
        <div className="mt-4 text-right">
          {o.discount > 0 && <p>Хөнгөлөлт: -{money(o.discount)}</p>}
          <p>Хүргэлт: {money(o.deliveryFee)}</p>
          <p className="text-lg font-bold">Нийт: {money(o.total)}</p>
          <p>Төлсөн: {money(o.paid)} · Үлдэгдэл: {money(due)}</p>
          <p className="text-sm">{paymentMethod[o.paymentMethod]} · {paymentStatus[o.paymentStatus]}</p>
        </div>
      )}
    </main>
  )
}
