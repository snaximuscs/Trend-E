import { beforeAll, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { db } from '@/lib/db'
import { totpCode } from '@/lib/crypto'
import { ALL, type Permission } from '@/lib/permissions'
import { phoneMn } from '@/lib/format'
import * as auth from '@/modules/auth/service'
import { createStore, ensurePlatform, setStoreStatus } from '@/modules/stores/service'
import { activatePlan, assertLimit } from '@/modules/subscriptions/service'
import { addStaff, removeStaff, saveRole, updateStaff, type Ctx } from '@/modules/staff/service'
import { saveProduct, saveVariant, currentPrice } from '@/modules/products/service'
import { adjustStock } from '@/modules/inventory/service'
import { createCart, cartView, setItem, mergeCarts } from '@/modules/cart/service'
import { placeOrder, setOrderStatus, setFulfillment, type CheckoutInput } from '@/modules/orders/service'
import { recordPayment, reviewPayment, submitReceipt } from '@/modules/payments/service'
import { checkInvoice } from '@/modules/payments/qpay'
import { expireUnpaid } from '@/modules/orders/expiry'
import { saveImage } from '@/modules/media/service'
import { report } from '@/modules/analytics/service'

const actor = { name: 'test' }
let n = 0
const key = () => `idem-key-${Date.now()}-${n++}`.padEnd(20, 'x')

let A: { id: string }, B: { id: string }
let ownerA: string

const buyer: CheckoutInput = { firstName: 'Бат', lastName: 'Дорж', phone: '99112233', fulfillmentMethod: 'PICKUP', paymentMethod: 'BANK' }
const variantOf = async (productId: string) => (await db.productVariant.findFirstOrThrow({ where: { productId } })).id
const stockOf = async (variantId: string) => db.inventory.findFirstOrThrow({ where: { variantId } })
const product = async (storeId: string, stock: number, price = 100_000) => {
  const p = await saveProduct(storeId, actor, { name: `Бараа ${n++}`, price }, undefined, { stock, cost: price / 2 })
  return { ...p, variantId: await variantOf(p.id) }
}
const order = (storeId: string, variantId: string, quantity = 1, extra: Partial<CheckoutInput> = {}) =>
  placeOrder(storeId, { ...buyer, ...extra }, [{ variantId, quantity }], { idempotencyKey: key(), actor })

beforeAll(async () => {
  await ensurePlatform()
  const u = await auth.createUser({ email: 'owner-a@example.test', name: 'Эзэн А', password: 'correct-horse-battery' })
  ownerA = u.id
  A = await createStore(actor, { name: 'Trend Shop', slug: 'trend-shop', planKey: 'INTERNAL', ownerId: u.id })
  B = await createStore(actor, { name: 'Other', slug: 'other', planKey: 'FREE' })
})

describe('authentication', () => {
  it('logs in, rejects a wrong password, and revokes sessions', async () => {
    const { token } = await auth.login({ email: 'OWNER-A@example.test', password: 'correct-horse-battery' }, { ip: '1' })
    expect((await auth.sessionUser(token))?.id).toBe(ownerA)
    await expect(auth.login({ email: 'owner-a@example.test', password: 'wrong-password-1' }, { ip: '1' })).rejects.toThrow('буруу')
    await auth.logout(token)
    expect(await auth.sessionUser(token)).toBeNull()
  })
  it('hashes with argon2id and enforces password length', async () => {
    const u = await db.user.findUniqueOrThrow({ where: { id: ownerA } })
    expect(u.passwordHash).toMatch(/^\$argon2id\$/)
    await expect(auth.createUser({ email: 'x@example.test', name: 'x', password: 'short' })).rejects.toThrow()
  })
  it('blocks suspended accounts and expired sessions', async () => {
    const u = await auth.createUser({ email: 'sus@example.test', name: 'S', password: 'correct-horse-battery' })
    const { token } = await auth.createSession(u.id)
    await db.session.updateMany({ where: { userId: u.id }, data: { expiresAt: new Date(0) } })
    expect(await auth.sessionUser(token)).toBeNull()
    await db.user.update({ where: { id: u.id }, data: { suspendedAt: new Date() } })
    await expect(auth.login({ email: 'sus@example.test', password: 'correct-horse-battery' }, { ip: '2' })).rejects.toThrow('түдгэлзсэн')
  })
  it('rate limits repeated attempts', async () => {
    const tries = Array.from({ length: 9 }, () => auth.login({ email: 'brute@example.test', password: 'nope-nope-nope' }, { ip: '3' }).catch((e) => e.status))
    expect(await Promise.all(tries)).toContain(429)
  })
  it('requires the TOTP code when enabled', async () => {
    const u = await auth.createUser({ email: 'otp@example.test', name: 'O', password: 'correct-horse-battery' })
    const { encrypt, newTotpSecret } = await import('@/lib/crypto')
    const s = newTotpSecret()
    await db.user.update({ where: { id: u.id }, data: { totpEnabled: true, totpSecret: encrypt(s) } })
    const base = { email: 'otp@example.test', password: 'correct-horse-battery' }
    await expect(auth.login(base, { ip: '4' })).rejects.toThrow('код')
    await expect(auth.login({ ...base, code: totpCode(s) }, { ip: '4' })).resolves.toBeTruthy()
  })
  it('resets a password with a single-use token', async () => {
    await auth.requestPasswordReset('owner-a@example.test', '5')
    const job = await db.outboxJob.findFirstOrThrow({ orderBy: { createdAt: 'desc' } })
    const { decrypt } = await import('@/lib/crypto')
    const token = /token=([\w-]+)/.exec(JSON.parse(decrypt(job.payload)).text)![1]
    await auth.resetPassword(token, 'another-long-password')
    await expect(auth.resetPassword(token, 'third-long-password')).rejects.toThrow()
    await expect(auth.login({ email: 'owner-a@example.test', password: 'another-long-password' }, { ip: '5' })).resolves.toBeTruthy()
  })
})

describe('permissions and staff', () => {
  const ctx = (storeId: string, perms: Permission[] = ALL): Ctx => ({ storeId, actor, perms: new Set(perms) })

  it('stops privilege escalation and protects the last owner', async () => {
    const roles = await db.role.findMany({ where: { storeId: A.id } })
    const ownerRole = roles.find((r) => r.key === 'STORE_OWNER')!
    const weak = ctx(A.id, ['staff.create', 'staff.update', 'staff.delete', 'roles.manage', 'orders.view'])
    await expect(addStaff(weak, { email: 'e@example.test', name: 'E', roleId: ownerRole.id, password: 'correct-horse-battery' })).rejects.toThrow('эрх')
    await expect(saveRole(weak, { name: 'Хүчтэй', perms: ['payments.refund'] })).rejects.toThrow('эрх')
    const owner = await db.storeMember.findFirstOrThrow({ where: { storeId: A.id, userId: ownerA } })
    await expect(removeStaff(ctx(A.id), owner.id)).rejects.toThrow('сүүлчийн')
  })
  it('cannot manage another store’s member or assign its role', async () => {
    const owner = await db.storeMember.findFirstOrThrow({ where: { storeId: A.id, userId: ownerA } })
    const roleB = await db.role.findFirstOrThrow({ where: { storeId: B.id, key: 'EMPLOYEE' } })
    await expect(updateStaff(ctx(B.id), owner.id, { roleId: roleB.id, disabled: true })).rejects.toThrow('олдсонгүй')
    await expect(addStaff(ctx(A.id), { email: 'f@example.test', name: 'F', roleId: roleB.id })).rejects.toThrow('олдсонгүй')
  })
  it('enforces the plan staff limit and keeps the account after removal', async () => {
    const role = await db.role.findFirstOrThrow({ where: { storeId: B.id, key: 'EMPLOYEE' } })
    await addStaff(ctx(B.id), { email: 'b1@example.test', name: 'B1', roleId: role.id, password: 'correct-horse-battery' })
    await expect(addStaff(ctx(B.id), { email: 'b2@example.test', name: 'B2', roleId: role.id })).rejects.toThrow('хязгаар')
    const m = await db.storeMember.findFirstOrThrow({ where: { storeId: B.id } })
    await removeStaff(ctx(B.id), m.id)
    expect(await db.user.findUnique({ where: { email: 'b1@example.test' } })).not.toBeNull()
  })
})

describe('catalog, cart and tenant isolation', () => {
  it('prices sales on the server and keeps variants separate', async () => {
    const now = new Date('2026-05-05T10:00:00+08:00')
    const p = { price: 1000, salePrice: 800, saleStartsAt: null, saleEndsAt: new Date('2026-05-05T00:00:00+08:00') }
    expect(currentPrice(p, null, now).price).toBe(800)
    expect(currentPrice(p, null, new Date('2026-05-07T00:00:00+08:00')).price).toBe(1000)
    const item = await product(A.id, 1)
    await saveVariant(A.id, item.id, { color: 'Хар', price: 120_000, sku: 'BLACK-1' })
    await expect(saveVariant(A.id, item.id, { sku: 'BLACK-1' })).rejects.toThrow('SKU')
  })
  it('hides one store’s products from another', async () => {
    const item = await product(A.id, 5)
    await expect(saveProduct(B.id, actor, { name: 'Хулгай', price: 1 }, item.id)).rejects.toThrow('олдсонгүй')
    await expect(adjustStock(B.id, null, { variantId: item.variantId, change: -1, reason: 'x' })).rejects.toThrow('олдсонгүй')
    const { cart } = await createCart(B.id)
    await expect(setItem(B.id, cart.id, item.variantId, 1)).rejects.toThrow('олдсонгүй')
    await expect(order(B.id, item.variantId)).rejects.toThrow('зарагдахаа больсон')
    const catA = await db.category.create({ data: { storeId: A.id, name: 'к', slug: 'k' } })
    await expect(saveProduct(B.id, actor, { name: 'ab', price: 1, categoryId: catA.id })).rejects.toThrow('олдсонгүй')
  })
  it('rejects quantities above stock and merges a guest cart on sign-in', async () => {
    const item = await product(A.id, 3)
    const guest = await createCart(A.id)
    await setItem(A.id, guest.cart.id, item.variantId, 2)
    await expect(setItem(A.id, guest.cart.id, item.variantId, 2)).rejects.toThrow('Үлдэгдэл')
    await createCart(A.id, ownerA)
    await mergeCarts(A.id, guest.token, ownerA)
    const own = await db.cart.findFirstOrThrow({ where: { storeId: A.id, userId: ownerA } })
    expect((await cartView(A.id, own.id)).subtotal).toBe(200_000)
  })
  it('enforces the product limit of the plan', async () => {
    await expect(assertLimit(B.id, 'products', 21)).rejects.toThrow('хязгаар')
  })
})

describe('checkout, inventory and orders', () => {
  it('numbers orders per store, reserves stock and ignores a duplicate submit', async () => {
    const item = await product(A.id, 5)
    const idempotencyKey = key()
    const first = await placeOrder(A.id, buyer, [{ variantId: item.variantId, quantity: 2 }], { idempotencyKey, actor })
    const second = await placeOrder(A.id, buyer, [{ variantId: item.variantId, quantity: 2 }], { idempotencyKey, actor })
    expect(second.id).toBe(first.id)
    expect(first.number).toMatch(/^TRD-\d{4}-\d{6}$/)
    expect(first.total).toBe(200_000)
    expect(await stockOf(item.variantId)).toMatchObject({ quantity: 3, reserved: 2 })
  })
  it('does not oversell under concurrent checkout', async () => {
    const item = await product(A.id, 3)
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => order(A.id, item.variantId)))
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3)
    expect(await stockOf(item.variantId)).toMatchObject({ quantity: 0, reserved: 3 })
  })
  it('requires an address and a tariff for delivery', async () => {
    const item = await product(A.id, 5)
    await expect(order(A.id, item.variantId, 1, { fulfillmentMethod: 'DELIVERY', paymentMethod: 'COD' })).rejects.toThrow('хаяг')
    const addr = { fulfillmentMethod: 'DELIVERY' as const, paymentMethod: 'COD' as const, city: 'Улаанбаатар', district: 'Баянзүрх', khoroo: '1', street: '1-р байр' }
    await expect(order(A.id, item.variantId, 1, addr)).rejects.toThrow('тариф')
    await db.deliveryZone.create({ data: { storeId: A.id, city: 'Улаанбаатар', fee: 5000 } })
    const o = await order(A.id, item.variantId, 1, addr)
    expect([o.deliveryFee, o.total]).toEqual([5000, 105_000])
    await db.deliveryZone.create({ data: { storeId: A.id, method: 'INTERCITY', city: 'Дархан-Уул', fee: 8000 } })
    const far = await order(A.id, item.variantId, 1, { fulfillmentMethod: 'INTERCITY', city: 'Дархан-Уул', district: 'Дархан' })
    expect(far.deliveryFee).toBe(8000)
  })
  it('applies a coupon once and gives it back on cancellation', async () => {
    const item = await product(A.id, 5)
    await db.coupon.create({ data: { storeId: A.id, code: 'ONCE', type: 'PERCENT', value: 10, usageLimit: 1 } })
    const o = await order(A.id, item.variantId, 1, { coupon: 'once' })
    expect(o.total).toBe(90_000)
    await expect(order(A.id, item.variantId, 1, { coupon: 'ONCE' })).rejects.toThrow('дууссан')
    await setOrderStatus(A.id, o.id, 'CANCELLED', actor)
    expect((await db.coupon.findFirstOrThrow({ where: { code: 'ONCE' } })).used).toBe(0)
    expect(await stockOf(item.variantId)).toMatchObject({ quantity: 5, reserved: 0 })
    await expect(setOrderStatus(A.id, o.id, 'CANCELLED', actor)).rejects.toThrow()
    expect(await stockOf(item.variantId)).toMatchObject({ quantity: 5, reserved: 0 })
  })
  it('completes pickup and delivery, then restocks a return', async () => {
    const item = await product(A.id, 4)
    const o = await order(A.id, item.variantId, 2)
    await expect(setFulfillment(A.id, o.id, 'DELIVERED', actor)).rejects.toThrow('боломжгүй')
    await setFulfillment(A.id, o.id, 'READY_FOR_PICKUP', actor)
    await setFulfillment(A.id, o.id, 'PICKED_UP', actor)
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: 'COMPLETED', paymentStatus: 'UNPAID' })
    expect(await stockOf(item.variantId)).toMatchObject({ quantity: 2, reserved: 0 })
    await setOrderStatus(A.id, o.id, 'RETURNED', actor, { restock: true })
    expect(await stockOf(item.variantId)).toMatchObject({ quantity: 4, reserved: 0 })
    expect(await db.orderHistory.count({ where: { orderId: o.id } })).toBeGreaterThan(3)
  })
  it('detects a stale edit and isolates orders between stores', async () => {
    const item = await product(A.id, 4)
    const o = await order(A.id, item.variantId)
    await setOrderStatus(A.id, o.id, 'CONFIRMED', actor, { version: 0 })
    await expect(setOrderStatus(A.id, o.id, 'PROCESSING', actor, { version: 0 })).rejects.toThrow('Өөр ажилтан')
    await expect(setOrderStatus(B.id, o.id, 'CANCELLED', actor)).rejects.toThrow('олдсонгүй')
    await expect(recordPayment(B.id, o.id, actor, { type: 'PAYMENT', method: 'CASH', amount: 1 })).rejects.toThrow('олдсонгүй')
    // a courier only reaches orders assigned to them
    await expect(setFulfillment(A.id, o.id, 'READY_FOR_PICKUP', actor, { courierOnly: ownerA })).rejects.toThrow('олдсонгүй')
  })
})

