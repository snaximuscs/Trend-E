import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { PageHead, pageOf } from '@/components/ui'
import { LogTable } from '@/components/log-table'

export default async function Logs({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const ctx = await requireAdmin('logs.view')
  const page = pageOf((await searchParams).page)
  const where = { storeId: ctx.storeId }
  const [total, rows] = await Promise.all([db.auditLog.count({ where }), db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 })])
  return <><PageHead title="Үйлдлийн түүх" /><LogTable rows={rows} page={page} total={total} path="/admin/logs" /></>
}
