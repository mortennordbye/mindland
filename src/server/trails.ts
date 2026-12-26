/** Keeps how his feet wear the ground: trails.json in the folder of his life. Only with "trails". */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dayOf, HOUR } from '../shared/clock.ts'
import { stuffIn } from '../shared/craft.ts'
import { areaAt, lookAhead, Walk, type Pt, type Work } from '../shared/land.ts'
import { landmarksAhead } from '../shared/landmarks.ts'
import { walkable } from '../shared/made.ts'
import { sourcesNear } from '../shared/nature.ts'
import { isLight, yearAt } from '../shared/seasons.ts'
import { placeCalled, standAt } from '../shared/seen.ts'
import { poseAt, type State } from '../shared/state.ts'
import { BARE, CELL, endAt, fade, FLAT, freshTrails, joins, linesOf, MOST_WEAR, tread, wearAt, type End, type TrailsFile, type TrailsShown } from '../shared/trails.ts'
import { load, saveLater } from './keep.ts'
import type { Fact, Lends, Part } from './part.ts'
import { setBack } from './pause.ts'

const SEES = 10 // metres: so near he sees how the ground is
const SLICE = 6 // ms of the old walks in one piece of work
const ENDS_AT_ONCE = 2 // ends of paths that get their name in one pulse: each one asks for all the water that he knows
const GRASSY = new Set(['garden', 'wild meadow', 'berry slope']) // elsewhere no grass lies flat, because there is little of it
/** A path that joins two places that he knows, as he can hear of it. */
type Joined = { id: string; from: string; to: string; bare: boolean; at: Pt; line: readonly (readonly [number, number, number])[] }
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

