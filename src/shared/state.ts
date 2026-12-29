import type { OtherShown } from './other.ts'
import type { FarmShown } from './farm.ts'
import type { CartShown } from './cart.ts'
import type { CupShown } from './cup.ts'
import type { RideShown } from './ride.ts'
import type { PetsShown } from './pets.ts'
import type { Grove } from './grove.ts'
import type { SproutShown } from './sprout.ts'
import type { StoneShown } from './stone.ts'
import { adrift, bobOf, rocks, steps, wavesOf, type Afloat, type BoatShown, type Trip } from './boat.ts'
import type { TrailsShown } from './trails.ts'
import type { WiseShown } from './wise.ts'
import type { Grounds } from './ground.ts'
import { candleNear, type BeesShown } from './bees.ts'
import type { PlantsShown } from './planted.ts'
import { builtBy, vesselOf, design, distanceTo, done, exposure, homeAt, level, local, outOf, quality, seatOf, standing, underHim, type Batch, type Built, type Crop, type Dish, type Fire, type Goods, type Heap, type Practice, type Recipe } from './made.ts'
import { waterNear, type Pt } from './land.ts'
import { HOUR } from './clock.ts'
import { degreesAt, isLight, snowfall, wetness as wetnessAt, wind as windAt, yearAt } from './seasons.ts'
import { mostHealth, oldness, type Died } from './age.ts'
import { nearFire, reasons, step as bodyStep, type Body, type Round } from './body.ts'
import { stuff, type Action, type FormName, type Skill } from './craft.ts'
import { grows } from './grow.ts'
import type { Wild } from './animals.ts'
import type { Taken } from './nature.ts'
import type { Felled } from './felled.ts'
import type { Dug } from './deposits.ts'
import type { Kinds } from './kinds.ts'
import type { Seen } from './seen.ts'
import type { Homeland } from './terrain.ts'
import type { Habits } from './habits.ts'
import { dread, type Scar } from './scar.ts'
import { isDeed } from './speech.ts'
import { frailOf, isOwn } from './own.ts'
import { workPlace, type Place } from './work.ts'
import type { Burn, HandState, Hid, Sky } from './hand.ts'
import type { Play } from './play.ts'
import { airs, clothed, OVER, restsOn, wearing, type Worn } from './clothes.ts'
import { ages, dried, dryness, hangsOn, inOn, isUnder, placeAt } from './store.ts'

export const SPEED = 0.55 // metres each second
export type Item = { id: string; name: string; x: number; z: number; on?: string; slot?: number; came?: number; mine?: true; what?: string } // came: when it arrived. mine: he picked it up, so it stays. what: which food it is, when it is no fruit
export type Activity =
  | { kind: 'idle'; start?: number } // start: since when he stands there
  | { kind: 'walk'; path: Pt[]; start: number; to: string; relief?: true; tempo?: number; soft?: true; before?: number; goal?: Pt; near?: number; about?: true; ride?: true; trip?: Trip } // ride: a horse carries him, see ride.ts. trip: a part of a voyage, see src/server/sailing.ts. about: some steps round while he thinks, back to the same spot. relief: it goes behind a tree by itself. before: metres of the same walk before this part. goal: the end of a long walk, when this path is only a part of it. near: from before, and not used any more
  | { kind: 'rest'; start: number; until: number; deep?: true; on?: string; awake?: true; meanwhile?: string } // deep: a voice does not end it. awake: he lies there, and something that happened does not let him sleep. on: the seat, a thing he built. meanwhile: what his paws or his mouth do, in his own words
  | { kind: 'sleep'; start: number; until: number; bed: boolean; on?: string; short?: number } // on: the bed that he made. short: hours of sleep that the cold or the rain took from him
  | { kind: 'eat'; start: number; until: number; what: string; dish?: string; food: number; drink: number; ill?: true }
  | { kind: 'toilet'; start: number; until: number; on?: string } // on: the latrine
  | { kind: 'wash' | 'drink' | 'water' | 'draw'; start: number; until: number }
  | Making
