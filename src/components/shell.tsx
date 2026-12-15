'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BadgePercent, Bell, Boxes, Building2, ChartColumn, CircleDollarSign, ClipboardList, CreditCard, Factory, FileText, FolderTree, Gauge,
  Image as ImageIcon, KeyRound, Landmark, LayoutDashboard, Megaphone, Menu, MessageSquare, Moon, Package, PanelLeft, Settings, ShieldCheck,
  ShoppingBag, Store, Sun, Tag, Ticket, Truck, Undo2, UserCog, Users, Volume2, VolumeX, Warehouse, Wallet, MapPin, Map as MapIcon, Layers, Activity, MessageSquareLock,
} from 'lucide-react'

export type NavGroup = { title?: string; items: [href: string, label: string][] }

// one icon per page, keyed by the last path segment (shared by store admin and superadmin)
const ICON: Record<string, typeof Tag> = {
  dashboard: LayoutDashboard, orders: ClipboardList, payments: CreditCard, refunds: Undo2, delivery: Truck, products: Package,
  categories: FolderTree, brands: Tag, inventory: Boxes, warehouses: Warehouse, suppliers: Factory, 'purchase-orders': FileText,
  customers: Users, reviews: MessageSquare, discounts: BadgePercent, coupons: Ticket, banners: ImageIcon, analytics: ChartColumn,
  employees: UserCog, roles: KeyRound, logs: Activity, notifications: Bell, settings: Settings, 'bank-accounts': Landmark,
  zones: MapIcon, pickup: MapPin, subscription: Wallet, stores: Store, users: Users, administrators: ShieldCheck, announcements: Megaphone,
  subscriptions: Layers, plans: Layers, invoices: CircleDollarSign, system: Gauge, platform: Building2, integrations: MessageSquareLock,
}

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

export function Shell({ nav, brand, user, top, poll, children }: {
  nav: NavGroup[]; brand: string; user: ReactNode; top?: ReactNode; poll?: boolean; children: ReactNode
}) {
  const path = usePathname()
  const [mobile, setMobile] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [dark, setDark] = useState(true)
  useEffect(() => {
    setCollapsed(read('admin.collapsed') === '1')
    // dark unless the admin switched it off
    setDark(read('admin.dark') !== '0')
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    return () => document.documentElement.classList.remove('dark')
  }, [dark])
  useEffect(() => setMobile(false), [path])
  const crumbs = path.split('/').filter(Boolean)
  const hrefs = nav.flatMap((g) => g.items.map(([h]) => h))
  const matches = (href: string) => path === href || path.startsWith(`${href}/`)
  const active = (href: string) => matches(href) && !hrefs.some((h) => h.length > href.length && h.startsWith(`${href}/`) && matches(h))

  return (
    <div className="admin min-h-screen lg:flex">
      {mobile && <button className="fixed inset-0 z-30 bg-black/40 lg:hidden" aria-label="Цэс хаах" onClick={() => setMobile(false)} />}
      <aside className={`grain no-print fixed inset-y-0 left-0 z-40 w-64 shrink-0 overflow-y-auto bg-[var(--ink)] p-3 text-white/70 transition-transform duration-500 ease-[var(--ease)] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobile ? 'translate-x-0' : '-translate-x-full'} ${collapsed ? 'lg:hidden' : ''}`}>
        <p className="display relative z-10 flex items-center gap-2.5 px-2 py-3 text-base font-extrabold text-white">
          <span className="grid size-9 shrink-0 -rotate-6 place-items-center rounded-xl bg-primary shadow-[3px_3px_0_var(--lime)]"><ShoppingBag size={18} /></span>
          <span className="truncate">{brand}</span>
        </p>
        <nav aria-label="Удирдлагын цэс">
          {nav.map((g, i) => (
            <div key={i} className="relative z-10 mt-4">
              {g.title && <p className="px-3 pb-1.5 text-[10px] font-bold tracking-[0.18em] text-white/35 uppercase">{g.title}</p>}
              {g.items.map(([href, label]) => {
                const Icon = ICON[href.split('/').pop() ?? ''] ?? Tag
                const on = active(href)
                return (
                  <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-300 ease-[var(--ease)] ${on ? 'bg-[var(--lime)] font-bold text-[var(--ink)]' : 'hover:translate-x-1 hover:bg-white/8 hover:text-white'}`}>
                    <Icon size={17} strokeWidth={1.8} className={`shrink-0 transition-transform duration-300 ${on ? '' : 'group-hover:scale-110'}`} /><span className="truncate">{label}</span>
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-[color-mix(in_srgb,var(--bg)_80%,transparent)] px-4 py-2.5 backdrop-blur-xl md:px-6">
          <button className="btn btn-sm lg:!hidden" aria-label="Цэс" onClick={() => setMobile(true)}><Menu size={17} /></button>
          <button className="btn btn-sm !hidden lg:!inline-flex" aria-label="Хажуугийн цэс хураах" onClick={() => { write('admin.collapsed', collapsed ? '0' : '1'); setCollapsed(!collapsed) }}><PanelLeft size={17} /></button>
          <p className="hidden text-xs font-semibold tracking-wide text-muted uppercase md:block">{crumbs.join('  /  ')}</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {top}
            {poll && <Poller />}
            <button className="btn btn-sm" aria-label="Өнгөний горим" onClick={() => { write('admin.dark', dark ? '0' : '1'); setDark(!dark) }}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
            {user}
          </div>
        </header>
        <main className="rise p-4 md:p-8" key={path}>{children}</main>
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
        <Bell size={16} />{unread > 0 && <span className="absolute -top-1.5 -right-1.5 animate-[pop_.4s_var(--spring)] rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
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
