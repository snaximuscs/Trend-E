// Production bootstrap: permissions, plans and the primary store. Safe to run again. No users, no demo data.
import { db } from '@/lib/db'
import { assertEnv, env } from '@/lib/env'
import { getSetting, setSetting } from '@/modules/platform/service'
import { createStore, ensurePlatform } from '@/modules/stores/service'

async function main() {
  assertEnv()
  const actor = { name: 'db:init' }
  await ensurePlatform()
  if (!(await getSetting('signup.enabled'))) await setSetting(actor, 'signup.enabled', 'false')
  if (await db.store.findUnique({ where: { slug: env.defaultStore } })) return console.log(`Дэлгүүр "${env.defaultStore}" аль хэдийн бий. Өөрчлөлт хийсэнгүй.`)
  const store = await createStore(actor, { name: 'Trend Shop', slug: env.defaultStore, planKey: 'INTERNAL', categories: true })
  await db.store.update({ where: { id: store.id }, data: { facebookUrl: 'https://www.facebook.com/Trend.shop4/' } })
  console.log('Trend Shop дэлгүүр үүслээ. Дараагийн алхам: npm run admin:create')
}

main().catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => db.$disconnect())
