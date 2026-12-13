import { db } from '@/lib/db'
import { date, money } from '@/lib/format'
import { payInvoice } from '@/app/superadmin/(panel)/actions'
import { ActionForm, Submit } from './forms'
import { Empty, PageHead } from './ui'

export async function InvoiceTable({ paidOnly }: { paidOnly?: boolean }) {
  const rows = await db.billingInvoice.findMany({ where: paidOnly ? { status: 'PAID' } : {}, orderBy: { createdAt: 'desc' }, take: 500 })
  const stores = await db.store.findMany({ where: { id: { in: rows.map((r) => r.storeId) } }, select: { id: true, name: true } })
  return (
    <>
      <PageHead title={paidOnly ? 'Төлбөр' : 'Нэхэмжлэх'} />
      <div className="card scroll !p-2">
        {!rows.length ? <Empty>Бичлэг алга.</Empty> : (
          <table className="table"><thead><tr><th>Дугаар</th><th>Дэлгүүр</th><th>Багц</th><th>Дүн</th><th>Огноо</th><th>Төлөв</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}><td>{r.number}</td><td>{stores.find((s) => s.id === r.storeId)?.name}</td><td>{r.planKey} · {r.cycle === 'YEARLY' ? 'жил' : 'сар'}</td><td>{money(r.amount)}</td><td>{date(r.createdAt)}</td>
                <td>{r.status === 'PAID' ? `Төлсөн ${date(r.paidAt)}` : r.status === 'VOID' ? 'Хүчингүй' : (
                  <ActionForm action={payInvoice.bind(null, r.id)} confirm="Мөнгө орсныг шалгасан уу? Багц идэвхжинэ." className="flex gap-2">
                    <select className="input !min-h-8 !w-32" name="method" aria-label="Хэлбэр"><option value="BANK">Данс</option><option value="CASH">Бэлэн</option></select>
                    <Submit className="btn btn-sm">Төлсөн гэж бүртгэх</Submit>
                  </ActionForm>
                )}</td></tr>
            ))}</tbody></table>
        )}
      </div>
    </>
  )
}
