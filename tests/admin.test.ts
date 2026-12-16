import { beforeAll, describe, expect, it } from 'vitest'
import { db } from '@/lib/db'
import { createUser } from '@/modules/auth/service'
import { createStore, ensurePlatform } from '@/modules/stores/service'
import { activatePlan } from '@/modules/subscriptions/service'
import { removeResource, RESOURCES, saveResource } from '@/modules/resources'
import { importProducts, parseCsv, productRows, safeCell, toSheet } from '@/modules/products/sheet'
import { orderWhere } from '@/modules/orders/filter'
import { endSupport, setSuperAdmin, setUserSuspended, startSupport } from '@/modules/platform/service'

const form = (o: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(o)) fd.set(k, v)
  return fd
}
const actor = { name: 'test' }
let A: string, B: string, admin: string

beforeAll(async () => {
  await ensurePlatform()
  A = (await createStore(actor, { name: 'Admin A', slug: 'admin-a', planKey: 'INTERNAL' })).id
  B = (await createStore(actor, { name: 'Admin B', slug: 'admin-b', planKey: 'INTERNAL' })).id
  admin = (await createUser({ email: 'root@example.test', name: 'Root', password: 'correct-horse-battery', isSuperAdmin: true })).id
})

describe('store-owned lists', () => {
  it('creates a record and refuses edits and deletes from another store', async () => {
    await saveResource(RESOURCES.brands, A, actor, form({ name: 'Sony' }))
    const brand = await db.brand.findFirstOrThrow({ where: { storeId: A } })
    await expect(saveResource(RESOURCES.brands, B, actor, form({ name: 'Hijack' }), brand.id)).rejects.toThrow()
    await expect(removeResource(RESOURCES.brands, B, actor, brand.id)).rejects.toThrow()
    expect((await db.brand.findUniqueOrThrow({ where: { id: brand.id } })).name).toBe('Sony')
  })
  it('rejects references into another store', async () => {
    await saveResource(RESOURCES.categories, A, actor, form({ name: 'Эцэг' }))
    const parent = await db.category.findFirstOrThrow({ where: { storeId: A, name: 'Эцэг' } })
    await expect(saveResource(RESOURCES.categories, B, actor, form({ name: 'Хүүхэд', parentId: parent.id }))).rejects.toThrow()
  })
  it('validates coupons and banner links', async () => {
    await expect(saveResource(RESOURCES.coupons, A, actor, form({ code: 'x', type: 'PERCENT', value: '150' }))).rejects.toThrow('Хувь')
    await expect(saveResource(RESOURCES.banners, A, actor, form({ title: 't', placement: 'HERO', link: '//evil.example' }))).rejects.toThrow('Холбоос')
    await expect(saveResource(RESOURCES.banners, A, actor, form({ title: 't', placement: 'HERO', link: 'javascript:alert(1)' }))).rejects.toThrow('Холбоос')
    await saveResource(RESOURCES.coupons, A, actor, form({ code: 'sale 10', type: 'PERCENT', value: '10', active: 'on' }))
    expect(await db.coupon.findFirst({ where: { storeId: A, code: 'SALE10' } })).toBeTruthy()
  })
})

describe('import and export', () => {
  it('parses quoted CSV', () => {
    expect(parseCsv('a,b\r\n"x,1","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x,1', 'say "hi"']])
  })
  it('neutralises spreadsheet formulas', async () => {
    expect(safeCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")')
    expect(safeCell(-5)).toBe(-5)
    expect((await toSheet([{ name: '+cmd' }], 'csv')).toString()).toContain("'+cmd")
  })
  it('creates new SKUs, updates existing ones and reports bad rows', async () => {
    const csv = 'sku,name,price,stock,category\nIMP-1,Импорт бараа,5000,3,Шинэ ангилал\nIMP-2,Буруу,abc,1,'
    const first = await importProducts(A, actor, new File([csv], 'p.csv'))
    expect(first).toMatchObject({ created: 1, updated: 0 })
    expect(first.errors).toHaveLength(1)
    const second = await importProducts(A, actor, new File(['sku,name,price,stock\nIMP-1,Импорт бараа,6000,10'], 'p.csv'))
    expect(second).toMatchObject({ created: 0, updated: 1 })
    expect((await productRows(A)).find((r) => r.sku === 'IMP-1')).toMatchObject({ price: 6000, stock: 10, category: 'Шинэ ангилал' })
    expect(await productRows(B)).toHaveLength(0)
  })
  it('reads back the workbook it writes', async () => {
    const xlsx = await toSheet([{ sku: 'IMP-3', name: 'Excel бараа', price: 700 }], 'xlsx')
    const r = await importProducts(B, actor, new File([new Uint8Array(xlsx)], 'p.xlsx'))
    expect(r).toMatchObject({ created: 1, errors: [] })
  })
})

describe('order filters', () => {
  it('always scopes by the server-provided store', () => {
    const where = orderWhere(A, { q: 'x', storeId: B } as Parameters<typeof orderWhere>[1])
    expect(JSON.stringify(where)).toContain(A)
    expect(JSON.stringify(where)).not.toContain(B)
  })
})

describe('platform administration', () => {
  it('keeps at least one super administrator and no self-suspension', async () => {
    // other test files also create super admins; make this one the last, whatever order the files ran in
    await db.user.updateMany({ where: { isSuperAdmin: true, id: { not: admin } }, data: { isSuperAdmin: false } })
    await expect(setSuperAdmin(actor, admin, false)).rejects.toThrow('Сүүлчийн')
    await expect(setUserSuspended({ name: 'Root', userId: admin }, admin, true)).rejects.toThrow()
  })
  it('records explicit support access and removes it again', async () => {
    const me = { name: 'Root', userId: admin }
    await expect(startSupport(me, A, '')).rejects.toThrow()
    await startSupport(me, A, 'захиалга шалгах')
    expect(await db.storeMember.count({ where: { storeId: A, userId: admin } })).toBe(1)
    expect(await db.auditLog.count({ where: { storeId: A, action: 'support.start' } })).toBe(1)
    await endSupport(me, A)
    expect(await db.storeMember.count({ where: { storeId: A, userId: admin } })).toBe(0)
  })
  it('activating a paid plan extends the term and invoices once', async () => {
    await activatePlan(actor, B, 'STARTER', 'MONTHLY')
    const sub = await db.subscription.findUniqueOrThrow({ where: { storeId: B } })
    expect(sub.endsAt!.getTime()).toBeGreaterThan(Date.now() + 27 * 86400_000)
    expect(await db.billingInvoice.count({ where: { storeId: B } })).toBe(1)
  })
})
