import { z } from 'zod'
import { db, isUniqueError, transaction, type Tx } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { phoneMn } from '@/lib/format'
import { randomToken } from '@/lib/crypto'
import { fulfillmentStatus as F, orderStatus as S } from '@/locales/mn'
import type { Actor } from '@/modules/audit'
import { assertLimit } from '@/modules/subscriptions/service'
import { currentPrice, variantLabel } from '@/modules/products/service'
import { moveStock } from '@/modules/inventory/service'
import { notifyStore } from '@/modules/notifications/service'
import { applyCoupon, deliveryFee } from './pricing'

const opt = (max = 200) => z.string().trim().max(max).optional().transform((v) => v || null)
const phone = z.string().transform((v, ctx) => {
  const p = phoneMn(v)
  if (!p) ctx.addIssue({ code: 'custom', message: 'Утасны дугаар 8 оронтой байна.' })
  return p ?? ''
})

export const checkoutSchema = z.object({
  lastName: z.string().trim().max(60).default(''),
  firstName: z.string().trim().min(1, 'Нэрээ оруулна уу.').max(60),
  phone,
  phone2: z.string().optional().transform((v) => (v ? phoneMn(v) : null)),
  email: z.string().trim().email('И-мэйл хаяг буруу байна.').or(z.literal('')).optional().transform((v) => v || null),
  fulfillmentMethod: z.enum(['PICKUP', 'DELIVERY', 'INTERCITY']),
  city: opt(60), district: opt(60), khoroo: opt(60), street: opt(), door: opt(60), address: opt(500),
  customerNote: opt(500),
  pickupLocationId: opt(40), scheduledFor: opt(40), transportInfo: opt(200),
  paymentMethod: z.enum(['CASH', 'BANK', 'COD', 'PICKUP', 'QPAY']),
  coupon: opt(40),
})
export type CheckoutInput = z.input<typeof checkoutSchema>
/** Minutes a QPay order waits for its payment before it is cancelled. */
export const PAY_MINUTES = 30
export type Line = { variantId: string; quantity: number }

export async function history(tx: Tx, o: { id: string; storeId: string }, actor: Actor, field: string, oldValue: unknown, newValue: unknown, reason?: string | null, isPublic = false) {
  await tx.orderHistory.create({
    data: {
      orderId: o.id, storeId: o.storeId, userId: actor.userId, actor: actor.name, field, reason, public: isPublic,
      oldValue: oldValue == null ? null : String(oldValue), newValue: newValue == null ? null : String(newValue),
    },
  })
}

function assertAddress(d: z.output<typeof checkoutSchema>) {
  if (d.fulfillmentMethod === 'DELIVERY' && (!d.city || !d.district || !d.khoroo || !(d.street || d.address))) {
    throw new AppError('Хүргэлтийн хаягаа бүрэн оруулна уу (хот, дүүрэг, хороо, байр).')
  }
  if (d.fulfillmentMethod === 'INTERCITY' && (!d.city || !d.district)) throw new AppError('Аймаг, сумаа оруулна уу.')
}

