import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowRight, Heart, Home, LayoutGrid, Search, ShoppingBag, UserRound, Zap } from 'lucide-react'
import { db } from '@/lib/db'
import { base, CART_COOKIE, currentUser, FLASH_COOKIE, getCookie, getStore, shopDark } from '@/lib/web'
import { money } from '@/lib/format'
import { cartView, findCart } from '@/modules/cart/service'
import { Countdown, Drawer, Flash, Reveal, SearchBox, ThemeToggle, UserMenu } from '@/components/shop-client'
import { cardInclude, visible } from '@/components/catalog'
import { currentPrice, saleEndsAtMs } from '@/modules/products/service'
import { CartLines } from '@/components/cart-lines'
import { Empty } from '@/components/ui'
import { mediaUrl } from '@/lib/media-url'

type P = { params: Promise<{ store: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await getStore((await params).store)
  return {
    title: { default: store.seoTitle || `${store.name} — Онлайн дэлгүүр`, template: `%s — ${store.name}` },
    description: store.seoDescription || store.description || `${store.name} онлайн дэлгүүр`,
    openGraph: { siteName: store.name, locale: 'mn_MN', type: 'website' },
    ...(store.faviconId ? { icons: mediaUrl(store.faviconId) } : {}),
  }
}

const hex = (v: string, d: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : d)
// stores still on the old default colours follow the current brand palette
const brand = (v: string) => { const c = hex(v, '#6d4aff'); return c.toLowerCase() === '#7651e8' ? '#6d4aff' : c }
const tintOf = (v: string) => { const c = hex(v, '#efeaff'); return c.toLowerCase() === '#f1ecff' ? '#efeaff' : c }

export default async function ShopLayout({ children, params }: P & { children: React.ReactNode }) {
  const slug = (await params).store
  const store = await getStore(slug)
  const b = base(slug)
  if (store.status !== 'ACTIVE') return <main className="empty"><h1>{store.name}</h1><p>Дэлгүүр түр хаалттай байна.</p></main>

  const user = await currentUser()
  const now = new Date()
  const [cart, announcement, deals] = await Promise.all([
    findCart(store.id, await getCookie(`${CART_COOKIE}_${store.id}`), user?.id),
    db.platformSetting.findUnique({ where: { key: 'announcement' } }),
    // sales ending within a week feed the strip above the header
    db.product.findMany({ where: { AND: [visible(store.id), { salePrice: { not: null }, saleEndsAt: { gte: new Date(now.getTime() - 86400_000), lte: new Date(now.getTime() + 7 * 86400_000) } }] }, include: cardInclude, orderBy: { saleEndsAt: 'asc' }, take: 12 }),
  ])
  const live = deals.map((p) => ({ end: saleEndsAtMs(p, now), ...currentPrice(p, null, now) })).filter((d): d is typeof d & { end: number } => d.end !== null && d.price < d.original)
  const deal = live.length ? { end: Math.min(...live.map((d) => d.end)), pct: Math.max(...live.map((d) => Math.round((1 - d.price / d.original) * 100))) } : null
  const view = cart ? await cartView(store.id, cart.id) : null
  const account = user ? `${b}/account` : `/login?next=${encodeURIComponent(`${b}/account`)}`

  const dark = await shopDark()
  return (
    <div data-theme-root style={{ ['--primary' as string]: brand(store.primaryColor), ['--tint-light' as string]: tintOf(store.secondaryColor) }} className={`shop flex min-h-dvh flex-col pb-16 md:pb-0 ${dark ? 'dark' : ''}`}>
      {announcement?.value && <p className="bg-primary px-4 py-1.5 text-center text-sm text-white">{announcement.value}</p>}
      {deal && (
        <Link href={`${b}/discounts`} className="promo group flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-xs font-semibold text-white sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-lime"><Zap size={14} fill="currentColor" />Flash deal</span>
          <span>{deal.pct}% хүртэл хямдрал · дуусахад</span>
          <Countdown to={deal.end} className="display rounded-md bg-white/12 px-2 py-0.5 font-bold" />
          <span className="hidden items-center gap-1 text-lime sm:inline-flex">Үзэх <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-1" /></span>
        </Link>
      )}
      <Reveal />
      <Flash text={await getCookie(FLASH_COOKIE)} />
      <header className="sticky top-0 z-30 border-b border-line/70 bg-[var(--shop-glass)] backdrop-blur-xl">
        <div className="wrap grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[auto_1fr_auto]">
          <Link href={b || '/'} className="display flex min-w-0 items-center gap-2.5 text-lg font-extrabold">
            {store.logoId ? <img src={mediaUrl(store.logoId, true)} alt="" className="h-9 max-w-28 object-contain" /> : <span className="grid size-9 shrink-0 -rotate-6 place-items-center rounded-xl bg-primary text-white shadow-[3px_3px_0_var(--ink)] transition-transform duration-300 hover:rotate-0"><ShoppingBag size={18} /></span>}
            <span className="truncate">{store.name}</span>
          </Link>
          <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto md:mx-auto md:w-full md:max-w-xl"><SearchBox slug={slug} base={b} /></div>
          <div className="flex items-center justify-end gap-1">
            {user
              ? <span className="hidden md:block"><UserMenu name={user.name} email={user.email} base={b} /></span>
              : <Link className="hidden h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-primary md:flex" href={account}><UserRound size={18} />Нэвтрэх</Link>}
            <Link className="hidden h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-primary sm:flex" href={`${b}/wishlist`}><Heart size={18} /><span className="hidden xl:inline">Хадгалсан</span></Link>
            <ThemeToggle dark={dark} />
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

      <main className="enter flex-1">{children}</main>

      <footer className="grain relative mt-24 dark:border-t dark:border-white/10 overflow-hidden bg-night text-white/75 [&_a]:transition-colors [&_a:hover]:text-lime">
        <div className="wrap relative z-10 grid gap-10 pt-16 pb-10 text-sm md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="grid content-start gap-3">
            <p className="display text-3xl leading-tight font-extrabold text-white">Тренд бараа,<br /><span className="text-lime">таатай үнэ.</span></p>
            {store.description && <p className="max-w-sm opacity-70">{store.description}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {([['Facebook', store.facebookUrl], ['Instagram', store.instagramUrl], ['TikTok', store.tiktokUrl]] as const)
                .filter(([, u]) => u?.startsWith('https://'))
                .map(([n, u]) => <a key={n} href={u!} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/20 px-4 py-2 font-semibold text-white hover:border-lime">{n} ↗</a>)}
            </div>
          </div>
          <nav aria-label="Мэдээлэл" className="grid content-start gap-2">
            <h3 className="mb-1 text-xs font-bold tracking-[0.18em] text-white/40 uppercase">Мэдээлэл</h3>
            <Link href={`${b}/about`}>Бидний тухай</Link>
            <Link href={`${b}/faq`}>Түгээмэл асуулт</Link>
            <Link href={`${b}/returns`}>Буцаалтын нөхцөл</Link>
            <Link href={`${b}/privacy`}>Нууцлалын бодлого</Link>
            <Link href={`${b}/terms`}>Үйлчилгээний нөхцөл</Link>
          </nav>
          <div className="grid content-start gap-2">
            <h3 className="mb-1 text-xs font-bold tracking-[0.18em] text-white/40 uppercase">Холбоо барих</h3>
            {store.phone && <a href={`tel:${store.phone}`}>{store.phone}</a>}
            {store.email && <a href={`mailto:${store.email}`}>{store.email}</a>}
            {store.address && <p>{store.address}</p>}
            {store.workingHours && <p>Ажиллах цаг: {store.workingHours}</p>}
            <Link href={`${b}/contact`}>Холбоо барих хуудас</Link>
            <Link href={`${b}/track`} className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-lime px-4 py-2 font-bold text-night hover:!bg-white hover:!text-night">Захиалга шалгах →</Link>
          </div>
        </div>
        <p aria-hidden className="display pointer-events-none relative z-0 -mb-[0.18em] text-center text-[clamp(3rem,13vw,13rem)] leading-none font-extrabold tracking-tighter whitespace-nowrap text-white/[0.06] select-none">{store.name}</p>
        <div className="relative z-10 border-t border-white/10">
          <div className="wrap flex flex-wrap justify-between gap-2 py-5 text-xs text-white/45">
            <span>© {new Date().getFullYear()} {store.name}</span>
            <span>Trend E-Shop платформ</span>
          </div>
        </div>
      </footer>

      <nav aria-label="Үндсэн цэс" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface text-[11px] md:hidden">
        {([[b || '/', Home, 'Нүүр'], [`${b}/products`, LayoutGrid, 'Ангилал'], [`${b}/search`, Search, 'Хайлт'], [`${b}/cart`, ShoppingBag, 'Сагс'], [account, UserRound, user ? 'Бүртгэл' : 'Нэвтрэх']] as const).map(([href, Icon, label]) => (
          <Link key={label} href={href} className="grid min-h-14 place-items-center content-center gap-0.5"><Icon size={20} />{label}</Link>
        ))}
      </nav>
    </div>
  )
}
