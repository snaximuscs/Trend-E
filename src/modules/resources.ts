// Declarative definitions for the simple store-owned lists. One engine validates and saves them all;
// every query is scoped by storeId and every reference is checked against that store.
import { db } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { slugify } from '@/lib/format'
import type { Permission } from '@/lib/permissions'
import { audit, type Actor } from '@/modules/audit'
import { deleteMedia, saveImage } from '@/modules/media/service'
import { variantLabel } from '@/modules/products/service'
import { assertCanWrite } from '@/modules/subscriptions/service'

export type Field = {
  name: string; label: string; type?: 'text' | 'number' | 'textarea' | 'select' | 'checkbox' | 'date' | 'image'
  required?: boolean; options?: (storeId: string) => Promise<[string, string][]>
}
type Row = Record<string, any>
export type Resource = {
  title: string; model: string; view: Permission; edit: Permission; fields: Field[]; orderBy: object
  noCreate?: boolean; noDelete?: boolean
  prepare?: (data: Row, storeId: string) => void | Promise<void>
  canDelete?: (storeId: string, row: Row) => Promise<string | null>
}

const fixed = (o: Record<string, string>) => async () => Object.entries(o)
const variants = async (storeId: string) =>
  (await db.productVariant.findMany({ where: { storeId, active: true }, include: { product: true }, orderBy: { product: { name: 'asc' } }, take: 1000 }))
    .map((v) => [v.id, `${v.product.name} ${variantLabel(v)} (${v.sku})`] as [string, string])
const categories = async (storeId: string) =>
  (await db.category.findMany({ where: { storeId }, orderBy: { name: 'asc' } })).map((c) => [c.id, c.name] as [string, string])
const suppliers = async (storeId: string) =>
  (await db.supplier.findMany({ where: { storeId } })).map((c) => [c.id, c.name] as [string, string])

const window = (d: Row) => {
  if (d.startsAt && d.endsAt && d.endsAt < d.startsAt) throw new AppError('Дуусах өдөр эхлэхээс өмнө байна.')
}
const link = (d: Row) => {
  if (d.link && !/^\/(?!\/)/.test(d.link)) throw new AppError('Холбоос нь дэлгүүр доторх зам байна, жишээ: /products')
}

