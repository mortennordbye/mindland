/**
 * Wild bees: which old trees they live in, when they fly, how their combs get full and empty through the year, and what comes out of a comb. Pure rules. What happened to them is in src/server/bees.ts, and only with "bees".
 * The trees are chosen among the thick oaks that stand there already, by a chance of their place. So nothing in the land moves, no id changes, and no axe of his brings such a tree down.
 */
import { DAY, HOUR } from './clock.ts'
import { tooBig } from './felled.ts'
import type { Kind } from './matter.ts'
import { degreesAt, isLight, rainAt, yearAt, YEAR, yearDay, type Since } from './seasons.ts'
import { terrain, type Tree } from './terrain.ts'

/** One tree at most in each square of this side, and not in every square. */
export const SQUARE = 90, SHARE = 0.62
const CHANCE = 1201 // the numbers of the chances that belong to the bees alone
/** The bees of a full tree have so many combs with honey, and in a winter they eat so many. */
export const MOST = 8, WINTER = 4
/** The days of the year in which they fill their combs, and in which they live on them. */
export const FILLS: readonly [number, number] = [8, 34], EATS: readonly [number, number] = [36, YEAR]
const GAIN = 0.32, NEED = WINTER / (EATS[1] - EATS[0])
/** The days in which a part of them leaves with a queen, and how long they hang in a branch. */
export const SWARMS: readonly [number, number] = [13, 17], HANGS_FOR = 4
/** The combs of a tree that hang deeper than his arm goes. Less than WINTER: when he takes all that he can touch in the autumn, they starve. */
export const DEEP = 3
/** How high the hole is over the ground, in metres. */
export const HOLE = 1.12
/** His hours: smoke keeps them quiet, and a candle burns. */
export const SMOKE = 1.5, BURNS = 8
/** Metres: so far their work helps his plants, and so near a candle gives light for work. */
export const HELPS = 45, LIT = 3.2

/** The land with its number, so that the choice is made once for each square. */
const chosen = new WeakMap<object, Map<string, Tree | undefined>>()
function treeIn(i: number, j: number): Tree | undefined {
  const land = terrain()
  let all = chosen.get(land)
  if (!all) chosen.set(land, all = new Map())
  const key = `${i},${j}`
  if (all.has(key)) return all.get(key)
  if (all.size > 400) all.clear()
  const x = (i + 0.5) * SQUARE, z = (j + 0.5) * SQUARE, luck = (t: Tree) => land.chance(Math.round(t.x * 100), Math.round(t.z * 100), CHANCE)
  const tree = land.chance(i, j, CHANCE + 1) > SHARE ? undefined : land.treesNear(x, z, SQUARE * 0.72)
    .filter(t => t.model === 'far' && tooBig(t) && Math.floor(t.x / SQUARE) === i && Math.floor(t.z / SQUARE) === j && land.ground(t.x, t.z) > 0.4).sort((a, b) => luck(a) - luck(b))[0]
  all.set(key, tree)
  return tree
}
/** The old trees with bees round a point, the nearest first. */
export function beeTreesNear(x: number, z: number, r: number): Tree[] {
  const out: Tree[] = [], far = (t: Tree) => Math.hypot(t.x - x, t.z - z)
  for (let j = Math.floor((z - r) / SQUARE); j <= Math.floor((z + r) / SQUARE); j++) for (let i = Math.floor((x - r) / SQUARE); i <= Math.floor((x + r) / SQUARE); i++) { const t = treeIn(i, j); if (t && far(t) <= r) out.push(t) }
  return out.sort((a, b) => far(a) - far(b))
}
export const keyOf = (t: { x: number; z: number }) => `${t.x.toFixed(1)},${t.z.toFixed(1)}`

/** How many of them are out, 0 to 1. Not in the dark, the rain, the cold or the snow. */
export function flying(now: number, s: Since): number {
  if (!isLight(now, s) || rainAt(now, s) > 0.05 || yearAt(now, s).snow > 0.15) return 0
  return Math.min(1, Math.max(0, (degreesAt(now, s) - 9) / 6))
}
export const isWinter = (now: number, s: Since) => yearDay(now, s) >= EATS[0]
/** The combs of a tree that nobody touched, on this day of the year. */
export const wild = (day: number): number => (day < FILLS[0] ? MOST - WINTER : day < EATS[0] ? Math.min(MOST, MOST - WINTER + GAIN * (day - FILLS[0])) : MOST - NEED * (day - EATS[0]))
/** Some days go by. comb: how much is there. rich: 0 to 1, how much blooms round them. dead: how many days after the start they had nothing any more. */
export function after(comb: number, day: number, days: number, rich = 1): { comb: number; dead?: number } {
  // By small steps, because the year turns in between. More than a year changes nothing more than a year does.
  const all = Math.min(days, 2 * YEAR), n = Math.max(1, Math.ceil(all * 4)), step = all / n
  for (let i = 0; i < n; i++) {
    const d = (((day + (i + 0.5) * step) % YEAR) + YEAR) % YEAR
    if (d >= FILLS[0] && d < FILLS[1]) comb = Math.min(MOST, comb + GAIN * rich * step)
    else if (d >= EATS[0]) { comb -= NEED * step; if (comb < -0.02) return { comb: 0, dead: (i + 1) * step } }
  }
  return { comb: Math.max(0, comb) }
}

