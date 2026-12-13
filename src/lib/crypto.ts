import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { secret } from './env'

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url')
export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex')
/** Token hash keyed by SESSION_SECRET, so a database leak alone cannot forge sessions. */
export const tokenHash = (v: string) => createHmac('sha256', secret('SESSION_SECRET')).update(v).digest('hex')

const key = () => createHash('sha256').update(secret('ENCRYPTION_KEY')).digest()

export function encrypt(text: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64url')).join('.')
}

export function decrypt(value: string) {
  const [iv, tag, body] = value.split('.').map((p) => Buffer.from(p, 'base64url'))
  const d = createDecipheriv('aes-256-gcm', key(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(body), d.final()]).toString('utf8')
}

// ── TOTP (RFC 6238, SHA-1, 30 s, 6 digits) ──
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function newTotpSecret() {
  return Array.from(randomBytes(32), (b) => B32[b % 32]).join('')
}

function fromBase32(s: string) {
  let bits = ''
  for (const ch of s) bits += B32.indexOf(ch).toString(2).padStart(5, '0')
  const out: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(out)
}

export function totpCode(secretB32: string, at = Date.now()) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)))
  const h = createHmac('sha1', fromBase32(secretB32)).update(counter).digest()
  const o = h[h.length - 1] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

export function verifyTotp(secretB32: string, code: string) {
  if (!/^\d{6}$/.test(code)) return false
  return [-30_000, 0, 30_000].some((d) =>
    timingSafeEqual(Buffer.from(totpCode(secretB32, Date.now() + d)), Buffer.from(code)))
}
