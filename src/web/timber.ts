/** Wood and string that somebody looks at from near: a pole that is not straight, the cut end of a log with its rings, and vine that is wound round two poles. All of it has one picture, assets/garden/cart_d.webp with six squares, so many pieces are one mesh. See tools/build_cart.ts. */
import * as THREE from 'three'
import { numbers } from '../shared/land.ts'
import { image, material } from './air.ts'

export type P3 = [number, number, number]
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2
export const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp
const h2 = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Soft noise, 0 to 1. */
export const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), b) }
export const fbm = (x: number, z: number) => 0.55 * noise(x, z) + 0.3 * noise(x * 2.1 + 5, z * 2.1) + 0.15 * noise(x * 4.3, z * 4.3 + 9)
export const tint = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k], blend = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]

const TILE = { bark: 0, pine: 1, wood: 2, end: 3, rope: 4 }
type Skin = keyof typeof TILE
let skin_: THREE.MeshStandardMaterial | undefined
/** One skin for all of it. Each corner says which square of the picture it has, and the square goes on without end. */
export function timberSkin(): THREE.MeshStandardMaterial {
  if (skin_) return skin_
  const m = material({ vertexColors: true, map: image('cart_d'), normalMap: image('cart_n', false), normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.88 }, {
    vhead: 'attribute float aTile;varying float vTile;', vbody: 'vTile=aTile;',
    head: 'varying float vTile;vec4 square(sampler2D t,vec2 uv){float k=floor(vTile+.5);return textureGrad(t,(vec2(mod(k,3.),floor(k/3.))+clamp(fract(uv),.004,.996))/vec2(3.,2.),dFdx(uv)/vec2(3.,2.),dFdy(uv)/vec2(3.,2.));}',
  }), was = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor*=square(map,vMapUv);').replace('#include <normal_fragment_maps>', 'vec3 mapN=square(normalMap,vNormalMapUv).xyz*2.-1.;mapN.xy*=normalScale;normal=normalize(tbn*mapN);')
  }
  return skin_ = m
}

