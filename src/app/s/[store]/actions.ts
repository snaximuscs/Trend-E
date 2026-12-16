'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { rateLimit } from '@/lib/rate-limit'
import { phoneMn } from '@/lib/format'
import { act, actorOf, base, CART_COOKIE, currentUser, fields, getCookie, getStore, int, meta, setCookie, str, verifiedPhone, type ActionState } from '@/lib/web'
import { createCart, findCart, saveForLater, setItem } from '@/modules/cart/service'
import { placeOrder, type CheckoutInput } from '@/modules/orders/service'
import { expireOrder, expireUnpaid } from '@/modules/orders/expiry'
import { submitReceipt } from '@/modules/payments/service'
import { checkInvoice, createInvoice } from '@/modules/payments/qpay'
import { saveImage } from '@/modules/media/service'

// The store is bound from the page URL; every query below is scoped to it.
async function cartFor(slug: string) {
  const store = await getStore(slug)
  if (store.status !== 'ACTIVE') throw new AppError('Дэлгүүр түр хаалттай байна.')
  const user = await currentUser()
  const name = `${CART_COOKIE}_${store.id}`
  let cart = await findCart(store.id, await getCookie(name), user?.id)
  if (!cart) {
    await rateLimit(`cart:${(await meta()).ip}`, 60, 3600)
    const made = await createCart(store.id, user?.id)
    await setCookie(name, made.token, 60 * 86400)
    cart = made.cart
  }
  return { store, user, cart }
}

export async function addToCart(slug: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const buyNow = fd.get('buy') === '1'
  const state = await act(async () => {
    const { store, cart } = await cartFor(slug)
    await setItem(store.id, cart.id, str(fd, 'variantId'), int(fd, 'quantity'))
    revalidatePath('/', 'layout')
    return 'Сагсанд нэмэгдлээ.'
  })
  if (buyNow && !state.error) redirect(`${base(slug)}/checkout`)
  return state
}

export async function updateCart(slug: string, variantId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { store, cart } = await cartFor(slug)
    const op = str(fd, 'op')
    if (op === 'later' || op === 'back') await saveForLater(cart.id, variantId, op === 'later')
    else await setItem(store.id, cart.id, variantId, op === 'remove' ? 0 : int(fd, 'op'), true)
    revalidatePath('/', 'layout')
    return 'Сагс шинэчлэгдлээ.'
  })
}

export async function setCoupon(slug: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { store, cart } = await cartFor(slug)
    await rateLimit(`coupon:${(await meta()).ip}`, 20, 600)
    const code = str(fd, 'coupon').toUpperCase().slice(0, 40)
    if (code && !(await db.coupon.findFirst({ where: { storeId: store.id, code, active: true } }))) throw new AppError('Купон олдсонгүй.')
    await db.cart.update({ where: { id: cart.id }, data: { coupon: code || null } })
    revalidatePath('/', 'layout')
    return code ? 'Купон хадгаллаа. Хөнгөлөлт захиалга баталгаажихад тооцогдоно.' : 'Купон хаслаа.'
  })
}

