'use server'
import { revalidatePath } from 'next/cache'
import { act, int, requireAdmin, str, type ActionState } from '@/lib/web'
import { audit } from '@/modules/audit'
import { adjustStock, transferStock } from '@/modules/inventory/service'

export async function adjustAction(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('inventory.adjust', storeId)
    const input = { variantId: str(fd, 'variantId'), warehouseId: str(fd, 'warehouseId'), change: int(fd, 'change'), reason: str(fd, 'reason').slice(0, 190), lowThreshold: str(fd, 'low') ? int(fd, 'low') : undefined }
    await adjustStock(storeId, ctx.user.id, input)
    await audit(ctx.actor, { storeId, action: 'inventory.adjust', entity: 'ProductVariant', entityId: input.variantId, detail: input })
    revalidatePath('/admin', 'layout')
  })
}

export async function transferAction(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('inventory.manage', storeId)
    await transferStock(storeId, ctx.user.id, { variantId: str(fd, 'variantId'), fromId: str(fd, 'fromId'), toId: str(fd, 'toId'), quantity: int(fd, 'quantity') })
    revalidatePath('/admin', 'layout')
    return 'Шилжүүллээ.'
  })
}
