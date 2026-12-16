import os from 'node:os'
import { smtpConfig } from '@/modules/platform/integrations'
import { db } from '@/lib/db'
import { requireSuper } from '@/lib/web'
import { env } from '@/lib/env'
import { dateTime } from '@/lib/format'
import { health } from '@/modules/platform/health'
import { PageHead } from '@/components/ui'

export default async function System() {
  await requireSuper()
  const [h, failed, pending, storage, beat] = await Promise.all([
    health(),
    db.outboxJob.findMany({ where: { status: 'FAILED' }, orderBy: { createdAt: 'desc' }, take: 20 }),
    db.outboxJob.count({ where: { status: 'PENDING' } }),
    db.mediaFile.aggregate({ _sum: { size: true } }),
    db.platformSetting.findUnique({ where: { key: 'worker.heartbeat' } }),
  ])
  const rows: [string, string][] = [
    ['Өгөгдлийн сан', h.database], ['Redis', h.redis], ['Ажлын процесс (worker)', beat ? `сүүлд ${dateTime(new Date(beat.value))}` : 'хариу алга'],
    ['SMTP', (await smtpConfig()).host ? 'тохируулсан' : 'тохируулаагүй'], ['Telegram', env.telegram().enabled ? 'асаалттай' : 'унтраалттай'],
    ['Хүлээгдэж буй мэдэгдэл', String(pending)], ['Оруулсан файл', `${Math.round((storage._sum.size ?? 0) / 1048576)} MB`],
    ['Node', process.version], ['Ажилласан хугацаа', `${Math.round(process.uptime() / 3600)} цаг`], ['Санах ой', `${Math.round(process.memoryUsage().rss / 1048576)} MB / чөлөөтэй ${Math.round(os.freemem() / 1048576)} MB`],
  ]
  return (
    <>
      <PageHead title="Системийн төлөв" />
      <div className="card"><table className="table"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table></div>
      {failed.length > 0 && <div className="card mt-4 text-sm"><h2 className="mb-2">Амжилтгүй болсон илгээлт</h2>{failed.map((f) => <p key={f.id}>{dateTime(f.createdAt)} · {f.channel} · {f.lastError}</p>)}</div>}
    </>
  )
}
