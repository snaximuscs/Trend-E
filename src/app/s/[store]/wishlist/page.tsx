import { db } from '@/lib/db'
import { base, getStore, requireUser } from '@/lib/web'
import { cardInclude, ProductGrid, visible } from '@/components/catalog'
import { Empty } from '@/components/ui'

export const metadata = { title: 'Хадгалсан бараа', robots: { index: false } }

export default async function Wishlist({ params }: { params: Promise<{ store: string }> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  const user = await requireUser(`${base(slug)}/wishlist`)
  const ids = (await db.wishlistItem.findMany({ where: { storeId: store.id, userId: user.id } })).map((w) => w.productId)
  const products = await db.product.findMany({ where: { AND: [visible(store.id), { id: { in: ids } }] }, include: cardInclude, take: 100 })
  return (
    <div className="wrap py-6">
      <h1 className="mb-4">Хадгалсан бараа</h1>
      {products.length ? <ProductGrid slug={slug} products={products} /> : <Empty>Хадгалсан бараа алга.</Empty>}
    </div>
  )
}
