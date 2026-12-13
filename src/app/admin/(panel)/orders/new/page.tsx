import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { money } from '@/lib/format'
import { randomToken } from '@/lib/crypto'
import { fulfillmentMethod, orderSource, paymentMethod } from '@/locales/mn'
import { currentPrice, variantLabel } from '@/modules/products/service'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { manualOrder } from '../../actions'

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const ctx = await requireAdmin('orders.create')
  const from = (await searchParams).from
  const [variants, source] = await Promise.all([
    db.productVariant.findMany({ where: { storeId: ctx.storeId, active: true, product: { status: 'ACTIVE' } }, include: { product: true, inventory: true }, orderBy: { product: { name: 'asc' } }, take: 1000 }),
    from ? db.order.findFirst({ where: { id: from, storeId: ctx.storeId }, include: { items: true } }) : null,
  ])
  const options = variants.map((v) => ({ id: v.id, label: `${v.product.name} ${variantLabel(v)} — ${money(currentPrice(v.product, v.price).price)} (үлд. ${v.inventory.reduce((a, i) => a + i.quantity, 0)})` }))
  const input = (name: string, label: string, def?: string | null, required = false) => (
    <label key={name} className="label">{label}<input className="input" name={name} defaultValue={def ?? ''} required={required} /></label>
  )
  return (
    <>
      <PageHead title={source ? `${source.number} захиалгыг хуулах` : 'Захиалга үүсгэх'} />
      <ActionForm action={manualOrder.bind(null, ctx.storeId)} className="grid max-w-4xl gap-4">
        <input type="hidden" name="key" value={randomToken(24)} />
        <div className="card grid gap-2">
          <h2>Бараа</h2>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="grid grid-cols-[1fr_90px] gap-2">
              <select className="input" name={`v${i}`} aria-label={`${i + 1}-р бараа`} defaultValue={source?.items[i]?.variantId ?? ''}><option value="">—</option>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
              <input className="input" type="number" min={0} name={`q${i}`} aria-label="Тоо" placeholder="Тоо" defaultValue={source?.items[i]?.quantity ?? ''} />
            </div>
          ))}
        </div>
        <div className="card grid gap-3 sm:grid-cols-2">
          {input('lastName', 'Овог', source?.lastName)}
          {input('firstName', 'Нэр', source?.firstName, true)}
          {input('phone', 'Утас', source?.phone, true)}
          {input('email', 'И-мэйл', source?.email)}
          <label className="label">Эх сурвалж<select className="input" name="source" defaultValue="FACEBOOK">{Object.entries(orderSource).filter(([k]) => k !== 'WEBSITE').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="label">Хүлээн авах хэлбэр<select className="input" name="fulfillmentMethod" defaultValue={source?.fulfillmentMethod ?? 'PICKUP'}>{Object.entries(fulfillmentMethod).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="label">Төлбөрийн хэлбэр<select className="input" name="paymentMethod" defaultValue={source?.paymentMethod ?? 'CASH'}>{Object.entries(paymentMethod).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {input('city', 'Хот / Аймаг', source?.city)}
          {input('district', 'Дүүрэг / Сум', source?.district)}
          {input('khoroo', 'Хороо / Баг', source?.khoroo)}
          {input('street', 'Байр / Гудамж', source?.street)}
          {input('door', 'Тоот', source?.door)}
          <label className="label sm:col-span-2">Тайлбар<textarea className="input" name="customerNote" defaultValue={source?.customerNote ?? ''} /></label>
        </div>
        <div><Submit>Үүсгэх</Submit></div>
      </ActionForm>
    </>
  )
}
