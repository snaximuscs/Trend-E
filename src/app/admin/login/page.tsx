import { LoginCard } from '@/components/login'
export const metadata = { title: 'Дэлгүүрийн удирдлага', robots: { index: false } }
export default async function Page({ searchParams }: { searchParams: Promise<{ denied?: string; suspended?: string }> }) {
  const q = await searchParams
  const notice = q.denied ? 'Энэ бүртгэлд дэлгүүрийн эрх алга. Өөр бүртгэлээр нэвтэрнэ үү.' : q.suspended ? 'Дэлгүүр түдгэлзсэн байна.' : undefined
  return <LoginCard admin title="Дэлгүүрийн удирдлага" next="/admin/dashboard" notice={notice} />
}
