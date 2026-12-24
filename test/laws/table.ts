/** The table of a new world for the tests of the laws and of the canon: the fixed stuff and the raw kinds, in the real Matter. */
import { STUFF } from '../../src/shared/craft.ts'
import { CANON_KINDS } from '../../src/shared/canon.ts'
import type { kindFrom } from '../../src/shared/laws.ts'
import { isOf, Matter, type Kind } from '../../src/shared/matter.ts'

export function table() {
  const m = new Matter()
  for (const k of CANON_KINDS) m.add(k, 0)
  const fixed = Object.keys(STUFF).filter(k => k[0] !== '~').map(k => m.byIs(isOf(k))!)
  return { matter: m, kindOf: (is: string) => m.byIs(is), all: (): Kind[] => [...fixed, ...m.file.kinds], add: (k: NonNullable<ReturnType<typeof kindFrom>>) => m.add(k, 0) }
}
