/**
 * The past, for the server and the windows. A life is one full picture of the state and then small differences, each with its time.
 * Nothing here knows a field of the state by its name, so what other parts add to the state is kept and shown again without new code.
 */
import { DAY, until } from './clock.ts'
import type { Pt } from './land.ts'
import { isHis } from './visible.ts'

type Dict = Record<string, unknown>
/**
 * [value]                      the new value
 * [drop, at, out, more]        a list or a long text: take "drop" from the front, then take "out" at "at" and put "more" there
 * { key: patch or 0, ... }     changes inside an object, or inside a list by number. 0: the key is gone
 */
export type Patch = [unknown] | [number, number, number, unknown[] | string] | { [key: string]: Patch | 0 }
export type Line<T = unknown> = { t: number; all: T } | { t: number; d: Patch }
export type Moment<T> = { t: number; v: T }

const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v)
const has = (o: Dict, k: string) => Object.hasOwn(o, k)
const LOG = 40, TEXT = 60
/** A long list of dated texts, such as his diary, is whole in its own file. Here its end is enough: the record holds each entry once anyway. */
const cut = (l: unknown[]) => (l.length > LOG && [l[0], l.at(-1)].every(e => isDict(e) && typeof e.at === 'number' && typeof e.text === 'string' && Object.keys(e).length === 2) ? l.slice(-LOG) : l)
/** A tenth of a millimetre is enough for a place, and a millisecond for a time. */
const num = (n: number) => (Number.isInteger(n) ? n || 0 : !Number.isFinite(n) ? null : Math.abs(n) > 1e9 ? Math.round(n) : Math.round(n * 1e4) / 1e4 || 0)

/** A copy as the record keeps it: plain data with short numbers. */
export function tidy(v: unknown): unknown {
  if (typeof v === 'number') return num(v)
  if (Array.isArray(v)) return cut(v).map(e => tidy(e) ?? null)
  if (isDict(v)) { const out: Dict = {}; for (const k of Object.keys(v)) if (v[k] !== undefined && k !== '__proto__') out[k] = tidy(v[k]); return out }
  return typeof v === 'string' || typeof v === 'boolean' ? v : null
}

