import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BadgeCheck, ChevronRight, Heart, LogOut, MailWarning, MapPin, Package, Plus, ShieldCheck, Smartphone, UserRound } from 'lucide-react'
import { db } from '@/lib/db'
import { base, getStore, requireUser, verifiedPhone } from '@/lib/web'
import { addAddress } from '../../actions'
import { date, dateTime } from '@/lib/format'
import { ActionForm, Submit } from '@/components/forms'
import { SecurityPanel } from '@/components/security-panel'
import { deleteAddress, logoutAction, updateProfile } from '@/app/auth-actions'

export const metadata = { title: 'Миний бүртгэл', robots: { index: false } }

const TABS = [['profile', 'Хувийн мэдээлэл', UserRound], ['addresses', 'Хаягууд', MapPin], ['security', 'Аюулгүй байдал', ShieldCheck]] as const

export default async function Account({ params }: { params: Promise<{ store: string; tab?: string[] }> }) {
  const { store: slug, tab } = await params
  const store = await getStore(slug)
  const b = base(slug)
  const current = tab?.[0] ?? 'profile'
  if (!TABS.some(([k]) => k === current)) notFound()
  const user = await requireUser(`${b}/account/${current}`)
  const phone = await verifiedPhone(user)
  const mine = { OR: [{ userId: user.id }, ...(phone ? [{ phone }] : [])] }
  const [addresses, orders, saved] = await Promise.all([
    current === 'addresses' ? db.customerAddress.findMany({ where: { storeId: store.id, customer: mine }, orderBy: { id: 'desc' } }) : [],
    db.order.count({ where: { storeId: store.id, OR: [{ userId: user.id }, ...(phone ? [{ phone }] : [])] } }),
    db.wishlistItem.count({ where: { storeId: store.id, userId: user.id } }),
  ])
  const initials = user.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  const title = TABS.find(([k]) => k === current)![1]

  return (
    <div className="wrap grid gap-6 py-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
      <aside className="grid content-start gap-4 lg:sticky lg:top-20 lg:self-start">
        <div className="glow-soft grain relative overflow-hidden rounded-[1.4rem] p-5">
          <div className="relative z-10 flex items-center gap-3">
            <span aria-hidden className="display grid size-14 shrink-0 place-items-center rounded-2xl bg-lime text-lg font-extrabold text-night">{initials || '?'}</span>
            <div className="min-w-0">
              <p className="display truncate text-lg font-bold">{user.name}</p>
              <p className="truncate text-sm text-white/60">{user.email}</p>
            </div>
          </div>
          <div className="relative z-10 mt-5 grid grid-cols-2 gap-2 text-center">
            <Link href={`${b}/orders`} className="rounded-xl bg-white/8 p-3 transition-colors hover:bg-white/15"><b className="display block text-xl">{orders}</b><span className="text-xs text-white/60">Захиалга</span></Link>
            <Link href={`${b}/wishlist`} className="rounded-xl bg-white/8 p-3 transition-colors hover:bg-white/15"><b className="display block text-xl">{saved}</b><span className="text-xs text-white/60">Хадгалсан</span></Link>
          </div>
        </div>

        <nav aria-label="Бүртгэлийн цэс" className="panel overflow-hidden py-2">
          {TABS.map(([k, l, Icon]) => (
            <Link key={k} href={`${b}/account/${k}`} aria-current={k === current ? 'page' : undefined} className="side-link"><Icon size={18} strokeWidth={1.7} className="shrink-0" /><span className="flex-1">{l}</span><ChevronRight size={14} className="opacity-30" /></Link>
          ))}
          <Link href={`${b}/orders`} className="side-link"><Package size={18} strokeWidth={1.7} className="shrink-0" /><span className="flex-1">Миний захиалгууд</span><ChevronRight size={14} className="opacity-30" /></Link>
          <Link href={`${b}/wishlist`} className="side-link"><Heart size={18} strokeWidth={1.7} className="shrink-0" /><span className="flex-1">Хадгалсан бараа</span><ChevronRight size={14} className="opacity-30" /></Link>
          <form action={logoutAction} className="mt-1 border-t border-line pt-1">
            <input type="hidden" name="next" value={b || '/'} />
            <button className="side-link w-full cursor-pointer text-bad"><LogOut size={18} strokeWidth={1.7} className="shrink-0" /><span className="flex-1 text-left">Гарах</span></button>
          </form>
        </nav>
      </aside>

      <section className="min-w-0">
        <p className="num">МИНИЙ БҮРТГЭЛ</p>
        <h1 className="mb-6 !text-3xl font-extrabold">{title}</h1>

        {current === 'profile' && (
          <div className="grid gap-4">
            {!user.phoneVerifiedAt && (
              <div className="flex flex-wrap items-center gap-3 rounded-[1.2rem] border border-primary/30 bg-tint p-4 text-sm">
                <Smartphone size={20} className="shrink-0 text-primary" />
                <p className="min-w-0 flex-1"><b>Утасны дугаар баталгаажаагүй байна.</b> Захиалга хийхэд шаардлагатай.</p>
                <Link href={`${b}/verify-phone?next=${encodeURIComponent(`${b}/account`)}`} className="btn btn-primary btn-sm !rounded-full">Баталгаажуулах</Link>
              </div>
            )}
            {!user.emailVerifiedAt && (
              <div className="flex flex-wrap items-center gap-3 rounded-[1.2rem] border border-warn/30 bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-4 text-sm">
                <MailWarning size={20} className="shrink-0 text-warn" />
                <p className="min-w-0 flex-1"><b>И-мэйл баталгаажаагүй байна.</b> Нууц үг сэргээх, захиалгын мэдэгдэл авахад хэрэгтэй.</p>
              </div>
            )}
            <ActionForm action={updateProfile} className="panel grid gap-4 p-6 sm:grid-cols-2">
              <label className="label">Нэр<input className="input" name="name" defaultValue={user.name} required autoComplete="name" /></label>
              <div className="label">Утас
                <p className="flex min-h-10 items-center gap-2 rounded-[.7rem] bg-bg px-3 text-sm font-normal text-ink">
                  <span className="truncate tracking-wider">{user.phoneVerifiedAt ? user.phone : 'Баталгаажаагүй'}</span>
                  {user.phoneVerifiedAt && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ok"><BadgeCheck size={15} />Баталгаажсан</span>}
                  <Link href={`${b}/verify-phone?change=1&next=${encodeURIComponent(`${b}/account`)}`} className="ml-auto shrink-0 text-xs text-primary hover:underline">{user.phoneVerifiedAt ? 'Солих' : 'Баталгаажуулах'}</Link>
                </p>
              </div>
              <div className="label sm:col-span-2">И-мэйл
                <p className="flex min-h-10 items-center gap-2 rounded-[.7rem] bg-bg px-3 text-sm font-normal text-ink">
                  <span className="truncate">{user.email}</span>
                  {user.emailVerifiedAt
                    ? <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ok" title={dateTime(user.emailVerifiedAt)}><BadgeCheck size={15} />Баталгаажсан</span>
                    : <span className="ml-auto shrink-0 text-xs font-semibold text-warn">Баталгаажаагүй</span>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 sm:col-span-2">
                <Submit className="btn btn-primary !rounded-full !px-6">Хадгалах</Submit>
                {!user.emailVerifiedAt && <Submit className="btn !rounded-full" name="verify" value="1">Баталгаажуулах и-мэйл илгээх</Submit>}
                <span className="ml-auto text-xs text-muted">Бүртгүүлсэн: {date(user.createdAt)}</span>
              </div>
            </ActionForm>
          </div>
        )}

        {current === 'addresses' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {!addresses.length && (
              <div className="panel grid place-items-center gap-3 p-10 text-center sm:col-span-2">
                <span className="grid size-12 place-items-center rounded-2xl bg-tint text-primary"><MapPin size={22} /></span>
                <p className="text-muted">Хадгалсан хаяг алга. Доороос нэмэх эсвэл захиалга хийхэд автоматаар хадгалагдана.</p>
              </div>
            )}
            {addresses.map((a) => (
              <div key={a.id} className="panel flex items-start gap-3 p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-primary"><MapPin size={18} /></span>
                <p className="min-w-0 flex-1 text-sm"><b className="block">{[a.city, a.district].filter(Boolean).join(', ')}</b><span className="text-muted">{[a.khoroo, a.street, a.door, a.detail].filter(Boolean).join(', ')}</span></p>
                <ActionForm action={deleteAddress.bind(null, a.id)} confirm="Хаягийг устгах уу?"><Submit className="btn btn-sm btn-danger">Устгах</Submit></ActionForm>
              </div>
            ))}
            {phone ? (
              <details className="panel group p-5 sm:col-span-2" open={!addresses.length}>
                <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Plus size={18} className="text-primary transition-transform group-open:rotate-45" />Шинэ хаяг нэмэх</summary>
                <ActionForm action={addAddress.bind(null, slug)} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="label">Хот / Аймаг<input className="input" name="city" required maxLength={60} placeholder="Улаанбаатар" autoComplete="address-level1" /></label>
                  <label className="label">Дүүрэг / Сум<input className="input" name="district" required maxLength={60} autoComplete="address-level2" /></label>
                  <label className="label">Хороо / Баг<input className="input" name="khoroo" maxLength={60} /></label>
                  <label className="label">Байр / Гудамж<input className="input" name="street" required maxLength={120} autoComplete="address-line1" /></label>
                  <label className="label">Тоот<input className="input" name="door" maxLength={40} /></label>
                  <label className="label sm:col-span-2">Дэлгэрэнгүй<textarea className="input" name="detail" maxLength={500} placeholder="Орц, давхар, код, тэмдэг" /></label>
                  <div className="sm:col-span-2"><Submit className="btn btn-primary !rounded-full !px-6">Хаяг хадгалах</Submit></div>
                </ActionForm>
              </details>
            ) : (
              <p className="text-sm text-muted sm:col-span-2">Хаяг нэмэхийн тулд <Link className="text-primary" href={`${b}/verify-phone?next=${encodeURIComponent(`${b}/account/addresses`)}`}>утасаа баталгаажуулна уу</Link>.</p>
            )}
          </div>
        )}

        {current === 'security' && <div className="panel p-6"><SecurityPanel user={user} /></div>}
      </section>
    </div>
  )
}
