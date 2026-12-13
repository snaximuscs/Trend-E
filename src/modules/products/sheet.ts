// Excel / CSV import and export of the catalog, one row per variant.
import ExcelJS from 'exceljs'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { slugify } from '@/lib/format'
import type { Actor } from '@/modules/audit'
import { adjustStock } from '@/modules/inventory/service'
import { saveProduct, type ProductInput } from './service'

export const PRODUCT_COLUMNS = ['sku', 'name', 'category', 'price', 'salePrice', 'cost', 'stock', 'color', 'size', 'status', 'summary'] as const

export async function productRows(storeId: string) {
  const [variants, cats] = await Promise.all([
    db.productVariant.findMany({ where: { storeId }, include: { product: true, inventory: true }, orderBy: { product: { name: 'asc' } } }),
    db.category.findMany({ where: { storeId } }),
  ])
  return variants.map((v) => ({
    sku: v.sku, name: v.product.name, category: cats.find((c) => c.id === v.product.categoryId)?.name ?? '',
    price: v.price ?? v.product.price, salePrice: v.product.salePrice ?? '', cost: v.cost ?? '',
    stock: v.inventory.reduce((a, i) => a + i.quantity, 0), color: v.color ?? '', size: v.size ?? '',
    status: v.product.status, summary: v.product.summary ?? '',
  }))
}

/** Cells starting with = + - @ are formulas to spreadsheet programs; prefix them so they stay text. */
export const safeCell = (v: unknown) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v)

export async function toSheet(rows: Record<string, unknown>[], format: 'xlsx' | 'csv') {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('data')
  ws.columns = Object.keys(rows[0] ?? { 'Мэдээлэл алга': '' }).map((key) => ({ header: key, key, width: 18 }))
  for (const r of rows) ws.addRow(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safeCell(v)])))
  if (format === 'xlsx') return Buffer.from(await wb.xlsx.writeBuffer())
  // BOM so Excel reads Cyrillic as UTF-8
  return Buffer.concat([Buffer.from('﻿'), Buffer.from(await wb.csv.writeBuffer())])
}

export function parseCsv(text: string) {
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false; else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { rows.at(-1)!.push(cell); cell = '' }
    else if (c === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]) }
    else if (c !== '\r') cell += c
  }
  rows.at(-1)!.push(cell)
  return rows.filter((r) => r.some((x) => x.trim()))
}

/** New SKUs create products; existing SKUs update price and stock. Each row reports its own error. */
export async function importProducts(storeId: string, actor: Actor, file: File) {
  if (file.size > 3 * 1024 * 1024) throw new AppError('Файл 3MB-аас бага байна.')
  let table: string[][]
  if (file.name.toLowerCase().endsWith('.csv')) table = parseCsv((await file.text()).replace(/^﻿/, ''))
  else {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await file.arrayBuffer()).catch(() => { throw new AppError('Excel файл уншигдсангүй.') })
    table = []
    wb.worksheets[0]?.eachRow((row) => table.push((row.values as unknown[]).slice(1).map((v) => (v == null ? '' : String(v)))))
  }
  const head = table.shift()?.map((h) => h.trim()) ?? []
  if (!head.includes('name') || !head.includes('price')) throw new AppError('Эхний мөрөнд дор хаяж name, price багана байна.')
  if (table.length > 1000) throw new AppError('Нэг удаад 1000 мөр хүртэл.')
  let created = 0, updated = 0
  const errors: string[] = []
  for (const [i, cells] of table.entries()) {
    const r = Object.fromEntries(head.map((h, j) => [h, (cells[j] ?? '').trim()]))
    try {
      const existing = r.sku ? await db.productVariant.findUnique({ where: { storeId_sku: { storeId, sku: r.sku } }, include: { inventory: true } }) : null
      const price = Number(r.price)
      if (!Number.isInteger(price) || price <= 0) throw new AppError('үнэ буруу')
      if (existing) {
        await db.product.update({ where: { id: existing.productId }, data: { price } })
        const stock = existing.inventory.reduce((a, x) => a + x.quantity, 0)
        if (r.stock !== undefined && r.stock !== '' && Number(r.stock) !== stock) {
          await adjustStock(storeId, actor.userId ?? null, { variantId: existing.id, change: Number(r.stock) - stock, reason: 'Импорт' })
        }
        updated++
      } else {
        let category = r.category ? await db.category.findFirst({ where: { storeId, name: r.category } }) : null
        if (r.category && !category) category = await db.category.create({ data: { storeId, name: r.category, slug: slugify(r.category) || `c-${Date.now()}` } })
        await saveProduct(storeId, actor, {
          name: r.name, price, salePrice: r.salePrice || undefined, categoryId: category?.id, summary: r.summary,
          status: (['ACTIVE', 'DRAFT', 'ARCHIVED'].includes(r.status) ? r.status : 'ACTIVE') as ProductInput['status'],
        }, undefined, { sku: r.sku, stock: Number(r.stock) || 0, cost: r.cost ? Number(r.cost) : undefined })
        created++
      }
    } catch (e) {
      errors.push(`${i + 2}-р мөр: ${(e as { issues?: { message: string }[] }).issues?.[0]?.message ?? (e as Error).message}`)
    }
  }
  return { created, updated, errors }
}
