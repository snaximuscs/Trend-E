import Link from 'next/link'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { base } from '@/lib/web'
import { money } from '@/lib/format'
import { updateCart } from '@/app/s/[store]/actions'
import type { cartView } from '@/modules/cart/service'
import { ActionForm, Submit } from './forms'
import { mediaUrl } from '@/lib/media-url'

type Line = Awaited<ReturnType<typeof cartView>>['lines'][number]

export function CartLines({ slug, lines, saved = false }: { slug: string; lines: Line[]; saved?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {lines.map((l) => (
        <li key={l.variantId} className="flex gap-3 py-3">
          {l.image ? <img src={mediaUrl(l.image, true)} alt="" className="size-16 shrink-0 rounded-xl bg-tint object-contain" /> : <span className="size-16 shrink-0 rounded-xl bg-tint" />}
          <div className="min-w-0 flex-1">
            <Link href={`${base(slug)}/product/${l.slug}`} className="line-clamp-2 text-sm font-semibold">{l.name}</Link>
            {l.variant && <p className="text-xs text-muted">{l.variant}</p>}
            <p className="text-sm">{money(l.price)}{l.original > l.price && <s className="ml-2 text-xs text-muted">{money(l.original)}</s>}</p>
            {(!l.available || l.stock < l.quantity) && <p className="text-xs text-bad">{l.available ? `Үлдэгдэл ${l.stock}` : 'Зарагдахаа больсон'}</p>}
            <ActionForm action={updateCart.bind(null, slug, l.variantId)} quiet className="mt-1 flex flex-wrap items-center gap-1">
              {!saved && <>
                <Submit className="btn btn-sm !px-2" name="op" value={String(l.quantity - 1)} label="Хасах"><Minus size={13} /></Submit>
                <span className="w-7 text-center text-sm">{l.quantity}</span>
                <Submit className="btn btn-sm !px-2" name="op" value={String(l.quantity + 1)} label="Нэмэх"><Plus size={13} /></Submit>
              </>}
              <Submit className="btn btn-sm" name="op" value={saved ? 'back' : 'later'}>{saved ? 'Сагсанд буцаах' : 'Дараа авах'}</Submit>
              <Submit className="btn btn-sm btn-danger !px-2" name="op" value="remove" label="Устгах"><Trash2 size={14} /></Submit>
            </ActionForm>
          </div>
        </li>
      ))}
    </ul>
  )
}
