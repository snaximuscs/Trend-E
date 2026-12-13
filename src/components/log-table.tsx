import { dateTime } from '@/lib/format'
import { Empty, Pager } from './ui'

type Row = { id: string; createdAt: Date; actorName?: string | null; action: string; entity: string | null; detail: unknown; ip: string | null }

export function LogTable({ rows, page, total, path }: { rows: Record<string, any>[]; page: number; total: number; path: string }) {
  return (
    <>
      <div className="card scroll !p-2">
        {!rows.length ? <Empty>Бичлэг алга.</Empty> : (
          <table className="table"><thead><tr><th>Огноо</th><th>Хэн</th><th>Үйлдэл</th><th>Объект</th><th>Дэлгэрэнгүй</th><th>IP</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{dateTime(r.createdAt)}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.entity}</td><td className="max-w-md break-all text-xs text-muted">{String(r.detail ?? '').slice(0, 240)}</td><td>{r.ip}</td></tr>)}</tbody></table>
        )}
      </div>
      <Pager page={page} total={total} size={50} path={path} />
    </>
  )
}
