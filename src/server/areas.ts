import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { AREA, areaOf, emptyArea, fileOf, highOver, isEmpty, N, pointOf, touches, type AreaFile, type Box, type Patch } from '../shared/ground.ts'
import { STEP } from '../shared/terrain.ts'
import { load, save, unsaved } from './keep.ts'

export const MOST = 9
const NAME = /^area\.(0|-?[1-9]\d*)_(0|-?[1-9]\d*)\.json$/
const FAR = 2 ** 22, idOf = (i: number, j: number) => i * FAR + j // one number for both: quicker than a text, and no two are the same within 400 000 km
const LAYERS = ['high', 'laid', 'hue', 'day'] as const
type File = AreaFile // what is saved, one for each square
type Open = { area: AreaFile; used: number; dirty: boolean }

/**
 * The area files in the folder of his world. Only MOST = 9 are in memory. A file is written only after a change, and an area that he never changed has no file.
 * An area that is as the seed made it again keeps its file, with nothing in it: heal() takes a file that is gone for a loss, and would put his whole life back to the last copy.
 */
export class Areas {
  #dir: string; #most: number; #holds: boolean; #tick = 0
  #lost = new Set<number>(); #say: ((why: string) => void) | undefined
  #known = new Map<number, [i: number, j: number]>(); #open = new Map<number, Open>()
  #get = (i: number, j: number): AreaFile | undefined => {
    const id = idOf(i, j), o = this.#open.get(id)
    if (o) { o.used = ++this.#tick; return o.area }
    if (!this.#known.has(id)) return undefined
    if (this.#lost.has(id)) return undefined
    let area: AreaFile
    try { area = this.#read(i, j) } catch (e) { if (!this.#say) throw e; this.#lost.add(id); this.#say(e instanceof Error ? e.message : String(e)); return undefined }
    this.#open.set(id, { area, used: ++this.#tick, dirty: false })
    this.#trim()
    return area
  }
  /** say: gets the reason once when a file cannot be read, and then the ground there is as the seed made it, and nobody can change it. Without say it is an error at once.
   *  holds: a change does not go to the disk from here, and stays in memory until written() says that it is there. For who must write it together with something else. */
  constructor(dir: string, most = MOST, say?: (why: string) => void, holds = false) {
    this.#dir = dir; this.#holds = holds; this.#say = say; this.#most = Math.max(1, most)
    for (const f of this.list()) { const m = NAME.exec(f)!, i = Number(m[1]), j = Number(m[2]); this.#known.set(idOf(i, j), [i, j]) }
  }
  /** How many are in memory now. More than most only while the disk takes nothing. */
  get open(): number { return this.#open.size }
  /** undefined: nothing is changed there. Makes no file. */
  at(x: number, z: number): AreaFile | undefined { const a = this.#get(...areaOf(x, z)); return a && !isEmpty(a) ? a : undefined }
  /** All changed areas that touch this circle. */
  near(x: number, z: number, r: number): AreaFile[] {
    return [...this.#known.values()].filter(([i, j]) => touches({ i, j }, x, z, r)).map(([i, j]) => this.#get(i, j)).filter(a => a !== undefined && !isEmpty(a)) as AreaFile[]
  }
  /** Is a file lost whose ground this circle touches? Then nothing may be changed here, or its loss would become the truth. */
  lost(x: number, z: number, r: number): boolean { return this.#lost.size > 0 && [...this.#lost].some(id => { const [i, j] = this.#known.get(id)!; return Math.hypot(Math.max(i * AREA - 1 - x, 0, x - 1 - (i + 1) * AREA), Math.max(j * AREA - 1 - z, 0, z - 1 - (j + 1) * AREA)) <= r }) }
  /** For ground() in land.ts. */
  high(x: number, z: number): number { return this.#known.size ? highOver(this.#get, x, z) : 0 }
  /**
   * f gets the area of the middle, once, and gives back the changed one. When the circle comes to an edge, f gets a patch instead: only the points round the circle, of all the areas that it touches. The result is cut into the areas here.
   * So earth is counted once, a hole over an edge is the same as one inside, and the steepness holds over the edge. r: all that f changes must be within it.
   */
  change(x: number, z: number, r: number, f: (a: AreaFile) => AreaFile): void {
    if (![x, z, r].every(Number.isFinite)) return
    const [i, j] = areaOf(x, z), R = Math.max(r, STEP)
    if (this.lost(x, z, R + 2 * STEP)) throw new Error('The ground here is not known, because its file is lost. Nothing was changed.')
    // One point more on each side: the neighbours that say how steep it is.
    const u = x / STEP - i * N, v = z / STEP - j * N, box: Box = [Math.floor(u - R / STEP) - 1, Math.floor(v - R / STEP) - 1, Math.ceil(u + R / STEP) + 1, Math.ceil(v + R / STEP) + 1]
    if (box[0] >= 0 && box[1] >= 0 && box[2] < N && box[3] < N) {
      const base = this.#get(i, j) ?? emptyArea(i, j), next = f(base)
      if (next !== base) this.#put([next])
      return
    }
    const patch: Patch = { ...emptyArea(i, j), box }
    for (let q = Math.floor(box[1] / N); q <= Math.floor(box[3] / N); q++) for (let p = Math.floor(box[0] / N); p <= Math.floor(box[2] / N); p++) {
      const a = this.#get(i + p, j + q)
      if (!a) continue
      for (let cz = Math.max(box[1], q * N); cz <= Math.min(box[3], q * N + N - 1); cz++) for (let cx = Math.max(box[0], p * N); cx <= Math.min(box[2], p * N + N - 1); cx++) {
        const from = `${cx - p * N},${cz - q * N}`, to = `${cx},${cz}`
        for (const l of LAYERS) if (Object.hasOwn(a[l], from)) (patch[l] as Record<string, unknown>)[to] = a[l][from]
      }
    }
    const next = f(patch)
    if (next === patch) return
    const cut = new Map<number, AreaFile>(), copied = new Set<unknown>()
    const put = (l: (typeof LAYERS)[number], key: string, value: unknown) => {
      const [cx, cz] = pointOf(key)
      if (!(cx >= box[0] && cz >= box[1] && cx <= box[2] && cz <= box[3])) throw new Error(`a change of the ground went out of its circle: ${key}`)
      const p = Math.floor(cx / N), q = Math.floor(cz / N), id = idOf(i + p, j + q)
      let a = cut.get(id)
      if (!a) cut.set(id, a = { ...(this.#get(i + p, j + q) ?? emptyArea(i + p, j + q)) })
      if (!copied.has(a[l])) copied.add((a as Record<typeof l, unknown>)[l] = { ...a[l] }) // only the layer that changes: a full one is slow to copy
      const layer = a[l] as Record<string, unknown>, own = `${cx - p * N},${cz - q * N}`
      if (value === undefined) delete layer[own]; else layer[own] = value
    }
    for (const l of LAYERS) if (next[l] !== patch[l]) {
      for (const key in next[l]) if (next[l][key] !== patch[l][key]) put(l, key, next[l][key])
      for (const key in patch[l]) if (!Object.hasOwn(next[l], key)) put(l, key, undefined)
    }
    this.#put([...cut.values()])
  }
  /** All area files that exist, by name, without reading them. */
  list(): string[] { try { return readdirSync(this.#dir).filter(f => NAME.test(f)).sort() } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return [] } }
  save(): void { for (const o of this.#open.values()) if (o.dirty) this.#write(o); this.#trim() }
  /** What is not on the disk yet, by the name of its file. */
  get changed(): Record<string, AreaFile> { return Object.fromEntries([...this.#open.values()].filter(o => o.dirty).map(o => [fileOf(o.area.i, o.area.j), o.area])) }
  /** These are on the disk now, or will be there after each cut. */
  written(all: Record<string, AreaFile>): void { for (const o of this.#open.values()) if (all[fileOf(o.area.i, o.area.j)] === o.area) o.dirty = false; this.#trim() }

  /** All parts of one change come into memory before any of them goes to the disk. */
  #put(all: AreaFile[]) {
    for (const area of all) { const id = idOf(area.i, area.j); this.#known.set(id, [area.i, area.j]); this.#open.set(id, { area, used: ++this.#tick, dirty: true }) }
    if (all.length) this.#trim()
  }
  /** The one that was not used for the longest time goes. A change that the disk did not take stays in memory, and is tried again. */
  #trim() {
    if (this.#open.size <= this.#most) return
    for (const [id, o] of [...this.#open].sort((a, b) => a[1].used - b[1].used)) {
      if (this.#open.size <= this.#most) return
      if (o.dirty && !this.#holds) this.#write(o)
      if (!o.dirty) this.#open.delete(id)
    }
  }
  #write(o: Open) { save(join(this.#dir, fileOf(o.area.i, o.area.j)), o.area); if (!unsaved()) o.dirty = false }
  #read(i: number, j: number): AreaFile {
    const name = fileOf(i, j), a = load<AreaFile | null>(join(this.#dir, name), null), group = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v)
    if (!a && !existsSync(join(this.#dir, name))) throw new Error(`${name} was there, and now it is gone. The ground there is not known, and nothing was changed.`)
    if (!a || !group(a) || a.v !== 1 || a.i !== i || a.j !== j || !LAYERS.every(l => group(a[l] ?? (l === 'day' ? {} : undefined)))) throw new Error(`${name} is not an area that this program knows. Nothing was changed.`)
    return a.day ? a : { ...a, day: {} } // one from before the days were counted
  }
}
