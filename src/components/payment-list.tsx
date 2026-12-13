import Link from 'next/link'
import { db } from '@/lib/db'
import type { requireAdmin } from '@/lib/web'
import { dateTime, money } from '@/lib/format'
import { paymentMethod, paymentRowStatus } from '@/locales/mn'
import { reviewPaymentAction } from '@/app/admin/(panel)/actions'
import { ActionForm, Submit } from './forms'
import { Empty, PageHead, Pager, pageOf } from './ui'

const SIZE = 40
type Ctx = Awaited<ReturnType<typeof requireAdmin>>

export async function PaymentList({ ctx, type, search }: { ctx: Ctx; type: 'PAYMENT' | 'REFUND'; search: { status?: string; method?: string; page?: string } }) {
  const page = pageOf(search.page)
  const where = { storeId: ctx.storeId, type, ...(search.status ? { status: search.status } : {}), ...(search.method ? { method: search.method } : {}) }
  const [total, rows] = await Promise.all([
    db.payment.count({ where }),
    db.payment.findMany({ where, include: { order: { select: { number: true, phone: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * SIZE, take: SIZE }),
  ])
  const path = type === 'PAYMENT' ? '/admin/payments' : '/admin/refunds'
  return (
    <>
      <PageHead title={type === 'PAYMENT' ? 'Төлбөр' : 'Буцаалт'}>{ctx.can('payments.export') && <a className="btn" href="/api/v1/admin/export/payments?format=xlsx">Excel</a>}</PageHead>
      <form className="mb-3 flex flex-wrap gap-2">
        <select className="input !w-44" name="status" defaultValue={search.status ?? ''} aria-label="Төлөв"><option value="">Бүх төлөв</option>{Object.entries(paymentRowStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input !w-52" name="method" defaultValue={search.method ?? ''} aria-label="Хэлбэр"><option value="">Бүх хэлбэр</option>{Object.entries(paymentMethod).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn">Шүүх</button>
      </form>
      {type === 'REFUND' && <p className="mb-3 text-sm text-muted">Буцаалтыг захиалгын дэлгэрэнгүй хуудаснаас бүртгэнэ.</p>}
      <div className="card scroll !p-2">
        {!rows.length ? <Empty>Бичлэг алга.</Empty> : (
          <table className="table"><thead><tr><th>Огноо</th><th>Захиалга</th><th>Утас</th><th>Хэлбэр</th><th>Дүн</th><th>Төлөв</th><th>Баримт</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">{dateTime(p.createdAt)}</td><td><Link className="text-primary" href={`/admin/orders/${p.orderId}`}>{p.order.number}</Link></td><td>{p.order.phone}</td>
                <td>{paymentMethod[p.method] ?? p.method}</td><td>{money(p.amount)}</td><td><span className="badge">{paymentRowStatus[p.status]}</span></td>
                <td className="flex gap-2">
                  {p.receiptId && <a className="btn btn-sm" target="_blank" href={`/media/${p.receiptId}`}>Харах</a>}
                  {p.status === 'PENDING' && ctx.can('payments.confirm') && <ActionForm action={reviewPaymentAction.bind(null, ctx.storeId, p.id)} className="flex gap-1"><Submit className="btn btn-sm btn-primary" name="op" value="approve">Батлах</Submit><Submit className="btn btn-sm btn-danger" name="op" value="reject">Татгалзах</Submit></ActionForm>}
                </td>
              </tr>
            ))}</tbody></table>
        )}
      </div>
      <Pager page={page} total={total} size={SIZE} path={path} params={search} />
    </>
  )
}
