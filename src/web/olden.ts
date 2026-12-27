/** How the places with a story look: an old boat, standing stones, a painted rock, a box and all the others, with what he took, opened and drew there. Only those near the camera have a form. */
import * as THREE from 'three'
import { hash } from '../shared/made.ts'
import { ground, treesNear, WATER } from '../shared/land.ts'
import { flowersUp, flowerOf, isOld, partsOfId, pictureOf, printsAt, smokeAt, type Flower, type Olden } from '../shared/olden.ts'
import type { State } from '../shared/state.ts'
import { LOOKS, drawnIn, squaresNear, squaresReady, wideOf, type Old, type Square, type Story } from '../shared/stories.ts'
import { terrain, type Cave } from '../shared/terrain.ts'
import type { Bare } from './cover.ts'
import { air, material, NO_MIRROR } from './air.ts'
import { axeHead } from './goods.ts'
import { oldCart } from './cart.ts'
import { CUTS, cutSign, footprint, onCave, onRock, signLines, type Now } from './lines.ts'
import { DARK, GREY, Parts, turned, UP, type Kind, type V3 } from './parts.ts'
import { caveTurn } from './rocks.ts'
import type { Trees } from './trees.ts'

const SEEN = 170, NEAR = 45, H = Math.PI / 2, SMOKES = 3, PRINTS = 260
const WORN: V3 = [1.3, 1.24, 1.12], MOSS: V3 = [0.62, 0.78, 0.36], BLACK: V3 = [0.34, 0.31, 0.29], RUST = 0x6e3d22, EARTH = 0x4d3823, HOLE = 0x0b0907
const PETALS: Record<Flower, number> = { blue: 0x4468d8, red: 0xc8322c, yellow: 0xe9bd2a, white: 0xf2efe6, purple: 0x8a4fc0, orange: 0xe5801f }
type Out = { on: THREE.Group; decals: { mesh: THREE.Mesh; map: THREE.Texture }[] }
type Set = Out & { key: string; x: number; z: number; far: number }

/** A surface from a rule. skip leaves out a part of it, back turns it round. su and sv: how often the picture of the wood repeats. */
function sheet(nu: number, nv: number, f: (u: number, v: number) => V3, o: { su?: number; sv?: number; back?: boolean; skip?: (u: number, v: number) => boolean } = {}): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), p: number[] = [], uv: number[] = [], index: number[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push((j / nv) * (o.sv ?? 1), (i / nu) * (o.su ?? 1)) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (o.skip?.((i + 0.5) / nu, (j + 0.5) / nv)) continue
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
    index.push(...(o.back ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals()
  return g
}
const p4 = (a: number) => a ** 4, rough = (x: number, y: number, s: number) => 0.055 * Math.sin(x * 3.1 + s) * Math.cos(y * 3.7 - s) + 0.02 * Math.sin(x * 8 + y * 6 + s)
/** A tall block of stone with round edges, that gets narrower to its top. It stands on 0. */
function block(w: number, h: number, d: number, s: number, thin = 0.25): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 24, 16), a = g.attributes.position!, uv = g.attributes.uv!
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = (p4(x) + p4(y) + p4(z)) ** -0.25, t = (y * k + 1) / 2, n = 1 - thin * t * t
    const X = (x * k * w * n) / 2, Y = t * h * (1 + 0.1 * Math.sin((x * k * 2.4 + s) * 1.3)), Z = (z * k * d * n) / 2, r = rough(X, Y, s)
    a.setXYZ(i, X + r * x * k, Y, Z + r * z * k); uv.setXY(i, X + Z, Y)
  }
  g.computeVertexNormals(); return g
}
// The painted rock is a block whose front has a rule of its own, so that the paint lies right on it.
const ROCK = [1.24, 1.0, 0.5] as const
const rockFront = (x: number, y: number, s: number) => { const k = 1 - p4(Math.abs(x) / ROCK[0]) - p4(Math.abs(y) / ROCK[1]); return k <= 0 ? 0 : ROCK[2] * k ** 0.25 + rough(x, y, s) }

/** Forms on the ground of one place. low: how much higher the ground is there than in its middle. */
class Site {
  o = new Parts(1)
  low: (x: number, z: number) => number
  m = new THREE.Matrix4()
  constructor(id: string, at: readonly [number, number], turn = 0) {
    const y = ground(...at); this.low = (x, z) => ground(at[0] + x, at[1] + z) - y
    this.o.begin({ id, craft: 0.75 }, this.m.makeRotationY(turn)); this.turn = turn
  }
  turn: number
  /** The ground at a point in the directions of the place. */
  y(u: number, v: number) { const c = Math.cos(this.turn), s = Math.sin(this.turn); return this.low(u * c + v * s, -u * s + v * c) }
  /** A patch of earth, sand or ash that follows the ground, a little higher in its middle. */
  patch(r: number, high: number, colour: number, u = 0, v = 0, long = 1) {
    const g = new THREE.BufferGeometry(), N = 5, p: number[] = [], s = u * 3 + v + r
    for (let i = 0; i < 26; i++) for (let j = 0; j < N; j++) { const q = (k: number, l: number): V3 => { const t = (k / 26) * 6.2832, e = (l / N) * r * (1 + 0.1 * Math.sin(t * 3 + s) + 0.07 * Math.sin(t * 7 - s) + 0.05 * Math.sin(t * 13)), x = u + Math.cos(t) * e * long, z = v - Math.sin(t) * e; return [x, this.y(x, z) + (high + 0.03) * (1 - (l / N) ** 2) ** 1.2 - 0.02, z] }, A = q(i, j), B = q(i + 1, j), C = q(i, j + 1), D = q(i + 1, j + 1); p.push(...A, ...C, ...D, ...(j ? [...A, ...D, ...B] : [])) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: (p.length / 3) * 2 }, (_, i) => p[Math.floor(i / 2) * 3 + (i % 2) * 2]! * 0.8), 2)); g.computeVertexNormals()
    const c = new THREE.Color(colour).multiplyScalar(2.6); this.o.put('stone', smooth(g), [c.r, c.g, c.b]) // the grain of the stone is right for earth and sand too
  }
  stone(r: number, u: number, v: number, up = 0.35, flat = 0.75, colour = GREY) { this.o.stone(r, [u, this.y(u, v) + r * up, v], flat, colour) }
}
/** Loose triangles get the normals of a smooth surface. */
function smooth(g: THREE.BufferGeometry) {
  const p = g.attributes.position!, n = g.attributes.normal!, sum = new Map<string, V3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) ?? [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); sum.set(k, s) }
  for (let i = 0; i < p.count; i++) { const [a, b, c] = sum.get(key(i))!, l = Math.hypot(a, b, c) || 1; n.setXYZ(i, a / l, b / l, c / l) }
  return g
}
function feather(o: Parts, p: V3, turn: number, l: number, colour: number, tip = 0) {
  o.plain(sheet(7, 2, (u, v) => { const w = l * 0.16 * Math.sin(0.25 + u * 2.8) ** 0.7 * (u < 0.12 ? 0.15 : 1); return [(v - 0.5) * 2 * w, 0.012 + l * 0.16 * Math.sin(u * 2.6) + 0.012 * Math.abs(v - 0.5), (u - 0.5) * l] }), colour, p, [tip, turn, 0])
  o.plain(new THREE.CylinderGeometry(0.0022, 0.004, l * 1.06, 4), 0xe4ddcc, [p[0], p[1] + 0.02 + l * 0.11, p[2]], [H + tip, turn, 0])
}
/** A root or a lip of wood: round, through these points, and thinner in some places. */
function root(o: Parts, p: V3[], r: number, colour: V3) {
  const n = p.length * 4, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v => new THREE.Vector3(...v))), n, r, 8), a = g.attributes.position!, uv = g.attributes.uv!, c = new THREE.Vector3(), path = g.parameters.path
  for (let i = 0; i < a.count; i++) { const t = Math.floor(i / 9) / n; path.getPointAt(t, c); const k = 1 + 0.16 * Math.sin(t * 17 + r * 90) + 0.08 * Math.sin((i % 9) * 1.57 + t * 9); a.setXYZ(i, c.x + (a.getX(i) - c.x) * k, c.y + (a.getY(i) - c.y) * k, c.z + (a.getZ(i) - c.z) * k); uv.setXY(i, uv.getY(i) * 0.4, uv.getX(i) * n * 0.05) }
  g.computeVertexNormals(); o.put('wood', g, colour, [0, 0, 0], [0, 0, 0], false, 0.1)
}
/** A small tuft of short grass. */
function tuft(o: Parts, [x, y, z]: V3, i: number) {
  const g = new THREE.BufferGeometry(), p: number[] = []
  for (let k = 0; k < 9; k++) { const a = i + k * 0.7, b = i * 3 + k * 2.4, r = 0.05 * Math.sqrt(k / 3), h = 0.07 + 0.06 * ((k * 0.618 + i * 0.31) % 1), u = Math.cos(b) * r, v = Math.sin(b) * r, w = 0.006; p.push(u - Math.cos(a) * w, 0, v - Math.sin(a) * w, u + Math.cos(a) * w, 0, v + Math.sin(a) * w, u + Math.sin(a) * h * 0.4, h, v + Math.cos(b) * h * 0.4) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2))
  o.plain(g, i % 3 ? 0x55742a : 0x77863c, [x, y, z])
}
const PLUMES = [0x8c8478, 0xd8d2c4, 0x5d564c, 0xa38a68]

