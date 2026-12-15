import 'server-only'
import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { notFound as nextNotFound, redirect } from 'next/navigation'
import { unstable_rethrow } from 'next/navigation'
import { ZodError } from 'zod'
import { db } from './db'
import { env } from './env'
import { AppError, forbidden } from './errors'
import { ALL, type Permission } from './permissions'
import { sessionUser } from '@/modules/auth/service'
import { GUEST_PHONE_COOKIE, readGuestPhone } from '@/modules/auth/phone'
import type { Actor } from '@/modules/audit'

export const SESSION_COOKIE = 'ts_session'
/** One-shot message shown after a redirect (e.g. "signed out"); readable by the page script that clears it. */
export const FLASH_COOKIE = 'ts_flash'
/** Only same-site relative paths, so `next` cannot be used as an open redirect. */
export const safeNext = (v: string, d = '/account') => (/^\/(?![/\\])[\w\-/?=&%.]*$/.test(v) ? v : d)
export const CART_COOKIE = 'ts_cart'
export const STORE_COOKIE = 'ts_admin_store'

export type ActionState = { ok?: string; error?: string }

export async function meta() {
  const h = await headers()
  // Nginx sets X-Real-IP from Cloudflare's CF-Connecting-IP; the app only listens on loopback.
  return { ip: h.get('x-real-ip') ?? 'local', userAgent: h.get('user-agent') }
}

export async function setCookie(name: string, value: string, maxAge: number) {
  ;(await cookies()).set(name, value, { httpOnly: true, sameSite: 'lax', secure: env.appUrl.startsWith('https:'), path: '/', maxAge })
}
export const getCookie = async (name: string) => (await cookies()).get(name)?.value
/** Storefront colour scheme; dark unless the visitor switched to light. */
export const shopDark = async () => (await getCookie('theme')) !== 'light'

export const currentUser = cache(async () => sessionUser(await getCookie(SESSION_COOKIE)))

/** The phone this visitor proved by SMS: the account's verified number, else a guest's signed cookie. */
export async function verifiedPhone(user?: { phone: string | null; phoneVerifiedAt: Date | null } | null) {
  const u = user === undefined ? await currentUser() : user
  if (u?.phoneVerifiedAt && u.phone) return u.phone
  return readGuestPhone(await getCookie(GUEST_PHONE_COOKIE))
}

/** The store-local phone verification page, coming back to `next` afterwards. */
export function verifyHref(next: string) {
  const prefix = next.match(/^\/store\/[^/?#]+/)?.[0] ?? ''
  return `${prefix}/verify-sms?next=${encodeURIComponent(next)}`
}

/** Shoppers prove their phone right after signing in; staff heading to a panel are not held up. */
export function signedInTarget(user: { phoneVerifiedAt: Date | null }, next: string) {
  const to = safeNext(next)
  return user.phoneVerifiedAt || /^\/(admin|superadmin|store-admin)(\/|$)/.test(to) ? to : verifyHref(to)
}

export async function requireUser(next = '/account') {
  const user = await currentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  return user
}

export async function actorOf(user: { id: string; name: string }): Promise<Actor> {
  return { userId: user.id, name: user.name, ip: (await meta()).ip }
}

export async function requireSuper() {
  const user = await currentUser()
  if (!user) redirect('/superadmin/login')
  if (!user.isSuperAdmin) nextNotFound()
  return { user, actor: await actorOf(user) }
}

/** Platform login/SMS keys: a super admin or the owner of the main store. */
export async function requireIntegrations() {
  const user = await currentUser()
  const { canManageIntegrations } = await import('@/modules/platform/integrations')
  if (!user || !(await canManageIntegrations(user))) nextNotFound()
  return { user, actor: await actorOf(user) }
}

export const myStores = cache(async (userId: string) =>
  db.storeMember.findMany({
    where: { userId, disabled: false, store: { status: { not: 'ARCHIVED' } } },
    include: { store: true, role: { include: { perms: true } } },
    orderBy: { createdAt: 'asc' },
  }))

/**
 * Resolves the store an administrator is working in and checks membership on the server.
 * A store id coming from the browser is only ever used to look up the caller's own membership.
 */
export async function requireAdmin(permission?: Permission, storeId?: string) {
  const user = await currentUser()
  if (!user) redirect('/admin/login')
  const members = await myStores(user.id)
  const slug = await getCookie(STORE_COOKIE)
  const member = storeId ? members.find((m) => m.storeId === storeId)
    : members.find((m) => m.store.slug === slug) ?? members.find((m) => m.store.slug === env.defaultStore) ?? members[0]
  if (!member) redirect('/admin/login?denied=1')
  if (member.store.status === 'SUSPENDED') redirect('/admin/login?suspended=1')
  const perms = new Set(member.role.perms.map((p) => p.permissionKey).filter((p): p is Permission => (ALL as string[]).includes(p)))
  if (permission && !perms.has(permission)) throw forbidden()
  const actor = await actorOf(user)
  return { user, store: member.store, storeId: member.storeId, perms, actor, roleName: member.role.name, members, can: (p: Permission) => perms.has(p) }
}
export type AdminCtx = Awaited<ReturnType<typeof requireAdmin>>

/** Server Action wrapper: expected errors become form messages, unexpected ones are logged and hidden. */
export async function act(fn: () => Promise<string | void>): Promise<ActionState> {
  try {
    return { ok: (await fn()) || 'Амжилттай хадгаллаа.' }
  } catch (e) {
    unstable_rethrow(e)
    if (e instanceof AppError) return { error: e.message }
    if (e instanceof ZodError) return { error: e.issues[0]?.message ?? 'Мэдээллээ шалгана уу.' }
    console.error(JSON.stringify({ level: 'error', at: new Date().toISOString(), error: (e as Error).stack }))
    return { error: 'Алдаа гарлаа. Дахин оролдоно уу.' }
  }
}

export const fields = (fd: FormData) => Object.fromEntries([...fd].filter(([, v]) => typeof v === 'string')) as Record<string, string>
export const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
export const int = (fd: FormData, k: string) => {
  const n = Number(str(fd, k))
  if (!Number.isInteger(n)) throw new AppError('Тоон утга буруу байна.')
  return n
}

/** Path prefix of a storefront: the primary store lives at the root. */
export const base = (slug: string) => (slug === env.defaultStore ? '' : `/store/${slug}`)

export const getStore = cache(async (slug: string) => {
  const store = await db.store.findUnique({ where: { slug } })
  if (!store || store.status === 'ARCHIVED') nextNotFound()
  return store
})
