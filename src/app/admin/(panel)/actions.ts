'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { AppError, forbidden, notFound } from '@/lib/errors'
import { randomToken } from '@/lib/crypto'
import { act, fields, int, requireAdmin, setCookie, STORE_COOKIE, str, type ActionState } from '@/lib/web'
import { audit } from '@/modules/audit'
import * as orders from '@/modules/orders/service'
import * as payments from '@/modules/payments/service'
import { qpayCreds } from '@/modules/payments/qpay'
import * as staff from '@/modules/staff/service'

// Every action re-resolves the caller's membership of `storeId` and checks the permission.

export async function switchStore(fd: FormData) {
  const ctx = await requireAdmin()
  const slug = str(fd, 'slug')
  if (ctx.members.some((m) => m.store.slug === slug)) await setCookie(STORE_COOKIE, slug, 365 * 86400)
  redirect('/admin/dashboard')
}

const done = () => revalidatePath('/admin', 'layout')

export async function orderAction(storeId: string, orderId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const op = str(fd, 'op')
    const ctx = await requireAdmin(undefined, storeId)
    const need = (p: Parameters<typeof ctx.can>[0]) => { if (!ctx.can(p)) throw forbidden() }
    const version = fd.has('version') ? int(fd, 'version') : undefined
    const reason = str(fd, 'reason') || undefined
    if (op === 'status') {
      const to = str(fd, 'to')
      need(to === 'CANCELLED' || to === 'RETURNED' ? 'orders.cancel' : to === 'CONFIRMED' ? 'orders.confirm' : 'orders.update')
      await orders.setOrderStatus(storeId, orderId, to, ctx.actor, { reason, version, restock: !!fd.get('restock') })
    } else if (op === 'fulfillment') {
      const courierOnly = ctx.can('orders.update') ? undefined : ctx.user.id
      if (courierOnly) need('delivery.view')
      await orders.setFulfillment(storeId, orderId, str(fd, 'to'), ctx.actor, { reason, version, courierOnly })
    } else if (op === 'payment' || op === 'refund') {
      need(op === 'refund' ? 'payments.refund' : 'payments.confirm')
      await payments.recordPayment(storeId, orderId, ctx.actor, {
        type: op === 'refund' ? 'REFUND' : 'PAYMENT', method: str(fd, 'method'), amount: int(fd, 'amount'),
        note: str(fd, 'note') || null, idempotencyKey: str(fd, 'key') || undefined,
      })
    } else if (op === 'assign') {
      need('orders.assign')
      await orders.assignOrder(storeId, orderId, 'assigneeId', str(fd, 'userId') || null, ctx.actor)
    } else if (op === 'courier') {
      need('delivery.assign')
      await orders.assignOrder(storeId, orderId, 'courierId', str(fd, 'userId') || null, ctx.actor)
    } else if (op === 'note') {
      if (!ctx.can('orders.update')) {
        need('delivery.view')
        if (!(await db.order.findFirst({ where: { id: orderId, storeId, courierId: ctx.user.id } }))) throw notFound('Захиалга')
      }
      await orders.addNote(storeId, orderId, ctx.actor, str(fd, 'text'), !!fd.get('public'))
    } else if (op === 'edit') {
      need('orders.update')
      const o = await db.order.findFirst({ where: { id: orderId, storeId } })
      if (!o) throw notFound('Захиалга')
      await orders.editOrder(storeId, orderId, ctx.actor, { ...fields(fd), fulfillmentMethod: o.fulfillmentMethod, paymentMethod: o.paymentMethod } as orders.CheckoutInput, version!)
    } else throw new AppError('Үйлдэл буруу байна.')
    done()
  })
}

export async function reviewPaymentAction(storeId: string, paymentId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('payments.confirm', storeId)
    await payments.reviewPayment(storeId, paymentId, ctx.actor, str(fd, 'op') === 'approve')
    done()
  })
}

export async function bulkOrders(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('orders.update', storeId)
    const to = str(fd, 'to')
    if (to === 'CANCELLED' && !ctx.can('orders.cancel')) throw forbidden()
    const ids = fd.getAll('ids').map(String).slice(0, 100)
    if (!ids.length || !to) throw new AppError('Захиалга болон төлөв сонгоно уу.')
    let ok = 0
    for (const id of ids) await orders.setOrderStatus(storeId, id, to, ctx.actor).then(() => ok++, () => {})
    done()
    return `${ok} захиалга шинэчлэгдлээ${ok < ids.length ? `, ${ids.length - ok} нь боломжгүй төлөвтэй байна` : ''}.`
  })
}

export async function manualOrder(storeId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let id = ''
  const state = await act(async () => {
    const ctx = await requireAdmin('orders.create', storeId)
    const lines = [0, 1, 2, 3, 4, 5].map((i) => ({ variantId: str(fd, `v${i}`), quantity: Number(str(fd, `q${i}`) || 0) })).filter((l) => l.variantId && l.quantity > 0)
    const order = await orders.placeOrder(storeId, fields(fd) as unknown as orders.CheckoutInput, lines,
      { idempotencyKey: str(fd, 'key') || randomToken(), actor: ctx.actor, source: str(fd, 'source') || 'MANUAL', manual: true })
    id = order.id
  })
  if (id) redirect(`/admin/orders/${id}`)
  return state
}

