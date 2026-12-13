import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { db } from '@/lib/db'
import { base, getStore } from '@/lib/web'
import { money } from '@/lib/format'
import { currentPrice } from '@/modules/products/service'
import { cardInclude, ProductGrid, visible, type CardProduct } from '@/components/catalog'
import { Carousel, RecentlyViewed } from '@/components/shop-client'
import { HOME_SECTIONS, sectionsOf } from '@/modules/stores/sections'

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
  const slide = (title: string, subtitle: string | null, link: string, image: string | null) => (
    <Link key={title + link} href={link} className="relative flex h-60 items-center overflow-hidden rounded-3xl px-6 text-[#191927] md:h-80 md:px-10" style={{ background: 'linear-gradient(115deg,#eeeaff,#d7cbff 60%,#c2aeff)' }}>
      <div className="relative z-10 max-w-[55%]">
        <h2 className="line-clamp-3 !text-2xl md:!text-4xl">{title}</h2>
        {subtitle && <p className="mt-2 md:text-lg">{subtitle}</p>}
        <span className="btn btn-primary mt-5">Дэлгэрэнгүй <ArrowRight size={16} /></span>
      </div>
      {image && <img src={`/media/${image}`} alt="" className="absolute right-4 h-[88%] max-w-[45%] object-contain mix-blend-multiply md:right-12" />}
    </Link>
  )
  // without configured banners the newest featured products fill the hero
  const slides = hero.length
    ? hero.map((x) => slide(x.title, x.subtitle, x.link?.startsWith('/') ? b + x.link : `${b}/products`, x.mediaId))
    : (featured.length ? featured : fresh).slice(0, 3).map((p) => slide(p.name, money(currentPrice(p).price), `${b}/product/${p.slug}`, p.images[0]?.mediaId ?? null))

  const data: Record<string, [CardProduct[], string]> = {
    featured: [featured, `${b}/products`], new: [fresh, `${b}/new-arrivals`], best: [best, `${b}/best-sellers`], sale: [sale.filter((p) => currentPrice(p).price < p.price), `${b}/discounts`],
  }

  return (
    <div className="wrap grid gap-6 py-5 lg:grid-cols-[220px_1fr]">
      <aside className="hidden h-fit rounded-2xl border border-line bg-surface p-2 lg:block">
        {categories.map((c) => <Link key={c.id} href={`${b}/category/${c.slug}`} className="block rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-tint">{c.name}</Link>)}
        {banners.filter((x) => x.placement === 'SIDEBAR').map((x) => (
          <Link key={x.id} href={x.link?.startsWith('/') ? b + x.link : `${b}/products`} className="mt-2 block rounded-xl bg-tint p-3 text-sm">
            {x.mediaId && <img src={`/media/${x.mediaId}?thumb=1`} alt="" className="mb-2 w-full rounded-lg" />}<b>{x.title}</b>{x.subtitle && <p>{x.subtitle}</p>}
          </Link>
        ))}
      </aside>
      <div className="min-w-0">
        <Carousel slides={slides} />
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">{categories.map((c) => <Link key={c.id} className="chip" href={`${b}/category/${c.slug}`}>{c.name}</Link>)}</div>
        {!fresh.length && <div className="empty">Удахгүй шинэ бараа нэмэгдэнэ.</div>}
        {sectionsOf(store.homeSections).map((key) => {
          const [products, href] = data[key]
          if (!products.length) return null
          return (
            <section key={key} className="mt-9">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2>{HOME_SECTIONS[key]}</h2>
                <Link href={href} className="flex items-center gap-1 text-sm font-semibold text-primary">Бүгд <ArrowRight size={15} /></Link>
              </div>
              <ProductGrid slug={slug} products={products} />
            </section>
          )
        })}
        <RecentlyViewed slug={slug} base={b} />
      </div>
    </div>
  )
}
