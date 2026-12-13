import { db, type Tx } from '@/lib/db'

export type Actor = { userId?: string | null; name: string; ip?: string | null }

export function audit(
  actor: Actor,
  a: { storeId?: string | null; action: string; entity: string; entityId?: string; detail?: unknown },
  tx: Tx = db,
) {
  return tx.auditLog.create({
    data: {
      storeId: a.storeId, userId: actor.userId, actor: actor.name, ip: actor.ip,
      action: a.action, entity: a.entity, entityId: a.entityId,
      detail: a.detail === undefined ? undefined : JSON.stringify(a.detail).slice(0, 8000),
    },
  })
}
