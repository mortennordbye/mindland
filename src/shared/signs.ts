/**
 * What an experienced eye sees and a beginner does not. Only with "wise". Pure: src/server/wise.ts gives it to him.
 * One table. Each row looks if the thing is really true in the world or really comes, and has two ways to say it: first bound to his own past, later sure and short.
 * The hand of the owner can change the sky after he read it. So a row about the weather says what is there and what was, and never what will be.
 */
import { MEAT } from './beasts.ts'
import { DAY, dayOf, HOUR, hourOf, until } from './clock.ts'
import { plainOf, stuff } from './craft.ts'
import { inCave } from './land.ts'
import { exposure, hash, homeAt, homesOf, roofed, standOf, type Batch, type Heap } from './made.ts'
import { amountAt, KINDS, sourceOf } from './nature.ts'
import { FOOD_A_DAY } from './need.ts'
import { degreesAt, isLight, rainAt, wetness, YEAR, yearAt, yearDay } from './seasons.ts'
import type { State } from './state.ts'
import { ages, driesUp, foodHeaps, hangsOn, larders, placeAt, reaches, roofOver } from './store.ts'
import { OVER } from './clothes.ts'
import { trapCalled } from './ties.ts'
import { countOf, type Count, type Grade, type Wise } from './wise.ts'

export const MOST_SIGNS = 2
/** weight: how much it is of use at this moment, 0 to 1. */
type Seen = { key: string; weight: number; soft: string; sure: string }
/** from: the grade that opens it. past: what he must have lived through, because the words speak of it. sure: from this grade on, and after so many events of that kind, he does not hesitate. An old hand has no grade above him, so there only the events count. */
type Row = { from: Grade; past: [of: Count, n: number]; sure: { from: Grade; n: number }; sees(s: State, now: number, seen?: readonly Heap[]): Seen | undefined } // seen: his food as he last saw it

const HERE = 8, HOME = 40, ROUND = 60 // metres: what he smells and hears, what belongs to his home, and what is not far from it
const RAIN_IN = 4 * HOUR, SOME_RAIN = 0.15, COLD = 3.5, SOON = 14, WHILE = 0.12, FRESH = 0.6 // while: a fish is some hours old then, so nobody has emptied the trap just before
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const isAre = (what: string) => (/fish$/.test(what) || what === 'grass' || what === 'bark' ? 'is' : 'are')
const traps = (s: State) => s.built.filter(b => b.what === 'fish trap' && !b.held && b.left <= 0)
/** What he laid down himself. The water lays some things too, and a trap has its own row. */
const laid = (s: State): Heap[] => { const not = new Set(traps(s).map(b => b.id)); return s.heaps.filter(h => !h.id.startsWith('w') && !(h.in && not.has(h.in))) }
/** How fast the cold lets food get old, as in live() of state.ts. */
const inAir = (air: number) => (air < 3 ? 0.35 : air < 9 ? 0.7 : 1)

/** Hours until this food is bad, and no more than "most". Rain on it only makes it faster. h: where it lies, else he carries it. */
export function lasts(s: State, now: number, what: string, b: Batch, h: Heap | undefined, most: number, step = 1): number {
  const keeps = stuff(what).keeps
  if (!keeps) return most
  const p = h && placeAt(s.built, h)
  let { old, wet } = b
  for (let t = 0; t < most; t += step) {
    old += (step / keeps) * (p ? ages(p, inAir(degreesAt(now + t * HOUR, s))) : 1) * (1 + wet) * (1 - (b.air ?? 0))
    wet = Math.max(0, wet - step * 0.07)
    if (old >= 1) return t + step
  }
  return most
}

// ---- the rows

