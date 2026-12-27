/**
 * What he depends on. A tie is one thing of his, or one place, that did something for his body or that he made. It knows how much it is worth to him, when he last saw how it stands, and how soon such a thing changes. Pure. src/server/ties.ts keeps them. Only with "needs".
 * No list of things: what a thing is stands only in keyOf(). The key is only compared. It never reaches him, a window or the log.
 */
import { DAY, dayOf, HOUR, hourOf, timeWords } from './clock.ts'
import { stuff } from './craft.ts'
import { mayReachHim } from './grow.ts'
import type { KeptHabits } from './habits.ts'
import { homesOf } from './made.ts'
import type { NeedKey } from './need.ts'
import type { State } from './state.ts'
import { inOn, roomIn } from './store.ts'
import type { Built } from './made.ts'

/** What a thing did for his body. keeps: it held his food. */
export type Gave = 'food' | 'water' | 'warm' | 'dry' | 'rest' | 'keeps'
/** One visit. way: metres that he walked to it. took: minutes of his day there. got: points of a need that it gave. found: what he saw, against the last look. */
export type Run = { at: number; way: number; took: number; got: number; found: 'same' | 'more' | 'less' | 'bad' | 'gone' }
/** One call of a tool that exists, without the thought that went with it. */
export type Move = { name: string; input: Record<string, unknown>; n?: number } // n: so many he took then
/** Where he brings what he took: to a thing of his, by its id, or to FIRE, whichever burns then. does: the one act there. */
export type Onward = { to: string; does: Move; broke?: number }
export const FIRE = 'fire'
export type Tie = {
  id: string; name: string // the id of a thing that he built, of a fire, or of a place of the land. name: as he calls it, without "the" or "your"
  x: number; z: number // where it was at his last look. When it is gone, only this says where
  since: number
  worth: number; at: number // 0 to 1, as it was at `at`. Read it with worthNow()
  gave: Partial<Record<Gave, { at: number; n: number }>>
  made?: true // he made it, and it gave nothing yet
  old?: true // he made it on a day that nobody wrote down. since is then only when this file first knew it
  seen: number; look: string // when he last saw how it stands, and keyOf() then
  prev?: number // when he saw it on the visit before that
  turns?: number // about how long until such a thing is another one. Not set: TURNS
  told?: number; n: number // when he last heard that he does not know, and how often since his last look
  usual?: Move[] // what he did there the last two times, when it was the same. learn() in src/server/usual.ts
  last?: Move[] // what he did there on the visit before
  broke?: number // so often in a row the usual way did not work
  then?: Onward // where he went on to with what he took here, the last two times, and what he did with it there. onward() in src/server/usual.ts
  next?: Onward // the same on the last time
  runs: Run[] // the last MOST_RUNS
  before?: { at: number; way: number; got: number; empty: number; by?: 'way' | 'hour' | 'more' } // the means before the last clear change. by: what is another one since then. more: he made one more such thing
  guess?: true // nobody wrote down when he last saw it. He has not seen it since `seen`, and more is not known
  stays?: number // since when it looks as at his last look
  asked?: number // when he last heard the facts about his way with it
  early?: number // it was there before anybody counted. From then on his visits are counted, and how often it fed him in all nobody knows
}
/** by: until when this program wrote here. early: since when it counts, in a life that is older than this file. from: where the food in his paws and his stores is from, see src/server/ties.ts. */
export type TiesFile = { v: 1; all: Tie[]; by?: number; early?: number; from?: Record<string, From>; habits?: KeptHabits }
/** id: the tie that all of this food came from, or '' when more than one place can be meant. kept: the thing that it lay in. most: so many of them he can have now. More than that came from somebody else. ground: how many of them lie on the open ground. open: he took some, and they are not in his paws yet. */
export type From = { id: string; kept?: string; most: number; ground: number; open?: true }
/** What HabitKeeper hears of a tie. came: he stands beside it, and no more. seen: he looked into it, or took from it. used: he put something into it, or worked on it. */
export type Tended = 'came' | 'seen' | 'used' | 'gave' | 'gone'
/** One run of the usual way. next(): begins the next act, also the walk. false: it is over, and says holds all of it. Between two acts the caller waits until his body is free. */
export type Tending = { next(): boolean; readonly says: string; readonly stopped: boolean }

