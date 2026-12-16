import { Worker } from 'bullmq'
import { db } from '@/lib/db'
import { assertEnv, env } from '@/lib/env'
import { redis } from '@/lib/redis'
import { deliver, QUEUE } from '@/modules/notifications/service'
import { expireReservations } from '@/modules/orders/service'
import { expireUnpaid } from '@/modules/orders/expiry'
import { reconcile } from '@/modules/payments/qpay'

assertEnv()

const worker = env.redisUrl
  ? new Worker(QUEUE, async (job) => deliver(job.data.id), { connection: redis().duplicate({ maxRetriesPerRequest: null }) })
  : null
worker?.on('failed', (job, e) => console.error(JSON.stringify({ level: 'error', job: job?.id, error: e.message })))

let busy = false
async function sweep() {
  if (busy) return
  busy = true
  try {
    // picks up jobs that never reached the queue (Redis down) and retries them
    const stale = await db.outboxJob.findMany({ where: { status: 'PENDING', createdAt: { lt: new Date(Date.now() - 60_000) }, attempts: { lt: 5 } }, take: 25 })
    for (const j of stale) await deliver(j.id).catch(() => {})
    await expireUnpaid()
    await expireReservations(env.reservationHours)
    await reconcile()
    await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } })
    await db.cart.deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - 60 * 86400_000) } } })
    await db.platformSetting.upsert({ where: { key: 'worker.heartbeat' }, create: { key: 'worker.heartbeat', value: new Date().toISOString() }, update: { value: new Date().toISOString() } })
  } catch (e) {
    console.error(JSON.stringify({ level: 'error', msg: 'sweep failed', error: (e as Error).message }))
  } finally {
    busy = false
  }
}
const timer = setInterval(sweep, 60_000)
void sweep()

async function stop() {
  clearInterval(timer)
  await worker?.close()
  await db.$disconnect()
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
console.log('trend-e-shop worker started')
