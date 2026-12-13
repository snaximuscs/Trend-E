import { db, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { monthStart } from '@/lib/format'
import { audit, type Actor } from '@/modules/audit'

export const DEFAULT_PLANS = [
  { key: 'INTERNAL', name: 'Дотоод (хязгааргүй)', priceMonthly: 0, priceYearly: 0, maxProducts: null, maxStaff: null, maxMonthOrders: null, maxStorageMb: null, active: false },
  { key: 'FREE', name: 'Үнэгүй', priceMonthly: 0, priceYearly: 0, maxProducts: 20, maxStaff: 1, maxMonthOrders: 50, maxStorageMb: 100 },
  { key: 'STARTER', name: 'Starter', priceMonthly: 49000, priceYearly: 490000, trialDays: 14, maxProducts: 200, maxStaff: 3, maxMonthOrders: 500, maxStorageMb: 1000 },
  { key: 'PRO', name: 'Pro', priceMonthly: 149000, priceYearly: 1490000, trialDays: 14, maxProducts: 2000, maxStaff: 10, maxMonthOrders: 5000, maxStorageMb: 10000 },
  { key: 'BUSINESS', name: 'Business', priceMonthly: 399000, priceYearly: 3990000, maxProducts: null, maxStaff: null, maxMonthOrders: null, maxStorageMb: 50000 },
]

export async function subscriptionState(storeId: string, tx: Tx = db) {
  const sub = await tx.subscription.findUnique({ where: { storeId }, include: { plan: true } })
  if (!sub) return { sub: null, state: 'EXPIRED' as const }
  const now = Date.now()
  if (!sub.endsAt || sub.endsAt.getTime() >= now) return { sub, state: 'OK' as const }
  if (sub.endsAt.getTime() + sub.plan.graceDays * 86400_000 >= now) return { sub, state: 'GRACE' as const }
  return { sub, state: 'EXPIRED' as const }
}

/** Expired stores keep all data and can still read it; writes that grow the store are refused. */
export async function assertCanWrite(storeId: string, tx: Tx = db) {
  const { sub, state } = await subscriptionState(storeId, tx)
  if (state === 'EXPIRED' || !sub) throw new AppError('Үйлчилгээний багцын хугацаа дууссан байна. Сунгаж үргэлжлүүлнэ үү.', 402)
  return sub.plan
}

export async function usage(storeId: string, tx: Tx = db) {
  const [products, staff, orders, storage] = await Promise.all([
    tx.product.count({ where: { storeId, status: { not: 'ARCHIVED' } } }),
    tx.storeMember.count({ where: { storeId, disabled: false } }),
    tx.order.count({ where: { storeId, createdAt: { gte: monthStart() } } }),
    tx.mediaFile.aggregate({ where: { storeId }, _sum: { size: true } }),
  ])
  return { products, staff, orders, storageMb: Math.ceil((storage._sum.size ?? 0) / 1048576) }
}

export async function assertLimit(storeId: string, what: 'products' | 'staff' | 'orders' | 'storageMb', adding = 1, tx: Tx = db) {
  const plan = await assertCanWrite(storeId, tx)
  const max = { products: plan.maxProducts, staff: plan.maxStaff, orders: plan.maxMonthOrders, storageMb: plan.maxStorageMb }[what]
  if (max === null) return
  const used = (await usage(storeId, tx))[what]
  if (used + adding > max) {
    const label = { products: 'барааны', staff: 'ажилтны', orders: 'сарын захиалгын', storageMb: 'хадгалах зайн' }[what]
    throw new AppError(`Таны багцын ${label} хязгаар (${max}) хүрсэн байна.`, 402)
  }
}

/** Manual activation / renewal / plan change by the platform administrator. */
export async function activatePlan(actor: Actor, storeId: string, planKey: string, cycle: 'MONTHLY' | 'YEARLY') {
  const plan = await db.subscriptionPlan.findUniqueOrThrow({ where: { key: planKey } })
  const current = await db.subscription.findUnique({ where: { storeId } })
  const amount = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly
  // renewing the same plan extends from the current end date
  const from = current && current.planId === plan.id && current.endsAt && current.endsAt > new Date() ? current.endsAt : new Date()
  const endsAt = plan.key === 'INTERNAL' || plan.key === 'FREE' ? null : new Date(from)
  if (endsAt) endsAt.setUTCMonth(endsAt.getUTCMonth() + (cycle === 'YEARLY' ? 12 : 1))
  const data = { planId: plan.id, cycle, status: 'ACTIVE', endsAt }
  await db.$transaction(async (tx) => {
    await tx.subscription.upsert({ where: { storeId }, create: { storeId, ...data }, update: data })
    const requested = await tx.billingInvoice.findFirst({ where: { storeId, planKey, cycle, status: 'OPEN' } })
    if (amount > 0 && !requested) {
      await tx.billingInvoice.create({
        data: { storeId, planKey, cycle, amount, number: `INV-${Date.now().toString(36).toUpperCase()}-${storeId.slice(-4)}` },
      })
    }
    await audit(actor, { storeId, action: 'subscription.activate', entity: 'Subscription', detail: { planKey, cycle, endsAt } }, tx)
  })
}

export async function markInvoicePaid(actor: Actor, id: string, method: string) {
  const done = await db.billingInvoice.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'PAID', paidAt: new Date(), method } })
  if (!done.count) throw new AppError('Нэхэмжлэх аль хэдийн хаагдсан байна.')
  await audit(actor, { action: 'invoice.paid', entity: 'BillingInvoice', entityId: id, detail: { method } })
}
