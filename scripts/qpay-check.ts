// QPay readiness check with the credentials in .env: token, a 10₮ test invoice, payment/check, then the
// invoice is cancelled. Nothing is paid. Prints statuses only, never the credentials or tokens.
//   npm run qpay:check   (.env QPAY_* only; stores set theirs in Admin → Settings → Payment, with its own check button)
import { env } from '../src/lib/env'
import { testConnection } from '../src/modules/payments/qpay'

async function main() {
  const q = env.qpay()
  const sandbox = q.baseUrl.includes('sandbox')
  console.log(`QPay: ${q.baseUrl} (${sandbox ? 'sandbox' : 'PRODUCTION'}), enabled=${q.enabled}`)
  if (!q.username || !q.password || !q.invoiceCode) throw new Error('Set QPAY_USERNAME, QPAY_PASSWORD and QPAY_INVOICE_CODE in .env')
  const c = { baseUrl: q.baseUrl, username: q.username, password: q.password, invoiceCode: q.invoiceCode }
  const r = await testConnection(c)
  console.log(`✓ token, invoice, payment/check OK (${r.banks} bank links)${r.cancelled ? ', test invoice cancelled' : ''}`)
  console.log(`Callback URL QPay will call: ${env.appUrl}/api/v1/payments/qpay/callback/<token>`)
  if (!env.appUrl.startsWith('https://')) console.log('! APP_URL is not https: QPay cannot reach the callback; payments are then confirmed by the "check" button and the reconcile job only.')
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1) })
