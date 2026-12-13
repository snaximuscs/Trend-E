import type { NextConfig } from 'next'

const dev = process.env.NODE_ENV !== 'production'
const domain = process.env.APP_DOMAIN

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

// Storefront paths served at the domain root belong to the primary store (read at build time).
const primary = process.env.DEFAULT_STORE_SLUG || 'trend-shop'
const SHOP = 'products|product|category|brand|search|new-arrivals|best-sellers|discounts|cart|checkout|wishlist|account|orders|track|contact|about|faq|privacy|terms|returns'
const STORE = '/store/:slug([a-z0-9-]{2,80})'

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['@node-rs/argon2', 'sharp', 'bullmq', 'ioredis', 'exceljs', '@prisma/client'],
  experimental: {
    serverActions: {
      bodySizeLimit: `${Number(process.env.MAX_UPLOAD_SIZE_MB || 10) * 4}mb`,
      // Server Actions compare Origin with the forwarded host behind the tunnel.
      allowedOrigins: domain ? [domain, `www.${domain}`] : undefined,
    },
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: `/s/${primary}` },
        { source: `/:section(${SHOP})/:path*`, destination: `/s/${primary}/:section/:path*` },
        { source: `${STORE}/admin/:path*`, destination: '/store-admin/:slug/:path*' },
        { source: STORE, destination: '/s/:slug' },
        { source: `${STORE}/:path*`, destination: '/s/:slug/:path*' },
      ],
      afterFiles: [],
      fallback: [],
    }
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      ],
    }]
  },
}

export default config
