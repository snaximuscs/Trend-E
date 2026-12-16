import Link from 'next/link'
import type { Prisma } from '@prisma/client'
import { Heart, ShoppingCart } from 'lucide-react'
import { db } from '@/lib/db'
import { base, currentUser } from '@/lib/web'
import { money } from '@/lib/format'
import { currentPrice } from '@/modules/products/service'
import { addToCart, toggleWishlist } from '@/app/s/[store]/actions'
import { ActionForm, Submit } from './forms'
import { StoreSidebar } from './store-nav'
import { Empty, Pager, pageOf } from './ui'
import { mediaUrl } from '@/lib/media-url'
import { fuzzyProductIds } from '@/modules/search/service'

export const cardInclude = {
  images: { orderBy: { sortOrder: 'asc' }, take: 1 },
  variants: { where: { active: true }, include: { inventory: true } },
} satisfies Prisma.ProductInclude
export type CardProduct = Prisma.ProductGetPayload<{ include: typeof cardInclude }>

export const visible = (storeId: string): Prisma.ProductWhereInput => ({ storeId, status: 'ACTIVE', variants: { some: { active: true } } })

export async function ProductGrid({ slug, products }: { slug: string; products: CardProduct[] }) {
  const user = await currentUser()
  const liked = new Set(user ? (await db.wishlistItem.findMany({ where: { userId: user.id, productId: { in: products.map((p) => p.id) } } })).map((w) => w.productId) : [])
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p, i) => {
        const { price, original } = currentPrice(p)
        const stock = p.variants.reduce((a, v) => a + v.inventory.reduce((s, x) => s + Math.max(0, x.quantity), 0), 0)
        const only = p.variants.length === 1 && !p.variants[0].color && !p.variants[0].size && !p.variants[0].option
        const href = `${base(slug)}/product/${p.slug}`
        return (
          <article key={p.id} data-reveal style={{ ['--d' as string]: `${(i % 4) * 70}ms` }} className="group relative flex min-w-0 flex-col items-center text-center">
            <Link href={href} className="flex w-full flex-1 flex-col items-center">
              {/* white stage keeps product photos with white backgrounds clean in every theme */}
              <span className="relative grid aspect-square w-full max-w-44 place-items-center overflow-hidden rounded-[1.4rem] bg-white p-3 text-[#191927] shadow-[0_1px_0_rgb(20_18_31/.04)] transition-[transform,box-shadow] duration-500 ease-[var(--ease)] group-hover:-translate-y-1.5 group-hover:shadow-[0_22px_40px_-18px_color-mix(in_srgb,var(--primary)_55%,transparent)]">
                {p.images[0] ? <img src={mediaUrl(p.images[0].mediaId, true)} alt={p.name} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain transition-transform duration-700 ease-[var(--ease)] group-hover:scale-110" /> : <span className="text-sm opacity-60">Зураг байхгүй</span>}
                {price < original && <span className="absolute top-2 left-2 rounded-full bg-[#c22f34] px-2 py-0.5 text-xs font-bold text-white">-{Math.round((1 - price / original) * 100)}%</span>}
              </span>
              <span className="mt-3 line-clamp-2 min-h-10 max-w-44 text-sm break-words text-muted">{p.name}</span>
              <b className="mt-1">{money(price)}</b>
              <s className="h-4 text-xs text-muted">{price < original ? money(original) : ''}</s>
            </Link>
            <div className="mt-2 flex items-center justify-center gap-2">
              {stock <= 0 ? <span className="text-xs font-semibold text-bad">Дууссан</span>
                : only ? (
                  <ActionForm action={addToCart.bind(null, slug)} event="open-cart" quiet>
                    <input type="hidden" name="variantId" value={p.variants[0].id} /><input type="hidden" name="quantity" value="1" />
                    <Submit className="pill" label={`${p.name} сагсанд нэмэх`}><ShoppingCart size={12} />Авах</Submit>
                  </ActionForm>
                ) : <Link href={href} className="pill">Сонгох</Link>}
              <ActionForm action={toggleWishlist.bind(null, slug, p.id)}>
                <Submit className="grid size-9 cursor-pointer place-items-center rounded-full text-primary dark:text-lime transition-transform duration-300 ease-[var(--spring)] hover:scale-125 active:scale-90" label="Хадгалах"><Heart size={17} fill={liked.has(p.id) ? 'currentColor' : 'none'} /></Submit>
              </ActionForm>
            </div>
          </article>
        )
      })}
    </div>
  )
}

export type Search = Partial<Record<'q' | 'category' | 'brand' | 'min' | 'max' | 'color' | 'size' | 'stock' | 'sale' | 'sort' | 'page', string>>
const SORTS: Record<string, [string, Prisma.ProductOrderByWithRelationInput]> = {
  new: ['Шинэ', { createdAt: 'desc' }], popular: ['Эрэлттэй', { soldCount: 'desc' }],
  cheap: ['Үнэ өсөхөөр', { price: 'asc' }], expensive: ['Үнэ буурахаар', { price: 'desc' }],
}
const SIZE = 24

