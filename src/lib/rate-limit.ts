import { env } from './env'
import { redis } from './redis'
import { AppError } from './errors'

const memory = new Map<string, { n: number; until: number }>()

/** Fixed-window limiter. Redis when configured, per-process memory otherwise. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  let n: number
  if (env.redisUrl) {
    const k = `trendshop:rl:${key}`
    const r = redis()
    n = await r.incr(k)
    if (n === 1) await r.expire(k, windowSec)
  } else {
    const now = Date.now()
    if (memory.size > 10_000) for (const [k, v] of memory) if (v.until < now) memory.delete(k)
    const hit = memory.get(key)
    if (!hit || hit.until < now) memory.set(key, { n: (n = 1), until: now + windowSec * 1000 })
    else n = ++hit.n
  }
  if (n > max) throw new AppError('Хэт олон оролдлого хийлээ. Түр хүлээгээд дахин оролдоно уу.', 429)
}
