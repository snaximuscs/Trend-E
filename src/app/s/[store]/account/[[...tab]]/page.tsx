import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { base, getStore, requireUser } from '@/lib/web'
import { dateTime } from '@/lib/format'
import { ActionForm, Submit } from '@/components/forms'
import { SecurityPanel } from '@/components/security-panel'
import { deleteAddress, updateProfile } from '@/app/auth-actions'

export const metadata = { title: 'Миний бүртгэл', robots: { index: false } }

export default async function Account({ params }: { params: Promise<{ store: string; tab?: string[] }> }) {
  const { store: slug, tab } = await params
  const store = await getStore(slug)
  const b = base(slug)
  const current = tab?.[0] ?? 'profile'
  if (!['profile', 'addresses', 'security'].includes(current)) notFound()
  const user = await requireUser(`${b}/account/${current}`)
  const addresses = current === 'addresses' ? await db.customerAddress.findMany({ where: { storeId: store.id, customer: { userId: user.id } } }) : []
  return (
    <div className="wrap max-w-3xl py-6">
      <h1 className="mb-4">Миний бүртгэл</h1>
      <nav className="mb-4 flex flex-wrap gap-2">
        {[['profile', 'Мэдээлэл'], ['addresses', 'Хаяг'], ['security', 'Аюулгүй байдал']].map(([k, l]) => <Link key={k} className={`chip ${k === current ? 'chip-on' : ''}`} href={`${b}/account/${k}`}>{l}</Link>)}
        <Link className="chip" href={`${b}/orders`}>Захиалгууд</Link>
        <Link className="chip" href={`${b}/wishlist`}>Хадгалсан</Link>
      </nav>
      {current === 'profile' && (
        <ActionForm action={updateProfile} className="card grid gap-3 sm:grid-cols-2">
          <label className="label">Нэр<input className="input" name="name" defaultValue={user.name} required /></label>
          <label className="label">Утас<input className="input" name="phone" defaultValue={user.phone ?? ''} inputMode="tel" /></label>
          <p className="text-sm sm:col-span-2">{user.email} — {user.emailVerifiedAt ? <span className="text-ok">баталгаажсан {dateTime(user.emailVerifiedAt)}</span> : <span className="text-warn">баталгаажаагүй</span>}</p>
          <div className="flex gap-2 sm:col-span-2"><Submit>Хадгалах</Submit>{!user.emailVerifiedAt && <Submit className="btn" name="verify" value="1">Баталгаажуулах и-мэйл илгээх</Submit>}</div>
        </ActionForm>
      )}
      {current === 'addresses' && (
        <div className="grid gap-3">
          {!addresses.length && <p className="card text-muted">Хадгалсан хаяг алга. Захиалга хийхдээ &quot;Хаягийг хадгалах&quot; сонголтыг идэвхжүүлнэ үү.</p>}
          {addresses.map((a) => (
            <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">{[a.city, a.district, a.khoroo, a.street, a.door, a.detail].filter(Boolean).join(', ')}</p>
              <ActionForm action={deleteAddress.bind(null, a.id)} confirm="Хаягийг устгах уу?"><Submit className="btn btn-sm btn-danger">Устгах</Submit></ActionForm>
            </div>
          ))}
        </div>
      )}
      {current === 'security' && <SecurityPanel user={user} />}
    </div>
  )
}
