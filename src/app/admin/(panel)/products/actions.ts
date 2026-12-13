'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { act, fields, int, requireAdmin, str, type ActionState } from '@/lib/web'
import { audit } from '@/modules/audit'
import { deleteMedia, saveImage } from '@/modules/media/service'
import { duplicateProduct, saveProduct, saveVariant, type ProductInput } from '@/modules/products/service'
import { importProducts } from '@/modules/products/sheet'

const done = () => revalidatePath('/', 'layout')

export async function saveProductAction(storeId: string, id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  let created = ''
  const state = await act(async () => {
    const ctx = await requireAdmin(id ? 'products.update' : 'products.create', storeId)
    const input = { ...fields(fd), featured: !!fd.get('featured') } as unknown as ProductInput
    const p = await saveProduct(storeId, ctx.actor, input, id ?? undefined, {
      stock: Number(str(fd, 'stock')) || 0, sku: str(fd, 'sku') || undefined, cost: str(fd, 'cost') ? int(fd, 'cost') : undefined,
    })
    if (!id) created = p.id
    done()
  })
  if (created) redirect(`/admin/products/${created}`)
  return state
}

export async function productOp(storeId: string, id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let goto = ''
  const state = await act(async () => {
    const op = str(fd, 'op')
    const ctx = await requireAdmin(op === 'duplicate' ? 'products.create' : 'products.delete', storeId)
    if (op === 'duplicate') goto = `/admin/products/${(await duplicateProduct(storeId, ctx.actor, id)).id}`
    else {
      // archive / restore; history keeps referring to the product
      const done = await db.product.updateMany({ where: { id, storeId }, data: { status: op === 'archive' ? 'ARCHIVED' : 'DRAFT' } })
      if (!done.count) throw notFound('Бараа')
      await audit(ctx.actor, { storeId, action: `product.${op}`, entity: 'Product', entityId: id })
    }
    done()
  })
  if (goto) redirect(goto)
  return state
}

export async function variantAction(storeId: string, productId: string, id: string | null, _: ActionState, fd: FormData) {
  return act(async () => {
    await requireAdmin('products.update', storeId)
    await saveVariant(storeId, productId, { ...fields(fd), active: !!fd.get('active') }, id ?? undefined)
    if (id) {
      const imageId = str(fd, 'imageId') || null
      if (imageId && !(await db.productImage.findFirst({ where: { storeId, productId, mediaId: imageId } }))) throw notFound('Зураг')
      await db.productVariant.updateMany({ where: { id, storeId }, data: { imageId } })
    }
    done()
  })
}

export async function uploadImages(storeId: string, productId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    await requireAdmin('products.update', storeId)
    if (!(await db.product.findFirst({ where: { id: productId, storeId } }))) throw notFound('Бараа')
    const files = fd.getAll('images').filter((f): f is File => f instanceof File && f.size > 0)
    if (!files.length) throw new AppError('Зураг сонгоно уу.')
    let order = await db.productImage.count({ where: { productId } })
    if (order + files.length > 12) throw new AppError('Нэг бараанд 12 хүртэл зураг.')
    for (const f of files) {
      const media = await saveImage(storeId, f)
      await db.productImage.create({ data: { storeId, productId, mediaId: media.id, sortOrder: order++ } })
    }
    done()
    return `${files.length} зураг нэмэгдлээ.`
  })
}

export async function arrangeImages(storeId: string, productId: string, ids: string[]) {
  return act(async () => {
    await requireAdmin('products.update', storeId)
    for (const [i, id] of ids.slice(0, 12).entries()) await db.productImage.updateMany({ where: { id, storeId, productId }, data: { sortOrder: i } })
    done()
    return 'Дараалал хадгаллаа.'
  })
}

export async function removeImage(storeId: string, imageId: string) {
  return act(async () => {
    await requireAdmin('products.update', storeId)
    const img = await db.productImage.findFirst({ where: { id: imageId, storeId } })
    if (!img) throw notFound('Зураг')
    await db.productImage.delete({ where: { id: imageId } })
    await db.productVariant.updateMany({ where: { storeId, imageId: img.mediaId }, data: { imageId: null } })
    // the file stays while another product or a past order still shows it
    const used = (await db.productImage.count({ where: { mediaId: img.mediaId } })) + (await db.orderItem.count({ where: { storeId, imageId: img.mediaId } }))
    if (!used) await deleteMedia(storeId, img.mediaId)
    done()
    return 'Зураг устгалаа.'
  })
}

export async function bulkProducts(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const op = str(fd, 'op')
    const ctx = await requireAdmin(op === 'archive' ? 'products.delete' : 'products.update', storeId)
    const ids = fd.getAll('ids').map(String).slice(0, 200)
    if (!ids.length) throw new AppError('Бараа сонгоно уу.')
    const where = { storeId, id: { in: ids } }
    if (op === 'price' || op === 'discount') {
      const percent = int(fd, 'percent')
      if (percent < -90 || percent > 500) throw new AppError('Хувь буруу байна.')
      if (op === 'discount' && percent >= 100) throw new AppError('Хямдрал 100%-иас бага байна.')
      for (const p of await db.product.findMany({ where })) {
        const data = op === 'price' ? { price: Math.max(1, Math.round((p.price * (100 + percent)) / 100)), salePrice: null }
          : { salePrice: percent > 0 ? Math.round((p.price * (100 - percent)) / 100) : null, saleStartsAt: null, saleEndsAt: str(fd, 'until') ? new Date(`${str(fd, 'until')}T00:00:00+08:00`) : null }
        await db.product.update({ where: { id: p.id }, data })
      }
    } else if (op === 'archive') await db.product.updateMany({ where, data: { status: 'ARCHIVED' } })
    else if (op === 'show') await db.product.updateMany({ where, data: { status: 'ACTIVE' } })
    else if (op === 'hide') await db.product.updateMany({ where, data: { status: 'DRAFT' } })
    else if (op === 'feature') await db.product.updateMany({ where, data: { featured: true } })
    else throw new AppError('Үйлдэл сонгоно уу.')
    await audit(ctx.actor, { storeId, action: `product.bulk.${op}`, entity: 'Product', detail: { count: ids.length, percent: str(fd, 'percent') } })
    done()
    return `${ids.length} бараа шинэчлэгдлээ.`
  })
}

export async function importAction(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('products.import', storeId)
    const file = fd.get('file')
    if (!(file instanceof File) || !file.size) throw new AppError('Файл сонгоно уу.')
    const r = await importProducts(storeId, ctx.actor, file)
    done()
    if (r.errors.length) throw new AppError(`Нэмсэн ${r.created}, шинэчилсэн ${r.updated}. Алдаа: ${r.errors.slice(0, 5).join('; ')}`)
    return `Нэмсэн ${r.created}, шинэчилсэн ${r.updated}.`
  })
}
