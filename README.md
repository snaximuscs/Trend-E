# Trend Shop / Trend E-Shop

Self-hosted, multi-tenant e-commerce SaaS in Mongolian (MNT, Asia/Ulaanbaatar). Domain: https://trend-e.shop

- Storefront at `/` (the Trend Shop store), other stores at `/store/<slug>`
- Store admin `/admin`, platform admin `/superadmin`, SaaS pages `/saas`
- Next.js 16 (App Router), React 19, TypeScript, Prisma 6 + MariaDB, Redis + BullMQ (recommended), PM2 behind ISPConfig Nginx and Cloudflare Tunnel

## Status
Read [TODO.md](TODO.md) and [TESTING.md](TESTING.md) before going live. MariaDB, Redis, SMTP, QPay and the Ubuntu deployment have **not** been exercised yet.

## Quick start (development)
```
npm ci
cp .env.example .env        # set DATABASE_URL, APP_URL=http://localhost:3000, local upload folders
npm run secrets:generate
npm run db:deploy && npm run db:init
npm run db:seed:dev         # optional sample products, refused in production
npm run admin:create
npm run dev
```

## Documents
| Topic | File |
|---|---|
| Install / deploy | [INSTALL.mn.md](INSTALL.mn.md), [DEPLOYMENT.mn.md](DEPLOYMENT.mn.md) |
| Server | [ISPCONFIG.mn.md](ISPCONFIG.mn.md), [NGINX.mn.md](NGINX.mn.md), [CLOUDFLARE_TUNNEL.mn.md](CLOUDFLARE_TUNNEL.mn.md), [DATABASE.mn.md](DATABASE.mn.md), [REDIS.mn.md](REDIS.mn.md), [PM2.mn.md](PM2.mn.md) |
| Operations | [BACKUP_RESTORE.mn.md](BACKUP_RESTORE.mn.md), [TROUBLESHOOTING.mn.md](TROUBLESHOOTING.mn.md) |
| Users | [ADMIN_GUIDE.mn.md](ADMIN_GUIDE.mn.md), [SUPERADMIN_GUIDE.mn.md](SUPERADMIN_GUIDE.mn.md), [EMPLOYEE_GUIDE.mn.md](EMPLOYEE_GUIDE.mn.md), [CUSTOMER_GUIDE.mn.md](CUSTOMER_GUIDE.mn.md) |
| Integrations | [PAYMENTS.mn.md](PAYMENTS.mn.md), [QPAY_SETUP.mn.md](QPAY_SETUP.mn.md), [SMTP_SETUP.mn.md](SMTP_SETUP.mn.md) |
| Engineering | [ARCHITECTURE.md](ARCHITECTURE.md), [DEVELOPMENT.md](DEVELOPMENT.md), [API.md](API.md), [SECURITY.md](SECURITY.md), [TESTING.md](TESTING.md), [DECISIONS.md](DECISIONS.md), [CHANGELOG.md](CHANGELOG.md), [PROJECT_AUDIT.md](PROJECT_AUDIT.md) |
