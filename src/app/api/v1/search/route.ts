import type { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { rateLimit } from '@/lib/rate-limit'
import { currentPrice } from '@/modules/products/service'
import { fuzzyCategories, fuzzyProductIds } from '@/modules/search/service'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim().slice(0, 60) ?? ''
  try {
    await rateLimit(`search:${req.headers.get('x-real-ip') ?? 'local'}`, 120, 60)
  } catch (e) {
    if (e instanceof AppError) return Response.json({ items: [] }, { status: 429 })
    throw e
  }
  const store = await db.store.findUnique({ where: { slug: req.nextUrl.searchParams.get('store') ?? '' } })
  if (!store || store.status !== 'ACTIVE' || q.length < 2) return Response.json({ items: [] })
  const exact = await db.product.findMany({
    where: { storeId: store.id, status: 'ACTIVE', OR: [{ name: { contains: q } }, { tags: { contains: q } }, { variants: { some: { sku: q } } }] },
    include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } }, take: 6,
  })
  // fill up with forgiving matches: Latin typing, Ү/У, one-letter typos
  const more = exact.length < 6 ? (await fuzzyProductIds(store.id, q, 12)).filter((id) => !exact.some((p) => p.id === id)).slice(0, 6 - exact.length) : []
  const extra = more.length ? await db.product.findMany({ where: { id: { in: more }, storeId: store.id }, include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } }) : []
  const products = [...exact, ...more.map((id) => extra.find((p) => p.id === id)).filter((p) => !!p)]
  return Response.json({
    // image is the media id; the client builds the address
    items: products.map((p) => ({ name: p.name, slug: p.slug, price: currentPrice(p).price, image: p.images[0]?.mediaId ?? null })),
    categories: await fuzzyCategories(store.id, q),
  })
}
