import { db } from '@/lib/db'
import { decrypt } from '@/lib/crypto'
import { dateTime } from '@/lib/format'
import { changePasswordAction, logoutAction, logoutAllAction, revokeSession, totpAction } from '@/app/auth-actions'
import { ActionForm, Submit } from './forms'

type User = { id: string; email: string; sessionId: string; totpEnabled: boolean; totpSecret: string | null }

export async function SecurityPanel({ user }: { user: User }) {
  const [sessions, logins] = await Promise.all([
    db.session.findMany({ where: { userId: user.id, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: 'desc' } }),
    db.loginHistory.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 10 }),
  ])
  const pending = !user.totpEnabled && user.totpSecret ? decrypt(user.totpSecret) : null
  return (
    <div className="grid gap-4">
      <ActionForm action={changePasswordAction} reset className="card grid gap-3 sm:grid-cols-2">
        <h2 className="sm:col-span-2">Нууц үг солих</h2>
        <label className="label">Одоогийн нууц үг<input className="input" type="password" name="current" required autoComplete="current-password" /></label>
        <label className="label">Шинэ нууц үг (10+ тэмдэгт)<input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></label>
        <div><Submit>Солих</Submit></div>
      </ActionForm>

      <ActionForm action={totpAction} className="card grid gap-3">
        <h2>Хоёр шатлалт баталгаажуулалт (TOTP)</h2>
        {user.totpEnabled ? <>
          <p className="text-sm text-ok">Идэвхтэй.</p>
          <label className="label">Нууц үг<input className="input" type="password" name="password" required /></label>
          <div><Submit className="btn btn-danger" name="op" value="disable">Унтраах</Submit></div>
        </> : pending ? <>
          <p className="text-sm">Google Authenticator зэрэг апп-д дараах түлхүүрийг гараар нэмнэ үү:</p>
          <code className="rounded-lg bg-tint p-3 text-sm break-all select-all">{pending}</code>
          <label className="label">Апп дээрх 6 оронтой код<input className="input" name="code" inputMode="numeric" pattern="\d{6}" required /></label>
          <div><Submit name="op" value="enable">Идэвхжүүлэх</Submit></div>
        </> : <>
          <label className="label">Нууц үгээ баталгаажуулна уу<input className="input" type="password" name="password" required /></label>
          <div><Submit name="op" value="start">Тохируулж эхлэх</Submit></div>
        </>}
      </ActionForm>

      <div className="card text-sm">
        <h2 className="mb-2">Идэвхтэй төхөөрөмжүүд</h2>
        {sessions.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
            <span className="min-w-0 truncate">{s.userAgent ?? 'Тодорхойгүй'} · {s.ip} · {dateTime(s.lastSeenAt)}</span>
            {s.id === user.sessionId ? <span className="badge badge-ok">Энэ төхөөрөмж</span> : <ActionForm action={revokeSession.bind(null, s.id)}><Submit className="btn btn-sm">Гаргах</Submit></ActionForm>}
          </div>
        ))}
        <div className="mt-3 flex flex-wrap gap-2">
          <form action={logoutAction}><button className="btn">Гарах</button></form>
          <form action={logoutAllAction}><button className="btn btn-danger">Бүх төхөөрөмжөөс гарах</button></form>
        </div>
      </div>

      <div className="card text-sm">
        <h2 className="mb-2">Нэвтрэлтийн түүх</h2>
        {logins.map((l) => <p key={l.id} className="border-b border-line py-1.5">{dateTime(l.createdAt)} · {l.ip} · <span className={l.success ? 'text-ok' : 'text-bad'}>{l.success ? 'Амжилттай' : 'Амжилтгүй'}</span></p>)}
      </div>
    </div>
  )
}
