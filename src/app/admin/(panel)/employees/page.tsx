import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime } from '@/lib/format'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { addStaffAction, staffAction } from '../actions'

export default async function Employees() {
  const ctx = await requireAdmin('staff.view')
  const [members, roles, logs] = await Promise.all([
    db.storeMember.findMany({ where: { storeId: ctx.storeId }, include: { user: true, role: true }, orderBy: { createdAt: 'asc' } }),
    db.role.findMany({ where: { storeId: ctx.storeId }, orderBy: { name: 'asc' } }),
    db.auditLog.findMany({ where: { storeId: ctx.storeId, userId: { not: null } }, orderBy: { createdAt: 'desc' }, take: 300 }),
  ])
  const roleSelect = (def?: string) => <label className="label">Эрх<select className="input" name="roleId" defaultValue={def} required>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
  return (
    <>
      <PageHead title="Ажилтнууд" />
      {ctx.can('staff.create') && (
        <ActionForm action={addStaffAction.bind(null, ctx.storeId)} reset className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="label">Нэр<input className="input" name="name" required /></label>
          <label className="label">И-мэйл<input className="input" type="email" name="email" required /></label>
          <label className="label">Түр нууц үг (сонголтоор)<input className="input" type="password" name="password" minLength={10} autoComplete="new-password" /></label>
          {roleSelect()}
          <div className="flex items-end"><Submit>Нэмэх</Submit></div>
        </ActionForm>
      )}
      <div className="card">
        {members.map((m) => (
          <div key={m.id} className="border-b border-line py-3 last:border-0">
            <p className="text-sm"><b>{m.user.name}</b> · {m.user.email} · <span className="badge">{m.role.name}</span> {m.disabled && <span className="badge badge-bad">Идэвхгүй</span>}</p>
            {(ctx.can('staff.update') || ctx.can('staff.delete')) && (
              <details className="mt-2"><summary className="btn btn-sm list-none">Удирдах</summary>
                {ctx.can('staff.update') && (
                  <ActionForm action={staffAction.bind(null, ctx.storeId, m.id)} className="mt-2 flex flex-wrap items-end gap-2">
                    {roleSelect(m.roleId)}
                    <label className="check"><input type="checkbox" name="disabled" defaultChecked={m.disabled} />Идэвхгүй болгох</label>
                    <Submit className="btn">Хадгалах</Submit>
                    <Submit className="btn" name="op" value="reset">Нууц үг сэргээх холбоос илгээж, гаргах</Submit>
                  </ActionForm>
                )}
                {ctx.can('staff.delete') && m.userId !== ctx.user.id && (
                  <ActionForm action={staffAction.bind(null, ctx.storeId, m.id)} confirm="Энэ дэлгүүрийн эрхийг хасах уу?" className="mt-2"><Submit className="btn btn-danger" name="op" value="remove">Эрх хасах</Submit></ActionForm>
                )}
                <div className="mt-2 text-xs text-muted">{logs.filter((l) => l.userId === m.userId).slice(0, 8).map((l) => <p key={l.id}>{dateTime(l.createdAt)} · {l.action}</p>)}</div>
              </details>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
