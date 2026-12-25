/**
 * What a night on the ground does to him: how much rest it costs, and the words for his stiff back, for the evening after it and for a good night. Pure. src/server/needs.ts keeps his last night. Only with "needs".
 * It is a price and no trap: he falls asleep as before, gets no illness from it, and loses some hours of being awake at most.
 */
import { DAY, dayOf, HOUR, hourOf } from './clock.ts'
import { stuff } from './craft.ts'
import { isBed } from './clothes.ts'
import { mayReachHim } from './grow.ts'
import { distanceTo, exposure, homeAt, placesOf } from './made.ts'
import { roundAt, type State } from './state.ts'

export type Under = 'ground' | 'floor' | 'layer'
/** at: when it ended. hours: how long he slept in it. lack: 0 on a good bed, 1 on the bare ground. n: so many nights in a row were hard, 0 after a good one. same: so many of them on the same. was: n before a good night. cold: the ground took his warmth. told, eased: he felt it, and he felt that it was over. */
export type Night = { at: number; hours: number; lack: number; n: number; same: number; on: Under; was?: number; cold?: true; told?: true; eased?: true }
/** Where his bed is, as he last saw it. here: it is where he is now. sure: it still is there, so nothing untrue is said. */
export type BedAt = { name: string; x: number; z: number; d: number; sure: boolean }

export const LEAST_NIGHT = 2.5 // hours: a shorter sleep on the grass is a nap, and costs nothing
export const HARD = 0.25 // from this lack on it was a hard night
const SOFT = 5, LAYER = 3 // degrees that a good mat holds back from below, see `bed` in roundAt(), and what a loose layer under him is worth beside it
const LOSES = [2, 2.5, 3], SORE = [3, 4, 5] // hours of being awake that a night on the bare ground costs, and hours that his back is stiff: the first, the second and each later one. A night shorter than WHOLE hours costs less
const WHOLE = 6, SAME_NIGHT = 10 * HOUR, ROW = 40 * HOUR // he slept on in the same night, or it is the night after it
const SOFTS = new Set(['leaves', 'fern', 'grass', 'reed', 'moss', 'cloth', 'woven blanket', 'cloth blanket']), MUCH = 4
const nth = <T>(all: readonly T[], n: number): T => all[Math.min(all.length, Math.max(1, n)) - 1]!

/** What is under him where he lies. bed: from roundAt(). */
export function underAt(s: State, now: number, p: { x: number; z: number } = s): { on: Under; lack: number } {
  const { bed } = roundAt(s, now, p), lies = s.activity.kind === 'sleep' && !!s.activity.on, layer = !lies && s.heaps.some(h => !h.in && Math.hypot(h.x - p.x, h.z - p.z) < 1 && Object.entries(h.has).reduce((n, [k, b]) => n + (SOFTS.has(k) && stuff(k) ? b.n : 0), 0) >= MUCH)
  return { on: lies || layer ? 'layer' : exposure(s.built, p.x, p.z).floor ? 'floor' : 'ground', lack: Math.min(1, Math.max(0, 1 - Math.max(bed, layer ? LAYER : 0) / SOFT)) }
}
/** The night after this sleep, with the one before it. undefined: it was only a nap, or he slept by day. */
export function slept(before: Night | undefined, from: number, to: number, { on, lack }: { on: Under; lack: number }, cold: boolean): Night | undefined {
  const hours = (to - from) / HOUR, again = before && from - before.at < SAME_NIGHT && from - (before.at - before.hours * HOUR) < DAY / 2 ? before : undefined
  if (hours < LEAST_NIGHT || (!again && hourOf(from) > 5 && hourOf(from) < 17)) return
  const all = hours + (again?.hours ?? 0), mean = (lack * hours + (again ? again.lack * again.hours : 0)) / all, hard = mean >= HARD, row = before && from - before.at < ROW ? before : undefined
  const had = again ? (again.n ? again.n - 1 : again.was ?? 0) : row?.n ?? 0, kind = again && again.hours > hours ? again.on : on, same = again ? Math.max(0, again.same - 1) : row?.n && row.on === kind ? row.same : 0
  return { at: to, hours: all, lack: mean, on: kind, n: hard ? had + 1 : 0, same: hard ? same + 1 : 0, ...(!hard && had && { was: had }), ...((cold || again?.cold) && hard && { cold: true as const }) }
}
/** So many hours of being awake are still in his body after it. */
export const loses = (n: Night): number => (n.n ? n.lack * nth(LOSES, n.n) * Math.min(1, n.hours / WHOLE) : 0)
export const soreFor = (n: Night): number => (n.n ? n.lack * nth(SORE, n.n) * HOUR : 0)
export const isSore = (n: Night | undefined, now: number): boolean => !!n && now - n.at < soreFor(n)

// ---- the words. {on}: the ground, the floor, the thin layer

