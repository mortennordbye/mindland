import { createHash } from 'node:crypto'
import { DAY } from '../shared/clock.ts'
import { ACTIONS, STUFF } from '../shared/craft.ts'
import type { Kind, Matter } from '../shared/matter.ts'
import type { Invention } from './inventions.ts'
import type { LawBook, Open } from './lawbook.ts'

/**
 * One place where he pushed and the world had no answer. Only fixed fields: no word of his is in it.
 * key: always the same for the same wall, and it says nothing. of: what the things really are, without how many.
 * heat: 0 to 5, or -1 when nobody knows. air: open, closed, blown or unknown. days: from the first time to the last, in his days.
 */
export type Wall = { key: string; act: string; of: string[]; heat: number; air: string; times: number; days: number; why: Open['why'] | 'no form' }
/**
 * What the workshop may read of his life. An agent that can write code reads it, and visitors speak to him, so a word of his could be a word of theirs.
 * laws: all that are on, with the canon. judged: those from the judge. refused: questions that the judge said no to. deepest: his longest chain, the last thing first.
 * names: what he wanted to invent, cut to a to z and spaces, at most 30 letters. It is empty when nobody asks for it (see wallsOf).
 */
export type Walls = { v: 1; day: number; kinds: number; depth: number; laws: number; judged: number; refused: number; walls: Wall[]; names: { name: string; tries: number; made: number }[]; deepest: string[] }

export const MOST_WALLS = 100, MOST_NAMES = 40
const MOST_OF = 8, MOST_CHAIN = 20, LONG = 30
/** Something whose only name is a word of his, and something that nobody knows. */
export const OWN = 'own thing', UNKNOWN = 'unknown'
const AIR = ['open', 'closed', 'blown'], WHY = ['no money', 'no answer', 'refused']

/** Only a to z and single spaces, at most 30 letters. The words can still be the words of a visitor: this takes away signs, not sense. */
export const cleanName = (name: string): string => name.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().slice(0, LONG).trim()
const count = (n: number, most = 1e6) => (Number.isFinite(n) ? Math.max(0, Math.min(most, Math.floor(n))) : 0)
const oneOf = (all: readonly string[], w: string) => (all.includes(w) ? w : UNKNOWN)
const short = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 12)

/**
 * The list for the workshop. All in it comes from closed lists, from numbers, and from what a law calls a thing. All else is "own thing" or "unknown".
 * names: only for the owner, who asks for it by hand. The address that the workshop reads never sets it.
 */
export function wallsOf(o: { book: LawBook; matter: Matter; inventions: readonly Invention[]; day: number; names?: boolean }): Walls {
  const { book, matter } = o, laws = book.all, kinds = matter.file.kinds, given = new Set(laws.flatMap(l => l.gives.map(g => g.is))), ids = new Set(laws.map(l => l.id))
  // A kind of the table, one that the land has, or one that a law gave: then no word of his made its name. What he put together himself can have his name,
  // and a law can put that name into the next one ("dried ..."). So one own thing among all that it was made of is enough.
  const part = (key: string) => matter.byId(key) ?? matter.byIs(key), done = new Map<string, boolean>()
  const clean = (k: Kind | undefined): boolean => {
    if (!k) return false
    if (!k.id.startsWith('~')) return true
    if (!done.has(k.id)) { done.set(k.id, true); done.set(k.id, k.depth === 0 || ((given.has(k.is) || (!!k.law && ids.has(k.law))) && k.of.every(o => clean(part(o))))) } // true at first: a ring of kinds has an end
    return done.get(k.id)!
  }
  const real = (k: Kind | undefined): string => (!k ? UNKNOWN : !clean(k) ? OWN : /^[a-z][a-z -]{0,59}$/.test(k.is) ? k.is : UNKNOWN)
  const called = (key: string) => (!key.startsWith('~') && key in STUFF ? key : real(part(key)))
  const sorted = (all: string[]) => [...new Set(all)].sort().slice(0, MOST_OF), same = (w: Pick<Wall, 'act' | 'of'>) => `${w.act}|${w.of.join()}`
  const walls: Wall[] = book.open.map(({ key, q, times, at, last, why }) => ({
    key: short(key), act: oneOf(ACTIONS, q.act), of: sorted(q.of.map(i => real(matter.byIs(i.is)))), heat: count(q.around.heat, 5), air: oneOf(AIR, q.around.air),
    times: count(times), days: count((last - at) / DAY), why: oneOf(WHY, why) as Wall['why'],
  }))
  // What he wanted to invent and never got. The book knows more about the same try, so its line stays.
  const known = new Set(walls.map(same)), more = new Map<string, Wall>()
  for (const i of o.inventions) {
    if (i.made) continue
    const act = oneOf(ACTIONS, i.act), of = sorted(Object.keys(i.of).map(called)), id = same({ act, of }), old = more.get(id)
    if (known.has(id)) continue
    more.set(id, { key: short(`no form|${id}`), act, of, heat: -1, air: UNKNOWN, times: (old?.times ?? 0) + count(i.tries), days: Math.max(old?.days ?? 0, count((i.last - i.at) / DAY)), why: 'no form' })
  }
  const deepest: string[] = [], seen = new Set<string>()
  for (let k: Kind | undefined = kinds.reduce<Kind | undefined>((a, b) => (a && a.depth >= b.depth ? a : b), undefined); k && deepest.length < MOST_CHAIN;) {
    deepest.push(real(k)); seen.add(k.id)
    k = k.of.map(part).filter(p => p && !seen.has(p.id)).reduce<Kind | undefined>((a, b) => (a && (!b || a.depth >= b.depth) ? a : b), undefined)
  }
  return {
    v: 1, day: count(o.day), kinds: count(matter.size), depth: count(kinds.reduce((a, k) => Math.max(a, k.depth), 0)),
    laws: laws.filter(l => l.on).length, judged: laws.filter(l => l.source === 'judge').length, refused: book.open.filter(w => w.why === 'refused').length,
    walls: [...walls, ...more.values()].sort((a, b) => b.times - a.times || b.days - a.days || (a.key < b.key ? -1 : 1)).slice(0, MOST_WALLS),
    names: o.names === true ? o.inventions.map(i => ({ name: cleanName(i.name), tries: count(i.tries), made: count(i.made) })).filter(n => n.name).slice(0, MOST_NAMES) : [],
    deepest,
  }
}
