/** For the tests: a life that has a home already, or some material, without the days that this takes. */
import type { TestContext } from 'node:test'
import './tmp.ts'
import type { World } from '../src/server/world.ts'
import { MINUTE, until } from '../src/shared/clock.ts'
import { fill, form, type FormName, type Have, type Side } from '../src/shared/craft.ts'
import { homesOf, outOf, siteFor, type Built, type Home } from '../src/shared/made.ts'
import { blocked, canReach, connected, findPath, ground, treesNear, waterNear, type Pt } from '../src/shared/land.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { openLand } from '../src/shared/terrain.ts'
import { landOf } from '../src/server/newland.ts'

/** All tests live on the land of this number: a lake, a pool, a great tree, thick pines and berry bushes are near. */
export const SEED = 111
process.env.SEED = String(SEED)
export const LAND = landOf(SEED)
openLand(LAND)
/** A flat, free, dry spot near this one, counted from where his life began. Nothing lies there that he could take, and he can walk to it. */
export function spot(dx: number, dz: number, room = 1.2): Pt {
  const [x, z] = [LAND.at[0] + dx, LAND.at[1] + dz]
  for (let r = 0; r < 14; r += 0.5) for (let i = 0, n = Math.max(1, Math.ceil(r * 4)); i < n; i++) {
    const a = (i / n) * 6.283, p: Pt = [x + Math.cos(a) * r, z + Math.sin(a) * r], round: Pt[] = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [p[0] + Math.cos(k * 0.785) * room, p[1] + Math.sin(k * 0.785) * room])
    if (blocked(...p) || round.some(q => blocked(...q) || ground(...q) < 0 || Math.abs(ground(...q) - ground(...p)) > 0.12 * room) || waterNear(...p, 1.6) || sourcesNear(p, 1.7).length || !connected(LAND.at, p)) continue
    const end = findPath(LAND.at, p).at(-1)!
    if (Math.hypot(end[0] - p[0], end[1] - p[1]) < 0.1) return p
  }
  throw new Error(`no free spot near ${dx}, ${dz}`)
}
/** What is there in the middle of this land. */
export const NATURE = landmarksNear(...LAND.at, 48).filter(p => connected(LAND.at, p.stand))
export const SOURCES = (() => { const can = canReach(LAND.at); return sourcesNear(LAND.at, 45).filter(o => can(o.at)) })()
export const TREES = treesNear(...LAND.at, 100)
export const at = (dx: number, dz: number, room?: number) => { const [x, z] = spot(dx, dz, room); return { x, z } }

const OF: Partial<Record<FormName, Have>> = {
  frame: { stick: 10, pole: 1 }, cover: { fern: 12 }, post: { log: 1 }, floor: { board: 8 }, beams: { pole: 4, vine: 4 }, wall: { stick: 14, clay: 5 }, roof: { stick: 8, board: 8 }, door: { board: 3, vine: 2 },
  bed: { pole: 5, fern: 5, vine: 2 }, table: { board: 3, pole: 2, vine: 2 }, shelf: { board: 3, pole: 2, vine: 2 }, box: { board: 5, vine: 1 }, bench: { log: 2, vine: 1 }, chair: { board: 1, pole: 2, vine: 1 }, swing: { board: 1, rope: 2 }, bridge: { log: 4, vine: 3 },
}
/** A finished thing or part. far: 0 to 1, how much of it is done. */
export function thing(w: World, what: FormName, at: { x: number; z: number; turn: number }, more: Partial<Built> = {}, far = 1): Built {
  const f = form(what), b: Built = { id: `b${++w.state.made}`, what, name: what, x: at.x, z: at.z, turn: at.turn, craft: 0.7, at: w.now(), mix: fill(f, OF[what] ?? {}).mix, work: f.hours, left: f.hours * (1 - far), wear: 0, ...more }
  w.state.built = [...w.state.built, b]
  return b
}
function site(kind: 'house' | 'shelter', w: World) {
  for (const [dx, dz] of [[4, 2], [8, 8], [2, 10], [-4, 3], [12, 1], [-13, 2], [0, 16]] as const) for (let h = 0; h < 6.3; h += 0.4) { const [x, z] = [LAND.at[0] + dx, LAND.at[1] + dz], s = siteFor(kind, w.state.built, { x, z, heading: h }, []); if (typeof s !== 'string') return s }
  throw new Error('no place for it')
}
export function shelter(w: World, far = 1): Home {
  const at = site('shelter', w), more = { site: `s${++w.state.made}` }
  thing(w, 'frame', at, more); thing(w, 'cover', at, more, far)
  return homesOf(w.state.built).at(-1)!
}
export function house(w: World): Home {
  const at = site('house', w), id = `s${++w.state.made}`, part = (what: FormName, side: Side = '') => thing(w, what, at, { site: id, side })
  for (const c of ['front left', 'front right', 'back right', 'back left'] as const) part('post', c)
  part('floor'); part('beams')
  for (const c of ['back', 'left', 'right', 'front'] as const) part('wall', c)
  part('roof', 'left'); part('roof', 'right'); part('door')
  const put = (what: FormName, u: number, v: number) => { const [x, z] = outOf(at, u, v); thing(w, what, { x, z, turn: at.turn }) }
  put('bed', -0.6, -1.05); put('table', 1.1, -1.2)
  return homesOf(w.state.built).find(h => h.id === id)!
}
/** Lays things on the ground beside him. */
export function heap(w: World, has: Have, wet = 0) {
  const s = w.state
  s.heaps = [...s.heaps, { id: `h${++s.made}`, x: s.x + 0.3, z: s.z + 0.3, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet }])) }]
}
/** A fire beside him that burns for some hours. */
export function fire(w: World, hours = 6) { const s = w.state; s.fires = [{ id: `f${++s.made}`, x: s.x + 1, z: s.z, until: w.now() + hours * 1_200_000 }]; return s.fires[0]! }
/** Goes there, and waits until he is there. */
export const go = (t: TestContext, w: World, where: string) => { const r = w.walkTo(where); t.mock.timers.tick(120_000); return r }
/** Waits until his work is over. */
export const settle = (t: TestContext, w: World) => { for (let i = 0; i < 900 && w.state.activity.kind !== 'idle'; i++) t.mock.timers.tick(MINUTE) }
/** The next time that his clock shows this hour. The clock of the computer is read once: with two looks a millisecond can go by between them, and it is still the time of day before. */
export function nextAt(hour: number): number { const now = Date.now(); return Math.ceil(now + until(hour, now)) }
