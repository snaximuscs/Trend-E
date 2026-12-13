import { date } from '@/lib/format'

type P = Record<string, any> | null

export function ProductFields({ p, categories, brands }: { p: P; categories: { id: string; name: string }[]; brands: { id: string; name: string }[] }) {
  const input = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label key={name} className="label">{label}<input className="input" name={name} defaultValue={p?.[name] ?? ''} {...props} /></label>
  )
  const area = (name: string, label: string, hint?: string) => (
    <label className="label sm:col-span-2">{label}<textarea className="input" name={name} defaultValue={p?.[name] ?? ''} placeholder={hint} /></label>
  )
  const select = (name: string, label: string, list: { id: string; name: string }[]) => (
    <label className="label">{label}<select className="input" name={name} defaultValue={p?.[name] ?? ''}><option value="">—</option>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
  )
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {input('name', 'Барааны нэр', { required: true, maxLength: 150 })}
      {input('slug', 'Холбоос (хоосон бол автоматаар)')}
      {select('categoryId', 'Ангилал', categories)}
      {select('brandId', 'Брэнд', brands)}
      {input('price', 'Үндсэн үнэ ₮', { type: 'number', min: 1, required: true })}
      {input('salePrice', 'Хямдралтай үнэ ₮', { type: 'number', min: 0 })}
      <label className="label">Хямдрал эхлэх<input className="input" type="date" name="saleStartsAt" defaultValue={p?.saleStartsAt ? date(p.saleStartsAt) : ''} /></label>
      <label className="label">Хямдрал дуусах<input className="input" type="date" name="saleEndsAt" defaultValue={p?.saleEndsAt ? date(p.saleEndsAt) : ''} /></label>
      {area('summary', 'Товч тайлбар')}
      {area('description', 'Дэлгэрэнгүй тайлбар')}
      {area('specs', 'Үзүүлэлт', 'Мөр бүрт "Нэр: утга"')}
      {input('tags', 'Шошго (таслалаар)')}
      <label className="label">Төлөв<select className="input" name="status" defaultValue={p?.status ?? 'ACTIVE'}><option value="ACTIVE">Нийтэлсэн</option><option value="DRAFT">Ноорог (харагдахгүй)</option><option value="ARCHIVED">Архив</option></select></label>
      {input('seoTitle', 'SEO гарчиг')}
      {input('seoDesc', 'SEO тайлбар')}
      <label className="check"><input type="checkbox" name="featured" defaultChecked={p?.featured} />Онцлох бараа</label>
    </div>
  )
}
