import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { savePlan } from '../actions'

const NUM = [['priceMonthly', 'Сарын үнэ ₮'], ['priceYearly', 'Жилийн үнэ ₮'], ['trialDays', 'Туршилтын хоног'], ['graceDays', 'Хөнгөлөлтийн хоног'], ['maxProducts', 'Бараа (хоосон = ∞)'], ['maxStaff', 'Ажилтан'], ['maxMonthOrders', 'Сарын захиалга'], ['maxStorageMb', 'Зай MB']] as const

export default async function Plans() {
  await requireSuper()
  const plans = await db.subscriptionPlan.findMany({ orderBy: { priceMonthly: 'asc' } })
  return (
    <>
      <PageHead title="Багцууд" />
      <div className="grid gap-3">
        {plans.map((p) => (
          <ActionForm key={p.id} action={savePlan.bind(null, p.id)} className="card grid gap-2 sm:grid-cols-4">
            <h2 className="sm:col-span-4">{p.key}</h2>
            <label className="label">Нэр<input className="input" name="name" defaultValue={p.name} required /></label>
            {NUM.map(([k, l]) => <label key={k} className="label">{l}<input className="input" type="number" min={0} name={k} defaultValue={p[k] ?? ''} /></label>)}
            <label className="check"><input type="checkbox" name="active" defaultChecked={p.active} />Нийтэд харагдах</label>
            <div><Submit>Хадгалах</Submit></div>
          </ActionForm>
        ))}
      </div>
    </>
  )
}
