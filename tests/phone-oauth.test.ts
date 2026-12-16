import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { checkPhoneVerification, readGuestPhone, signGuestPhone, startPhoneVerification } from '@/modules/auth/phone'
import { signInWith } from '@/modules/auth/oauth'
import * as auth from '@/modules/auth/service'

const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`
const phone8 = () => `9${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })

describe('guest phone cookie', () => {
  it('accepts its own signature and rejects tampering or expiry', () => {
    const v = signGuestPhone('99112233')
    expect(readGuestPhone(v)).toBe('99112233')
    expect(readGuestPhone(v.replace('99112233', '88112233'))).toBeNull()
    expect(readGuestPhone(`${v}x`)).toBeNull()
    expect(readGuestPhone(v, Date.now() + 3 * 3600_000)).toBeNull()
    expect(readGuestPhone(undefined)).toBeNull()
  })
})

describe('verify.mn phone verification', () => {
  it('refuses to run without a key outside development mode', async () => {
    vi.stubEnv('VERIFY_API_KEY', '')
    vi.stubEnv('VERIFY_DEV_MODE', 'false')
    await expect(startPhoneVerification('99112233', null)).rejects.toThrow(/тохируулаагүй/)
  })

  it('verifies once, stores the number on the account and cannot be replayed', async () => {
    vi.stubEnv('VERIFY_API_KEY', '')
    vi.stubEnv('VERIFY_DEV_MODE', 'true')
    const user = await auth.createUser({ email: `p${uniq()}@example.test`, name: 'Phone', password: 'correct-horse-1' })
    const phone = phone8()
    const s = await startPhoneVerification(phone, user.id)
    expect(s.text).toMatch(/^[A-Z2-9]{4}$/)
    expect((await checkPhoneVerification(s.sessionId, user.id)).status).toBe('PENDING')
    await db.phoneVerification.update({ where: { sessionId: s.sessionId }, data: { createdAt: new Date(Date.now() - 10_000) } })
    // another visitor cannot use someone else's session
    await expect(checkPhoneVerification(s.sessionId, null)).rejects.toThrow()
    expect(await checkPhoneVerification(s.sessionId, user.id)).toEqual({ status: 'VERIFIED', phone })
    await expect(checkPhoneVerification(s.sessionId, user.id)).rejects.toThrow(/ашиглагдсан/)
    const u = await db.user.findUniqueOrThrow({ where: { id: user.id } })
    expect(u.phone).toBe(phone)
    expect(u.phoneVerifiedAt).not.toBeNull()
    // the same number cannot be claimed by a second account
    const other = await auth.createUser({ email: `q${uniq()}@example.test`, name: 'Other', password: 'correct-horse-1' })
    await expect(startPhoneVerification(phone, other.id)).rejects.toThrow(/өөр бүртгэлд/)
  })

  it('follows the verify.mn rules: new text on 409/5xx, stored number on VERIFIED, one use', async () => {
    vi.stubEnv('VERIFY_API_KEY', 'vrf_test_key')
    const phone = phone8()
    const posted: string[] = []
    let status = 'PENDING'
    const answers = [409, 503, 201]
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { phone: string; text: string }
        posted.push(body.text)
        const code = answers.shift()!
        if (code !== 201) return new Response(JSON.stringify({ statusCode: code, message: 'x', code: 'x' }), { status: code })
        return new Response(JSON.stringify({ sessionId: `s_${uniq()}`, phone: body.phone, shortcode: '144773', text: body.text, smsUri: `sms:144773?body=${body.text}`, displayInstruction: 'Илгээнэ үү', expiresAt: new Date(Date.now() + 300_000).toISOString() }), { status: 201 })
      }
      if (String(url).endsWith('/phone')) throw new Error('the stored number is used; /phone is not needed')
      return new Response(JSON.stringify({ sessionStatus: status }), { status: 200 })
    }))
    try {
      const s = await startPhoneVerification(phone, null)
      // three attempts, each with its own random text
      expect(posted).toHaveLength(3)
      expect(new Set(posted).size).toBe(3)
      expect(s.text).toBe(posted[2])
      expect(s.qr).toContain('<svg')
      expect((await checkPhoneVerification(s.sessionId, null)).status).toBe('PENDING')
      status = 'VERIFIED'
      expect(await checkPhoneVerification(s.sessionId, null)).toEqual({ status: 'VERIFIED', phone })
      await expect(checkPhoneVerification(s.sessionId, null)).rejects.toThrow(/ашиглагдсан/)
      // a session this server never created is refused
      await expect(checkPhoneVerification('s_not_ours', null)).rejects.toThrow(/олдсонгүй/)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('rejects malformed numbers', async () => {
    vi.stubEnv('VERIFY_DEV_MODE', 'true')
    await expect(startPhoneVerification('12', null)).rejects.toThrow(/буруу/)
  })
})

