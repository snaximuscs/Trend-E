'use server'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { act, int, requireIntegrations, requireSuper, str, type ActionState } from '@/lib/web'
import { audit } from '@/modules/audit'
import * as auth from '@/modules/auth/service'
import { endSupport, setSetting, setSuperAdmin, setUserSuspended, startSupport } from '@/modules/platform/service'
import { createStore, setStoreStatus, transferOwnership } from '@/modules/stores/service'
import { activatePlan, markInvoicePaid } from '@/modules/subscriptions/service'

const done = () => revalidatePath('/', 'layout')
const userByEmail = async (email: string) => {
  const u = await db.user.findUnique({ where: { email: email.toLowerCase() } })
  if (!u) throw new AppError('Ийм и-мэйлтэй хэрэглэгч алга.')
  return u
}

export async function newStore(_: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireSuper()
    const owner = await userByEmail(str(fd, 'owner'))
    await createStore(actor, { name: str(fd, 'name'), slug: str(fd, 'slug'), ownerId: owner.id, planKey: str(fd, 'plan'), categories: true })
    done()
  })
}

export async function storeOp(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireSuper()
    const op = str(fd, 'op')
    if (op === 'ACTIVE' || op === 'SUSPENDED' || op === 'ARCHIVED') await setStoreStatus(actor, storeId, op)
    else if (op === 'transfer') await transferOwnership(actor, storeId, (await userByEmail(str(fd, 'email'))).id)
    else if (op === 'support') await startSupport(actor, storeId, str(fd, 'reason'))
    else if (op === 'support-end') await endSupport(actor, storeId)
    else if (op === 'plan') await activatePlan(actor, storeId, str(fd, 'plan'), str(fd, 'cycle') === 'YEARLY' ? 'YEARLY' : 'MONTHLY')
    else throw new AppError('Үйлдэл буруу.')
    done()
  })
}

export async function userOp(userId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireSuper()
    const op = str(fd, 'op')
    if (op === 'suspend' || op === 'restore') await setUserSuspended(actor, userId, op === 'suspend')
    else if (op === 'grant' || op === 'revoke') await setSuperAdmin(actor, userId, op === 'grant')
    else if (op === 'reset') {
      const u = await db.user.findUniqueOrThrow({ where: { id: userId } })
      await auth.requestPasswordReset(u.email)
      await audit(actor, { action: 'user.reset_link', entity: 'User', entityId: userId })
      done()
      return 'Нууц үг сэргээх и-мэйл дараалалд орлоо (SMTP тохируулсан байх шаардлагатай).'
    }
    done()
  })
}

export async function savePlan(id: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireSuper()
    const limit = (k: string) => (str(fd, k) === '' ? null : int(fd, k))
    const data = {
      name: str(fd, 'name'), priceMonthly: int(fd, 'priceMonthly'), priceYearly: int(fd, 'priceYearly'), trialDays: int(fd, 'trialDays'), graceDays: int(fd, 'graceDays'),
      maxProducts: limit('maxProducts'), maxStaff: limit('maxStaff'), maxMonthOrders: limit('maxMonthOrders'), maxStorageMb: limit('maxStorageMb'), active: !!fd.get('active'),
    }
    if (!data.name || Object.values(data).some((v) => typeof v === 'number' && v < 0)) throw new AppError('Утга буруу байна.')
    await db.subscriptionPlan.update({ where: { id }, data })
    await audit(actor, { action: 'plan.update', entity: 'SubscriptionPlan', entityId: id, detail: data })
    done()
  })
}

export async function payInvoice(id: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireSuper()
    const inv = await db.billingInvoice.findUniqueOrThrow({ where: { id } })
    await markInvoicePaid(actor, id, str(fd, 'method') || 'BANK')
    await activatePlan(actor, inv.storeId, inv.planKey, inv.cycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY').catch(async (e) => {
      await db.billingInvoice.update({ where: { id }, data: { status: 'OPEN', paidAt: null, method: null } })
      throw e
    })
    done()
    return 'Төлбөр бүртгэж, багцыг идэвхжүүллээ.'
  })
}

export async function platformSettings(_: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireSuper()
    if (fd.get('op') === 'announcement') await setSetting(actor, 'announcement', str(fd, 'announcement').slice(0, 500))
    else {
      await setSetting(actor, 'signup.enabled', fd.get('signup') ? 'true' : 'false')
      await setSetting(actor, 'support.contact', str(fd, 'support').slice(0, 200))
    }
    done()
  })
}

