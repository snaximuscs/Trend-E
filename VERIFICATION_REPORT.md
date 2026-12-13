# Final verification report — 2026-12-13

**Verdict: not yet production ready.** The application builds and its core flows work on a local SQLite preview. Nothing has run against MariaDB, Redis or your server.

## Implemented
- Accounts: password sign-in, reset, verification, sessions, optional TOTP, rate limiting, roles and custom permissions, admin CLI.
- Tenancy: per-store scoping, store switcher, audited superadmin support access.
- Storefront: catalog, search, filters, product page, cart, coupons, guest checkout, tracking, account.
- Store admin: orders, manual orders, printing, products, variants, images, import/export, inventory, purchase orders, customers, payments, refunds, delivery zones, staff, reports, settings.
- Superadmin and SaaS: stores, users, plans, invoices, announcements, system status, onboarding.
- Operations: worker, health endpoint, install/deploy/backup/restore/rollback scripts, PM2 and systemd units, Nginx directives, documentation.

Gaps against the specification are listed in [TODO.md](TODO.md) and [DECISIONS.md](DECISIONS.md).

## Tested
| Check | Result |
|---|---|
| Automated tests (SQLite) | 37 of 37 passed, also from a clean extract of the ZIP |
| Type check | passed |
| Lint | 0 errors, 1 warning |
| Production build | passed, also from a clean extract of the ZIP |
| Page load sweep, dev server (before the zod upgrade) | 92 pages and routes, all 200 signed in; admin pages redirect anonymous visitors |
| Browser, dev server | add to cart, checkout, order tracking, admin sign-in, order confirm, payment record |
| 320px width | home, product, cart, admin dashboard, order list and detail: no horizontal scroll |
| Dark mode | admin dashboard: theme applies |

## Implemented but not verified
MariaDB migration and concurrency; Redis and the BullMQ worker; Ubuntu scripts, PM2/systemd units, Nginx directives, Cloudflare Tunnel steps; D1 import; the production server (`next start`); image upload, print pages and most admin forms in a browser; superadmin pages visually; tablet and desktop widths.

## Waiting for credentials
- **QPay:** merchant credentials and a sandbox run. Response field names and callback format are unconfirmed; unrecognised responses never mark an order paid.
- **SMTP** and **Telegram:** no message has been sent.

## Deployment performed
None. No server, DNS, tunnel or database was touched.

## Remaining before launch
1. Install on the server ([DEPLOYMENT.mn.md](DEPLOYMENT.mn.md)), checking each script's output.
2. Apply the migration to an empty test database first.
3. Run the checklist in [TESTING.md](TESTING.md), including a restore onto a test database.
4. Configure SMTP and QPay, then test both.

## Known limitations
- No Playwright, concurrency or load tests.
- 11 dependency advisories remain (6 high, 5 moderate), all transitive; see [SECURITY.md](SECURITY.md).
- CSP allows inline scripts; uploads are local disk only; the primary store slug is fixed at build time.
- Development used Node 26; the target is Node 24.
