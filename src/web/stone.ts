/** What he did to the large rocks: the crack that some of them have, the wedges in it, and the two halves of a rock that he split. All of it is cut out of the shape of that very rock, so it fits at each place. The rules are in src/shared/stone.ts. */
import * as THREE from 'three'
import { ground, rocksNear } from '../shared/land.ts'
import { hasCrack, keyOf, luckOf, wayOf, type StoneShown } from '../shared/stone.ts'
import type { Rock } from '../shared/terrain.ts'
import { tinted } from './air.ts'
import { Parts, type Kind } from './parts.ts'
import type { Rocks } from './rocks.ts'

const CRACKS = 34, HALVES = 70, PHONE = 0.6 // metres from the camera to where a crack and the halves have their shape. Further away the rock is whole
const MOST = 24 // rocks with a shape of their own at one time, the nearest ones
type V = [x: number, y: number, z: number]
type Corner = { p: V; n: V; uv: [number, number] }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const between = (a: Corner, b: Corner, k: number): Corner => ({ p: [0, 1, 2].map(i => mix(a.p[i]!, b.p[i]!, k)) as V, n: [0, 1, 2].map(i => mix(a.n[i]!, b.n[i]!, k)) as V, uv: [mix(a.uv[0], b.uv[0], k), mix(a.uv[1], b.uv[1], k)] })

/** The corners of a rock in metres round its own spot, with y 0 at the ground there. The crack stands along z, and x is across it. */
function standing(r: Rock, rocks: Rocks): Corner[] {
  const { g, s, sink } = rocks.shapeOf(r), way = wayOf(r) - r.turn, c = Math.cos(way), d = Math.sin(way), P = g.attributes.position!, N = g.attributes.normal!, U = g.attributes.uv!, index = g.index, out: Corner[] = []
  for (let i = 0; i < (index ? index.count : P.count); i++) {
    const k = index ? index.getX(i) : i, x = P.getX(k) * s, z = P.getZ(k) * s, a = N.getX(k), b = N.getZ(k)
    out.push({ p: [x * c - z * d, P.getY(k) * s - sink, x * d + z * c], n: [a * c - b * d, N.getY(k), a * d + b * c], uv: [U.getX(k), U.getY(k)] })
  }
  return out
}
/** How far the crack goes to the side at a point: stone does not break like bread. */
const wander = (r: Rock) => { const o = luckOf(r, 2) * 40, k = r.size; return (y: number, z: number) => k * (0.02 * Math.sin(z * 5.1 / k + o) + 0.006 * Math.sin(z * 13 / k + y * 6 / k + o * 2) + 0.016 * Math.sin(y * 4 / k + o)) }
/** The middle of the rock across the crack: the crack goes where most of the rock is. */
const middle = (all: Corner[]) => { let least = Infinity, most = -Infinity; for (const { p } of all) if (p[1] > 0) { least = Math.min(least, p[0]); most = Math.max(most, p[0]) } return (least + most) / 2 }
/** The foot of a half goes down into the ground on all sides. A rock that stands on its own can hang over a little, and one that lies open would look as if it hung in the air. */
const rooted = (all: Corner[], size: number): Corner[] => { const from = 0.19 * size; return all.map(c => (c.p[1] >= from ? { ...c, p: [c.p[0], c.p[1] - 0.05 * size, c.p[2]] } : { ...c, p: [c.p[0], c.p[1] - 0.05 * size - 1.9 * (from - c.p[1]), c.p[2]] })) }
type Cut = { from: Corner; to: Corner }

