import { redirect } from 'next/navigation'
import { LoginCard } from '@/components/login'
import { currentUser, safeNext } from '@/lib/web'

export const metadata = { title: 'Нэвтрэх', robots: { index: false } }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const q = await searchParams
  const next = safeNext(q.next ?? '/account')
  // already signed in: nothing to do here
  if (await currentUser()) redirect(next)
  return <LoginCard title="Нэвтрэх" next={next} notice={q.reset ? 'Нууц үг шинэчлэгдлээ. Нэвтэрнэ үү.' : undefined} />
}