export async function checkout(slug: string, key: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let token = ''
  const state = await act(async () => {
    const { store, user, cart } = await cartFor(slug)
    await rateLimit(`checkout:${(await meta()).ip}`, 12, 600)
    // the order goes to the number proven by SMS, never to one typed into the form
    const phone = await verifiedPhone(user)
    if (!phone) throw new AppError('Захиалга хийхийн өмнө утасны дугаараа баталгаажуулна уу.')
    fd.set('phone', phone)
    const items = await db.cartItem.findMany({ where: { cartId: cart.id, saved: false } })
    // ordering again from the same cart replaces an order that is still waiting for its payment
    // (a repeated submit of the same form keeps its order: placeOrder returns it by idempotency key)
    if (!(await db.order.findUnique({ where: { storeId_idempotencyKey: { storeId: store.id, idempotencyKey: key } } }))) {
      const waiting = await db.order.findMany({ where: { storeId: store.id, cartId: cart.id, status: 'PENDING', paid: 0 }, select: { id: true } })
      for (const w of waiting) await expireOrder(w.id, 'Шинэ захиалгаар солигдсон')
    }
    const order = await placeOrder(store.id, { ...(fields(fd) as unknown as CheckoutInput), coupon: cart.coupon ?? undefined },
      items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      { idempotencyKey: key, actor: user ? await actorOf(user) : { name: 'Харилцагч' }, userId: user?.id, cartId: cart.id })
    // a QPay order keeps the cart (and its coupon) until it is paid
    if (!order.payDeadline) await db.cart.update({ where: { id: cart.id }, data: { coupon: null } })
    // the QR code is ready when the order page opens; if QPay is slow the page offers a button instead
    else await createInvoice(store.id, order.id).catch(() => {})
    if (fd.get('saveAddress') && order.fulfillmentMethod !== 'PICKUP' && order.city) {
      const data = { city: order.city, district: order.district ?? '', khoroo: order.khoroo ?? '', street: order.street ?? '', door: order.door, detail: order.address }
      if (!(await db.customerAddress.findFirst({ where: { customerId: order.customerId, ...data } }))) {
        await db.customerAddress.create({ data: { ...data, storeId: store.id, customerId: order.customerId } })
      }
    }
    token = order.trackingToken
    revalidatePath('/', 'layout') // the cart badge
  })
  if (token) redirect(`${base(slug)}/track/${token}?new=1`)
  return state
}

/** Tracking works only with the unguessable token, never with an order number. */
async function byToken(slug: string, token: string) {
  const store = await getStore(slug)
  const order = await db.order.findUnique({ where: { trackingToken: token } })
  if (!order || order.storeId !== store.id) throw notFound('Захиалга')
  return { store, order }
}

export async function uploadReceipt(slug: string, token: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { store, order } = await byToken(slug, token)
    await rateLimit(`receipt:${(await meta()).ip}`, 8, 3600)
    const file = fd.get('receipt')
    if (!(file instanceof File) || !file.size) throw new AppError('Баримтын зургаа сонгоно уу.')
    const media = await saveImage(store.id, file, { private: true })
    await submitReceipt(store.id, order.id, int(fd, 'amount'), media.id)
    revalidatePath('/', 'layout')
    return 'Баримт илгээгдлээ. Дэлгүүр шалгаад баталгаажуулна.'
  })
}

export async function qpayStart(slug: string, token: string) {
  return act(async () => {
    const { store, order } = await byToken(slug, token)
    await rateLimit(`qpay:${order.id}`, 10, 600)
    await createInvoice(store.id, order.id)
    revalidatePath('/', 'layout')
    return 'QPay нэхэмжлэх бэлэн боллоо.'
  })
}

export async function qpayCheck(slug: string, token: string) {
  return act(async () => {
    const { order } = await byToken(slug, token)
    await rateLimit(`qpaycheck:${order.id}`, 30, 600)
    const inv = await db.providerInvoice.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: 'desc' } })
    if (!inv) throw notFound('Нэхэмжлэх')
    const paid = await checkInvoice(inv.id)
    revalidatePath('/', 'layout')
    return paid ? 'Төлбөр баталгаажлаа.' : 'Төлбөр хараахан ороогүй байна.'
  })
}

/** Polled by the order page while a QPay order waits: asks QPay at most every 15 s and closes the order when time is up. */
export async function pollPayment(slug: string, token: string): Promise<{ done: boolean }> {
  try {
    const { order } = await byToken(slug, token)
    await rateLimit(`qpaypoll:${order.id}`, 400, 1800)
    if (order.status === 'PENDING' && order.payDeadline && order.paid < order.total) {
      if (order.payDeadline < new Date()) await expireUnpaid({ id: order.id })
      else {
        const inv = await db.providerInvoice.findFirst({ where: { orderId: order.id, status: 'OPEN' }, orderBy: { createdAt: 'desc' } })
        if (inv && (await rateLimit(`qpaypollcheck:${order.id}`, 1, 15).then(() => true, () => false))) await checkInvoice(inv.id).catch(() => false)
      }
    }
    const now = await db.order.findUniqueOrThrow({ where: { id: order.id } })
    return { done: now.status !== 'PENDING' || now.paid >= now.total || !now.payDeadline }
  } catch {
    return { done: false }
  }
}

