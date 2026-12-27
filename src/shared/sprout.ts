/** How the land answers the way he lives: where it gets thick and dark, and how fast a place comes back that he took from. Only with "sprout". Pure functions. */
import { DAY, HOUR } from './clock.ts'
import { KINDS, type Material, type Taken } from './nature.ts'

/** What the ground at one spot got from him. at: when n was true, because it gets less with time. x, z: the middle of where he stood. */
export type Fed = { n: number; at: number; x: number; z: number }
/** How often in a row he took all, or left some. Several takes in one visit count as one: at is the last of them, was is how it stood before this visit, and from is his last take before it. */
export type Took = { bare: number; some: number; at: number; was?: [bare: number, some: number]; from?: number }
export type SproutFile = { v: 1; fed: Record<string, Fed>; took: Record<string, Took> }
export const fresh = (): SproutFile => ({ v: 1, fed: {}, took: {} })

/** The side of a cell in metres, and so many cells: the ones with the least go first. */
export const CELL = 2, MOST_FED = 150
/** So many places that he took from: the ones where he was not for the longest time go first. */
export const MOST_TOOK = 300
/** Of his days: half of what the ground got is used up. */
export const HALF = 20
/** From so much on, everybody sees that it is thicker here than round it. */
export const THICK = 6
/** So often in a row the same, and the land has its answer. */
export const ROW = 3
const VISIT = 6 * HOUR // takes that are nearer than this are one visit
const SHOWS = 0.8, MOST_LUSH = 60 // less than this nobody sees
/** What he cuts or pulls out, so that less can grow again when nothing is left. Fruit, fallen leaves and stones come back as they always did. */
export const CUT: ReadonlySet<Material> = new Set<Material>(['reed', 'grass', 'fern', 'herbs', 'roots', 'vine'])

/** What is left of it by now. */
export const left = (o: { n: number; at: number }, now: number): number => o.n * 0.5 ** (Math.max(0, now - o.at) / (HALF * DAY))
/** The ground gets something from him here. */
export function feed(f: SproutFile, x: number, z: number, now: number): SproutFile {
  const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, had = f.fed[key], n = had ? left(had, now) : 0, mean = (a: number, b: number) => Math.round(((a * n + b) / (n + 1)) * 100) / 100
  const all = Object.entries({ ...f.fed, [key]: { ...had, n: n + 1, at: now, x: mean(had?.x ?? x, x), z: mean(had?.z ?? z, z) } })
  return { ...f, fed: Object.fromEntries(all.length > MOST_FED ? all.sort((a, b) => left(b[1], now) - left(a[1], now)).slice(0, MOST_FED) : all) }
}
/** How much the ground got within so many metres of a point, and when the last time was. */
export function fedNear(f: SproutFile, x: number, z: number, r: number, now: number): { n: number; at: number } {
  let n = 0, at = -Infinity
  for (const o of Object.values(f.fed)) if (Math.hypot(o.x - x, o.z - z) <= r) { n += left(o, now); at = Math.max(at, o.at) }
  return { n, at }
}

/** He took something here. all: nothing is left. */
export function takes(f: SproutFile, id: string, all: boolean, now: number): SproutFile {
  const had = f.took[id], same = !!had?.was && now - had.at < VISIT, [bare, some] = same ? had.was! : [had?.bare ?? 0, had?.some ?? 0]
  const list = Object.entries({ ...f.took, [id]: { ...had, bare: all ? bare + 1 : 0, some: all ? 0 : some + 1, at: now, was: [bare, some] as [number, number], from: same ? had.from : had?.at } })
  return { ...f, took: Object.fromEntries(list.length > MOST_TOOK ? list.sort((a, b) => b[1].at - a[1].at).slice(0, MOST_TOOK) : list) }
}
/** How fast this source comes back: 0.7 (emptied three times in a row and more) to 1.3 (he left some three times in a row and more). */
export function rate(f: SproutFile, id: string): number {
  const o = f.took[id]
  return o ? 1 + (Math.min(ROW, o.some) - Math.min(ROW, o.bare)) / 10 : 1
}
/**
 * When a take counts from, so that amountAt() of nature.ts gives the place back at this rate. Slower: nothing grows for a while, and then it grows as always.
 * Faster: it is as if it had grown for some time already, but always less than one piece, or something would stand there again at the moment when he took it.
 * grew: the time in which it grew before this take. It moves by a part of that at most, or who takes each piece as soon as it is there would get far less, or far more, than the rate says.
 * still: what he got before and what gave no piece yet. A piece that has begun to grow stands in t.left as a part of one, and it is no whole one.
 */
export function since(t: Taken[string], what: Material, rate: number, now: number, grew = Infinity, still = 0): number {
  const { most, back } = KINDS[what], each = (back * DAY) / most
  return Math.round(now + Math.max(-Math.max(0, 0.8 - (t.left % 1)) * each, Math.min(Math.max(0, most - t.left) * each, grew) * (1 - rate) - still))
}
/** He took from this place now, and t is what stands there after it. before: the same before it. Counts the take and says when it counts from. */
export function answer(f: SproutFile, id: string, t: Taken[string], what: Material, before: Taken[string] | undefined, now: number): { f: SproutFile; at: number } {
  const had = f.took[id], next = takes(f, id, t.left < 1, now), o = next.took[id]!, last = t.left >= 1 ? had?.at : o.from, each = (KINDS[what].back * DAY) / KINDS[what].most
  const still = t.left >= 1 && had && before && now - before.at < each ? Math.max(0, had.at - before.at) : 0
  return { f: next, at: since(t, what, rate(next, id), now, last === undefined ? Infinity : now - last, still) }
}

/** Where a window draws it. much: 0 to 1, in steps, so that the same green stays the same object for long. */
export type SproutShown = { key: string; lush: [x: number, z: number, much: number][] } // at most 60 spots, much 0 to 1
export function lushOf(f: SproutFile, now: number, free: (x: number, z: number) => boolean = () => true): SproutShown {
  const lush = Object.values(f.fed).map(o => ({ o, n: left(o, now) })).filter(({ o, n }) => n >= SHOWS && free(o.x, o.z)).sort((a, b) => b.n - a.n).slice(0, MOST_LUSH).map(({ o, n }): SproutShown['lush'][number] => [Math.round(o.x * 10) / 10, Math.round(o.z * 10) / 10, Math.max(0.1, Math.min(1, Math.round((n / THICK) * 10) / 10))])
  return { key: lush.join(' '), lush }
}

// ---- what he can see of it

/** What it is called where it stands, how it looks when it is few or much, and what he did each time. */
const SAYS: Partial<Record<Material, [name: string, few: string, much: string, it: string]>> = {
  reed: ['reeds', 'are short and few', 'stand thick', 'them'], grass: ['grass', 'is short and thin', 'stands thick', 'it'], fern: ['ferns', 'are small and few', 'stand thick', 'them'],
  herbs: ['herbs', 'are short and few', 'stand thick', 'them'], roots: ['roots', 'are thin and few', 'are thick and many', 'them'], vine: ['vines', 'are thin and few', 'hang thick', 'them'],
}
export function placeWords(what: Material, few: boolean): string | undefined {
  const o = SAYS[what]
  return o && `The ${o[0]} here ${few ? o[1] : o[2]}. You ${few ? `took all of ${o[3]}` : 'left some'} each time.`
}
/** great: the tree is a great one that he knows. */
export const greenWords = (great: boolean): string => `The grass stands thick and dark behind the ${great ? 'great tree, ' : 'tree '}where you often go.`
