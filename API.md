# HTTP interface
Mutations are Next.js Server Actions (not a public API). Routes:

| Route | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | `{status, database, redis}`, 503 when degraded |
| `GET /api/v1/search?store=<slug>&q=` | none, rate limited | up to 6 product suggestions |
| `GET|POST /api/v1/payments/qpay/callback/<token>` | unguessable token | triggers a server-side QPay payment check |
| `GET /api/v1/admin/poll` | admin session | unread notification count |
| `GET /api/v1/admin/export/{orders,products,customers,payments,report}?format=xlsx|csv` | export permission | file download |
| `GET /media/<id>?thumb=1` | public files open; receipts need `payments.view` | images |

There is no token-based API for third parties yet.