export const MOST_TIES = 16, MOST_RUNS = 12, MOST_MOVES = 4
export const WORTH_HALF = 10 * DAY, MADE_HALF = 3 * DAY // until half of the worth is gone, and for a thing that gave nothing yet
export const LEAST_WORTH = 0.2 // under this he is told nothing about it
export const MADE = 0.35, NAMED = 0.4 // the least worth of what he made, and of what his own words name. Under 0.3 a thing that he made is silent after a day, before he can miss it
/** The credit of each door. fed: points of food / FED, times (2 - food before / 100). kept: this part of it for the thing that held it. */
export const FED = 20, KEPT = 0.5, SHELTERS = 0.02, DRANK = 0.05 // SHELTERS: for each hour
export const RAINS = 0.2 // so much rain is bad weather
export const NEAR = 3, FIRE_NEAR = 9, WALKED = 4 // metres: from where he sees how it stands, the same for a fire that burns, and so far he walked or it is no visit
export const TURNS = 12 * HOUR, TURNS_LEAST = 2 * HOUR, TURNS_MOST = 6 * DAY, LEARNS = 0.3 // LEARNS: so far turns moves with one look
export const MOST_CREDIT = 0.5 // no single meal is worth more than this
export const TOLD_AGAIN = DAY, TOLD_PRESSED = 10 * HOUR, OFTEN = 6, SELDOM = 3 * DAY // between two times that he hears it, the same when a need presses, and after so many times without a look so long
export const FACTS_FROM = 5, FACTS_DAYS = 8, LEAST_DAYS = 2, FACTS_AGAIN = 4 * DAY // runs in so many days until there are facts about them, the fewest days that are "the last days", and until the same tie comes again
/** What a tie must have given to help with a need. */
export const HELPS: Record<NeedKey, readonly Gave[]> = { food: ['food', 'keeps'], water: ['water'], warm: ['warm', 'dry'], sleep: ['rest'], toilet: [], clean: ['water'] }

/** What it is worth now. */
export function worthNow(t: Tie, now: number): number { return t.worth * 0.5 ** (Math.max(0, now - t.at) / (t.made ? MADE_HALF : WORTH_HALF)) }
const OCCASION: Record<Gave, number> = { food: HOUR, water: HOUR, keeps: HOUR, warm: 6 * HOUR, dry: 6 * HOUR, rest: 6 * HOUR } // what comes so soon after the last time is the same time
/** The same tie with this credit: 1 - (1 - worth) * (1 - credit). what: it gave this, and then it is not only made any more. */
export function credited(t: Tie, credit: number, now: number, what?: Gave): Tie {
  const worth = 1 - (1 - worthNow(t, now)) * (1 - Math.min(1, Math.max(0, credit)))
  if (!what) return { ...t, worth, at: now }
  const { made: _, ...rest } = t, was = t.gave[what]
  return { ...rest, worth, at: now, gave: { ...t.gave, [what]: { at: now, n: (was?.n ?? 0) + Number(!was || now - was.at >= OCCASION[what]) } } }
}
/** From 1 on he does not know how it stands. A place stays as it is, and a fire that was out is out. */
export function unsureOf(t: Tie, now: number): number { return !t.look || t.look === OUT || t.look === HELD ? 0 : Math.max(0, now - t.seen) / (t.turns ?? TURNS) }

// ---- how it stands, as a key: parts such as "h fish:2", with a level after each one. More is better
// d: how far it is done. w: how whole it is. k: things can lie in it (1) or on it (2). h: what lies there, "~" is old food. r: a row of plants. v: water. b: a fire.

