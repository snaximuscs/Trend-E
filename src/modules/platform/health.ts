import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { redis } from '@/lib/redis'

const within = <T>(p: Promise<T>, ms = 2000) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))])

export async function health() {
  const database = await within(db.$queryRaw`SELECT 1`).then(() => 'ok', () => 'error')
  const cache = !env.redisUrl ? 'not-configured' : await within(redis().ping()).then(() => 'ok', () => 'error')
  return { database, redis: cache, ok: database === 'ok' && cache !== 'error' }
}
