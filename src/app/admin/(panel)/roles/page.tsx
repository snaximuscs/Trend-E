import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { ALL, PERMISSIONS } from '@/lib/permissions'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { roleAction } from '../actions'

export default async function Roles() {
  const ctx = await requireAdmin('roles.view')
  const roles = await db.role.findMany({ where: { storeId: ctx.storeId }, include: { perms: true }, orderBy: { system: 'desc' } })
  const manage = ctx.can('roles.manage')
  const form = (role?: (typeof roles)[number]) => {
    const has = new Set(role?.perms.map((p) => p.permissionKey))
    const locked = !manage || !!role?.system
    return (
      <ActionForm action={roleAction.bind(null, ctx.storeId, role?.id ?? null)} reset={!role} className="mt-3 grid gap-3">
        <label className="label max-w-xs">Эрхийн нэр<input className="input" name="name" defaultValue={role?.name} required disabled={locked} /></label>
        <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {ALL.map((p) => <label key={p} className="check"><input type="checkbox" name="perms" value={p} defaultChecked={has.has(p)} disabled={locked || !ctx.can(p)} />{PERMISSIONS[p]}</label>)}
        </div>
        {!locked && <div><Submit>Хадгалах</Submit></div>}
      </ActionForm>
    )
  }
  return (
    <>
      <PageHead title="Эрхийн удирдлага" />
      {manage && <details className="card mb-4"><summary className="cursor-pointer font-semibold">Шинэ эрх үүсгэх</summary>{form()}</details>}
      <div className="grid gap-3">
        {roles.map((r) => <details key={r.id} className="card"><summary className="cursor-pointer font-semibold">{r.name} {r.system && <span className="badge ml-2">Үндсэн</span>} <span className="text-sm text-muted">{r.perms.length} зөвшөөрөл</span></summary>{form(r)}</details>)}
      </div>
    </>
  )
}
