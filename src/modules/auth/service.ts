import { hash, verify } from '@node-rs/argon2'
import { db, isUniqueError } from '@/lib/db'
import { decrypt, randomToken, sha256, tokenHash, verifyTotp } from '@/lib/crypto'
import { AppError } from '@/lib/errors'
import { env } from '@/lib/env'
import { rateLimit } from '@/lib/rate-limit'
import { sendEmail } from '@/modules/notifications/service'

export type Meta = { ip?: string | null; userAgent?: string | null }

export const hashPassword = (p: string) => hash(p) // argon2id is the library default
export function checkPasswordRules(p: string) {
  if (p.length < 10 || p.length > 200) throw new AppError('Нууц үг 10-аас дээш тэмдэгттэй байна.')
}
const normalize = (email: string) => email.trim().toLowerCase()

export async function createUser(input: { email: string; name: string; password: string; phone?: string; isSuperAdmin?: boolean }) {
  checkPasswordRules(input.password)
  try {
    return await db.user.create({
      data: {
        email: normalize(input.email), name: input.name.trim(), phone: input.phone,
        isSuperAdmin: input.isSuperAdmin ?? false, passwordHash: await hashPassword(input.password),
      },
    })
  } catch (e) {
    if (isUniqueError(e)) throw new AppError('Энэ и-мэйл хаяг бүртгэлтэй байна.')
    throw e
  }
}

// Verified against when the account does not exist, so timing does not reveal which e-mails are registered.
let dummy: Promise<string> | undefined

export async function login(input: { email: string; password: string; code?: string; remember?: boolean }, meta: Meta = {}) {
  const email = normalize(input.email)
  await rateLimit(`login:${meta.ip}:${email}`, 8, 900)
  await rateLimit(`login-ip:${meta.ip}`, 60, 900)
  const user = await db.user.findUnique({ where: { email } })
  const ok = await verify(user?.passwordHash ?? (await (dummy ??= hash(randomToken()))), input.password)
  const fail = async (message: string, status = 401) => {
    await db.loginHistory.create({ data: { userId: user?.id, email, success: false, ip: meta.ip, userAgent: meta.userAgent } })
    throw new AppError(message, status)
  }
  if (!user || !ok) return fail('И-мэйл эсвэл нууц үг буруу байна.')
  if (user.suspendedAt) return fail('Таны бүртгэл түдгэлзсэн байна.', 403)
  if (user.totpEnabled) {
    const code = input.code?.trim() ?? ''
    if (!code) throw new AppError('Баталгаажуулах апп дээрх 6 оронтой кодоо оруулна уу.', 401)
    const codes: string[] = JSON.parse(user.recoveryCodes ?? '[]')
    if (codes.includes(sha256(code))) {
      await db.user.update({ where: { id: user.id }, data: { recoveryCodes: JSON.stringify(codes.filter((c) => c !== sha256(code))) } })
    } else if (!verifyTotp(decrypt(user.totpSecret!), code)) return fail('Баталгаажуулах код буруу байна.')
  }
  await db.loginHistory.create({ data: { userId: user.id, email, success: true, ip: meta.ip, userAgent: meta.userAgent } })
  return { user, ...(await createSession(user.id, input.remember, meta)) }
}

export async function createSession(userId: string, remember = false, meta: Meta = {}) {
  const token = randomToken()
  const maxAge = (remember ? 30 : 1) * 86400
  await db.session.create({
    data: { userId, tokenHash: tokenHash(token), ip: meta.ip, userAgent: meta.userAgent?.slice(0, 180), expiresAt: new Date(Date.now() + maxAge * 1000) },
  })
  return { token, maxAge }
}

export async function sessionUser(token: string | undefined) {
  if (!token) return null
  const s = await db.session.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } })
  if (!s || s.expiresAt < new Date() || s.user.suspendedAt) return null
  if (Date.now() - s.lastSeenAt.getTime() > 300_000) await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } })
  return { ...s.user, sessionId: s.id }
}

export const logout = (token: string) => db.session.deleteMany({ where: { tokenHash: tokenHash(token) } })
export const logoutAll = (userId: string) => db.session.deleteMany({ where: { userId } })

async function issueToken(userId: string, type: 'RESET' | 'VERIFY', minutes: number) {
  const token = randomToken()
  await db.authToken.deleteMany({ where: { userId, type } })
  await db.authToken.create({ data: { userId, type, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + minutes * 60_000) } })
  return token
}

/** Marks the token used atomically; a second attempt fails. */
async function consumeToken(token: string, type: 'RESET' | 'VERIFY') {
  const row = await db.authToken.findUnique({ where: { tokenHash: tokenHash(token) } })
  const done = row && row.type === type
    ? await db.authToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } })
    : { count: 0 }
  if (!done.count) throw new AppError('Холбоос хүчингүй эсвэл хугацаа нь дууссан байна.')
  return row!.userId
}

export async function requestPasswordReset(email: string, ip?: string | null) {
  await rateLimit(`reset:${ip}`, 5, 900)
  const user = await db.user.findUnique({ where: { email: normalize(email) } })
  if (!user || user.suspendedAt) return
  const token = await issueToken(user.id, 'RESET', 60)
  await sendEmail(null, user.email, 'Нууц үг сэргээх', `Нууц үгээ шинэчлэх холбоос (1 цаг хүчинтэй):\n${env.appUrl}/reset-password?token=${token}`)
}

export async function resetPassword(token: string, password: string) {
  checkPasswordRules(password)
  const userId = await consumeToken(token, 'RESET')
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password) } })
  await logoutAll(userId)
}

export async function sendVerification(user: { id: string; email: string }) {
  const token = await issueToken(user.id, 'VERIFY', 60 * 24)
  await sendEmail(null, user.email, 'И-мэйл хаягаа баталгаажуулна уу', `${env.appUrl}/verify-email?token=${token}`)
}

export async function verifyEmail(token: string) {
  const userId = await consumeToken(token, 'VERIFY')
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } })
}

export async function changePassword(userId: string, current: string, next: string, keepSessionId?: string) {
  checkPasswordRules(next)
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } })
  if (!(await verify(user.passwordHash, current))) throw new AppError('Одоогийн нууц үг буруу байна.')
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } })
  await db.session.deleteMany({ where: { userId, id: { not: keepSessionId } } })
}

export async function confirmPassword(userId: string, password: string) {
  await rateLimit(`reauth:${userId}`, 8, 900)
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } })
  if (!(await verify(user.passwordHash, password))) throw new AppError('Нууц үг буруу байна.')
}