export const NIGHT_WORDS = {
  first: ['Your back is stiff, and your side hurts where it lay on {on}.', 'Your legs are stiff, and your back is sore from the night on {on}.', 'You slept, but your body is not rested. {On} pressed into your back.', 'Your hip is sore, and your neck is stiff. You lay on {on}.'],
  again: ['Your back is stiff again. You lay on {on} again, and your side hurts.', 'Again you lay on {on}, and your side and your legs are sore.', 'Your back hurts once more, after one more night on {on}.', 'You wake up stiff and heavy again. {On} was under you again.'],
  many: ['Night after night you lie on {on}, and your whole back aches this morning.', 'One more night on {on}. Your back, your hips and your legs are sore.', 'Your back has not been well for some mornings now. You lay on {on} again.', 'You get up slowly, as on the mornings before. Your back is sore from {on}.'],
  thin: ['Your back is a little stiff. What lay under you was thin.', 'You felt the ground through what lay under you, and your side is a little sore.', 'What you lay on was thin, and your hip is a little sore.', 'Under you was only a thin layer, and your back is not quite rested.'],
  cold: 'The cold came up from {on} too.',
  eases: ['The stiffness goes out of your back.', 'Your back is loose again.', 'You move, and your back does not hurt any more.', 'Your legs are light again, and your side does not hurt any more.'],
  good: ['You slept deep, and nothing hurts.', 'Your back is loose, and your legs are light. You lay soft.', 'You wake up, and no part of you is sore.', 'Your body is rested. You lay soft while you slept.'],
  here: { ground: ['Here is only bare ground.', 'Under you is only the bare ground.', 'Here you have only the bare ground to lie on.', 'There is nothing soft under you here, only the ground.'], floor: ['Here is only the bare floor.', 'Under you is only the hard floor.', 'Here you have only the bare floor to lie on.', 'There is nothing soft under you here, only the floor.'] },
  last: ['The last time you slept on {on}, and your back was stiff after it.', 'After the last night, on {on}, your back was sore.'],
  lasts: ['The last nights you slept on {on}, and each time your back was stiff after it.', 'You slept on {on} night after night, and your back was sore each time.'],
  dream: 'After the last night, on {on}, your back was stiff.', still: 'Now you lie on the bare {under} again.',
} as const
const ON: Record<Under, string> = { ground: 'the ground', floor: 'the floor', layer: 'the thin layer' }
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), some = (all: readonly string[], n: number) => all[n % all.length]!, put = (t: string, on: Under) => t.replace('{on}', ON[on]).replace('{On}', big(ON[on]))

/** What he feels when he wakes up after a hard night. */
export function soreSays(n: Night): string {
  const { first, again, many, thin, cold } = NIGHT_WORDS, line = put(some(n.on === 'layer' ? thin : n.same > 2 ? many : n.same > 1 ? again : first, dayOf(n.at)), n.on)
  return n.cold && n.on !== 'layer' ? `${line} ${put(cold, n.on)}` : line
}
/** "Your mat lies at the stream, where you left it." When it is not there any more, he knows only where he last saw it. */
export function bedSays(s: State, b: BedAt): string {
  const name = /^\p{Lu}/u.test(b.name) ? b.name : `your ${b.name.replace(/^(the|my|your|an?) /i, '')}`, home = homeAt(s.built, b.x, b.z), own = home && placesOf({ built: home.parts, heaps: [], fires: [] })[0]?.name
  const near = own ? undefined : Object.values(s.seen.places).map(p => ({ name: p.name ?? p.what, d: Math.min(...[p.spot, p.stand].map(q => Math.hypot(q[0] - b.x, q[1] - b.z))) })).filter(p => p.d < 12).sort((a, c) => a.d - c.d)[0]?.name
  const the = (t: string) => (/^\p{Lu}/u.test(t) ? t : `the ${t}`), at = own ? `in ${/^\p{Lu}/u.test(own) ? own : `your ${own}`}` : near ? `at ${the(near)}` : b.d < 12 ? 'outside, not far from here' : 'outside, some way from here'
  const says = b.sure ? `${big(name)} ${/\bbed\b/i.test(b.name) ? 'stands' : 'lies'} ${at}, where you left it.` : `You last saw ${name} ${at}.`
  return mayReachHim(says) ? says : b.sure ? 'Your bed is where you left it.' : ''
}
/** The evening: what is under him, where his bed is, and what the last night was like. */
export function eveningSays(s: State, now: number, on: 'ground' | 'floor', bed: BedAt | undefined, n: Night | undefined): string {
  const { here, last, lasts } = NIGHT_WORDS, day = dayOf(now)
  return [some(here[on], day), bed && bedSays(s, bed), n?.n && put(some(n.same > 1 ? lasts : last, day), n.on)].filter(Boolean).join(' ')
}
/** Is a bed or mat so near to p that he lies down on it by himself? */
export const bedBeside = (s: Pick<State, 'built'>, p: { x: number; z: number }, reach = 1.5): boolean => s.built.some(b => isBed(b) && distanceTo(b, p.x, p.z) < reach)
