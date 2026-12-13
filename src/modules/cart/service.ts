import { db } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { randomToken, tokenHash } from '@/lib/crypto'
import { currentPrice, variantLabel } from '@/modules/products/service'

const CART_DAYS = 60

export async function findCart(storeId: string, token?: string, userId?: string) {
  if (token) {
    const c = await db.cart.findUnique({ where: { tokenHash: tokenHash(token) } })
    if (c && c.storeId === storeId && Date.now() - c.updatedAt.getTime() < CART_DAYS * 86400_000) {
      // a cart owned by an account is only usable while signed in to that account
      if (!c.userId || c.userId === userId) return c
    }
  }
  return userId ? db.cart.findFirst({ where: { storeId, userId }, orderBy: { updatedAt: 'desc' } }) : null
}

export async function createCart(storeId: string, userId?: string) {
  const token = randomToken()
  const cart = await db.cart.create({ data: { storeId, userId, tokenHash: tokenHash(token) } })
  return { cart, token }
}

async function sellable(storeId: string, variantId: string) {
  const v = await db.productVariant.findFirst({
    where: { id: variantId, storeId, active: true, product: { status: 'ACTIVE' } },
    include: { inventory: true, product: true },
  })
  if (!v) throw notFound('Бараа')
  const allow = (await db.store.findUniqueOrThrow({ where: { id: storeId } })).allowNegativeStock
  return { v, stock: allow ? 999 : v.inventory.reduce((a, i) => a + Math.max(0, i.quantity), 0) }
}

/** `set` replaces the quantity, otherwise it is added. Quantity 0 removes the line. */
export async function setItem(storeId: string, cartId: string, variantId: string, quantity: number, set = false) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) throw new AppError('Тоо ширхэг буруу байна.')
  const where = { cartId_variantId: { cartId, variantId } }
  const existing = await db.cartItem.findUnique({ where })
  const next = set || existing?.saved ? quantity : (existing?.quantity ?? 0) + quantity
  if (next === 0) return void (await db.cartItem.deleteMany({ where: { cartId, variantId } }))
  const { stock } = await sellable(storeId, variantId)
  if (next > Math.min(stock, 99)) throw new AppError(stock ? `Үлдэгдэл ${stock} ширхэг байна.` : 'Энэ бараа дууссан байна.', 409)
  await db.cartItem.upsert({ where, create: { cartId, variantId, quantity: next }, update: { quantity: next, saved: false } })
  await db.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } })
}

export const saveForLater = (cartId: string, variantId: string, saved: boolean) =>
  db.cartItem.updateMany({ where: { cartId, variantId }, data: { saved } })

/** On sign-in the guest cart is folded into the account's cart. */
export async function mergeCarts(storeId: string, token: string | undefined, userId: string) {
  const guest = token ? await db.cart.findUnique({ where: { tokenHash: tokenHash(token) }, include: { items: true } }) : null
  if (!guest || guest.storeId !== storeId || guest.userId) return
  const own = await db.cart.findFirst({ where: { storeId, userId } })
  if (!own) return void (await db.cart.update({ where: { id: guest.id }, data: { userId } }))
  for (const i of guest.items) {
    const where = { cartId_variantId: { cartId: own.id, variantId: i.variantId } }
    const have = await db.cartItem.findUnique({ where })
    await db.cartItem.upsert({
      where,
      create: { cartId: own.id, variantId: i.variantId, quantity: i.quantity, saved: i.saved },
      update: { quantity: Math.min(99, (have?.quantity ?? 0) + i.quantity) },
    })
  }
  await db.cart.delete({ where: { id: guest.id } })
}

/** Cart contents priced from the database; the browser never supplies a price. */
export async function cartView(storeId: string, cartId: string) {
  const items = await db.cartItem.findMany({ where: { cartId, cart: { storeId } }, orderBy: { id: 'asc' } })
  const variants = await db.productVariant.findMany({
    where: { storeId, id: { in: items.map((i) => i.variantId) } },
    include: { inventory: true, product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } } },
  })
  const lines = items.flatMap((i) => {
    const v = variants.find((x) => x.id === i.variantId)
    if (!v) return []
    const { price, original } = currentPrice(v.product, v.price)
    const stock = v.inventory.reduce((a, s) => a + Math.max(0, s.quantity), 0)
    return [{
      variantId: v.id, quantity: i.quantity, saved: i.saved, price, original, stock,
      available: v.active && v.product.status === 'ACTIVE',
      name: v.product.name, slug: v.product.slug, variant: variantLabel(v),
      image: v.imageId ?? v.product.images[0]?.mediaId ?? null,
    }]
  })
  const active = lines.filter((l) => !l.saved && l.available)
  return {
    lines: lines.filter((l) => !l.saved), saved: lines.filter((l) => l.saved),
    count: active.reduce((a, l) => a + l.quantity, 0),
    subtotal: active.reduce((a, l) => a + l.price * l.quantity, 0),
  }
}