/** What comes of a try when the time is over. */
export type Then = { good?: Record<string, number>; fire?: { id?: string; x: number; z: number; hours: number }; dish?: Dish; row?: Crop | ''; hurt?: number; own?: Built; event: string; skill?: Skill; much?: number; key?: string; ask?: Asked; earth?: EarthWork; tree?: TreeWork }
/** Work at a whole tree: see src/server/felling.ts. x, z: the tree, edge: how far from its middle he stands. from, to: how far the cut goes at the start and at the end, 0 to 1. */
export type TreeWork = { x: number; z: number; edge: number; from: number; to: number }
/** Work in the ground: see src/server/digging.ts. x, z: its middle, and edge: how far from it he stands. n, did: loads of earth or pieces in this stretch. from, to: how much of all of it is done at the start and at the end, 0 to 1. of: what he lays. */
export type EarthWork = { id: string; how: 'dig' | 'lay'; x: number; z: number; edge: number; n: number; did: number; from: number; to: number; of?: string }
/** Nobody knows yet what comes of this try: see grown.ts. have: what he took for it. words, at: round what he did it. says: the answer of today, when no law comes. No window gets it. */
export type Asked = { have: Record<string, number>; words: string; says: string; at: { fire: boolean; water: boolean; sun: number; light: boolean; wet: boolean } }
/** Work with the paws. What comes out of it is written here, so that a restart keeps it. rate: hours of work done in one hour. */
export type Making = { start: number; until: number } & (
  | { kind: 'gather'; what: string; many: number; old?: number; wet?: number; air?: number }
  | { kind: 'try'; act: Action; then: Then }
  | { kind: 'work'; id: string; act: Action; rate: number; mend?: true }
  | { kind: 'apart'; id: string }
  | { kind: 'write' | 'sing' })
