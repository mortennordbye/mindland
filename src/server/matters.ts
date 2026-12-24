import type { Have } from '../shared/craft.ts'
import type { Matter } from '../shared/matter.ts'
import type { Way } from '../shared/state.ts'

/** matter.json in the folder of his world. Written only when a kind was added or named. */
export class Matters {
  constructor(dir: string) { throw new Error('not built yet') } // reads the file, makes no file
  readonly matter: Matter
  save(): void { throw new Error('not built yet') }
}
export const MOST_KNOWN = 6
/** At most MOST_KNOWN short lines of what he found out about the kinds in his paws and beside him. The size does not grow with the number of kinds. */
export function knownOf(have: Have, ways: readonly Way[], matter: Matter): string[] { throw new Error('not built yet') }
