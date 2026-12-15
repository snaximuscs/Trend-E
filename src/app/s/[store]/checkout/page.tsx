import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { base, CART_COOKIE, currentUser, getCookie, getStore, verifiedPhone, verifyHref } from '@/lib/web'
import { money } from '@/lib/format'
import { randomToken } from '@/lib/crypto'
import { cartView, findCart } from '@/modules/cart/service'
import { qpayCreds } from '@/modules/payments/qpay'
import { CheckoutForm } from '@/components/checkout-client'
import { checkout } from '../actions'

export const metadata = { title: 'Захиалга хийх', robots: { index: false } }

export default async function CheckoutPage({ params }: { params: Promise<{ store: string }> }) {
  const { store: slug } = await params
  const store = await getStore(slug)
  const user = await currentUser()
  const cart = await findCart(store.id, await getCookie(`${CART_COOKIE}_${store.id}`), user?.id)
  const view = cart ? await cartView(store.id, cart.id) : null
  if (!view?.count) redirect(`${base(slug)}/cart`)
  // every purchase needs a phone proven by SMS (account or guest)
  const phone = await verifiedPhone(user)
  if (!phone) redirect(verifyHref(`${base(slug)}/checkout`))
  const [providers, zones, pickups, customer, qpay] = await Promise.all([
    db.paymentProvider.findMany({ where: { storeId: store.id, enabled: true } }),
    db.deliveryZone.findMany({ where: { storeId: store.id, active: true }, orderBy: [{ city: 'asc' }, { district: 'asc' }] }),
    db.pickupLocation.findMany({ where: { storeId: store.id, active: true } }),
    // the verified number's customer first: its saved address follows the phone, signed in or not
    db.customer.findFirst({ where: { storeId: store.id, OR: [{ phone }, ...(user ? [{ userId: user.id }] : [])] }, orderBy: { createdAt: 'asc' }, include: { addresses: { take: 1, orderBy: { id: 'desc' } } } }),
    qpayCreds(store.id),
  ])
  const a = customer?.addresses[0]
  const defaults = Object.fromEntries(Object.entries({
    firstName: customer?.firstName ?? user?.name, lastName: customer?.lastName, phone, email: customer?.email ?? user?.email,
    city: a?.city, district: a?.district, khoroo: a?.khoroo, street: a?.street, door: a?.door, address: a?.detail,
  }).filter((e): e is [string, string] => !!e[1]))
  const order = ['QPAY', 'BANK', 'PICKUP', 'COD', 'CASH']
  const methods = providers.map((p) => p.key).filter((k) => k !== 'CASH' && (k !== 'QPAY' || qpay)).sort((x, y) => order.indexOf(x) - order.indexOf(y))

  return (
    <div className="wrap grid max-w-5xl gap-5 py-6 lg:grid-cols-[1fr_300px]">
      <div>
        <h1 className="mb-4">Захиалга хийх</h1>
        {/* one idempotency key per rendered form: double submits return the same order */}
        <CheckoutForm action={checkout.bind(null, slug, randomToken(24))} subtotal={view.subtotal} freeFrom={store.freeShippingFrom} phone={phone} changePhone={`${base(slug)}/verify-phone?change=1&next=${encodeURIComponent(`${base(slug)}/checkout`)}`}
          pickupTime={store.pickupTimeEnabled} methods={methods} zones={zones} pickups={pickups} defaults={defaults} />
      </div>
      <aside className="card h-fit text-sm">
        <h2 className="mb-2">Таны бараа</h2>
        {view.lines.map((l) => <div key={l.variantId} className="flex justify-between gap-3 border-b border-line py-2"><span>{l.name} {l.variant && <span className="text-muted">({l.variant})</span>} × {l.quantity}</span><b className="whitespace-nowrap">{money(l.price * l.quantity)}</b></div>)}
        {cart!.coupon && <p className="mt-2 text-ok">Купон: {cart!.coupon}</p>}
      </aside>
    </div>
  )
}
