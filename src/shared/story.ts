/**
 * Wrapped: a part of his life as a story of some cards, such as his last day or his year. Pure functions, so a program without a person can use them too.
 * What happened comes in as the facts of each day (server/wrapped.ts), and only what somebody beside him could see or hear is in them.
 * The words come from rules and templates here. No sentence says more than the facts do.
 */
import { clockTime, dayNumber, HOUR } from './clock.ts'
import { SEASONS, YEAR } from './seasons.ts'

/** One thing that happened. from: when he began with it. x, z: where. k: how good it is for a story, 0 to 100. n: how often, or how far. */
export type Big = { key: string; at: number; from: number; x: number; z: number; k: number; of?: string; n?: number; won?: true; thing?: string; size?: number } // thing: what he built, by its name in the record, and a part of a home by the name of the home. size: how much ground it takes
export type Spot = { at: number; x: number; z: number }
/** What one of his days was, or a part of it. Short, because the story of a year reads 96 of them. */
export type Facts = {
  v: number; d: number; from: number; to: number
  day: number; age: number // day: the number of the day. age: his days by the slow year, so 12 of them are a season
  hours: Record<'seen' | 'asleep' | 'rain' | 'wet' | 'snow' | 'hog', number>
  cold: number; walked: number; happy: number; stands: number; made: number; voices: number
  far: { m: number; name: string } // how far from his home, and what is there
  did: Record<string, number>; ate: Record<string, number>; mended: Record<string, number>; tried?: Record<string, number>; spots: Record<string, number> // tried: what did not work, when that is known. spots: hours awake near each place
  gone: string[]; firsts: string[]; hog: string | null; step: 'young' | 'grown' | 'old'
  big: Big[]; said: { at: number; text: string }[]; drew: number[]; view: Spot | null; there?: string[]; best?: Best[] // there: the things and homes that stand at the end of it. best: the best step of each of its scenes, for the time away
}
export const OF = ['day', 'away', 'season', 'year'] as const
export type Of = (typeof OF)[number]
export const THEMES = ['dawn', 'water', 'moss', 'fire', 'night', 'snow', 'leaf'] as const
export type Theme = (typeof THEMES)[number]
/** A piece of the recorded past to play again. */
export type Shot = { from: number; at: number; x: number; z: number; sky?: true; built?: true; said?: true; see?: [x: number, z: number]; size?: number; up?: number } // sky: it is about something in the sky, on the other side than the sun. built: it is about what he built, so his home stands behind him. said: he speaks in it. see: where the animal, the thing or the part of his home is that it is about. size: how high that animal is, in metres: a small one needs a near camera. up: how high over the ground the middle of that part is
/** One thing of a day, for the full list. scene: the number of its scene. big: the words while it is played. */
export type Thing = { at: number; line: string; big: string; scene: number; shot: Shot }
/** One cut of a scene. line: for the list. sure: a big thing or a first time. drew: he drew a picture then. */
export type Step = { line: string; big: string; shot: Shot; theme: Theme; k: number; sure?: true; drew?: true }
/** Things of a day that belong together. */
export type Scene = { name: string; at: number; steps: Step[] }
export type Tale = { scenes: Scene[]; things: Thing[] }
export type Best = Omit<Step, 'sure' | 'drew'>
/** One card. The part that draws knows only these fields and nothing of his life. */
export type Card = {
  kind: 'title' | 'number' | 'words' | 'list' | 'days' | 'shot' | 'drawing' | 'quote' | 'end'
  theme: Theme; seconds: number; top: string; big: string; small?: string
  rows?: { name: string; n?: string }[]; days?: { n: number; name: string }[]
  shot?: Shot; drawing?: number; private?: true // private: only for the page behind the scenes
  scene?: number; line?: string // of a cut: the number of its scene in the list at the side, and its line there
}
/** facts: the lines for the still picture. */
export type Story = { id: string; of: Of; name: string; title: string; when: string; theme: Theme; from: number; to: number; quiet: boolean; cards: Card[]; facts: string[]; view: Spot | null; which?: number; others?: number[]; now?: number; scenes?: { name: string; at: number; day?: number }[]; things?: Thing[] } // which: the number of this day, season or year. others: all that can be told. now: the day that is not over yet, as far as it is there. scenes: the list at the side, for the time away its days. things: all of a day, each once
/** What only the owner gets. */
export type Own = { thought?: { at: number; text: string }; dream?: { at: number; text: string } }
export type Told = { of: Of; name: string; born: number; days: Facts[]; before?: Facts[]; all: boolean; own?: Own; since?: boolean; tale?: Tale } // tale: of a day, its scenes. all: the time is over, so nothing more comes to it

// ---- small words