const OUT = 'b:0', HELD = 'held', OLD = 0.7
const band = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v * n)))
/** Is it a place of the land, and no thing of his? Such ids name a piece of the land. */
export const isPlace = (id: string) => id.includes(',')
/** The id of the tie for a thing: a part of a home stands for the whole home. */
export const tieId = (s: State, id: string): string => s.built.find(b => b.id === id)?.site ?? id
/** All that he can see of it, as a key for comparing. undefined: it is not there any more. '': a place, where nothing changes. */
export function keyOf(s: State, id: string, now: number): string | undefined {
  if (isPlace(id)) return ''
  const f = s.fires.find(f => f.id === id)
  if (f) return `b:${f.until <= now ? 0 : f.until - now < HOUR ? 1 : 2}`
  const home = homesOf(s.built).find(h => h.id === id), b = home ? undefined : s.built.find(b => b.id === id), out: string[] = []
  if (!home && !b) return
  if (b?.held) return HELD
  for (const p of home?.parts ?? [b!]) { const of = home ? ` ${p.what}${p.side ? ` ${p.side}` : ''}` : ''; out.push(`d${of}:${p.left <= 0 ? 4 : band(1 - p.left / (p.work || 1), 4)}`, `w${of}:${3 - band(p.wear, 4)}`) }
  if (!b) return out.sort().join('|')
  if (roomIn(b) || b.what === 'fish trap') out.push(`k:${inOn(b, '').startsWith('on') ? 2 : 1}`)
  for (const h of s.heaps) if (h.in === id) for (const [k, o] of Object.entries(h.has)) if (o.n >= 1) out.push(`h ${k}${o.old > OLD && stuff(k).food ? '~' : ''}:${o.n < 2 ? 1 : 2}`)
  if (b.what === 'garden bed') { const i = s.built.filter(o => o.what === 'garden bed').indexOf(b); s.rows.slice(i * 3, i * 3 + 3).forEach((r, j) => r && out.push(`r ${j}:${1 + band(r.grown, 2) + Number(r.grown >= 1)}`)) }
  if (b.what === 'stone basin') out.push(`v:${band(b.water ?? 0, 3)}`)
  return out.sort().join('|')
}
const levels = (look: string) => new Map(look.split('|').filter(p => p.includes(':')).map(p => { const i = p.lastIndexOf(':'); return [p.slice(0, i), Number(p.slice(i + 1))] as const }))
/** What is another one now: the part, and by how much it is more. */
const changes = (was: string, is: string): [string, number][] => { const a = levels(was), b = levels(is); return [...new Set([...a.keys(), ...b.keys()])].flatMap(k => { const n = (b.get(k) ?? 0) - (a.get(k) ?? 0); return n ? [[k, n] as [string, number]] : [] }) }
/** What this look is against the last one. */
export function foundIn(was: string, is: string | undefined): Run['found'] {
  if (is === undefined) return 'gone'
  if (was === is) return 'same'
  const all = changes(was, is)
  if (all.some(([k, n]) => n > 0 && k.endsWith('~'))) return 'bad'
  return all.reduce((a, [, n]) => a + n, 0) < 0 ? 'less' : all.length ? 'more' : 'same'
}
/** Did this come by itself? own: his paws did something there. Nothing gets whole or burns again without him. */
const byItself = (was: string, is: string, own: boolean) => changes(was, is).some(([k, n]) => (/^[wb]/.test(k) ? n < 0 : /^[hrv]/.test(k) && !own))
/** He sees it now, and it stands so. turns learns from it, n begins again. own: his paws did something there since his last look, so what is another one now says nothing about how soon it changes by itself. */
export function seenNow(t: Tie, look: string, now: number, own = false): Tie {
  const { guess, ...rest } = t, turns = t.turns ?? TURNS, lasted = now - (t.stays ?? t.seen), other = look !== t.look
  const learns = !guess && lasted > 0 && (other ? byItself(t.look, look, own) : now - t.seen > turns)
  return { ...rest, look, seen: now, n: 0, stays: other || guess ? now : t.stays ?? t.seen, ...(!guess && now - t.seen >= HOUR / 2 && { prev: t.seen }), ...(learns && { turns: Math.min(TURNS_MOST, Math.max(TURNS_LEAST, turns + LEARNS * (lasted - turns))) }) }
}

// ---- the words. All of them stand in SAYS, and test/ties.test.ts reads each one

