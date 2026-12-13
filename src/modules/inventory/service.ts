import { db, transaction, type Tx } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'

type Move = { storeId: string; variantId: string; warehouseId: string; change: number; reason: string; userId?: string | null; orderId?: string }

/** Changes available stock atomically and records the movement. Refuses to go below zero unless allowed. */
export async function moveStock(tx: Tx, m: Move, opts: { allowNegative?: boolean; reserve?: number } = {}) {
  const key = { variantId_warehouseId: { variantId: m.variantId, warehouseId: m.warehouseId } }
  if (!(await tx.inventory.findUnique({ where: key }))) {
    await tx.inventory.create({ data: { storeId: m.storeId, variantId: m.variantId, warehouseId: m.warehouseId } })
  }
  const done = await tx.inventory.updateMany({
    where: {
      storeId: m.storeId, variantId: m.variantId, warehouseId: m.warehouseId,
      ...(m.change < 0 && !opts.allowNegative ? { quantity: { gte: -m.change } } : {}),
    },
    data: { quantity: { increment: m.change }, reserved: { increment: opts.reserve ?? 0 } },
  })
  if (!done.count) throw new AppError('Барааны үлдэгдэл хүрэлцэхгүй байна.', 409)
  const row = await tx.inventory.findUniqueOrThrow({ where: key })
  if (m.change) {
    await tx.inventoryMovement.create({ data: { ...m, before: row.quantity - m.change, after: row.quantity } })
  }
  return row
}

async function ownWarehouse(tx: Tx, storeId: string, id?: string) {
  const w = await tx.warehouse.findFirst({ where: id ? { id, storeId } : { storeId }, orderBy: { isDefault: 'desc' } })
  if (!w) throw notFound('Агуулах')
  return w
}

export async function adjustStock(storeId: string, userId: string | null, input: { variantId: string; warehouseId?: string; change: number; reason: string; lowThreshold?: number }) {
  if (!Number.isInteger(input.change)) throw new AppError('Тоо ширхэг буруу байна.')
  return transaction(async (tx) => {
    const variant = await tx.productVariant.findFirst({ where: { id: input.variantId, storeId } })
    if (!variant) throw notFound('Бараа')
    const w = await ownWarehouse(tx, storeId, input.warehouseId)
    const row = await moveStock(tx, { storeId, userId, variantId: variant.id, warehouseId: w.id, change: input.change, reason: input.reason || 'Гар залруулга' })
    if (input.lowThreshold !== undefined) await tx.inventory.update({ where: { id: row.id }, data: { lowThreshold: input.lowThreshold } })
    return row
  })
}

export async function transferStock(storeId: string, userId: string | null, input: { variantId: string; fromId: string; toId: string; quantity: number }) {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.fromId === input.toId) throw new AppError('Шилжүүлгийн мэдээлэл буруу байна.')
  return transaction(async (tx) => {
    const variant = await tx.productVariant.findFirst({ where: { id: input.variantId, storeId } })
    if (!variant) throw notFound('Бараа')
    const from = await ownWarehouse(tx, storeId, input.fromId)
    const to = await ownWarehouse(tx, storeId, input.toId)
    const base = { storeId, userId, variantId: variant.id }
    await moveStock(tx, { ...base, warehouseId: from.id, change: -input.quantity, reason: `Шилжүүлэг → ${to.name}` })
    await moveStock(tx, { ...base, warehouseId: to.id, change: input.quantity, reason: `Шилжүүлэг ← ${from.name}` })
  })
}

export async function receivePurchase(storeId: string, userId: string | null, id: string) {
  return transaction(async (tx) => {
    const done = await tx.purchaseOrder.updateMany({ where: { id, storeId, status: 'ORDERED' }, data: { status: 'RECEIVED', receivedAt: new Date() } })
    if (!done.count) throw new AppError('Энэ татан авалтыг хүлээн авах боломжгүй.')
    const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id } })
    const w = await ownWarehouse(tx, storeId)
    await moveStock(tx, { storeId, userId, variantId: po.variantId, warehouseId: w.id, change: po.quantity, reason: 'Татан авалт' })
    await tx.productVariant.update({ where: { id: po.variantId }, data: { cost: po.unitCost } })
  })
}

export async function lowStock(storeId: string, take = 50) {
  const rows = await db.inventory.findMany({
    where: { storeId, variant: { active: true, product: { status: 'ACTIVE' } } },
    include: { variant: { include: { product: true } } },
    orderBy: { quantity: 'asc' },
    take: 500,
  })
  return rows.filter((r) => r.quantity <= r.lowThreshold).slice(0, take)
}
