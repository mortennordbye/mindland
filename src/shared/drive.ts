/** His own drive: how used he is to things, what he likes to do, and how cared-for his place is. Pure: no disk, no clock. */
import { DAY, HOUR, MINUTE } from './clock.ts'
import { done, quality, type Built } from './made.ts'

/** How used he is to one thing. n fades by half in HALF. at: the last time. */
export type Habit = { n: number; at: number }
export type Liking = { n: number; liked: number; at: number }     // liked: -1 to 1, a slow mean of how he felt after it
/** from: since when his meetings are written down. used: by the id of a place or a thing, never by its name: eight streams are eight places, and a new name makes nothing new. held: when something last held him, see holds(). Older files have none. by: when a program that knows "held" and "last" wrote here, see known(). */
export type DriveFile = { v: 1; from?: number; held?: number; by?: number; used: Record<string, Habit>; acts: Record<string, Liking>; care: { at: number; level: number }; no?: { at: number; what: string; why: string }[]; last?: { at: number; text: string }; step?: { text: string; since: number; times: number } } // no: what did not work lately, and what he saw then. last: what last came from his paws, as the world wrote it down. step: the open step of his plan for which he did something, since when in the time of his life, and how often
export const HALF = 10 * DAY         // 10 of his days
export const MOST_USED = 2000        // names. The one that he met longest ago goes
export const FLOOR = 0.08            // the least share of joy that an old thing still gives
const WORK = 0.25                    // and the same for what he does with his paws: work that he knows still pleases
const MOST_ACTS = 300                // kinds of acts, the same way

const DULLS = 1.4                    // so many meetings take half of the joy: 1, 0.7, 0.4 and so on
const BY_HEART = DULLS * Math.sqrt(1 / FLOOR - 1) // n never gets higher. Here the joy is at FLOOR, so an old friend can become fresh again: a month away gives most of it back
const AGAIN = 3 * HOUR               // sooner than this it is still a part of the same meeting. Then it gives, and counts, only for the time that went by, so going to and fro wins nothing
const BONUS = 0.25                   // so much more joy from what he likes most
const SLOW = 0.12                    // how far one act moves what he likes
const MIDDLE = 46                    // fun at which a joy gives as much as it is called
const LEAST = 16, HOME = 43          // fun that is always left, and what a place that he cares for adds to it
const EASY = 60                      // fun: above this he is never bored. At MIDDLE it is low, and at the least that his place leaves him too: there only something new helps
const DULL = 1.3 * DAY               // so long after something last held him, half of it is gone. The first hours take little: with one new thing at each noon no day is dull, and the third day after the last one is very dull
const NEW = 0.32                     // less used to it than this: it gives nearly all of its joy, as on the first day. An old friend comes there after about a month away
const SIGHT = 18                     // a new place or a find gives so much joy or more. Less is a bird that lands, the moon or some mist: it pleases him, and it does not fill a day

const clamp = (v: number, a = 0, b = 1) => (v > a ? Math.min(b, v) : a) // NaN becomes a
const own = <T>(r: Record<string, T>, k: string): T | undefined => (Object.hasOwn(r, k) ? r[k] : undefined)
/** With one more name. When there are too many, the one from longest ago goes. */
function put<T extends { at: number }>(r: Record<string, T>, k: string, v: T, most: number): Record<string, T> {
  const out = { ...r, [k]: v }, all = Object.entries(out).filter(([name]) => name !== k)
  if (all.length >= most) for (const [name] of all.sort((a, b) => a[1].at - b[1].at).slice(0, all.length + 1 - most)) delete out[name]
  return out
}

/** Fun, of what is new to him, when his drive counts. To make something gives more than to see something, or he would only walk from place to place. stretch: some work on one thing. attempt: a try that he never made. */
export const JOY = { place: 18, made: 30, stretch: 28, attempt: 3 } as const

