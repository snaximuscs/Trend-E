import { Catalog, type Search } from '@/components/catalog'
import { getStore } from '@/lib/web'

export default async function Page({ params, searchParams }: { params: Promise<{ store: string; slug: string }>; searchParams: Promise<Search> }) {
  const { store: s, slug } = await params
  const store = await getStore(s)
  return <Catalog slug={s} storeId={store.id} title="Брэнд" path={`/brand/${slug}`} search={await searchParams} fixed={{ brand: slug }} />
}
