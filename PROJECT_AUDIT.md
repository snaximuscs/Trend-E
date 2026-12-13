# Audit of the original project (checkpoint commit 327a232)

**Stack:** Vinext (Next-like runtime) on Cloudflare Workers with D1, deployed through OpenAI Sites, "Sign in with ChatGPT" headers as authentication.

**Data:** one `records(id, shop, kind, data JSON)` table with kinds `owner`, `admin`, `product`, `order`.

**UI:** a single client page with modals (`app/page.tsx`); 9 seeded products in `app/data.ts`; order states as Mongolian strings.

## Findings
- **Critical:** the first signed-in visitor became the store owner.
- No password accounts, roles or permissions; authorization depended entirely on a third-party header.
- No relational constraints, stock ledger, payments, delivery, audit trail or tests.
- Hosting tied to Cloudflare/OpenAI, incompatible with the required ISPConfig server.

## Decision
Rebuild rather than adapt. Kept: brand, product images (`public/0..8.webp`), sample catalog (now `prisma/seed.ts`, development only), checkout concepts. Old data can be imported with `npm run migrate:d1`. The old code stays recoverable from git commit 327a232.
