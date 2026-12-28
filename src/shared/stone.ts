/**
 * Breaking stone, as rules only: which large rocks have a crack, how far a work opens it, what a split rock leaves, and what a ring of stones does to a fire.
 * The land itself never changes. A rock that he split stands where it stood, as two halves, so no way and no place in the land moves. What he did to it is in src/server/stone.ts.
 */
import type { Built } from './made.ts'
import type { Rock } from './terrain.ts'
import type { Kind } from './matter.ts'

/** What he did to one rock. open: 0 to 1, how far the crack is. wedges: how many sit in it. crack: a fire made it. wet: water came to it then. swelled: when the wedges drank last. heat: hours that a fire stood at it, and hot: when it did so last. how: what opened it last. of: the wood that he put in last. */
export type Worked = { x: number; z: number; open: number; wedges: number; crack?: true; wet?: number; swelled?: number; heat?: number; hot?: number; how?: 'wood' | 'water' | 'ice' | 'fire'; of?: string; split?: number }
/** What a window gets. key: the same key is the same picture. */
export type StoneShown = { key: string; rocks: { x: number; z: number; open: number; wedges: number; crack?: true; split?: true }[] }

const CRACKED = 0.45, LEAST = 1.5, MOST = 4.6 // the part of the rocks that have a crack; metres
/** 0 to 1, the same in each window: only whole numbers. */
export function luckOf(r: { x: number; z: number }, salt = 0): number {
  let h = (Math.round(r.x * 100) * 73856093) ^ (Math.round(r.z * 100) * 19349663) ^ (salt * 83492791)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
export const keyOf = (r: { x: number; z: number }) => `${r.x.toFixed(2)},${r.z.toFixed(2)}`
/** So large that he and his fire do nothing to it, or so small that it is no rock to split. */
export const tooLarge = (r: Rock) => r.size > MOST
export const tooSmall = (r: Rock) => r.size < LEAST
export const hasCrack = (r: Rock) => !tooSmall(r) && !tooLarge(r) && luckOf(r) < CRACKED
/** The way in which the crack runs over the rock, seen from above. */
export const wayOf = (r: Rock) => r.turn + (luckOf(r, 1) - 0.5) * 0.8

/** Hours of hammering that open a whole rock with bare skill. */
export const hoursFor = (r: Rock) => 3 + 1.6 * r.size
export const STRETCH = 2 // hours before he looks up
export const MOST_WEDGES = 3
/** So many wedges the crack takes when it is so far open. */
export const wedgesFor = (open: number) => Math.min(MOST_WEDGES, 1 + Math.floor(open * MOST_WEDGES + 1e-6))
/** Hours until the water has done its work, and how much each way opens. A whole night does it once. */
export const SOAK = 8, SWELLS = 0.4, FREEZES = 0.45, COOLS = 0.55
/** Hours that a fire must stand at the rock until the cold water breaks it, and how long the rock stays hot. */
export const HEATS = 2, STAYS_HOT = 3
export const FIRE_REACH = 1.2 // metres from the side of the rock to the middle of a fire that heats it: the flames come to it. The fire of his home, some steps from a rock, does nothing to it

/** What a rock leaves beside its two halves. */
export const piecesOf = (r: Rock) => ({ block: Math.max(3, Math.round(r.size * 1.6)), 'flat stone': Math.max(1, Math.round(r.size * 0.8)), gravel: 1 + Math.round(r.size * 0.6) })
export const DRESS = 2.5 // hours to make the sides of one block flat

export type Raw = Omit<Kind, 'id' | 'at'>
/** The kinds that come out of it. The words are his from the first moment, because he sees what they are. */
export const BLOCK: Raw = { is: 'stone block', one: 'stone block', many: 'stone blocks', kg: 5.4, shape: 'block', hue: 'grey', hard: 0.9, heavy: 1, tight: 0.3, holdsHeat: 0.8, brittle: 0.2, depth: 1, of: ['stone'], law: 'stone' }
export const SQUARED: Raw = { is: 'squared stone', one: 'squared stone', many: 'squared stones', kg: 4.8, shape: 'block', hue: 'grey', hard: 0.9, heavy: 1, flat: 0.95, tight: 0.6, holdsHeat: 0.8, brittle: 0.2, depth: 2, of: ['stone block'], law: 'stone' }

// ---- the hearth

const RING = 5, LEAST_KG = 5.5, WALLS = 33 // stones that close a ring, and what they weigh at least: small bits of stone close nothing; kilos of stone that stand round a fire on all sides
/** What a ring round a fire does. n: how many stones, kg: what they weigh. ring: no open place is between them. walls: 0 to 1, as the laws ask. */
export const hearthOf = (n: number, kg: number) => { const ring = n >= RING && kg >= LEAST_KG; return { ring, walls: ring ? Math.min(1, kg / WALLS) : 0 } }
export const LONGER = 1.5 // the same wood burns so much longer in it
export const COALS = 2 // pieces of charcoal in the fire that make it one of charcoal

// ---- his words

/** A large rock, or what he did to it. "Rock" alone can also be a stone in his paw: see src/server/stone.ts. */
export const ROCK = /\b(boulders?|cracks?|bedrock|crag|cliff|outcrop|(large|big|great|huge|grey|gray|cracked|split|whole|hot) (rocks?|stones?)|rock ?face|(the|this|that) rock)\b/
export const WEDGES = /\b(wedges?|stakes?|pegs?|spikes?)\b/
const ROCKY = '(?:rocks?|boulders?|cracks?|clefts?|wedges?|bedrock|crag|cliff|outcrop|(?:large|big|great|huge|cracked|split) stones?)', SMALL = '(?:(?:the|a|an|this|that|large|big|great|huge|grey|gray|old|cracked|whole|heavy|hard|hot|open|thin|narrow|dark|deep|wide|long|stone) )*'
const AT = new RegExp(`^(?:(?:on|at|to|onto|into|in|inside|against|through|down) )*(?:${SMALL}(?:side|edge|top|face|middle|end|surface|gap|opening|part) (?:of|in|on) )?${SMALL}${ROCKY}\\b`), THINGS = 'shelters?|huts?|houses?|homes?|cabins?|covers?|roofs?|walls?|floors?|doors?|frames?|racks?|beds?|baskets?|trays?|box(?:es)?|boats?|rafts?|sleds?|carts?|fences?|mats?|pots?|bowls?|trees?|trunks?', NAMES_ROCK = /\b(rocks?|boulders?|bedrock|crag|cliff|outcrop|(large|big|great|huge|cracked|split) stones?)\b/
const THING = new RegExp(`\\b(${THINGS})\\b`), ELSEWHERE = new RegExp(`\\b(?:cracks?|clefts?|gaps?|openings?|holes?) (?:(?:in|of|on|at|through|under|along|inside|between) (?:(?:the|a|an|my|this|that|its|old|new|small|large|wooden|woven) )*(?:(?!rock|boulder)\\w+ )?(?:${THINGS}|logs?|wood|sticks?|poles?|branch(?:es)?|barks?|ice|boards?|ground|earth|nuts?|shells?|bones?)\\b)`)
/** Do these words name another thing that can have a crack or a gap, and no rock? "The crack in the cover", "the wall of my shelter". A crack is the rock's only when he names the rock, or nothing else. */
export const isElsewhere = (t: string): boolean => ELSEWHERE.test(t) || (THING.test(t) && !NAMES_ROCK.test(t))
/** Do these words name the rock itself? "The ground by the rock", "under the rock" and "the magpie on the rock" do not. */
export const isAtRock = (t: string): boolean => (AT.test(t) || IN_CRACK.test(t) || /\b(wood|sticks?|poles?) in (the |a |this |that )?((large|big) )?(rock|boulder)\b/.test(t)) && !isElsewhere(t)
export const IN_CRACK = /\b(in|into|inside|down) (the |a |this |that )?((thin|narrow|dark|deep|rock|stone) )*(cracks?|cleft)\b/
/** He wants the rock itself open, or stone out of it. */
const WANTS = new RegExp(`\\b(split\\w*|break\\w*|open\\w*|(?<!\\b(?:the|a|this|that|its|thin|dark|rock|in|into) )crack(?! (?:of|in) )|cracking|widen\\w*|cleav\\w*|burst|smash\\w*|pry|prying|quarry\\w*|deepen)( it| up| open| apart| off| out| into| pieces?| blocks?| chunks?| slabs?| parts?| some| of| from)* ${SMALL}(rocks?|boulders?|cracks?|bedrock)\\b|\\bcracks? (\\w+ )?(wider|bigger|larger|deeper|open)\\b|\\b(blocks?|slabs?|chunks?|pieces?) (of stone )?(from|off|out of) ${SMALL}(rocks?|boulders?)\\b`)
export const opensRock = (t: string): boolean => WANTS.test(t) && !isElsewhere(t)
/** What he does at the rock or on it, and not to the rock. */
export const NOT_ROCK = /\b(sharp\w*|flakes?|blades?|axe|knife|edge|point\w*|spear|spark\w*|fire\w*|flames?|sit\w*|seat|rest\w*|sleep\w*|lie|draw\w*|paint\w*|prints?|marks?|signs?|sounds?|music|drum\w*|song|rhythm|tower|shelter|roof|bed|hid\w*|hole|grubs?|worms?|insects?|beetles?|nuts?|seeds?|shells?|dry|soft\w*|fib\w*|clay|pots?|bowl|plate|chas\w*|scare|away|climb\w*|store|food|eat|clean|wash|dust|powder|grind)\b/
/** A place for a fire, or stones round one. */
export const HEARTH = /\b(hearth|fire ?(ring|pit|place|wall)s?|fireplaces?|oven|kiln|furnace|forge|(round|around) (the |my |this |a )?(fire|flames|ash|coals)|(ring|circle|walls?|row|edge|border) (of (\w+ )?stones? )?(for|of) (the |my |this |a )?(fire|flames|ash|coals))\b/
export const FLAT = /\b(square\w*|flat|flatten\w*|smooth\w*|even|dress\w*|straight|carv\w*|chisel\w*|trim\w*|cube|brick\w*)\b/

// ---- in fields that a saved life has already: so no life gets a new form, and an older program reads it too

/** Stones that lie round a fire place are a figure to which nothing is missing, however few they are. No other thing needs nothing. */
export const isRing = (b: Pick<Built, 'what' | 'mix'>): boolean => b.what === 'figure' && b.mix.body?.need === 0
/** The rock that he strikes just now, in the key of his try: where it is, and how far from its middle he stands. */
export const atRock = (r: Rock): string => `rock ${r.x.toFixed(2)} ${r.z.toFixed(2)} ${(r.r + 0.35).toFixed(2)}`
export const rockOf = (key?: string): { x: number; z: number; edge: number } | undefined => { const [, x, z, edge] = /^rock (\S+) (\S+) (\S+)$/.exec(key ?? '') ?? []; return edge === undefined ? undefined : { x: Number(x), z: Number(z), edge: Number(edge) } }
