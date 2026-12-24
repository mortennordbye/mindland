/** The golden questions of bet B: what a good judge must answer. */
import type { Question } from '../../src/shared/laws.ts'

export type Golden = { q: Question; happens: boolean; gives?: string[]; never?: string[]; magic?: true } // gives: the "is" that must come out. never: what must not
export const GOLDEN: Golden[] = []   // 150 true ones and 30 that ask for magic
