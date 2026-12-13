import Link from 'next/link'
import { db } from '@/lib/db'
import { money } from '@/lib/format'

export default async function Pricing() {
  const plans = await db.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceMonthly: 'asc' } })
  return (
    <>
      <h1 className="mb-5 text-center">Үнэ, багц</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => (
          <div key={p.id} className="card grid content-start gap-2">
            <h2>{p.name}</h2>
            <p className="text-2xl font-extrabold">{money(p.priceMonthly)}<span className="text-sm text-muted"> / сар</span></p>
            <p className="text-sm text-muted">{money(p.priceYearly)} / жил</p>
            <ul className="text-sm"><li>Бараа: {p.maxProducts ?? 'хязгааргүй'}</li><li>Ажилтан: {p.maxStaff ?? 'хязгааргүй'}</li><li>Сарын захиалга: {p.maxMonthOrders ?? 'хязгааргүй'}</li><li>Зай: {p.maxStorageMb ? `${p.maxStorageMb} MB` : 'хязгааргүй'}</li></ul>
            {p.trialDays > 0 && <p className="badge badge-ok w-fit">{p.trialDays} хоног туршина</p>}
            <Link className="btn btn-primary" href="/saas/register">Сонгох</Link>
          </div>
        ))}
      </div>
    </>
  )
}
