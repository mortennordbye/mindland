import { dayNumber } from '../shared/clock.ts'
import type { Entry } from '../shared/state.ts'
import { alike } from './memory.ts'
import { Shelf } from './shelf.ts'

const NEAR = 60 // so many of the last entries stay in the state, which is saved at each change
const LONG = 6000 // so many letters he reads at one time

const START = 3, START_LONG = 4000 // so many entries, and so many letters, stand at the beginning of a conversation
/** What he has in his head at the beginning of a conversation: the last ones since this time, and none that is nearly the same as a newer one. */
export function lately(all: readonly Entry[], since: number): Entry[] {
  const out: Entry[] = []
  let size = 0
  for (const e of all.toReversed()) {
    if (e.at < since || out.length === START) break
    if (out.some(n => alike(e.text, n.text))) continue
    if ((size += e.text.length) > START_LONG && out.length) break
    out.unshift(e)
  }
  return out
}

/** All that he ever wrote in his diary, or kept in his head before he could write. The last entries are in the state, the older ones on the shelf. */
export class Diary {
  #old: Shelf<Entry>
  constructor(dir: string) { this.#old = new Shelf<Entry>(dir, 'diary', e => `${e.at} ${e.text}`) }

  all(now: readonly Entry[]): readonly Entry[] { return this.#old.with(now) }
  /** What stays in the state. */
  near(now: Entry[]): Entry[] { return this.#old.less(now, NEAR) }

  /** The last pages, or those from a day on. Only whole ones. */
  read(now: readonly Entry[], o: { born: number; when: (at: number) => string; day?: number | undefined; paper: boolean; long?: number }): string {
    const all = this.all(now), dayOf = (e: Entry) => dayNumber(o.born, e.at), line = (e: Entry) => `${o.when(e.at)}: ${e.text}`, long = o.long ?? LONG
    if (!all.length) return o.paper ? 'Your diary is empty.' : 'You have kept no thoughts.'
    let from = all.length, to = all.length, size = 0
    if (o.day === undefined) while (from > 0 && ((size += line(all[from - 1]!).length + 1) <= long || from === to)) from--
    else {
      from = to = all.findIndex(e => dayOf(e) >= o.day!)
      if (from < 0) return `${o.paper ? 'Nothing stands in it' : 'You kept no thought'} from day ${o.day} or later. The last ${o.paper ? 'page' : 'one'} is from day ${dayOf(all.at(-1)!)}.`
      while (to < all.length && ((size += line(all[to]!).length + 1) <= long || to === from)) to++
    }
    const what = o.paper ? 'page' : 'thought', some = all.slice(from, to)
    return [
      o.day !== undefined && dayOf(some[0]!) !== o.day && `There is no ${what} from day ${o.day}.`,
      from > 0 && `The ${what} before ${some.length > 1 ? 'these' : 'this one'} is from day ${dayOf(all[from - 1]!)}, and the first one is from day ${dayOf(all[0]!)}.`,
      ...some.map(line),
      to < all.length && `The next ${what} is from day ${dayOf(all[to]!)}.`,
    ].filter(Boolean).join('\n')
  }
}
