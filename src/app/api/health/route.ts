import { health } from '@/modules/platform/health'

export const dynamic = 'force-dynamic'

// No versions, hosts or error text: this is reachable from outside.
export async function GET() {
  const h = await health()
  return Response.json({ status: h.ok ? 'ok' : 'degraded', database: h.database, redis: h.redis }, { status: h.ok ? 200 : 503, headers: { 'cache-control': 'no-store' } })
}
