import Link from 'next/link'
import { base, CART_COOKIE, currentUser, getCookie, getStore } from '@/lib/web'
import { money } from '@/lib/format'
import { cartView, findCart } from '@/modules/cart/service'
import { CartLines } from '@/components/cart-lines'
import { ActionForm, Submit } from '@/components/forms'
import { Empty } from '@/components/ui'
import { setCoupon } from '../actions'

export const metadata = { title: 'Сагс', robots: { index: false } }

export default async function CartPage({ params }: { params: Promise<{ store: string }> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  const cart = await findCart(store.id, await getCookie(`${CART_COOKIE}_${store.id}`), (await currentUser())?.id)
  const view = cart ? await cartView(store.id, cart.id) : null
  const b = base(slug)
  return (
    <div className="wrap py-6">
      <h1 className="mb-4">Сагс</h1>
      {!view?.lines.length && !view?.saved.length ? <Empty>Таны сагс хоосон байна.<br /><Link className="btn btn-primary mt-3" href={`${b}/products`}>Бараа үзэх</Link></Empty> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="grid h-fit gap-4">
            {view.lines.length > 0 && <div className="card"><CartLines slug={slug} lines={view.lines} /></div>}
            {view.saved.length > 0 && <div className="card"><h2>Дараа авах</h2><CartLines slug={slug} lines={view.saved} saved /></div>}
          </div>
          <aside className="card grid h-fit gap-3">
            <div className="flex justify-between text-lg"><b>Барааны дүн</b><b>{money(view.subtotal)}</b></div>
            <ActionForm action={setCoupon.bind(null, slug)} className="flex flex-wrap gap-2">
              <input className="input !w-auto flex-1" name="coupon" defaultValue={cart!.coupon ?? ''} placeholder="Купон код" aria-label="Купон код" />
              <Submit className="btn">Хэрэглэх</Submit>
            </ActionForm>
            {cart!.coupon && <p className="text-sm text-ok">Купон: {cart!.coupon} (хоосон болгож дарвал хасна)</p>}
            <p className="text-sm text-muted">Хүргэлтийн төлбөр захиалга хийх үед тооцогдоно.</p>
            {view.lines.length > 0 && <Link className="btn btn-primary" href={`${b}/checkout`}>Захиалах</Link>}
          </aside>
        </div>
      )}
    </div>
  )
}
