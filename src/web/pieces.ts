import * as THREE from 'three'
import { openLand, PIECE, STEP, terrain, type Homeland } from '../shared/terrain.ts'
import { holdSquare } from '../shared/stories.ts'
import { changes } from './ground.ts'
import { cutOut } from './ground-draw.ts'
import { CELLS, COARSE, makePiece, makeTile, MIX, ROW, type Made, type Tile } from './worker.ts'

/** A piece of the land that is in the picture. level: how fine its ground is drawn now. */
export type Loaded = Made & { raw: Made; key: string; i: number; j: number; x: number; z: number; slot: number; level: number }
/** Points of the grid from one point to the next, and up to how many metres from the camera. */
const LEVELS = [{ step: 1, far: 16 }, { step: 2, far: 90 }, { step: 4, far: 180 }, { step: 8, far: Infinity }]
const DEEP = 1.6 // the ground hangs down so far at each border, so that no gap shows between a fine and a coarse piece
/** The picture on the ground repeats 20 times in a piece, so it goes on over the border. */
export const GRAIN = 20 / PIECE

const indexes = LEVELS.map(({ step }) => {
  const n = (ROW - 1) / step + 1, list: number[] = []
  for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) { const k = b * n + a; list.push(k, k + n, k + 1, k + 1, k + n, k + n + 1) }
  // The border goes round: the points of the edge, and the same ones further down.
  for (let side = 0; side < 4; side++) for (let q = 0; q < n - 1; q++) {
    const edge = (q: number) => (side === 0 ? q : side === 1 ? q * n + n - 1 : side === 2 ? n * n - 1 - q : (n - 1 - q) * n), A = edge(q), B = edge(q + 1), C = n * n + side * n + q
    list.push(A, B, C, B, C + 1, C)
  }
  return new THREE.BufferAttribute(new Uint16Array(list), 1)
})

