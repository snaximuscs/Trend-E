// Interactive super administrator creation and account recovery. Nothing is echoed or stored in plain text.
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { db } from '@/lib/db'
import { assertEnv, env } from '@/lib/env'
import { audit } from '@/modules/audit'
import { checkPasswordRules, createUser, hashPassword } from '@/modules/auth/service'
import { setMember } from '@/modules/stores/service'

let muted = false
const output = new Writable({ write(chunk, _e, done) { if (!muted) process.stdout.write(chunk); done() } })
const rl = createInterface({ input: process.stdin, output, terminal: !!process.stdin.isTTY })
const lines = rl[Symbol.asyncIterator]()

async function ask(label: string, hidden = false) {
  process.stdout.write(`${label}: `)
  muted = hidden
  const { value, done } = await lines.next()
  muted = false
  if (hidden) process.stdout.write('\n')
  if (done) throw new Error('Оролт дууслаа.')
  return String(value).trim()
}

async function newPassword() {
  const password = await ask('Нууц үг (10+ тэмдэгт, харагдахгүй)', true)
  checkPasswordRules(password)
  if ((await ask('Нууц үг давтах', true)) !== password) throw new Error('Нууц үг таарахгүй байна.')
  return password
}

async function create() {
  const email = await ask('И-мэйл')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('И-мэйл буруу байна.')
  if (await db.user.findUnique({ where: { email: email.toLowerCase() } })) throw new Error('Энэ и-мэйл бүртгэлтэй. Сэргээх бол: npm run admin:recover')
  const name = await ask('Нэр')
  const user = await createUser({ email, name, password: await newPassword(), isSuperAdmin: true })
  await audit({ name: 'cli' }, { action: 'superadmin.create', entity: 'User', entityId: user.id })
  const store = await db.store.findUnique({ where: { slug: env.defaultStore } })
  if (!store) return console.log('Супер админ үүслээ. Дэлгүүр алга тул эхлээд npm run db:init ажиллуулна уу.')
  await db.$transaction((tx) => setMember(tx, store.id, user.id, 'STORE_OWNER'))
  console.log(`Супер админ үүсэж, "${store.name}" дэлгүүрийн эзэмшигч боллоо.`)
}

async function recover() {
  const email = (await ask('Сэргээх бүртгэлийн и-мэйл')).toLowerCase()
  const user = await db.user.findUnique({ where: { email } })
  if (!user) throw new Error('Ийм бүртгэл алга.')
  const passwordHash = await hashPassword(await newPassword())
  const dropTotp = user.totpEnabled && (await ask('Хоёр шатлалт баталгаажуулалтыг унтраах уу? (y/N)')).toLowerCase() === 'y'
  const makeSuper = !user.isSuperAdmin && (await ask('Супер админ эрх олгох уу? (y/N)')).toLowerCase() === 'y'
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash, suspendedAt: null, ...(dropTotp ? { totpEnabled: false, totpSecret: null, recoveryCodes: null } : {}), ...(makeSuper ? { isSuperAdmin: true } : {}) },
  })
  await db.session.deleteMany({ where: { userId: user.id } })
  await audit({ name: 'cli' }, { action: 'user.recover', entity: 'User', entityId: user.id, detail: { dropTotp, makeSuper } })
  console.log('Нууц үг шинэчлэгдэж, бүх нэвтрэлт гарлаа.')
}

async function main() {
  assertEnv()
  await (process.argv[2] === 'recover' ? recover() : create())
}

main().catch((e) => { console.error(`\n${e.message}`); process.exitCode = 1 }).finally(async () => { rl.close(); await db.$disconnect() })
