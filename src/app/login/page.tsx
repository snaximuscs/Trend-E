import { LoginCard } from '@/components/login'
export const metadata = { title: 'Нэвтрэх', robots: { index: false } }
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const q = await searchParams
  return <LoginCard title="Нэвтрэх" next={q.next ?? '/account'} notice={q.reset ? 'Нууц үг шинэчлэгдлээ. Нэвтэрнэ үү.' : undefined} />
}
