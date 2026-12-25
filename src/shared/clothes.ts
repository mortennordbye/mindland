/** What lies over him or hangs on his body: blankets, cloaks and a pillow. What each one does for his warmth, wet and dry, new and worn. Pure functions, for the world and the windows. */
import { BARE_WRAP, CLOTHS, WRAP } from './cloth-words.ts'
import { countIn } from './count.ts'
import { distanceTo, type Batch, type Built, type Goods } from './made.ts'
import type { State } from './state.ts'

/** warm: degrees that it keeps in, dry and whole. rain and wind: how much of it stays outside, 0 to 1. soaks: how soon the rain goes into it. */
type Over = { kind: 'blanket' | 'cloak'; warm: number; rain: number; wind: number; soaks: number }
/** Grass and reeds let the rain run off and hold little warmth. Cloth holds the warmth, and the rain goes into it. */
export const OVER: Record<string, Over> = {
  'woven blanket': { kind: 'blanket', warm: 2.2, rain: 0.4, wind: 0.3, soaks: 0.5 },
  'cloth blanket': { kind: 'blanket', warm: 4, rain: 0.1, wind: 0.4, soaks: 1 },
  'woven cloak': { kind: 'cloak', warm: 0.8, rain: 0.7, wind: 0.5, soaks: 0.4 },
  'cloth cloak': { kind: 'cloak', warm: 2.4, rain: 0.15, wind: 0.4, soaks: 1 },
}
/** What he wears on his body. old: how worn it is, 0 to 1. It is no food, so nothing else uses that number. */
export type Worn = { what: string; old: number; wet: number }
export const PILLOW = 0.8, HOLES = 0.5
const NEAR = 2.5 // metres: a blanket that lies so near to him he pulls over himself when he lies down
const BY = 1, AWAKE = 0.8 // metres: so near to his bed he rests on it. Awake and sitting he is less covered than asleep
const BARE = 0.7 // on the bare ground a blanket does less, because the cold comes from below

/** How much warmth is left in it. Wet, it holds very little. */
export const warmth = ({ what, old, wet }: Worn) => (OVER[what]?.warm ?? 0) * (1 - 0.85 * Math.min(1, wet)) * (1 - 0.6 * old)

type Lies = Batch & { what: string; in?: string } // in: the heap where it lies
/** The things of a kind that are with him or lie beside him, the one that is worth most first. */
function near(s: Pick<State, 'carry' | 'heaps'>, p: { x: number; z: number }, is: (what: string) => boolean, worth: (b: Lies) => number): Lies | undefined {
  const of = (g: Goods, id?: string): Lies[] => Object.entries(g).filter(([k, b]) => is(k) && b.n > 0).map(([what, b]) => ({ ...b, what, ...(id && { in: id }) }))
  return [...of(s.carry), ...s.heaps.filter(h => Math.hypot(h.x - p.x, h.z - p.z) < NEAR).flatMap(h => of(h.has, h.id))].sort((a, b) => worth(b) - worth(a))[0]
}
/** The blanket that lies over him now, and his pillow. He takes them by himself when he sleeps or sits down to rest, as anybody does. */
export function covered(s: State, p: { x: number; z: number }): { blanket?: Lies; pillow?: Lies } {
  const a = s.activity.kind
  if ((a !== 'sleep' && a !== 'rest') || s.died) return {}
  const blanket = near(s, p, k => OVER[k]?.kind === 'blanket', warmth), pillow = a === 'sleep' ? near(s, p, k => k === 'pillow', b => -b.wet) : undefined
  return { ...(blanket && { blanket }), ...(pillow && { pillow }) }
}
/** A bed or a mat that he can lie on, also when it is not done. */
export const isBed = (b: Built): boolean => (b.what === 'bed' || b.what === 'bed of leaves') && !b.held && b.left < b.work
/** The bed or mat on which he rests: the one that he sits on, else the one right beside him. On another seat he is off the ground, and there is none. */
export function restsOn(s: Pick<State, 'built'>, p: { x: number; z: number }, seat?: string): Built | undefined {
  if (seat) return s.built.find(b => b.id === seat && isBed(b))
  return s.built.filter(b => isBed(b) && distanceTo(b, p.x, p.z) < BY).sort((a, b) => distanceTo(a, p.x, p.z) - distanceTo(b, p.x, p.z))[0]
}
/** What all of it does for him. over: degrees. shed and lee: how much of the rain and of the wind stays outside, 0 to 1. */
export function clothed(s: State, p: { x: number; z: number }, bare: boolean): { over: number; shed: number; lee: number } | undefined {
  const { blanket, pillow } = covered(s, p), all = [...(s.wears ? [s.wears] : []), ...(blanket ? [blanket] : [])]
  if (!all.length && !pillow) return
  const warm = all.map(warmth).sort((a, b) => b - a), rest = (k: 'rain' | 'wind') => 1 - all.reduce((n, o) => n * (1 - (OVER[o.what]?.[k] ?? 0) * (1 - 0.7 * o.old)), 1)
  // Two layers are warmer than one, but not twice as warm.
  return { over: ((warm[0] ?? 0) + 0.6 * (warm[1] ?? 0)) * (bare && s.activity.kind === 'sleep' ? BARE : s.activity.kind === 'rest' ? AWAKE : 1) + (pillow ? PILLOW * (1 - pillow.wet) : 0), shed: rest('rain'), lee: rest('wind') }
}
/** How much of the water goes out of it in an hour. Under the open sky the dew of the night goes in, so without a roof or a fire it is damp each morning. In the cold it hardly dries. */
export const airs = (fire: number, roof: number, air: number, dark = false) => (fire > 0.2 ? 0.1 + 0.5 * fire : dark && roof < 0.5 ? -0.07 : air < 5 ? 0.03 : 0.12)
/** Some time with it on his body: rain goes in, air and fire dry it, and slowly it wears out. dries: see airs. */
export function wearing(w: Worn, h: number, rain: number, dries: number): Worn {
  const soaks = OVER[w.what]?.soaks ?? 1
  return { ...w, wet: Math.min(1, Math.max(0, w.wet + h * (rain > 0.05 ? 1.2 * rain * soaks : -dries))), old: Math.min(0.95, w.old + h * (0.0022 + 0.006 * rain)) }
}

