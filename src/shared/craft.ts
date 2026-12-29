/**
 * What things are like, and what can become of them. A result follows from the properties of the materials (long, stiff, sticky, sharp and so on), not from
 * their names, so different ways lead to the same thing. Nothing in this file is told to him as a list: he sees what his own try did, what his things could become (could.ts),
 * and he knows a few general facts from the start (knows.ts). A test keeps those facts true to the rules here.
 */
import { CLOTHS, WRAP } from './cloth-words.ts'
import { countIn } from './count.ts'
import { grows } from './grow.ts'
import type { Material } from './nature.ts'

/** Each from 0 to 1 where nothing else is said. kg: of one. food and drink: what one gives to the bars. keeps: his hours until it is bad. risk: how often it makes him ill. */
export type Stuff = {
  one: string; many: string; kg: number
  long?: number; stiff?: number; bend?: number; sticky?: number; burns?: number; tinder?: number; sharp?: number; hard?: number
  tight?: number; leafy?: number; flat?: number; soft?: number; heavy?: number; tool?: true; spun?: true; cloth?: true // spun: thread. cloth: woven from it
  food?: number; drink?: number; keeps?: number; risk?: number; fuel?: number // fuel: hours that one keeps a fire alive
}
const MADE_STUFF = ['rope', 'sharp stone', 'stone axe', 'digging stick', 'spear', 'basket', 'soft pot', 'dry pot', 'pot', 'board', 'shavings', 'charcoal', 'berry colour', 'carrots', 'tomatoes', 'beans', 'pumpkins', 'grubs', 'thread', 'cloth', 'woven blanket', 'cloth blanket', 'woven cloak', 'cloth cloak', 'pillow', 'old knife', 'axe head'] as const
export type MadeStuff = (typeof MADE_STUFF)[number]
const RAW: Record<Material | MadeStuff, Stuff> = {
  stick: { one: 'stick', many: 'sticks', kg: 0.3, long: 0.5, stiff: 0.6, burns: 0.9, fuel: 0.4 },
  pole: { one: 'pole', many: 'poles', kg: 1.5, long: 1, stiff: 0.85, burns: 0.7, fuel: 1.5, heavy: 0.4 },
  log: { one: 'log', many: 'logs', kg: 5, long: 1, stiff: 1, burns: 0.5, fuel: 5, heavy: 1, flat: 0.3 },
  leaves: { one: 'armful of leaves', many: 'armfuls of leaves', kg: 0.25, leafy: 0.35, soft: 0.9, burns: 0.8, tinder: 0.7, fuel: 0.05, tight: 0.3 },
  fern: { one: 'fern', many: 'ferns', kg: 0.25, leafy: 0.65, soft: 0.8, burns: 0.5, tinder: 0.35, fuel: 0.05, tight: 0.6 },
  grass: { one: 'bunch of long grass', many: 'bunches of long grass', kg: 0.2, leafy: 0.6, soft: 0.8, bend: 0.6, burns: 0.8, tinder: 0.9, fuel: 0.05, tight: 0.65 },
  reed: { one: 'reed', many: 'reeds', kg: 0.25, long: 0.6, stiff: 0.25, bend: 0.65, leafy: 0.85, soft: 0.4, burns: 0.7, tinder: 0.5, fuel: 0.1, tight: 0.85 },
  bark: { one: 'piece of bark', many: 'pieces of bark', kg: 0.4, flat: 0.7, bend: 0.65, leafy: 0.9, burns: 0.8, tinder: 0.6, fuel: 0.4, tight: 0.95 },
  vine: { one: 'vine', many: 'vines', kg: 0.3, bend: 1, burns: 0.3, fuel: 0.1 },
  stone: { one: 'stone', many: 'stones', kg: 1.2, hard: 0.9, heavy: 0.9 },
  'flat stone': { one: 'flat stone', many: 'flat stones', kg: 1.6, hard: 0.8, heavy: 0.9, flat: 1, tight: 0.8 },
  flint: { one: 'dark smooth stone', many: 'dark smooth stones', kg: 0.5, hard: 1, heavy: 0.4 },
  clay: { one: 'lump of clay', many: 'lumps of clay', kg: 1.2, sticky: 0.9, tight: 0.7, heavy: 0.6 },
  resin: { one: 'lump of resin', many: 'lumps of resin', kg: 0.1, sticky: 1, burns: 1, tinder: 0.9, fuel: 0.8, tight: 0.9 },
  fruit: { one: 'fruit', many: 'fruits', kg: 0.3, food: 10, drink: 6, keeps: 90 },
  berries: { one: 'handful of berries', many: 'handfuls of berries', kg: 0.15, food: 7, drink: 4, keeps: 48, soft: 0.2 },
  nuts: { one: 'handful of nuts', many: 'handfuls of nuts', kg: 0.15, food: 12, keeps: 1100 },
  roots: { one: 'root', many: 'roots', kg: 0.25, food: 7, keeps: 320, risk: 0.008 },
  mushrooms: { one: 'mushroom', many: 'mushrooms', kg: 0.1, food: 6, keeps: 40, risk: 0.14 },
  herbs: { one: 'bunch of herbs', many: 'bunches of herbs', kg: 0.05, food: 2, keeps: 60, leafy: 0.1, tinder: 0.2 },
  grubs: { one: 'grub', many: 'grubs', kg: 0.01, food: 2, keeps: 20 },
  seeds: { one: 'handful of seeds', many: 'handfuls of seeds', kg: 0.05, food: 3 },
  fish: { one: 'fish', many: 'fish', kg: 0.4, food: 16, keeps: 16, risk: 0.12 },
  rope: { one: 'rope', many: 'ropes', kg: 0.3, bend: 1.6, burns: 0.5, fuel: 0.2 },
  'sharp stone': { one: 'sharp stone', many: 'sharp stones', kg: 0.3, sharp: 0.7, hard: 0.8, tool: true },
  'stone axe': { one: 'stone axe', many: 'stone axes', kg: 0.7, sharp: 1, hard: 0.7, tool: true },
  'digging stick': { one: 'digging stick', many: 'digging sticks', kg: 0.6, tool: true },
  spear: { one: 'spear', many: 'spears', kg: 0.8, tool: true },
  basket: { one: 'basket', many: 'baskets', kg: 0.4, tool: true },
  'soft pot': { one: 'soft pot of clay', many: 'soft pots of clay', kg: 1.5 },
  'dry pot': { one: 'dry pot of clay', many: 'dry pots of clay', kg: 1.2 },
  pot: { one: 'hard pot of clay', many: 'hard pots of clay', kg: 1.2, tool: true },
  board: { one: 'board', many: 'boards', kg: 1, long: 0.9, stiff: 0.9, flat: 1, burns: 0.7, fuel: 1.2, tight: 0.92, leafy: 0.85, heavy: 0.3 },
  shavings: { one: 'handful of wood shavings', many: 'handfuls of wood shavings', kg: 0.05, burns: 1, tinder: 0.95, fuel: 0.03 },
  charcoal: { one: 'piece of charcoal', many: 'pieces of charcoal', kg: 0.05, burns: 0.8, fuel: 0.4 },
  'berry colour': { one: 'bit of berry colour', many: 'bits of berry colour', kg: 0.05 },
  'old knife': { one: 'old knife', many: 'old knives', kg: 0.2, sharp: 1, hard: 0.6, tool: true }, // nobody can make these two: they lie at places with a story, see stories.ts
  'axe head': { one: 'old axe head', many: 'old axe heads', kg: 0.9, sharp: 1, hard: 1, tool: true },
  carrots: { one: 'carrot', many: 'carrots', kg: 0.15, food: 9, keeps: 260 },
  tomatoes: { one: 'tomato', many: 'tomatoes', kg: 0.15, food: 7, drink: 3, keeps: 90 },
  beans: { one: 'handful of beans', many: 'handfuls of beans', kg: 0.1, food: 10, keeps: 700 },
  pumpkins: { one: 'pumpkin', many: 'pumpkins', kg: 1, food: 22, keeps: 700 },
  // what these do for his warmth is in clothes.ts
  thread: { one: 'ball of thread', many: 'balls of thread', kg: 0.1, bend: 0.95, spun: true, burns: 0.8, fuel: 0.05 },
  cloth: { one: 'piece of cloth', many: 'pieces of cloth', kg: 0.35, cloth: true, burns: 0.8, fuel: 0.1 },
  'woven blanket': { one: 'woven blanket', many: 'woven blankets', kg: 1.2, burns: 0.8, fuel: 0.3 },
  'cloth blanket': { one: 'blanket of cloth', many: 'blankets of cloth', kg: 1.1, burns: 0.8, fuel: 0.3 },
  'woven cloak': { one: 'woven cloak', many: 'woven cloaks', kg: 0.9, burns: 0.8, fuel: 0.2 },
  'cloth cloak': { one: 'cloak of cloth', many: 'cloaks of cloth', kg: 0.8, burns: 0.8, fuel: 0.2 },
  pillow: { one: 'pillow', many: 'pillows', kg: 0.5, burns: 0.8, fuel: 0.1 },
}
export const STUFF: Record<string, Stuff> = { ...RAW }
// Fire makes roots and fish give more, and takes the risk away. Dry food keeps very long.
for (const [what, more] of [['roots', 2.1], ['mushrooms', 1.7], ['fish', 1.6], ['nuts', 1.2], ['fruit', 1.1], ['carrots', 1.4], ['tomatoes', 1.3], ['pumpkins', 1.4], ['beans', 1.7]] as const) {
  const s = RAW[what]
  STUFF[`cooked ${what}`] = { ...s, one: `cooked ${s.one}`, many: `cooked ${s.many}`, food: s.food! * more, keeps: 30, risk: what === 'mushrooms' ? 0.03 : 0 }
}
for (const what of ['fruit', 'berries', 'mushrooms', 'fish', 'herbs'] as const) { const s = RAW[what]; STUFF[`dried ${what}`] = { ...s, one: `dried ${s.one}`, many: `dried ${s.many}`, kg: s.kg / 2, food: s.food! * 0.95, drink: 0, keeps: 900, risk: (s.risk ?? 0) / 3 } }
Object.setPrototypeOf(STUFF, null) // his words are looked up here

let unknown: Stuff | undefined
/** Only for a window: a new kind that it was not told about has these words and this weight, so that nothing stops. In the world such a kind stays unknown. */
export const standIn = (s: Stuff): void => { unknown = s }
export const stuff = (what: string): Stuff => STUFF[what] ?? (unknown && what?.[0] === '~' ? unknown : undefined)!
export const some = (n: number, what: string) => `${n} ${n === 1 ? stuff(what).one : stuff(what).many}`
export const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`)
const NAMES: [string, string][] = Object.entries(STUFF).flatMap(([key, s]) => [key, s.one, s.many, `${key}s`].map(n => [n.toLowerCase(), key] as [string, string]))
NAMES.push(['worm', 'grubs'], ['worms', 'grubs'], ['insect', 'grubs'], ['insects', 'grubs'], ['beetle', 'grubs'], ['beetles', 'grubs'], ['larva', 'grubs'], ['larvae', 'grubs'], ['leaf', 'leaves'], ['branch', 'stick'], ['branches', 'stick'], ['twig', 'stick'], ['twigs', 'stick'], ['berry', 'berries'], ['nut', 'nuts'], ['root', 'roots'], ['mushroom', 'mushrooms'], ['seed', 'seeds'], ['herb', 'herbs'], ['straw', 'grass'], ['axe', 'stone axe'], ['mud', 'clay'], ['dark stone', 'flint'], ['smooth stone', 'flint'], ['black stone', 'flint'], ['colour', 'berry colour'], ['color', 'berry colour'], ['carrot', 'carrots'], ['tomato', 'tomatoes'], ['bean', 'beans'], ['pumpkin', 'pumpkins'], ['plank', 'board'], ['planks', 'board'], ['trunk', 'log'], ['clay pot', 'pot'], ['cord', 'rope'],
  ['wood shavings', 'shavings'], ['shaving', 'shavings'], ['hay', 'grass'], ['bracken', 'fern'], ['fronds', 'fern'], ['bough', 'stick'], ['boughs', 'stick'], ['rock', 'stone'], ['rocks', 'stone'], ['pebble', 'stone'], ['pebbles', 'stone'], ['flat rock', 'flat stone'], ['flat rocks', 'flat stone'], ['creeper', 'vine'], ['creepers', 'vine'], ['rushes', 'reed'], ['sap', 'resin'],
  ...['long grass', 'grass', 'reeds', 'vines'].flatMap(k => [`rope of ${k}`, `ropes of ${k}`, `${k.replace(/s$/, k === 'grass' || k === 'long grass' ? 's' : '')} rope`].map(n => [n, 'rope'] as [string, string]))) // it is made of grass, and it is no grass
NAMES.sort((a, b) => b[0].length - a[0].length)
const FIXED: ReadonlySet<string> = new Set(Object.keys(STUFF))
/** A new kind of stuff, or new words for one. After this, stuff(key) knows it and his words find it. The same key again takes the place of the old one. A key of the fixed table throws. */
export function nameStuff(key: string, s: Stuff, also: string[] = []): void {
  if (FIXED.has(key)) throw new Error(`"${key}" is in the fixed table`)
  forgetStuff(key)
  STUFF[key] = s
  for (const n of new Set([s.one, s.many, ...also].map(n => n.toLowerCase()).filter(n => /\p{L}/u.test(n)))) {
    let from = 0, to = NAMES.length // it goes behind all names of the same length, so an older word keeps its meaning
    while (from < to) { const mid = (from + to) >> 1; if (NAMES[mid]![0].length >= n.length) from = mid + 1; else to = mid }
    NAMES.splice(from, 0, [n, key])
  }
}
/** Takes a kind away again. Only for tests and for a world that closes. A key of the fixed table throws. */
export function forgetStuff(key: string): void {
  if (FIXED.has(key)) throw new Error(`"${key}" is in the fixed table`)
  if (!(key in STUFF)) return
  delete STUFF[key]
  let k = 0
  for (const o of NAMES) if (o[1] !== key) NAMES[k++] = o
  NAMES.length = k
}
/** Which stuff he means: the longest name in his words. */
export function stuffIn(text: string): string | undefined {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()} `.replace(/ grains? of (?=sand )/g, ' ')
  return NAMES.find(([n]) => t.includes(` ${n.replace(/[^\p{L}]+/gu, ' ')} `))?.[1]
}
/** "3 sticks", "the two stones", "vine". n is 0 when he said no number. */
export function parse(text: string): { what: string; n: number } | undefined {
  const what = stuffIn(text)
  return what === undefined ? undefined : { what, n: countIn(text, stuff(what).one, stuff(what).many) }
}

