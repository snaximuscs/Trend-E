import { db } from '@/lib/db'
import { rateLimit } from '@/lib/rate-limit'
import { checkInvoice } from '@/modules/payments/qpay'

export const dynamic = 'force-dynamic'

// The callback is only a hint: nothing in the request is trusted, QPay is asked what was actually paid.
async function handle(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  try {
    await rateLimit(`qpaycb:${req.headers.get('x-real-ip') ?? 'local'}`, 120, 60)
  } catch {
    return new Response('slow down', { status: 429 })
  }
  const inv = await db.providerInvoice.findUnique({ where: { callback: token } })
  if (!inv) return new Response('not found', { status: 404 })
  try {
    await checkInvoice(inv.id)
    return new Response('SUCCESS')
  } catch {
    return new Response('retry', { status: 502 })
  }
}
export { handle as GET, handle as POST }
