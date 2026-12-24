import type { Law, Question } from '../shared/laws.ts'
import type { Matter } from '../shared/matter.ts'

export type Open = { key: string; q: Question; times: number; at: number; last: number; why: 'no money' | 'no answer' | 'refused' }
export type LawFile = { v: 1; next: number; laws: Law[]; open: Open[]; day: string; spent: number; asked: number }
export const MOST_OPEN = 200
/** laws.json in the folder of his world, and the canon. Written only when something changed. open is capped at MOST_OPEN = 200, the oldest goes. */
export class LawBook {
  constructor(dir: string, matter: Matter) { throw new Error('not built yet') }
  get all(): readonly Law[] { throw new Error('not built yet') } // canon, then local
  find(q: Question): { law: Law; rounds: number } | undefined { throw new Error('not built yet') }
  add(l: Omit<Law, 'id' | 'used' | 'on'>): Law | string { throw new Error('not built yet') } // a text: why it is not lawful
  used(id: string): void { throw new Error('not built yet') }
  /** The owner switches a law. Off: it gives nothing more. What was made stays. A canon law can be switched off for this world too. */
  turn(id: string, on: boolean): void { throw new Error('not built yet') }
  wall(q: Question, why: Open['why'], now: number): void { throw new Error('not built yet') }
  get open(): readonly Open[] { throw new Error('not built yet') }
  /** The money of the judge today. */
  get today(): { spent: number; asked: number } { throw new Error('not built yet') }
  paid(usd: number, day: string): void { throw new Error('not built yet') }
  save(): void { throw new Error('not built yet') }
}
