import { env } from '@/lib/env'
import { integrationStatus, smtpStatus, type IntegrationField } from '@/modules/platform/integrations'
import { integrationSettings, smtpSettings, smtpTest } from '@/app/superadmin/(panel)/actions'
import { ActionForm, Submit } from '@/components/forms'

const badge = (src: 'panel' | 'env' | null) =>
  src === 'panel' ? <span className="badge badge-ok">Тохируулсан</span>
    : src === 'env' ? <span className="badge">.env-ээс</span>
      : <span className="badge badge-warn">Тохируулаагүй</span>

/** Outgoing mail server. The password is write-only; the test sends one real message to the given address. */
export async function SmtpForm({ email }: { email: string }) {
  const st = await smtpStatus()
  return (
    <div className="grid gap-4">
      <ActionForm action={smtpSettings} reset className="card grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2>И-мэйл илгээх сервер (SMTP)</h2>
            <p className="text-sm text-muted">Нууц үг сэргээх, и-мэйл баталгаажуулах, дэлгүүрт ирэх захиалгын мэдэгдэл энэ серверээр явна. Бүх дэлгүүрт хамаарна.</p>
          </div>
          {badge(st.source)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-[1fr_120px]">
          <label className="label">Сервер<input className="input font-mono text-sm" name="smtpHost" defaultValue={st.host} placeholder="smtp.gmail.com" autoComplete="off" spellCheck={false} required /></label>
          <label className="label">Порт<input className="input font-mono text-sm" name="smtpPort" type="number" min={1} max={65535} defaultValue={st.host ? st.port : 465} required /></label>
          </div>
          <label className="label">Хэрэглэгчийн нэр<input className="input font-mono text-sm" name="smtpUser" defaultValue={st.user} placeholder="no-reply@trend-e.shop" autoComplete="off" spellCheck={false} /></label>
          <label className="label">Нууц үг<input className="input font-mono text-sm" name="smtpPassword" type="password" autoComplete="new-password" placeholder={st.hasPassword ? '•••••••• (хадгалсан, солих бол шинээр оруулна)' : 'App password'} /></label>
          <label className="label sm:col-span-2">Илгээгч<input className="input text-sm" name="smtpFrom" defaultValue={st.from} placeholder="Trend Shop <no-reply@trend-e.shop>" autoComplete="off" /></label>
        </div>
        <details className="rounded-xl bg-tint p-3 text-xs">
          <summary className="cursor-pointer font-semibold">Түгээмэл тохиргоо</summary>
          <ul className="mt-2 grid gap-1">
            <li><b>Gmail / Google Workspace:</b> smtp.gmail.com · 465 · нууц үгийн оронд 2 шаттай баталгаажуулалт асаагаад &quot;App password&quot; үүсгэнэ.</li>
            <li><b>Zoho Mail:</b> smtp.zoho.com · 465</li>
            <li><b>Brevo:</b> smtp-relay.brevo.com · 587 · SMTP key</li>
            <li><b>Mailgun / SendGrid / Amazon SES:</b> үйлчилгээний өгсөн SMTP хаяг · 587</li>
          </ul>
          <p className="mt-2 text-muted">465 нь шууд TLS, 587 нь STARTTLS ашиглана. Илгээгчийн домэйн дээр SPF/DKIM тохируулбал spam руу орохгүй.</p>
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <Submit>Хадгалах</Submit>
          {st.source === 'panel' && <label className="check text-sm text-muted"><input type="checkbox" name="clear_smtp" />Устгаж .env-ийн тохиргоо руу буцах</label>}
        </div>
      </ActionForm>

      {st.host && (
        <ActionForm action={smtpTest} className="card grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="label">Туршилтын и-мэйл хүлээн авах хаяг<input className="input" name="to" type="email" defaultValue={email} required /></label>
          <Submit className="btn">Туршилтын и-мэйл илгээх</Submit>
          <p className="text-xs text-muted sm:col-span-2">Шууд илгээж, серверийн хариуг энд харуулна. Алдаа гарвал хэрэглэгчийн нэр, нууц үг, порт болон серверийн гадагш гарах эрхийг шалгана уу.</p>
        </ActionForm>
      )}
    </div>
  )
}

/** Platform-wide keys (verify.mn, Google, Facebook). The action itself re-checks for a super admin. */
export async function IntegrationsForm() {
  const st = await integrationStatus()

  // a secret is write-only: the field is always empty, the badge says whether one is saved
  const field = (name: IntegrationField, label: string, opts: { secret?: boolean; value?: string; hint?: string } = {}) => (
    <div className="grid gap-1">
      <label className="label">
        <span className="flex items-center justify-between gap-2">{label}{badge(st.source[name])}</span>
        <input className="input font-mono text-sm" name={name} type={opts.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false}
          placeholder={opts.secret && st.source[name] ? '•••••••• (хадгалсан, солих бол шинээр оруулна)' : opts.hint ?? ''} defaultValue={opts.secret ? '' : opts.value} />
      </label>
      {st.source[name] === 'panel' && <label className="check text-xs text-muted"><input type="checkbox" name={`clear_${name}`} />Устгах</label>}
    </div>
  )

  return (
    <ActionForm action={integrationSettings} reset className="card grid gap-5">
      <div>
        <h2>Нэвтрэлт ба SMS</h2>
        <p className="text-sm text-muted">Бүх дэлгүүрт хамаарна. Түлхүүрүүд шифрлэгдэж хадгалагдах бөгөөд дахин харагдахгүй. Хоосон орхивол хуучин утга хэвээр үлдэнэ.</p>
      </div>

      <fieldset className="grid gap-3 border-t border-line pt-4">
        <legend className="font-semibold">SMS баталгаажуулалт · verify.mn</legend>
        {field('verifyKey', 'API түлхүүр', { secret: true, hint: 'vrf_…' })}
        <p className="text-xs text-muted">verify.mn console → Төсөл → Verify үйлчилгээг асааж, түлхүүрээ хуулна. Захиалга хийхэд утас баталгаажуулах шаардлагатай тул энэ түлхүүргүйгээр захиалга авахгүй.</p>
      </fieldset>

      <fieldset className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
        <legend className="font-semibold">Google нэвтрэлт</legend>
        {field('googleId', 'Client ID', { value: st.googleId, hint: '…apps.googleusercontent.com' })}
        {field('googleSecret', 'Client secret', { secret: true })}
        <p className="text-xs text-muted sm:col-span-2">Google Cloud Console → Credentials → OAuth client (Web). Redirect URI: <code className="select-all">{env.appUrl}/api/auth/google/callback</code></p>
      </fieldset>

      <fieldset className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
        <legend className="font-semibold">Facebook нэвтрэлт</legend>
        {field('facebookId', 'App ID', { value: st.facebookId })}
        {field('facebookSecret', 'App secret', { secret: true })}
        <p className="text-xs text-muted sm:col-span-2">Meta for Developers → Facebook Login. Valid OAuth Redirect URI: <code className="select-all">{env.appUrl}/api/auth/facebook/callback</code></p>
      </fieldset>

      <div><Submit>Хадгалах</Submit></div>
    </ActionForm>
  )
}
