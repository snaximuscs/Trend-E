import { db } from '@/lib/db'
import { rank } from './fuzzy'

type Entry = { id: string; name: string; tags: string | null; category: string | null; brand: string | null }
type Index = { at: number; entries: Entry[]; categories: { name: string; slug: string }[] }

// a small per-process copy of each store's searchable text; a minute of staleness is fine for suggestions
const TTL = 60_000
const cache = new Map<string, Index>()

async function indexOf(storeId: string): Promise<Index> {
  const hit = cache.get(storeId)
  if (hit && Date.now() - hit.at < TTL) return hit
  const [products, categories, brands] = await Promise.all([
    db.product.findMany({ where: { storeId, status: 'ACTIVE', variants: { some: { active: true } } }, select: { id: true, name: true, tags: true, categoryId: true, brandId: true }, take: 5000 }),
    db.category.findMany({ where: { storeId }, select: { id: true, name: true, slug: true } }),
    db.brand.findMany({ where: { storeId }, select: { id: true, name: true } }),
  ])
  const cat = new Map(categories.map((c) => [c.id, c.name]))
  const brand = new Map(brands.map((b) => [b.id, b.name]))
  const index: Index = {
    at: Date.now(),
    entries: products.map((p) => ({ id: p.id, name: p.name, tags: p.tags, category: p.categoryId ? cat.get(p.categoryId) ?? null : null, brand: p.brandId ? brand.get(p.brandId) ?? null : null })),
    categories: categories.map(({ name, slug }) => ({ name, slug })),
  }
  cache.set(storeId, index)
  return index
}

/** Product ids that loosely match the query (Latin typing, Ү/У, one-letter typos), best first. */
export async function fuzzyProductIds(storeId: string, q: string, limit = 48) {
  const { entries } = await indexOf(storeId)
  return rank(q, entries, (e) => [e.name, e.tags, e.brand, e.category], limit).map((x) => x.item.id)
}

/** Categories whose name loosely matches the query. */
export async function fuzzyCategories(storeId: string, q: string, limit = 3) {
  const { categories } = await indexOf(storeId)
  return rank(q, categories, (c) => [c.name], limit).map((x) => x.item)
}

/** The product name that best matches a query with no exact hits, to offer "did you mean". */
export async function suggestion(storeId: string, q: string) {
  const { entries } = await indexOf(storeId)
  return rank(q, entries, (e) => [e.name], 1)[0]?.item.name ?? null
}
