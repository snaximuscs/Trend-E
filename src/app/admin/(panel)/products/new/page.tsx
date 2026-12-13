import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/web'
import { ActionForm, Submit } from '@/components/forms'
import { ProductFields } from '@/components/product-fields'
import { PageHead } from '@/components/ui'
import { saveProductAction } from '../actions'

export default async function NewProduct() {
  const ctx = await requireAdmin('products.create')
  const [categories, brands] = await Promise.all([
    db.category.findMany({ where: { storeId: ctx.storeId }, orderBy: { name: 'asc' } }),
    db.brand.findMany({ where: { storeId: ctx.storeId }, orderBy: { name: 'asc' } }),
  ])
  return (
    <>
      <PageHead title="Бараа нэмэх" />
      <ActionForm action={saveProductAction.bind(null, ctx.storeId, null)} className="card grid max-w-4xl gap-3">
        <ProductFields p={null} categories={categories} brands={brands} />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="label">SKU (хоосон бол автомат)<input className="input" name="sku" /></label>
          <label className="label">Эхний үлдэгдэл<input className="input" type="number" name="stock" min={0} defaultValue={0} /></label>
          <label className="label">Өртөг ₮<input className="input" type="number" name="cost" min={0} /></label>
        </div>
        <p className="text-sm text-muted">Зураг болон хувилбарыг хадгалсны дараа нэмнэ.</p>
        <div><Submit>Хадгалах</Submit></div>
      </ActionForm>
    </>
  )
}