/** One side of the surface, and where the cut goes over it. */
function sideOf(all: Corner[], off: (p: V) => number, side: 1 | -1): { kept: Corner[]; cuts: Cut[] } {
  const kept: Corner[] = [], cuts: Cut[] = []
  for (let i = 0; i < all.length; i += 3) {
    const t = [all[i]!, all[i + 1]!, all[i + 2]!], d = t.map(c => off(c.p) * side), out: Corner[] = [], on: Corner[] = []
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3
      if (d[a]! >= 0) out.push(t[a]!)
      if (d[a]! >= 0 !== d[b]! >= 0) { const c = between(t[a]!, t[b]!, d[a]! / (d[a]! - d[b]!)); out.push(c); on.push(c) }
    }
    for (let k = 2; k < out.length; k++) kept.push(out[0]!, out[k - 1]!, out[k]!)
    if (on.length === 2) cuts.push({ from: on[0]!, to: on[1]! })
  }
  return { kept, cuts }
}
function meshOf(all: Corner[], colour?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), put = (name: string, k: number, of: (c: Corner) => number[]) => g.setAttribute(name, new THREE.Float32BufferAttribute(all.flatMap(of), k))
  put('position', 3, c => c.p); put('normal', 3, c => c.n); put('uv', 2, c => c.uv)
  if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  return g
}
/** How high the rock is along the cut, from one end to the other. */
function profile(cuts: Cut[]) {
  let a = Infinity, b = -Infinity
  for (const c of cuts) for (const { p } of [c.from, c.to]) if (p[1] > -0.05) { a = Math.min(a, p[2]); b = Math.max(b, p[2]) }
  const top = (z: number) => { let y = -Infinity; for (const { from: { p }, to: { p: q } } of cuts) { const l = Math.min(p[2], q[2]), h = Math.max(p[2], q[2]); if (z < l || z > h) continue; y = Math.max(y, h - l < 1e-6 ? Math.max(p[1], q[1]) : mix(p[1], q[1], (z - p[2]) / (q[2] - p[2]))) } return y }
  /** Where the cut is at its highest point: the face begins just there. */
  const edge = (z: number) => { let y = -Infinity, x = 0; for (const { from: { p }, to: { p: q } } of cuts) { const l = Math.min(p[2], q[2]), h = Math.max(p[2], q[2]); if (z < l || z > h || h - l < 1e-6) continue; const k = (z - p[2]) / (q[2] - p[2]), high = mix(p[1], q[1], k); if (high > y) { y = high; x = mix(p[0], q[0], k) } } return x }
  return { a, b, top, edge }
}
const DEEP = 0.35 // metres into the ground: no half stands on its edge
/** The clean face of a half. It goes from the outline of the rock straight down into the ground, so nothing hangs over. */
function face(r: Rock, cuts: Cut[], at: number, side: 1 | -1): { g: THREE.BufferGeometry; top: (z: number) => number } {
  const { a, b, top, edge } = profile(cuts), off = wander(r), N = 56, M = 18, all: Corner[] = [], colour: number[] = [], grid: { c: Corner; l: number }[][] = [], o = luckOf(r, 3) * 9
  for (let i = 0; i <= N; i++) {
    const z = mix(a + 0.004, b - 0.004, i / N), high = Math.max(-DEEP, top(z)), sure = edge(z) - at - off(high, z), row: { c: Corner; l: number }[] = []
    for (let j = 0; j <= M; j++) {
      const y = mix(high, -DEEP, j / M), chip = 0.006 * r.size * (Math.sin(z * 19 + o + 3 * Math.sin(y * 7)) * Math.sin(y * 15 + z * 6 + o)) * Math.min(1, j / 3)
      // Pale and clean where it broke, a little darker in thin beds, and with earth at its foot.
      const bed = 0.5 + 0.5 * Math.sin(y * 26 + 2.2 * Math.sin(z * 3 + o) + z * 4), foot = Math.min(1, Math.max(0, (y + 0.02) / 0.16)), l = (0.9 + 0.12 * Math.sin(z * 8 + y * 11 + o) - 0.1 * bed) * (0.42 + 0.58 * foot)
      row.push({ c: { p: [at + off(y, z) + (Number.isFinite(sure) ? sure * Math.max(0, 1 - (high - y) / (0.25 * r.size)) : 0) + chip * side, y, z], n: [-side, 0, 0], uv: [z * 0.85 + o, y * 0.85] }, l })
    }
    grid.push(row)
  }
  const way = (i: number, j: number): V => { const g = (a: number, b: number) => grid[Math.min(N, Math.max(0, a))]![Math.min(M, Math.max(0, b))]!.c.p, u = new THREE.Vector3(...g(i + 1, j)).sub(new THREE.Vector3(...g(i - 1, j))), v = new THREE.Vector3(...g(i, j + 1)).sub(new THREE.Vector3(...g(i, j - 1))), n = u.cross(v); if (n.lengthSq() < 1e-12) return [-side, 0, 0]; n.normalize(); if (n.x * side > 0) n.negate(); return [n.x, n.y, n.z] }
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) grid[i]![j]!.c.n = way(i, j)
  const corner = (i: number, j: number) => { const { c, l } = grid[i]![j]!; all.push(c); colour.push(l, l * 0.985, l * 0.95) }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) for (const [p, q] of side > 0 ? [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] : [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]]) corner(i + p!, j + q!)
  return { g: meshOf(all, colour), top }
}

