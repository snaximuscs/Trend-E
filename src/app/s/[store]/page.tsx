import Link from 'next/link'
import { ArrowRight, PackageOpen, Zap } from 'lucide-react'
import { db } from '@/lib/db'
import { base, getStore } from '@/lib/web'
import { money } from '@/lib/format'
import { categoryIcon, StoreSidebar } from '@/components/store-nav'
import { currentPrice, saleEndsAtMs } from '@/modules/products/service'
import { cardInclude, ProductGrid, visible, type CardProduct } from '@/components/catalog'
import { Carousel, Countdown, RecentlyViewed, Tabs } from '@/components/shop-client'
import { HOME_SECTIONS, sectionsOf } from '@/modules/stores/sections'
import { mediaUrl } from '@/lib/media-url'

// one family: soft violet steps plus the lime accent
const TILES = ['#c9bbff', '#d4ff3a', '#ab97ff', '#ece6ff']

export default async function Home({ params }: { params: Promise<{ store: string }> }) {
  const slug = (await params).store
  const store = await getStore(slug)
  const b = base(slug)
  const now = new Date()
  const where = visible(store.id)
  const list = (extra: object, orderBy: object = { createdAt: 'desc' }) => db.product.findMany({ where: { AND: [where, extra] }, include: cardInclude, orderBy, take: 8 })
  // top-level categories, then their shelf products, run alongside the other queries
  const topCategories = db.category.findMany({ where: { storeId: store.id, parentId: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] })
  const shelfQuery: Promise<CardProduct[]> = topCategories.then((cs) => cs.length ? db.product.findMany({ where: { AND: [where, { categoryId: { in: cs.map((c) => c.id) } }] }, include: cardInclude, orderBy: { createdAt: 'desc' }, take: cs.length * 8 }) : [])
  // flash deal: sales that end within a week, soonest first
  const flashQuery: Promise<CardProduct[]> = list({ salePrice: { not: null }, saleEndsAt: { gte: new Date(now.getTime() - 86400_000), lte: new Date(now.getTime() + 7 * 86400_000) } }, { saleEndsAt: 'asc' })
  const [categories, banners, featured, fresh, best, sale, total, onSale, allCategories, covers] = await Promise.all([
    topCategories,
    db.banner.findMany({
      where: { storeId: store.id, active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: new Date(now.getTime() - 86400_000) } }] }] },
      orderBy: { sortOrder: 'asc' },
    }),
    list({ featured: true }),
    list({}),
    list({ soldCount: { gt: 0 } }, { soldCount: 'desc' }),
    list({ salePrice: { not: null }, OR: [{ saleEndsAt: null }, { saleEndsAt: { gte: new Date(now.getTime() - 86400_000) } }] }),
    db.product.count({ where }),
    db.product.count({ where: { AND: [where, { salePrice: { not: null } }] } }),
    // category rail pictures: best sellers first, from any depth of the tree
    db.category.findMany({ where: { storeId: store.id }, select: { id: true, parentId: true } }),
    db.product.findMany({ where: { AND: [where, { categoryId: { not: null } }, { images: { some: {} } }] }, select: { categoryId: true, images: { select: { mediaId: true }, orderBy: { sortOrder: 'asc' }, take: 1 } }, orderBy: [{ soldCount: 'desc' }, { createdAt: 'desc' }], take: 300 }),
  ])
  const hero = banners.filter((x) => x.placement === 'HERO')
  const [shelfPool, flashPool] = await Promise.all([shelfQuery, flashQuery])
  const flash = flashPool.map((p) => ({ p, end: saleEndsAtMs(p, now) })).filter((x): x is { p: CardProduct; end: number } => x.end !== null).slice(0, 4)
  const shelves = categories
    .map((c) => ({ category: c, products: shelfPool.filter((p) => p.categoryId === c.id).slice(0, 4) }))
    .filter((x) => x.products.length > 1) // a lone product looks like a gap

  const frame = 'glow grain relative flex h-64 items-center overflow-hidden rounded-[1.6rem] md:h-80'
  const slide = (title: string, subtitle: string | null, link: string, image: string | null, first: boolean) => (
    <Link key={title + link} href={link} className={`${frame} group`}>
      <div className="relative z-10 max-w-[58%] pl-6 md:pl-12">
        <span className="text-[0.65rem] font-bold tracking-[0.25em] text-lime uppercase">Онцлох</span>
        <h2 className="mt-2 line-clamp-3 bg-linear-to-br from-white from-45% to-lime bg-clip-text pb-1 !text-2xl leading-[1.05] font-extrabold text-transparent md:!text-5xl">{title}</h2>
        {subtitle && <p className="mt-3 opacity-80 md:text-lg">{subtitle}</p>}
        <span className="pill pill-lime mt-5">Дэлгэрэнгүй <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-1" /></span>
      </div>
      {image && <span className="float absolute right-4 grid aspect-square w-[36%] max-w-60 place-items-center overflow-hidden rounded-full bg-white p-3 shadow-[0_30px_60px_-20px_rgb(118_81_232/.8)] md:right-12 md:p-5"><img src={mediaUrl(image, true)} alt="" fetchPriority={first ? 'high' : 'auto'} decoding="async" className="size-full min-h-0 object-contain transition-transform duration-700 ease-[var(--ease)] group-hover:scale-110" /></span>}
    </Link>
  )
  // banners are full-bleed photos; without any, featured products fill the hero
  const slides = hero.length
    ? hero.map((x, i) => (
      <Link key={x.id} href={x.link?.startsWith('/') ? b + x.link : `${b}/products`} className={`${frame} justify-center text-center`}>
        {x.mediaId && <img src={mediaUrl(x.mediaId)} alt="" fetchPriority={i === 0 ? 'high' : 'auto'} decoding="async" className="absolute inset-0 size-full object-cover" />}
        <span className="relative mx-6 rounded-2xl bg-black/35 px-6 py-4"><b className="block text-2xl md:text-3xl">{x.title}</b>{x.subtitle && <span className="text-sm">{x.subtitle}</span>}</span>
      </Link>
    ))
    : (featured.length ? featured : fresh).slice(0, 3).map((p) => slide(p.name, money(currentPrice(p).price), `${b}/product/${p.slug}`, p.images[0]?.mediaId ?? null, p === (featured.length ? featured : fresh)[0]))

  const data: Record<string, [CardProduct[], string]> = {
    featured: [featured, `${b}/products`], best: [best, `${b}/best-sellers`], sale: [sale.filter((p) => currentPrice(p).price < p.price), `${b}/discounts`],
  }
  const sections = sectionsOf(store.homeSections)
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const more = (href: string) => <Link href={href} className="group flex items-center gap-1 text-sm font-bold text-primary">Бүгд <ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-1" /></Link>
  let n = 0
  const seen = new Set<string>()
  const fresh_ = (items: CardProduct[]) => {
    const novel = items.some((p) => !seen.has(p.id))
    items.forEach((p) => seen.add(p.id))
    return novel
  }
  const head = (title: string, href: string, cls = 'shelf') => (
    <div data-reveal className="mb-5 flex items-end justify-between gap-3">
      <div><span className="num">{String(++n).padStart(2, '0')}</span><h2 className={cls}>{title}</h2></div>{more(href)}
    </div>
  )
  // "updated" tells the truth: days since the newest product went up
  const age = fresh[0] ? Math.floor((now.getTime() - fresh[0].createdAt.getTime()) / 86400_000) : null
  const updated = age === null ? null : age < 1 ? 'Өнөөдөр' : age < 2 ? 'Өчигдөр' : `${age} хоногийн өмнө`
  const stats: [string, string][] = [['Бараа', total.toLocaleString('en-US')], ['Ангилал', String(categories.length)], ['Хямдралтай', String(onSale)]]
  const parent = new Map(allCategories.map((c) => [c.id, c.parentId]))
  const rootOf = (id: string) => { let c = id; for (let i = 0; i < 8 && parent.get(c); i++) c = parent.get(c)!; return c }
  const coverOf = new Map<string, string>()
  for (const p of covers) { const r = rootOf(p.categoryId!); if (!coverOf.has(r) && p.images[0]) coverOf.set(r, p.images[0].mediaId) }
  const cover = (id: string) => coverOf.get(id)
  const tabs = sections.map((key) => {
    const [products, href] = data[key] ?? [[], '']
    return { key, label: HOME_SECTIONS[key], href, products: products.slice(0, 4) }
  }).filter((t) => t.products.length)
  // the band repeats real category names twice so the loop is seamless
  const band = categories.slice(0, 10).map((c) => c.name)

  return (
    <div className="wrap shell">
      <StoreSidebar slug={slug} storeId={store.id} />
      <div className="min-w-0">
        {fresh.length > 0 && <Carousel slides={slides} />}
        {band.length > 2 && fresh.length > 0 && (
          <div aria-hidden className="mt-4 overflow-hidden rounded-xl bg-lime py-2.5 text-night">
            <div className="marquee">
              {[...band, ...band].map((name, i) => <span key={i} className="display px-5 text-sm font-bold whitespace-nowrap uppercase">{name} <span className="ml-5 text-primary">✦</span></span>)}
            </div>
          </div>
        )}
        {fresh.length > 0 && updated && (
          <dl className="rail -mx-1 mt-4 flex gap-3 overflow-x-auto px-1 md:mx-0 md:grid md:grid-cols-4 md:px-0">
            {stats.map(([k, v]) => (
              <div key={k} className="panel w-32 shrink-0 px-4 py-3 md:w-auto">
                <dt className="text-[0.65rem] font-bold tracking-[0.18em] text-muted uppercase">{k}</dt>
                <dd className="display mt-0.5 text-2xl font-extrabold tabular-nums">{v}</dd>
              </div>
            ))}
            <div className="panel shrink-0 px-4 py-3">
              <dt className="flex items-center gap-1.5 text-[0.65rem] font-bold tracking-[0.18em] text-muted uppercase"><span className="live" aria-hidden />Шинэчлэгдсэн</dt>
              <dd className="display mt-0.5 text-2xl font-extrabold">{updated}</dd>
            </div>
          </dl>
        )}
        {categories.length > 0 && (
          <nav aria-label="Ангиллууд" className="rail -mx-1 mt-6 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
            {/* pictured categories lead; the rest show their icon */}
            {[...categories].sort((x, y) => Number(!cover(x.id)) - Number(!cover(y.id))).map((c, i) => {
              const img = cover(c.id)
              const Icon = categoryIcon(c)
              return (
                <Link key={c.id} href={`${b}/category/${c.slug}`} className="group w-[5.5rem] shrink-0 snap-start text-center md:w-28">
                  <span className="grid aspect-square place-items-center overflow-hidden rounded-[1.3rem] p-3 text-night transition-[transform,box-shadow] duration-500 ease-[var(--ease)] group-hover:-translate-y-1.5 group-hover:shadow-[0_16px_30px_-16px_var(--primary)]" style={{ background: TILES[i % TILES.length] }}>
                    {img
                      ? <img src={mediaUrl(img, true)} alt="" loading="lazy" decoding="async" className="size-full object-contain mix-blend-multiply transition-transform duration-700 ease-[var(--ease)] group-hover:scale-110" />
                      : <Icon size={34} strokeWidth={1.6} className="transition-transform duration-500 ease-[var(--spring)] group-hover:scale-110 group-hover:-rotate-6" />}
                  </span>
                  <span className="mt-2 block truncate text-xs font-semibold transition-colors group-hover:text-primary">{c.name}</span>
                </Link>
              )
            })}
          </nav>
        )}
        {!fresh.length && (
          <div className="panel grain relative grid place-items-center overflow-hidden px-6 py-16 text-center">
            <span className="grid size-16 -rotate-6 place-items-center rounded-2xl bg-lime text-night shadow-[4px_4px_0_var(--primary)]"><PackageOpen size={30} /></span>
            <h2 className="mt-6 !text-2xl font-extrabold">Удахгүй шинэ бараа нэмэгдэнэ</h2>
            <p className="mt-2 max-w-md text-muted">Бид дэлгүүрээ бэлдэж байна. Асуух зүйл байвал бидэнтэй холбогдоорой.</p>
            <Link href={`${b}/contact`} className="pill mt-6">Холбоо барих <ArrowRight size={14} /></Link>
          </div>
        )}

        {flash.length > 0 && (
          <section className="glow-soft grain relative mt-8 overflow-hidden rounded-[1.6rem] p-5 md:p-7" aria-labelledby="flash">
            <div className="relative z-10 mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[0.65rem] font-bold tracking-[0.25em] text-lime uppercase"><Zap size={13} fill="currentColor" />Flash deal</span>
                <h2 id="flash" className="headline mt-1">Хямдрал дуусахад</h2>
              </div>
              <Countdown to={Math.min(...flash.map((x) => x.end))} className="display rounded-xl bg-lime px-4 py-2 text-xl font-extrabold text-night md:text-2xl" />
            </div>
            <div className="relative z-10 rounded-[1.2rem] bg-surface p-4 text-ink">
              <ProductGrid slug={slug} products={flash.map((x) => x.p)} />
            </div>
          </section>
        )}

        {sections.includes('new') && fresh.length > 0 && fresh_(fresh.slice(0, 4)) && (
          <section className="mt-10 border-b border-line pb-12">
            {head(HOME_SECTIONS.new, `${b}/new-arrivals`, 'headline')}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
              {fresh.slice(0, 4).map((p, i) => (
                <Link key={p.id} href={`${b}/product/${p.slug}`} data-reveal className="group relative flex min-w-0 flex-col items-center overflow-hidden rounded-[1.4rem] p-3 pb-4 text-center text-[#14121f] transition-[transform,box-shadow] duration-500 ease-[var(--ease)] hover:-translate-y-2 hover:-rotate-1 hover:shadow-[0_24px_40px_-18px_color-mix(in_srgb,var(--primary)_60%,transparent)]" style={{ background: TILES[i], ['--d' as string]: `${i * 90}ms` }}>
                  <span className="display absolute top-3 left-3.5 text-xs font-bold opacity-60">0{i + 1}</span>
                  <span className="block h-32 w-full md:h-36">
                    {p.images[0] && <img src={mediaUrl(p.images[0].mediaId, true)} alt="" loading="lazy" decoding="async" className="size-full object-contain mix-blend-multiply transition-transform duration-700 ease-[var(--ease)] group-hover:scale-115 group-hover:-rotate-3" />}
                  </span>
                  <b className="mt-2 w-full truncate text-sm">{categoryName.get(p.categoryId ?? '') ?? 'Шинэ'}</b>
                  <span className="w-full truncate text-xs opacity-80">{p.name}</span>
                  <b className="text-sm">{money(currentPrice(p).price)}</b>
                </Link>
              ))}
            </div>
          </section>
        )}

        {shelves.filter(({ products }) => fresh_(products)).map(({ category, products }) => (
          <section key={category.id} className="mt-12">
            {head(category.name, `${b}/category/${category.slug}`)}
            <ProductGrid slug={slug} products={products} />
          </section>
        ))}

        {tabs.length > 0 && <Tabs title="Танд зориулав" tabs={tabs.map(({ products, ...t }) => ({ ...t, panel: <ProductGrid slug={slug} products={products} /> }))} />}
        <RecentlyViewed slug={slug} base={b} />
      </div>
    </div>
  )
}