// ---- stuff

type New = Omit<Kind, 'id' | 'at'>
/** Two combs give the honey of a meal. It keeps for years, and it does not end his hunger: his arm gets only a few combs out of a tree. test/bees.test.ts counts a year. */
export const COMB: New = { is: 'honeycomb', one: 'honeycomb', many: 'honeycombs', kg: 0.35, food: 7, keeps: 1700, soft: 0.5, sticky: 0.6, melts: 1, burns: 0.3, shape: 'lump', hue: 'yellow', clear: 0.3, shine: 0.4, depth: 0, of: [] }
export const HONEY: New = { is: 'honey', one: 'lump of honey', many: 'lumps of honey', kg: 0.25, food: 8, keeps: 2000, sticky: 0.9, dissolves: 0.7, wet: 0.2, shape: 'drop', hue: 'orange', clear: 0.5, shine: 0.7, depth: 1, of: ['honeycomb'] }
export const WAX: New = { is: 'beeswax', one: 'lump of wax', many: 'lumps of wax', kg: 0.08, soft: 0.5, melts: 1, burns: 0.7, fuel: 0.1, shape: 'lump', hue: 'yellow', shine: 0.3, depth: 1, of: ['honeycomb'] }
export const CANDLE: New = { is: 'candle', one: 'candle', many: 'candles', kg: 0.12, burns: 0.4, fuel: 0.1, melts: 1, long: 0.3, shape: 'rod', hue: 'yellow', depth: 2, of: ['beeswax'] }
export const LOG: New = { is: 'hollow log', one: 'hollow log', many: 'hollow logs', kg: 3.5, long: 0.6, stiff: 0.9, hard: 0.4, burns: 0.8, fuel: 1.6, heavy: 0.5, shape: 'vessel', hue: 'brown', depth: 1, of: ['log'] }
/** Other words for them. */
export const ALSO: Record<string, string[]> = { honeycomb: ['honey comb', 'honey combs', 'comb of honey', 'combs of honey', 'piece of comb', 'pieces of comb', 'piece of honeycomb', 'pieces of honeycomb'], honey: ['honey'], beeswax: ['wax', 'beeswax', 'bees wax'], candle: ['wax candle', 'wax candles'], 'hollow log': ['log hive'] }

// ---- his words

/** They, what they live in, or what they made. Not a place with another name. */
export const BEES = /\b(bees?|honey ?bees?|beehives?|bee hives?|hives?|swarms?|honey|honey ?combs?)\b/
const COMBS = /\b(honey|honey ?combs?|combs?)\b/, FUR = /\b(fur|hair|tail|beard|coat|pelt)\b/
/** The comb of the bees, and not what he does to his fur. */
export const isComb = (t: string) => COMBS.test(t) && !(FUR.test(t) && !/honey/.test(t))
export const TAKES = /^(take|get|pull|cut|reach|steal|break|gather|harvest|rob|collect|grab|pick|remove|scoop|dig|lift|open|try|use|put|climb|tear|scrape)$/
export const SMOKES = /\b(smok\w*|smoulder\w*|smolder\w*|smudge)\b/

// ---- what a window gets

/** home: a hive that he put there. of: what it is made of. comb: 0 to 1, how much honey shows. dead: no bee lives in it. */
export type BeeHome = { x: number; z: number; turn: number; comb: number; of: 'tree' | 'basket' | 'log'; dead?: true; empty?: true; smoke?: number }
export type BeesShown = { key: string; homes: BeeHome[]; swarm?: { x: number; z: number; y: number; from: number }; candles: Candle[] }
export type Candle = { x: number; z: number; until: number }
/** The candles that burn: the light at a place asks here. The server and each window say it once for each change. */
let candles: readonly Candle[] = []
export const putCandles = (all: readonly Candle[] = []): void => { candles = all }
export const candleNear = (x: number, z: number, now: number, r = LIT): Candle | undefined => candles.find(c => c.until > now && c.until - now < 3 * DAY && Math.hypot(c.x - x, c.z - z) < r)
export const BURN_MS = BURNS * HOUR
