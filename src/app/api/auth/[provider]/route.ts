import { NextResponse } from 'next/server'
import { env } from '@/lib/env'
import { safeNext } from '@/lib/web'
import { authorizeUrl, isProvider, OAUTH_COOKIE, oauthEnabled } from '@/modules/auth/oauth'

export const dynamic = 'force-dynamic'

/** Starts Google / Facebook sign-in: remembers state, PKCE verifier and the return path for 10 minutes. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  if (!isProvider(provider) || !(await oauthEnabled(provider))) return new NextResponse('Not found', { status: 404 })
  const next = safeNext(new URL(req.url).searchParams.get('next') ?? '', '/')
  const a = await authorizeUrl(provider)
  const res = NextResponse.redirect(a.url)
  res.cookies.set(OAUTH_COOKIE, Buffer.from(JSON.stringify({ p: provider, s: a.state, v: a.verifier, n: next })).toString('base64url'), {
    httpOnly: true, sameSite: 'lax', secure: env.appUrl.startsWith('https:'), path: '/api/auth', maxAge: 600,
  })
  return res
}