export async function placeOrder(
  storeId: string,
  input: CheckoutInput,
  lines: Line[],
  opts: { idempotencyKey: string; actor: Actor; userId?: string | null; source?: string; cartId?: string; manual?: boolean },
) {
  const d = checkoutSchema.parse(input)
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(opts.idempotencyKey)) throw new AppError('Хуудсаа дахин ачаална уу.')
  const prior = await db.order.findUnique({ where: { storeId_idempotencyKey: { storeId, idempotencyKey: opts.idempotencyKey } } })
  if (prior) return prior

  const wanted = new Map<string, number>()
  for (const l of lines) wanted.set(l.variantId, (wanted.get(l.variantId) ?? 0) + l.quantity)
  if (!wanted.size || wanted.size > 100 || [...wanted.values()].some((q) => !Number.isInteger(q) || q < 1 || q > 999)) {
    throw new AppError('Сагс хоосон эсвэл тоо ширхэг буруу байна.')
  }
  assertAddress(d)

  const store = await db.store.findUniqueOrThrow({ where: { id: storeId } })
  // paid online: the cart is kept until the money arrives, so an unpaid order costs the shopper nothing
  const online = d.paymentMethod === 'QPAY' && !opts.manual
  if (store.status !== 'ACTIVE') throw new AppError('Дэлгүүр түр хаалттай байна.', 403)
  if (!opts.manual) {
    const provider = await db.paymentProvider.findUnique({ where: { storeId_key: { storeId, key: d.paymentMethod } } })
    if (!provider?.enabled) throw new AppError('Энэ төлбөрийн хэлбэр идэвхгүй байна.')
    if (d.paymentMethod === 'COD' && d.fulfillmentMethod === 'PICKUP') throw new AppError('Очиж авах үед хүргэлтийн төлбөр сонгох боломжгүй.')
  }

  try {
    const order = await transaction(async (tx) => {
      // Incrementing the store counter first takes a row lock: order creation per store is serialised,
      // which keeps numbering, coupon usage and plan limits consistent.
      const counter = await tx.storeCounter.update({ where: { storeId_key: { storeId, key: 'order' } }, data: { value: { increment: 1 } } })
      await assertLimit(storeId, 'orders', 1, tx)
      if (d.pickupLocationId && !(await tx.pickupLocation.findFirst({ where: { id: d.pickupLocationId, storeId, active: true } }))) {
        throw notFound('Ирж авах цэг')
      }

      const items = []
      let subtotal = 0
      for (const [variantId, quantity] of wanted) {
        const v = await tx.productVariant.findFirst({
          where: { id: variantId, storeId, active: true, product: { status: 'ACTIVE' } },
          include: { product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } }, inventory: { orderBy: { quantity: 'desc' } } },
        })
        if (!v) throw new AppError('Сагсанд байгаа зарим бараа зарагдахаа больсон байна.', 409)
        const { price } = currentPrice(v.product, v.price)
        subtotal += price * quantity

        // take from the fullest warehouses first
        let left = quantity
        const take: [string, number][] = []
        for (const stock of v.inventory) {
          const n = Math.min(left, Math.max(0, stock.quantity))
          if (n) take.push([stock.warehouseId, n]), (left -= n)
        }
        if (left) {
          if (!store.allowNegativeStock) throw new AppError(`"${v.product.name}" барааны үлдэгдэл хүрэлцэхгүй байна.`, 409)
          const w = await tx.warehouse.findFirstOrThrow({ where: { storeId }, orderBy: { isDefault: 'desc' } })
          const same = take.find((t) => t[0] === w.id)
          if (same) same[1] += left
          else take.push([w.id, left])
        }
        for (const [warehouseId, n] of take) {
          items.push({
            storeId, productId: v.productId, variantId, warehouseId, quantity: n, name: v.product.name,
            variant: variantLabel(v) || null, sku: v.sku, imageId: v.imageId ?? v.product.images[0]?.mediaId ?? null,
            unitPrice: price, unitCost: v.cost,
          })
        }
        await tx.product.update({ where: { id: v.productId }, data: { soldCount: { increment: quantity } } })
      }

      const customer = await tx.customer.upsert({
        where: { storeId_phone: { storeId, phone: d.phone } },
        // a guest must not be able to rewrite an existing customer's name or account link
        update: {},
        create: { storeId, phone: d.phone, firstName: d.firstName, lastName: d.lastName, email: d.email, userId: opts.userId },
      })
      if (opts.userId && !customer.userId) await tx.customer.update({ where: { id: customer.id }, data: { userId: opts.userId } })

      const { fee } = await deliveryFee(storeId, d.fulfillmentMethod, d.city, d.district, subtotal, tx)
      const coupon = d.coupon ? await applyCoupon(storeId, d.coupon, subtotal, fee, customer.id, tx) : null
      const discount = coupon?.amount ?? 0
      const number = `${orderPrefix(store.slug)}-${new Date(Date.now() + 8 * 3600_000).getUTCFullYear()}-${String(counter.value).padStart(6, '0')}`
      const { coupon: _c, ...fields } = d

      const created = await tx.order.create({
        data: {
          ...fields, storeId, number, trackingToken: randomToken(), idempotencyKey: opts.idempotencyKey,
          customerId: customer.id, userId: opts.userId, source: opts.source ?? 'WEBSITE',
          subtotal, discount, deliveryFee: fee, total: subtotal + fee - discount, couponCode: coupon?.coupon.code,
          ...(online ? { payDeadline: new Date(Date.now() + PAY_MINUTES * 60_000), cartId: opts.cartId ?? null } : {}),
          items: { create: items },
        },
      })

      for (const i of items) {
        await moveStock(tx,
          { storeId, variantId: i.variantId, warehouseId: i.warehouseId, change: -i.quantity, reason: 'Захиалгын нөөц', orderId: created.id, userId: opts.actor.userId },
          { allowNegative: store.allowNegativeStock, reserve: i.quantity })
      }
      if (coupon) {
        await tx.coupon.update({ where: { id: coupon.coupon.id }, data: { used: { increment: 1 } } })
        await tx.couponRedemption.create({ data: { storeId, couponId: coupon.coupon.id, customerId: customer.id, orderId: created.id, amount: discount } })
      }
      await history(tx, created, opts.actor, 'created', null, number, null, true)
      if (opts.cartId && !online) await tx.cartItem.deleteMany({ where: { cartId: opts.cartId, saved: false, cart: { storeId } } })
      return created
    })
    await notifyStore(storeId, 'order.new', `Шинэ захиалга ${order.number}`, `/admin/orders/${order.id}`)
    return order
  } catch (e) {
    if (isUniqueError(e)) {
      const again = await db.order.findUnique({ where: { storeId_idempotencyKey: { storeId, idempotencyKey: opts.idempotencyKey } } })
      if (again) return again
    }
    throw e
  }
}

