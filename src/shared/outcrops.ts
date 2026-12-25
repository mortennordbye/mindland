/** The large stones of a vein, and how high raw nature lies on the ground, so that he stands on it. He cannot walk through them. Their spots and sizes are the ones that src/web/deposits.ts draws from the same numbers, and test/raws.test.ts compares the two. */
import { depositsIn, offIt, type Deposit, type Lie } from './deposits.ts'
import { grows } from './grow.ts'
import { cellPt, ground, land, nearestFree, numbers, type Grid, type Pt } from './land.ts'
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

// ---- how high it lies. The window draws it with the same numbers

/** How high it rises out of the ground in its middle, in metres. He walks over it, see bedAt. */
export const RISE: Record<Lie, number> = { bank: 0.09, scar: 0.65, vein: 0.3, crust: 0.03, bed: 0.1, seep: 0.1, wash: 0 }
export const wavy = (x: number, z: number, s: number) => 0.5 * Math.sin(x * 1.9 + s) * Math.cos(z * 2.3 - s) + 0.3 * Math.sin(x * 4.1 - z * 3.2 + s) + 0.2 * Math.sin(z * 7.3 + x * 5.1)
/** The edge of a pool of tar is lobed, and further out where it runs down. */
export const lobe = (d: Deposit, u: number, v: number) => { const a = Math.atan2(v, u), s = d.n * 9; return 0.8 + 0.1 * Math.cos(a) + 0.07 * Math.sin(a * 3 + s) + 0.05 * Math.sin(a * 5 - s * 2) + 0.03 * Math.sin(a * 9 + s) }
/** Metres over the ground at u along it and v across it, both from -1 to 1. x and z: the same place in the land. */
export function upOf(d: Deposit, u: number, v: number, x: number, z: number): number {
  const e = Math.sqrt(u * u + v * v)
  if (d.lie === 'seep') { const w = e / lobe(d, u, v); return w > 1.12 ? -0.03 : 0.045 + 0.065 * Math.exp(-(((w - 0.86) / 0.11) ** 2)) + 0.012 * wavy(x * 2, z * 2, 3) - 0.075 * Math.min(1, Math.max(0, (w - 0.9) / 0.2)) } // tar: flat in the middle, with a thick round rim
  const rough = d.lie === 'vein' ? 0.75 : d.lie === 'scar' ? 0.6 : 0.3
  return RISE[d.lie] * Math.max(0, 1 - e * e) ** 0.7 * (1 - rough + 2 * rough * (d.lie === 'vein' ? Math.round(3 * (0.5 + 0.5 * wavy(x * 1.5, z * 1.5, d.n * 9))) / 3 : 0.5 + 0.5 * wavy(x, z, d.n * 9)))
}
/** Into how many parts its patch is cut, along it and across it. */
export const fineOf = (d: Deposit): [number, number] => { const per = d.lie === 'seep' ? 11 : 4.4; return [Math.ceil(d.long * per), Math.ceil(d.wide * per)] }
let shown = false
/** Only a window calls this: a server has the flag, and a window sees in each message if raw nature is there. */
export const showBeds = (on: boolean) => { shown = on }
/** How high the low rock, the sand or the tar lies on the ground at this spot. 0 when none is there, or when raw nature is off. The wall of a cut is no floor, so it is not in it. */
export function bedAt(x: number, z: number): number {
  if (!shown && !grows('matter')) return 0
  for (const d of depositsIn(Math.floor(x / PIECE), Math.floor(z / PIECE))) {
    if (d.lie === 'scar') continue
    // Between its corners the patch is flat, and here too, or he would stand over an edge that nobody sees.
    const [nu, nv] = fineOf(d), W = 1.12, high = (x: number, z: number) => {
      const a = x - d.at[0], b = z - d.at[1], u = (a * d.way[0] + b * d.way[1]) / (d.long / 2), v = (b * d.way[0] - a * d.way[1]) / (d.wide / 2)
      if (u * u + v * v > 1.25) return 0
      const p = ((u / W + 1) / 2) * nu, q = ((v / W + 1) / 2) * nv, i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j
      const at = (i: number, j: number) => { const u = ((i / nu) * 2 - 1) * W, v = ((j / nv) * 2 - 1) * W, a = (u * d.long) / 2, b = (v * d.wide) / 2; return upOf(d, u, v, d.at[0] + a * d.way[0] - b * d.way[1], d.at[1] + a * d.way[1] + b * d.way[0]) }
      return f + g < 1 ? at(i, j) * (1 - f - g) + at(i + 1, j) * f + at(i, j + 1) * g : at(i + 1, j + 1) * (f + g - 1) + at(i + 1, j) * (1 - g) + at(i, j + 1) * (1 - f)
    }
    if (offIt(d, x, z) > 0.6 || openedLand().clear?.some(c => offIt(d, c.x, c.z) < c.r)) continue
    // It rises at a right angle to the slope, so what is over this spot stands a little further up or down.
    const nx = ground(x - 0.5, z) - ground(x + 0.5, z), nz = ground(x, z - 0.5) - ground(x, z + 0.5), n = Math.hypot(nx, 1, nz)
    let up = high(x, z), a = x, b = z
    for (let k = 0; k < 3; k++) { a = x - (nx / n) * up; b = z - (nz / n) * up; up = high(a, b) }
    return up ? Math.max(0, ground(a, b) + up / n - ground(x, z)) : 0
  }
  return 0
}