export async function addStaffAction(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('staff.create', storeId)
    await staff.addStaff(ctx, { email: str(fd, 'email'), name: str(fd, 'name'), roleId: str(fd, 'roleId'), password: String(fd.get('password') ?? '') || undefined })
    done()
    return 'Ажилтан нэмэгдлээ. Нууц үг оруулаагүй бол тохируулах холбоос и-мэйлээр очно.'
  })
}

export async function staffAction(storeId: string, memberId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const op = str(fd, 'op')
    const ctx = await requireAdmin(op === 'remove' ? 'staff.delete' : 'staff.update', storeId)
    if (op === 'remove') await staff.removeStaff(ctx, memberId)
    else if (op === 'reset') await staff.resetStaffAccess(ctx, memberId)
    else await staff.updateStaff(ctx, memberId, { roleId: str(fd, 'roleId'), disabled: !!fd.get('disabled') })
    done()
  })
}

export async function roleAction(storeId: string, roleId: string | null, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('roles.manage', storeId)
    await staff.saveRole(ctx, { id: roleId ?? undefined, name: str(fd, 'name'), perms: fd.getAll('perms').map(String) })
    done()
  })
}

export async function markRead(storeId: string) {
  const ctx = await requireAdmin('dashboard.view', storeId)
  await db.notification.updateMany({ where: { storeId: ctx.storeId, readAt: null }, data: { readAt: new Date() } })
  done()
}

export async function customerAction(storeId: string, id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  let goto = ''
  const state = await act(async () => {
    const ctx = await requireAdmin('customers.manage', storeId)
    const c = await db.customer.findFirst({ where: { id, storeId } })
    if (!c) throw notFound('Харилцагч')
    if (str(fd, 'op') === 'merge') {
      // moves the duplicate's history onto this record
      const dup = await db.customer.findFirst({ where: { storeId, phone: str(fd, 'phone'), id: { not: id } } })
      if (!dup) throw new AppError('Ийм утастай өөр харилцагч алга.')
      await db.$transaction([
        db.order.updateMany({ where: { storeId, customerId: dup.id }, data: { customerId: id } }),
        db.customerAddress.updateMany({ where: { storeId, customerId: dup.id }, data: { customerId: id } }),
        db.couponRedemption.updateMany({ where: { storeId, customerId: dup.id }, data: { customerId: id } }),
        db.customer.delete({ where: { id: dup.id } }),
      ])
      await audit(ctx.actor, { storeId, action: 'customer.merge', entity: 'Customer', entityId: id, detail: { merged: dup.phone } })
      goto = `/admin/customers/${id}`
    } else {
      await db.customer.update({ where: { id }, data: { firstName: str(fd, 'firstName') || c.firstName, lastName: str(fd, 'lastName'), email: str(fd, 'email') || null, tags: str(fd, 'tags') || null, note: str(fd, 'note') || null } })
    }
    done()
  })
  if (goto) redirect(goto)
  return state
}

export async function qpaySettings(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('settings.manage', storeId)
    const { encrypt } = await import('@/lib/crypto')
    const { credsOf, savedQPay, testConnection } = await import('@/modules/payments/qpay')
    const username = str(fd, 'username')
    const password = String(fd.get('password') ?? '')
    const invoiceCode = str(fd, 'invoiceCode')
    const sandbox = fd.get('mode') === 'sandbox'
    const where = { storeId_key: { storeId, key: 'QPAY' } }
    let saved = await savedQPay(storeId)
    if (username && password && invoiceCode) saved = { username, password, invoiceCode, sandbox }
    else if (username || password || invoiceCode) throw new AppError('Гурван талбарыг бүгдийг бөглөнө үү.')
    else if (saved) saved = { ...saved, sandbox }
    if (saved) {
      await db.paymentProvider.update({ where, data: { secret: encrypt(JSON.stringify(saved)) } })
      await audit(ctx.actor, { storeId, action: 'payment.credentials', entity: 'PaymentProvider', detail: { mode: sandbox ? 'sandbox' : 'production' } })
    }
    if (fd.get('op') === 'test') {
      if (!saved) throw new AppError('Эхлээд мерчантын мэдээллээ оруулна уу.')
      const r = await testConnection(credsOf(saved))
      done()
      return `Холболт амжилттай (${r.sandbox ? 'sandbox' : 'production'}): ${r.banks} банкны холбоос${r.cancelled ? ', туршилтын нэхэмжлэх цуцлагдсан' : ''}. Мөнгө шилжээгүй.`
    }
    await db.paymentProvider.update({ where, data: { enabled: !!fd.get('enabled') } })
    done()
    if (fd.get('enabled') && !(await qpayCreds(storeId))) return 'Хадгаллаа. Мерчантын мэдээлэл дутуу тул QPay идэвхгүй хэвээр байна.'
    if (fd.get('enabled') && sandbox) return 'Хадгаллаа. QPay SANDBOX горимд байна: бодит төлбөр орохгүй.'
  })
}
