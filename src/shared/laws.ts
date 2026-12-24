/** Laws as data: what comes of an act with things that are like this, in surroundings like these. Pure: no disk, no clock, no chance. */
import type { Action } from './craft.ts'
import type { Heat, Kind, Prop, ShapeBase, Hue } from './matter.ts'

/** What is true round the try. vessel: the kind that it lies in, when it lies in something. */
export type Around = { heat: Heat; water: boolean; air: 'open' | 'closed' | 'blown'; vessel?: string; light: boolean }
/** A demand on one property. */
export type Need = { prop: Prop; least?: number; most?: number }
/** One group of inputs. as: its part in the law, for the texts. is: a real identity (local laws). needs: a pattern (canon laws). n: how many go into one round. stays: it is not used up. */
export type Input = { as: string; n: number; stays?: true } & ({ is: string } | { needs: Need[] })
/** What comes out. A kind by its real identity. When no such kind exists yet, make is there, and the kind is made from it. */
export type Output = { is: string; n: number; make?: { props: Partial<Record<Prop, number>>; shape: ShapeBase; hue?: Hue; from?: string } } // from: the "as" of the input whose other properties it keeps
export type Law = {
  id: string                        // "c:" and a name for the canon, "j:" and a number for a judged one, "o:" for one that the owner wrote
  v: 1
  act: Action
  inputs: Input[]
  around: Partial<{ heat: [least: Heat, most: Heat]; water: boolean; air: Around['air'][]; vessel: Need[]; light: boolean }>
  hours: number                     // for one round, with bare paws
  gives: Output[]                   // empty: it is a law that nothing comes of it
  sees: string                      // what he sees. Passes mayReachHim()
  source: 'canon' | 'judge' | 'owner'
  on: boolean
  at: number
  model?: string
  used: number
}
/** The same question always has the same key: the act, the "is" of each input in order of the alphabet, and the surroundings in steps. */
export type Question = { act: Action; of: { is: string; n: number; kg: number; props: Partial<Record<Prop, number>> }[]; around: Around }
export function keyOf(q: Question): string { throw new Error('not built yet') }
/** Does this law cover the question? rounds: how many times it fits into what he holds. */
export function covers(l: Law, q: Question, kindOf: (is: string) => Kind | undefined): { rounds: number } | undefined { throw new Error('not built yet') }
/** What one use of a law does. uses and gives are by "is". Never more kilos out than in: when the law would do that, it throws, and no caller may catch it to go on. */
export function apply(l: Law, q: Question, rounds: number, kindOf: (is: string) => Kind | undefined): { uses: Record<string, number>; gives: Output[]; hours: number; sees: string } { throw new Error('not built yet') }
/** All that must be true of a law before it may exist. A text: why not. */
export function lawful(l: Law, kindOf: (is: string) => Kind | undefined): true | string { throw new Error('not built yet') }
/** The first law that covers it: canon before local, and in each the one with the most demands first. Only laws that are on. */
export function find(laws: readonly Law[], q: Question, kindOf: (is: string) => Kind | undefined): { law: Law; rounds: number } | undefined { throw new Error('not built yet') }
/** The heat at a spot, from what stands there. Pure. walls: the holdsHeat of what stands round the fire. blown: something moves air into it. */
export function heatOf(o: { fire: boolean; coal: boolean; walls: number; blown: boolean; sun: number }): Heat { throw new Error('not built yet') }
/** What he is told when he begins something that no form and no law covers. */
export const BEGUN = 'You begin, and you watch what comes of it.'
