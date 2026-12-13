import Link from 'next/link'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { date, money } from '@/lib/format'
import { Empty, PageHead } from '@/components/ui'

export default async function Discounts() {
  const ctx = await requireAdmin('products.view')
  const products = await db.product.findMany({ where: { storeId: ctx.storeId, salePrice: { not: null }, status: { not: 'ARCHIVED' } }, orderBy: { updatedAt: 'desc' }, take: 300 })
  return (
    <>
      <PageHead title="Хямдрал">
        <Link className="btn btn-primary" href="/admin/products">Бараанд хямдрал тавих</Link>
        {ctx.can('settings.manage') && <Link className="btn" href="/admin/coupons">Купон</Link>}
      </PageHead>
      <div className="card scroll">
        {!products.length ? <Empty>Хямдралтай бараа алга. Барааны жагсаалтаас сонгоод &quot;Хямдрал тавих&quot; үйлдлийг ашиглана.</Empty> : (
          <table className="table"><thead><tr><th>Бараа</th><th>Үндсэн</th><th>Хямд</th><th>Эхлэх</th><th>Дуусах</th></tr></thead>
            <tbody>{products.map((p) => <tr key={p.id}><td><Link className="text-primary" href={`/admin/products/${p.id}`}>{p.name}</Link></td><td>{money(p.price)}</td><td>{money(p.salePrice!)}</td><td>{date(p.saleStartsAt)}</td><td>{date(p.saleEndsAt)}</td></tr>)}</tbody></table>
        )}
      </div>
    </>
  )
}
