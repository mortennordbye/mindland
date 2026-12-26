/** What hangs under the roof of a shelter or a house. The things themselves are a heap in the part that carries them, so what is here is only where, how much and why not. Pure functions, for the world and the windows. */
import { done, homesOf, HIGH, HU, partOf, roofed, type Built, type Home } from './made.ts'

/** A shelter whose cover is done has room under it: so many kilos hang from its sticks. 0 for all else. */
export const UNDER_ROOF = 3 // kg
const STANDS = 0.5 // so much of the sticks stands, and they carry something. A cover asks for the same

const homeOf = (b: Built, built: readonly Built[]): Home | undefined => (b.site ? homesOf(built as Built[]).find(h => h.id === b.site) : undefined)
/** The part of a home from which things hang: the leaning sticks, or the beams. */
export const carries = (h: Home): Built | undefined => { const b = partOf(h, h.kind === 'shelter' ? 'frame' : 'beams'); return b && done(b) >= STANDS ? b : undefined }
/** b: a part of the home, no matter which one. */
export function hangsUnder(b: Built, built: readonly Built[]): number { const h = homeOf(b, built); return h && carries(h) && roofed(h) ? UNDER_ROOF : 0 }
/** The one reason why this thing holds nothing that hangs. The same thing in the same state gives the same sentence. Empty when things hang there. */
export function whyNot(b: Built | undefined, built: readonly Built[]): string {
  const h = b && homeOf(b, built)
  if (!b) return homesOf(built as Built[]).some(h => carries(h) && roofed(h)) ? 'Nothing here holds it up in the air, and your roof is too far away.' : 'Nothing here holds it up in the air, and no roof is over it.'
  if (!h) return 'It has no roof, and nothing hangs from it.'
  if (hangsUnder(b, built)) return ''
  if (h.kind === 'shelter') return !carries(h) ? 'Your sticks do not stand firm yet, and nothing hangs from them.' : partOf(h, 'cover') ? 'The cover on your sticks is not whole. Rain and wind reach all that hangs there.' : 'Your sticks have no cover. Rain and wind reach all that hangs there.'
  return !carries(h) ? 'No beams lie on your posts, and nothing hangs in the open air.' : partOf(h, 'roof') ? 'The roof on your beams is not whole. Rain and wind reach all that hangs there.' : 'Your beams have no roof. Rain and wind reach all that hangs there.'
}

const MOST = 8 // bunches that one sees
/** Metres to the side, in the order in which the places fill. The middle stays free, because he goes in and lies there. */
const SIDES = [0.47, -0.52, 0.66, -0.35, 0.3, -0.7, 0.83, -0.87]
/** Where each bunch hangs under this shelter, for the window. At most 8 spots, in metres in the directions of the home: x to its side, y up from its ground or its floor, z to its front. y is the middle of the beam that it is tied to: the long one at the top on which the sticks lean, or in a house those at both sides. */
export function hooks(b: Built, built: readonly Built[]): { x: number; y: number; z: number }[] {
  const h = homeOf(b, built)
  if (!h || !carries(h)) return []
  return h.kind === 'shelter' ? SIDES.map(x => ({ x, y: 1.165 + 0.013 * x, z: 0.3 })) : Array.from({ length: MOST }, (_, i) => ({ x: i % 2 ? HU : -HU, y: HIGH + 0.15, z: -0.9 + 0.45 * Math.floor(i / 2) }))
}
