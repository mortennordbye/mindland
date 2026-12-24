import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { drop, load, save, waits } from './keep.ts'

const FILE = 'ground-next.json', WORLD = 'world.json'
/** n: the state of the files that belongs to the world with the same number in "whole". files: what is new in that state, whole. */
type File = { n: number; files: Record<string, unknown> }
const textOf = (file: string) => { try { return readFileSync(file, 'utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return undefined } }

/**
 * The files of the ground and world.json say one thing together: a stone lies in the ground or in his heap, and never in both or in none of them. But each file goes to the disk alone, and the power can go between two of them.
 * So all that changed goes into one file first. Then comes the world with the number of this state, and only then each file takes its new form. When the power goes before the world is written, all is as before. When it goes after it, the next start does the rest.
 */
export class Together {
  #dir: string
  #late: Record<string, unknown> = {} // it belongs to the world on the disk, and its own file did not take it yet
  /** Ends a save that was cut. Before any of the files is read. */
  constructor(dir: string) {
    this.#dir = dir
    const f = load<File | null>(join(dir, FILE), null), whole = load<{ whole?: number } | null>(join(dir, WORLD), null)?.whole
    if (f && f.n === whole) this.#own(Object.fromEntries(Object.entries(f.files).filter(([name, data]) => textOf(join(dir, name)) !== JSON.stringify(data))))
  }
  /** Each file for itself. false: the disk did not take all of them. */
  #own(files: Record<string, unknown>): boolean {
    for (const [name, data] of Object.entries(files)) save(join(this.#dir, name), data)
    this.#late = Object.fromEntries(Object.entries(files).filter(([name]) => waits(join(this.#dir, name))))
    return !Object.keys(this.#late).length
  }
  /** state: what world() writes to world.json. files: all that is not in its own file yet, and it does not change any more. false: nothing counts, and the next save must have all of it again. */
  save(state: { whole?: number }, files: Record<string, unknown>, world: () => void): boolean {
    const first = join(this.#dir, FILE), last = join(this.#dir, WORLD)
    drop(last) // one that still waits for the disk would go there before the first file
    if (!this.#own(this.#late)) return false // the only other place of these is the file that would be written over now
    const n = (state.whole ?? 0) + 1
    save(first, { n, files } satisfies File)
    if (waits(first)) return false
    state.whole = n
    world()
    if (waits(last)) return false
    this.#own(files)
    return true
  }
}
