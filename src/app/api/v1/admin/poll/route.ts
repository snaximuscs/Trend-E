import { db } from '@/lib/db'
import { currentUser, getCookie, myStores, STORE_COOKIE } from '@/lib/web'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await currentUser()
  if (!user) return new Response(null, { status: 401 })
  const members = await myStores(user.id)
  const slug = await getCookie(STORE_COOKIE)
  const m = members.find((x) => x.store.slug === slug) ?? members.find((x) => x.store.slug === env.defaultStore) ?? members[0]
  if (!m || !m.role.perms.some((p) => p.permissionKey === 'dashboard.view')) return new Response(null, { status: 403 })
  const [unread, latest] = await Promise.all([
    db.notification.count({ where: { storeId: m.storeId, readAt: null } }),
    db.notification.findFirst({ where: { storeId: m.storeId }, orderBy: { createdAt: 'desc' }, select: { id: true } }),
  ])
  return Response.json({ unread, latest: latest?.id ?? null }, { headers: { 'cache-control': 'no-store' } })
}
