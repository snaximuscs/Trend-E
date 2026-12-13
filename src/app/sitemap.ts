import type { MetadataRoute } from 'next'
import { db } from '@/lib/db'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const stores = await db.store.findMany({ where: { status: 'ACTIVE' }, take: 200 })
  const out: MetadataRoute.Sitemap = [{ url: `${env.appUrl}/saas` }]
  for (const s of stores) {
    const root = `${env.appUrl}${s.slug === env.defaultStore ? '' : `/store/${s.slug}`}`
    out.push({ url: root || env.appUrl }, { url: `${root}/products` })
    const [products, categories] = await Promise.all([
      db.product.findMany({ where: { storeId: s.id, status: 'ACTIVE' }, select: { slug: true, updatedAt: true }, take: 2000 }),
      db.category.findMany({ where: { storeId: s.id }, select: { slug: true } }),
    ])
    out.push(...categories.map((c) => ({ url: `${root}/category/${c.slug}` })))
    out.push(...products.map((p) => ({ url: `${root}/product/${p.slug}`, lastModified: p.updatedAt })))
  }
  return out.slice(0, 45_000)
}