/** Does he name one of it? "Fish" is one fish here. "Sticks" and "3 fish" are not one. */
export const isOne = (text: string): boolean => { const what = stuffIn(text); return what !== undefined && text.toLowerCase().trim().replace(/^(an?|the|one|this|that) /, '') === stuff(what).one }

/** Words for more than one stuff. They mean the first one of these that is there. */
const GROUPS: [RegExp, string[]][] = [
  [/\b(wood|firewood|timber|kindling|brushwood)\b/, ['stick', 'pole', 'log', 'board']], [/\b(tinder|fluff|something dry|something to burn)\b/, ['shavings', 'grass', 'leaves', 'bark', 'fern', 'reed']],
  [/\b(food|something to eat|meal)\b/, ['fruit', 'berries', 'nuts', 'roots', 'fish', 'mushrooms', 'herbs', 'grubs']],
]
export function groupIn(text: string, has: (what: string) => unknown): { what: string; n: number } | undefined {
  const t = text.toLowerCase(), group = GROUPS.find(([r]) => r.test(t)), what = group?.[1].find(has) ?? (group && isFoodWord(t) ? foods(has, t)[0] : undefined)
  return what === undefined ? undefined : { what, n: countIn(t) }
}
/** "Food", "a meal", "something to eat": all that he can eat, and no thing by its name. */
export const isFoodWord = (text: string) => stuffIn(text) === undefined && GROUPS.at(-1)![0].test(text.toLowerCase())
/** All food that is there: first what does him no harm, and of that the most filling. */
const foods = (has: (what: string) => unknown, text = '') => { const said = stateIn(text); return Object.keys(STUFF).filter(k => stuff(k).food && k !== 'seeds' && has(k) && (!said || said[1].test(stuff(k).one))).sort(byGood) }
export const byGood = (a: string, b: string) => Number(!!stuff(a).risk) - Number(!!stuff(b).risk) || stuff(b).food! - stuff(a).food!
/** One thing in more than one state has one name: "fish" is also the dried fish, "pot" is also the soft one. His words for a state, and how the thing is called then. */
const STATES: [RegExp, RegExp][] = [[/\b(dried|dry|smoked)\b/, /\b(dried|dry)\b/], [/\b(cooked|baked|roasted|boiled|fried)\b/, /\bcooked\b/], [/\b(soft|wet)\b/, /\bsoft\b/], [/\b(hard|burnt|fired)\b/, /\bhard\b/], [/\b(raw|fresh)\b/, /^(?!.*\b(dried|cooked)\b)/]]
const stateIn = (text: string) => STATES.find(([r]) => r.test(text.toLowerCase()))
/** The state of a food that he names himself: dried, cooked or raw. The words for how it is called then. */
export const foodState = (text: string): RegExp | undefined => { const said = stateIn(text); return said && (said === STATES[0] || said === STATES[1] || said === STATES[4]) ? said[1] : undefined }
export const saysRaw = (text: string) => STATES[4]![0].test(text.toLowerCase())
const STATE = new Set(['cooked', 'dried', 'dry', 'soft', 'hard']), bareName = (k: string) => stuff(k).one.split(' ').filter(w => !STATE.has(w)).join(' ')
/** The same thing in its other states: for the fish the cooked fish and the dried fish. */
export const statesOf = (what: string): string[] => { const name = bareName(what); return Object.keys(STUFF).filter(k => k !== what && bareName(k) === name) }
/**
 * Which of his things does a word mean? One answer for all that he does: the thing itself, then the same thing in another state (cooked, dried, still soft), when he names no other state, and then the first one of a group ("wood", "food").
 * has: where he looks, the nearest first (his paws, and then the ground). Without a match it is what the word says, and then he does not have it.
 */
export function whichOf(text: string, ...has: ((what: string) => unknown)[]): { what: string; n: number } | undefined {
  const p = parse(text)
  if (!p) { for (const h of has) { const g = groupIn(text, h); if (g) return g } return }
  if (has.some(h => h(p.what))) return p
  const said = stateIn(text), same = statesOf(p.what).filter(k => !said || said[1].test(stuff(k).one)).sort((a, b) => (stuff(b).food ?? 0) - (stuff(a).food ?? 0))
  for (const h of has) { const k = same.find(h); if (k) return { what: k, n: p.n } }
  return p
}
const AROUND_NAME = /^(\d+|an?|the|my|some|all|both|one|two|three|four|five|six|of|more|few|other|this|that|these|those|raw|fresh|dry|dried|cooked|soft|hard|wet|smoked|clay|from|on|in|to|dry|rack|line|hangs?|hanging|there|here|ground|basket)$/
/** The same words with the name of the thing that he really has: "2 fish" is "2 dried fish" when he has only those. Other words stay as they are: a fish trap is no fish. */
export function exactly(text: string, ...has: ((what: string) => unknown)[]): string {
  const p = parse(text), w = p && whichOf(text, ...has)
  if (!p || !w || w.what === p.what) return text
  const t = text.toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean), name = NAMES.find(([n, k]) => k === p.what && ` ${t.join(' ')} `.includes(` ${n.replace(/[^\p{L}]+/gu, ' ')} `))
  const words = name?.[0].split(/[^\p{L}]+/u) ?? [], at = t.findIndex((_, i) => words.every((o, j) => t[i + j] === o)), rest = [...t.slice(0, Math.max(0, at)), ...t.slice(at + words.length)]
  if (at < 0 || !rest.every(o => AROUND_NAME.test(o))) return text
  const [, says] = stateIn(text) ?? [], keep = (o: string) => !(says && STATES.some(([r]) => r.test(o)))
  return [...t.slice(0, at).filter(keep), p.n === 1 || (!p.n && isOne(text)) ? stuff(w.what).one : stuff(w.what).many, ...t.slice(at + words.length)].join(' ')
}
/** The words for a key, for a hand that knows only words. New matter has a key like "~4", and that is none. */
export const wordOf = (what: string) => (what.startsWith('~') ? stuff(what).many : what)
/** Only the stuff, without a measure: "leaves", "long grass", "ferns". */
export const plainOf = (what: string) => stuff(what).many.replace(/^\w+ of /, '')

export const ACTIONS = ['tie', 'stack', 'lean', 'hit', 'cut', 'dig', 'weave', 'spread', 'press', 'rub', 'burn', 'hang', 'dry', 'cook', 'plant', 'throw', 'float', 'roll', 'blow'] as const
export type Action = (typeof ACTIONS)[number]

const MAKE = /^(make|build|craft|construct|create|assemble|form|shape|do|use|try)$/
const ACTS: [Action, RegExp][] = [
  ['tie', /^(bind|attach|lash|fasten|fix|knot|wrap|wind|join|secure|connect|strap|hold)$/], ['lean', /^(prop|rest|support)$/], ['hit', /^(strike|knock|break|smash|chip|crack|pound|hammer|bang|beat|crush|flake|knap|shatter)$/],
  ['cut', /^(carve|sharpen|chop|split|slice|whittle|saw|trim|shave|strip|peel|scrape|point)$/], ['weave', /^(braid|plait|twist|twine|interlace|knit|thread|sew|stitch)$/], ['spread', /^(lay|cover|thatch|roof|place|put|layer|scatter|line|unroll)$/],
  ['stack', /^(pile|heap|raise|balance)$/], ['press', /^(push|squeeze|mold|mould|knead|stuff|pack|smear|seal|flatten|plaster|daub|fill)$/], ['rub', /^(grind|polish|drill|spin|smooth)$/], ['burn', /^(light|ignite|kindle|start|feed|relight|rekindle|reignite)$/],
  ['dig', /^(bury|set|stand|erect|drive|plunge|scoop|hollow|open)$/], ['hang', /^(suspend)$/], ['dry', /^(smoke|air)$/], ['cook', /^(roast|boil|bake|grill|heat|warm)$/], ['plant', /^(sow)$/],
  ['throw', /^(toss|hurl|fling|lob|cast|chuck|skip|skim|bounce)$/], ['float', /^(sail|launch|swim)$/], ['roll', /^(tumble)$/], ['blow', /^(whistle|puff)$/],
]
/** Another word for one of the acts. "Make" and "build" say nothing about the paws, so there his idea and what he holds decide. undefined: no word for work with the paws. */
export function actOf(word: string, idea: string, have: Have): Action | undefined {
  const w = word.toLowerCase().trim().split(/\s+/)[0]!
  if ((ACTIONS as readonly string[]).includes(w)) return w as Action
  if (!MAKE.test(w)) return ACTS.find(([, r]) => r.test(w))?.[0]
  const first = namesIn(idea).filter(o => o.first).map(o => o.what), named = first[0]
  const by = (n: FormName): Action => form(n).by.find(a => a !== 'press') ?? form(n).by[0]!
  if (!named) {
    if (/\b(fire|flame|campfire)\b/i.test(idea)) return (have.flint ?? 0) + (have.stone ?? 0) > 1 && have.flint ? 'hit' : 'burn'
    if (/\b(house|home|hut|cabin|wind ?(break|shield|screen))\b/i.test(idea)) return 'lean'
    if (/\b(roof|beams?|shelter)\b/i.test(idea) && /\b(lines?|string|hang|hangs|hanging)\b/i.test(idea) && !fill(form('line'), have).short) return 'hang'
    const use = FORM_NAMES.find(n => form(n).idea?.test(idea.toLowerCase()) && !fill(form(n), have).short) // he only says what it is for: "a place to dry fish"
    return use && by(use)
  }
  if (named === 'some blanket' || named === 'some cloak') return have.cloth ? 'tie' : 'weave'
  if (named === 'some shelter') return 'lean'
  if (named === 'some roof' || named === 'some bed') return 'spread'
  return by(named)
}