/** Different words for the same air, each one true before each rain. */
const AIR: readonly { soft: string; sure: string }[] = [
  { soft: 'The air is heavy and smells of wet earth. It was so before other rains.', sure: 'The air smells of wet earth, as it does before rain.' },
  { soft: 'The air lies damp on your nose. Before other rains it felt the same.', sure: 'The air is damp on your nose, as it is before rain.' },
  { soft: 'There is a smell of water in the air. You know it from before other rains.', sure: 'The air smells of water, and that smell goes before rain.' },
  { soft: 'The air is thick, and each smell in it is strong. It was so before other rains.', sure: 'Each smell in the air is strong, as it is before rain.' },
]
/** Can rain do harm now? He is not under a roof of his own, or food, clothes or fine stuff for a fire lie out in the open, or a fire burns there. */
const minds = (s: State, now: number) => !roofOver(s.built, s) || exposure(s.built, s.x, s.z).rain > 0.5 || s.fires.some(f => f.until > now && exposure(s.built, f.x, f.z).rain > 0.5) || laid(s).some(h => Object.keys(h.has).some(k => stuff(k).food || FINE.includes(k) || OVER[k]) && placeAt(s.built, h).rain > 0.5)
const QUIET = 4 // when rain does him no harm, he notices about one in so many
/** Rain comes in the next hours, and it is dry now. */
function rain(s: State, now: number): Seen | undefined {
  if (rainAt(now, s) > 0) return
  const step = HOUR / 6
  for (let t = Math.ceil(now / step) * step; t <= now + RAIN_IN; t += step) if (rainAt(t, s) >= SOME_RAIN) {
    const key = `rain/${Math.floor(t / RAIN_IN)}`, n = hash(key) // the rain itself chooses, so a new start of the program says the same
    return n % QUIET && !minds(s, now) ? undefined : { key, weight: 0.75, ...AIR[Math.floor(n / QUIET) % AIR.length]! }
  }
}
/** The coldest that a night gets, by the evening before it. */
const nightOf = (evening: number, s: State) => { let least = Infinity; for (let t = evening; t < evening + 14 * HOUR; t += HOUR) least = Math.min(least, degreesAt(t, s)); return least }
/** A cold night comes after a milder one. In the middle of the winter each night is as cold as the last one, and then it is nothing to see. */
function cold(s: State, now: number): Seen | undefined {
  const h = hourOf(now), evening = now - (h - 18) * HOUR
  if (h < 17.5 || h > 22 || degreesAt(now, s) > degreesAt(now - 2 * HOUR, s) - 0.5) return
  const night = nightOf(evening, s)
  if (night > COLD || nightOf(evening - DAY, s) < night + 1) return
  return { key: `cold/${dayOf(now)}`, weight: 0.7, soft: 'The warmth leaves the air quickly this evening. It was so before other cold nights.', sure: 'The warmth leaves the air quickly. After such an evening the night is cold.' }
}
/** Fish swam into his trap, and he does not stand at it. */
function trap(s: State, now: number): Seen | undefined {
  for (const b of traps(s)) {
    const h = s.heaps.find(h => h.in === b.id && h.has.fish)
    if (!h || h.has.fish!.old < WHILE || h.has.fish!.old > FRESH || far(b, s) < 3 || lasts(s, now, 'fish', h.has.fish!, h, 9) < 9) continue
    const [x, z] = standOf(b)
    if (far({ x, z }, s) < 3) continue
    const it = trapCalled(s, b), name = it[0]!.toUpperCase() + it.slice(1)
    return { key: `trap/${h.id}`, weight: s.body.food < 55 ? 0.9 : 0.6, soft: `${name} has lain alone in the water for a good while. Fish came into it like that before.`, sure: `${name} has lain alone for a good while. There is fish in it after such a time.` }
  }
}
/** Food beside him that is good today and bad tomorrow. What dries there gets hard before it gets bad. */
function spoils(s: State, now: number): Seen | undefined {
  let best: { what: string; h?: Heap; n: number } | undefined
  for (const h of [undefined, ...laid(s).filter(h => far(h, s) < HERE)]) for (const [what, b] of Object.entries(h?.has ?? (h ? {} : s.carry))) {
    const food = (stuff(what).food ?? 0) * b.n, on = h?.in ? s.built.find(o => o.id === h.in) : undefined
    if (food < 7 || b.old < 0.4 || (on && hangsOn(on) && driesUp(what)) || (best && best.n >= food)) continue
    const left = lasts(s, now, what, b, h, SOON + 1)
    if (left > 2 && left <= SOON) best = { what, n: food, ...(h && { h }) }
  }
  if (!best) return
  const { what, h } = best, name = plainOf(what), is = isAre(what)
  return { key: `spoils/${what}/${h?.id ?? 'paws'}/${dayOf(now)}`, weight: 0.8, soft: `The ${name} ${h ? 'here' : 'in your paws'} ${is} not as fresh as before. You have kept food over a night before, and you know how it changes.`, sure: `The ${name} ${h ? 'here' : 'in your paws'} ${is === 'is' ? 'goes' : 'go'} bad before another day is over. You know that smell.` }
}
/** Meat that keeps for days lies low and open, and the fox has shown itself. It takes only from one who has enough, so of him who has little nothing is said. The numbers are those of src/server/beasts.ts. */
const LEFT = 60, FED = 60, WAYS = 100, SCARED = 8
function fox(s: State, now: number): Seen | undefined {
  const b = s.wild.beasts?.all.fox, food = (g: Heap['has']) => Object.entries(g).reduce((n, [k, b]) => n + (stuff(k).food ?? 0) * b.n, 0)
  if (!b?.met || s.body.food < FED || s.body.health < FED || s.body.sick) return
  const h = laid(s).find(h => { const what = MEAT.find(k => h.has[k]); return what && far(h, s) < HOME && far(h, { x: b.den[0], z: b.den[1] }) < WAYS && reaches('fox', placeAt(s.built, h)) && !homeAt(s.built, h.x, h.z) && !inCave(h.x, h.z) && !s.fires.some(f => f.until > now && far(f, h) < SCARED) && lasts(s, now, what, h.has[what]!, h, 48, 2) >= 48 })
  if (!h || food(s.carry) + laid(s).filter(o => far(o, s) < 150).reduce((n, o) => n + food(o.has), 0) < LEFT) return
  const name = plainOf(MEAT.find(k => h.has[k])!)
  return { key: `fox/${h.id}`, weight: 0.65, soft: `The ${name} lies low and open on the ground. You have seen the fox here.`, sure: `The ${name} lies low and open. It does not lie long where the fox goes at dusk.` }
}
/** Fine stuff: some lies dry under his roof, and some lies wet outside. Only the dry one takes a spark. The wood itself may be wet. */
const FINE = ['grass', 'bark', 'leaves', 'reed', 'fern'], DRY = 0.35, WET = 0.57 // spark() in craft.ts gives nothing from 0.55 on
function dry(s: State, now: number): Seen | undefined {
  const near = laid(s).filter(h => far(h, s) < 20)
  for (const what of FINE) {
    const all = near.filter(h => h.has[what]), roof = (h: Heap) => { const o = homeAt(s.built, h.x, h.z); return !!o && roofed(o) }, under = all.some(h => h.has[what]!.wet < DRY && roof(h)), out = all.some(h => h.has[what]!.wet > WET && !roof(h))
    if (under && out) return { key: `dry/${what}/${dayOf(now)}`, weight: 0.5, soft: `The ${plainOf(what)} under your roof is dry and light, and what lies outside is wet. Your fires began in dry stuff.`, sure: `The ${plainOf(what)} under your roof takes a spark. What lies wet outside only smokes.` }
  }
}
/** In the evening, beside his fire: does its wood last until it is light? What is not clear is not said, and no rain may fall on it in this time. */
function fire(s: State, now: number): Seen | undefined {
  const h = hourOf(now), f = s.fires.filter(f => f.until > now && far(f, s) < HERE).sort((a, b) => b.until - a.until)[0]
  if (!f || h < 18) return
  const dawn = now + until(yearAt(now, s).dawn, now), open = exposure(s.built, f.x, f.z).rain
  const key = `fire/${f.id}/${dayOf(now)}`
  if (f.until < dawn - 2 * HOUR) return { key: `${key}/ends`, weight: 0.72, soft: 'The wood in this fire is little for a long night. You have made fires before, and you know how they burn down.', sure: 'With this wood the fire is ash before the morning.' }
  if (f.until < dawn + HOUR / 2) return
  if (open > 0.2) for (let t = now; t < dawn; t += HOUR / 4) if (wetness(t, s) > 0.05) return
  return { key: `${key}/holds`, weight: 0.4, soft: 'There is much wood in this fire. It looks like enough for a night to one who has made fires before.', sure: 'This fire has wood until the morning.' }
}
/** Food that he took all of has grown again, and he was not there since then. No animal takes these. */
const GROWS = { roots: 'dug', berries: 'picked', fruit: 'picked' } as const
function back(s: State, now: number): Seen | undefined {
  const [home] = homesOf(s.built), at = home ?? s
  const all = Object.entries(s.taken).flatMap(([id, t]) => {
    const what = t.what as keyof typeof GROWS, o = GROWS[what] && t.left < 1 && now - t.at > 4 * DAY ? sourceOf(id) : undefined
    if (!o || o.what !== what) return []
    const p = { x: o.at[0], z: o.at[1] }
    if (far(p, at) > ROUND || far(p, s) < KINDS[what].far || (s.seen.things[id] ?? 0) > 0 || amountAt(o, s.taken, now, s) < 2 || amountAt(o, s.taken, now + 2 * DAY, s) < 2) return []
    return [{ id, at: t.at, what, d: far(p, at) }]
  }).sort((a, b) => a.d - b.d)
  const o = all[0]
  if (!o) return
  const where = `not far from ${home ? 'your home' : 'here'}`
  return { key: `back/${o.id}/${Math.floor(o.at / HOUR)}`, weight: s.body.food < 55 ? 0.65 : 0.3, soft: `It is some days since you ${GROWS[o.what]} the last ${o.what} at a place ${where}. The land had time since then.`, sure: `Where you ${GROWS[o.what]} the last ${o.what} ${where}, ${o.what === 'fruit' ? 'there is fruit' : `there are ${o.what}`} again.` }
}
/** The days get short, and the snow is not far. */
function light(s: State, now: number): Seen | undefined {
  const d = yearDay(now, s)
  if (d < 30 || d >= 37 || !isLight(now, s)) return
  return { key: `light/${Math.floor((now - (s.away ?? 0) - s.born) / (YEAR * DAY))}`, weight: 0.55, soft: 'The evenings come earlier than they did, and the nights are colder. You remember nights with frost.', sure: 'The days get short. The snow is not far behind them.' }
}
/** For so many of his days the food in his home feeds him, when he eats first what gets bad first. The same heaps as in the line about his food, see larders(). Food that can make him ill does not count.
 *  seen: as he last saw it. What is gone since then he does not know, and then it is less. */
