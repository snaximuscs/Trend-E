import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { dateTime } from '@/lib/format'
import { variantLabel } from '@/modules/products/service'
import { ActionForm, Submit } from '@/components/forms'
import { Empty, PageHead, Pager, pageOf } from '@/components/ui'
import { adjustAction, transferAction } from './actions'

const SIZE = 50

export default async function Inventory({ searchParams }: { searchParams: Promise<{ variant?: string; low?: string; page?: string }> }) {
  const ctx = await requireAdmin('inventory.view')
  const s = await searchParams
  const storeId = ctx.storeId
  const page = pageOf(s.page)
  const where = { storeId, ...(s.variant ? { variantId: s.variant } : {}) }
  const [rows, total, warehouses, variants, moves] = await Promise.all([
    db.inventory.findMany({ where, include: { variant: { include: { product: true } } }, orderBy: { quantity: 'asc' }, skip: s.low ? 0 : (page - 1) * SIZE, take: s.low ? 1000 : SIZE }),
    db.inventory.count({ where }),
    db.warehouse.findMany({ where: { storeId }, orderBy: { isDefault: 'desc' } }),
    db.productVariant.findMany({ where: { storeId }, include: { product: true }, orderBy: { product: { name: 'asc' } }, take: 1000 }),
    db.inventoryMovement.findMany({ where, orderBy: { createdAt: 'desc' }, take: 60 }),
  ])
  const users = await db.user.findMany({ where: { id: { in: moves.flatMap((m) => (m.userId ? [m.userId] : [])) } }, select: { id: true, name: true } })
  const shown = s.low ? rows.filter((r) => r.quantity <= r.lowThreshold) : rows
  const name = (id: string) => { const v = variants.find((x) => x.id === id); return v ? `${v.product.name} ${variantLabel(v)} (${v.sku})` : id }
  const house = (id: string) => warehouses.find((w) => w.id === id)?.name ?? '—'
  const vSelect = <label className="label">Бараа<select className="input" name="variantId" defaultValue={s.variant ?? ''} required><option value="">—</option>{variants.map((v) => <option key={v.id} value={v.id}>{name(v.id)}</option>)}</select></label>
  const wSelect = (n: string, label: string) => <label className="label">{label}<select className="input" name={n}>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>

  return (
    <>
      <PageHead title="Агуулах">
        <Link className={`chip ${s.low ? 'chip-on' : ''}`} href={s.low ? '/admin/inventory' : '/admin/inventory?low=1'}>Дуусаж буй</Link>
        <Link className="btn" href="/admin/purchase-orders">Орлого (татан авалт)</Link>
      </PageHead>
      <div className="grid gap-4 xl:grid-cols-2">
        {ctx.can('inventory.adjust') && (
          <ActionForm action={adjustAction.bind(null, storeId)} reset className="card grid gap-2 sm:grid-cols-2">
            <h2 className="sm:col-span-2">Орлого / зарлага / залруулга</h2>
            {vSelect}{wSelect('warehouseId', 'Агуулах')}
            <label className="label">Өөрчлөлт (+ орлого, − зарлага)<input className="input" type="number" name="change" required /></label>
            <label className="label">Дуусах босго<input className="input" type="number" name="low" min={0} /></label>
            <label className="label sm:col-span-2">Шалтгаан<input className="input" name="reason" required /></label>
            <div><Submit>Бүртгэх</Submit></div>
          </ActionForm>
        )}
        {ctx.can('inventory.manage') && warehouses.length > 1 && (
          <ActionForm action={transferAction.bind(null, storeId)} reset className="card grid h-fit gap-2 sm:grid-cols-2">
            <h2 className="sm:col-span-2">Агуулах хооронд шилжүүлэх</h2>
            {vSelect}
            <label className="label">Тоо<input className="input" type="number" name="quantity" min={1} required /></label>
            {wSelect('fromId', 'Хаанаас')}{wSelect('toId', 'Хаашаа')}
            <div><Submit>Шилжүүлэх</Submit></div>
          </ActionForm>
        )}
      </div>
      <div className="card scroll mt-4 !p-2">
        {!shown.length ? <Empty>Бичлэг алга.</Empty> : (
          <table className="table"><thead><tr><th>Бараа</th><th>Агуулах</th><th>Боломжтой</th><th>Нөөцөлсөн</th><th>Босго</th></tr></thead>
            <tbody>{shown.map((r) => <tr key={r.id}><td><Link className="text-primary" href={`/admin/products/${r.variant.productId}`}>{r.variant.product.name} {variantLabel(r.variant)}</Link></td><td>{house(r.warehouseId)}</td><td className={r.quantity <= r.lowThreshold ? 'font-bold text-bad' : ''}>{r.quantity}</td><td>{r.reserved}</td><td>{r.lowThreshold}</td></tr>)}</tbody></table>
        )}
      </div>
      {!s.low && <Pager page={page} total={total} size={SIZE} path="/admin/inventory" params={s} />}
      <div className="card scroll mt-4">
        <h2 className="mb-2">Хөдөлгөөний түүх</h2>
        <table className="table"><thead><tr><th>Огноо</th><th>Бараа</th><th>Агуулах</th><th>Өмнө</th><th>Өөрчлөлт</th><th>Дараа</th><th>Шалтгаан</th><th>Ажилтан</th></tr></thead>
          <tbody>{moves.map((m) => <tr key={m.id}><td className="whitespace-nowrap">{dateTime(m.createdAt)}</td><td>{name(m.variantId)}</td><td>{house(m.warehouseId)}</td><td>{m.before}</td><td>{m.change > 0 ? `+${m.change}` : m.change}</td><td>{m.after}</td><td>{m.orderId ? <Link className="text-primary" href={`/admin/orders/${m.orderId}`}>{m.reason}</Link> : m.reason}</td><td>{users.find((u) => u.id === m.userId)?.name ?? '—'}</td></tr>)}</tbody></table>
      </div>
    </>
  )
}
