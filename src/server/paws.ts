/** The measures and the small words that trying.ts and the files that came out of it share. It asks nothing of them, so that they do not need each other in a circle. */
import { plainOf } from '../shared/craft.ts'
import type { Goods } from '../shared/made.ts'
import { joined } from '../shared/store.ts'

export const KNOWN = 40 // metres: so far away he still knows where a thing of his stands
export const REACH = 1.5, BESIDE = 3, SAME_HOUSE = 150 // metres: what his paws reach, what counts as lying beside him, and how far away his begun house is still the one that he means
export const PAWS = 6, IN_BASKET = 9 // kilos that he can carry
export const HOME = /\b(home|house|hut|cabin|shelter|roof|lean.?to)\b/
export const big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
export const put = (g: Goods, what: string, n: number, old = 0, wet = 0, air = 0): Goods => joined(g, what, { n, old, wet, ...(air && { air }) })
export const isAre = (what: string) => (/[^s]s$/.test(what.trim()) && !/(?:^a )|glass|grass/.test(what) ? 'are' : 'is')
export const them = (n: number, what: string) => (n > 1 && isAre(plainOf(what)) === 'are' ? 'them' : 'it')