describe('social sign-in', () => {
  const profile = (id: string, email: string | null, emailVerified = true) => ({ id, email, emailVerified, name: 'Social User' })

  it('creates an account with a verified e-mail and signs the same identity in again', async () => {
    const email = `g${uniq()}@example.test`
    const a = await signInWith('google', profile(`g-${uniq()}`, email), {})
    expect(a.user.email).toBe(email)
    expect(a.user.emailVerifiedAt).not.toBeNull()
    const id = (await db.oAuthAccount.findFirstOrThrow({ where: { userId: a.user.id } })).providerId
    const b = await signInWith('google', profile(id, email), {})
    expect(b.user.id).toBe(a.user.id)
  })

  it('never links by an unverified or missing e-mail', async () => {
    const u = await auth.createUser({ email: `x${uniq()}@example.test`, name: 'X', password: 'correct-horse-1' })
    await expect(signInWith('google', profile(`g-${uniq()}`, u.email, false), {})).rejects.toThrow()
    await expect(signInWith('facebook', profile(`f-${uniq()}`, null, false), {})).rejects.toThrow()
    expect(await db.oAuthAccount.count({ where: { userId: u.id } })).toBe(0)
  })

  it('keeps 2FA and staff accounts on their password', async () => {
    const u = await auth.createUser({ email: `t${uniq()}@example.test`, name: 'T', password: 'correct-horse-1' })
    await db.user.update({ where: { id: u.id }, data: { totpEnabled: true } })
    await expect(signInWith('google', profile(`g-${uniq()}`, u.email), {})).rejects.toThrow(/нууц үг/)
    const admin = await auth.createUser({ email: `s${uniq()}@example.test`, name: 'S', password: 'correct-horse-1', isSuperAdmin: true })
    await expect(signInWith('facebook', profile(`f-${uniq()}`, admin.email), {})).rejects.toThrow(/нууц үг/)
  })
})

describe('integration keys from the super-admin panel', () => {
  it('stores keys encrypted, prefers them over .env and falls back when cleared', async () => {
    const { integrations, integrationStatus, saveIntegrations } = await import('@/modules/platform/integrations')
    const { oauthEnabled } = await import('@/modules/auth/oauth')
    vi.stubEnv('GOOGLE_CLIENT_ID', '')
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    vi.stubEnv('VERIFY_API_KEY', 'vrf_from_env')
    await saveIntegrations({ name: 'test' }, { verifyKey: 'vrf_panel_key', googleId: 'gid.apps', googleSecret: 'g-secret' })
    const raw = await db.platformSetting.findMany({ where: { key: { startsWith: 'int.' } } })
    expect(raw.some((r) => r.value.includes('vrf_panel_key') || r.value.includes('g-secret'))).toBe(false)
    expect((await integrations()).verifyKey).toBe('vrf_panel_key')
    expect(await oauthEnabled('google')).toBe(true)
    const st = await integrationStatus()
    expect(st.source.googleSecret).toBe('panel')
    expect(JSON.stringify(st)).not.toContain('g-secret')
    await saveIntegrations({ name: 'test' }, { verifyKey: null, googleId: null, googleSecret: null })
    expect((await integrations()).verifyKey).toBe('vrf_from_env')
    expect(await oauthEnabled('google')).toBe(false)
  })
})

describe('SMTP settings from the panel', () => {
  it('uses the panel server as a whole, hides the password and falls back to .env', async () => {
    const { smtpConfig, smtpStatus, saveIntegrations } = await import('@/modules/platform/integrations')
    vi.stubEnv('SMTP_HOST', 'env.mail.test')
    vi.stubEnv('SMTP_PASSWORD', 'env-pass')
    expect((await smtpConfig()).host).toBe('env.mail.test')
    await saveIntegrations({ name: 'test' }, { smtpHost: 'smtp.panel.test', smtpPort: '465', smtpUser: 'me@panel.test', smtpPassword: 'panel-pass', smtpFrom: 'Shop <me@panel.test>' })
    const raw = await db.platformSetting.findMany({ where: { key: { startsWith: 'int.smtp.' } } })
    expect(raw.some((r) => r.value.includes('panel-pass'))).toBe(false)
    expect(await smtpConfig()).toEqual({ host: 'smtp.panel.test', port: 465, user: 'me@panel.test', pass: 'panel-pass', from: 'Shop <me@panel.test>' })
    const st = await smtpStatus()
    expect(st).toMatchObject({ source: 'panel', hasPassword: true })
    expect(JSON.stringify(st)).not.toContain('panel-pass')
    // no password saved in the panel: the .env one is never borrowed
    await saveIntegrations({ name: 'test' }, { smtpPassword: null })
    expect((await smtpConfig()).pass).toBe('')
    await saveIntegrations({ name: 'test' }, { smtpHost: null, smtpPort: null, smtpUser: null, smtpFrom: null })
    expect(await smtpConfig()).toMatchObject({ host: 'env.mail.test', pass: 'env-pass' })
  })
})

describe('who may edit the platform keys', () => {
  it('allows a super admin and the main store owner, not other owners or staff', async () => {
    const { canManageIntegrations } = await import('@/modules/platform/integrations')
    const { createStore, setMember } = await import('@/modules/stores/service')
    const { env } = await import('@/lib/env')
    const mk = (n: string, isSuperAdmin = false) => auth.createUser({ email: `${n}${uniq()}@example.test`, name: n, password: 'correct-horse-1', isSuperAdmin })
    const actor = { name: 'test' }
    const main = (await db.store.findUnique({ where: { slug: env.defaultStore } })) ?? await createStore(actor, { name: 'Main', slug: env.defaultStore, planKey: 'INTERNAL' })
    const other = await createStore(actor, { name: 'Side', slug: `side-${uniq()}`, planKey: 'INTERNAL' })
    const [sup, owner, staff, otherOwner] = await Promise.all([mk('sup', true), mk('own'), mk('stf'), mk('oth')])
    await setMember(db, main.id, owner.id, 'STORE_OWNER')
    await setMember(db, main.id, staff.id, 'STORE_ADMIN')
    await setMember(db, other.id, otherOwner.id, 'STORE_OWNER')
    expect(await canManageIntegrations(sup)).toBe(true)
    expect(await canManageIntegrations(owner)).toBe(true)
    expect(await canManageIntegrations(staff)).toBe(false)
    expect(await canManageIntegrations(otherOwner)).toBe(false)
  })
})