/** {it}: "your fish trap". {them}: it, them. {when}: "yesterday, in the evening". {in}: in, on. {n}, {m}: a number in words. {It}: the same with a capital letter. */
export const SAYS = {
  unsure: ['You do not know how it stands with {it}.', 'How it stands with {it}, you do not know.', 'You cannot say how it stands with {it}.'],
  burns: ['You do not know if {it} still burns.', 'You cannot say if {it} still burns.', 'If {it} still burns, you do not know.'],
  left: ['You do not know what is left {in} {it}.', 'You cannot say what is left {in} {it}.', 'What is left {in} {it}, you do not know.'],
  looked: ['You last looked into {them} {when}.', '{When}, you looked into {them}, and not since then.', 'Your last look into {them} was {when}.'],
  saw: ['You last saw {them} {when}.', '{When}, you saw {them}, and not since then.', 'The last time that you saw {them} was {when}.'],
  made: ['You made {it} {when}, and you have not looked at {them} since then.', 'You have not looked at {it} since you made {them}. That was {when}.', '{When}, you made {it}. You have not looked at {them} since then.'],
  gone: ['{It} {is} not where {they were}.', 'You do not find {it} where {they were} before.', '{It} {is} not at the old spot any more.'],
  often: ['On the last {n} {parts} you went to {it}.', 'You went to {it} on each of the last {n} {parts}.', 'The last {n} {parts} brought you to {it}.'],
  times: ['In the last days you went to {it} {n} times.', 'You went to {it} {n} times in the last days.', '{N} times in the last days you went to {it}.'],
  far: ['Each time the way there was long.', 'It was a long way each time.', 'Each time you walked far to get there.'],
  mostlyFar: ['Most times the way there was long.', 'It was a long way most times.', 'Most times you walked far to get there.'],
  fed: ['Each time you took food from there.', 'You took food from there each time.', 'You came away with food each time.'],
  empty: ['You took no food from there on any of these times.', 'None of these times gave you food.', 'Each time you came away without food.'],
  some: ['You took food from there {m}, and {k} you did not.', 'There was food for you {m}, and {k} you took none.', 'You came away with food {m}, and {k} without.'],
  old: ['{M} the food there was old.', '{M} you saw old food there.', 'The food there was old {m}.'],
  nearer: ['The way to {it} was shorter the last times than before.', 'The last times you did not walk as far to {it} as before.', 'Your way to {it} has been shorter lately.'],
  further: ['The way to {it} was longer the last times than before.', 'The last times you walked further to {it} than before.', 'Your way to {it} has been longer lately.'],
  hour: ['The last times you went to {it} at another time of the day than before.', 'You went to {it} at another time of the day than before, the last times.', 'Before, you went to {it} at another time of the day than the last times.'],
  more: ['You made one more like {it}.', 'You made another one like {it}.', 'You have made one more such thing besides {it}.'],
  asOften: ['You took food from there about as often as before.', 'There was food for you about as often as before.', 'You came away with food about as often as before.'],
  moreOften: ['You took food from there more often than before.', 'There was food for you more often than before.', 'You came away with food more often than before.'],
  lessOften: ['You took food from there less often than before.', 'There was food for you less often than before.', 'You came away with food less often than before.'],
  nightName: ['{It}.'], nightMade: ['You made {them} {when}.'], nightFed: ['You ate {m} what came from there.'], nightAte: ['You ate what came from there.'], nightKept: ['Food of yours lay there.'], nightWarm: ['You were warm there when it was cold.'], nightDry: ['You were dry there when it rained.'], nightWater: ['You had water there.'], nightRest: ['You slept there.'], nightWent: ['You went there {m} in the last days.'],
} as const satisfies Record<string, readonly string[]>
export type Say = keyof typeof SAYS
const big = (t: string) => t && t[0]!.toUpperCase() + t.slice(1), joined = (all: readonly string[]) => { let out = ''; for (const t of all) { if (out && out.length + t.length + 1 > 200) break; out = `${out} ${t}`.trim() } return out }
export function say(what: Say, n: number, fill: Record<string, string> = {}): string { const all: readonly string[] = SAYS[what]; return all[n % all.length]!.replace(/\{([^}]+)\}/g, (_, k: string) => (k in fill ? fill[k]! : big(fill[k[0]!.toLowerCase() + k.slice(1)] ?? ''))) }

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const count = (n: number) => NUMBERS[n] ?? 'many', times = (n: number) => (n === 1 ? 'one time' : `${count(n)} times`)
/** "in the evening" for the last hours, "last night", "yesterday, in the morning". A night belongs to the day before it, so nothing is another day only because it is after midnight. */
export function whenWords(at: number, now: number): string {
  if (now - at < 12 * HOUR) return timeWords(at)
  const h = hourOf(at), night = h >= 22 || h < 4, days = night ? dayOf(now - 5 * HOUR) - dayOf(at - 5 * HOUR) : dayOf(now) - dayOf(at)
  if (night) return days < 1 ? timeWords(at) : days === 1 ? 'last night' : days < 7 ? `${count(days)} nights ago` : 'many days ago'
  return days < 1 ? timeWords(at) : days < 7 ? `${days === 1 ? 'yesterday' : `${count(days)} days ago`}, ${timeWords(at)}` : 'many days ago'
}
const plain = (name: string) => name.replace(/^(the|my|your|an?) /i, '')
/** How he says which of his traps he means: "your fish trap" is the nearest one, and "your other fish trap" is the one further away. A name of his own stands alone. All lines of one look use it, so they never say two things of one trap. */
export function trapCalled(s: State, b: Built): string {
  const nameOf = (b: Built) => (mayReachHim(`The ${plain(b.name)}.`) ? plain(b.name) : 'fish trap'), name = nameOf(b), far = (o: Built) => Math.hypot(o.x - s.x, o.z - s.z)
  if (/^\p{Lu}/u.test(name)) return name
  const all = s.built.filter(o => o.what === 'fish trap' && !o.held && o.left <= 0 && nameOf(o) === name).sort((a, b) => far(a) - far(b))
  return all.length < 2 || all[0]!.id === b.id ? `your ${name}` : all.length < 3 ? `your other ${name}` : `one of your other ${name.replace(/(?<!s)$/, 's')}`
}
/** "your fish trap", or a name of his own as it is. A place of the land: "the stream". many: he has more than one that he calls so, or the words that tell this one from the others. The state is not read: what became of the thing he cannot know. */
export function yours(t: Pick<Tie, 'id' | 'name'>, _s?: State, many: boolean | string = false): string {
  if (typeof many === 'string') return many
  const name = plain(t.name)
  if (!mayReachHim(`The ${name}.`) || /[.,]/.test(name) || name.length > 50) return isPlace(t.id) ? 'a place that you know' : 'a thing of yours'
  return /^\p{Lu}/u.test(name) ? name : isPlace(t.id) ? `the ${name}` : many ? `${/[^s]s$/.test(name) ? '' : /^[aeiou]/i.test(name) ? 'an ' : 'a '}${name} of yours` : `your ${name}`
}
const words = (t: Tie, many: boolean | string = false) => { const it = yours(t, undefined, many), pl = /[^s']s$/.test(it) && !/^\p{Lu}/u.test(it) && !/^one of | of yours$|grass$/.test(it); return { it, them: pl ? 'them' : 'it', they: pl ? 'they' : 'it', 'they were': pl ? 'they were' : 'it was', is: pl ? 'are' : 'is' } }
/** That he does not know how it stands, and when he last looked. Only from what he saw at the last look, never from what is there now. many: see yours(). */
export function unsureSays(t: Tie, _s: State | undefined, now: number, many: boolean | string = false): string {
  const w = words(t, many), at = { ...w, when: whenWords(t.seen, now), in: /(^|\|)k:2/.test(t.look) ? 'on' : 'in' }
  if (t.made && !t.guess && !t.old && t.seen === t.since) return say('made', t.n, at)
  const first = say(/^b:[12]/.test(t.look) ? 'burns' : /(^|\|)h /.test(t.look) ? 'left' : 'unsure', t.n, at)
  return t.guess ? first : `${first} ${say(/(^|\|)k:1/.test(t.look) ? 'looked' : 'saw', t.n, at)}`
}
export const goneSays = (t: Tie, many: boolean | string = false) => say('gone', t.n, words(t, many))

// ---- his way with it

const FAR = 60 // metres: a long way
const mean = (all: number[]) => all.reduce((a, n) => a + n, 0) / (all.length || 1), hourMean = (all: number[]) => { const a = all.map(h => (h / 12) * Math.PI); return ((Math.atan2(mean(a.map(Math.sin)), mean(a.map(Math.cos))) / Math.PI) * 12 + 24) % 24 }
const hoursApart = (a: number, b: number) => Math.abs(((a - b + 36) % 24) - 12), emptyOf = (runs: readonly Run[]) => mean(runs.map(r => Number(r.got <= 0)))
const NEW = 3, OLDER = 5 // runs since a change, and before it
const meansOf = (runs: readonly Run[]) => ({ way: mean(runs.map(r => r.way)), got: mean(runs.map(r => r.got)), empty: emptyOf(runs) })
/** Is his way with it another one than before? Then the means of the time before stay. more: he has just made one more such thing. */
export function compared(t: Tie, now: number, more = false): Tie {
  if (more) return t.runs.length < NEW ? t : { ...t, before: { at: now, ...meansOf(t.runs.slice(-OLDER)), by: 'more' } }
  if (t.before) { if (changeSays(t) !== '') return t; const { before: _, ...rest } = t; return rest } // it is again as it was
  if (t.runs.length < NEW + OLDER) return t
  const last = t.runs.slice(-NEW), old = t.runs.slice(-NEW - OLDER, -NEW), a = meansOf(last), b = meansOf(old), hours = (r: readonly Run[]) => hourMean(r.map(o => hourOf(o.at)))
  const by = isOther(a.way, b.way) ? 'way' as const : hoursApart(hours(last), hours(old)) >= 3 ? 'hour' as const : undefined
  return by ? { ...t, before: { at: last[0]!.at, ...b, by } } : t
}
const isOther = (a: number, b: number) => Math.abs(a - b) > Math.max(5, 0.3 * b)
/** Does food come from there? Only then it says something that he took none. */
const feeds = (t: Tie) => !!(t.gave.food || t.gave.keeps)
/** Enough runs came after the change, and it is still so. undefined: too early. '': it is as before again. */
export function changeSays(t: Tie, n = 0, many: boolean | string = false): string | undefined {
  const b = t.before, since = b ? t.runs.filter(r => r.at >= b.at) : []
  if (!b || since.length < (b.by === 'more' ? NEW : 2 * NEW)) return
  const now = meansOf(since), w = words(t, many), first = b.by === 'more' ? say('more', n, w) : b.by === 'hour' ? say('hour', n, w) : isOther(now.way, b.way) ? say(now.way < b.way ? 'nearer' : 'further', n, w) : ''
  return first && joined([first, feeds(t) ? say(Math.abs(now.empty - b.empty) < 0.2 ? 'asOften' : now.empty < b.empty ? 'moreOften' : 'lessOften', n) : ''])
}
/** So many mornings or evenings in a row he went there, until today or yesterday. */
function row(runs: readonly Run[], from: number, to: number, now: number): number {
  const days = new Set(runs.filter(r => hourOf(r.at) >= from && hourOf(r.at) < to).map(r => dayOf(r.at)))
  let day = dayOf(now), n = 0
  if (!days.has(day) && hourOf(now) < to) day--
  while (days.has(day - n)) n++
  return n
}
/** His visits of the last days, as far back as each one was counted. Of less than two days nobody can say how often. */
function visits(t: Tie, now: number): readonly Run[] {
  const from = Math.max(now - FACTS_DAYS * DAY, t.early ?? 0, t.runs.length < MOST_RUNS ? 0 : t.runs[0]!.at)
  return now - from < LEAST_DAYS * DAY ? [] : t.runs.filter(r => r.at >= from && r.found !== 'gone')
}
/** The facts about his way with it: how often, how far, what it gave, what went bad, and if it is another way since the last change. Empty with too few runs. */
export function runFacts(t: Tie, _s: State | undefined, now: number, many: boolean | string = false): string[] {
  const runs = visits(t, now), n = dayOf(now), w = words(t, many), change = changeSays(t, n, many)
  if (runs.length < FACTS_FROM) return change ? [change] : []
  const morning = row(runs, 4, 12, now), evening = row(runs, 17, 24, now), far = runs.filter(r => r.way > FAR).length, fed = runs.filter(r => r.got > 0).length, bad = runs.filter(r => r.found === 'bad').length, best = Math.max(morning, evening)
  const often = best >= 3 && best === runs.length ? say('often', n, { ...w, n: count(best), parts: morning >= evening ? 'mornings' : 'evenings' }) : say('times', n, { ...w, n: count(runs.length) }) // the other facts speak of all these times, so the row must be all of them
  return [change, often, feeds(t) && (fed === runs.length ? say('fed', n) : fed ? say('some', n, { m: times(fed), k: times(runs.length - fed) }) : say('empty', n)), far === runs.length ? say('far', n) : far > runs.length / 2 && say('mostlyFar', n), bad && say('old', n, { m: times(bad) })].filter(o => typeof o === 'string' && o !== '') as string[]
}
/** One line of it, as much as fits. */
export const oneLine = joined
/** One line for his dream: what it gave him, when he last saw it, how often he went. */
export function nightSays(t: Tie, now: number, many: boolean | string = false): string {
  const w = words(t, many), g = t.gave, went = visits(t, now).length, when = whenWords(t.seen, now)
  return joined([say('nightName', 0, w), t.made && !t.guess && !t.old && say('nightMade', 0, { ...w, when: whenWords(t.since, now) }), g.food && (t.early === undefined ? say('nightFed', 0, { m: times(g.food.n) }) : say('nightAte', 0)), g.keeps && say('nightKept', 0), g.warm && say('nightWarm', 0), g.dry && say('nightDry', 0), g.water && say('nightWater', 0), g.rest && say('nightRest', 0),
    !t.guess && !(t.made && t.seen === t.since) && say(/(^|\|)k:1/.test(t.look) ? 'looked' : 'saw', 0, { ...w, when }), went && say('nightWent', 0, { m: times(went) })].filter(o => typeof o === 'string'))
}
