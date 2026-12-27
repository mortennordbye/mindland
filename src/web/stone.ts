/** What he did to the large rocks: the crack that some of them have, the wedges in it, and the two halves of a rock that he split. All of it is cut out of the shape of that very rock, so it fits at each place. The rules are in src/shared/stone.ts. */
import * as THREE from 'three'
import { ground, rocksNear } from '../shared/land.ts'
import { hasCrack, keyOf, luckOf, wayOf, type StoneShown } from '../shared/stone.ts'
import type { Rock } from '../shared/terrain.ts'
import { material } from './air.ts'
import { SOFT_NOISE } from './shapes.ts'
import { Parts, type Kind } from './parts.ts'
import type { Rocks } from './rocks.ts'

const CRACKS = 34, HALVES = 70, PHONE = 0.6 // metres from the camera to where a crack and the halves have their shape. Further away the rock is whole
const MOST = 24 // rocks with a shape of their own at one time, the nearest ones
type V3 = [x: number, y: number, z: number]
type Corner = { p: V3; n: V3; uv: [number, number]; c?: V3 }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const between = (a: Corner, b: Corner, k: number): Corner => ({ p: [0, 1, 2].map(i => mix(a.p[i]!, b.p[i]!, k)) as V3, n: [0, 1, 2].map(i => mix(a.n[i]!, b.n[i]!, k)) as V3, uv: [mix(a.uv[0], b.uv[0], k), mix(a.uv[1], b.uv[1], k)], ...(a.c && b.c && { c: [0, 1, 2].map(i => mix(a.c![i]!, b.c![i]!, k)) as V3 }) })