/** Something that he found out: what became of what, and how. name: his own word for it. */
export type Way = { key: FormName | 'fire' | 'cooked' | 'dried' | 'pot'; by: Action; of: string[]; at: number; times: number; name?: string; took?: Record<string, number> } // took: how much of each stuff went into the last one, only with "knack"
export type Entry = { at: number; text: string; wrote?: boolean } // wrote: he wrote it down. Else it was only a thought, and no window gets it
export const COLOURS = { black: '#2b2622', white: '#fffdf6', red: '#c03a32', orange: '#dd7a2c', yellow: '#e3b02f', green: '#4f7d3a', blue: '#3f78a8', purple: '#7d4f94', brown: '#7a5638', pink: '#d97f97' }
export const PAPER = [100, 75] as const
/** A line on the paper: x and y one after the other, x to the right from 0 to 100, y down from 0 to 75. */
export type Stroke = { colour: keyof typeof COLOURS; width: number; points: number[] }
export type Drawing = { at: number; title: string; strokes: Stroke[]; hand?: number } // hand: how sure the paw was, 0 to 1
/** One row of the small garden. grown and wet go from 0 to 1. */
export type Row = { planted: number; grown: number; wet: number; old: number; what?: Crop; size?: number } | null // with "farm" what can also be a kind of this world
export type State = {
  version: number // of the saved form. A new or changed field needs a step in server/upgrade.ts
  land: Homeland // the number that makes his land, and where his life began in it. The land itself is never saved
  born: number
  x: number; z: number; heading: number // heading: radians, 0 looks to +z, +x is a positive angle
  activity: Activity
  holding: string | null
  items: Item[]
  said: (Entry & { song?: true }) | null
  diary: Entry[]
  events: Entry[]
  lastThought: number | null
  woke: number // the end of the last sleep
  ate: number // the last meal
  relieved: number // the last time on the toilet
  washed: number
  fun: { at: number; level: number; least?: number } // it goes down from here, and not under the least: see leastFun() in drive.ts
  known: Record<string, number> // the last time at each place and with each thing, and when an old thing of his was gone from its spot: see stoodThere()
  drank: number
  body: Body
  fires: Fire[]
  rows: Row[] // three in each garden bed, in the order of the beds
  drawings: Drawing[] // the last ones. The newest is on the board
  wall: (Drawing | null)[] // what hangs in his house
  board: { drawing: Drawing; until: number } | null // an old drawing that he looks at again
  built: Built[] // never changed in place
  made: number // how many things he ever built
  carry: Goods // in his paws, and in the basket that he carries
  heaps: Heap[]
  wears?: Worn | undefined // the cloak on his body
  taken: Taken // what he took of what grows and lies there
  dug?: Dug // the same of the raw kinds, only for places that he touched. Not there until he takes the first
  whole?: number // which state of the files of the ground belongs to this world, see src/server/together.ts. Not there until the ground is another one for the first time
  woods?: Felled[] // the trees that he cut down, or began to cut: felled.ts
  trees: Record<string, { at: number; left: number }> // the trees that he cut, by their place: when, and how often he can cut there still
  used: Record<string, number> // how worn his tools are, 0 to 1
  ways: Way[] // what he found out
  drew: { x: number; z: number; on: string } | null // where the last drawing is, when it is not on a drawing board
  seen: Seen // what he knows of the land
  pot: Dish | null
  recipes: Recipe[]
  skills: Partial<Record<Skill, Practice>>
  news: string[] // facts that he is told once
  heard: number[] // when a voice spoke
  unheard: { at: number; name: string; text: string }[] // what the mind has not been told yet
  watched: boolean // somebody has a window open
  mood: { at: number; level: number } // 0 to 100. It follows how he is, but slowly
  feeling: { at: number; word: string; why: string } | null // his own word for it
  name: string // empty until he has one
  slept: number // the end of the last time that nobody was there to act for him, or 0
  wild: Wild // the animals, what arrives, and the letters
  waits: Waits | null // his mind cannot act now, and that is not his fault
  away: number // how long his body has waited in all. He got no older in that time
  died: Died | null // it is final, if the owner does not bring him back: see src/server/angel.ts
  brink: 0 | 1 | 2 // how near he came to death this time: in danger, or dying. 0 again when he is out of it
  back: Scar[] // the times when he came back from death. A small fear of it stays
  glow: number // until when a warmth stays in him, whatever the air is like, or 0
  habits: Habits // what he does often, and what the body does alone
  play?: Play // what floats, rolls and flies, his towers, dams and holes. Not there before his first play
  time: 8 // hours in one of his days
  sky?: Sky[] // weather and wonders that were sent for a time. This and the next three: see shared/hand.ts
  burns?: Burn[] // things that burn where no hearth is
  hid?: Hid[] // things that lie under leaves
  hand?: HandState // what the hand of the owner did. Only the page behind the scenes has it
  afloat?: Afloat // he is on the water or on an island. Not there on dry land: see src/server/boat.ts
  began: 'with nothing' // an older world had a house from the start, and is refused
}
/** Why his mind cannot act: the program was off, the money of the day is used, Claude does not answer, or something here is broken. */
export type Waits = { why: 'off' | 'money' | 'contact' | 'errors'; since: number }
export const awakeHours = (s: State, now: number) => (s.woke ? (now - s.woke) / HOUR : 0) // before his first morning he has not been awake

