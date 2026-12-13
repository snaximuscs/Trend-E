import { Catalog, type Search } from '@/components/catalog'
import { getStore } from '@/lib/web'

export const metadata = { title: 'Хямдралтай бараа' }

export default async function Page({ params, searchParams }: { params: Promise<{ store: string }>; searchParams: Promise<Search> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  return <Catalog slug={slug} storeId={store.id} title="Хямдралтай бараа" path="/discounts" search={await searchParams} fixed={{ sale: '1' }} />
}
