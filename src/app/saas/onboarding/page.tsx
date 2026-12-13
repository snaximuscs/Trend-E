import { db } from '@/lib/db'
import { requireUser } from '@/lib/web'
import { money } from '@/lib/format'
import { getSetting } from '@/modules/platform/service'
import { ActionForm, Submit } from '@/components/forms'
import { createMyStore } from './actions'

export default async function Onboarding() {
  await requireUser('/saas/onboarding')
  if ((await getSetting('signup.enabled')) !== 'true') return <p className="card mx-auto max-w-lg text-center">Шинэ дэлгүүрийн бүртгэл одоогоор хаалттай. {await getSetting('support.contact')}</p>
  const plans = await db.subscriptionPlan.findMany({ where: { active: true, OR: [{ priceMonthly: 0 }, { trialDays: { gt: 0 } }] }, orderBy: { priceMonthly: 'asc' } })
  return (
    <ActionForm action={createMyStore} className="card mx-auto grid max-w-lg gap-3">
      <h1>Дэлгүүрээ үүсгэх</h1>
      <label className="label">Дэлгүүрийн нэр<input className="input" name="name" required maxLength={60} /></label>
      <label className="label">Холбоос (латин үсгээр)<input className="input" name="slug" pattern="[a-z0-9\-]{2,60}" placeholder="minii-delguur" /></label>
      <label className="label">Багц<select className="input" name="plan">{plans.map((p) => <option key={p.id} value={p.key}>{p.name} — {p.trialDays ? `${p.trialDays} хоног үнэгүй, дараа нь ${money(p.priceMonthly)}/сар` : 'үнэгүй'}</option>)}</select></label>
      <label className="check"><input type="checkbox" name="categories" defaultChecked />Үндсэн ангиллуудыг үүсгэх</label>
      <Submit>Дэлгүүр нээх</Submit>
    </ActionForm>
  )
}
