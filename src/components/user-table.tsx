import { db } from '@/lib/db'
import { date } from '@/lib/format'
import { userOp } from '@/app/superadmin/(panel)/actions'
import { ActionForm, Submit } from './forms'
import { PageHead, Pager, pageOf } from './ui'

export async function UserTable({ admins, search }: { admins?: boolean; search: { q?: string; page?: string } }) {
  const path = admins ? '/superadmin/administrators' : '/superadmin/users'
  const page = pageOf(search.page)
  const where = {
    ...(admins ? { OR: [{ isSuperAdmin: true }, { memberships: { some: {} } }] } : {}),
    ...(search.q ? { AND: { OR: [{ email: { contains: search.q } }, { name: { contains: search.q } }] } } : {}),
  }
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({ where, include: { memberships: { include: { store: true, role: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 40, take: 40 }),
  ])
  return (
    <>
      <PageHead title={admins ? 'Админууд' : 'Хэрэглэгчид'} />
      <form className="mb-3 flex gap-2"><input className="input !w-64" name="q" defaultValue={search.q} placeholder="Нэр, и-мэйл" aria-label="Хайх" /><button className="btn">Хайх</button></form>
      <div className="card">
        {users.map((u) => (
          <div key={u.id} className="border-b border-line py-2 text-sm last:border-0">
            <p><b>{u.name}</b> · {u.email} · {date(u.createdAt)} {u.isSuperAdmin && <span className="badge">Супер админ</span>} {u.suspendedAt && <span className="badge badge-bad">Түдгэлзсэн</span>}</p>
            <p className="text-muted">{u.memberships.map((m) => `${m.store.name}: ${m.role.name}`).join(' · ')}</p>
            <ActionForm action={userOp.bind(null, u.id)} confirm="Үйлдлийг хийх үү?" className="mt-1 flex flex-wrap gap-2">
              <Submit className="btn btn-sm" name="op" value={u.suspendedAt ? 'restore' : 'suspend'}>{u.suspendedAt ? 'Сэргээх' : 'Түдгэлзүүлэх'}</Submit>
              <Submit className="btn btn-sm" name="op" value="reset">Нууц үг сэргээх холбоос</Submit>
              <Submit className={`btn btn-sm ${u.isSuperAdmin ? 'btn-danger' : ''}`} name="op" value={u.isSuperAdmin ? 'revoke' : 'grant'}>{u.isSuperAdmin ? 'Супер эрх хасах' : 'Супер эрх олгох'}</Submit>
            </ActionForm>
          </div>
        ))}
      </div>
      <Pager page={page} total={total} size={40} path={path} params={search} />
    </>
  )
}