/** One thing that a form is made of. is: how good a material is for it. counts: how much of it one piece is. miss and poor: what he sees when it is not there, or not good. */
export type Role = { need: number; is: (s: Stuff) => number; counts?: (s: Stuff) => number; miss: string; poor?: string; may?: true; stays?: true }
export type Side = 'left' | 'right' | 'back' | 'front' | 'back left' | 'back right' | 'front left' | 'front right' | ''
export const SKILLS = ['building', 'crafting', 'making fire', 'fishing', 'cooking', 'gardening', 'drawing', 'writing', 'singing', 'throwing'] as const
export type Skill = (typeof SKILLS)[number]
export type Form = {
  // idea: loose words that say what it is for. The names of the things are in NAMED.
  by: Action[]; idea?: RegExp; roles: Record<string, Role>; hours: number; skill: Skill
  good?: number // it becomes stuff for the paws, so many
  w: number; d: number; seat?: number; surface?: number; keeps?: number // the space it takes on the ground, and the kilos it holds
  part?: 'house' | 'shelter'; fixed?: true // a part of a home. fixed: nobody can carry it away
  works: string; tool?: 'cut' | 'dig'
}
const binds = (s: Stuff) => (s.bend ? Math.min(1, s.bend) : s.sticky && s.sticky > 0.95 ? 0.6 : 0)
const lace: Role = { need: 1, is: binds, counts: s => (s.bend && s.bend > 1 ? 2 : 1), miss: 'It stands for a moment. Then the parts slide off each other, because nothing holds them together.', poor: 'The knots are weak. Some of them open again.' }
const laces = (need: number): Role => ({ ...lace, need })
const beam = (s: Stuff) => ((s.long ?? 0) >= 0.9 && !s.flat ? s.stiff! : (s.long ?? 0) >= 0.9 ? 0.7 : 0)
const leg = (s: Stuff) => ((s.long ?? 0) >= 0.5 && (s.stiff ?? 0) > 0.5 ? s.stiff! : 0), legs = (s: Stuff) => ((s.long ?? 0) < 0.6 ? 0.5 : 1)
const top = (s: Stuff) => ((s.flat ?? 0) >= 0.7 ? s.flat! : beam(s) * 0.5), tops = (s: Stuff) => ((s.flat ?? 0) >= 0.7 ? 1 : 0.5)
const NO_TOP = 'Everything rolls off it. The upper side is round and full of gaps.', NO_LEGS = 'It lies flat on the ground. Nothing holds it up.'
const plate = (need: number): Role => ({ need, is: top, counts: tops, miss: NO_TOP, poor: 'The upper side is round and has gaps.' })
const stand = (need: number): Role => ({ need, is: leg, counts: legs, miss: NO_LEGS })
const fibre = (s: Stuff) => (s.bend ? Math.min(1, s.bend) : 0)
const edge: Role = { need: 1, is: s => s.sharp ?? 0, miss: 'The wood only gets a dent. Nothing here cuts it.', stays: true }
const plaited: Role = { need: 8, is: s => (s.leafy && s.bend && !s.flat ? 1 : 0), counts: () => 1, miss: 'It does not hold together. When you lift it, it falls to pieces.' }, sewn = (need: number): Role => ({ need, is: s => (s.cloth ? 1 : 0), counts: () => 1, miss: 'There is no cloth in it, and nothing that lies close and soft.' })
const seam: Role = { ...lace, miss: 'The pieces lie side by side. Nothing holds them to each other, and they slide apart.' }
const roofing = (s: Stuff) => (s.leafy && !s.food ? s.tight ?? 0 : 0)

