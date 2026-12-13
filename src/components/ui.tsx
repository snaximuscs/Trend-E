import Link from 'next/link'
import type { ReactNode } from 'react'
import { fulfillmentStatus, orderStatus, paymentStatus } from '@/locales/mn'

export function Badge({ kind, value }: { kind: 'order' | 'payment' | 'fulfillment'; value: string }) {
  const dict = { order: orderStatus, payment: paymentStatus, fulfillment: fulfillmentStatus }[kind]
  const tone = ['COMPLETED', 'PAID', 'DELIVERED', 'PICKED_UP'].includes(value) ? 'badge-ok'
    : ['CANCELLED', 'UNPAID', 'FAILED', 'DELIVERY_FAILED'].includes(value) ? 'badge-bad'
    : ['PENDING', 'PARTIALLY_PAID', 'RETURNED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(value) ? 'badge-warn' : ''
  return <span className={`badge ${tone}`}>{dict[value] ?? value}</span>
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1>{title}</h1>
      {children && <div className="no-print flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function Pager({ page, total, size, path, params = {} }: {
  page: number; total: number; size: number; path: string; params?: Record<string, string | undefined>
}) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (pages < 2) return null
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...params, page: String(p) }).filter((e): e is [string, string] => !!e[1]))
    return `${path}?${q}`
  }
  return (
    <nav aria-label="Хуудаслалт" className="no-print mt-5 flex items-center justify-center gap-3 text-sm">
      {page > 1 && <Link className="btn btn-sm" href={href(page - 1)}>Өмнөх</Link>}
      <span className="text-muted">{page} / {pages} · нийт {total}</span>
      {page < pages && <Link className="btn btn-sm" href={href(page + 1)}>Дараах</Link>}
    </nav>
  )
}

export const pageOf = (v: string | undefined) => Math.max(1, Math.min(10_000, Number(v) || 1))
