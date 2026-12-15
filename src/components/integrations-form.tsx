import { env } from '@/lib/env'
import { integrationStatus, type IntegrationField } from '@/modules/platform/integrations'
import { integrationSettings } from '@/app/superadmin/(panel)/actions'
import { ActionForm, Submit } from '@/components/forms'

const badge = (src: 'panel' | 'env' | null) =>
  src === 'panel' ? <span className="badge badge-ok">Тохируулсан</span>
    : src === 'env' ? <span className="badge">.env-ээс</span>
      : <span className="badge badge-warn">Тохируулаагүй</span>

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
