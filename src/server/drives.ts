import { join } from 'node:path'
import { DAY, HOUR } from '../shared/clock.ts'
import { boredom, boredWords, careWords, did, fresh, known, met, type DriveFile } from '../shared/drive.ts'
import { load, save, saveLater } from './keep.ts'
import { setBack } from './pause.ts'

const MOST_NO = 8 // things that did not work
const KNOWN = 2 * DAY // before the file covers so much, nobody can say how his last days were: his drive can be new in an old life, or it was off
const STUCK = 2 * DAY, OFTEN = 6 // for so long, and so many acts for one step of his plan, and it is still open
const APART = 8 * HOUR // between two words about how bored he is

/** drive.json in the folder of his life. It is a file of him, not of the world. */
export class Drives {
  #file: string
  #f: DriveFile
  #bored = 0 // how bored he was when he was last told. After a new start he can hear it once more
  #said = -Infinity // and when that was
  #opened = false
  #then: (() => void) | undefined
  constructor(dir: string) { this.#file = join(dir, 'drive.json'); this.#f = known({ ...fresh(), ...load<Partial<DriveFile>>(this.#file, {}) }) }
  get file(): DriveFile { return this.#f }
  /** For World#enjoy: what this meeting gives now. id: the place or the thing itself, not its name. kind: what he does, as in did(). */
  enjoy(id: string, much: number, now: number, kind = ''): number { this.#goesOn(now); const m = met(this.#f, id, much, now, kind); this.#set(m.drive); return m.much }
  did(kind: string, pleased: number, now: number): void { this.#goesOn(now); this.#set(did(this.#f, kind, pleased, now)) }

  /** He tried something, and it did not work. The same again is the same one, with what he saw the last time. */
  failed(what: string, why: string, now: number): void { this.#set({ ...this.#f, no: [...(this.#f.no ?? []).filter(o => o.what !== what), { at: now, what, why }].slice(-MOST_NO) }) }

  /** Something came from his paws. */
  made(text: string, now: number): void { this.#set({ ...this.#f, last: { at: now, text } }) }

  /** One more act for the open step of his plan, also a walk, and whatever came of it. lived: the time of his life. */
  acted(text: string, lived: number): void { const o = this.#f.step; this.#set({ ...this.#f, step: o?.text === text ? { ...o, times: o.times + 1 } : { text, since: lived, times: 1 } }) }
  /** Did he do much for this open step, and for days? */
  stuck(text: string, lived: number): boolean { const o = this.#f.step; return o?.text === text && o.times >= OFTEN && lived - o.since >= STUCK }

  /** Once after each start. When nothing was written for more than a day, his drive was switched off, and nobody knows what he met in that time. */
  #goesOn(now: number) { if (this.#opened) return; this.#opened = true; const last = Math.max(0, ...Object.values(this.#f.used).map(h => h.at), ...Object.values(this.#f.acts).map(h => h.at)); if (last && now - last > DAY)  this.#set({ ...this.#f, from: now }) }

  /** How bored he is now, 0 to 1. 0 as long as too few of his days are written down to say it. */
  bored(fun: number, now: number): number { this.#goesOn(now); return this.#f.from === undefined || now - this.#f.from < KNOWN ? 0 : boredom(this.#f, fun, now) }

  /** The facts about himself for one thought: how bored he is, and how his place looks. care: careAt() of his home, when he is there. What he was told is only kept after told(). */
  tell(fun: number, now: number, care?: number): string[] {
    this.#goesOn(now)
    const level = boredom(this.#f, fun, now), bored = this.#f.from === undefined || now - this.#f.from < KNOWN ? undefined : this.#hears(now) ? boredWords(level, this.#bored) : undefined
    if (care !== undefined && !this.#f.care.at) this.settle(care, now) // the first look: there is no "before" yet
    const place = care === undefined ? undefined : careWords(care, this.#f.care.level)
    this.#then = () => { if (bored) { this.#bored = level; this.#said = now } if (place) this.settle(care!, now) }
    return [bored, place].filter(t => t !== undefined)
  }
  /** His fun goes up and down with each walk, and that is no other feeling. So he hears of it again only after some hours, or at once when something held him since then. */
  #hears(now: number): boolean { return now - this.#said >= APART || (this.#f.held ?? 0) > this.#said }
  told(): void { this.#then?.(); this.#then = undefined }
  /** From here on his place is compared with this. Without a word: for a new home, where "before" would be another place. */
  settle(care: number, now: number): void { this.#set({ ...this.#f, care: { at: now, level: care } }) }

  /** For so long he could not act because of us, and his fun stood still. So what was new stays as new as it was. */
  held(by: number): void { if (by > 0 && this.#any) { const f = this.#f, later = <T extends { at: number }>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { ...v, at: v.at + by }])); this.#set({ ...f, ...(f.from !== undefined && { from: f.from + by }), ...(f.held && { held: f.held + by }), ...(f.by && { by: f.by + by }), used: later(f.used), acts: later(f.acts) }) } }
  /** The clock was wrong, and his world went back with it: see pause.ts. */
  wentBack(now: number, by: number): void { this.#set(setBack(this.#f, now, by)) }

  /** It goes to the disk with the next file of his folder, and that is the world after each change. */
  #set(f: DriveFile) { this.#f = f; if (this.#any) saveLater(this.#file, f) }
  get #any() { return Object.keys(this.#f.used).length > 0 } // before the first joy there is no file
  save(): void { if (this.#any) save(this.#file, this.#f) }
}
