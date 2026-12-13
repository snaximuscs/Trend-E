import { Redis } from 'ioredis'
import { env } from './env'

let client: Redis | undefined

export function redis() {
  if (!env.redisUrl) throw new Error('REDIS_URL is not configured')
  client ??= new Redis(env.redisUrl, { maxRetriesPerRequest: 2 })
  return client
}