describe('payments', () => {
  it('tracks partial payments and refunds without over-collecting', async () => {
    const item = await product(A.id, 4, 150_000)
    const o = await order(A.id, item.variantId)
    const pay = (amount: number, type: 'PAYMENT' | 'REFUND' = 'PAYMENT', idempotencyKey?: string) =>
      recordPayment(A.id, o.id, actor, { type, method: 'CASH', amount, idempotencyKey })
    const get = () => db.order.findUniqueOrThrow({ where: { id: o.id } })
    await pay(50_000, 'PAYMENT', 'dup')
    await pay(50_000, 'PAYMENT', 'dup')
    expect(await get()).toMatchObject({ paid: 50_000, paymentStatus: 'PARTIALLY_PAID' })
    await expect(pay(100_001)).rejects.toThrow()
    await pay(100_000)
    expect(await get()).toMatchObject({ paymentStatus: 'PAID' })
    await pay(10_000, 'REFUND')
    expect(await get()).toMatchObject({ paymentStatus: 'PARTIALLY_REFUNDED' })
    await expect(pay(150_000, 'REFUND')).rejects.toThrow()
    await pay(140_000, 'REFUND')
    expect(await get()).toMatchObject({ paymentStatus: 'REFUNDED', refunded: 150_000 })
  })
  it('counts a bank receipt only after one confirmation', async () => {
    const item = await product(A.id, 4)
    const o = await order(A.id, item.variantId)
    await submitReceipt(A.id, o.id, 100_000, 'receipt')
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paid).toBe(0)
    const p = await db.payment.findFirstOrThrow({ where: { orderId: o.id } })
    await expect(reviewPayment(B.id, p.id, actor, true)).rejects.toThrow('олдсонгүй')
    await reviewPayment(A.id, p.id, actor, true)
    await expect(reviewPayment(A.id, p.id, actor, true)).rejects.toThrow('аль хэдийн')
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ paid: 100_000, paymentStatus: 'PAID' })
  })
  it('only marks a QPay order paid from the provider check, once', async () => {
    const item = await product(A.id, 4)
    const o = await order(A.id, item.variantId)
    await db.paymentProvider.update({ where: { storeId_key: { storeId: A.id, key: 'QPAY' } }, data: { enabled: true } })
    const { encrypt } = await import('@/lib/crypto')
    await db.paymentProvider.update({
      where: { storeId_key: { storeId: A.id, key: 'QPAY' } },
      data: { secret: encrypt(JSON.stringify({ username: 'u', password: 'p', invoiceCode: 'c', baseUrl: 'http://qpay.test' })) },
    })
    const inv = await db.providerInvoice.create({ data: { storeId: A.id, orderId: o.id, provider: 'QPAY', externalId: 'ext-1', amount: 100_000, callback: 'cb1', expiresAt: new Date(Date.now() + 1e6) } })
    let rows: object[] = []
    const real = globalThis.fetch
    globalThis.fetch = (async (url: string) => Response.json(url.endsWith('/auth/token') ? { access_token: 't' } : { rows })) as typeof fetch
    try {
      expect(await checkInvoice(inv.id)).toBe(false)
      rows = [{ payment_id: 'p1', payment_status: 'PAID', payment_amount: '40000' }]
      expect(await checkInvoice(inv.id)).toBe(false) // underpaid
      expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe('PARTIALLY_PAID')
      rows.push({ payment_id: 'p2', payment_status: 'PAID', payment_amount: '60000' })
      expect(await checkInvoice(inv.id)).toBe(true)
      await checkInvoice(inv.id)
      expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paid).toBe(100_000)
      expect(await db.payment.count({ where: { orderId: o.id } })).toBe(2)
    } finally {
      globalThis.fetch = real
    }
  })
})

