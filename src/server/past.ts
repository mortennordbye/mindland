import { mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gunzipSync, gzip, gzipSync } from 'node:zlib'
import { DAY, dayOf, HOUR } from '../shared/clock.ts'
import { apply, dayStart, diff, indexAt, OFF, replay, stood, thingsOf, tidy, walkedOn, wayOf, type Been, type Break, type DayRecord, type DaySum, type Life, type Line, type Mark, type Moment, type Patch, type Same, type Sum } from '../shared/past.ts'
import { touches, type Grounds } from '../shared/ground.ts'
import { live, needs, poseAt, SPEED, type Drawing, type State, type View } from '../shared/state.ts'
import { older } from './grown.ts'
import { append, put } from './keep.ts'
import { isStrange } from '../shared/hand.ts'
import { visible } from '../shared/visible.ts'
import { isSpeech } from '../shared/speech.ts'
import { real } from './time.ts'
import { Wrapped } from './wrapped.ts'
import type { Own } from '../shared/story.ts'

/** What the record keeps: all that a window gets, but whole. What a window may know is decided when it is read. */
export type Kept = Omit<View, 'now' | 'cost' | 'speed'>
/** Raise this when windows may know less than before, or when a day is summed up in another way. Then the long view is made again. */
const RULE = 5
type Row = { v: number; d: number; lines: number; marks: Mark[]; off: [number, number][]; open: Patch; own: Patch }
const FRESH = 3000 // ms: so long the answer for today stays as it is for a window. The page asks again after the same time
const PACE = { rest: 4, free: 6000, most: 5000 } // the rest after the work is so many times as long, but one who looks at a few days does not feel it: only what is over free counts, and never more than most
const SHOWN = '.shown', ROOM = 24e6 // the answers for the days that are over, ready on the disk. In no revision and not in the second copy, but a copy of the whole disk has them, so they stay small. Made again after a start: a new program can show less than the old one
const PART = 10 // ms: after so long the world gets its turn, while a day is read
const packed = promisify(gzip)
const EACH = 6 // requests of one address that may wait: a page asks for some things at once
const NONE: Sum = { bars: {}, low: {}, skills: {}, did: {}, things: {}, made: 0, at: [0, 0], been: {} }

