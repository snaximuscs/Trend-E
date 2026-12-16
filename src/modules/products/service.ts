import { z } from 'zod'
import { db, isUniqueError, transaction, type Tx } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { slugify } from '@/lib/format'
import { randomToken } from '@/lib/crypto'
import { audit, type Actor } from '@/modules/audit'
import { assertCanWrite, assertLimit } from '@/modules/subscriptions/service'
import { moveStock } from '@/modules/inventory/service'

const opt = z.string().trim().max(200).optional().transform((v) => v || null)
const amount = z.coerce.number().int().min(0).max(2_000_000_000)
const optAmount = z.preprocess((v) => (v === '' || v === undefined ? null : v), amount.nullable())
const optDate = z.preprocess((v) => (v ? new Date(`${v}T00:00:00+08:00`) : null), z.date().nullable())

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Барааны нэр оруулна уу').max(150),
  slug: opt, categoryId: opt, brandId: opt,
  summary: z.string().trim().max(500).optional().transform((v) => v || null),
  description: z.string().trim().max(20000).optional().transform((v) => v || null),
  specs: z.string().trim().max(5000).optional().transform((v) => v || null),
  price: amount.refine((v) => v > 0, 'Үнэ оруулна уу'),
  salePrice: optAmount,
  saleStartsAt: optDate, saleEndsAt: optDate,
  tags: opt,
  status: z.enum(['ACTIVE', 'DRAFT', 'ARCHIVED']).default('ACTIVE'),
  featured: z.coerce.boolean().default(false),
  seoTitle: opt,
  seoDesc: z.string().trim().max(300).optional().transform((v) => v || null),
})
// zod 4 types preprocessed fields as required keys; they may be omitted
type Loose<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>
export type ProductInput = Loose<z.input<typeof productSchema>, 'salePrice' | 'saleStartsAt' | 'saleEndsAt'>
export type VariantInput = Loose<z.input<typeof variantSchema>, 'price' | 'cost'>

export const variantSchema = z.object({
  sku: z.string().trim().max(60).optional(),
  barcode: opt, color: opt, size: opt, option: opt,
  price: optAmount, cost: optAmount,
  active: z.coerce.boolean().default(true),
})

/** Price a customer pays now. A variant with its own price ignores the product discount. */
export function currentPrice(
  p: { price: number; salePrice: number | null; saleStartsAt: Date | null; saleEndsAt: Date | null },
  variantPrice: number | null = null,
  now = new Date(),
) {
  if (variantPrice !== null) return { price: variantPrice, original: variantPrice }
  const onSale = p.salePrice !== null && p.salePrice < p.price
    && (!p.saleStartsAt || p.saleStartsAt <= now)
    // the end date is inclusive: the sale runs through that whole day
    && (!p.saleEndsAt || p.saleEndsAt.getTime() + 86400_000 > now.getTime())
  return { price: onSale ? p.salePrice! : p.price, original: p.price }
}

/** When a running sale stops, in ms; null when it has no end date or is not on sale. Matches currentPrice. */
export function saleEndsAtMs(p: Parameters<typeof currentPrice>[0], now = new Date()) {
  if (!p.saleEndsAt) return null
  const { price, original } = currentPrice(p, null, now)
  return price < original ? p.saleEndsAt.getTime() + 86400_000 : null
}

async function assertRefs(tx: Tx, storeId: string, categoryId: string | null, brandId: string | null) {
  if (categoryId && !(await tx.category.findFirst({ where: { id: categoryId, storeId } }))) throw notFound('Ангилал')
  if (brandId && !(await tx.brand.findFirst({ where: { id: brandId, storeId } }))) throw notFound('Брэнд')
}

async function freeSlug(tx: Tx, storeId: string, base: string, ignoreId?: string) {
  const slug = base || `baraa-${randomToken(4).toLowerCase()}`
  const clash = await tx.product.findFirst({ where: { storeId, slug, id: { not: ignoreId } } })
  return clash ? `${slug}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, '')}` : slug
}