export const LOW = 30
/** A bar from 100 to 0. It reaches LOW after some hours, and 0 after some more. */
const bar = (hours: number, low: number, empty: number) => Math.min(100, Math.max(0, hours < low ? 100 - ((100 - LOW) * hours) / low : LOW * (1 - (hours - low) / (empty - low))))
/** The event when the guardian angel ends his sleep. From it follows how long he cannot sleep, so the state needs no field for it. */
export const STARTLED = 'Woke up all at once'
/** The event of a try that came to nothing. */
export const FAILED = 'Tried something. It did not work'
/** A try that failed, and what it was when that is known: "Tried to hit the pine cone. It did not work". */
export const failedAt = (what: string) => (what ? `Tried to ${what}. It did not work` : FAILED)
export const didFail = (event: string) => /^Tried (something|to .+)\. It did not work$/.test(event)
export const WIDE = 4 * HOUR // so long after it he cannot sleep
/** For some hours after it he lies awake. A body that falls asleep where it stands is stronger. */
export const wideAwake = (s: State, now: number) => awakeHours(s, now) < DROPS && s.events.some(e => e.text === STARTLED && e.at <= now && now - e.at < WIDE)
/** One hour of sleep makes good so many hours awake. */
export const PER_SLEEP = 3
/** The cold or the rain ended his last sleep. What he lost of it he can still sleep. */
export const cutShort = (s: State) => /^Woke up from the /.test(s.events.findLast(e => isDeed('Woke up', e.text))?.text ?? '')
/** So long after a good sleep no new one comes, also when it is dark. One who is ill or weak can always sleep. */
export const RESTED = 5
export const rested = (s: State, now: number) => !!s.woke && awakeHours(s, now) * (1 + 0.35 * oldness(s, now)) < RESTED && !cutShort(s) && !s.body.sick && s.body.health >= 60
export const DROPS = 22, BURSTS = 8 // hours until it falls asleep, or goes behind a tree, by itself
/** In its sleep the body needs the toilet later. */
export const ASLEEP = 1 / 3
const slower = (s: State, now: number) => (s.activity.kind === 'sleep' ? (now - s.activity.start) * (1 - ASLEEP) : 0)
export const reliefHours = (s: State, now: number) => (now - s.relieved - slower(s, now)) / HOUR
export const funAt = (s: State, now: number) => Math.max(Math.min(s.fun.least ?? 0, s.fun.level), s.fun.level - (10 * ((s.activity.kind === 'sleep' ? s.activity.start : now) - s.fun.at)) / HOUR)
export type Needs = Record<'food' | 'water' | 'sleep' | 'toilet' | 'warm' | 'clean' | 'health' | 'calm' | 'fun' | 'company' | 'purpose' | 'happy', number>
/** How it is, from 0 to 100. "happy" is a number made from the others. It is not what the mind feels. */
export function needs(s: State, now: number): Needs {
  const a = s.activity, tires = 1 + 0.25 * oldness(s, now), awake = (at: number) => bar(awakeHours(s, at) * tires, 18, DROPS + 2)
  const n = {
    food: s.body.food, water: s.body.water,
    sleep: a.kind === 'sleep' ? awake(a.start) + ((a.short && grows('evening') ? bar(PER_SLEEP * a.short * tires, 18, DROPS + 2) : 100) - awake(a.start)) * Math.min(1, Math.max(0, (now - a.start) / (a.until - a.start))) : awake(now),
    toilet: bar(reliefHours(s, now), 5, BURSTS),
    clean: bar((now - s.washed) / HOUR, 36, 60),
    fun: funAt(s, now),
    warm: s.body.warm, health: s.body.health, calm: s.body.calm, company: s.body.company, purpose: s.body.purpose,
  }
  const all = Object.values(n)
  // To be alone makes the days darker, but one who eats, sleeps and makes things can still have a good one.
  const worst = Math.min(...Object.entries(n).map(([k, v]) => (k === 'company' ? 25 + 0.75 * v : v)))
  return { ...n, happy: (0.6 * all.reduce((x, y) => x + y)) / all.length + 0.4 * worst }
}