/** What can become of things. The order matters: the first one that fits is taken. */
export const FORMS = {
  // ---- for the paws
  'stone axe': { by: ['tie', 'press', 'weave'], idea: /\b(chop|chops|chopping)\b/, skill: 'crafting', hours: 0.8, good: 1, w: 0, d: 0, roles: { head: { need: 1, is: s => (s.sharp && s.sharp < 1 ? 1 : 0), miss: 'The round stone hits the wood and jumps back. It has no edge.' }, handle: { need: 1, is: s => (s.long && s.long < 0.6 && s.stiff && s.stiff > 0.5 ? 1 : 0), counts: () => 1, miss: 'There is nothing to hold it by. The edge cuts your own paw.' }, lace: { ...lace, miss: 'The stone slides off the stick at the first blow. Nothing holds it there.' } }, works: 'The stone sits tight on the end of the stick. It bites deep into wood.' },
  spear: { by: ['tie', 'press', 'weave'], idea: /\b(stab|catch fish|hunt)\b/, skill: 'crafting', hours: 0.8, good: 1, w: 0, d: 0, roles: { point: { need: 1, is: s => (s.sharp && s.sharp < 1 ? 1 : 0), miss: 'The end is blunt. It slides off everything.' }, shaft: { need: 1, is: beam, counts: () => 1, miss: 'It is too short. The point does not get far from your paw.' }, lace: { ...lace, miss: 'The point falls off when it hits something. Nothing holds it there.' } }, works: 'The point sits tight at the end of the long pole.' },
  'fish trap': { by: ['weave', 'tie'], idea: /\btraps?\b|\bcages? (\w+ ){0,4}fish\b|\b(catch\w*|caught) (\w+ ){0,3}fish\b|\bfish (\w+ ){0,3}(caught|swims?|swim into|go in|goes in)\b/, skill: 'crafting', hours: 2, w: 0.5, d: 0.8, roles: { weave: { need: 7, is: s => Math.max(fibre(s) >= 0.65 ? fibre(s) : 0, s.long && s.long < 0.6 ? 0.55 : 0), miss: 'It falls to pieces in your paws. The parts do not go round each other.' } }, works: 'It is a long cage with a narrow mouth. It lies in the shallow water.' },
  rope: { by: ['weave', 'tie', 'rub', 'press'], idea: /\b(line|braid|twist|twisted)\b/, skill: 'crafting', hours: 0.5, good: 1, w: 0, d: 0, roles: { fibre: { need: 3, is: s => (s.bend && s.bend <= 1 ? s.bend : 0), miss: 'It does not bend round itself. It breaks.', poor: 'It is thin and rough, and some of it breaks.' } }, works: 'The strands turn round each other and hold. You pull with both paws, and it does not break.' },
  'sharp stone': { by: ['hit', 'rub', 'press'], idea: /\b(sharp|sharper|cut|cuts|cutting|point)\b/, skill: 'crafting', hours: 0.3, good: 1, w: 0, d: 0, roles: { core: { need: 1, is: s => (s.hard && !s.sharp ? (s.hard >= 1 ? 0.9 : 0.35) : 0), counts: () => 1, miss: 'It gets a dent, and no edge.' }, hammer: { need: 1, is: s => (s.hard && !s.sharp ? 1 : 0), counts: () => 1, stays: true, miss: 'No other hard thing is there to hit it with.' } }, works: 'A thin piece jumps off with a clear sound. Its edge is so sharp that it cuts a hair.' },
  board: { by: ['cut', 'hit'], idea: /\b(split|flat)\b/, skill: 'crafting', hours: 1.2, good: 3, w: 0, d: 0, tool: 'cut', roles: { wood: { need: 1, is: s => ((s.heavy ?? 0) >= 1 && s.stiff ? 1 : 0), counts: () => 1, miss: 'It is too thin. It breaks across and does not split.' }, edge }, works: 'The wood splits along its length, and flat pieces fall off.' },
  shavings: { by: ['cut', 'rub', 'hit'], skill: 'crafting', hours: 0.4, good: 3, w: 0, d: 0, roles: { wood: { need: 1, is: s => (leg(s) && s.burns && !s.flat ? 1.1 - (s.heavy ?? 0) : 0), counts: () => 1, miss: 'Nothing thin comes off it.' }, edge: { ...edge, miss: 'There is no edge here that goes into the wood. The wood gets smooth and flat there, and nothing thin comes off.' } }, works: 'Thin curls of wood fall off, dry and light.' },
  'digging stick': { by: ['cut', 'rub', 'burn', 'hit'], idea: /\b(dig|digs|digging|point|pointed|sharp|sharpen)\b/, skill: 'crafting', hours: 0.6, good: 1, w: 0, d: 0, roles: { shaft: { need: 1, is: s => (s.long && s.stiff && s.stiff > 0.5 && !s.flat ? (s.heavy ? 1 : 0.7) : 0), counts: () => 1, miss: 'It is no good for the earth. It bends or crumbles.' }, edge: { need: 1, is: s => Math.max(s.sharp ?? 0, s.hard && !s.sharp ? 0.4 : 0), stays: true, miss: 'The end stays blunt. Your teeth and claws do not do much to it.' } }, works: 'The end is a hard point now. It goes deep into the earth.' },
  basket: { by: ['weave', 'tie'], idea: /\b(carry|carries|carrying)\b/, skill: 'crafting', hours: 2, good: 1, w: 0, d: 0, roles: { weave: { need: 8, is: s => (s.bend && s.bend <= 1 ? s.bend : s.long && s.long < 0.6 ? 0.3 : 0), miss: 'It does not bend round. It breaks at each turn.', poor: 'It has large holes, and it is a little crooked. But it holds.' } }, works: 'It goes over and under, round and round, and becomes a deep basket with a handle.' },
  thread: { by: ['weave', 'rub', 'tie', 'press'], idea: /\b(sew|sewing|spun)\b/, skill: 'crafting', hours: 1.2, good: 4, w: 0, d: 0, roles: { strands: { need: 4, is: s => (s.leafy && s.bend ? (s.flat ? 0.9 : 0.6) : s.bend === 1 ? 0.65 : 0), counts: () => 1, miss: 'No long, thin strands come out of it.', poor: 'It is rough, and it is thicker in some places.' } }, works: 'Thin strands come off, and they turn round each other to one long, even thread.' },
  cloth: { by: ['weave', 'tie'], skill: 'crafting', hours: 1.8, good: 1, w: 0, d: 0, roles: { threads: { need: 4, is: s => (s.spun ? 1 : 0), counts: () => 1, miss: 'It stays stiff and open. It is too thick for that.' } }, works: 'Thread goes over and under thread, close and even. It is soft, and it lies in folds.' },
  'cloth blanket': { by: ['tie', 'weave', 'press'], idea: /\b(over me|cover (me|my|myself)|under it|(sleep|lie|lying|warm) under)\b/, skill: 'crafting', hours: 1.2, good: 1, w: 0, d: 0, roles: { cloth: sewn(3), seam }, works: 'The pieces are one large, soft cloth. It is as long as you are.' },
  'cloth cloak': { by: ['tie', 'weave', 'press'], idea: /\b(wear|my (back|shoulders|body)|(round|around) me)\b/, skill: 'crafting', hours: 1, good: 1, w: 0, d: 0, roles: { cloth: sewn(2), seam }, works: 'It is soft and wide, and it has a string for the neck. It is made to hang from your shoulders.' },
  'woven blanket': { by: ['weave', 'tie'], idea: /\b(over me|cover (me|my|myself)|under it|(sleep|lie|lying|warm) under)\b/, skill: 'crafting', hours: 2, good: 1, w: 0, d: 0, roles: { weave: plaited }, works: 'It goes over and under, and it is wide and flat and bends well. It is as long as you are.' },
  'woven cloak': { by: ['weave', 'tie'], idea: /\b(wear|my (back|shoulders|body)|(round|around) me)\b/, skill: 'crafting', hours: 2, good: 1, w: 0, d: 0, roles: { weave: plaited }, works: 'The long blades hang down in rows, one over the other, from a string for the neck. It is made to hang from your shoulders.' },
  pillow: { by: ['tie', 'weave', 'press'], idea: /\bmy head\b/, skill: 'crafting', hours: 0.5, good: 1, w: 0, d: 0, roles: { cloth: { ...sewn(1), miss: 'The soft things go apart as soon as your head lies on them. There is no cloth round them.' }, soft: { need: 2, is: s => (s.soft && !s.food ? s.soft : 0), counts: () => 1, miss: 'It is flat. There is nothing soft inside.' } }, works: 'It is round and full, and it gives way a little under your head.' },
  'soft pot': { by: ['press', 'spread', 'stack', 'weave'], idea: /\b(hold|holds|keep|keeps|carry) (the |some )?water\b/, skill: 'crafting', hours: 0.8, good: 1, w: 0, d: 0, roles: { clay: { need: 3, is: s => (s.sticky && s.sticky < 1 ? 1 : 0), counts: () => 1, miss: 'It does not keep the form of your paws. When you let go, it is as before.' } }, works: 'It keeps the form of your paws: a round pot. It is still soft and wet.' },
  'berry colour': { by: ['press', 'rub', 'hit'], idea: /\b(red|draw|drawing|write|writing)\b/, skill: 'crafting', hours: 0.2, good: 2, w: 0, d: 0, roles: { berries: { need: 2, is: s => (s.food && s.soft ? 1 : 0), counts: () => 1, miss: 'It leaves no colour on your paw.' } }, works: 'Dark red juice runs out. It stays on your paws, and it stays on everything you touch.' },
  // ---- a shelter of sticks
  frame: { by: ['lean', 'stack', 'tie', 'hang', 'spread'], idea: /\b(hide|hiding)\b/, part: 'shelter', fixed: true, skill: 'building', hours: 2, w: 2.2, d: 1.5, roles: { ridge: { need: 1, is: s => Math.max(beam(s), s.bend && s.bend >= 1 ? 0.8 : 0), counts: () => 1, miss: 'The sticks slide apart. Nothing holds them at the top: there is nothing long and stiff that they lean on.' }, lean: { need: 10, is: leg, counts: s => ((s.long ?? 0) < 0.6 ? 1 : 2), miss: 'It bends to the ground. It is not stiff enough to stand.' } }, works: 'The sticks stand in a row, and their upper ends rest on something firm. They do not slide.' },
  cover: { by: ['spread', 'stack', 'lean', 'hang', 'weave', 'tie', 'press'], idea: /\b((from|off|against) the rain|rain (out|off|away))\b/, part: 'shelter', fixed: true, skill: 'building', hours: 2, w: 2.2, d: 1.5, roles: { cover: { need: 12, is: roofing, counts: () => 1, miss: 'It falls through between the sticks.', poor: 'It does not lie close together. The wind takes some of it away again, and you see the sky through it.' } }, works: 'It lies on the leaning sticks, one layer over the other.' },
  // ---- a house
  post: { by: ['dig', 'hit', 'lean', 'stack', 'press'], idea: /\b(corners?|upright)\b/, part: 'house', fixed: true, skill: 'building', hours: 2, w: 0.16, d: 0.16, tool: 'dig', roles: { post: { need: 1, is: s => (s.heavy && !s.flat ? beam(s) : (s.heavy ?? 0) >= 1 && s.stiff ? 1 : 0), counts: () => 1, miss: 'It is too thin. It bends when you lean on it.' } }, works: 'It stands upright in the hole, and the earth is firm round it. It does not move when you push it.' },
  beams: { by: ['tie', 'stack', 'lean', 'hang', 'spread'], idea: /\bacross the top\b/, part: 'house', fixed: true, skill: 'building', hours: 6, w: 3.6, d: 3.4, tool: 'cut', roles: { long: { need: 4, is: s => (s.heavy && !(s.flat && s.flat > 0.9) ? beam(s) || 0.9 * (s.long ?? 0) * (s.stiff ?? 0) : 0), counts: () => 1, miss: 'It does not reach from one post to the next.' }, lace: { ...laces(4), miss: 'It lies on the posts for a moment. Then it rolls off and falls, because nothing holds it there.' } }, works: 'It lies across from post to post, and it stays there.' },
  door: { by: ['hang', 'tie', 'weave', 'lean'], part: 'house', fixed: true, skill: 'building', hours: 2, w: 0.9, d: 0.1, roles: { leaf: { need: 3, is: s => (s.leafy && (s.stiff || s.flat) ? 1 : s.long && s.stiff && s.stiff > 0.5 ? 0.6 : 0), counts: s => (s.flat ? 1 : 0.4), miss: 'It hangs down like a rag. The wind goes past it.' }, lace: laces(2) }, works: 'It hangs in the opening. It swings, and it closes.' },
  steps: { by: ['stack', 'spread', 'dig'], idea: /\bclimb\b/, part: 'house', fixed: true, skill: 'building', hours: 1, w: 1, d: 0.8, roles: { step: { need: 2, is: s => (s.flat && s.heavy ? 1 : s.heavy && s.stiff ? 0.7 : s.hard && s.heavy ? 0.5 : 0), counts: () => 1, miss: 'It gives way under your feet.' } }, works: 'You can stand on it, and it does not tip.' },
  floor: { by: ['spread', 'stack', 'tie', 'press'], idea: /\b(dry feet|walk on)\b/, part: 'house', fixed: true, skill: 'building', hours: 7, w: 3.6, d: 3.4, tool: 'cut', roles: { floor: { need: 12, is: s => (s.flat && s.flat > 0.9 ? 1 : (s.long ?? 0) >= 0.9 && s.stiff ? 0.75 : s.sticky && s.sticky < 1 ? 0.6 : 0), counts: s => ((s.heavy ?? 0) >= 1 && s.stiff ? 2.5 : s.flat && s.stiff ? 1.5 : 1), miss: 'It sinks into the grass, and you feel the wet earth through it.' } }, works: 'It lies side by side, and it is firm and dry to stand on.' },
  roof: { by: ['spread', 'stack', 'tie', 'hang', 'lean', 'weave'], part: 'house', fixed: true, skill: 'building', hours: 8, w: 1.8, d: 3.8, tool: 'cut', roles: { rafters: { need: 4, is: leg, counts: legs, miss: 'It falls down between the beams. The gap is too wide for it.' }, cover: { need: 11, is: roofing, counts: s => (s.flat && s.stiff ? 1.6 : 1), miss: 'You see the sky between the wood, and nothing there holds the rain back.', poor: 'It is thin. There are places where the light comes through.' } }, works: 'It lies from the ridge down to the edge, one row over the other.' },
  wall: { by: ['weave', 'stack', 'tie', 'spread', 'hang', 'lean', 'press'], idea: /\b(wind (out|away|off)|(from|against) the wind)\b/, part: 'house', fixed: true, skill: 'building', hours: 6.5, w: 3.6, d: 0.14, tool: 'cut', roles: { body: { need: 14, is: s => (s.heavy && s.stiff && s.heavy >= 1 ? 0.85 : s.flat && s.stiff ? 0.9 : s.flat && s.leafy ? 0.7 : s.hard && s.heavy && s.heavy > 0.5 ? 0.6 : s.long && s.bend ? 0.45 : s.long && s.stiff ? 0.35 : 0), counts: s => ((s.heavy ?? 0) >= 1 && s.stiff ? 3 : s.flat && s.stiff ? 2 : (s.long ?? 0) >= 1 ? 2 : s.flat && s.leafy ? 1.6 : 1), miss: 'It runs down and lies in a heap on the ground. There is nothing inside that holds it up.' }, fill: { need: 5, is: s => (s.sticky && s.sticky < 1 ? 1 : 0), counts: () => 1, miss: '', may: true } }, works: 'It stands from post to post.' },
  // ---- things
  workbench: { by: ['tie', 'stack', 'hit'], idea: /\bto work (on|at)\b/, skill: 'building', hours: 3, w: 1.5, d: 0.6, surface: 0.61, roles: { top: { ...plate(3), is: s => Math.max(top(s), (s.heavy ?? 0) >= 1 && s.stiff ? 0.7 : 0), counts: s => ((s.heavy ?? 0) >= 1 ? 1.5 : tops(s)) }, legs: stand(2), lace: laces(2) }, works: 'It is heavy and does not shake.' },
  bed: { by: ['tie', 'stack', 'weave', 'hit'], idea: /\b(to sleep|sleep on|sleeping)\b/, skill: 'building', hours: 3, w: 2, d: 0.95, roles: { frame: { need: 5, is: s => Math.max(beam(s), s.flat && s.stiff ? 1 : 0), counts: () => 1, miss: 'The soft things lie on the ground. Nothing lifts them.' }, soft: { need: 5, is: s => (s.soft && !s.food ? s.soft : 0), miss: 'It is hard. Each piece of wood presses into your back.' }, lace: laces(2) }, works: 'It stands on its own legs, off the cold ground, and it is soft on top.' },
  table: { by: ['tie', 'stack', 'hit', 'lean'], idea: /\b(to eat (on|at)|put (my |the )?(food|things) on)\b/, skill: 'building', hours: 2.2, w: 0.95, d: 0.62, surface: 0.5, roles: { top: plate(3), legs: stand(2), lace: laces(2) }, works: 'It stands on its legs, and a stone lies still on it.' },
  chair: { by: ['tie', 'stack', 'hit'], idea: /\b(sit|sits|sitting)\b/, skill: 'building', hours: 1.8, w: 0.56, d: 0.5, seat: 0.3, roles: { top: plate(1), legs: stand(2), lace }, works: 'You sit down on it, and it holds.' },
  bench: { by: ['tie', 'stack', 'hit'], idea: /\b(sit|sits|sitting)\b/, skill: 'building', hours: 1.6, w: 1.15, d: 0.42, seat: 0.3, roles: { top: { need: 1.5, is: s => Math.max(top(s), (s.heavy ?? 0) >= 1 && s.stiff ? 0.8 : 0), counts: () => 1, miss: NO_TOP }, legs: stand(1.5), lace }, works: 'You sit down on it, and there is room for one more.' },
  shelf: { by: ['tie', 'stack', 'hang', 'hit'], idea: /\b((put|keep|store) (\w+ ){0,5}(on|off|up)|place for (my|the) \w+)\b/, skill: 'building', hours: 2.2, w: 1.1, d: 0.36, surface: 0.62, keeps: 25, roles: { top: plate(3), legs: stand(2), lace: laces(2) }, works: 'It has places one over the other, and nothing rolls off.' },
  box: { by: ['tie', 'hit', 'stack', 'press'], idea: /\b(store|keep|hide|storage|storing|keeping)\b/, skill: 'building', hours: 2.4, w: 0.8, d: 0.55, keeps: 45, roles: { sides: { need: 5, is: s => (s.flat && !s.hard ? s.flat : 0), counts: s => (s.stiff ? 1 : 0.7), miss: 'Everything falls out between the parts. There are only gaps.' }, lace }, works: 'It has a bottom, four sides and a lid. The inside stays dark and dry.' },
  'drying rack': { by: ['tie', 'lean', 'hang', 'stack', 'weave', 'spread'], idea: /\b(rack|frame|stand|sticks|poles|place|spot|something|somewhere) (for|to|where) (\w+ ){0,4}(dry|dries|drying|hang|hangs|hanging|smoke|smoking)\b|\bto hang (\w+ ){1,3}(to dry|on)\b/, skill: 'building', hours: 1, w: 1.15, d: 0.6, keeps: 6, roles: { legs: { ...stand(3), miss: 'It bends down to the ground, and nothing can hang from it.' }, lace: laces(2) }, works: 'It stands high, and the wind goes through it from all sides.' },
  line: { by: ['hang', 'tie', 'lean', 'spread'], fixed: true, skill: 'building', hours: 0.3, w: 1.5, d: 0.1, keeps: 8, roles: { line: { need: 1, is: s => (s.bend && s.bend >= 1 ? Math.min(1, s.bend / 1.3) : 0), counts: s => (s.bend! > 1 ? 1 : 0.5), miss: 'It tears as soon as something hangs on it.' } }, works: 'It goes from one side to the other under the roof, and it does not give way when you pull at it.' },
  'cold pit': { by: ['stack', 'spread', 'lean', 'tie', 'press'], fixed: true, skill: 'building', hours: 1, w: 1.9, d: 1.9, keeps: 30, roles: { lid: { need: 6, is: s => Math.max((s.flat ?? 0) >= 0.7 && (s.long ?? 0) >= 0.6 ? 1 : 0, leg(s)), counts: s => ((s.long ?? 0) < 0.6 ? 0.5 : (s.flat ?? 0) >= 0.7 ? 1.5 : 1), miss: 'It does not reach from one side of the hole to the other, and falls in.' } }, works: 'The lid lies over the hole from side to side. The air under it is cool and still, and it is dark in there.' },
  storehouse: { by: ['tie', 'stack', 'hit', 'lean', 'dig'], skill: 'building', fixed: true, hours: 9, w: 1.4, d: 1.1, keeps: 80, roles: {
    posts: { need: 4, is: s => ((s.flat ?? 0) >= 0.7 ? 0 : beam(s)), counts: () => 1, miss: 'It bends as soon as something lies on it, and all of it leans to one side.' }, floor: { ...plate(4), miss: 'All that lies there falls through to the ground.' },
    sides: { need: 10, is: s => ((s.long ?? 0) >= 0.5 && ((s.stiff ?? 0) > 0.5 || (s.flat ?? 0) >= 0.7) ? 1 : 0), counts: s => ((s.flat ?? 0) >= 0.7 ? 3 : (s.long ?? 0) >= 0.9 ? 2 : 1), miss: 'The wind goes through it, and things fall out at the sides.' },
    cover: { need: 8, is: roofing, counts: s => (s.flat && s.stiff ? 1.6 : 1), miss: 'The rain falls into it from above.', poor: 'The roof is thin. There are places where the light comes through.' }, lace: laces(3) }, works: 'It stands on its posts, high over the wet ground, with a floor, sides and a roof. The inside is dry.' },
  latrine: { by: ['dig'], idea: /\b(hole|pit)\b/, fixed: true, skill: 'building', hours: 1.6, w: 1, d: 1, tool: 'dig', roles: { screen: { need: 8, is: s => (s.long && s.stiff ? 1 : 0), counts: s => ((s.long ?? 0) < 0.6 ? 1 : 2), miss: '', may: true } }, works: 'The hole is deep and has straight sides.' },
  'garden bed': { by: ['dig'], idea: /\b(plant|plants|planting|grow|grows|growing|seeds?|sow|sowing|vegetables|crops?)\b|\b(turn|loosen|dig over|break up) (over |up )?(the )?(soil|earth)\b|^(?!.*\b(keep\w*|store\w*|cool|cold|fresh|dry|cook\w*)\b).*\b(patch|plot|place|spot|row|bed) for (my |the |some )?(carrots?|roots?|beans?|tomato(es)?|pumpkins?|cabbages?|onions?|potato(es)?|herbs?|berries|flowers?)\b|\bput (the |my |some )?(carrots?|roots?|beans?|onions?|potato(es)?|herbs?|flowers?) (back )?(in|into) the (ground|earth|soil)\b/, fixed: true, skill: 'gardening', hours: 1.8, w: 1.7, d: 1.3, tool: 'dig', roles: {}, works: 'The grass is gone here, and the earth is dark and loose.' },
  'drawing board': { by: ['tie', 'lean', 'hit', 'stack'], idea: /\b(draw|drawing|paint|painting)\b/, skill: 'building', hours: 1.4, w: 0.9, d: 0.7, roles: { top: { need: 1, is: s => (s.flat && !s.hard ? s.flat : 0), counts: s => (s.stiff ? 1 : 0.5), miss: 'There is no flat side on it.' }, legs: stand(1.5), lace }, works: 'The flat side stands upright in front of you.' },
  fence: { by: ['tie', 'weave', 'hit', 'dig', 'stack'], idea: /\b(keep|animals) (\w+ )?out\b/, skill: 'building', hours: 1.4, w: 1.6, d: 0.16, roles: { posts: stand(3), lace }, works: 'It stands in a line, and it does not fall when you push it.' },
  'bird house': { by: ['tie', 'hit', 'stack'], idea: /\b(birds?)\b/, skill: 'building', hours: 1.4, w: 0.26, d: 0.26, roles: { sides: { need: 2, is: s => (s.flat && !s.hard ? s.flat : 0), counts: s => (s.stiff ? 1 : 0.6), miss: 'It has no walls. The wind blows right through it.' }, post: stand(1), lace }, works: 'It is a small house on a pole, with a round hole in front.' },
  lantern: { by: ['tie', 'hang', 'press', 'burn'], idea: /\b(light|shine|glow)\b/, skill: 'crafting', hours: 1, w: 0.3, d: 0.3, roles: { post: stand(1), light: { need: 2, is: s => (s.sticky && s.burns ? 1 : 0), counts: () => 1, miss: 'What is at the end of it falls off when you move it. Nothing there would burn for long.' }, lace }, works: 'The resin burns slowly at the top of the pole, with a small yellow light.' },
  'wind chime': { by: ['hang', 'tie'], idea: /\b(sound|music|rings?|ringing)\b/, skill: 'crafting', hours: 1, w: 0.62, d: 0.3, roles: { bells: { need: 3, is: s => (s.hard && !s.tool ? 1 : 0), counts: () => 1, miss: 'It moves in the wind and makes no sound.' }, post: stand(1), lace: laces(2) }, works: 'The wind moves the stones, and they ring against each other.' },
  swing: { by: ['tie', 'hang'], skill: 'crafting', hours: 1.2, w: 0.8, d: 0.62, seat: 0.36, roles: { seat: { ...plate(1), miss: 'You slide off it at once.' }, rope: { need: 4, is: s => ((s.bend ?? 0) > 1 ? 1 : (s.bend ?? 0) >= 1 ? 0.6 : 0), counts: s => (s.bend! > 1 ? 2 : 1), miss: 'It tears when you put your weight on it.' } }, works: 'It hangs from the branch, and it carries you.' },
  bridge: { by: ['stack', 'spread', 'tie', 'lean'], idea: /\b(cross|over the (water|stream))\b/, skill: 'building', hours: 4, w: 0.86, d: 4.8, tool: 'cut', roles: { long: { need: 8, is: s => (s.heavy && s.stiff ? 1 : 0), counts: s => (s.heavy! >= 1 ? 2 : 1), miss: 'It sinks into the water before it reaches the other side.' }, lace: laces(3) }, works: 'It lies from bank to bank, and it carries you.' },
  sign: { by: ['tie', 'hit', 'dig', 'lean'], idea: /\bwords\b/, skill: 'building', hours: 0.8, w: 0.8, d: 0.14, roles: { top: { need: 1, is: s => (s.flat && !s.hard ? s.flat : 0), counts: s => (s.stiff ? 1 : 0.6), miss: 'There is no flat side on it for a mark.' }, legs: stand(1), lace }, works: 'The flat side stands where everybody can see it.' },
  'flower box': { by: ['tie', 'hit', 'stack'], idea: /\bflowers?\b/, skill: 'building', hours: 1.4, w: 0.95, d: 0.4, roles: { sides: { need: 3, is: s => (s.flat && !s.hard ? s.flat : 0), counts: s => (s.stiff ? 1 : 0.6), miss: 'The earth runs out between the parts.' }, lace }, works: 'It is long and low, full of earth, and small flowers stand in it.' },
  'stone basin': { by: ['stack', 'press', 'spread'], idea: /\b(hold|holds|keep|keeps|catch) (the |some )?(rain ?)?water\b/, skill: 'building', hours: 1.6, w: 0.62, d: 0.62, roles: { stones: { need: 5, is: s => (s.hard && s.heavy && s.heavy > 0.5 ? 1 : 0), counts: () => 1, miss: 'It does not keep its form.' }, seal: { need: 2, is: s => (s.sticky ? 1 : 0), counts: () => 1, miss: 'The water runs out between the stones, and in a moment it is empty.' } }, works: 'The stones stand in a ring, and there is no gap between them. The rain that falls into it stays.' },
  'bed of leaves': { by: ['spread', 'stack', 'press', 'weave'], idea: /\b(sleep|soft|lie|lying|warm place)\b/, skill: 'building', hours: 0.4, w: 1.4, d: 0.7, roles: { soft: { need: 6, is: s => (s.soft && !s.food ? s.soft : 0), counts: () => 1, miss: 'It is hard, and each edge presses into you.' } }, works: 'It is thick and soft. The cold of the ground does not come through it.' },
  /** Anything else that holds together. It has the name that he gives it. */
  figure: { by: ['stack', 'tie', 'lean', 'press', 'hang', 'hit', 'spread'], skill: 'crafting', hours: 0.8, w: 0.5, d: 0.5, roles: { body: { need: 3, is: s => (s.food || s.tool ? 0 : (s.heavy ?? 0) > 0.5 || (s.sticky ?? 0) > 0.5 ? 1 : s.stiff ? 0.8 : 0.3), counts: () => 1, miss: 'It falls over at once.' } }, works: 'It stands there and does not fall.' },
  /** What he puts together with an idea that no other form fits. No act leads here by itself: see own.ts. */
  own: { by: [], skill: 'crafting', hours: 0.8, w: 0.6, d: 0.6, seat: 0.14, roles: {}, works: 'It holds together.' },
} satisfies Record<string, Form>
export type FormName = keyof typeof FORMS
export const form = (what: FormName): Form => FORMS[what]
export const FORM_NAMES = Object.keys(FORMS) as FormName[]
/** How much ground a thing takes, in square metres, and a part of a home as much as the whole home. So one can say which of some things is the largest. */
export const groundOf = (t: { what?: unknown }): number => { const f = FORMS[t.what as FormName] as Form | undefined, all = f?.part === 'house' ? FORMS.floor : f?.part === 'shelter' ? FORMS.frame : f; return all ? all.w * all.d : 0 }
export const STEADY: Partial<Record<FormName, true>> = { frame: true, cover: true, post: true, beams: true, floor: true, wall: true, roof: true, door: true, steps: true }

