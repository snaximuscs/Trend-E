import Link from 'next/link'
import type { Metadata } from 'next'
import { Heart, Home, LayoutGrid, Search, ShoppingBag, UserRound } from 'lucide-react'
import { db } from '@/lib/db'
import { base, CART_COOKIE, currentUser, getCookie, getStore } from '@/lib/web'
import { money } from '@/lib/format'
import { cartView, findCart } from '@/modules/cart/service'
import { Drawer, SearchBox } from '@/components/shop-client'
import { CartLines } from '@/components/cart-lines'
import { Empty } from '@/components/ui'

type P = { params: Promise<{ store: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await getStore((await params).store)
  return {
    title: { default: store.seoTitle || `${store.name} — Онлайн дэлгүүр`, template: `%s — ${store.name}` },
    description: store.seoDescription || store.description || `${store.name} онлайн дэлгүүр`,
    openGraph: { siteName: store.name, locale: 'mn_MN', type: 'website' },
    ...(store.faviconId ? { icons: `/media/${store.faviconId}` } : {}),
  }
}

const hex = (v: string, d: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : d)

export default async function ShopLayout({ children, params }: P & { children: React.ReactNode }) {
  const slug = (await params).store
  const store = await getStore(slug)
  const b = base(slug)
  if (store.status !== 'ACTIVE') return <main className="empty"><h1>{store.name}</h1><p>Дэлгүүр түр хаалттай байна.</p></main>

  const user = await currentUser()
  const [categories, cart, announcement] = await Promise.all([
    db.category.findMany({ where: { storeId: store.id, parentId: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    findCart(store.id, await getCookie(`${CART_COOKIE}_${store.id}`), user?.id),
    db.platformSetting.findUnique({ where: { key: 'announcement' } }),
  ])
  const view = cart ? await cartView(store.id, cart.id) : null
  const account = user ? `${b}/account` : `/login?next=${encodeURIComponent(`${b}/account`)}`

  return (
    <div style={{ ['--primary' as string]: hex(store.primaryColor, '#7651e8'), ['--tint' as string]: hex(store.secondaryColor, '#f1ecff') }} className="min-h-screen pb-16 md:pb-0">
      {announcement?.value && <p className="bg-primary px-4 py-1.5 text-center text-sm text-white">{announcement.value}</p>}
      <header className="border-b border-line bg-surface">
        <div className="wrap flex flex-wrap items-center gap-3 py-3">
          <Link href={b || '/'} className="flex min-w-0 items-center gap-2 text-xl font-extrabold tracking-tight">
            {store.logoId ? <img src={`/media/${store.logoId}?thumb=1`} alt="" className="h-9 max-w-28 object-contain" /> : <span className="grid size-9 place-items-center rounded-xl bg-primary text-white"><ShoppingBag size={19} /></span>}
            <span className="truncate">{store.name}</span>
          </Link>
          <details className="relative hidden md:block">
            <summary className="btn list-none"><LayoutGrid size={17} />Ангилал</summary>
            <div className="enter absolute top-12 left-0 z-40 w-56 rounded-2xl border border-line bg-surface p-2 shadow-xl">
              {categories.map((c) => <Link key={c.id} href={`${b}/category/${c.slug}`} className="block rounded-lg p-2 text-sm hover:bg-tint">{c.name}</Link>)}
              <Link href={`${b}/products`} className="block rounded-lg p-2 text-sm font-semibold hover:bg-tint">Бүх бараа</Link>
            </div>
          </details>
          <div className="order-last w-full md:order-none md:w-auto md:flex-1"><SearchBox slug={slug} base={b} /></div>
          <div className="ml-auto flex items-center gap-2">
            <Link className="btn !hidden !px-3 md:!inline-flex" href={account} aria-label="Миний бүртгэл"><UserRound size={20} /></Link>
            <Link className="btn !hidden !px-3 sm:!inline-flex" href={`${b}/wishlist`} aria-label="Хадгалсан бараа"><Heart size={20} /></Link>
            <Drawer count={view?.count ?? 0}>
              {view?.lines.length ? <>
                <CartLines slug={slug} lines={view.lines} />
                <div className="mt-auto grid gap-2 border-t border-line pt-3">
                  <div className="flex justify-between text-lg"><b>Дүн</b><b>{money(view.subtotal)}</b></div>
                  <Link className="btn btn-primary" href={`${b}/checkout`}>Захиалах</Link>
                  <Link className="btn" href={`${b}/cart`}>Сагс харах</Link>
                </div>
              </> : <Empty>Таны сагс хоосон байна.</Empty>}
            </Drawer>
          </div>
        </div>
      </header>

      <main className="enter">{children}</main>

      <footer className="mt-14 border-t border-line bg-surface">
        <div className="wrap grid gap-6 py-10 text-sm sm:grid-cols-3">
          <div>
            <h3>{store.name}</h3>
            {store.description && <p className="mt-2 text-muted">{store.description}</p>}
            {store.address && <p className="mt-2">{store.address}</p>}
            {store.workingHours && <p>Ажиллах цаг: {store.workingHours}</p>}
          </div>
          <div className="grid content-start gap-1.5">
            <h3>Мэдээлэл</h3>
            <Link href={`${b}/about`}>Бидний тухай</Link>
            <Link href={`${b}/contact`}>Холбоо барих</Link>
            <Link href={`${b}/faq`}>Түгээмэл асуулт</Link>
            <Link href={`${b}/returns`}>Буцаалтын нөхцөл</Link>
            <Link href={`${b}/privacy`}>Нууцлалын бодлого</Link>
            <Link href={`${b}/terms`}>Үйлчилгээний нөхцөл</Link>
          </div>
          <div className="grid content-start gap-1.5">
            <h3>Холбоо барих</h3>
            {store.phone && <a href={`tel:${store.phone}`}>{store.phone}</a>}
            {store.email && <a href={`mailto:${store.email}`}>{store.email}</a>}
            {([['Facebook', store.facebookUrl], ['Instagram', store.instagramUrl], ['TikTok', store.tiktokUrl]] as const)
              .filter(([, u]) => u?.startsWith('https://'))
              .map(([n, u]) => <a key={n} href={u!} target="_blank" rel="noopener noreferrer">{n}</a>)}
            <Link href={`${b}/track`}>Захиалга шалгах</Link>
          </div>
        </div>
      </footer>

      <nav aria-label="Үндсэн цэс" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface text-[11px] md:hidden">
        {([[b || '/', Home, 'Нүүр'], [`${b}/products`, LayoutGrid, 'Ангилал'], [`${b}/search`, Search, 'Хайлт'], [`${b}/cart`, ShoppingBag, 'Сагс'], [account, UserRound, 'Бүртгэл']] as const).map(([href, Icon, label]) => (
          <Link key={label} href={href} className="grid min-h-14 place-items-center content-center gap-0.5"><Icon size={20} />{label}</Link>
        ))}
      </nav>
    </div>
  )
}