const LOOK: Record<string, (s: Site, o: Old, did: (w: string) => number, story: Story | undefined) => void> = {
  'old boat'(s, _o, did) {
    const { o } = s
    s.patch(1.9, 0.16, 0xb09a72, 0, 0.15, 1.35); s.patch(0.9, 0.24, 0xa8926a, -1.1, 0.45, 1.3)
    const tops = (t: number) => 0.66 + 0.24 * t * t, keel = (t: number) => 0.2 * Math.abs(t) ** 3
    const at = (t: number, q: number, side: number, off: number): V3 => { const b = 0.56 * (1 - Math.abs(t) ** 2.7) ** 0.72 + 0.015; return [1.6 * t * (1 + 0.07 * q), keel(t) + (tops(t) - keel(t)) * q ** 1.3, side * (b * Math.sin(0.12 + q * 1.42) ** 0.75 + off)] }
    o.at(turned([0, -0.1, 0], [0.44, 0, 0.05]), () => {
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
        const gone = (u: number) => side > 0 ? (i === 3 && u > 0.42 && u < 0.66) || (i === 4 && u > 0.55 && u < 0.8) : i === 4 && u > 0.2 && u < 0.36, board = (back: boolean) => sheet(20, 2, (u, v) => at(u * 1.98 - 0.99, (i + v * 1.12) / 6.1, side, (back ? -0.022 : 0) + 0.026 * (1 - v)), { su: 3.4, sv: 0.16, back: back === side > 0, skip: gone })
        o.put('wood', board(false), WORN); o.put('wood', board(true), [1.05, 0.98, 0.88])
      }
      for (const t of [-0.62, -0.3, 0.02, 0.34, 0.64]) for (const side of [-1, 1]) for (let k = 0; k < 4; k++) o.pole(at(t, 0.05 + k * 0.23, side, -0.045), at(t, 0.28 + k * 0.23, side, -0.045), 0.02, DARK) // the ribs
      for (const side of [-1, 1]) for (let k = 0; k < 9; k++) o.pole(at(-0.97 + k * 0.2156, 1, side, 0.01), at(-0.97 + (k + 1) * 0.2156, 1, side, 0.01), 0.024, WORN)
      for (const t of [-0.32, 0.3]) { const [x, y, z] = at(t, 0.72, 1, -0.03); o.board(0.2, 0.026, z * 2, [x, y, 0], WORN) }
      for (const e of [-1, 1]) o.pole([1.56 * e, 0.12, 0], [1.76 * e, 1.0, 0], 0.036, DARK)
    })
    if (!did('board')) for (let i = 0; i < 3; i++) { const u = 0.5 + i * 0.2; o.board(0.95, 0.024, 0.13, [u, s.y(u, 1.15) + 0.13 + i * 0.022, 1.08 + i * 0.05], WORN, [0.12, 0.35 - i * 0.22, 0]) }
    if (!did('rope')) { for (let j = 0; j < 3; j++) o.plain(new THREE.TorusGeometry(0.13 + j * 0.016, 0.012, 5, 22), 0x9a8560, [-1.75, s.y(-1.75, 0.75) + 0.05 + j * 0.018, 0.75], [H, 0, j]); o.pole([-1.72, 0.86, 0.42], [-1.76, s.y(-1.75, 0.65) + 0.05, 0.66], 0.011, [1.7, 1.4, 0.95]) }
  },
  'standing stones'(s, o) {
    o.solids.forEach((c, i) => {
      const x = c.x - o.at[0], z = c.z - o.at[1], cs = Math.cos(s.turn), sn = Math.sin(s.turn), u = x * cs - z * sn, v = x * sn + z * cs, big = i === 8, h = big ? 1.75 : 1.75 + 0.55 * ((i * 0.618 + o.n) % 1), y = s.y(u, v) - 0.18
      s.o.put('stone', block(big ? 1.3 : c.r * 1.75, h, c.r * (big ? 0.95 : 1.2), i * 2 + o.n * 7), [1.12 + 0.12 * (i % 3), 1.1 + 0.1 * (i % 3), 1.02], [u, y, v], [i === 5 ? 0.1 : 0.03 * Math.sin(i * 3), Math.atan2(u, v) + Math.sin(i * 2) * 0.12, i === 2 ? 0.08 : 0])
      for (let k = 0; k < 3; k++) { const a = i + k * 2.2, r = c.r + 0.04; s.o.stone(0.11 + 0.03 * k, [u + Math.cos(a) * r, s.y(u + Math.cos(a) * r, v + Math.sin(a) * r) + 0.03, v + Math.sin(a) * r], 0.5, k ? MOSS : GREY) }
    })
  },
  'old stump'(s, _o, did) {
    const { o } = s, r = (a: number, t: number) => 0.4 + 0.06 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7) + (1 - t) ** 2.6 * (0.2 + 0.16 * Math.max(0, Math.sin(a * 5 + 0.6))), top = (a: number) => 0.62 + 0.05 * Math.sin(a * 2 + 2) + 0.02 * Math.sin(a * 9)
    o.put('wood', sheet(8, 30, (t, w) => { const a = w * 6.2832; return [Math.cos(a) * r(a, t), t * top(a) - 0.1 * (1 - t), Math.sin(a) * r(a, t)] }, { su: 0.8, sv: 3 }), [0.95, 0.86, 0.72])
    o.put('wood', sheet(3, 30, (t, w) => { const a = w * 6.2832, k = 1 - t; return [Math.cos(a) * r(a, 1) * k, 0.6 + (top(a) - 0.6) * k - 0.03 * t, Math.sin(a) * r(a, 1) * k] }, { su: 0.5, sv: 2 }), [1.5, 1.28, 0.98])
    for (const k of [0.13, 0.24, 0.33]) o.plain(new THREE.TorusGeometry(k, 0.004, 4, 26).scale(1, 1, 0.6), 0x5b4730, [0, 0.603 + 0.03 * k, 0], [H, 0, 0])
    o.plain(new THREE.BoxGeometry(0.02, 0.05, 0.3), HOLE, [0.02, 0.585, 0.02], [0, 0.4, 0])
    for (let i = 0; i < 4; i++) o.stone(0.1, [Math.cos(i * 1.9) * 0.5, s.y(Math.cos(i * 1.9) * 0.5, Math.sin(i * 1.9) * 0.5) + 0.03 + 0.05 * (i % 2), Math.sin(i * 1.9) * 0.5], 0.5, MOSS, false)
    if (!did('iron')) o.plain(axeHead().scale(1.5, 1.5, 1.5), RUST, [0.02, 0.72, 0.02], [0, 0.4 + H, 0.16 + 0.14 * did('loose')])
  },
  'old fireplace'(s, _o, did) {
    const { o } = s
    s.patch(0.6, 0.02, 0x2a2623); s.patch(0.34, 0.05, 0x8a857b)
    for (let i = 0; i < 9; i++) { const a = i * 0.698, r = 0.52 + 0.03 * Math.sin(i * 5); s.stone(0.12 + 0.03 * ((i * 0.618) % 1), Math.cos(a) * r, Math.sin(a) * r, 0.3, 0.75, i % 3 ? [0.62, 0.59, 0.56] : BLACK) }
    for (const [u, v] of [[1.35, 0.3], [-1.3, -0.5]] as const) o.put('stone', block(0.66, 0.3, 0.54, u), [1.15, 1.12, 1], [u, s.y(u, v) - 0.07, v], [0, u, 0])
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; o.pole([Math.cos(a) * 0.06, 0.06, Math.sin(a) * 0.06], [Math.cos(a) * 0.36, 0.06 + s.y(Math.cos(a) * 0.36, Math.sin(a) * 0.36), Math.sin(a) * 0.36], 0.028, [0.24, 0.2, 0.18]) }
    if (!did('charcoal')) for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.07 * Math.sqrt(i); o.stone(0.04, [Math.cos(a) * r + 0.05, 0.075 + s.y(0, 0), Math.sin(a) * r], 0.7, [0.09, 0.09, 0.09], false) }
  },
  'hollow tree'(s, o_, did) {
    const { o } = s, n = o_.n * 6, tall = 4.1
    const r = (a: number, t: number) => (0.8 - 0.2 * t + 0.07 * Math.sin(a * 5 + n) + 0.045 * Math.sin(a * 9 - n + t * 3)) * (1 + 0.1 * Math.sin(t * 5 + n)) + (1 - t) ** 9 * (0.18 + 0.22 * Math.max(0, Math.sin(a * 4 + 0.7)))
    const top = (a: number) => tall * (0.8 + 0.13 * Math.sin(a * 2 + n) + 0.05 * Math.sin(a * 11) + 0.05 * Math.sin(a * 5 + 1))
    const at = (t: number, w: number, k = 1): V3 => { const a = w * 6.2832, l = r(a, t) * k; return [Math.cos(a) * l + 0.25 * t * t, t * top(a) - 0.15 * (1 - t), Math.sin(a) * l] }
    const hole = (t: number, w: number) => ((w - 0.25) / 0.085) ** 2 + ((t - 0.185) / 0.125) ** 2 // it is in front, as high as his chest
    o.put('wood', sheet(40, 60, (t, w) => at(t, w), { su: 4, sv: 5, skip: (t, w) => hole(t, w) < 1 }), [1.0, 0.86, 0.7], [0, 0, 0], [0, 0, 0], false, 0)
    o.put('wood', sheet(24, 40, (t, w) => at(t, w, 0.8), { su: 4, sv: 5, back: true, skip: (t, w) => hole(t, w) < 1 }), [0.3, 0.24, 0.19], [0, 0, 0], [0, 0, 0], false, 0)
    root(o, Array.from({ length: 25 }, (_, k): V3 => at(0.185 + 0.128 * Math.sin((k / 24) * 6.2832), 0.25 + 0.087 * Math.cos((k / 24) * 6.2832), 0.93)), 0.075, [0.85, 0.7, 0.55]) // the lip of the hole
    for (const [t, w, l, up] of [[0.72, 0.02, 1.1, 0.7], [0.62, 0.55, 0.85, 0.5], [0.86, 0.72, 0.6, 0.8]] as const) { const p = at(t, w), a = w * 6.2832, q: V3 = [p[0] + Math.cos(a) * l * 0.7, p[1] + up * l, p[2] + Math.sin(a) * l * 0.7]; o.pole([p[0] - Math.cos(a) * 0.2, p[1] - 0.1, p[2] - Math.sin(a) * 0.2], q, 0.12, [1.0, 0.86, 0.7]); o.pole([p[0] + (q[0] - p[0]) * 0.6, p[1] + (q[1] - p[1]) * 0.6, p[2] + (q[2] - p[2]) * 0.6], [q[0] + 0.3 * Math.sin(a), q[1] + 0.25, q[2] + 0.3 * Math.cos(a)], 0.05, [1.0, 0.86, 0.7]) }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, t = 0.05 + 0.028 * i, q = at(t, (a / 6.2832) % 1); if (hole(t, (a / 6.2832) % 1) > 2) o.stone(0.13, [q[0] * 0.98, q[1], q[2] * 0.98], 0.45, MOSS, false) }
    s.patch(0.66, 0.36, 0x5f472c)
    o.leaves(26, i => { const a = i * 2.4, l = 0.1 * Math.sqrt(i); return { p: [Math.cos(a) * l, 0.37 - 0.1 * l, 0.12 + Math.sin(a) * l * 0.8], r: [o.rr(-0.4, 0.4), a, 0], s: 0.13 } }, [0x6d4a26, 0x86602f, 0x563a20], false)
    if (!did('nuts')) for (let i = 0; i < 14; i++) o.plain(new THREE.SphereGeometry(0.027, 8, 6), i % 2 ? 0x8a5a2e : 0xa06c38, [Math.cos(i * 2.4) * 0.045 * Math.sqrt(i), 0.44 + (i < 5 ? 0.035 : 0), 0.24 + Math.sin(i * 2.4) * 0.04 * Math.sqrt(i)])
  },
  'broken cart'(s, _o, did) {
    const { o } = s
    const ring = (x: number, y: number, z: number, r: V3) => o.at(turned([x, y, z], r), () => {
      for (let i = 0; i < 16; i++) { const a = i * 0.3927, b = a + 0.3927; o.pole([Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], [Math.cos(b) * 0.5, Math.sin(b) * 0.5, 0], 0.036, [1.0, 0.86, 0.7]) }
      for (let i = 0; i < 8; i++) if (i !== 3) { const a = i * 0.785 + 0.2; o.pole([Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0], [Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0], 0.019, WORN) }
      o.plain(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 14), 0x4b3a2a, [0, 0, 0], [H, 0, 0]); o.plain(new THREE.TorusGeometry(0.538, 0.009, 5, 40), RUST)
    })
    ring(0.05, 0.42 + s.y(0.05, -0.62), -0.62, [0.12, 0, 0])
    // The other end of the axle lies on the ground.
    o.at(turned([0, 0.3, 0], [0.24, 0, 0.09]), () => {
      o.pole([0.05, 0.02, -0.72], [0.05, 0.02, 0.72], 0.04, DARK)
      for (const z of [-0.4, 0.4]) o.pole([-1, 0.09, z], [0.85, 0.09, z], 0.036, WORN)
      for (let i = 0; i < 8; i++) if (!did('board') || (i !== 3 && i !== 5)) o.board(0.2, 0.024, 0.98, [-0.86 + i * 0.225, 0.135, 0], WORN, [0, i === 5 ? 0.09 : 0, 0])
      for (const z of [-0.46, 0.46]) { for (const x of [-0.9, -0.1, 0.72]) o.pole([x, 0.1, z], [x, 0.44, z], 0.021, DARK); o.board(1.7, 0.13, 0.022, [-0.08, 0.36, z * 1.05], WORN, [0, 0, z > 0 ? 0.03 : 0]) }
      if (!did('pole')) for (const z of [-0.3, 0.3]) o.pole([0.6, 0.06, z], [2.05, -0.2, z * 1.15], 0.034, [1.05, 0.9, 0.72])
      if (!did('rope')) { for (let j = 0; j < 3; j++) o.plain(new THREE.TorusGeometry(0.11, 0.011, 5, 20).scale(0.7, 1.3, 1), 0x9a8560, [-0.55, 0.26, 0.5 + j * 0.014], [0, 0, 0.1 * j]); }
    })
    for (let i = 0; i < 6; i++) { const u = -0.9 + i * 0.36, v = 0.5 + 0.14 * Math.sin(i * 2.1); s.stone(0.12, u, v, 0.1, 0.45, MOSS) }
  },
  'old well'(s, _o, did) {
    const { o } = s, open = did('open') > 0, moved = did('moved') > 0
    for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) { const a = (i + (j % 2) / 2) * 0.5236 + 0.05 * Math.sin(i * 7 + j), r = 0.72; o.put('stone', block(0.38, 0.2, 0.26, i * 3 + j, 0.05), [1.1 + 0.25 * Math.sin(i * 5 + j * 3) ** 2, 1.08 + 0.2 * Math.sin(i * 5 + j * 3) ** 2, 0.98], [Math.cos(a) * r, -0.14 + j * 0.175 + (j ? 0 : s.y(Math.cos(a) * r, Math.sin(a) * r) * 0.5), Math.sin(a) * r], [0, H - a, 0]) }
    for (let i = 0; i < 6; i++) { const a = i * 1.1; s.stone(0.1, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.1, 0.45, MOSS) }
    o.plain(new THREE.CylinderGeometry(0.6, 0.6, 0.72, 24, 1, true), 0x2b2723, [0, 0.2, 0]); o.plain(new THREE.CircleGeometry(0.6, 24).rotateX(-H), open || moved ? 0x0a161c : HOLE, [0, 0.24, 0]) // the ground inside does not show
    const lid = () => { const g = new THREE.CylinderGeometry(0.92, 0.88, 0.13, 26, 2), a = g.attributes.position!, uv = g.attributes.uv!; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), k = 1 + 0.06 * Math.sin(Math.atan2(z, x) * 3) + 0.03 * Math.sin(Math.atan2(z, x) * 7); a.setXYZ(i, x * k, a.getY(i) + 0.02 * Math.sin(x * 5) * Math.cos(z * 4), z * k); uv.setXY(i, x, z) } g.computeVertexNormals(); return g }
    if (open) {
      o.put('stone', lid(), [1.28, 1.24, 1.12], [1.2, 0.36 + s.y(1.3, 0.2) * 0.5, 0.15], [0.05, 0, -1.1])
      o.pole([-0.72, 0.54, 0.1], [-0.35, 0.6, 0.05], 0.012, [1.7, 1.4, 0.95]); o.pole([-0.35, 0.6, 0.05], [-0.3, 0.3, 0.05], 0.012, [1.7, 1.4, 0.95])
      o.plain(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 14, 1, true), 0x6b4a2c, [-0.3, 0.3, 0.05])
    } else o.put('stone', lid(), [1.28, 1.24, 1.12], [moved ? 0.24 : 0, 0.63, 0], [0, 0.3, 0.02])
  },
  'painted rock'(s, o_) {
    const { o } = s, g = new THREE.SphereGeometry(1, 40, 26), a = g.attributes.position!, uv = g.attributes.uv!, n = o_.n * 9
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = (p4(x) + p4(y) + p4(z)) ** -0.25, X = x * k * ROCK[0], Y = y * k * ROCK[1], Z = z * k * ROCK[2]; a.setXYZ(i, X, Y, Z + rough(X, Y, n) * z * k); uv.setXY(i, X + Z, Y) }
    g.computeVertexNormals(); o.at(turned([0, 0.82, -0.1], [0, 0, 0]), () => o.put('stone', g, [1.42, 1.3, 1.12], [0, 0, 0], [0, 0, 0], false, 0))
    for (const [u, v, r] of [[-1.25, 0.15, 0.32], [1.2, 0.05, 0.38], [0.9, -0.55, 0.3], [-0.6, -0.6, 0.34]] as const) s.stone(r, u, v, 0.25, 0.7)
    for (let i = 0; i < 5; i++) s.stone(0.13, -1.1 + i * 0.55, 0.42 + 0.06 * (i % 2), 0.1, 0.45, MOSS)
  },
  'wooden chest'(s, _o, did) {
    const { o } = s, open = did('open') > 0, W = 0.86, D = 0.5, wood: V3 = [0.95, 0.68, 0.46], band = 0x33291f
    o.at(turned([0, -0.02, 0], [0.03, 0, -0.03]), () => {
      for (const v of [-1, 1]) for (let i = 0; i < 2; i++) o.board(W, 0.18, 0.03, [0, 0.12 + i * 0.185, (v * (D - 0.03)) / 2], wood)
      for (const u of [-1, 1]) for (let i = 0; i < 2; i++) o.board(0.03, 0.18, D - 0.06, [(u * (W - 0.03)) / 2, 0.12 + i * 0.185, 0], wood)
      o.board(W - 0.06, 0.03, D - 0.06, [0, 0.05, 0], [0.4, 0.3, 0.22])
      for (const u of [-1, 1]) for (const v of [-1, 1]) { o.plain(new THREE.BoxGeometry(0.075, 0.38, 0.012), band, [u * (W / 2 - 0.035), 0.21, v * (D / 2 + 0.004)]); o.plain(new THREE.BoxGeometry(0.012, 0.38, 0.075), band, [u * (W / 2 + 0.004), 0.21, v * (D / 2 - 0.035)]) }
      o.plain(new THREE.BoxGeometry(0.12, 0.13, 0.016), band, [0, 0.31, D / 2 + 0.006]); o.plain(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 10), HOLE, [0, 0.315, D / 2 + 0.016], [H, 0, 0]); o.plain(new THREE.BoxGeometry(0.012, 0.035, 0.004), HOLE, [0, 0.297, D / 2 + 0.016])
      if (open) for (let i = 0; i < 9; i++) { const a = i * 2.4; o.thatch(0.15, 0.2, [-0.27 + i * 0.068 - Math.sin(a) * 0.1, 0.085 + 0.012 * (i % 3), -Math.cos(a) * 0.1], [-H, 0, a], [0xb3a05a, 0x9c9148, 0xc4ae6a], 11) }
      o.at(turned([0, 0.4, -D / 2], [open ? -1.95 : 0, 0, 0]), () => { // the lid turns round its back edge
        for (let i = 0; i < 6; i++) { const t = ((i + 0.5) / 6) * Math.PI, R = D / 2; o.board(W + 0.02, 0.024, 0.142, [0, Math.sin(t) * R * 0.62, R - Math.cos(t) * -R], wood, [-Math.atan2(Math.cos(t) * 0.62, Math.sin(t)) * -1, 0, 0]) }
        for (const u of [-1, 1]) { o.plain(new THREE.CircleGeometry(D / 2, 18, 0, Math.PI).scale(1, 0.62, 1), 0x3d2a1a, [(u * W) / 2, 0, D / 2], [0, H, 0]); for (let i = 0; i < 8; i++) { const e = (k: number): V3 => [u * (W / 2 - 0.05), Math.sin((k / 8) * Math.PI) * (D / 2 + 0.018) * 0.64, D / 2 - Math.cos((k / 8) * Math.PI) * (D / 2 + 0.018)], a = e(i), b = e(i + 1); o.plain(new THREE.BoxGeometry(0.06, 0.01, Math.hypot(b[1] - a[1], b[2] - a[2]) * 1.1), band, [a[0], (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [-Math.atan2(b[1] - a[1], b[2] - a[2]), 0, 0]) } }
        if (did('blows') && !open) o.plain(new THREE.BoxGeometry(0.42, 0.006, 0.012), HOLE, [0.08, D * 0.325, D / 2 + 0.04], [0, 0.35, 0.04])
      })
    })
  },
  'marked tree'() {},
  'marked stone'(s, _o, did) {
    const { o } = s
    s.patch(0.72, 0.03, 0x5a4630)
    if (did('open')) {
      o.put('stone', block(1.0, 0.24, 0.9, 3, 0.1), [1.15, 1.12, 1.02], [-0.15, s.y(0, -0.55) + 0.06, -0.62], [-0.5, 0.2, 0])
      o.plain(new THREE.CircleGeometry(0.2, 18).rotateX(-H), HOLE, [0, 0.055, 0.1]); for (let i = 0; i < 5; i++) o.bark(0.12, 0.13, [Math.cos(i * 1.257) * 0.2, 0.07, 0.1 + Math.sin(i * 1.257) * 0.2], [0, H - i * 1.257, 0], [0.95, 0.68, 0.5], false)
      for (let i = 0; i < 6; i++) o.stone(0.06, [0.3 + 0.1 * Math.sin(i * 3), 0.07, 0.25 - i * 0.07], 0.6, [0.62, 0.44, 0.3], false)
    } else o.put('stone', block(1.0, 0.24, 0.9, 3, 0.1), [1.15, 1.12, 1.02], [0, -0.02, 0], [0, 0.2, 0])
    for (let i = 0; i < 4; i++) s.stone(0.1, Math.cos(i * 1.7 + 0.5) * 0.62, Math.sin(i * 1.7 + 0.5) * 0.6, 0.1, 0.5, i % 2 ? MOSS : GREY)
  },
  'stone pile'(s, _o, did) {
    const n = did('flat stone') ? 4 : 7
    for (let i = 0; i < 7; i++) { const a = i * 0.9; s.stone(0.24, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.4, 0.72) }
    for (let i = 0; i < n; i++) { const w = 0.62 - i * 0.075; s.o.put('stone', block(w, i > 3 ? 0.08 : 0.17, w * 0.8, i * 3, 0.05), [1.05 + 0.2 * (i % 3), 1.04 + 0.18 * (i % 3), 0.98], [0.03 * Math.sin(i * 4), 0.16 + (i < 4 ? i * 0.135 : 0.54 + (i - 4) * 0.068), 0.03 * Math.cos(i * 5)], [0, i * 1.3, 0]) }
    for (let i = 0; i < 4; i++) s.stone(0.11, Math.cos(i * 1.6) * 0.6, Math.sin(i * 1.6) * 0.6, 0.1, 0.5, MOSS)
  },
  'low mound'(s, _o, did) {
    const { o } = s
    if (!did('open')) { s.patch(1.05, 0.2, 0x83883f, 0, 0, 1.3); for (let i = 0; i < 90; i++) { const a = i * 2.4, r = 0.105 * Math.sqrt(i), x = Math.cos(a) * r * 1.3, z = Math.sin(a) * r; tuft(o, [x, s.y(x, z) + 0.23 * (1 - r * r) ** 1.2 - 0.02, z], i) } return }
    s.patch(0.95, 0.05, EARTH, 0, 0, 1.3); s.patch(0.4, 0.075, HOLE, 0, 0.05, 1.35)
    for (let i = 0; i < 16; i++) { const a = i * 0.42 + 2.6, r = 0.72 + 0.08 * Math.sin(i * 3); s.patch(0.24, 0.15, i % 2 ? EARTH : 0x5a432a, Math.cos(a) * r * 1.25, Math.sin(a) * r) }
    o.board(0.42, 0.02, 0.12, [0.72, s.y(0.7, 0.55) + 0.12, 0.5], [0.75, 0.62, 0.5], [0.1, 0.5, 0.1]); o.board(0.26, 0.02, 0.12, [0.5, s.y(0.5, 0.7) + 0.1, 0.72], [0.75, 0.62, 0.5], [0, -0.4, 0])
  },
  'small den'(s, _o, did) {
    const { o } = s
    const hill = (u: number, v: number): V3 => { const a = u * 6.2832, r = v * 1.02, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 0.4; return [x, s.y(x, z) + 0.6 * Math.max(0, 1 - v * v) ** 0.8 * (1 + 0.12 * v * Math.sin(a * 4)) - 0.03, z] }
    o.put('stone', sheet(30, 10, hill, { su: 5, sv: 1 }), [0.6, 0.7, 0.36], [0, 0, 0], [0, 0, 0], false, 0)
    for (let i = 0; i < 70; i++) { const [x, y, z] = hill((i * 0.618) % 1, 0.98 * Math.sqrt((i + 0.5) / 70)); if (z < 0.1 || Math.abs(x) > 0.5) tuft(o, [x, y, z], i) }
    o.plain(new THREE.SphereGeometry(0.24, 18, 12).scale(1, 0.9, 0.5), HOLE, [0, 0.2, 0.36], [-0.35, 0, 0])
    root(o, Array.from({ length: 10 }, (_, k): V3 => { const t = -0.25 + (k / 9) * 3.65; return [Math.cos(t) * 0.29, 0.12 + Math.sin(t) * 0.29, 0.44 - 0.16 * Math.sin(t)] }), 0.052, [0.9, 0.72, 0.55])
    for (const [u, l] of [[-0.3, 0.8], [0.32, 0.95], [-0.5, 0.5]] as const) root(o, [[u, 0.3, 0.2], [u * 1.5, 0.2, 0.3 + l * 0.2], [u * 1.7, s.y(u * 1.7, l * 0.7) + 0.05, l * 0.72], [u * 2.3, s.y(u * 2.3, l) - 0.05, l]], 0.042, [0.9, 0.72, 0.55])
    s.patch(0.42, 0.05, 0x5f4a30, 0, 0.62)
    for (let i = 0; i < 5; i++) o.stone(0.14, [Math.cos(i * 1.3 + 3) * 0.55, 0.42, -0.4 + Math.sin(i * 1.3 + 3) * 0.4], 0.4, MOSS, false)
    if (!did('open')) o.plain(new THREE.SphereGeometry(0.022, 8, 6), 0xd8cfae, [0.05, 0.1, 0.47])
  },
  'grass hollow'(s, _o, did) {
    const { o } = s
    s.patch(0.62, 0.0, 0x716a34)
    for (let i = 0; i < 26; i++) { const a = i * 0.2417, r = 0.42 + 0.16 * (i % 3) / 2; o.thatch(0.16, 0.42, [Math.cos(a) * r, s.y(Math.cos(a) * r, Math.sin(a) * r) + 0.07 + 0.02 * (i % 3), Math.sin(a) * r], [-H, 0, a + 0.3], [0x8a9a44, 0xa39c50, 0x74863a, 0xb0a560], 9) }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = did('open') ? 0.36 + 0.03 * i : 0.09 * Math.sqrt(i); feather(o, [Math.cos(a) * r, s.y(Math.cos(a) * r, Math.sin(a) * r) + 0.045, Math.sin(a) * r], a * 1.7, 0.16 + 0.03 * (i % 4), PLUMES[i % 4]!) }
    if (!did('open')) o.plain(new THREE.SphereGeometry(0.05, 10, 7).scale(1.2, 0.5, 1), 0x7a4a3a, [0.05, 0.04, 0.02])
  },
}
/** Where the small hidden thing shows a little: in the directions of the place. */
const HID: Record<string, V3> = { 'old boat': [0.45, 0.42, 0.42], 'standing stones': [0, 0.03, -2.45], 'old stump': [0.12, 0.08, 0.62], 'old fireplace': [-0.14, 0.09, 0.12], 'hollow tree': [-0.22, 0.42, 0.42], 'broken cart': [-0.3, 0.33, 0.56], 'old well': [0.18, 0.31, 0.86], 'stone pile': [0.05, 0.12, 0.6] }

