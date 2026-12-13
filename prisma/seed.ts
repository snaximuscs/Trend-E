// DEVELOPMENT ONLY: sample catalog for local previews. Refuses to run in production.
import { readFileSync } from 'node:fs'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { slugify } from '@/lib/format'
import { saveImage } from '@/modules/media/service'
import { saveProduct } from '@/modules/products/service'

const CATEGORIES = ['Гар утас', 'Зөөврийн компьютер', 'Таблет', 'Ухаалаг цаг', 'Чихэвч', 'Камер', 'Чанга яригч', 'Тоглоом']
const PRODUCTS: [string, number, number][] = [ // name, price, category index
  ['AirPods Max', 1890000, 4], ['iPhone 15 Pro', 3590000, 0], ['MacBook Air M3', 4290000, 1], ['Apple Watch S9', 1290000, 3], ['AirPods Pro 2', 790000, 4],
  ['iPad Air', 2190000, 2], ['Fujifilm X-T5', 5890000, 5], ['Flip 6', 490000, 6], ['DualSense', 269000, 7],
  // second items so category shelves show in previews; they reuse the sample photos
  ['iPhone 15', 2790000, 0], ['iPhone 14', 2190000, 0], ['Apple Watch SE', 890000, 3], ['Apple Watch Ultra', 2690000, 3],
]

const IMAGE: Record<string, number> = { 'iPhone 15': 1, 'iPhone 14': 1, 'Apple Watch SE': 3, 'Apple Watch Ultra': 3 }

async function main() {
  if (env.prod) throw new Error('Production орчинд жишээ өгөгдөл оруулахгүй.')
  const store = await db.store.findUniqueOrThrow({ where: { slug: env.defaultStore } })
  const actor = { name: 'seed' }
  for (const [i, [name, price, cat]] of PRODUCTS.entries()) {
    if (await db.product.findFirst({ where: { storeId: store.id, name } })) continue
    const slug = slugify(CATEGORIES[cat])
    const category = await db.category.upsert({ where: { storeId_slug: { storeId: store.id, slug } }, create: { storeId: store.id, name: CATEGORIES[cat], slug, sortOrder: 20 + cat }, update: {} })
    const p = await saveProduct(store.id, actor, { name, price, salePrice: i % 4 === 1 ? Math.round(price * 0.9) : undefined, categoryId: category.id, featured: i < 4, summary: 'Жишээ бараа', status: 'ACTIVE' }, undefined, { stock: 12 })
    const media = await saveImage(store.id, readFileSync(`public/${IMAGE[name] ?? i}.webp`))
    await db.productImage.create({ data: { storeId: store.id, productId: p.id, mediaId: media.id, sortOrder: 0 } })
  }
  console.log('Жишээ бараа бэлэн.')
}

main().catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => db.$disconnect())
