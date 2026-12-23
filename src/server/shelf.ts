import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { moved } from './keep.ts'

/**
 * What is old and seldom changes: the old pages of his diary, old texts, old dreams. His small files are written again at each change, so they must stay small for all his life.
 * Each kind has one file "<name>-old.jsonl" that only grows. It is a part of him like his other files: it is in each copy, and it goes with him to the archive.
 */
export class Shelf<T extends { at: number }> {
  #file: string
  #key: (o: T) => string | number
  #all: Map<string | number, T> | undefined
  #joined: { now: readonly T[]; n: number; last: T | undefined; all: readonly T[] } | undefined

  /** key: what makes it one and the same thing. When it comes a second time, the last one counts. */
  constructor(dir: string, name: string, key: (o: T) => string | number = o => o.at) { this.#file = join(dir, `${name}-old.jsonl`); this.#key = key }

  /** Read only when somebody asks. */
  get #old(): Map<string | number, T> {
    if (this.#all) return this.#all
    const all = new Map<string | number, T>()
    let text = ''
    try { text = readFileSync(this.#file, 'utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e }
    for (const l of text.split('\n')) if (l) try { const o = JSON.parse(l) as T; all.set(this.#key(o), o) } catch { /* a line that a crash cut. It was not taken away from its old place then */ }
    return this.#all = all
  }

  /** Puts them away, and gives back what still has to stay in the small file: all, when the disk takes nothing now. */
  put(some: readonly T[], from: readonly T[]): T[] {
    const fresh = some.filter(o => JSON.stringify(this.#old.get(this.#key(o))) !== JSON.stringify(o))
    if (fresh.length && !moved(this.#file, fresh.map(o => JSON.stringify(o) + '\n').join(''))) return [...from]
    for (const o of fresh) this.#old.set(this.#key(o), structuredClone(o))
    this.#joined = undefined
    return from.filter(o => !some.includes(o))
  }
  /** Keeps a small file small: when there are more than most, the older half goes to the shelf. */
  less(now: T[], most: number): T[] { return now.length > most ? this.put(now.slice(0, now.length - Math.floor(most / 2)), now) : now }

  /** All of them, the oldest first. now: those in the small file. After a crash one can be in both places, and then that one counts. */
  with(now: readonly T[]): readonly T[] {
    const j = this.#joined
    if (j && j.now === now && j.n === now.length && j.last === now.at(-1)) return j.all
    const here = new Set(now.map(this.#key)), all = [...[...this.#old.values()].filter(o => !here.has(this.#key(o))), ...now]
    this.#joined = { now, n: now.length, last: now.at(-1), all }
    return all
  }
}
