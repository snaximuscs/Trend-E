// Platform-level operations. Callers must already be verified super administrators.
import { db } from '@/lib/db'
import { AppError, notFound } from '@/lib/errors'
import { audit, type Actor } from '@/modules/audit'
import { notifyStore } from '@/modules/notifications/service'
import { setMember } from '@/modules/stores/service'

export async function getSetting(key: string) {
  return (await db.platformSetting.findUnique({ where: { key } }))?.value ?? ''
}

export async function setSetting(actor: Actor, key: string, value: string) {
  await db.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
  await audit(actor, { action: 'platform.setting', entity: 'PlatformSetting', entityId: key, detail: { value } })
}

export async function setUserSuspended(actor: Actor, userId: string, suspended: boolean) {
  if (userId === actor.userId) throw new AppError('Өөрийгөө түдгэлзүүлэх боломжгүй.')
  await db.user.update({ where: { id: userId }, data: { suspendedAt: suspended ? new Date() : null } })
  if (suspended) await db.session.deleteMany({ where: { userId } })
  await audit(actor, { action: suspended ? 'user.suspend' : 'user.restore', entity: 'User', entityId: userId })
}

export async function setSuperAdmin(actor: Actor, userId: string, value: boolean) {
  if (!value) {
    const others = await db.user.count({ where: { isSuperAdmin: true, suspendedAt: null, id: { not: userId } } })
    if (!others) throw new AppError('Сүүлчийн супер админыг хасах боломжгүй.')
  }
  await db.user.update({ where: { id: userId }, data: { isSuperAdmin: value } })
  await db.session.deleteMany({ where: { userId } })
  await audit(actor, { action: value ? 'superadmin.grant' : 'superadmin.revoke', entity: 'User', entityId: userId })
}

/** Support access is an explicit, visible, logged membership — never silent impersonation. */
export async function startSupport(actor: Actor, storeId: string, reason: string) {
  if (reason.trim().length < 5) throw new AppError('Шалтгаанаа бичнэ үү.')
  if (await db.storeMember.findUnique({ where: { storeId_userId: { storeId, userId: actor.userId! } } })) {
    throw new AppError('Та энэ дэлгүүрт аль хэдийн эрхтэй байна.')
  }
  await db.$transaction((tx) => setMember(tx, storeId, actor.userId!, 'STORE_ADMIN'))
  await audit(actor, { storeId, action: 'support.start', entity: 'Store', entityId: storeId, detail: { reason } })
  await notifyStore(storeId, 'SUPPORT', `Платформын дэмжлэг нэвтэрлээ: ${actor.name} (${reason})`, '/admin/logs')
}

export async function endSupport(actor: Actor, storeId: string) {
  const m = await db.storeMember.findUnique({ where: { storeId_userId: { storeId, userId: actor.userId! } }, include: { role: true } })
  if (!m || m.role.key === 'STORE_OWNER') throw notFound('Дэмжлэгийн эрх')
  await db.storeMember.delete({ where: { id: m.id } })
  await audit(actor, { storeId, action: 'support.end', entity: 'Store', entityId: storeId })
}
