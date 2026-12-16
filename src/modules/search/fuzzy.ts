/**
 * Forgiving search text. Shoppers type Mongolian in Latin ("gutal"), skip Ү/Ө ("утас" for "үтас"),
 * or make one-letter typos. Both the query and product names are folded the same way, then compared word by word.
 */

// Latin → Cyrillic as Mongolians type it; two-letter pairs first
const PAIRS: [string, string][] = [['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['ya', 'я'], ['yu', 'ю'], ['yo', 'ё'], ['ye', 'е'], ['ai', 'ай'], ['ei', 'эй'], ['ii', 'ий'], ['oo', 'оо'], ['uu', 'уу']]
const SINGLE: Record<string, string> = {
  a: 'а', b: 'б', c: 'ц', d: 'д', e: 'э', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о',
  p: 'п', q: 'к', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'х', y: 'ы', z: 'з',
}

export function toCyrillic(s: string) {
  let out = ''
  for (let i = 0; i < s.length;) {
    const pair = PAIRS.find(([l]) => s.startsWith(l, i))
    if (pair) { out += pair[1]; i += 2; continue }
    out += SINGLE[s[i]] ?? s[i]
    i++
  }
  return out
}

/** Lower case, Latin typed as Cyrillic, and letters people often swap folded together. */
export function fold(s: string) {
  return toCyrillic(s.toLowerCase())
    .replace(/ү/g, 'у').replace(/ө/g, 'о').replace(/ё/g, 'е').replace(/э/g, 'е').replace(/й/g, 'и').replace(/щ/g, 'ш').replace(/[ъь]/g, '')
    .replace(/(\p{L})\1+/gu, '$1') // "оо", "уу": long vowels typed short
}

export const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Edit distance with swaps (Damerau), stopping early once it passes `max`. */
export function distance(a: string, b: string, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      best = Math.min(best, d[i][j])
    }
    if (best > max) return max + 1
  }
  return d[a.length][b.length]
}

/** How well one query word matches a word of the text: 3 exact, 2 prefix, 1 typo, 0 none. */
function wordScore(q: string, w: string) {
  if (q === w) return 3
  if (q.length >= 2 && w.startsWith(q)) return 2
  const max = q.length <= 3 ? 0 : q.length <= 6 ? 1 : 2
  // a typo is judged against a word of similar length, or the start of a longer one
  return max && (distance(q, w, max) <= max || distance(q, w.slice(0, q.length), max) <= max) ? 1 : 0
}

/** Score a text against the query; every query word must match some word, else 0. */
export function score(query: string, text: string) {
  const qs = words(query)
  const ws = words(text)
  if (!qs.length || !ws.length) return 0
  let total = 0
  for (const q of qs) {
    const best = Math.max(0, ...ws.map((w) => wordScore(q, w)))
    if (!best) return 0
    total += best
  }
  return total / qs.length
}

/** Rank items by the best score of their texts; keeps only matches. */
export function rank<T>(query: string, items: T[], texts: (t: T) => (string | null | undefined)[], limit = 24) {
  return items
    .map((item) => ({ item, s: Math.max(0, ...texts(item).filter(Boolean).map((t) => score(query, t!))) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
}