export const STEP = HOUR / 6
export const DAYS_TO_GROW = 3, DAYS_TO_EAT = 2.5, DAYS_IN_BLOOM = 7
/** How soon the weather takes a part away, for what is outside. */
const FRAIL: Record<string, number> = { leaves: 3, fern: 1.7, grass: 1.3, reed: 0.7, bark: 0.6, stick: 0.8, vine: 0.8, clay: 0.6, pole: 0.35, board: 0.35, log: 0.15, stone: 0.02, 'flat stone': 0.02 }
const OUTSIDE = new Set(['frame', 'cover', 'roof', 'wall', 'door', 'beams', 'bed of leaves', 'fence', 'floor'])
/** The warmth that stays in him after the guardian angel: some degrees, and it goes away slowly in its last hours. */
const glowAt = (s: State, t: number) => 14 * Math.min(1, Math.max(0, ((s.glow ?? 0) - t) / (12 * HOUR)))
/** What is round him at one moment, for his body. */
export function roundAt(s: State, t: number, p: { x: number; z: number }): Round {
  const a = s.activity, asleep = a.kind === 'sleep', e = exposure(s.built, p.x, p.z), on = a.kind === 'rest' ? restsOn(s, p, a.on) : asleep && a.on ? s.built.find(b => b.id === a.on) : undefined, y = yearAt(t, s), scars = s.back ?? []
  const sky = s.sky?.length && (s.body.warm < 40 || s.body.sick || s.body.health < 60) ? { born: s.born, away: s.away } : s // weather that was sent never comes to a weak body
  const n = needs(s, t), cloth = clothed(s, p, !on && !e.floor)
  return {
    // In winter his fur is thicker, but it does not take all of the cold away.
    air: glowAt(s, t) + degreesAt(t, sky) - 0.5 * Math.min(0, y.warm + 1), rain: wetnessAt(t, sky) * e.rain, wind: windAt(t, sky) * e.wind, fire: nearFire(s.fires, [p.x, p.z], t, e.home?.kind === 'house' && e.wind < 0.5), roof: 1 - e.rain, walls: 1 - e.wind,
    bed: on ? (on.what === 'bed' ? 8 : 7) * Math.min(1, 0.4 + quality(on)) * (on.left > 0 ? done(on) : 1) : e.floor ? 1.5 : 0, asleep, still: a.kind === 'rest', busy: ['walk', 'gather', 'work', 'apart', 'try'].includes(a.kind) && !(a.kind === 'walk' && a.ride), dirty: n.clean <= 0, tired: n.sleep <= 0, dark: !isLight(t, s), ...(candleNear(p.x, p.z, t) && { lamp: true }), most: mostHealth(s, t), ...(scars.length > 0 && { dread: dread(scars, s.body, t) }), ...cloth, ...(grows('needs') && { felt: true }),
  }
}
/** What lies loose under the open sky: the days until a quarter of it is gone. Under a roof or in a box it stays. */
const LIES: Record<string, number> = { leaves: 5, grass: 5, fern: 5, reed: 10, bark: 16, vine: 16, stick: 16, pole: 40, log: 60, board: 40 }
const IN_TRAP = 0.13, HALF_OLD = 0.7, SMELLS = 5
/** Food gets old, faster when it is wet and slower where it is cool and dark. Wood and leaves get wet and dry again. */
function age(g: Goods, h: number, rain: number, dry: number, cool: number, gone: string[], open = 0, cloth = dry): Goods {
  const out: Goods = {}
  for (const [k, b] of Object.entries(g)) {
    const keeps = stuff(k)?.keeps, wet = Math.min(1, Math.max(0, b.wet + h * (rain > 0.05 ? 1.2 * rain : OVER[k] ? -cloth : -dry))), lasts = LIES[k], old = keeps ? b.old + (h / keeps) * cool * (1 + wet) * (1 - (b.air ?? 0)) : lasts && open > 0.5 ? b.old + (HALF_OLD * h) / (24 * lasts) : keeps || lasts || OVER[k] ? b.old : 0
    if (keeps && old >= 1) gone.push(k)
    else if (!keeps && !OVER[k] && old >= HALF_OLD) { const n = b.n - Math.ceil(b.n / 4); if (n > 0) out[k] = { n, old: 0, wet } } // a part of what lies in the weather goes back into the ground
    else out[k] = { n: b.n, old, wet, ...(b.air && { air: b.air }) }
  }
  return out
}
const rotten = (k: string, where: string) => `The ${stuff(k).many.replace(/^(handfuls|bunches) of /, '')} ${where} ${k === 'fish' || k.endsWith('fish') ? 'smells bad' : 'are soft and smell bad'}. You cannot eat that any more.`
const hardNow = (k: string, on: string) => `The ${stuff(k).many.replace(/^(handfuls|bunches) of /, '')} on the ${on} ${k === 'fish' ? 'is' : 'are'} hard and dry now.`
/**
 * While his mind cannot act because of us (waits), no time goes by for his body: no hunger, no cold, no worse wound. What is his waits with him: his stores, his fire, his home.
 * The clock and the sky go on. All times that his needs are counted from move with it.
 */
