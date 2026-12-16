'use server'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { AppError } from '@/lib/errors'
import { rateLimit } from '@/lib/rate-limit'
import { currentUser, meta } from '@/lib/web'
import { env } from '@/lib/env'
import { checkPhoneVerification, GUEST_PHONE_COOKIE, GUEST_PHONE_TTL, signGuestPhone, startPhoneVerification, type VerifyStart } from '@/modules/auth/phone'

type Result<T> = { ok: true; data: T } | { ok: false; error: string }

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message }
    console.error(JSON.stringify({ level: 'error', msg: 'phone verification', error: (e as Error).message }))
    return { ok: false, error: 'Алдаа гарлаа. Дахин оролдоно уу.' }
  }
}

export async function startVerify(phone: string): Promise<Result<VerifyStart>> {
  return run(async () => {
    const user = await currentUser()
    const m = await meta()
    await rateLimit(`phonev:${m.ip}`, 20, 3600)
    if (user) await rateLimit(`phonev:u:${user.id}`, 15, 3600)
    return startPhoneVerification(phone, user?.id ?? null)
  })
}

export async function checkVerify(sessionId: string): Promise<Result<{ status: string }>> {
  return run(async () => {
    await rateLimit(`phonec:${(await meta()).ip}`, 240, 600)
    const user = await currentUser()
    const r = await checkPhoneVerification(sessionId, user?.id ?? null)
    if (r.status === 'VERIFIED') {
      // guests (and signed-in buyers alike) carry the number for checkout and order lookup
      ;(await cookies()).set(GUEST_PHONE_COOKIE, signGuestPhone(r.phone), { httpOnly: true, sameSite: 'lax', secure: env.appUrl.startsWith('https:'), path: '/', maxAge: GUEST_PHONE_TTL })
      revalidatePath('/', 'layout')
    }
    return { status: r.status }
  })
}