/** Listing with server-side filtering and pagination. `fixed` pins a filter for category/brand pages. */
export async function Catalog({ slug, storeId, title, path, search, fixed = {} }: {
  slug: string; storeId: string; title: string; path: string; search: Search; fixed?: Search
}) {
  const s = { ...search, ...fixed }
  const [categories, brands, options] = await Promise.all([
    db.category.findMany({ where: { storeId }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    db.brand.findMany({ where: { storeId }, orderBy: { name: 'asc' } }),
    db.productVariant.findMany({ where: { storeId, active: true }, select: { color: true, size: true }, distinct: ['color', 'size'], take: 200 }),
  ])
  const cat = categories.find((c) => c.slug === s.category)
  const catIds = cat ? [cat.id, ...categories.filter((c) => c.parentId === cat.id).map((c) => c.id)] : null
  const brand = brands.find((b) => b.slug === s.brand)
  const num = (v?: string) => (v && /^\d{1,9}$/.test(v) ? Number(v) : undefined)
  const q = s.q?.trim().slice(0, 80)
  const now = new Date()
  const variant: Prisma.ProductVariantWhereInput = {
    active: true,
    ...(s.color ? { color: s.color } : {}), ...(s.size ? { size: s.size } : {}),
    ...(s.stock ? { inventory: { some: { quantity: { gt: 0 } } } } : {}),
  }
  const and: Prisma.ProductWhereInput[] = [visible(storeId), { variants: { some: variant } }]
  const textMatch: Prisma.ProductWhereInput = q ? { OR: [{ name: { contains: q } }, { tags: { contains: q } }, { summary: { contains: q } }] } : {}
  if (q) and.push(textMatch)
  if (s.category) and.push({ categoryId: { in: catIds ?? [] } })
  if (s.brand) and.push({ brandId: brand?.id ?? '-' })
  if (num(s.min) !== undefined) and.push({ price: { gte: num(s.min) } })
  if (num(s.max) !== undefined) and.push({ price: { lte: num(s.max) } })
  if (s.sale) {
    and.push({ salePrice: { not: null } },
      { OR: [{ saleStartsAt: null }, { saleStartsAt: { lte: now } }] },
      { OR: [{ saleEndsAt: null }, { saleEndsAt: { gte: new Date(now.getTime() - 86400_000) } }] })
  }
  const page = pageOf(s.page)
  // nothing matched the exact text: fall back to forgiving matches (Latin typing, Ү/У, typos)
  let loose = false
  if (q && !(await db.product.count({ where: { AND: and } }))) {
    const ids = await fuzzyProductIds(storeId, q)
    if (ids.length) { and[and.indexOf(textMatch)] = { id: { in: ids } }; loose = true }
  }
  const where = { AND: and }
  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, include: cardInclude, orderBy: (SORTS[s.sort ?? ''] ?? SORTS.new)[1], skip: (page - 1) * SIZE, take: SIZE }),
  ])
  const uniq = (k: 'color' | 'size') => [...new Set(options.map((o) => o[k]).filter(Boolean))] as string[]
  const action = `${base(slug)}${path}`
  const select = (name: keyof Search, label: string, list: [string, string][]) => !fixed[name] && list.length > 0 && (
    <label className="label">{label}
      <select className="input" name={name} defaultValue={s[name] ?? ''}><option value="">Бүгд</option>{list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  )

  return (
    <div className="wrap shell">
      <StoreSidebar slug={slug} storeId={storeId} active={cat?.slug} />
      <div className="min-w-0">
        <h1 className="shelf">{cat?.name ?? brand?.name ?? title}</h1>
        {loose && <p className="mt-1 text-sm text-muted">&ldquo;{q}&rdquo; гэсэн яг тохирох бараа олдсонгүй. Ойролцоо илэрцүүд:</p>}
        <details className="panel mt-3 p-4">
          <summary className="cursor-pointer font-semibold">Шүүлтүүр</summary>
          <form action={action} className="mt-3 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {!fixed.q && <label className="label">Хайх<input className="input" name="q" defaultValue={s.q} /></label>}
            {select('category', 'Ангилал', categories.map((c) => [c.slug, c.name]))}
            {select('brand', 'Брэнд', brands.map((b) => [b.slug, b.name]))}
            <div className="grid grid-cols-2 gap-2">
              <label className="label">Доод үнэ<input className="input" name="min" inputMode="numeric" defaultValue={s.min} /></label>
              <label className="label">Дээд үнэ<input className="input" name="max" inputMode="numeric" defaultValue={s.max} /></label>
            </div>
            {select('color', 'Өнгө', uniq('color').map((v) => [v, v]))}
            {select('size', 'Хэмжээ', uniq('size').map((v) => [v, v]))}
            {select('sort', 'Эрэмбэлэх', Object.entries(SORTS).map(([k, v]) => [k, v[0]]))}
            <label className="check"><input type="checkbox" name="stock" value="1" defaultChecked={!!s.stock} />Зөвхөн бэлэн</label>
            {!fixed.sale && <label className="check"><input type="checkbox" name="sale" value="1" defaultChecked={!!s.sale} />Хямдралтай</label>}
            <button className="btn btn-primary">Шүүх</button>
            <Link className="btn" href={action}>Цэвэрлэх</Link>
          </form>
        </details>
        <div className="mt-6">
          {products.length ? <ProductGrid slug={slug} products={products} /> : <Empty>Тохирох бараа олдсонгүй.</Empty>}
          <Pager page={page} total={total} size={SIZE} path={action} params={search} />
        </div>
      </div>
    </div>
  )
}
