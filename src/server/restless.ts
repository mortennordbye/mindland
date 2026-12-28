import { HOUR } from '../shared/clock.ts'

/** With "restless": legs that slept enough and have sat for long do not want to sit any longer. He feels it, and what he does then is his own. The world decides if his body is well enough for it. */
const FIRST = 0.5, LATER = 1 / 6, LOOKS_BACK = 4, MUCH = 1.5 // hours: a good rest, the shortest one when he has rested already, over so many hours, and what is a lot in that time
/** So long he lies there when no sleep comes. */
export const LIES = 10 // minutes

export class Restless {
  #rests: { start: number; to: number }[] = [] // the rests of the last hours. After a new start of the program nobody knows them, and he can sit a little longer once
  /** The rest that began at start goes on until now. */
  sits(start: number, now: number): void {
    const last = this.#rests.at(-1)
    if (last?.start === start) last.to = Math.max(last.to, now); else this.#rests.push({ start, to: now })
    this.#rests = this.#rests.filter(r => now - r.to < LOOKS_BACK * HOUR && r.start <= now)
  }
  /** What he feels when it is enough. first: he had not rested before it. undefined: he can sit on. */
  feels(start: number, now: number): { text: string; first: boolean } | undefined {
    const from = now - LOOKS_BACK * HOUR, before = this.#rests.filter(r => r.start !== start).reduce((n, r) => n + Math.max(0, r.to - Math.max(r.start, from)), 0) / HOUR, sat = (now - start) / HOUR
    if (sat < Math.max(LATER, FIRST - before) - 1e-9) return undefined
    return { first: before < LATER, text: before + sat >= MUCH ? 'Your legs are restless. You have been still for a long time in these hours, and you are not tired.' : 'Your legs became restless, and you are not tired.' }
  }
}