/** The way that the crack goes: over the short side of the rock, so that both halves are thick. */
const across = (r: Rock, rocks: Rocks) => { const g = rocks.shapeOf(r).g; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!; return wayOf(r) + (b.max.z - b.min.z > b.max.x - b.min.x ? Math.PI / 2 : 0) }
/** The corners of a rock in metres round its own spot, with y 0 at the ground there. The crack stands along z, and x is across it. */
function standing(r: Rock, rocks: Rocks): Corner[] {
  const { g, s, sink } = rocks.shapeOf(r), way = across(r, rocks) - r.turn, c = Math.cos(way), d = Math.sin(way), P = g.attributes.position!, N = g.attributes.normal!, U = g.attributes.uv!, index = g.index, out: Corner[] = []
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
type Cut = { from: Corner; to: Corner }

/** One side of the surface, and where the cut goes over it. */
function sideOf(all: Corner[], off: (p: V3) => number, side: 1 | -1): { kept: Corner[]; cuts: Cut[] } {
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
  if (all[0]?.c) put('color', 3, c => c.c!)
  if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  return g
}
/** How high the rock is along the cut, from one end to the other. */
function profile(cuts: Cut[]) {
  let a = Infinity, b = -Infinity
  for (const c of cuts) for (const { p } of [c.from, c.to]) if (p[1] > -0.05) { a = Math.min(a, p[2]); b = Math.max(b, p[2]) }
  const top = (z: number) => { let y = -Infinity; for (const { from: { p }, to: { p: q } } of cuts) { const l = Math.min(p[2], q[2]), h = Math.max(p[2], q[2]); if (z < l || z > h) continue; y = Math.max(y, h - l < 1e-6 ? Math.max(p[1], q[1]) : mix(p[1], q[1], (z - p[2]) / (q[2] - p[2]))) } return y }
  return { a, b, top }
}
/** So deep a half goes into the ground, in metres: no half stands on its edge, also not on a slope. */
const deep = (r: Rock) => 0.2 + 0.2 * r.size
/** The colours of a picture, a small copy of it: for each corner of a half the colour that the rock has there. */
const copies = new Map<unknown, Uint8ClampedArray | undefined>()
function colourOf(map: THREE.Texture | null): ((u: number, v: number) => V3) | undefined {
  const from = map?.image as HTMLImageElement | ImageBitmap | undefined, L = 256
  if (!from?.width) return
  if (!copies.has(from)) { const c = document.createElement('canvas'); c.width = c.height = L; const g = c.getContext('2d', { willReadFrequently: true }); g?.drawImage(from, 0, 0, L, L); copies.set(from, g?.getImageData(0, 0, L, L).data) }
  const d = copies.get(from), C = new THREE.Color()
  if (!d) return
  return (u, v) => { const x = Math.floor((u - Math.floor(u)) * L) % L, w = map!.flipY ? 1 - v : v, y = Math.floor((w - Math.floor(w)) * L) % L, i = (y * L + x) * 4; C.setRGB(d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255, THREE.SRGBColorSpace); return [C.r, C.g, C.b] }
}

/**
 * The rock as one full body, for the halves. The model is a thin skin with folds, holes and an open bottom, and a cut through it shows that. So from a point low in the middle a ray goes out to each side, and where it leaves the skin there is a corner of the body.
 * It keeps the colours of the skin. Near the ground it goes straight down into the earth.
 */
function body(skin: Corner[], c: V3, DEEP: number, dye: (u: number, v: number) => V3, few: boolean): Corner[] {
  const N = few ? 48 : 76, M = few ? 20 : 28, LOW = 4, tri = skin.length / 3, hit: { r: number; t: number }[][] = [], d = new THREE.Vector3(), from = new THREE.Vector3(...c), T = Array.from({ length: tri }, (_, i) => { const [a, b, e] = [0, 1, 2].map(k => new THREE.Vector3(...skin[i * 3 + k]!.p)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3], u = b.clone().sub(a), v = e.clone().sub(a); return { a, u, v, n: u.clone().cross(v) } })
  const way = (i: number, j: number) => { const a = (i / N) * 2 * Math.PI, e = Math.PI / 2 - (j / (M - LOW)) * (Math.PI / 2); return d.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)) }
  const q = new THREE.Vector3(), w = new THREE.Vector3()
  // For each side only the faces that lie there: else each ray asks all of them.
  const sides: number[][] = Array.from({ length: N }, () => [])
  T.forEach((_, k) => {
    const a = [0, 1, 2].map(n => { const { p } = skin[k * 3 + n]!; return (Math.atan2(p[0] - c[0], p[2] - c[2]) / (2 * Math.PI)) * N }), at = a.map(v => a[0]! + ((((v - a[0]!) % N) + 1.5 * N) % N) - N / 2), lo = Math.min(...at), hi = Math.max(...at), all = hi - lo > 0.4 * N // it lies over or under the middle
    for (let i = all ? 0 : Math.floor(lo); i <= (all ? N - 1 : Math.ceil(hi)); i++) sides[((i % N) + N) % N]!.push(k)
  })
  for (let j = 0; j <= M - LOW; j++) hit.push(Array.from({ length: N }, (_, i) => {
    const o = way(i, j); let r = 0, t = -1
    for (const k of sides[i]!) { const { a, u, v, n } = T[k]!, D = o.dot(n); if (Math.abs(D) < 1e-12) continue; const s = q.copy(a).sub(from).dot(n) / D; if (s <= r) continue; w.copy(from).addScaledVector(o, s).sub(a); const nn = n.lengthSq(), y = q.copy(w).cross(v).dot(n) / nn, z = q.copy(u).cross(w).dot(n) / nn; if (y >= -1e-6 && z >= -1e-6 && y + z <= 1 + 1e-6) { r = s; t = k } }
    return { r, t }
  }))
  for (let k = 0; k < 6; k++) hit.forEach((row, j) => row.forEach((h, i) => { if (h.t >= 0) return; const by = [row[(i + 1) % N]!, row[(i + N - 1) % N]!, hit[j - 1]?.[i], hit[j + 1]?.[i]].find(o => o && o.t >= 0); if (by) { h.r = by.r; h.t = by.t } }))
  // Single peaks and folds go. What is left is the form of the rock.
  let R = hit.map(row => row.map(h => h.r))
  const at = (j: number, i: number) => (j < 0 ? R[-j]![(i + N / 2) % N]! : R[Math.min(R.length - 1, j)]![(i + N) % N]!)
  R = R.map((row, j) => row.map((_, i) => [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => at(j + a, i + b))).sort((a, b) => a - b)[4]!))
  R = R.map((row, j) => row.map((r, i) => 0.5 * r + 0.125 * (at(j - 1, i) + at(j + 1, i) + at(j, i - 1) + at(j, i + 1))))
  const P = (j: number, i: number): V3 => {
    i = (i + N) % N
    if (j <= M - LOW) { const o = way(i, j), r = j ? R[j]![i]! : R[0]!.reduce((a, b) => a + b, 0) / N; return [c[0] + o.x * r, c[1] + o.y * r, c[2] + o.z * r] }
    const [x, y, z] = P(M - LOW, i), k = (j - M + LOW) / LOW // the foot, a little wider below
    return [c[0] + (x - c[0]) * (1 + 0.05 * k), mix(y, -DEEP, k), c[2] + (z - c[2]) * (1 + 0.05 * k)]
  }
  const all = Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N }, (_, i) => P(j, i))), u = new THREE.Vector3(), v = new THREE.Vector3()
  const nor = all.map((row, j) => row.map((_, i): V3 => { if (!j) return [0, 1, 0]; u.set(...all[j]![(i + 1) % N]!).sub(q.set(...all[j]![(i + N - 1) % N]!)); v.set(...all[Math.min(M, j + 1)]![i]!).sub(q.set(...all[j - 1]![i]!)); const n = v.cross(u).normalize(); return [n.x, n.y, n.z] }))
  const uvAt = (k: number, p: V3): [number, number] => { const { a, u, v, n } = T[k]!, nn = n.lengthSq(); w.set(...p).sub(a); const y = q.copy(w).cross(v).dot(n) / nn, z = q.copy(u).cross(w).dot(n) / nn, [A, B, C] = [0, 1, 2].map(i => skin[k * 3 + i]!.uv) as [[number, number], [number, number], [number, number]]; return [0, 1].map(i => A[i]! + (B[i]! - A[i]!) * y + (C[i]! - A[i]!) * z) as [number, number] }
  const own = all.map((row, j) => row.map((_, i): V3 => { const h = hit[Math.min(M - LOW, j)]![i]!; if (h.t < 0) return [0.2, 0.17, 0.12]; const o = way(i, Math.min(M - LOW, j)); return dye(...uvAt(h.t, [c[0] + o.x * h.r, c[1] + o.y * h.r, c[2] + o.z * h.r])) }))
  const near = (j: number, i: number, k: number) => { let n = 0, sum = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { sum += own[Math.max(0, Math.min(M, j + a))]![(i + b + N) % N]![k]!; n++ } return sum / n }
  const out: Corner[] = []
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) for (const f of [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]] as const) {
    if (!j && f[2][0] === 0) continue // the top is one point
    for (const [a, b] of f) { const J = j + a, I = (i + b) % N; out.push({ p: all[J]![I]!, n: nor[J]![I]!, uv: [0, 0], c: [0, 1, 2].map(k => near(J, I, k)) as V3 }) }
  }
  return out
}

