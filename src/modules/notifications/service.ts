import { Queue } from 'bullmq'
import nodemailer from 'nodemailer'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { redis } from '@/lib/redis'
import { decrypt, encrypt } from '@/lib/crypto'
import { smtpConfig, type Smtp } from '@/modules/platform/integrations'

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

/**
 * Port 465 is TLS from the start, the others upgrade with STARTTLS. In a sandbox whose only way out is an
 * HTTP CONNECT proxy (HTTPS_PROXY), the connection goes through it; the proxy must allow the mail port.
 */
export function mailer(s: Smtp) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
  const local = /^(localhost|127\.|\[?::1)/.test(s.host)
  return nodemailer.createTransport({
    host: s.host, port: s.port, secure: s.port === 465, requireTLS: s.port === 587,
    auth: s.user ? { user: s.user, pass: s.pass } : undefined,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    ...(proxy && !local ? { proxy } : {}),
  })
}

/** Sends at once (not through the queue) so the panel can show the server's own error. */
export async function sendTestEmail(to: string, s?: Smtp) {
  const c = s ?? await smtpConfig()
  if (!c.host) throw new Error('SMTP тохируулаагүй байна.')
  const t = mailer(c)
  try {
    await t.sendMail({ from: c.from || c.user, to, subject: 'Trend Shop: туршилтын и-мэйл', text: `SMTP тохиргоо ажиллаж байна.\n${env.appUrl}` })
  } finally {
    t.close()
  }
}

export const sendEmail = (storeId: string | null, to: string, subject: string, text: string) =>
  enqueue('EMAIL', storeId, { to, subject, text })

/** In-app notification, plus e-mail / Telegram to the store when configured. Never throws. */
export async function notifyStore(storeId: string, type: string, title: string, link?: string) {
  try {
    await db.notification.create({ data: { storeId, type, title, link } })
    const store = await db.store.findUnique({ where: { id: storeId }, select: { email: true, name: true, slug: true } })
    if (store?.email && (await smtpConfig()).host) await sendEmail(storeId, store.email, `${store.name}: ${title}`, `${title}\n${link ? env.appUrl + link : ''}`)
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
      const s = await smtpConfig()
      if (!s.host) throw new Error('SMTP is not configured')
      const transport = mailer(s)
      try {
        await transport.sendMail({ from: s.from || s.user, to: p.to, subject: p.subject, text: p.text })
      } finally {
        transport.close()
      }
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