export function storeDays(s: State, now: number, seen: readonly Heap[] = s.heaps, most = 8): number {
  const step = 3, [first] = larders(s, foodHeaps(s, seen)).filter(o => o.heaps.length)
  const all = (first?.heaps ?? []).flatMap(h => { const is = s.heaps.find(o => o.id === h.id); return Object.entries(h.has).flatMap(([what, had]) => { const b = is?.has[what]; return b ? [{ h: is, what, b: { ...b, n: Math.min(b.n, had.n) } }] : [] }) }).flatMap(({ h, what, b }) => { const { food = 0, risk = 0 } = stuff(what); return food >= 2 && risk < 0.02 ? [{ food: food * b.n, end: lasts(s, now, what, b, h, most * 24, step) }] : [] }).sort((a, b) => a.end - b.end)
  if (all.reduce((n, o) => n + o.food, 0) < 3 * FOOD_A_DAY) return 0 // cheap for one who has little
  let t = 0
  for (const o of all) if (o.end > t) t = Math.min(o.end, t + (24 * o.food) / FOOD_A_DAY) // what is left of it when it is bad feeds nobody
  return Math.min(most, t / 24)
}
function store(s: State, now: number, seen?: readonly Heap[]): Seen | undefined {
  const n = storeDays(s, now, seen), many = n >= 6 ? 'many days' : n >= 4 ? 'four or five days' : 'about three days'
  if (n < 3.3) return
  return { key: `store/${many}/${Math.floor(dayOf(now) / 6)}`, weight: 0.45, soft: `You have lived from food that you kept. What you have laid away looks like enough for ${many}.`, sure: `What you have laid away feeds you for ${many}.` }
}