/** The material in one role of a thing: what it mostly is, how much of the need is there, and how good it is. parts: how many of each material. */
export type Matter = { of: string; n: number; has: number; need: number; fit: number; parts?: Record<string, number> }
export const partsOf = (m: Matter): Record<string, number> => m.parts ?? (m.of ? { [m.of]: m.n } : {})
export type Mix = Record<string, Matter>
export type Have = Record<string, number>

/** How the things he took go into the roles of a form. short: the first role with nothing in it. used: what it takes away. */
export function fill(f: Form, have: Have, into: Mix = {}, kept: Have = {}): { mix: Mix; used: Have; short?: string; tool?: string } {
  const mix: Mix = {}, used: Have = {}, left = { ...have }
  let short: string | undefined, tool: string | undefined
  for (const [name, r] of Object.entries(f.roles)) {
    const was = into[name], m: Matter = was ? { ...was } : { of: '', n: 0, has: 0, need: r.need, fit: 0 }
    const good = Object.keys(left).filter(k => left[k]! > 0 && r.is(stuff(k)) > 0).sort((a, b) => Number(b === m.of) - Number(a === m.of) || r.is(stuff(b)) - r.is(stuff(a)))
    for (const k of good) {
      const s = stuff(k), one = r.counts?.(s) ?? 1, n = Math.min(left[k]!, Math.ceil((r.need - m.has) / one - 1e-9))
      if (n <= 0) continue
      const add = Math.min(r.need - m.has, n * one)
      m.fit = (m.fit * m.has + r.is(s) * add) / (m.has + add)
      m.parts = { ...partsOf(m), [k]: (partsOf(m)[k] ?? 0) + n }
      if (!m.of || add > m.has) m.of = k
      m.has += add; m.n += n; left[k]! -= n
      if (r.stays) { tool = k; kept[k] = n } else used[k] = (used[k] ?? 0) + n
      if (r.stays) break
    }
    if (!m.has && !r.may && !short) short = name
    if (m.has && !r.stays) mix[name] = m
  }
  return { mix, used, ...(short && { short }), ...(tool && { tool }) }
}
/** What goes into a part, in plain words. Each thing that is named here fits there: a test says so. A name with its form counts before the name alone. */
const TAKES: Record<string, string> = {
  ridge: 'a long, strong pole or log', lean: 'sticks or poles', cover: 'reeds, long grass, ferns or bark', post: 'poles or logs', long: 'poles or logs', lace: 'vines or rope', rafters: 'sticks or poles',
  'wall body': 'logs, boards, bark, stones or sticks', fill: 'clay', floor: 'boards, flat stones or poles', leaf: 'boards or bark', step: 'flat stones, logs or stones', soft: 'long grass, ferns or leaves', legs: 'sticks or poles', posts: 'sticks or poles', 'bed frame': 'poles or boards',
  'line line': 'a rope or vines', lid: 'boards, poles or sticks', 'storehouse posts': 'poles or logs', 'storehouse floor': 'boards, bark or poles', 'storehouse sides': 'sticks, poles or boards', top: 'boards, bark or flat stones', 'drawing board top': 'boards or bark', 'sign top': 'boards or bark', sides: 'boards or bark', 'fish trap weave': 'reeds, vines or sticks', light: 'lumps of resin', bells: 'stones', seat: 'boards, bark or flat stones', rope: 'ropes or vines', stones: 'stones', seal: 'clay or resin', body: 'stones, clay or wood', screen: 'sticks or poles',
  // for the paws
  head: 'a sharp stone', handle: 'a stick', point: 'a sharp stone', shaft: 'a pole or a log', 'digging stick shaft': 'a stick or a pole', core: 'a dark smooth stone', hammer: 'a stone', wood: 'a stick or a pole', 'board wood': 'a log', edge: 'a sharp stone or an axe', 'basket weave': 'vines, reeds or long grass', fibre: 'vines, long grass or reeds', clay: 'clay', berries: 'berries', strands: 'bark, vines, long grass or reeds', threads: 'balls of thread', cloth: 'pieces of cloth', seam: 'vines, rope or thread', weave: 'long grass or reeds', 'pillow cloth': 'cloth',
}
export const takes = (what: FormName, role: string): string => TAKES[`${what} ${role}`] ?? (role === 'lace' && grows('sense') ? 'vines, rope or long grass' : TAKES[role]) ?? 'something else'
/** Says that a kind of part is not there: "There is no stick in it." */
export const noneOf = (words: string) => `There ${/^(an? |(clay|cloth|bark|resin)\b)/.test(words) ? 'is' : 'are'} no ${words.replace(/^an? /, '').replace(/ or an? /g, ' or ')} in it.`
/** How much is missing, in words. part: 0 to 1, what is there. */
export const missing = (part: number) => (part >= 0.75 ? 'Only a little is missing' : part >= 0.35 ? 'A good part is missing' : 'Most of it is missing')
/** How much of it can be done with what is there, 0 to 1. */
export const share = (f: Form, mix: Mix) => Math.min(1, ...Object.entries(f.roles).filter(([, r]) => !r.may && !r.stays).map(([k, r]) => (mix[k]?.has ?? 0) / r.need))
/** How good its material is, 0 to 1. */
export function goodness(f: Form, mix: Mix): number {
  const on = Object.entries(f.roles).filter(([k, r]) => !r.stays && !r.may && mix[k]).map(([k]) => mix[k]!.fit)
  return on.length ? on.reduce((a, b) => a + b) / on.length : 0.8
}

/**
 * The names of things in his words, as whole words. A roof, a shelter and a bed can be more than one form: what stands there and what he holds decide which.
 * A longer name wins over a shorter one inside it: a flower box is no box.
 */
