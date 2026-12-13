import { notFound, redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { base, getStore, requireUser } from '@/lib/web'

export default async function MyOrder({ params }: { params: Promise<{ store: string; number: string }> }) {
  const { store: slug, number } = await params
  const store = await getStore(slug)
  const user = await requireUser(`${base(slug)}/orders/${number}`)
  // the number is only looked up among the signed-in user's own orders
  const order = await db.order.findFirst({ where: { storeId: store.id, userId: user.id, number } })
  if (!order) notFound()
  redirect(`${base(slug)}/track/${order.trackingToken}`)
}
