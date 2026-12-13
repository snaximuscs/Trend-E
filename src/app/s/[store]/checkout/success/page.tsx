import { redirect } from 'next/navigation'
import { base } from '@/lib/web'

export default async function Success({ params, searchParams }: { params: Promise<{ store: string }>; searchParams: Promise<{ token?: string }> }) {
  const { store } = await params
  const token = (await searchParams).token
  redirect(token && /^[\w-]+$/.test(token) ? `${base(store)}/track/${token}?new=1` : `${base(store)}/track`)
}