/** What he calls a shelter of leaning sticks. */
export const SHELTER = 'shelters?|tent|lean to|den|hideout|(row of )?leaning (sticks|poles)|(sticks|poles) (that lean|leaning)'
/** Wood for later, that shall become no thing. */
export const FOR_LATER = /\b(pile|heap|firewood|tinder|store|spare|supply|dry (wood|grass|sticks)|(keep|stay)s? \w* ?dry|wood for)\b/i
type Named = FormName | 'some roof' | 'some shelter' | 'some bed' | 'some blanket' | 'some cloak'
const NAMED: [Named, string][] = [
  ['stone axe', '(stone )?(axe|axes|hatchet|hammer)'], ['spear', 'spears?|harpoon|lance'], ['fish trap', '(fish(ing)? )?traps?|(fish(ing)? )cage|cage (for|to catch) (the |some |a )?fish|fishing basket'], ['rope', 'ropes?|cord|string|twine|strap|fishing line'], ['thread', '(ball of |balls of )?(thread|threads|yarn)'], ['cloth', '(pieces? of |sheet of )?(cloths?|fabric|textile|linen)'], ['pillow', CLOTHS.pillow],
  ['sharp stone', 'sharp (stones?|edge|piece|flake|flint)|knife|blade|flake|cutter|edge'], ['board', 'boards?|planks?|shingles?'], ['digging stick', 'digging (stick|tool)|(sharp|pointed) (stick|pole)|digger|spade|shovel'],
  ['shavings', '(wood )?shavings?|(thin )?curls? of wood|(wood ?)?chips|splinters?'],
  ['basket', 'baskets?|bag|sack|net|pouch|backpack'], ['soft pot', '(clay |cooking )?(pots?|bowls?|cups?|jars?|jug|vessel|pan|mug|plates?|dish)'], ['berry colour', '(berry )?(colou?rs?|paint|ink|dye|juice)'],
  ['drying rack', '(fish |food |herb |meat )?(drying|smoking|smoke|fish|herb|food) ?(rack|frame|stand)s?|racks? (for|to) (\\w+ ){0,2}(dry|drying|smoke|smoking|fish|herbs|meat|food|hang|hanging)( \\w+)?'], ['line', '(drying|washing|clothes|hanging|storage) ?lines?'],
  ['storehouse', '(store|storage|food) ?(houses?|huts?|sheds?|rooms?)|granary|pantry|larder|sheds?|(small|little) (house|hut) (on (posts|legs|stilts) )?for (my |the |all )?(\\w+ )?(stores|supplies|food|storage)'],
  ['some shelter', SHELTER], ['some roof', 'sides? of (the |a |my )?roof|roofs?|roofing|thatch|rafters?|(?<!to )covers?|covering'],
  ['post', '(corner )?(posts?|pillars?|columns?)'], ['beams', 'beams?|cross ?beams?'], ['door', 'doors?|gate'], ['steps', 'steps?|stairs?'], ['floor', 'floors?|platform'], ['wall', 'walls?|(?<!on )(?<!side by )(the )?(open )?sides?(?! by side)(?! of (the |a |my )?roof)'],
  ['workbench', 'work ?(bench|table)|(bench|table) to work'], ['table', 'tables?|desk'], ['chair', 'chairs?|stools?|seats?'], ['bench', 'bench(es)?'], ['shelf', 'shel(f|ves)|rack'], ['box', '(storage )?(box|boxes|chest|crate|container)'],
  ['latrine', 'latrine|toilet|privy|outhouse'], ['garden bed', '(garden|flower|vegetable|seed|planting) ?(beds?|plot|patch|rows?)|gardens?|field|bed for (my |the |some )?(seeds|plants|vegetables)'], ['drawing board', 'drawing board|board to (draw|paint) on|easel|canvas'],
  ['fence', 'fences?|fencing|railing'], ['bird house', 'bird ?(house|box|home)|nest(ing)? box|(house|home|box) for (a |the |some )?(small |little )?birds?'], ['lantern', 'lanterns?|lamp|torch'], ['wind chime', '(wind ?)?chimes?|bells?'], ['swing', 'swing'],
  ['bridge', 'bridge|crossing'], ['sign', 'signs?|signpost'], ['flower box', 'flower ?(box|pot)|planter|(box|pot) for (the |some |my )?flowers'], ['stone basin', '(stone |water )?(basin|trough|tub)|bird ?bath|bath|(?<=\\b(a|the|my) )well'],
  ['some bed', 'beds?(?! of (stones?|earth|soil|clay))|mattress|mats?|rugs?|carpet|bedding|nests?|bed of \\w+'], ['some blanket', `(cloth )?(${CLOTHS.blanket})|covers? (for (the night|me|my body|sleeping)|over me)`], ['some cloak', `(rain|cloth )?(${CLOTHS.cloak})|${WRAP}`], ['figure', 'statues?|figures?|towers?|cairn|sculpture|fire ?(place|ring|pit)|hearth|(ring|circle) of (flat |round |smooth )?stones'],
]
const NAMES_OF = NAMED.map(([what, r]) => [what, new RegExp(`\\b(${r})\\b`, 'g')] as const)
const PART = /\b(for|by|near|beside|besides|around|round|next|at|in|inside|into|on|onto|to|of|over|under|above|below|behind|with|from|that|which|where|so|against|between|across|outside|because|before|after|when|and|or)\b/g
const MAKES = /\b(i|we|want|try|trying|will|would|like|see|if|can|could|it|is|be|make|making|build|building|put|maybe|this|the|a|an|my|now|first|here|just|go|going|get|start|begin|finish|become|becomes)\b/g
/** The things that his words name. first: he means to make this one. The others are only told with it, as "by the fire" or "for the garden". */
export function namesIn(idea: string): { what: Named; first: boolean }[] {
  const words = idea.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim(), all: { what: Named; from: number; to: number }[] = []
  for (const [what, r] of NAMES_OF) for (const m of words.matchAll(r)) all.push({ what, from: m.index, to: m.index + m[0].length })
  const own = all.filter(a => !all.some(b => b !== a && b.from <= a.from && b.to >= a.to && b.to - b.from > a.to - a.from)).sort((a, b) => a.from - b.from)
  // "To make a table by the bed": the first part that says more than "make" is what he means. In it the last name counts, as in "a garden fence".
  const cuts = [...words.matchAll(PART)].map(m => m.index).filter(i => !own.some(o => o.from < i && o.to > i)), parts = [0, ...cuts].map((from, i) => ({ from, to: cuts[i] ?? words.length }))
  const says = parts.find(p => words.slice(p.from, p.to).replace(PART, ' ').replace(MAKES, ' ').trim()), inPart = (p: { from: number; to: number }) => own.some(o => o.from >= p.from && o.from < p.to)
  // "Wrap the vine round the stick to make an axe": the thing comes after "to make".
  const main = says && !inPart(says) ? parts.find(p => /^to (make|build|form|get|become|have)\b/.test(words.slice(p.from, p.to)) && inPart(p)) ?? (/\b(twist(ed)?|spin|spun|turn(ed)?|weave|woven|knit(ted)?|sew|sewn|stitch|braid(ed)?|plaited|wound|work(ed)?|roll(ed)?|made|formed|shaped) /.test(words.slice(says.from, says.to)) ? parts.find(p => /^into /.test(words.slice(p.from, p.to)) && inPart(p)) : undefined) ?? says : says, isFirst = (o: { from: number }) => !!main && o.from >= main.from && o.from < main.to
  return [...own.filter(isFirst).reverse().map(o => ({ what: o.what, first: true })), ...own.filter(o => !isFirst(o)).map(o => ({ what: o.what, first: false }))]
}

/** Words with "frame" that say nothing of what it is for: how it is, what it is made of, and that it stands. */
const PLAIN_FRAME = /\b(frames?|framework|small|big|large|strong|stronger|firm|simple|good|new|first|wooden|sticks?|poles?|logs?|branch(es)?|vines?|rope|reeds?|ferns?|leaves|long|grass|bark|lean(s|ing)?|stands?|standing|holds?|tie[ds]?|bound|together|up|upright|one|two|three|all|them|as|with|of|not|fall|does|do|no|more)\b/g
/** Is the frame in his words the one of a shelter? A frame is a part of many things: of a tray, a net or a door. So he speaks of a shelter with it, or he says nothing of what it is for. */
export function shelterFrame(words: string): boolean {
  const t = words.toLowerCase().replace(/[^\p{L}]+/gu, ' ')
  if (!/\bframe(s|work)?\b/.test(t) || namesIn(t).some(o => o.first && !['some shelter', 'some roof', 'wall'].includes(o.what))) return false
  return /\b(shelter|lean to|leaning|roof|cover|hut|house|home|cabin|den|tent)\b|\b(hide|sleep) (in|under)\b|\bover (me|my head|my bed)\b|\b(rain|wind)\b/.test(t) || (!/\bround\b/.test(t) && !t.replace(PLAIN_FRAME, ' ').replace(PART, ' ').replace(MAKES, ' ').trim())
}
/** What he wears has the rain in its words too. */
const WEARS = /\b(hats?|hood|umbrella|parasol|gloves?|mittens?|socks?|shoes?|boots?|scarf|helmet|crown|mask)\b/
/** His words for a shelter of sticks that lean, and for its parts. */
const LEAN_TO = /\b(shelter|lean to|leaning (sticks|poles)|row of (\w+ )?sticks)\b/

/** His words for the one or the other, when his shelter and his house stand side by side. A beam of the shelter and a place beside it are no house and no shelter. */
const OF_SHELTER = new RegExp(`\\b(${SHELTER}|sticks)\\b`), OF_HOUSE = /\b(house|hut|cabin|posts?|beams?|rafters?|corners?)\b/, ITS_WOOD = new RegExp(`\\b(beams?|posts?|rafters?) (of|on|in|under) ((the|my|our) )?(${SHELTER})\\b`, 'g'), BY_ONE = new RegExp(`\\b(beside|by|near|next to|outside|outside of) ((the|my|our) )?(${SHELTER}|house|hut|cabin|posts?)\\b`, 'g')
const spoken = (t: string) => t.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()
function whose(idea: string, on: string): 'shelter' | 'house' | undefined {
  const [words = '', at = ''] = [idea, on].map(t => spoken(t).replace(ITS_WOOD, 'shelter').replace(BY_ONE, ' '))
  if (/\b(posts?|beams?|rafters?|corners?)\b/.test(at) || OF_HOUSE.test(words)) return 'house'
  return OF_SHELTER.test(words) || OF_SHELTER.test(at) || /\bcovers?\b/.test(at) ? 'shelter' : OF_HOUSE.test(at) ? 'house' : undefined
}
/** He mends something, and makes nothing new. */
const MENDING = /\b(mend\w*|repair\w*|patch\w*|fix\w*|holes?|gaps?|thin|thicker|worn|torn|leak\w*)\b/
/** What he lays on the beams or ties over them. "Between the beams" and "down from the beams" is a wall. */
const ON_BEAMS = /\b(on|onto|over|across|along|to|top of) ((the|my|both|all) )*(beams?|rafters?)\b/, OFF_BEAMS = /\b(between|below|under|beneath|against|from|down)\b/

/**
 * What comes of it. The act and the material decide first: only a form that this act can make of this stuff is possible. His idea chooses between those: the thing that he names, then looser words.
 * undefined: nothing comes of it, and he is told what the stuff did. near: the parts of homes and the things that stand beside him.
 * roof: a part of the roof of the house is there. under: he stands in his shelter.
 * Only with "home", see which.ts: shelter: this goes to his shelter, so a beam in his words is the one of the shelter, and no house is meant. other: he names a thing that is no shelter.
 */
