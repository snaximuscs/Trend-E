import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { base, requireSuper } from '@/lib/web'
import { date, money } from '@/lib/format'
import { storeStatus } from '@/locales/mn'
import { usage } from '@/modules/subscriptions/service'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { storeOp } from '../../actions'

export default async function StorePage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireSuper()
  const s = await db.store.findUnique({ where: { id: (await params).id }, include: { subscription: { include: { plan: true } }, members: { include: { user: true, role: true } } } })
  if (!s) notFound()
  const [used, plans, value] = await Promise.all([usage(s.id), db.subscriptionPlan.findMany({ orderBy: { priceMonthly: 'asc' } }), db.order.aggregate({ where: { storeId: s.id, status: { notIn: ['CANCELLED', 'RETURNED'] } }, _sum: { total: true } })])
  const action = storeOp.bind(null, s.id)
  const mine = s.members.find((m) => m.userId === user.id)
  return (
    <>
      <PageHead title={s.name}><Link className="btn" target="_blank" href={base(s.slug) || '/'}>Дэлгүүр харах</Link></PageHead>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card text-sm">
          <h2 className="mb-2">Мэдээлэл</h2>
          <p>Холбоос: {s.slug} · Төлөв: {storeStatus[s.status]} · Үүссэн: {date(s.createdAt)}</p>
          <p>Багц: {s.subscription?.plan.name} · дуусах: {s.subscription?.endsAt ? date(s.subscription.endsAt) : 'хугацаагүй'}</p>
          <p>Бараа {used.products} · Ажилтан {used.staff} · Энэ сарын захиалга {used.orders} · Зай {used.storageMb} MB</p>
          <p>Захиалгын нийт дүн: {money(value._sum.total ?? 0)}</p>
          <ActionForm action={action} confirm="Дэлгүүрийн төлөв өөрчлөх үү?" className="mt-3 flex flex-wrap gap-2">
            {s.status !== 'ACTIVE' && <Submit className="btn btn-primary" name="op" value="ACTIVE">Идэвхжүүлэх</Submit>}
            {s.status === 'ACTIVE' && <Submit className="btn btn-danger" name="op" value="SUSPENDED">Түдгэлзүүлэх</Submit>}
            {s.status !== 'ARCHIVED' && <Submit className="btn btn-danger" name="op" value="ARCHIVED">Архивлах</Submit>}
          </ActionForm>
        </section>
        <section className="card grid content-start gap-3">
          <h2>Багц</h2>
          <ActionForm action={action} confirm="Багцыг идэвхжүүлэх үү?" className="flex flex-wrap gap-2">
            <input type="hidden" name="op" value="plan" />
            <select className="input !w-48" name="plan" defaultValue={s.subscription?.plan.key} aria-label="Багц">{plans.map((p) => <option key={p.id} value={p.key}>{p.name}</option>)}</select>
            <select className="input !w-32" name="cycle" aria-label="Хугацаа"><option value="MONTHLY">1 сар</option><option value="YEARLY">1 жил</option></select>
            <Submit>Идэвхжүүлэх / сунгах</Submit>
          </ActionForm>
          <h2>Эзэмшил шилжүүлэх</h2>
          <ActionForm action={action} confirm="Эзэмшлийг шилжүүлэх үү?" className="flex gap-2">
            <input type="hidden" name="op" value="transfer" />
            <input className="input" type="email" name="email" placeholder="Шинэ эзэмшигчийн и-мэйл" required aria-label="И-мэйл" />
            <Submit className="btn">Шилжүүлэх</Submit>
          </ActionForm>
        </section>
        <section className="card text-sm">
          <h2 className="mb-2">Гишүүд</h2>
          {s.members.map((m) => <p key={m.id} className="border-b border-line py-1">{m.user.name} · {m.user.email} · {m.role.name}</p>)}
        </section>
        <section className="card grid content-start gap-2">
          <h2>Дэмжлэгийн нэвтрэлт</h2>
          <p className="text-sm text-muted">Өөрийгөө админ эрхээр түр нэмнэ. Үйлдэл бүр таны нэрээр бүртгэгдэж, дэлгүүрт мэдэгдэнэ.</p>
          {!mine ? (
            <ActionForm action={action} className="flex gap-2"><input type="hidden" name="op" value="support" /><input className="input" name="reason" placeholder="Шалтгаан" required aria-label="Шалтгаан" /><Submit className="btn">Эрх авах</Submit></ActionForm>
          ) : mine.role.key !== 'STORE_OWNER' && (
            <ActionForm action={action}><Submit className="btn btn-danger" name="op" value="support-end">Эрхээ дуусгах</Submit></ActionForm>
          )}
        </section>
      </div>
    </>
  )
}