export class Broken {
  root = new THREE.Group()
  #rocks: Rocks
  #m: Record<Kind, THREE.Material>
  #face: THREE.MeshStandardMaterial
  #dark = new THREE.MeshStandardMaterial({ color: 0x14110d, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  #inside = new THREE.MeshStandardMaterial({ color: 0x5c4c38, roughness: 1, side: THREE.BackSide }) // the shape has thin open seams, and through them one sees this and not the light behind it
  #had = new Map<string, { of: string; on: THREE.Group }>()
  #at = ''
  /** The shadows must be drawn again. */
  changed = 0
  constructor(rocks: Rocks, materials: Record<Kind, THREE.Material>) {
    this.#rocks = rocks; this.#m = materials
    this.#face = tinted('grey_plaster', 1.75, 1.7, 1.58); this.#face.vertexColors = true; this.#face.roughness = 0.86
  }

  update(v: StoneShown | undefined, camera: THREE.Camera, phone = false): void {
    const { x, z } = camera.position, key = `${Math.round(x / 3)},${Math.round(z / 3)},${v?.key ?? ''}`
    if (key === this.#at) return
    this.#at = key
    const mine = new Map(v?.rocks.map(w => [keyOf(w), w])), k = phone ? PHONE : 1, far = (r: Rock) => Math.hypot(r.x - x, r.z - z)
    const all = rocksNear(x, z, HALVES * k + 4).filter(r => { const w = mine.get(keyOf(r)); return w?.split ? far(r) < HALVES * k : (hasCrack(r) || w?.crack) && far(r) < CRACKS * k }).sort((a, b) => far(a) - far(b)).slice(0, MOST), want = new Set(all.map(keyOf)), split = new Set<string>()
    for (const [id, h] of this.#had) if (!want.has(id)) { this.#drop(h.on); this.#had.delete(id); this.changed++ }
    for (const r of all) {
      const id = keyOf(r), w = mine.get(id), of = w ? `${w.open}${w.wedges}${w.split ? 's' : ''}` : '', had = this.#had.get(id)
      if (w?.split) split.add(id)
      if (had?.of === of) continue
      if (had) this.#drop(had.on)
      const on = w?.split ? this.#halves(r) : this.#crack(r, w?.open ?? 0, w?.wedges ?? 0)
      on.position.set(r.x, ground(r.x, r.z), r.z); on.rotation.y = wayOf(r); this.root.add(on); this.#had.set(id, { of, on }); this.changed++
    }
    this.#rocks.hide(split)
  }
  #drop(on: THREE.Group) { on.removeFromParent(); on.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }
  #mesh(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, cast = true) { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o }

  /** The dark line over the rock. open: 0 to 1, how wide it is by now. */
  #crack(r: Rock, open: number, wedges: number): THREE.Group {
    const on = new THREE.Group(), all = standing(r, this.#rocks), at = middle(all), off = wander(r), { cuts } = sideOf(all, p => p[0] - at - off(p[1], p[2]), 1), { a, b, top } = profile(cuts), v: number[] = [], o = luckOf(r, 4) * 20
    // It is widest at the top and ends in a hair at the ground.
    const wide = (p: V) => (0.004 + 0.022 * open) * Math.sqrt(r.size / 2.4) * (0.25 + 0.9 * Math.sin(p[2] * 6 + p[1] * 5 + o) ** 2 * (0.6 + 0.4 * Math.sin(p[2] * 41 - p[1] * 37 + o))) * Math.min(1, 0.25 + Math.max(0, p[1]) / (0.3 * r.size))
    for (const { from, to } of cuts) {
      if (Math.max(from.p[1], to.p[1]) < -0.05) continue
      const pts = [from, to].map(c => { const n = new THREE.Vector3(...c.n).normalize(), side = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize().multiplyScalar(wide(c.p)), p = new THREE.Vector3(...c.p).addScaledVector(n, 0.004); return [p.clone().add(side), p.clone().sub(side)] as const })
      const [[p, q], [s, t]] = pts as [readonly [THREE.Vector3, THREE.Vector3], readonly [THREE.Vector3, THREE.Vector3]]
      for (const c of [p, q, s, q, t, s]) v.push(c.x, c.y, c.z)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals()
    this.#mesh(g, this.#dark, on, false)
    if (wedges) {
      const parts = new Parts(7)
      parts.begin({ id: keyOf(r), craft: 1 }, new THREE.Matrix4())
      for (let i = 0; i < wedges; i++) {
        const z = mix(a, b, [0.5, 0.34, 0.67][i]!), y = top(z), high = 0.2 - 0.11 * open // the blows drive it in
        // A thick stick that is thin below, and its head is soft from the blows.
        parts.with(() => { parts.branch(0.03, high + 0.1, [at + off(y, z), y - 0.1, z], undefined, [0.1 - 0.09 * i, i * 1.7, 0.06 * (i - 1)], 0.002) })
        parts.with(() => parts.plain(new THREE.CylinderGeometry(0.037, 0.03, 0.022, 9), 0xc9a877, [at + off(y, z) - 0.06 * (i - 1) * high, y + high - 0.004, z + (0.1 - 0.09 * i) * high], [0.1 - 0.09 * i, 0, 0.06 * (i - 1)]))
      }
      parts.into(on, this.#m)
    }
    return on
  }

  /** The rock lies open: each half leans a little outwards, and its outer side goes deeper into the ground for it. */
  #halves(r: Rock): THREE.Group {
    const on = new THREE.Group(), all = rooted(standing(r, this.#rocks), r.size), at = middle(all), off = wander(r), skin = this.#rocks.shapeOf(r).m
    for (const side of [1, -1] as const) {
      const { kept, cuts } = sideOf(all, p => p[0] - at - off(p[1], p[2]), side), half = new THREE.Group(), f = face(r, cuts, at, side), lean = 0.05 + 0.11 * luckOf(r, side > 0 ? 5 : 6)
      const shell = meshOf(kept)
      this.#mesh(shell, skin, half); this.#mesh(shell, this.#inside, half, false); this.#mesh(f.g, this.#face, half)
      // It turns round the foot of its face.
      const pivot = new THREE.Group(); pivot.position.set(at + side * r.size * (0.045 + 0.04 * luckOf(r, 7)), -0.01, 0); pivot.rotation.set(0, side * (0.03 + 0.1 * luckOf(r, 8)), -side * lean); half.position.set(-at, 0, 0)
      pivot.add(half); on.add(pivot)
    }
    return on
  }
}
