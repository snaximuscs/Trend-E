// Runs the test suite against a throwaway SQLite copy of the production schema.
// `--keep` leaves prisma/test.db in place and `--prepare` only builds it (used for local preview).
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { execSync } from 'node:child_process'

mkdirSync('.tmp', { recursive: true })
const schema = readFileSync('prisma/schema.prisma', 'utf8')
  .replace('provider = "mysql"', 'provider = "sqlite"')
  .replace(/ @db\.\w+(\([^)]*\))?/g, '')
writeFileSync('.tmp/schema.sqlite.prisma', schema)

const env = { ...process.env, DATABASE_URL: 'file:./test.db', REDIS_URL: '' }
const run = (cmd) => execSync(cmd, { stdio: 'inherit', env })
rmSync('.tmp/test.db', { force: true })
run('npx prisma db push --schema .tmp/schema.sqlite.prisma --skip-generate')
run('npx prisma generate --schema .tmp/schema.sqlite.prisma')

if (!process.argv.includes('--prepare')) {
  try {
    run('npx vitest run')
  } finally {
    // restore the MariaDB client so a following build is never SQLite
    run('npx prisma generate')
  }
}
