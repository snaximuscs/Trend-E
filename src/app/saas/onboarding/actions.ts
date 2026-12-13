'use server'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { rateLimit } from '@/lib/rate-limit'
import { act, actorOf, requireUser, setCookie, STORE_COOKIE, str, type ActionState } from '@/lib/web'
import { getSetting } from '@/modules/platform/service'
import { createStore } from '@/modules/stores/service'

export async function createMyStore(_: ActionState, fd: FormData): Promise<ActionState> {
  let slug = ''
  const state = await act(async () => {
    const user = await requireUser('/saas/onboarding')
    if ((await getSetting('signup.enabled')) !== 'true') throw new AppError('Шинэ дэлгүүрийн бүртгэл одоогоор хаалттай байна.')
    await rateLimit(`onboard:${user.id}`, 5, 3600)
    if ((await db.storeMember.count({ where: { userId: user.id, role: { key: 'STORE_OWNER' } } })) >= 3) throw new AppError('Нэг хэрэглэгч 3 хүртэл дэлгүүр нээнэ.')
    // only free or trial plans can be self-activated; paid ones start after an invoice is paid
    const plan = await db.subscriptionPlan.findFirst({ where: { key: str(fd, 'plan'), active: true, OR: [{ priceMonthly: 0 }, { trialDays: { gt: 0 } }] } })
    if (!plan) throw new AppError('Багц сонгоно уу.')
    const store = await createStore(await actorOf(user), { name: str(fd, 'name'), slug: str(fd, 'slug'), ownerId: user.id, planKey: plan.key, categories: !!fd.get('categories') })
    slug = store.slug
    await setCookie(STORE_COOKIE, slug, 365 * 86400)
  })
  if (slug) redirect('/admin/dashboard')
  return state
}