export function held(s: State, now: number): State {
  const by = now - s.body.at, on = (t: number) => (t ? Math.min(now, t + by) : t)
  if (by <= 0) return s
  return { ...s, away: (s.away ?? 0) + by, body: { ...s.body, at: now, sick: s.body.sick && s.body.sick + by }, woke: on(s.woke), relieved: on(s.relieved), washed: on(s.washed), fun: { ...s.fun, at: on(s.fun.at) }, mood: { ...s.mood, at: on(s.mood.at) },
    fires: s.fires.map(f => (f.until > now - by ? { ...f, until: f.until + by } : f)), pot: s.pot && { ...s.pot, at: s.pot.at + by }, glow: s.glow > now - by ? s.glow + by : s.glow }
}
/** The state after some time in the weather. The world and the windows use the same steps, so they agree. */
export function live(s: State, now: number): State {
  if (s.waits && !s.died) return held(s, now)
  const b = { ...s.body }, rows = s.rows.map(r => r && { ...r }), fires = s.fires.map(f => ({ ...f })), news: string[] = []
  let { carry, heaps, wears } = s, weather = 0, poured = 0
  if (now - b.at > 72 * HOUR) b.at = now - 72 * HOUR // the world stood still
  if (b.at >= now) return s
  while (b.at < now) {
    const step = Math.min(STEP, now - b.at), t = (b.at += step), h = step / HOUR, wetness = wetnessAt(t, s), a = s.activity, snow = snowfall(t, s), gale = windAt(t, s), air = degreesAt(t, s)
    for (const f of fires) if (f.until > t && (wetness > 0.05 || snow > 0.1)) f.until = Math.max(t, f.until - step * 5 * Math.max(wetness, 0.3 * snow) * exposure(s.built, f.x, f.z).rain) // a large fire lives through a shower
    const p = a.kind === 'walk' || a.kind === 'sleep' ? poseAt(s, t) : s, asleep = a.kind === 'sleep', still = a.kind === 'rest' || asleep, now_ = { ...s, body: b, fires }, r = roundAt(now_, t, p)
    if (!s.died) bodyStep(b, r, h, t)
    if (!s.died) {
    const add = (k: 'calm' | 'company' | 'purpose', perHour: number) => { b[k] = Math.min(100, Math.max(0, b[k] + perHour * h)) }
    const n = needs(now_, t), low = [n.food, n.water, n.sleep, n.toilet, n.warm, n.clean].filter(v => v < LOW).length
    add('calm', (a.kind === 'rest' && a.on ? 40 : still ? 25 : a.kind === 'idle' && waterNear(p.x, p.z, 1.5) ? 15 : 4) + 6 * r.fire - (wetness > 0.6 ? 3 + 21 * r.rain : 0) - 8 * Math.max(0, low - 1) - (b.health < LOW ? 10 : 0) - 0.3 * b.fear)
    const less = (v: number) => 0.25 + 0.75 * (v / 100) // the last of it goes slowly
    add('company', s.watched ? 1 : (-70 / 24) * less(b.company))
    add('purpose', (-70 / 48) * less(b.purpose))
    }
    poured += h * (0.9 * wetness - 0.006) // into a basin. The sun takes a little of it
    weather += h * (0.0006 + 0.012 * wetness + 0.022 * Math.max(0, gale - 0.45) + 0.004 * snow)
    const bad: string[] = []
    carry = age(carry, h, r.rain, 0.1 + 0.5 * r.fire, 1, bad, 0, airs(r.fire, r.roof, air, r.dark))
    news.push(...bad.map(k => rotten(k, 'in your paws')))
    if (wears && !s.died) wears = wearing(wears, h, r.rain, airs(r.fire, r.roof, air, r.dark))
    heaps = heaps.map(o => {
      const e = placeAt(s.built, o), gone: string[] = [], dry: string[] = [], hot = nearFire(fires, [o.x, o.z], t), on = builtBy(s.built, o.in || undefined), airy = !!on && hangsOn(on)
      // A fish in the water of the trap lives, so it stays fresh. The first hours only count how long it is in there: src/shared/signs.ts reads that.
      const { fish: swims, ...rest } = on?.what === 'fish trap' && on.left <= 0 ? o.has : { ...o.has, fish: undefined }
      let has = age(swims ? rest : o.has, h, wetness * e.rain, (airy ? 0.25 : 0.07) + 0.4 * hot, ages(e, air < 3 ? 0.35 : air < 9 ? 0.7 : 1), gone, e.rain, airs(hot, 1 - e.rain, air, r.dark))
      if (swims) has = { ...has, fish: { ...swims, old: Math.min(IN_TRAP, swims.old + h / stuff('fish').keeps!) } }
      if (airy) has = dried(has, h, dryness(e, { wet: wetness, sun: !r.dark, fire: hot, air, wind: gale }), dry)
      if (Math.hypot(o.x - p.x, o.z - p.z) < SMELLS) news.push(...gone.map(k => rotten(k, on ? inOn(on, on.name, s.built) : `in the ${vesselOf(o) ?? 'heap'}`)), ...(on && isUnder(on) ? [] : dry.map(k => hardNow(k, on!.name)))) // nobody smells it from far away
      return { ...o, has }
    }).filter(o => Object.keys(o.has).length)
    if (!grows('farm')) rows.forEach((r, i) => { // with "farm" they grow in src/server/farm.ts
      if (!r) return
      r.wet = Math.min(1, Math.max(0, r.wet + h * (wetness > 0 ? 3 * wetness : -1 / 24)))
      if (r.grown < 1) { if (r.wet > 0 && air > 2) r.grown = Math.min(1, r.grown + h / (24 * (r.what ? DAYS_TO_EAT : DAYS_TO_GROW))) } // dry plants wait, they do not die
      else if ((r.old += h / (24 * DAYS_IN_BLOOM)) >= 1) rows[i] = null
    })
  }
  const built = weather < 1e-9 ? s.built : s.built.map(o => {
    if (o.what === 'stone basin' && !o.held && o.left <= 0) return { ...o, water: Math.min(1, Math.max(0, (o.water ?? 0) + poured * (poured > 0 ? exposure(s.built, o.x, o.z).rain : 1))) }
    if (isOwn(o) && !o.held) return { ...o, wear: Math.min(0.95, o.wear + weather * frailOf(o, FRAIL) * exposure(s.built, o.x, o.z).rain) }
    if (!OUTSIDE.has(o.what) || o.held) return o
    const m = o.mix.cover ?? o.mix.fill ?? Object.values(o.mix)[0], under = o.what === 'bed of leaves' || o.what === 'floor' ? exposure(s.built, o.x, o.z).rain : 1
    return { ...o, wear: Math.min(0.95, o.wear + weather * (FRAIL[m?.of ?? ''] ?? 0.4) * under) }
  })
  // A mood goes to where the bars are, in about half a day. What happens can push it away from there.
  const next = { ...s, body: b, rows, fires, carry, heaps, ...(wears && { wears }), built, ...(news.length && { news: [...s.news, ...news].slice(-6) }) }
  if (s.died) return next
  const n = needs(next, now), gone = Math.max(0, now - s.mood.at) / HOUR
  return { ...next, mood: { at: now, level: n.happy + (s.mood.level - n.happy) * Math.exp(-gone / 5) } }
}
/** Why his health changes now, the worst first. */
export const whyNow = (s: State, now: number) => reasons(s.body, roundAt(s, now, s))