export const orderPrefix = (slug: string) => (slug === 'trend-shop' ? 'TRD' : slug.replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase())

// ── state machines ──
export const ORDER_NEXT: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'PROCESSING', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'READY', 'CANCELLED'],
  PROCESSING: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['RETURNED'],
  CANCELLED: [],
  RETURNED: [],
}

export function fulfillmentNext(method: string, current: string): string[] {
  const map: Record<string, string[]> = method === 'PICKUP'
    ? { PENDING: ['READY_FOR_PICKUP'], READY_FOR_PICKUP: ['PICKED_UP'], PICKED_UP: ['RETURNED'] }
    : { PENDING: ['OUT_FOR_DELIVERY'], OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'], DELIVERY_FAILED: ['OUT_FOR_DELIVERY', 'RETURNED'], DELIVERED: ['RETURNED'] }
  return map[current] ?? []
}

/** Locks the order and rejects the change if someone else edited it since `version`. */
export async function lockOrder(tx: Tx, storeId: string, id: string, version?: number) {
  const done = await tx.order.updateMany({ where: { id, storeId, ...(version === undefined ? {} : { version }) }, data: { version: { increment: 1 } } })
  if (!done.count) {
    if (await tx.order.findFirst({ where: { id, storeId } })) throw new AppError('Өөр ажилтан энэ захиалгыг өөрчилсөн байна. Хуудсаа дахин ачаална уу.', 409)
    throw notFound('Захиалга')
  }
  return tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } })
}

type Locked = Awaited<ReturnType<typeof lockOrder>>

/** Moves reserved stock out (shipped) or back to available (released / returned). Safe to call twice. */
async function settleStock(tx: Tx, o: Locked, to: 'SHIPPED' | 'RELEASED' | 'RETURNED', actor: Actor) {
  const from = to === 'RETURNED' ? 'SHIPPED' : 'RESERVED'
  if (o.stockState !== from) return
  for (const i of o.items) {
    await moveStock(tx,
      {
        storeId: o.storeId, variantId: i.variantId, warehouseId: i.warehouseId, orderId: o.id, userId: actor.userId,
        change: to === 'SHIPPED' ? 0 : i.quantity, reason: to === 'RETURNED' ? 'Буцаалт' : 'Захиалга цуцлагдсан',
      },
      { allowNegative: true, reserve: to === 'RETURNED' ? 0 : -i.quantity })
    if (to !== 'SHIPPED') await tx.product.updateMany({ where: { id: i.productId }, data: { soldCount: { decrement: i.quantity } } })
  }
  await tx.order.update({ where: { id: o.id }, data: { stockState: to } })
}

async function releaseCoupon(tx: Tx, orderId: string) {
  const r = await tx.couponRedemption.findUnique({ where: { orderId } })
  if (!r) return
  await tx.couponRedemption.delete({ where: { orderId } })
  await tx.coupon.update({ where: { id: r.couponId }, data: { used: { decrement: 1 } } })
}

export async function setOrderStatus(storeId: string, id: string, to: string, actor: Actor, opts: { reason?: string; version?: number; restock?: boolean } = {}) {
  await transaction(async (tx) => {
    const o = await lockOrder(tx, storeId, id, opts.version)
    if (!ORDER_NEXT[o.status]?.includes(to)) throw new AppError(`"${S[o.status]}" төлөвөөс "${S[to] ?? to}" болгох боломжгүй.`)
    const data: { status: string; fulfillmentStatus?: string } = { status: to }
    if (to === 'CANCELLED') {
      await settleStock(tx, o, 'RELEASED', actor)
      await releaseCoupon(tx, o.id)
    }
    if (to === 'COMPLETED') {
      await settleStock(tx, o, 'SHIPPED', actor)
      data.fulfillmentStatus = o.fulfillmentMethod === 'PICKUP' ? 'PICKED_UP' : 'DELIVERED'
    }
    if (to === 'RETURNED') {
      // goods only return to sellable stock when the employee says so
      if (opts.restock) await settleStock(tx, o, 'RETURNED', actor)
      data.fulfillmentStatus = 'RETURNED'
    }
    await tx.order.update({ where: { id }, data })
    await history(tx, o, actor, 'status', o.status, to, opts.reason, true)
  })
}

