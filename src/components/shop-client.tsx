'use client'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Moon, Search, ShoppingBag, Sun, X } from 'lucide-react'
import { money } from '@/lib/format'

type Hit = { name: string; slug: string; price: number; image: string | null }

export function SearchBox({ slug, base }: { slug: string; base: string }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (q.trim().length < 2) return
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      const res = await fetch(`/api/v1/search?store=${slug}&q=${encodeURIComponent(q)}`, { signal: ctl.signal }).catch(() => null)
      if (res?.ok) setHits((await res.json()).items)
    }, 250)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q, slug])
  const storeKey = `recent:${slug}`
  function focus() {
    try { setRecent(JSON.parse(localStorage.getItem(storeKey) || '[]')) } catch { /* private mode */ }
    setOpen(true)
  }
  function go(term: string) {
    if (!term.trim()) return
    try { localStorage.setItem(storeKey, JSON.stringify([term, ...recent.filter((r) => r !== term)].slice(0, 5))) } catch { /* private mode */ }
    setOpen(false)
    router.push(`${base}/search?q=${encodeURIComponent(term)}`)
  }
  return (
    <form role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); go(q) }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <Search size={18} className="pointer-events-none absolute top-3 left-3.5 text-muted" />
      <input className="input !rounded-full !pl-10" type="search" aria-label="Бараа хайх" placeholder="Бараа хайх..." value={q} onFocus={focus} onChange={(e) => setQ(e.target.value)} />
      {open && (q.trim().length >= 2 ? hits.length > 0 : recent.length > 0) && (
        <div className="enter absolute inset-x-0 top-12 z-40 max-h-96 overflow-auto rounded-2xl border border-line bg-surface p-2 shadow-xl">
          {q.trim().length >= 2
            ? hits.map((h) => (
              <Link key={h.slug} href={`${base}/product/${h.slug}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl p-2 hover:bg-tint">
                {h.image ? <img src={`/media/${h.image}?thumb=1`} alt="" width={40} height={40} className="size-10 rounded-lg object-contain" /> : <span className="size-10" />}
                <span className="flex-1 text-sm">{h.name}</span><b className="text-sm">{money(h.price)}</b>
              </Link>))
            : <>
              <p className="px-2 py-1 text-xs text-muted">Сүүлд хайсан</p>
              {recent.map((r) => <button type="button" key={r} onClick={() => go(r)} className="block w-full rounded-lg p-2 text-left text-sm hover:bg-tint">{r}</button>)}
            </>}
        </div>
      )}
    </form>
  )
}

/** Slide-over panel. Opens from its button or when a form dispatches `open-cart`. */
export function Drawer({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('open-cart', show)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('open-cart', show); window.removeEventListener('keydown', key) }
  }, [])
  return (
    <>
      <button className="btn relative !px-3" aria-label={`Сагс, ${count} бараа`} onClick={() => setOpen(true)}>
        <ShoppingBag size={20} />
        {count > 0 && <span key={count} className="enter absolute -top-2 -right-2 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-xs text-white">{count}</span>}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40" onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).closest('a')) setOpen(false) }}>
          <aside role="dialog" aria-modal="true" aria-label="Сагс" className="drawer ml-auto flex h-full w-[min(420px,100%)] flex-col gap-3 overflow-auto bg-surface p-5">
            <div className="flex items-center justify-between"><h2>Сагс</h2><button autoFocus className="btn btn-sm" aria-label="Хаах" onClick={() => setOpen(false)}><X size={16} /></button></div>
            {children}
          </aside>
        </div>
      )}
    </>
  )
}

export function Carousel({ slides }: { slides: ReactNode[] }) {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (slides.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 6000)
    return () => clearInterval(t)
  }, [slides.length, paused])
  if (!slides.length) return null
  return (
    <div className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div key={i} className="rise">{slides[i % slides.length]}</div>
      {slides.length > 1 && (
        <div className="absolute inset-x-0 bottom-1 z-10 flex justify-center">
          {slides.map((_, n) => (
            <button key={n} type="button" className="grid size-7 cursor-pointer place-items-center" aria-label={`${n + 1}-р слайд`} aria-current={n === i % slides.length} onClick={() => setI(n)}>
              <span className={`block h-2.5 rounded-full bg-white shadow transition-all duration-500 ease-[var(--ease)] ${n === i % slides.length ? 'w-7' : 'w-2.5 opacity-45'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function RecentlyViewed({ slug, base, current }: { slug: string; base: string; current?: Hit }) {
  const [items, setItems] = useState<Hit[]>([])
  useEffect(() => {
    const key = `viewed:${slug}`
    try {
      const old: Hit[] = JSON.parse(localStorage.getItem(key) || '[]')
      const rest = old.filter((h) => h.slug !== current?.slug)
      // read from the browser after mount, so the server render stays identical
      setItems(rest.slice(0, 4))
      if (current) localStorage.setItem(key, JSON.stringify([current, ...rest].slice(0, 9)))
    } catch { /* private mode */ }
  }, [slug, current])
  if (!items.length) return null
  return (
    <section className="mt-10">
      <h2 className="mb-4">Саяхан үзсэн</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((h) => (
          <Link key={h.slug} href={`${base}/product/${h.slug}`} className="card !p-3 text-sm">
            {h.image && <img src={`/media/${h.image}?thumb=1`} alt={h.name} loading="lazy" className="mx-auto h-28 object-contain" />}
            <p className="mt-2 line-clamp-2">{h.name}</p><b>{money(h.price)}</b>
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Adds `is-in` to [data-reveal] elements as they scroll into view. */
export function Reveal() {
  const path = usePathname()
  useEffect(() => {
    const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)')]
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-in'))
      return
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
    }, { rootMargin: '0px 0px -8% 0px' })
    items.forEach((el) => io.observe(el))
    document.documentElement.classList.add('js-reveal')
    return () => io.disconnect()
  }, [path])
  return null
}

/** Flips the storefront between dark and light and remembers it for a year. */
export function ThemeToggle({ dark: initial, className = '' }: { dark: boolean; className?: string }) {
  const [dark, setDark] = useState(initial)
  const flip = () => {
    const next = !dark
    setDark(next)
    document.cookie = `theme=${next ? 'dark' : 'light'}; path=/; max-age=31536000; samesite=lax`
    document.querySelectorAll('[data-theme-root]').forEach((el) => el.classList.toggle('dark', next))
  }
  return (
    <button type="button" onClick={flip} aria-label={dark ? 'Цайвар горим' : 'Бараан горим'} title={dark ? 'Цайвар горим' : 'Бараан горим'}
      className={`grid size-10 cursor-pointer place-items-center rounded-full text-muted transition-[color,background-color,transform] duration-300 hover:bg-surface hover:text-primary active:scale-90 ${className}`}>
      <span key={String(dark)} className="grid animate-[pop_.4s_var(--spring)]">{dark ? <Sun size={18} /> : <Moon size={18} />}</span>
    </button>
  )
}
