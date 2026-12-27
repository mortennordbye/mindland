/** What is still good when a thing is taken apart, by him or by the hand of the owner, and a sleeping mat that is carried. Pure functions, for the world and the windows. */
import { list, partsOf, some, stuff, STUFF, stuffIn, type Have } from './craft.ts'
import { clothIn } from './clothes.ts'
import type { Built, Goods, Heap } from './made.ts'
import { isOwn } from './own.ts'
import type { Way } from './state.ts'
import { isRing } from './stone.ts'

// ---- the sleeping mat

export const isMat = (b: Built) => b.what === 'bed of leaves'
const madeWith = (b: Built) => b.mix.soft?.of ?? ''
/** Woven, so that it rolls up. A bed of loose leaves he takes in his arms. */
export const rolls = (b: Built) => isMat(b) && (stuff(madeWith(b))?.bend ?? 0) > 0.5 && !/^bed\b/.test(b.name)
/** Kilos of all that is in it. */
export const weighs = (b: Built) => Object.values(b.mix).reduce((n, m) => n + Object.entries(partsOf(m)).reduce((n, [k, many]) => n + many * (stuff(k)?.kg ?? 0), 0), 0)
/** Does he mean this mat? "The mat", "my rolled-up sleeping mat", "woven mat", "grass mat", "mat of grass". */
export function matCalled(b: Built, name: string) {
  const m = /^(?:(?:the|my|a) )?((?:\S+ )*)(?:bed|mat|rug|nest)( of .+)?$/.exec(name.trim().toLowerCase())
  if (!isMat(b) || !m) return false
  const of = m[1]!.replace(/\b(sleeping|woven|rolled([- ]up)?|long|dry) /g, '').trim()
  return (!of || (!of.includes(' ') && stuffIn(of) === madeWith(b))) && (!m[2] || stuffIn(m[2]) === madeWith(b))
}
/** What lies on a bed: it has the same middle. */
export const onBed = (heaps: Heap[], b: Built) => (isMat(b) || b.what === 'bed' ? heaps.filter(h => !h.in && h.x === b.x && h.z === b.z) : [])

// ---- what comes back

/** The small thing that he names, with nothing beside its name but the, my, a or a number. "Rope bridge" is no rope. has: what is there, for a blanket or a cloak without its stuff. */
export function named(name: string, has: (what: string) => unknown): string | undefined {
  const t = name.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim().replace(/^(the|my) /, '').replace(/^(an?|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) /, '').replace(/^(grass|reed|straw) (?=(blanket|cloak)s?$)/, 'woven ')
  const k = stuffIn(t), one = !t.includes(' ')
  if (k && (one || t === 'clay pot' || [k, `${k}s`, stuff(k).one, stuff(k).many].includes(t))) return k
  const [head, of] = t.split(/ (?:of|from) (.+)/) // "rope of vines"
  return one ? clothIn(t, has) : head && of && STUFF[stuffIn(of) ?? ''] ? named(head, has) : undefined
}

/** How much of a part is still good when a thing that stands is taken apart. An own thing has few parts, and he only opens what holds them. Stones that only lie round a fire are as good as before. */
export const back = (b: Built, n: number) => (isRing(b) ? n : isOwn(b) ? n - Math.floor(n * b.wear) : Math.floor(n * 0.7 * (1 - b.wear)))

/** gives: what is still good. says: what became of the rest. no: it does not come apart, and why. */
export type Opened = { gives: Have; says: string } | { no: string }
const NOTHING = 'Nothing of it is good for anything now.'
/** These are one piece, or nothing in them can be used again. */
const WHOLE: Record<string, string> = {
  'sharp stone': 'The sharp stone is one piece. Nothing in it comes loose.', 'digging stick': 'The digging stick is one piece of wood with a point. Nothing in it comes loose.', board: 'A board is one piece of wood. It would only split into thin pieces.',
  shavings: 'The shavings are thin curls already. They would only fall to dust.', charcoal: 'Charcoal only falls to black dust.', 'berry colour': 'The colour is only juice. No berries come out of it again.',
  pot: 'The pot is hard from the fire. It would break into sharp pieces, and no soft clay is in it any more.', 'dry pot': 'The pot is dry. It would break into hard crumbs, and they are no soft clay.', thread: 'The thread is thin strands that turn round each other. Open, they are too short and too thin for anything.',
  'old knife': 'The blade is fast in the handle of the old knife. Nothing in it comes loose.', 'axe head': 'The axe head is one hard piece. Nothing in it comes loose.',
}
/** Woven or turned from strands: how many went in at the least. What they were only his ways can say. */
const STRANDS: Record<string, number> = { rope: 3, basket: 8, 'woven blanket': 8, 'woven cloak': 8 }
const SEWN: Record<string, number> = { 'cloth blanket': 3, 'cloth cloak': 2, pillow: 1 }
/**
 * A small thing that he can make for his paws, taken apart. old: how worn it is, 0 to 1. undefined: it is no such thing.
 * It never gives more than went in, and never more kilos than the thing has, so nothing is won when he makes it and opens it again. The binding is always lost.
 */
