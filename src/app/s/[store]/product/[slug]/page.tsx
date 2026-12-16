import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Heart, Share2, Truck } from 'lucide-react'
import { db } from '@/lib/db'
import { base, currentUser, getStore } from '@/lib/web'
import { env } from '@/lib/env'
import { date } from '@/lib/format'
import { currentPrice, saleEndsAtMs } from '@/modules/products/service'
import { cardInclude, ProductGrid, visible } from '@/components/catalog'
import { DeliveryEstimate, ProductBuy } from '@/components/product-client'
import { StoreSidebar } from '@/components/store-nav'
import { RecentlyViewed } from '@/components/shop-client'
import { ActionForm, Submit } from '@/components/forms'
import { addToCart, toggleWishlist, writeReview } from '../../actions'
import { mediaUrl } from '@/lib/media-url'

type P = { params: Promise<{ store: string; slug: string }> }

async function load(params: P['params']) {
  const { store: s, slug } = await params
  const store = await getStore(s)
  const product = await db.product.findFirst({
    where: { storeId: store.id, slug, status: 'ACTIVE' },
    include: { images: { orderBy: { sortOrder: 'asc' } }, variants: { where: { active: true }, include: { inventory: true }, orderBy: { sku: 'asc' } } },
  })
  if (!product?.variants.length) notFound()
  return { s, store, product }
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { s, product } = await load(params)
  const url = `${base(s)}/product/${product.slug}`
  const description = product.seoDesc || product.summary || product.description?.slice(0, 160) || product.name
  return {
    title: product.seoTitle || product.name,
    description,
    alternates: { canonical: url },
    openGraph: { title: product.name, description, url, images: product.images[0] ? [mediaUrl(product.images[0].mediaId)] : [] },
  }
}