export async function saveProduct(storeId: string, actor: Actor, input: ProductInput, id?: string, initial?: { stock?: number; sku?: string; cost?: number }) {
  const data = productSchema.parse(input)
  if (data.salePrice !== null && data.salePrice >= data.price) throw new AppError('Хямдарсан үнэ нь үндсэн үнээс бага байна.')
  if (id) await assertCanWrite(storeId)
  else await assertLimit(storeId, 'products')
  return transaction(async (tx) => {
    await assertRefs(tx, storeId, data.categoryId, data.brandId)
    const slug = await freeSlug(tx, storeId, slugify(data.slug || data.name), id)
    if (id) {
      const before = await tx.product.findFirst({ where: { id, storeId } })
      if (!before) throw notFound('Бараа')
      const p = await tx.product.update({ where: { id }, data: { ...data, slug } })
      await audit(actor, { storeId, action: 'product.update', entity: 'Product', entityId: id, detail: { price: [before.price, p.price], salePrice: [before.salePrice, p.salePrice], status: [before.status, p.status] } }, tx)
      return p
    }
    const p = await tx.product.create({ data: { ...data, slug, storeId } })
    const v = await tx.productVariant.create({
      data: { storeId, productId: p.id, sku: initial?.sku?.trim() || `SKU-${randomToken(8).replace(/[-_]/g, '').slice(0, 7).toUpperCase()}`, cost: initial?.cost ?? null },
    })
    const warehouse = await tx.warehouse.findFirstOrThrow({ where: { storeId }, orderBy: { isDefault: 'desc' } })
    await moveStock(tx, { storeId, variantId: v.id, warehouseId: warehouse.id, change: Math.max(0, initial?.stock ?? 0), reason: 'Анхны үлдэгдэл', userId: actor.userId })
    await audit(actor, { storeId, action: 'product.create', entity: 'Product', entityId: p.id, detail: { name: p.name, price: p.price } }, tx)
    return p
  }).catch((e) => {
    if (isUniqueError(e)) throw new AppError('SKU эсвэл холбоос давхардаж байна.')
    throw e
  })
}

export async function saveVariant(storeId: string, productId: string, input: VariantInput, id?: string) {
  const { sku, ...data } = variantSchema.parse(input)
  await assertCanWrite(storeId)
  if (!(await db.product.findFirst({ where: { id: productId, storeId } }))) throw notFound('Бараа')
  try {
    if (id) {
      const done = await db.productVariant.updateMany({ where: { id, storeId, productId }, data: { ...data, ...(sku ? { sku } : {}) } })
      if (!done.count) throw notFound('Хувилбар')
    } else {
      await db.productVariant.create({ data: { ...data, storeId, productId, sku: sku || `SKU-${randomToken(8).replace(/[-_]/g, '').slice(0, 7).toUpperCase()}` } })
    }
  } catch (e) {
    if (isUniqueError(e)) throw new AppError('SKU давхардаж байна.')
    throw e
  }
}

export async function duplicateProduct(storeId: string, actor: Actor, id: string) {
  const p = await db.product.findFirst({ where: { id, storeId }, include: { variants: true, images: true } })
  if (!p) throw notFound('Бараа')
  await assertLimit(storeId, 'products')
  return transaction(async (tx) => {
    const { id: _id, createdAt: _c, updatedAt: _u, variants, images, soldCount: _s, ...rest } = p
    const copy = await tx.product.create({ data: { ...rest, name: `${p.name} (хуулбар)`, slug: await freeSlug(tx, storeId, p.slug), status: 'DRAFT' } })
    const warehouse = await tx.warehouse.findFirstOrThrow({ where: { storeId }, orderBy: { isDefault: 'desc' } })
    for (const v of variants) {
      const nv = await tx.productVariant.create({
        data: { storeId, productId: copy.id, sku: `SKU-${randomToken(8).replace(/[-_]/g, '').slice(0, 7).toUpperCase()}`, color: v.color, size: v.size, option: v.option, price: v.price, cost: v.cost },
      })
      await tx.inventory.create({ data: { storeId, variantId: nv.id, warehouseId: warehouse.id } })
    }
    for (const i of images) await tx.productImage.create({ data: { storeId, productId: copy.id, mediaId: i.mediaId, sortOrder: i.sortOrder } })
    await audit(actor, { storeId, action: 'product.duplicate', entity: 'Product', entityId: copy.id }, tx)
    return copy
  })
}

export const variantLabel = (v: { color: string | null; size: string | null; option: string | null }) =>
  [v.color, v.size, v.option].filter(Boolean).join(' / ')
