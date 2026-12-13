import Link from 'next/link'
import { verifyEmail } from '@/modules/auth/service'

export const metadata = { title: 'И-мэйл баталгаажуулах', robots: { index: false }, referrer: 'no-referrer' }

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const ok = await verifyEmail((await searchParams).token ?? '').then(() => true, () => false)
  return (
    <main className="empty">
      <h1>{ok ? 'И-мэйл баталгаажлаа' : 'Холбоос хүчингүй байна'}</h1>
      <Link className="btn btn-primary mt-4" href="/account">Миний бүртгэл</Link>
    </main>
  )
}
