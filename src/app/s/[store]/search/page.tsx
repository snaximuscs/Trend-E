import { Catalog, type Search } from '@/components/catalog'
import { getStore } from '@/lib/web'

export const metadata = { title: 'Хайлт' }

export default async function Page({ params, searchParams }: { params: Promise<{ store: string }>; searchParams: Promise<Search> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  return <Catalog slug={slug} storeId={store.id} title="Хайлт" path="/search" search={await searchParams} />
}
