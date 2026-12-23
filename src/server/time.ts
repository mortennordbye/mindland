import { setTimeout as sleep } from 'node:timers/promises'

/** Where time comes from. His life, his mind and the animals ask only here, so a trial life can give them a faster one. */
export type Clock = {
  now(): number
  after(ms: number, what: () => void): () => void // gives back a function that stops it
  wait(ms: number, signal?: AbortSignal): Promise<void> // a signal ends it early, without an error
}
const LONGEST = 2 ** 31 - 1 // a longer timer would go off at once
export const real: Clock = {
  now: () => Date.now(),
  after(ms, what) { const t = setTimeout(what, Math.min(ms, LONGEST)); return () => clearTimeout(t) },
  wait: (ms, signal) => sleep(Math.min(ms, LONGEST), undefined, { signal }).catch(() => undefined),
}
