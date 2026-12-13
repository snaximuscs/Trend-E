import type { MetadataRoute } from 'next'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/superadmin', '/api/', '/account', '/orders', '/cart', '/checkout', '/track', '/wishlist', '/login', '/register', '/saas/onboarding'] },
    sitemap: `${env.appUrl}/sitemap.xml`,
  }
}