export const RESOURCES: Record<string, Resource> = {
  categories: {
    title: 'Ангилал', model: 'category', view: 'products.view', edit: 'products.update', orderBy: { sortOrder: 'asc' },
    fields: [{ name: 'name', label: 'Нэр', required: true }, { name: 'parentId', label: 'Дээд ангилал', type: 'select', options: categories }, { name: 'sortOrder', label: 'Дараалал', type: 'number' }],
    prepare: (d) => { d.slug = slugify(d.name) || `c-${Date.now()}`; d.sortOrder ??= 0 },
    canDelete: async (storeId, row) =>
      (await db.product.count({ where: { storeId, categoryId: row.id } })) || (await db.category.count({ where: { storeId, parentId: row.id } }))
        ? 'Бараа эсвэл дэд ангилалтай тул устгах боломжгүй.' : null,
  },
  brands: {
    title: 'Брэнд', model: 'brand', view: 'products.view', edit: 'products.update', orderBy: { name: 'asc' },
    fields: [{ name: 'name', label: 'Нэр', required: true }],
    prepare: (d) => { d.slug = slugify(d.name) || `b-${Date.now()}` },
    canDelete: async (storeId, row) => (await db.product.count({ where: { storeId, brandId: row.id } })) ? 'Бараатай брэндийг устгах боломжгүй.' : null,
  },
  warehouses: {
    title: 'Агуулахын цэг', model: 'warehouse', view: 'inventory.view', edit: 'inventory.manage', orderBy: { name: 'asc' },
    fields: [{ name: 'name', label: 'Нэр', required: true }, { name: 'address', label: 'Хаяг' }],
    canDelete: async (storeId, row) =>
      row.isDefault || (await db.inventory.count({ where: { storeId, warehouseId: row.id, OR: [{ quantity: { not: 0 } }, { reserved: { not: 0 } }] } }))
        ? 'Үндсэн эсвэл үлдэгдэлтэй агуулахыг устгах боломжгүй.' : null,
  },
  suppliers: {
    title: 'Нийлүүлэгч', model: 'supplier', view: 'inventory.view', edit: 'inventory.manage', orderBy: { name: 'asc' },
    fields: [{ name: 'name', label: 'Нэр', required: true }, { name: 'phone', label: 'Утас' }, { name: 'email', label: 'И-мэйл' }, { name: 'note', label: 'Тэмдэглэл', type: 'textarea' }],
    canDelete: async (storeId, row) => (await db.purchaseOrder.count({ where: { storeId, supplierId: row.id } })) ? 'Татан авалттай нийлүүлэгчийг устгах боломжгүй.' : null,
  },
  'purchase-orders': {
    title: 'Татан авалт', model: 'purchaseOrder', view: 'inventory.view', edit: 'inventory.manage', orderBy: { createdAt: 'desc' },
    fields: [
      { name: 'supplierId', label: 'Нийлүүлэгч', type: 'select', options: suppliers, required: true },
      { name: 'variantId', label: 'Бараа', type: 'select', options: variants, required: true },
      { name: 'quantity', label: 'Тоо', type: 'number', required: true },
      { name: 'unitCost', label: 'Нэгж өртөг ₮', type: 'number', required: true },
    ],
    prepare: (d) => { if (d.quantity < 1) throw new AppError('Тоо 1-ээс их байна.') },
    canDelete: async (_s, row) => row.status === 'RECEIVED' ? 'Хүлээн авсан татан авалтыг устгахгүй.' : null,
  },
  coupons: {
    title: 'Купон', model: 'coupon', view: 'settings.manage', edit: 'settings.manage', orderBy: { code: 'asc' },
    fields: [
      { name: 'code', label: 'Код', required: true },
      { name: 'type', label: 'Төрөл', type: 'select', required: true, options: fixed({ PERCENT: 'Хувиар', FIXED: 'Тогтмол дүн', FREE_SHIPPING: 'Үнэгүй хүргэлт' }) },
      { name: 'value', label: 'Утга (% эсвэл ₮)', type: 'number' }, { name: 'minTotal', label: 'Доод захиалга ₮', type: 'number' },
      { name: 'maxDiscount', label: 'Дээд хөнгөлөлт ₮', type: 'number' }, { name: 'usageLimit', label: 'Нийт ашиглах тоо', type: 'number' },
      { name: 'perCustomer', label: 'Нэг хүнд', type: 'number' }, { name: 'firstOrder', label: 'Зөвхөн анхны захиалга', type: 'checkbox' },
      { name: 'startsAt', label: 'Эхлэх', type: 'date' }, { name: 'endsAt', label: 'Дуусах', type: 'date' }, { name: 'active', label: 'Идэвхтэй', type: 'checkbox' },
    ],
    prepare: (d) => {
      d.code = d.code.toUpperCase().replace(/\s/g, '')
      d.value ??= 0; d.minTotal ??= 0
      if (d.type === 'PERCENT' && (d.value < 1 || d.value > 100)) throw new AppError('Хувь 1–100 байна.')
      window(d)
    },
  },
  banners: {
    title: 'Баннер', model: 'banner', view: 'settings.manage', edit: 'settings.manage', orderBy: { sortOrder: 'asc' },
    fields: [
      { name: 'title', label: 'Гарчиг', required: true }, { name: 'subtitle', label: 'Дэд гарчиг' }, { name: 'link', label: 'Холбоос (/products)' },
      { name: 'mediaId', label: 'Зураг', type: 'image' },
      { name: 'placement', label: 'Байрлал', type: 'select', required: true, options: fixed({ HERO: 'Нүүрний том', SIDEBAR: 'Хажуугийн' }) },
      { name: 'sortOrder', label: 'Дараалал', type: 'number' }, { name: 'startsAt', label: 'Эхлэх', type: 'date' }, { name: 'endsAt', label: 'Дуусах', type: 'date' },
      { name: 'active', label: 'Идэвхтэй', type: 'checkbox' },
    ],
    prepare: (d) => { d.sortOrder ??= 0; link(d); window(d) },
  },
  'bank-accounts': {
    title: 'Банкны данс', model: 'bankAccount', view: 'settings.manage', edit: 'settings.manage', orderBy: { bankName: 'asc' },
    fields: [{ name: 'bankName', label: 'Банк', required: true }, { name: 'holder', label: 'Эзэмшигч', required: true }, { name: 'number', label: 'Дансны дугаар', required: true }, { name: 'iban', label: 'IBAN' }, { name: 'active', label: 'Идэвхтэй', type: 'checkbox' }],
  },
  zones: {
    title: 'Хүргэлтийн тариф', model: 'deliveryZone', view: 'delivery.manage', edit: 'delivery.manage', orderBy: { city: 'asc' },
    fields: [
      { name: 'method', label: 'Төрөл', type: 'select', required: true, options: fixed({ DELIVERY: 'Хотын хүргэлт', INTERCITY: 'Орон нутаг' }) },
      { name: 'city', label: 'Хот / Аймаг', required: true }, { name: 'district', label: 'Дүүрэг / Сум (хоосон = бүгд)' },
      { name: 'fee', label: 'Төлбөр ₮', type: 'number', required: true }, { name: 'eta', label: 'Хугацаа' }, { name: 'active', label: 'Идэвхтэй', type: 'checkbox' },
    ],
    prepare: (d) => { d.district ??= '' },
  },
  pickup: {
    title: 'Ирж авах цэг', model: 'pickupLocation', view: 'delivery.manage', edit: 'delivery.manage', orderBy: { name: 'asc' },
    fields: [{ name: 'name', label: 'Нэр', required: true }, { name: 'address', label: 'Хаяг', required: true }, { name: 'hours', label: 'Ажиллах цаг' }, { name: 'instructions', label: 'Заавар', type: 'textarea' }, { name: 'active', label: 'Идэвхтэй', type: 'checkbox' }],
  },
  reviews: {
    title: 'Сэтгэгдэл', model: 'review', view: 'customers.view', edit: 'customers.manage', orderBy: { createdAt: 'desc' }, noCreate: true,
    fields: [{ name: 'name', label: 'Нэр', required: true }, { name: 'rating', label: 'Үнэлгээ', type: 'number', required: true }, { name: 'text', label: 'Сэтгэгдэл', type: 'textarea', required: true }, { name: 'approved', label: 'Нийтлэх', type: 'checkbox' }],
    prepare: (d) => { if (d.rating < 1 || d.rating > 5) throw new AppError('Үнэлгээ 1–5 байна.') },
  },
}

