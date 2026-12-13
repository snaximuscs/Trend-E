import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { date, money } from '@/lib/format'
import { subscriptionState, usage } from '@/modules/subscriptions/service'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { requestPlan } from './actions'

export default async function Subscription() {
  const ctx = await requireAdmin('billing.manage')
  const [{ sub, state }, used, plans, invoices] = await Promise.all([
    subscriptionState(ctx.storeId), usage(ctx.storeId),
    db.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceMonthly: 'asc' } }),
    db.billingInvoice.findMany({ where: { storeId: ctx.storeId }, orderBy: { createdAt: 'desc' } }),
  ])
  const of = (v: number, max: number | null | undefined) => `${v} / ${max ?? '∞'}`
  return (
    <>
      <PageHead title="Үйлчилгээний багц" />
      <div className="card">
        <h2>{sub?.plan.name ?? 'Багцгүй'} <span className={`badge ${state === 'OK' ? 'badge-ok' : 'badge-bad'}`}>{state === 'OK' ? (sub?.status === 'TRIAL' ? 'Туршилт' : 'Идэвхтэй') : state === 'GRACE' ? 'Хөнгөлөлтийн хугацаа' : 'Дууссан'}</span></h2>
        <p className="text-sm text-muted">Дуусах: {sub?.endsAt ? date(sub.endsAt) : 'хугацаагүй'}</p>
        <p className="mt-2 text-sm">Бараа {of(used.products, sub?.plan.maxProducts)} · Ажилтан {of(used.staff, sub?.plan.maxStaff)} · Энэ сарын захиалга {of(used.orders, sub?.plan.maxMonthOrders)} · Хадгалах зай {of(used.storageMb, sub?.plan.maxStorageMb)} MB</p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => (
          <div key={p.id} className="card grid content-start gap-1 text-sm">
            <h2>{p.name}</h2><p className="text-lg font-bold">{money(p.priceMonthly)} <span className="text-xs text-muted">/ сар</span></p><p>{money(p.priceYearly)} / жил</p>
            <p>{p.maxProducts ?? '∞'} бараа · {p.maxStaff ?? '∞'} ажилтан · {p.maxMonthOrders ?? '∞'} захиалга/сар</p>
            <ActionForm action={requestPlan.bind(null, ctx.storeId, p.key)} className="mt-2 flex gap-2">
              <select className="input !min-h-8" name="cycle" aria-label="Хугацаа"><option value="MONTHLY">Сараар</option><option value="YEARLY">Жилээр</option></select>
              <Submit className="btn btn-sm">{sub?.planId === p.id ? 'Сунгах' : 'Сонгох'}</Submit>
            </ActionForm>
          </div>
        ))}
      </div>
      <div className="card scroll mt-4"><h2 className="mb-2">Нэхэмжлэх, төлбөрийн түүх</h2>
        <table className="table"><tbody>{invoices.map((i) => <tr key={i.id}><td>{i.number}</td><td>{date(i.createdAt)}</td><td>{i.planKey} · {i.cycle === 'YEARLY' ? 'жил' : 'сар'}</td><td>{money(i.amount)}</td><td>{i.status === 'PAID' ? `Төлсөн ${date(i.paidAt)}` : i.status === 'OPEN' ? 'Төлөгдөөгүй' : 'Хүчингүй'}</td></tr>)}</tbody></table>
        {!invoices.length && <p className="text-sm text-muted">Нэхэмжлэх алга.</p>}
      </div>
    </>
  )
}
