# Development
- Node 24 LTS (development was done on Node 26), MariaDB 10.6+.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- `npm test` runs against a throwaway SQLite copy of the schema, then regenerates the MariaDB client.
- Without MariaDB, `node scripts/test.mjs --prepare` builds that SQLite database for a local preview (`DATABASE_URL=file:./test.db`). Run `npm run db:generate` afterwards.
- Schema change: edit `prisma/schema.prisma`, then `npx prisma migrate dev --name <change>` against a development MariaDB and commit the migration.
- Rules: scope every query by `storeId`; check permissions inside each action/route; put logic in `modules`, not pages.
