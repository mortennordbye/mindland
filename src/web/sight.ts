import { newBushesNear } from '../shared/grove.ts'
import { ground } from '../shared/land.ts'
import { design, done, HIGH, homeAt, homesOf, HU, HV, level, local, standing, TOP, within, type Built, type Home } from '../shared/made.ts'
import { inTheWay } from '../shared/own.ts'

/** On a narrow screen: how many pixels the picture goes up, so that its middle is the middle of the free part, from top to bottom. Below 0 it goes down. */
export const riseOf = (high: number, top: number, bottom: number) => Math.round(high / 2 - (Math.min(top, bottom) + bottom) / 2)

/** Which part of the way to him the camera goes in this picture, of so many seconds. rate: how fast the time goes. At 10 times it follows 10 times as fast, so he stays as near the middle as in his own time. Over 20 times it lags a little more, and he is still in the picture. */
export const followed = (dt: number, rate = 1) => 1 - Math.exp(-dt * 1.8 * Math.min(20, Math.max(1, rate)))

/** To which side the camera of a story goes first: before his face, or when it is about his new home and he stands outside at it, to where the home is behind him. */
export function sideOf(built: Built[], x: number, z: number, heading: number, about: boolean): number {
  const h = about ? homesOf(built).find(h => within(h, x, z, 3) && !within(h, x, z)) : undefined
  return h ? Math.atan2(x - h.x, z - h.z) : heading
}

/** The home that he is in, for the camera. A house that has only posts and beams is open to all sides, so there it is as in the open land. */
export function roomAt(built: Built[], x: number, z: number): Home | undefined {
  const h = homeAt(built, x, z)
  return h?.kind === 'house' && !h.parts.some(p => p.what === 'wall' || p.what === 'roof') ? undefined : h
}

/** Something flat or square that nobody sees through, in the directions of its thing. of: the part of a home that it is. from, to: two corners. roof: it hangs under this line instead, y = top - fall * how far to the side (or, for a shelter, to the back). */
type Pane = { from: [u: number, y: number, v: number]; to: [u: number, y: number, v: number]; roof?: { top: number; fall: number; back?: true }; front?: true; of?: Built }
type Solid = { x: number; y: number; z: number; turn: number; far: number; home?: Home; panes: Pane[] }

const box = (u: number, v: number, w: number, d: number, high: number, low = 0): Pane => ({ from: [u - w / 2, low, v - d / 2], to: [u + w / 2, high, v + d / 2] })
const THICK = 0.2
/** The things as high as his chest or higher. All else he looks over. */
function tall(b: Built): Pane[] {
  const { w, d } = design(b.what)
  switch (b.what) {
    case 'fence': return [box(0, 0, w, 0.12, 0.7)]
    case 'drawing board': return [box(0, 0, 0.84, 0.3, 1.25)]
    case 'latrine': return b.mix.screen ? [box(0, -0.52, 1.12, 0.1, 1.3), box(-0.56, -0.2, 0.1, 0.6, 1.3), box(0.56, -0.2, 0.1, 0.6, 1.3)] : []
    case 'figure': return [box(0, 0, 0.4, 0.4, 0.85)]
    case 'drying rack': return [box(0, 0, 1.16, 0.4, 0.94, 0.7), box(0, 0, 1.16, 0.12, 1.2, 1.04)] // its bars with what hangs from them, and one sees between them
    case 'storehouse': return [box(0, 0, 1.4, 1.1, 1.5, 0.58)] // it stands on legs
    case 'own': return inTheWay(b) ? [box(0, 0, w, d, 0.8)] : []
    default: return []
  }
}
function housePanes(h: Home): Pane[] {
  const out: Pane[] = [], both = 2 * HU + THICK, long = 2 * HV + THICK, slope = (TOP - HIGH) / HU
  for (const p of h.parts) {
    const share = done(p), high = HIGH * share, from = out.length // a wall grows from the ground up
    if (share < 0.15) continue
    if (p.what === 'wall') {
      if (p.side === 'back') out.push(box(0, -HV, both, THICK, high), ...(share === 1 ? [box(0, -HV, HU, THICK, HIGH + (TOP - HIGH) / 2, HIGH)] : []))
      else if (p.side === 'front') out.push({ ...box(-1.375, HV, 0.85, THICK, high), front: true }, { ...box(0.875, HV, 1.85, THICK, high), front: true })
      else out.push(box(p.side === 'left' ? -HU : HU, 0, THICK, long, high))
    } else if (p.what === 'roof' && share > 0.3) { const s = p.side === 'left' ? -1 : 1; out.push({ from: [s < 0 ? -HU - 0.4 : 0, HIGH - 0.4, -HV - 0.4], to: [s < 0 ? 0 : HU + 0.4, TOP + 0.2, HV + 0.4], roof: { top: TOP, fall: slope } }) }
    for (const o of out.slice(from)) o.of = p
  }
  return out
}
const known = new WeakMap<Built[], Solid[]>()
function solidsOf(built: Built[]): Solid[] {
  let all = known.get(built)
  if (all) return all
  known.set(built, all = [])
  for (const home of homesOf(built)) {
    const { x, z, turn } = home, cover = home.parts.find(p => p.what === 'cover')
    const panes = home.kind === 'house' ? housePanes(home) : cover && done(cover) > 0.3 ? [{ from: [-1.1, 0, -1.1], to: [1.1, 1.3, 0.4], roof: { top: 0.94, fall: 0.9, back: true }, of: cover } satisfies Pane] : []
    if (panes.length) all.push({ x, z, turn, home, y: home.kind === 'house' ? level(home) : ground(x, z), far: 3.2, panes })
  }
  for (const b of built) if (!b.site && !b.held && done(b) > 0.3) { const panes = tall(b); if (panes.length) all.push({ x: b.x, z: b.z, turn: b.turn, y: ground(b.x, b.z), far: 1.2, panes }) }
  return all
}
export type Spot = [u: number, y: number, v: number]
/** Where the line from a to c goes into it, 0 to 1. undefined: it goes past it. */
export function meets({ from, to, roof }: Pick<Pane, 'from' | 'to' | 'roof'>, a: Spot, c: Spot): number | undefined {
  let near = 0, far = 1
  for (const i of [0, 1, 2] as const) {
    const d = c[i] - a[i]
    if (Math.abs(d) < 1e-6) { if (a[i] < from[i] || a[i] > to[i]) return; continue }
    const p = (from[i] - a[i]) / d, q = (to[i] - a[i]) / d
    near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q))
    if (near > far) return
  }
  if (!roof) return near
  const over = (k: number) => a[1] + (c[1] - a[1]) * k - roof.top + roof.fall * (roof.back ? -(a[2] + (c[2] - a[2]) * k) : Math.abs(a[0] + (c[0] - a[0]) * k))
  const p = over(near), q = over(far)
  return p * q <= 0 ? near + (p === q ? 0 : ((far - near) * p) / (p - q)) : undefined // it comes in under the roof and goes out over it, or the other way
}
const BODY = [[0, 0.35], [0, 0.75], [0, 1.1], [-0.25, 0.65], [0.25, 0.65]] as const // to the side, and up
const EYES = 2 // so high over his feet is the camera, when nobody says it
/** How much of him is behind what he built, seen from p: 0 nothing, 1 all. y: the height of his feet, and of p. The open front of the house that he is in does not count, because the window takes it away. */
export function behindBuilt(built: Built[], x: number, z: number, p: { x: number; y?: number; z: number }, y = standing(built, x, z)): number {
  const dx = p.x - x, dz = p.z - z, long = Math.hypot(dx, dz) || 1, mine = homeAt(built, x, z), eye = p.y ?? y + EYES
  const near = solidsOf(built).filter(s => { const k = Math.min(1, Math.max(0, ((s.x - x) * dx + (s.z - z) * dz) / long ** 2)); return Math.hypot(x + dx * k - s.x, z + dz * k - s.z) < s.far })
  if (near.some(s => s.home && s.home.id !== mine?.id && within(s.home, p.x, p.z, 0.3) && eye < s.y + (s.home.kind === 'house' ? TOP : 1.3))) return 1 // the camera is in it
  let hit = 0
  for (const [side, up] of BODY) {
    const ax = x + (dz / long) * side, az = z - (dx / long) * side
    if (near.some(s => { const [u, v] = local(s, ax, az), [e, f] = local(s, p.x, p.z), a: Spot = [u, y + up - s.y, v], c: Spot = [e, eye - s.y, f]; return s.panes.some(o => !(o.front && s.home!.id === mine?.id) && meets(o, a, c) !== undefined) })) hit++
  }
  return hit / BODY.length
}