/** Small things of these places, for the ground and for his paw. A little larger than real ones, so that one sees them. */
function small(id: string, m: Record<Kind, THREE.Material>): THREE.Group {
  const { what, square, more } = partsOfId(id), o = new Parts(hash(id)), g = new THREE.Group(), rod = (r: number, l: number, n = 8) => new THREE.CylinderGeometry(r, r, l, n), iron = 0x3b322b
  o.begin({ id, craft: 1 }, new THREE.Matrix4())
  if (what === 'key') { o.plain(new THREE.TorusGeometry(0.036, 0.009, 7, 20), iron, [0, 0.01, -0.075], [H, 0, 0]); o.plain(rod(0.009, 0.15), iron, [0, 0.01, 0.035], [H, 0, 0]); for (const z of [0.075, 0.1]) o.plain(new THREE.BoxGeometry(0.036, 0.009, 0.012), iron, [0.022, 0.01, z]) }
  else if (what === 'plate') {
    const from = Number(more) * 2.094, ring = new THREE.LatheGeometry([[0, 0.004], [0.09, 0.006], [0.15, 0.022], [0.15, 0.028], [0.09, 0.013], [0, 0.011]].map(([x, y]) => new THREE.Vector2(x!, y!)), 14, from + 0.03, 2.03)
    ring.translate(-Math.sin(from + 1.05) * 0.08, 0, -Math.cos(from + 1.05) * 0.08); o.plain(ring, 0xe9e6da)
    for (const r of [0.137, 0.112]) { const line = new THREE.TorusGeometry(r, 0.0022, 4, 14, 1.98).rotateX(-H).rotateY(from - H + 0.05); line.translate(-Math.sin(from + 1.05) * 0.08, r * 0.17 + 0.001, -Math.cos(from + 1.05) * 0.08); o.plain(line, 0x2c4f9a) }
    o.plain(new THREE.BoxGeometry(0.05, 0.002, 0.007), 0x2c4f9a, [0, 0.013, 0], [0, from, 0]); o.plain(new THREE.BoxGeometry(0.007, 0.002, 0.05), 0x2c4f9a, [0, 0.013, 0], [0, from + (more === '2' ? 0 : 0.7), 0])
  }
  else if (what === 'bag') { o.plain(new THREE.LatheGeometry([[0, 0], [0.05, 0.005], [0.075, 0.045], [0.06, 0.09], [0.022, 0.115], [0.034, 0.145], [0.03, 0.146], [0.016, 0.116]].map(([x, y]) => new THREE.Vector2(x!, y!)), 16), 0x8d8779); o.plain(new THREE.TorusGeometry(0.023, 0.005, 5, 16), PETALS[flowerOf(square)], [0, 0.115, 0], [H, 0, 0]) }
  else if (what === 'picture') {
    const at = (p: V3, r: V3, l: number) => o.board(l, 0.02, 0.018, p, DARK, r), n = pictureOf(square), sky = [0xa9c6d8, 0xb8cfdc, 0xc9b48c, 0x9fc3da, 0xd7dde2, 0x8c7a62][n]!, land = [0x6f8a48, 0x5f8a3c, 0x8a5a36, 0x3f6f96, 0xeef0f2, 0x5a4636][n]!, spot = [0x9a4a32, 0xf4f1ea, 0x3d63b0, 0xf4f1ea, 0x2a2626, 0xe0b08c][n]!
    at([0, 0.01, -0.07], [0, 0, 0], 0.2); at([0, 0.01, 0.07], [0, 0, 0], 0.2); at([-0.09, 0.01, 0], [0, H, 0], 0.15); at([0.09, 0.01, 0], [0, H, 0], 0.15)
    o.plain(new THREE.BoxGeometry(0.17, 0.006, 0.07), sky, [0, 0.008, -0.03]); o.plain(new THREE.BoxGeometry(0.17, 0.006, 0.065), land, [0, 0.008, 0.035]); o.plain(new THREE.SphereGeometry(0.02, 10, 7).scale(1.2, 0.2, 1), spot, [0.01, 0.012, 0.008]); o.plain(new THREE.SphereGeometry(0.009, 8, 6).scale(1, 0.4, 1.6), spot, [-0.04, 0.012, -0.012])
  }
  else if (what === 'cloth') for (let i = 0; i < 4; i++) { o.plain(sheet(8, 6, (u, v) => [(u - 0.5) * 0.3, 0.012 + i * 0.019 + 0.006 * Math.sin(u * 7 + i) * Math.cos(v * 5), (v - 0.5) * 0.21], { back: true }), i % 2 ? 0x6b4327 : 0x9a2f26); o.plain(rod(0.009, 0.21), i % 2 ? 0x6b4327 : 0x9a2f26, [0.15, 0.012 + i * 0.019, 0], [H, 0, 0]) }
  else if (what === 'flute') { o.plain(rod(0.013, 0.3, 12), 0x4a2c18, [0, 0.014, 0], [H, 0, 0]); for (let i = 0; i < 6; i++) o.plain(rod(0.0045, 0.003), HOLE, [0, 0.0275, -0.05 + i * 0.027]); o.plain(new THREE.BoxGeometry(0.009, 0.003, 0.014), HOLE, [0, 0.0275, -0.115]); for (const z of [-0.135, 0.13]) o.plain(new THREE.TorusGeometry(0.0135, 0.002, 5, 16), 0xb99a5a, [0, 0.014, z]) }
  else if (what === 'button') { o.plain(rod(0.032, 0.009, 22), 0xc9a94e, [0, 0.006, 0]); o.plain(new THREE.TorusGeometry(0.028, 0.004, 6, 22), 0xe2c56a, [0, 0.011, 0], [H, 0, 0]) }
  else if (what === 'glass') o.stone(0.036, [0, 0.014, 0], 0.4, [0.25, 0.85, 0.5], false)
  else o.plain(new THREE.TorusGeometry(0.015, 0.0095, 9, 18), 0xc02a22, [0, 0.01, 0], [H, 0, 0])
  o.into(g, m)
  return g
}

