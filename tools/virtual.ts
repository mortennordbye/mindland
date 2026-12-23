import type { Clock } from '../src/server/time.ts'

/** A clock that jumps from one timer to the next. It stands still while a request to Claude or a picture is on its way. */
export class Virtual implements Clock {
  #at: number
  #busy = 0
  #free: (() => void) | undefined
  #timers: { at: number; what: () => void }[] = []

  constructor(at: number) { this.#at = at }
  now = () => this.#at

  after(ms: number, what: () => void) {
    const t = { at: this.#at + Math.max(1, ms || 0), what }, i = this.#timers.findIndex(o => o.at > t.at)
    this.#timers.splice(i < 0 ? this.#timers.length : i, 0, t) // in order, and the first one in goes first
    return () => { const i = this.#timers.indexOf(t); if (i >= 0) this.#timers.splice(i, 1) }
  }
  wait(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.resolve()
    return new Promise(done => { const stop = this.after(ms, done); signal?.addEventListener('abort', () => { stop(); done() }, { once: true }) })
  }

  /** Real work: time does not go on before it is done. */
  async hold<T>(work: () => Promise<T>): Promise<T> {
    this.#busy++
    try { return await work() } finally { if (!--this.#busy) this.#free?.() }
  }
  async #quiet() {
    for (;;) {
      await new Promise(r => setImmediate(r)) // all that waits for a finished promise runs before this
      if (!this.#busy) return
      await new Promise<void>(r => { this.#free = r })
    }
  }

  /** Lets time go on until then, or until stop() is true. */
  async run(end: number, stop: () => boolean = () => false): Promise<void> {
    for (;;) {
      await this.#quiet()
      if (stop()) return
      const t = this.#timers[0]
      if (!t || t.at > end) { this.#at = Math.max(this.#at, end); return }
      this.#timers.shift()
      this.#at = Math.max(this.#at, t.at)
      t.what()
    }
  }
}
