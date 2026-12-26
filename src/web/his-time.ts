/** His time in the page. The server tells it now and then, and between two times it goes on here: as fast as the server says, because a short night runs much faster. */
const SMALL = 120_000 // a difference up to this goes away bit by bit, so nothing in the picture jumps
const ALONE = 300_000 // so far it runs fast without news

export class HisTime {
  #from = 0 // his time at the last news
  #at = 0 // our time then
  #speed = 1
  #off = 0 // so far the page was from it then
  readonly #our: () => number
  constructor(our: () => number = Date.now) { this.#our = our }
  take(now: number, speed = 1) {
    const was = this.now, off = was - now
    this.#off = this.#at && Math.abs(off) < SMALL ? off : 0
    this.#from = now; this.#at = this.#our(); this.#speed = speed
  }
  /** Behind: it goes twice as fast until it is right. In front: half as fast. So it never goes back. */
  get now(): number {
    const ms = this.#our() - this.#at, gone = Math.min(ms * this.#speed, ALONE + ms), off = this.#off
    return this.#from + gone + (off > 0 ? Math.max(0, off - gone / 2) : Math.min(0, off + gone))
  }
}