/** The walls and roofs on the way of a look, as they are drawn, and how many metres away. mine: the home that he is in. The window takes its open front away. */
export function wallsOn(built: Built[], [x, y, z]: Spot, [dx, dy, dz]: Spot, far: number, mine?: string): { t: number; of: Built }[] {
  return solidsOf(built).flatMap(s => {
    if (!s.home) return []
    const [u, v] = local(s, x, z), [e, f] = local(s, x + dx * far, z + dz * far)
    return s.panes.flatMap(o => { const k = o.of && !(o.front && s.home!.id === mine) ? meets(o, [u, y - s.y, v], [e, y + dy * far - s.y, f]) : undefined; return k ? [{ t: k * far, of: o.of! }] : [] })
  })
}

/** A bush for the eye of the camera: its middle, how far its leaves go to the side, and how high it is. kind: its name, for the one who looks. */
export type Leafy = { x: number; z: number; r: number; high: number; kind?: string }
let small: (x: number, z: number, r: number) => Leafy[] = () => []
/** The small bushes are only in the picture, so the garden that draws them says where they stand. */
export const bushesFrom = (of: typeof small) => { small = of }
export const smallBushes = (x: number, z: number, r: number) => small(x, z, r)
/** How much of him is behind the bushes, seen from p: 0 nothing, 1 all that one can see of him. From high up one looks over a low one. */
export function behindBushes(x: number, z: number, p: { x: number; y?: number; z: number }): number {
  const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz) || 1, feet = ground(x, z), eye = (p.y ?? feet + EYES) - feet, all = [...small(x + dx / 2, z + dz / 2, far / 2 + 1), ...newBushesNear(x + dx / 2, z + dz / 2, far / 2 + 2).map(o => ({ x: o.x, z: o.z, r: 0.55 * o.size, high: o.size }))]
  let open = 1
  for (const o of all) {
    const k = ((o.x - x) * dx + (o.z - z) * dz) / far ** 2, off = Math.hypot(o.x - x - dx * k, o.z - z - dz * k)
    if (k <= 0 || k >= 1 || off > o.r + SIDE) continue
    // The lines from the camera to his feet and to his ears, at the bush: how much between them it covers.
    const low = eye * k, high = TALL + (eye - TALL) * k, up = Math.min(1, Math.max(0, (ground(o.x, o.z) - feet + o.high - low) / (high - low)))
    open *= 1 - up * Math.min(1, (o.r + SIDE - off) / (2 * SIDE)) * 0.9 // its leaves are never quite closed
  }
  return 1 - open
}
const TALL = 1.1, SIDE = 0.25 // so high and so far to the side is he