export async function findOrder(slug: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let token = ''
  const state = await act(async () => {
    const store = await getStore(slug)
    await rateLimit(`track:${(await meta()).ip}`, 6, 900)
    // number plus phone, rate limited, so sequential numbers cannot be enumerated
    const order = await db.order.findFirst({ where: { storeId: store.id, number: str(fd, 'number').toUpperCase(), phone: phoneMn(str(fd, 'phone')) ?? '-' } })
    if (!order) throw new AppError('Захиалгын дугаар эсвэл утас таарахгүй байна.')
    token = order.trackingToken
    revalidatePath('/', 'layout') // the cart badge
  })
  if (token) redirect(`${base(slug)}/track/${token}`)
  return state
}

export async function toggleWishlist(slug: string, productId: string) {
  return act(async () => {
    const store = await getStore(slug)
    const user = await currentUser()
    if (!user) throw new AppError('Хадгалахын тулд нэвтэрнэ үү.')
    if (!(await db.product.findFirst({ where: { id: productId, storeId: store.id } }))) throw notFound('Бараа')
    const where = { userId_productId: { userId: user.id, productId } }
    const has = await db.wishlistItem.findUnique({ where })
    if (has) await db.wishlistItem.delete({ where })
    else await db.wishlistItem.create({ data: { storeId: store.id, userId: user.id, productId } })
    revalidatePath('/', 'layout')
    return has ? 'Хадгалснаас хаслаа.' : 'Хадгаллаа.'
  })
}

export async function writeReview(slug: string, productId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const store = await getStore(slug)
    const user = await currentUser()
    if (!user) throw new AppError('Сэтгэгдэл бичихийн тулд нэвтэрнэ үү.')
    const rating = int(fd, 'rating')
    const text = str(fd, 'text').slice(0, 1000)
    if (rating < 1 || rating > 5 || text.length < 3) throw new AppError('Үнэлгээ, сэтгэгдлээ оруулна уу.')
    if (!(await db.product.findFirst({ where: { id: productId, storeId: store.id } }))) throw notFound('Бараа')
    await db.review.upsert({
      where: { productId_userId: { productId, userId: user.id } },
      create: { storeId: store.id, productId, userId: user.id, name: user.name, rating, text },
      update: { rating, text, approved: false },
    })
    return 'Баярлалаа. Сэтгэгдэл шалгагдсаны дараа харагдана.'
  })
}

/** Saves an address from the account page onto the customer record of the user's verified number. */
export async function addAddress(slug: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const store = await getStore(slug)
    const user = await currentUser()
    if (!user) throw new AppError('Нэвтэрнэ үү.')
    const phone = await verifiedPhone(user)
    if (!phone) throw new AppError('Эхлээд утасны дугаараа баталгаажуулна уу.')
    const f = (k: string, max = 120) => str(fd, k).slice(0, max)
    const data = { city: f('city', 60), district: f('district', 60), khoroo: f('khoroo', 60), street: f('street'), door: f('door', 40) || null, detail: f('detail', 500) || null }
    if (!data.city || !data.district || !data.street) throw new AppError('Хот, дүүрэг, байр/гудамжаа оруулна уу.')
    const [firstName, ...rest] = user.name.trim().split(/\s+/)
    const customer = await db.customer.upsert({
      where: { storeId_phone: { storeId: store.id, phone } },
      create: { storeId: store.id, phone, firstName: firstName || user.name, lastName: rest.join(' '), email: user.email, userId: user.id },
      update: {},
    })
    if (customer.userId && customer.userId !== user.id) throw new AppError('Энэ дугаар өөр бүртгэлтэй холбоотой байна.')
    if (!customer.userId) await db.customer.update({ where: { id: customer.id }, data: { userId: user.id } })
    if ((await db.customerAddress.count({ where: { customerId: customer.id } })) >= 10) throw new AppError('Хамгийн ихдээ 10 хаяг хадгална.')
    await db.customerAddress.create({ data: { ...data, storeId: store.id, customerId: customer.id } })
    revalidatePath('/', 'layout')
    return 'Хаяг хадгалагдлаа.'
  })
}