/** For a long row of moments that share what did not change: which part was already found to be the same as which part of the state before. The parts must never be changed. */
export type Same = WeakMap<object, unknown>
/** What changes a into b, or undefined when they are the same. a is tidy already, b not. */
export function diff(a: unknown, b: unknown, known?: Same): Patch | undefined {
  if (!known || typeof b !== 'object' || b === null) return differs(a, b, known)
  if (known.get(b) === a) return
  const d = differs(a, b, known)
  if (!d) known.set(b, a)
  return d
}
function differs(a: unknown, b: unknown, known?: Same): Patch | undefined {
  if (typeof b === 'number') b = num(b)
  if (a === b || (a === null && b === undefined)) return
  if (Array.isArray(a) && Array.isArray(b)) return lists(a, cut(b), known)
  if (isDict(a) && isDict(b)) {
    const out: Record<string, Patch | 0> = {}
    let any = false
    for (const k of Object.keys(b)) {
      if (b[k] === undefined || k === '__proto__') continue
      const d = has(a, k) ? diff(a[k], b[k], known) : [tidy(b[k])] as [unknown]
      if (d) { out[k] = d; any = true }
    }
    for (const k of Object.keys(a)) if (!has(b, k) || b[k] === undefined) { out[k] = 0; any = true }
    return any ? out : undefined
  }
  if (typeof a === 'string' && typeof b === 'string' && a.length > TEXT && b.length > TEXT) {
    const n = Math.min(a.length, b.length)
    let p = 0, s = 0
    while (p < n && a[p] === b[p]) p++
    while (s < n - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++
    return [0, p, a.length - p - s, b.slice(p, b.length - s)]
  }
  return [tidy(b)]
}

function lists(a: unknown[], b: unknown[], known?: Same): Patch | undefined {
  const same = (x: unknown, y: unknown) => diff(x, y, known) === undefined
  let drop = 0, p = 0, s = 0
  // A list of the last things loses the oldest one when a new one comes.
  if (a.length && b.length && !same(a[0], b[0])) for (let k = 1; k <= 8 && k < a.length; k++) if (same(a[k], b[0])) { drop = k; break }
  const left = a.length - drop, n = Math.min(left, b.length)
  while (p < n && same(a[drop + p], b[p])) p++
  if (!drop && p === left && p === b.length) return
  while (s < n - p && same(a[a.length - 1 - s], b[b.length - 1 - s])) s++
  const whole: Patch = [drop, p, left - p - s, b.slice(p, b.length - s).map(e => tidy(e) ?? null)]
  if (drop || left !== b.length) return whole
  const parts: Record<string, Patch> = {}
  for (let i = p; i < b.length - s; i++) { const d = diff(a[i], b[i], known); if (d) parts[i] = d }
  return JSON.stringify(parts).length < JSON.stringify(whole).length ? parts : whole
}

/** The next state. What did not change is the same object as before, so a whole day of states needs little memory. */
export function apply(a: unknown, d: Patch): unknown {
  if (Array.isArray(d)) {
    if (d.length === 1) return d[0]
    const [drop, at, out, more] = d
    if (typeof a === 'string') return a.slice(drop, drop + at) + (more as string) + a.slice(drop + at + out)
    if (!Array.isArray(a)) throw new Error('This difference does not fit')
    return [...a.slice(drop, drop + at), ...(more as unknown[]), ...a.slice(drop + at + out)]
  }
  if (Array.isArray(a)) { const b = a.slice(); for (const k of Object.keys(d)) b[+k] = apply(b[+k], d[k] as Patch); return b }
  if (!isDict(a)) throw new Error('This difference does not fit')
  const b = { ...a }
  for (const k of Object.keys(d)) { const e = d[k]!; if (e === 0) delete b[k]; else b[k] = apply(b[k], e) }
  return b
}

/** All moments of some lines. Lines that cannot be used are left out until the next full picture. */
export function replay<T>(lines: Iterable<Line<T>>): Moment<T>[] {
  const out: Moment<T>[] = []
  let v: unknown, good = false
  for (const l of lines) {
    if ('all' in l) { v = l.all; good = true } else if (good) try { v = apply(v, l.d) } catch { good = false }
    if (good) out.push({ t: l.t, v: v as T })
  }
  return out
}
/** The number of the last moment at or before a time. -1: none. */
export function indexAt(list: readonly { t: number }[], t: number): number {
  let a = 0, b = list.length
  while (a < b) { const m = (a + b) >> 1; if (list[m]!.t <= t) a = m + 1; else b = m }
  return a - 1
}

/** The world writes at least every few minutes. After a longer silence it stood still. */
export const OFF = 10 * 60_000
export const stood = (list: readonly { t: number }[], end = Infinity): [number, number][] => list.flatMap((m, i) => { const next = list[i + 1]?.t ?? end; return next - m.t > OFF && next !== Infinity ? [[m.t, next] as [number, number]] : [] })

/** The first moment of one of his days. */
export const dayStart = (d: number) => { const t = d * DAY; return t + until(0, t) }

// ---- the way he walked

type Walks = { activity: { kind: string; path?: Pt[]; start?: number; tempo?: number } }
/** The lines of his walks until a time. speed: metres each second at tempo 1. */
export function wayOf(list: readonly { t: number; s: Walks }[], until: number, speed: number): Pt[][] {
  const out: Pt[][] = []
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!.s.activity
    if (a.kind !== 'walk' || !a.path?.length || a.start === undefined) continue
    while (i + 1 < list.length && list[i + 1]!.s.activity.kind === 'walk' && list[i + 1]!.s.activity.start === a.start) i++
    let left = Math.max(0, (Math.min(until, list[i + 1]?.t ?? Infinity) - a.start) / 1000) * speed * (a.tempo ?? 1)
    if (a.start > until) break
    const line: Pt[] = [a.path[0]!]
    for (let j = 1; j < a.path.length && left > 0; j++) {
      const p = a.path[j - 1]!, q = a.path[j]!, d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = d > left ? left / d : 1
      line.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k])
      left -= d
    }
    if (line.length > 1) out.push(line)
  }
  return out
}

/** Where he ever walked, in squares of 4 m. Each block of 8 by 8 squares where he was has its own name, "i,j", and one bit for each square. So it has no edge, and the record of a day only has the blocks that are new. */
export type Been = Record<string, string>
export const SQUARE = 4
const BLOCK = 8
export function walkedOn(been: Been, ways: Pt[][]): Been {
  const all = new Map<string, bigint>(), at = (v: number) => Math.floor(v / SQUARE)
  for (const w of ways) w.forEach((p, k) => {
    const q = w[k + 1] ?? p, n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1
    for (let step = 0; step <= n; step++) {
      const i = at(p[0] + ((q[0] - p[0]) * step) / n), j = at(p[1] + ((q[1] - p[1]) * step) / n), a = Math.floor(i / BLOCK), b = Math.floor(j / BLOCK), key = `${a},${b}`
      all.set(key, (all.get(key) ?? BigInt(`0x${been[key] ?? '0'}`)) | (1n << BigInt((j - b * BLOCK) * BLOCK + i - a * BLOCK)))
    }
  })
  return all.size ? { ...been, ...Object.fromEntries([...all].map(([key, bits]) => [key, bits.toString(16)])) } : been
}
/** The middles of all squares where he walked. */
export function squaresOf(been: Been): Pt[] {
  return Object.entries(been).flatMap(([key, text]) => {
    const [a, b] = key.split(',').map(Number) as Pt, bits = BigInt(`0x${text}`), out: Pt[] = []
    for (let k = 0; k < BLOCK * BLOCK; k++) if ((bits >> BigInt(k)) & 1n) out.push([(a * BLOCK + (k % BLOCK) + 0.5) * SQUARE, (b * BLOCK + Math.floor(k / BLOCK) + 0.5) * SQUARE])
    return out
  })
}

