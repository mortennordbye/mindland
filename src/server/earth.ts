/**
 * The ground that he changed, in one world: the areas, the work that is begun, and the water behind his walls of earth. Everything that asks how high the ground is gets it from here, through putOver() in land.ts.
 * The areas are in area.<i>_<j>.json, and the work and the pools in ground.json, so both go back in time with him. Together with world.json they are always of one moment: see together.ts.
 */
import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { dated, N, type AreaFile, type Grounds, type Pool } from '../shared/ground.ts'
import { groundIsNew, putOver } from '../shared/land.ts'
import { HOLDS, POOL } from '../shared/play.ts'
import { pondOf, standing } from '../shared/pond.ts'
import { STEP, terrain } from '../shared/terrain.ts'
import { Areas } from './areas.ts'
import { load } from './keep.ts'
import { Together } from './together.ts'

export type How = 'hole' | 'heap' | 'bank' | 'flat' | 'path' | 'close' | 'dam' | 'lay'
/**
 * One piece of work in the ground. x, z: its middle. turn: to where he looked. r, l: half of its size across and along. deep: metres down or up. level: how high the ground shall be, when he makes it flat. kind: what he lays. all, did: loads of earth or pieces.
 * name: what it is in words. first: a path between two places, which begins at its first end. A program from before does not know that and goes on from the middle.
 */
export type Job = { id: string; how: How; name: string; x: number; z: number; turn: number; r: number; l: number; deep: number; level?: number; kind?: string; all: number; did: number; at: number; done?: true; first?: true }
type File = { v: 1; next: number; jobs: Job[]; pools: (Pool & { at: number })[] }
const FILE = 'ground.json', MOST_JOBS = 60, SEES = 140 // metres round him that a window and his own eyes get: never more than nine areas
const UP = 0.04, EACH = 0.6 * HOUR // so much higher the water comes behind a wall, and how long that takes

