/** The plants of the field: carrots, cabbage, onions, potatoes, beans and grain, from two small leaves to ripe. Each is made once in a few forms, and field.ts puts copies of it into one mesh. They all have one picture, assets/garden/field_d.webp, see tools/build_field.ts. */
import * as THREE from 'three'
import type { FieldCrop, Stage } from '../shared/farm.ts'
import { numbers } from '../shared/land.ts'
import { image, material } from './air.ts'
import { blend, Body, clamp, mix, noise, smooth, TAU, tint, UP, V, type P3 } from './timber.ts'
import { GUST } from './twigs.ts'

/** Where each leaf is in the picture: x, y, how wide and how high, of 1024 by 1408. Its foot is in the middle of its lower side. */
const LEAF = { cabbage: [4, 4, 504, 504], frond: [512, 0, 512, 512], potato: [0, 512, 512, 512], ear: [512, 512, 256, 512], bean: [772, 516, 248, 248], blade: [774, 774, 116, 244], weed: [896, 768, 128, 256], tuft0: [4, 1030, 248, 378], tuft1: [260, 1030, 248, 378], tuft2: [516, 1030, 248, 378], tuft3: [772, 1030, 248, 378] } as const
type Leaf = keyof typeof LEAF
/** The picture is pale, so the colour of a leaf is stronger than what one sees. */
export const rgb = (hex: number): P3 => { const c = new THREE.Color(hex); return [c.r * 1.75, c.g * 1.72, c.b * 1.6] }
let skin_: THREE.Material | undefined
/** aTile: how much the wind moves the corner. From 10 on: a thin leaf that has the light of the whole plant. From 20 on: a picture of many stalks, and little snow stays on it. */
export function cropSkin(): THREE.Material {
  return (skin_ ??= material({ vertexColors: true, map: image('field_d'), normalMap: image('field_n', false), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.42 }, {
    through: 0.22, snow: '(vSoft>1.5?.16:.8)',
    vhead: `attribute float aTile;varying float vSoft;${GUST}`,
    vbody: '{vSoft=step(9.5,aTile)+step(19.5,aTile);vec3 wp=(modelMatrix*vec4(position,1.)).xyz;float k=mod(aTile,10.);transformed.xz+=k*(.05+.3*uYear.z*gustAt(wp.xz))*vec2(sin(uTime*1.5+wp.x*2.3+wp.z)+.8*uYear.z,cos(uTime*1.2+wp.z*2.1));}',
    head: 'varying float vSoft;',
    body: '{vec2 lx=dFdx(vMapUv)*vec2(1024.,1408.),ly=dFdy(vMapUv)*vec2(1024.,1408.);diffuseColor.a*=1.+(vSoft>1.5?-.03:.13)*max(0.,.5*log2(max(dot(lx,lx),dot(ly,ly))));}', // from far away a thin leaf does not go away. Many stalks behind each other must not close to a wall
    normal: 'if(vSoft>.5)normal=normalize(vNormal);',
  }))
}

