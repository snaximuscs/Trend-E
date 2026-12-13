# Architecture

```
Browser → Cloudflare → cloudflared → Nginx (ISPConfig, :80) → Next.js 127.0.0.1:3000 → MariaDB
                                                                      ├─ local uploads (public/private)
                                              BullMQ worker ←─ Redis ─┘→ SMTP / Telegram / QPay
```

## Layers
- `src/modules/*` business services. Framework-free, take `storeId` and an `Actor`, covered by tests.
- `src/app/*` pages and Server Actions. Authorization helpers live in `src/lib/web.ts`.
- `src/workers` notification delivery, reservation expiry, QPay reconciliation, cleanup.
- `prisma/` schema and migration.

## Routing
`next.config.ts` rewrites root storefront paths to `/s/<primary>/…` and `/store/<slug>/…` to `/s/<slug>/…`. `src/proxy.ts` blocks direct `/s/…` access. The primary slug (`DEFAULT_STORE_SLUG`) is read at **build** time.

## Tenancy
Every store-owned row has `storeId`. A request's store comes from the URL (storefront) or the caller's membership (admin); a store id from the browser is only used to look up the caller's own membership. References (category, variant, zone…) are checked against the same store.

## Consistency
- Stock changes are conditional updates with a movement row; orders reserve stock and settle it on completion or cancellation.
- Order numbers come from a per-store counter row; checkout is idempotent.
- Orders carry `version` for optimistic concurrency; paid/refunded totals are derived from payment rows.