export const fresh: () => DriveFile = () => ({ v: 1, used: {}, acts: {}, care: { at: 0, level: 0 } })
/** 0: new to him. It grows with each meeting and fades with time. */
export function usedTo(h: Habit | undefined, now: number): number { return h ? h.n * 0.5 ** (Math.max(0, now - h.at) / HALF) : 0 }
/** The share of joy that is left when he is so used to it. */
const joyLeft = (n: number, least = FLOOR) => Math.max(least, 1 / (1 + (n / DULLS) ** 2))
const partOf = (h: Habit | undefined, now: number) => (h ? clamp((now - h.at) / AGAIN) : 1)
const often = (id: string) => id.startsWith('gather ') || id.endsWith(':drank') // what each day has
const still = (kind: string) => !kind || /^(walk|look|rest)$/.test(kind) // his paws do nothing
/** Does it hold him, so that his day is no dull one? What is new to him does: a place, a find, a try that he never made. And what his paws make does, also when he made one before. To come to a known place does not, and where he drank he was before. */
const holds = (id: string, much: number, n: number, kind: string) => (n < NEW && !often(id) && (much >= SIGHT || !still(kind))) || (much >= JOY.stretch && !/^(walk|look|rest)$/.test(kind))
/** When something last held him. In an older file: when he last met something for the first time. */
const heldAt = (d: DriveFile): number => d.held ?? Math.max(0, ...Object.entries(d.used).filter(([id, h]) => h.n <= 1 && !often(id)).map(([, h]) => h.at))
/** The file as it is true. An older program keeps what it does not know, but it writes nothing new there: then these are from before its time, and they go. */
export function known(d: DriveFile): DriveFile {
  const { held, last, step, ...rest } = d, at = Math.max(0, ...[d.used, d.acts].flatMap(r => Object.values(r).map(h => h.at)))
  return (held ?? last ?? step) !== undefined && at > (d.by ?? 0) + MINUTE ? rest : d
}
/** The joy that this meeting gives, and the file after it. id: which place or thing it is. much: what it would give when it is new. kind: what he does there, in the words of did(). Pure. */
export function met(d: DriveFile, id: string, much: number, now: number, kind = ''): { much: number; drive: DriveFile } {
  const h = own(d.used, id), n = usedTo(h, now), part = partOf(h, now)
  // What he does not like gives no less: a bad day must not take his joy away for ever.
  const joy = much * joyLeft(n, still(kind) ? FLOOR : WORK) * part * (1 + BONUS * Math.max(0, likes(d, kind)))
  return { much: joy, drive: { ...d, from: d.from ?? now, held: holds(id, much, n, kind) ? now : heldAt(d), by: now, used: put(d.used, id, { n: n + part * (1 - n / BY_HEART), at: now }, MOST_USED) } }
}
/** How good a meeting does his mood, 0 to 1. What he knows well gives little fun, but it is his own, and it comforts him like what is new. To and fro in one hour does nothing here too. d: before the meeting. */
export const comfort = (d: DriveFile, id: string, now: number): number => partOf(own(d.used, id), now)
/** So much each meeting does for his mood. In the lab a life at home then has a mood over 70 for 40 days and one of walks over 50, while the fun of the walks stays low. It is more than the 2 without his drive, because his fun is lower here and takes from his mood. */
export const COMFORT = 3
/** What a joy does to his fun: much when he has little of it, and little when he is full of it. So one new thing more or less in a day makes the day a little better or worse, and never all or nothing. */
export const lift = (fun: number, joy: number): number => clamp(fun + (joy * (100 - fun)) / MIDDLE, 0, 100)
/** His fun never falls under this. To be bored hurts a little, and it is no illness. A place that he cares for holds him, also on a day without anything new. */
export const leastFun = (care: number): number => LEAST + HOME * (1 - Math.exp(-clamp(care) / 0.25))
/** 0 to 1. High when nothing has held him for some days, and his fun is low, or the least that it can be for him. A place that he cares for keeps some fun in him, but it does not hide that his days are like each other. */
export function boredom(d: DriveFile, fun: number, now: number): number {
  return clamp((EASY - fun) / (EASY - Math.max(MIDDLE, leastFun(d.care.level)))) * (1 - 0.5 ** ((Math.max(0, now - heldAt(d)) / DULL) ** 2))
}

