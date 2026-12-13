import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { LogTable } from '@/components/log-table'
import { PageHead, pageOf } from '@/components/ui'

export default async function Logs({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireSuper()
  const page = pageOf((await searchParams).page)
  const [total, rows] = await Promise.all([db.auditLog.count(), db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 })])
  return <><PageHead title="Аудит лог" /><LogTable rows={rows} page={page} total={total} path="/superadmin/logs" /></>
}
