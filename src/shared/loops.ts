/**
 * Where he goes round: the same act on the same thing with the same answer, again and again. There the world has no end for his question.
 * Pure functions over the lines of his journal. No word of his comes out of here, and no name: only words of closed lists, a kind, a hash and numbers.
 */
import { WALKERS } from './beasts.ts'
import { dayOf, HOUR } from './clock.ts'
import { ACTIONS, FORM_NAMES, plainOf, STUFF, stuffIn } from './craft.ts'
import { FINDS } from './finds.ts'
import { LANDMARKS } from './landmarks.ts'
import { hash } from './made.ts'
import { LOOKS } from './stories.ts'

/** What sort of answer it was. same words: a look that told the same. nothing came: he did it, and all is as before. */
export type Sort = 'same words' | 'nothing came' | 'out of reach' | 'not there' | 'fell apart' | 'other'
/** One loop. No word of his is in it. of: a key of STUFF, a kind of built thing, a kind of place, find or animal, else 'thing'. says: 8 letters of a hash of the answer. times: how often. days: on how many of his days. hours: his hours from the first to the last. */
export type Loop = { act: string; of: string; says: string; kind: Sort; times: number; days: number; hours: number }
/** One act. day: 1 is the day of the first line. went well: it did what it is for. That is his life and no loop, also when he does it each day. */
export type Act = { at: number; day: number; act: string; of: string; says: string; kind: Sort | 'went well' }

/** So often on one day, or so often in all, is a loop. */
export const ON_A_DAY = 3, IN_ALL = 6
/** So many loops come out at most. */
export const MOST_LOOPS = 50

/** The tools that do something in the land, and where each one says with what. The first word that is in a list counts. */
export const DOES: Record<string, readonly string[]> = {
  walk_to: ['target'], walk_softly_to: ['target'], walk: [], look_at: ['target'], pick_up: ['thing'], put_down: ['on', 'what'], gather: ['what'], bring: ['to'], eat: ['what'], drink: [], wash: [], sleep: [], rest: [], relieve_yourself: [],
  offer_food: ['animal'], try: ['on', 'things', 'where'], go_on: ['thing'], take_apart: ['thing'], wear: ['thing'], water_plants: [], read_letter: [],
}
/** The tools that only say, feel, keep, write, draw or name something. The land gives no answer to them. */
export const INNER: ReadonlySet<string> = new Set(['say', 'talk_to_yourself', 'sing', 'remember', 'keep_thought', 'wish', 'change_wish', 'choose_name', 'name_it', 'give_name', 'feel', 'turn',
  'go_over_thoughts', 'read_diary', 'write_diary', 'write_text', 'read_text', 'draw', 'look_at_drawing', 'leave_text_open', 'hang_drawing', 'write_letter'])
const TRIES: ReadonlySet<string> = new Set([...ACTIONS, 'taste', 'lick', 'nibble', 'bite'])

