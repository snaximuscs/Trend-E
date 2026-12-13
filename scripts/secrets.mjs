// Fills empty SESSION_SECRET / ENCRYPTION_KEY in .env (created from .env.example). Existing values are never replaced.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

const file = process.argv[2] || '.env'
let text = existsSync(file) ? readFileSync(file, 'utf8') : readFileSync('.env.example', 'utf8')
const made = []
for (const key of ['SESSION_SECRET', 'ENCRYPTION_KEY']) {
  const line = new RegExp(`^${key}=(.*)$`, 'm')
  const current = text.match(line)?.[1]?.replace(/["']/g, '').trim()
  if (current) continue
  const next = `${key}=${randomBytes(32).toString('base64url')}`
  text = line.test(text) ? text.replace(line, next) : `${text.trimEnd()}\n${next}\n`
  made.push(key)
}
writeFileSync(file, text, { mode: 0o600 })
chmodSync(file, 0o600)
console.log(made.length ? `${file}: ${made.join(', ')} үүсгэлээ. Энэ файлыг нөөцөлж, хэнд ч бүү өг.` : `${file}: нууц түлхүүрүүд аль хэдийн бий.`)