export class Earth {
  readonly areas: Areas
  /** It counts up when the ground or the water on it is another one. */
  changed = 0
  #together: Together; #kept: File; #dirty = false
  #over = { high: (x: number, z: number) => this.areas.high(x, z), water: (x: number, z: number) => this.#water(x, z), laid: (x: number, z: number) => this.laid(x, z), path: (x: number, z: number) => this.#path(x, z) }
  #stands: ReturnType<typeof standing> | undefined
  constructor(dir: string) {
    this.#together = new Together(dir) // it can bring files that a cut save left behind
    this.areas = new Areas(dir, undefined, why => console.error(`A part of the ground that he changed is lost: ${why} Until the file is back, the ground there is as it was at the beginning, and he cannot change it.`), true)
    this.#kept = load<File>(join(dir, FILE), { v: 1, next: 1, jobs: [], pools: [] })
    putOver(this.#over)
  }
  close(): void { putOver(undefined, this.#over) }
  /** The ground and his world, as one. state: what world() writes to world.json. */
  save(state: { whole?: number }, world: () => void): void {
    const { changed } = this.areas, { jobs, pools } = this.#kept
    if (!this.#dirty && !Object.keys(changed).length) return world()
    const mine = { ...this.#kept, jobs: [...jobs], pools: pools.map(p => ({ ...p })) } satisfies File // it must not change any more while it waits
    if (!this.#together.save(state, { ...changed, ...(this.#dirty && { [FILE]: mine }) }, world)) return
    this.areas.written(changed); this.#dirty = false
  }

  // ---- the work

  get jobs(): readonly Job[] { return this.#kept.jobs }
  job(id: string): Job | undefined { return this.#kept.jobs.find(j => j.id === id) }
  add(j: Omit<Job, 'id'>): Job {
    const k = this.#kept, job = { ...j, id: `g${k.next++}` }
    k.jobs.push(job)
    // Only the words are lost with an old one. The ground stays as he made it.
    if (k.jobs.length > MOST_JOBS) { const old = k.jobs.find(o => o.done && !k.pools.some(p => p.id === o.id)) ?? k.jobs[0]!; k.jobs = k.jobs.filter(o => o !== old) }
    this.#dirty = true
    return job
  }
  put(j: Job): Job { this.#kept.jobs = this.#kept.jobs.map(o => (o.id === j.id ? j : o)); this.#dirty = true; return j }
  drop(ids: readonly string[]): void { this.#kept.jobs = this.#kept.jobs.filter(o => !ids.includes(o.id)); this.#dirty = true }

  // ---- the ground

  /** The land of the seed and his change of it, in metres. */
  seed = (x: number, z: number): number => terrain().ground(x, z)
  high(x: number, z: number): number { return this.areas.high(x, z) }
  /** The area of a point, and the point in it. */
  #point<T>(x: number, z: number, f: (a: AreaFile, key: string) => T): T | undefined { const a = this.areas.at(x, z); return a && f(a, `${Math.round(x / STEP) - a.i * N},${Math.round(z / STEP) - a.j * N}`) }
  laid(x: number, z: number): string | undefined { return this.#point(Math.round(x / STEP) * STEP, Math.round(z / STEP) * STEP, (a, k) => a.laid[k]) }
  /** Does a path of his lie here? Then nothing comes to lie or to stand on it by itself. */
  #path(x: number, z: number): boolean {
    return this.#kept.jobs.some(j => { if (j.how !== 'lay' || !j.name.startsWith('path ')) return false; const s = Math.sin(j.turn), c = Math.cos(j.turn), a = x - j.x, b = z - j.z; return Math.abs(a * s + b * c) < j.l + 0.1 && Math.abs(a * c - b * s) < j.r + 0.1 }) && [0, -STEP, STEP].some(a => [0, -STEP, STEP].some(b => this.laid(x + a, z + b)))
  }
  day(x: number, z: number): number { return this.#point(Math.round(x / STEP) * STEP, Math.round(z / STEP) * STEP, (a, k) => a.day[k]) ?? 0 }
  /** The one way to change it. Then all that asks for the ground gets the new one, also the ways that he found before. */
  change(x: number, z: number, r: number, now: number, f: (a: AreaFile) => AreaFile): void {
    let other = false
    this.areas.change(x, z, r, a => { const b = f(a); other = b !== a; return dated(a, b, Math.floor(now / DAY)) })
    if (!other) return
    this.changed++
    for (const p of this.#kept.pools) if (Math.hypot(p.x - x, p.z - z) < r + POOL + 4) this.#look(p, now, p.rise)
    groundIsNew(x, z, r + STEP)
  }
  /** Grass does not come back where he goes. */
  tread(x: number, z: number, now: number): void {
    const today = Math.floor(now / DAY), near = [-1, -0.5, 0, 0.5, 1]
    if (!this.areas.at(x, z) || this.areas.lost(x, z, 3) || !near.some(a => near.some(b => this.day(x + a, z + b) && this.day(x + a, z + b) !== today))) return
    this.areas.change(x, z, 1.5, a => { const day = { ...a.day }; for (const u of near) for (const v of near) { const gx = Math.round((x + u) / STEP) - a.i * N, gz = Math.round((z + v) / STEP) - a.j * N, k = `${gx},${gz}`; if (a.day[k] !== undefined) day[k] = today } return { ...a, day } })
    this.changed++
  }

  // ---- the water behind a wall of earth

  get pools(): readonly Pool[] { return this.#kept.pools }
  /** A wall stands across the stream now, or it is another one. true: the water is behind it. */
  holds(id: string, x: number, z: number, up: readonly [number, number], now: number): boolean {
    const had = this.#kept.pools.find(p => p.id === id), p = had ?? { id, x, z, up, rise: 0, at: now }
    if (!this.pond(p, HOLDS)) return false
    if (!had) { this.#kept.pools.push(p); this.#dirty = true }
    return true
  }
  /** The pool as it would be when the water has come so high. */
  pond(p: Pick<Pool, 'x' | 'z' | 'up'>, most: number) { const land = terrain(); return pondOf((a, b) => land.ground(a * STEP, b * STEP) + this.areas.high(a * STEP, b * STEP), (a, b) => land.ground(a * STEP, b * STEP), p.x, p.z, p.up, most) }
  #look(p: File['pools'][number], now: number, most: number) {
    const rise = most > 0 ? this.pond(p, most)?.rise ?? 0 : 0
    if (Math.abs(rise - p.rise) < 1e-6 && now < p.at) return
    if (Math.abs(rise - p.rise) > 1e-6) { p.rise = rise; this.changed++; groundIsNew(p.x, p.z, POOL + 4) }
    p.at = now; this.#dirty = true; this.#stands = undefined
  }
  #water(x: number, z: number): number { return this.#kept.pools.length ? (this.#stands ??= standing(this.#kept.pools.flatMap(p => (p.rise > 0 && this.pond(p, p.rise)) || [])))(x, z) : 0 }
  /** The water comes up slowly. */
  tick(now: number): void { for (const p of this.#kept.pools) if (now - p.at >= EACH && p.rise < HOLDS - 1e-6) this.#look(p, now, Math.min(HOLDS, p.rise + UP * Math.floor((now - p.at) / EACH))) }

  /** What a window and his own eyes get. */
  view(x: number, z: number, now: number): Grounds {
    const areas = this.areas.near(x, z, SEES)
    return { areas: Object.fromEntries(areas.map(a => [`${a.i},${a.j}`, a])), pools: this.#kept.pools.filter(p => p.rise > 0 && Math.hypot(p.x - x, p.z - z) < 2 * SEES).map(({ id, x, z, up, rise }) => ({ id, x, z, up, rise })), today: Math.floor(now / DAY) }
  }
}