// ---- what is kept of each day, for the long view over his life

export type Mark = { at: number; kind: 'first' | 'made' | 'visit' | 'ill' | 'name' | 'dream' | 'end' | 'back' | 'strange'; text: string }
const LARGE: Record<Mark['kind'], number> = { end: 20, back: 19, made: 5, ill: 4, name: 3, strange: 2, first: 2, visit: 1, dream: 0 }, SMALL = /^(Ate|Drank|Gathered|Laid down)\b/, HOMELY = /\b(house|shelter|roof|walls?|door|floor|posts?|beams|cover|leaning sticks)\b/
const sizeOf = (m: Mark) => (m.kind === 'first' && (SMALL.test(m.text) || !isHis(m.text)) ? 0 : LARGE[m.kind] + (m.kind === 'made' ? (HOMELY.test(m.text) ? 2 : 0) + (m.text.endsWith('for the first time') ? 1 : 0) : 0))
/** The largest thing that happened on a day, and of two as large the newest. Nothing, when he only ate and drank or an animal came by. */
export const largestMark = (marks: readonly Mark[]): Mark | undefined => marks.filter(m => sizeOf(m) > 0).sort((a, b) => sizeOf(b) - sizeOf(a) || b.at - a.at)[0]
/** The best moment to look at a day: some seconds before its largest mark, or noon. */
export const bestTime = (d: number, marks: readonly Mark[]): number => { const m = largestMark(marks); return m ? Math.max(dayStart(d), m.at - 10_000) : dayStart(d) + DAY / 2 }
/** Where the button for the next event stops. On a day with something larger it goes over meals and what he gathers. */
export const stopsOf = <T extends { text: string }>(events: readonly T[], marks: readonly Mark[]): T[] => { const busy = !!largestMark(marks); return events.filter(e => !/^(Walked|Stood)\b/.test(e.text) && !(busy && SMALL.test(e.text))) }
/** The mark at this time on a line that shows one day, so many pixels wide. A finger is not as exact as a mouse. */
export const markNear = (marks: readonly Mark[], t: number, wide: number, finger: boolean): Mark | undefined => marks.map(m => ({ m, far: (Math.abs(m.at - t) / DAY) * wide })).filter(q => q.far < (finger ? 20 : 7)).sort((a, b) => a.far - b.far)[0]?.m
/** Things with a place, such as what he built. Only plain values of each. */
export type Thing = Record<string, string | number | boolean>
const plain = (o: object): Thing => Object.fromEntries(Object.entries(o).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)))
/** Every list in the state whose parts have a name of their own and a place. What he only carries about is not in it. */
export function thingsOf(s: object): Record<string, Thing[]> {
  const out: Record<string, Thing[]> = {}
  for (const [key, list] of Object.entries(s as Dict)) {
    if (key === 'items' || !Array.isArray(list) || !list.length) continue
    const there = (list as ({ id?: unknown; x?: unknown; z?: unknown; at?: unknown; held?: unknown } | null)[]).flatMap(o => {
      if (!o || typeof o !== 'object' || o.id === undefined || o.held) return []
      const at = Array.isArray(o.at) && o.at.length === 2 ? { x: o.at[0] as number, z: o.at[1] as number } : {}
      const t = { ...plain(o), ...at }
      return typeof t.x === 'number' && typeof t.z === 'number' ? [t] : []
    })
    if (there.length) out[key] = there
  }
  return out
}
export type Sum = { bars: Record<string, number>; low: Record<string, number>; skills: Record<string, number>; did: Record<string, number>; things: Record<string, Thing[]>; made: number; at: [number, number]; been: Been }
export type DaySum = { d: number; marks: Mark[]; off: [number, number][]; sum: Patch }
/** The world was put back to an older moment: at this time, to that time. */
export type Break = { at: number; to: number }
export type Life = { born: number; days: [from: number, to: number][]; marks: Mark[]; breaks: Break[] }
export type DayRecord<T> = { d: number; lines: Line<T>[]; marks: Mark[]; off: [number, number][]; been: Been }
/** The day with a record for this day: itself, or the first one after it (way 1), the last one before it (way -1), or the nearest (way 0). */
export function dayTo(days: Life['days'], d: number, way: -1 | 0 | 1 = 0): number | undefined {
  if (days.some(([a, b]) => d >= a && d <= b)) return d
  const after = days.find(([a]) => a > d)?.[0], before = days.findLast(([, b]) => b < d)?.[1]
  return way > 0 ? after : way < 0 ? before : after === undefined || (before !== undefined && d - before <= after - d) ? before : after
}
