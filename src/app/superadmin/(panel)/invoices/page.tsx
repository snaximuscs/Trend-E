import { requireSuper } from '@/lib/web'
import { InvoiceTable } from '@/components/invoice-table'

export default async function Page() {
  await requireSuper()
  return <InvoiceTable paidOnly={false} />
}
