import { join } from 'node:path'
import { NOT_IN_IT } from './sights.ts'
import { DAY, dayNumber, HOUR, hourOf, LIGHT, partOfDay } from '../shared/clock.ts'
import { plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { unwished } from '../shared/fire.ts'
import { grows } from '../shared/grow.ts'
import { homesOf, isStray, type Built } from '../shared/made.ts'
import { seasonOf, SEASONS, YEAR, yearDay, type Since } from '../shared/seasons.ts'
import { LOW, type Needs, type State } from '../shared/state.ts'
import type { NeedKey } from '../shared/need.ts'
import { alike, words } from './alike.ts'
import { begun, called } from './begun.ts'
import { sameThing } from './didof.ts'
import { load, save } from './keep.ts'
import { amount } from './present.ts'
import { Shelf } from './shelf.ts'
import { cut } from './speech.ts'

/** Is this the same wish in other words? It says nearly the same, or most of its words are in the old wish and its plan, and one of them in the wish itself. */
const plainer = (t: string) => t.replace(/\b(tied|ties|tying)\b/gi, 'tie').replace(/\b(at last|at once|finally|for good)\b/gi, ' ')
function sameWish(old: Wish, text: string): boolean {
  const was = words(plainer(old.text)), all = words(plainer([old.text, ...(old.plan ?? []).map(s => s.text)].join(' '))), now = [...words(plainer(text))], both = now.filter(w => all.has(w))
  return alike(old.text, text) || (both.length >= 2 && both.length > now.length / 2 && both.some(w => was.has(w)))
}

/** One step of his plan, in his own words. done, gone: he said so. gone: he gave it up. why: his words for it. */
export type PlanStep = { text: string; done?: true; gone?: true; why?: string; at?: number; came?: string; had?: number } // at: when he wrote it, in the time of his life. Older steps have none. came: what he did for it since then. had: how many he had of what he wants to find. See cameOf()
export type Wish = {
  id: number; at: number; text: string
  when: string // his own words for when it comes back, or empty
  due: number | null // the time, when his words name one
  is: 'open' | 'done' | 'dropped'
  ended: number | null
  met: number // when it last came to him
  plan?: PlanStep[] // the way to it. Older lives have none
  works?: true // it is what he works on now. At most one wish has this
  // Only with his drive:
  moved?: number // the time of his life when something last came of the plan: it was made or changed, he worked on it, or a step was over
  found?: string[] // what he found out while he worked on it, the newest last
  learned?: { at: number; text: string } // the newest of what he found out and of his own words for a step that is over. at: the time of his life
  why?: string // his words when it ended
  // Only with "needs":
  each?: Each // it comes on each day at this time. due is then always the next time
  thing?: string // the name of the thing of his that it is about. It stays when the thing is gone, and then each day counts as missed
  came?: number // when it last came with its time. HabitKeeper.kept() says if he did it since then
  missed?: number // so many times in a row it came, and he did nothing for it
  // Only with "turns", all in the time of his life:
  front?: number // since when it stands in front. Not moved: that begins anew with each bunch that he gathers and with each night
  stood?: number // when it last left the front
  acts?: { since: number; times: number } // what he did for it since a step was last over. By the wish and not by the step: the night gives a step other words
  still?: { times: number; told?: number; at?: number } // so many acts for it left all as it was before, since something last changed. told: how many it was when he last heard it, and at: when that was. See asBefore()
  stands?: { far: number; at: number } // the building of this wish that is not whole: so many hours of work are in it, and when that last changed
  behind?: number // since when it waits, in the time of his life: the night gave it to him while a building was half done. It comes in front when that work is done or stands still, and in any case after LONGEST
  holds?: number // it stands in front only as long as he is hungry, or in its part of the day: the number of the wish whose place it holds
}
/** "each morning", "every evening". day: he named no time. */
export type Each = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night' | 'day'
export const SELDOMER = 5, LET_GO = 10 // so often missed in a row, and it comes only each third day. So many days without it, and he hears it once: then it is a plain wish
export const MOST_OPEN = 7
export const MOST_EACH = 4 // so many with "each ..." beside them. What he does each day takes no room from what he wants
/** The hour at which each comes, and for how many hours it can still come when he was asleep or nobody was there. After that it waits for the next day. */
export const EACH_AT: Record<Each, number> = { morning: LIGHT, midday: 12, afternoon: 14, evening: 18, night: 21, day: LIGHT }
const EACH_LASTS: Record<Each, number> = { morning: 12, midday: 8, afternoon: 7, evening: 4, night: 7, day: 16 }
export const MOST_STEPS = 8 // more is a list to say again and again, and no plan
const STEP_LONG = 120
const BODY: [keyof Needs, RegExp][] = [['warm', /\b(warm\w*|cold|fire|bed|shelter|roof|dry place)\b/i], ['food', /\b(food|eat|belly|hungry|hunger|roots?|nuts?|berries|fish|grubs?|herbs?|mushrooms?)\b/i], ['water', /\b(drink|water|thirst\w*)\b/i], ['sleep', /\b(sleep|bed)\b/i]]
const MORE: typeof BODY = [['clean', /\b(wash\w*|clean\w*|bath\w*)\b/i], ['toilet', /\b(latrine|toilet)\b/i]] // only for aboutNeed()
const LONG = 300, AGAIN = 6 * HOUR
const TELLS = 4, STOPS = 8, TELLS_AGAIN = 3 * HOUR, STILL = 'You have worked for it again and again, and nothing about it is different.' // only with "turns": so many acts that left all as it was, and he hears it; so many, and the wish does not lead his day any more
const ENDED = 60 // so many that are over stay in this file
export const UNTOUCHED = 3 * DAY // after so long without anything done for it, a plan is no longer before him in each thought
const FOUND = 3
const SOON = 2 * HOUR // two acts for a waiting wish within this time are no chance
export const LONG_WORK = HOUR // nobody works so long for a thing by chance
const IN_VAIN = 4 // so often the same try comes to nothing while a wish stands in front, and then another one has its turn
const LONGEST = 4 * DAY // so long at most a new wish waits behind a building, also when he works on it each day
/** Warmth, water, sleep and his health do not wait behind a building. */
const PRESSING = /\b(?:warm\w*|cold|frost\w*|freez\w*|coat|cloak|blanket|ill|sick|illness|fever|wounds?)\b/i, NO_NEED = /\b(?:fire ?places?|hearth|mats?|dogs?|cats?|horses?|hedgehogs?|ducks?|birds?|animals?)\b/i
/** Only what he wants to have, not what it is good for. */
const pressing = (text: string): boolean => { const t = text.split(/,?\s+so\b/i)[0]!; return !NO_NEED.test(t) && (PRESSING.test(t) || aboutNeed(t, 'water') || aboutNeed(t, 'sleep')) }
const STUCK = 2 * DAY, OFTEN = 6 // for so long, and so many acts for one wish, and no step of it is over. As in drives.ts
export const SHORT = 110
/** A short piece of a text: whole sentences when they fit, else whole words. */
export function brief(text: string, most = SHORT): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= most) return t
  const cut = t.slice(0, most + 1), end = Math.max(...['. ', '! ', '? '].map(e => cut.lastIndexOf(e)))
  return end > 20 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '')} ...`
}
/** The same, and what is cut ends at a comma when there is one: "To have company, someone who stays near". */
const clause = (text: string, most = 70): string => { const t = brief(text, most), at = t.endsWith(' ...') ? t.lastIndexOf(',') : -1; return at > 15 ? t.slice(0, at) : t }
/** The end of a text: as many of its last whole sentences as fit, for what he found out comes last. When one is too long, the last one that is not. */
export function ending(text: string, most = SHORT): string {
  const t = text.replace(/\s+/g, ' ').trim(), all = t.length <= most ? [t] : (t.match(/.+?(?:[.!?]+(?= |$)|$)/g) ?? []).map(s => s.trim()), last = all.findLastIndex(s => s.length <= most)
  if (last < 0) return brief(all.at(-1)!, most)
  let out = all[last]!
  for (let i = last - 1; i >= 0 && all[i]!.length + 1 + out.length <= most; i--) out = `${all[i]} ${out}`
  return out
}
/** What came of something, short: the first sentence says what it is about, so it always stays. Then as many of the last ones as fit. */
export function kept(text: string, most = KEPT): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= most) return t
  const [first = ''] = t.match(/^.+?[.!?]+(?= |$)/) ?? [], left = most - first.length - 1
  if (!first || left < 20) return brief(t, most)
  const rest = ending(t.slice(first.length), left)
  return rest.endsWith('...') ? first : `${first} ${rest}`
}
const KEPT = 220
const NO_SUBJECT = /^(it|its|they|them|their|this|that|these|those|he|she|everything)\b/i // from before "sense": nobody knows any more what these words are about
const short = (t: string) => (grows('sense') ? kept(t) : ending(t))
const stop = (t: string) => t.replace(/[\s.]+$/, '')

const PARTS: [RegExp, number][] = [[/dawn|sunrise/, 6], [/morning/, 7], [/afternoon/, 15], [/noon|midday/, 12], [/evening|sunset|dusk/, 18], [/night/, 21]]
const TIMES = 'morning|dawn|sunrise|midday|noon|afternoon|evening|sunset|dusk|night'
const EACH_PARTS: [RegExp, Each][] = [[/dawn|sunrise|morning/, 'morning'], [/afternoon/, 'afternoon'], [/noon|midday/, 'midday'], [/evening|sunset|dusk/, 'evening'], [/night/, 'night']]
const SMALL: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3 }
const LEN = YEAR / SEASONS.length, EARLY = LEN / 2 // days: "before winter" comes so long before it
/** The season that his words name. "spring" alone can be water, so a word for a time must stand before it. The first snow comes with the winter. */
function seasonIn(when: string): { before: boolean; now: boolean; of: number } | undefined {
  const m = /\b(before|until|till|in|during|when|once|after|next|this|as soon as|(?:start|beginning|first \w+) of) (?:(?:it|is|the|a|next|first|early) )*(spring|summer|autumn|fall|winter|snow|frost)\b(?! asleep)( (?:(?:is|has) (?:over|gone|passed|melted|ended)|ends|melts|goes)\b)?/.exec(when.toLowerCase())
  if (!m) return undefined
  const over = m[1] === 'after' || !!m[3], name = m[2] === 'fall' ? 'autumn' : /snow|frost/.test(m[2]!) ? 'winter' : m[2]!
  return { before: /^(before|until|till)$/.test(m[1]!) && !m[3], now: /^(?:in|during|this|when (?:it )?is) (?!.*\bnext\b)/.test(m[0]), of: (SEASONS.indexOf(name as 'winter') + (over ? 1 : 0)) % SEASONS.length }
}
/** The time that his words name, or null when they name something else, such as a person. */
export function timeOf(when: string, now: number, born: number, away = 0): number | null {
  const season = seasonIn(when)
  if (season) {
    const to = (((season.of * LEN - yearDay(now, { born, away })) % YEAR) + YEAR) % YEAR // days until it begins
    if (season.now && to > YEAR - LEN) return null // it is that season already
    const start = now + to * DAY
    return season.before ? Math.max(start - EARLY * DAY, (now + start) / 2) : start + 7 * HOUR
  }
  const w = when.toLowerCase(), later = w.match(/\bin (\d{1,3}|an?|one|two|three) (minute|hour|day)s?\b/)
  if (later) return now + (SMALL[later[1]!] ?? Number(later[1])) * { minute: HOUR / 60, hour: HOUR, day: DAY }[later[2] as 'minute' | 'hour' | 'day']
  const clock = w.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/), part = PARTS.find(([r]) => r.test(w)), day = w.match(/\bday (\d{1,5})\b/)
  const days = day ? Number(day[1]) - dayNumber(born, now) : /tomorrow|next day/.test(w) ? (/after tomorrow/.test(w) ? 2 : 1) : 0
  if (!clock && !part && !days && !day) return null
  const hour = clock ? Number(clock[1]) + Number(clock[2]) / 60 : part ? part[1] : 7
  const at = now + (hour - hourOf(now)) * HOUR + days * DAY
  return at <= now && !days && !day ? at + DAY : at
}

/** The time that his words name for each day, or undefined. Only asked with "needs". */
export function eachOf(when: string): Each | undefined {
  const w = when.toLowerCase().replace(/\s+/g, ' ').trim(), part = (t: string) => EACH_PARTS.find(([r]) => r.test(t))?.[1]
  if (/\bnot (each|every)\b/.test(w)) return undefined
  const named = new RegExp(`\\b(?:each|every)(?: (?:and every|single|new|early|late))* (${TIMES})\\b`).exec(w)?.[1] ?? /^(?:in the |at |on )?(mornings|afternoons|evenings|nights)$/.exec(w)?.[1]
  if (named) return part(named)
  if (!/\b(each|every)(?: (?:and every|single|new))* day\b|\bdaily\b/.test(w)) return undefined // "each time", "every other day", "when each root is dry"
  const clock = /\b([01]?\d|2[0-3])[:.][0-5]\d\b/.exec(w), hour = Number(clock?.[1])
  if (clock) return hour < 5 || hour >= 21 ? 'night' : hour < 12 ? 'morning' : hour < 14 ? 'midday' : hour < 17 ? 'afternoon' : 'evening'
  if (/\b(when|as soon as|after|once) (i|you) (wake|woke|get up)/.test(w)) return 'morning'
  if (/\bbefore (i|you|going to|my) (\w+ )?(sleep|bed|lie)/.test(w)) return 'evening'
  return part(w) ?? (/\b(when|whenever|if|unless|until|before|after|while|once|as soon as)\b/.test(w) ? undefined : 'day') // what waits for something else has no hour
}
/** The last time at or before now at which it comes in the day. */
const lastOf = (each: Each, now: number) => now - ((hourOf(now) - EACH_AT[each] + 24) % 24) * HOUR
/** When it comes next, always later than now. days: 3 for one that he misses again and again. */
export const nextOf = (each: Each, now: number, days = 1): number => lastOf(each, now) + days * DAY
/** Is this plan or wish about the need? Then it stays before him when it hurts. The words of BODY. */
export const aboutNeed = (text: string, key: NeedKey): boolean => [...BODY, ...MORE].some(([k, words]) => k === key && words.test(text))
/** Is it food that he wants with it? What stands after "so" or ", to" is only what it is good for: a house "so the rain stays off me and my food" is no food. */
const wantsFood = (text: string): boolean => aboutNeed(text.replace(/^to /i, '').split(/,?\s+so\b|,\s*to\b|\bbecause\b/i)[0]!, 'food')

/** Is it about somebody who is near him? An animal brings it back. */
export const aboutCompany = (text: string): boolean => /\b(company|friends?|animals?|hedgehog|fox|cat|dog|pets?|tame|someone|somebody|stays? near)\b/i.test(text)

/** Why a step cannot be done now: "It is spring, and no nuts hang on the trees yet." It is no part of the saved plan, because it follows from the season. */
const WAITS = new WeakMap<PlanStep, string>()
/** Looks at each step that is not over. why: what makes this step wait, or nothing. "Carry them home" waits with the step before it. */
export function markWaits(w: Wish | undefined, why: (text: string) => string | undefined): void { let before: string | undefined; for (const s of w?.plan ?? []) { if (s.done || s.gone) { WAITS.delete(s); continue } const t = why(s.text) ?? (before && /\b(?:them|it|these|those)\b/i.test(s.text) ? before : undefined); before = t; if (t) WAITS.set(s, t); else WAITS.delete(s) } }
/** Only with "turns". HOURS: the part of the day that this step names, when that is not now: "Sit near it in the evening", in the morning. It follows from his clock, so it is no part of the saved plan. */
const HOURS = new WeakMap<PlanStep, Each>()
const AT_HOUR = /\b(?:(?:in|during|each|every|this|at)(?: the)?|when (?:the|it is|it's))(?: (?:early|late))? (morning|dawn|sunrise|midday|noon|afternoon|evening|sunset|dusk|night)\b/gi
/** The parts of the day in which this step is meant, or none. In doubt none: "until this evening", "sticks for a fire in the evening", "so it dries in the night" and "keep it dry at night" are work for any hour. */
const hoursOf = (text: string): Each[] => /^keep\b/i.test(text) ? [] : [...text.split(/,?\s+(?:so|because|that|which|where|if|before|until|till)\b/i)[0]!.matchAll(AT_HOUR)].filter(m => !/\b(?:by|after|not|for(?: \S+){1,3})\s+$/i.test(text.slice(0, m.index))).flatMap(m => EACH_PARTS.find(([r]) => r.test(m[1]!.toLowerCase()))?.[1] ?? [])
/** The other part of the day that this step is for, or nothing when it can be done now. */
export const hourOfStep = (s: PlanStep): Each | undefined => HOURS.get(s)
/** Looks at each step that is not over. "Let it come closer" waits with the step before it, as in markWaits(). */
export function markHours(w: Wish | undefined, now: number): void {
  const part = partIn(now); let before: Each | undefined
  for (const s of w?.plan ?? []) {
    HOURS.delete(s)
    if (s.done || s.gone || !grows('turns')) continue
    const all = hoursOf(s.text), other: Each | undefined = all.length ? (all.includes(part as Each) ? undefined : all[0]) : /\b(?:them|it|these|those)\b/i.test(s.text) ? before : undefined
    before = other; if (other) HOURS.set(s, other)
  }
}
/** Only with "sense". ENDS: what the step waits for or makes is there now: "You are not ill now." It does not hide the next step any more, and only he calls it done. LACKS: what the unfinished thing of this step still needs. Both follow from the world, so they are no part of the saved plan. */
const ENDS = new WeakMap<PlanStep, string>(), LACKS = new WeakMap<PlanStep, string>()
const ILL = '(?:fever|illness|sickness)', WELL = new RegExp(`\\b(?:until|till)\\b[^.;]*?(?:\\b${ILL}\\b[^.;,]*\\b(?:gone|goes|over|passed|passes|left|leaves|ends?|ended)\\b|\\bI(?: am|'m| feel| get) (?:\\w+ )?well\\b|\\bnot (?:ill|sick)\\b)|^(?:get|be|become) well\\b|^let the ${ILL} (?:pass|go)\\b`, 'i')
/** Only with "home": what this wish wants to finish is whole now. He hears it with his whole plan, and only he says that the wish is over. */
const WHOLE = new WeakMap<Wish, string>()
const MAKES = /^(?:(finish|complete|go on with|work on)|build|make|weave|put up|set up)\s+(?:up\s+)?(?:(?:the|my|this|that|an?)\s+)?(.+)$/i
/** Something more is in the step than this one thing. Then nobody but him knows when it is over. */
const MORE_IN = /\bthen\b|\bafter that\b|(?:\band|,)\s+(?:also\s+)?(?:add|begin|bring|build|carry|catch|cook|cover|cut|dig|dry|eat|fetch|fill|find|finish|gather|get|go|hang|lay|look|make|mend|move|pick|plant|put|repair|see|set|sleep|start|store|take|test|tie|try|use|walk|watch|weave)\b/i
const OTHER = /\b(?:another|second|third|two|three|new|more|other|next|extra|again|bigger|larger|longer|wider|higher|better|thicker|stronger|garden|flower|seed)\b/i
const FOR_ANOTHER = /\bfor (?!me\b|myself\b|sleeping\b|drying\b|the (?:night|winter)\b|my (?:herbs|fish|food)\b)/i
const bareName = (t: string) => t.toLowerCase().replace(/^(?:the|my|your|an?) /, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** The things of his that this step finishes or makes, each with its parts. More than one: nobody knows which one he means. */
function meantIn(text: string, s: State): { finish: boolean; name: string; parts: Built[]; part?: true }[] {
  const m = MAKES.exec(text.trim()), rest = m?.[2]
  if (!rest || MORE_IN.test(rest) || FOR_ANOTHER.test(rest)) return []
  const part = m[1] && grows('home') ? s.built.filter(b => b.site && b.what !== 'frame' && b.what !== 'cover' && bareName(called(b)) === bareName(rest.split(/[,;]/)[0]!).replace(/^(?:(?:half|not|yet|begun|unfinished|done|finished) )+/, '')) : [] // "finish the half-done post": one part of a house
  if (part.length === 1 || (part.length && grows('turns') && part.every(b => b.left <= 0))) return [{ finish: true, name: `The ${called(part[0]!)}`, parts: part, part: true }] // more than one, and none is half done: whichever he meant, it is whole
  const things = [
    ...homesOf(s.built).filter(h => !isStray(h, s.built)).map(h => ({ name: `Your ${h.kind}`, parts: h.parts, full: h.kind as string, also: h.kind === 'house' ? ['hut'] : [] })),
    ...s.built.filter(b => !b.site && !b.held && b.what !== 'mailbox').map(b => { const full = bareName(called(b)), [head = full, of] = full.split(/ (?=of |with |for )/); return { name: /^\p{Lu}/u.test(called(b)) ? called(b) : `The ${called(b).replace(/^(?:the|my|your|an?) /i, '')}`, parts: [b], full, also: [...(of ? [head] : []), ...(b.what === 'own' ? [] : [bareName(b.what), bareName(b.what).split(' of ')[0]!]), head.split(' ').at(-1)!] } }),
  ]
  /** At most two words stand before the name: "the long drying rack". And "a bed of ferns" is not his bed of long grass. */
  const says = (name: string, whole: boolean) => { const n = new RegExp(`^((?:[\\p{L}-]+\\s+){0,2}?)${name}\\b(.*)$`, 'iu').exec(rest); return !!n && !OTHER.test(n[1]!) && !/\bof\b/i.test(n[1]!) && !OTHER.test(n[2]!) && (whole || !/^ of\b/.test(n[2]!)) }
  const full = things.filter(t => says(t.full, true)), all = full.length ? full : things.filter(t => t.also.some(a => says(a, false)))
  return all.map(({ name, parts }) => ({ finish: !!m[1], name, parts }))
}
/** Only with "home" and "turns": "raise posts at the other corners", and a post stands at each corner. "Bind beams across the posts", and they lie there. More than one house: nobody knows which one he means. */
const CARRIES: [RegExp, (h: Built[]) => boolean, string][] = [
  [/^(?:raise|set|set up|put up|stand|build|dig in) (?:(?:the|other|more|three|two|last|whole|strong) )*posts\b.*\bcorners?\b/i, h => h.filter(b => b.what === 'post' && b.left <= 0).length >= 4, 'A post stands at each corner.'],
  [/^(?:bind|tie|lay|put|set|build) (?:(?:the|strong|long) )*(?:beams\b|(?:logs?|poles?)(?: (?:or|and) (?:logs?|poles?))? across\b).*\bposts\b/i, h => h.some(b => b.what === 'beams' && b.left <= 0), 'The beams lie on the posts.'],
]
/** Behind the thing in such a step nothing more can stand than why he wants it. "In the oven", "with a lid", "that burns all night" and "to the posts" ask for more than the thing. */
const WHY = String.raw`(?:,? so (?:that )?(?:I|we|my|the (?!fire|flame|spark)|a |no )\b[^,;.]*)?\.?$`
/** "Find a stone, so I have four": the end says how many he wants, so one of them is not enough. */
const SO_MANY = /\bso\b.*\b(?:[2-9]|1\d|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|many|enough)\b/i
/** A step whose end is that a fire burns: "Make a fire", "Find a stone to strike, so the sparks will come". */
const LIGHTS = new RegExp(`^(?:make|light|start|build|kindle) (?:up )?(?:(?:the|my|an?|new) )*fire${WHY}|^(?:find|look for|get) (?:an?|another|one more|a second) (?:\\w+ ){0,2}stone(?: to strike)?,? so (?:that )?(?:the|an?) (?:fire|sparks?) (?:can |could |will )?(?:comes?|catch(?:es)?|starts?)\\.?$`, 'i')
const FINDS = new RegExp(`^(?:find|look for|search for|gather|get) (one more|another|an?|one|a second|a third) ([^,;.]+?)${WHY}`, 'i'), MAKES_ONE = new RegExp(`^(?:make|weave|twist|carve|tie|build) (?:me )?(?:an?|one|another) ([^,;.]+?)${WHY}`, 'i')
/** For another hour, or not for one time only. */
const EACH_TIME = /\b(?:each|every|always|whenever|when|again|tonight|tomorrow|until|till|before|after|not)\b/i
/** What he did after he wrote this step, and what is there now, when that is its end. Only when the whole step is about this one thing: what stands here must be true, and in doubt nothing does. */
function cameOf(step: PlanStep, s: State): string | undefined {
  const { text, at } = step, since = at === undefined ? [] : s.events.filter(e => e.at - (s.away ?? 0) > at).map(e => e.text) // an older step has no time, and then nobody knows what came after it
  if (MORE_IN.test(text) || EACH_TIME.test(text) || SO_MANY.test(text)) return
  if (LIGHTS.test(text)) { if (since.includes('Made a fire')) return 'You have made a fire since you wrote this.' }
  const [, many = '', what = ''] = FINDS.exec(text) ?? [], kind = what && sameThing(what, what) ? stuffIn(what) : undefined
  if (kind && sameThing(what, stuff(kind).one)) {
    // "Gathered 1 stone" can be his own one from his own heap. So it counts what he has, in his paws and in all his heaps.
    const has = s.carry[kind]?.n ?? 0, all = s.heaps.reduce((n, h) => n + (h.has[kind]?.n ?? 0), has), more = /more|another/i.test(many)
    if (at !== undefined && all > (step.had ??= all)) return `You have more ${plainOf(kind)} now than when you wrote this.`
    // With three, one of them is one more, but only for an older step: for another one it is known how many he had.
    return has >= (more ? (at === undefined ? 3 : Infinity) : /third/i.test(many) ? 3 : /second/i.test(many) ? 2 : 1) ? `You have ${amount(kind, has)} with you.` : undefined
  }
  const thing = MAKES_ONE.exec(text)?.[1]
  if (thing && since.some(t => { const m = /^(?:Made|Built) (?:a thing: )?(.+)$/.exec(t); return !!m && sameThing(m[1]!, thing) })) return `You have made ${/^[aeiou]/i.test(thing) ? 'an' : 'a'} ${thing} since you wrote this.`
}
/** Looks at each step that he has not called over, see ENDS and LACKS. Only a few kinds: to get well, a thing of his with its name, what carries his house, and what he made or found after he wrote the step, see cameOf(). In doubt a step stays as it is. said: does this stand before him already, or a line about one of these parts? Then it is not said once more beside the step. */
export function markEnds(w: Wish | undefined, s: State, now: number, said: (text: string, parts: readonly Built[]) => boolean = () => false): void {
  if (w && grows('home')) { const all = meantIn(w.text.replace(/^to /i, ''), s).filter(t => t.finish); if (all.length && all.every(t => /^Your shelter/.test(t.name) && !begun({ ...s, built: t.parts }, now).length && t.parts.every(p => p.left <= 0 && p.wear <= 0.2))) WHOLE.set(w, 'Your shelter is whole.'); else WHOLE.delete(w) }
  for (const step of w?.plan ?? []) {
    ENDS.delete(step); LACKS.delete(step)
    if (step.done || step.gone || !grows('sense')) continue
    const well = WELL.exec(step.text)
    if (well) { if (!s.body.sick && !MORE_IN.test(step.text.slice(well.index + well[0].length).replace(/\band (?:eat|drink|sleep|rest) only\b/i, ''))) ENDS.set(step, s.events.findLast(e => /^(?:Became ill|Was well again)/.test(e.text))?.text === 'Was well again' ? 'The fever is gone.' : 'You are not ill now.'); continue }
    const carries = grows('home') && grows('turns') && !MORE_IN.test(step.text) ? CARRIES.find(([r]) => r.test(step.text)) : undefined, houses = carries ? homesOf(s.built).filter(h => h.kind === 'house') : []
    if (carries && houses.length === 1 && carries[1](houses[0]!.parts)) { ENDS.set(step, carries[2]); continue }
    const came = grows('turns') ? step.came ?? cameOf(step, s) : undefined
    if (came && / since you wrote this\.$/.test(came)) step.came = came // what happened is not kept for long, and this stays true
    if (came) { ENDS.set(step, came); continue }
    const all = meantIn(step.text, s), of = all.map(t => (t.part ? undefined : begun({ ...s, built: t.parts }, now)[0]))
    if (!all.length || all.some(t => t.part && t.parts[0]!.left > 0)) continue
    // To build one is about a new one: only what he began after he wanted it can be that one.
    if (all.every((t, i) => !of[i] && t.parts.every(p => p.left <= 0 && p.wear <= 0.2) && (t.finish || Math.min(...t.parts.map(p => p.at)) >= w!.at))) ENDS.set(step, `${all[0]!.name} is whole.`)
    else { const open = of.filter(t => t !== undefined); if (open.length === 1 && !said(open[0]!, all[of.indexOf(open[0])]!.parts)) LACKS.set(step, open[0]!) }
  }
}
/** The step that he can go on with: the first that is not over, does not wait, is not for another part of the day and has not reached its end. When there is none, the first that is only for another part of the day, and then the first of the others. */
export const openStep = (w?: Wish): PlanStep | undefined => { const open = w?.plan?.filter(s => !s.done && !s.gone) ?? [], left = open.filter(s => !ENDS.has(s)); return left.find(s => !WAITS.has(s) && !HOURS.has(s)) ?? left.find(s => !WAITS.has(s)) ?? left[0] ?? open[0] }
/** The fact that stands beside a step, with a space before it, or nothing. */
const beside = (s: PlanStep) => { const t = ENDS.get(s) ?? LACKS.get(s); return t ? ` ${t}` : '' }
/** "The next step is for the evening: sit near it." The step stays in his words. */
const forHour = (s: PlanStep) => { const each = HOURS.get(s); return each && `The next step is for the ${each === 'midday' ? 'middle of the day' : each}: ${stop(s.text)}.` }
/** Only with "turns": the end that a step got from the world and not from him, see Wishes.sees(). */
const SEEN = /^The .+ is whole\.$/, seen = (s: PlanStep) => !!s.done && SEEN.test(s.why ?? '')
/** The half-done thing that he wanted to finish. While something of its kind was half done he wrote these words, so nobody can take them for a new one that he has not begun. */
const HALF = /^(?:finish|complete|go on with|work on)\s+(?:up\s+)?(?:(?:the|my|this|that)\s+)?(?:half|unfinished|begun)\b/i
/** What comes next in his plan, as he hears it. none: what he hears when no step is left. */
export function sayNext(w: Wish, none: string): string {
  const next = openStep(w), waits = next && WAITS.get(next), before = next ? w.plan!.slice(0, w.plan!.indexOf(next)).filter(s => !s.done && !s.gone) : [], fact = next ? beside(next) : ''
  return !next ? (w.plan?.some(seen) && none.startsWith('You called') ? 'Each step of it is over.' : none) : waits ? `What is left of your plan waits. ${waits}` : forHour(next) ?? `The first step that ${!before.length ? 'is not done' : before.some(s => ENDS.has(s)) ? 'is still open' : 'does not wait'}: ${fact ? `${stop(next.text)}.${fact}` : next.text}`
}

/** What he does for this wish now: the wish and the open step of its plan. "Find roots to eat" is about his hunger, also in a plan for a house. */
export const nowOf = (w: Wish): string => [w.text, openStep(w)?.text].filter(Boolean).join('. ')
/** Its "each ...", when that counts. */
const eachIn = (w: Wish) => (grows('needs') ? w.each : undefined)
/** Is it the moment of one with "each ..."? due is the first day on which it may come. After a time in which nobody was there it comes at the next right hour, once. */
const comes = (w: Wish, each: Each, now: number) => { const at = lastOf(each, now); return at >= (w.due ?? 0) - 1000 && now - at < EACH_LASTS[each] * HOUR }
/** So many days in a row he did nothing for it. */
const daysMissed = (missed = 0) => Math.min(missed, SELDOMER) + 3 * Math.max(0, missed - SELDOMER)
const PASSED: Record<Exclude<Each, 'day'>, [is: string, over: string]> = { morning: ['It is morning.', 'The morning is over.'], midday: ['It is the middle of the day.', 'The middle of the day is over.'], afternoon: ['It is afternoon.', 'The afternoon is over.'], evening: ['It is evening.', 'The evening is over.'], night: ['It is night.', 'The night comes.'] }
/** The part of his day in the words of Each. */
const partIn = (now: number) => partOfDay(now).replace('late morning', 'morning')
/** The only part of the day in which this one stands in front, or none. Food is for the whole day: it keeps its turn like the others, or he would think of it each morning or too seldom. */
const partFor = (w: Wish) => { const each = eachIn(w); return each === 'day' || wantsFood(w.text) ? undefined : each }
/** "It is morning." It can also come later in the day, and then that is said. */
const opens = (each: Each, now: number) => { const p = partIn(now); return each === 'day' ? '' : `${PASSED[each][p === each ? 0 : 1]} ` }
const meant = (w: Wish) => `You meant this for each ${w.each === 'midday' ? 'day around midday' : w.each}: ${w.text.replace(/\s+/g, ' ').replace(/[\s.!?]+$/, '')}.`
/** He wants one more thing for each day, and there are MOST_EACH already. */
export const NO_ROOM_EACH = 'You carry four things already that you want to do each day. There is no room for one more.'

const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

// A visitor can be called "When" or "Comes". These words in his wish are no names.
const NO_NAME = new Set('a and as at back by come comes for from he her him i if in into is it me my near next of on or our says she somebody someone speak speaks stands talks that the them there they this time to us visits voice want wants we when who with you your'.split(' '))

/** What he wants. Only he writes here. */
export class Wishes {
  #file: string
  #old: Shelf<Wish>
  #f: { next: number; wishes: Wish[] }
  #vain = new Map<string, number>() // what he tried in vain for the one in front since it stands there, and how often. Not saved: after a new start it counts from the beginning
  #spoke = new Map<number, number>() // when the person of this wish last spoke

  constructor(dir: string) { this.#old = new Shelf(dir, 'wishes', w => w.id); this.#file = join(dir, 'wishes.json'); this.#f = load(this.#file, { next: 1, wishes: [] }) }
  #save() { save(this.#file, this.#f) }

  /** Also those that ended long ago. */
  get all(): readonly Wish[] { return this.#old.with(this.#f.wishes) }
  get open(): readonly Wish[] { return this.#f.wishes.filter(w => w.is === 'open') }
  find(id: number) { return this.open.find(w => w.id === id) }

  /** The open wish with these words. */
  same(text: string) { return this.open.find(w => plain(w.text) === plain(cut(text, LONG))) }

  /** A new wish, or undefined when there are too many open ones. The same words again are the same wish, with the new time when he names one. */
  add(text: string, when: string, now: number, born: number, away = 0): Wish | undefined {
    const had = this.same(text)
    if (had) { this.change(had, undefined, when || undefined, now, born, away); return had }
    if (this.full(when)) return undefined
    const each = grows('needs') ? eachOf(when) : undefined
    const w: Wish = { id: this.#f.next++, at: now, text: cut(text, LONG), when: cut(when, 80), due: each ? nextOf(each, now) : timeOf(when, now, born, away), is: 'open', ended: null, met: now, ...(each && { each }) }
    const old = this.#f.wishes.find(o => this.stuck(o) && (o.is === 'open' || now - o.ended! < 3 * DAY) && sameWish(o, text))
    if (old) w.still = { ...old.still! } // the same in other words stands as still as before
    this.#f.wishes = [...this.#f.wishes, w]
    this.#save()
    return w
  }
  /** Is there no room for a new one with these words for its time? Those with "each ..." have their own room. */
  full(when = ''): boolean {
    const each = this.open.filter(eachIn).length
    return grows('needs') && eachOf(when) ? each >= MOST_EACH : this.open.length - each >= MOST_OPEN
  }
  /** The one that he works on now, when it has a plan. */
  get working(): Wish | undefined { return this.open.find(w => w.works && w.plan?.length) }
  /** The one that stands in front. With "turns" it can be one without a plan. */
  get front(): Wish | undefined { return this.open.find(w => w.works) }
  /** He works on this one now, and on no other. lived: only then its time in front begins, and only when it was not there already. */
  #works(w: Wish, lived?: number) {
    if (this.stuck(w)) return
    const was = this.front
    for (const o of this.#f.wishes) if (o !== w) delete o.works
    w.works = true; delete w.behind
    if (!grows('turns')) return
    if (was !== w) this.#vain.clear()
    if (was !== w) { if (was && lived !== undefined) was.stood = lived; w.front = lived }
    if (was !== w || !partFor(w)) delete w.holds // a new plan for the one of this evening takes nothing from the wish whose place it holds
  }
  /**
   * Only with "turns": his wishes take turns. After about one of his days in front, or when nothing of it can be done, or the same try for it came to nothing again and again, the open wish that waited longest takes the place. Nothing ends and nothing is lost.
   * hungry: then the food comes in front at once, and when he has eaten the one before it comes back for the rest of its day. true: another one stands in front now.
   * One for a part of the day, such as each evening, comes in front when this part begins, and when it is over the one before it comes back in the same way. At other hours it leads only when he chose it himself, or when no other one can. now: the time on his clock, for lived stands still when nobody is there for him.
   */
  takeTurns(lived: number, hungry: boolean, now = lived): boolean {
    if (!grows('turns')) return false
    const f = this.front, food = (w: Wish) => wantsFood(w.text), stood = (w: Wish) => Math.min(lived, w.stood ?? w.at)
    if (f && !((f.front ?? Infinity) <= lived)) { f.front = lived; this.#save() } // the first time, or the clock went back
    const put = (w: Wish, since = lived, holds?: number) => { this.#works(w, lived); w.front = since; if (holds !== undefined) w.holds = holds; this.#save(); return true }
    if (hungry) {
      const eat = f && (food(f) || wantsFood(openStep(f)?.text ?? '')) ? undefined : this.open.filter(w => food(w) && !this.stuck(w)).sort((a, b) => Number(!!openStep(b)) - Number(!!openStep(a)) || stood(b) - stood(a))[0]
      return !!eat && put(eat, lived, f?.id)
    }
    // One that he only does each morning has its hour. It leads when it has a plan.
    for (const w of this.open) markHours(w, now)
    // can: a step of it is for now. In the night no step counts as one for another hour, for then he sleeps and nothing should change.
    const could = (w: Wish, free = (_: PlanStep) => true) => !this.stuck(w) && (w.plan?.length ? w.plan.some(s => !s.done && !s.gone && !WAITS.has(s) && !ENDS.has(s) && free(s)) : !w.each), can = (w: Wish) => could(w, s => partIn(now) === 'night' || !HOURS.has(s))
    const part = partIn(now), soon = partIn(now + HOUR), partAt = (at: number) => partIn(now - (lived - at)), justNow = (at?: number) => at !== undefined && lived - at < DAY / 2 && partAt(at) === part // in this same evening
    /** Its part of the day is over. What he chose himself at another hour has its turn like any wish. */
    const past = (w: Wish, p = part) => !!partFor(w) && partFor(w) !== p && !(w.holds === undefined && this.#his(w) && partAt(w.front ?? lived) !== partFor(w))
    const spent = !f || !could(f) || Math.max(0, ...this.#vain.values()) >= IN_VAIN, off = !spent && !can(f) && lived - f.front! >= HOUR // off: all of it that is left is for another part of the day
    if (!spent && !off && partFor(f) === part) return false
    // What the night gave him waits behind the building that he began. When nothing more can be done for the wish in front, it does not: perhaps it is the tool for that work.
    const waiting = this.open.filter(w => w !== f && could(w)).sort((a, b) => stood(a) - stood(b)), building = this.#place(lived), old = building ? waiting.filter(w => !this.#behind(w, lived)) : waiting, rest = spent && !old.some(can) ? waiting : old, all = rest.filter(can)
    const held = (id?: number, from = all): Wish | undefined => { const w = from.find(o => o.id === id); return w && past(w, soon) ? held(w.holds, from.filter(o => o !== w)) : w }
    const back = held((f ?? this.#f.wishes.filter(w => w.is !== 'open').sort((a, b) => b.ended! - a.ended!)[0])?.holds) // the one in front can also have ended
    const over = spent || f.holds !== undefined || past(f), long = !!f && lived - f.front! >= DAY && f !== this.#jobWish()
    // Not for less than an hour, not twice in one evening, and not when he chose another one in this evening.
    const due = part === soon && (over || off || !justNow(f.front)) ? all.find(w => partFor(w) === part && !justNow(w.stood)) : undefined
    if (due && due !== back) return put(due, lived, (back ?? (over || long ? undefined : f))?.id)
    if (back) return put(back, lived - Math.min(DAY, Math.max(0, (back.stood ?? lived) - (back.front ?? lived))), back.holds)
    if (!over && !long && !off) return false
    // After a plan that is over the food is not the first that comes. When there is nothing else, it stands in front every other day, or nothing would be left in his head but this.
    const first = (of: Wish[]) => (over || off ? of.find(w => !food(w)) : undefined) ?? of.find(w => !food(w) || lived - stood(w) >= DAY), others = all.filter(partFor)
    const next = first(all.filter(w => !partFor(w))) ?? (spent || (long && food(f)) ? first(others) : undefined)
    if (next) return put(next)
    if (!over && !long) return false // nothing else is for now, so it stays
    // Only what is for another hour is left. The wish whose place it holds still comes back, and there is always one in front.
    const late = held(f?.holds, rest) ?? (spent ? first(rest.filter(w => !partFor(w))) ?? first(rest) : undefined)
    if (late) return put(late)
    // No open wish has a step that he can do. Then one whose plan is over comes in front, or nothing would be in his head of what he wants. The one that waited longest, each for a day.
    const rests = !f || this.stuck(f) || (long && this.#rests(f)) ? this.open.filter(w => w !== f && this.#rests(w) && (!partFor(w) || partFor(w) === part)).sort((a, b) => stood(a) - stood(b))[0] : undefined
    if (rests) return put(rests)
    if (f && this.stuck(f)) { delete f.works; delete f.holds; f.stood = lived; this.#save(); return false } // then none leads, and what he needs and sees does
    if (f && food(f)) { if (rest.some(partFor)) delete f.holds; else { delete f.works; delete f.holds; f.stood = lived } this.#save() } // he has eaten, and all that is left has another hour: the food stays
    return false
  }
  /** Each step of its plan is over, he still wants it, and it is not about food. */
  #rests(w: Wish): boolean { return !!w.plan?.length && !openStep(w) && !this.stuck(w) && !wantsFood(w.text) }
  #lately = new Map<number, number>() // when he last did something for a wish that waits. Not saved: after a new start it counts from the beginning
  /** Only with "turns": how much work is in the building of this wish that is not whole, see buildingOf() in chosen.ts. undefined: it has none. */
  stands(w: Wish, far: number | undefined, lived: number | undefined): void {
    if (!grows('turns') || lived === undefined || (far === undefined ? !w.stands : w.stands && Math.abs(w.stands.far - far) < 0.01 && w.stands.at <= lived)) return
    if (far === undefined) delete w.stands; else w.stands = { far, at: lived }
    this.#save()
  }
  #behind = (w: Wish, lived: number): boolean => typeof w.behind === 'number' && lived - w.behind < LONGEST
  #job: number | undefined // the wish of the work that he named for this day, see daylist.ts. Not saved here
  /** Only with "evening": the work that he named in the evening is for this wish, or for none. */
  keeps(id: number | undefined): void { this.#job = id }
  #jobWish(): Wish | undefined { const w = this.#job === undefined ? undefined : this.find(this.#job), s = openStep(w); return w && !wantsFood(w.text) && !this.stuck(w) && (w.plan?.length ? !!s && !WAITS.has(s) && !ENDS.has(s) : !w.each) ? w : undefined }
  /** The first time that he looks in the morning: this wish comes in front. moved: another one stood there. false: nothing can be done for it now. */
  leads(lived: number): { moved: boolean } | undefined {
    const w = this.#jobWish()
    if (!w) return
    const moved = w !== this.front
    if (moved) this.#works(w, lived)
    w.moved = lived; this.#save() // it is his own choice, as when he says that he works on it
    return { moved }
  }
  /** What holds its place, so that nothing new of the night comes before it: the work that he named, and else the building that is half done. */
  #place(lived: number): Wish | undefined { return this.#jobWish() ?? this.#building(lived) }
  /** The wish with a building that is half done and that he can go on with. When it stood still for two of his days, also while it had its turn, it holds back nothing any more: then something is missing for it, and a new wish can be the way to that. And in any case after twice that time. */
  #building(lived: number): Wish | undefined {
    return this.open.find(w => {
      const s = openStep(w), { stands } = w
      if (!stands || !s || this.stuck(w) || WAITS.has(s) || ENDS.has(s)) return false
      const still = lived - stands.at, had = w.works ? lived - Math.max(w.front ?? lived, stands.at) >= DAY : (w.stood ?? -Infinity) > stands.at
      return still < STUCK || (!had && still < 2 * STUCK)
    })
  }
  /**
   * Only with "turns": he did something for this wish, and another one stands in front. sure: he named it, to a person or as the work that he goes on with, so it comes in front at once, as when he says that he works on it.
   * One other act can be chance: a pole that lay in his way. So only the second one in SOON after the end of the first, or one that took him an hour or more, counts as his choice, and it takes the place from none that came less than an hour ago or that has its own part of the day now. true: it stands in front now.
   * What is about food stays with takeTurns(): hunger brings it.
   */
  chose(w: Wish, lived: number, sure: boolean, now = lived, began = lived): boolean { // lived: when the act was over. began: when it began
    const f = this.front, before = this.#lately.get(w.id) ?? Infinity
    if (!grows('turns') || w === f || !this.waits(w, now)) return false
    this.#lately.set(w.id, lived)
    if (!sure && (!(lived - began >= LONG_WORK || (lived - before >= 0 && began - before <= SOON)) || (f && (f.holds === w.id || lived - (f.front ?? -Infinity) < HOUR || partFor(f) === partIn(now))))) { w.moved = lived; this.#save(); return false }
    this.#lately.clear(); this.workOn(w, lived)
    return true
  }
  /** Can it come in front by what he does? It has a step for now, it is not in front, and it is not about food. */
  waits(w: Wish, now: number): boolean { markHours(w, now); const s = openStep(w); return w.is === 'open' && !w.works && !this.stuck(w) && !!s && !WAITS.has(s) && !HOURS.has(s) && !ENDS.has(s) && !wantsFood(w.text) }
  /** Only with "turns": a half-done thing that he wanted to finish is whole. The step gets its end now, for when he begins the next post nobody can see any more which one it was about. The fact stands beside it, and nothing says that he called it done. */
  sees(w: Wish): void {
    const over = grows('turns') ? (w.plan ?? []).filter(s => HALF.test(s.text) && SEEN.test(ENDS.get(s) ?? '')) : []
    for (const s of over) { s.done = true; s.why = ENDS.get(s)!; ENDS.delete(s) }
    if (over.length) { delete w.acts; this.#save() }
  }
  /** May the night put this one in front? By day he chooses himself. The night would choose the same one each time, so only one that is not about food, and that never stood there and has no part of the day of its own when another one does. And none while a building of his is half done and he can go on with it. fresh: this night gave it to him, and then it waits behind that work, but no longer than LONGEST. What his body needs never waits. */
  mayLead(w: Wish, lived?: number, fresh = false): boolean {
    if (wantsFood(w.text) || this.stuck(w) || (this.front && (w.stood !== undefined || w.front !== undefined || partFor(w)))) return false
    const building = grows('turns') && lived !== undefined ? this.#place(lived) : undefined
    if (!building || building === w || pressing(w.text) || (w.behind !== undefined && !this.#behind(w, lived!))) return true
    if (fresh && !w.works) { w.behind ??= lived!; this.#save() }
    return false
  }
  /** Did he do something for it since it stands in front, or choose it? Else it is only what he wants. */
  #his(w: Wish) { return !grows('turns') || (!this.stuck(w) && (w.front === undefined || w.id === this.#job || (w.moved ?? -Infinity) >= w.front)) }
  /** A new plan takes the place of the old one. A step with the same words stays done. works: this is what he works on now. */
  plan(w: Wish, steps: readonly PlanStep[], works = true, lived?: number) {
    const had = w.plan ?? [], over = new Map(had.filter(s => !seen(s) && (s.gone || s.why)).map(s => [plain(s.text), s])), was = had.map(s => plain(s.text)).join('|')
    const done = new Set(had.filter(s => s.done && !seen(s)).map(s => plain(s.text))), plan = steps.map(s => ({ ...s, text: cut(s.text.trim(), STEP_LONG) })).filter(s => s.text).slice(0, MOST_STEPS)
    if (plan.length) w.plan = plan.map(s => { const o = over.get(plain(s.text)), at = lived; return { text: s.text, ...(at !== undefined && grows('turns') && { at }), ...(s.done || done.has(plain(s.text)) ? { done: true as const } : o?.gone && { gone: true as const }), ...(o?.why && { why: o.why }) } })
    else { delete w.plan; delete w.works }
    if (works && w.plan) this.#works(w, lived)
    if (lived !== undefined && w.plan?.map(s => plain(s.text)).join('|') !== was) w.moved = lived
    this.#save()
  }
  /** These steps are done, he says. The numbers are the ones that he sees. It gives the steps that were not done before. how: with his drive he can also give a step up, and say why. */
  stepsDone(w: Wish, numbers: readonly number[], how?: { lived: number; gone?: boolean; why?: string }): PlanStep[] {
    const now = (w.plan ?? []).filter((s, i) => !s.done && !(how?.gone && s.gone) && numbers.includes(i + 1))
    for (const s of now) { if (how?.gone) s.gone = true; else { s.done = true; delete s.gone } if (how?.why) s.why = short(how.why) }
    if (how?.why && now.length) w.learned = { at: how.lived, text: short(how.why) }
    if (how && now.length) w.moved = how.lived
    if (now.length) delete w.acts
    if (w.plan && !(grows('turns') && this.front)) this.#works(w, how?.lived) // with "turns" a step that is over chooses nothing
    this.#save()
    return now
  }
  workOn(w: Wish, lived?: number) { this.#works(w, lived); if (lived !== undefined) w.moved = lived; this.#save() }
  /** He did something for it. found: what came of it that he did not know. */
  worked(w: Wish, lived: number, found?: string) {
    w.moved = lived
    if (found) { const t = short(found); w.learned = { at: lived, text: t }; w.found = [...(w.found ?? []).filter(f => f !== t), t].slice(-FOUND) }
    this.#save()
  }
  /** Only with "turns": he did one more thing for it, whatever came of it. */
  acted(w: Wish, lived: number) { w.acts = w.acts ? { ...w.acts, times: w.acts.times + 1 } : { since: lived, times: 1 }; this.#save() }
  /** Only with "turns": he tried this for it, and it came to nothing. When the same comes to nothing again and again, another wish has its turn. */
  vain(w: Wish, tried: string) { if (grows('turns') && w === this.front) this.#vain.set(tried, (this.#vain.get(tried) ?? 0) + 1) }
  /** Only with "turns": he did something for this wish, and it left all as it was. Long work is never one of these: each load that he brings and each hour of digging leaves something behind. */
  asBefore(w: Wish) { if (grows('turns')) { w.still = { ...w.still, times: (w.still?.times ?? 0) + 1 }; this.#save() } }
  /** Something about it is different now, so it counts from the beginning, and it can lead his day again. */
  different(w: Wish) { if (w.still) { delete w.still; this.#save() } }
  /** So much was in vain that it does not lead his day, until something about it is different. He still has it, and he can still do something for it. */
  stuck(w: Wish): boolean { return grows('turns') && (w.still?.times ?? 0) >= STOPS }
  asItWas(w: Wish) { return `You want this: ${stop(clause(w.text))}. ${STILL}` }
  /** The same as a fact, once in a while. came: it has reached him. */
  tellStill(lived: number): { text: string; came: () => void } | undefined {
    const w = grows('turns') ? this.open.find(({ still: s }) => s && s.times - (s.told ?? 0) >= TELLS && !(s.at !== undefined && lived >= s.at && lived - s.at < TELLS_AGAIN)) : undefined
    return w && { text: this.asItWas(w), came: () => { if (w.still) { w.still = { ...w.still, told: w.still.times, at: lived }; this.#save() } } }
  }
  /** Only with "turns", for the night: how it went with this wish. from: since when the day goes, in the time of his life. */
  went(w: Wish, lived: number, from: number): string {
    const long = lived - (w.front ?? lived), over = !!w.plan?.length && !openStep(w)
    return [
      w.works ? (long < 0.75 * DAY ? 'It came first in your mind today.' : `It has come first in your mind ${long < 1.75 * DAY ? 'since yesterday' : long < 7 * DAY ? 'for some days' : 'for many days'}.`) : (w.stood ?? -Infinity) >= from ? 'For a part of this day it came first in your mind.' : !(w.each && !w.plan?.length) && 'It did not come first in your mind today.',
      w.learned && w.learned.at >= from && !NO_SUBJECT.test(w.learned.text) && !NOT_IN_IT.test(w.learned.text) && `This came of it today: ${stop(w.learned.text)}.`,
      over ? (w.plan!.some(s => s.gone) ? 'No step of its plan is open, and you still want it.' : `${w.plan!.some(seen) ? 'Each step of its plan is over' : 'You called each step of its plan done'}, and you still want it.`) : this.stuck(w) ? STILL : w.acts && w.acts.times >= OFTEN && lived - w.acts.since >= STUCK && 'For some days you have done something for it again and again, and no step of it was over.',
    ].filter(Boolean).join(' ')
  }
  /** It worked now, so what he found out when it did not work is over. tried: the begin of these words, or what says that they are about such a try. */
  managed(tried: string | ((found: string) => boolean)) {
    const is = typeof tried === 'string' ? (f: string) => f.startsWith(tried) : tried
    const gone = this.open.filter(w => (w.learned && is(w.learned.text)) || w.found?.some(is))
    for (const w of gone) { if (w.learned && is(w.learned.text)) delete w.learned; if (w.found) w.found = w.found.filter(f => !is(f)) }
    if (gone.length) this.#save()
  }
  /** Has nothing come of its plan for some days? A plan from before this was counted begins to count now. */
  untouched(w: Wish, lived: number): boolean {
    if (w.moved === undefined) { w.moved = lived; this.#save() }
    return lived - (grows('turns') ? Math.max(w.moved, w.front ?? 0) : w.moved) >= UNTOUCHED
  }
  /** The plan in few words, for each thought: what he wants, the step that is open, and the last thing that he learned on the way, as long as that is no older than one of his days. Nothing when no step is open: what is over does not hold him. fire: he has all that a fire begins with, so a later step about a fire comes to his mind too. */
  sayShort(w: Wish, lived: number, fire = false): string | undefined {
    const next = openStep(w), too = fire ? w.plan?.find(s => s !== next && !s.done && !s.gone && !WAITS.has(s) && !ENDS.has(s) && /\bfires?\b/i.test(s.text) && !unwished(s.text).no) : undefined, waits = next && WAITS.get(next), learned = w.learned && lived - w.learned.at <= DAY && !(grows('sense') && (NO_SUBJECT.test(w.learned.text) || NOT_IN_IT.test(w.learned.text))) ? w.learned.text : ''
    const lead = this.#his(w) ? 'You work on this' : `You want this${this.open.length > 1 ? ' too' : ''}`
    if (!next) return !grows('turns') ? undefined : !w.plan?.length ? `${lead}: ${stop(clause(w.text, SHORT))}.` : this.#rests(w) ? `${lead}: ${stop(clause(w.text))}. ${w.plan.some(s => s.gone) ? 'No step of your plan for it is open' : w.plan.some(seen) ? 'Each step of your plan for it is over' : 'You called each step of your plan for it done'}.` : undefined
    return `${lead}: ${stop(grows('turns') ? clause(w.text) : brief(w.text, 70))}. ${waits ? `What is left of your plan waits. ${waits}` : forHour(next) ?? `The step that is open: ${stop(next.text)}.${beside(next)}`}${too ? ` This step of your plan is open too: ${stop(too.text)}.` : ''}${learned ? ` On the way you found out: ${stop(learned)}.` : ''}`
  }
  /** The plan as he reads it. What is done is done because he said so. */
  sayPlan(w: Wish): string {
    const plan = w.plan ?? [], next = openStep(w), found = w.found?.filter(f => !(grows('sense') && (NO_SUBJECT.test(f) || NOT_IN_IT.test(f))) && !plan.some(s => s.why && (f.startsWith(s.why.slice(0, 40)) || s.why.startsWith(f.slice(0, 40))))), over = (s: PlanStep) => (s.done || s.gone ? ` (${s.done ? 'done' : 'given up'}${s.why ? `: ${stop(s.why)}` : ''})` : WAITS.has(s) ? ` (waits: ${stop(WAITS.get(s)!)})` : s !== next && beside(s) ? ` (${stop(beside(s).trim())})` : '')
    return `${this.#his(w) ? 'What you work on now is' : 'You want this too. It is'} wish ${w.id}: ${w.text}${WHOLE.has(w) ? `\n${WHOLE.get(w)}` : ''}\nYour plan for it:\n${plan.map((s, i) => `${i + 1}. ${s.text}${over(s)}`).join('\n')}${found?.length ? `\nWhat you found out on the way: ${found.map(f => `${stop(f)}.`).join(' ')}` : ''}\n${sayNext(w, plan.some(s => s.gone) ? 'No step of it is open.' : 'You called each step of it done.')}${this.stuck(w) ? `\n${STILL}` : ''}`
  }

  /** The old wish that makes room for this one, or undefined. Only for what his body needs now, and never one that is itself about his body or that waits for its hour. */
  gives(text: string, n: Needs): Wish | undefined {
    const needed = BODY.some(([k, words]) => n[k] < (k === 'warm' ? 48 : LOW) && words.test(text))
    return needed ? this.open.filter(w => w.due === null && !eachIn(w) && !BODY.some(([, words]) => words.test(w.text))).sort((a, b) => a.at - b.at)[0] : undefined
  }
  change(w: Wish, text: string | undefined, when: string | undefined, now: number, born: number, away = 0) {
    const twin = text ? this.same(text) : undefined
    if (twin && twin !== w) { // now they are one
      if (twin.plan && !w.plan) { w.plan = twin.plan; if (twin.works) this.#works(w) }
      if (eachIn(twin) && !eachIn(w) && when === undefined) Object.assign(w, { when: twin.when, due: twin.due, each: twin.each, ...(twin.came && { came: twin.came }), ...(twin.missed && { missed: twin.missed }), ...(twin.thing && { thing: twin.thing }) })
      this.end(twin, 'dropped', now)
    }
    if (text) { if (!sameWish(w, text)) delete w.still; w.text = cut(text, LONG) } // other words for another thing are a new beginning
    if (when !== undefined) { this.#at(w, when, now, born, away) }
    w.met = now
    this.#save()
  }
  /** Another time for it. */
  #at(w: Wish, when: string, now: number, born: number, away: number) {
    const each = grows('needs') ? eachOf(when) : undefined
    w.when = cut(when, 80); w.due = each ? nextOf(each, now) : timeOf(when, now, born, away)
    delete w.missed
    if (each !== w.each) delete w.came
    if (each) w.each = each; else delete w.each
  }
  end(w: Wish, is: 'done' | 'dropped', now: number, why?: string) {
    w.is = is; w.ended = now
    if (why) w.why = brief(why)
    delete w.works // the steps stay only for the page behind the scenes
    const over = this.#f.wishes.filter(w => w.is !== 'open')
    if (over.length > ENDED) this.#f.wishes = this.#old.put(over.slice(0, ENDED / 2), this.#f.wishes)
    this.#save()
  }

  say(w: Wish, born: number) { return `${w.id}. ${w.text} (since day ${dayNumber(born, w.at)}${w.when ? `, for: ${w.when}` : ''}${w.plan && !w.works ? ', with a plan that waits' : ''})` }

  /** Does he mean this wish for one of the people who speak? */
  #calls(w: Wish, names: string[]) { const when = plain(w.when); return w.due === null && !!w.when && names.some(n => (n && !NO_NAME.has(plain(n).trim()) && when.includes(plain(n))) || / (someone|somebody|anyone|anybody|voice|visitor) /.test(when)) }
  /** The ones whose moment is now: the hour, a person who begins to speak, or a place. It changes nothing: came() does, when they have reached him. done: did he do this one today already? Then it does not come. */
  now(now: number, names: string[], place: string, life?: Since, done: (w: Wish) => boolean | undefined = () => undefined): Wish[] {
    return this.open.filter(w => {
      const each = eachIn(w)
      if (each) return comes(w, each, now) && !done(w)
      if (w.due !== null) {
        const season = life && now >= w.due && seasonIn(w.when)
        return now >= w.due && (!season || season.before || seasonOf(now, life) === SEASONS[season.of]) // the year waited when nobody was there for him: see Since
      }
      if (!w.when) return false
      if (this.#calls(w, names)) return now - (this.#spoke.get(w.id) ?? -Infinity) > HOUR
      return !!place && plain(w.when).includes(` ${place} `) && now - w.met > 3 * HOUR
    })
  }
  /** One with "each ..." as he hears it: "It is morning. You meant this for each morning: look into the fish trap." */
  sayEach(w: Wish, now: number): string { return w.each ? `${opens(w.each, now)}${meant(w)}` : '' }
  /** One that he has not done for LET_GO days: "You meant to look into the fish trap each morning. You have not done it for many days." It changes nothing: plainAgain() does, when it has reached him. done: did he do it since it last came? */
  letGo(now: number, done: (w: Wish) => boolean | undefined = () => undefined): { wish: Wish; says: string } | undefined {
    const wish = this.open.find(w => eachIn(w) && daysMissed(w.missed) >= LET_GO && !done(w))
    return wish && { wish, says: `${meant(wish)} You have not done it for many days.` }
  }
  /** From now on it is a wish like the others. The caller tells HabitKeeper.meansNot(). */
  plainAgain(w: Wish): void { w.due = null; w.when = ''; delete w.each; delete w.came; delete w.missed; delete w.thing; this.#save() }
  /** The thing of his that one with "each ..." is about, or none. */
  about(w: Wish, thing: string | undefined): void { if (w.thing === thing) return; if (thing) w.thing = thing; else delete w.thing; this.#save() }
  /** These have come to him. names: who spoke to him then. kept: did he do it since it last came, see HabitKeeper.kept(). undefined does not count as missed. One with "each ..." gets its next time here. */
  came(found: readonly Wish[], now: number, names: string[] = [], kept: (w: Wish) => boolean | undefined = () => undefined) {
    for (const w of this.open) if (this.#calls(w, names)) this.#spoke.set(w.id, now) // one time in each visit, however much they say
    for (const w of found) {
      w.met = now
      const each = eachIn(w)
      if (each) {
        if (!comes(w, each, now)) continue
        const did = w.came === undefined ? undefined : kept(w) // the first time nobody can have missed it
        if (did) delete w.missed; else if (did === false) w.missed = (w.missed ?? 0) + 1
        w.came = now; w.due = nextOf(each, now, (w.missed ?? 0) >= SELDOMER ? 3 : 1)
        continue
      }
      if (w.due !== null && now >= w.due) { w.due = null; w.when = ''; delete w.each; delete w.came; delete w.missed } // an hour comes once. After that it is a wish like the others
    }
    if (found.length) this.#save()
  }
  /** Only with "turns": not the one in front, for he has it before him already, and none with "each ...". One about company comes when an animal is near. */
  #comes(now: number, animal: boolean, pause: number): Wish | undefined {
    const all = this.open.filter(w => !w.works && (!eachIn(w) || (animal && aboutCompany(w.text)))).sort((a, b) => a.met - b.met), near = animal ? all.find(w => aboutCompany(w.text)) : undefined
    return [near, all.some(w => now - w.met < pause) ? undefined : all[0]].find(w => w && now - w.met >= pause)
  }
  /** The same for a quiet moment, see will.ts. */
  quiet(now: number, animal: boolean): Wish | undefined { return this.#comes(now, animal, 2 * HOUR) }
  /** Now and then one of them comes to him by itself: the one that has been away longest. */
  passing(now: number, animal = false): Wish | undefined {
    if (grows('turns')) return this.#comes(now, animal, AGAIN)
    const all = this.open.filter(w => !eachIn(w)) // one with "each ..." has its own time
    if (all.some(w => now - w.met < AGAIN)) return undefined
    return all.sort((a, b) => a.met - b.met)[0]
  }
}
