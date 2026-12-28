/** What he ever tried, as his whole journal has it: with which things, and by which act. Only for the question if he never did it. When the journal does not reach back to his first day, or a part of it cannot be read, nobody knows, and then nothing is said. */
import { actOf, parse } from '../shared/craft.ts'
import { HOUR } from '../shared/clock.ts'
import { words } from './alike.ts'
import type { Journal, Step } from './journal.ts'

/** Did he ever try something with a thing of this name? act: by this act. undefined: nobody knows. It says yes too often and never no by mistake: "stone" is also the smooth stone. */
export type Tried = (name: string, act?: string) => boolean | undefined
type Index = { all: Set<string>; by: Map<string, Set<string>>; to: number; whole: boolean }

const OTHER = '?' // a word for an act that we do not know, and what he laid down: grass on the leaning sticks is a cover too
const FIRST = HOUR, OPEN = 5 // so soon after the beginning of his life its journal begins; so many of the last steps can still get what came of them
const kept = new WeakMap<Journal, Index>()

function note(i: Index, s: Step): void {
  for (const d of s.did ?? []) {
    if (d.name !== 'try' && d.name !== 'put_down') continue
    const { things, what, on, idea, action } = d.input as Record<string, unknown>, named = [things, what, on].flat().filter((v): v is string => typeof v === 'string'), act = (d.name === 'try' && actOf(String(action ?? ''), String(idea ?? ''), {})) || OTHER
    const by = i.by.get(act) ?? new Set<string>(); i.by.set(act, by)
    for (const w of words([...named, ...named.flatMap(v => parse(v)?.what ?? []), idea, d.result].filter(v => typeof v === 'string').join(' '))) { if (d.name === 'try') i.all.add(w); by.add(w) }
  }
}
/** born: when his life began. */
export function triedIn(journal: Journal, born: number): Tried {
  const had = kept.get(journal), i: Index = had ?? { all: new Set(), by: new Map(), to: 0, whole: false }
  if (had) { for (const s of journal.steps) if (s.id > had.to - OPEN) { note(i, s); i.to = Math.max(i.to, s.id) } } else {
    let last: Step | undefined, gap = false
    for (const s of journal.back()) { if (last && last.id - s.id !== 1) gap = true; note(i, s); i.to = Math.max(i.to, s.id); last = s }
    i.whole = !!last && !gap && last.id === 1 && last.at - born < FIRST
    kept.set(journal, i)
  }
  return (name, act) => {
    const own = name.toLowerCase().split(/ of /).map(p => p.trim().split(' ').at(-1)!), all = act ? i.by.get(act) : i.all, is = own.flatMap(p => [...words(p)])
    return is.some(w => all?.has(w)) ? true : i.whole && is.length > 0 && !(act && is.some(w => i.by.get(OTHER)?.has(w))) ? false : undefined
  }
}
