import { readFile } from 'node:fs/promises'
import type { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { currentUser, myStores } from '@/lib/web'
import { mediaPath } from '@/modules/media/service'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // public links end in .webp so Cloudflare caches them; the id is the part before it
  const id = (await params).id.replace(/\.webp$/, '')
  const m = await db.mediaFile.findUnique({ where: { id } })
  if (!m) return new Response(null, { status: 404 })
  if (m.isPrivate) {
    // payment receipts: only staff of the owning store who may see payments
    const user = await currentUser()
    const member = user && (await myStores(user.id)).find((x) => x.storeId === m.storeId)
    if (!member?.role.perms.some((p) => p.permissionKey === 'payments.view')) return new Response(null, { status: 404 })
  }
  const data = await readFile(mediaPath(m, req.nextUrl.searchParams.get('thumb') === '1')).catch(() => null)
  if (!data) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(data), {
    headers: {
      'content-type': m.mime,
      'x-content-type-options': 'nosniff',
      'cache-control': m.isPrivate ? 'private, no-store' : 'public, max-age=31536000, immutable',
    },
  })
}
