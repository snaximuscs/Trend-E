'use server'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { act, requireAdmin, str, type ActionState } from '@/lib/web'
import { audit } from '@/modules/audit'

/** Creates an invoice. The platform administrator activates the plan after the money arrives. */
export async function requestPlan(storeId: string, planKey: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('billing.manage', storeId)
    const plan = await db.subscriptionPlan.findFirst({ where: { key: planKey, active: true } })
    if (!plan) throw new AppError('Багц олдсонгүй.')
    const cycle = str(fd, 'cycle') === 'YEARLY' ? 'YEARLY' : 'MONTHLY'
    const amount = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly
    if (!amount) throw new AppError('Үнэгүй багц руу шилжих бол платформын админд хандана уу.')
    await db.billingInvoice.updateMany({ where: { storeId, status: 'OPEN' }, data: { status: 'VOID' } })
    const invoice = await db.billingInvoice.create({ data: { storeId, planKey, cycle, amount, number: `INV-${Date.now().toString(36).toUpperCase()}-${storeId.slice(-4)}` } })
    await audit(ctx.actor, { storeId, action: 'subscription.request', entity: 'BillingInvoice', entityId: invoice.id, detail: { planKey, cycle } })
    revalidatePath('/admin', 'layout')
    return `Нэхэмжлэх ${invoice.number} үүслээ. Төлбөр баталгаажмагц багц идэвхжинэ.`
  })
}
