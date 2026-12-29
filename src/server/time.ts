import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

/** Where time comes from. His life, his mind and the animals ask only here, so a trial life can give them a faster one. */
export type Clock = {
  now(): number
  after(ms: number, what: () => void): () => void // gives back a function that stops it
  wait(ms: number, signal?: AbortSignal): Promise<void> // a signal ends it early, without an error
  readonly ahead?: number // so far his time is ahead of the real one. Not there: it is not
}
export const LONGEST = 2 ** 31 - 1 // a longer timer would go off at once
export const real: Clock = {
  now: () => Date.now(),
  after(ms, what) { const t = setTimeout(what, Math.min(ms, LONGEST)); return () => clearTimeout(t) },
  wait: (ms, signal) => sleep(Math.min(ms, LONGEST), undefined, { signal }).catch(() => undefined),
}

/**
 * His time can be ahead of the time of the computer: a night that went fast leaves it so, for good. The file says how far. It is a part of him, so each copy has it and a restore brings it back.
 * Without the file the two are the same. All that he lives through has his time. Money, copies, visitors and the computer itself have the real one.
 */
export const CLOCK = 'clock.json'
/** How far, in milliseconds, from the text of the file. */
export function aheadIn(text: string | undefined): number { try { const n = (JSON.parse(text ?? '{}') as { ahead?: unknown } | null)?.ahead; return typeof n === 'number' && n > 0 && Number.isFinite(n) ? n : 0 } catch { return 0 } } // a broken one: see heal() in revisions.ts
/** The day whose morning ends the fast night that the owner wants, only with "evening". An older program does not look at it. */
export function morningIn(dir: string): number | undefined { try { const n = (JSON.parse(readFileSync(join(dir, CLOCK), 'utf8')) as { morning?: unknown } | null)?.morning; return typeof n === 'number' && Number.isFinite(n) ? n : undefined } catch { return } }
export function aheadOf(dir: string): number { try { return aheadIn(readFileSync(join(dir, CLOCK), 'utf8')) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return 0 } }
