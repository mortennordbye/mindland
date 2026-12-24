/**
 * What a piece of any kind looks like, from its properties. Nobody draws a kind by hand: what is hard and brittle gets edges, what is wet or clear gets a gloss,
 * what is long and stiff becomes a rod, and its weight says how big it is. The same properties always give the same look. His words for a kind and its true name are never read here.
 */
import type { Stuff } from './craft.ts'
import type { Hue, More, Prop, ShapeBase } from './matter.ts'

/**
 * How one piece of a kind looks. size: metres, along its longest side. colour: 0xRRGGBB. All from the properties, always the same. The others are from 0 to 1.
 * edge: 0 round like a pebble, 1 broken with sharp edges. band: rings of light and dark in it, as an ore has that grew in water, one layer after the other. streak: lines along it, like wood, straw and thread. metal: it throws light back in its own colour. glow: it gives light.
 */
export type Shape = { base: ShapeBase; size: number; colour: number; shine: number; clear: number; rough: number; edge: number; streak: number; metal: number; glow: number; band: number }
type Like = Stuff & More & { shape?: ShapeBase }

const HUE: Record<Exclude<Hue, 'clear'>, number> = { white: 0xd9d1bf, grey: 0x827f78, black: 0x2b2824, brown: 0x6c4c33, red: 0x844f3f, orange: 0xa8693c, yellow: 0xb59a5a, green: 0x5d7048, blue: 0x4a6480, violet: 0x685070 }
const GLASS = 0xc4dcd0 // clear and without a colour: a little green, like old glass
/** How long the longest side is, when the volume of the piece is 1. A thin thing is longer than a round one of the same weight. */
const LONG: Record<ShapeBase, number> = { lump: 1.45, grain: 1.9, rod: 6.2, sheet: 4.2, block: 1.4, vessel: 2.1, thread: 2.5, drop: 2.3, ring: 2.6, plate: 2.5 }
const LEAST = 0.03, MOST = 2.4
/** Every property of a kind that can change its look. The type makes sure that a new one is not forgotten. */
const PROPS = Object.keys({
  kg: 1, long: 1, stiff: 1, bend: 1, sticky: 1, burns: 1, tinder: 1, sharp: 1, hard: 1, tight: 1, leafy: 1, flat: 1, soft: 1, heavy: 1, tool: 1, spun: 1, cloth: 1, food: 1, drink: 1, keeps: 1, risk: 1, fuel: 1,
  clear: 1, shine: 1, dye: 1, hue: 1, brittle: 1, grain: 1, wet: 1, melts: 1, fires: 1, holdsHeat: 1, conducts: 1, pulls: 1, springy: 1, rings: 1, dissolves: 1, bites: 1, salt: 1, glows: 1,
} satisfies Record<Prop, 1>).sort() as Prop[]

/** A number from 0 to 1, also when the property is missing or broken. */
const part = (v: unknown) => (typeof v === 'number' && v > 0 ? Math.min(1, v) : v === true ? 1 : 0)
/** Two kinds with the same colour in words are still a little different to the eye. */
function hashOf(k: Like): number {
  let h = 2166136261
  for (const p of PROPS) { const v = k[p]; if (v) for (const c of `${p}${typeof v === 'number' ? Math.round(v * 1000) : v};`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) }
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}
const wild = (h: number, n: number) => ((h >>> (n * 8)) & 255) / 255 - 0.5