export default async function ProductPage({ params }: P) {
  const { s, store, product: p } = await load(params)
  const b = base(s)
  const user = await currentUser()
  const [reviews, related, category, liked, zones, pickups, address] = await Promise.all([
    db.review.findMany({ where: { storeId: store.id, productId: p.id, approved: true }, orderBy: { createdAt: 'desc' }, take: 30 }),
    db.product.findMany({ where: { AND: [visible(store.id), { categoryId: p.categoryId, id: { not: p.id } }] }, include: cardInclude, take: 4 }),
    p.categoryId ? db.category.findFirst({ where: { id: p.categoryId, storeId: store.id } }) : null,
    user ? db.wishlistItem.findUnique({ where: { userId_productId: { userId: user.id, productId: p.id } } }) : null,
    db.deliveryZone.findMany({ where: { storeId: store.id, active: true }, orderBy: [{ method: 'asc' }, { city: 'asc' }, { district: 'asc' }], select: { method: true, city: true, district: true, fee: true, eta: true } }),
    db.pickupLocation.findMany({ where: { storeId: store.id, active: true }, select: { name: true, address: true, hours: true } }),
    // a signed-in shopper sees their own district first
    user ? db.customerAddress.findFirst({ where: { storeId: store.id, customer: { userId: user.id } }, select: { city: true, district: true } }) : null,
  ])
  const variants = p.variants.map((v) => ({
    id: v.id, sku: v.sku, color: v.color, size: v.size, option: v.option, imageId: v.imageId,
    ...currentPrice(p, v.price),
    stock: store.allowNegativeStock ? 99 : v.inventory.reduce((a, i) => a + Math.max(0, i.quantity), 0),
  }))
  const rating = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : null
  const url = `${env.appUrl}${b}/product/${p.slug}`
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: variants[0].sku, description: p.summary ?? undefined,
    image: p.images.map((i) => env.appUrl + mediaUrl(i.mediaId)),
    offers: { '@type': 'Offer', priceCurrency: 'MNT', price: variants[0].price, url, availability: variants.some((v) => v.stock > 0) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    ...(rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating.toFixed(1), reviewCount: reviews.length } } : {}),
  }
  const specs = (p.specs ?? '').split('\n').map((l) => l.split(/:(.*)/s)).filter((x) => x[0]?.trim())

  return (
    <div className="wrap shell">
      <StoreSidebar slug={s} storeId={store.id} active={category?.slug} />
      <div className="min-w-0">
      {/* "<" is escaped so product text cannot close the script tag */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <nav aria-label="Замчлал" className="mb-4 text-sm text-muted">
        <Link href={b || '/'}>Нүүр</Link>{category && <> / <Link href={`${b}/category/${category.slug}`}>{category.name}</Link></>} / {p.name}
      </nav>
      <ProductBuy name={p.name} images={p.images.map((i) => i.mediaId)} variants={variants} action={addToCart.bind(null, s)} saleEnds={saleEndsAtMs(p)} />

      <div className="mt-4 flex flex-wrap gap-2">
        <ActionForm action={toggleWishlist.bind(null, s, p.id)}>
          <Submit className="btn"><Heart size={16} fill={liked ? 'currentColor' : 'none'} />{liked ? 'Хадгалсан' : 'Хадгалах'}</Submit>
        </ActionForm>
        <a className="btn" target="_blank" rel="noopener noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}><Share2 size={16} />Facebook-д хуваалцах</a>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {(p.description || p.summary) && <section className="card"><h2 className="mb-2">Тайлбар</h2><p className="text-sm whitespace-pre-line">{p.description || p.summary}</p></section>}
        {specs.length > 0 && (
          <section className="card"><h2 className="mb-2">Үзүүлэлт</h2>
            <dl className="text-sm">{specs.map(([k, v], i) => <div key={i} className="flex justify-between gap-3 border-b border-line py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
          </section>
        )}
        <section className="card text-sm"><h2 className="mb-3 flex items-center gap-2"><Truck size={18} className="text-primary" />Хүргэлт ба буцаалт</h2>
          {zones.length || pickups.length
            ? <DeliveryEstimate zones={zones} pickups={pickups} freeFrom={store.freeShippingFrom} price={variants[0].price} initial={address} />
            : <p>Хүргэлтийн нөхцөл захиалгын үед харагдана.</p>}
          {store.returnsText && <p className="mt-2 line-clamp-4 whitespace-pre-line">{store.returnsText}</p>}
          <Link className="mt-2 inline-block text-primary" href={`${b}/returns`}>Буцаалтын нөхцөл</Link>
        </section>
      </div>

      <section className="card mt-4">
        <h2>Сэтгэгдэл {rating && <span className="text-sm text-muted">· {rating.toFixed(1)} / 5 ({reviews.length})</span>}</h2>
        {reviews.map((r) => <div key={r.id} className="border-b border-line py-3 text-sm"><b>{r.name}</b> · {r.rating}/5 <span className="text-muted">{date(r.createdAt)}</span><p>{r.text}</p></div>)}
        {!reviews.length && <p className="py-2 text-sm text-muted">Сэтгэгдэл хараахан алга.</p>}
        {user ? (
          <ActionForm action={writeReview.bind(null, s, p.id)} reset className="mt-3 grid max-w-lg gap-2">
            <label className="label">Үнэлгээ<select className="input" name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
            <label className="label">Сэтгэгдэл<textarea className="input" name="text" required minLength={3} maxLength={1000} /></label>
            <Submit>Илгээх</Submit>
          </ActionForm>
        ) : <Link className="btn mt-3" href={`/login?next=${encodeURIComponent(`${b}/product/${p.slug}`)}`}>Нэвтэрч сэтгэгдэл бичих</Link>}
      </section>

      {related.length > 0 && <section className="mt-10"><h2 className="mb-4">Төстэй бараа</h2><ProductGrid slug={s} products={related} /></section>}
      <RecentlyViewed slug={s} base={b} current={{ name: p.name, slug: p.slug, price: variants[0].price, image: p.images[0]?.mediaId ?? null }} />
      </div>
    </div>
  )
}
