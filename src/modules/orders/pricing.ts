import { db, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'

export type Method = 'PICKUP' | 'DELIVERY' | 'INTERCITY'

/** Delivery fee from the store's zones. A district row beats the city-wide row. */
export async function deliveryFee(storeId: string, method: Method, city: string | null, district: string | null, subtotal: number, tx: Tx = db) {
  if (method === 'PICKUP') return { fee: 0, eta: null as string | null }
  const zones = await tx.deliveryZone.findMany({ where: { storeId, method, active: true, city: city ?? '' } })
  const zone = zones.find((z) => z.district === (district ?? '')) ?? zones.find((z) => z.district === '')
  if (!zone) throw new AppError('Энэ чиглэлд хүргэлтийн тариф тохируулаагүй байна. Дэлгүүртэй холбогдоно уу.')
  const store = await tx.store.findUniqueOrThrow({ where: { id: storeId } })
  const free = method === 'DELIVERY' && store.freeShippingFrom !== null && subtotal >= store.freeShippingFrom
  return { fee: free ? 0 : zone.fee, eta: zone.eta }
}

/** Validates a coupon and returns the amount it takes off. Call inside the order transaction. */
export async function applyCoupon(
  storeId: string, code: string, subtotal: number, fee: number,
  customerId: string | null, tx: Tx = db,
) {
  const c = await tx.coupon.findUnique({ where: { storeId_code: { storeId, code: code.trim().toUpperCase() } } })
  const now = new Date()
  const bad = (m = 'Купон хүчингүй байна.'): never => { throw new AppError(m) }
  if (!c || !c.active) return bad()
  if (c.startsAt && c.startsAt > now) bad('Купоны хугацаа эхлээгүй байна.')
  if (c.endsAt && c.endsAt.getTime() + 86400_000 < now.getTime()) bad('Купоны хугацаа дууссан байна.')
  if (subtotal < c.minTotal) bad(`Энэ купон ${c.minTotal} ₮-өөс дээш захиалгад хүчинтэй.`)
  if (c.usageLimit !== null && c.used >= c.usageLimit) bad('Купоны ашиглах эрх дууссан байна.')
  if (customerId) {
    if (c.perCustomer !== null && (await tx.couponRedemption.count({ where: { couponId: c.id, customerId } })) >= c.perCustomer) {
      bad('Та энэ купоныг ашиглах дээд тоонд хүрсэн байна.')
    }
    if (c.firstOrder && (await tx.order.count({ where: { storeId, customerId, status: { not: 'CANCELLED' } } }))) {
      bad('Энэ купон зөвхөн анхны захиалгад хүчинтэй.')
    }
  }
  let amount = c.type === 'PERCENT' ? Math.floor((subtotal * Math.min(c.value, 100)) / 100)
    : c.type === 'FIXED' ? c.value
    : fee
  if (c.maxDiscount !== null) amount = Math.min(amount, c.maxDiscount)
  amount = Math.min(amount, c.type === 'FREE_SHIPPING' ? fee : subtotal)
  return { coupon: c, amount }
}
