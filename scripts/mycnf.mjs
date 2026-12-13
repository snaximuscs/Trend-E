// Turns DATABASE_URL into a private MySQL option file, so the password never appears in `ps` output.
import { writeFileSync } from 'node:fs'
const u = new URL(process.env.DATABASE_URL)
const q = (s) => `"${decodeURIComponent(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
writeFileSync(process.argv[2], `[client]\nuser=${q(u.username)}\npassword=${q(u.password)}\nhost=${u.hostname}\nport=${u.port || 3306}\n`, { mode: 0o600 })
process.stdout.write(decodeURIComponent(u.pathname.slice(1)))
