/**
 * What he does to whole trees, in the picture: the open cut in the trunk, the fall, the stump, and the young tree after it. It follows the state that is shown, so a moment of the past has its own trees.
 * The trees themselves are drawn by trees.ts. This says to it which ones lean, are gone or are small.
 */
import * as THREE from 'three'
import { fallen, isDown, LIES, share, tall, type Felled } from '../shared/felled.ts'
import { groveAt, type Grove } from '../shared/grove.ts'
import { ground, putFelled, putGrove, treeAt } from '../shared/land.ts'
import type { State } from '../shared/state.ts'
import type { Tree } from '../shared/terrain.ts'
import { placeOf } from '../shared/work.ts'
import type { Garden } from './garden.ts'
import { DARK, LIGHT, Parts, type V3 } from './parts.ts'

/** How high over the ground he cuts, in metres. */
export const CUT = 0.42
const FRESH: V3 = [2.9, 2.2, 1.45], OLD_CUT: V3 = [1.6, 1.4, 1.15], BARK: V3 = [0.85, 0.68, 0.54]
/** While it falls and lies: how it stands. lean: radians. up, out: metres up and to the side where it falls. */
export type Lean = { way: number; lean: number; up: number; out: number }

let known: Grove | undefined
export class FellingView {
  root = new THREE.Group()
  /** The shadows must be drawn again. */
  changed = 0
  #garden: Garden
  #had = new Map<string, { key: string; on: THREE.Group }>()
  #ends = new Map<string, { lean: number; r: number }>()
  #trunks = new Map<string, number>()
  constructor(garden: Garden) { this.#garden = garden }

  /** true: other trees stand now, so what lies under them is another thing too. */
  update(s: State, now: number, grove?: Grove): boolean {
    if (grove) known = grove // a moment of the past comes without it, and the record of now says how they were then
    const list = s.woods ?? [], later = putGrove(groveAt(known, now)), other = putFelled(s.woods), a = s.activity, work = !s.died && a.kind === 'try' ? a.then.tree : undefined
    if (other.length) this.#garden.sources.again()
    if (later) { this.#garden.later(); this.changed++ }
    // His cut gets deeper while he works.
    const cuts = list.filter(f => !isDown(f)), all: Felled[] = [...list.filter(isDown), ...cuts.filter(f => !work || f.x !== work.x || f.z !== work.z)]
    if (work && a.kind === 'try') all.push({ x: work.x, z: work.z, cut: work.from + (work.to - work.from) * Math.min(1, Math.max(0, (now - a.start) / Math.max(1, a.until - a.start))), at: now, way: 0, side: (placeOf(s)?.turn ?? Math.atan2(work.x - s.x, work.z - s.z)) + Math.PI })
    if (this.#garden.trees.fell(list.filter(isDown), f => this.#lean(f, now))) this.changed++
    const seen = new Set<string>()
    for (const f of all) {
      const id = `${f.x},${f.z}`, small = share(f), key = isDown(f) ? `stump ${small > 0.55 ? 'gone' : now - f.down! < 40 * 86_400_000 / 3 ? 'new' : 'old'}` : `cut ${Math.ceil(f.cut * 8)} ${(f.side ?? f.way + Math.PI).toFixed(1)}`
      seen.add(id)
      if (this.#had.get(id)?.key === key) continue
      this.#drop(id)
      const tree = treeAt(f.x, f.z), on = new THREE.Group()
      this.#had.set(id, { key, on }); this.changed++
      if (!tree || key.endsWith('gone')) continue
      const o = new Parts(7); o.begin({ id, craft: 1 }, new THREE.Matrix4())
      if (isDown(f)) this.#stump(o, tree, f, key.endsWith('new')); else if (f.cut > 0.02) this.#notch(o, tree, f)
      o.into(on, this.#garden.made.materials); on.position.set(f.x, ground(f.x, f.z), f.z); this.root.add(on)
    }
    for (const id of [...this.#had.keys()]) if (!seen.has(id)) { this.#drop(id); this.#had.delete(id); this.#ends.delete(id); this.changed++ }
    return other.length > 0 || later
  }
  #drop(id: string) { const h = this.#had.get(id); h?.on.removeFromParent(); h?.on.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose() }) }

  /** How thick the trunk is where he cuts, from the model itself. */
  #thick(t: Tree): number {
    const id = `${t.x},${t.z}`
    let r = this.#trunks.get(id)
    if (r === undefined) {
      const bark = this.#garden.trees.bark(t), all = [0, 1, 2, 3, 4, 5].map(i => bark(i * 1.047, CUT, 0)).filter(v => v !== undefined).sort((a, b) => a - b)
      this.#trunks.set(id, r = Math.min(t.trunk, Math.max(0.05, all[all.length >> 1] ?? t.trunk * 0.4)))
    }
    return r
  }
  /** undefined: nothing of the old tree is there any more. */
  #lean(f: Felled, now: number): Lean | undefined {
    const t = now - f.down!
    if (t > LIES * 1000 || t < 0) return
    const id = `${f.x},${f.z}`
    let end = this.#ends.get(id)
    if (end === undefined) { // it comes to rest on the ground that is there
      const tree = treeAt(f.x, f.z), H = tree ? tall(tree) * 0.6 : 3, r = tree ? this.#thick(tree) : 0.2
      this.#ends.set(id, end = { r, lean: Math.min(1.75, Math.max(1.15, Math.PI / 2 + 0.02 - Math.atan2(ground(f.x + Math.sin(f.way) * H, f.z + Math.cos(f.way) * H) - ground(f.x, f.z), H))) })
    }
    const k = fallen(f, now), sinks = Math.max(0, t / 1000 - (LIES - 5)) / 5 // at the end it goes down into the grass, and the wood in the heap is left
    return { way: f.way, lean: end.lean * k, up: (CUT * 0.5 + end.r * 0.7) * k - 1.6 * sinks ** 2, out: end.r * 0.9 * k } // the thick end lies on the edge of the stump
  }

  #stump(o: Parts, t: Tree, f: Felled, fresh: boolean) {
    const r = this.#thick(t), low = 0.25, h = CUT * 0.86
    if (t.model === 'birch') { // white, with some dark marks
      o.plain(new THREE.CylinderGeometry(r * 1.02, r * 1.12, h + low, 16), 0xc9c2b6, [0, (h - low) / 2, 0])
      for (let i = 0; i < 6; i++) { const a = i * 2.4 + o.rr(-0.4, 0.4); o.plain(new THREE.CylinderGeometry(r * 1.07, r * 1.08, 0.012, 6, 1, true, a, o.rr(0.5, 1.1)), 0x3a332d, [0, h * (0.35 + 0.1 * i), 0]) }
    } else o.branch(r * 1.1, h + low, [0, -low, 0], BARK, [0, 0, 0], 0)
    for (let i = 0; i < (t.model === 'birch' ? 0 : 5); i++) { const a = i * 1.257 + o.rr(-0.3, 0.3), l = r * o.rr(1.5, 2.1); o.pole([Math.sin(a) * r * 0.6, h * 0.42, Math.cos(a) * r * 0.6], [Math.sin(a) * l, -0.08, Math.cos(a) * l], r * 0.3, BARK) }
    // The flat top with its rings, and on the side where it fell a torn edge.
    const top = r * 0.98, col = (n: number, old: number) => (fresh ? n : old), flat: V3 = [-Math.PI / 2, 0, 0]
    o.plain(new THREE.CircleGeometry(top, 22), col(0xd6a76c, 0x8d8069), [0, h + 0.004, 0], flat)
    for (let i = 1; i < 5; i++) o.plain(new THREE.RingGeometry(top * i * 0.2, top * i * 0.2 + Math.max(0.004, r * 0.035), 22), col(0xa87642, 0x665b49), [o.rr(-0.02, 0.02) * r, h + 0.006 + i * 0.0006, o.rr(-0.02, 0.02) * r], flat)
    for (let i = 0; i < 7; i++) { const a = f.way + (i - 3) * 0.16, l = o.rr(0.04, 0.13); o.plain(new THREE.ConeGeometry(r * 0.09, l, 4), col(0xe0b57c, 0x877a63), [Math.sin(a) * r * 0.86, h + l * 0.45, Math.cos(a) * r * 0.86], [0, a, 0]) }
    if (fresh) this.#chips(o, f.way + Math.PI, r, 18)
  }
  /** An open mouth in the trunk: two pale faces that go in, and the dark where they meet. */
  #notch(o: Parts, t: Tree, f: Felled) {
    const r = this.#thick(t), side = f.side ?? f.way + Math.PI, bark = this.#garden.trees.bark(t), k = Math.ceil(f.cut * 8) / 8, wide = 0.5 + 1.05 * k, high = Math.min(0.17, 0.05 + r * 0.55 * (0.4 + k)), N = 12
    // The trunk is rough. The wood under it is smoother: roots and hollows do not change the edge of the cut much.
    const rough = Array.from({ length: N + 5 }, (_, i) => Math.min(r * 1.35, Math.max(r * 0.8, bark(side + ((i - 2) / N * 2 - 1) * wide, CUT, 0) ?? r))), smooth = rough.map((v, i) => { const near = rough.slice(Math.max(0, i - 2), i + 3); return Math.max(v * 0.5 + 0.5 * near.reduce((a, b) => a + b, 0) / near.length, near.reduce((a, b) => a + b, 0) / near.length) })
    const at = (a: number, y: number, out: number): V3 => { const q = Math.min(N + 4, Math.max(0, ((a / wide + 1) / 2) * N + 2)), i = Math.floor(q), R = smooth[i]! + ((smooth[i + 1] ?? smooth[i]!) - smooth[i]!) * (q - i) + out; return [Math.sin(side + a) * R, CUT + y, Math.cos(side + a) * R] }
    const face = (up: number, colour: number) => {
      const v: number[] = []
      for (let i = 0; i < N; i++) {
        const [a, b] = [i, i + 1].map(j => { const u = (j / N) * 2 - 1, e = Math.sqrt(Math.max(0, 1 - u * u)); return { edge: at(u * wide, up * high * e, 0.012), deep: at(u * wide, 0, 0.008) } }) as [{ edge: V3; deep: V3 }, { edge: V3; deep: V3 }]
        for (const p of up > 0 ? [a.deep, b.deep, b.edge, a.deep, b.edge, a.edge] : [a.deep, b.edge, b.deep, a.deep, a.edge, b.edge]) v.push(...p)
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.computeVertexNormals(); o.plain(g, colour, [0, 0, 0])
    }
    face(1, 0xb98548); face(-1, 0xe6bd86)
    const v: number[] = [], thin = high * 0.16
    for (let i = 0; i < N; i++) { const [a, b] = [i, i + 1].map(j => { const u = (j / N) * 2 - 1, e = thin * (1 - u * u); return [at(u * wide * 0.92, -e, 0.018), at(u * wide * 0.92, e, 0.018)] as const }) as [readonly [V3, V3], readonly [V3, V3]]; for (const p of [a[0], b[0], b[1], a[0], b[1], a[1]]) v.push(...p) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.computeVertexNormals(); o.plain(g, 0x3a2412, [0, 0, 0])
    this.#chips(o, side, r, 4 + Math.round(k * 16))
  }
  #chips(o: Parts, side: number, r: number, n: number) {
    for (let i = 0; i < n; i++) { const a = side + o.rr(-0.9, 0.9), d = r + o.rr(0.05, 0.7), l = o.rr(0.03, 0.075); o.board(l, 0.008, l * 0.55, [Math.sin(a) * d, 0.012, Math.cos(a) * d], i % 3 ? FRESH : i % 2 ? LIGHT : fade(DARK), [o.rr(-0.3, 0.3), o.rr(0, 6), o.rr(-0.3, 0.3)]) }
  }
}
const fade = (c: V3): V3 => c.map((v, i) => (v + OLD_CUT[i]!) / 2) as V3
