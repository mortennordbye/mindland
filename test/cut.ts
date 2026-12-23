import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'

const WRITES = ['writeFileSync', 'renameSync', 'mkdirSync', 'rmdirSync', 'rmSync', 'fsyncSync', 'cpSync', 'appendFileSync'] as const
/**
 * Runs it, and the power goes at the write with this number: nothing reaches the disk any more, also not what tidies up. A file that was being written is half there.
 * True when it was cut, false when it came to its end before that.
 */
export function cut(at: number, run: () => void): boolean {
  const good = Object.fromEntries(WRITES.map(k => [k, fs[k]])) as Record<string, (...a: unknown[]) => unknown>, error = console.error
  let n = 0
  for (const k of WRITES) (fs as unknown as Record<string, unknown>)[k] = (...a: unknown[]) => {
    if (++n < at) return good[k]!(...a)
    if (n === at && k === 'writeFileSync') good[k]!(a[0], (a[1] as string | Buffer).slice(0, (a[1] as string | Buffer).length / 2))
    throw new Error('no power')
  }
  syncBuiltinESMExports(); console.error = () => {}
  try { run() } catch (e) { if (n < at) throw e } finally { Object.assign(fs, good); syncBuiltinESMExports(); console.error = error }
  return n >= at
}
/** All cuts, one after the other, until it comes to its end. Gives how many there were. */
export function eachCut(run: (cutHere: (work: () => void) => boolean, at: number) => boolean): number {
  for (let at = 1; ; at++) if (!run(work => cut(at, work), at)) return at - 1
}