/** All of it, round the camera. */
export class OldPlaces {
  root = new THREE.Group()
  /** With "cart" the old cart has a round slice of wood as its wheel, as he is told. */
  slices = false
  /** The shadows must be drawn again. */
  changed = 0
  #m: Record<Kind, THREE.Material>
  #cave: THREE.BufferGeometry
  #wall: THREE.BufferGeometry | null = null
  #sets = new Map<string, Set>()
  #squares: Square[] = []
  #smoke: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]
  #prints: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  #printed = ''

  #bark: Trees['bark']

  constructor(materials: Record<Kind, THREE.Material>, cave: THREE.BufferGeometry, bark: Trees['bark']) {
    this.#m = materials; this.#cave = cave; this.#bark = bark
    // A column of smoke that is always turned to the camera. It bends with the wind and ends in the haze.
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: air.time, h: air.haze, y: air.year, k: { value: 0 } },
      vertexShader: 'varying vec2 u;varying float d;uniform vec4 y;uniform float t;void main(){u=uv;vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.);vec3 w=(viewMatrix*vec4(1.,0.,.4,0.)).xyz;c.xyz+=w*uv.y*uv.y*(3.+7.*y.z);c.x+=position.x*(.22+uv.y*1.5);d=length(c.xyz);gl_Position=projectionMatrix*c;}',
      fragmentShader: `varying vec2 u;varying float d;uniform float t,k;uniform vec3 h;float q(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(q(i),q(i+vec2(1,0)),f.x),mix(q(i+vec2(0,1)),q(i+vec2(1,1)),f.x),f.y);}
        void main(){float s=mod(t,900.),x=u.x*2.-1.+.35*(n(vec2(u.y*5.-s*.12,3.))-.5)*(.3+u.y),w=n(vec2(x*1.6,u.y*7.-s*.35))*.6+n(vec2(x*4.,u.y*17.-s*.7))*.4;
        float a=smoothstep(1.,.1,abs(x))*smoothstep(.12,.75,w)*smoothstep(0.,.04,u.y)*pow(1.-u.y,1.3);gl_FragColor=vec4(mix(h*1.5+.06,h,smoothstep(20.,150.,d)),a*k*.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    })
    this.#smoke = Array.from({ length: SMOKES }, () => { const a = new THREE.Mesh(new THREE.PlaneGeometry(2, 17, 1, 14).translate(0, 8.5, 0), m.clone()); a.material.uniforms.t = air.time; a.material.uniforms.h = air.haze; a.material.uniforms.y = air.year; a.visible = false; a.frustumCulled = false; a.renderOrder = 4; a.layers.set(NO_MIRROR); this.root.add(a); return a })
    const map = new THREE.CanvasTexture(footprint())
    this.#prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2).rotateX(-H), material({ map, color: 0x1a130c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }) as THREE.MeshStandardMaterial, PRINTS)
    this.#prints.count = 0; this.#prints.frustumCulled = false; this.#prints.layers.set(NO_MIRROR); this.#prints.receiveShadow = true; this.root.add(this.#prints)
  }

  /** A small thing, or undefined when it is not one of these. */
  thing(id: string): THREE.Object3D | undefined { return isOld(id) ? small(id, this.#m) : undefined }

  /** A picture that lies on a surface. */
  #decal(out: Out, g: THREE.BufferGeometry, c: HTMLCanvasElement, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) {
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
    const mesh = new THREE.Mesh(g, material({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }))
    mesh.position.set(...p); mesh.rotation.set(...r); mesh.receiveShadow = true; out.on.add(mesh); out.decals.push({ mesh, map })
  }
  #drop(s: Out) { s.on.removeFromParent(); s.on.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }); for (const d of s.decals) { d.map.dispose(); (d.mesh.material as THREE.Material).dispose() } }

  /** The wall at the back of a cave as a surface for paint: rays from its middle meet the rock. All caves have the same form. */
  #back(): THREE.BufferGeometry {
    if (this.#wall) return this.#wall
    const rock = new THREE.Mesh(this.#cave, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3(); rock.updateMatrixWorld()
    return (this.#wall = sheet(26, 10, (u, v) => {
      const a = Math.PI + (0.5 - u) * 1.9
      from.set(0, 0.42 + 0.85 * v, 0.2); to.set(Math.sin(a), 0.02, Math.cos(a)).normalize(); ray.set(from, to)
      const d = Math.max(0.4, (ray.intersectObject(rock)[0]?.distance ?? 1.8) - 0.018)
      return [from.x + to.x * d, from.y + to.y * d, from.z + to.z * d]
    }))
  }
  #turnUv(g: THREE.BufferGeometry) { const uv = g.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); return g } // sheet() has the length of a board first

  #place(o: Old, old: Olden | undefined, now: Now): Out {
    const out: Out = { on: new THREE.Group(), decals: [] }, turn = Math.atan2(o.out[0], o.out[1]), s = new Site(o.id, o.at, turn), story = this.#squares.find(q => q.key === o.of)?.story, did = (w: string) => old?.did[`${o.id}/${w}`] ?? 0, y = ground(...o.at)
    if (o.name === 'broken cart' && this.slices) { const c = oldCart(o.id, did('board') > 0, !did('pole')); c.rotation.y += turn; out.on.add(c) }
    else LOOK[o.name]!(s, o, did, story)
    if (story?.hides.includes(o.id) && !did('hid') && HID[o.name]) { const [u, h, v] = HID[o.name]!; s.o.plain(new THREE.BoxGeometry(0.09, 0.012, 0.045), story.kind === 'plate' ? 0xe9e6da : 0x3b322b, [u, h + s.y(u, v), v], [0.5, 0.4, 0.3]) }
    s.o.into(out.on, this.#m)
    out.on.position.set(o.at[0], y, o.at[1])
    const put = (g: THREE.BufferGeometry, c: HTMLCanvasElement) => this.#decal(out, g.applyMatrix4(new THREE.Matrix4().makeRotationY(turn)), c)
    if (o.name === 'painted rock') { const n = o.n * 9; put(this.#turnUv(sheet(30, 22, (u, v) => { const x = (u - 0.5) * 2.1, yy = (v - 0.5) * 1.55 + 0.06; return [x, 0.82 + yy, -0.1 + rockFront(x, yy, n) + 0.012] })), onRock(story, Math.floor(o.n * 1e6), old?.marks?.[o.id] ?? [], now)) }
    if (o.name === 'wooden chest' && story) put(new THREE.PlaneGeometry(0.15, 0.15).translate(0.2, 0.22, 0.268), cutSign(signLines(story.sign)))
    if (o.name === 'marked stone' && !did('open')) put(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-H).translate(0, 0.232, 0), cutSign(CUTS))
    return out
  }
  #trail(square: Square, story: Story): Out {
    const out: Out = { on: new THREE.Group(), decals: [] }, end = square.all.find(o => o.id === story.end)!, at = story.trail[0]!
    if (story.kind === 'feathers') {
      const s = new Site(`trail ${square.key}`, at), all = [...story.trail, end.at]
      for (let i = 0; i + 1 < all.length; i++) for (let k = 0; k < 4; k++) { const [a, b] = [all[i]!, all[i + 1]!], t = k / 4, w = i * 4 + k, x = a[0] + (b[0] - a[0]) * t + 0.4 * Math.sin(w * 2.3) - at[0], z = a[1] + (b[1] - a[1]) * t + 0.4 * Math.cos(w * 3.1) - at[1]; for (let q = 0; q < (k ? 1 : 3); q++) feather(s.o, [x + 0.13 * q, s.low(x, z) + 0.06, z + 0.09 * Math.sin(q * 3)], w * 1.9 + q, 0.17 + 0.03 * (w % 4), PLUMES[(w + q) % 4]!, 0.25) }
      s.o.into(out.on, this.#m); out.on.position.set(at[0], ground(...at), at[1])
    } else if (story.kind === 'marks') {
      // Cuts in the bark on the side where he comes from, and a line under them to the next one.
      const all = [...story.trail, end.at], c = cutSign([...CUTS.map(l => l.map((v, i) => (i % 2 ? v * 0.62 : v))), [0.12, 0.86, 0.9, 0.86], [0.9, 0.86, 0.76, 0.76], [0.9, 0.86, 0.76, 0.96]], 256, '#c39a63', '#1a120b')
      story.trail.forEach(([x, z], i) => {
        const tree = treesNear(x, z, 0.5)[0], next = all[i + 1]!, way = Math.atan2(next[0] - x, next[1] - z), y = ground(x, z) - ground(...at), bark = tree && this.#bark(tree)
        if (!bark) return
        for (const side of [1, -1]) { // left and right of the side where he comes from, and the line points round the trunk to the next one
          const turn = way - side * 2.25, middle = bark(turn, 0.95, 0); if (middle === undefined) continue
          const wide = Math.min(0.42, middle * 1.5), dx = Math.sin(turn), dz = Math.cos(turn)
          let last = middle
          const g = sheet(8, 10, (u, v) => { const a = (u - 0.5) * wide, h = 0.72 + 0.5 * v, r = bark(turn, h, a); last = (r !== undefined && Math.abs(r - middle) < 0.12 ? r : last) + 0; return [x - at[0] + dx * (last + 0.012) + dz * a, y + h, z - at[1] + dz * (last + 0.012) - dx * a] })
          const uv = this.#turnUv(g).attributes.uv!; if (side < 0) for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k))
          this.#decal(out, g, c)
        }
      })
      out.on.position.set(at[0], ground(...at), at[1])
    }
    return out
  }
  #paintings(c: Cave, n: number, old: Olden | undefined, id: string, now: Now): Out {
    const out: Out = { on: new THREE.Group(), decals: [] }
    this.#decal(out, this.#turnUv(this.#back().clone()), onCave(n, old?.marks?.[id] ?? [], now)); out.on.position.set(c.x, c.y, c.z); out.on.rotation.y = caveTurn(c)
    return out
  }
  #flower(f: NonNullable<Olden['flowers']>[number], up: number): Out {
    const out: Out = { on: new THREE.Group(), decals: [] }, s = new Site(`flower ${f.at}`, [f.x, f.z]), { o } = s, open = up >= 1
    s.patch(0.4, 0.02, 0x4f3b25)
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, r = 0.1 * Math.sqrt(i), x = Math.cos(a) * r, z = Math.sin(a) * r, h = (0.2 + 0.09 * ((i * 0.618) % 1)) * (0.25 + 0.75 * up), y = s.low(x, z), bend = 0.03 * Math.sin(i * 3)
      o.plain(new THREE.CylinderGeometry(0.004, 0.006, h, 5), 0x4f7a34, [x, y + h / 2, z], [bend, 0, bend])
      o.leaves(4, k => ({ p: [x + Math.cos(k * 1.6 + i) * 0.03, y + h * (0.2 + 0.12 * k), z + Math.sin(k * 1.6 + i) * 0.03], r: [0.7, -k * 1.6 - i + H, 0], s: 0.07 + 0.05 * up }), [0x5a8a3c, 0x6c9a44], false)
      if (!open) { if (up > 0.6) o.plain(new THREE.SphereGeometry(0.014, 7, 5).scale(1, 1.5, 1), 0x7f9a4c, [x, y + h, z]); continue }
      for (let k = 0; k < 6; k++) o.plain(new THREE.SphereGeometry(0.021, 7, 5).scale(1.25, 0.25, 0.75), PETALS[f.colour], [x + Math.cos(k * 1.047) * 0.024, y + h + 0.004, z + Math.sin(k * 1.047) * 0.024], [0, -k * 1.047, 0.35])
      o.plain(new THREE.SphereGeometry(0.011, 8, 6), f.colour === 'yellow' ? 0x6b4a1c : 0xe8c23a, [x, y + h + 0.008, z])
    }
    o.into(out.on, this.#m); out.on.position.set(f.x, ground(f.x, f.z), f.z)
    return out
  }

  update(s: State, now: number, camera: THREE.Camera, all = false) {
    const { x, z } = camera.position, old = s.seen.old, a = s.activity
    const squares = all ? squaresNear(x, z, SEEN) : squaresReady(x, z, SEEN)
    if (squares.length !== this.#squares.length || squares.some((q, i) => q !== this.#squares[i])) this.#squares = squares
    const drawing = s.drew?.on === 'rock' ? s.drawings.at(-1) : undefined, points = drawing?.strokes.reduce((n, q) => n + q.points.length / 2, 0) ?? 0, part = a.kind === 'draw' ? Math.max(0, Math.min(1, (now - a.start) / (a.until - a.start))) : 1, left = part < 1 ? Math.floor(part * points) : Infinity
    const drawsAt = (px: number, pz: number): Now => (drawing && s.drew && Math.hypot(s.drew.x - px, s.drew.z - pz) < 1.7 ? { d: drawing, left } : undefined), marked = (id: string, d: Now) => `${old?.marks?.[id]?.map(m => m.at).join() ?? ''}${d ? `,${d.d.at}/${d.left}` : ''}`
    // What there is, and how each looks.
    const want = new Map<string, { key: string; x: number; z: number; far: number; make: () => Out }>()
    for (const q of this.#squares) {
      for (const o of q.all) {
        const d = Math.hypot(o.at[0] - x, o.at[1] - z), far = Math.min(SEEN, 40 + 45 * LOOKS[o.name][0]); if (d > far + 15 || o.name === 'marked tree') continue
        const drawn = o.name === 'painted rock' ? drawsAt(...o.at) : undefined, did = old ? Object.entries(old.did).filter(([k]) => k.startsWith(`${o.id}/`)).map(([k, v]) => k.slice(o.id.length) + (/loose|moved|blows/.test(k) ? v : '')).join() : ''
        want.set(o.id, { key: did + marked(o.id, drawn) + (this.slices && o.name === 'broken cart' ? ' slice' : ''), x: o.at[0], z: o.at[1], far, make: () => this.#place(o, old, drawn) })
      }
      if (q.story && (q.story.kind === 'feathers' || q.story.kind === 'marks')) { const [tx, tz] = q.story.trail[1]!; if (Math.hypot(tx - x, tz - z) < 75) want.set(`trail ${q.key}`, { key: '', x: tx, z: tz, far: 60, make: () => this.#trail(q, q.story!) }) }
    }
    for (const c of terrain().cavesNear(x, z, 30)) { const n = drawnIn(c), id = `${Math.floor(c.x / 48)},${Math.floor(c.z / 48)}:cave`, drawn = drawsAt(c.x, c.z); if (n !== undefined || old?.marks?.[id] || drawn) want.set(id, { key: marked(id, drawn), x: c.x, z: c.z, far: 30, make: () => this.#paintings(c, n ?? 0, old, id, drawn) }) }
    for (const f of old?.flowers ?? []) if (Math.hypot(f.x - x, f.z - z) < 60) { const up = Math.floor(flowersUp(f, now) * 6) / 6; want.set(`flower ${f.at}`, { key: String(up), x: f.x, z: f.z, far: 45, make: () => this.#flower(f, up) }) }
    let made = 0
    for (const [id, w] of want) { // one new place in each frame
      const had = this.#sets.get(id)
      if (had?.key === w.key || (!all && made && !had)) continue
      const out = w.make(); if (had) this.#drop(had)
      this.#sets.set(id, { ...out, key: w.key, x: w.x, z: w.z, far: w.far }); this.root.add(out.on); this.changed++; made++
    }
    for (const [id, set] of this.#sets) if (!want.has(id)) { this.#drop(set); this.#sets.delete(id) } else {
      const d = Math.hypot(set.x - x, set.z - z); set.on.visible = d < set.far
      for (const p of set.decals) p.mesh.visible = d < NEAR
    }
    this.#smokes(s, now, x, z); this.#steps(s, now, x, z)
  }
  #smokes(s: State, now: number, x: number, z: number) {
    const fires = this.#squares.flatMap(q => q.all.filter(o => o.name === 'old fireplace')).map(o => ({ o, k: smokeAt(o, now, s, Math.hypot(o.at[0] - x, o.at[1] - z)) })).filter(f => f.k > 0)
    this.#smoke.forEach((m, i) => { const f = fires[i]; m.visible = !!f; if (f) { m.position.set(f.o.at[0], ground(...f.o.at) + 0.1, f.o.at[1]); m.material.uniforms.k!.value = f.k } })
  }
  /** Footprints near the camera, when the ground is wet or white. */
  #steps(s: State, now: number, x: number, z: number) {
    const k = printsAt(now, s), m = this.#prints, near = this.#squares.filter(q => q.story?.kind === 'tracks' && q.story.trail.some(p => Math.hypot(p[0] - x, p[1] - z) < 50))
    m.visible = k > 0.05 && near.length > 0
    if (!m.visible) return
    m.material.opacity = 0.8 * Math.min(1, k * 1.2)
    const key = near.map(q => q.key).join('|') + Math.round(x / 8) + ',' + Math.round(z / 8)
    if (key === this.#printed) return
    this.#printed = key
    const all: [number, number, number][] = []
    for (const q of near) { const line = [...q.story!.trail, q.all.find(o => o.id === q.story!.end)!.at]; let n = 0; for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i]!, line[i + 1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (let d = 0; d < l - (i + 2 === line.length ? 0.9 : 0); d += 0.27, n++) { const side = (n % 2 ? 0.065 : -0.065) + 0.12 * Math.sin((d / l) * Math.PI) * Math.sin(i * 2 + 1) * 3; all.push([a[0] + dx * d - dz * side, a[1] + dz * d + dx * side, Math.atan2(dx, dz)]) } } }
    for (let i = all.length; i--;) if (ground(all[i]![0], all[i]![1]) < WATER + 0.03) all.splice(i, 1) // none in the water
    all.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), N = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1)
    m.count = Math.min(PRINTS, all.length)
    for (let i = 0; i < m.count; i++) { const [px, pz, turn] = all[i]!, e = 0.1; N.set(ground(px - e, pz) - ground(px + e, pz), 2 * e, ground(px, pz - e) - ground(px, pz + e)).normalize(); Q.setFromUnitVectors(UP, N).multiply(T.setFromAxisAngle(UP, turn + Math.PI)); m.setMatrixAt(i, M.compose(new THREE.Vector3(px, ground(px, pz) + 0.012, pz), Q, one)) }
    m.instanceMatrix.needsUpdate = true
  }

  /** His own things and these places together: no grass grows through them. */
  #bare: { of: Bare; squares: Square[]; all: Bare } | null = null
  clear(his: Bare): Bare {
    if (this.#bare?.of === his && this.#bare.squares === this.#squares) return this.#bare.all
    const spots: { x: number; z: number; r: number }[] = [], paths: { x: number; z: number; r: number }[] = []
    for (const q of this.#squares) {
      for (const o of q.all) { if (o.name === 'standing stones') spots.push(...o.solids.map(c => ({ x: c.x, z: c.z, r: c.r * 0.9 }))); else if (o.name !== 'marked tree') spots.push({ x: o.at[0], z: o.at[1], r: Math.min(1.35, wideOf(o.name) * 0.72) }) }
      if (q.story?.kind === 'tracks') { const line = [...q.story.trail, q.all.find(o => o.id === q.story!.end)!.at]; for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i]!, line[i + 1]!], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5); for (let k = 0; k < n; k++) { const side = 0.36 * Math.sin((k / n) * Math.PI) * Math.sin(i * 2 + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); paths.push({ x: a[0] + ((b[0] - a[0]) * k) / n - ((b[1] - a[1]) / l) * side, z: a[1] + ((b[1] - a[1]) * k) / n + ((b[0] - a[0]) / l) * side, r: 0.2 }) } } }
    }
    const list = [...spots, ...paths], key = `|${this.#squares.map(q => q.key).join('|')}`, cells = new Map<string, typeof list>()
    for (const c of list) for (let i = Math.floor((c.x - c.r) / 4); i <= Math.floor((c.x + c.r) / 4); i++) for (let j = Math.floor((c.z - c.r) / 4); j <= Math.floor((c.z + c.r) / 4); j++) { const k = `${i},${j}`, l = cells.get(k); if (l) l.push(c); else cells.set(k, [c]) }
    const all: Bare = { key: his.key + key, where: his.where + key, near: [...his.near, ...list], at: (x, z) => his.at(x, z) || (cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`)?.some(c => Math.hypot(c.x - x, c.z - z) < c.r) ?? false) }
    this.#bare = { of: his, squares: this.#squares, all }
    return all
  }
}