describe('QPay payment window', () => {
  const qpayOn = async () => {
    const { encrypt } = await import('@/lib/crypto')
    await db.paymentProvider.update({
      where: { storeId_key: { storeId: A.id, key: 'QPAY' } },
      data: { enabled: true, secret: encrypt(JSON.stringify({ username: 'u', password: 'p', invoiceCode: 'c', baseUrl: 'http://qpay.test' })) },
    })
  }
  const place = async (variantId: string, cartId: string) =>
    placeOrder(A.id, { ...buyer, paymentMethod: 'QPAY' }, [{ variantId, quantity: 2 }], { idempotencyKey: key(), actor, cartId })

  it('keeps the cart until paid, then confirms the order and empties the cart', async () => {
    await qpayOn()
    const item = await product(A.id, 5)
    const { cart } = await createCart(A.id)
    await setItem(A.id, cart.id, item.variantId, 3)
    const o = await place(item.variantId, cart.id)
    expect(o.payDeadline!.getTime()).toBeGreaterThan(Date.now())
    expect((await db.cartItem.findFirstOrThrow({ where: { cartId: cart.id } })).quantity).toBe(3) // still there
    await recordPayment(A.id, o.id, actor, { type: 'PAYMENT', method: 'QPAY', amount: o.total })
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID', payDeadline: null, cartId: null })
    expect((await db.cartItem.findFirstOrThrow({ where: { cartId: cart.id } })).quantity).toBe(1) // the extra one stays
  })

  it('cancels an unpaid order when time runs out and puts the goods back in the cart', async () => {
    await qpayOn()
    const item = await product(A.id, 5)
    const { cart } = await createCart(A.id)
    await setItem(A.id, cart.id, item.variantId, 2)
    const o = await place(item.variantId, cart.id)
    expect((await stockOf(item.variantId)).reserved).toBe(2)
    await db.cartItem.deleteMany({ where: { cartId: cart.id } }) // shopper emptied the cart meanwhile
    expect(await expireUnpaid({ id: o.id })).toBe(0) // not due yet
    await db.order.update({ where: { id: o.id }, data: { payDeadline: new Date(Date.now() - 1000) } })
    expect(await expireUnpaid({ id: o.id })).toBe(1)
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe('CANCELLED')
    expect((await stockOf(item.variantId)).reserved).toBe(0)
    expect((await db.cartItem.findFirstOrThrow({ where: { cartId: cart.id } })).quantity).toBe(2)
    expect(await expireUnpaid({ id: o.id })).toBe(0) // once only
  })

  it('a payment found at the deadline wins over the cancellation', async () => {
    await qpayOn()
    const item = await product(A.id, 5)
    const { cart } = await createCart(A.id)
    await setItem(A.id, cart.id, item.variantId, 2)
    const o = await place(item.variantId, cart.id)
    await db.providerInvoice.create({ data: { storeId: A.id, orderId: o.id, provider: 'QPAY', externalId: 'ext-late', amount: o.total, callback: 'cb-late', expiresAt: o.payDeadline! } })
    await db.order.update({ where: { id: o.id }, data: { payDeadline: new Date(Date.now() - 1000) } })
    const real = globalThis.fetch
    globalThis.fetch = (async (url: string) => Response.json(url.endsWith('/auth/token') ? { access_token: 't' } : { rows: [{ payment_id: 'late-1', payment_status: 'PAID', payment_amount: String(o.total) }] })) as typeof fetch
    try {
      expect(await expireUnpaid({ id: o.id })).toBe(0)
    } finally {
      globalThis.fetch = real
    }
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID' })
    expect(await db.cartItem.count({ where: { cartId: cart.id } })).toBe(0)
  })
})