export const FEELING_LASTS = 3 * HOUR, PLAIN_MOOD = 'neither good nor bad'
/** His own word, or a plain word for the mood when he has not said one for some time. */
export function feelingOf(s: State, now: number): { word: string; why: string; own: boolean } {
  if (s.feeling && now - s.feeling.at < FEELING_LASTS) return { ...s.feeling, own: true }
  const m = s.mood.level, fear = s.body.fear ?? 0
  if (fear >= 38) return { word: fear >= 65 ? 'very afraid' : 'afraid', why: '', own: false }
  return { word: m > 80 ? 'very good' : m > 62 ? 'good' : m > 45 ? PLAIN_MOOD : m > 28 ? 'low' : 'very low', why: '', own: false }
}

/** What a window gets: the state, the server clock and the cost of today. */
export type View = { now: number; name: string; state: State; cost: { today: number; limit: number } | null; page?: { title: string; at: number } | null; words?: { waiting: number[]; reached: number[] }; build?: string; place?: Place | null; speed?: number; kinds?: Kinds; ground?: Grounds; next?: { trails?: TrailsShown; other?: OtherShown; sprout?: SproutShown; stone?: StoneShown; boat?: BoatShown; wise?: WiseShown; pets?: PetsShown; farm?: FarmShown; cart?: CartShown; grove?: Grove; bees?: BeesShown; plant?: PlantsShown; ride?: RideShown; cup?: CupShown; stirs?: { why: string[] } } } // page: what lies open on the table. words: when somebody spoke, and if it has reached him. build: which page the world gives out now kinds: the look and the words of the new kinds that the state names. place: where he works, as the world has chosen it. It is never saved. speed: only in a short night, how many times as fast his clock goes now. next: his paths, the other raccoon, how the land answers, the rocks that he split, the new plants the animals of "pets", his field, what he pulls, his bees, the trees that he planted, what is in his cup and what got to him, each only with its switch

