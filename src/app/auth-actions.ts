'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { decrypt, encrypt, newTotpSecret, randomToken, sha256, verifyTotp } from '@/lib/crypto'
import { rateLimit } from '@/lib/rate-limit'
import { act, CART_COOKIE, currentUser, fields, FLASH_COOKIE, getCookie, meta, safeNext, SESSION_COOKIE, setCookie, signedInTarget, str, verifiedPhone, type ActionState } from '@/lib/web'
import { GUEST_PHONE_COOKIE } from '@/modules/auth/phone'
import * as auth from '@/modules/auth/service'
import { mergeCarts } from '@/modules/cart/service'


async function startSession(userId: string, token: string, maxAge: number) {
  await setCookie(SESSION_COOKIE, token, maxAge)
  for (const c of (await cookies()).getAll()) {
    if (c.name.startsWith(`${CART_COOKIE}_`)) await mergeCarts(c.name.slice(CART_COOKIE.length + 1), c.value, userId)
  }
}

export async function loginAction(next: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let to = ''
  const state = await act(async () => {
    const r = await auth.login({ email: str(fd, 'email'), password: String(fd.get('password') ?? ''), code: str(fd, 'code'), remember: !!fd.get('remember') }, await meta())
    await startSession(r.user.id, r.token, r.maxAge)
    to = signedInTarget(r.user, next)
  })
  if (to) redirect(to)
  return state
}

export async function registerAction(next: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let to = ''
  const state = await act(async () => {
    const m = await meta()
    await rateLimit(`register:${m.ip}`, 5, 3600)
    const { email, name } = fields(fd)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? '') || (name ?? '').trim().length < 2) throw new AppError('Нэр, и-мэйлээ зөв оруулна уу.')
    const user = await auth.createUser({ email, name, password: String(fd.get('password') ?? '') })
    await auth.sendVerification(user)
    const s = await auth.createSession(user.id, false, m)
    await startSession(user.id, s.token, s.maxAge)
    to = signedInTarget({ phoneVerifiedAt: null }, next)
  })
  if (to) redirect(to)
  return state
}

/** Signs out and returns to `next` (the shop the visitor was in), with a short "signed out" notice. */
export async function logoutAction(fd?: FormData) {
  const token = await getCookie(SESSION_COOKIE)
  if (token) await auth.logout(token)
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  jar.delete(GUEST_PHONE_COOKIE)
  jar.set(FLASH_COOKIE, 'Та системээс гарлаа.', { path: '/', maxAge: 30, sameSite: 'lax' })
  redirect(safeNext(fd instanceof FormData ? String(fd.get('next') ?? '') : '', '/login'))
}

export async function logoutAllAction() {
  const user = await currentUser()
  if (user) await auth.logoutAll(user.id)
  ;(await cookies()).delete(SESSION_COOKIE)
  redirect('/login')
}

export async function forgotAction(_: ActionState, fd: FormData) {
  return act(async () => {
    await auth.requestPasswordReset(str(fd, 'email'), (await meta()).ip)
    // same answer whether or not the account exists
    return 'Хэрэв бүртгэлтэй бол сэргээх холбоос и-мэйлээр очно.'
  })
}

export async function resetAction(token: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let ok = false
  const state = await act(async () => {
    await rateLimit(`reset-use:${(await meta()).ip}`, 10, 900)
    await auth.resetPassword(token, String(fd.get('password') ?? ''))
    ok = true
  })
  if (ok) redirect('/login?reset=1')
  return state
}

async function me() {
  const user = await currentUser()
  if (!user) throw new AppError('Нэвтэрнэ үү.', 401)
  return user
}

export async function updateProfile(_: ActionState, fd: FormData) {
  return act(async () => {
    const user = await me()
    if (fd.get('verify')) {
      await rateLimit(`verify:${user.id}`, 3, 3600)
      await auth.sendVerification(user)
      return 'Баталгаажуулах и-мэйл илгээлээ.'
    }
    const name = str(fd, 'name')
    if (name.length < 2) throw new AppError('Нэрээ оруулна уу.')
    // the phone changes only through SMS verification
    await db.user.update({ where: { id: user.id }, data: { name } })
    revalidatePath('/', 'layout')
  })
}

export async function deleteAddress(id: string) {
  return act(async () => {
    const user = await me()
    const phone = await verifiedPhone(user)
    await db.customerAddress.deleteMany({ where: { id, customer: { OR: [{ userId: user.id }, ...(phone ? [{ phone }] : [])] } } })
    revalidatePath('/', 'layout')
    return 'Устгалаа.'
  })
}

export async function changePasswordAction(_: ActionState, fd: FormData) {
  return act(async () => {
    const user = await me()
    await auth.changePassword(user.id, String(fd.get('current') ?? ''), String(fd.get('password') ?? ''), user.sessionId)
    return 'Нууц үг солигдлоо. Бусад төхөөрөмжөөс гарлаа.'
  })
}

export async function revokeSession(id: string) {
  return act(async () => {
    const user = await me()
    await db.session.deleteMany({ where: { id, userId: user.id } })
    revalidatePath('/', 'layout')
    return 'Сессийг хаалаа.'
  })
}

export async function totpAction(_: ActionState, fd: FormData) {
  return act(async () => {
    const user = await me()
    const op = str(fd, 'op')
    if (op === 'start') {
      await auth.confirmPassword(user.id, String(fd.get('password') ?? ''))
      if (user.totpEnabled) throw new AppError('Аль хэдийн идэвхтэй байна.')
      await db.user.update({ where: { id: user.id }, data: { totpSecret: encrypt(newTotpSecret()) } })
      revalidatePath('/', 'layout')
      return 'Түлхүүрийг апп-даа нэмээд кодоо оруулна уу.'
    }
    if (op === 'enable') {
      await rateLimit(`totp:${user.id}`, 8, 900)
      if (!user.totpSecret || !verifyTotp(decrypt(user.totpSecret), str(fd, 'code'))) throw new AppError('Код буруу байна.')
      const codes = Array.from({ length: 8 }, () => randomToken(8))
      await db.user.update({ where: { id: user.id }, data: { totpEnabled: true, recoveryCodes: JSON.stringify(codes.map(sha256)) } })
      return `Идэвхжлээ. Нөөц кодуудаа одоо хадгална уу (дахин харагдахгүй): ${codes.join('  ')}`
    }
    await auth.confirmPassword(user.id, String(fd.get('password') ?? ''))
    await db.user.update({ where: { id: user.id }, data: { totpEnabled: false, totpSecret: null, recoveryCodes: null } })
    revalidatePath('/', 'layout')
    return 'Хоёр шатлалт баталгаажуулалтыг унтраалаа.'
  })
}
