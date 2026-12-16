import { describe, expect, it } from 'vitest'
import { distance, fold, rank, score } from '@/modules/search/fuzzy'
import { saleEndsAtMs } from '@/modules/products/service'

describe('forgiving search', () => {
  it('folds Latin typing and look-alike letters', () => {
    expect(fold('gutal')).toBe(fold('Гутал'))
    expect(fold('tsag')).toBe(fold('цаг'))
    expect(fold('утас')).toBe(fold('ҮТАС'))
    expect(fold('khuvtsas')).toBe(fold('хувцас'))
  })

  it('allows one typo in longer words, none in short ones', () => {
    expect(distance('iphon', 'iphone')).toBe(1)
    expect(score('iphon', 'iPhone 15 Pro')).toBeGreaterThan(0)
    expect(score('айфон', 'Гар утас')).toBe(0)
    expect(score('цаг', 'цүнх')).toBe(0)
  })

  it('needs every query word to match and ranks exact above prefix above typo', () => {
    expect(score('gar utas', 'Гар утасны хэрэгсэл')).toBeGreaterThan(0)
    expect(score('gar zurag', 'Гар утас')).toBe(0)
    const names = ['Утасны гэр', 'Ухаалаг утас', 'Утсан чихэвч']
    expect(rank('утас', names, (n) => [n]).map((x) => x.item)[0]).toBe('Ухаалаг утас')
  })
})

describe('sale countdown end', () => {
  const day = (offset: number) => new Date(Date.now() + offset * 86400_000)
  it('ends the day after saleEndsAt, like the price itself', () => {
    const p = { price: 1000, salePrice: 800, saleStartsAt: null, saleEndsAt: day(2) }
    expect(saleEndsAtMs(p)).toBe(p.saleEndsAt.getTime() + 86400_000)
  })
  it('is null without an end date or once the sale is over', () => {
    expect(saleEndsAtMs({ price: 1000, salePrice: 800, saleStartsAt: null, saleEndsAt: null })).toBeNull()
    expect(saleEndsAtMs({ price: 1000, salePrice: 800, saleStartsAt: null, saleEndsAt: day(-3) })).toBeNull()
    expect(saleEndsAtMs({ price: 1000, salePrice: 1200, saleStartsAt: null, saleEndsAt: day(2) })).toBeNull()
  })
})
