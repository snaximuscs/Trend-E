import { LoginCard } from '@/components/login'
export const metadata = { title: 'Платформын удирдлага', robots: { index: false } }
export default function Page() {
  return <LoginCard admin title="Платформын удирдлага" next="/superadmin/dashboard" />
}
