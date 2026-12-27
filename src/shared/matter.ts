/** Kinds of stuff that the fixed table does not have: what they are like, their words, and the table of one world. */
import { forgetStuff, groupIn, list, nameStuff, STUFF, stuffIn, type Stuff } from './craft.ts'
import { mayReachHim } from './grow.ts'
import { MATERIALS } from './nature.ts'

/** Properties that the fixed table does not have. Each from 0 to 1 where nothing else is said. Closed list: a new one is a change of the code. */
export type More = {
  clear?: number      // light goes through it
  shine?: number      // it throws light back
  dye?: number        // it leaves its colour on other things
  hue?: Hue           // which colour
  brittle?: number    // it breaks and does not bend
  grain?: number      // loose and fine, like sand
  wet?: number        // it runs, like water or oil
  melts?: Heat        // from this heat it runs. Not there: it never does in a fire
  fires?: Heat        // from this heat it changes for ever, like clay
  holdsHeat?: number  // a wall of it keeps a fire hot
  conducts?: number   // what flows through a wire goes through it
  pulls?: number      // it pulls iron
  springy?: number    // it comes back when it was bent
  rings?: number      // it sounds when it is hit
  dissolves?: number  // it goes away in water
  bites?: number      // it eats into other things, like lye
  salt?: number       // it keeps food
  glows?: number      // it gives light by itself
}
export const HUES = ['white', 'grey', 'black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'clear'] as const
export type Hue = (typeof HUES)[number]
/** How hot. 0 cold, 1 warm like the sun on a stone, 2 an open fire, 3 a fire with walls round it, 4 a fire with walls and blown air, 5 the same with charcoal: hotter than any fire of wood, and still not hot enough for sand alone. */
export type Heat = 0 | 1 | 2 | 3 | 4 | 5
export type Prop = Exclude<keyof Stuff, 'one' | 'many'> | keyof More
/** The numbers among them, and the most that each can be. Used by every check. */
export const LIMITS: Record<string, [least: number, most: number]> = {
  kg: [0.0001, 30], food: [0, 40], drink: [0, 40], keeps: [1, 2000], fuel: [0, 10], bend: [0, 2], melts: [0, 5], fires: [0, 5],
  ...Object.fromEntries(['long', 'stiff', 'sticky', 'burns', 'tinder', 'sharp', 'hard', 'tight', 'leafy', 'flat', 'soft', 'heavy', 'risk', 'clear', 'shine', 'dye', 'brittle', 'grain', 'wet', 'holdsHeat', 'conducts', 'pulls', 'springy', 'rings', 'dissolves', 'bites', 'salt', 'glows'].map(p => [p, [0, 1]])),
}

export const SHAPES = ['lump', 'grain', 'rod', 'sheet', 'block', 'vessel', 'thread', 'drop', 'ring', 'plate'] as const
export type ShapeBase = (typeof SHAPES)[number]

/**
 * One kind of stuff that the fixed table does not have. id: "~" and a number in base 36, so no word of his is ever an id.
 * is: what it really is, in plain lower-case English ("glass", "quicklime"). He and the window never get it.
 * depth: 0 for raw nature, else one more than the deepest kind that it was made of. of: the kinds that it was made of, the first time.
 * named: his own name for it. Until then "one" and "many" are words from its properties. before: those words, when it has a name. He can still use them.
 */
export type Kind = Stuff & More & { id: string; is: string; shape: ShapeBase; depth: number; of: string[]; law?: string; at: number; named?: string; before?: [one: string, many: string] }
export type MatterFile = { v: 1; next: number; kinds: Kind[] }

/** What a fixed kind really is, where its key does not say it. */
const IS: Record<string, string> = { 'soft pot': 'wet clay pot', 'dry pot': 'dry clay pot', pot: 'fired clay pot', 'berry colour': 'berry juice', grubs: 'insect larvae', 'old knife': 'iron knife', 'axe head': 'iron axe head' }
/** What the fixed table does not say about its own kinds. It is the only such list: byIs() has it all, and the laws, the judge and the look read a fixed kind like any other. craft.ts does not see it. wet: also a little, like clay or a green plant. */
const ALSO: Record<string, More & { shape?: ShapeBase; soft?: number; tight?: number }> = {
  stick: { hue: 'brown', brittle: 0.3, shape: 'rod' }, pole: { hue: 'brown', shape: 'rod' }, log: { hue: 'brown', shape: 'rod' }, board: { hue: 'brown', shape: 'plate' }, bark: { hue: 'brown', dye: 0.2, shape: 'sheet' },
  leaves: { hue: 'green', shape: 'sheet' }, fern: { hue: 'green', wet: 0.15, dye: 0.2, shape: 'sheet' }, grass: { hue: 'green', shape: 'thread' }, reed: { hue: 'green', shape: 'rod' }, vine: { hue: 'green', wet: 0.15, springy: 0.3, shape: 'thread' },
  stone: { hue: 'grey', holdsHeat: 0.7, brittle: 0.4 }, 'flat stone': { hue: 'grey', holdsHeat: 0.7, brittle: 0.5, shape: 'plate' }, flint: { hue: 'black', shine: 0.3, brittle: 0.8, rings: 0.4, holdsHeat: 0.5 }, 'sharp stone': { hue: 'grey', brittle: 0.7, shape: 'plate' },
  clay: { hue: 'brown', wet: 0.3, fires: 2, holdsHeat: 0.6, dye: 0.2 }, 'soft pot': { hue: 'brown', wet: 0.3, fires: 2, shape: 'vessel' }, 'dry pot': { hue: 'brown', fires: 2, dissolves: 0.3, brittle: 0.8, shape: 'vessel' }, pot: { hue: 'red', tight: 0.9, brittle: 0.7, holdsHeat: 0.6, rings: 0.4, shape: 'vessel' },
  resin: { hue: 'orange', clear: 0.4, shine: 0.5, melts: 1 }, charcoal: { hue: 'black', dye: 0.7, brittle: 0.8 }, 'berry colour': { hue: 'red', dye: 0.8, wet: 0.9, shape: 'drop' }, shavings: { hue: 'yellow', springy: 0.3, shape: 'grain' }, seeds: { grain: 0.4, brittle: 0.5, shape: 'grain' }, nuts: { grain: 0.3, brittle: 0.5 }, beans: { grain: 0.3, brittle: 0.5 },
  'old knife': { hue: 'grey', shine: 0.4, conducts: 0.6, pulls: 0.1, rings: 0.5, springy: 0.3, shape: 'plate' }, 'axe head': { hue: 'grey', shine: 0.2, conducts: 0.6, pulls: 0.1, rings: 0.6, shape: 'block' },
  rope: { hue: 'green', shape: 'thread' }, thread: { soft: 0.6, shape: 'thread' }, cloth: { soft: 0.7, shape: 'sheet' }, basket: { hue: 'brown', shape: 'vessel' }, 'stone axe': { shape: 'rod' }, 'digging stick': { hue: 'brown', shape: 'rod' }, spear: { hue: 'brown', shape: 'rod' },
  'woven blanket': { shape: 'sheet' }, 'cloth blanket': { shape: 'sheet' }, 'woven cloak': { shape: 'sheet' }, 'cloth cloak': { shape: 'sheet' },
}
const raw: ReadonlySet<string> = new Set(MATERIALS)
const FIXED = new Map<string, Kind>(Object.entries(STUFF).filter(([key]) => key[0] !== '~').map(([key, s]) => [key, { shape: 'lump', ...s, ...ALSO[key], id: key, is: IS[key] ?? key, depth: raw.has(key) ? 0 : 1, of: [], at: 0 }]))
const FIXED_IS = new Map([...FIXED.values()].map(k => [k.is, k]))
/** A key of STUFF: a fixed one, or a kind of a world that is open. */
const known = (key: string): Kind => { const k = FIXED.get(key) ?? (STUFF[key] as Kind | undefined); if (!k?.is) throw new Error(`no kind has the key "${key}"`); return k }
/** What a key of STUFF really is. A fixed kind: its key, with the few exceptions in IS. */
export const isOf = (key: string): string => known(key).is
/** 0 for a key of the fixed table that is in MATERIALS, 1 for its made stuff. A new kind has its own. */
export const depthOf = (key: string): number => known(key).depth

// ---- words

/** one: how its noun goes on. of: what he takes of it when it has a name, as in "a lump of glim". Without it he counts it: "two glims". */
const NOUN: Record<ShapeBase, { noun: string; of?: string }> = {
  lump: { noun: 'lump', of: 'lump' }, grain: { noun: 'grain', of: 'handful' }, rod: { noun: 'rod', of: 'piece' }, sheet: { noun: 'sheet', of: 'sheet' }, block: { noun: 'block', of: 'block' },
  vessel: { noun: 'hollow piece' }, thread: { noun: 'strand', of: 'strand' }, drop: { noun: 'drop', of: 'drop' }, ring: { noun: 'ring' }, plate: { noun: 'flat piece', of: 'piece' },
}
type Look = Omit<Stuff, 'one' | 'many'> & More & { shape: ShapeBase }
const numbers = (k: object) => (p: Prop) => Number((k as Record<string, unknown>)[p] ?? 0)
/** What he can see and feel of it without a test, the clearest first. place: where the word stands before the noun. What only a try shows (it melts, it pulls iron) is not here: that would tell him what he has not found out. */
function signs(k: Look): { word: string; place: number }[] {
  const v = numbers(k), clear = v('clear') >= 0.6 || k.hue === 'clear', out: { word: string; place: number }[] = []
  const feel = ([['wet', v('wet')], ['sticky', v('sticky')], ['soft', v('soft') > v('hard') ? v('soft') : 0], ['hard', v('hard') >= v('soft') ? v('hard') : 0]] as [string, number][]).filter(([, n]) => n >= 0.5).sort((a, b) => b[1] - a[1]).map(([word]) => ({ word, place: 3 }))
  if (k.shape === 'grain') feel.unshift({ word: k.grain === undefined || k.grain >= 0.6 ? 'fine' : 'coarse', place: 1 })
  const look = [v('glows') >= 0.3 && { word: 'glowing', place: 4 }, clear && { word: 'clear', place: 6 }, k.hue && k.hue !== 'clear' && { word: k.hue as string, place: 7 }, !clear && v('clear') >= 0.25 && { word: 'cloudy', place: 6 }].filter(o => !!o)
  out.push(...feel.slice(0, 1), ...look.slice(0, 1))
  const size = v('kg') < 0.1 ? 'small' : v('kg') > 1.5 ? 'large' : undefined
  if (!out.length) out.push({ word: size ?? 'plain', place: 0 })
  out.push(...look.slice(1), ...feel.slice(1))
  const more = (word: string, place: number, when: boolean) => { if (when && !out.some(o => o.word === word)) out.push({ word, place }) }
  more('shiny', 5, v('shine') >= 0.5); more('sharp', 4, v('sharp') >= 0.5); more('crumbly', 2, k.shape !== 'grain' && v('grain') >= 0.5); more('long', 1, v('long') >= 0.7)
  more('flat', 1, v('flat') >= 0.7 && k.shape !== 'plate' && k.shape !== 'sheet'); more('bendy', 2, v('bend') >= 0.6 && v('bend') > v('stiff')); more('stiff', 2, v('stiff') >= 0.6 && v('stiff') >= v('bend'))
  more('leafy', 2, v('leafy') >= 0.5); more('heavy', 1, v('heavy') >= 0.7); more(size ?? '', 0, !!size && k.shape !== 'grain')
  return out
}
const LONGEST = 44 // letters in "one"
/** Its words with so many signs. */
function wordsBy(k: Look, all: ReturnType<typeof signs>, n: number): { one: string; many: string } {
  const text = [...all.slice(0, n).sort((a, b) => a.place - b.place).map(o => o.word), NOUN[k.shape].noun].join(' ')
  return k.shape === 'grain' ? { one: `handful of ${text}s`, many: `handfuls of ${text}s` } : { one: text, many: `${text}s` }
}
const firstOf = (k: Look, all: ReturnType<typeof signs>) => Math.min(2, all.length, Number(k.shape === 'grain' || all[0]!.place === 3) + Number(all.some(o => o.word === 'glowing' || o.place >= 6)) || 1)
/** Words for a kind that has no name yet, from its properties only: "hard clear lump", "handful of fine white grains". No digits. Always the same for the same properties. They are no sentence: mayReachHim() is asked about them inside one, "You see a hard clear lump." */
export function wordsOf(k: Look): { one: string; many: string } { const all = signs(k); return wordsBy(k, all, firstOf(k, all)) }
/** What he sees when he looks at it closely. One or two sentences. */
export function lookOf(k: Kind): string {
  const v = numbers(k), clear = v('clear') >= 0.6 || k.hue === 'clear'
  const is = signs(k).filter(o => !['clear', 'cloudy', 'glowing', 'plain', 'fine', 'coarse'].includes(o.word)).slice(0, 4).sort((a, b) => a.place - b.place).map(o => o.word)
  const does = [v('glows') >= 0.3 && 'it gives light by itself', clear ? 'light goes through it' : v('clear') >= 0.25 && 'a little light goes through it', (k.shape === 'grain' || v('grain') >= 0.6) && 'it is loose and runs between your claws', v('dye') >= 0.4 && 'it leaves its colour on your paw',
    v('bites') >= 0.4 && 'it stings on your paw', v('brittle') >= 0.6 && 'small bits break off at the edge', v('springy') >= 0.5 && 'it comes back when you press it', v('shine') >= 0.7 && 'it throws the light back'].filter(o => !!o).slice(0, 2)
  const says = [is.length && `it is ${list(is)}`, does.join(', and ')].filter(o => !!o) as string[]
  return says.length ? says.map(t => `${t[0]!.toUpperCase()}${t.slice(1)}.`).join(' ') : 'There is nothing special to see on it.'
}

// ---- checks

export const MOST_BYTES = 600 // one kind as JSON
const FOR_WORDS = 290, MOST_OF = 6
/** These stay when a kind has more properties than its record holds: without them it would be another thing. */
const STAYS = new Set(['kg', 'food', 'drink', 'keeps', 'risk', 'melts', 'fires'])
/** May this be what a kind is? Plain lower-case words, at most 40 letters. The one rule for the table, the laws and the judge. */
export const isName = (is: string) => /^[a-z][a-z' -]{0,39}$/.test(is)
export const isId = (id: string) => /^~[1-9a-z][0-9a-z]*$/.test(id)
const plainIs = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim()
const goodWords = (one: unknown, many: unknown) => [one, many].every(w => typeof w === 'string' && w.length <= 120 && w === w.trim() && mayReachHim(`You see ${w}.`))
/** Brings a kind inside the limits, or says why it cannot be. Never throws. A kind that is in no table yet has the id "". Properties that nobody knows go, 0 is the same as not there, and of too many the faintest go. */
export function checked(k: Partial<Kind>): Kind | string {
  try {
    const is = typeof k.is === 'string' ? plainIs(k.is) : ''
    if (!isName(is)) return 'it does not say in plain words what it is'
    if (!SHAPES.includes(k.shape!)) return 'its shape is not known'
    if (typeof k.kg !== 'number' || !(k.kg >= LIMITS.kg![0])) return 'it has no weight'
    if (k.hue != null && !HUES.includes(k.hue)) return 'its colour is not known'
    if (k.id !== undefined && k.id !== '' && !(typeof k.id === 'string' && (isId(k.id) || FIXED.has(k.id)))) return 'its id is not one of the table'
    const props: Record<string, number> = {}
    for (const [p, [least, most]] of Object.entries(LIMITS)) {
      const n = (k as Record<string, unknown>)[p]
      if (n == null) continue
      if (typeof n !== 'number' || Number.isNaN(n)) return `"${p}" is not a number`
      const heat = p === 'melts' || p === 'fires', to = Math.min(most, Math.max(least, n))
      // The weight only goes down, so no kilo comes from nothing.
      const at = heat ? Math.round(to) : p === 'kg' ? Math.floor(to * 1e4 + 1e-6) / 1e4 : Math.round(to * 1000) / 1000
      if (at || heat) props[p] = at
    }
    if (!props.food) delete props.keeps
    const depth = Number.isFinite(k.depth) ? Math.max(0, Math.round(k.depth!)) : 0, at = Number.isFinite(k.at) ? k.at! : 0
    const of = Array.isArray(k.of) ? [...new Set(k.of.filter(o => typeof o === 'string' && o.length <= 40))].slice(0, MOST_OF) : []
    const rest = { ...(k.tool === true && { tool: true as const }), ...(k.spun === true && { spun: true as const }), ...(k.cloth === true && { cloth: true as const }), ...(k.hue && { hue: k.hue }), id: k.id ?? '', is, shape: k.shape!, depth, of, ...(typeof k.law === 'string' && k.law && { law: k.law.slice(0, 40) }), at }
    const faint = Object.keys(props).filter(p => !STAYS.has(p)).sort((a, b) => props[b]! / LIMITS[b]![1] - props[a]! / LIMITS[a]![1])
    while (faint.length && JSON.stringify({ ...props, ...rest }).length > MOST_BYTES - FOR_WORDS) delete props[faint.pop()!]
    const it = { ...(props as { kg: number }), ...rest }
    const named = typeof k.named === 'string' && goodWords(k.named, k.named) ? k.named : undefined, before = Array.isArray(k.before) && goodWords(k.before[0], k.before[1]) ? [k.before[0], k.before[1]] as [string, string] : undefined
    return { ...(goodWords(k.one, k.many) ? { one: k.one!, many: k.many! } : wordsOf(it)), ...it, ...(named && { named }), ...(before && { before }) }
  } catch { return 'it cannot be read' }
}

// ---- the table

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], NTH: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }
const count = (n: number): string => (n < 20 ? ONES[n]! : n < 100 ? `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}` : n < 1000 ? `${ONES[Math.floor(n / 100)]} hundred ${count(n % 100)}` : `${count(Math.floor(n / 1000))} thousand ${count(n % 1000)}`).trim()
/** "a second", "an eleventh", "a twenty third". No digit may reach him. */
const nth = (n: number) => { const t = count(n).replace(/\w+$/, w => NTH[w] ?? (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`)); return `${/^e/.test(t) ? 'an' : 'a'} ${t}` }
/** As stuffIn() of craft.ts reads words. */
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()
const without = (many: string) => many.replace(/^\w+ of /, '')
const manyOf = (name: string): string => { const [, head, rest] = /^(.+?)( (?:of|for|from|with|in) .+)$/.exec(name) ?? []; return head ? pluralOf(head) + rest : pluralOf(name) }
const pluralOf = (name: string) => (/s$/.test(name) ? name : /(sh|ch|x|z)$/.test(name) ? `${name}es` : /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`)
type Words = Pick<Kind, 'one' | 'many' | 'named' | 'before'>
/** All words that mean this kind, each once. A name that he counts stays whole: "light" is not "cup of light". */
const allOf = (k: Words) => [...new Set([k.one, k.many, ...(k.one === k.named ? [] : [without(k.many)]), ...(k.named ? [k.named, manyOf(k.named)] : []), ...(k.before ? [...k.before, without(k.before[1])] : [])].map(plain))]
/** Does a word mean something of the fixed table? The door is asked, because only craft.ts knows all its words. */
function isFixed(word: string): boolean {
  nameStuff('~~', { one: word, many: word, kg: 1 })
  try { return !stuffIn(word)?.startsWith('~') } finally { forgetStuff('~~') }
}
/** Small words, and words for a number. As a name they would be found in every sentence. */
const SMALL = /^(the|and|but|for|with|from|into|onto|over|under|this|that|these|those|them|they|its|his|her|you|your|mine|all|some|any|not|out|off|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|here|there|then|now|more|thing|things|something|piece|pieces)$/

export const MOST_KINDS = 5000
/** The whole table of one world. Pure: no disk. */
export class Matter {
  #ids = new Map<string, Kind>()
  #is = new Map<string, string>()     // what it is, to its id
  #words = new Map<string, string>()  // each word that means a kind, to its id
  #nth = new Map<string, number>()    // the next number for words that many kinds share
  #next: number
  #file: MatterFile | undefined
  #open = false
  constructor(f: MatterFile = { v: 1, next: 1, kinds: [] }) {
    if (f.v !== 1 || !Array.isArray(f.kinds)) throw new Error(`matter: the form ${f.v} is not known`)
    for (const k of f.kinds) this.#put(k)
    this.#next = f.kinds.reduce((n, k) => Math.max(n, parseInt(k.id.slice(1), 36) + 1), Math.max(1, f.next))
    if (this.#next === f.next) this.#file = f
  }
  #put(k: Kind) {
    const old = this.#ids.get(k.id)
    if (old) for (const w of allOf(old)) if (this.#words.get(w) === k.id) this.#words.delete(w)
    this.#ids.set(k.id, k); this.#is.set(k.is, k.id)
    for (const w of allOf(k)) if (!this.#words.has(w)) this.#words.set(w, k.id)
    if (this.#open) nameStuff(k.id, k, [...allOf(k), ...(this.#also.get(k.id) ?? [])])
  }
  #also = new Map<string, readonly string[]>()
  /** More words for a kind, that no other kind of this world has. They are not saved: who needs them says them again after a start. */
  also(id: string, words: readonly string[]) {
    const k = this.#ids.get(id), old = this.#also.get(id)
    if (!k || (old?.length === words.length && old.every((w, i) => w === words[i]))) return
    this.#also.set(id, words)
    if (this.#open) this.#put(k)
  }
  /** The saved form. The same object until something changes. */
  get file(): MatterFile { return (this.#file ??= { v: 1, next: this.#next, kinds: [...this.#ids.values()] }) }
  /** How many new kinds. The fixed ones do not count. */
  get size(): number { return this.#ids.size }
  /** How many new kinds still go in. */
  get room(): number { return MOST_KINDS - this.size }
  /** A new kind by its id, or a fixed one by its key. */
  byId(id: string): Kind | undefined { return this.#ids.get(id) ?? FIXED.get(id) }
  /** The fixed table counts too: byIs('clay') gives a Kind made from STUFF.clay with id 'clay'. A key of the fixed table always works. */
  byIs(is: string): Kind | undefined { const t = plainIs(is), id = this.#is.get(t); return id === undefined ? FIXED_IS.get(t) ?? FIXED.get(t) : this.#ids.get(id) }
  #free(k: Words, id: string) { return allOf(k).every(w => (this.#words.get(w) ?? id) === id) }
  /** Words that no other kind of this world has: more signs of it first, and then "of a second kind". */
  #wordsFor(k: Look, id: string): { one: string; many: string } {
    const all = signs(k), from = firstOf(k, all)
    let last = wordsBy(k, all, from)
    for (let n = from; n <= all.length; n++) {
      const w = wordsBy(k, all, n)
      if (w.one.length > LONGEST) break
      if (this.#free(w, id)) return w
      last = w
    }
    for (let n = this.#nth.get(last.one) ?? 2; ; n++) {
      const w = { one: `${last.one} of ${nth(n)} kind`, many: `${last.many} of ${nth(n)} kind` }
      if (this.#free(w, id)) { this.#nth.set(last.one, n + 1); return w }
    }
  }
  /** A new kind, or the one that is there with the same "is", as it was. at: now. Words that are given stay only when they are short and nothing else has them. undefined: checked() refuses it, or the table is full. Then nothing comes of it, and that is no fault. */
  add(k: Omit<Kind, 'id' | 'at' | 'one' | 'many'> & Partial<Pick<Kind, 'one' | 'many'>>, now: number): Kind | undefined {
    const there = typeof k.is === 'string' ? this.byIs(k.is) : undefined
    if (there) return there
    const id = `~${this.#next.toString(36)}`, c = checked({ ...k, id, at: now, named: undefined, before: undefined })
    if (typeof c === 'string' || this.room < 1) return
    const given = k.one !== undefined && c.one === k.one && c.many === k.many && Math.max(c.one.length, c.many.length) <= LONGEST && this.#free(c, id) && !allOf(c).some(isFixed)
    const it: Kind = { ...c, ...(!given && this.#wordsFor(c, id)) }
    this.#next++; this.#file = undefined; this.#put(it)
    return it
  }
  /** His own name for it. The words from before still mean it. A name that means something else already, or that is no name, changes nothing: named of byId(id) says if it was taken. */
  name(id: string, name: string): void {
    const k = this.#ids.get(id), t = name.replace(/[^\p{L}']+/gu, ' ').trim().replace(/^(the|an?) /i, '')
    if (!k || t === k.named || t.length < 3 || t.length > 30 || SMALL.test(plain(t)) || !mayReachHim(`You see ${t}.`)) return
    const { noun, of } = NOUN[k.shape], many = manyOf(t), before = k.before ?? [k.one, k.many] as [string, string]
    const it: Kind = { ...k, ...(of && !plain(t).split(' ').includes(noun) ? { one: `${of} of ${t}`, many: `${of}s of ${t}` } : { one: t, many }), named: t, before }
    const fresh = allOf({ ...it, before: undefined }).filter(w => this.#words.get(w) !== id)
    if (fresh.some(w => this.#words.has(w) || isFixed(w)) || (!/ /.test(t) && groupIn(t, () => true))) return
    this.#file = undefined; this.#put(it)
  }
  /** Puts every kind into STUFF with nameStuff. From then on a new kind and a new name go there at once. */
  open(): void { if (this.#open) return; this.#open = true; for (const k of this.#ids.values()) nameStuff(k.id, k, allOf(k)) }
  /** Takes its kinds away again, but not the ones that another open world put there. */
  close(): void { if (!this.#open) return; this.#open = false; for (const [id, k] of this.#ids) if (STUFF[id] === k) forgetStuff(id) }
}
