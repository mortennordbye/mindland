/** What last filled his belly, and when he last looked into his traps, in words. Facts from what the world wrote down, never advice. It is pure: feels.ts keeps it, and only with his drive. */
import { dayNumber, DAY, dayOf, HOUR, hourOf, timeWords } from '../shared/clock.ts'
import { list, plainOf, STUFF, stuff } from '../shared/craft.ts'
import type { Built, Heap } from '../shared/made.ts'
import { knownPlaces } from '../shared/seen.ts'
import { isDeed } from '../shared/speech.ts'
import { LOW, type State } from '../shared/state.ts'
import { called } from './begun.ts'
import { AGO } from './today.ts'

/** What he ate at one time. of: how much each food gave. after: how full his belly was then. from: where he got it, when only one place can be meant. sure: false when only his memory says that he ate it, and not how much. */
export type Meal = { at: number; of: Record<string, number>; after: number; from?: string; sure?: false }
/** last: the last one that filled him. since: the smaller ones after it. from: where he got each food. told, n: when he was last told, and how often since that meal. */
export type Meals = { last?: Meal; since: Meal[]; from: Record<string, string>; told?: number; n: number }
/** at: when he last looked into it. is: made: he made it then, and has not looked since. unknown: nobody wrote it down before that time. */
export type Look = { at: number; is?: 'made' | 'unknown'; told?: number; n: number }

export const noMeals: Meals = { since: [], from: {}, n: 0 }
const HEAVY = 26, SOME = 14, HOLLOW = 55 // what a meal gives, as in the words of filled() in trying.ts, and under this his stomach growls
const FULL = LOW + 10, QUIET = 60 // how full he is after a meal that lies heavy, or after a smaller one that is enough
const FILLS = 12 // one piece of such food fills him well: the same as when he looks at it
const SITTING = HOUR, OFF = 6 * HOUR, WOKE = HOUR, SOON = 4 * HOUR, HOURS = 8 * HOUR, MOST = 12, OFTEN = 6 // a meal has some parts. So long after it he thinks of it, and so long lies between two times. After so many times it comes once in a day
const UNSEEN = 12 * HOUR, HUNGRY = 10 * HOUR, NEXT = 6 * HOUR, SELDOM = 3 * DAY, NEAR = 3, BY = 8 // half a day without a look, and the times between two words about it. metres: from where he sees into a trap, and how near a place is where he takes something
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), some = <T>(all: readonly T[], n: number): T => all[n % all.length]!
const ago = (s: State, at: number, now: number) => AGO[dayNumber(s.born, now) - dayNumber(s.born, at)] ?? 'many days ago'
const nameOf = (what: string) => (STUFF[what] ? plainOf(what) : what), base = (k: string) => k.replace(/^(cooked|dried) /, '')
const total = (m: Meal) => Object.values(m.of).reduce((a, n) => a + n, 0), fills = (m: Meal) => (total(m) >= HEAVY && m.after >= FULL) || (total(m) >= SOME && m.after >= QUIET)
/** What made the most of a meal, without what was only a bite. */
const mostOf = (m: Meal) => { const all = Object.entries(m.of).sort((a, b) => b[1] - a[1]); return all.filter(([, n]) => n >= all[0]![1] / 2).slice(0, 2).map(([k]) => k) }

export const isTrap = (b: Built) => b.what === 'fish trap' && !b.held && b.left <= 0
export const trapNear = (s: State) => s.built.filter(b => isTrap(b) && Math.hypot(b.x - s.x, b.z - s.z) < NEAR).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]
const your = (b: Built) => (/^\p{Lu}/u.test(called(b)) ? called(b) : `your ${called(b).replace(/^(the|my|an?) /, '')}`)
export const emptyTrap = (b: Built) => `${big(your(b))} is empty now.`

