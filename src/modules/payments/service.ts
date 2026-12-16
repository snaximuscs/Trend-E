import { db, isUniqueError, transaction, type Tx } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { money } from '@/lib/format'
import { paymentStatus as P } from '@/locales/mn'
import { audit, type Actor } from '@/modules/audit'
import { history, lockOrder } from '@/modules/orders/service'
import { notifyStore } from '@/modules/notifications/service'

export function statusFor(total: number, paid: number, refunded: number) {
  if (refunded > 0) return refunded >= paid ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
  if (paid >= total) return 'PAID'
  return paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID'
}

/** The order totals are always re-derived from confirmed ledger rows. */
async function recalc(tx: Tx, order: { id: string; storeId: string; total: number; status: string; paymentStatus: string; cartId?: string | null; payDeadline?: Date | null }, actor: Actor, reason?: string | null, failed = false) {
  const rows = await tx.payment.findMany({ where: { orderId: order.id, status: 'CONFIRMED' } })
  const paid = rows.filter((r) => r.type === 'PAYMENT').reduce((a, r) => a + r.amount, 0)
  const refunded = rows.filter((r) => r.type === 'REFUND').reduce((a, r) => a + r.amount, 0)
  let paymentStatus = statusFor(order.total, paid, refunded)
  if (failed && paymentStatus === 'UNPAID') paymentStatus = 'FAILED'
  // an online order paid in full is confirmed at once and stops counting down
  const confirm = paymentStatus === 'PAID' && order.payDeadline != null && order.status === 'PENDING'
  await tx.order.update({ where: { id: order.id }, data: { paid, refunded, paymentStatus, ...(paymentStatus === 'PAID' ? { payDeadline: null, cartId: null } : {}), ...(confirm ? { status: 'CONFIRMED' } : {}) } })
  if (paymentStatus !== order.paymentStatus) await history(tx, order, actor, 'payment', P[order.paymentStatus], P[paymentStatus], reason, true)
  if (confirm) await history(tx, order, actor, 'status', order.status, 'CONFIRMED', null, true)
  if (paymentStatus === 'PAID' && order.cartId) await settleCart(tx, order.id, order.cartId)
}

/** The bought goods leave the cart only once they are paid for; anything added since stays. */
async function settleCart(tx: Tx, orderId: string, cartId: string) {
  const bought = new Map<string, number>()
  for (const i of await tx.orderItem.findMany({ where: { orderId } })) bought.set(i.variantId, (bought.get(i.variantId) ?? 0) + i.quantity)
  for (const [variantId, qty] of bought) {
    const line = await tx.cartItem.findUnique({ where: { cartId_variantId: { cartId, variantId } } })
    if (!line || line.saved) continue
    if (line.quantity <= qty) await tx.cartItem.delete({ where: { id: line.id } })
    else await tx.cartItem.update({ where: { id: line.id }, data: { quantity: line.quantity - qty } })
  }
  await tx.cart.updateMany({ where: { id: cartId }, data: { coupon: null } })
}

export async function recordPayment(
  storeId: string, orderId: string, actor: Actor,
  input: { type: 'PAYMENT' | 'REFUND'; method: string; amount: number; note?: string | null; reference?: string | null; idempotencyKey?: string },
  tx?: Tx,
) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new AppError('Дүн буруу байна.')
  const run = async (t: Tx) => {
    const o = await lockOrder(t, storeId, orderId)
    if (input.idempotencyKey && (await t.payment.findUnique({ where: { storeId_idempotencyKey: { storeId, idempotencyKey: input.idempotencyKey } } }))) return
    if (input.type === 'PAYMENT') {
      if (['CANCELLED', 'RETURNED'].includes(o.status)) throw new AppError('Цуцлагдсан захиалгад төлбөр бүртгэхгүй.')
      if (input.amount > o.total - o.paid) throw new AppError(`Үлдэгдэл ${money(o.total - o.paid)}-өөс их дүн оруулах боломжгүй.`)
    } else if (input.amount > o.paid - o.refunded) {
      throw new AppError(`Буцаах боломжтой дүн ${money(o.paid - o.refunded)}.`)
    }
    await t.payment.create({ data: { ...input, storeId, orderId, userId: actor.userId, status: 'CONFIRMED', confirmedAt: new Date() } })
    await recalc(t, o, actor, input.note)
    await history(t, o, actor, input.type === 'REFUND' ? 'refund' : 'receipt', null, money(input.amount), input.note)
    await audit(actor, { storeId, action: input.type === 'REFUND' ? 'payment.refund' : 'payment.record', entity: 'Order', entityId: orderId, detail: { amount: input.amount, method: input.method } }, t)
  }
  try {
    return await (tx ? run(tx) : transaction(run))
  } catch (e) {
    if (isUniqueError(e)) return
    throw e
  }
}

/** Customer says they transferred the money and attaches proof. It counts only after staff confirm. */
export async function submitReceipt(storeId: string, orderId: string, amount: number, receiptId: string) {
  const o = await db.order.findFirst({ where: { id: orderId, storeId } })
  if (!o) throw notFound('Захиалга')
  if (['CANCELLED', 'RETURNED'].includes(o.status) || o.paid >= o.total) throw new AppError('Энэ захиалгад төлбөр хүлээгдээгүй байна.')
  if (!Number.isInteger(amount) || amount <= 0 || amount > o.total - o.paid) throw new AppError('Дүн буруу байна.')
  if ((await db.payment.count({ where: { orderId, status: 'PENDING' } })) >= 3) throw new AppError('Өмнөх баримтыг шалгаж байна.')
  await db.payment.create({ data: { storeId, orderId, method: 'BANK', amount, receiptId, status: 'PENDING' } })
  await notifyStore(storeId, 'payment.receipt', `${o.number}: төлбөрийн баримт ирлээ`, `/admin/orders/${o.id}`)
}

export async function reviewPayment(storeId: string, paymentId: string, actor: Actor, approve: boolean, note?: string) {
  await transaction(async (tx) => {
    const p = await tx.payment.findFirst({ where: { id: paymentId, storeId } })
    if (!p) throw notFound('Төлбөр')
    const o = await lockOrder(tx, storeId, p.orderId)
    const done = await tx.payment.updateMany({
      where: { id: paymentId, status: 'PENDING' },
      data: { status: approve ? 'CONFIRMED' : 'REJECTED', confirmedAt: new Date(), userId: actor.userId, note },
    })
    if (!done.count) throw new AppError('Энэ төлбөрийг аль хэдийн шийдвэрлэсэн байна.', 409)
    if (approve && p.amount > o.total - o.paid) throw new AppError('Баталгаажуулах дүн үлдэгдлээс их байна.')
    await recalc(tx, o, actor, note, !approve)
    await audit(actor, { storeId, action: approve ? 'payment.confirm' : 'payment.reject', entity: 'Payment', entityId: paymentId, detail: { amount: p.amount } }, tx)
  })
}
