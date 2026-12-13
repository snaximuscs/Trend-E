import { db, transaction } from '@/lib/db'
import { AppError, forbidden, notFound } from '@/lib/errors'
import { slugify } from '@/lib/format'
import { ALL, type Permission } from '@/lib/permissions'
import { randomToken } from '@/lib/crypto'
import { audit, type Actor } from '@/modules/audit'
import { assertLimit } from '@/modules/subscriptions/service'
import { createUser, requestPasswordReset } from '@/modules/auth/service'

export type Ctx = { storeId: string; actor: Actor; perms: Set<Permission> }

/** Nobody may grant, or manage someone holding, permissions they do not have. */
function assertWithin(ctx: Ctx, perms: string[]) {
  if (perms.some((p) => !ctx.perms.has(p as Permission))) throw forbidden()
}

async function loadRole(storeId: string, roleId: string) {
  const role = await db.role.findFirst({ where: { id: roleId, storeId }, include: { perms: true } })
  if (!role) throw notFound('Эрх')
  return { ...role, keys: role.perms.map((p) => p.permissionKey) }
}

async function loadMember(ctx: Ctx, memberId: string) {
  const m = await db.storeMember.findFirst({ where: { id: memberId, storeId: ctx.storeId }, include: { role: { include: { perms: true } }, user: true } })
  if (!m) throw notFound('Ажилтан')
  assertWithin(ctx, m.role.perms.map((p) => p.permissionKey))
  return m
}

async function assertNotLastOwner(storeId: string, memberId: string) {
  const owners = await db.storeMember.findMany({ where: { storeId, disabled: false, role: { key: 'STORE_OWNER' } } })
  if (owners.length === 1 && owners[0].id === memberId) throw new AppError('Дэлгүүрийн сүүлчийн эзэмшигчийг хасах боломжгүй.')
}

export async function addStaff(ctx: Ctx, input: { email: string; name: string; roleId: string; password?: string }) {
  const role = await loadRole(ctx.storeId, input.roleId)
  assertWithin(ctx, role.keys)
  await assertLimit(ctx.storeId, 'staff')
  let user = await db.user.findUnique({ where: { email: input.email.trim().toLowerCase() } })
  // An existing account keeps its own password; it only gains membership of this store.
  if (user && (await db.storeMember.findUnique({ where: { storeId_userId: { storeId: ctx.storeId, userId: user.id } } }))) {
    throw new AppError('Энэ хэрэглэгч аль хэдийн ажилтнаар бүртгэлтэй байна.')
  }
  const invited = !user && !input.password
  user ??= await createUser({ email: input.email, name: input.name, password: input.password || randomToken() })
  await db.storeMember.create({ data: { storeId: ctx.storeId, userId: user.id, roleId: role.id } })
  if (invited) await requestPasswordReset(user.email, `staff:${ctx.storeId}`)
  await audit(ctx.actor, { storeId: ctx.storeId, action: 'staff.add', entity: 'StoreMember', entityId: user.id, detail: { email: user.email, role: role.name } })
}

export async function updateStaff(ctx: Ctx, memberId: string, input: { roleId: string; disabled: boolean }) {
  const member = await loadMember(ctx, memberId)
  const role = await loadRole(ctx.storeId, input.roleId)
  assertWithin(ctx, role.keys)
  if (input.disabled || role.key !== 'STORE_OWNER') await assertNotLastOwner(ctx.storeId, memberId)
  if (!input.disabled && member.disabled) await assertLimit(ctx.storeId, 'staff')
  await db.storeMember.update({ where: { id: memberId }, data: { roleId: role.id, disabled: input.disabled } })
  await audit(ctx.actor, { storeId: ctx.storeId, action: 'staff.update', entity: 'StoreMember', entityId: memberId, detail: { from: member.role.name, to: role.name, disabled: input.disabled } })
}

/** Removes the membership only; the account stays for other stores and order history. */
export async function removeStaff(ctx: Ctx, memberId: string) {
  const member = await loadMember(ctx, memberId)
  await assertNotLastOwner(ctx.storeId, memberId)
  await db.storeMember.delete({ where: { id: memberId } })
  await audit(ctx.actor, { storeId: ctx.storeId, action: 'staff.remove', entity: 'StoreMember', entityId: memberId, detail: { email: member.user.email } })
}

/** Store managers never see or set another person's password: they trigger a reset e-mail and end sessions. */
export async function resetStaffAccess(ctx: Ctx, memberId: string) {
  const member = await loadMember(ctx, memberId)
  await db.session.deleteMany({ where: { userId: member.userId } })
  await requestPasswordReset(member.user.email, `staff:${ctx.storeId}`)
  await audit(ctx.actor, { storeId: ctx.storeId, action: 'staff.reset', entity: 'StoreMember', entityId: memberId })
}

export async function saveRole(ctx: Ctx, input: { id?: string; name: string; perms: string[] }) {
  const perms = input.perms.filter((p): p is Permission => (ALL as string[]).includes(p))
  assertWithin(ctx, perms)
  const name = input.name.trim()
  if (name.length < 2) throw new AppError('Эрхийн нэрийг оруулна уу.')
  if (input.id) {
    const role = await loadRole(ctx.storeId, input.id)
    if (role.system) throw new AppError('Үндсэн эрхийг өөрчлөх боломжгүй. Шинэ эрх үүсгэнэ үү.')
    assertWithin(ctx, role.keys)
  }
  await transaction(async (tx) => {
    const role = input.id
      ? await tx.role.update({ where: { id: input.id }, data: { name } })
      : await tx.role.create({ data: { storeId: ctx.storeId, name, key: `C_${slugify(name)}_${randomToken(3)}` } })
    await tx.rolePermission.deleteMany({ where: { roleId: role.id } })
    await tx.rolePermission.createMany({ data: perms.map((permissionKey) => ({ roleId: role.id, permissionKey })) })
    await audit(ctx.actor, { storeId: ctx.storeId, action: 'role.save', entity: 'Role', entityId: role.id, detail: { name, perms } }, tx)
  })
}
