import * as THREE from 'three'
import type { Goods } from '../shared/made.ts'
import { OVER } from '../shared/clothes.ts'
import { stuff } from '../shared/craft.ts'
import { clothPiece } from './clothes.ts'
import { block, isBlock, pileOf } from './blocks.ts'
import { kindPiece, sizeOf } from './newkind.ts'
import { BARK, DARK, GREASY, GREY, LIGHT, turned, type Parts, type V3 } from './parts.ts'

export const LEAF = [0x6f7a2c, 0x8a7a30, 0x5d6a28, 0x9a6c30, 0x77632a], FROND = [0x64892f, 0x739638, 0x567a2b, 0x7f9c42], STRAW = [0xb3a05a, 0x9c9148, 0xc4ae6a, 0x8f8a44], REED = [0xa9985a, 0x8f8a4e, 0xbfa870]
const H = Math.PI / 2
/** The colour of what he ties with. */
export const tieColour = (of: string) => (of === 'rope' || of === 'thread' ? 0xb59a6c : of === 'vine' ? 0x8c8650 : of === 'reed' ? 0xa9985a : of === 'bark' ? 0x7d5b3c : of === 'resin' ? 0xb87a20 : 0xa39a55)
const mix = (a: number[], b: number[], k: number): V3 => [0, 1, 2].map(i => a[i]! + (b[i]! - a[i]!) * k) as V3
/** A pot that two paws made: not quite round, with the marks of the fingers that went round it, and darker where the fire was. */
function pot(o: Parts, colour: number, sooty = false) {
  const g = turnedPot(1), a = g.attributes.position!, s = o.rnd() * 6, c = new THREE.Color(colour), own: V3[] = []
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), w = Math.atan2(z, x), k = 1 + 0.025 * Math.sin(w * 2 + s) + 0.012 * Math.sin(y * 130 + w), l = 0.9 + 0.16 * Math.sin(y * 120 + w * 2 + s) * Math.sin(w * 3 + s * 2)
    a.setXYZ(i, x * k, y + 0.006 * Math.sin(w * 2 + s * 2) * (y > 0.15 ? 1 : 0), z * k)
    own.push(mix([c.r * l, c.g * l, c.b * l], [0.05, 0.035, 0.028], sooty ? 0.75 * Math.max(0, 1 - y / 0.13) * (0.7 + 0.3 * Math.sin(w * 4 + s)) : 0))
  }
  g.computeVertexNormals(); o.painted(g, i => own[i]!)
}
const RIBS = 14
/** A basket: strands that go in and out between upright ones, each row the other way, a thick rim and a handle of two strands. */
function basket(o: Parts) {
  const few = o.fine > 0, N = few ? 10 : RIBS * 2, rows = few ? 3 : 9, high = 0.171 / rows, v: number[] = [], c: number[] = [], C = new THREE.Color(), at = (i: number, y: number, way: number): V3 => { const w = (i / N) * 6.2832, r = 0.117 + 0.05 * Math.sin((y / 0.17) * 1.25) + (few ? 0 : 0.0055) * way * (i % 2 ? 1 : -1); return [Math.cos(w) * r, y, Math.sin(w) * r] }
  const quad = (a: V3, b: V3, d: V3, e: V3, up: number, low: number) => { v.push(...a, ...b, ...d, ...a, ...d, ...e); for (const k of [up, up, low, up, low, low]) c.push(C.r * k, C.g * k, C.b * k) }
  for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) {
    const y = 0.004 + j * high, way = j % 2 ? 1 : -1, mid = y + high / 2, top = y + high, out = (p: V3): V3 => [p[0] * 1.045, p[1], p[2] * 1.045]; C.set(STRAW[(j * 3 + (i >> 1)) % 4]!).multiplyScalar(0.8 + 0.35 * ((i * 0.618 + j * 0.37) % 1))
    const a = at(i, y, way), b = at(i + 1, y, way), d = out(at(i + 1, mid, way)), e = out(at(i, mid, way)); quad(a, b, d, e, 0.42, 1.12); quad(e, d, at(i + 1, top, way), at(i, top, way), 1.12, 0.5)
  }
  o.sheet(v, c); o.plain(new THREE.CircleGeometry(0.12, 16).rotateX(-H), 0x5b4c2c, [0, 0.012, 0])
  for (const k of [0, 1]) { o.plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const w = (i / 13) * 6.2832; return new THREE.Vector3(Math.cos(w) * (0.165 + 0.006 * Math.sin(w * 6 + k * 3.14)), 0.177 + 0.006 * Math.cos(w * 6 + k * 3.14), Math.sin(w) * (0.165 + 0.006 * Math.sin(w * 6 + k * 3.14))) }), true), few ? 10 : 40, 0.0065, few ? 3 : 4, true), k ? 0x8a7438 : 0xa39048)
    o.plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 11 }, (_, i) => { const w = (i / 10) * Math.PI; return new THREE.Vector3(Math.cos(w) * 0.162, 0.165 + Math.sin(w) * 0.15 + 0.004 * Math.sin(w * 9 + k * 3.14), 0.006 * Math.cos(w * 9 + k * 3.14)) })), few ? 8 : 26, 0.006, few ? 3 : 4), k ? 0x8a7438 : 0xa39048) }
}
/** A fish: dark over its back, pale below, with fins, gills and a tail that is cut in. */
function fish(o: Parts) {
  const L = [14, 9, 6][o.fine]!, S = [10, 7, 5][o.fine]!, v: number[] = [], index: number[] = [], own: V3[] = [], high = (t: number) => 0.046 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.75 * (t < 0.12 ? 0.45 + t * 4.6 : 1) + 0.006, s = o.rnd() * 6
  for (let i = 0; i <= L; i++) for (let j = 0; j < S; j++) {
    const t = i / L, w = (j / S) * 6.2832, h = high(t), up = Math.sin(w), side = Math.cos(w), bar = 0.5 + 0.5 * Math.sin(t * 34 + s + up)
    v.push(0.15 - t * 0.28, 0.03 + side * h * 0.5, up * h) // it lies on its side: the back is to +z
    own.push(mix(mix([0.5, 0.52, 0.47], [0.36, 0.43, 0.42], THREE.MathUtils.smoothstep(up, -0.6, 0.1)), [0.075, 0.105, 0.085], THREE.MathUtils.smoothstep(up + 0.25 * bar, 0.25, 0.8)).map(k => k * (0.86 + 0.24 * bar) * (Math.abs(t - 0.24) < 0.03 ? 0.45 : 1)) as V3)
  }
  for (let i = 0; i < L; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S); index.push(a, a + S, b, b, a + S, b + S) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.setIndex(index); g.computeVertexNormals(); o.painted(g, i => own[i]!, [0, 0, 0], [0, 0, 0], 'plain', GREASY)
  const fin = (pts: V3[], k: number): void => { const f: number[] = [], c: number[] = []; for (let i = 1; i < pts.length - 1; i++) { f.push(...pts[0]!, ...pts[i]!, ...pts[i + 1]!); c.push(0.12 * k, 0.12 * k, 0.09 * k, 0.33 * k, 0.29 * k, 0.21 * k, 0.33 * k, 0.29 * k, 0.21 * k) } o.with(() => o.sheet(f, c, [0, 0, 0], [0, 0, 0], false, 0.6)) }
  fin([[-0.115, 0.03, 0], [-0.205, 0.034, 0.055], [-0.178, 0.03, 0.004], [-0.2, 0.026, -0.05]], 1.1); fin([[0.03, 0.03, 0.038], [0.0, 0.034, 0.074], [-0.045, 0.03, 0.062], [-0.055, 0.03, 0.036]], 0.9); fin([[-0.03, 0.03, -0.036], [-0.05, 0.026, -0.062], [-0.075, 0.03, -0.03]], 0.9); fin([[0.05, 0.05, -0.008], [0.012, 0.06, -0.03], [0.014, 0.055, 0.004]], 1.2)
  for (const k of [-1, 1]) o.with(() => { o.plain(o.ball(0.0085, 7, 5), 0xb9a86a, [0.118, 0.03 + k * 0.0125, 0.008]); o.plain(o.ball(0.0055, 6, 4), 0x080808, [0.12, 0.03 + k * 0.0165, 0.008]) })
}
const turnedPot = (s: number) => new THREE.LatheGeometry([[0, 0], [0.09, 0.005], [0.14, 0.06], [0.15, 0.13], [0.12, 0.2], [0.135, 0.22], [0.12, 0.22], [0.1, 0.2], [0.13, 0.13], [0.08, 0.03], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x! * s, y! * s)), 18)
/** What the colour of a fern becomes when it dries: the green goes, and brown stays. */
export const DRIED: V3 = [1.25, 0.46, 0.75]
/** One leaf of a fern: a stem with pairs of narrow leaflets, long in the middle and short at the tip, and bent down at its end. It begins at 0 and goes along z. n: pairs. */
export function frond(o: Parts, l: number, colours: number[], n = 13, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], weak = false) {
  const v: number[] = [], c: number[] = [], C = new THREE.Color(colours[Math.floor(o.rnd() * colours.length)]!), k = o.rr(0.85, 1.12), side = o.rr(-0.05, 0.05) * l, at = (t: number): V3 => [side * t * t, 0.22 * l * (Math.sin(t * 2.3) * 0.55), t * l], tri = (a: V3, b: V3, d: V3, m: number[]) => { v.push(...a, ...b, ...d); for (const q of m) c.push(C.r * k * q, C.g * k * q, C.b * k * q) }
  if (o.dry) { const { to, k } = o.dry, l = 0.3 * C.r + 0.6 * C.g + 0.1 * C.b; C.lerp(new THREE.Color(to[0] * l, to[1] * l, to[2] * l), k) }
  for (let i = 0; i < n; i++) {
    const t = 0.13 + (0.85 * i) / n, long = l * 0.3 * Math.sin(Math.min(1, 0.32 + t * 0.95) * 2.75) ** 0.8 * (1 - 0.72 * t * t) + 0.01, a = at(t), b = at(Math.min(1, t + 0.86 / n)), e = at(Math.min(1.02, t + 0.12))
    for (const s of [-1, 1]) tri(a, b, [e[0] + s * long, e[1] - 0.22 * long + 0.01 * (i % 2), e[2]], [0.5, 0.62, 1.12])
  }
  const w = 0.008 * l + 0.002, a = at(0), m = at(0.5), z = at(1); tri([a[0] - w, a[1] + 0.003, a[2]], [a[0] + w, a[1] + 0.003, a[2]], [m[0], m[1] + 0.004, m[2]], [0.75, 0.75, 0.9]); tri([m[0] - w * 0.7, m[1] + 0.004, m[2]], [m[0] + w * 0.7, m[1] + 0.004, m[2]], z, [0.9, 0.9, 1.2])
  o.sheet(v, c, p, r, weak, 0.7)
}
/** A thin strip of wood that rolled up when it was cut. */
function curl(o: Parts, p: V3, r: V3, colour: number) {
  const wide = o.rr(0.012, 0.024), turns = o.rr(1.1, 2.1), slip = o.rr(0.02, 0.06), g = new THREE.PlaneGeometry(1, 1, 14, 1), a = g.attributes.position!
  for (let i = 0; i < a.count; i++) { const t = a.getX(i) + 0.5, w = t * turns * 6.283, l = 0.011 + 0.011 * t; a.setXYZ(i, Math.cos(w) * l, Math.sin(w) * l, a.getY(i) * wide + (t - 0.5) * slip) }
  g.computeVertexNormals(); o.plain(g, colour, p, r)
}
/** A bunch of herbs: it lies on its side, the stems go through one tie, and each stem has its own leaves and its flower. */
function bunch(o: Parts) {
  const S = 11, L = 0.27
  for (let j = 0; j < S; j++) {
    const a = j * 2.4, q = Math.sqrt((j + 0.5) / S), l = L * o.rr(0.82, 1), at = (t: number): V3 => { const w = 0.012 + 0.075 * Math.max(0, t - 0.28) ** 1.3 + 0.012 * Math.max(0, 0.28 - t); return [(t - 0.5) * l, 0.05 + Math.sin(a) * q * w * 0.8, Math.cos(a) * q * w] }
    const pts = [0, 0.28, 0.65, 1].map(t => new THREE.Vector3(...at(t)))
    o.plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.0032, 5), 0x6f9a55)
    for (let i = 0; i < 6; i++) { const t = 0.4 + i * 0.09, p = at(t), way = i % 2 ? 1 : -1; o.plain(new THREE.PlaneGeometry(0.016, 0.05, 2, 3).translate(0, 0.025, 0), (i + j) % 3 ? 0x7fae72 : 0x9cc48a, p, [a + way * 0.9, 0, -1 + 0.3 * way]) }
    if (j % 3) { const [x, y, z] = at(1); for (let i = 0; i < 5; i++) o.plain(o.ball(0.0085 - 0.0008 * i, 6, 5), i % 2 ? 0x9a7fc8 : 0xb096d8, [x - 0.012 + i * 0.0085, y + 0.004 * Math.sin(i * 2.4), z + 0.004 * Math.cos(i * 2.4)]) }
  }
  o.plain(new THREE.TorusGeometry(0.014, 0.004, 5, 14), 0xb59a6c, [(0.28 - 0.5) * L, 0.05, 0], [0, H, 0])
}
/** The head of an old axe: a wedge of iron, thick at its back and wide at its edge. The edge is to -y. */
export function axeHead(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.1, 0.2, 0.05, 3, 5, 1), a = g.attributes.position!
  for (let i = 0; i < a.count; i++) { const t = 0.5 - a.getY(i) / 0.2; a.setX(i, a.getX(i) * (0.8 + 0.75 * t * t) + 0.02 * t); a.setZ(i, a.getZ(i) * (1.06 - t)) }
  g.computeVertexNormals(); return g
}
/** One piece of a stuff, on the ground at 0. Long ones lie along x. */
/** What is dry is browner and duller than what is fresh. */
export const DRY: Record<string, V3> = { fish: [1.15, 0.72, 0.42], herbs: [1.1, 0.98, 0.55], mushrooms: [0.95, 0.68, 0.45], berries: [0.75, 0.38, 0.42], fruit: [1.05, 0.5, 0.32] }
function one(o: Parts, what: string, i: number) {
  if (what[0] === '~') return kindPiece(o, what, i)
  switch (what) {
    case 'stick': o.branch(0.018, 0.75, [-0.37, 0.02, 0], BARK, [0, 0, -H]); break
    case 'pole': o.branch(0.042, 1.7, [-0.85, 0.045, 0], BARK, [0, 0, -H]); break
    case 'log': o.branch(0.095, 1.1, [-0.55, 0.095, 0], BARK, [0, 0, -H], 0); break
    case 'board': o.board(0.95, 0.028, 0.15, [0, 0.015, 0], LIGHT); break
    case 'leaves': o.leaves(16, () => ({ p: [o.rr(-0.16, 0.16), o.rr(0.01, 0.1), o.rr(-0.16, 0.16)], r: [o.rr(-0.7, 0.7), o.rr(0, 6), o.rr(-0.7, 0.7)], s: 0.12 }), LEAF, false); break
    case 'fern': for (const s of [0, 1]) frond(o, 0.6 - 0.08 * s, FROND, 13, [0.05 * s, 0.02 + 0.02 * s, -0.3], [0, 0.22 * (s ? 1 : -1), 0]); break
    case 'grass': case 'reed': o.thatch(0.1, what === 'reed' ? 0.95 : 0.55, [what === 'reed' ? -0.47 : -0.27, 0.03, 0], [-H, 0, H], what === 'reed' ? REED : [0x7f9a3c, 0x9aa04a, 0x6c8a34], 12); break
    case 'bark': o.bark(0.24, 0.5, [0, 0.012, 0], [-H, 0, H], [0.95, 0.68, 0.5], false); break
    case 'vine': case 'rope': { const c = what === 'rope' ? 0xb59a6c : 0x5d6b34; for (let j = 0; j < 3; j++) o.plain(new THREE.TorusGeometry(0.1 + j * 0.013, what === 'rope' ? 0.011 : 0.008, 5, 20), c, [0, 0.012 + j * 0.013, 0], [H, 0, j]); break }
    case 'stone': o.stone(0.1, [0, 0.055, 0]); break
    case 'flat stone': o.stone(0.13, [0, 0.03, 0], 0.28); break
    case 'flint': o.stone(0.07, [0, 0.035, 0], 0.6, [0.42, 0.42, 0.46], false); break
    case 'clay': case 'soft clay': o.stone(0.09, [0, 0.045, 0], 0.62, [1.15, 0.78, 0.52]); break
    case 'shavings': for (let j = 0; j < 11; j++) { const a = j * 2.4, q = 0.024 * Math.sqrt(j); curl(o, [Math.cos(a) * q, 0.05 - 0.4 * q, Math.sin(a) * q], [o.rr(-0.5, 0.5), o.rr(0, 6), 0], [0xe0bd85, 0xd2a86c, 0xecd0a0][j % 3]!) } break
    case 'resin': o.plain(o.ball(0.035), 0xd08a20, [0, 0.03, 0]); break
    case 'fruit': o.plain(o.ball(0.065, 14, 10), 0xa8231f, [0, 0.062, 0]); o.plain(o.rod(0.012, 0.007, 0.022, 6), 0x7a3a20, [0, 0.13, 0]); break
    case 'berries': for (let j = 0; j < 7; j++) o.plain(o.ball(0.016, 8, 6), j % 3 ? 0x7d1530 : 0x99203c, [Math.cos(j * 2.4) * 0.035, 0.016 + (j % 3) * 0.015, Math.sin(j * 2.4) * 0.035]); break
    case 'nuts': for (let j = 0; j < 5; j++) o.plain(o.ball(0.023, 8, 6), j % 2 ? 0x8a5a2e : 0xa06c38, [Math.cos(j * 2.4) * 0.04, 0.02, Math.sin(j * 2.4) * 0.04]); break
    case 'roots': for (let j = 0; j < 3; j++) o.plain(new THREE.ConeGeometry(0.026, 0.2, 7), 0xb08a5e, [0, 0.025, (j - 1) * 0.045], [0, j * 0.3, H]); break
    case 'mushrooms': for (let j = 0; j < 3; j++) { const x = Math.cos(j * 2.2) * 0.05, z = Math.sin(j * 2.2) * 0.05, h = 0.06 + 0.02 * j; o.plain(o.rod(0.011, 0.015, h), 0xe9dcc2, [x, h / 2, z]); o.plain(new THREE.SphereGeometry(0.04, 12, 7, 0, 6.284, 0, 1.6).scale(1, 0.75, 1), j % 2 ? 0xb5612c : 0xc7793a, [x, h, z]) } break
    case 'herbs': bunch(o); break
    case 'grubs': for (let j = 0; j < 3; j++) o.plain(o.ball(0.012, 6, 5), 0xe9dfc4, [(j - 1) * 0.017, 0.011, 0.005 * (j % 2)]); break
    case 'seeds': for (let j = 0; j < 10; j++) o.plain(o.ball(0.008, 5, 4), 0xc8ab6a, [Math.cos(j * 2.4) * 0.006 * j, 0.008, Math.sin(j * 2.4) * 0.006 * j]); break
    case 'fish': fish(o); break
    case 'sharp stone': o.stone(0.065, [0, 0.02, 0], 0.3, [0.5, 0.5, 0.54], false); break
    case 'old knife': o.plain(new THREE.BoxGeometry(0.13, 0.006, 0.026), 0x7d7f80, [0.075, 0.012, 0]); o.plain(new THREE.CapsuleGeometry(0.013, 0.08, 3, 8), 0x4a2f1c, [-0.045, 0.013, 0], [0, 0, H]); break
    case 'axe head': o.plain(axeHead(), 0x7a4526, [0, 0.028, 0], [H, 0, 0]); break
    case 'stone axe': tool(o, what, turned([-0.3, 0.03, 0], [0, 0, -H])); break
    case 'digging stick': case 'spear': tool(o, what, turned([-0.45, 0.03, 0], [0, 0, -H])); break
    case 'basket': basket(o); break
    case 'soft pot': pot(o, 0x7a5a42); break
    case 'dry pot': pot(o, 0xa98a6a); break
    case 'pot': pot(o, 0x8f4a2c, true); break
    case 'charcoal': o.stone(0.035, [0, 0.02, 0], 0.6, [0.1, 0.1, 0.1], false); break
    case 'berry colour': o.plain(o.ball(1, 12, 6).scale(0.05, 0.012, 0.05), 0x6d1230, [0, 0.01, 0]); break
    case 'carrots': o.plain(new THREE.ConeGeometry(0.025, 0.16, 9), 0xe2701f, [0, 0.026, 0], [0, 0, H]); o.plain(new THREE.ConeGeometry(0.02, 0.1, 5), 0x4f8a2e, [0.12, 0.03, 0], [0, 0, -H]); break
    case 'tomatoes': o.plain(o.ball(0.04, 12, 9), 0xd23a22, [0, 0.036, 0]); break
    case 'beans': for (let j = 0; j < 4; j++) o.plain(new THREE.CapsuleGeometry(0.01, 0.1, 3, 6), 0x86b84a, [0, 0.012, (j - 1.5) * 0.025], [0, j * 0.2, H]); break
    case 'pumpkins': o.plain(o.ball(0.11, 16, 10).scale(1, 0.78, 1), 0xdf7a1c, [0, 0.085, 0]); o.plain(o.rod(0.01, 0.016, 0.05, 6), 0x6a7a35, [0, 0.18, 0]); break
    default: { // cooked and dried food has the form of the raw one, and is smaller and darker
      if (clothPiece(o, what)) break
      const raw = what.replace(/^(cooked|dried) /, '')
      if (raw !== what) { const m = new THREE.Matrix4().makeScale(0.85, what.startsWith('dried') ? 0.6 : 0.85, 0.85), was = o.dye; if (what.startsWith('dried')) o.dye ??= DRY[raw] ?? null; o.at(m, () => one(o, raw, i)); o.dye = was } else o.stone(0.05, [0, 0.03, 0], 0.7, GREY, false)
    }
  }
}
/** A tool that stands on the end of its handle, along y. */
export function tool(o: Parts, what: string, at = new THREE.Matrix4()) {
  o.at(at, () => {
    if (what === 'stone axe') { o.branch(0.017, 0.62, [0, 0, 0], DARK); o.stone(0.085, [0.045, 0.52, 0], 0.55, [0.5, 0.5, 0.55], false); o.lash([0.012, 0.52, 0], [0, 1, 0], [1, 0, 0], 0.024, 0.036, 0xb59a6c, 3) }
    else if (what === 'digging stick') { o.branch(0.02, 0.85, [0, 0.08, 0], BARK); o.plain(new THREE.ConeGeometry(0.018, 0.11, 7), 0xb08a5e, [0, 0.04, 0], [Math.PI, 0, 0]) }
    else if (what === 'spear') { o.branch(0.016, 1.15, [0, 0, 0], BARK); o.plain(new THREE.ConeGeometry(0.03, 0.12, 4).scale(1, 1, 0.4), 0x55565c, [0, 1.2, 0]) }
    else if (what === 'stone') o.stone(0.07, [0, 0, 0], 0.8)
  })
}
const LONG = new Set(['stick', 'pole', 'log', 'board', 'reed', 'spear', 'digging stick'])
const MOST: Record<string, number> = { leaves: 9, log: 10, pole: 8, stick: 14, grass: 8, reed: 9, board: 9 }
export const goodsKey = (g: Goods) => Object.entries(g).map(([k, b]) => `${k}${Math.min(MOST[k] ?? 9, b.n)}`).join()
/** A heap: long things lie side by side and in layers, the rest is a mound. Each kind has its own place. In his paws all is together: the small things lie on the long ones. */
export function heap(o: Parts, g: Goods, close = 1, held = false) {
  const kinds = Object.entries(g).sort((a, b) => Number(LONG.has(b[0])) - Number(LONG.has(a[0])) || b[1].n * stuff(b[0]).kg - a[1].n * stuff(a[0]).kg).slice(0, 8)
  let back = 0, side = 0, top = 0, blocks = 0
  for (const [what, b] of kinds) {
    const n = Math.min(MOST[what] ?? 9, b.n)
    if (isBlock(what) && !held) { for (let i = 0; i < Math.min(9, b.n); i++) { const at = pileOf(blocks++); o.at(turned(at.p, [0, at.turn, 0]), () => block(o, what)) } continue }
    if (what[0] === '~') { // in the place of a small thing, and as large as it is
      const { size, high, loose, long, pile } = sizeOf(what), wide = Math.max(1, size / 0.13), a = side++ * 2.4 + 0.6, r = blocks ? 0.78 : kinds.length > 1 ? (held ? 0.075 : 0.18) * Math.sqrt(side) * close * Math.min(1.4, wide) : 0, x = Math.cos(a) * r, z = held ? Math.sin(a) * r * 0.6 + Math.max(0, back - 0.06) / 2 : -Math.abs(Math.sin(a) * r) - (back ? 0.12 : 0)
      if (loose) o.at(turned([x, held ? top : 0, z], [0, 0, 0]), () => kindPiece(o, what, 0, n))
      else if (pile) for (let i = 0; i < n; i++) { const under = Math.min(7, n - (n > 4 ? Math.floor(n / 4) : 0)), up = i >= under, k = up ? i - under : i, t = up ? k * 2.1 + 0.5 : (k / Math.max(1, under - 1)) * 6.283, q = up ? 0.5 : under < 4 ? 0.58 : k ? 1 : 0; o.at(turned([x + Math.cos(under < 4 ? k * 2.094 : t) * q * size * close, (up ? high : 0) + (held ? top : 0), z + Math.sin(under < 4 ? k * 2.094 : t) * q * size * close], [0, t * 1.7, 0]), () => kindPiece(o, what, i)) }
      else for (let i = 0; i < n; i++) { const t = i * 2.4, q = long ? 0 : 0.5 * size * Math.sqrt(i) * close, up = high * (long ? i * 0.4 : Math.max(0, i - 2) * 0.5) + (held ? top : 0); o.at(turned([x + Math.cos(t) * q, up, z + Math.sin(t) * q + (long ? (i % 3 - 1) * 0.12 * size : 0)], [0, long ? 0 : t * 1.7, 0]), () => kindPiece(o, what, i)) }
    } else if (LONG.has(what)) {
      const w = what === 'log' ? 0.19 : what === 'board' ? 0.16 : what === 'pole' ? 0.09 : what === 'reed' ? 0.1 : 0.05, h = what === 'log' ? 0.165 : what === 'board' ? 0.03 : what === 'pole' ? 0.08 : what === 'reed' ? 0.05 : 0.035
      const row = Math.max(1, Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2))
      for (let i = 0, r = 0, k = 0; i < n; i++) { o.at(turned([o.rr(-0.04, 0.04), r * h, back + (k + r * 0.5) * w * close], [0, o.rr(-0.06, 0.06), 0]), () => one(o, what, i)); if (++k >= row - r) { r++; k = 0 }; top = Math.max(top, (r + 0.6) * h) }
      back += row * w * close + 0.06
    } else {
      const a = side++ * 2.4 + 0.6, r = blocks ? 0.74 : kinds.length > 1 ? (held ? 0.075 : 0.24) * Math.sqrt(side) * close : 0, x = Math.cos(a) * r, z = held ? Math.sin(a) * r * 0.6 + Math.max(0, back - 0.06) / 2 : Math.abs(Math.sin(a) * r) * -1 - (back ? 0.12 : 0), big = ['leaves', 'fern', 'grass', 'bark', 'pumpkins', 'flat stone', 'basket', 'pot', 'dry pot', 'soft pot', 'cloth', 'pillow'].includes(what) || !!OVER[what]
      for (let i = 0; i < n; i++) { const t = i * 2.4, apart = blocks > 0 && what === 'flat stone', q = (apart ? 0.21 : big ? 0.085 : 0.055) * Math.sqrt(i) * close, up = (big ? 0.03 : 0.022) * Math.max(0, OVER[what] ? 2 * i : i - 3) * (what === 'basket' || what.endsWith('pot') ? 0 : 1) + (held ? top : 0) - (apart ? 0.02 : 0); o.at(turned([x + Math.cos(t) * q, up, z + Math.sin(t) * q], [0, held && what === 'herbs' ? 0.25 * Math.sin(t) : t * 1.7, 0]), () => one(o, what, i)) }
    }
  }
}
export { one as piece }