/** From here on he is bored and feels it: his fun is low, and nothing has held him since the day before. In the lab a life of making never comes here, and a life of the same walks does after about a day. */
export const BORED_FROM = 0.35
const band = (level: number) => (level >= 0.85 ? 3 : level >= 0.6 ? 2 : level >= BORED_FROM ? 1 : 0)
// Each one is true for its band, also for one who sat still for days. From 0.6 on, nothing has held him for more than a day, whatever his fun is. Under that only his fun is known to be low.
const BORED = [
  ['The itch in your paws is gone.', 'The time does not feel slow any more.'],
  ['The time goes slowly.', 'Your thoughts wander off, and nothing holds them.', 'Your paws are a little restless.'],
  ['Little that was new to you has come in the last days.', 'Your eyes find little that is new, and your paws are restless.', 'What you know well gives you little joy now, and the time is slow.'],
  ['You are very bored. Hardly anything new has come to you in the last days.', 'One hour is like the one before, and it itches under your fur.', 'What is round you is as you know it, and none of it holds your eyes.'],
]
/** A fact about himself, or nothing. No advice. was: the level when he was last told. It speaks when the feeling has clearly changed. */
export function boredWords(level: number, was: number): string | undefined {
  const is = band(level), old = band(was)
  if (is === old || Math.abs(level - was) < 0.1) return undefined // it does not go to and fro at an edge
  if (is < old && is > 0) return 'You are less bored than before.'
  const all = BORED[is]!
  return all[Math.floor(clamp(level) * 100) % all.length]
}

/** After an act: how he felt goes into what he likes. kind: 'walk', 'look', 'gather', or the action of a try, or the skill of what he made. */
export function did(d: DriveFile, kind: string, pleased: number, now: number): DriveFile {
  if (!kind || Number.isNaN(pleased)) return d
  const a = own(d.acts, kind) ?? { n: 0, liked: 0, at: now }
  return { ...d, by: now, acts: put(d.acts, kind, { n: a.n + 1, liked: a.liked + SLOW * (clamp(pleased, -1, 1) - a.liked), at: now }, MOST_ACTS) }
}
export function likes(d: DriveFile, kind: string): number { return own(d.acts, kind)?.liked ?? 0 }       // -1 to 1

const ROUND = 30, SOME = 6, PATH = 40, CELL = 0.5 // metres round the point, things and square metres that already do much, and the grid of the ground
/** How cared-for the place round a point is, 0 to 1: how many different things stand within 30 m, how whole they are, and how much of the ground is laid or coloured. */
export function careAt(built: readonly Built[], x: number, z: number, laid?: (x: number, z: number) => boolean): number {
  const best = new Map<string, number>()
  let many = 0, whole = 0
  for (const b of built) {
    if (b.held || b.what === 'mailbox' || done(b) <= 0 || Math.hypot(b.x - x, b.z - z) > ROUND) continue // the mailbox is not his work, and what he has only begun is nothing yet
    const kind = b.what === 'own' ? `own ${b.name}` : b.what
    best.set(kind, Math.max(best.get(kind) ?? 0, clamp(0.5 * done(b) * (1 - b.wear) + 0.5 * quality(b))))
    many++; whole += 1 - b.wear
  }
  // Ten equal mats count once. What is worn takes a little from all that stands round it.
  const things = many ? (1 - Math.exp(-[...best.values()].reduce((a, v) => a + v, 0) / SOME)) * (whole / many) : 0
  let cells = 0
  if (laid) {
    const first = (v: number) => (Math.ceil((v - ROUND) / CELL) + 0.5) * CELL // the middles of the cells, the same ones wherever he stands
    for (let px = first(x); px <= x + ROUND; px += CELL) for (let pz = first(z); pz <= z + ROUND; pz += CELL) if (Math.hypot(px - x, pz - z) <= ROUND && laid(px, pz)) cells++
  }
  return clamp(0.7 * things + 0.3 * (1 - Math.exp((-cells * CELL * CELL) / PATH)))
}
/** The same for his place. was: the level when he was last told. */
export function careWords(now: number, was: number): string | undefined {
  if (!(Math.abs(now - was) >= 0.1)) return undefined
  if (now > was) return now >= 0.6 ? 'Wherever you look round your home, you see the work of your paws.' : now >= 0.3 ? 'Round your home it looks more cared for than before.' : 'The land round your home looks a little less wild than before.'
  return now >= 0.3 ? 'Round your home it looks less cared for than before.' : now >= 0.05 ? 'Round your home it looks barer and more worn than before.' : 'Almost nothing round your home looks cared for now.'
}
