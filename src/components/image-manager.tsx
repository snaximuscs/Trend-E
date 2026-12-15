'use client'
import { useState, useTransition } from 'react'
import { ChevronLeft, ChevronRight, Trash2, Upload } from 'lucide-react'
import { ActionForm, Submit } from './forms'
import type { ActionState } from '@/lib/web'
import { mediaUrl } from '@/lib/media-url'

type Img = { id: string; mediaId: string }

/** Drag (or use arrows) to reorder; the first image is the thumbnail. */
export function ImageManager({ images, upload, arrange, remove }: {
  images: Img[]
  upload: (s: ActionState, fd: FormData) => Promise<ActionState>
  arrange: (ids: string[]) => Promise<ActionState>
  remove: (id: string) => Promise<ActionState>
}) {
  const [order, setOrder] = useState<string[] | null>(null)
  const [drag, setDrag] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const list = order ? (order.map((id) => images.find((i) => i.id === id)).filter(Boolean) as Img[]).concat(images.filter((i) => !order.includes(i.id))) : images

  const run = (fn: () => Promise<ActionState>) => start(async () => { setError((await fn()).error ?? '') })
  function move(id: string, to: number) {
    const ids = list.map((i) => i.id).filter((x) => x !== id)
    ids.splice(Math.max(0, Math.min(to, ids.length)), 0, id)
    setOrder(ids)
    run(() => arrange(ids))
  }

  return (
    <div className="card grid gap-3" aria-busy={pending}>
      <h2>Зураг</h2>
      <div className="flex flex-wrap gap-3">
        {list.map((img, i) => (
          <figure key={img.id} draggable onDragStart={() => setDrag(img.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drag && move(drag, i)}
            className={`w-28 cursor-grab rounded-xl border p-1 ${i === 0 ? 'border-primary' : 'border-line'}`}>
            <img src={mediaUrl(img.mediaId, true)} alt={`${i + 1}-р зураг`} className="h-24 w-full object-contain" />
            <figcaption className="flex items-center justify-between">
              <button type="button" className="btn btn-sm !px-1.5" aria-label="Урагш" onClick={() => move(img.id, i - 1)}><ChevronLeft size={13} /></button>
              <button type="button" className="btn btn-sm btn-danger !px-1.5" aria-label="Устгах" onClick={() => window.confirm('Зургийг устгах уу?') && run(() => remove(img.id))}><Trash2 size={13} /></button>
              <button type="button" className="btn btn-sm !px-1.5" aria-label="Хойш" onClick={() => move(img.id, i + 1)}><ChevronRight size={13} /></button>
            </figcaption>
          </figure>
        ))}
        {!list.length && <p className="text-sm text-muted">Зураг оруулаагүй байна.</p>}
      </div>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <ActionForm action={upload} reset className="grid gap-2">
        <label className="grid cursor-pointer place-items-center gap-1 rounded-xl border-2 border-dashed border-line p-5 text-sm text-muted focus-within:border-primary"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const input = e.currentTarget.querySelector('input')!; input.files = e.dataTransfer.files; input.form!.requestSubmit() }}>
          <Upload size={20} />Зургаа чирж тавих эсвэл сонгох
          <input className="text-sm" type="file" name="images" accept="image/*" multiple />
        </label>
        <div><Submit className="btn">Оруулах</Submit></div>
      </ActionForm>
    </div>
  )
}
