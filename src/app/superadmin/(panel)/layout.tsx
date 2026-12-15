import Link from 'next/link'
import { requireSuper } from '@/lib/web'
import { logoutAction } from '@/app/auth-actions'
import { Shell } from '@/components/shell'

export const metadata = { title: 'Платформ', robots: { index: false, follow: false } }

const NAV = [
  { items: [['/superadmin/dashboard', 'Хяналтын самбар'], ['/superadmin/analytics', 'Тайлан']] as [string, string][] },
  { title: 'Платформ', items: [['/superadmin/stores', 'Дэлгүүрүүд'], ['/superadmin/users', 'Хэрэглэгчид'], ['/superadmin/administrators', 'Админууд'], ['/superadmin/announcements', 'Зарлал']] as [string, string][] },
  { title: 'Төлбөр', items: [['/superadmin/subscriptions', 'Захиалгат үйлчилгээ'], ['/superadmin/plans', 'Багцууд'], ['/superadmin/invoices', 'Нэхэмжлэх'], ['/superadmin/payments', 'Төлбөр']] as [string, string][] },
  { title: 'Систем', items: [['/superadmin/system', 'Системийн төлөв'], ['/superadmin/logs', 'Аудит'], ['/superadmin/settings', 'Тохиргоо']] as [string, string][] },
]

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSuper()
  return (
    <Shell nav={NAV} brand="Trend E-Shop платформ"
      top={<Link className="btn btn-sm" href="/admin">Дэлгүүрийн админ</Link>}
      user={<><span className="text-sm">{user.name}</span><form action={logoutAction}><input type="hidden" name="next" value="/superadmin/login" /><button className="btn btn-sm">Гарах</button></form></>}>
      {!user.totpEnabled && <p className="card mb-4 !border-warn text-sm">Супер админ бүртгэлд хоёр шатлалт баталгаажуулалт асаахыг зөвлөж байна: <Link className="text-primary" href="/account/security">идэвхжүүлэх</Link>.</p>}
      {children}
    </Shell>
  )
}
