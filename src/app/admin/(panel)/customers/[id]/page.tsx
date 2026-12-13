import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { paymentMethod, paymentRowStatus } from '@/locales/mn'
import { ActionForm, Submit } from '@/components/forms'
import { Badge, PageHead } from '@/components/ui'
import { customerAction } from '../../actions'

export default async function Customer({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin('customers.view')
  const c = await db.customer.findFirst({
    where: { id: (await params).id, storeId: ctx.storeId },
    include: { addresses: true, orders: { orderBy: { createdAt: 'desc' }, include: { payments: true } } },
  })
  if (!c) notFound()
  const action = customerAction.bind(null, ctx.storeId, c.id)
  return (
    <>
      <PageHead title={`${c.lastName} ${c.firstName}`}><a className="btn" href={`tel:${c.phone}`}>Залгах {c.phone}</a></PageHead>
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-4">
          <section className="card scroll"><h2 className="mb-2">Захиалгын түүх</h2>
            <table className="table"><tbody>{c.orders.map((o) => <tr key={o.id}><td><Link className="text-primary" href={`/admin/orders/${o.id}`}>{o.number}</Link></td><td>{dateTime(o.createdAt)}</td><td><Badge kind="order" value={o.status} /></td><td><Badge kind="payment" value={o.paymentStatus} /></td><td className="text-right">{money(o.total)}</td></tr>)}</tbody></table>
          </section>
          <section className="card text-sm"><h2 className="mb-2">Төлбөрийн түүх</h2>
            {c.orders.flatMap((o) => o.payments.map((p) => <p key={p.id} className="border-b border-line py-1">{dateTime(p.createdAt)} · {o.number} · {p.type === 'REFUND' ? 'Буцаалт' : paymentMethod[p.method]} · {money(p.amount)} · {paymentRowStatus[p.status]}</p>))}
          </section>
        </div>
        <div className="grid content-start gap-4">
          <ActionForm action={action} className="card grid gap-2">
            <h2>Мэдээлэл</h2>
            <label className="label">Овог<input className="input" name="lastName" defaultValue={c.lastName} /></label>
            <label className="label">Нэр<input className="input" name="firstName" defaultValue={c.firstName} /></label>
            <label className="label">И-мэйл<input className="input" type="email" name="email" defaultValue={c.email ?? ''} /></label>
            <label className="label">Шошго<input className="input" name="tags" defaultValue={c.tags ?? ''} placeholder="VIP, бөөний" /></label>
            <label className="label">Дотоод тэмдэглэл<textarea className="input" name="note" defaultValue={c.note ?? ''} /></label>
            {ctx.can('customers.manage') && <Submit>Хадгалах</Submit>}
          </ActionForm>
          <section className="card text-sm"><h2 className="mb-2">Хаяг</h2>{c.addresses.length ? c.addresses.map((a) => <p key={a.id}>{[a.city, a.district, a.khoroo, a.street, a.door, a.detail].filter(Boolean).join(', ')}</p>) : <p className="text-muted">Хадгалсан хаяг алга.</p>}</section>
          {ctx.can('customers.manage') && (
            <ActionForm action={action} confirm="Давхардсан бүртгэлийн захиалгуудыг энд нэгтгэж, тэр бүртгэлийг устгана. Буцаах боломжгүй. Үргэлжлүүлэх үү?" className="card grid gap-2">
              <h2>Давхардсан бүртгэл нэгтгэх</h2><input type="hidden" name="op" value="merge" />
              <label className="label">Нөгөө бүртгэлийн утас<input className="input" name="phone" required /></label>
              <Submit className="btn btn-danger">Нэгтгэх</Submit>
            </ActionForm>
          )}
        </div>
      </div>
    </>
  )
}
