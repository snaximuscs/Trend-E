import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { base, currentUser, safeNext, verifiedPhone } from '@/lib/web'
import { PhoneVerify } from '@/components/phone-verify'

export const metadata = { title: 'Утас баталгаажуулах', robots: { index: false } }

export default async function VerifyPhone({ params, searchParams }: { params: Promise<{ store: string }>; searchParams: Promise<{ next?: string; change?: string }> }) {
  const { store: slug } = await params
  const q = await searchParams
  const next = safeNext(q.next ?? '', `${base(slug)}/account`)
  const user = await currentUser()
  // already proven: nothing to do, unless the visitor asked to switch numbers
  if (!q.change && (await verifiedPhone(user))) redirect(next)

  return (
    <div className="wrap grid max-w-md gap-5 py-10">
      <div className="grid justify-items-center gap-3 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-lime text-night"><ShieldCheck size={26} /></span>
        <p className="num">НЭГ АЛХАМ ҮЛДЛЭЭ</p>
        <h1 className="!text-3xl font-extrabold">Утасаа баталгаажуулна уу</h1>
        <p className="text-sm text-muted">Захиалга хийх, захиалгаа утасны дугаараар шалгахад баталгаажсан дугаар шаардлагатай.</p>
      </div>
      <div className="panel p-6"><PhoneVerify next={next} phone={user?.phone ?? ''} /></div>
    </div>
  )
}