const model = (r: Resource) => (db as any)[r.model]

export async function listResource(r: Resource, storeId: string): Promise<Row[]> {
  return model(r).findMany({ where: { storeId }, orderBy: r.orderBy, take: 500 })
}

export async function saveResource(r: Resource, storeId: string, actor: Actor, fd: FormData, id?: string) {
  await assertCanWrite(storeId)
  if (!id && r.noCreate) throw new AppError('Шинээр үүсгэх боломжгүй.')
  const before: Row | null = id ? await model(r).findFirst({ where: { id, storeId } }) : null
  if (id && !before) throw notFound()
  if (before?.status === 'RECEIVED') throw new AppError('Хүлээн авсан татан авалтыг засахгүй.')
  const data: Row = {}
  for (const f of r.fields) {
    const raw = fd.get(f.name)
    if (f.type === 'checkbox') { data[f.name] = !!raw; continue }
    if (f.type === 'image') {
      if (raw instanceof File && raw.size) data[f.name] = (await saveImage(storeId, raw)).id
      continue
    }
    const v = String(raw ?? '').trim().slice(0, 5000)
    if (!v) {
      if (f.required) throw new AppError(`"${f.label}" талбарыг бөглөнө үү.`)
      data[f.name] = f.type === 'number' || f.type === 'date' || f.type === 'select' ? null : f.type === 'textarea' || f.type === undefined ? null : v
      continue
    }
    if (f.type === 'number') {
      const n = Number(v)
      if (!Number.isInteger(n) || n < 0 || n > 2_000_000_000) throw new AppError(`"${f.label}" эерэг бүхэл тоо байна.`)
      data[f.name] = n
    } else if (f.type === 'date') data[f.name] = new Date(`${v}T00:00:00+08:00`)
    else if (f.type === 'select') {
      if (!(await f.options!(storeId)).some(([k]) => k === v)) throw notFound(f.label)
      data[f.name] = v
    } else data[f.name] = v
  }
  if (id && data.parentId === id) throw new AppError('Ангилал өөрийгөө дээд ангиллаа болгож болохгүй.')
  await r.prepare?.(data, storeId)
  try {
    const row = id ? await model(r).update({ where: { id }, data }) : await model(r).create({ data: { ...data, storeId } })
    if (before?.mediaId && data.mediaId) await deleteMedia(storeId, before.mediaId)
    await audit(actor, { storeId, action: id ? `${r.model}.update` : `${r.model}.create`, entity: r.model, entityId: row.id, detail: data })
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') throw new AppError('Ийм бичлэг аль хэдийн байна.')
    throw e
  }
}

export async function removeResource(r: Resource, storeId: string, actor: Actor, id: string) {
  const row = await model(r).findFirst({ where: { id, storeId } })
  if (!row) throw notFound()
  const blocked = await r.canDelete?.(storeId, row)
  if (blocked) throw new AppError(blocked)
  await model(r).delete({ where: { id } })
  await audit(actor, { storeId, action: `${r.model}.delete`, entity: r.model, entityId: id, detail: row })
}
