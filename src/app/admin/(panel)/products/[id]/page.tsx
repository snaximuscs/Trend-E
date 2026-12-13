import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { base, requireAdmin } from '@/lib/web'
import { variantLabel } from '@/modules/products/service'
import { ActionForm, Submit } from '@/components/forms'
import { ImageManager } from '@/components/image-manager'
import { ProductFields } from '@/components/product-fields'
import { PageHead } from '@/components/ui'
import { arrangeImages, productOp, removeImage, saveProductAction, uploadImages, variantAction } from '../actions'

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin('products.view')
  const id = (await params).id
  const p = await db.product.findFirst({
    where: { id, storeId: ctx.storeId },
    include: { images: { orderBy: { sortOrder: 'asc' } }, variants: { include: { inventory: true }, orderBy: { sku: 'asc' } } },
  })
  if (!p) notFound()
  const [categories, brands] = await Promise.all([
    db.category.findMany({ where: { storeId: ctx.storeId }, orderBy: { name: 'asc' } }),
    db.brand.findMany({ where: { storeId: ctx.storeId }, orderBy: { name: 'asc' } }),
  ])
  const edit = ctx.can('products.update')
  const sid = ctx.storeId
  const variantForm = (v?: (typeof p.variants)[number]) => (
    <ActionForm action={variantAction.bind(null, sid, id, v?.id ?? null)} reset={!v} className="grid gap-2 sm:grid-cols-4">
      {([['sku', 'SKU'], ['barcode', 'Баркод'], ['color', 'Өнгө'], ['size', 'Хэмжээ'], ['option', 'Материал / загвар / багтаамж']] as const).map(([k, l]) => <label key={k} className="label">{l}<input className="input" name={k} defaultValue={v?.[k] ?? ''} /></label>)}
      <label className="label">Тусдаа үнэ ₮<input className="input" type="number" min={0} name="price" defaultValue={v?.price ?? ''} /></label>
      <label className="label">Өртөг ₮<input className="input" type="number" min={0} name="cost" defaultValue={v?.cost ?? ''} /></label>
      {v && <label className="label">Хувилбарын зураг<select className="input" name="imageId" defaultValue={v.imageId ?? ''}><option value="">—</option>{p.images.map((i, n) => <option key={i.id} value={i.mediaId}>{n + 1}-р зураг</option>)}</select></label>}
      <label className="check"><input type="checkbox" name="active" defaultChecked={v?.active ?? true} />Идэвхтэй</label>
      <div className="flex items-end"><Submit className="btn">{v ? 'Хадгалах' : 'Хувилбар нэмэх'}</Submit></div>
    </ActionForm>
  )
  return (
    <>
      <PageHead title={p.name}>
        {p.status === 'ACTIVE' && <Link className="btn" target="_blank" href={`${base(ctx.store.slug)}/product/${p.slug}`}>Дэлгүүрт харах</Link>}
        <ActionForm action={productOp.bind(null, sid, id)} confirm="Үргэлжлүүлэх үү?" className="flex gap-2">
          {ctx.can('products.create') && <Submit className="btn" name="op" value="duplicate">Хуулах</Submit>}
          {ctx.can('products.delete') && <Submit className="btn btn-danger" name="op" value={p.status === 'ARCHIVED' ? 'restore' : 'archive'}>{p.status === 'ARCHIVED' ? 'Сэргээх' : 'Архивлах'}</Submit>}
        </ActionForm>
      </PageHead>
      <div className="grid max-w-5xl gap-4">
        {edit && <ImageManager images={p.images.map((i) => ({ id: i.id, mediaId: i.mediaId }))} upload={uploadImages.bind(null, sid, id)} arrange={arrangeImages.bind(null, sid, id)} remove={removeImage.bind(null, sid)} />}
        <ActionForm key={p.updatedAt.getTime()} action={saveProductAction.bind(null, sid, id)} className="card grid gap-3">
          <h2>Үндсэн мэдээлэл</h2>
          <ProductFields p={p} categories={categories} brands={brands} />
          {edit && <div><Submit>Хадгалах</Submit></div>}
        </ActionForm>
        <section className="card grid gap-3">
          <h2>Хувилбар ба үлдэгдэл</h2>
          {p.variants.map((v) => (
            <details key={v.id} className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-sm"><b>{v.sku}</b> {variantLabel(v)} · үлдэгдэл {v.inventory.reduce((a, i) => a + i.quantity, 0)} · нөөцөлсөн {v.inventory.reduce((a, i) => a + i.reserved, 0)} {!v.active && '· идэвхгүй'}</summary>
              <div className="mt-3">{edit && variantForm(v)}<Link className="mt-2 inline-block text-sm text-primary" href={`/admin/inventory?variant=${v.id}`}>Үлдэгдэл залруулах</Link></div>
            </details>
          ))}
          {edit && <details><summary className="btn list-none">Шинэ хувилбар</summary><div className="mt-3">{variantForm()}</div></details>}
        </section>
      </div>
    </>
  )
}
