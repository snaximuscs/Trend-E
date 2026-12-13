import { requireSuper } from '@/lib/web'
import { UserTable } from '@/components/user-table'

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireSuper()
  return <UserTable admins={false} search={await searchParams} />
}
