import Link from 'next/link'
import { requireAdmin } from '@/lib/web'
import { money, parseLocalDate } from '@/lib/format'
import { fulfillmentMethod, orderSource, orderStatus, paymentMethod } from '@/locales/mn'
import { rangeFor, report } from '@/modules/analytics/service'
import { ChartCard } from '@/components/charts'
import { PageHead } from '@/components/ui'

const RANGES = { today: 'Өнөөдөр', yesterday: 'Өчигдөр', '7d': '7 хоног', '30d': '30 хоног', month: 'Энэ сар', prev: 'Өмнөх сар', year: 'Энэ жил' }

export default async function Analytics({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const ctx = await requireAdmin('analytics.view')
  const s = await searchParams
  const key = s.from && s.to ? 'custom' : s.range ?? '30d'
  const r = rangeFor(key, parseLocalDate(s.from), parseLocalDate(s.to, true))
  const d = await report(ctx.storeId, r.from, r.to)
  const label = (rows: { name: string; value: number }[], dict: Record<string, string>) => rows.map((x) => ({ name: dict[x.name] ?? x.name, value: x.value }))
  const stats = [
    ['Захиалгын дүн', money(d.orderValue)], ['Цуглуулсан төлбөр', money(d.collected)], ['Үлдэгдэл төлбөр', money(d.outstanding)],
    ['Буцаасан дүн', money(d.refunds)], ['Цэвэр борлуулалт', money(d.netSales)], ['Нийт ашиг', d.profit === null ? 'Өртөг оруулаагүй' : money(d.profit)],
    ['Захиалгын тоо', String(d.orderCount)], ['Шинэ харилцагч', String(d.customerCount)],
  ]
  return (
    <>
      <PageHead title="Тайлан">{ctx.can('reports.export') && <a className="btn" href={`/api/v1/admin/export/report?format=xlsx&range=${key}&from=${s.from ?? ''}&to=${s.to ?? ''}`}>Excel татах</a>}</PageHead>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        {Object.entries(RANGES).map(([k, l]) => <Link key={k} className={`chip ${key === k ? 'chip-on' : ''}`} href={`/admin/analytics?range=${k}`}>{l}</Link>)}
        <form className="flex flex-wrap items-end gap-2"><input className="input !w-40" type="date" name="from" defaultValue={s.from} required aria-label="Эхлэх" /><input className="input !w-40" type="date" name="to" defaultValue={s.to} required aria-label="Дуусах" /><button className="btn">Харах</button></form>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([k, v]) => <div key={k} className="card !p-3"><dt className="text-xs text-muted">{k}</dt><dd className="text-lg font-bold">{v}</dd></div>)}</dl>
      {d.profit !== null && d.profitCoverage < 100 && <p className="mt-2 text-xs text-muted">Ашгийг зөвхөн өртөг оруулсан барааны мөрүүдээр тооцов.</p>}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Борлуулалт өдрөөр" type="area" data={d.daily} />
        <ChartCard title="Захиалгын тоо өдрөөр" data={d.dailyOrders} />
        <ChartCard title="Их зарагдсан бараа" type="rows" data={d.topProducts} />
        <ChartCard title="Ангиллаар" type="rows" data={d.byCategory} />
        <ChartCard title="Төлбөрийн хэлбэрээр" type="rows" data={label(d.byPayment, paymentMethod)} />
        <ChartCard title="Захиалгын эх сурвалжаар" type="rows" data={label(d.bySource, orderSource)} />
        <ChartCard title="Ажилтнаар" type="rows" data={d.byStaff} />
        <ChartCard title="Захиалгын төлөв" type="rows" data={label(d.byStatus, orderStatus)} />
        <ChartCard title="Хүлээн авах хэлбэр" type="rows" data={label(d.byMethod, fulfillmentMethod)} />
        <ChartCard title="Харилцагчийн өсөлт" data={d.dailyCustomers} />
      </div>
    </>
  )
}
