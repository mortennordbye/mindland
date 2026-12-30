/** What happens after a fault in our code. The program goes on where that is safe, and the log says what broke and where. */
import type { Clock } from './time.ts'

/** goOn is on only in the real program. In a test or a trial a fault comes out as it is, so that somebody sees it. */
export const faults = { goOn: false, count: 0 } // count: for the numbers, each one, also when the log has it already

/** What broke, and the first line of our own code where it did. */
export function faultIn(e: unknown): string {
  if (!(e instanceof Error)) return String(e)
  const at = e.stack?.split('\n').map(l => /\/(src\/[^)]+)/.exec(l)?.[1]).find(Boolean)
  return `${e.name}: ${e.message}${at ? ` at ${at}` : ''}`
}

/** An input that nobody can read. Only the words of this error reach him. Any other error is a fault of ours, and he never sees its text. */
export class Unclear extends TypeError {}

const seen = new Set<string>() // the faults that the log has
/** Does something of a side part: the animals, his habits, the hand of the owner. A fault in it must not end his life, and the log gets each kind of it once. false: it broke. */
export function aside(part: string, what: () => void): boolean {
  try { what(); return true } catch (e) {
    if (!faults.goOn) throw e
    faults.count++
    const text = `A side part of the world broke, and the world goes on without this step (${part}): ${faultIn(e)}`, kind = `${part} ${text.split(' at ').at(-1)} ${(e as Error | undefined)?.name}`
    if (!seen.has(kind)) { seen.add(kind); console.error(text) }
    return false
  }
}
/** After a fault a side part waits so long. The cause can be in what is saved, and then the next step breaks too. */
export const REST = 60_000
/**
 * The timer of a side part. wait: how long until its next step. again: sets the timer for the one after it, and gets the shortest time that it may wait.
 * Without again it is one step alone. Gives back a function that stops it.
 */
export function step(clock: Clock, part: string, wait: () => number, what: () => void, again?: (least: number) => void): () => void {
  let ms = REST
  aside(part, () => { const n = wait(); if (Number.isNaN(n)) throw new Error('nobody knows when the next step is'); ms = n })
  return clock.after(ms, () => { const well = aside(part, what); again?.(well ? 0 : REST) })
}