export const pathLength = (p: Pt[]) => p.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - p[i]![0], b[1] - p[i]![1]), 0)
type Walk = Extract<Activity, { kind: 'walk' }>
export const pace = (a: Walk) => (a.tempo ?? 1) * SPEED // slower with a cold or in a bad mood
export const walkEnd = (a: Walk) => a.start + (pathLength(a.path) / pace(a)) * 1000

/** Where the raccoon is at a time. The state holds the whole walk, so every window agrees and no position is sent. */
export function poseAt(s: State, now: number): { x: number; y: number; z: number; heading: number; walked: number; moving: boolean } {
  const a = s.activity, wood = a.kind === 'walk' && a.trip && a.trip.by !== 'log' && !s.afloat ? a.path.at(-1) : undefined // he goes to it, and up on it
  const foot = (x: number, z: number) => (wood ? steps(underHim(s, x, z), Math.hypot(x - wood[0], z - wood[1])) : underHim(s, x, z)) + (s.afloat && !s.afloat.land ? rocks(bobOf(s.afloat.on), now, wavesOf(now, s)).up : 0) // the wood under him moves on the waves
  const seat = a.kind === 'rest' && a.on ? s.built.find(b => b.id === a.on) : undefined
  if (seat && a.kind === 'rest') { // he sits down on it, and stands up where he stood before
    const to = seatOf(seat, a, now, s.built), t = Math.min(1, Math.max(0, Math.min(now - a.start, a.until - now) / 900)), k = t * t * (3 - 2 * t), y = standing(s.built, s.x, s.z)
    const turn = Math.atan2(Math.sin(to.heading - s.heading), Math.cos(to.heading - s.heading))
    return { x: s.x + (to.x - s.x) * k, y: y + (to.y - y) * k, z: s.z + (to.z - s.z) * k, heading: s.heading + turn * k, walked: 0, moving: false }
  }
  const bed = a.kind === 'sleep' && a.on ? s.built.find(b => b.id === a.on) : undefined
  if (bed) return { x: bed.x, y: standing(s.built, bed.x, bed.z) + (bed.what === 'bed' ? 0.3 : 0.1), z: bed.z, heading: bed.turn, walked: 0, moving: false }
  const work = workPlace(s, now) // beside it, and first on the way there
  if (work) return work
  if (a.kind !== 'walk') { const [x, z] = s.afloat?.drift ? adrift({ x: s.x, z: s.z, drift: s.afloat.drift }, now) : [s.x, s.z]; return { x, y: foot(x, z), z, heading: s.heading, walked: 0, moving: false } }
  const sails = !!a.trip && !!s.afloat && !s.afloat.land, walked = Math.max(0, ((now - a.start) / 1000) * pace(a))
  let left = walked, heading = s.heading
  for (let i = 0; i < a.path.length - 1; i++) {
    const p = a.path[i]!, q = a.path[i + 1]!, d = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (d < 1e-6) continue
    heading = Math.atan2(q[0] - p[0], q[1] - p[1])
    if (left <= d) {
      const k = left / d, x = p[0] + (q[0] - p[0]) * k, z = p[1] + (q[1] - p[1]) * k
      return { x, y: foot(x, z), z, heading, walked: sails ? 0 : walked + (a.before ?? 0), moving: !sails && walked > 0 }
    }
    left -= d
  }
  const [x, z] = a.path.at(-1)!
  return { x, y: foot(x, z), z, heading, walked: sails ? 0 : pathLength(a.path) + (a.before ?? 0), moving: false }
}
