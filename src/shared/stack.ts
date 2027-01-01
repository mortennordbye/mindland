/** The wood stack: wood in rows between four uprights along a wall of his house, with a cover over it or without. It is an own thing of his (own.ts) that has the word "wood" as its store.
 * What it is made of says how much of the rain it holds back. Pure functions, for the world and the windows. Only with "order" he can make one, and one that is there stays what it is. */
import { stuff, type Have } from './craft.ts'
import type { Built } from './made.ts'

/** Metres along the wall and out from it, and the kilos of wood that go into it. */
export const STACK = { w: 1.25, d: 0.75, kg: 25 } as const
export const isStack = (b: Pick<Built, 'store'>) => b.store === 'wood'
/** Long and stiff wood, and bark. No tool. */
export const isWood = (k: string) => { const s = stuff(k); return !!s && !s.tool && !s.food && !s.hard && ((s.long ?? 0) >= 0.5 && (s.stiff ?? 0) > 0.5 && !!s.burns || k === 'bark') }
/** What can lie over it: broad, and the rain runs off it. */
export const covers = (k: string) => { const s = stuff(k); return !!s && !s.food && !!s.leafy && (s.tight ?? 0) >= 0.5 && !s.cloth }
/** What goes round the sticks where they cross. */
export const ties = (k: string) => { const s = stuff(k); return !!s && !s.food && (s.bend ?? 0) >= 0.6 }

const ENOUGH = 3.4, BEST = 0.85 // so much of what is tight covers all of it, and so much of the rain a whole cover holds back: the sides are open
/** The cover that is in these parts. Without a rope or a vine one bunch of it is the string. */
export function coverIn(h: Have): { of: string; n: number; tight: number } | undefined {
  const all = Object.entries(h).filter(([k]) => covers(k)).sort((a, b) => b[1] - a[1]), tied = h.rope || h.vine ? 0 : 1
  let n = 0, tight = 0
  for (const [k, m] of all) { n += m; tight += m * stuff(k).tight! }
  const [of] = all[0] ?? []
  return of && n > tied ? { of, n: n - tied, tight: tight * (1 - tied / n) } : undefined
}
/** How much of the rain comes to the wood in it, 0 to 1. */
export function rainIn(b: Built): number { const c = coverIn(b.mix.body?.parts ?? {}); return c ? 1 - BEST * Math.min(1, c.tight / ENOUGH) * (1 - b.wear) : 1 }