export class Trails implements Part {
  readonly name = 'trails' as const
  #file: string
  #dir: string
  #f: TrailsFile | undefined
  #way: { path: Pt[]; done: number } | undefined // the walk that he is on, and how many metres of it are in the ground
  #shown: TrailsShown | undefined
  #joined: Joined[] | undefined // undefined: not all of the lines have their names yet
  #last: Joined[] = [] // the ones before, for what he hears just then
  #ends = new Map<string, End | undefined>() // the place at each end of a line, as long as he knows the same places
  #known = ''
  #worn = ''
  #old = false // his old walks are not all in the ground yet
  #ended = false
  #opened = true // the first look since the start
  constructor(l: Lends) { this.#dir = l.dir; this.#file = join(l.dir, 'trails.json') }
  get file(): TrailsFile | undefined { return this.#f }
  /** Are the walks from before the first start still on their way? */
  get reading(): boolean { return this.#old }

  pulse(s: State, now: number): void {
    const f = this.#f ?? this.#open(s, now), n = f.last?.join()
    this.#walks(f, s, now); this.#opened = false
    let other = f.last?.join() !== n
    if (now - f.at >= HOUR) { fade(f, now); other = true }
    if (other) this.#new(f)
    if (!this.#joined && this.#shown) this.#joined = this.#names(this.#shown, s)
  }
  shows(): TrailsShown | undefined { return this.#shown }

  // ---- what he hears

  tell(s: State, now: number): Fact[] {
    const f = this.#f, heard = f?.heard ?? {}, today = dayOf(now)
    if (!f || this.#old || (this.#shown && !this.#joined) || !isLight(now, s) || yearAt(now, s).snow > 0.3 || Object.values(heard).some(h => h.day === today)) return []
    const here: Pt = [s.x, s.z], out: Fact[] = [], paths = this.#joined ?? []
    for (const p of paths) {
      const had = heard[p.id], fresh = !had || had.step === 'gone'
      if (!fresh && (had.step === 'bare' || !p.bare)) continue
      if (!p.line.some((q, i) => near(here, q, p.line[i + 1] ?? q) <= SEES)) continue
      const flat = GRASSY.has(areaAt(...p.at)) ? 'The grass lies flat' : 'The ground is trodden flat'
      out.push({ key: `trails ${p.id} ${p.bare ? 'bare' : 'flat'} ${(had?.n ?? 0) + (fresh ? 1 : 0)}`, weight: fresh ? 0.6 : 0.5, spots: [p.line[0]!, p.line.at(-1)!].map(([x, z]) => [x, z] as const), text: !fresh ? `The path from ${p.from} to ${p.to} is bare earth.` : p.bare ? `A line of bare earth goes from ${p.from} to ${p.to}. Your own feet made it.` : `${flat} in a line from ${p.from} to ${p.to}. Your own feet made it.` })
    }
    for (const [id, h] of Object.entries(heard)) if (h.step !== 'gone' && !paths.some(p => p.id === id) && dist(here, h.at) <= SEES && grown(f, h.at) && !this.#shown?.lines.some(l => l.some((q, i) => near(h.at, q, l[i + 1] ?? q) < 2))) {
      const to = id.split('>')[1]!
      out.push({ key: `trails ${id} gone ${h.n}`, weight: 0.4, spots: [h.at], text: GRASSY.has(areaAt(...h.at)) ? `Grass stands again in the old path to ${to}.` : `Nothing shows any more of the old path to ${to}.` })
    }
    return out
  }
  told(keys: readonly string[], now: number): void {
    const f = this.#f; if (!f) return
    for (const k of keys) {
      const [, id, step, n] = /^trails (.+) (flat|bare|gone) (\d+)$/.exec(k) ?? []
      if (!id) continue
      const at = (this.#joined ?? this.#last).find(p => p.id === id)?.at ?? f.heard?.[id]?.at
      if (at) f.heard = { ...f.heard, [id]: { step: step as 'flat', n: Number(n), at: [at[0], at[1]], day: dayOf(now) } }
    }
    this.#keep()
  }

  held(by: number): void { if (by > 0 && this.#f) { this.#f.at += by; this.#keep() } }
  wentBack(now: number, by: number): void {
    if (!this.#f) return
    this.#f = setBack(this.#f, now, by)
    for (const h of Object.values(this.#f.heard ?? {})) h.day = Math.min(h.day, dayOf(now))
    this.#keep()
  }
  close(): void { this.#ended = true }

  // ---- his steps

  #open(s: State, now: number): TrailsFile {
    const had = this.#had(), f: TrailsFile = this.#f = { ...freshTrails(now), ...had }
    if (!had) this.#before(s, now)
    this.#new(f)
    return f
  }
  /** What was kept. A broken file is none: his old walks give the most of it again, and a broken file would also stop each copy of him. */
  #had(): Partial<TrailsFile> | undefined {
    if (!existsSync(this.#file)) return
    try { const f = load<Partial<TrailsFile> | null>(this.#file, null); return f?.wear && typeof f.wear === 'object' ? f : undefined } catch (e) { if (!(e instanceof SyntaxError)) throw e }
  }
  /** What he went of his way since the last time. He turns round trees and stones, so it is the way itself and not a straight line. Some steps round one spot while he thinks are no way. */
  #walks(f: TrailsFile, s: State, now: number) {
    const a = s.activity, on = a.kind === 'walk' && !a.about ? a : undefined, p = poseAt(s, now), here: Pt = [p.x, p.z], had = this.#way
    if (had && !(on && same(on.path, had.path))) { // it ended, or he stopped on the way
      const to = along(had.path, here, had.done)
      if (to.off < 2) this.#go(f, had, to.far)
      this.#way = undefined
    }
    if (!on) return
    const far = p.walked - (on.before ?? 0), from = !this.#way && this.#opened && f.last ? along(on.path, f.last, 0) : undefined
    this.#way ??= { path: on.path, done: from && from.off < 1 && from.far <= far ? from.far : 0 } // after a new start he can be in the middle of it
    this.#go(f, this.#way, far)
  }
  #go(f: TrailsFile, w: { path: Pt[]; done: number }, to: number) {
    if (to < w.done + 0.3) return
    let far = 0
    for (let i = 1; i < w.path.length; i++) {
      const a = w.path[i - 1]!, b = w.path[i]!, d = dist(a, b), u = Math.max(0, w.done - far), v = Math.min(d, to - far), at = (k: number): Pt => [a[0] + ((b[0] - a[0]) * k) / d, a[1] + ((b[1] - a[1]) * k) / d]
      if (d > 1e-6 && v > u) tread(f, at(u), at(v))
      far += d
    }
    w.done = to
  }
  /** Lines are made again only when a cell became another one: grass that stands, that lies flat, or bare earth. */
  #new(f: TrailsFile) {
    let flat = 0, bare = 0
    for (const k in f.wear) { const v = f.wear[k]!; if (v >= FLAT) { flat++; if (v >= BARE) bare++ } }
    const worn = `${flat} ${bare}`
    if (worn !== this.#worn && !this.#old) { this.#worn = worn; const l = linesOf(f); if (l.key !== (this.#shown?.key ?? '')) { this.#shown = l.key ? l : undefined; this.#last = this.#joined ?? this.#last; this.#joined = undefined } }
    this.#keep()
  }
  /** The names of the paths, some ends in each pulse. undefined: there is more to do. */
  #names(shown: TrailsShown, s: State): Joined[] | undefined {
    const known = `${Object.entries(s.seen.places).map(([id, k]) => `${id} ${k.what} ${k.spot}`)} ${s.built.map(b => `${b.id} ${b.name} ${b.x} ${b.z} ${b.left > 0}`)}`, out: Joined[] = []
    if (known !== this.#known) { this.#known = known; this.#ends.clear() }
    const ends = shown.lines.flatMap(l => [l[0]!, l.at(-1)!]).map(p => ({ p, key: `${p[0]} ${p[1]}` }))
    let asked = 0
    for (const { p, key } of ends) if (!this.#ends.has(key)) { if (++asked > ENDS_AT_ONCE) return; this.#ends.set(key, endAt(p, s)) }
    const now = new Set(ends.map(e => e.key)); for (const k of this.#ends.keys()) if (!now.has(k)) this.#ends.delete(k)
    for (const line of shown.lines) {
      const j = joins(line, s, p => this.#ends.get(`${p[0]} ${p[1]}`)), [from, to] = j ?? [], id = `${from}>${to}`
      if (j && !out.some(o => o.id === id)) { const m = line[Math.floor(line.length / 2)]!, n = line[Math.floor(line.length / 2) - 1]!; out.push({ id, from: j[0], to: j[1], line, at: [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2], bare: line.filter(p => p[2] >= BARE).length >= line.length * 0.7 }) }
    }
    return out
  }
  /** No file before he went somewhere, and not while his old walks are only half in the ground: then the next start would not look for them. */
  #keep() { const f = this.#f; if (f && !this.#old && (Object.keys(f.wear).length || f.heard)) saveLater(this.#file, f) }

  // ---- his life before the first start

  /** Reads his journal once, a little at a time, and puts the walks between places that are still there into the ground, each at its own time. Only where he went stays, and no word. */
  #before(s: State, now: number) {
    const journal = join(this.#dir, 'journal.jsonl')
    if (!existsSync(journal)) return
    const old = freshTrails(now), work = (function* (): Work { yield; yield* oldWalks(readFileSync(journal), s, old) })(), end = (bad?: unknown) => {
      if (bad) console.error('His old paths could not be read, so they begin today:', bad instanceof Error ? bad.message : bad)
      const f = this.#f!; this.#old = false
      if (!bad) { fade(old, Math.max(old.at, f.at)); for (const k in old.wear) f.wear[k] = Math.min(MOST_WEAR, (f.wear[k] ?? 0) + old.wear[k]!) }
      this.#new(f)
    }
    this.#old = true
    const go = () => {
      if (this.#ended) return
      try { for (const from = performance.now(); performance.now() - from < SLICE;) if (work.next().done) return end() } catch (e) { return end(e) }
      setImmediate(go)
    }
    setImmediate(go)
  }
}

const near = (p: Pt, a: readonly number[], b: readonly number[]) => { const dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, t = Math.min(1, Math.max(0, ((p[0] - a[0]!) * dx + (p[1] - a[1]!) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0]! - dx * t, p[1] - a[1]! - dz * t) }
/** Is no cell round this point trodden flat? A window gets only the longest paths, so a path that it does not get can still be there. */
const grown = (f: TrailsFile, [x, z]: Pt) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => wearAt(f, x + a * CELL, z + b * CELL) < FLAT))
const same = (a: readonly Pt[], b: readonly Pt[]) => a === b || (a.length === b.length && dist(a[0]!, b[0]!) < 1e-6 && dist(a.at(-1)!, b.at(-1)!) < 1e-6)
/** The point of a way that is nearest to p, not before "from": how many metres it is from its start, and how far p is off. */
function along(path: readonly Pt[], p: Pt, from: number): { far: number; off: number } {
  let far = 0, best = { far: from, off: Infinity }
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!, d = dist(a, b), t = d > 1e-6 ? Math.min(1, Math.max(0, (from - far) / d, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (d * d))) : 1, off = dist(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    if (far + d >= from && off < best.off) best = { far: far + d * t, off }
    far += d
  }
  return best
}

const THERE = 9 // metres: so near to a place he is at it
type Step = { at: number; place: string; to: string[] }
/** The walks of his journal, from place to place. Where the journal does not say where he was, no way is made up. */
export function* oldWalks(data: Buffer, s: State, f: TrailsFile): Work {
  const steps = new Map<number, Step>()
  for (let from = 0, n = 0; from < data.length; n++) {
    let to = data.indexOf(10, from); if (to < 0) to = data.length
    try {
      const o = JSON.parse(data.toString('utf8', from, to)) as { id: number; at: number; place?: string; did?: { name: string; input?: { target?: unknown }; result?: string }[] }
      steps.set(o.id, { at: o.at, place: String(o.place ?? ''), to: (o.did ?? []).flatMap(d => (d.name === 'walk_to' && d.result?.startsWith('You walked to') ? [String(d.input?.target ?? '')] : [])) }) // the same step again is newer
    } catch { /* a line that was cut */ }
    from = to + 1
    if (n % 20 === 19) yield
  }
  const ways = new Map<string, Pt[]>(), land = walkable(s.built)
  yield* lookAhead([s.x, s.z], land); yield* landmarksAhead([s.x, s.z]) // the land itself in small pieces, else the first place takes half a second
  let where: Pt | undefined, named = false
  /** Where he stands when he goes there from here: a place that he knows, a thing that lies there, or the nearest spot where he saw such a thing grow. */
  const spot = (name: string, from: Pt | undefined): { at: Pt; place: boolean } | undefined => {
    const me = from ? { ...s, x: from[0], z: from[1] } : s, p = placeCalled(me, name)
    if (p) return { at: standAt(me, p), place: true }
    if (!from) return
    const what = stuffIn(name), word = name.toLowerCase().replace(/^the /, ''), lies = s.items.filter(i => !i.mine && i.name === word).map(i => [i.x, i.z] as Pt), grows = what ? sourcesNear(from, 45).filter(o => o.what === what && Object.hasOwn(s.seen.things, o.id)).map(o => o.at) : []
    const all = (lies.length ? lies : grows).sort((a, b) => dist(a, from) - dist(b, from))
    return all[0] && { at: [all[0][0], all[0][1]], place: false }
  }
  const go = function* (to: Pt, at: number): Work {
    if (where && dist(where, to) > 2) {
      const k = `${where} ${to}`; let way = ways.get(k)
      if (!way) ways.set(k, way = (yield* new Walk(to, land).next(where)).path)
      if (Object.keys(f.wear).length) fade(f, at); else f.at = at
      if (dist(way.at(-1)!, to) < 4) for (let i = 1; i < way.length; i++) tread(f, way[i - 1]!, way[i]!)
    }
    where = to
    yield
  }
  for (const o of [...steps].sort((a, b) => a[0] - b[0]).map(([, o]) => o)) {
    if (o.place) { const p = spot(o.place, where); if (!p?.place) where = undefined; else if (!where || (dist(where, p.at) > THERE)) yield* go(p.at, o.at); named = true } else if (named) { where = undefined; named = false } // he left the place, and nobody wrote down for where
    for (const name of o.to) { const p = spot(name, where); if (p) { yield* go(p.at, o.at); named = p.place } else where = undefined }
  }
}
