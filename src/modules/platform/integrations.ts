// Platform-wide third-party keys (verify.mn, Google, Facebook, SMTP), set by a super administrator in the panel.
// Stored encrypted (AES-GCM, ENCRYPTION_KEY) in PlatformSetting, never shown again and never audited by value.
// A value missing from the panel falls back to the environment, so existing .env setups keep working.
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { decrypt, encrypt } from '@/lib/crypto'
import { audit, type Actor } from '@/modules/audit'

export const INTEGRATION_KEYS = {
  verifyKey: 'int.verify.key',
  googleId: 'int.google.id',
  googleSecret: 'int.google.secret',
  facebookId: 'int.facebook.id',
  facebookSecret: 'int.facebook.secret',
} as const
export type IntegrationField = keyof typeof INTEGRATION_KEYS
/** Outgoing mail for password resets, e-mail checks and store notifications. */
export const SMTP_KEYS = {
  smtpHost: 'int.smtp.host',
  smtpPort: 'int.smtp.port',
  smtpUser: 'int.smtp.user',
  smtpPassword: 'int.smtp.password',
  smtpFrom: 'int.smtp.from',
} as const
export type SmtpField = keyof typeof SMTP_KEYS
const ALL_KEYS = { ...INTEGRATION_KEYS, ...SMTP_KEYS }
type Field = keyof typeof ALL_KEYS
type Values = Record<IntegrationField, string>

let cached: { at: number; db: Partial<Record<Field, string>> } | null = null

async function stored(): Promise<Partial<Record<Field, string>>> {
  if (cached && Date.now() - cached.at < 30_000) return cached.db
  const rows = await db.platformSetting.findMany({ where: { key: { in: Object.values(ALL_KEYS) } } })
  const out: Partial<Record<Field, string>> = {}
  for (const [field, key] of Object.entries(ALL_KEYS) as [Field, string][]) {
    const row = rows.find((r) => r.key === key)
    if (!row?.value) continue
    try {
      out[field] = decrypt(row.value)
    } catch {
      console.error(JSON.stringify({ level: 'error', msg: 'integration setting cannot be decrypted (ENCRYPTION_KEY changed?)', key }))
    }
  }
  cached = { at: Date.now(), db: out }
  return out
}

/** Effective keys: the panel's value, else the environment's. */
export async function integrations(): Promise<Values> {
  const s = await stored()
  const g = env.oauth('google')
  const f = env.oauth('facebook')
  return {
    verifyKey: s.verifyKey || env.verifyKey,
    googleId: s.googleId || g.id,
    googleSecret: s.googleSecret || g.secret,
    facebookId: s.facebookId || f.id,
    facebookSecret: s.facebookSecret || f.secret,
  }
}

/** What the panel may show: where each value comes from, and the public client IDs. Secrets never leave. */
export async function integrationStatus() {
  const s = await stored()
  const v = await integrations()
  const from = (field: IntegrationField) => (s[field] ? 'panel' : v[field] ? 'env' : null)
  return {
    source: Object.fromEntries((Object.keys(INTEGRATION_KEYS) as IntegrationField[]).map((k) => [k, from(k)])) as Record<IntegrationField, 'panel' | 'env' | null>,
    googleId: v.googleId,
    facebookId: v.facebookId,
  }
}

export type Smtp = { host: string; port: number; user: string; pass: string; from: string }

/**
 * Effective mail server. The panel's settings win as a whole when a host is saved there,
 * so a panel server is never mixed with a password from .env.
 */
export async function smtpConfig(): Promise<Smtp> {
  const s = await stored()
  if (s.smtpHost) return { host: s.smtpHost, port: Number(s.smtpPort) || 587, user: s.smtpUser ?? '', pass: s.smtpPassword ?? '', from: s.smtpFrom ?? '' }
  return env.smtp()
}

/** What the panel may show: everything except the password, and where the settings come from. */
export async function smtpStatus() {
  const s = await stored()
  const c = await smtpConfig()
  return { source: s.smtpHost ? 'panel' as const : c.host ? 'env' as const : null, host: c.host, port: c.port, user: c.user, from: c.from, hasPassword: !!c.pass }
}

/** A string replaces the value, null removes it (falling back to .env), undefined leaves it alone. */
export async function saveIntegrations(actor: Actor, input: Partial<Record<Field, string | null>>, action = 'platform.integrations') {
  const changed: string[] = []
  for (const [field, value] of Object.entries(input) as [Field, string | null | undefined][]) {
    if (value === undefined) continue
    const key = ALL_KEYS[field]
    if (value === null) await db.platformSetting.deleteMany({ where: { key } })
    else await db.platformSetting.upsert({ where: { key }, create: { key, value: encrypt(value) }, update: { value: encrypt(value) } })
    changed.push(`${field}:${value === null ? 'cleared' : 'set'}`)
  }
  cached = null
  if (changed.length) await audit(actor, { action, entity: 'PlatformSetting', detail: { changed } })
}

/**
 * Who may change these platform-wide keys: a super admin, or the owner of the main store
 * (the store served at the site root). Owners of other stores and staff never can.
 */
export async function canManageIntegrations(user: { id: string; isSuperAdmin: boolean }) {
  if (user.isSuperAdmin) return true
  const owner = await db.storeMember.findFirst({
    where: { userId: user.id, disabled: false, role: { key: 'STORE_OWNER' }, store: { slug: env.defaultStore, status: { not: 'ARCHIVED' } } },
    select: { id: true },
  })
  return !!owner
}
