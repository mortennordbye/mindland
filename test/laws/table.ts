/** A small table of kinds for the tests of the laws and of the canon. It is made from the contract, so it needs no Matter. */
import { STUFF } from '../../src/shared/craft.ts'
import { MATERIALS } from '../../src/shared/nature.ts'
import { CANON_KINDS } from '../../src/shared/canon.ts'
import type { kindFrom } from '../../src/shared/laws.ts'
import { LIMITS, type Kind } from '../../src/shared/matter.ts'

/** The limits of matter.ts. While that file is only types, a small table stands in for them. */
export function limits() {
  if (Object.keys(LIMITS).length) return
  for (const p of ['long', 'stiff', 'sticky', 'burns', 'tinder', 'sharp', 'hard', 'tight', 'leafy', 'flat', 'soft', 'heavy', 'risk', 'clear', 'shine', 'dye', 'brittle', 'grain', 'wet', 'holdsHeat', 'conducts', 'pulls', 'springy', 'rings', 'dissolves', 'bites', 'salt', 'glows']) LIMITS[p] = [0, 1]
  Object.assign(LIMITS, { kg: [0.001, 60], bend: [0, 2], food: [0, 60], drink: [0, 60], keeps: [0, 5000], fuel: [0, 24], melts: [0, 5], fires: [0, 5] })
}
type New = NonNullable<ReturnType<typeof kindFrom>>
/** A table of kinds from the contract: the fixed stuff and the raw kinds, found by what they are. */
export function table() {
  const by = new Map<string, Kind>()
  for (const [is, s] of Object.entries(STUFF)) by.set(is, { ...s, id: is, is, shape: 'lump', depth: (MATERIALS as readonly string[]).includes(is) ? 0 : 1, of: [], at: 0 })
  for (const k of CANON_KINDS) by.set(k.is, { ...k, id: `~${by.size.toString(36)}`, at: 0 })
  return { kindOf: (is: string) => by.get(is), all: () => [...by.values()], add: (k: New) => { by.set(k.is, { one: 'thing', many: 'things', ...k, id: `~${by.size.toString(36)}`, at: 0 }) } }
}
