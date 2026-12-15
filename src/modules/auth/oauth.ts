// Google and Facebook sign-in: authorization-code flow with state (and PKCE for Google), no SDKs.
// A provider identity signs in only the account it is linked to. An existing account is linked by e-mail
// only when the provider vouches for that e-mail, and never for accounts guarded by 2FA or with staff
// access: those keep signing in with their password.
import { createHash, createHmac } from 'node:crypto'
import { db, isUniqueError } from '@/lib/db'
import { env } from '@/lib/env'
import { AppError } from '@/lib/errors'
import { randomToken } from '@/lib/crypto'
import { createSession, hashPassword, type Meta } from './service'
import { integrations } from '@/modules/platform/integrations'

export type Provider = 'google' | 'facebook'
export const OAUTH_COOKIE = 'ts_oauth'
export const PROVIDERS: Provider[] = ['google', 'facebook']
const FB = 'https://graph.facebook.com/v19.0'

export const isProvider = (p: string): p is Provider => (PROVIDERS as string[]).includes(p)
/** Client ID and secret from the super-admin panel (or .env as a fallback). */
export async function oauthCreds(p: Provider) {
  const v = await integrations()
  return p === 'google' ? { id: v.googleId, secret: v.googleSecret } : { id: v.facebookId, secret: v.facebookSecret }
}
export const oauthEnabled = async (p: Provider) => { const c = await oauthCreds(p); return !!(c.id && c.secret) }
export const redirectUri = (p: Provider) => `${env.appUrl}/api/auth/${p}/callback`

/** Where to send the browser, plus the values kept in a short-lived cookie until the provider returns. */
export async function authorizeUrl(p: Provider) {
  const c = await oauthCreds(p)
  const state = randomToken(24)
  const verifier = randomToken(48)
  if (p === 'google') {
    const q = new URLSearchParams({
      client_id: c.id, redirect_uri: redirectUri(p), response_type: 'code', scope: 'openid email profile', state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
    })
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, state, verifier }
  }
  const q = new URLSearchParams({ client_id: c.id, redirect_uri: redirectUri(p), response_type: 'code', scope: 'email,public_profile', state })
  return { url: `https://www.facebook.com/v19.0/dialog/oauth?${q}`, state, verifier }
}

type Profile = { id: string; email: string | null; emailVerified: boolean; name: string }

async function json(res: Response) {
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw new AppError('Нэвтрэлт амжилтгүй боллоо. Дахин оролдоно уу.', 502)
  return j
}

export async function fetchProfile(p: Provider, code: string, verifier: string): Promise<Profile> {
  const c = await oauthCreds(p)
  const t = AbortSignal.timeout(10_000)
  if (p === 'google') {
    const tok = await json(await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: t, headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri(p), grant_type: 'authorization_code', code_verifier: verifier }),
    }))
    const u = await json(await fetch('https://openidconnect.googleapis.com/v1/userinfo', { signal: AbortSignal.timeout(10_000), headers: { authorization: `Bearer ${tok.access_token}` } }))
    return { id: String(u.sub ?? ''), email: (u.email as string) ?? null, emailVerified: u.email_verified === true, name: String(u.name ?? u.email ?? '') }
  }
  const tok = await json(await fetch(`${FB}/oauth/access_token?${new URLSearchParams({ client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri(p), code })}`, { signal: t }))
  const access = String(tok.access_token ?? '')
  const proof = createHmac('sha256', c.secret).update(access).digest('hex')
  const u = await json(await fetch(`${FB}/me?${new URLSearchParams({ fields: 'id,name,email', access_token: access, appsecret_proof: proof })}`, { signal: AbortSignal.timeout(10_000) }))
  // Facebook only returns an e-mail address the person has confirmed
  return { id: String(u.id ?? ''), email: (u.email as string) ?? null, emailVerified: !!u.email, name: String(u.name ?? '') }
}

/** Finds or creates the account for a provider identity and opens a session for it. */
export async function signInWith(p: Provider, profile: Profile, meta: Meta) {
  if (!profile.id) throw new AppError('Нэвтрэлт амжилтгүй боллоо.')
  const provider = p.toUpperCase()
  const email = profile.email?.trim().toLowerCase() || null
  const linked = await db.oAuthAccount.findUnique({ where: { provider_providerId: { provider, providerId: profile.id } }, include: { user: { include: { memberships: { take: 1 } } } } })
  let user = linked?.user ?? null

  if (!user) {
    if (!email || !profile.emailVerified) throw new AppError(`${p === 'google' ? 'Google' : 'Facebook'} бүртгэлээс баталгаажсан и-мэйл ирсэнгүй. И-мэйлээр бүртгүүлнэ үү.`)
    const existing = await db.user.findUnique({ where: { email }, include: { memberships: { take: 1 } } })
    if (existing) {
      if (existing.totpEnabled || existing.isSuperAdmin || existing.memberships.length)
        throw new AppError('Энэ и-мэйлийн бүртгэлд нууц үгээрээ нэвтэрнэ үү.', 403)
      user = existing
    } else {
      try {
        user = await db.user.create({
          // no password: the random hash below can never be typed, so "forgot password" sets one if wanted
          data: { email, name: profile.name.trim().slice(0, 120) || email.split('@')[0], passwordHash: await hashPassword(randomToken(32)), emailVerifiedAt: new Date() },
          include: { memberships: { take: 1 } },
        })
      } catch (e) {
        if (isUniqueError(e)) throw new AppError('Дахин оролдоно уу.', 409)
        throw e
      }
    }
    await db.oAuthAccount.create({ data: { userId: user.id, provider, providerId: profile.id, email } })
  }

  if (user.suspendedAt) throw new AppError('Таны бүртгэл түдгэлзсэн байна.', 403)
  if (user.totpEnabled || user.isSuperAdmin || user.memberships.length) throw new AppError('Энэ бүртгэлд нууц үгээрээ нэвтэрнэ үү.', 403)
  await db.loginHistory.create({ data: { userId: user.id, email: user.email, success: true, ip: meta.ip, userAgent: meta.userAgent } })
  return { user, ...(await createSession(user.id, true, meta)) }
}
