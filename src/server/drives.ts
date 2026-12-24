import { join } from 'node:path'
import { boredom, boredWords, careWords, did, fresh, met, type DriveFile } from '../shared/drive.ts'
import { load, save, saveLater } from './keep.ts'

/** drive.json in the folder of his life. It is a file of him, not of the world. */
export class Drives {
  #file: string
  #f: DriveFile
  #bored = 0 // how bored he was when he was last told. After a new start he can hear it once more
  #then: (() => void) | undefined
  constructor(dir: string) { this.#file = join(dir, 'drive.json'); this.#f = { ...fresh(), ...load<Partial<DriveFile>>(this.#file, {}) } }
  get file(): DriveFile { return this.#f }
  /** For World#enjoy: what this meeting gives now. */
  enjoy(name: string, much: number, now: number): number { const m = met(this.#f, name, much, now); this.#set(m.drive); return m.much }
  did(kind: string, pleased: number, now: number): void { this.#set(did(this.#f, kind, pleased, now)) }

  /** The facts about himself for one thought: how bored he is, and how his place looks. care: careAt() of his home, when he is there. What he was told is only kept after told(). */
  tell(fun: number, now: number, care?: number): string[] {
    const level = boredom(this.#f, fun, now), bored = boredWords(level, this.#bored)
    if (care !== undefined && !this.#f.care.at) this.settle(care, now) // the first look: there is no "before" yet
    const place = care === undefined ? undefined : careWords(care, this.#f.care.level)
    this.#then = () => { if (bored) this.#bored = level; if (place) this.settle(care!, now) }
    return [bored, place].filter(t => t !== undefined)
  }
  told(): void { this.#then?.(); this.#then = undefined }
  /** From here on his place is compared with this. Without a word: for a new home, where "before" would be another place. */
  settle(care: number, now: number): void { this.#set({ ...this.#f, care: { at: now, level: care } }) }

  /** It goes to the disk with the next file of his folder, and that is the world after each change. */
  #set(f: DriveFile) { this.#f = f; if (this.#any) saveLater(this.#file, f) }
  get #any() { return Object.keys(this.#f.used).length > 0 } // before the first joy there is no file
  save(): void { if (this.#any) save(this.#file, this.#f) }
}
