import type { Matter } from '../shared/matter.ts'
import type { Invention } from './inventions.ts'
import type { LawBook, Open } from './lawbook.ts'

/** One place where he pushed and the world had no answer. Only fixed fields: no word of his is in it. */
export type Wall = { key: string; act: string; of: string[]; heat: number; air: string; times: number; days: number; why: Open['why'] | 'no form' }
/** What the workshop may read of his life. names: what he wanted to invent, cut to a to z and spaces, at most 30 letters, and marked as data. */
export type Walls = { v: 1; day: number; kinds: number; depth: number; laws: number; judged: number; refused: number; walls: Wall[]; names: { name: string; tries: number; made: number }[]; deepest: string[] }
export function wallsOf(o: { book: LawBook; matter: Matter; inventions: readonly Invention[]; day: number }): Walls { throw new Error('not built yet') }
export const cleanName: (name: string) => string = () => { throw new Error('not built yet') }