type Line = (v: number) => number
/** What a plant is made of. */
export class Plant extends Body {
  r: ReturnType<typeof numbers>
  constructor(seed: number) { super(); this.r = numbers(seed) }
  #onto(pic: Leaf, from: number) { const [x, y, w, h] = LEAF[pic]; for (let i = from; i < this.u.length; i += 2) { this.u[i] = (x + clamp(this.u[i]!, 0, 1) * w) / 1024; this.u[i + 1] = (y + (1 - clamp(this.u[i + 1]!, 0, 1)) * h) / 1408 } }
  /** A leaf from its foot. lift(v): the angle of its middle line over the ground. out(v): half its width, as a part of its length. bite: it ends there, and its edge is torn. */
  leaf(pic: Leaf, L: number, turn: number, at: THREE.Vector3, q: { lift: Line; out: Line; c: (v: number, d: number) => P3; cup?: number; ruffle?: number; seed?: number; nu?: number; nv?: number; twist?: number; wrap?: number; bite?: number; even?: boolean }) {
    const nu = q.nu ?? 4, nv = q.nv ?? 5, N = 24, line = [V()], ups: THREE.Vector3[] = [], s = q.seed ?? 0, from = this.u.length, end = q.bite ?? 1
    for (let i = 0; i <= N; i++) { const e = q.lift(i / N); line.push(line.at(-1)!.clone().add(V(0, Math.sin(e) * L / N, Math.cos(e) * L / N))); ups.push(V(0, Math.cos(e), -Math.sin(e))) }
    this.sheet(nu, nv, (u, v0) => {
      let v = q.even ? v0 : 1 - (1 - v0) ** 1.35
      if (q.bite) v *= end * (v0 === 1 ? 0.72 + 0.5 * noise(u * 5 + s, s) : 1)
      const f = v * N, i = Math.min(N - 1, Math.floor(f)), d = 1 - u * 2, w = q.out(v) * L, tw = (q.twist ?? 0) * v, ru = (q.ruffle ?? 0) * L * d * d * Math.sin(v * 17 + s + (d > 0 ? 2 : 0)) * smooth(v, 0.1, 0.4), n = ups[i]!, p = line[i]!.clone().lerp(line[i + 1]!, f - i)
      if (q.wrap) { const a = (d * w) / q.wrap; p.x += q.wrap * Math.sin(a); p.addScaledVector(n, q.wrap * (1 - Math.cos(a)) + ru) } else p.add(V(d * w * Math.cos(tw), 0, 0)).addScaledVector(n, (q.cup ?? 0) * w * d * d + ru + d * w * Math.sin(tw))
      return { p: p.applyAxisAngle(UP, turn).add(at), uv: [u, v], c: q.c(v, Math.abs(d)) }
    })
    this.#onto(pic, from)
  }
  /** A stem, or a round thing. */
  stem(pts: THREE.Vector3[], r: number | ((t: number, a: number) => number), most: number, c: P3 | ((t: number, a: number) => P3), steps: number) { const sides = Math.max(3, most); const from = this.u.length; let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i]!.distanceTo(pts[i - 1]!); this.tube(pts, r, sides, c, { wrap: 1, long: 0.9 / L, steps }); this.#onto('blade', from) }
  ball(r: P3, m: THREE.Vector3, c: (y: number, a: number) => P3, nu: number, nv: number, k: (y: number) => number = () => 1) { const from = this.u.length; this.sheet(nu, nv, (u, v) => { const e = (v - 0.5) * Math.PI, a = -u * TAU, y = Math.sin(e), w = Math.cos(e) * k(y); return { p: V(Math.cos(a) * w * r[0], y * r[1], Math.sin(a) * w * r[2]).add(m), uv: [u, 0.1 + v * 0.8], c: c(y, u) } }, true); this.#onto('blade', from) }
  /** A picture of many stalks that stands on the ground, wide metres wide and high metres high. from, to: which part of the picture. */
  card(pic: Leaf, wide: number, high: number, from: number, to: number, bow: number, c: (v: number) => P3, nu: number, nv: number) { const at = this.u.length; this.tile = 1; this.sheet(nu, nv, (u, v) => ({ p: V((u - 0.5) * wide, v * high * (1 - 0.06 * v), bow * Math.sin(u * 7 + bow * 60) + bow * 1.6 * v * v), uv: [mix(from, to, u), v], c: c(v) })); this.tile = 0; this.#onto(pic, at) }
  /** The wind moves what is high. Thin leaves have the light of a round bush, and it is dark at its foot. */
  done(wind: number, wide = 0.2, high = 0.3): this {
    for (let i = 0; i < this.t.length; i++) {
      const [x, y, z] = [this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!]
      if (this.t[i]) { const n = V(x / wide, 0.55 + 0.6 * clamp(y / high, 0, 1), z / wide).normalize(), k = 0.42 + 0.7 * smooth(y / high + 0.5 * Math.hypot(x, z) / wide, 0.1, 1.1); this.n.splice(i * 3, 3, n.x, n.y, n.z); for (let j = 0; j < 3; j++) this.c[i * 3 + j]! *= k }
      this.t[i] = (this.t[i] ? 10 : 0) + clamp(wind * Math.max(0, y) ** 1.5, 0, 0.9)
    }
    return this
  }
}
/** level: 0 is near, 1 is a few steps away, 2 is far. dry: the leaves hang. */
export type Form = { crop: FieldCrop; stage: Stage; level: 0 | 1 | 2; seed: number; dry: 0 | 1 | 2; eaten?: boolean; pale?: boolean; cut?: boolean }
const by = <T,>(f: Form, ...l: [T, T, T]) => l[f.level], hangs = (f: Form) => f.dry * 0.5
/** What a dry leaf looks like. */
const dried = (f: Form, c: P3): P3 => (f.dry ? blend(c, tint(rgb(0xa99a58), 0.92), 0.42 * f.dry) : c)
const heart = (v: number) => Math.sin(Math.PI * clamp(v * 0.93 + 0.05, 0, 1) ** 0.62)

function sprout(o: Plant, f: Form) {
  const { rr } = o.r, a = rr(0, 6), thin = f.crop === 'grain' || f.crop === 'onions', h = f.crop === 'beans' ? 0.045 : 0.026, green = dried(f, rgb({ carrots: 0x7fae4a, cabbage: 0x86a868, onions: 0x6fa050, potatoes: 0x5f8c42, beans: 0x7bb04a, grain: 0x8fb450 }[f.crop])), fall = hangs(f)
  if (thin) { for (let i = 0; i < 2; i++) o.leaf('blade', rr(0.075, 0.12), a + i * 2.9, V(), { lift: v => mix(1.45, 0.75 - 1.6 * fall, v), out: v => 0.05 * (1 - v) ** 0.5, c: v => tint(green, 0.7 + 0.4 * v), nu: 1, nv: 3, cup: 0.3 }); return }
  if (f.level < 2) o.stem([V(0, -0.01, 0), V(0.002, h, 0)], 0.0028, 3, tint(green, 0.95), 1)
  for (let i = 0; i < 2; i++) o.leaf('bean', f.crop === 'beans' ? 0.075 : 0.052, a + i * Math.PI, V(0, h, 0), { lift: v => mix(0.75, 0.05 - 1.3 * fall, v), out: v => (f.crop === 'carrots' ? 0.16 : 0.42) * heart(v), c: v => tint(green, 0.8 + 0.25 * v), nu: 2, nv: by(f, 3, 2, 1), cup: 0.4 })
  if (f.level === 0) for (let i = 0; i < 2; i++) o.leaf('bean', 0.03, a + 1.57 + i * Math.PI, V(0, h + 0.004, 0), { lift: () => 1.05 - fall, out: v => 0.3 * heart(v), c: () => tint(green, 1.05), nu: 2, nv: 2, cup: 0.5 })
}
function cabbage(o: Plant, f: Form) {
  const { rr } = o.r, s = f.seed, out = dried(f, rgb(0x6f9450)), blue = dried(f, rgb(0x5d8763)), inner = rgb(0xb9d08a), round = (v: number) => Math.min(1, v / 0.1 + 0.25) * (v < 0.55 ? 0.55 + 0.45 * Math.sin((v / 0.55) * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - ((v - 0.55) / 0.45) ** 2.4)))
  const fall = hangs(f), ripe = f.stage === 4, R = ripe ? 0.112 : f.stage === 3 ? 0.092 : 0.06, head = ripe ? 1 : f.stage === 3 ? 0.62 : 0
  if (head) { inner[0] *= 0.82; inner[1] *= 0.84; inner[2] *= 0.8
    const H = R * head * (f.eaten ? 0.72 : 1)
    o.ball([H * 0.93, H * 0.88, H * 0.93], V(0, R * 0.2 + H * 0.86, 0), y => tint(blend(blend(inner, out, 0.45), [1.1, 1.3, 0.62], 0.3 + 0.3 * y), 0.62 + 0.34 * y), by(f, 14, 9, 6), by(f, 7, 5, 4))
    const n = f.eaten ? by(f, 3, 2, 0) : by(f, 8, 4, 0); for (let i = 0; i < n; i++) { const k = i / (n - 1), r = H * (0.94 + 0.16 * k), L = r * rr(2.75, 3.05), c = blend(inner, out, 0.2 + 0.5 * k); o.leaf('cabbage', L, i * 2.4 + rr(-0.2, 0.2), V(0, R * 0.12, 0), { wrap: r * 1.02, lift: v => Math.PI * (1.14 - 0.16 * k) * v, out: v => 0.45 * round(v), c: (v, d) => tint(c, (0.5 + 0.55 * smooth(v, 0.05, 0.5)) * (0.92 + 0.16 * d)), ruffle: 0.012, seed: i * 3, nu: by(f, 6, 4, 2), nv: by(f, 8, 5, 3), ...(f.eaten && { bite: rr(0.3, 0.5) }) }) }
  }
  const m = f.cut ? by(f, 5, 4, 0) : f.stage === 2 ? by(f, 7, 6, 4) : by(f, 11, 8, 6) // cut: it lies in a heap, and most of its loose leaves are gone
  for (let i = 0; i < m; i++) { // the loose leaves round it
    const k = i / (m - 1), L = R * rr(0.92, 1.1) * (f.cut ? mix(1.5, 1.8, k) : mix(1.5, 2.3, k ** 0.7)), old = ripe && i > m - 3 && s % 2 ? 0.5 : 0, c = blend(blend(out, blue, rr(0, 0.8)), rgb(0xa8a045), old), up = f.stage === 2 ? 0.35 * (1 - k) : 0
    o.leaf('cabbage', L, i * 2.4 + 1 + rr(-0.25, 0.25), V(0, 0.006, 0), { lift: v => mix(0.75 - 0.5 * k + up + 0.25 * fall, mix(1.6, f.cut ? 1.1 : -0.4, k ** 0.6) - 1.7 * fall * (0.4 + 0.6 * k), v), out: v => 0.5 * round(v) * (1 + 0.05 * Math.sin(v * 23 + i)) * (1 - 0.3 * fall), c: (v, d) => tint(c, (0.42 + 0.68 * smooth(v, 0.02, 0.6)) * (0.95 + 0.14 * d)), cup: 0.32 - 0.12 * k + 0.5 * fall, ruffle: 0.05 + 0.02 * k, seed: i * 5 + s, nu: by(f, 6, 4, 2), nv: by(f, 9, 4, 2), ...(f.eaten && { bite: rr(0.22, 0.55) }) })
  }
}
const frond = (o: Plant, L: number, a: number, at: THREE.Vector3, e0: number, e1: number, c: P3, f: Form, bite = 1, wide = 0.5, nv = by(f, 4, 3, 2)) => { o.tile = 1; o.leaf(f.crop === 'potatoes' ? 'potato' : 'frond', L, a, at, { lift: v => mix(e0, e1, v ** 1.2), out: () => wide, c: v => tint(c, 0.78 + 0.34 * v), cup: 0.3, nu: 2, nv, even: true, ...(bite < 1 && { bite }) }); o.tile = 0 }
function carrots(o: Plant, f: Form) {
  const { rr } = o.r, green = [0x557f33, 0x67923f, 0x48702d, 0x7a9f4c].map(h => dried(f, rgb(h))), ripe = f.stage === 4, n = f.stage === 2 ? by(f, 5, 4, 3) : by(f, 9, 6, 4), size = f.stage === 2 ? 0.6 : 1, fall = hangs(f)
  if (ripe && f.level < 2) o.ball([0.021, 0.02, 0.021], V(0, 0.006, 0), y => blend(rgb(0xd9731f), rgb(0x7d8a3a), smooth(y, 0.55, 0.95)), by(f, 9, 6, 0), by(f, 5, 3, 0))
  if (f.eaten) { for (let i = 0; i < by(f, 8, 5, 3); i++) { const a = i * 2.4, e = rr(1, 1.45), l = rr(0.03, 0.09) * (0.5 + 0.5 * size), d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); o.stem([V(0, 0.008, 0), d.multiplyScalar(l)], 0.0026 * by(f, 1, 1.4, 2.4), 3, tint(green[1]!, 1.1), 1) } }
  for (let i = 0; i < (f.eaten ? Math.min(n, 2) : n); i++) { const a = i * 2.4 + rr(-0.3, 0.3), k = i / n, L = (f.eaten ? 0.5 : 1) * rr(0.24, 0.33) * size * (f.level === 2 ? 1.25 : 1), e0 = mix(1.48, 0.62, k) - 0.35 * fall; frond(o, L, a, V(Math.sin(a) * 0.004, 0.012, Math.cos(a) * 0.004), e0, e0 - rr(0.5, 1.5) - 2 * fall, tint(green[i % 4]!, rr(0.85, 1.15)), f, 1, 0.42 * (1 - 0.35 * fall)) }
  o.done(1.7, 0.17, 0.2)
}
function onions(o: Plant, f: Form) {
  const { rr } = o.r, ripe = f.stage === 4, R = ripe ? rr(0.031, 0.039) : f.stage === 3 ? 0.017 : 0.007, size = f.stage === 2 ? 0.55 : 1, n = f.stage === 2 ? by(f, 4, 3, 3) : by(f, 7, 5, 4), fall = hangs(f), high = ripe ? R * 1.15 : R * 1.4
  if (ripe) o.ball([R, R * 0.95, R], V(0, R * 0.5, 0), (y, a) => tint(blend(rgb(0xa9642a), rgb(0xd49a4c), noise(a * 14, y * 1.3 + f.seed * 5)), 0.62 + 0.38 * smooth(y, -0.6, 0.3)), by(f, 10, 6, 5), by(f, 5, 4, 3), y => 1 + 0.22 * smooth(y, 0.75, 1))
  else o.stem([V(0, -0.01, 0), V(0, high * 1.6, 0)], R * 0.8, by(f, 6, 4, 3), rgb(0xd5dcb0), 1)
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rr(-0.3, 0.3), L = rr(0.24, 0.36) * size, e0 = rr(1.15, 1.5) - 0.3 * fall, falls = ripe ? i % 3 === 1 || fall > 0.6 : fall > 0, c = dried(f, blend(rgb(0x5f8f4a), rgb(0x7da35a), rr(0, 1))), pts = [V(0, high, 0)], end = f.eaten ? rr(0.2, 0.45) : 1, m = 6
    for (let j = 0; j < m; j++) { const t = j / m, e = falls && t > 0.4 ? e0 - 1.5 - 0.7 * fall : e0 - 0.55 * t; pts.push(pts.at(-1)!.clone().add(V(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).multiplyScalar(L * end / m))) }
    o.stem(pts, t => (f.level === 2 ? 0.0085 : 0.0062) * (0.5 + 0.5 * size) * (f.eaten ? 0.9 : Math.sin(Math.PI * clamp(0.32 + 0.68 * t, 0, 0.985))), by(f, 4, 3, 2), t => blend(tint(c, 0.6 + 0.42 * smooth(t, 0, 0.5)), rgb(0xb8a05a), smooth(t, ripe ? 0.62 : 0.86, 1) * (f.eaten ? 0 : 1)), by(f, 6, 4, 2))
  }
  o.done(1.1)
}
function potatoes(o: Plant, f: Form) {
  const { rr, rnd } = o.r, ripe = f.stage === 4, n = f.stage === 2 ? by(f, 8, 6, 4) : by(f, 18, 12, 6), H = f.stage === 2 ? 0.07 : 0.2, fall = Math.min(1, hangs(f) + (ripe ? 0.3 : 0)), green = [0x3f682d, 0x4d7736, 0x385f28].map(h => { const c = dried(f, rgb(h)); return ripe ? blend(c, rgb(0xa89a48), 0.28 + 0.12 * (f.seed % 3)) : c })
  const stems = f.level === 2 ? 0 : f.stage === 2 ? 2 : 4; for (let i = 0; i < stems; i++) { const a = i * 1.7 + 0.4; o.stem([V(0, -0.01, 0), V(Math.cos(a) * 0.03, H * 0.6, Math.sin(a) * 0.03), V(Math.cos(a) * 0.07, H * (1 - 0.4 * fall), Math.sin(a) * 0.07)], 0.0045, 3, tint(green[0]!, 0.9), 2) }
  for (let i = 0; i < n; i++) { if (f.eaten && i % 3) continue; const k = i / n, a = i * 2.4 + rr(-0.3, 0.3), L = rr(0.15, 0.21) * (f.stage === 2 ? 0.75 : 1) * by(f, 1, 1.15, 1.5), e0 = mix(1.25, 0.3, k) - 0.3 * fall, h = H * mix(0.95, 0.25, k) * (1 - 0.4 * fall); frond(o, L, a, V(Math.sin(a) * 0.05 * k, h, Math.cos(a) * 0.05 * k), e0, e0 - rr(0.8, 1.3) - 1.2 * fall, tint(green[i % 3]!, rr(0.85, 1.18)), f, f.eaten ? rr(0.45, 0.7) : 1, 0.5, by(f, 3, 2, 2)) }
  if (f.stage === 3 && !f.eaten && f.level < 2) for (let i = 0; i < by(f, 7, 3, 0); i++) { const a = rnd() * TAU, q = rr(0.02, 0.09), m = V(Math.cos(a) * q, H + rr(0.09, 0.15), Math.sin(a) * q); if (!f.level) o.stem([V(m.x * 0.6, H, m.z * 0.6), m], 0.0016, 3, tint(green[1]!, 1.1), 1); for (let j = 0; j < by(f, 5, 3, 0); j++) o.leaf('bean', 0.016, j * TAU / by(f, 5, 3, 1) + a, m, { lift: () => 0.35, out: v => 0.42 * heart(v), c: v => v < 0.1 ? rgb(0xf0c040) : rgb(0xeee6f4), nu: 1, nv: 2 }) }
  if (ripe && f.level < 2) for (let i = 0; i < 3; i++) { const a = rnd() * TAU, q = rr(0.07, 0.12), R = rr(0.018, 0.028); o.ball([R * 1.25, R * 0.85, R], V(Math.cos(a) * q, R * 0.1 - 0.02 * q, Math.sin(a) * q), y => tint(rgb(0xb98f58), 0.6 + 0.35 * smooth(y, -0.3, 0.6)), by(f, 8, 5, 0), by(f, 5, 3, 0)) }
  o.done(1.2, 0.2, f.stage === 2 ? 0.16 : 0.32)
}
/** Beans on their pole, which is HIGH and stands at 0. The pole is in field.ts. */
export const HIGH = 1.12
function beans(o: Plant, f: Form) {
  const { rr, rnd } = o.r, up = [0, 0, 0.42, 0.97, 0.97][f.stage]!, fall = Math.min(1, hangs(f) + (f.pale ? 0.8 : 0)), base = f.pale ? [0xb9a468, 0xa89055, 0xc9b67c, 0x9a8450] : [0x467d2f, 0x538a36, 0x3c6f2b, 0x6d9a44], green = base.map(h => dried(f, rgb(h))), n = [0, 0, by(f, 18, 10, 6), by(f, 45, 28, 16), by(f, 45, 28, 16)][f.stage]!, H = HIGH * up
  if (f.level < 2) for (const p0 of f.level ? [0] : [0, 2.6]) { const turns = 4.5 * up, m = Math.ceil(turns * by(f, 6, 4, 0)); o.stem(Array.from({ length: m + 1 }, (_, i) => { const k = i / m, h = k * turns * TAU + p0; return V(Math.cos(h) * 0.021, k * H * (p0 ? 0.88 : 1), Math.sin(h) * 0.021) }), k => 0.0042 * (1 - 0.5 * k), 3, k => blend(dried(f, rgb(0x7c7a42)), green[1]!, k), m) }
  for (let i = 0; i < n; i++) {
    const k = (i + rnd()) / n; if (f.eaten && k < 0.75 && rnd() < 0.85) continue // what stands on the ground eats as high as it can
    const a = i * 2.4 + rr(-0.5, 0.5), out = V(Math.sin(a), 0, Math.cos(a)), y = 0.03 + k * H, q = 0.02 + rr(0.02, 0.07) * (1.1 - 0.4 * k), L = rr(0.09, 0.132) * (1.12 - 0.35 * k) * by(f, 1, 1.4, 2.1), m = out.clone().multiplyScalar(q).setY(y), c = tint(green[Math.floor(rnd() * 4)]!, rr(0.8, 1.15) * mix(0.8, 1.05, k)), down = rr(-0.15, 0.35) - 0.9 * fall
    if (!f.level) o.stem([V(out.x * 0.02, y - 0.02, out.z * 0.02), m], 0.0017, 3, tint(c, 1.1), 1)
    for (const [e, w] of (f.level === 2 ? [[0, 1]] : [[0, 1], [1.25, 0.86], [-1.25, 0.86]]) as [number, number][]) o.leaf('bean', L * w, a + e, m, { lift: v => down - (0.9 + 0.5 * fall) * v, out: v => 0.42 * (1 - 0.4 * fall) * heart(v), c: v => tint(c, 0.75 + 0.35 * v), cup: 0.32 + 0.4 * fall, nu: 2, nv: by(f, 3, 2, 2) })
    if (f.level < 2 && k > 0.2 && i % by(f, 4, 6, 9) === 0) { const s = m.clone().add(V(out.x * 0.05, 0.01, out.z * 0.05))
      if (f.stage === 3) for (let j = 0; j < by(f, 5, 2, 0); j++) { const p = s.clone().add(V(rr(-0.012, 0.012), j * 0.014, rr(-0.012, 0.012))), hue = rnd() < 0.75 ? tint(rgb(0xd8402c), rr(0.8, 1.15)) : rgb(0xf0d9c0); for (const e of [0, 2, 4]) o.leaf('bean', by(f, 0.018, 0.028, 0), e + j, p, { lift: () => 0.5, out: v => 0.5 * heart(v), c: () => hue, nu: 1, nv: 2 }) }
      if (f.stage === 4) for (let j = 0; j < 2; j++) { const l = rr(0.1, 0.15), p = s.clone().add(V(rr(-0.018, 0.018), 0, rr(-0.018, 0.018))), g = f.pale ? rgb(0xc4a868) : rgb(0x86b44c); o.stem([p, p.clone().add(V(0.012, -l * 0.6, 0.008)), p.clone().add(V(0.028, -l, 0.004))], v => 0.0072 * Math.sin(Math.PI * clamp(0.14 + 0.84 * v, 0, 0.99)) ** 0.6 * (1 + 0.14 * Math.sin(v * 34)), by(f, 4, 3, 0), tint(g, rr(0.8, 1.1)), by(f, 4, 2, 0)) }
    }
  }
  o.done(0.16)
}
function grain(o: Plant, f: Form) { for (let i = 0; i < by(f, 1, 1, 4); i++) { const from = o.p.length, a = i * 2.4 + f.seed, q = i ? 0.045 : 0; stalk(o, f, i); for (let j = from; j < o.p.length; j += 3) { o.p[j]! += Math.cos(a) * q; o.p[j + 2]! += Math.sin(a) * q } } o.done(0.75) } // from far away one plant is four
function stalk(o: Plant, f: Form, more: number) {
  const { rr, rnd } = o.r, s = f.seed + more, full = f.stage >= 3, gold = f.stage === 4, H = (full ? rr(0.74, 0.88) : 0.34) * (f.eaten ? rr(0.2, 0.4) : 1), lean = rr(0.03, 0.12) * (full ? 1 : 0.6), fall = hangs(f), wide = by(f, 1, 1.2, 1.7), green = dried(f, gold ? rgb(0x9aa04a) : rgb(0x7a9c44)), ripe = f.pale ? rgb(0xd9c48c) : gold ? rgb(0xd6ae58) : rgb(0xa3ae58), at = (t: number) => V(0.012 * Math.sin(t * 5 + s), H * (t - 0.05 * t ** 4), lean * t ** 2.6)
  if (f.level < 2) o.stem([at(0), at(0.45), at(0.8), at(1)], t => 0.0031 * wide * (1.1 - 0.4 * t), by(f, 3, 2, 2), t => blend(tint(green, 0.4 + 0.65 * t), ripe, gold ? 0.85 * smooth(t, 0.3, 0.95) : 0), by(f, 4, 3, 2)); else o.leaf('blade', H, 0, V(), { lift: () => 1.45, out: () => 0.0065, c: t => blend(tint(green, 0.35 + 0.65 * t), ripe, gold ? smooth(t, 0.2, 0.85) : 0), nu: 1, nv: 2 })
  const m = f.stage === 2 ? by(f, 5, 3, 1) : by(f, 4, 2, more % 2)
  for (let i = 0; i < m; i++) { const t = (full ? 0.18 : 0.05) + 0.2 * i + rr(-0.04, 0.04), dead = gold && i === 0, a = rnd() * TAU, c = blend(green, rgb(0x7f9440), rnd() * 0.5); if (t < 0.95) o.leaf('blade', rr(0.2, 0.31) * (full ? 1 : 0.8), a, at(t), { lift: v => mix(1.3 - 0.5 * fall, (dead ? -1.4 : -0.7) - 0.8 * fall, v ** 1.2), out: v => 0.026 * wide * (1 - v) ** 0.55, c: v => dead ? tint(rgb(0xb8995a), 0.8) : blend(tint(c, 0.7 + 0.35 * t), ripe, gold ? 0.25 + 0.55 * v : 0), nu: 1, nv: by(f, 4, 3, 2), twist: rr(-1.6, 1.6) }) }
  if (full && !f.eaten) { const nod = gold ? rr(1.5, 2.7) : rr(0.1, 0.5), L = rr(0.135, 0.175) * by(f, 1, 1.08, 1.12), top = at(1).add(V(0, -0.012, -0.004)); for (const w of f.level === 0 ? [0, 1] : [0]) { const from = o.p.length; o.tile = 1; o.leaf('ear', L, 0, V(), { lift: v => 1.25 - nod * v, out: () => 0.25, c: v => tint(ripe, 0.86 + 0.24 * v), nu: 1, nv: by(f, 5, 4, 2), even: true, twist: 0 }); o.tile = 0; if (w) for (let i = from; i < o.p.length; i += 3) { // the second one stands across the first
        const x = o.p[i]!; const j = from + Math.floor((i - from) / 6) * 6, my = (o.p[j + 1]! + o.p[j + 4]!) / 2, mz = (o.p[j + 2]! + o.p[j + 5]!) / 2, e = 1.25 - nod * (Math.floor((i - from) / 6) / 5); o.p[i] = 0; o.p[i + 1] = my + x * Math.cos(e); o.p[i + 2] = mz - x * Math.sin(e); o.n[i] = 1; o.n[i + 1] = 0.3; o.n[i + 2] = 0 }
      for (let i = from; i < o.p.length; i += 3) { o.p[i]! += top.x; o.p[i + 1]! += top.y; o.p[i + 2]! += top.z } } }
}
const TUFTS = ['tuft0', 'tuft1', 'tuft2', 'tuft3'] as const
/** Half a row of grain from full height on, WIDE long: tufts of many stalks, dense in the middle. Those at the side are lower and lean out. end: here the row ends, at +x, and it gets thin and low there. */
export const WIDE = 0.88
export function crowd(f: Pick<Form, 'stage' | 'level' | 'seed' | 'dry' | 'pale'> & { end: boolean }): Plant {
  const key = `crowd ${f.stage} ${f.level} ${f.seed} ${f.dry} ${f.pale ?? ''} ${f.end}`, had = forms.get(key); if (had) return had
  const o = new Plant(f.seed * 19 + 7), { rr, rnd } = o.r, g = { ...f, crop: 'grain' } as Form, gold = f.stage === 4, green = dried(g, rgb(gold ? 0x6f8f38 : 0x6f9340)), ripe = f.pale ? rgb(0xdccb98) : gold ? rgb(0xdcb45c) : rgb(0xa9b862), n = by(g, 27, 18, 10)
  for (let i = 0; i < n; i++) {
    const side = [0, -1, 1, 0, 1, -1][i % 6]!, x = ((i + 0.5 + rr(-0.6, 0.6)) / n - 0.5) * WIDE, last = f.end ? smooth(x / WIDE, 0.2, 0.5) : 0, z = side * rr(0.05, 0.125) * (1 - 0.4 * last), out = V(last * rr(0.1, 0.4), 0, side * rr(0.06, 0.32)), k = rr(0.74, 1.14) * (side ? 1 : 0.92), high = rr(0.78, 1.14) * (side ? 0.86 : 1) * (1 - 0.3 * last * rnd()) * (1 - 0.12 * hangs(g))
    const turn = rr(-0.6, 0.6) + (i % 4 === 3 ? 1.57 : 0), c = Math.cos(turn), s = Math.sin(turn), from = o.p.length
    o.card(TUFTS[(i + f.seed) % 4]!, rr(0.4, 0.5) * by(g, 1, 1.05, 1.15), high, i % 2, 1 - i % 2, rr(-0.03, 0.03), v => tint(blend(tint(green, 0.5 + 0.6 * v), ripe, gold ? smooth(v, 0.12, 0.92) : smooth(v, 0.62, 0.85)), k), by(g, 2, 1, 1), by(g, 3, 2, 1))
    for (let j = from; j < o.p.length; j += 3) { const u = o.p[j]!, w = o.p[j + 2]!, t = (o.p[j + 1]! / high) ** 1.4 * high; o.p[j] = x + u * c + w * s + out.x * t; o.p[j + 2] = z - u * s + w * c + out.z * t }
  }
  o.done(0.75, 1.1, 0.75); o.t = o.t.map(t => t + 10); forms.set(key, o); return o
}
/** What grows between the rows by itself. */
export function weed(seed: number, level: 0 | 1 | 2): Plant {
  const key = `weed ${seed} ${level}`, had = forms.get(key); if (had) return had
  const o = new Plant(seed * 13 + 3), { rr } = o.r, f = { level } as Form, tall = seed % 3 === 2, green = [0x5c8a3a, 0x7a9a48, 0x4f7f42][seed % 3]!, n = tall ? by(f, 6, 4, 2) : by(f, 7, 5, 3); o.tile = 1
  for (let i = 0; i < n; i++) { const a = i * 2.4 + rr(-0.3, 0.3), c = tint(rgb(green), rr(0.85, 1.15)), L = tall ? rr(0.12, 0.2) : rr(0.07, 0.12); if (tall) o.leaf('blade', L, a, V(), { lift: v => mix(1.5, 0.3, v), out: v => 0.035 * by(f, 1, 1.4, 2.4) * (1 - v) ** 0.5, c: v => tint(c, 0.6 + 0.5 * v), nu: 1, nv: by(f, 3, 2, 1) }); else o.leaf('weed', L, a, V(), { lift: v => mix(0.8, -0.1, v), out: () => 0.25, c: v => tint(c, 0.75 + 0.35 * v), nu: 1, nv: by(f, 3, 2, 1), even: true }) }
  o.tile = 0; o.done(1.5, 0.1, 0.12); forms.set(key, o); return o
}
/** A bunch of straw that hangs down from where it is tied, 0.3 high. */
export function straws(level: 0 | 1 | 2): Plant {
  const key = `straw ${level}`, had = forms.get(key); if (had) return had
  const o = new Plant(77), { rr } = o.r, n = [46, 20, 8][level]!
  for (let i = 0; i < n; i++) { const a = i * 2.4, up = i % 5 === 0, c = tint(rgb(0xb79a58), rr(0.7, 1.15)); o.leaf('blade', up ? rr(0.08, 0.14) : rr(0.26, 0.38), a, V(Math.sin(a) * 0.03, 0.3, Math.cos(a) * 0.03), { lift: v => up ? 1.1 : mix(-0.5, -1.45, v ** 0.6), out: v => 0.024 * [1, 1.6, 3][level]! * (1 - 0.6 * v), c: v => tint(c, 1.05 - 0.3 * v), nu: 1, nv: level ? 2 : 3 }) }
  o.done(0.05); forms.set(key, o); return o
}
const MAKES: Record<FieldCrop, (o: Plant, f: Form) => void> = { carrots, cabbage: (o, f) => { cabbage(o, f); o.done(0.12) }, onions, potatoes, beans, grain }
const forms = new Map<string, Plant>()
/** One plant with its foot at 0. It is made once. */
export function plant(f: Form): Plant {
  const key = `${f.crop} ${f.stage} ${f.level} ${f.seed} ${f.dry} ${f.eaten ?? ''} ${f.pale ?? ''} ${f.cut ?? ''}`, had = forms.get(key)
  if (had) return had
  const o = new Plant(f.seed * 31 + f.crop.length * 7 + f.stage)
  if (f.stage === 1) { sprout(o, f); o.done(1.5) } else MAKES[f.crop](o, f)
  forms.set(key, o)
  return o
}
/** How many stand in a row, near and far. A plant that is few from far away is larger there. */
export const ROW: Record<FieldCrop, [number, number, number]> = { carrots: [15, 12, 7], cabbage: [4, 4, 4], onions: [12, 10, 7], potatoes: [5, 5, 4], beans: [6, 6, 4], grain: [96, 66, 22] }
