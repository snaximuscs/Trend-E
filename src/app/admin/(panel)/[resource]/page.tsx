import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/web'
import { date } from '@/lib/format'
import { listResource, RESOURCES, type Field } from '@/modules/resources'
import { ActionForm, Submit } from '@/components/forms'
import { Empty, PageHead } from '@/components/ui'
import { deleteRow, receivePo, saveRow } from './actions'
import { mediaUrl } from '@/lib/media-url'

export default async function ResourcePage({ params }: { params: Promise<{ resource: string }> }) {
  const key = (await params).resource
  const r = RESOURCES[key]
  if (!r) notFound()
  const ctx = await requireAdmin(r.view)
  const rows = await listResource(r, ctx.storeId)
  const options = new Map<string, [string, string][]>()
  for (const f of r.fields) if (f.options) options.set(f.name, await f.options(ctx.storeId))
  const edit = ctx.can(r.edit)

  const show = (f: Field, v: unknown) => {
    if (f.type === 'checkbox') return v ? 'Тийм' : 'Үгүй'
    if (v === null || v === undefined || v === '') return '—'
    if (f.type === 'date') return date(v as Date)
    if (f.type === 'image') return <img src={mediaUrl(String(v), true)} alt="" className="h-10 max-w-20 object-contain" />
    if (f.options) return options.get(f.name)!.find(([k]) => k === v)?.[1] ?? '—'
    return String(v).slice(0, 80)
  }
  const form = (row?: Record<string, any>) => (
    <ActionForm action={saveRow.bind(null, ctx.storeId, key, row?.id ?? null)} reset={!row} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {r.fields.map((f) => {
        const def = row?.[f.name] ?? undefined
        if (f.type === 'checkbox') return <label key={f.name} className="check"><input type="checkbox" name={f.name} defaultChecked={row ? !!def : f.name === 'active'} />{f.label}</label>
        return (
          <label key={f.name} className={`label ${f.type === 'textarea' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>{f.label}
            {f.type === 'textarea' ? <textarea className="input" name={f.name} defaultValue={def} required={f.required} />
              : f.type === 'select' ? <select className="input" name={f.name} defaultValue={def ?? ''} required={f.required}><option value="">—</option>{options.get(f.name)!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              : f.type === 'image' ? <input className="input" type="file" name={f.name} accept="image/*" />
              : <input className="input" name={f.name} type={f.type ?? 'text'} min={f.type === 'number' ? 0 : undefined} required={f.required}
                  defaultValue={f.type === 'date' && def ? date(def) : def} />}
          </label>
        )
      })}
      <div className="flex items-end"><Submit>{row ? 'Хадгалах' : 'Нэмэх'}</Submit></div>
    </ActionForm>
  )

  return (
    <>
      <PageHead title={r.title} />
      {edit && !r.noCreate && <details className="card mb-4" open={!rows.length}><summary className="cursor-pointer font-semibold">Шинээр нэмэх</summary>{form()}</details>}
      <div className="card">
        {!rows.length && <Empty>Одоогоор бичлэг алга.</Empty>}
        {rows.map((row) => (
          <div key={row.id} className="border-b border-line py-3 last:border-0">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              {r.fields.slice(0, 6).map((f) => <span key={f.name}><span className="text-muted">{f.label}: </span>{show(f, row[f.name])}</span>)}
              {row.status && <span className="badge">{{ ORDERED: 'Захиалсан', RECEIVED: 'Хүлээн авсан', CANCELLED: 'Цуцалсан' }[row.status as string] ?? row.status}</span>}
            </div>
            {edit && (
              <div className="mt-2 flex flex-wrap items-start gap-2">
                {row.status === 'ORDERED' && <ActionForm action={receivePo.bind(null, ctx.storeId, row.id)} confirm="Барааг хүлээн авч үлдэгдэлд нэмэх үү?"><Submit className="btn btn-sm btn-primary">Хүлээн авах</Submit></ActionForm>}
                {row.status !== 'RECEIVED' && <details><summary className="btn btn-sm list-none">Засах</summary>{form(row)}</details>}
                <ActionForm action={deleteRow.bind(null, ctx.storeId, key, row.id)} confirm="Устгах уу? Буцаах боломжгүй."><Submit className="btn btn-sm btn-danger">Устгах</Submit></ActionForm>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