/** How the broken face goes up and down: large flat places, steps between them, and small grit. */
const broken = (r: Rock) => { const o = luckOf(r, 3) * 9, k = r.size; return (y: number, z: number) => { const a = Math.sin(z * 4.3 / k + o + 1.4 * Math.sin(y * 5 / k + o)), b = Math.sin(y * 9 / k - z * 6 / k + o * 2 + Math.sin(z * 11 / k)); return k * (0.012 * Math.tanh(3 * a) + 0.009 * Math.tanh(4 * b) + 0.0035 * Math.sin(z * 37 / k + y * 23 / k + o) + 0.0025 * Math.sin(y * 61 / k - z * 47 / k + 3 * a)) } }
/** The broken face of a half. It goes from a point in its middle to the very edge of the cut, so the half is closed. */
function face(r: Rock, cuts: Cut[], c: V3, at: number, side: 1 | -1): THREE.BufferGeometry {
  const off = wander(r), up = broken(r), all: Corner[] = [], colour: number[] = [], M = 11, o = luckOf(r, 3) * 9, { a: za, b: zb } = profile(cuts), holes = [0.5, 0.34, 0.67].map(k => mix(za, zb, k)) // where the wedges sat
  const X = (y: number, z: number, t: number) => at + off(y, z) + up(y, z) * Math.min(1, (1 - t) * 5)
  const point = (q: V3, t: number): { c: Corner; l: number } => {
    const y = mix(c[1], q[1], t), z = mix(c[2], q[2], t), e = 0.012, n = new THREE.Vector3(1, -(X(y + e, z, t) - X(y - e, z, t)) / (2 * e), -(X(y, z + e, t) - X(y, z - e, t)) / (2 * e)).normalize().multiplyScalar(-side)
    const deep = up(y, z) * side / r.size, foot = Math.min(1, Math.max(0, (y + 0.03) / 0.2)), l = (1.02 + 5 * -deep + 0.07 * Math.sin(z * 7 + y * 9 + o) + 0.05 * Math.sin(y * 31 + 2 * Math.sin(z * 5))) * (0.5 + 0.5 * foot) * (t > 0.94 ? 1.08 : 1) * (t > 0.8 && q[1] > c[1] && holes.some(h => Math.abs(z - h) < 0.017) ? 0.42 : 1)
    return { c: { p: [t > 0.999 ? q[0] : X(y, z, t), y, z], n: [n.x, n.y, n.z], uv: [z * 1.1 + o, y * 1.1] }, l }
  }
  for (const { from: { p }, to: { p: q } } of cuts) {
    const turns = ((p[1] - c[1]) * (q[2] - c[2]) - (p[2] - c[2]) * (q[1] - c[1])) * side < 0
    for (let j = 0; j < M; j++) { const a = point(p, j / M), b = point(q, j / M), d = point(p, (j + 1) / M), e = point(q, (j + 1) / M); for (const v of turns ? [a, d, e, a, e, b] : [a, e, d, a, b, e]) { all.push(v.c); colour.push(v.l * 1.12, v.l * 1.07, v.l * 0.95) } }
  }
  return meshOf(all, colour)
}

