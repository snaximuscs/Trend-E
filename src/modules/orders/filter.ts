import type { Prisma } from '@prisma/client'
import { parseLocalDate } from '@/lib/format'

export type OrderQuery = Partial<Record<'q' | 'status' | 'payment' | 'fulfillment' | 'method' | 'assignee' | 'from' | 'to' | 'quick' | 'sort' | 'page' | 'cols', string>>

export const QUICK: Record<string, [string, Prisma.OrderWhereInput]> = {
  all: ['Бүх захиалга', {}],
  new: ['Шинэ захиалга', { status: 'PENDING' }],
  paid: ['Төлбөр төлсөн', { paymentStatus: 'PAID' }],
  unpaid: ['Төлбөр төлөөгүй', { paymentStatus: 'UNPAID', status: { not: 'CANCELLED' } }],
  partial: ['Хэсэгчлэн төлсөн', { paymentStatus: 'PARTIALLY_PAID' }],
  pickup: ['Ирж авах', { fulfillmentMethod: 'PICKUP' }],
  waiting: ['Ирж аваагүй', { fulfillmentMethod: 'PICKUP', fulfillmentStatus: { in: ['PENDING', 'READY_FOR_PICKUP'] }, status: { notIn: ['CANCELLED', 'RETURNED'] } }],
  delivery: ['Хүргэлттэй', { fulfillmentMethod: { in: ['DELIVERY', 'INTERCITY'] } }],
  out: ['Хүргэлтэд гарсан', { fulfillmentStatus: 'OUT_FOR_DELIVERY' }],
  done: ['Дууссан', { status: 'COMPLETED' }],
  cancelled: ['Цуцлагдсан', { status: 'CANCELLED' }],
}

/** `storeId` is always applied by the server, never taken from the query string. */
export function orderWhere(storeId: string, s: OrderQuery): Prisma.OrderWhereInput {
  const and: Prisma.OrderWhereInput[] = [{ storeId }]
  if (s.quick && QUICK[s.quick]) and.push(QUICK[s.quick][1])
  const q = s.q?.trim().slice(0, 80)
  if (q) and.push({ OR: [{ number: { contains: q.toUpperCase() } }, { phone: { contains: q } }, { firstName: { contains: q } }, { lastName: { contains: q } }, { items: { some: { name: { contains: q } } } }] })
  if (s.status) and.push({ status: s.status })
  if (s.payment) and.push({ paymentStatus: s.payment })
  if (s.fulfillment) and.push({ fulfillmentStatus: s.fulfillment })
  if (s.method) and.push({ fulfillmentMethod: s.method })
  if (s.assignee) and.push({ OR: [{ assigneeId: s.assignee }, { courierId: s.assignee }] })
  const from = parseLocalDate(s.from), to = parseLocalDate(s.to, true)
  if (from || to) and.push({ createdAt: { gte: from, lte: to } })
  return { AND: and }
}

export const ORDER_SORTS: Record<string, [string, Prisma.OrderOrderByWithRelationInput]> = {
  new: ['Шинэ эхэндээ', { createdAt: 'desc' }], old: ['Хуучин эхэндээ', { createdAt: 'asc' }],
  big: ['Дүн их', { total: 'desc' }], small: ['Дүн бага', { total: 'asc' }],
}
