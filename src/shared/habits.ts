/** What he does often by himself, and the words for it. The world counts, see src/server/habits.ts. */
import { DAY, dayOf } from './clock.ts'

/** when: "in morning" for a part of the day, "after eat" for what came before. */
export type Habit = {
  when: string; act: string; place: string
  strength: number; at: number // from 0 to 1, as it was the last time that he did it
  days: number[] // his last days with it
  hour: number; minutes?: number // about when, and how long he rests
  noticed?: true; ran?: number // he was told that he does it. The day on which the body last did it alone
  // Only with "needs":
  tie?: string // act 'tend': the id of the thing that he looks after there, see ties.ts. place is then its name
  meant?: number // he decided it himself: the number of the wish with "each morning"
  gave?: number // 0 to 1, a slow mean: did the last runs give something
  empty?: number // days with a run in a row that gave nothing
  land?: true // it is a place of the land, not a thing of his
  free?: true // "each day": it takes the part of the day in which he first does it
  went?: number // when he was last there, also when his body went alone
  well?: number // the last day on which it gave something
  tired?: true // he heard that it gives nothing
}
export type Doing = { when: string; act: string; place: string; step: 'walk' | 'act'; walked: boolean; told: 'no' | 'on the way' | 'yes'; first?: true; tie?: string; land?: true; saw?: string } // tie, land, saw: only for 'tend': the thing, and what he saw and did there
export type Habits = {
  all: Habit[]
  last: { act: string; at: number } | null // the last thing that he did himself
  visit: { place: string; at: number } | null // where he went without doing anything yet
  doing: Doing | null // what the body does alone now
  facts: string[] // not told yet
  day: number; today: number; ran: number // how often the body did something alone today, and when the last time was
}
/** What of his habits is not in world.json, but in ties.json: a program from before "needs" knows no habit with a thing, and stops at it. last: only when he looked after a thing last. */
export type KeptHabits = { all: Habit[]; last?: { act: string; at: number } }
export const ofThings = (h: { act: string; when?: string }) => h.act === 'tend' || h.when === 'after tend'
export const freshHabits = (): Habits => ({ all: [], last: null, visit: null, doing: null, facts: [], day: 0, today: 0, ran: 0 })

const HALF = 8 // days without it until half of it is gone
export const STRONG = 0.6
export const strengthOf = (h: Habit, now: number) => h.strength * 0.5 ** (Math.max(0, now - h.at) / DAY / HALF)

// do: "you often ...". did: "and you ...". does: for the admin page.
const ACTS: Record<string, [does: string, did: string, he: string, after: string]> = {
  drink: ['drink', 'drank', 'Drinks', 'you drink'], wash: ['wash', 'washed', 'Washes', 'you wash'], rest: ['sit', 'sat down', 'Sits', 'a rest'], visit: ['stand for a while', 'stood there', 'Stands for a while', 'you stand for a while'],
  toilet: ['use the latrine', 'used it', 'Uses the latrine', 'the latrine'], eat: ['eat', 'ate something', 'Eats', 'you eat'], wake: ['wake up', 'woke up', 'Wakes up', 'you wake up'],
  draw: ['draw', 'drew', 'Draws', 'you draw'], build: ['build', 'built', 'Builds', 'you build something'], gather: ['gather things', 'gathered', 'Gathers things', 'you gather things'], cook: ['cook', 'cooked', 'Cooks', 'you cook'],
  write: ['write', 'wrote', 'Writes', 'you write'], sing: ['sing', 'sang', 'Sings', 'you sing'], plant: ['plant something', 'planted', 'Plants something', 'you plant something'], water: ['water the plants', 'watered', 'Waters the plants', 'you water the plants'], light: ['make a fire', 'made a fire', 'Makes a fire', 'you make a fire'], craft: ['make things', 'made something', 'Makes things', 'you make something'],
  tend: ['look after', 'looked after', 'Looks after', 'you look after your things'],
}
const WHERE: Record<string, string> = { fire: 'by the fire', house: 'in the house', shelter: 'in the shelter', heap: 'by the heap', 'great tree': 'under the great tree', 'tall rocks': 'by the tall rocks', 'thick pines': 'among the pines', cave: 'in the cave', 'long grass': 'in the long grass', 'garden bed': 'in the garden', bed: 'beside the bed' }
type What = { act: string; place: string; land?: true }
/** "your fish trap", a name of his own as it is, or "the stream". */
const thing = (h: What) => (/^\p{Lu}/u.test(h.place) ? h.place : `${h.land ? 'the' : 'your'} ${h.place.replace(/^(the|your) /, '')}`)
const LAND: typeof ACTS[string] = ['go to', 'went to', 'Goes to', ''] // nobody looks after a stream
const acts = (h: What) => (h.act === 'tend' && h.land ? LAND : ACTS[h.act]!)
const where = (h: What) => (h.act === 'tend' ? ` ${thing(h)}` : !h.place || h.act === 'toilet' || (h.act === 'light' && h.place === 'fire') || (h.act === 'water' && h.place === 'garden bed') ? '' : ` ${WHERE[h.place] ?? `at the ${h.place}`}`)
const part = (h: { when: string }) => /^in (.+)$/.exec(h.when)?.[1]
const often = (h: Habit, now: number) => { const today = dayOf(now); return h.days.filter(d => today - d < 7).length >= 4 }

