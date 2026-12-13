'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, Menu, Moon, PanelLeft, Sun, Volume2, VolumeX } from 'lucide-react'

export type NavGroup = { title?: string; items: [href: string, label: string][] }

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

export function Shell({ nav, brand, user, top, poll, children }: {
  nav: NavGroup[]; brand: string; user: ReactNode; top?: ReactNode; poll?: boolean; children: ReactNode
}) {
  const path = usePathname()
  const [mobile, setMobile] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [dark, setDark] = useState(false)
  useEffect(() => {
    setCollapsed(read('admin.collapsed') === '1')
    setDark(read('admin.dark') === '1')
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    return () => document.documentElement.classList.remove('dark')
  }, [dark])
  useEffect(() => setMobile(false), [path])
  const crumbs = path.split('/').filter(Boolean)
  const active = (href: string) => path === href || path.startsWith(`${href}/`)

  return (
    <div className="min-h-screen lg:flex">
      {mobile && <button className="fixed inset-0 z-30 bg-black/40 lg:hidden" aria-label="Цэс хаах" onClick={() => setMobile(false)} />}
      <aside className={`no-print fixed inset-y-0 left-0 z-40 w-60 shrink-0 overflow-y-auto border-r border-line bg-surface p-3 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobile ? 'translate-x-0' : '-translate-x-full'} ${collapsed ? 'lg:hidden' : ''}`}>
        <p className="truncate px-2 py-2 font-extrabold">{brand}</p>
        <nav aria-label="Удирдлагын цэс">
          {nav.map((g, i) => (
            <div key={i} className="mt-3">
              {g.title && <p className="px-2 pb-1 text-[11px] font-bold tracking-wider text-muted uppercase">{g.title}</p>}
              {g.items.map(([href, label]) => (
                <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={`block rounded-lg px-2 py-1.5 text-sm transition-colors ${active(href) ? 'bg-tint font-semibold text-primary' : 'hover:bg-tint'}`}>{label}</Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2">
          <button className="btn btn-sm lg:!hidden" aria-label="Цэс" onClick={() => setMobile(true)}><Menu size={17} /></button>
          <button className="btn btn-sm !hidden lg:!inline-flex" aria-label="Хажуугийн цэс хураах" onClick={() => { write('admin.collapsed', collapsed ? '0' : '1'); setCollapsed(!collapsed) }}><PanelLeft size={17} /></button>
          <p className="hidden text-xs text-muted md:block">{crumbs.join(' / ')}</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {top}
            {poll && <Poller />}
            <button className="btn btn-sm" aria-label="Өнгөний горим" onClick={() => { write('admin.dark', dark ? '0' : '1'); setDark(!dark) }}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
            {user}
          </div>
        </header>
        <main className="enter p-4 md:p-6" key={path}>{children}</main>
      </div>
    </div>
  )
}

/** Polls for new notifications (works through any proxy, unlike a long-lived stream). */
function Poller() {
  const router = useRouter()
  const [unread, setUnread] = useState(0)
  const [sound, setSound] = useState(false)
  const last = useRef<string | null>(null)
  const soundRef = useRef(false)
  useEffect(() => { const on = read('admin.sound') === '1'; setSound(on); soundRef.current = on }, [])
  useEffect(() => {
    const tick = async () => {
      if (document.hidden) return
      const res = await fetch('/api/v1/admin/poll', { cache: 'no-store' }).catch(() => null)
      if (!res?.ok) return
      const d = (await res.json()) as { unread: number; latest: string | null }
      setUnread(d.unread)
      if (last.current !== null && d.latest && d.latest !== last.current) {
        if (soundRef.current) beep()
        router.refresh()
      }
      last.current = d.latest ?? ''
    }
    void tick()
    const t = setInterval(tick, 20_000)
    return () => clearInterval(t)
  }, [router])
  return (
    <>
      <button className="btn btn-sm" aria-label="Шинэ захиалгын дуу" aria-pressed={sound} onClick={() => { const on = !sound; setSound(on); soundRef.current = on; write('admin.sound', on ? '1' : '0'); if (on) beep() }}>
        {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
      <Link href="/admin/notifications" className="btn btn-sm relative" aria-label={`Мэдэгдэл, ${unread} уншаагүй`}>
        <Bell size={16} />{unread > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-white">{unread > 99 ? '99+' : unread}</span>}
      </Link>
    </>
  )
}

function beep() {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain).connect(ctx.destination)
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)
    osc.start()
    osc.stop(ctx.currentTime + 0.35)
  } catch { /* audio blocked until the user interacts */ }
}
