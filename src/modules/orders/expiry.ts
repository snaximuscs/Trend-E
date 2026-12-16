import { db } from '@/lib/db'
import { cancelInvoice, checkInvoice } from '@/modules/payments/qpay'
import { setOrderStatus } from './service'

/**
 * Cancels an online order that was not paid: QPay is asked once more first (a payment at the last second
 * still counts), then its invoices are closed, the stock and coupon are released and the goods are put
 * back in the cart they came from. Returns false when the order was paid or is no longer waiting.
 */
export async function expireOrder(id: string, reason = 'Төлбөрийн хугацаа дууссан') {
  const invoices = await db.providerInvoice.findMany({ where: { orderId: id, status: 'OPEN' } })
  for (const i of invoices) await checkInvoice(i.id).catch(() => false)
  const o = await db.order.findUnique({ where: { id }, include: { items: true } })
  if (!o || o.status !== 'PENDING' || o.paid > 0) return false
  for (const i of invoices) await cancelInvoice(i.id)
  // the version check makes a payment recorded in between win over the cancellation
  await setOrderStatus(o.storeId, o.id, 'CANCELLED', { name: 'Систем' }, { reason, version: o.version })

  const cart = o.cartId ? await db.cart.findFirst({ where: { id: o.cartId, storeId: o.storeId } }) : null
  if (cart) {
    const wanted = new Map<string, number>()
    for (const i of o.items) wanted.set(i.variantId, (wanted.get(i.variantId) ?? 0) + i.quantity)
    for (const [variantId, quantity] of wanted) {
      const where = { cartId_variantId: { cartId: cart.id, variantId } }
      const have = await db.cartItem.findUnique({ where })
      if (!have) await db.cartItem.create({ data: { cartId: cart.id, variantId, quantity: Math.min(quantity, 99) } })
      else if (have.saved || have.quantity < quantity) await db.cartItem.update({ where, data: { saved: false, quantity: Math.min(Math.max(have.quantity, quantity), 99) } })
    }
    await db.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } })
  }
  await db.order.update({ where: { id: o.id }, data: { cartId: null } })
  return true
}

/** Every online order whose payment time ran out. Run by the worker each minute and by the pages that show one. */
export async function expireUnpaid(where: { storeId?: string; id?: string; cartId?: string } = {}) {
  const due = await db.order.findMany({ where: { ...where, status: 'PENDING', paid: 0, payDeadline: { lt: new Date() } }, select: { id: true }, take: 50 })
  let n = 0
  for (const o of due) if (await expireOrder(o.id).catch(() => false)) n++
  return n
}