const ANIMALS = ['hedgehog', ...WALKERS, 'robin', 'blue tit', 'blackbird', 'sparrow', 'duck', 'frog', 'bat', 'swallow', 'butterfly']
const PLACES = [...LANDMARKS, ...Object.keys(LOOKS), 'white slope', 'red slope', 'yellow slope', 'green slope', 'black slope', 'shelter', 'house', 'fire', 'ash', 'ground', 'sky', 'water']
/** What lay in the garden on his first day (THINGS in src/server/world.ts), beside the finds. */
export const FIRST = ['red cap', 'tin spoon', 'smooth stone', 'blue feather', 'glass marble', 'pine cone']
/** How a built thing is called in the land, when that is not its kind. */
const CALLED: Record<string, string> = { 'row of leaning sticks': 'frame', 'cover on the sticks': 'cover', 'beams on the posts': 'beams', campfire: 'fire', home: 'shelter', birds: 'bird', mice: 'mouse', butterflies: 'butterfly' }
type Words = [words: string, of: string][]
const longest = (all: Words): Words => all.sort((a, b) => b[0].length - a[0].length)
const each = (all: readonly string[]): Words => all.flatMap(k => [[k, k], [`${k}s`, k]] as Words)
// Only the fixed stuff: a new kind has a name that he or a visitor gave.
const OF_STUFF = longest(Object.keys(STUFF).filter(k => k[0] !== '~').flatMap(k => [k, `${k}s`, STUFF[k]!.one, STUFF[k]!.many, plainOf(k)].map(w => [w.toLowerCase(), k] as [string, string])))
const OF_REST = longest([...each(PLACES), ...each(ANIMALS), ...each(FORM_NAMES), ...each([...FIRST, ...FINDS.map(f => f.name)]), ...Object.entries(CALLED)])
const PLACE_FIRST: ReadonlySet<string> = new Set(['walk_to', 'walk_softly_to', 'look_at'])
const letters = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()} `

export const HEAP = /^(some|all|most|both|rest|one|lot|pile|heap|bundle|bunch|armful|handful|piece)s?$/
/** What these words are for, out of the closed lists. place: "long grass" is the place, and not the stuff. */
function known(text: string, place: boolean): string | undefined {
  const t = letters(text), find = (all: Words) => all.find(([w]) => t.includes(` ${w} `)), stuff = find(OF_STUFF), rest = find(OF_REST), key = stuff?.[1] ?? stuffIn(text)
  if (rest && rest[0].length > (stuff?.[0].length ?? 0)) return rest[1]
  if (!key || key[0] === '~') return
  // "A mat of long grass" is what he made of it. "Three bunches of long grass" are the grass itself.
  const made = / (\p{L}+) of /u.exec(t)?.[1]
  if (made && !HEAP.test(made) && !` ${STUFF[key]!.one} ${STUFF[key]!.many} `.includes(` ${made} `)) return 'own'
  return place && rest?.[0].length === stuff?.[0].length && rest ? rest[1] : key
}
function ofIn(name: string, input: unknown): string {
  const all = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  for (const f of DOES[name]!) for (const w of [all[f]].flat()) if (typeof w === 'string') {
    const of = known(w, PLACE_FIRST.has(name))
    if (of && (of !== 'ground' || PLACE_FIRST.has(name))) return of // "on the ground" says nothing of the thing
  }
  return 'thing'
}

/** The answer without what is another one each time: his own words, numbers, that it was the same before, which way the next one lies, and what of his was in it. */
const TAILS = / You still hold [^.]*\.|(?<=\.) \d+ [^.]* fell to pieces\.|(?<=\.) \d+ [^.]* lies? [^.]*on the ground beside you now\./g
const bare = (says: string) => says.replace(TAILS, '').replace(/"[^"]*"/g, '""').replace(/\d+/g, '0').replace(/ You have (looked|tried) more than once already today, and it was the same\./g, '').replace(/ The nearest that you have seen (is|are) [^.]*\./g, '').trim()
const ABC = 'abcdefghijklmnopqrstuvwxyz'
/** 8 letters for an answer. The same answer has the same letters in each life. */
export function lettersOf(says: string): string {
  const t = bare(says)
  let n = hash(t) * 2 ** 20 + (hash(`${t}.`) & 0xfffff), out = ''
  for (let i = 0; i < 8; i++) { out += ABC[n % 26]; n = Math.floor(n / 26) }
  return out
}

const AWAY = /^There (is|are) no\b(?! (free, flat|sound))|^You (see no|do not see|find no|have no)\b|You do not see more than before|nothing was left there/
const FAR = /too far away|out of reach|not within reach|cannot see into it|is in the way|does not come to the water/
const BREAKS = /falls? (apart|(?<!flies a little and falls )down|(?<!small pieces fall )off|to pieces|over|through)|fell (apart|to pieces|down)|slides? (down|out|off)|comes? loose|it opens, and all of it lies|leans to one side and falls|only a bundle/
const NOTHING = /nothing (about (it|them) changes|more happens|comes of it|happens|holds it|else about it|can be seen of it|here cuts)|\b(is|are|it was) as (before|it was)|as before|stays? (as|where) (it is|they are)|nothing hard|no sleep comes|no food|does not (burn|come apart|move|go in)|small mark|only gets a dent|dull sound|goes? (away|out) (again|before)|the smoke goes away|comes and goes|lies still|cold again|closes over it|takes? it (up|off|back|out) again|take it back|moves it a little|already at|One paw does not|More does not go|did not take a step|did not find|only dark earth|is at an end|is missing|is not done|None of them has an edge|flies a little|cold and wet|blows it out|dry ground\. No fish|feel in it\. (There (is|are) no|It is loose)|still awake|thick and blunt|know no|wet earth through it|marks of your paws|small pieces fall off/i
const WELL = /^(You (walked|turned|drank|ate|rested|slept|washed|went|hold|put|have|took|began|gave|made|water|read)\b|\d+ .* lies?\b.* (beside you|on) |.*(You have \d|The fire burns|a flame comes up|went into the fire))/

/** What sort of answer this is. good: the journal says that it went. */
export function sortOf(act: string, says: string, good = true): Act['kind'] {
  const t = bare(says)
  if (AWAY.test(t)) return 'not there'
  if (FAR.test(t)) return 'out of reach'
  if (act === 'look_at') return 'same words'
  if (/More does not go|One paw does not|already at/.test(t)) return 'nothing came'
  if (good && WELL.test(t) && !BREAKS.test(t)) return 'went well'
  return BREAKS.test(t) ? 'fell apart' : NOTHING.test(t) ? 'nothing came' : 'other'
}

/** What stands in the log for an act of a row that he never began, see STOPPED and LEFT in src/server/pace.ts. It is no try. */
export const NEVER_BEGAN = /^You did not do it\.(?: Something came between\.)?$|^You fell asleep before you did it\.$/

type Line = { id?: number; at?: number; kind?: string; did?: { name?: string; input?: unknown; result?: string; ok?: boolean }[] }
/** The acts of a journal, each once: a thought is written twice, and the later line of an id counts. A line that a crash cut is left out. */
export function actsOf(lines: Iterable<string>): Act[] {
  const all = new Map<number, Line>()
  for (const l of lines) {
    if (!l) continue
    let s: Line
    try { s = JSON.parse(l) as Line } catch { continue }
    if (s && typeof s.id === 'number' && typeof s.at === 'number') all.set(s.id, s)
  }
  const steps = [...all.values()].sort((a, b) => a.at! - b.at! || a.id! - b.id!), first = steps.length ? dayOf(steps[0]!.at!) : 0
  return steps.flatMap(s => (s.kind === 'thought' && Array.isArray(s.did) ? s.did : []).flatMap((d): Act[] => {
    if (typeof d.name !== 'string' || !Object.hasOwn(DOES, d.name) || typeof d.result !== 'string' || NEVER_BEGAN.test(d.result)) return []
    const word = d.name === 'try' ? (d.input as { action?: unknown } | null)?.action : undefined, act = d.name === 'try' && typeof word === 'string' && TRIES.has(word.toLowerCase().trim()) ? word.toLowerCase().trim() : d.name
    return [{ at: s.at!, day: dayOf(s.at!) - first + 1, act, of: ofIn(d.name, d.input), says: lettersOf(d.result), kind: sortOf(d.name, d.result, d.ok !== false) }]
  }))
}

function rounds(acts: readonly Act[]): Act[][] {
  return [...Map.groupBy(acts.filter(a => a.kind !== 'went well'), a => `${a.act}|${a.of}|${a.says}`).values()].filter(g => g.length >= IN_ALL || Math.max(...[...Map.groupBy(g, a => a.day).values()].map(d => d.length)) >= ON_A_DAY)
}
/** A loop: the same act on the same thing with the same answer, 3 times and more on one day, or 6 times and more in all. The most frequent first. At most 50. */
export function loopsOf(acts: readonly Act[]): Loop[] {
  return rounds(acts).map((g): Loop => ({ act: g[0]!.act, of: g[0]!.of, says: g[0]!.says, kind: g[0]!.kind as Sort, times: g.length, days: new Set(g.map(a => a.day)).size, hours: Math.round((g.at(-1)!.at - g[0]!.at) / HOUR) }))
    .sort((a, b) => b.times - a.times || b.days - a.days || b.hours - a.hours || (`${a.act} ${a.of} ${a.says}` < `${b.act} ${b.of} ${b.says}` ? -1 : 1)).slice(0, MOST_LOOPS)
}
/** One number for a life: the share of its acts that are in a loop, 0 to 1. */
export const share = (acts: readonly Act[]): number => (acts.length ? rounds(acts).reduce((n, g) => n + g.length, 0) / acts.length : 0)