/** "as on most mornings", when that is true. */
export function asAlways(h: Habit, now: number): string {
  const p = part(h)
  if (h.meant !== undefined && h.days.length < 4) return ', as you meant to'
  if (!p) return `, as you often do after ${ACTS[h.when.slice(6)]![3]}`
  return often(h, now) ? (p === 'midday' ? ', as on most days' : `, as on most ${p}s`) : `, as you often do ${p === 'midday' ? 'around midday' : `in the ${p}`}`
}
/** What he learns about himself. */
export function notices(h: Habit, now: number): string {
  const p = part(h), does = `${acts(h)[0]}${where(h)}`
  if (!p) return `After ${ACTS[h.when.slice(6)]![3]}, you often ${does}.`
  return often(h, now) ? `${p === 'midday' ? 'Most days around midday' : `Most ${p}s`} you ${does}.` : `You often ${does} ${p === 'midday' ? 'around midday' : `in the ${p}`}.`
}
/** What the body did or does alone. A fact, like the walk behind the tree. */
export function told(d: Doing, as: string, step: 'going' | 'went' | 'done'): string {
  const did = acts(d)[1]
  if (d.act === 'tend') {
    if (step !== 'done') return `Your legs ${step === 'going' ? 'are' : 'were'} taking you to ${thing(d)}${as}.`
    if (d.told !== 'no') return d.saw ? `You ${did} ${thing(d)}. ${d.saw}` : ''
    if (!d.walked) return d.saw ? `Before you thought of it, you ${did} ${thing(d)}${as}. ${d.saw}` : ''
    return `Your legs took you to ${thing(d)}${as}.${d.saw ? ` ${d.saw}` : ''}`
  }
  if (step !== 'done') return `Your legs ${step === 'going' ? 'are' : 'were'} taking you to the ${d.place}${as}.`
  if (d.told === 'on the way') return d.act === 'visit' ? '' : `You ${d.act === 'toilet' ? 'used the latrine' : `${did}${where(d)}`}.`
  if (!d.walked) return d.act === 'visit' ? '' : `Before you thought of it, you ${d.act === 'toilet' ? 'used the latrine' : `${did}${where(d)}`}${as}.`
  return `Your legs took you to the ${d.place}${d.act === 'visit' ? '' : ` and you ${did}`}${as}.`
}
/** After some days with nothing. Each of them was a day on which he went there at this time. Only for a part of the day. */
export function gaveNothing(h: Habit): string {
  const p = part(h)
  return `On the last four ${p === 'midday' ? 'days' : `${p}s`} on which you went to ${thing(h)}${p === 'midday' ? ' around midday' : ''}, it gave you nothing.`
}
/** For the admin page only. */
export function inWords(h: Habit, now: number): { text: string; how: string } {
  const p = part(h), s = strengthOf(h, now), last = dayOf(now) - (h.days.at(-1) ?? 0)
  const text = `${acts(h)[2]}${where(h).replace(/^ your /, ' his ')} ${p ? (p === 'midday' ? 'around midday' : `in the ${p}`) : `after ${ACTS[h.when.slice(6)]![3].replace(/^you (\w+)/, (_, does: string) => `he ${does}${/(?:s|sh|ch)$/.test(does) ? 'es' : 's'}`).replace(' your ', ' his ')}`}`
  if (h.meant !== undefined && !h.days.length) return { text, how: 'He decided it himself, and it is no habit yet.' }
  return { text, how: `${s > 0.75 ? 'A very strong habit' : s >= STRONG ? 'A strong habit' : s > 0.35 ? 'It is becoming a habit' : 'Only a beginning'}${last > 2 ? ', and it fades' : ''}. He did it ${last < 1 ? 'today' : last < 2 ? 'yesterday' : `${last} days ago`}${h.ran === dayOf(now) ? ', and his body did it alone today' : h.ran ? ', and his body has done it alone' : ''}.${h.meant !== undefined ? ' He decided it himself.' : ''}${h.tired ? ' It gave nothing the last times, so his body does not do it alone.' : ''}` }
}