describe('store lifecycle, uploads, reports', () => {
  it('blocks orders for suspended and expired stores but keeps data', async () => {
    const item = await product(B.id, 5)
    await db.paymentProvider.updateMany({ where: { storeId: B.id }, data: { enabled: true } })
    await setStoreStatus(actor, B.id, 'SUSPENDED')
    await expect(order(B.id, item.variantId)).rejects.toThrow('хаалттай')
    await setStoreStatus(actor, B.id, 'ACTIVE')
    await activatePlan(actor, B.id, 'STARTER', 'MONTHLY')
    await db.subscription.update({ where: { storeId: B.id }, data: { endsAt: new Date(Date.now() - 30 * 86400_000) } })
    await expect(order(B.id, item.variantId)).rejects.toThrow('хугацаа')
    await expect(saveProduct(B.id, actor, { name: 'ab', price: 5 })).rejects.toThrow('хугацаа')
    expect(await db.product.count({ where: { storeId: B.id } })).toBe(1)
    await activatePlan(actor, B.id, 'STARTER', 'YEARLY')
    await expect(order(B.id, item.variantId)).resolves.toBeTruthy()
  })
  it('re-encodes images and rejects other files', async () => {
    const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#7651e8' } }).png().toBuffer()
    const m = await saveImage(A.id, png)
    expect(m.mime).toBe('image/webp')
    expect(m.path.startsWith(`${A.id}/`)).toBe(true)
    await expect(saveImage(A.id, Buffer.from('<?php echo 1; ?>'))).rejects.toThrow('зураг')
    await expect(saveImage(A.id, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'))).rejects.toThrow('зураг')
  })
  it('reports only real data per store', async () => {
    const a = await report(A.id, new Date(Date.now() - 86400_000), new Date(Date.now() + 1000))
    expect(a.orderCount).toBe(await db.order.count({ where: { storeId: A.id } }))
    const empty = await createStore(actor, { name: 'Empty', slug: 'empty' })
    const e = await report(empty.id, new Date(0), new Date())
    expect([e.orderValue, e.orderCount, e.profit]).toEqual([0, 0, null])
  })
  it('accepts Mongolian phone numbers only', () => {
    expect(phoneMn('+976 9911-2233')).toBe('99112233')
    expect(phoneMn('1234567')).toBeNull()
  })
})
