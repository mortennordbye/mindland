/** The large stones of a vein. He cannot walk through them. Their spots and sizes are the ones that src/web/deposits.ts draws from the same numbers, and test/raws.test.ts compares the two. */
import { depositsIn, offIt, type Deposit } from './deposits.ts'
import { cellPt, land, nearestFree, numbers, type Grid, type Pt } from './land.ts'
import type { Solid } from './stories.ts'
import { openedLand, PIECE } from './terrain.ts'

const MANY = 5, SMALL = 0.45, LARGE = 0.85, IN = 0.75
export function stonesOf(d: Deposit): Solid[] {
  if (d.lie !== 'vein') return []
  const { rnd, rr } = numbers(1 + Math.floor(d.n * 2e9))
  return Array.from({ length: MANY }, () => {
    const w = SMALL + (LARGE - SMALL) * rnd() ** 3, turn = rnd() * 6.283, far = IN * Math.sqrt(rnd()), a = (Math.cos(turn) * far * d.long) / 2, b = (Math.sin(turn) * far * d.wide) / 2
    rnd() // its colour
    const long = w * rr(0.85, 1.25); rnd(); const deep = w * rr(0.8, 1.1); rnd() // between them its height, and at the end its turn
    return { x: d.at[0] + a * d.way[0] - b * d.way[1], z: d.at[1] + a * d.way[1] + b * d.way[0], r: (long + deep) / 4 }
  })
}
/** Those of one piece of the land. A vein never goes over the side of its piece. */
export const outcropsIn = (i: number, j: number): Solid[] => { const clear = openedLand().clear ?? []; return depositsIn(i, j).filter(d => d.lie === 'vein' && !clear.some(c => offIt(d, c.x, c.z) < c.r)).flatMap(stonesOf) }
const PAWS = 0.05
const inside = (x: number, z: number) => outcropsIn(Math.floor(x / PIECE), Math.floor(z / PIECE)).some(o => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + PAWS) ** 2)
/** The stones become solid while he lives, so he can be where one is, or on a way through one. Gives the spot beside it, or nothing when he is free. path: the rest of his way. */
export function outOfStone(at: Pt, path: readonly Pt[] = [], grid: Grid = land()): { at: Pt; stops: boolean } | undefined {
  const stops = path.some((b, i) => { const a = path[i - 1] ?? at, n = Math.ceil(Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / 0.2) || 1; return Array.from({ length: n + 1 }, (_, k) => k / n).some(k => inside(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)) })
  if (!inside(...at)) return stops ? { at, stops } : undefined
  const c = nearestFree(at[0], at[1], grid)
  return c ? { at: cellPt(c), stops: true } : undefined
}