function groundOf(m: Made, level: number): THREE.BufferGeometry {
  const { step } = LEVELS[level]!, n = (ROW - 1) / step + 1, all = n * n + 4 * n, p = new Float32Array(all * 3), normal = new Int8Array(all * 4), uv = new Float32Array(all * 2), k0 = new Uint8Array(all * 4), k1 = new Uint8Array(all * 4), h = m.piece.heights, per = COARSE / STEP, M = MIX.length
  let low = Infinity, high = -Infinity
  const put = (o: number, a: number, b: number, down: number) => { // a and b count points of the finest grid
    const k = b * ROW + a, y = h[k]! / 1000, i = Math.min(CELLS - 2, Math.floor(a / per)), j = Math.min(CELLS - 2, Math.floor(b / per)), u = a / per - i, v = b / per - j, c = (j * CELLS + i) * M, mix = (q: number) => (m.mix[c + q]! * (1 - u) + m.mix[c + M + q]! * u) * (1 - v) + (m.mix[c + CELLS * M + q]! * (1 - u) + m.mix[c + (CELLS + 1) * M + q]! * u) * v
    p[3 * o] = a * STEP; p[3 * o + 1] = y - down; p[3 * o + 2] = b * STEP
    const s = step < 4 ? m.slopes : m.wide, e = step < 4 ? 2 * k : 2 * ((b / 4) * ((ROW - 1) / 4 + 1) + a / 4), x = s[e]!, z = s[e + 1]!
    normal[4 * o] = x; normal[4 * o + 1] = Math.sqrt(Math.max(0, 16129 - x * x - z * z)); normal[4 * o + 2] = z
    uv[2 * o] = a * STEP * GRAIN; uv[2 * o + 1] = b * STEP * GRAIN
    for (let q = 0; q < 4; q++) k0[4 * o + q] = mix(q)
    k1[4 * o] = mix(4); k1[4 * o + 1] = mix(5) * Math.min(1, Math.max(0.3, 2 - y * 0.7)); k1[4 * o + 2] = m.shade[k]!
    if (y < low) low = y
    if (y > high) high = y
  }
  for (let b = 0, o = 0; b < n; b++) for (let a = 0; a < n; a++) put(o++, a * step, b * step, 0)
  for (let side = 0, o = n * n, e = ROW - 1; side < 4; side++) for (let q = 0; q < n; q++) { const s = q * step; put(o++, side === 0 ? s : side === 1 ? e : side === 2 ? e - s : 0, side === 0 ? 0 : side === 1 ? s : side === 2 ? e : e - s, DEEP) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.BufferAttribute(k0, 4, true)); g.setAttribute('aL', new THREE.BufferAttribute(k1, 4, true))
  // A square is two triangles. On a steep bank the cut goes along the bank, or the rock wall looks like the teeth of a saw.
  const index = indexes[level]!.clone(), I = index.array as Uint16Array, at = (o: number) => p[3 * o + 1]!
  for (let b = 0, q = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++, q += 6) { const o = b * n + a; if (Math.abs(at(o + 1) - at(o + n)) - Math.abs(at(o) - at(o + n + 1)) > 0.3 * step) { I[q + 2] = I[q + 3] = o + n + 1; I[q + 4] = o + 1; I[q + 5] = o } }
  cutOut(I, step, changes.hole(m.piece.i, m.piece.j))
  g.setIndex(index)
  const mid = (low - DEEP + high) / 2
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(PIECE / 2, mid, PIECE / 2), Math.hypot(PIECE / 2, PIECE / 2, high - mid))
  return g
}
/** The ground of all pieces with the same level is one thing for the graphics card: one order to draw, and not one for each piece. */
class Ground {
  mesh: THREE.BatchedMesh
  #level: number
  #room: number
  #free: { slot: number; shape: number }[] = []
  #shapes = new Map<number, number>()
  constructor(level: number, room: number, m: THREE.Material) {
    const n = (ROW - 1) / LEVELS[level]!.step + 1
    this.#level = level; this.#room = room
    this.mesh = new THREE.BatchedMesh(room, room * (n * n + 4 * n), room * indexes[level]!.count, m)
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true // each piece is still left out when it is not in view
  }
  add(m: Made): number {
    const g = groundOf(m, this.#level), old = this.#free.pop()
    let slot: number
    if (old) { slot = old.slot; this.mesh.setGeometryAt(old.shape, g); this.mesh.setVisibleAt(slot, true); this.#shapes.set(slot, old.shape) }
    else {
      if (this.#shapes.size >= this.#room) {
        const k = this.#room *= 2
        this.mesh.setInstanceCount(k); this.mesh.setGeometrySize(k * g.attributes.position!.count, k * g.index!.count)
      }
      const shape = this.mesh.addGeometry(g)
      slot = this.mesh.addInstance(shape); this.#shapes.set(slot, shape)
    }
    this.mesh.setMatrixAt(slot, M.makeTranslation(m.piece.i * PIECE, 0, m.piece.j * PIECE))
    return slot
  }
  drop(slot: number) { this.mesh.setVisibleAt(slot, false); this.#free.push({ slot, shape: this.#shapes.get(slot)! }); this.#shapes.delete(slot) }
}
const M = new THREE.Matrix4()

/** They start at once, while the page still loads its models. */
const started = Array.from({ length: navigator.hardwareConcurrency > 3 ? 2 : 1 }, () => { try { return new Worker('main.js?land', { type: 'module' }) } catch { return null } }) // without workers the window makes the land itself, see #ask

type Watcher = { add(l: Loaded): void; drop(l: Loaded): void }
type Job = { tile: 'fine' | 'wide'; i: number; j: number; done: (t: Tile) => void }

/** The land round the camera. Two workers make the pieces, the nearest first, and each frame puts only some of them into the picture. */
export class Pieces {
  root = new THREE.Group()
  all = new Map<string, Loaded>()
  /** How far the land goes, in metres from the camera. */
  readonly reach: number
  /** It counts up when a piece comes or goes. */
  changed = 0
  isOpen = false
  /** Where he is: the ground under him is always fine, so that his feet are on it also when the camera is far. */
  him: [number, number] | null = null
  #workers: { w: Worker; busy: number; asked: Set<string> }[] = []
  #home: Homeland | null = null
  #grounds: Ground[] = []
  #watchers: Watcher[] = []
  #asked = new Set<string>()
  #arrived: Made[] = []
  #tiles: Job[] = []
  #waiting: Job[][] = [] // for each worker the squares of the map that it makes now
  #at = [0, 0]
  #alone = false // it makes a piece itself just now
  #waits: { x: number; z: number; r: number; done: () => void; share?: (done: number) => void; most?: number }[] = []

  constructor(reach: number) { this.reach = reach }
  /** The land can be asked for before the models are here. From now on it comes into the picture. */
  show(material: THREE.Material, ...w: Watcher[]) { this.#grounds = [9, 32, 72, 1.2 * Math.PI * (this.reach / PIECE + 1.5) ** 2].map((n, i) => new Ground(i, Math.ceil(n), material)); this.root.add(...this.#grounds.map(g => g.mesh)); this.#watchers.push(...w); this.#unpack(Infinity) }

  /** Must come before anything asks for the land. */
  open(h: Homeland, x: number, z: number) {
    if (this.isOpen) return
    this.#at = [x, z]
    openLand(h); this.#home = h; this.isOpen = true
    for (const w of started) if (w) this.#hire(w)
    this.#ask()
  }
  #hire(w: Worker) {
    const o = { w, busy: 0, asked: new Set<string>() }, jobs: Job[] = []
    this.#workers.push(o); this.#waiting.push(jobs)
    w.onmessage = (e: MessageEvent<Made | Tile>) => {
      o.busy--
      if ('pixels' in e.data) { const t = e.data; jobs.shift()?.done(t) }
      else { const { i, j } = e.data.piece; o.asked.delete(`${i},${j}`); this.#arrived.push(e.data); if (this.#waits.length || document.hidden) this.#unpack(Infinity) }
      this.#ask()
    }
    w.onerror = () => { const n = this.#workers.indexOf(o); if (n < 0) return; this.#workers.splice(n, 1); this.#waiting.splice(n, 1); for (const k of o.asked) this.#asked.delete(k); this.#tiles.unshift(...jobs); w.terminate(); this.#ask() }
    w.postMessage({ land: this.#home })
  }

  /** How far a piece is from a point: from its nearest edge. */
  #far(i: number, j: number, x: number, z: number) { return Math.hypot(Math.max(i * PIECE - x, 0, x - (i + 1) * PIECE), Math.max(j * PIECE - z, 0, z - (j + 1) * PIECE)) }
  #missing(x: number, z: number, r: number): [number, number, number][] {
    const out: [number, number, number][] = []
    for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) { const d = this.#far(i, j, x, z); if (d <= r && !this.all.has(`${i},${j}`)) out.push([d, i, j]) }
    return out.sort((a, b) => a[0] - b[0])
  }
  /** Gives work to the workers. Not much at a time, so that the camera can change its mind. */
  #ask() {
    if (!this.isOpen) return
    if (!this.#workers.length) { // no worker: one thing at a time
      if (this.#alone) return
      const [m] = this.#missing(this.#at[0]!, this.#at[1]!, this.reach).filter(([, i, j]) => !this.#asked.has(`${i},${j}`)), job = m ? undefined : this.#tiles.shift()
      this.#alone = !!(m || job)
      if (m) { this.#asked.add(`${m[1]},${m[2]}`); setTimeout(() => { this.#arrived.push(makePiece(terrain(), m[1], m[2])); this.#alone = false; if (this.#waits.length) this.#unpack(Infinity); this.#ask() }, 8) } else if (job) setTimeout(() => { this.#alone = false; job.done(makeTile(terrain(), job.tile, job.i, job.j)); this.#ask() }, 8)
      return
    }
    if (this.#workers.every(w => w.busy >= 2)) return
    const list = this.#missing(this.#at[0]!, this.#at[1]!, this.reach).filter(([, i, j]) => !this.#asked.has(`${i},${j}`)).reverse()
    for (let more = true; more;) {
      more = false
      this.#workers.forEach((o, n) => {
        if (o.busy >= 2) return
        // The map waits while the land near the camera is not there.
        const next = list.at(-1), job = !next || next[0] > 100 || (this.#tiles[0]?.tile === 'wide' && next[0] > 0) ? this.#tiles.shift() : undefined
        if (job) { this.#waiting[n]!.push(job); o.w.postMessage({ tile: job.tile, i: job.i, j: job.j }) }
        else if (next) { list.pop(); const key = `${next[1]},${next[2]}`; this.#asked.add(key); o.asked.add(key); o.w.postMessage({ i: next[1], j: next[2] }) }
        else return
        o.busy++; more = true
      })
    }
  }
  /** A square of the map, made beside the window. */
  tile(tile: Job['tile'], i: number, j: number): Promise<Tile> { return new Promise(done => { const job = { tile, i, j, done }; if (tile === 'wide') this.#tiles.unshift(job); else this.#tiles.push(job); this.#ask() }) }

  #level(d: number, was: number) { let l = LEVELS.findIndex(o => d < o.far); if (was >= 0 && l > was && d < LEVELS[was]!.far + 8) l = was; return l }
  #add(m: Made) {
    const { i, j } = m.piece, key = `${i},${j}`
    this.#asked.delete(key)
    terrain().hold(m.piece); holdSquare(m.square)
    const d = this.#far(i, j, this.#at[0]!, this.#at[1]!)
    if (this.all.has(key) || d > this.reach + PIECE) return
    const level = this.#level(d, -1), l: Loaded = { ...changes.piece(m), raw: m, key, i, j, x: (i + 0.5) * PIECE, z: (j + 0.5) * PIECE, slot: this.#grounds[level]!.add(m), level }
    this.all.set(key, l); this.changed++
    for (const w of this.#watchers) w.add(l)
  }
  /** Puts the pieces that came into the picture, for so many ms. */
  #unpack(ms: number) {
    if (!this.#grounds.length) return
    const end = performance.now() + ms
    while (this.#arrived.length && performance.now() < end) this.#add(this.#arrived.shift()!)
    this.#waits = this.#waits.filter(w => { const n = this.#missing(w.x, w.z, w.r).length; if (n) { w.most ??= n; w.share?.(1 - n / w.most); return true } w.done(); return false })
  }
  /** He changed the ground of this piece. */
  again(i: number, j: number) { const l = this.all.get(`${i},${j}`); if (!l) return; this.#grounds[l.level]!.drop(l.slot); Object.assign(l, changes.piece(l.raw)); l.slot = this.#grounds[l.level]!.add(l); this.changed++ }
  #drop(l: Loaded) { this.#grounds[l.level]!.drop(l.slot); this.all.delete(l.key); this.changed++; for (const w of this.#watchers) w.drop(l) }

  /** all: everything at once, for a picture that must be right. */
  update(x: number, z: number, all = false) {
    if (!this.isOpen) return
    this.#at = [x, z]
    this.#unpack(all ? Infinity : 3)
    const end = performance.now() + (all ? Infinity : 2.5)
    for (const l of this.all.values()) {
      const d = this.#far(l.i, l.j, x, z)
      if (d > this.reach + 30) { this.#drop(l); continue }
      const level = this.him && d < 90 && this.#far(l.i, l.j, ...this.him) < 2 ? 0 : this.#level(d, l.level)
      if (level !== l.level && performance.now() < end) { this.#grounds[l.level]!.drop(l.slot); l.level = level; l.slot = this.#grounds[level]!.add(l) }
    }
    this.#ask()
  }
  /** Waits until the land so far round a point is in the picture. share: how much of it is there, from 0 to 1. */
  ready(x: number, z: number, r: number, share?: (done: number) => void): Promise<void> {
    this.#at = [x, z]
    return new Promise(done => { this.#waits.push({ x, z, r: Math.min(r, this.reach), done, share }); this.#ask(); this.#unpack(Infinity) })
  }
  /** The pieces that are nearer than r to a point. */
  near(x: number, z: number, r: number): Loaded[] { const out: Loaded[] = []; for (const l of this.all.values()) if (this.#far(l.i, l.j, x, z) < r) out.push(l); return out }
  /** The middles of the squares of 6 m with water in them, that are nearer than r. */
  *water(x: number, z: number, r: number): Generator<[number, number]> { for (const l of this.all.values()) if (l.wet.length && this.#far(l.i, l.j, x, z) < r) yield* l.wet }
}
