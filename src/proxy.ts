import { NextResponse } from 'next/server'

// /s/... is the internal storefront tree, reached only through the rewrites in next.config.ts.
export function proxy() {
  return new NextResponse(null, { status: 404 })
}

export const config = { matcher: ['/s/:path*'] }