export type Dot = { p: THREE.Vector3; uv: [number, number]; c: P3; t?: number }
/** Sheets and tubes with a colour at each corner. */
export class Body {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; t: number[] = []; i: number[] = []; tile = 0; at = new THREE.Matrix4()
  /** A sheet of nu by nv squares. round: its two sides meet. Its front is where du x dv points. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => Dot, round = false) {
    const w = nu + 1, o = this.p.length / 3, d: Dot[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); q.p = q.p.clone().applyMatrix4(this.at); d.push(q) }
    const A = V(), B = V()
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = d[j * w + i]!, l = i > 0 ? i - 1 : round ? nu - 1 : 0, r = i < nu ? i + 1 : round ? 1 : nu, s = Math.max(0, j - 1), t = Math.min(nv, j + 1)
      A.subVectors(d[j * w + r]!.p, d[j * w + l]!.p); B.subVectors(d[t * w + i]!.p, d[s * w + i]!.p); A.cross(B); if (A.lengthSq() < 1e-18) A.set(0, 1, 0); A.normalize()
      this.p.push(q.p.x, q.p.y, q.p.z); this.n.push(A.x, A.y, A.z); this.u.push(...q.uv); this.c.push(...q.c); this.t.push(q.t ?? this.tile)
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * w + i; this.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  }
  /** A tube along points. r and c may change with t (along) and a (around, 0 to 1). */
  tube(pts: THREE.Vector3[], r: number | ((t: number, a: number) => number), sides: number, c: P3 | ((t: number, a: number) => P3), o: { wrap?: number; long?: number; steps?: number; shift?: number; from?: number; to?: number } = {}) {
    const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0]!, pts[1]!), steps = o.steps ?? Math.max(2, pts.length * 2), L = curve.getLength(), F: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = []
    let N = V()
    for (let j = 0; j <= steps; j++) { const t = j / steps, T = curve.getTangentAt(t).normalize(); if (!j) N = (Math.abs(T.y) < 0.9 ? UP.clone() : V(1, 0, 0)).addScaledVector(T, -(Math.abs(T.y) < 0.9 ? T.y : T.x)).normalize(); else N = N.clone().addScaledVector(T, -N.dot(T)).normalize(); F.push([curve.getPointAt(t), N, T.clone().cross(N)]) }
    const a0 = o.from ?? 0, a1 = o.to ?? 1, full = a1 - a0 > 0.999
    this.sheet(sides, steps, (u, v) => { const [m, n, b] = F[Math.round(v * steps)]!, a = mix(a0, a1, u), k = typeof r === 'function' ? r(v, a % 1) : r, w = a * TAU; return { p: m.clone().addScaledVector(n, Math.cos(w) * k).addScaledVector(b, Math.sin(w) * k), uv: [a * (o.wrap ?? 1) + (o.shift ?? 0), v * L * (o.long ?? 1) + (o.shift ?? 0)], c: typeof c === 'function' ? c(v, a) : c } }, full)
    return F
  }
  geo() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aTile', new THREE.Float32BufferAttribute(this.t, 1)); g.setIndex(this.i)
    return g
  }
}
/** All pieces of one thing that moves as one. fine: from far away, with fewer corners and no string. tie: the colour of what binds it. */
export class Wood {
  #b = new Body()
  r: ReturnType<typeof numbers>
  fine: boolean
  tie: P3
  constructor(seed: number, fine = false, tie: P3 = [0.37, 0.27, 0.15]) { this.r = numbers(seed); this.fine = fine; this.tie = tie }
  /** Where the next pieces go. */
  at(m = new THREE.Matrix4()) { this.#b.at = m; return this }
  of(s: Skin) { this.#b.tile = TILE[s]; return this.#b }
  geo() { return this.#b.geo() }
  mesh(name: string) { const m = new THREE.Mesh(this.#b.geo(), timberSkin()); m.castShadow = m.receiveShadow = true; m.name = name; return m }
}
type Pole = { skin?: 'bark' | 'pine' | 'wood'; c?: P3; bend?: number; sides?: number; steps?: number; split?: number; tip?: 'cut' | 'point'; stubs?: number; end?: P3; worn?: [number, number]; rough?: number }
/** A pole from a to b that is not straight. split: how much of it was split away: the pale flat side. It gives the line of its middle. */
export function timber(o: Wood, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0 * 0.85, q: Pole = {}) {
  const { rr, rnd } = o.r, L = a.distanceTo(b), way = b.clone().sub(a).normalize(), side = (Math.abs(way.y) < 0.8 ? UP.clone() : V(1, 0, 0)).cross(way).normalize(), other = way.clone().cross(side), bend = q.bend ?? 0.02, s1 = rnd() * 6, s2 = rnd() * 6, n = 5, pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = Math.sin(Math.PI * t); return a.clone().lerp(b, t).addScaledVector(side, L * bend * (k * Math.sin(s1) + 0.3 * Math.sin(t * 7 + s2) * k)).addScaledVector(other, L * bend * (k * Math.cos(s1) + 0.3 * Math.cos(t * 6 + s1) * k)) })
  const few = o.fine ? 0.6 : 1, sides = Math.max(5, Math.round((q.sides ?? (r0 > 0.06 ? 16 : r0 > 0.025 ? 10 : 7)) * few)), steps = Math.max(2, Math.round((q.steps ?? clamp(Math.round(L / 0.12), 4, 16)) * few)), base = q.c ?? [1, 1, 1], sh = rnd() * 5, rough = q.rough ?? 0.07, knots = Array.from({ length: 3 }, () => [rnd(), rnd(), rr(0.05, 0.16)] as const)
  const R = (t: number, w: number) => { let k = 1 + rough * (Math.sin(w * TAU * 2 + s1 + t * 5) * 0.5 + Math.sin(w * TAU * 3 + s2 - t * 9) * 0.4 + 0.5 * Math.sin(t * L * 17 + s1)); for (const [kt, kw, kr] of knots) { const dw = Math.abs(((w - kw + 1.5) % 1) - 0.5); k += kr * Math.exp(-(((t - kt) * L) ** 2) / (r0 * r0 * 1.2) - (dw * dw) / 0.012) } let x = mix(r0, r1, t) * k; if (q.split) { const z = Math.cos((w - 0.5) * TAU); if (z > 0) x = Math.min(x, (mix(r0, r1, t) * (1 - q.split) * (1 + 0.12 * Math.sin(t * 13 + s2))) / Math.max(0.05, z)) } if (q.tip === 'point') x *= 1 - 0.85 * smooth(t, 1 - (r0 * 3) / L, 1); return x }
  const cutting = q.split ? Math.acos(1 - q.split) / TAU : 0
  const col = (t: number, w: number): P3 => { const cw = Math.cos(w * TAU), sw = Math.sin(w * TAU); let c = tint(base, 0.86 + 0.28 * noise(cw * 1.2 + s1 + 3, t * L * 5 + sw)); if (q.worn) c = blend(c, [1.7, 1.35, 1.0], smooth(t, q.worn[0], q.worn[0] + 0.05) * (1 - smooth(t, q.worn[1], q.worn[1] + 0.04)) * 0.8); return c }
  const skin = q.skin ?? 'bark', wrap = Math.max(1, Math.round(r0 * TAU * 2.6)) * (r0 > 0.05 ? 1 : 0.5), t0 = q.split ? 0.5 + cutting : 0, F = o.of(skin).tube(pts, R, sides, col, { steps, wrap, long: skin === 'wood' ? 1 : 1.9, shift: sh, from: t0, to: q.split ? 1.5 - cutting : 1 })
  if (q.split) o.of('wood').tube(pts, R, 4, (t, w) => tint(blend(col(t, w), [2.1, 1.62, 1.1], 0.8), 0.9), { steps, wrap: 1, long: 1, shift: sh, from: 0.5 - cutting, to: 0.5 + cutting })
  if (q.tip !== 'point') for (const [f, t, e] of [[F[0]!, 0, -1], [F.at(-1)!, 1, 1]] as const) {  const e0 = q.end ?? [1.15, 1.1, 1], k0 = rr(0.8, 1.08), turn = rnd(); o.of('end').sheet(sides, 2, (u, v) => { const w = e > 0 ? u : 1 - u, k = R(t, w % 1) * (1 - v), h = w * TAU; return { p: f[0].clone().addScaledVector(f[1], Math.cos(h) * k).addScaledVector(f[2], Math.sin(h) * k).addScaledVector(way, e * 0.06 * r0 * v), uv: [0.5 + 0.49 * (1 - v) * Math.cos(h + turn * 6), 0.5 + 0.49 * (1 - v) * Math.sin(h + turn * 6)], c: tint(e0, k0) } }, true) }
  for (let i = 0; i < (q.stubs ?? 0); i++) { const t = rr(0.15, 0.85), j = Math.round(t * steps), f = F[j]!, w = rnd() * TAU, d = f[1].clone().multiplyScalar(Math.cos(w)).addScaledVector(f[2], Math.sin(w)), r = mix(r0, r1, t); timber(o, f[0].clone().addScaledVector(d, r * 0.5), f[0].clone().addScaledVector(d, r * rr(1.25, 1.7)).addScaledVector(way, r * 0.7), r * 0.36, r * 0.26, { skin, c: base, sides: 6, steps: 2, bend: 0 }) }
  return F
}
/** Vine that is wound round the place where two poles cross. a, b: their directions. */
export function lash(o: Wood, m: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, q: { turns?: number; thick?: number; apart?: THREE.Vector3; tail?: boolean } = {}) {
  if (o.fine) return // from far away a string is less than a dot
  const { rr, rnd } = o.r, A = a.clone().normalize(), B = b.clone().normalize(), N = q.apart?.clone().normalize() ?? A.clone().cross(B).normalize(), t = q.thick ?? 0.0055, turns = q.turns ?? 3, c = tint(o.tie, rr(0.85, 1.12)), seg = 10, sides = 4
  for (const e of [-1, 1]) {
    const d = A.clone().addScaledVector(B, e).normalize(), s = N.clone().cross(d).normalize(), high = (ra + rb) + t * 0.7, wide = Math.max(ra, rb) * 0.88 + t
    const pts = Array.from({ length: seg * turns + 1 }, (_, i) => { const w = (i / seg) * TAU, k = (i / (seg * turns) - 0.5) * turns * t * 2.05, X = Math.cos(w), Y = Math.sin(w), p = 2.25, l = (Math.abs(X) ** p + Math.abs(Y) ** p) ** (-1 / p); return m.clone().addScaledVector(d, X * l * wide).addScaledVector(N, Y * l * high * (1 + (e > 0 ? 0.05 : 0))).addScaledVector(s, k + rr(-0.12, 0.12) * t) })
    o.of('rope').tube(pts, t, sides, (v) => tint(c, 0.8 + 0.35 * noise(v * 9, e + 3)), { steps: pts.length - 1, wrap: 1, long: 14 })
  }
  { const R = Math.max(ra, rb) * 1.12 + t, u = A.clone().addScaledVector(N, -A.dot(N)).normalize(), w = N.clone().cross(u), k = 2, s = 9; o.of('rope').tube(Array.from({ length: s * k + 1 }, (_, i) => { const h = (i / s) * TAU; return m.clone().addScaledVector(N, (i / (s * k) - 0.5) * t * 2.6).addScaledVector(u, Math.cos(h) * R).addScaledVector(w, Math.sin(h) * R) }), t * 0.95, sides, tint(c, 0.92), { steps: s * k, wrap: 1, long: 14 }) }
  if (q.tail !== false) { const out = B.clone().multiplyScalar(rnd() < 0.5 ? -1 : 1), s = m.clone().addScaledVector(N, (ra + rb) * 0.9); o.of('rope').tube([s, s.clone().addScaledVector(out, 0.03).addScaledVector(N, 0.014), s.clone().addScaledVector(out, 0.05).add(V(rr(-0.01, 0.01), -0.035, 0)), s.clone().addScaledVector(out, 0.052).add(V(rr(-0.02, 0.02), -0.075, 0))], (v) => t * (1 - 0.5 * v), 4, c, { long: 14 }) }
}
