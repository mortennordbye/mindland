/** Pegs in a wall of his house: short sticks that he pushed in between its stones or its sticks, and his things hang on them, up from the floor. It is an own thing of his (own.ts) that knows its wall.
 * Each peg carries one thing, and a heavy one lies over two. Pure functions, for the world and the windows. Only with "order" he can make them, and those that are there stay what they are. */
import { list, stuff } from './craft.ts'
import type { Built, Goods, Home } from './made.ts'

/** Metres: how high they are over the floor, from one to the next, from the middle of the wall to where they are, and how far they look out of it. */
export const PEG = { high: 1.15, apart: 0.27, off: 0.2, out: 0.19 } as const
/** So many go in side by side, and so many kilos one of them carries. */
export const MOST_PEGS = 5, CARRIES = 1
/** One that he holds in his paws is only a bunch of sticks. */
export const isPegs = (b: Pick<Built, 'pegs' | 'held'>) => !!b.pegs && !b.held
export const pegsOf = (b: Built) => Math.min(MOST_PEGS, b.mix.body?.parts?.stick ?? 0)
/** How many of them still hold. The last one breaks last. */
export const pegsLeft = (b: Built) => Math.max(0, pegsOf(b) - Math.floor(pegsOf(b) * b.wear + 1e-6))
/** How many pegs one of these takes. */
export const pegsFor = (what: string) => Math.max(1, Math.ceil(stuff(what).kg / CARRIES - 1e-6))
export const pegsUsed = (has: Goods) => Object.entries(has).reduce((n, [k, o]) => n + o.n * pegsFor(k), 0)
/** The peg from which each thing hangs, in the order in which they came. to: the last peg that carries it, for one that lies over two. What has no whole peg is not in the list. */
export function onPegs(b: Built, has: Goods): { what: string; i: number; at: number; to: number }[] {
  const out: { what: string; i: number; at: number; to: number }[] = [], n = pegsLeft(b)
  let at = 0
  for (const [what, o] of Object.entries(has)) for (let i = 0; i < o.n; i++) { const k = pegsFor(what); if (at + k > n) continue; out.push({ what, i, at, to: at + k - 1 }); at += k }
  return out
}
/** Metres along the wall from the middle of the row to this peg. No two are as far apart or as high, because he did it by eye. */
export const pegAt = (n: number, i: number): { u: number; y: number } => ({ u: (i - (n - 1) / 2) * PEG.apart + 0.025 * Math.sin(i * 4.1 + n), y: PEG.high + 0.03 * Math.sin(i * 2.7 + 1) })

/** The wall in which they are, when it still stands. */
export const wallOf = (b: Built, homes: readonly Home[]): Built | undefined => homes.find(h => h.id === b.pegs!.home)?.parts.find(p => p.what === 'wall' && p.side === b.pegs!.side)
/** Is it a wall in which a peg holds? It is done, and the weather has not opened it. */
export const holdsPegs = (w: Built | undefined) => !!w && w.left <= 0 && w.wear < 0.7
/** One that is in the wall falls out only when much of the wall is gone: work on a wall does not take it out. */
export const stillHolds = (w: Built | undefined) => !!w && (w.work ? 1 - w.left / w.work : 1) > 0.5 && w.wear < 0.9
/** "In the back wall of your house". */
export const inWall = (b: Pick<Built, 'pegs'>) => `in the ${b.pegs!.side} wall of your house`
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five'], big = (t: string) => t[0]!.toUpperCase() + t.slice(1)
/** What he sees when he looks at them. What hangs there comes after this. */
export function pegWords(b: Built): string {
  const n = pegsOf(b), left = pegsLeft(b), gone = n - left
  return list([`${big(COUNT[n]!)} short ${n === 1 ? 'stick looks' : 'sticks look'} out of the ${b.pegs!.side} wall of your house, up from the floor.`]) + (gone ? ` ${left ? `${big(COUNT[gone]!)} of them ${gone === 1 ? 'is' : 'are'} broken` : n === 1 ? 'It is broken' : 'All of them are broken'}, and nothing hangs there.` : b.wear > 0.12 ? ` ${n === 1 ? 'It moves' : 'They move'} a little when you touch ${n === 1 ? 'it' : 'them'}.` : '')
}