const GRAIN = {
  vhead: 'varying vec3 vIn;', vbody: 'vIn=position;', head: `varying vec3 vIn;${SOFT_NOISE}`,
  // Folds of some paws, thin dark lines where it once broke, pits, and grit.
  body: `float wide_=length(fwidth(vIn)),fold_=soft(vIn*3.1+1.5*soft(vIn*2.)),mid_=soft(vIn*8.)-.5,small_=(soft(vIn*21.)-.5)*smoothstep(.06,.015,wide_),bit_=(soft(vIn*55.)-.5)*smoothstep(.024,.005,wide_),dot_=(soft(vIn*140.)-.5)*smoothstep(.009,.002,wide_),
      line_=smoothstep(.035,.0,abs(soft(vIn*vec3(1.6,3.4,2.2)+.7*vec3(mid_,small_,mid_))-.5))*smoothstep(.5,.62,soft(vIn*1.9+9.))*smoothstep(.05,.012,wide_),pit_=smoothstep(.7,.95,soft(vIn*13.+4.*soft(vIn*6.)))*smoothstep(.06,.015,wide_),up_=.03*fold_+.014*mid_+.006*small_+.0022*bit_+.0008*dot_-.0025*pit_-.008*line_;
    float grey_=dot(diffuseColor.rgb,vec3(.33));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey_)*vec3(1.08,1.01,.9),.5)*(1.+.6*fold_+.55*mid_+.75*small_+.85*bit_+.8*dot_)*(1.-.22*pit_)*(1.-.28*line_);`,
  normal: `vec3 dx_=dFdx(vViewPosition),dy_=dFdy(vViewPosition),a_=cross(dy_,normal),b_=cross(normal,dx_);float d_=dot(dx_,a_);normal=normalize(abs(d_)*normal+sign(d_)*(dFdx(up_)*a_+dFdy(up_)*b_));`,
}
const grainy = (m: THREE.MeshStandardMaterial) => { m.customProgramCacheKey = () => 'split rock'; return m }

export class Broken {
  root = new THREE.Group()
  #rocks: Rocks
  #m: Record<Kind, THREE.Material>
  #dark = new THREE.MeshStandardMaterial({ color: 0x14110d, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  #had = new Map<string, { of: string; on: THREE.Group }>()
  #at = ''
  #rest = 0 // frames until the next split rock is made
  /** The shadows must be drawn again. */
  changed = 0
  constructor(rocks: Rocks, materials: Record<Kind, THREE.Material>) {
    this.#rocks = rocks; this.#m = materials
  }