/** verify.mn and social sign-in keys. Blank keeps the saved value; "clear" falls back to .env. */
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

/** Mail server form. The password is write-only: an empty field keeps the saved one. */
export async function smtpSettings(_: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireIntegrations()
    const { saveIntegrations } = await import('@/modules/platform/integrations')
    if (fd.get('clear_smtp')) {
      await saveIntegrations(actor, { smtpHost: null, smtpPort: null, smtpUser: null, smtpPassword: null, smtpFrom: null }, 'platform.smtp')
      return 'SMTP тохиргоог устгалаа.'
    }
    const host = str(fd, 'smtpHost').toLowerCase()
    const port = int(fd, 'smtpPort')
    const user = str(fd, 'smtpUser')
    const pass = String(fd.get('smtpPassword') ?? '')
    const from = str(fd, 'smtpFrom')
    if (!HOST.test(host)) throw new AppError('SMTP серверийн хаяг буруу байна (жишээ: smtp.gmail.com).')
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new AppError('Порт 1–65535 хооронд байна (ихэвчлэн 465 эсвэл 587).')
    if (user.length > 200 || pass.length > 500 || from.length > 200) throw new AppError('Утга хэт урт байна.')
    const address = from.match(/<([^>]+)>\s*$/)?.[1] ?? from
    if (from && !EMAIL.test(address)) throw new AppError('Илгээгчийн хаяг "Trend Shop <no-reply@домэйн>" эсвэл зөвхөн и-мэйл хэлбэртэй байна.')
    if (!from && !EMAIL.test(user)) throw new AppError('Илгээгчийн и-мэйл хаягаа оруулна уу.')
    if (/[\r\n]/.test(from + user + pass)) throw new AppError('Мөр шилжүүлэх тэмдэгт оруулж болохгүй.')
    await saveIntegrations(actor, { smtpHost: host, smtpPort: String(port), smtpUser: user || null, smtpFrom: from || null, ...(pass ? { smtpPassword: pass } : {}) }, 'platform.smtp')
    revalidatePath('/', 'layout')
    return 'SMTP тохиргоо хадгалагдлаа. "Туршилтын и-мэйл" товчоор шалгана уу.'
  })
}

/** Sends one message straight away to the signed-in administrator and reports the server's answer. */
export async function smtpTest(_: ActionState, fd: FormData) {
  return act(async () => {
    const { user } = await requireIntegrations()
    const { rateLimit } = await import('@/lib/rate-limit')
    await rateLimit(`smtptest:${user.id}`, 5, 600)
    const to = str(fd, 'to') || user.email
    if (!EMAIL.test(to)) throw new AppError('Хүлээн авах и-мэйл хаяг буруу байна.')
    const { sendTestEmail } = await import('@/modules/notifications/service')
    try {
      await sendTestEmail(to)
    } catch (e) {
      // the server's reply is the useful part (wrong password, port blocked, ...); credentials are never in it
      throw new AppError(`Илгээж чадсангүй: ${(e as Error).message.replace(/\s+/g, ' ').slice(0, 300)}`)
    }
    return `Туршилтын и-мэйл ${to} хаяг руу илгээгдлээ. Ирсэн хайрцаг болон spam хавтсаа шалгана уу.`
  })
}

export async function integrationSettings(_: ActionState, fd: FormData) {
  return act(async () => {
    const { actor } = await requireIntegrations()
    const { INTEGRATION_KEYS, saveIntegrations } = await import('@/modules/platform/integrations')
    const input: Record<string, string | null | undefined> = {}
    for (const field of Object.keys(INTEGRATION_KEYS)) {
      const v = String(fd.get(field) ?? '').trim()
      if (fd.get(`clear_${field}`)) input[field] = null
      else if (v) {
        if (v.length > 500 || /\s/.test(v)) throw new AppError('Түлхүүрт хоосон зай байж болохгүй.')
        if (field === 'verifyKey' && !v.startsWith('vrf_')) throw new AppError('verify.mn түлхүүр "vrf_"-ээр эхэлнэ.')
        input[field] = v
      }
    }
    await saveIntegrations(actor, input)
    revalidatePath('/', 'layout')
    return 'Хадгаллаа.'
  })
}
