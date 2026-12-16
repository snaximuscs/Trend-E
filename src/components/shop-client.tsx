'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal, useFormStatus } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, ChevronDown, Heart, LogOut, Moon, Package, Search, ShoppingBag, Sun, UserRound, X } from 'lucide-react'
import { logoutAction } from '@/app/auth-actions'
import { pollPayment } from '@/app/s/[store]/actions'
import { money } from '@/lib/format'
import { mediaUrl } from '@/lib/media-url'

type Hit = { name: string; slug: string; price: number; image: string | null }

/** Live countdown to a time in ms. Renders nothing until mounted, so server and browser markup agree. */
export function Countdown({ to, className = '' }: { to: number; className?: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (now === null) return <span className={className} aria-hidden>&nbsp;</span>
  const left = Math.max(0, to - now)
  if (!left) return <span className={className}>Дууслаа</span>
  const d = Math.floor(left / 86400_000)
  const parts = [Math.floor(left / 3600_000) % 24, Math.floor(left / 60_000) % 60, Math.floor(left / 1000) % 60].map((x) => String(x).padStart(2, '0'))
  return (
    <span className={`tabular-nums ${className}`} role="timer" aria-label={`${d ? `${d} өдөр ` : ''}${parts[0]} цаг ${parts[1]} минут үлдлээ`}>
      {d > 0 && <>{d}<small className="mx-0.5 opacity-70">өдөр</small> </>}{parts.join(':')}
    </span>
  )
}

/** Keeps a waiting QPay order page current: polls while visible and reloads once it is paid or time is up. */
export function PayWatch({ slug, token, until }: { slug: string; token: string; until: number }) {
  const router = useRouter()
  useEffect(() => {
    let stop = false
    const tick = async () => {
      if (stop || document.hidden) return
      const { done } = await pollPayment(slug, token).catch(() => ({ done: false }))
      if (!stop && (done || Date.now() > until + 5000)) { stop = true; router.refresh() }
    }
    const t = setInterval(tick, 4000)
    // back from the bank app: look straight away
    const back = () => { if (!document.hidden) void tick() }
    document.addEventListener('visibilitychange', back)
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', back) }
  }, [slug, token, until, router])
  return null
}

export function SearchBox({ slug, base }: { slug: string; base: string }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [cats, setCats] = useState<{ name: string; slug: string }[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (q.trim().length < 2) return
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      const res = await fetch(`/api/v1/search?store=${slug}&q=${encodeURIComponent(q)}`, { signal: ctl.signal }).catch(() => null)
      if (res?.ok) { const data = await res.json(); setHits(data.items); setCats(data.categories ?? []) }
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
      {open && (q.trim().length >= 2 ? hits.length + cats.length > 0 : recent.length > 0) && (
        <div className="enter absolute inset-x-0 top-12 z-40 max-h-96 overflow-auto rounded-2xl border border-line bg-surface p-2 shadow-xl">
          {q.trim().length >= 2
            ? <>
              {cats.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-2">
                  {cats.map((c) => <Link key={c.slug} href={`${base}/category/${c.slug}`} onClick={() => setOpen(false)} className="chip">{c.name}</Link>)}
                </div>
              )}
              {hits.map((h) => (
              <Link key={h.slug} href={`${base}/product/${h.slug}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl p-2 hover:bg-tint">
                {h.image ? <img src={mediaUrl(h.image, true)} alt="" width={40} height={40} className="size-10 rounded-lg object-contain" /> : <span className="size-10" />}
                <span className="flex-1 text-sm">{h.name}</span><b className="text-sm">{money(h.price)}</b>
              </Link>))}
              <button type="button" onClick={() => go(q)} className="flex w-full items-center gap-2 rounded-xl p-2 text-left text-sm text-primary hover:bg-tint"><Search size={15} />&ldquo;{q.trim()}&rdquo; бүх илэрц</button>
            </>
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
  // no page scroll behind the open panel
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])
  // render outside the blurred sticky header: backdrop-filter would trap a fixed panel inside the header box.
  // The theme root keeps the shop's colours and dark/light mode.
  const host = typeof document === 'undefined' ? null : document.querySelector('[data-theme-root]') ?? document.body
  return (
    <>
      <button className="btn relative !px-3" aria-label={`Сагс, ${count} бараа`} onClick={() => setOpen(true)}>
        <ShoppingBag size={20} />
        {count > 0 && <span key={count} className="enter absolute -top-2 -right-2 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-xs text-white">{count}</span>}
      </button>
      {open && host && createPortal(
        <div className="fixed inset-0 z-50 bg-black/40" onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).closest('a')) setOpen(false) }}>
          <aside role="dialog" aria-modal="true" aria-label="Сагс" className="drawer ml-auto flex h-full w-[min(420px,100%)] flex-col gap-3 overflow-auto bg-surface p-5">
            <div className="flex items-center justify-between"><h2>Сагс</h2><button autoFocus className="btn btn-sm" aria-label="Хаах" onClick={() => setOpen(false)}><X size={16} /></button></div>
            {children}
          </aside>
        </div>,
        host,
      )}
    </>
  )
}

export function Carousel({ slides }: { slides: ReactNode[] }) {
  const [i, setI] = useState(0)
  // the first slide paints at once (it is the page's largest image); later ones slide in
  const [moved, setMoved] = useState(false)
  const [paused, setPaused] = useState(false)
  const go = (n: number) => { setMoved(true); setI(n) }
  useEffect(() => {
    if (slides.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => { setMoved(true); setI((v) => (v + 1) % slides.length) }, 6000)
    return () => clearInterval(t)
  }, [slides.length, paused])
  if (!slides.length) return null
  return (
    <div className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div key={i} className={moved ? 'rise' : ''}>{slides[i % slides.length]}</div>
      {slides.length > 1 && (
        <div className="absolute inset-x-0 bottom-1 z-10 flex justify-center">
          {slides.map((_, n) => (
            <button key={n} type="button" className="grid size-7 cursor-pointer place-items-center" aria-label={`${n + 1}-р слайд`} aria-current={n === i % slides.length} onClick={() => go(n)}>
              <span className={`block h-2.5 rounded-full bg-white shadow transition-all duration-500 ease-[var(--ease)] ${n === i % slides.length ? 'w-7' : 'w-2.5 opacity-45'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Segmented switch between panels the server already rendered; "Бүгд" follows the open one. */
export function Tabs({ title, tabs }: { title: string; tabs: { key: string; label: string; href: string; panel: ReactNode }[] }) {
  const [on, setOn] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  const cur = tabs[Math.min(on, tabs.length - 1)]
  // cards in a freshly opened panel were never seen by the scroll-reveal observer
  useEffect(() => { panel.current?.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in')) }, [on])
  if (!cur) return null
  const move = (e: React.KeyboardEvent, n: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = (n + step + tabs.length) % tabs.length
    setOn(next)
    document.getElementById(`tab-${tabs[next].key}`)?.focus()
  }
  return (
    <section className="mt-12" aria-labelledby="picks">
      <div data-reveal className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-3">
          <h2 id="picks" className="headline">{title}</h2>
          <div role="tablist" aria-label={title} className="seg">
            {tabs.map((t, n) => (
              <button key={t.key} id={`tab-${t.key}`} type="button" role="tab" aria-selected={n === on} aria-controls={`panel-${t.key}`} tabIndex={n === on ? 0 : -1} onClick={() => setOn(n)} onKeyDown={(e) => move(e, n)} className="seg-btn">{t.label}</button>
            ))}
          </div>
        </div>
        <Link href={cur.href} className="group flex items-center gap-1 text-sm font-bold text-primary">Бүгд <ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-1" /></Link>
      </div>
      <div key={cur.key} ref={panel} id={`panel-${cur.key}`} role="tabpanel" aria-labelledby={`tab-${cur.key}`} className="rise">{cur.panel}</div>
    </section>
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
            {h.image && <img src={mediaUrl(h.image, true)} alt={h.name} loading="lazy" className="mx-auto h-28 object-contain" />}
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

/** Signed-in visitor: avatar button with account links and sign out. Closes on outside click and Escape. */
export function UserMenu({ name, email, base }: { name: string; email: string; base: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const path = usePathname()
  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'
  const item = 'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-tint hover:text-primary'
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label="Миний бүртгэл"
        className="flex h-10 cursor-pointer items-center gap-2 rounded-full pr-2 pl-1 text-sm font-semibold transition-colors hover:bg-surface">
        <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-bold text-white">{initials}</span>
        <span className="hidden max-w-28 truncate xl:inline">{name.split(/\s+/)[0]}</span>
        <ChevronDown size={15} className={`text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="rise absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-[0_24px_50px_-20px_rgb(20_18_31/.45)]">
          <div className="border-b border-line px-3 pt-1 pb-3">
            <p className="truncate font-semibold">{name}</p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <div className="grid py-1">
            <Link role="menuitem" href={`${base}/account`} className={item}><UserRound size={17} />Миний бүртгэл</Link>
            <Link role="menuitem" href={`${base}/orders`} className={item}><Package size={17} />Захиалгууд</Link>
            <Link role="menuitem" href={`${base}/wishlist`} className={item}><Heart size={17} />Хадгалсан</Link>
          </div>
          <form action={logoutAction} className="border-t border-line pt-1">
            <input type="hidden" name="next" value={base || '/'} />
            <SignOut className={`${item} w-full cursor-pointer text-bad hover:!bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] hover:!text-bad`} />
          </form>
        </div>
      )}
    </div>
  )
}

/** Sign-out submit with its own pending state, so a slow request is visible. */
export function SignOut({ className = '' }: { className?: string }) {
  const { pending } = useFormStatus()
  return <button role="menuitem" disabled={pending} className={className}><LogOut size={17} />{pending ? 'Гарч байна…' : 'Гарах'}</button>
}

/** Shows the one-shot flash cookie as a toast, then clears it. */
export function Flash({ text }: { text?: string }) {
  const [shown, setShown] = useState(!!text)
  useEffect(() => {
    if (!text) return
    document.cookie = 'ts_flash=; path=/; max-age=0'
    const t = setTimeout(() => setShown(false), 3500)
    return () => clearTimeout(t)
  }, [text])
  if (!text || !shown) return null
  return (
    <div role="status" className="rise fixed inset-x-0 bottom-20 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-2 rounded-full bg-night px-4 py-2.5 text-sm font-semibold text-white shadow-lg md:bottom-6">
      <CheckCircle2 size={17} className="text-lime" />{text}
    </div>
  )
}
