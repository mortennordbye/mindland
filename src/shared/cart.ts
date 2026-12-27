/** What comes along behind him: a cart, a sled, and any heavy thing that he drags. How it follows him, how large it is, and how hard the ground makes it. Pure functions, for the world and the windows. */
import type { Pt } from './land.ts'

/** cart: a frame on two wheels. sled: a frame on two smooth poles. axle: two wheels with a pole between them, and nothing on it. */
export type Haul = 'cart' | 'sled' | 'axle'
/** w, d: the ground that it takes, in metres. kg: so much lies on it. him: so far in front of its middle he walks. cells: so many quarters of a metre a way must be wider for it, on each side. half: half of the way between its wheels. */
export const HAULS: Record<Haul, { w: number; d: number; kg: number; him: number; cells: 1 | 2; half: number }> = {
  cart: { w: 1.24, d: 1.5, kg: 50, him: 1.46, cells: 2, half: 0.5 }, sled: { w: 0.84, d: 1.5, kg: 30, him: 1.5, cells: 1, half: 0.3 }, axle: { w: 1.24, d: 0.6, kg: 0, him: 0.34, cells: 2, half: 0.5 },
}
export const WHEEL = 0.3 // metres: half of a wheel
/** The animal walks between him and the shafts. */
export const LEADS = 1.7
/** So far before the middle of the cart is the middle of a horse. */
export const HORSE_AT = 1.95
/** How it comes along on this walk. start: of the walk. lag: metres that he goes before it moves. long: so far it is behind what draws it. lead: where the horse stood that draws it. */
export type Moves = { start: number; lag: number; long: number; lead?: Pt }
/** What a window needs beside the things themselves. pull: he holds this one, and trip says that it moves. tied: which horse stands before which thing. wheel: the key of the round slices of wood. */
export type CartShown = { pull?: { id: string; trip?: Moves }; tied?: Record<string, string>; wheel?: string }

export type Pose = { x: number; z: number; turn: number }
/** roll: metres that its middle rolled forwards. spin: how far it turned, in radians. */
export type Trailed = Pose & { roll: number; spin: number }
const STEP = 0.08
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
/** Where a thing on a stiff shaft is when the one before it went "walked" metres along a path. It always looks at him, and it is "long" metres behind him. */
export function trailing(path: readonly Pt[], walked: number, from: Pose, long: number): Trailed {
  let { x, z, turn } = from, left = Math.max(0, walked), roll = 0, spin = 0
  for (let i = 1; i < path.length && left > 0; i++) {
    const [ax, az] = path[i - 1]!, [bx, bz] = path[i]!, d = Math.hypot(bx - ax, bz - az), to = Math.min(d, left)
    if (d < 1e-9) continue
    for (let n = Math.max(1, Math.ceil(to / STEP)), k = 1; k <= n; k++) {
      const px = ax + ((bx - ax) * to * k) / (n * d), pz = az + ((bz - az) * to * k) / (n * d), far = Math.hypot(px - x, pz - z)
      const next = far < 1e-6 ? turn : Math.atan2(px - x, pz - z), nx = px - Math.sin(next) * long, nz = pz - Math.cos(next) * long
      roll += (nx - x) * Math.sin(next) + (nz - z) * Math.cos(next); spin += turnTo(turn, next)
      x = nx; z = nz; turn = next
    }
    left -= to
  }
  return { x, z, turn, roll, spin }
}
/** The path without its first metres. */
export function after(path: readonly Pt[], lag: number): Pt[] {
  let left = lag
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!], d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (left < d) return [[a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d], ...path.slice(i)]
    left -= d
  }
  return [path.at(-1)!]
}
/** Where it is when he has gone so far on his way. */
export function tripAt(t: Moves & { path: readonly Pt[]; from: Pose }, walked: number) {
  const way = after(t.path, t.lag), gone = Math.max(0, walked - t.lag)
  if (!t.lead) return trailing(way, gone, t.from, t.long)
  const near = Math.hypot(t.lead[0] - way[0]![0], t.lead[1] - way[0]![1]) // the horse makes its first steps while he goes to his place before it
  return trailing([t.lead, ...way], near * (t.lag > 0 ? Math.min(1, walked / t.lag) : 1) + gone, t.from, t.long)
}

/** The ground at one point. path: how much his feet have worn it. wood: a forest floor with roots. soft: sand and the edge of the water. wet: 0 to 1, what rain has done to the earth. */
export type Under = { path: number; wood: boolean; soft: boolean; snow: number; wet: number }
export type On = 'path' | 'grass' | 'forest' | 'sand' | 'mud' | 'snow'
export const onWhat = (u: Under): On => (u.snow > 0.3 ? 'snow' : u.soft ? 'sand' : u.wet > 0.45 && (u.path >= 0.3 || u.wood) ? 'mud' : u.path >= 0.3 ? 'path' : u.wood ? 'forest' : 'grass')
/** How much of its weight he must pull with, on flat ground. */
const HARD: Record<Haul | 'bare' | 'logs', Record<On, number>> = {
  cart: { path: 0.06, grass: 0.12, forest: 0.24, sand: 0.32, mud: 0.38, snow: 0.6 }, axle: { path: 0.06, grass: 0.12, forest: 0.24, sand: 0.32, mud: 0.38, snow: 0.6 },
  sled: { path: 0.42, grass: 0.38, forest: 0.46, sand: 0.5, mud: 0.36, snow: 0.08 }, bare: { path: 0.6, grass: 0.6, forest: 0.7, sand: 0.7, mud: 0.6, snow: 0.3 }, logs: { path: 0.05, grass: 0.09, forest: 0.2, sand: 0.35, mud: 0.35, snow: 0.35 },
}
export const HIS_PULL = 20, HORSE_PULL = 60 // in kilos: so hard he pulls, and a horse
/** How hard it is to pull there, in kilos. slope: metres up for each metre forwards. */
export const pullOf = (as: keyof typeof HARD, kg: number, u: Under, slope: number) => kg * (HARD[as][onWhat(u)] * (as === 'cart' && u.path >= 0.65 ? 0.8 : 1) + slope)
/** How fast it goes, 1 is his own step. */
export const paceOf = (pull: number, most: number, as: keyof typeof HARD) => Math.min(1, Math.max(0.35, 1.04 - 0.62 * Math.max(0, pull) / most)) * (as === 'cart' || as === 'axle' ? 1 : 0.75)
