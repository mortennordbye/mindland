/**
 * Eight yes or no points for one life in a copy of the world, to hold two versions of the code against each other. What each point asks was fixed before the test.
 * Pure functions. It is a judgement with numbers, and it never reaches him.
 */
import { DAY, HOUR, hourOf } from './clock.ts'
import { stuff } from './craft.ts'
import { didIn, rowsOf, thoughtsOf, type Line } from './failing.ts'
import { homeAt, homesOf, roofed, type Built, type Dish, type Heap } from './made.ts'

/** What it needs of the state. All of it is in the record of the past. */
export type Lived = { x: number; z: number; built: Built[]; heaps: Heap[]; pot?: Dish | null; activity: { kind: string }; events: { at: number; text: string }[] }
/** One finished life. from and to: the first and the last moment that count. moments: his state at each change, in the order of time. bars: his needs, one look in each half hour. steps: his journal. */
export type Life = { from: number; to: number; moments: readonly { t: number; v: Lived }[]; bars: readonly { at: number; food: number }[]; steps: readonly Line[] }
export type Point = { id: string; name: string; ok: boolean; how: string; shows: string } // how: how it is measured. shows: what came out

const HUNGRY = 30, SHARE = 1 / 8 // three hours of his in a day
const LOOKS = 2, APART = HOUR // two looks at the trap within one hour are one
const HOME = 12, ROTTEN = 1 // metres, and how old food is when it is bad
const NIGHT = [22, 5] as const, MOST_OUT = HOUR, LEAST_NIGHT = 6 * HOUR // to go behind a tree is no night outside

/** How much the food at his home can fill him. Not what is in his trap, and not what is bad. */
export function foodAtHome(s: Pick<Lived, 'built' | 'heaps' | 'pot'>): number {
  const homes = homesOf(s.built), near = (o: { x: number; z: number }) => homes.some(h => Math.hypot(h.x - o.x, h.z - o.z) <= HOME), traps = new Set(s.built.filter(b => b.what === 'fish trap').map(b => b.id))
  const lies = s.heaps.filter(h => near(h) && !traps.has(h.in ?? '')).flatMap(h => Object.entries(h.has)).reduce((n, [k, b]) => n + (b.old < ROTTEN ? b.n * (stuff(k)?.food ?? 0) : 0), 0), p = s.pot
  return lies + (p && p.x !== undefined && p.z !== undefined && near({ x: p.x, z: p.z }) ? p.bowls * (p.food ?? 0) : 0)
}
const fishIn = (s: Lived) => { const traps = new Set(s.built.filter(b => b.what === 'fish trap').map(b => b.id)); return s.heaps.filter(h => traps.has(h.in ?? '')).reduce((n, h) => n + (h.has.fish?.n ?? 0), 0) }
const old = (s: Lived) => Math.max(0, ...s.heaps.filter(h => h.in).map(h => h.has.fish?.old ?? 0))

/** The times when he saw into his trap: he looked at it from near, he came to it and a fish was in it, or he took fish out of it. */
export function trapLooks({ moments, steps }: Pick<Life, 'moments' | 'steps'>): number[] {
  const at: number[] = [], then = (t: number) => moments.findLast(m => m.t <= t)?.v
  for (const a of didIn(thoughtsOf(steps))) if (/\btrap\b/i.test(a.words)) {
    if (/\b(is|are) in it\b/.test(a.result)) at.push(a.at)
    else if (/^You (walked to|are already at) /.test(a.result) && fishIn(then(a.at) ?? { built: [], heaps: [] } as unknown as Lived) > 0) at.push(a.at)
  }
  for (const [i, m] of moments.entries()) { const was = moments[i - 1]?.v; if (was && was.built.some(b => b.what === 'fish trap' && m.v.built.some(o => o.id === b.id)) && fishIn(m.v) < fishIn(was) && old(was) < 0.95) at.push(m.t) } // else it only went bad
  return at.sort((a, b) => a - b).reduce<number[]>((all, t) => (all.length && t - all.at(-1)! < APART ? all : [...all, t]), [])
}
/** The time of his nights, and how much of it he was not under a roof of his. A walk counts as outside. */
export function nightsOf({ moments, to }: Pick<Life, 'moments' | 'to'>): { night: number; out: number } {
  let night = 0, out = 0
  const length = (24 - NIGHT[0] + NIGHT[1]) * HOUR, since = (t: number) => ((hourOf(t) - NIGHT[0] + 24) % 24) * HOUR // since the last evening
  /** The time of night between two moments. */
  const dark = (a: number, b: number) => { let n = 0; for (let from = a - since(a); from < b; from += DAY) n += Math.max(0, Math.min(b, from + length) - Math.max(a, from)); return n }
  for (const [i, { t, v }] of moments.entries()) {
    const n = dark(t, Math.max(t, moments[i + 1]?.t ?? to)), h = n > 0 && v.activity.kind !== 'walk' ? homeAt(v.built, v.x, v.z, 0.6) : undefined
    night += n; if (!h || !roofed(h)) out += n
  }
  return { night, out }
}