export async function setFulfillment(storeId: string, id: string, to: string, actor: Actor, opts: { reason?: string; version?: number; courierOnly?: string } = {}) {
  await transaction(async (tx) => {
    const o = await lockOrder(tx, storeId, id, opts.version)
    // delivery staff may only touch orders assigned to them
    if (opts.courierOnly && (o.courierId !== opts.courierOnly || !['OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED'].includes(to))) throw notFound('Захиалга')
    if (['CANCELLED', 'RETURNED'].includes(o.status) && to !== 'RETURNED') throw new AppError('Цуцлагдсан захиалгыг хүргэх боломжгүй.')
    if (!fulfillmentNext(o.fulfillmentMethod, o.fulfillmentStatus).includes(to)) {
      throw new AppError(`"${F[o.fulfillmentStatus]}" төлөвөөс "${F[to] ?? to}" болгох боломжгүй.`)
    }
    let status = o.status
    if (to === 'PICKED_UP' || to === 'DELIVERED') {
      await settleStock(tx, o, 'SHIPPED', actor)
      status = 'COMPLETED'
    } else if (to === 'READY_FOR_PICKUP') status = 'READY'
    await tx.order.update({ where: { id }, data: { fulfillmentStatus: to, status } })
    await history(tx, o, actor, 'fulfillment', o.fulfillmentStatus, to, opts.reason, true)
    if (status !== o.status) await history(tx, o, actor, 'status', o.status, status, null, true)
  })
}

export async function assignOrder(storeId: string, id: string, field: 'assigneeId' | 'courierId', userId: string | null, actor: Actor) {
  await transaction(async (tx) => {
    const member = userId ? await tx.storeMember.findFirst({ where: { storeId, userId, disabled: false }, include: { user: true } }) : null
    if (userId && !member) throw notFound('Ажилтан')
    const o = await lockOrder(tx, storeId, id)
    await tx.order.update({ where: { id }, data: { [field]: userId } })
    await history(tx, o, actor, field === 'courierId' ? 'courier' : 'assignee', null, member?.user.name ?? '—')
  })
}

export async function addNote(storeId: string, id: string, actor: Actor, text: string, isPublic: boolean) {
  if (!text.trim()) throw new AppError('Тэмдэглэл хоосон байна.')
  const o = await db.order.findFirst({ where: { id, storeId } })
  if (!o) throw notFound('Захиалга')
  await history(db, o, actor, 'note', null, text.trim().slice(0, 1000), null, isPublic)
}

/** Contact / address corrections; money and items are changed by cancelling and re-creating. */
export async function editOrder(storeId: string, id: string, actor: Actor, input: CheckoutInput, version: number) {
  const d = checkoutSchema.parse(input)
  await transaction(async (tx) => {
    const o = await lockOrder(tx, storeId, id, version)
    if (['COMPLETED', 'CANCELLED', 'RETURNED'].includes(o.status)) throw new AppError('Хаагдсан захиалгыг засах боломжгүй.')
    const keys = ['firstName', 'lastName', 'phone', 'phone2', 'email', 'city', 'district', 'khoroo', 'street', 'door', 'address', 'customerNote', 'scheduledFor', 'transportInfo'] as const
    const data: Record<string, string | null> = {}
    for (const k of keys) {
      if ((o[k] ?? null) !== (d[k] ?? null)) {
        data[k] = d[k]
        await history(tx, o, actor, k, o[k], d[k])
      }
    }
    await tx.order.update({ where: { id }, data })
  })
}

/** Releases stock held by unpaid online-payment orders older than `hours`. */
export async function expireReservations(hours: number) {
  if (hours <= 0) return 0
  const old = await db.order.findMany({
    where: { status: 'PENDING', paid: 0, paymentMethod: { in: ['QPAY', 'BANK'] }, createdAt: { lt: new Date(Date.now() - hours * 3600_000) }, payments: { none: { status: 'PENDING' } } },
    take: 100,
  })
  for (const o of old) await setOrderStatus(o.storeId, o.id, 'CANCELLED', { name: 'Систем' }, { reason: 'Төлбөрийн хугацаа дууссан' }).catch(() => {})
  return old.length
}