const folder = (dir: string) => join(dir, 'past')
const breaksFile = (dir: string) => join(folder(dir), 'breaks.jsonl')
function* linesOf<T>(text: string): Generator<T> { for (const l of text.split('\n')) if (l) { let v: T; try { v = JSON.parse(l) as T } catch { continue /* cut by a crash */ } yield v } }
const textOf = (file: string) => { try { const b = readFileSync(file); return (file.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''; throw e } }
/** The world was put back to an older moment. The record goes on, and says so. */
export function putBack(dir: string, at: number, to: number) { mkdirSync(folder(dir), { recursive: true }); append(breaksFile(dir), JSON.stringify({ at, to } satisfies Break) + '\n') }

// ---- the big moments, from the events in the state

const BIG: [Mark['kind'], RegExp][] = [['end', /^died\b/i], ['ill', /^caught a cold|\b(ill|sick|hurt|wounded|in danger|almost dead)\b/i], ['made', /^(built|finished|burned a pot of clay hard)\b/i], ['name', /^(named|took the name)\b/i]]
const SMALL = /^(walked|stood|sat|picked|put|said)\b/i
/** The first words of an event say what kind it is. */
const kindOf = (text: string) => {
  // The first fire, the first axe and the first wall are each a first time.
  if (/^(made|built) /i.test(text)) return text.toLowerCase().replace(/\b(front|back|left|right|\d+|the|an?)\b/g, '').replace(/\s+/g, ' ').trim()
  const w = text.toLowerCase().replace(/["“:].*$/s, '').replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/), first = w[0] ?? ''
  return w.slice(0, /^(a|an|the|it|something)$/.test(first) ? 3 : /^(a|an|the|to|up|out|down|in|on|behind|asleep)$/.test(w[1] ?? '') ? 2 : 1).join(' ')
}

const FIRST = ', for the first time', plain = (text: string) => (text.endsWith(FIRST) ? text.slice(0, -FIRST.length) : text)
/** What a window may know of the big moments: what one beside him could see, his names, and what it says of danger and death anyway. */
const open = (marks: Mark[]): Mark[] => marks.flatMap(m => {
  if (['end', 'back', 'visit', 'name'].includes(m.kind) || (m.kind === 'ill' && /^Was (in danger|almost dead|out of danger|alive)/.test(m.text))) return [m]
  const text = visible(plain(m.text))
  return text ? [{ ...m, text: m.text.endsWith(FIRST) ? text + FIRST : text }] : []
})

/** How often he did what on this day, and what stands out. known: the kinds of events that he had before, it grows here. */
function told(day: Moment<Kept>[], from: number, known: Set<string>): { marks: Mark[]; did: Record<string, number>; seen: Record<string, number> } {
  const marks: Mark[] = [], did: Record<string, number> = {}, outside: Record<string, number> = {}, seen = new Set<string>() // outside: only what one beside him could see
  let visit = -Infinity, back = from - 1
  for (const { v } of day) for (const { at } of v.state.back ?? []) if (at > back) { back = at; marks.push({ at, kind: 'back', text: 'Came back' }) }
  for (const { v } of day) for (const e of (v.state.events ?? []).slice(-12)) {
    const id = `${e.at} ${e.text}`
    if (e.at < from || seen.has(id)) continue
    seen.add(id)
    if (isSpeech(e.text)) { if (e.at - visit > HOUR) marks.push({ at: e.at, kind: 'visit', text: 'Somebody spoke to him' }); visit = e.at; continue }
    if (isStrange(e.text)) { did.strange = outside.strange = (did.strange ?? 0) + 1; marks.push({ at: e.at, kind: 'strange', text: e.text }); continue } // what the hand of the owner did, as he saw it
    const kind = kindOf(e.text), verb = /^(used|lit|went) /i.test(e.text) ? e.text.toLowerCase().split(' ').slice(0, 3).join(' ') : kind.split(' ')[0]!, first = !known.has(kind) && !SMALL.test(e.text), big = BIG.find(([, r]) => r.test(e.text))?.[0]
    known.add(kind)
    if (!/^(a|an|the|it|something|stood)$/.test(verb)) for (const all of visible(e.text) ? [did, outside] : [did]) all[verb] = (all[verb] ?? 0) + 1 // what he did, not what he saw
    if (big || first) marks.push({ at: e.at, kind: big ?? 'first', text: `${e.text.replace(/\.$/, '').replace(/\byou\b/g, 'him')}${first ? ', for the first time' : ''}` })
  }
  return { marks: marks.sort((a, b) => a.at - b.at), did, seen: outside }
}

function sumOf(day: Moment<Kept>[], d: number, did: Record<string, number>, been: Been): Sum {
  const bars: Record<string, number> = {}, low: Record<string, number> = {}, from = dayStart(d), n = 12
  let seen = 0
  for (let i = 0; i < n; i++) {
    const t = from + ((i + 0.5) * DAY) / n, m = day[indexAt(day, t)]
    if (!m || t - m.t > OFF || t > day.at(-1)!.t + OFF) continue
    seen++
    for (const [k, x] of Object.entries(needs(live(m.v.state, t), t))) { bars[k] = (bars[k] ?? 0) + x; low[k] = Math.min(low[k] ?? 100, Math.round(x)) }
  }
  for (const k of Object.keys(bars)) bars[k] = Math.round(bars[k]! / seen)
  const s = day.at(-1)!.v.state, things = thingsOf(s)
  const skills = Object.fromEntries(Object.entries(s.skills ?? {}).map(([k, p]) => [k, Math.round((typeof p === 'number' ? p : p?.level ?? 0) * 1000) / 1000]))
  return { bars, low, skills, did, things, made: typeof s.made === 'number' ? s.made : Object.values(things).reduce((n, l) => n + l.length, 0), at: [Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10], been }
}
/** The ground that he left behind is as it was, so it stays in the picture. Else each way there and back would write all of it once more. Only an area near him that is gone is as the seed made it again. */
export function left(was: Grounds, now: Grounds, at: { x: number; z: number }): Grounds {
  const gone = Object.entries(was.areas).filter(([k, a]) => !now.areas[k] && !touches(a, at.x, at.z, HERE))
  return gone.length ? { ...now, areas: { ...now.areas, ...Object.fromEntries(gone) } } : now
}
const HERE = 60 // metres: he only changes the ground near him, and the view of him goes further
const waysOf = (day: Moment<Kept>[], end = Infinity) => wayOf(day.map(m => ({ t: m.t, s: m.v.state })), end, SPEED)

/**
 * Everything that is needed to show any moment of his life again. One file for each of his days in DATA_DIR/past, packed when the day is over
 * and then never written again. It only listens to the world. He never learns of it.
 */
export class Past {
  #dir: string
  #data: string
  #what: () => Kept
  #outside: (v: Kept) => Kept
  #now: () => number
  #empty: Partial<State>
  #last: unknown
  #day = 0
  #file = ''
  #days = new Map<number, string[]>() // the files of each day, in the order of the time
  #rows = new Map<number, Row>()
  #sums: { open: unknown; own: unknown } = { open: NONE, own: NONE }
  #known = new Set<string>()
  #ready = new Map<string, Buffer>()
  #today = new Map<string, { size: number; till: number; body: Buffer }>()
  #shown = new Map<string, { size: number; good?: true }>() // what is ready on the disk, and its size. good: it was read once, and it was whole. The last used ones stay
  #owed = { ms: 0, at: 0 } // the rest that the reading still owes to the world
  #queue: Promise<unknown> = Promise.resolve()
  #waiting = 0
  #gave = 0 // ms that the world had for itself while a day was read
  #asked = new Map<string, number>() // how many requests of each address wait
  #story = new Map<boolean, { day: number; rows: number; till: number; body: Buffer }>()
  #sorry = false
  #wrapped: Wrapped

  /** what: the state now. outside: what a window may know of it. world: its time, and what a new one has. */
  constructor(dir: string, what: () => Kept, outside: (v: Kept) => Kept, world: { now: () => number; empty(): Partial<State> }) {
    const now = () => world.now()
    this.#data = dir; this.#dir = folder(dir); this.#what = what; this.#now = now; this.#empty = world.empty()
    this.#outside = outside
    this.#clear()
    this.#try(() => {
      mkdirSync(this.#dir, { recursive: true })
      const today = dayOf(now())
      const files = readdirSync(this.#dir).flatMap(f => { const m = /^(\d+)(?:-(\d+))?\.jsonl(\.gz)?$/.exec(f); return m ? [{ f, d: Number(m[1]), part: Number(m[2] ?? 0), gz: !!m[3] }] : [] })
      for (const { f, d, gz } of files.sort((a, b) => a.d - b.d || a.part - b.part || Number(a.gz) - Number(b.gz))) {
        const name = join(this.#dir, f)
        const open = name.slice(0, -3)
        if (gz && this.#days.get(d)?.includes(open)) { // a crash between packing and removing, or a second copy with both: the longer one is whole
          let long = 0
          try { long = gunzipSync(readFileSync(name)).length } catch { /* cut */ }
          if (long < statSync(open).size) continue
          rmSync(open)
          this.#days.set(d, this.#days.get(d)!.filter(o => o !== open))
        }
        this.#days.set(d, [...(this.#days.get(d) ?? []), name])
      }
      this.#open(today)
      const text = textOf(this.#file)
      if (text.endsWith('\n')) this.#last = replay(linesOf<Line>(text)).at(-1)?.v // else a crash cut the last line, and a full picture comes next
      this.#read()
    })
    this.note()
    this.#wrapped = new Wrapped(this.#dir, { days: () => [...this.#days.keys()], today: () => this.#day, now, name: () => what().name, born: () => what().state.born, breaks: () => this.breaks, open: d => ({ list: this.lines(d).map(m => ({ t: m.t, v: outside(m.v) })), marks: open(this.#rows.get(d)?.marks ?? this.#marks(d)) }) })
    setImmediate(() => this.#tidyUp())
  }

  #try(f: () => void) { try { f() } catch (e) { this.#last = undefined; if (!this.#sorry) console.error('The record of the past has a problem:', e instanceof Error ? e.message : e); this.#sorry = true } }

  /** The file for new lines of a day. A packed file never gets another line. */
  #open(d: number) {
    const have = this.#days.get(d) ?? [], last = have.at(-1), of = (k: string) => k.startsWith(`${d} `)
    for (const k of [...this.#ready.keys(), ...this.#shown.keys()].filter(of)) { this.#ready.delete(k); this.#shown.delete(k) } // the clock went back to a day that was over
    this.#today.clear()
    this.#day = d
    this.#file = last && !last.endsWith('.gz') ? last : join(this.#dir, `${d}${have.length ? `-${have.length}` : ''}.jsonl`)
    if (!have.includes(this.#file)) this.#days.set(d, [...have, this.#file])
  }

  /** Something in the world has changed. A failure here must not stop his life. */
  note = () => this.#try(() => {
    const t = Math.round(this.#now()), d = dayOf(t), now = this.#what(), last = this.#last as Kept | undefined, kept = now.ground && last?.ground ? { ...now, ground: left(last.ground, now.ground, poseAt(now.state, t)) } : now
    if (d !== this.#day) {
      const before = this.#last as Kept | undefined, old = this.#day
      this.#open(d)
      if (before && d === old + 1) { // each day can be read alone, from its first minute. The ground that he left yesterday does not come along
        const g = before.ground, near = now.ground?.areas
        this.#last = g && near ? { ...before, ground: { ...g, areas: Object.fromEntries(Object.entries(g.areas).filter(([k]) => near[k])) } } : before
        this.#write({ t: dayStart(d), all: this.#last })
      } else this.#last = undefined
      setImmediate(() => this.#tidyUp())
      return this.note()
    }
    if (!this.#last) { this.#last = tidy(kept); return this.#write({ t, all: this.#last }) }
    const p = diff(this.#last, kept)
    if (!p) return
    this.#last = apply(this.#last, p)
    this.#write({ t, d: p })
  })
  #write(l: Line<unknown>) { append(this.#file, JSON.stringify(l) + '\n'); this.#sorry = false }

  // ---- packing and the long view

  #index() { return join(this.#dir, 'days.jsonl') }
  #read() {
    const rows = [...linesOf<Row>(textOf(this.#index()))].filter(r => r.v === RULE), full = this.#full()
    // Each row says what is new after the one before it, so a hole makes the rest useless.
    if (rows.length > full.length || rows.some((r, i) => r.d !== full[i])) return rmSync(this.#index(), { force: true })
    for (const r of rows) this.#take(r)
  }
  #take(r: Row) {
    this.#rows.set(r.d, r)
    this.#sums = { open: apply(this.#sums.open, r.open), own: apply(this.#sums.own, r.own) }
    for (const m of r.marks) if (m.kind === 'first' || m.text.endsWith('for the first time')) this.#known.add(kindOf(m.text.replace(/, for the first time$/, '')))
  }
  /** The days that are over. */
  #full() { return [...this.#days.keys()].filter(d => d !== this.#day).sort((a, b) => a - b) }

  /** One day at a time, so that a long record never holds up the world. */
  #tidyUp() {
    this.#try(() => {
      for (const d of this.#full()) for (const f of this.#days.get(d)!) {
        if (f.endsWith('.gz')) continue
        const body = readFileSync(f), packed = gzipSync(body, { level: 9 })
        put(f + '.gz', packed)
        if (!gunzipSync(readFileSync(f + '.gz')).equals(body)) throw new Error(`${f} was not packed well`)
        this.#days.set(d, this.#days.get(d)!.map(o => (o === f ? f + '.gz' : o)))
        rmSync(f)
        setImmediate(() => this.#tidyUp())
        return
      }
      const d = this.#full().find(d => !this.#rows.has(d))
      if (d === undefined) { if (this.#wrapped.work()) real.after(50, () => this.#tidyUp()); return }
      if ([...this.#rows.keys()].some(o => o > d)) { this.#rows.clear(); this.#sums = { open: NONE, own: NONE }; this.#known.clear(); rmSync(this.#index(), { force: true }) }
      else {
        let r: Row
        try { r = this.#row(d) } catch { r = { v: RULE, d, lines: 0, marks: [], off: [], open: {}, own: {} } } // a damaged day has no numbers, and the next days go on
        append(this.#index(), JSON.stringify(r) + '\n')
        this.#take(r)
      }
      setImmediate(() => this.#tidyUp())
    })
  }
  #row(d: number): Row {
    const day = this.lines(d), { marks, did, seen } = told(day, dayStart(d), new Set(this.#known)), off = stood(day, dayStart(d + 1)), been = walkedOn((this.#sums.own as Sum).been, waysOf(day))
    const sum = (v: (v: Kept) => Kept, did: Record<string, number>) => (day.length ? sumOf(day.map((m, i) => (i === day.length - 1 ? { t: m.t, v: v(m.v) } : m)), d, did, been) : NONE)
    return { v: RULE, d, lines: day.length, marks, off, open: diff(this.#sums.open, sum(this.#outside, seen)) ?? {}, own: diff(this.#sums.own, sum(v => v, did)) ?? {} }
  }

  // ---- reading

  /** Every moment of a day, whole. */
  lines(d: number): Moment<Kept>[] {
    const all = replay((this.#days.get(d) ?? []).flatMap(f => { try { return [...linesOf<Line<Kept>>(textOf(f))].map(l => ('all' in l && l.all ? { ...l, all: { ...l.all, state: { ...this.#empty, ...l.all.state } } } : l)) } catch { return [] /* one broken file */ } }))
    return all.some((m, i) => i > 0 && m.t < all[i - 1]!.t) ? all.sort((a, b) => a.t - b.t) : all // somebody set the clock back
  }
  at(t: number): Moment<Kept> | undefined { const day = this.lines(dayOf(t)); return day[indexAt(day, t)] }
  get breaks(): Break[] { return [...linesOf<Break>(textOf(breaksFile(this.#data)))] }

  #marks(d: number, day = this.lines(d)) { return told(day, dayStart(d), new Set(this.#known)).marks }
  /** All that it needs of the days is taken before the first turn of the world, because his day can grow or end meanwhile. */
  async #record(d: number, own: boolean, old = false): Promise<DayRecord<Kept>> {
    const day = this.lines(d), lines: Line<Kept>[] = [], end = d === this.#day ? undefined : dayStart(d + 1), marks = this.#rows.get(d)?.marks ?? this.#marks(d, day), been = this.#before(d), known: Same = new WeakMap()
    let last: unknown, from = performance.now()
    for (const m of day) {
      const now = performance.now()
      if (now - from > PART) { await new Promise(r => setImmediate(r)); this.#gave += (from = performance.now()) - now }
      const w = own ? m.v : this.#outside(m.v), v = old ? older(w as View) as Kept : w
      if (last === undefined) { last = tidy(v); lines.push({ t: m.t, all: last as Kept }); continue }
      const p = diff(last, v, known)
      // What changed only inside him is no line for a window, but the world was there.
      if (p) { last = apply(last, p); lines.push({ t: m.t, d: p }) } else if (m.t - lines.at(-1)!.t > OFF / 4) lines.push({ t: m.t, d: {} })
    }
    return { d, lines, marks: own ? marks : open(marks), off: stood(day, end), been }
  }
  /** old: for a page that was open before the windows knew new kinds. */
  async #body(d: number, own: boolean, old: boolean): Promise<Buffer> {
    const key = `${d} ${own} ${old}`
    if (d === this.#day) {
      const size = statSync(this.#file, { throwIfNoEntry: false })?.size ?? 0
      const had = this.#today.get(key)
      if (had && (had.size === size || (!own && performance.now() < had.till))) return had.body
      const body = await packed(JSON.stringify(await this.#record(d, own, old)))
      if (d === this.#day) this.#today.set(key, { size, till: performance.now() + FRESH, body }) // else it ended meanwhile, and this is not all of it
      return body
    }
    const had = this.#had(key)
    if (had) return had
    const row = this.#rows.get(d), b = await packed(JSON.stringify(await this.#record(d, own, old)))
    if (d === this.#day) return b // the clock went back to it meanwhile
    this.#stays(key, b)
    if (!own && row && this.#rows.get(d) === row) this.#show(key, b) // before its row is made, not all of it is known
    return b
  }
  #stays(key: string, b: Buffer) { this.#ready.delete(key); this.#ready.set(key, b); if (this.#ready.size > 24) this.#ready.delete(this.#ready.keys().next().value!) } // the last used ones stay
  #shownAs(key: string) { return join(this.#data, SHOWN, `${key.replaceAll(' ', '-')}.gz`) }
  /** The answer for a day that is over, when it was made before. A broken file is no answer, and it is made again. */
  #had(key: string): Buffer | undefined {
    const on = this.#shown.get(key)
    let b = this.#ready.get(key)
    if (!b && on) try {
      b = readFileSync(this.#shownAs(key))
      if (b.length !== on.size) throw new Error('cut')
      if (!on.good) { gunzipSync(b); on.good = true }
    } catch { b = undefined; this.#shown.delete(key) }
    if (!b) return undefined
    this.#stays(key, b)
    if (on) { this.#shown.delete(key); this.#shown.set(key, on) }
    return b
  }
  #show(key: string, b: Buffer) {
    try {
      mkdirSync(join(this.#data, SHOWN), { recursive: true }); put(this.#shownAs(key), b, false); this.#shown.set(key, { size: b.length })
      let all = 0
      for (const { size } of this.#shown.values()) all += size
      for (const [k, { size }] of this.#shown) { if (all <= ROOM) break; rmSync(this.#shownAs(k), { force: true }); this.#shown.delete(k); all -= size }
    } catch { this.#clear() } // a full disk: it goes to his life, and the answers are made again
  }
  /** Nothing is ready on the disk any more. What cannot be taken away now is never read, and is written over. */
  #clear() { this.#shown.clear(); try { rmSync(join(this.#data, SHOWN), { recursive: true, force: true }) } catch (e) { console.error('The ready days could not be taken away:', e instanceof Error ? e.message : e) } }
  /** How long the reading rests after this work. */
  #rest(took: number): number {
    const now = performance.now(), o = this.#owed
    o.ms = Math.max(0, o.ms - (now - took - o.at)) + PACE.rest * took; o.at = now
    return Math.max(Math.min(200, took), Math.min(PACE.most, o.ms - PACE.free))
  }
  life(own = false): Life {
    const all = [...this.#days.keys()].sort((a, b) => a - b), days: [number, number][] = []
    for (const d of all) if (days.at(-1)?.[1] === d - 1) days.at(-1)![1] = d; else days.push([d, d])
    return { born: this.#what().state.born, days, marks: [...this.#rows.values()].flatMap(r => (own ? r.marks : open(r.marks)).filter(m => m.kind !== 'visit' && (m.kind === 'end' || m.kind === 'back' || m.text.endsWith('for the first time')))), breaks: this.breaks }
  }
  progress(own: boolean): { born: number; days: DaySum[]; breaks: Break[] } {
    const today = this.#days.has(this.#day) ? [this.#row(this.#day)] : []
    return { born: this.#what().state.born, days: [...this.#rows.values(), ...today].map(r => ({ d: r.d, marks: own ? r.marks : open(r.marks), off: r.off, sum: own ? r.own : r.open })), breaks: this.breaks }
  }
  /** The long view, packed. After years it is large, so it is made again only when a day is over, or when it did not take more than a small part of the time. */
  #told(own: boolean): Buffer {
    const old = this.#story.get(own), start = performance.now()
    if (old && old.day === this.#day && old.rows === this.#rows.size && start < old.till) return old.body
    const body = gzipSync(JSON.stringify(this.progress(own))), end = performance.now()
    this.#story.set(own, { day: this.#day, rows: this.#rows.size, till: end + 50 * (end - start), body })
    return body
  }
  /** Where he walked today, for the map. */
  way() { return { way: waysOf(this.lines(this.#day), this.#now()), been: (this.#sums.own as Sum).been } }
  /** Where he had been before a day began. */
  #before(d: number) { let v: unknown = NONE; for (const r of this.#rows.values()) if (r.d < d) v = apply(v, r.own); return (v as Sum).been }
  /** Every drawing was on the board for all to see. The newest first, some at a time. */
  drawings(before: number): { at: number; list: Drawing[] } {
    const all = textOf(join(this.#data, 'drawings.jsonl')).split('\n').filter(Boolean), end = Math.min(all.length, before), at = Math.max(0, end - 24)
    return { at, list: [...linesOf<Drawing>(all.slice(at, end).join('\n'))].reverse() }
  }

  /** Answers GET under /past/, from anywhere, or for the page behind the scenes. Reading a day takes some time, so there is a line, with rests in it. */
  answer(path: string, ask: URLSearchParams, res: ServerResponse, own: boolean, dreams: () => Mark[] = () => [], who = '', mine?: (from: number, to: number) => Own): void {
    const no = (code: number) => void res.writeHead(code, { 'Cache-Control': 'no-store' }).end()
    const n = (key: string) => { const v = ask.get(key) ?? ''; return /^\d{1,7}$/.test(v) ? Number(v) : NaN }
    const send = (body: Buffer, keep = false) => { if (!res.destroyed) res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Cache-Control': keep && !own ? 'max-age=3600' : 'no-store' }).end(body) }
    const many = () => !!who && (this.#asked.get(who) ?? 0) >= EACH, asks = (n: 1 | -1) => { const is = (this.#asked.get(who) ?? 0) + n; if (is) this.#asked.set(who, is); else this.#asked.delete(who) }
    const json = (f: () => unknown) => { // f may give the world a turn now and then
      if (this.#waiting >= 30 || many()) return no(503)
      this.#waiting++; asks(1)
      this.#queue = this.#queue.then(async () => {
        const start = performance.now(), over = path === 'day' && n('d') !== this.#day // asked before the reading: a day that ends meanwhile is not whole
        this.#gave = 0
        try { if (!res.destroyed) { const b = await f(); send(Buffer.isBuffer(b) ? b : gzipSync(JSON.stringify(b)), over) } } catch (e) {
          console.error('The past could not be read:', e instanceof Error ? e.message : e)
          if (!res.headersSent) no(500)
        }
        this.#waiting--
        asks(-1)
        await real.wait(this.#rest(performance.now() - start - this.#gave)) // for the computer, so not in his time
      })
    }
    if (path === 'life') return json(() => { const l = this.life(own); return own ? { ...l, marks: [...l.marks, ...dreams()].sort((a, b) => a.at - b.at) } : l })
    if (path === 'progress') return json(() => this.#told(own))
    if (path === 'wrapped') return json(() => this.#wrapped.asked(ask, own ? mine : undefined))
    if (path === 'way') return json(() => this.way())
    if (path === 'day') {
      const d = n('d'), old = !ask.has('kinds')
      if (Number.isNaN(d)) return no(400)
      if (!this.#days.has(d)) return no(404)
      const key = `${d} ${own} ${old}`, disk = d !== this.#day && !this.#ready.has(key) && this.#shown.has(key)
      if (disk && many()) return no(503)
      const had = d !== this.#day && this.#had(key)
      if (!had) return json(() => this.#body(d, own, old))
      if (disk && !res.destroyed) { asks(1); res.once('close', () => asks(-1)) } // until he has it
      return send(had, true) // what is ready costs little, so it does not stand in the line
    }
    if (path === 'drawings') { const b = ask.has('before') ? n('before') : 1e7; return Number.isNaN(b) ? no(400) : json(() => this.drawings(b)) }
    no(404)
  }
  /** For the window: true when the request was for the past. */
  public = (req: IncomingMessage, res: ServerResponse, who = ''): boolean => {
    const [path = '', query] = (req.url ?? '').split('?')
    if (!path.startsWith('/past/')) return false
    this.answer(path.slice(6), new URLSearchParams(query), res, false, undefined, who)
    return true
  }
}