export function meant(action: Action, have: Have, idea: string, on: string, near: { frame: boolean; frameOpen?: boolean; cover: boolean; posts: number; beams: boolean; roof?: boolean; under?: boolean; wall: boolean; water: boolean; tree: boolean; shelter?: boolean; other?: boolean }): FormName | undefined {
  const can = (n: FormName) => form(n).by.includes(action), kinds = Object.keys(have), any = (f: (s: Stuff) => unknown) => kinds.some(k => f(stuff(k)))
  const full = (n: FormName) => !fill(form(n), have).short
  /** Enough of it is right that what he sees afterwards is about this stuff. */
  const partly = (n: FormName) => { const { mix, tool } = fill(form(n), have); return !!tool || Object.keys(mix).length > 0 || (n !== 'post' && Object.values(form(n).roles).filter(r => !r.may && !r.stays).length === 1 && !form(n).part) }
  const words = idea.toLowerCase(), at = on.toLowerCase(), leanTo = LEAN_TO.test(`${words} ${at}`.replace(/-/g, ' ')) && (!near.posts || (near.frame && near.posts < 4)) && !/\b(posts?|house|corner)\b/.test(`${words} ${at}`) // "the top beam of the shelter" is the pole on which its sticks lean, and no part of a house
  const one = near.shelter ? 'shelter' : whose(idea, on), up = near.posts >= 4 ? !near.frame || one !== 'shelter' : (near.posts > 0 && (!near.frame || /\b(house|hut|cabin|posts?|corner)\b/.test(`${words} ${at}`))) // one post beside his shelter carries nothing yet: his words for a roof and a wall mean the shelter, until he speaks of the house
  const said = namesIn(idea).length || !near.beams || !/\b(roof|rafters?)\b/.test(at) ? namesIn(idea) : namesIn(on), names = said.filter(o => !(leanTo && o.what === 'beams') && !(have[o.what] && !(o.what in FORMS && full(o.what as FormName))) && !(o.what === 'beams' && (near.beams || near.shelter)) && !(o.what === 'post' && near.posts >= 4)) // what stands there already, and "the sharp stone on the stick": what he holds is not what he makes
  const house = (/\b(house|home|hut|cabin)\b/.test(words) && !names.some(o => o.what === 'bird house')) || (!near.shelter && !names.some(o => o.first) && /\b(posts?|beams?|house|corner)\b/.test(at) && !leanTo)
  const leafy = any(s => roofing(s) > 0), clay = kinds.length > 0 && kinds.every(k => (stuff(k).sticky ?? 0) > 0.5 && stuff(k).sticky! < 1), upright = any(s => form('post').roles.post!.is(s)), sticks = any(s => leg(s) > 0), soft = any(s => s.soft && !s.food)
  // "The roof" can be the one of the shelter or the one of the house. The house has one only where beams lie, and grass lies there only on wood.
  const high = up && (one === 'house' || !near.frame || (near.beams && (MENDING.test(words) ? !!near.roof && !near.under : !!near.roof || sticks)))
  if (words && bedSides(idea, on) && !near.posts && !near.wall && !full('bed') && !kinds.every(k => stuff(k).soft)) return undefined // loose leaves hold nothing up: see #sides in trying.ts
  if (/\bbundle\b/.test(words) && action === 'tie') return undefined
  if (WEARS.test(words) && !names.some(o => o.first) && !/\b(shelter|roof|sticks|house)\b/.test(`${words} ${at}`)) return undefined // "a hat that keeps the rain off" is no roof
  // Sticks and poles that he brings to a shelter with open places go into it, whatever he calls that work.
  if (near.frameOpen && !(near.frame && leafy) && !up && can('frame') && sticks && (/\b(shelter|lean to|leaning|hut|den)\b/.test(`${words} ${at}`) || /\bframe\b/.test(at) || shelterFrame(words))) return 'frame'
  if (near.frame && kinds.length > 0 && kinds.every(k => leg(stuff(k)) > 0) && !up && ['stack', 'lean', 'tie', 'hang'].includes(action) && /\b(gaps?|holes?|opening|open side|close)\b/.test(words)) return 'frame' // he closes the shelter with sticks
  // Sticks that lean on a strong one are a shelter, also when he calls it a hut or a wall against the wind. A house stands on posts.
  if (!near.posts && !near.frame && can('frame') && full('frame') && fill(form('frame'), have).mix.lean!.has >= 4 && ['lean', 'stack', 'tie'].includes(action) && (house || /\bwind ?(break|shield|screen)\b/.test(words) || names.some(o => o.first && o.what === 'wall')) && names.every(o => !o.first || ['wall', 'some roof', 'some shelter'].includes(o.what))) return 'frame'
  // "The left half of the roof, poles laid across the beams": left is a side of the roof, and no wall. Without beams he hears what is missing.
  if (names.some(o => o.what === 'some roof') && !names.some(o => o.what !== 'some roof' && o.what !== 'beams' && o.what !== 'post' && (o.first || o.what === 'wall')) && !(names.some(o => o.first && o.what === 'beams') && !near.beams) && (!near.frame || high) && !/\b(under|below|beneath) ((the|my|a) )?roof\b/.test(words) && !clay && can('roof') && (near.beams || near.posts >= 4)) return near.beams || !can('beams') || !full('beams') ? 'roof' : 'beams'
  const roofs = near.frame && !near.cover && leafy && !have.cloth && can('cover') && (/\b(shelter|roof|sticks|frame|lean to|den)\b/.test(at) || (/\b(on|over|onto|across|for) (the |my )?(leaning )?(shelter|roof|sticks|frame|lean to|den)\b/.test(words))) // a blanket on the open shelter is its cover
  // Wood or grass that he lays on the beams is the roof, whatever he calls it. Between the beams and the ground is the wall. More beams go nowhere.
  if (near.beams && up && !clay && !said.some(o => o.first && o.what !== 'beams' && !have[o.what])) {
    const wood = kinds.some(k => leg(stuff(k)) > 0 || roofing(stuff(k)) > 0) && kinds.every(k => leg(stuff(k)) > 0 || roofing(stuff(k)) > 0 || binds(stuff(k)) > 0), where = `on ${spoken(on).replace(/^(on|onto|over|across|to) /, '')} . ${spoken(idea)}`
    if (said.some(o => o.first && o.what === 'beams') && can('beams') && full('beams')) return 'beams'
    if (wood && can('roof') && ON_BEAMS.test(where) && !OFF_BEAMS.test(where) && !/\b(walls?|sides?|wind)\b/.test(where)) return 'roof'
  }
  let lost = false // he named a thing that cannot come of this act and this stuff
  if (words) {
    // A bed is soft stuff in a heap, or poles that are tied. Sticks that lean round a bed are a frame.
    const bed = (): FormName => (can('bed') && (full('bed') || (any(s => beam(s) > 0) && any(s => binds(s) > 0))) ? 'bed' : soft ? 'bed of leaves' : sticks && action === 'lean' ? 'frame' : 'bed of leaves')
    const roof = (): FormName => (near.beams && high ? 'roof' : near.frame && !high && (leafy || !can('frame')) ? 'cover' : high || (house && one !== 'shelter') ? 'roof' : sticks || !leafy ? 'frame' : 'cover')
    const shelter = (): FormName => (near.frame && leafy ? 'cover' : sticks || !leafy ? 'frame' : 'cover')
    const twists = can('rope') && !full('line') && kinds.length > 0 && kinds.every(k => fibre(stuff(k))) // long grass alone is no line yet: it becomes a rope first
    const cloth = (k: 'blanket' | 'cloak'): FormName => (have.cloth && !/\b(woven|grass|reeds?)\b/.test(words) ? `cloth ${k}` : `woven ${k}`), over = /\b(over|cover|covers|covering|round|around) (me|myself|my (body|back|shoulders|legs|fur))\b/.test(words)
    const is = (n: Named): FormName => (roofs && (n === 'some blanket' || n === 'some cloak') ? 'cover' : n === 'some blanket' && !have.cloth && (!can(cloth('blanket')) || (sticks && !leafy)) ? (soft ? bed() : shelter()) : n === 'some blanket' || (n === 'some bed' && over && can('woven blanket')) ? cloth('blanket') : n === 'some cloak' ? cloth('cloak') : n === 'some bed' ? bed() : n === 'some roof' ? roof() : n === 'some shelter' ? shelter() : n === 'wall' && near.frame && !up && leafy && !sticks && can('cover') ? 'cover' : n === 'beams' && !full('beams') && full('post') && can('post') ? 'post' : n === 'shelf' && !/\bshel(f|ves)\b/.test(words) && can('drying rack') && (airs(words) || (!full('shelf') && full('drying rack'))) ? 'drying rack' /* food hangs on such a rack. With only sticks nothing lies on it */ : n === 'line' && twists ? 'rope' : n === 'box' && !can('box') && can('basket') ? 'basket' /* a woven container */ : n)
    const first = names.filter(o => o.first).map(o => is(o.what)).filter(can)
    if (!names.some(o => o.first) && twists && /\blines?\b/.test(words)) return 'rope'
    if (near.posts >= 4 && !near.beams && can('beams') && upright && /\b(on|over|across)\b.*\bposts?\b/.test(words) && !first.some(n => n !== 'post')) return 'beams'
    if (!names.some(o => o.first)) { // he only says where it goes: over the posts, over the beams, into the opening
      const where = `${words} ${at}`
      if (near.posts >= 4 && !near.beams && can('beams') && upright && any(s => binds(s) > 0) && /\bposts?\b/.test(where)) return 'beams'
      if (near.beams && can('roof') && leafy && !clay && /\b(beams?|rafters?)\b/.test(where)) return 'roof'
      if (near.posts >= 2 && can('wall') && full('wall') && /\bbetween\b.*\bposts?\b/.test(where)) return 'wall'
      if (near.posts >= 4 && near.wall && can('door') && !clay && full('door') && /\b(opening|entrance|way in)\b/.test(where)) return 'door'
    }
    const own = first.find(full) ?? first.find(n => partly(n) || (n === 'cover' && leafy) || form(n).part === 'house')
    if (own) return own
    lost = names.some(o => o.first)
    // Then the words that only say what it is for. Here it must really become one. What stands beside it, or what it is for, is not what he makes.
    const some = (n: FormName) => can(n) && full(n) && (form(n).part !== 'house' || near.posts > 0) && Object.entries(form(n).roles).every(([k, r]) => r.may || r.stays || (fill(form(n), have).mix[k]?.has ?? 0) >= 0.15 * r.need)
    if (!lost && !house) {
      if (action === 'dig' && upright && !/latrine|toilet/.test(words)) return 'post'
      if (form('drying rack').idea!.test(words) && some('drying rack')) return 'drying rack'
      if (some('frame') && shelterFrame(words)) return 'frame' // any other frame is a thing of his own, whatever it is for
      if (action !== 'cook' && toDry(words)) return undefined
      const other = /\bframes?\b/.test(words) ? undefined : FORM_NAMES.find(n => form(n).idea?.test(words) && some(n) && !(n === 'bridge' && /\b(raft|boat|ship|canoe)\b/.test(words)))
      if (!other && can('bridge') && partly('bridge') && /\b(way|walk|cross|logs?|poles?|trunk) (\w+ ){0,2}(over|across) (\w+ ){0,2}(water|stream|river)\b/.test(words)) return 'bridge'
      if (other) return other === 'woven blanket' && roofs ? 'cover' : other
      if (/\b(sleep|lie|lying)\b/.test(words) && soft && can('bed of leaves')) return 'bed of leaves'
    }
  }
  if (house && !(action === 'dig' && !kinds.length)) {
    if (action === 'dig' && upright) return 'post'
    if (near.beams && leafy && !clay) return 'roof'
    if (near.wall && clay) return 'wall'
    if (near.posts >= 4 && !near.beams && upright && action !== 'weave') return 'beams'
    if (near.beams || near.posts >= 2) return 'wall'
    if (upright && ['lean', 'hit', 'press'].includes(action)) return 'post'
    if (near.posts && sticks && !upright && ['tie', 'weave', 'stack', 'lean'].includes(action)) return 'wall'
    if (['spread', 'stack', 'tie'].includes(action)) return 'floor'
  }
  if (lost && ['tie', 'weave', 'stack', 'hang', 'dig', 'spread', 'press', 'lean'].includes(action)) return undefined
  // A thing that has a name, but that this land does not know: "a small bear", "a pair of shoes".
  const own = /^(an?|the|my|one|two|some|\w+s$)\b/.test(words) && !/\b((some|any)?thing|shape|form|lump|ball|bundle)\b/.test(words)
  if (own && clay && action === 'press' && full('figure')) return 'figure'
  if (/wall/.test(at) || (clay && near.wall && action === 'spread')) return 'wall'
  if (leafy && near.frame && ['spread', 'hang', 'weave', 'lean', 'stack'].includes(action) && !/ground|grass|floor/.test(at)) return 'cover'
  switch (action) {
    case 'dig': return upright ? 'post' : /\bgarden\b/.test(at) ? 'garden bed' : undefined // open earth is a garden only when he says so
    case 'lean': return any(leg) && !near.other ? 'frame' : undefined
    case 'spread': return any(s => s.soft && !s.food) ? 'bed of leaves' : clay ? undefined : any(s => (s.flat ?? 0) > 0.9 || (s.long ?? 0) >= 0.9) && !/\b(path|trail|road|track|way)\b/.test(words) ? 'floor' : undefined
    case 'press': return full('stone axe') ? 'stone axe' : full('spear') ? 'spear' : clay ? 'soft pot' : any(s => s.food && s.soft) ? 'berry colour' : any(s => s.soft && !s.food) && !any(s => s.sticky) ? 'bed of leaves' : undefined
    case 'stack': return any(s => s.soft && !s.food) && !any(s => s.stiff) ? 'bed of leaves' : full('figure') ? 'figure' : undefined
    case 'weave': return have.thread && kinds.every(k => stuff(k).spun) && full('cloth') ? 'cloth' : (any(s => s.long && s.bend) && full('basket')) || (have.vine && share(form('basket'), fill(form('basket'), have).mix) > 0.99) ? 'basket' : full('rope') ? 'rope' : 'basket'
    case 'tie': return full('stone axe') ? 'stone axe' : full('spear') ? 'spear' : near.posts >= 4 && !near.beams && upright ? 'beams' : any(s => s.sharp && s.sharp < 1) && any(s => s.long) ? 'stone axe' : !own && kinds.length && kinds.every(k => fibre(stuff(k))) ? 'rope' : undefined
    case 'hit': case 'cut': return any(s => (s.heavy ?? 0) >= 1 && s.stiff) ? 'board' : sticks && any(s => s.sharp || s.hard) && !/\b(short|shorter|half|halves|two|pieces|break|snap)\b/.test(words) ? 'digging stick' : any(s => s.food && s.soft) ? 'berry colour' : any(s => s.hard && !s.tool) && kinds.every(k => stuff(k).hard) ? 'sharp stone' : undefined
    case 'rub': return any(s => s.food && s.soft) ? 'berry colour' : any(s => s.long && s.stiff) && any(s => s.hard) ? 'digging stick' : kinds.length && kinds.every(k => fibre(stuff(k))) ? 'rope' : undefined
    default: return undefined
  }
}

