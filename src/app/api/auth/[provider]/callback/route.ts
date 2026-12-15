import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { env } from '@/lib/env'
import { AppError } from '@/lib/errors'
import { rateLimit } from '@/lib/rate-limit'
import { CART_COOKIE, FLASH_COOKIE, meta, safeNext, SESSION_COOKIE, setCookie, signedInTarget } from '@/lib/web'
import { mergeCarts } from '@/modules/cart/service'
import { fetchProfile, isProvider, OAUTH_COOKIE, oauthEnabled, signInWith } from '@/modules/auth/oauth'

export const dynamic = 'force-dynamic'

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  const url = new URL(req.url)
  const jar = await cookies()
  const raw = jar.get(OAUTH_COOKIE)?.value
  jar.delete({ name: OAUTH_COOKIE, path: '/api/auth' })
  let next = '/'
  const fail = (message: string) => {
    jar.set(FLASH_COOKIE, message, { path: '/', maxAge: 30, sameSite: 'lax' })
    return NextResponse.redirect(`${env.appUrl}/login?next=${encodeURIComponent(next)}`)
  }
  try {
    if (!isProvider(provider) || !(await oauthEnabled(provider))) return new NextResponse('Not found', { status: 404 })
    const saved = raw ? (JSON.parse(Buffer.from(raw, 'base64url').toString()) as { p: string; s: string; v: string; n: string }) : null
    next = safeNext(saved?.n ?? '', '/')
    if (url.searchParams.get('error')) return fail('Нэвтрэлтийг цуцаллаа.')
    const code = url.searchParams.get('code') ?? ''
    if (!saved || saved.p !== provider || !code || !same(saved.s, url.searchParams.get('state') ?? '')) return fail('Нэвтрэх хугацаа дууссан. Дахин оролдоно уу.')
    const m = await meta()
    await rateLimit(`oauth:${m.ip}`, 20, 600)
    const r = await signInWith(provider, await fetchProfile(provider, code, saved.v), m)
    await setCookie(SESSION_COOKIE, r.token, r.maxAge)
    for (const c of jar.getAll()) {
      if (c.name.startsWith(`${CART_COOKIE}_`)) await mergeCarts(c.name.slice(CART_COOKIE.length + 1), c.value, r.user.id)
    }
    return NextResponse.redirect(`${env.appUrl}${signedInTarget(r.user, next)}`)
  } catch (e) {
    if (e instanceof AppError) return fail(e.message)
    console.error(JSON.stringify({ level: 'error', msg: 'oauth callback', provider, error: (e as Error).message }))
    return fail('Нэвтрэлт амжилтгүй боллоо. Дахин оролдоно уу.')
  }
}
