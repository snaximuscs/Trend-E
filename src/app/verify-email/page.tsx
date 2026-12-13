import Link from 'next/link'
import { CircleCheck, CircleX } from 'lucide-react'
import { verifyEmail } from '@/modules/auth/service'
import { AuthCard, AuthShell, authSubmit } from '@/components/login'

export const metadata = { title: 'И-мэйл баталгаажуулах', robots: { index: false }, referrer: 'no-referrer' }

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const ok = await verifyEmail((await searchParams).token ?? '').then(() => true, () => false)
  return (
    <AuthShell headline={ok ? <>Бүгд<br /><span className="text-[var(--lime)]">бэлэн.</span></> : <>Холбоос<br /><span className="text-[var(--lime)]">хуучирсан.</span></>}>
      <AuthCard title={ok ? 'И-мэйл баталгаажлаа' : 'Холбоос хүчингүй байна'} lead={ok ? undefined : 'Миний бүртгэл хэсгээс шинэ холбоос илгээнэ үү.'}>
        <span className={`grid size-14 place-items-center rounded-full ${ok ? 'bg-[var(--lime)] text-[var(--ink)]' : 'bg-tint text-bad'}`}>{ok ? <CircleCheck size={28} /> : <CircleX size={28} />}</span>
        <Link className={authSubmit} href="/account">Миний бүртгэл</Link>
      </AuthCard>
    </AuthShell>
  )
}