  update(v: StoneShown | undefined, camera: THREE.Camera, phone = false): void {
    if (this.#rest > 0) this.#rest--
    const { x, z } = camera.position, key = `${Math.round(x / 3)},${Math.round(z / 3)},${v?.key ?? ''}`
    if (key === this.#at) return
    this.#at = key
    const mine = new Map(v?.rocks.map(w => [keyOf(w), w])), k = phone ? PHONE : 1, far = (r: Rock) => Math.hypot(r.x - x, r.z - z) / (this.#had.has(keyOf(r)) ? 1.1 : 1) // it goes back a little further away, so that it does not change with each step
    const all = rocksNear(x, z, HALVES * k * 1.1 + 4).filter(r => { const w = mine.get(keyOf(r)); return w?.split ? far(r) < HALVES * k : (hasCrack(r) || w?.crack) && far(r) < CRACKS * k }).sort((a, b) => far(a) - far(b)).slice(0, MOST), want = new Set(all.map(keyOf)), split = new Set<string>()
    for (const [id, h] of this.#had) if (!want.has(id)) { this.#drop(h.on); this.#had.delete(id); this.changed++ }
    let made = 0
    for (const r of all) {
      const id = keyOf(r), w = mine.get(id), of = w ? `${w.open}${w.wedges}${w.split ? 's' : ''}` : '', had = this.#had.get(id)
      if (w?.split) split.add(id)
      if (had?.of === of) continue
      if (w?.split && (this.#rest > 0 || made++)) { split.delete(id); this.#at = ''; continue } // one at a time with some frames between them, and until then the rock stands there whole
      if (had) this.#drop(had.on)
      const dye = w?.split ? colourOf((this.#rocks.shapeOf(r).m as THREE.MeshStandardMaterial).map) : undefined
      if (w?.split && !dye) { split.delete(id); this.#at = ''; continue } // the picture of the rock is not here yet
      const on = dye ? this.#halves(r, dye, phone) : this.#crack(r, w?.open ?? 0, w?.wedges ?? 0)
      on.position.set(r.x, ground(r.x, r.z), r.z); on.rotation.y = across(r, this.#rocks); if (dye) this.#rest = 6; this.root.add(on); this.#had.set(id, { of, on }); this.changed++
    }
    this.#rocks.hide(split)
  }
  /** The outside of the halves: the colours of the rock, and the grain is made in the shader, so it is also sharp from near. */
  #skin = grainy(material({ vertexColors: true, roughness: 0.92 }, GRAIN))
  #drop(on: THREE.Group) { on.removeFromParent(); on.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }
  #mesh(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, cast = true) { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o }

  /** The dark line over the rock. open: 0 to 1, how wide it is by now. */
  #crack(r: Rock, open: number, wedges: number): THREE.Group {
    const on = new THREE.Group(), all = standing(r, this.#rocks), at = middle(all), off = wander(r), { cuts } = sideOf(all, p => p[0] - at - off(p[1], p[2]), 1), { a, b, top } = profile(cuts), v: number[] = [], o = luckOf(r, 4) * 20
    // It is widest at the top and ends in a hair at the ground.
    const wide = (p: V3) => (0.004 + 0.022 * open) * Math.sqrt(r.size / 2.4) * (0.25 + 0.9 * Math.sin(p[2] * 6 + p[1] * 5 + o) ** 2 * (0.6 + 0.4 * Math.sin(p[2] * 41 - p[1] * 37 + o))) * Math.min(1, 0.25 + Math.max(0, p[1]) / (0.3 * r.size))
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

  /** The rock lies open. Each half leans a little outwards, and there is a small gap between them. */
  #halves(r: Rock, dye: (u: number, v: number) => V3, few: boolean): THREE.Group {
    const on = new THREE.Group(), skin = standing(r, this.#rocks), at = middle(skin), off = wander(r), seen = skin.filter(c => c.p[1] > 0), high = Math.max(...seen.map(c => c.p[1])), ends = seen.filter(c => Math.abs(c.p[0] - at) < 0.2 * r.size).map(c => c.p[2]), z = (Math.min(...ends) + Math.max(...ends)) / 2, c: V3 = [at + off(0.14 * high, z), 0.14 * high, z], all = body(skin, c, deep(r), dye, few)
    for (const side of [1, -1] as const) {
      const { kept, cuts } = sideOf(all, p => p[0] - at - off(p[1], p[2]), side), half = new THREE.Group(), pivot = new THREE.Group()
      this.#mesh(meshOf(kept), this.#skin, half); this.#mesh(face(r, cuts, c, at, side), this.#m.stone, half, false) // it casts no shadow of its own: the sun goes along it, and there would be stripes
      // It turns round the foot of its face.
      pivot.position.set(at + side * r.size * (0.045 + 0.02 * luckOf(r, 7)), -0.02 * r.size, 0); pivot.rotation.set(0, side * (0.05 + 0.08 * luckOf(r, 8)), -side * (0.05 + 0.06 * luckOf(r, side > 0 ? 5 : 6))); half.position.set(-at, 0, 0)
      pivot.add(half); on.add(pivot)
    }
    return on
  }
}
