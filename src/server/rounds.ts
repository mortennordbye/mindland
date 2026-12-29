/**
 * Does he take up and lay down the same stuff in turns, and nothing comes of it? Only for the rest between two thoughts, see pace.ts: it forbids nothing and tells him nothing.
 * It reads where his stuff lies, not what he says. A load that comes to the house, a basket that gets full and stuff that is used up never look the same again, and each load that he gathers begins the count of all again. A round does: the same stuff, as much of it, in the same places as before. Pure, and it is not saved.
 */
import { HOUR } from '../shared/clock.ts'
import type { Goods, Heap } from '../shared/made.ts'

const LATELY = 2 * HOUR, WIDE = 3 // so long a round counts, and metres: a heap that lies so near is in the same place
type Seen = { all: number; is: string; was: { at: number; is: string }[] } // all: how much there is of it. is: where it lies now

export class Rounds {
  #kinds = new Map<string, Seen>()

  /** After each act. works: this act made or tried something, so what he took up for it was of use, and the count begins again. So it does when there is more of anything than before. Gives how many times the stuff that he has just moved lay just so lately, 0 when he moved nothing. */
  after({ carry, heaps }: { carry: Goods; heaps: readonly Heap[] }, now: number, works = false): number {
    const lies = new Map<string, { all: number; at: string[] }>(), add = (k: string, n: number, at: string) => { const o = lies.get(k) ?? { all: 0, at: [] }; o.all += n; o.at.push(`${at} ${n}`); lies.set(k, o) }
    for (const [k, b] of Object.entries(carry)) add(k, b.n, 'paws')
    for (const h of heaps) for (const [k, b] of Object.entries(h.has)) add(k, b.n, h.in ?? `${Math.round(h.x / WIDE)} ${Math.round(h.z / WIDE)} ${h.into ?? ''}`)
    for (const k of this.#kinds.keys()) if (!lies.has(k)) this.#kinds.delete(k)
    const grew = [...lies].some(([k, { all }]) => all > (this.#kinds.get(k)?.all ?? 0)) // he brought something in: a tool that he lays down to gather and takes up after it goes round for a reason
    let most = 0
    for (const [k, { all, at }] of lies) {
      const is = at.sort().join('; '), old = this.#kinds.get(k)
      if (works || grew || !old || old.all !== all) { this.#kinds.set(k, { all, is, was: [{ at: now, is }] }); continue }
      if (old.is === is) continue
      old.was = [...old.was.filter(o => o.at <= now && now - o.at < LATELY), { at: now, is }]; old.is = is
      most = Math.max(most, old.was.filter(o => o.is === is).length - 1)
    }
    return most
  }
}