/** All that he can learn to see. */
export const SIGNS = {
  trap: { from: 1, past: ['trap', 2], sure: { from: 2, n: 5 }, sees: trap },
  spoils: { from: 1, past: ['stored', 1], sure: { from: 2, n: 3 }, sees: spoils },
  rain: { from: 2, past: ['rain', 2], sure: { from: 3, n: 4 }, sees: rain },
  cold: { from: 2, past: ['cold', 2], sure: { from: 3, n: 4 }, sees: cold },
  fox: { from: 2, past: ['stored', 2], sure: { from: 3, n: 4 }, sees: fox },
  dry: { from: 3, past: ['fire', 2], sure: { from: 4, n: 4 }, sees: dry },
  fire: { from: 3, past: ['fire', 2], sure: { from: 4, n: 4 }, sees: fire },
  back: { from: 3, past: ['hunger', 3], sure: { from: 4, n: 5 }, sees: back },
  light: { from: 4, past: ['frost', 2], sure: { from: 4, n: 6 }, sees: light },
  store: { from: 4, past: ['stored', 3], sure: { from: 4, n: 6 }, sees: store },
} satisfies Record<string, Row>
export type SignName = keyof typeof SIGNS

/** What he sees now because of what he lived through: two at most, the most useful first. The same key as long as it is the same thing. It changes nothing.
 *  heard: he has read the one with this key. Then the next one gets its place. */
export function signsOf(s: State, now: number, w: Wise, heard: (key: string) => boolean = () => false, seen?: readonly Heap[]): { key: string; text: string }[] {
  if (s.died || w.grade < 1) return []
  const out: (Seen & { is: boolean })[] = []
  for (const r of Object.values(SIGNS) as Row[]) {
    const n = countOf(w, r.past[0])
    if (w.grade < r.from || n < r.past[1]) continue
    const o = r.sees(s, now, seen)
    if (o && !heard(o.key)) out.push({ ...o, is: w.grade >= r.sure.from && n >= r.sure.n })
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, MOST_SIGNS).map(o => ({ key: o.key, text: o.is ? o.sure : o.soft }))
}
