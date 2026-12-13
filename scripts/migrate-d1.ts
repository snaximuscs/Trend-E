// One-way import of the old Cloudflare D1 `records` table. Dry run unless --apply.
//   npx wrangler d1 execute <db> --remote --json --command "select * from records" > d1.json
//   npm run migrate:d1 -- d1.json <old-shop-slug> [--apply]
import { readFileSync } from 'node:fs'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { randomToken } from '@/lib/crypto'
import { phoneMn, slugify } from '@/lib/format'
import { saveProduct } from '@/modules/products/service'

type Rec = { id: string; shop: string; kind: string; data: string }
const OLD_CATEGORIES = ['Бүх бараа', 'Гар утас', 'Зөөврийн компьютер', 'Таблет', 'Ухаалаг цаг', 'Чихэвч', 'Камер', 'Чанга яригч', 'Тоглоом']
const STATUS: Record<string, [string, string]> = {
  'Шинэ': ['PENDING', 'PENDING'], 'Бэлтгэж байна': ['PROCESSING', 'PENDING'], 'Бэлэн': ['READY', 'PENDING'],
  'Хүргэлтэд гарсан': ['READY', 'OUT_FOR_DELIVERY'], 'Хүлээлгэн өгсөн': ['COMPLETED', 'DELIVERED'], 'Цуцалсан': ['CANCELLED', 'PENDING'],
}

async function main() {
  const [file, shop] = process.argv.slice(2)
  const apply = process.argv.includes('--apply')
  if (!file || !shop) throw new Error('Хэрэглээ: npm run migrate:d1 -- <файл.json> <хуучин shop> [--apply]')
  const raw = JSON.parse(readFileSync(file, 'utf8'))
  const rows: Rec[] = (Array.isArray(raw) && raw[0]?.results ? raw.flatMap((r: { results: Rec[] }) => r.results) : raw).filter((r: Rec) => r.shop === shop)
  const store = await db.store.findUniqueOrThrow({ where: { slug: env.defaultStore } })
  const actor = { name: 'migrate:d1' }
  const count = { products: 0, orders: 0, skipped: 0 }
  const emails: string[] = []

  for (const r of rows) {
    const d = JSON.parse(r.data)
    if (r.kind === 'owner' || r.kind === 'admin') emails.push(d.email)
    else if (r.kind === 'product') {
      const sku = `D1-${d.id}`
      if (await db.productVariant.findUnique({ where: { storeId_sku: { storeId: store.id, sku } } })) { count.skipped++; continue }
      count.products++
      if (!apply) continue
      const name = OLD_CATEGORIES[d.cat] && d.cat > 0 ? OLD_CATEGORIES[d.cat] : null
      const category = name
        ? await db.category.upsert({ where: { storeId_slug: { storeId: store.id, slug: slugify(name) } }, create: { storeId: store.id, name, slug: slugify(name) }, update: {} })
        : null
      await saveProduct(store.id, actor, { name: String(d.name), price: Number(d.price), categoryId: category?.id, status: d.hidden ? 'DRAFT' : 'ACTIVE' }, undefined, { sku, stock: 0 })
    } else if (r.kind === 'order') {
      const key = `d1:${d.id}`
      if (await db.order.findUnique({ where: { storeId_idempotencyKey: { storeId: store.id, idempotencyKey: key } } })) { count.skipped++; continue }
      count.orders++
      if (!apply) continue
      const phone = phoneMn(String(d.phone ?? '')) || String(d.phone ?? '') || '00000000'
      const customer = await db.customer.upsert({ where: { storeId_phone: { storeId: store.id, phone } }, create: { storeId: store.id, phone, firstName: String(d.name || 'Харилцагч') }, update: {} })
      const pickup = d.mode === 'Өөрөө авах'
      const [status, mapped] = STATUS[d.status] ?? STATUS['Шинэ']
      let fulfillment = mapped
      if (pickup && status === 'COMPLETED') fulfillment = 'PICKED_UP'
      const total = Math.round(Number(d.total) || 0)
      const paid = d.paid ? total : 0
      const createdAt = d.date && !Number.isNaN(Date.parse(d.date)) ? new Date(d.date) : new Date()
      await db.order.create({
        data: {
          storeId: store.id, number: `D1-${String(count.orders).padStart(6, '0')}`, trackingToken: randomToken(18), idempotencyKey: key, customerId: customer.id,
          source: 'MANUAL', status, fulfillmentStatus: fulfillment, fulfillmentMethod: pickup ? 'PICKUP' : 'DELIVERY', paymentMethod: 'CASH',
          paymentStatus: paid && paid >= total ? 'PAID' : 'UNPAID', firstName: customer.firstName, phone, address: d.address || null,
          subtotal: total, total, paid, createdAt, stockState: 'RELEASED', // historical orders never move stock
          items: { create: (d.items ?? []).map((i: { name: string; q: number; price: number }) => ({ storeId: store.id, productId: 'legacy', variantId: 'legacy', warehouseId: 'legacy', name: i.name, sku: 'D1', unitPrice: Math.round(i.price), quantity: Math.round(i.q) })) },
          history: { create: { storeId: store.id, actor: 'migrate:d1', field: 'created', newValue: 'Хуучин системээс шилжүүлэв' } },
          ...(paid ? { payments: { create: { storeId: store.id, type: 'PAYMENT', method: 'CASH', amount: paid, status: 'CONFIRMED', note: 'Хуучин системээс' } } } : {}),
        },
      })
    }
  }
  console.log(`${apply ? 'Шилжүүлсэн' : 'ТУРШИЛТ (бичээгүй)'}: бараа ${count.products}, захиалга ${count.orders}, давхардсан ${count.skipped}`)
  if (emails.length) console.log(`Хуучин админ и-мэйлүүд (нууц үггүй тул гараар урина): ${emails.join(', ')}`)
}

main().catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => db.$disconnect())
