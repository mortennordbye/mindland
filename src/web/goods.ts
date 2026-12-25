import * as THREE from 'three'
import type { Goods } from '../shared/made.ts'
import { OVER } from '../shared/clothes.ts'
import { stuff } from '../shared/craft.ts'
import { clothPiece } from './clothes.ts'
import { kindPiece, sizeOf } from './newkind.ts'
import { BARK, DARK, GREY, LIGHT, turned, type Parts, type V3 } from './parts.ts'

export const LEAF = [0x6f7a2c, 0x8a7a30, 0x5d6a28, 0x9a6c30, 0x77632a], FROND = [0x4c6b24, 0x5f7f2c, 0x3f5c20, 0x71803a], STRAW = [0xb3a05a, 0x9c9148, 0xc4ae6a, 0x8f8a44], REED = [0xa9985a, 0x8f8a4e, 0xbfa870]
const H = Math.PI / 2, ball = (r: number, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b), rod = (a: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(a, b, h, n)
const turnedPot = (s: number) => new THREE.LatheGeometry([[0, 0], [0.09, 0.005], [0.14, 0.06], [0.15, 0.13], [0.12, 0.2], [0.135, 0.22], [0.12, 0.22], [0.1, 0.2], [0.13, 0.13], [0.08, 0.03], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x! * s, y! * s)), 18)
/** A frond: a stem with small leaves on both sides, bent down at its end. */
function frond(o: Parts, l: number, colours: number[]) {
  o.leaves(18, i => { const t = i / 18, s = i % 2 ? 1 : -1, w = 0.13 * Math.sin(0.3 + t * 2.6); return { p: [s * w * 0.55, 0.05 + 0.1 * Math.sin(t * 2.6), (t - 0.5) * l], r: [0.2, s * 1.15, s * 0.2], s: w * 1.35 } }, colours, false)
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
    if (j % 3) { const [x, y, z] = at(1); for (let i = 0; i < 5; i++) o.plain(ball(0.0085 - 0.0008 * i, 6, 5), i % 2 ? 0x9a7fc8 : 0xb096d8, [x - 0.012 + i * 0.0085, y + 0.004 * Math.sin(i * 2.4), z + 0.004 * Math.cos(i * 2.4)]) }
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
const DRY: Record<string, V3> = { fish: [1.15, 0.72, 0.42], herbs: [1.1, 0.98, 0.55], mushrooms: [0.95, 0.68, 0.45], berries: [0.75, 0.38, 0.42], fruit: [1.05, 0.5, 0.32] }
function one(o: Parts, what: string, i: number) {
  if (what[0] === '~') return kindPiece(o, what, i)
  switch (what) {
    case 'stick': o.branch(0.018, 0.75, [-0.37, 0.02, 0], BARK, [0, 0, -H]); break
    case 'pole': o.branch(0.042, 1.7, [-0.85, 0.045, 0], BARK, [0, 0, -H]); break
    case 'log': o.branch(0.095, 1.1, [-0.55, 0.095, 0], BARK, [0, 0, -H], 0); for (const s of [-1, 1]) o.plain(new THREE.CircleGeometry(s > 0 ? 0.079 : 0.093, 14), 0xc79a62, [s * 0.552, 0.095, 0], [0, s * H, 0]); break
    case 'board': o.board(0.95, 0.028, 0.15, [0, 0.015, 0], LIGHT); break
    case 'leaves': o.leaves(16, () => ({ p: [o.rr(-0.16, 0.16), o.rr(0.01, 0.1), o.rr(-0.16, 0.16)], r: [o.rr(-0.7, 0.7), o.rr(0, 6), o.rr(-0.7, 0.7)], s: 0.12 }), LEAF, false); break
    case 'fern': frond(o, 0.55, FROND); break
    case 'grass': case 'reed': o.thatch(0.1, what === 'reed' ? 0.95 : 0.55, [what === 'reed' ? -0.47 : -0.27, 0.03, 0], [-H, 0, H], what === 'reed' ? REED : [0x7f9a3c, 0x9aa04a, 0x6c8a34], 12); break
    case 'bark': o.bark(0.24, 0.5, [0, 0.012, 0], [-H, 0, H], [0.95, 0.68, 0.5], false); break
    case 'vine': case 'rope': { const c = what === 'rope' ? 0xb59a6c : 0x5d6b34; for (let j = 0; j < 3; j++) o.plain(new THREE.TorusGeometry(0.1 + j * 0.013, what === 'rope' ? 0.011 : 0.008, 5, 20), c, [0, 0.012 + j * 0.013, 0], [H, 0, j]); break }
    case 'stone': o.stone(0.1, [0, 0.055, 0]); break
    case 'flat stone': o.stone(0.13, [0, 0.03, 0], 0.28); break
    case 'flint': o.stone(0.07, [0, 0.035, 0], 0.6, [0.42, 0.42, 0.46], false); break
    case 'clay': case 'soft clay': o.stone(0.09, [0, 0.045, 0], 0.62, [1.15, 0.78, 0.52]); break
    case 'shavings': for (let j = 0; j < 11; j++) { const a = j * 2.4, q = 0.024 * Math.sqrt(j); curl(o, [Math.cos(a) * q, 0.05 - 0.4 * q, Math.sin(a) * q], [o.rr(-0.5, 0.5), o.rr(0, 6), 0], [0xe0bd85, 0xd2a86c, 0xecd0a0][j % 3]!) } break
    case 'resin': o.plain(ball(0.035), 0xd08a20, [0, 0.03, 0]); break
    case 'fruit': o.plain(ball(0.065, 14, 10), 0xa8231f, [0, 0.062, 0]); o.plain(rod(0.012, 0.007, 0.022, 6), 0x7a3a20, [0, 0.13, 0]); break
    case 'berries': for (let j = 0; j < 7; j++) o.plain(ball(0.016, 8, 6), j % 3 ? 0x7d1530 : 0x99203c, [Math.cos(j * 2.4) * 0.035, 0.016 + (j % 3) * 0.015, Math.sin(j * 2.4) * 0.035]); break
    case 'nuts': for (let j = 0; j < 5; j++) o.plain(ball(0.023, 8, 6), j % 2 ? 0x8a5a2e : 0xa06c38, [Math.cos(j * 2.4) * 0.04, 0.02, Math.sin(j * 2.4) * 0.04]); break
    case 'roots': for (let j = 0; j < 3; j++) o.plain(new THREE.ConeGeometry(0.026, 0.2, 7), 0xb08a5e, [0, 0.025, (j - 1) * 0.045], [0, j * 0.3, H]); break
    case 'mushrooms': for (let j = 0; j < 3; j++) { const x = Math.cos(j * 2.2) * 0.05, z = Math.sin(j * 2.2) * 0.05, h = 0.06 + 0.02 * j; o.plain(rod(0.011, 0.015, h), 0xe9dcc2, [x, h / 2, z]); o.plain(new THREE.SphereGeometry(0.04, 12, 7, 0, 6.284, 0, 1.6).scale(1, 0.75, 1), j % 2 ? 0xb5612c : 0xc7793a, [x, h, z]) } break
    case 'herbs': bunch(o); break
    case 'grubs': for (let j = 0; j < 3; j++) o.plain(ball(0.012, 6, 5), 0xe9dfc4, [(j - 1) * 0.017, 0.011, 0.005 * (j % 2)]); break
    case 'seeds': for (let j = 0; j < 10; j++) o.plain(ball(0.008, 5, 4), 0xc8ab6a, [Math.cos(j * 2.4) * 0.006 * j, 0.008, Math.sin(j * 2.4) * 0.006 * j]); break
    case 'fish': o.plain(ball(1, 14, 9).scale(0.15, 0.03, 0.045), 0x8a9aa0, [0, 0.03, 0]); o.plain(new THREE.ConeGeometry(0.05, 0.08, 4).scale(1, 1, 0.25), 0x74858c, [-0.17, 0.03, 0], [H, 0, -H]); o.plain(ball(0.008, 6, 5), 0x111111, [0.11, 0.045, 0.02]); break
    case 'sharp stone': o.stone(0.065, [0, 0.02, 0], 0.3, [0.5, 0.5, 0.54], false); break
    case 'old knife': o.plain(new THREE.BoxGeometry(0.13, 0.006, 0.026), 0x7d7f80, [0.075, 0.012, 0]); o.plain(new THREE.CapsuleGeometry(0.013, 0.08, 3, 8), 0x4a2f1c, [-0.045, 0.013, 0], [0, 0, H]); break
    case 'axe head': o.plain(axeHead(), 0x7a4526, [0, 0.028, 0], [H, 0, 0]); break
    case 'stone axe': tool(o, what, turned([-0.3, 0.03, 0], [0, 0, -H])); break
    case 'digging stick': case 'spear': tool(o, what, turned([-0.45, 0.03, 0], [0, 0, -H])); break
    case 'basket': {
      for (let j = 0; j < 7; j++) o.plain(new THREE.TorusGeometry(0.12 + 0.007 * j, 0.013, 5, 22), STRAW[j % 4]!, [0, 0.015 + j * 0.024, 0], [H, 0, 0])
      o.plain(new THREE.CircleGeometry(0.13, 18).rotateX(-H), 0x6b5a34, [0, 0.012, 0]); o.plain(new THREE.TorusGeometry(0.15, 0.009, 5, 18, Math.PI), 0x8a7438, [0, 0.17, 0]); break
    }
    case 'soft pot': o.plain(turnedPot(1), 0x7a5a42); break
    case 'dry pot': o.plain(turnedPot(1), 0xa98a6a); break
    case 'pot': o.plain(turnedPot(1), 0x8f4a2c); break
    case 'charcoal': o.stone(0.035, [0, 0.02, 0], 0.6, [0.1, 0.1, 0.1], false); break
    case 'berry colour': o.plain(ball(1, 12, 6).scale(0.05, 0.012, 0.05), 0x6d1230, [0, 0.01, 0]); break
    case 'carrots': o.plain(new THREE.ConeGeometry(0.025, 0.16, 9), 0xe2701f, [0, 0.026, 0], [0, 0, H]); o.plain(new THREE.ConeGeometry(0.02, 0.1, 5), 0x4f8a2e, [0.12, 0.03, 0], [0, 0, -H]); break
    case 'tomatoes': o.plain(ball(0.04, 12, 9), 0xd23a22, [0, 0.036, 0]); break
    case 'beans': for (let j = 0; j < 4; j++) o.plain(new THREE.CapsuleGeometry(0.01, 0.1, 3, 6), 0x86b84a, [0, 0.012, (j - 1.5) * 0.025], [0, j * 0.2, H]); break
    case 'pumpkins': o.plain(ball(0.11, 16, 10).scale(1, 0.78, 1), 0xdf7a1c, [0, 0.085, 0]); o.plain(rod(0.01, 0.016, 0.05, 6), 0x6a7a35, [0, 0.18, 0]); break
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
    if (what === 'stone axe') { o.branch(0.017, 0.62, [0, 0, 0], DARK); o.stone(0.085, [0.045, 0.52, 0], 0.55, [0.5, 0.5, 0.55], false); for (let j = 0; j < 4; j++) o.plain(new THREE.TorusGeometry(0.024, 0.006, 5, 12), 0xb59a6c, [0, 0.47 + j * 0.03, 0], [H + 0.3 * (j % 2 ? 1 : -1), 0, 0]) }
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
  let back = 0, side = 0, top = 0
  for (const [what, b] of kinds) {
    const n = Math.min(MOST[what] ?? 9, b.n)
    if (what[0] === '~') { // in the place of a small thing, and as large as it is
      const { size, high, loose, long } = sizeOf(what), wide = Math.max(1, size / 0.13), a = side++ * 2.4 + 0.6, r = kinds.length > 1 ? (held ? 0.075 : 0.18) * Math.sqrt(side) * close * Math.min(1.4, wide) : 0, x = Math.cos(a) * r, z = held ? Math.sin(a) * r * 0.6 + Math.max(0, back - 0.06) / 2 : -Math.abs(Math.sin(a) * r) - (back ? 0.12 : 0)
      if (loose) o.at(turned([x, held ? top : 0, z], [0, 0, 0]), () => kindPiece(o, what, 0, n))
      else for (let i = 0; i < n; i++) { const t = i * 2.4, q = long ? 0 : 0.5 * size * Math.sqrt(i) * close, up = high * (long ? i * 0.4 : Math.max(0, i - 2) * 0.5) + (held ? top : 0); o.at(turned([x + Math.cos(t) * q, up, z + Math.sin(t) * q + (long ? (i % 3 - 1) * 0.12 * size : 0)], [0, long ? 0 : t * 1.7, 0]), () => kindPiece(o, what, i)) }
    } else if (LONG.has(what)) {
      const w = what === 'log' ? 0.19 : what === 'board' ? 0.16 : what === 'pole' ? 0.09 : what === 'reed' ? 0.1 : 0.05, h = what === 'log' ? 0.165 : what === 'board' ? 0.03 : what === 'pole' ? 0.08 : what === 'reed' ? 0.05 : 0.035
      const row = Math.max(1, Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2))
      for (let i = 0, r = 0, k = 0; i < n; i++) { o.at(turned([o.rr(-0.04, 0.04), r * h, back + (k + r * 0.5) * w * close], [0, o.rr(-0.06, 0.06), 0]), () => one(o, what, i)); if (++k >= row - r) { r++; k = 0 }; top = Math.max(top, (r + 0.6) * h) }
      back += row * w * close + 0.06
    } else {
      const a = side++ * 2.4 + 0.6, r = kinds.length > 1 ? (held ? 0.075 : 0.24) * Math.sqrt(side) * close : 0, x = Math.cos(a) * r, z = held ? Math.sin(a) * r * 0.6 + Math.max(0, back - 0.06) / 2 : Math.abs(Math.sin(a) * r) * -1 - (back ? 0.12 : 0), big = ['leaves', 'fern', 'grass', 'bark', 'pumpkins', 'flat stone', 'basket', 'pot', 'dry pot', 'soft pot', 'cloth', 'pillow'].includes(what) || !!OVER[what]
      for (let i = 0; i < n; i++) { const t = i * 2.4, q = (big ? 0.085 : 0.055) * Math.sqrt(i) * close, up = (big ? 0.03 : 0.022) * Math.max(0, OVER[what] ? 2 * i : i - 3) * (what === 'basket' || what.endsWith('pot') ? 0 : 1) + (held ? top : 0); o.at(turned([x + Math.cos(t) * q, up, z + Math.sin(t) * q], [0, held && what === 'herbs' ? 0.25 * Math.sin(t) : t * 1.7, 0]), () => one(o, what, i)) }
    }
  }
}
export { one as piece }
