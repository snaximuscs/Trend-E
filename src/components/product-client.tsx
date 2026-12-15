'use client'
import { useRef, useState } from 'react'
import { ActionForm, Submit } from './forms'
import { money } from '@/lib/format'
import type { ActionState } from '@/lib/web'
import { mediaUrl } from '@/lib/media-url'

export type VariantView = {
  id: string; sku: string; color: string | null; size: string | null; option: string | null
  price: number; original: number; stock: number; imageId: string | null
}
const AXES = [['color', 'Өнгө'], ['size', 'Хэмжээ'], ['option', 'Сонголт']] as const
// colour names staff commonly type; unknown names stay as text buttons
const SWATCH: Record<string, string> = {
  хар: '#1d1d22', цагаан: '#f5f5f2', улаан: '#d9262e', цэнхэр: '#2f6fd6', хөх: '#24365e', ногоон: '#3f9b6b', шар: '#f2c230', ягаан: '#e98bb0',
  нил: '#8b6fe0', саарал: '#8d8f98', мөнгөлөг: '#d5d7dc', алтлаг: '#d9bc7a', бор: '#7a5338',
}

export function ProductBuy({ name, images, variants, action }: {
  name: string; images: string[]; variants: VariantView[]; action: (s: ActionState, fd: FormData) => Promise<ActionState>
}) {
  const [picked, setPicked] = useState((variants.find((v) => v.stock > 0) ?? variants[0])?.id)
  const v = variants.find((x) => x.id === picked) ?? variants[0]
  const [shot, setShot] = useState(v?.imageId ?? images[0])
  const [zoom, setZoom] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  const touch = useRef(0)

  function choose(axis: (typeof AXES)[number][0], value: string) {
    // keep the other choices when that combination exists, otherwise take the closest one
    const score = (x: VariantView) => (x[axis] === value ? 10 : -100) + AXES.filter(([k]) => x[k] === v[k]).length + (x.stock > 0 ? 0.5 : 0)
    const next = [...variants].sort((a, b) => score(b) - score(a))[0]
    setPicked(next.id); setQty(1)
    if (next.imageId) setShot(next.imageId)
  }
  const step = (d: number) => setShot(images[(images.indexOf(shot) + d + images.length) % images.length])

  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-10">
      <div>
        <div
          className="panel grid aspect-square place-items-center overflow-hidden !bg-white p-4"
          onPointerDown={(e) => { touch.current = e.clientX }}
          onPointerUp={(e) => { const d = e.clientX - touch.current; if (Math.abs(d) > 45 && images.length > 1) step(d < 0 ? 1 : -1) }}
          onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setZoom(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`) }}
          onMouseLeave={() => setZoom(null)}
        >
          {shot ? <img key={shot} src={mediaUrl(shot)} alt={name} draggable={false} className="enter max-h-full max-w-full touch-pan-y object-contain transition-transform duration-200" style={zoom ? { transform: 'scale(1.8)', transformOrigin: zoom } : undefined} />
            : <span className="text-muted">Зураг байхгүй</span>}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {images.map((id, i) => (
              <button key={id} type="button" onClick={() => setShot(id)} aria-label={`${i + 1}-р зураг`} aria-pressed={shot === id} className={`size-18 shrink-0 rounded-xl border-2 bg-surface p-1 ${shot === id ? 'border-primary' : 'border-line'}`}>
                <img src={mediaUrl(id, true)} alt="" loading="lazy" className="size-full object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <h1 className="!text-3xl break-words">{name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <b className="text-2xl">{money(v.price)}</b>
          {v.original > v.price && <><s className="text-muted">{money(v.original)}</s><span className="badge badge-bad">-{Math.round((1 - v.price / v.original) * 100)}%</span></>}
        </div>
        <p className="mt-2 text-sm text-muted">SKU: {v.sku}</p>
        <p className={`mt-1 text-sm font-semibold ${v.stock > 0 ? 'text-ok' : 'text-bad'}`}>{v.stock > 0 ? (v.stock <= 5 ? `Сүүлийн ${v.stock} ширхэг` : 'Бэлэн байгаа') : 'Дууссан'}</p>

        {AXES.map(([axis, label]) => {
          const values = [...new Set(variants.map((x) => x[axis]).filter(Boolean))] as string[]
          if (!values.length) return null
          return (
            <fieldset key={axis} className="mt-4">
              <legend className="mb-2 text-sm font-semibold">{label}</legend>
              <div className="flex flex-wrap gap-2">
                {values.map((val) => {
                  const possible = variants.some((x) => x[axis] === val && x.stock > 0)
                  const on = v[axis] === val
                  const swatch = axis === 'color' ? SWATCH[val.trim().toLowerCase()] : undefined
                  return swatch
                    ? <button type="button" key={val} onClick={() => choose(axis, val)} disabled={!possible} aria-pressed={on} aria-label={val} title={val} className={`size-8 cursor-pointer rounded-full border-2 p-0.5 disabled:opacity-30 ${on ? 'border-primary' : 'border-transparent'}`}><span className="block size-full rounded-full border border-black/15" style={{ background: swatch }} /></button>
                    : <button type="button" key={val} onClick={() => choose(axis, val)} disabled={!possible} aria-pressed={on} className={`min-h-11 cursor-pointer rounded-lg border px-4 text-sm font-semibold disabled:line-through disabled:opacity-40 ${on ? 'border-primary bg-tint text-primary' : 'border-line bg-surface'}`}>{val}</button>
                })}
              </div>
            </fieldset>
          )
        })}

        <ActionForm action={action} event="open-cart" quiet className="mt-6 grid grid-cols-2 gap-3">
          <input type="hidden" name="variantId" value={v.id} />
          <label className="label col-span-2 w-28">Тоо ширхэг
            <input className="input" type="number" name="quantity" min={1} max={Math.max(1, Math.min(v.stock, 99))} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
          </label>
          {v.stock > 0 ? <>
            <Submit className="btn !rounded-full">Сагсанд нэмэх</Submit>
            <Submit className="btn btn-primary !rounded-full" name="buy" value="1">Шууд авах</Submit>
          </> : <p className="col-span-2 text-muted">Энэ хувилбар дууссан байна.</p>}
        </ActionForm>
      </div>
    </div>
  )
}