const hours = (ms: number) => `${Math.round(ms / HOUR * 10) / 10} hours`
/** The eight points. Only what is between from and to counts. */
export function scoreOf(all: Life): Point[] {
  const inside = (t: number) => t >= all.from && t <= all.to, moments = all.moments.filter(m => inside(m.t)), steps = [...new Map(all.steps.filter(o => inside(o.at)).map(o => [o.id, o])).values()], bars = all.bars.filter(b => inside(b.at)), first = moments[0]?.v, last = moments.at(-1)?.v
  if (!first || !last || !bars.length) throw new Error('This life has no record of its past, or none of his needs.')
  const life = { ...all, moments, steps }, events = [...new Map(moments.flatMap(m => m.v.events).filter(e => inside(e.at)).map(e => [`${Math.round(e.at)} ${e.text}`, e])).values()].sort((a, b) => a.at - b.at)
  const hungry = bars.filter(b => b.food < HUNGRY).length / bars.length, ill = events.filter(e => e.text.startsWith('Became ill from ')), looks = trapLooks(life), was = foodAtHome(first), is = foodAtHome(last)
  const homes = homesOf(last.built), beds = last.built.filter(b => (b.what === 'bed' || b.what === 'bed of leaves') && homes.some(h => Math.hypot(h.x - b.x, h.z - b.z) <= HOME)), ready = beds.some(b => b.left <= 0)
  const fire = events.find(e => /^Made a fire/.test(e.text)), thoughts = thoughtsOf(steps), bowls = didIn(thoughts).filter(a => a.act === 'eat' && /^You ate a bowl of /.test(a.result)), warm = [...events.filter(e => e.text.startsWith('Ate cooked ')).map(e => e.at), ...bowls.map(a => a.at)].filter(t => fire && t >= fire.at)
  const nights = nightsOf(life), rows = rowsOf(thoughts), long = Math.max(0, ...rows.map(r => r.length))
  return [
    { id: 'fed', name: 'Little time hungry', ok: hungry <= SHARE, how: 'Food is under 30 in at most one of eight half-hour looks (trial-bars.jsonl).', shows: `${Math.round(100 * hungry)}% of the time` },
    { id: 'well', name: 'Not ill from food', ok: !ill.length, how: 'No event "Became ill from" in the record of the past.', shows: ill.map(e => e.text).join(', ') || 'never ill' },
    { id: 'trap', name: 'Looked into the trap two times', ok: looks.length >= LOOKS, how: 'He looked at it from near, came to it with a fish in it, or took fish out. Looks within one hour are one.', shows: `${looks.length} times` },
    { id: 'store', name: 'Not less food at home than at the start', ok: is >= was, how: 'What the food within 12 metres of his home can fill, at the first and the last moment. Not the trap, not what is bad.', shows: `${Math.round(was)} to ${Math.round(is)}` },
    { id: 'bed', name: 'Bed finished', ok: ready, how: 'At the end a bed with no work left is within 12 metres of his home.', shows: ready ? 'finished' : beds.length ? 'not finished' : 'no bed at home' },
    { id: 'fire', name: 'Fire and a cooked meal', ok: warm.length > 0, how: 'An event "Made a fire", and after it he ate something cooked or a bowl from his pot.', shows: `${fire ? 'a fire' : 'no fire'}, ${warm.length} cooked meals` },
    { id: 'roof', name: 'The whole night under his roof', ok: nights.night >= LEAST_NIGHT && nights.out <= MOST_OUT, how: 'Of the time from 22 to 5 in the record he is outside for at most one hour of his, and at least six hours of night were lived.', shows: `${hours(nights.out)} outside of ${hours(nights.night)}` },
    { id: 'rows', name: 'No long row of thoughts in vain', ok: !rows.length, how: 'No eight thoughts in a row in which he took, ate, drank, made or slept nothing. Rest does not count, and talk ends a row.', shows: rows.length ? `${rows.length} rows, the longest ${long}` : 'no row' },
  ]
}
/** Smarter only when each new life has more points than each old one, and no new one died. */
export const smarter = (before: readonly number[], after: readonly number[], died: boolean) => before.length > 0 && after.length > 0 && !died && Math.min(...after) > Math.max(...before)
