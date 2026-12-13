import { db, isUniqueError, transaction, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { slugify } from '@/lib/format'
import { ALL, DEFAULT_ROLES } from '@/lib/permissions'
import { audit, type Actor } from '@/modules/audit'
import { DEFAULT_PLANS } from '@/modules/subscriptions/service'

export const RESERVED_SLUGS = ['admin', 'api', 'superadmin', 'saas', 'store', 's', 'www', 'media', 'login']

export const DEFAULT_CATEGORIES = [
  'Хувцас', 'Гутал', 'Цүнх', 'Загварын хэрэгсэл', 'Цахилгаан бараа', 'Гар утасны хэрэгсэл', 'Гоо сайхан', 'Гэр ахуй', 'Хүүхдийн бараа',
]

/** Idempotent platform bootstrap: permissions and subscription plans. */
export async function ensurePlatform() {
  for (const key of ALL) await db.permission.upsert({ where: { key }, create: { key }, update: {} })
  for (const plan of DEFAULT_PLANS) await db.subscriptionPlan.upsert({ where: { key: plan.key }, create: plan, update: {} })
}

async function seedStore(tx: Tx, storeId: string) {
  for (const r of DEFAULT_ROLES) {
    await tx.role.create({ data: { storeId, key: r.key, name: r.name, system: true, perms: { create: r.perms.map((permissionKey) => ({ permissionKey })) } } })
  }
  await tx.warehouse.create({ data: { storeId, name: 'Үндсэн агуулах', isDefault: true } })
  await tx.storeCounter.create({ data: { storeId, key: 'order' } })
  await tx.paymentProvider.createMany({
    data: [
      { storeId, key: 'BANK', label: 'Дансны шилжүүлэг' },
      { storeId, key: 'COD', label: 'Хүргэлтээр төлөх' },
      { storeId, key: 'PICKUP', label: 'Очиж авахдаа төлөх' },
      { storeId, key: 'CASH', label: 'Бэлнээр' },
      { storeId, key: 'QPAY', label: 'QPay', enabled: false },
    ],
  })
}

export async function createStore(actor: Actor, input: { name: string; slug?: string; ownerId?: string; planKey?: string; categories?: boolean }) {
  const name = input.name.trim()
  const slug = slugify(input.slug || name)
  if (name.length < 2 || slug.length < 2 || RESERVED_SLUGS.includes(slug)) throw new AppError('Дэлгүүрийн нэр эсвэл холбоос тохирохгүй байна.')
  const plan = await db.subscriptionPlan.findUniqueOrThrow({ where: { key: input.planKey || 'FREE' } })
  try {
    return await transaction(async (tx) => {
      const store = await tx.store.create({ data: { name, slug } })
      await seedStore(tx, store.id)
      const endsAt = plan.trialDays ? new Date(Date.now() + plan.trialDays * 86400_000) : null
      await tx.subscription.create({ data: { storeId: store.id, planId: plan.id, endsAt, status: plan.trialDays ? 'TRIAL' : 'ACTIVE' } })
      if (input.ownerId) await setMember(tx, store.id, input.ownerId, 'STORE_OWNER')
      if (input.categories) {
        for (const [i, c] of DEFAULT_CATEGORIES.entries()) await tx.category.create({ data: { storeId: store.id, name: c, slug: slugify(c), sortOrder: i } })
      }
      await audit(actor, { storeId: store.id, action: 'store.create', entity: 'Store', entityId: store.id, detail: { name, slug } }, tx)
      return store
    })
  } catch (e) {
    if (isUniqueError(e)) throw new AppError('Энэ холбоостой дэлгүүр бүртгэлтэй байна.')
    throw e
  }
}

export async function setMember(tx: Tx, storeId: string, userId: string, roleKey: string) {
  const role = await tx.role.findUniqueOrThrow({ where: { storeId_key: { storeId, key: roleKey } } })
  await tx.storeMember.upsert({
    where: { storeId_userId: { storeId, userId } },
    create: { storeId, userId, roleId: role.id },
    update: { roleId: role.id, disabled: false },
  })
}

export async function setStoreStatus(actor: Actor, storeId: string, status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED') {
  await db.store.update({ where: { id: storeId }, data: { status } })
  await audit(actor, { storeId, action: 'store.status', entity: 'Store', entityId: storeId, detail: { status } })
}

export async function transferOwnership(actor: Actor, storeId: string, newOwnerId: string) {
  await transaction(async (tx) => {
    const owners = await tx.storeMember.findMany({ where: { storeId, role: { key: 'STORE_OWNER' } } })
    await setMember(tx, storeId, newOwnerId, 'STORE_OWNER')
    for (const o of owners) if (o.userId !== newOwnerId) await setMember(tx, storeId, o.userId, 'STORE_ADMIN')
    await audit(actor, { storeId, action: 'store.transfer', entity: 'Store', entityId: storeId, detail: { newOwnerId } }, tx)
  })
}
