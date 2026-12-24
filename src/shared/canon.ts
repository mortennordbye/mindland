/** Data only. The general laws of nature and the raw kinds that the land has. The workshop changes this file by pull request. */
import type { Law } from './laws.ts'
import type { Kind } from './matter.ts'

export const CANON_KINDS: readonly Omit<Kind, 'id' | 'at'>[] = []   // sand, salt, ochre and so on: depth 0
export const CANON_LAWS: readonly Law[] = []                        // every input is { needs }, never { is } of a made kind
/** Other words for the same real thing: "char" is "charcoal". */
export const SAME: Readonly<Record<string, string>> = {}
