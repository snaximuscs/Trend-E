import Link from 'next/link'
import { Baby, Camera, ChevronRight, Footprints, Home, Plug, Shirt, ShoppingBag, Sparkles, Gamepad2, Headphones, LayoutGrid, Laptop, Smartphone, Speaker, Tablet, Tag, Watch } from 'lucide-react'
import { db } from '@/lib/db'
import { base } from '@/lib/web'
import { money } from '@/lib/format'
import { currentPrice } from '@/modules/products/service'

// icon guessed from the category slug or name; anything unknown gets a tag
const ICONS: [RegExp, typeof Tag][] = [
  [/utas|phone|утас/i, Smartphone], [/kompyuter|laptop|book|компьютер/i, Laptop], [/tablet|pad|таблет/i, Tablet],
  [/tsag|watch|цаг/i, Watch], [/chihevch|chikhevch|pod|чихэвч/i, Headphones], [/kamer|camera|камер/i, Camera],
  [/yaric|speaker|яригч/i, Speaker], [/toglo|game|тоглоом/i, Gamepad2],
  [/huvtsas|хувцас/i, Shirt], [/gutal|гутал/i, Footprints], [/tsunh|цүнх/i, ShoppingBag], [/tsahilgaan|цахилгаан/i, Plug],
  [/goo-say|гоо сайхан/i, Sparkles], [/ger-ahui|гэр ахуй/i, Home], [/huuhd|хүүхд/i, Baby],
]

/** Left column of the storefront: category card and the tall promo underneath. */
export async function StoreSidebar({ slug, storeId, active }: { slug: string; storeId: string; active?: string }) {
  const b = base(slug)
  const now = new Date()
  const [categories, banner] = await Promise.all([
    db.category.findMany({ where: { storeId, parentId: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    db.banner.findFirst({
      where: { storeId, active: true, placement: 'SIDEBAR', AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: new Date(now.getTime() - 86400_000) } }] }] },
      orderBy: { sortOrder: 'asc' },
    }),
  ])
  // without a configured banner the promo shows a real featured product
  const product = banner ? null : await db.product.findFirst({
    where: { storeId, status: 'ACTIVE', featured: true, variants: { some: { active: true } } },
    include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } }, orderBy: { createdAt: 'asc' },
  })
  const price = product && currentPrice(product)

  return (
    <aside className="hidden content-start gap-6 lg:grid">
      <nav aria-label="Ангилал" className="panel py-3">
        {categories.map((c) => {
          const Icon = ICONS.find(([re]) => re.test(`${c.slug} ${c.name}`))?.[1] ?? Tag
          return (
            <Link key={c.id} href={`${b}/category/${c.slug}`} aria-current={active === c.slug ? 'page' : undefined} className="side-link">
              <Icon size={19} strokeWidth={1.7} /><span className="min-w-0 flex-1 truncate">{c.name}</span><ChevronRight size={14} className="opacity-40" />
            </Link>
          )
        })}
        <Link href={`${b}/products`} className="side-link"><LayoutGrid size={19} strokeWidth={1.7} /><span className="flex-1">Бүх бараа</span><ChevronRight size={14} className="opacity-40" /></Link>
      </nav>

      {banner && (
        <Link href={banner.link?.startsWith('/') ? b + banner.link : `${b}/products`} className="relative flex min-h-[420px] flex-col justify-end overflow-hidden rounded-2xl bg-[#23213a] p-5 text-center text-white">
          {banner.mediaId && <img src={`/media/${banner.mediaId}`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
          <span className="relative rounded-xl bg-black/45 p-3"><b className="block text-lg">{banner.title}</b>{banner.subtitle && <span className="text-sm">{banner.subtitle}</span>}</span>
        </Link>
      )}
      {product && price && (
        <Link href={`${b}/product/${product.slug}`} className="group flex min-h-[420px] flex-col items-center overflow-hidden rounded-2xl p-5 text-center text-white" style={{ background: 'linear-gradient(180deg,#2b2850,#4b3b9a 70%,#7651e8)' }}>
          <span className="text-xs font-semibold tracking-[0.25em] uppercase opacity-80">Онцлох санал</span>
          {product.images[0] && <span className="my-auto grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-white p-4"><img src={`/media/${product.images[0].mediaId}?thumb=1`} alt="" loading="lazy" className="max-h-full object-contain transition-transform duration-300 group-hover:scale-105" /></span>}
          <span className="font-semibold">{product.name}</span>
          {price.price < price.original && <s className="text-sm opacity-70">{money(price.original)}</s>}
          <b className="text-2xl">{money(price.price)}</b>
        </Link>
      )}
    </aside>
  )
}
