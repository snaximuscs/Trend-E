'use server'
import { revalidatePath } from 'next/cache'
import { notFound } from '@/lib/errors'
import { act, requireAdmin, type ActionState } from '@/lib/web'
import { removeResource, RESOURCES, saveResource } from '@/modules/resources'
import { receivePurchase } from '@/modules/inventory/service'

function resource(key: string) {
  const r = RESOURCES[key]
  if (!r) throw notFound()
  return r
}

export async function saveRow(storeId: string, key: string, id: string | null, _: ActionState, fd: FormData) {
  return act(async () => {
    const r = resource(key)
    const ctx = await requireAdmin(r.edit, storeId)
    await saveResource(r, storeId, ctx.actor, fd, id ?? undefined)
    revalidatePath('/admin', 'layout')
  })
}

export async function deleteRow(storeId: string, key: string, id: string) {
  return act(async () => {
    const r = resource(key)
    const ctx = await requireAdmin(r.edit, storeId)
    await removeResource(r, storeId, ctx.actor, id)
    revalidatePath('/admin', 'layout')
    return 'Устгалаа.'
  })
}

export async function receivePo(storeId: string, id: string) {
  return act(async () => {
    const ctx = await requireAdmin('inventory.manage', storeId)
    await receivePurchase(storeId, ctx.user.id, id)
    revalidatePath('/admin', 'layout')
    return 'Хүлээн авлаа.'
  })
}
