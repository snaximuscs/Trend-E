// Phone ownership via verify.mn (https://verify.mn/docs/session/): the customer sends a short random text
// from their own phone to the shortcode, so no OTP is ever sent from here. The API key stays on the server.
// The browser only ever sends back a sessionId: this server checks it created that session, that verify.mn
// reports it VERIFIED and that it was not used before, then continues with the number it stored itself.
import { randomInt, timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { AppError } from '@/lib/errors'
import { phoneMn } from '@/lib/format'
import { tokenHash } from '@/lib/crypto'
import { integrations } from '@/modules/platform/integrations'
import QRCode from 'qrcode'

const API = 'https://api.verify.mn'
const CHARS = 'BCDFGHJKLMNPQRSTVWXZ23456789'
const newText = () => Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join('')
const DEV = 'dev_'

export type VerifyStart = { sessionId: string; phone: string; shortcode: string; text: string; smsUri: string; instruction: string; expiresAt: string; qr: string }

/** Without a key, development runs a stand-in that verifies itself after a few seconds; production refuses. */
async function mode() {
  const key = (await integrations()).verifyKey
  if (key) return { m: 'live' as const, key }
  if (!env.prod && env.verifyDev) return { m: 'dev' as const, key: '' }
  throw new AppError('SMS баталгаажуулалт тохируулаагүй байна. Дэлгүүртэй холбогдоно уу.', 503)
}

export async function startPhoneVerification(raw: string, userId: string | null): Promise<VerifyStart> {
  const phone = phoneMn(raw)
  if (!phone) throw new AppError('Утасны дугаар буруу байна. 8 оронтой дугаараа оруулна уу.')
  if (userId) {
    const taken = await db.user.findFirst({ where: { phone, phoneVerifiedAt: { not: null }, id: { not: userId } }, select: { id: true } })
    if (taken) throw new AppError('Энэ дугаар өөр бүртгэлд баталгаажсан байна.')
  }
  const { m, key } = await mode()
  let r: Omit<VerifyStart, 'phone'> | null = null
  if (m === 'dev') {
    const text = newText()
    r = { sessionId: `${DEV}${text}${Date.now()}`, shortcode: '144773', text, smsUri: `sms:144773?body=${text}`, instruction: `(Туршилт) ${phone} дугаараас 144773 руу "${text}" гэж илгээнэ үү. Хэдэн секундэд өөрөө баталгаажна.`, expiresAt: new Date(Date.now() + 300_000).toISOString(), qr: '' }
  } else {
    // every attempt gets a fresh random text: 409 (same phone and text still active), no answer and 5xx
    // all mean "try again with a new session"; there is no idempotency key to reuse
    const tries: string[] = []
    for (let i = 0; i < 3 && !r; i++) {
      const text = newText()
      const res = await fetch(`${API}/sessions`, {
        method: 'POST', signal: AbortSignal.timeout(10_000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ phone, text }),
      }).catch((e: Error) => { tries.push(`network: ${e.cause instanceof Error ? e.cause.message : e.message}`); return null })
      if (!res) continue
      if (res.status === 409 || res.status >= 500) { tries.push(`HTTP ${res.status}`); continue }
      const j = (await res.json().catch(() => ({}))) as Record<string, string>
      if (!res.ok || !j.sessionId) {
        // the error body never contains the key; its message says what verify.mn rejected
        console.error(JSON.stringify({ level: 'error', msg: 'verify.mn session failed', status: res.status, code: j.code, message: j.message }))
        throw new AppError('SMS баталгаажуулалт түр ажиллахгүй байна. Дахин оролдоно уу.', 502)
      }
      r = { sessionId: j.sessionId, shortcode: j.shortcode ?? '144773', text: j.text ?? text, smsUri: j.smsUri, instruction: j.displayInstruction, expiresAt: j.expiresAt, qr: '' }
    }
    if (!r) {
      console.error(JSON.stringify({ level: 'error', msg: 'verify.mn session failed', tries }))
      throw new AppError('SMS баталгаажуулалт түр ажиллахгүй байна. Дахин оролдоно уу.', 502)
    }
  }
  // desktop shows this QR: scanning it opens the phone's messages app with the number and text filled in
  r.qr = await QRCode.toString(`SMSTO:${r.shortcode}:${r.text}`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#110e1cff', light: '#ffffffff' } })
  await db.phoneVerification.create({ data: { sessionId: r.sessionId, userId, phone, text: r.text, expiresAt: new Date(r.expiresAt) } })
  return { ...r, phone }
}

export type VerifyStatus = { status: 'PENDING' | 'EXPIRED' } | { status: 'VERIFIED'; phone: string }

/**
 * Polled by the page every few seconds. On VERIFIED the number verify.mn reports must equal the one this
 * server stored, and the session is consumed atomically so it cannot be replayed for another account.
 */
export async function checkPhoneVerification(sessionId: string, userId: string | null): Promise<VerifyStatus> {
  const v = await db.phoneVerification.findUnique({ where: { sessionId } })
  if (!v || v.userId !== userId) throw new AppError('Баталгаажуулалт олдсонгүй. Дахин эхлүүлнэ үү.', 404)
  if (v.usedAt) throw new AppError('Энэ баталгаажуулалт ашиглагдсан байна. Дахин эхлүүлнэ үү.')
  let phone: string | null = null
  if (sessionId.startsWith(DEV)) {
    if ((await mode()).m !== 'dev') throw new AppError('Баталгаажуулалт олдсонгүй.', 404)
    if (Date.now() - v.createdAt.getTime() < 4000) return { status: 'PENDING' }
    phone = v.phone
  } else {
    const res = await fetch(`${API}/sessions/${encodeURIComponent(sessionId)}`, { signal: AbortSignal.timeout(10_000), cache: 'no-store' })
    const s = (await res.json().catch(() => ({}))) as { sessionStatus?: string }
    // VERIFIED stays VERIFIED after the session's time runs out
    if (s.sessionStatus === 'EXPIRED' || res.status === 404) return { status: 'EXPIRED' }
    if (s.sessionStatus !== 'VERIFIED') return { status: 'PENDING' }
    // the session was created for the number stored with it, so that number is the verified one
    phone = v.phone
  }
  const used = await db.phoneVerification.updateMany({ where: { id: v.id, usedAt: null }, data: { usedAt: new Date() } })
  if (!used.count) throw new AppError('Энэ баталгаажуулалт ашиглагдсан байна.')
  if (userId) {
    const taken = await db.user.findFirst({ where: { phone, phoneVerifiedAt: { not: null }, id: { not: userId } }, select: { id: true } })
    if (taken) throw new AppError('Энэ дугаар өөр бүртгэлд баталгаажсан байна.')
    await db.user.update({ where: { id: userId }, data: { phone, phoneVerifiedAt: new Date() } })
  }
  return { status: 'VERIFIED', phone }
}

// A guest's verified number lives in a signed, short-lived cookie: phone.expiry.signature
export const GUEST_PHONE_COOKIE = 'ts_phone'
export const GUEST_PHONE_TTL = 2 * 3600

export function signGuestPhone(phone: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + GUEST_PHONE_TTL
  return `${phone}.${exp}.${tokenHash(`phone:${phone}.${exp}`)}`
}

export function readGuestPhone(value: string | undefined, now = Date.now()) {
  const [phone, exp, sig] = (value ?? '').split('.')
  if (!phone || !exp || !sig || Number(exp) * 1000 < now) return null
  const want = Buffer.from(tokenHash(`phone:${phone}.${exp}`))
  const got = Buffer.from(sig)
  return got.length === want.length && timingSafeEqual(got, want) ? phone : null
}
