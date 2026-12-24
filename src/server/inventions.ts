import { join } from 'node:path'
import type { Have } from '../shared/craft.ts'
import { load, save } from './keep.ts'

/** One idea that this land has no form for. of: the parts, the last time. tries: how often he wanted it, made: how often something came of it, used: how often he tried it out. says: the last answer. called: another name that he gave it. */
export type Invention = { name: string; idea: string; act: string; of: Have; at: number; last: number; tries: number; made: number; used: number; says: string; called?: string }
type File = { list: Invention[] }
const MOST = 120, LONG = 200
const key = (t: string) => t.toLowerCase().trim()
/** How much he wants it: each try and each use counts. */
export const wanted = (o: Invention) => o.tries + o.used
/** The most wanted first. */
export const inOrder = (list: readonly Invention[]) => [...list].sort((a, b) => wanted(b) - wanted(a) || b.last - a.last)
/** The file, for the tool that a developer reads it with. */
export const inventionsIn = (dir: string) => inOrder(load<File>(join(dir, FILE), { list: [] }).list)
const FILE = 'inventions.json'

/** What he tried to invent, so that the most wanted things can get a real form later. He never reads it, and no window gets it. */
export class Inventions {
  #file: string
  #f: File = { list: [] }
  constructor(dir: string) { this.#file = join(dir, FILE); this.#f = load(this.#file, this.#f) }
  get all(): Invention[] { return inOrder(this.#f.list) }
  #save(list: Invention[]) {
    this.#f.list = list
    while (this.#f.list.length > MOST) { const least = this.#f.list.slice(0, -1).reduce((a, b) => (wanted(b) - wanted(a) || b.last - a.last) < 0 ? b : a); this.#f.list = this.#f.list.filter(o => o !== least) } // what he wanted once and long ago goes, never the newest
    save(this.#file, this.#f)
  }
  /** He tried it. The same name counts together. */
  tried(name: string, idea: string, act: string, of: Have, says: string, made: boolean, now: number) {
    const old = this.#f.list.find(o => key(o.name) === key(name)), rest = this.#f.list.filter(o => o !== old)
    this.#save([...rest, { name: name.slice(0, 60), idea: idea.slice(0, LONG), act, of, at: old?.at ?? now, last: now, tries: (old?.tries ?? 0) + 1, made: (old?.made ?? 0) + (made ? 1 : 0), used: old?.used ?? 0, says: says.slice(0, LONG * 2), ...(old?.called && { called: old.called }) }])
  }
  #change(name: string, f: (o: Invention) => Invention) { if (this.#f.list.some(o => key(o.name) === key(name) || o.called === name)) this.#save(this.#f.list.map(o => (key(o.name) === key(name) || o.called === name ? f(o) : o))) }
  used(name: string, says: string, now: number) { this.#change(name, o => ({ ...o, used: o.used + 1, last: now, says: says.slice(0, LONG * 2) })) }
  renamed(name: string, to: string) { this.#change(name, o => ({ ...o, called: to })) }
}
