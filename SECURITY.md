# Security
## In place
- argon2id passwords (10+ characters), hashed revocable session tokens, `httpOnly` `SameSite=Lax` cookies, `Secure` on https.
- Optional TOTP with recovery codes; rate limits on login, registration, checkout, search and callbacks.
- Server-side permission and tenant checks in every action and route; Server Actions check the request origin.
- Zod or explicit validation; Prisma parameterised queries.
- Uploads are decoded and re-encoded to WebP; payment receipts are stored outside the public folder and served only to permitted staff.
- QPay credentials, TOTP secrets and queued e-mails are AES-256-GCM encrypted.
- Spreadsheet formula injection is neutralised in exports.
- Security headers and CSP; audit log of administrative actions.

## Operator duties
- Keep `.env` mode 600 and back up `ENCRYPTION_KEY`.
- Enable 2FA on super administrator accounts.
- Keep port 3000 on loopback only; the app trusts `X-Real-IP` set by Nginx.
- Run `npm audit` and update regularly.

## Known limits
CSP allows inline scripts; no password re-entry for most sensitive admin actions; e-mail verification is not enforced; without Redis, rate limits are per process and reset on restart.

## Dependency advisories (`npm audit --omit=dev`, 2026-12-13)
zod was upgraded to 4 to clear its advisory. 11 remain (6 high, 5 moderate), all transitive:
- via `exceljs` (archiver, unzipper, uuid, glob): used for spreadsheet export and import by permitted staff. The suggested fix is a downgrade to 1.x.
- via the `prisma` CLI (`@prisma/config`, deepmerge-ts, effect): configuration loading, not request handling. The fix is the Prisma 7 major upgrade.
Re-check before launch and after updates.
