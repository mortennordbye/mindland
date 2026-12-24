import type Anthropic from '@anthropic-ai/sdk'
import type { Law, Output, Question } from '../shared/laws.ts'
import type { Hue, Matter, Prop, ShapeBase } from '../shared/matter.ts'
import type { Purse } from './cost.ts'
import type { LawBook } from './lawbook.ts'
import type { Client } from './mind.ts'

export const JUDGE_SHARE = 0.1   // of the limit of a day
export const JUDGE_MOST = 12     // questions in one day
export const JUDGE_TOKENS = 600  // the longest answer
/** The request. One tool that it must use, and nothing else. No word of his is in it: only the fields of the question. */
export function asks(q: Question, model: string): Anthropic.MessageCreateParamsNonStreaming { throw new Error('not built yet') }
/** The filled form, as the model gave it. */
export type Answer = { happens: boolean; hours: number; sees: string; uses: { is: string; n: number }[]; gives: { is: string; n: number; shape: ShapeBase; hue?: Hue; props: Partial<Record<Prop, number>> }[] }
/** Reads the form out of the answer. Throws TypeError when it is not the form. */
export function read(m: Anthropic.Message): Answer { throw new Error('not built yet') }
/** Makes a law of it, with every number inside LIMITS and the kilos cut down to what went in. A text: why it cannot be a law. sees that fails mayReachHim() is replaced by plainSees(). */
export function lawOf(a: Answer, q: Question, matter: Matter, now: number, model: string): Omit<Law, 'id' | 'used' | 'on'> | string { throw new Error('not built yet') }
/** A sentence from the properties alone, for when the judge wrote none that may reach him. */
export function plainSees(q: Question, gives: Output[], matter: Matter): string { throw new Error('not built yet') }
export type JudgeParts = { client: Client; purse: Pick<Purse, 'today' | 'limit' | 'empty' | 'pay'>; model: string; book: LawBook; matter: Matter; now: () => number; day: () => string }
export class Judge {
  constructor(o: JudgeParts) { throw new Error('not built yet') }
  /** Can it ask now? Not when the day's money of the judge is gone, the purse is empty, the count is full, or a question is on its way. */
  get can(): boolean { throw new Error('not built yet') }
  /** Asks once. Gives the new law, or undefined with the wall written into the book. Never throws. Never asks the same key twice. */
  decide(q: Question): Promise<Law | undefined> { throw new Error('not built yet') }
}