// ---- in words

const SAYS = (['blanket', 'cloak', 'pillow'] as const).map(k => [new RegExp(`\\b(${CLOTHS[k]}${k === 'cloak' ? `|${WRAP}|${BARE_WRAP}` : ''})\\b`), k, k === 'pillow' ? '' : k] as const), NEW = new RegExp(`\\bfor (a |the |my )?(new )?(${Object.values(CLOTHS).join('|')})\\b`)
/** The key of what he names: "my blanket", "the cloak of grass". It means the one that is there. undefined: his words are about something else. */
export function clothIn(text: string, has: (what: string) => unknown): string | undefined {
  const t = text.toLowerCase(), one = SAYS.find(([r]) => r.test(t))
  if (!one || NEW.test(t)) return
  if (!one[2]) return one[1]
  const made = Object.keys(OVER).filter(k => OVER[k]!.kind === one[2]), said = /\bcloth\b|\bthread\b/.test(t) ? `cloth ${one[1]}` : /\b(woven|grass|reeds?|straw)\b/.test(t) ? `woven ${one[1]}` : ''
  return made.find(k => k === said && has(k)) ?? made.reverse().find(has) ?? (said || made.at(-1)!)
}
/** The same words with the key in them, so that "2 blankets" is two of what is there. */
export const exact = (text: string, has: (what: string) => unknown) => { const k = clothIn(text, has), n = countIn(text); return k && has(k) ? `${n ? `${n} ` : ''}${k}` : text }
/** Beside the name of a thing: what one sees of it. */
export const stateOf = (what: string, b: { old: number; wet: number }): string[] => (OVER[what] || what === 'pillow' || what === 'cloth' ? [b.wet > 0.5 ? 'wet' : b.wet > 0.2 ? 'damp' : '', b.old > HOLES ? 'with holes' : ''].filter(Boolean) : [])

/** The state for who looks: what lies over him now is not in the heap or in his paws at the same time. */
export function laidOver(s: State, p: { x: number; z: number }): State {
  const { blanket } = covered(s, p)
  if (!blanket) return s
  const without = (g: Goods): Goods => { const { [blanket.what]: b, ...rest } = g; return b && b.n > 1 ? { ...rest, [blanket.what]: { ...b, n: b.n - 1 } } : rest }
  return blanket.in ? { ...s, heaps: s.heaps.map(h => (h.id === blanket.in ? { ...h, has: without(h.has) } : h)).filter(h => Object.keys(h.has).length) } : { ...s, carry: without(s.carry) }
}