/** The form of a kind that says none: the fixed table has no forms. */
function baseOf(k: Like): ShapeBase {
  const long = part(k.long), stiff = part(k.stiff), bend = part(k.bend), flat = part(k.flat), leafy = part(k.leafy)
  if (part(k.wet) > 0.5) return 'drop'
  if (part(k.grain) > 0.5) return 'grain'
  if (k.cloth) return 'sheet'
  if (k.spun || bend > 0.85) return 'thread'
  if (flat >= 0.7) return bend > 0.3 ? 'sheet' : 'plate'
  if (long > 0.4 || stiff > 0.5 || (k.tool && part(k.sharp) > 0.9)) return 'rod'
  if (leafy > 0.3) return 'sheet'
  return 'lump'
}
/** The colour that goes with the properties, when none is said. */
function plainColour(k: Like): number {
  if (part(k.clear) > 0.5) return GLASS
  if (part(k.shine) > 0.5 && part(k.hard) > 0.4) return 0xa39d92
  if (k.cloth || k.spun) return 0xb9a684
  if (part(k.leafy) > 0.3) return part(k.tinder) > 0.75 ? 0xa89650 : part(k.flat) > 0.5 ? 0x7d5a3d : 0x66752f
  if (part(k.sticky) > 0.5) return part(k.burns) > 0.5 ? 0xa9671d : 0xa06f4b
  if (part(k.stiff) > 0.2 || part(k.long) > 0.4) return part(k.flat) > 0.7 ? 0xb58f5f : 0x7a5b40
  if (part(k.hard) > 0.4) return 0x87847b
  if (part(k.food)) return 0xa3623f
  if (part(k.salt) > 0.5) return HUE.white
  if (part(k.wet) > 0.5) return 0x6d8286
  if (part(k.burns) > 0.5) return 0x5f4734
  return part(k.soft) > 0.5 ? 0xb5a285 : 0x91806a
}
function toHsl(c: number): [number, number, number] {
  const r = (c >> 16) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255, a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i, l = (a + i) / 2
  if (!d) return [0, 0, l]
  return [((a === r ? (g - b) / d + 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6) % 1, d / (1 - Math.abs(2 * l - 1)), l]
}
function fromHsl(h: number, s: number, l: number): number {
  const a = s * Math.min(l, 1 - l), f = (n: number) => { const q = (n + h * 12 + 12) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(q - 3, 9 - q, 1)))) }
  return (f(0) << 16) | (f(8) << 8) | f(4)
}
const inside = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), exact = (v: number) => Math.round(v * 1000) / 1000

export function shapeOf(k: Like): Shape {
  const base = k.shape ?? baseOf(k), hash = hashOf(k)
  const hard = part(k.hard), soft = Math.max(part(k.soft), part(k.leafy)), wet = part(k.wet), clear = k.hue === 'clear' ? Math.max(0.6, part(k.clear)) : part(k.clear), brittle = part(k.brittle), grain = part(k.grain), sticky = part(k.sticky)
  const metal = part(k.shine) * Math.max(part(k.conducts), part(k.pulls)), fibre = Math.max(part(k.leafy) * 0.8, k.spun || k.cloth ? 1 : 0, part(k.long) * part(k.burns), part(k.bend) * part(k.burns), part(k.flat) * part(k.burns))
  // Weight and what it is made of give the volume. kg to a cubic metre: straw about a hundred, wood six hundred, water a thousand, stone two and a half thousand.
  const dense = wet > 0.5 ? 1000 : (550 + 2000 * Math.max(hard, brittle * 0.6, grain * 0.5, metal * 2, part(k.heavy) * (part(k.burns) ? 0.1 : 0.7))) * (1 - 0.8 * soft)
  const kg = Number.isFinite(k.kg) && k.kg > 0 ? k.kg : 0.2, size = inside(LONG[base] * Math.cbrt(kg / dense), LEAST, MOST)
  let [h, s, l] = toHsl(k.hue && k.hue !== 'clear' ? HUE[k.hue] ?? plainColour(k) : k.hue ? GLASS : plainColour(k))
  h = (h + 0.035 * wild(hash, 0) + 1) % 1
  s = inside(s * (1 + 0.35 * wild(hash, 1)) * (1 + 0.25 * part(k.dye)) * (1 - 0.35 * part(k.salt)), 0, 0.85)
  l = inside(l * (1 + 0.24 * wild(hash, 2)) * (1 - 0.22 * wet) + 0.05 * part(k.salt), 0.06, 0.9)
  const shine = inside(Math.max(part(k.shine), 0.75 * wet, 0.7 * clear, 0.35 * sticky, 0.15 * hard * (1 - grain)), 0, 1)
  return {
    base, size: exact(size), colour: fromHsl(h, s, l), shine: exact(shine), clear: exact(clear * (1 - 0.6 * grain)),
    rough: exact(inside(0.95 - 0.8 * shine + 0.25 * grain + 0.15 * soft, 0.08, 1)),
    edge: exact(inside(Math.max(brittle, 0.75 * hard, part(k.sharp), 0.5 * clear) - 0.7 * soft - 0.8 * wet - 0.5 * sticky - 0.6 * metal, 0, 1)),
    streak: exact(inside(fibre - 0.5 * wet, 0, 1)), metal: exact(metal), glow: exact(part(k.glows)),
    band: exact(grain < 0.3 && !part(k.burns) && !part(k.hard) && part(k.dye) >= 0.3 ? part(k.heavy) * Math.min(1, part(k.shine) * 4) : 0),
  }
}
export const MOST_GROUPS = 96
/** Pieces with the same group are one draw call: the form, and if light goes through it. Colour, gloss and edges belong to each piece by itself, so they need no groups and stay exact. */
export const CLEAR = 0.45
export const groupOf = (s: Shape): string => (s.clear >= CLEAR ? `${s.base} clear` : s.base)