export function opened(what: string, ways: Pick<Way, 'key' | 'of'>[], old = 0): Opened | undefined {
  const no = Object.hasOwn(WHOLE, what) ? WHOLE[what] : undefined
  if (no) return { no }
  if (what === 'stone axe') return old < 0.5 ? { gives: { 'sharp stone': 1, stick: 1 }, says: 'What held the stone on the stick is torn.' } : { gives: { stick: 1 }, says: 'The stone is blunt, and it broke when it came loose.' }
  if (what === 'spear') return { gives: { ...(old < 0.5 && { 'sharp stone': 1 }), stick: 1 }, says: `The shaft was cut thin for the spear, and only a stick is left of it.${old < 0.5 ? '' : ' The stone is blunt, and it broke when it came loose.'}` }
  if (what === 'soft pot') return { gives: { clay: 1 }, says: 'The rest of the clay is thin and full of earth.' }
  if (what === 'cloth') return { gives: { thread: 2 }, says: 'The rest of the thread is in short pieces.' }
  if (Object.hasOwn(SEWN, what)) {
    const all = SEWN[what]!, n = all === 1 ? Number(old < 0.5) : Math.floor(all * (1 - old))
    return n ? { gives: { cloth: n }, says: what === 'pillow' ? 'What was in it is flat and in crumbs.' : n < all ? 'The rest of the cloth is full of holes.' : 'What held the pieces together is torn.' } : { gives: {}, says: NOTHING }
  }
  if (!Object.hasOwn(STRANDS, what)) return
  const kinds = [...new Set(ways.filter(w => w.key === what).flatMap(w => w.of.filter(k => STUFF[k] && !stuff(k).tool)))], of = kinds[0]
  if (!of || kinds.length > 1) return { no: `The strands of the ${stuff(what).one} are tight and thin. Nothing shows any more what they were before.` }
  const n = Math.min(Math.floor((STRANDS[what]! / 2) * (1 - old)), Math.floor(stuff(what).kg / stuff(of).kg + 1e-6))
  return n > 0 ? { gives: { [of]: n }, says: 'The rest of it is in short pieces.' } : { gives: {}, says: NOTHING }
}

/** All in a heap that comes apart, one by one. kinds: what it was. has: what lies there after that. no: why nothing in it comes apart. undefined: he made nothing of what lies there. */
export function openHeap(has: Goods, ways: Pick<Way, 'key' | 'of'>[], used: (what: string) => number): { kinds: string[]; has: Goods } | { no: string } | undefined {
  const all = Object.entries(has).flatMap(([k, b]) => { const o = opened(k, ways, stuff(k).tool ? used(k) : b.old); return o ? [{ k, b, o }] : [] }), open = all.flatMap(({ k, b, o }) => ('gives' in o ? [{ k, b, gives: o.gives }] : []))
  if (!open.length) return all[0] && 'no' in all[0].o ? { no: all[0].o.no } : undefined
  const out: Goods = Object.fromEntries(Object.entries(has).filter(([k]) => !open.some(o => o.k === k)))
  for (const { b, gives } of open) for (const [k, each] of Object.entries(gives)) {
    const n = each * b.n, was = out[k], mean = (a: number, c: number) => (was ? (a * was.n + c * n) / (was.n + n) : c)
    out[k] = { n: n + (was?.n ?? 0), old: mean(was?.old ?? 0, 0), wet: mean(was?.wet ?? 0, b.wet) }
  }
  return { kinds: open.map(o => o.k), has: out }
}
/** "1 vine lies", "2 bunches of long grass and 1 stick lie". */
export const lie = (all: Have) => { const l = Object.entries(all).map(([k, n]) => some(n, k)), text = list(l); return `${text} ${l.length > 1 || !text.startsWith('1 ') ? 'lie' : 'lies'}` }
