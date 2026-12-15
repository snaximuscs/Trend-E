import Link from 'next/link'
import { base, requireAdmin } from '@/lib/web'
import type { Permission } from '@/lib/permissions'
import { canManageIntegrations } from '@/modules/platform/integrations'
import { getSetting } from '@/modules/platform/service'
import { subscriptionState } from '@/modules/subscriptions/service'
import { logoutAction } from '@/app/auth-actions'
import { switchStore } from './actions'
import { Shell, type NavGroup } from '@/components/shell'

export const metadata = { title: 'Удирдлага', robots: { index: false, follow: false } }

const NAV: { title?: string; items: [string, string, Permission][] }[] = [
  { items: [['/admin/dashboard', 'Хяналтын самбар', 'dashboard.view']] },
  { title: 'Борлуулалт', items: [['/admin/orders', 'Захиалга', 'orders.view'], ['/admin/payments', 'Төлбөр', 'payments.view'], ['/admin/refunds', 'Буцаалт', 'payments.view'], ['/admin/delivery', 'Хүргэлт', 'delivery.view']] },
  { title: 'Бараа', items: [['/admin/products', 'Бараа бүтээгдэхүүн', 'products.view'], ['/admin/categories', 'Ангилал', 'products.view'], ['/admin/brands', 'Брэнд', 'products.view'], ['/admin/inventory', 'Агуулах', 'inventory.view'], ['/admin/warehouses', 'Агуулахын цэг', 'inventory.view'], ['/admin/suppliers', 'Нийлүүлэгч', 'inventory.view'], ['/admin/purchase-orders', 'Татан авалт', 'inventory.view']] },
  { title: 'Харилцагч', items: [['/admin/customers', 'Харилцагчид', 'customers.view'], ['/admin/reviews', 'Сэтгэгдэл', 'customers.view']] },
  { title: 'Маркетинг', items: [['/admin/discounts', 'Хямдрал', 'products.view'], ['/admin/coupons', 'Купон', 'settings.manage'], ['/admin/banners', 'Баннер', 'settings.manage']] },
  { title: 'Тайлан', items: [['/admin/analytics', 'Тайлан', 'analytics.view']] },
  { title: 'Удирдлага', items: [['/admin/employees', 'Ажилтнууд', 'staff.view'], ['/admin/roles', 'Эрхийн удирдлага', 'roles.view'], ['/admin/logs', 'Үйлдлийн түүх', 'logs.view'], ['/admin/notifications', 'Мэдэгдэл', 'dashboard.view']] },
  { title: 'Тохиргоо', items: [['/admin/settings', 'Дэлгүүрийн тохиргоо', 'settings.manage'], ['/admin/bank-accounts', 'Данс', 'settings.manage'], ['/admin/zones', 'Хүргэлтийн тариф', 'delivery.manage'], ['/admin/pickup', 'Ирж авах цэг', 'delivery.manage'], ['/admin/subscription', 'Үйлчилгээний багц', 'billing.manage']] },
]

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin()
  const nav: NavGroup[] = NAV
    .map((g) => ({ title: g.title, items: g.items.filter(([, , p]) => ctx.can(p)).map(([h, l]) => [h, l] as [string, string]) }))
    .filter((g) => g.items.length)
  // platform-wide login and SMS keys: a super admin or the owner of the main store
  if (await canManageIntegrations(ctx.user)) nav.find((g) => g.title === 'Тохиргоо')?.items.splice(1, 0, ['/admin/settings/integrations', 'Нэвтрэлт & SMS'])
  const [{ state }, announcement] = await Promise.all([subscriptionState(ctx.storeId), getSetting('announcement')])
  return (
    <Shell
      nav={nav}
      brand={ctx.store.name}
      poll={ctx.can('dashboard.view')}
      top={<>
        {ctx.can('orders.view') && (
          <form action="/admin/orders" role="search" className="hidden sm:block"><input className="input !min-h-8 !w-44" name="q" placeholder="Захиалга хайх" aria-label="Захиалга хайх" /></form>
        )}
        {ctx.members.length > 1 && (
          <form action={switchStore} className="flex gap-1">
            <select className="input !min-h-8 !w-40" name="slug" defaultValue={ctx.store.slug} aria-label="Дэлгүүр сонгох">{ctx.members.map((m) => <option key={m.id} value={m.store.slug}>{m.store.name}</option>)}</select>
            <button className="btn btn-sm">Солих</button>
          </form>
        )}
        <Link className="btn btn-sm" href={base(ctx.store.slug) || '/'} target="_blank">Дэлгүүр</Link>
      </>}
      user={<>
        <Link className="btn btn-sm !hidden sm:!inline-flex" href="/admin/settings/security" title={ctx.roleName}>{ctx.user.name}</Link>
        <form action={logoutAction}><input type="hidden" name="next" value="/admin/login" /><button className="btn btn-sm">Гарах</button></form>
      </>}
    >
      {announcement && <p className="card mb-4 bg-tint text-sm">{announcement}</p>}
      {state !== 'OK' && <p role="alert" className="card mb-4 !border-bad text-sm text-bad">{state === 'GRACE' ? 'Багцын хугацаа дууссан, хөнгөлөлтийн хоногт байна.' : 'Багцын хугацаа дууссан. Мэдээлэл хадгалагдсан, харах боломжтой; шинэ захиалга авахгүй.'}</p>}
      {children}
    </Shell>
  )
}
