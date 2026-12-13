import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { db } from '@/lib/db'
import { base, getStore } from '@/lib/web'
import { money } from '@/lib/format'
import { StoreSidebar } from '@/components/store-nav'
import { currentPrice } from '@/modules/products/service'
import { cardInclude, ProductGrid, visible, type CardProduct } from '@/components/catalog'
import { Carousel, RecentlyViewed } from '@/components/shop-client'
import { HOME_SECTIONS, sectionsOf } from '@/modules/stores/sections'

const TILES = ['#c4c1fa', '#76d9c3', '#75a3f0', '#fa8282']

export default async function Home({ params }: { params: Promise<{ store: string }> }) {
  const slug = (await params).store
  const store = await getStore(slug)
  const b = base(slug)
  const now = new Date()
  const where = visible(store.id)
  const list = (extra: object, orderBy: object = { createdAt: 'desc' }) => db.product.findMany({ where: { AND: [where, extra] }, include: cardInclude, orderBy, take: 8 })
  const [categories, banners, featured, fresh, best, sale] = await Promise.all([
    db.category.findMany({ where: { storeId: store.id, parentId: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    db.banner.findMany({
      where: { storeId: store.id, active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: new Date(now.getTime() - 86400_000) } }] }] },
      orderBy: { sortOrder: 'asc' },
    }),
    list({ featured: true }),
    list({}),
    list({ soldCount: { gt: 0 } }, { soldCount: 'desc' }),
    list({ salePrice: { not: null }, OR: [{ saleEndsAt: null }, { saleEndsAt: { gte: new Date(now.getTime() - 86400_000) } }] }),
  ])
  const hero = banners.filter((x) => x.placement === 'HERO')
  const shelves = (await Promise.all(categories.map(async (c) => ({ category: c, products: (await list({ categoryId: c.id })).slice(0, 4) })))).filter((x) => x.products.length > 1) // a lone product looks like a gap

  const frame = 'panel relative flex h-60 items-center overflow-hidden md:h-72'
  const slide = (title: string, subtitle: string | null, link: string, image: string | null) => (
    <Link key={title + link} href={link} className={`${frame} text-white`} style={{ background: 'linear-gradient(120deg,#1c1a2e,#3a2f73 60%,#7651e8)' }}>
      <div className="relative z-10 max-w-[55%] pl-6 md:pl-12">
        <h2 className="line-clamp-3 !text-2xl md:!text-4xl">{title}</h2>
        {subtitle && <p className="mt-2 opacity-85 md:text-lg">{subtitle}</p>}
        <span className="mt-4 inline-block border-b-2 border-current pb-0.5 text-sm font-semibold">Дэлгэрэнгүй</span>
      </div>
      {image && <span className="absolute right-4 grid aspect-square w-[36%] max-w-56 place-items-center overflow-hidden rounded-full bg-white p-3 md:right-10 md:p-4"><img src={`/media/${image}`} alt="" className="size-full min-h-0 object-contain" /></span>}
    </Link>
  )
  // banners are full-bleed photos; without any, featured products fill the hero
  const slides = hero.length
    ? hero.map((x) => (
      <Link key={x.id} href={x.link?.startsWith('/') ? b + x.link : `${b}/products`} className={`${frame} justify-center bg-[#23213a] text-center text-white`}>
        {x.mediaId && <img src={`/media/${x.mediaId}`} alt="" className="absolute inset-0 size-full object-cover" />}
        <span className="relative mx-6 rounded-2xl bg-black/35 px-6 py-4"><b className="block text-2xl md:text-3xl">{x.title}</b>{x.subtitle && <span className="text-sm">{x.subtitle}</span>}</span>
      </Link>
    ))
    : (featured.length ? featured : fresh).slice(0, 3).map((p) => slide(p.name, money(currentPrice(p).price), `${b}/product/${p.slug}`, p.images[0]?.mediaId ?? null))

  const data: Record<string, [CardProduct[], string]> = {
    featured: [featured, `${b}/products`], best: [best, `${b}/best-sellers`], sale: [sale.filter((p) => currentPrice(p).price < p.price), `${b}/discounts`],
  }
  const sections = sectionsOf(store.homeSections)
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const more = (href: string) => <Link href={href} className="flex items-center gap-1 text-sm font-semibold text-primary">Бүгд <ArrowRight size={15} /></Link>

  return (
    <div className="wrap shell">
      <StoreSidebar slug={slug} storeId={store.id} />
      <div className="min-w-0">
        <Carousel slides={slides} />
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">{categories.map((c) => <Link key={c.id} className="chip" href={`${b}/category/${c.slug}`}>{c.name}</Link>)}</div>
        {!fresh.length && <div className="empty">Удахгүй шинэ бараа нэмэгдэнэ.</div>}

        {sections.includes('new') && fresh.length > 0 && (
          <section className="mt-8 border-b border-line pb-10">
            <div className="mb-4 flex items-center justify-between gap-3"><h2 className="headline">{HOME_SECTIONS.new}</h2>{more(`${b}/new-arrivals`)}</div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
              {fresh.slice(0, 4).map((p, i) => (
                <Link key={p.id} href={`${b}/product/${p.slug}`} className="rise group flex min-w-0 flex-col items-center rounded-2xl p-3 pb-4 text-center text-[#191927] shadow-md transition-transform duration-200 hover:-translate-y-1" style={{ background: TILES[i], animationDelay: `${i * 90}ms` }}>
                  <span className="block h-32 w-full md:h-36">
                    {p.images[0] && <img src={`/media/${p.images[0].mediaId}?thumb=1`} alt="" className="size-full object-contain mix-blend-multiply transition-transform duration-300 group-hover:scale-110" />}
                  </span>
                  <b className="mt-2 w-full truncate text-sm">{categoryName.get(p.categoryId ?? '') ?? 'Шинэ'}</b>
                  <span className="w-full truncate text-xs opacity-80">{p.name}</span>
                  <b className="text-sm">{money(currentPrice(p).price)}</b>
                </Link>
              ))}
            </div>
          </section>
        )}

        {shelves.map(({ category, products }) => (
          <section key={category.id} className="mt-8">
            <div className="mb-4 flex items-center justify-between gap-3"><h2 className="shelf">{category.name}</h2>{more(`${b}/category/${category.slug}`)}</div>
            <ProductGrid slug={slug} products={products} />
          </section>
        ))}

        {sections.map((key) => {
          const [products, href] = data[key] ?? [[], '']
          if (!products.length) return null
          return (
            <section key={key} className="mt-10">
              <div className="mb-4 flex items-center justify-between gap-3"><h2 className="shelf">{HOME_SECTIONS[key]}</h2>{more(href)}</div>
              <ProductGrid slug={slug} products={products.slice(0, 4)} />
            </section>
          )
        })}
        <RecentlyViewed slug={slug} base={b} />
      </div>
    </div>
  )
}
