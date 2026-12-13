export const money = (v: number) => `${new Intl.NumberFormat('en-US').format(v)} ₮`

const TZ = 'Asia/Ulaanbaatar'
const dt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export const dateTime = (d: Date | null | undefined) => (d ? dt.format(d).replace(',', '') : '—')
export const date = (d: Date | null | undefined) => (d ? dateTime(d).slice(0, 10) : '—')

/** Ulaanbaatar is UTC+8 with no daylight saving. */
const OFFSET = 8 * 3600_000
export const dayStart = (d = new Date()) => new Date(Math.floor((d.getTime() + OFFSET) / 86400_000) * 86400_000 - OFFSET)
export const monthStart = (d = new Date()) => {
  const l = new Date(d.getTime() + OFFSET)
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), 1) - OFFSET)
}
export const parseLocalDate = (s: string | null | undefined, endOfDay = false) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined
  return new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00'}+08:00`)
}

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', ө: 'u', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
  ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}
export const slugify = (s: string) =>
  s.toLowerCase().replace(/[а-яёөү]/g, (c) => CYR[c] ?? '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

/** Mongolian numbers are 8 digits; an optional +976 prefix is stripped. */
export function phoneMn(raw: string) {
  const d = raw.replace(/[\s-]/g, '').replace(/^(\+?976)(?=\d{8}$)/, '')
  return /^[5-9]\d{7}$/.test(d) ? d : null
}