const up = (t: string) => t.slice(0, 1).toUpperCase() + t.slice(1)
const low = (t: string) => t.slice(0, 1).toLowerCase() + t.slice(1)
const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n.toLocaleString('en')} times`)
export const metres = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`)
const the = (t: string) => (/^(the|a|an|his|some) /i.test(t) ? t : `the ${t}`)
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`)
const add = (into: Record<string, number>, from: Record<string, number>) => { for (const [k, n] of Object.entries(from)) into[k] = (into[k] ?? 0) + n; return into }
const best = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
const mix = (n: number) => { let h = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return (h ^ (h >>> 15)) >>> 0 }
/** Chooses words by the story, so that it is the same each time that it is told. The same words do not come twice in one story. */
const chooser = (seed: number) => { let n = 0; const used = new Set<string>(); return (all: string[]) => { const from = mix(seed + ++n * 7919) % all.length; for (let i = 0; i < all.length; i++) { const t = all[(from + i) % all.length]!; if (!used.has(t)) { used.add(t); return t } } return all[from]! } }
type Choose = ReturnType<typeof chooser>

const LONG: [m: number, name: string][] = [[12, 'buses in a row'], [105, 'football pitches, end to end'], [330, 'Eiffel Towers, lying down'], [400, 'laps of a running track'], [2737, 'Golden Gate Bridges'], [8849, 'Mount Everests, lying down'], [42_195, 'marathons']]
/** How far that is. Only true lengths, and never a part of one. */
export function asFar(m: number, pick: (l: string[]) => string = l => l[0]!): string {
  const all = LONG.flatMap(([one, name]) => { const n = m / one; return n >= 1.9 && n < 45 ? [`That is about ${Math.round(n)} ${name}.`] : [] })
  return all.length ? pick(all) : ''
}

// ---- the days together

type Sum = Omit<Facts, 'v' | 'd' | 'from' | 'to' | 'day' | 'age' | 'view' | 'there' | 'best'>
export function together(days: Facts[]): Sum {
  const z: Sum = { hours: { seen: 0, asleep: 0, rain: 0, wet: 0, snow: 0, hog: 0 }, cold: 99, walked: 0, happy: 0, stands: 0, made: 0, voices: 0, far: { m: 0, name: '' }, did: {}, ate: {}, mended: {}, tried: {}, spots: {}, gone: [], firsts: [], hog: null, step: 'young', big: [], said: [], drew: [] }
  let seen = 0
  for (const f of days) {
    add(z.hours, f.hours); add(z.did, f.did); add(z.ate, f.ate); add(z.mended, f.mended); add(z.tried!, f.tried ?? {}); add(z.spots, f.spots)
    z.cold = Math.min(z.cold, f.cold); z.walked += f.walked; z.voices += f.voices; z.happy += f.happy * f.hours.seen; seen += f.hours.seen
    if (f.far.m > z.far.m) z.far = f.far
    Object.assign(z, { stands: f.stands, made: f.made, hog: f.hog ?? z.hog, step: f.step })
    z.gone.push(...f.gone); z.firsts.push(...f.firsts); z.big.push(...f.big); z.said.push(...f.said); z.drew.push(...f.drew)
  }
  z.happy = seen ? z.happy / seen : 0
  return z
}
const did = (s: Sum, ...keys: string[]) => keys.reduce((n, k) => n + (s.did[k] ?? 0), 0)

// ---- what a moment is called

const SAD = new Set(['end', 'danger', 'back'])
const thing = (text: string) => /^(?:made|built|finished|cooked|dried|caught|burned) (?:the |an? |\d+ )?(.+?)(?: over the fire| hard)?$/i.exec(text)?.[1]
function lineOf(b: Big, who: string, pick: Choose): string {
  const of = b.of ?? '', n = b.n ?? 0
  switch (b.key) {
    case 'first': return pick([`He ${of}. He had never done that before.`, `The first time ever: he ${of}.`, `A first time. He ${of}.`, `Remember this one. He ${of}, for the first time.`, `New today: he ${of}.`])
    case 'built': return pick([`He built ${of}.`, `And there it is: ${of}.`, `Paws, patience, and then ${of}.`, `Look what he built: ${of}.`, `One more piece of his world: ${of}.`])
    case 'made': return pick([`He made ${of}.`, `Made by hand. By paw, in fact: ${of}.`, `Out of what lay about, he made ${of}.`, `No shop here. So he made ${of}.`])
    case 'far': return pick([`He walked ${metres(n)} to ${the(of)}.`, `${metres(n)} on short legs, all the way to ${the(of)}.`, `Off to ${the(of)}. It was ${metres(n)}.`, `To ${the(of)}, on foot. ${metres(n)}.`])
    case 'hog': return pick([`Look who came close: ${of}.`, `${up(of)} was right beside him.`, `Two small animals, one patch of ground. This is ${of}.`, `Company: ${of} came by.`])
    case 'fed': return pick([`He gave food to ${of}.`, `Food for ${of}. He shared.`, `Dinner is served, for ${of}.`])
    case 'visit': return of ? pick([`Somebody spoke to him. He said: "${of}"`, `He had a visitor. His words: "${of}"`]) : pick(['Somebody at the window spoke to him.', 'He had a visitor. A voice, at least.', 'A voice spoke to him.'])
    case 'fail': return of ? pick([`He tried to ${of} something ${times(n)}. It did not work.`, `${some(n, 'try', 'tries')} to ${of} something. ${n} times nothing.`, `Plan: ${of} something. Tries: ${n}. Came of it: nothing.`]) : pick([`He tried something ${times(n)}. It did not work.`, `${some(n, 'try', 'tries')}. ${n} times nothing.`])
    case 'nofire': return b.won ? pick([`${some(n, 'try', 'tries')} without a flame. Then it burned.`, `The fire said no ${times(n)}. Then it said yes.`, `He failed ${times(n)} at making fire, and then he had one.`]) : pick([`He tried to make a fire ${times(n)}. No fire.`, `The fire said no. ${up(times(n))}.`, `${some(n, 'try', 'tries')}, and not one flame.`])
    case 'nofish': return b.won ? pick([`The fish got away ${times(n)}. One did not.`, `${some(n, 'try', 'tries')} without a fish, and then a fish.`]) : pick([`Fish ${n}, ${who} 0.`, `He went for a fish ${times(n)}. The fish were faster.`, `${some(n, 'try', 'tries')}, no fish.`])
    case 'fire': return pick(['He made a fire.', 'Fire. He made it himself.', 'A small light in a big land: his fire.'])
    case 'fish': return pick(['He caught a fish.', 'Quick paws. A fish.', 'The fish was fast. He was faster.'])
    case 'wetsleep': return pick(['He slept in the rain.', 'It rained on him, and he slept.', 'A bed with running water. He slept in the rain.'])
    case 'rain': return pick(['He was out in the rain.', 'It rained, and he was in it.', 'Rain, and one wet raccoon.'])
    case 'snow': return pick(['It snowed, and he was out in it.', 'Snow on the land, snow on him.', 'White everywhere. He was out in it.'])
    case 'rainbow': return pick(['A rainbow stood over the land.', 'Sun and rain at once. A rainbow.', 'For some minutes there was a rainbow.'])
    case 'song': return pick(['He sang a song.', 'A song, for whoever was there.', 'He sang. The trees had no choice.'])
    case 'drew': return pick(['He drew a picture.', 'He sat down and drew.', 'Artist at work.'])
    case 'cooked': return pick([`He cooked ${of}.`, `On the menu: ${of}, from the fire.`, `Warm food: ${of}.`])
    case 'mended': return n > 1 ? pick([`He mended ${of} ${times(n)}.`, `${up(of)} again. He mended it ${times(n)}.`]) : pick([`He mended ${of}.`, `${up(of)} was worn. He mended it.`])
    case 'planted': return pick(['He planted seeds.', 'Seeds in the ground. Now he waits.'])
    case 'harvest': return pick([`He harvested ${of}.`, `From his own garden: ${of}.`])
    case 'letter': return pick(['He put a letter in the mailbox.', 'He had something to say, so he wrote a letter.'])
    case 'danger': return `He ${of}.`
    case 'back': return 'He came back from death.'
    case 'end': return `Here his life ended. He ${of}.`
    default: return `He ${of || 'was here'}.`
  }
}
/** "the day of ..." */
function nounOf(b: Big): string {
  const t = b.of && thing(b.of)
  switch (b.key) {
    case 'first': return t ? `of the first ${t}` : 'of a first time'
    case 'built': case 'made': return `of ${b.of!.replace(/^an? /, 'the ')}`
    case 'far': return `of the long walk to ${the(b.of ?? '')}`
    case 'hog': return `with ${b.of}`
    case 'fed': return `of food for ${b.of}`
    case 'visit': return 'of the voice'
    case 'fail': return `of the ${b.n} tries`
    case 'nofire': return b.won ? 'of the slow fire' : 'without a fire'
    case 'nofish': return 'of the quick fish'
    case 'fire': return 'of the fire'; case 'fish': return 'of the fish'; case 'wetsleep': return 'of the wet bed'; case 'rain': return 'of rain'; case 'snow': return 'of snow'; case 'rainbow': return 'of the rainbow'; case 'song': return 'of the song'; case 'drew': return 'of the picture'
    case 'cooked': return 'of the warm meal'; case 'mended': return `of the mended ${(b.of ?? '').replace(/^the /, '')}`; case 'planted': return 'of the seeds'; case 'harvest': return 'of the harvest'; case 'letter': return 'of the letter'
    case 'danger': return 'when he was in danger'; case 'back': return 'when he came back'; case 'end': return 'when his life ended'
    default: return ''
  }
}

// ---- the title of a season or a year: each rule says how much this time was like that, 1 is enough for a title

type Rule = [key: string, much: (s: Sum, days: number) => number, noun: (s: Sum) => string]
const roofs = (s: Sum) => Object.entries(s.mended).reduce((n, [k, m]) => n + (/roof|cover/.test(k) ? m : 0), 0)
const newHome = (s: Sum) => s.firsts.some(f => /^built .*(roof|wall|cover|door|floor)/i.test(f))
const RULES: Rule[] = [
  ['roof', s => (s.hours.rain > 2 ? roofs(s) / 4 : 0), () => 'the leaking roof'],
  ['house', s => (newHome(s) ? 2.4 : 0), () => 'the first home'],
  ['nofire', s => (did(s, 'nofire') > did(s, 'fire') ? did(s, 'nofire') / 8 : 0), () => 'the fire that would not burn'],
  ['fire', (s, d) => did(s, 'fire') / d / 2.5, () => 'many fires'],
  ['fail', s => did(s, 'fail') / 12, s => `${did(s, 'fail')} tries`],
  ['hog', (s, d) => s.hours.hog / d / 1.2, s => s.hog ?? 'the hedgehog'],
  ['voices', (s, d) => s.voices / d / 3, () => 'the voices'],
  ['song', (s, d) => did(s, 'song') / d / 5, () => 'songs'],
  ['drew', (s, d) => did(s, 'drew') / d, () => 'pictures'],
  ['far', (s, d) => s.walked / d / 1800, () => 'the long legs'],
  ['away', s => s.far.m / 320, s => `the road to ${the(s.far.name || 'far land')}`],
  ['wetsleep', s => did(s, 'wetsleep') / 6, () => 'the wet bed'],
  ['rain', (s, d) => s.hours.rain / d / 3.2, () => 'the long rain'],
  ['snow', (s, d) => s.hours.snow / d / 2, () => 'the deep snow'],
  ['nofish', s => did(s, 'nofish') / 6, () => 'the quick fish'],
  ['fish', (s, d) => did(s, 'fish') / d / 1.5, () => 'the fish'],
  ['built', (s, d) => did(s, 'built') / d / 1.2, () => 'the busy paws'],
  ['made', (s, d) => did(s, 'made') / d / 1.5, () => 'the new tools'],
  ['garden', s => did(s, 'harvest') / 4, () => 'the garden'],
  ['mended', (s, d) => did(s, 'mended') / d / 2, s => `the mended ${best(s.mended)[0]?.[0].replace(/^the /, '') ?? 'things'}`],
  ['ate', (s, d) => (best(s.ate)[0]?.[1] ?? 0) / d / 3, s => best(s.ate)[0]![0]],
  ['quiet', () => 0.3, () => 'small things'],
]
/** The rule that fits best, and never the one of the time before. */
const ruleOf = (s: Sum, days: number, not = '') => RULES.filter(([k]) => k !== not).map(r => ({ r, m: r[1](s, Math.max(1, days)) })).sort((a, b) => b.m - a.m)[0]!.r
export function titleOf(word: string, days: Facts[], before?: Facts[]): string {
  const s = together(days)
  if (s.did.end) return `His last ${word}`
  const was = before?.length ? ruleOf(together(before), before.length)[0] : ''
  return `The ${word} of ${ruleOf(s, days.length, was)[2](s)}`
}

// ---- the story

const DAY_THEME: Record<string, Theme> = { rain: 'water', wetsleep: 'water', nofish: 'water', fish: 'water', fire: 'fire', nofire: 'fire', cooked: 'fire', snow: 'snow', song: 'dawn', end: 'night', danger: 'night', back: 'dawn' }
const SEASON_THEME: Theme[] = ['moss', 'dawn', 'leaf', 'snow']
export const seasonNo = (f: Pick<Facts, 'age'>) => Math.floor(f.age / (YEAR / 4))
/** The number of a day, a season or a year in his life. */
export const numberOf = (of: 'day' | 'season' | 'year') => (f: Pick<Facts, 'day' | 'age'>) => (of === 'day' ? f.day : of === 'season' ? seasonNo(f) : yearNo(f))
export const yearNo = (f: Pick<Facts, 'age'>) => Math.floor(f.age / YEAR)

/** What a moment is about: a first time by what he did, such as built, made or saw. */
export const about = (b: Big) => (b.key === 'first' ? /^\w+/.exec(b.of ?? '')?.[0] ?? b.key : b.key)
/** The largest thing that is new and still stands, and of two as large the newest. */
export const largestNew = (all: Big[], there: readonly string[] = []): Big | undefined => all.filter(b => b.thing && there.includes(b.thing)).sort((a, b) => b.size! - a.size! || b.at - a.at)[0]
/** The best ones, in the order of time. Not five times the same kind, not each part of one home, and not all from the first days. sure: this one is always there. */
export function bestOf(all: Big[], most: number, least = 0, sure?: Big): Big[] {
  const good = all.filter(b => b.k >= least), a = Math.min(...good.map(b => b.at)), long = Math.max(...good.map(b => b.at)) - a || 1, part = (b: Big) => Math.min(most - 1, Math.floor(((b.at - a) / long) * most)), out: Big[] = sure ? [sure] : []
  const worth = (b: Big) => b.k - out.reduce((n, o) => n + (about(o) === about(b) ? 36 : 0) + (o.thing && o.thing === b.thing ? 36 : 0) + (part(o) === part(b) ? 14 : 0) + (Math.abs(o.at - b.at) < HOUR / 4 ? 1000 : 0), 0)
  while (out.length < most) {
    const b = good.filter(b => !out.includes(b)).map(b => ({ b, w: worth(b) })).sort((p, q) => q.w - p.w || q.b.at - p.b.at)[0]
    if (!b || b.w < 0) break
    out.push(b.b)
  }
  return out.sort((a, b) => a.at - b.at)
}

const GOOD = 24, SHOT = 8
const shot = (b: Big, top: string, big: string): Card => ({ kind: 'shot', theme: DAY_THEME[b.key] ?? 'moss', seconds: Math.min(10, SHOT + (big.length > 60 ? 1.5 : 0)), top, big, shot: { from: b.from, at: b.at, x: b.x, z: b.z, ...(b.key === 'rainbow' && { sky: true as const }), ...(b.thing && { built: true as const }) } })

/** How long a day or a time away is: about AIM seconds, and never more than MOST. A cut is so long, and one with many words a little longer. */
export const AIM = 132, MOST = 180
/** Seconds for a text of his own. */
const readsIn = (t: string, most = 260) => 5 + Math.min(most, t.length) / 40
const END = 9, CUT = 4.5, cutOf = (s: { big: string }) => CUT + (s.big.length > 60 ? 0.5 : 0)
/** Which steps of some scenes are shown. First the best one of each scene, then all that is big or new, and then what is good, as long as there is time for it. All the others stay in the list only. */
export function choose<T extends Best & { sure?: true }>(scenes: T[][], used: number, aim = AIM, most = MOST): Set<T> {
  const out = new Set<T>(), good = (a: T, b: T) => b.k - a.k || a.shot.at - b.shot.at
  const take = (l: T[], end: number) => { for (const s of l.sort(good)) if (!out.has(s) && used + cutOf(s) <= end) { out.add(s); used += cutOf(s) } }
  take(scenes.flatMap(l => l.toSorted(good).slice(0, 1)), most)
  take(scenes.flat().filter(s => s.sure), most)
  take(scenes.flatMap(l => l.filter(s => s.k >= 12).sort(good).slice(0, 8)), aim)
  return out
}

/** His last words of a time: the one that is most like a sentence of its own. */
const words = (said: { at: number; text: string }[]) => [...said].sort((a, b) => sentence(b.text) - sentence(a.text) || a.at - b.at)[0]
/** How good a line stands alone: not too short, not too long, whole. */
export const sentence = (t: string) => (t.length < 12 || t.length > 190 ? 0 : 1 + (t.length > 30 && t.length < 120 ? 1 : 0) + (/[.!?]$/.test(t) ? 0.5 : 0) + (/\b(I|my|me)\b/.test(t) ? 0.3 : 0) + (/\b(like|love|wonder|why|maybe|never|always|beautiful|strange|warm|small|laugh|proud|afraid|home)\b/i.test(t) ? 0.7 : 0) + (mix(t.length * 31 + (t.codePointAt(3) ?? 0)) % 100) / 1000)

export function tell(o: Told): Story {
  const days = [...o.days].sort((a, b) => a.from - b.from), first = days[0]!, last = days.at(-1)!, s = together(days), pick = chooser(Math.floor(first.from / 1000) % 1e9 + OF.indexOf(o.of) * 101)
  const long = o.of === 'season' || o.of === 'year', was = o.before?.length ? together(o.before) : null, n = days.length, over = !!s.did.end, sad = over || !!s.did.back
  const season = SEASONS[seasonNo(first) % 4]!, dayName = (b: { at: number }) => `Day ${dayNumber(o.born, b.at)}, ${clockTime(b.at)}`
  const span = first.day === last.day ? `Day ${first.day}` : `Days ${first.day} to ${last.day}`
  const bigs = bestOf(s.big, o.of === 'day' ? 4 : 5, GOOD, largestNew(s.big, last.there)), quiet = !long && (o.tale ? o.tale.scenes.flatMap(c => c.steps) : days.flatMap(d => d.best ?? [])).filter(c => c.k >= 30).length < 3
  const top = [...bigs].sort((a, b) => b.k - a.k || b.at - a.at)[0], word = o.of === 'season' ? season : o.of === 'year' ? 'year' : 'day'
  const theme: Theme = over ? 'night' : o.of === 'season' ? SEASON_THEME[seasonNo(first) % 4]! : o.of === 'year' ? 'fire' : quiet ? 'moss' : DAY_THEME[top?.key ?? ''] ?? pick(['dawn', 'moss', 'water', 'leaf']) as Theme
  const title = long ? titleOf(word, days, o.before) : over ? 'His last day' : o.of === 'day' && !o.all ? 'Today so far' : quiet ? pick(['A quiet day', 'A slow day', 'Not much. And that is fine.']) : o.of === 'day' ? `The day ${nounOf(top!)}` : o.since === false ? pick(['Life went on', 'One thing after the other']) : pick(['You missed some things', 'He did not wait for you', 'Life went on'])
  const when = o.of === 'season' ? `${up(season)} of year ${yearNo(first) + 1}` : o.of === 'year' ? `Year ${yearNo(first) + 1}` : span
  const look = [...days].reverse().find(d => d.view)?.view ?? null, back = (v: Spot | null) => (v ? { from: v.at - 8000, at: v.at, x: v.x, z: v.z } : undefined)
  const away = o.since === false ? 'His last three days' : 'While you were away', cards: Card[] = [], shots = bigs.map(b => shot(b, dayName(b), lineOf(b, o.name, pick)))
  const card = (c: Card) => void cards.push(c), next = () => { const c = shots.shift(); if (c) card(c) }

  // The first card says which time it is. A long time gets its title only at the end.
  card({ kind: 'title', theme, seconds: 4.5, top: o.of === 'away' ? away : o.of === 'day' ? when : `${o.name}, wrapped`, big: long ? (o.of === 'year' ? `His year ${yearNo(first) + 1}` : `His ${season}`) : title,
    small: long ? `${span}${o.all ? '' : ', so far'}` : o.of === 'away' ? `${span} of ${o.name}` : quiet ? '' : `${o.name}, wrapped`, shot: back((long ? days.find(d => d.view)?.view : null) ?? look) })

  if (!long) {
    const cut = (s: Best & { drew?: true }, scene: number, line: string) => { card({ kind: 'shot', theme: s.theme, seconds: cutOf(s), top: dayName({ at: s.shot.said ? s.shot.at - 2000 : s.shot.at }), big: s.big, shot: s.shot, scene, line }); if (s.drew) card({ kind: 'drawing', theme: 'dawn', seconds: 5, top: 'He drew this', big: '', drawing: s.shot.at, scene }) }
    const own = (o.own?.thought ? readsIn(o.own.thought.text) : 0) + (o.own?.dream ? readsIn(o.own.dream.text) + 1 : 0), used = 4.5 + END + own + (quiet ? 6 : 0) + 5 * (o.tale?.scenes ?? []).flatMap(c => c.steps).filter(c => c.drew).length
    if (quiet) {
      // Honest: only what he did.
      const calm = [did(s, 'rest') ? `He sat down to rest ${times(did(s, 'rest'))}` : '', did(s, 'drank') ? `drank water ${times(did(s, 'drank'))}` : '', s.walked > 20 ? `walked ${metres(s.walked)}` : ''].filter(Boolean)
      if (calm.length) card({ kind: 'words', theme: 'moss', seconds: 6, top: o.of === 'day' && !o.all ? 'Up to now' : pick(['All that there is to tell', 'The news of the day', 'In short']), big: `${up(list(calm.map((t, i) => (i ? t.replace(/^He /, '') : t))))}.`.replace(/^(Drank|Walked)/, m => `He ${low(m)}`), small: sad || (o.of === 'day' && !o.all) ? '' : pick(['Some days are like that.', 'Not every day needs a story.', 'That is all. That is a day too.']) })
    }
    if (o.tale) { const on = choose(o.tale.scenes.map(c => c.steps), used); o.tale.scenes.forEach((c, i) => c.steps.forEach(s => { if (on.has(s)) cut(s, i, s.line) })) }
    else { const all = days.map(d => d.best ?? []), on = choose(all, used); all.forEach((l, i) => l.forEach(s => { if (on.has(s)) cut(s, i, s.line) })) }
  } else {
    next()
    if (s.walked >= 60) card({ kind: 'number', theme: 'dawn', seconds: 5, top: pick(['On his own four paws', 'He walked', 'Paws on the ground']), big: metres(s.walked), small: sad ? '' : asFar(s.walked, pick) })
    if (n > 3) { const far = days.reduce((a, b) => (b.walked > a.walked ? b : a)); card({ kind: 'days', theme: 'water', seconds: 6, top: 'How far he walked, day by day', big: `Day ${far.day}: ${metres(far.walked)}`, small: days.some(d => d !== far && d.walked > 0.8 * far.walked) ? 'His longest day on foot.' : 'No other day comes near it.', days: days.map(d => ({ n: Math.round(d.walked), name: `Day ${d.day}` })) }) }
    next()
    const food = best(s.ate), meals = food.reduce((k, [, x]) => k + x, 0)
    if (food.length === 1 && meals > 1) card({ kind: 'words', theme: 'fire', seconds: 5, top: 'What he ate', big: up(food[0]![0]), small: `${up(times(meals))}. And nothing else.` })
    else if (food.length > 1) card({ kind: 'list', theme: 'fire', seconds: 6, top: 'What he ate most', big: pick([`Number one: ${food[0]![0]}`, `${up(food[0]![0])}. Again and again.`]), rows: food.slice(0, 5).map(([name, k]) => ({ name: up(name), n: times(k) })) })
    next()
    const hog = s.hours.hog, fed = did(s, 'fed'), name = s.hog ?? 'The hedgehog'
    if (hog >= 1) card({ kind: 'words', theme: 'moss', seconds: 5, top: 'Best friend', big: up(name), small: `${some(Math.round(hog), 'hour')} close to him${fed ? `. He gave food to animals ${times(fed)}` : ''}.` })
    else if (s.voices > 1) card({ kind: 'words', theme: 'moss', seconds: 5, top: 'Best friend', big: 'A voice at the window', small: `Somebody spoke to him ${times(s.voices)}.` })
    const [place] = best(s.spots)
    if (place && place[1] >= 1) card({ kind: 'words', theme: 'water', seconds: 5, top: 'Favourite place', big: up(the(place[0])), small: `He was awake there for ${some(Math.round(place[1]), 'hour')}.` })
    next()
    const fresh = [...new Set(s.firsts)]
    if (fresh.length) card({ kind: 'list', theme: 'dawn', seconds: 7, top: 'For the first time in his life', big: fresh.length > 5 ? `${fresh.length} first times` : some(fresh.length, 'first time'), rows: fresh.slice(-5).map(name => ({ name: `He ${low(name)}` })) })
    const gone = [...new Set(s.gone)], fix = best(s.mended)
    if (gone.length || fix.length) card({ kind: 'words', theme: 'leaf', seconds: 6, top: gone.length ? 'Not there any more' : 'It broke. He mended it.', big: gone.length ? up(list(gone.slice(0, 3).map(the))) : up(the(fix[0]![0])), small: fix.length ? `He mended ${the(fix[0]![0])} ${times(fix[0]![1])}${gone.length ? '' : pick(['. It will happen again.', '.', '. The rain does not care.'].slice(s.hours.rain > 1 ? 0 : 1, s.hours.rain > 1 ? 3 : 2))}` : gone.length > 3 ? `And ${gone.length - 3} more.` : '' })
    next()
  }
  const said = words(s.said.filter(t => !bigs.some(b => b.of && t.text.startsWith(b.of.slice(0, 30)))))
  if (long && said && sentence(said.text) > 1 && !sad) card({ kind: 'quote', theme: 'night', seconds: 5 + said.text.length / 40, top: 'He said', big: said.text, small: dayName(said) })
  if (o.own?.thought) card({ kind: 'quote', theme: 'night', seconds: readsIn(o.own.thought.text), top: 'He thought', big: o.own.thought.text, small: dayName(o.own.thought), private: true })
  if (o.own?.dream) card({ kind: 'quote', theme: 'night', seconds: readsIn(o.own.dream.text, long ? Infinity : 260) + 1, top: 'He dreamed', big: o.own.dream.text.length > 260 ? `${o.own.dream.text.slice(0, 257).trimEnd()}...` : o.own.dream.text, private: true })
  if (long) while (shots.length) next()

  if (long && was) {
    // Only when both times have a record of about the same length, else the comparison would lie.
    const b = o.before!.reduce((k, d) => k + d.hours.seen, 0), a = s.hours.seen, name = o.of === 'year' ? 'the year before' : `his ${SEASONS[seasonNo(o.before![0]!) % 4]}`
    if (o.all && Math.min(a, b) > 0.85 * Math.max(a, b)) {
      const all: [string, number, number, (n: number) => string][] = [['On foot', s.walked, was.walked, metres], ['Songs', did(s, 'song'), did(was, 'song'), String], ['Fires', did(s, 'fire'), did(was, 'fire'), String], ['Tries that failed', did(s, 'fail', 'nofire', 'nofish'), did(was, 'fail', 'nofire', 'nofish'), String], ['Things that he made', did(s, 'made', 'built'), did(was, 'made', 'built'), String], ['Pictures', did(s, 'drew'), did(was, 'drew'), String], ['Hours of rain', Math.round(s.hours.rain), Math.round(was.hours.rain), String], ['Visits', s.voices, was.voices, String]]
      const rows = all.filter(([, x, y]) => Math.max(x, y) >= 3 && x !== y).sort((p, q) => Math.abs(Math.log((q[1] + 1) / (q[2] + 1))) - Math.abs(Math.log((p[1] + 1) / (p[2] + 1)))).slice(0, 4)
      const h = Math.round(s.happy - was.happy)
      if (rows.length) card({ kind: 'list', theme: 'leaf', seconds: 7.5, top: `Compared with ${name}`, big: h >= 5 ? 'He had a better time' : h <= -5 ? 'He had a harder time' : 'He felt much the same', rows: rows.map(([t, x, y, say]) => ({ name: t, n: `${say(x)}, was ${say(y)}` })) })
    }
    if (was.step !== s.step) card({ kind: 'words', theme: 'dawn', seconds: 4.5, top: 'How he changed', big: s.step === 'grown' ? 'He grew up' : 'He grew old', small: `He has built ${some(s.made, 'thing')} in his life. ${s.stands} of them ${s.stands === 1 ? 'stands' : 'stand'} there now.` })
  }
  const facts = [`${metres(s.walked)} on foot`, ...((best(s.ate)[0]?.[1] ?? 0) > 1 ? [`Ate ${best(s.ate)[0]![0]} ${times(best(s.ate)[0]![1])}`] : []), ...(did(s, 'built', 'made') ? [`Made ${some(did(s, 'built', 'made'), 'thing')}`] : []), ...(did(s, 'fail', 'nofire') > 1 ? [`Failed ${times(did(s, 'fail', 'nofire'))}`] : []), ...(did(s, 'song') ? [`Sang ${times(did(s, 'song'))}`] : []), ...(best(s.spots)[0] ? [`Most hours at ${the(best(s.spots)[0]![0])}`] : [])].slice(0, 4)
  card({ kind: 'end', theme, seconds: END, top: long && !over ? `${when}. This was` : when, big: long || o.of === 'day' ? title : away, rows: facts.map(name => ({ name })), shot: back(look) })
  return { id: `${o.of}-${o.of === 'season' ? seasonNo(first) : o.of === 'year' ? yearNo(first) : last.day}${o.all ? '' : '-part'}`, of: o.of, name: o.name, title: long || o.of === 'day' ? title : away, when, theme, from: first.from, to: last.to, quiet, cards, facts, view: look, ...(o.tale ? { scenes: o.tale.scenes.map(({ name, at }) => ({ name, at })), things: o.tale.things } : !long && { scenes: days.map(d => ({ name: `Day ${d.day}`, at: d.from, day: d.day })) }) }
}

/** The whole days that a story of this kind is about, and those before them. The last time that is over, or when there is none, what there is of it. */
export function daysFor(of: 'day' | 'season' | 'year', days: Facts[], at?: number): { days: Facts[]; before: Facts[]; all: boolean } {
  if (at !== undefined) { // one of before, by its number
    const no = numberOf(of), l = days.filter(d => d.hours.seen > 0), end = l.at(-1)
    const over = of === 'day' || !end || no(end) > at || end.age >= (at + 1) * (of === 'season' ? YEAR / 4 : YEAR) - 1 || (!!end.did.end && !end.did.back)
    return { days: l.filter(d => no(d) === at), before: of === 'day' ? [] : l.filter(d => no(d) === at - 1), all: over }
  }
  const full = days.filter(d => d.hours.seen > 0), last = full.at(-1)
  if (!last || of === 'day') return { days: last ? [last] : [], before: [], all: true }
  const no = of === 'season' ? seasonNo : yearNo, size = of === 'season' ? YEAR / 4 : YEAR, now = no(last), done = last.age >= (now + 1) * size - 1 || (!!last.did.end && !last.did.back), which = done || !full.some(d => no(d) === now - 1) ? now : now - 1
  return { days: full.filter(d => no(d) === which), before: full.filter(d => no(d) === which - 1), all: which < now || done }
}
