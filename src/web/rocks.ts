import * as THREE from 'three'
import { ground, numbers, steep } from '../shared/land.ts'
import { PIECE, STEP, terrain, WATER } from '../shared/terrain.ts'
import { keyOf } from '../shared/stone.ts'
import type { Rock } from '../shared/terrain.ts'
import { LAG, material, tinted, type Lines, type Piece } from './air.ts'
import type { Loaded, Pieces } from './pieces.ts'
import { ROW } from './worker.ts'

type Spot = { x: number; y: number; z: number; turn: number; s: number; small?: true }
type Rocky = Piece & { m: number }
/** Metres from the camera: up to where a rock has its own shape, any shape at all (further when the camera is high and the haze thin), and up to where small stones and caves are drawn. */
const NEAR = 75, FAR = 230, FROM_HIGH = 330, SMALL = 46, CAVES = 190, MOVES = 4 // MOVES: so far the camera goes before the lists are made again, and so much more of the land is in them
/** The lines for the material of a rock with its own shape: a large one, and a small stone, which leans a little. */
export const ROCKS: Lines = [0, NEAR, SMALL]
const LEANS = 0.03, TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), LEANS)
const SINK = 0.06 // so much of its size a rock stands in the ground
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3()

/** Copies of one shape. There is always room for all of them. */
class Many {
  mesh: THREE.InstancedMesh
  #to: THREE.Group
  constructor(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Group, cast = true) { this.#to = to; this.mesh = this.#make(g, m, 32, cast) }
  #make(g: THREE.BufferGeometry, m: THREE.Material, most: number, cast: boolean) { const a = new THREE.InstancedMesh(g, m, most); a.frustumCulled = false; a.receiveShadow = true; a.castShadow = cast; a.visible = false; this.#to.add(a); return a }
  set(list: Spot[]) {
    if (list.length > this.mesh.instanceMatrix.count) { const old = this.mesh; this.mesh = this.#make(old.geometry, old.material as THREE.Material, Math.ceil(list.length * 1.5), old.castShadow); old.removeFromParent(); old.dispose() }
    list.forEach((s, i) => this.mesh.setMatrixAt(i, M.compose(P.set(s.x, s.y, s.z), s.small ? Q.setFromAxisAngle(UP, s.turn).multiply(TILT) : Q.setFromAxisAngle(UP, s.turn), S.setScalar(s.s))))
    this.mesh.count = list.length; this.mesh.visible = list.length > 0; this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** The way that a cave looks: 0 is to +z. */
export const caveTurn = (c: { out: [number, number] }) => Math.atan2(c.out[0], c.out[1])

/** The large rocks of the hills, the rock round each cave, the stones at the water and the flat ones where he can walk through a stream. */
export class Rocks {
  root = new THREE.Group()
  #shapes: { rock: Rocky; many: Many }[]
  #big: number[] // the shapes that a large rock can have
  #mats: THREE.Material[]
  #hidden: ReadonlySet<string> = new Set()
  /** The form of each cave: its way in is to +z. */
  form!: THREE.BufferGeometry
  #far: Many
  #caves: Many
  #flat: Many
  #small = new WeakMap<Loaded, { wet: (Spot & { k: number })[]; flat: Spot[] }>()
  #at = [1e6, 0]; #reach = 0
  #changed = -1
  #lines = { value: new THREE.Vector3(NEAR, FAR, FAR) } // the last one goes out when the camera goes up

  constructor(rock: Rocky[], mats: THREE.Material[]) {
    this.#mats = mats; this.#big = rock.flatMap((r, i) => (r.m === 0 ? [i] : []))
    this.#shapes = rock.map(r => ({ rock: r, many: new Many(r.g, mats[r.m]!, this.root) }))
    const lump = new THREE.IcosahedronGeometry(0.5, 1), p = lump.attributes.position!
    for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.16 * Math.sin(x * 9 + z * 5) + 0.12 * Math.sin(y * 11 - x * 4); p.setXYZ(i, x * k * 0.8, y * k * 0.62 + 0.14, z * k) }
    lump.computeVertexNormals()
    this.#far = new Many(lump, material({ color: 0x57523f, roughness: 0.95 }, { fade: [NEAR, FAR], uniforms: { uLines: this.#lines } }), this.root, false)
    this.#caves = new Many(this.form = cave(), caveSkin(), this.root)
    const g = new THREE.CylinderGeometry(0.27, 0.36, 0.5, 11, 3), v = g.attributes.position!
    for (let i = 0; i < v.count; i++) { const a = Math.atan2(v.getZ(i), v.getX(i)), k = 1 + 0.1 * Math.sin(a * 2 + 1) + 0.06 * Math.sin(a * 5); v.setX(i, v.getX(i) * k); v.setZ(i, v.getZ(i) * k) }
    g.computeVertexNormals()
    this.#flat = new Many(g, tinted('grey_plaster', 1.1, 1.08, 0.95, undefined, { fade: [0, SMALL] }), this.root)
  }

  /** The very shape that this rock has: s, how much larger than its model it is, and sink, how deep it stands in the ground. */
  shapeOf(r: Rock): { g: THREE.BufferGeometry; m: THREE.Material; s: number; sink: number } { const { rock } = this.#shapes[this.#big[Math.floor(r.turn * 97) % this.#big.length]!]!; return { g: rock.g, m: this.#mats[rock.m]!, s: r.size / rock.long, sink: r.size * SINK } }
  /** These rocks are drawn elsewhere: he split them. */
  hide(keys: ReadonlySet<string>) { if (keys.size === this.#hidden.size && [...keys].every(k => this.#hidden.has(k))) return; this.#hidden = keys; this.#changed = -1 }

  /** The stones at the water in one piece. They are always at the same spots. */
  #stones(l: Loaded) {
    let had = this.#small.get(l)
    if (had) return had
    had = { wet: [], flat: [] }
    const t = terrain(), h = l.piece.heights, N = 40, side = PIECE / N, ox = (l.i * PIECE + t.from[0]) / side, oz = (l.j * PIECE + t.from[1]) / side
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const r = (k: number) => t.chance(Math.round(ox) + a, Math.round(oz) + b, 410 + k), luck = r(0)
      if (luck > 0.5) continue
      const u = (a + 0.1 + 0.8 * r(1)) * side, v = (b + 0.1 + 0.8 * r(2)) * side, y = h[Math.round(v / STEP) * ROW + Math.round(u / STEP)]! / 1000
      if (y < -0.95 || y > -0.26) continue
      const x = l.i * PIECE + u, z = l.j * PIECE + v, high = ground(x, z)
      const big = 0.55 + 0.7 * r(4) * r(4)
      if (high < -0.37 && high > WATER - 0.17 && luck < 0.36 && steep(x, z) < 0.3) had.flat.push({ x, y: Math.max(high, WATER + 0.02) + 0.05 - 0.25 * big, z, turn: r(3) * 6, s: big }) // its top is a little above the ground or the water
      else if (luck < 0.17) had.wet.push({ x, y: high - 0.05, z, turn: r(3) * 6.283, s: 0.28 + 0.75 * r(4) * r(5), k: Math.floor(r(6) * this.#shapes.length) })
    }
    this.#small.set(l, had)
    return had
  }

  update(camera: THREE.Camera, land: Pieces) {
    const { x, y, z } = camera.position, up = y - Math.max(0, ground(x, z)), reach = FAR + (FROM_HIGH - FAR) * Math.min(1, Math.max(0, (up - 10) / 10))
    this.#lines.value.set(NEAR, reach, reach)
    if (Math.hypot(x - this.#at[0]!, z - this.#at[1]!) < MOVES && land.changed === this.#changed && Math.abs(reach - this.#reach) < MOVES) return
    this.#at = [x, z]; this.#reach = reach; this.#changed = land.changed
    const by: Spot[][] = this.#shapes.map(() => []), big = this.#big, far: Spot[] = [], caves: Spot[] = [], flat: Spot[] = [], hidden = this.#hidden
    const put = (x: number, z: number, size: number, turn: number, sink: number, k: number) => { const n = big[k % big.length]!; by[n]!.push({ x, y: ground(x, z) - size * sink, z, turn, s: size / this.#shapes[n]!.rock.long }) }
    for (const l of land.near(x, z, reach + 2 * MOVES + LAG)) {
      for (const r of l.piece.rocks) { if (hidden.size && hidden.has(keyOf(r))) continue; const d = Math.hypot(r.x - x, r.z - z); if (d < NEAR + MOVES + LAG) put(r.x, r.z, r.size, r.turn, SINK, Math.floor(r.turn * 97)); if (d > NEAR - MOVES - LAG) far.push({ x: r.x, y: ground(r.x, r.z), z: r.z, turn: r.turn, s: r.size }) }
      for (const c of l.piece.caves) {
        const d = Math.hypot(c.x - x, c.z - z), turn = caveTurn(c), to = (u: number, v: number) => [c.x + u * Math.cos(turn) + v * Math.sin(turn), c.z - u * Math.sin(turn) + v * Math.cos(turn)] as const
        if (d < CAVES + MOVES + LAG) caves.push({ x: c.x, y: c.y, z: c.z, turn, s: 1 })
        if (d > NEAR + MOVES + LAG + 4) continue
        // Some rocks lean on the cave, and small ones lie round it.
        const { rnd, rr } = numbers(88)
        for (let i = 0; i < 15; i++) { const a = 1.0 + (i / 14) * 4.3, r = 2.9 * rr(0.97, 1.05), [px, pz] = to(Math.sin(a) * r, Math.cos(a) * r); put(px, pz, rr(1.1, 1.8), rnd() * 6.283, 0.05, i * 2) }
        for (const s of [-1, 1]) { const [px, pz] = to(s * 1.75, 2.45); put(px, pz, 1.5, 1 + s, 0.05, 2 + s) }
      }
      if (Math.hypot(Math.max(Math.abs(l.x - x) - PIECE / 2, 0), Math.max(Math.abs(l.z - z) - PIECE / 2, 0)) > SMALL + MOVES + LAG || !l.wet.length) continue
      const s = this.#stones(l)
      for (const o of s.wet) if (Math.hypot(o.x - x, o.z - z) < SMALL + MOVES + LAG) by[o.k]!.push({ ...o, small: true, s: o.s / this.#shapes[o.k]!.rock.long })
      for (const o of s.flat) if (Math.hypot(o.x - x, o.z - z) < SMALL + MOVES + LAG) flat.push(o)
    }
    this.#shapes.forEach((s, i) => s.many.set(by[i]!))
    this.#far.set(far); this.#caves.set(caves); this.#flat.set(flat)
  }
}

const wave = (x: number, y: number, z: number) => Math.sin(x * 2.1 + 1.3 * Math.sin(z * 1.7)) * Math.cos(y * 1.9 + z * 0.8) * 0.5 + Math.sin(x * 4.3 - z * 3.7 + y * 2.9) * 0.22 + Math.sin(y * 7.1 + Math.sin(x * 5) + z * 1.2) * 0.12
/** Less than 0 inside the rock of the cave. In the directions of the cave, y from its floor. */
function rockAt(u: number, y: number, v: number) {
  const blob = (a: number, b: number, c: number, r: number, h: number) => (Math.hypot((u - a) / r, (y - b) / h, (v - c) / r) - 1) * Math.min(r, h)
  const outer = Math.min(blob(0, 0, -0.2, 2.85, 2.45), blob(-1.5, 0.2, -1, 1.6, 2.5), blob(1.6, 0, -0.6, 1.5, 2.0)) + 0.24 * wave(u, y, v) + 0.13 * Math.abs(Math.sin(y * 4.4 + 1.1 * Math.sin(u * 1.3 + v) + 0.8 * v)) + 0.1 * Math.abs(Math.sin(u * 3.1 - v * 2.3 + y))
  const arch = (Math.hypot(u / 1.28, (y + 0.1) / (1.72 - 0.12 * Math.abs(v))) - 1) * 1.25, room = (Math.hypot(u / 1.5, (y + 0.1) / 1.75, v / 1.95) - 1) * 1.4
  return Math.max(outer, -(v > 0 ? Math.min(arch, room) : room) + 0.07 * wave(u * 1.6 + 4, y * 1.6, v * 1.6))
}
/** The rock with the hollow, as one mesh: the surface where rockAt is 0. */
function cave(): THREE.BufferGeometry {
  const step = 0.12, N = [56, 35, 56] as const, from = [-3.36, -1.1, -3.36] as const, at = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k), field = new Float32Array(N[0] * N[1] * N[2]), spot = new Int32Array(field.length).fill(-1), p: number[] = [], index: number[] = []
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) field[at(i, j, k)] = rockAt(from[0] + i * step, from[1] + j * step, from[2] + k * step)
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, (c >> 1) & 1, c >> 2] as const), edges = corners.flatMap((a, i) => corners.flatMap((b, j) => (j > i && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) === 1 ? [[i, j] as const] : [])))
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
    const f = corners.map(c => field[at(i + c[0], j + c[1], k + c[2])]!), s = [0, 0, 0]
    let n = 0
    for (const [a, b] of edges) if (f[a]! < 0 !== f[b]! < 0) { const t = f[a]! / (f[a]! - f[b]!); for (let q = 0; q < 3; q++) s[q]! += corners[a]![q]! + (corners[b]![q]! - corners[a]![q]!) * t; n++ }
    if (!n) continue
    spot[at(i, j, k)] = p.length / 3
    p.push(from[0] + (i + s[0]! / n) * step, from[1] + (j + s[1]! / n) * step, from[2] + (k + s[2]! / n) * step)
  }
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) => { if (Math.min(a, b, c, d) >= 0) index.push(...(turn ? [a, c, b, a, d, c] : [a, b, c, a, c, d])) }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
    const here = field[at(i, j, k)]! < 0, S = (a: number, b: number, c: number) => spot[at(i - a, j - b, k - c)]!
    if (here !== field[at(i + 1, j, k)]! < 0) quad(S(0, 1, 1), S(0, 0, 1), S(0, 0, 0), S(0, 1, 0), !here)
    if (here !== field[at(i, j + 1, k)]! < 0) quad(S(1, 0, 1), S(1, 0, 0), S(0, 0, 0), S(0, 0, 1), !here)
    if (here !== field[at(i, j, k + 1)]! < 0) quad(S(1, 1, 0), S(0, 1, 0), S(0, 0, 0), S(1, 0, 0), !here)
  }
  let g: THREE.BufferGeometry = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals()
  // The texture lies on the side that the rock turns to. Moss grows on top, and inside it is dark.
  g = g.toNonIndexed()
  const P = g.attributes.position!, V = g.attributes.normal!, uv: number[] = [], colour: number[] = []
  for (let t = 0; t < P.count; t += 3) {
    const n = [0, 1, 2].map(q => Math.abs(V.getComponent(t, q) + V.getComponent(t + 1, q) + V.getComponent(t + 2, q))), axis = n.indexOf(Math.max(...n))
    for (let i = t; i < t + 3; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)], inside = Math.min(1, Math.max(0, 1.35 - Math.hypot(x / 1.6, (y - 0.4) / 1.9, Math.min(0, z) / 2) * 1.05)) * Math.min(1, Math.max(0, (2.2 - z) / 1.6)), moss = Math.max(0, V.getY(i) - 0.35) * 1.5 * (1 - inside) * (0.6 + 0.6 * wave(x * 1.3, y, z * 1.3)), l = (1 - 0.62 * inside) * (0.92 + 0.16 * wave(x * 2, y * 3, z * 2)), m = Math.min(1, Math.max(0, moss))
      uv.push(...(axis === 0 ? [z, y] : axis === 1 ? [x, z] : [x, y]).map(q => q! * 0.8)); colour.push((0.92 * (1 - m) + 0.42 * m) * l, (0.9 * (1 - m) + 0.62 * m) * l, (0.84 * (1 - m) + 0.2 * m) * l)
    }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  return g
}
function caveSkin() {
  const m = tinted('grey_plaster', 0.95, 0.93, 0.88, undefined, { fade: [0, CAVES] })
  m.vertexColors = true; m.side = THREE.DoubleSide
  return m
}
