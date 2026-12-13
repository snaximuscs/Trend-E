'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { act, fields, requireAdmin, str, type ActionState } from '@/lib/web'
import { audit } from '@/modules/audit'
import { saveImage } from '@/modules/media/service'
import { HOME_SECTIONS } from '@/modules/stores/sections'

const text = z.string().trim().max(20000).transform((v) => v || null)
const url = z.string().trim().max(300).refine((v) => !v || /^https:\/\//.test(v), 'Холбоос https:// -ээр эхэлнэ.').transform((v) => v || null)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Өнгөний код буруу.')

const TABS = {
  general: z.object({
    name: z.string().trim().min(2).max(60), description: text, phone: text, email: z.string().trim().email('И-мэйл буруу.').or(z.literal('')).transform((v) => v || null),
    address: text, workingHours: text, facebookUrl: url, instagramUrl: url, tiktokUrl: url, aboutText: text, faqText: text, termsText: text, privacyText: text, returnsText: text,
  }),
  branding: z.object({ primaryColor: color, secondaryColor: color }),
  seo: z.object({ seoTitle: text, seoDescription: text }),
  delivery: z.object({ freeShippingFrom: z.string().transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (Number.isInteger(v) && v >= 0), 'Дүн буруу.') }),
}

export async function saveSettings(storeId: string, tab: keyof typeof TABS, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('settings.manage', storeId)
    if (!(tab in TABS)) throw new AppError('Буруу хүсэлт.')
    // zod strips unknown keys, so only the whitelisted columns of this tab can be written
    const data: Record<string, unknown> = TABS[tab].parse(fields(fd))
    if (tab === 'branding') {
      for (const [field, column] of [['logo', 'logoId'], ['favicon', 'faviconId']] as const) {
        const file = fd.get(field)
        if (file instanceof File && file.size) data[column] = (await saveImage(storeId, file)).id
        else if (fd.get(`remove_${field}`)) data[column] = null
      }
      const chosen = Object.keys(HOME_SECTIONS)
        .filter((k) => fd.get(`show_${k}`))
        .sort((a, b) => Number(str(fd, `order_${a}`)) - Number(str(fd, `order_${b}`)))
      data.homeSections = JSON.stringify(chosen)
    }
    if (tab === 'delivery') {
      data.pickupTimeEnabled = !!fd.get('pickupTimeEnabled')
      data.allowNegativeStock = !!fd.get('allowNegativeStock')
    }
    await db.store.update({ where: { id: storeId }, data })
    await audit(ctx.actor, { storeId, action: `settings.${tab}`, entity: 'Store', entityId: storeId, detail: data })
    revalidatePath('/', 'layout')
  })
}

export async function saveProviders(storeId: string, _: ActionState, fd: FormData) {
  return act(async () => {
    const ctx = await requireAdmin('settings.manage', storeId)
    for (const key of ['BANK', 'COD', 'PICKUP', 'CASH']) {
      await db.paymentProvider.updateMany({ where: { storeId, key }, data: { enabled: !!fd.get(key) } })
    }
    await audit(ctx.actor, { storeId, action: 'settings.payment', entity: 'PaymentProvider' })
    revalidatePath('/', 'layout')
  })
}
