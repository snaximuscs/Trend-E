import { NextResponse, type NextRequest } from 'next/server'

// Storefront paths served at the domain root belong to the primary store.
const SHOP = new Set([
  '', 'products', 'product', 'category', 'brand', 'search', 'new-arrivals', 'best-sellers', 'discounts', 'cart', 'checkout',
  'wishlist', 'account', 'orders', 'track', 'contact', 'about', 'faq', 'privacy', 'terms', 'returns',
])

export function proxy(req: NextRequest) {
  const url = req.nextUrl.clone()
  const parts = url.pathname.split('/').slice(1)
  const primary = process.env.DEFAULT_STORE_SLUG || 'trend-shop'

  if (parts[0] === 's') return new NextResponse(null, { status: 404 })

  if (parts[0] === 'store' && parts[1]) {
    const [, slug, ...rest] = parts
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) return new NextResponse(null, { status: 404 })
    if (rest[0] === 'admin') {
      url.pathname = `/${rest.join('/')}`
      const res = NextResponse.redirect(url)
      // only a preference: every admin page re-checks membership
      res.cookies.set('ts_admin_store', slug, { httpOnly: true, sameSite: 'lax', path: '/' })
      return res
    }
    url.pathname = `/s/${[slug, ...rest].join('/')}`
    return NextResponse.rewrite(url)
  }

  if (SHOP.has(parts[0])) {
    url.pathname = `/s/${primary}${url.pathname === '/' ? '' : url.pathname}`
    return NextResponse.rewrite(url)
  }
  return NextResponse.next()
}

export const config = { matcher: ['/((?!_next/|assets/|media/|favicon|robots.txt|sitemap.xml).*)'] }