/** He takes some of it. trap: out of this one. When some of it from elsewhere lies in his stores or in his paws, nobody can say later which one he ate. */
export function got(m: Meals, s: State, what: string, trap?: Built): Meals {
  if (!stuff(what).food) return m
  const mixes = (g: Heap['has']) => Object.keys(g).some(k => base(k) === base(what)), near = knownPlaces(s).filter(p => p.id && p.name !== 'heap' && p.name !== 'fire').map(p => ({ p, d: Math.min(...[p.at, p.stand].map(q => Math.hypot(q[0] - s.x, q[1] - s.z))) })).sort((a, b) => a.d - b.d)[0]
  const now = trap ? your(trap) : near && near.d < BY ? (/^\p{Lu}/u.test(near.p.name) ? near.p.name : `the ${near.p.name}`) : '', key = base(what)
  const more = mixes(s.carry) || s.heaps.some(h => !(trap && h.in === trap.id) && mixes(h.has))
  return { ...m, from: { ...m.from, [key]: more && m.from[key] !== now ? '' : now } }
}
/** A meal is in his belly. */
export function ate(m: Meals, what: string, gave: number, after: number, now: number): Meals {
  const add = (o: Meal): Meal => ({ ...o, of: { ...o.of, [what]: (o.of[what] ?? 0) + gave }, after }), from = m.from[base(what)], lately = m.since.at(-1)
  if (m.last && m.last.sure !== false && now - m.last.at < SITTING && !m.since.length) return { ...m, last: { ...add(m.last), at: now } }
  const on = lately && now - lately.at < SITTING ? lately : undefined, { from: was, ...rest } = on ?? { of: {}, at: now, after }, meal: Meal = { ...add({ ...rest, at: now }), ...(from && (!on || was === from) && { from }) }
  return fills(meal) ? { ...m, last: meal, since: [], told: undefined, n: 0 } : { ...m, since: [...(on ? m.since.slice(0, -1) : m.since), meal].slice(-MOST) }
}
/** A life from before this was written down: the last food that fills, from his memory and from what happened. How much he ate of it, nobody knows. */
export function fromBefore(happened: readonly { at: number; text: string }[]): Meals {
  const all = happened.flatMap(e => { const name = isDeed('Ate ', e.text) ? e.text.slice(4).replace(/ more than once, .*$/, '') : '', what = name && Object.keys(STUFF).find(k => STUFF[k]!.many === name || plainOf(k) === name); return what && stuff(what).food! >= FILLS ? [{ at: e.at, what }] : [] }).sort((a, b) => a.at - b.at).at(-1)
  return all ? { ...noMeals, last: { at: all.at, of: { [all.what]: stuff(all.what).food! }, after: 0, sure: false } } : noMeals
}
/** When he is hungry: what last filled him, and what did not since then. */
export function mealSays(m: Meals, s: State, now: number): string | undefined {
  const { last } = m, since = now - (m.told ?? -Infinity)
  if (!last || last.at < s.born || s.body.food >= LOW || now - last.at < OFF || since < (m.n >= OFTEN ? DAY : now - s.woke < WOKE ? SOON : HOURS)) return
  const when = ago(s, last.at, now), kinds = mostOf(last), what = `${list(kinds.map(nameOf))}${last.from && Object.keys(last.of).length === 1 ? ` from ${last.from}` : ''}`, heavy = total(last) >= HEAVY
  const says = last.sure === false ? `${big(when)} you ate ${what}.`
    : heavy ? some([`${big(when)} ${what} lay heavy and good in your belly.`, `Your belly was last heavy and good ${when}, after ${what}.`, `You remember ${what}, heavy and good in your belly. That was ${when}.`], m.n)
    : some([`${big(when)} ${what} made your belly quiet.`, `Your belly was last quiet ${when}, after ${what}.`], m.n)
  const it = last.sure === false ? 'your belly' : 'it', today = m.since.filter(o => dayOf(o.at) === dayOf(now)), small = [...new Set(today.flatMap(mostOf))].slice(-2)
  return `${says}${!m.since.length || m.since.some(o => o.after >= HOLLOW) ? '' : small.length ? ` The ${list(small.map(nameOf))} of today did not fill ${it}.` : ` What you ate since then did not fill ${it}.`}`
}
/** All traps that stand now. One that is new here: he has just made it, or nobody wrote down when he last looked. */
export function trapsNow(all: Record<string, Look>, s: State, now: number, event = ''): Record<string, Look> {
  const traps = s.built.filter(isTrap)
  if (traps.length === Object.keys(all).length && traps.every(b => all[b.id])) return all
  return Object.fromEntries(traps.map(b => [b.id, all[b.id] ?? { at: now, is: isDeed(/^Built /, event) && event.includes(called(b)) ? 'made' as const : 'unknown' as const, n: 0 }]))
}
/** The trap that he has not looked into for the longest time. Never what is in it now: he cannot know. */
export function trapSays(all: Record<string, Look>, s: State, now: number): { id: string; says: string } | undefined {
  const traps = s.built.filter(b => isTrap(b) && all[b.id]), b = [...traps].sort((a, b) => all[a.id]!.at - all[b.id]!.at)[0], o = b && all[b.id]!, told = Math.max(...traps.map(b => all[b.id]!.told ?? -Infinity)), gap = now - told
  if (!b || !o || now - o.at < UNSEEN || (Math.hypot(b.x - s.x, b.z - s.z) < NEAR && s.heaps.some(h => h.in === b.id))) return // beside it he sees the fish
  const h = hourOf(now), morning = h >= 4 && h < 10 && dayOf(told) < dayOf(now) && gap >= NEXT
  if (o.n >= OFTEN ? gap < (s.body.food < LOW ? DAY : SELDOM) : !morning && gap < (s.body.food < LOW ? HUNGRY : DAY)) return
  const it = traps.length > 1 ? 'one of your fish traps' : your(b), day = ago(s, o.at, now), at = day.startsWith('many') ? day : `${day}, ${timeWords(o.at)}`
  if (o.is === 'unknown') return dayOf(o.at) < dayOf(now) ? { id: b.id, says: `You have not looked into ${it} today.` } : undefined
  return { id: b.id, says: o.is === 'made' ? some([`You made ${it} ${day}, and you have not looked into it since then.`, `You have not looked into ${it} since you made it.`], o.n) : some([`You last looked into ${it} ${at}.`, `${big(at)}, you looked into ${it}, and not since then.`], o.n) }
}
