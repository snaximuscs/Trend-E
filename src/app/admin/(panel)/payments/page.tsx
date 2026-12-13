import { requireAdmin } from '@/lib/web'
import { PaymentList } from '@/components/payment-list'

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; method?: string; page?: string }> }) {
  return <PaymentList ctx={await requireAdmin('payments.view')} type="PAYMENT" search={await searchParams} />
}
