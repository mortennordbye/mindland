/**
 * Does he take up and lay down the same stuff in turns, and nothing comes of it? Only for the rest between two thoughts, see pace.ts: it forbids nothing and tells him nothing.
 * With "turns" it also says what an act left behind in the world: more than he ever had, or only the same things in the same places as before. See Wishes.asBefore().
 * It reads where his stuff lies, not what he says. A load that comes to the house, a basket that gets full and stuff that is used up never look the same again, and each load that he gathers begins the count of all again. A round does: the same stuff, as much of it, in the same places as before. Pure. Only the most that there ever was is saved, with his wishes.
 */
import { words } from './alike.ts'
import { called } from './begun.ts'
import { HOUR } from '../shared/clock.ts'
import type { Built, Goods, Heap } from '../shared/made.ts'
import { plainOf } from '../shared/craft.ts'
import { isOwn } from '../shared/own.ts'

const LATELY = 2 * HOUR, WIDE = 3 // so long a round counts, and metres: a heap that lies so near is in the same place
const OFTEN_IN = 12 * HOUR, WORK = 0.02, MENDS = 0.04 // so long the same place counts for what an act left behind. Hours of work, and how much of a hole is closed: less is nothing
type Seen = { all: number; is: string; was: { at: number; is: string }[] } // all: how much there is of it. is: where it lies now

/** What an act left behind in the world. */
export type Left = { built: readonly Built[]; more: readonly string[]; again: boolean }
const NOTHING_LEFT: Left = { built: [], more: [], again: false }

/** Work that leaves something behind and that no count of his things shows: earth that he opened, food that he cooked, what he found out. */
const LEAVES = /^(Dug|Worked on|Cut|Split|Broke|Carved|Hollowed|Peeled|Pulled|Pushed|Cleared|Felled|Planted|Sowed|Watered|Weeded|Harvested|Milked|Fed|Gave|Cooked|Baked|Dried|Crushed|Ground|Threshed|Pressed|Caught (?!no )|Drew|Wrote|Sang|Played|Found (?!no )|Lit|Made (?:a )?fire|Opened|Closed|Filled|Poured|Scattered|Stroked|Named|Burned)\b/
const PLAYS = /\b(throw\w*|toss\w*|fetch\w*|play\w*|skim\w*|game)\b/i, SIDE = /^(left|right|front|back|half)$/, HOUSE = /\b(house|home|hut|cabin)\b/i
/** Did this act change something that these words name: a part of his house, a thing, more of a stuff than he ever had, or work that leaves something behind? said: for a wish that stood still, what the act was about in his own words. Then such work must be about the same. */
export function changes(text: string, left: Left, news: readonly string[], said?: string): boolean {
  const of = words(text), names = (t: string) => [...words(t)].some(w => of.has(w) && !SIDE.test(w)) // "the left half" alone names no thing
  return left.built.some(b => names(called(b)) || (!!b.site && HOUSE.test(text))) || left.more.some(k => names(plainOf(k))) || news.some(t => LEAVES.test(t) && (said === undefined || names(said) || names(t) || (/\bfire\b/.test(t) && /\bwarm/i.test(text))))
}
/** Did this act leave all as it was? It did not work, he only threw or tried something out, or what he laid down lies where it lay before. wish: what it was for. To play is no work in vain. */
export function asItWas(name: string, news: readonly string[], failed: boolean, left: Left, wish: string): boolean {
  if (name === 'try' || name === 'go_on') return failed || left.again || (news.some(t => /^(Tried out|Threw) /.test(t)) && !PLAYS.test(wish))
  return name === 'put_down' && (failed || left.again)
}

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

  #best: Map<string, number> // the most that there ever was of a stuff, or of the work in a thing
  #looked = false
  /** best: what was saved with his wishes before the program stopped, see Wishes.asBefore(). Without it what lies there at the start is the most. */
  constructor(best: Readonly<Record<string, number>> = {}) { this.#best = new Map(Object.entries(best)) }
  get best(): Record<string, number> { return Object.fromEntries(this.#best) }
  #wear = new Map<string, number>()
  #spots = new Map<string, Seen>()
  /** After each act: what it left behind. built: the things and parts with more work in them than ever, or mended. more: the stuff of which there is more than ever. again: what he moved lies now where it lay before, and nothing new came in between. A line that he takes down and makes anew is no more work than before. The first time it only looks. */
  left({ carry, heaps, built }: { carry: Goods; heaps: readonly Heap[]; built: readonly Built[] }, now: number): Left {
    const first = !this.#looked, work = new Map<string, { n: number; of: Built }>(), goods = new Map<string, { all: number; at: string[] }>(), place = (o: { x: number; z: number }) => `${Math.round(o.x / WIDE)} ${Math.round(o.z / WIDE)}`, mended: Built[] = [], wear = new Map<string, number>()
    const lay = (k: string, n: number, at: string) => { const o = goods.get(k) ?? { all: 0, at: [] }; o.all += n; o.at.push(`${at} ${n}`); goods.set(k, o) }
    for (const b of built) {
      const key = b.site ? `${b.site} ${b.what} ${b.side ?? ''}` : `${b.what} ${b.name}`, n = (work.get(key)?.n ?? 0) + (isOwn(b) ? 1 : b.work - b.left)
      work.set(key, { n, of: b }); wear.set(b.id, b.wear)
      if ((this.#wear.get(b.id) ?? 0) - b.wear > MENDS) mended.push(b)
    }
    for (const [k, b] of Object.entries(carry)) lay(k, b.n, 'paws')
    for (const h of heaps) for (const [k, b] of Object.entries(h.has)) lay(k, b.n, h.in ?? place(h))
    const more = [...goods].filter(([k, o]) => o.all > (this.#best.get(k) ?? 0)).map(([k]) => k), grew = [...work].filter(([k, o]) => o.n > (this.#best.get(k) ?? 0) + WORK).map(([, o]) => o.of)
    for (const [k, o] of goods) this.#best.set(k, Math.max(o.all, this.#best.get(k) ?? 0))
    for (const [k, o] of work) this.#best.set(k, Math.max(o.n, this.#best.get(k) ?? 0))
    this.#wear = wear
    const all = [...new Set([...grew, ...mended])]
    if (more.length || all.length) this.#spots.clear()
    for (const b of built) if (!b.site && b.what !== 'mailbox') lay(b.id, 1, b.held ? 'paws' : place(b)) // what he built and can carry goes round too
    for (const k of this.#spots.keys()) if (!goods.has(k)) this.#spots.delete(k) // eaten, burned or used up: what he brings after it is new
    this.#looked = true
    let again = false
    for (const [k, { all, at }] of goods) {
      const is = at.sort().join('; '), old = this.#spots.get(k)
      if (!old || old.all !== all) { this.#spots.set(k, { all, is, was: [{ at: now, is }] }); continue }
      if (old.is === is) continue
      const was = old.was.filter(o => o.at <= now && now - o.at < OFTEN_IN)
      again ||= was.some(o => o.is === is)
      this.#spots.set(k, { all, is, was: [...was, { at: now, is }] })
    }
    return first ? NOTHING_LEFT : { built: all, more, again }
  }
}