/** A rack for food that hangs in the air. One for tools, pots or stones is a shelf, when nothing hangs or dries on it. */
const airs = (words: string) => /\b(dry|dries|drying|hang|hangs|hanging|smoke|smoking)\b/.test(words) || (/\b(fish|herbs?|meat|mushrooms?|berries|fruits?)\b/.test(words) && !/\b(tools?|pots?|bowls?|stones?|axes?|baskets?|wood|things)\b/.test(words))
/** Does he want sides round a soft bed? Then the bed is there already, and nothing else is what he makes. */
export function bedSides(idea: string, on: string): boolean {
  const t = idea.toLowerCase(), bed = /\b(beds?|nest|mattress)\b/
  return (bed.test(t) || bed.test(on.toLowerCase())) && /\b(sides?|edges?|rims?|walls?|frames?|all (the way )?(a)?round|clos(e|es|ed|ing)|(hold|holds|holding|keep|keeps|keeping|weigh) (down )?(the |my )?(bed|leaves|ferns|grass)|stays?)\b/.test(t) && !/\b(shelter|house|hut|roof|cover|sticks lean)\b/.test(t)
    && namesIn(idea).every(o => !o.first || ['wall', 'fence', 'some bed'].includes(o.what))
}
/** Does he only want to dry it? "A dry bed" is a bed. */
export const toDry = (idea: string) => /\b((to|they|it|leaves|grass) (get |become )?(dry|dries)|dry(ing)? (it|them)|dr(y|ies) (in|at|by|over) the (sun|wind|air|fire))\b/i.test(idea)

/** What he sees when nothing comes of it, with this stuff. */
export function nothing(act: Action, have: Have, idea = ''): string {
  const kinds = Object.keys(have), all = (f: (s: Stuff) => unknown) => kinds.length > 0 && kinds.every(k => f(stuff(k))), any = (f: (s: Stuff) => unknown) => kinds.some(k => f(stuff(k)))
  const clay = (s: Stuff) => s.sticky && s.sticky < 1
  // Short sticks that stick together at the top make no roof, and he sees why.
  if (act === 'tie' && have.stick && any(s => binds(s)) && !any(s => beam(s)) && (/\b(roof|shelter|tripod|hut|house|stand|top)/i.test(idea) || shelterFrame(idea))) return 'The sticks hold together at the top for a moment. They are short, and what stands there does not reach to your chin. Then the feet slide out, and it lies flat. There is no long, strong pole or log in it.'
  if (act === 'tie') return !any(s => binds(s)) ? 'Nothing here goes round the rest and holds it. When you let go, it falls apart.' : kinds.length > 1 ? 'It is one bundle for a moment, and it is only a bundle. You open it again.' : NOTHING.tie
  if ((act === 'cut' || act === 'hit') && have.nuts && any(s => s.hard)) return 'The shells crack. The inside is pale and smells of food.'
  if (act === 'cut' && any(s => s.sharp) && any(s => !s.hard) && !any(s => s.tool && !s.sharp)) return 'The edge goes into it, and small pieces fall off. The rest is as it was.'
  if (act === 'cut' && !any(s => s.sharp) && any(s => s.burns && s.stiff)) return 'The wood only gets a dent. Nothing here cuts it.'
  if (act === 'cook' && all(s => s.hard)) return 'It gets hot, and it stays hot for some time. Nothing else about it changes.'
  if (act === 'press' && any(clay)) return 'The clay keeps the marks of your paws. It is a lump with another form, soft and wet as before.'
  if (act === 'spread' && any(clay)) return 'It sticks to everything, cold and wet. You take it off again.'
  if (act === 'spread' && all(s => s.hard || s.stiff)) return 'All of it lies side by side on the ground. Nothing holds it together, and you take it up again.'
  return NOTHING[act]
}
/** The same for each act, when the stuff says nothing more. */
export const NOTHING: Record<Action, string> = {
  tie: 'You go round it again and again. When you let go, it opens, and all of it lies on the ground.', stack: 'You put one on the other. The heap leans to one side and falls.', lean: 'It slides down and lies flat on the ground.',
  hit: 'You hit it hard. There is a dull sound.', cut: 'It does not come apart. There is only a small mark on it.', dig: 'Your paws scratch the ground open a little. The grass closes over it again.', weave: 'Over and under, over and under. Then the end jumps out and all of it comes loose.',
  spread: 'It lies there, spread out on the ground. The wind moves it a little.', press: 'You press it with both paws. It is as before when you let go.', rub: 'It gets warm under your paws. Then you are tired, and it is cold again.', burn: 'It gets black at the edge and does not burn.',
  hang: 'It hangs for a moment, and falls down.', dry: 'It lies in the air. Nothing about it changes.', cook: 'It gets hot and black. It is no food.', plant: 'You push it into the earth. Nothing about it changes, and you take it out again.',
  throw: 'It flies a little and falls down.', float: 'It does not come to the water.', roll: 'It turns over once and lies still.', blow: 'Your breath goes over it, and it is as before.',
}

/** The same with the kinds of nature, which are often grains and lumps: words that are true for them too. loose: all of it runs through his paws. fire: he brings it to a fire that burns beside him. */
export function nothingNew(act: Action, have: Have, idea: string, loose: boolean, fire: boolean): string {
  const kinds = Object.keys(have), burns = kinds.some(k => stuff(k).burns), fresh = kinds.some(k => k[0] === '~')
  if (act === 'burn' && kinds.length && !burns) return kinds.every(k => stuff(k).hard) ? 'It gets so hot in the fire that you cannot touch it. It does not burn. When it lies outside again, it is soon cold.' : 'It gets hot in the fire, and it does not burn. When it is cool again, it is as before.'
  if (fire && !burns && ['spread', 'throw', 'press', 'stack', 'lean'].includes(act)) return 'It lies at the edge of the fire and gets hot. The fire burns on as before, and you take it back.'
  if (act === 'cook' && !burns && kinds.length && !kinds.every(k => stuff(k).hard || stuff(k).food)) return 'It gets hot. When it is cool again, it is as before, and it is no food.'
  if (!fresh) return nothing(act, have, idea)
  if (act === 'spread') return 'It lies there, spread out on the ground. Nothing more happens with it, and you take it up again.'
  if (loose && kinds.length === 1) return LOOSE[act] ?? nothing(act, have, idea)
  return nothing(act, have, idea)
}
const LOOSE: Partial<Record<Action, string>> = {
  cut: 'The edge goes through it, and it runs together again behind the edge.', stack: 'It runs down on all sides and makes a low heap. You take it up again.', lean: 'It runs down and lies flat on the ground. You take it up again.',
  weave: 'It runs through your claws. Nothing of it holds on to the rest.', tie: 'It runs through your claws. Nothing of it holds on to the rest.', hang: 'It runs through your claws and falls down.', roll: 'It does not roll. It lies where you push it.',
  hit: 'Your blow goes into it, and it moves to the sides. There is hardly a sound.', press: 'Your paws leave their marks in it. When you touch it again, the marks fall in.',
}

// ---- fire

/** What he sees when nothing here can get hot: one piece of wood on something soft slides, two of wood get hot. */
function cold(have: Have, act: Action, wood: number, stones: number): string {
  const kinds = Object.keys(have), one = kinds.find(k => stuff(k).long && stuff(k).stiff! > 0.5), soft = kinds.find(k => stuff(k).tinder && !stuff(k).hard)
  if (act === 'hit') return stones > 1 ? `The stones only make a dull sound. No spark comes.${have.flint ? '' : ' None of them is a dark smooth one.'}` : stones ? 'There is a dull sound. No spark comes. Only one stone is there, and it hits nothing hard.' : wood ? 'The wood knocks and stays cool. No spark comes.' : 'It makes no sound, and it stays cool. No spark comes.'
  if (act !== 'rub' && act !== 'burn') return 'All of it lies there, and it is cool. Nothing begins to burn.'
  if (one && stones) return `You rub the ${one} on the stone. The wood gets smooth there and stays cool.`
  if (one && soft) return `You rub the ${one} on the ${plainOf(soft)}. ${/s$/.test(plainOf(soft)) && !/grass$/.test(plainOf(soft)) ? 'They are' : 'It is'} soft and slide${/s$/.test(plainOf(soft)) && !/grass$/.test(plainOf(soft)) ? '' : 's'} away under it, and the wood stays cool. No other wood is there that it rubs on.`
  if (one) return `The ${one} is cool. There is no other wood that it rubs on, and it does not burn.`
  return stones > 1 ? 'The stones scrape on each other. They get a little warm, and no spark comes.' : 'It slides between your paws and stays cool. Nothing begins to burn.'
}
export type Tinder = { luck: number; says: string } // luck: 0 to 1
/** How likely the first flame is, and what he sees when it does not come. dry: 0 to 1, the driest of what is there. */
export function spark(have: Have, action: Action, dry: number, skill: number, rain: number, wind: number): Tinder {
  const kinds = Object.keys(have), best = (f: (s: Stuff) => number) => Math.max(0, ...kinds.map(k => f(stuff(k))))
  const flint = kinds.some(k => stuff(k).hard! >= 1 && !stuff(k).tool), stones = kinds.reduce((n, k) => n + (stuff(k).hard ? have[k]! : 0), 0), wood = kinds.reduce((n, k) => n + (stuff(k).long && stuff(k).stiff && stuff(k).stiff! > 0.5 ? have[k]! : 0), 0)
  const way = action === 'hit' && flint && stones >= 2 ? 0.75 : (action === 'rub' || action === 'burn') && wood >= 2 ? 0.45 : (action === 'burn' || action === 'rub') && flint && stones >= 2 ? 0.6 : 0
  const tinder = best(s => s.tinder ?? 0), fuel = kinds.some(k => (stuff(k).fuel ?? 0) >= 0.3)
  if (rain > 0.15) return { luck: 0, says: 'The rain falls on it. All of it is wet, and nothing gets hot.' }
  if (!way) return { luck: 0, says: cold(have, action, wood, stones) }
  if (!tinder) return { luck: 0, says: action === 'hit' ? 'Yellow sparks fly and go out in the air. There is nothing that catches them.' : 'The wood gets hot and brown, and it smells of smoke. There is nothing fine that catches it.' }
  if (dry < 0.45) return { luck: 0, says: 'It smokes a little. Then the smoke goes away, because all of it is damp.' }
  const luck = way * (0.3 + 0.7 * tinder) * (0.35 + 0.65 * dry) * (1 - 0.35 * wind) * (0.45 + 1.1 * skill)
  return { luck: Math.min(0.97, luck), says: !fuel ? 'A small flame eats the fine stuff in a moment, and then there is nothing left for it.' : wind > 0.55 ? 'A thin smoke comes up, and the wind blows it out.' : skill < 0.15 ? 'It smokes, and you see a red point. It goes out before you can blow on it. You were near.' : 'A red point glows, and goes out again.' }
}
/** Hours that one of it feeds a fire. New stuff that burns and says no more feeds it by its weight, as light wood does. */
export const fuelIn = (k: string) => { const s = stuff(k); return s.fuel ?? (k[0] === '~' && (s.burns ?? 0) >= 0.3 && !s.food ? Math.round(300 * s.burns! * s.kg) / 1000 : 0) }
export const fuelOf = (have: Have) => Object.entries(have).reduce((h, [k, n]) => h + fuelIn(k) * n, 0)
