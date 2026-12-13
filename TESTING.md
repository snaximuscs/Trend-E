# Testing
## Automated (`npm test`)
37 tests in `tests/`: authentication, tenant isolation, products and stock, checkout, payments, order states, subscriptions, admin lists, import/export, platform guards. They run on **SQLite**, so MariaDB-specific locking is not covered.

## Manual checks done on a local preview (SQLite)
- Storefront home, product, add to cart, checkout, order tracking.
- Admin sign-in, order confirm, payment record, ready-for-pickup click.
- A script loaded 92 pages and routes signed in (all 200) and requested the admin ones anonymously.
- 320px width on home, product, cart, admin dashboard, order list and order detail: no horizontal scroll.

## Not tested
MariaDB, Redis/worker, SMTP, QPay, Telegram, Ubuntu deployment scripts, Nginx config, Cloudflare Tunnel, most admin forms through the browser, tablet/desktop widths systematically, accessibility tooling, load.

## Pre-launch checklist (on the server)
1. `npm test`, `npm run build`, `npm audit`.
2. Place a test order, confirm it, record and refund a payment, then cancel; check stock.
3. Two browsers editing one order: the second must get a "changed by someone else" message.
4. Send a password-reset e-mail; run a QPay sandbox payment.
5. Run backup, then restore onto a **test** database.
