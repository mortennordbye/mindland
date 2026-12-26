/**
 * Is his life in order? He has a roof, a bed under it, food at home for a day, and he once made a fire. As long as one of them is missing, he does not sit through his day: see #upAgain() in world.ts.
 * Only what he can see or knows himself. It reads, and changes nothing. Only with "sense".
 */
import { isBed } from '../shared/clothes.ts'
import { list, stuff } from '../shared/craft.ts'
import { roofed } from '../shared/made.ts'
import { FOOD_A_DAY } from '../shared/need.ts'
import type { State } from '../shared/state.ts'
import { atHome, foodHeaps, homesWith, larders } from '../shared/store.ts'

/** What is still missing, in words that are true as a fact. Empty: his life is in order. stores: his food as he last saw it. */
export function missing(s: State, stores?: Parameters<typeof foodHeaps>[1]): string[] {
  const roofs = homesWith(s).filter(roofed), out: string[] = []
  if (!roofs.length) out.push('you have no roof of your own')
  else if (!s.built.some(b => isBed(b) && !b.held && b.left <= 0 && roofs.some(h => atHome(b, h)))) out.push('no bed that is finished lies under your roof')
  const food = larders(s, foodHeaps(s, stores)).flatMap(o => o.heaps).reduce((n, h) => n + Object.entries(h.has).reduce((m, [k, b]) => m + (stuff(k)?.food ?? 0) * b.n, 0), 0)
  if (food < FOOD_A_DAY) out.push(food > 0 ? 'the food at home is less than you eat in one day' : 'there is no food at home')
  if (!s.ways.some(w => w.key === 'fire')) out.push('you have never made a fire')
  return out
}
/** What he hears when he gets up. */
export const satLong = (of: string[]): string => `You have sat for a good while, and it is still day. ${list(of).replace(/^./, c => c.toUpperCase())}.`
