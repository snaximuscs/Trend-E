# TODO
`[x]` done and tested · `[~]` implemented, not verified against the real dependency · `[ ]` not done · `[!]` blocked on something external

## Done
- [x] Auth (password, sessions, reset, TOTP, rate limit), roles and permissions, tenant isolation
- [x] Catalog, variants, images, stock, orders, manual orders, payments/refunds, coupons, zones
- [x] Storefront, cart, checkout, tracking, account
- [x] Store admin and superadmin panels, SaaS onboarding, exports, import
- [x] Build, lint, type check

## Needs verification
- [~] MariaDB migration and locking under concurrency
- [~] Redis rate limits and BullMQ worker
- [~] Nginx directives, PM2/systemd units and deploy/backup/restore scripts on Ubuntu + ISPConfig
- [~] D1 import against a real export
- [!] SMTP delivery (needs an SMTP account)
- [!] QPay (needs merchant credentials; response field names must be checked in the sandbox)
- [~] Telegram notifications

## Not implemented
- [ ] Flash sales with countdown, product collections, "recommended" homepage block
- [ ] Product video, size guide, in-browser image cropping, scheduled publishing
- [ ] PDF payment receipts (images only)
- [ ] English translation
- [ ] S3-compatible storage, SMS, per-user notification preferences
- [ ] Customer segmentation beyond tags
- [ ] Configurable administrative divisions (delivery zones are entered per store)
- [ ] Password re-entry before sensitive admin actions other than 2FA changes
- [ ] End-to-end browser test suite (Playwright); concurrency/load tests
- [ ] CSP nonces
