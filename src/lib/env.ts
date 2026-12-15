const str = (k: string, d = '') => process.env[k]?.trim() || d

export const env = {
  get prod() { return process.env.NODE_ENV === 'production' },
  get appUrl() { return str('APP_URL', 'http://localhost:3000').replace(/\/$/, '') },
  get defaultStore() { return str('DEFAULT_STORE_SLUG', 'trend-shop') },
  get redisUrl() { return str('REDIS_URL') },
  get uploadDir() { return str('UPLOAD_DIRECTORY', './storage/public') },
  get privateDir() { return str('PRIVATE_UPLOAD_DIRECTORY', './storage/private') },
  get maxUploadBytes() { return Number(str('MAX_UPLOAD_SIZE_MB', '10')) * 1024 * 1024 },
  get reservationHours() { return Number(str('RESERVATION_EXPIRY_HOURS', '0')) },
  smtp: () => ({
    host: str('SMTP_HOST'), port: Number(str('SMTP_PORT', '587')),
    user: str('SMTP_USER'), pass: str('SMTP_PASSWORD'), from: str('SMTP_FROM'),
  }),
  qpay: () => ({
    enabled: str('QPAY_ENABLED') === 'true',
    baseUrl: str('QPAY_BASE_URL', 'https://merchant.qpay.mn/v2').replace(/\/$/, ''),
    username: str('QPAY_USERNAME'), password: str('QPAY_PASSWORD'),
    invoiceCode: str('QPAY_INVOICE_CODE'),
  }),
  /** verify.mn project key (Bearer vrf_…); server-side only. */
  get verifyKey() { return str('VERIFY_API_KEY') },
  /** Development only: a stand-in that verifies by itself when no key is set. Ignored in production. */
  get verifyDev() { return str('VERIFY_DEV_MODE') === 'true' },
  oauth: (p: 'google' | 'facebook') => p === 'google'
    ? { id: str('GOOGLE_CLIENT_ID'), secret: str('GOOGLE_CLIENT_SECRET') }
    : { id: str('FACEBOOK_APP_ID'), secret: str('FACEBOOK_APP_SECRET') },
  telegram: () => ({
    enabled: str('TELEGRAM_ENABLED') === 'true',
    token: str('TELEGRAM_BOT_TOKEN'), chatId: str('TELEGRAM_CHAT_ID'),
  }),
}

/** Secrets have no defaults: a missing one must fail loudly. */
export function secret(name: 'SESSION_SECRET' | 'ENCRYPTION_KEY') {
  const v = process.env[name]
  if (!v || v.length < 32) throw new Error(`${name} must be set (at least 32 characters). Run: npm run secrets:generate`)
  return v
}

export function assertEnv() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
  secret('SESSION_SECRET')
  secret('ENCRYPTION_KEY')
}
