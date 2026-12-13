import { Queue } from 'bullmq'
import nodemailer from 'nodemailer'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { redis } from '@/lib/redis'
import { decrypt, encrypt } from '@/lib/crypto'

export const QUEUE = 'trendshop-outbox'
let queue: Queue | undefined

async function enqueue(channel: 'EMAIL' | 'TELEGRAM', storeId: string | null, payload: object) {
  const job = await db.outboxJob.create({ data: { channel, storeId, payload: encrypt(JSON.stringify(payload)) } })
  if (!env.redisUrl) return // stays PENDING; the worker sweep picks it up
  try {
    queue ??= new Queue(QUEUE, { connection: redis() })
    await queue.add('send', { id: job.id }, { attempts: 5, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: true, removeOnFail: 500 })
  } catch (e) {
    console.error('queue unavailable, job left for sweep', (e as Error).message)
  }
}

export const sendEmail = (storeId: string | null, to: string, subject: string, text: string) =>
  enqueue('EMAIL', storeId, { to, subject, text })

/** In-app notification, plus e-mail / Telegram to the store when configured. Never throws. */
export async function notifyStore(storeId: string, type: string, title: string, link?: string) {
  try {
    await db.notification.create({ data: { storeId, type, title, link } })
    const store = await db.store.findUnique({ where: { id: storeId }, select: { email: true, name: true, slug: true } })
    if (store?.email && env.smtp().host) await sendEmail(storeId, store.email, `${store.name}: ${title}`, `${title}\n${link ? env.appUrl + link : ''}`)
    if (env.telegram().enabled && store?.slug === env.defaultStore) await enqueue('TELEGRAM', storeId, { text: title })
  } catch (e) {
    console.error('notify failed', (e as Error).message)
  }
}

export async function deliver(id: string) {
  const job = await db.outboxJob.findUnique({ where: { id } })
  if (!job || job.status === 'SENT') return
  try {
    const p = JSON.parse(decrypt(job.payload))
    if (job.channel === 'EMAIL') {
      const s = env.smtp()
      if (!s.host) throw new Error('SMTP is not configured')
      const transport = nodemailer.createTransport({ host: s.host, port: s.port, secure: s.port === 465, auth: s.user ? { user: s.user, pass: s.pass } : undefined })
      await transport.sendMail({ from: s.from || s.user, to: p.to, subject: p.subject, text: p.text })
    } else {
      const t = env.telegram()
      const res = await fetch(`https://api.telegram.org/bot${t.token}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: t.chatId, text: p.text }), signal: AbortSignal.timeout(10_000),
      })
      if (!res.ok) throw new Error(`Telegram ${res.status}`)
    }
    await db.outboxJob.update({ where: { id }, data: { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, lastError: null } })
  } catch (e) {
    await db.outboxJob.update({
      where: { id },
      data: { attempts: { increment: 1 }, status: job.attempts >= 4 ? 'FAILED' : 'PENDING', lastError: (e as Error).message.slice(0, 500) },
    })
    throw e
  }
}
