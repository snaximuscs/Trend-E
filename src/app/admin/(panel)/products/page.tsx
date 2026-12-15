import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { money } from '@/lib/format'
import { ActionForm, Submit } from '@/components/forms'
import { Empty, PageHead, Pager, pageOf } from '@/components/ui'
import { bulkProducts, importAction } from './actions'
import { mediaUrl } from '@/lib/media-url'

const SIZE = 30
const STATUS: Record<string, string> = { ACTIVE: 'Нийтэлсэн', DRAFT: 'Ноорог', ARCHIVED: 'Архив' }

export default async function Products({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const ctx = await requireAdmin('products.view')
  const s = await searchParams
  const page = pageOf(s.page)
  const where = {
    storeId: ctx.storeId,
    status: s.status ? s.status : { not: 'ARCHIVED' },
    ...(s.q ? { OR: [{ name: { contains: s.q } }, { variants: { some: { OR: [{ sku: { contains: s.q } }, { barcode: s.q }] } } }] } : {}),
  }
  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, include: { variants: { include: { inventory: true } }, images: { orderBy: { sortOrder: 'asc' }, take: 1 } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * SIZE, take: SIZE }),
  ])
  return (
    <>
      <PageHead title="Бараа бүтээгдэхүүн">
        {ctx.can('products.create') && <Link className="btn btn-primary" href="/admin/products/new">Бараа нэмэх</Link>}
        {ctx.can('products.export') && <><a className="btn" href="/api/v1/admin/export/products?format=xlsx">Excel</a><a className="btn" href="/api/v1/admin/export/products?format=csv">CSV</a></>}
      </PageHead>
      <form className="mb-3 flex flex-wrap gap-2">
        <input className="input !w-64" name="q" defaultValue={s.q} placeholder="Нэр, SKU, баркод" aria-label="Хайх" />
        <select className="input !w-40" name="status" defaultValue={s.status ?? ''} aria-label="Төлөв"><option value="">Архиваас бусад</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn">Хайх</button>
      </form>
      {ctx.can('products.import') && (
        <details className="card mb-3 !p-3"><summary className="cursor-pointer text-sm font-semibold">Excel / CSV-ээс импортлох</summary>
          <ActionForm action={importAction.bind(null, ctx.storeId)} reset className="mt-2 flex flex-wrap items-center gap-2">
            <input className="input !w-72" type="file" name="file" accept=".csv,.xlsx" required aria-label="Файл" />
            <Submit className="btn">Импортлох</Submit>
            <p className="w-full text-xs text-muted">Багана: sku, name, category, price, salePrice, cost, stock, color, size, status, summary. Байгаа SKU-ийн үнэ, үлдэгдэл шинэчлэгдэнэ.</p>
          </ActionForm>
        </details>
      )}
      {!products.length ? <div className="card"><Empty>Бараа олдсонгүй.</Empty></div> : (
        <ActionForm action={bulkProducts.bind(null, ctx.storeId)} confirm="Сонгосон бараанд хэрэгжүүлэх үү?">
          <div className="card scroll !p-2">
            <table className="table">
              <thead><tr><th><span className="sr-only">Сонгох</span></th><th>Бараа</th><th>SKU</th><th>Үнэ</th><th>Үлдэгдэл</th><th>Төлөв</th></tr></thead>
              <tbody>{products.map((p) => {
                const stock = p.variants.reduce((a, v) => a + v.inventory.reduce((x, i) => x + i.quantity, 0), 0)
                return (
                  <tr key={p.id}>
                    <td><input type="checkbox" name="ids" value={p.id} aria-label={p.name} /></td>
                    <td><Link href={`/admin/products/${p.id}`} className="flex items-center gap-2 font-semibold text-primary">
                      {p.images[0] ? <img src={mediaUrl(p.images[0].mediaId, true)} alt="" className="size-10 rounded-lg bg-tint object-contain" /> : <span className="size-10 rounded-lg bg-tint" />}{p.name}</Link></td>
                    <td>{p.variants[0]?.sku}{p.variants.length > 1 && ` +${p.variants.length - 1}`}</td>
                    <td className="whitespace-nowrap">{p.salePrice ? <><s className="text-muted">{money(p.price)}</s> {money(p.salePrice)}</> : money(p.price)}</td>
                    <td className={stock <= 0 ? 'text-bad' : ''}>{stock}</td>
                    <td><span className="badge">{STATUS[p.status]}</span>{p.featured && <span className="badge ml-1">Онцлох</span>}</td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
          {ctx.can('products.update') && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select className="input !w-56" name="op" aria-label="Бөөн үйлдэл" defaultValue=""><option value="">Сонгосонд хийх үйлдэл</option><option value="show">Нийтлэх</option><option value="hide">Нуух</option><option value="feature">Онцлох болгох</option><option value="price">Үнэ өөрчлөх (%)</option><option value="discount">Хямдрал тавих (%)</option>{ctx.can('products.delete') && <option value="archive">Архивлах</option>}</select>
              <input className="input !w-28" type="number" name="percent" placeholder="%" defaultValue={0} aria-label="Хувь" />
              <input className="input !w-44" type="date" name="until" aria-label="Хямдрал дуусах өдөр" />
              <Submit className="btn">Хэрэгжүүлэх</Submit>
            </div>
          )}
        </ActionForm>
      )}
      <Pager page={page} total={total} size={SIZE} path="/admin/products" params={s} />
    </>
  )
}
