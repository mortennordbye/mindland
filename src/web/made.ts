import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { asMade, ground } from '../shared/land.ts'
import { HOUR } from '../shared/clock.ts'
import { stuff } from '../shared/craft.ts'
import { CROPS, deckY, design, done, HIGH, homesOf, HU, HV, level, outOf, partOf, ROPE, hash, standing, swingAngle, vesselOf, within, type Built, type Crop, type Home } from '../shared/made.ts'
import type { Drawing, Row, State } from '../shared/state.ts'
import { air, material, NO_MIRROR, tinted } from './garden.ts'
import { rolls } from '../shared/apart.ts'
import { goodsKey, heap, LEAF, piece, REED, STRAW } from './goods.ts'
import { kindSkin } from './newkind.ts'
import { Hearth, inPaw } from './hearth.ts'
import { covers, housePart, inColour, madeOf, shelterPart } from './home.ts'
import { BARK, DARK, LIGHT, lying, ONE, Parts, turned, UP, type Kind, type Made as Shapes, type V3 } from './parts.ts'
import { ownThing } from './own.ts'
import { filled, hung, line, pit, rack, stored, storehouse } from './keeps.ts'
import { hangsOn, inside, VESSELS } from '../shared/store.ts'
import { atWork, FRAME, frameParts, leaning, placeOf } from '../shared/work.ts'
import { paint } from './words.ts'

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), H = Math.PI / 2
const DOWN = 0.3 // legs go into the ground, for a slope
const FLAT = (of: string) => (stuff(of)?.flat ?? 0) >= 0.7 && !!stuff(of)?.stiff
/** A flat side of boards, of bark, or of round wood when he has nothing better. */
function top(o: Parts, b: Built, w: number, d: number, y: number, role = 'top') {
  inColour(o, b, role, () => {
  const of = madeOf(b, role)
  if (of === 'bark') for (let i = 0; i < Math.max(1, Math.round(w / 0.4)); i++) { const n = Math.max(1, Math.round(w / 0.4)); o.bark(w / n + 0.05, d, [-w / 2 + (i + 0.5) * (w / n), y, 0], [-H, 0, 0], undefined, false) }
  else if (FLAT(of) || !of) { const n = Math.max(2, Math.round(d / 0.16)); for (let i = 0; i < n; i++) o.board(w, 0.035, d / n - 0.01, [0, y, (i - (n - 1) / 2) * (d / n)]) }
  else { const r = of === 'log' ? 0.075 : of === 'pole' ? 0.036 : 0.02, n = Math.max(2, Math.round(d / (2 * r))); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (d / n); o.pole([-w / 2, y - r * 0.4, z], [w / 2, y - r * 0.4, z], r) } }
  })
}
/** Soft things that lie in a bed. */
function soft(o: Parts, of: string, w: number, d: number, y: number) {
  if (of === 'fern') return // copies of the real fern, see covers()
  if (of === 'grass' || of === 'reed') for (let i = 0; i < 16; i++) { const a = o.rr(0, 6.28); o.thatch(0.3, 0.5, [o.rr(-0.5, 0.5) * (w - 0.3) - Math.sin(a) * 0.2, y + 0.03 + i * 0.004, o.rr(-0.5, 0.5) * (d - 0.3) - Math.cos(a) * 0.2], [-H + 0.12, a, 0], of === 'reed' ? [0xa9985a, 0x8f8a4e] : [0xb3a05a, 0x9c9148, 0xc4ae6a], 12) }
  else for (let k = 0; k < 6; k++) o.leaves(40, () => { const x = o.rr(-1, 1), z = o.rr(-1, 1); return { p: [(x * w) / 2, y + 0.11 * Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z) * o.rnd() + 0.015, (z * d) / 2], r: [o.rr(-0.5, 0.5), o.rr(0, 6), o.rr(-0.5, 0.5)], s: 0.13 } }, LEAF)
}

/** A mat that he carries: strands in a roll along x, with a tie near each end. Loose leaves are an armful. */
function rolled(o: Parts, b: Built) {
  const of = madeOf(b, 'soft'), L = 0.7
  if (!rolls(b)) return heap(o, { [stuff(of) ? of : 'leaves']: { n: 9, old: 0, wet: 0 } }, 0.9, true)
  const tone = of === 'reed' ? REED : STRAW
  const sheet = new THREE.PlaneGeometry(L, 1, 1, 96), a = sheet.attributes.position!, TURNS = 4.2, at = (k: number) => { const w = k * TURNS * 6.283, r = 0.018 + 0.08 * k; return [0.11 + r * Math.sin(w), r * Math.cos(w)] as const }
  for (let i = 0; i < a.count; i++) { const [y, z] = at(a.getY(i) + 0.5); a.setXYZ(i, a.getX(i), y, z) }
  sheet.computeVertexNormals(); o.plain(sheet, tone[3 % tone.length]!)
  for (let i = 0; i < 150; i++) { const [y, z] = at(0.01 + (0.99 * i) / 150); o.plain(new THREE.CylinderGeometry(0.0045, 0.0045, L * o.rr(0.95, 1.05), 5), tone[Math.floor(o.rnd() * tone.length)]!, [o.rr(-0.01, 0.01), y, z], [0, o.rr(-0.02, 0.02), H]) } // the strands go along it, round and round
  for (let i = 0; i < 9; i++) o.plain(new THREE.TorusGeometry(0.093, 0.0035, 4, 26), tone[(i * 2) % tone.length]!, [(i - 4) * 0.075, 0.11, 0], [0, H, 0]) // and others go across them
  for (const s of [-1, 1]) o.plain(new THREE.TorusGeometry(0.097, 0.0075, 6, 26), 0x7a6236, [s * 0.2, 0.11, 0], [0, H, 0])
}

/** How high the edge of a hole is over its bottom, on the lower side of it. The heap of earth beside it does not count. */
const rim = (b: Built) => { const y = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ground(b.x + 1.12 * Math.cos(i * 0.785), b.z + 1.12 * Math.sin(i * 0.785))).sort((a, c) => a - c); return Math.max(0, y[3]! - ground(b.x, b.z)) }

/** The model of one thing. It stands on y 0 and looks to +z. */
function model(o: Parts, b: Built, rows: Row[] = [], house = false) {
  const D = design(b.what), w = D.w, d = D.d, c = 1 - b.craft, leg = (x: number, z: number, h: number, r = 0.034) => o.branch(r, h + DOWN, [x, -DOWN, z], BARK, [0, 0, (o.rnd() - 0.5) * 0.12 * c])
  const knots = (x: number, y: number, z: number) => o.plain(new THREE.TorusGeometry(0.046, 0.009, 5, 12), 0xb59a6c, [x, y, z], [H + 0.3, 0, 0.3])
  switch (b.what) {
    case 'own': ownThing(o, b); break
    case 'bench':
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.1), z * (d / 2 - 0.09), 0.27)
      for (const x of [-1, 1]) o.board(0.06, 0.05, d - 0.04, [x * (w / 2 - 0.1), 0.25, 0], DARK)
      top(o, b, w, d, 0.29)
      break
    case 'chair':
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.08), z * (d / 2 - 0.08), 0.27, 0.03)
      top(o, b, w - 0.02, d, 0.29)
      for (const x of [-1, 1]) o.branch(0.027, 0.5, [x * (w / 2 - 0.08), 0.27, -d / 2 + 0.04], BARK, [-0.16, 0, 0])
      for (let i = 0; i < 3; i++) o.branch(0.018, w, [-w / 2, 0.42 + i * 0.12, -d / 2 - 0.005 - i * 0.018], BARK, [0, 0, -H])
      break
    case 'table': case 'workbench': {
      const h = D.surface!, thick = b.what === 'workbench' ? 0.052 : 0.036
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.1), z * (d / 2 - 0.1), h - 0.03, thick)
      for (const x of [-1, 1]) o.pole([x * (w / 2 - 0.1), h - 0.07, -d / 2 + 0.04], [x * (w / 2 - 0.1), h - 0.07, d / 2 - 0.04], 0.028, DARK)
      if (b.what === 'workbench') o.pole([-w / 2 + 0.1, 0.15, 0], [w / 2 - 0.1, 0.15, 0], 0.03, DARK)
      top(o, b, w, d, h - 0.02)
      for (const x of [-1, 1]) knots(x * (w / 2 - 0.1), h - 0.09, d / 2 - 0.1)
      break
    }
    case 'shelf': {
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.05), z * (d / 2 - 0.05), D.surface! + 0.12, 0.026)
      for (const y of [0.12, 0.37, D.surface!]) top(o, b, w, d, y - 0.02)
      break
    }
    case 'drying rack': rack(o); break
    case 'line': line(o, b, house); break
    case 'cold pit': pit(o, b, rim(b)); break
    case 'storehouse': storehouse(o, b); break
    case 'box': {
      const side = madeOf(b, 'sides'), h = 0.42
      if (side === 'bark') for (const [x, z, a, l] of [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, H, d], [-w / 2, 0, -H, d]] as const) o.bark(l, h, [x, h / 2 + 0.03, z], [0, a, 0], undefined, false)
      else for (let i = 0; i < 3; i++) { const y = 0.1 + i * 0.14; for (const s of [-1, 1]) { o.board(w, 0.132, 0.03, [0, y, s * (d / 2 - 0.02)]); o.board(0.03, 0.132, d - 0.07, [s * (w / 2 - 0.02), y, 0]) } }
      for (const x of [-1, 1]) for (const z of [-1, 1]) o.branch(0.026, h + 0.05 + DOWN, [x * (w / 2 - 0.05), -DOWN, z * (d / 2 - 0.05)], DARK)
      for (let i = 0; i < 4; i++) o.board(w + 0.04, 0.026, d / 4 - 0.004, [0, h + 0.075, (i - 1.5) * (d / 4)], LIGHT)
      break
    }
    case 'bed': {
      const h = 0.24
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.06), z * (d / 2 - 0.06), x < 0 ? 0.55 : 0.4, 0.042)
      for (const z of [-1, 1]) o.pole([-w / 2, h - 0.04, z * (d / 2 - 0.05)], [w / 2, h - 0.04, z * (d / 2 - 0.05)], 0.042)
      for (let i = 0; i < 9; i++) o.pole([-w / 2 + 0.12 + i * ((w - 0.24) / 8), h, -d / 2 + 0.02], [-w / 2 + 0.12 + i * ((w - 0.24) / 8), h, d / 2 - 0.02], 0.026)
      o.pole([-w / 2 + 0.05, 0.47, -d / 2 + 0.02], [-w / 2 + 0.05, 0.47, d / 2 - 0.02], 0.028)
      inColour(o, b, 'soft', () => soft(o, madeOf(b, 'soft'), w - 0.16, d - 0.14, h + 0.02))
      break
    }
    case 'bed of leaves': inColour(o, b, 'soft', () => soft(o, madeOf(b, 'soft'), w, d, 0)); break
    case 'latrine': {
      const n = b.mix.screen ? 15 : 0
      o.plain(new THREE.CircleGeometry(0.27, 20).rotateX(-H), 0x0d0907, [0, 0.035, 0.1]); for (let i = 0; i < 12; i++) { const a = i * 0.524; o.stone(0.12, [Math.cos(a) * 0.36, 0.01, 0.1 + Math.sin(a) * 0.36], 0.45, [0.55, 0.4, 0.28], false) }
      for (const x of [-0.2, 0.2]) o.pole([x, 0.06, -0.3], [x, 0.06, 0.5], 0.045)
      for (let i = 0; i < n; i++) { const t = i / (n - 1), side = t < 0.3 ? -1 : t > 0.7 ? 1 : 0; o.branch(0.03, 1.25 + 0.1 * o.rnd() + DOWN, [side ? side * 0.56 : -0.56 + ((t - 0.3) / 0.4) * 1.12, -DOWN, side ? -0.5 + (side < 0 ? 0.3 - t : t - 0.7) * 2.6 : -0.52], BARK) }
      break
    }
    case 'garden bed': {
      const low = (x: number, z: number) => ground(...outOf(b, x, z)) - ground(b.x, b.z)
      for (let k = 0; k < 3; k++) {
        const wet = Math.round((rows[k]?.wet ?? 0) * 3) / 3, col = new THREE.Color(0x6a4630).lerp(new THREE.Color(0x24160d), wet * 0.6).getHex()
        for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.28, z = (k - 1) * 0.38, g = new THREE.SphereGeometry(1, 10, 6, 0, 6.284, 0, 1.6).scale(0.19, 0.12, 0.2); o.plain(g, col, [x, low(x, z) - 0.005, z]) }
      }
      for (let i = 0; i < 16; i++) { const a = i * 0.393; o.stone(0.085, [Math.cos(a) * 0.86, low(Math.cos(a) * 0.86, Math.sin(a) * 0.64) + 0.01, Math.sin(a) * 0.64], 0.6, [0.55, 0.4, 0.28], false) }
      break
    }
    case 'drawing board': {
      for (const s of [-1, 1]) o.pole([s * 0.42, -DOWN, 0.14], [s * 0.24, 1.42, -0.1], 0.027)
      o.pole([0, -DOWN * 0.6, -0.5], [0, 1.3, -0.08], 0.025); o.pole([-0.44, 0.5, 0.08], [0.44, 0.5, 0.08], 0.024, DARK)
      if (madeOf(b, 'top') === 'bark') o.bark(0.84, 0.64, [0, 0.87, 0.0], [-0.16, 0, 0], undefined, false); else for (let i = 0; i < 4; i++) o.board(0.84, 0.156, 0.022, [0, 0.62 + i * 0.16, 0.036 - i * 0.026], LIGHT, [-0.16, 0, 0])
      break
    }
    case 'fence':
      for (const x of [-1, 0, 1]) leg(x * (w / 2 - 0.07), 0, 0.66 + 0.05 * o.rnd(), 0.036)
      for (const y of [0.24, 0.5]) o.branch(0.025, w + 0.08, [-w / 2 - 0.04, y, 0.05], DARK, [0, 0, -H])
      for (let i = 0; i < 9; i++) o.branch(0.018, 0.62 + 0.1 * o.rnd(), [(i - 4) * 0.175, 0.04, 0.085], BARK, [0, 0, o.rr(-0.06, 0.06)])
      break
    case 'fish trap':
      for (let i = 0; i < 12; i++) { const a = i * 0.524; o.pole([Math.cos(a) * 0.19, 0.2 + Math.sin(a) * 0.19, 0.38], [Math.cos(a) * 0.07, 0.17 + Math.sin(a) * 0.07, -0.4], 0.01, [1.5, 1.2, 0.8]) }
      for (let i = 0; i < 6; i++) o.plain(new THREE.TorusGeometry(0.19 - i * 0.023, 0.012, 5, 18), 0x8a7438, [0, 0.2 - i * 0.005, 0.38 - i * 0.15])
      break
    case 'figure': {
      const of = madeOf(b, 'body'), n = Math.min(7, Math.max(3, b.mix.body?.n ?? 3))
      if (stuff(of)?.hard || (stuff(of)?.sticky ?? 0) > 0.5) for (let i = 0, y = 0; i < n; i++) { const r = 0.19 - i * 0.02; o.stone(r, [o.rr(-0.03, 0.03), y + r * 0.6, o.rr(-0.03, 0.03)], 0.68, of === 'clay' ? [1.15, 0.78, 0.52] : undefined); y += r * 1.22 }
      else for (let i = 0; i < n; i++) { const a = i * (6.28 / n); o.pole([Math.cos(a) * 0.24, -0.05, Math.sin(a) * 0.24], [Math.cos(a) * -0.08, 0.85 + 0.1 * o.rnd(), Math.sin(a) * -0.08], of === 'log' ? 0.07 : 0.03) }
      break
    }
    case 'bird house': {
      leg(0, 0, 1.25, 0.034)
      const y = 1.25
      o.board(0.25, 0.025, 0.25, [0, y, 0], DARK)
      for (const s of [-1, 1]) { o.board(0.022, 0.22, 0.19, [s * 0.1, y + 0.12, 0]); o.board(0.022, 0.21, 0.3, [s * 0.075, y + 0.3, 0], DARK, [0, 0, s * 0.85]) }
      for (const s of [-1, 1]) { o.board(0.2, 0.24, 0.02, [0, y + 0.12, s * 0.09]); o.board(0.12, 0.12, 0.02, [0, y + 0.25, s * 0.09], LIGHT, [0, 0, Math.PI / 4]) }
      o.plain(new THREE.CircleGeometry(0.032, 16), 0x140d08, [0, y + 0.16, 0.1035 + 0.01 * c]); o.branch(0.007, 0.06, [0, y + 0.09, 0.09], DARK, [Math.PI / 2, 0, 0])
      break
    }
    case 'lantern': {
      for (let i = 0; i < 5; i++) { const a = i * 1.257; o.stone(0.075, [Math.cos(a) * 0.09, 0.03, Math.sin(a) * 0.09]) }
      leg(0, 0, 0.98, 0.03)
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; o.pole([0, 0.86, 0], [Math.cos(a) * 0.085, 1.06, Math.sin(a) * 0.085], 0.012, DARK) }
      o.plain(new THREE.LatheGeometry([[0, 0], [0.05, 0.01], [0.09, 0.07], [0.08, 0.07], [0.04, 0.025], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x!, y!)), 12), 0x5b3d26, [0, 0.98, 0])
      o.plain(new THREE.ConeGeometry(0.035, 0.12, 9), 0xffffff, [0, 1.1, 0], [0, 0, 0], 'glow')
      break
    }
    case 'wind chime':
      for (let i = 0; i < 4; i++) { const a = i * 1.6; o.stone(0.07, [-0.22 + Math.cos(a) * 0.08, 0.03, Math.sin(a) * 0.08]) }
      leg(-0.22, 0, 1.45, 0.034); o.pole([-0.26, 1.38, 0], [0.24, 1.42, 0], 0.022); o.pole([-0.21, 1.16, 0], [0.04, 1.39, 0], 0.014)
      break
    case 'swing': case 'mailbox': break // see below
    case 'bridge': {
      const n = 24
      for (const x of [-1, 1]) for (let i = 0; i < 8; i++) { const v = (i - 3.5) * (d / 8), y0 = deckY(b, v - d / 16), y1 = deckY(b, v + d / 16); o.board(0.09, 0.11, d / 8 + 0.05, [x * 0.33, (y0 + y1) / 2 - 0.08, v], DARK, [-Math.atan2(y1 - y0, d / 8), 0, 0]) }
      for (let i = 0; i < n; i++) { const v = (i - (n - 1) / 2) * (d / n), y0 = deckY(b, v - 0.1), y1 = deckY(b, v + 0.1); o.board(0.86 + 0.05 * (o.rnd() - 0.5), 0.032, d / n - 0.022, [0, (y0 + y1) / 2 - 0.016, v], LIGHT, [-Math.atan2(y1 - y0, 0.2), 0, 0]) }
      for (const x of [-1, 1]) for (const v of [-d / 2 + 0.25, d / 2 - 0.25]) o.branch(0.04, 1, [x * 0.4, deckY(b, v) - 0.55, v], BARK)
      break
    }
    case 'sign':
      leg(-0.24, -0.02, 0.62, 0.034); leg(0.24, -0.02, 0.62, 0.034)
      o.board(w, 0.2, 0.03, [0, 0.62, 0.03]); o.board(w - 0.05, 0.17, 0.03, [0.01, 0.43, 0.03])
      break
    case 'flower box':
      for (const z of [-1, 1]) for (let i = 0; i < 2; i++) o.board(w, 0.11, 0.028, [0, 0.07 + i * 0.12, z * (d / 2 - 0.02)])
      for (const x of [-1, 1]) for (let i = 0; i < 2; i++) o.board(0.028, 0.11, d - 0.06, [x * (w / 2 - 0.03), 0.07 + i * 0.12, 0])
      for (const x of [-1, 1]) for (const z of [-1, 1]) o.board(0.05, 0.28 + DOWN, 0.05, [x * (w / 2), 0.13 - DOWN / 2, z * (d / 2)], DARK)
      o.plain(new THREE.BoxGeometry(w - 0.08, 0.05, d - 0.07), 0x2c1c11, [0, 0.2, 0])
      break
    case 'stone basin':
      for (let i = 0; i < 9; i++) { const a = i * 0.698; o.stone(0.13, [Math.cos(a) * 0.21, 0.08, Math.sin(a) * 0.21]); o.stone(0.105, [Math.cos(a + 0.35) * 0.23, 0.24, Math.sin(a + 0.35) * 0.23]) }
      o.plain(new THREE.CircleGeometry(0.22, 20).rotateX(-Math.PI / 2), 0x27505a, [0, 0.27, 0])
  }
}
const LAMP: V3 = [0, 1.1, 0], CHIME: V3 = [0.1, 1.38, 0], TUBES = 4

/** One plant of a crop, young or ripe. */
function crop(what: Crop, ripe: boolean) {
  const o = new Parts(hash(what)), leaf = (l: number, w: number, a: number, up: number, colour: number, y = 0) => {
    const g = new THREE.PlaneGeometry(w, l, 2, 3), p = g.attributes.position!
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / l + 0.5; p.setXYZ(i, p.getX(i) * Math.sin(0.25 + t * 2.7) * 1.1, t * l * Math.sin(up), t * l * Math.cos(up) + 0.03 * Math.sin(t * 3)) }
    g.computeVertexNormals(); o.plain(g, colour, [0, y, 0], [0, a, 0])
  }
  if (what === 'carrots') {
    for (let i = 0; i < 11; i++) { const a = i * 2.4; leaf(0.2 + 0.05 * Math.sin(i * 3), 0.035, a, 1.15 - (i % 3) * 0.17, i % 2 ? 0x4f8a2e : 0x6aa03c, 0.02) }
    if (ripe) o.plain(new THREE.ConeGeometry(0.036, 0.1, 10).rotateX(Math.PI), 0xe2701f, [0, 0, 0])
  } else if (what === 'tomatoes') {
    o.plain(new THREE.CylinderGeometry(0.006, 0.008, 0.46, 6), 0x9a7a4c, [0.02, 0.22, 0])
    for (let i = 0; i < 14; i++) leaf(0.13, 0.075, i * 2.4, 0.25 + 0.3 * Math.sin(i), i % 2 ? 0x3d7a2f : 0x4f8a38, 0.06 + i * 0.026)
    if (ripe) for (let i = 0; i < 6; i++) o.plain(new THREE.SphereGeometry(0.033, 12, 9), i % 3 ? 0xd23a22 : 0xe0632a, [Math.cos(i * 2.2) * 0.07, 0.12 + i * 0.045, Math.sin(i * 2.2) * 0.07])
  } else if (what === 'beans') {
    o.plain(new THREE.CylinderGeometry(0.006, 0.008, 0.6, 6), 0x9a7a4c, [0, 0.29, 0])
    for (let i = 0; i < 16; i++) leaf(0.1, 0.08, i * 2.1, 0.2, i % 2 ? 0x5a9a3a : 0x6fae45, 0.05 + i * 0.033)
    if (ripe) for (let i = 0; i < 8; i++) o.plain(new THREE.CapsuleGeometry(0.009, 0.1, 3, 6), 0x86b84a, [Math.cos(i * 2.7) * 0.05, 0.14 + i * 0.05, Math.sin(i * 2.7) * 0.05], [0, 0, 0.2 * Math.sin(i)])
  } else {
    for (let i = 0; i < 8; i++) leaf(0.17, 0.17, i * 0.8, 0.5 + 0.2 * Math.sin(i * 2), i % 2 ? 0x44782f : 0x568c3a, 0.02)
    if (ripe) { const g = new THREE.SphereGeometry(0.095, 24, 14), p = g.attributes.position!; for (let i = 0; i < p.count; i++) { const k = 1 - 0.09 * Math.abs(Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 4.5)) ** 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.78, p.getZ(i) * k) } g.computeVertexNormals(); o.plain(g, 0xdf7a1c, [0.05, 0.07, 0.05]); o.plain(new THREE.CylinderGeometry(0.01, 0.016, 0.05, 7), 0x6a7a35, [0.05, 0.15, 0.05]) }
  }
  return o.merged('plain')!
}

type Flower = (name: string) => { g: THREE.BufferGeometry; m: THREE.Material }[]
type One = { id: string; key: string; make: (all: Parts) => void; front?: boolean }
type Set = { key: string; all: THREE.Group; front: THREE.Group; home?: Home }
/** How much of a part is done now, with the work that he does at this moment. */
export const doneNow = (b: Built, a: State['activity'], now: number) => (b.what === 'roof' && b.left === b.work && !b.mix.cover ? 0.07 /* only its wood lies there */ : a.kind === 'work' && a.id === b.id && b.work ? 1 - Math.max(0, b.left - (Math.max(0, Math.min(now, a.until) - a.start) / HOUR) * a.rate) / b.work : done(b))

/** How high the ground is where a thing is, for its key. Nothing on ground that he did not change. */
const lifted = (o: { x: number; z: number }) => { const by = ground(o.x, o.z) - asMade(() => ground(o.x, o.z)); return by ? `^${by.toFixed(2)}` : '' }
/** Everything that he makes and uses with his paws. Each home, all other things and all heaps are some meshes, one for each material, and are made again only when they look different. */
export class Made {
  root = new THREE.Group()
  hearth: Hearth
  #m: Record<Kind, THREE.Material>
  #sets = new Map<string, Set>()
  #carried = new THREE.Group()
  #load = { key: '', on: new THREE.Group() }
  #last: { built: Built[] | null; heaps: unknown; at: number; rows: string } = { built: null, heaps: null, at: 0, rows: '' }
  #tubes: THREE.InstancedMesh
  #chimes: Built[] = []
  #swings: { b: Built; mesh: THREE.Group }[] = []
  #flowers: THREE.InstancedMesh[]
  #ferns: THREE.InstancedMesh[]
  #lamps: THREE.Vector3[] = []
  #halo: THREE.Points
  #light = new THREE.PointLight(0xffa552, 0, 6.5, 1.5)
  #atlas = document.createElement('canvas')
  #writing: THREE.CanvasTexture
  #signs: THREE.Mesh | null = null
  #signM: THREE.Material
  #flower: Flower
  #rows: { mesh: THREE.InstancedMesh; key: string }[] = []
  #crops = new Map<string, THREE.BufferGeometry>()
  #page: { mesh: THREE.Mesh; at: HTMLCanvasElement; map: THREE.CanvasTexture; shown: string }
  #papers: { mesh: THREE.Mesh; at: HTMLCanvasElement; map: THREE.CanvasTexture; shown: string }[]
  #built: Built[] = []
  #text = false // something lies open on his table
  #hold: Record<string, THREE.Group>
  /** Where the grass is gone, and a word that changes with it. */
  bare = { key: '', where: '', at: (_x: number, _z: number) => false as boolean, near: [] as { x: number; z: number; r: number }[] }
  get materials() { return this.#m }
  /** For the paw: a bowl. */
  tools: Record<'eat', THREE.Group>
  /** The things have changed: the shadows must be drawn again. */
  changed = 0

  constructor(flower: Flower) {
    const wood = tinted('rough_wood', 1, 1, 1), stone = tinted('grey_plaster', 1, 1, 1)
    wood.vertexColors = stone.vertexColors = true; wood.side = THREE.FrontSide
    this.#m = { wood, stone, plain: material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 }, { through: 0.25 }), glow: new THREE.MeshBasicMaterial(), kind: kindSkin(false), clear: kindSkin(true) }
    this.#flower = flower
    this.hearth = new Hearth(this.#m)
    this.root.add(this.#carried, this.#load.on, this.#light, this.hearth.root)

    const o = new Parts(8); o.plain(new THREE.CylinderGeometry(0.003, 0.003, 1, 4).translate(0, -0.5, 0), 0xb59a6c); o.plain(new THREE.SphereGeometry(1, 8, 6).scale(0.034, 0.12, 0.012).translate(0, -1.05, 0), 0x8d9297)
    this.#tubes = new THREE.InstancedMesh(o.merged('plain')!, this.#m.plain, 30 * TUBES)
    this.#flowers = (['flower_ursinia', 'periwinkle_plant'] as const).map(n => { const f = flower(n)[0]!, a = new THREE.InstancedMesh(f.g, f.m, 30 * 4); a.castShadow = true; return a })
    this.#ferns = flower('fern_02').map(f => { const a = new THREE.InstancedMesh(f.g, f.m, 640); a.castShadow = true; a.setColorAt(0, new THREE.Color(1, 1, 1)); return a })
    for (const a of [this.#tubes, ...this.#flowers, ...this.#ferns]) { a.count = 0; a.visible = false; a.frustumCulled = false; a.receiveShadow = true; a.layers.set(NO_MIRROR); this.root.add(a) }
    const dot = document.createElement('canvas'), x = dot.getContext('2d')!
    dot.width = dot.height = 64
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.2, '#777'); g.addColorStop(0.5, '#1c1c1c'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64)
    this.#halo = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), color: 0xff9a48, size: 1.9, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    this.#halo.visible = false; this.root.add(this.#halo)
    this.#atlas.width = 1024; this.#atlas.height = 2048
    this.#writing = new THREE.CanvasTexture(this.#atlas); this.#writing.colorSpace = THREE.SRGBColorSpace; this.#writing.anisotropy = 4
    this.#signM = new THREE.MeshStandardMaterial({ map: this.#writing, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })

    // The open text on his table, and the drawings: on the board or on a piece of bark, and on his wall.
    const sheet = (w: number, h: number, px: number, py: number) => { const at = document.createElement('canvas'); at.width = px; at.height = py; const map = new THREE.CanvasTexture(at); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const mesh = this.#mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 1, side: THREE.DoubleSide }), this.root); mesh.visible = false; return { mesh, at, map, shown: '' } }
    this.#page = sheet(0.2, 0.27, 256, 340); this.#page.mesh.geometry.rotateX(-H)
    this.#papers = [sheet(0.76, 0.57, 800, 600), ...Array.from({ length: 5 }, () => sheet(0.5, 0.375, 800, 600))]

    this.#hold = Object.fromEntries(['stone axe', 'digging stick', 'spear', 'stone', 'pen'].map(k => [k, inPaw(k, this.#m)]))
    this.root.add(...Object.values(this.#hold))
    const bowl = new Parts(3), eat = new THREE.Group()
    bowl.plain(new THREE.LatheGeometry([[0, 0], [0.07, 0.01], [0.13, 0.08], [0.12, 0.08], [0.06, 0.03], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x!, y!)), 20), 0x6d3f28); bowl.plain(new THREE.CircleGeometry(0.115, 18).rotateX(-H), 0xc77a35, [0, 0.066, 0]); bowl.into(eat, this.#m); eat.visible = false
    this.tools = { eat }
  }

  #mesh(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D) { const a = new THREE.Mesh(g, m); a.castShadow = a.receiveShadow = true; to.add(a); return a }
  #base(b: Built) { return new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.what === 'bridge' ? 0 : b.what === 'fish trap' ? Math.max(ground(b.x, b.z), -0.68) : standing(this.#built, b.x, b.z), b.z), new THREE.Quaternion().setFromAxisAngle(UP, b.turn), ONE) }

  /** A bed of leaves or a mat has no legs: it follows the ground. */
  #lies(b: Built) { const y = standing(this.#built, b.x, b.z); return (x: number, z: number) => standing(this.#built, x, z) - y }

  /** Many things in one group. Only a thing that looks new is made again, so a large home does not stop the picture when one thing changes. front: it goes away when he is in his house. */
  #many(id: string, list: One[], more: string, home?: Home) {
    const had = this.#ones.get(id), has = new Map<string, { key: string; parts: Shapes }>()
    if (!this.#set(id, list.map(o => o.key).join('|') + more, (all, front) => {
      for (const o of list) {
        const key = o.key + more, was = had?.get(o.id)
        let parts = was?.key === key ? was.parts : undefined
        if (!parts) { const one = new Parts(1); o.make(one); parts = one.all() }
        has.set(o.id, { key, parts }); (o.front ? front : all).add(parts)
      }
    }, home)) return
    this.#ones.set(id, has)
    // The graphics card has the group now, and the single things are kept here. So the group itself is not kept twice.
    const { all, front } = this.#sets.get(id)!
    for (const m of [...all.children, ...front.children]) for (const a of Object.values((m as THREE.Mesh).geometry.attributes)) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = new Float32Array(0) })
  }
  #ones = new Map<string, Map<string, { key: string; parts: Shapes }>>()

  /** One group of meshes, made again when its key is new. */
  #set(id: string, key: string, make: (all: Parts, front: Parts) => void, home?: Home) {
    const was = this.#sets.get(id)
    if (was?.key === key) return false
    if (was) this.#drop(was)
    const s: Set = { key, all: new THREE.Group(), front: new THREE.Group(), ...(home && { home }) }, all = new Parts(1), front = new Parts(1)
    make(all, front); all.into(s.all, this.#m); front.into(s.front, this.#m)
    this.root.add(s.all, s.front); this.#sets.set(id, s); this.changed++
    return true
  }
  #drop(s: Set) { for (const g of [s.all, s.front]) { g.removeFromParent(); g.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) } }
  /** He changed the ground: what stands or lies on it is looked at again. */
  again() { this.#last.built = null }
  #look(b: Built, far: number) { return `${b.id}${b.side ?? ''}${lifted(b)},${b.x.toFixed(2)},${b.z.toFixed(2)},${b.turn.toFixed(2)},${b.what === 'frame' ? `${frameParts(b, far)}/${leaning(b)}` : Math.ceil(far * 14)},${Math.round(b.wear * 5)},${Object.values(b.mix).map(m => m.of + Math.round((9 * m.has) / m.need) + (m.parts && b.what === 'own' ? b.how + JSON.stringify(m.parts) : '')).join('.')},${b.words ?? ''}` }

  /** Makes what looks different now. */
  #make(s: State, now: number) {
    const a = s.activity, up = s.built.filter(b => !b.held), things = up.filter(b => !b.site), homes = homesOf(up), far = (b: Built) => doneNow(b, a, now), ids = new Set<string>()
    this.#built = up
    for (const h of homes) {
      const id = `home ${h.id}`, base = new THREE.Matrix4().compose(new THREE.Vector3(h.x, h.kind === 'house' ? level(h) : ground(h.x, h.z), h.z), new THREE.Quaternion().setFromAxisAngle(UP, h.turn), ONE)
      ids.add(id)
      this.#many(id, h.parts.map(p => ({ id: p.id, key: this.#look(p, far(p)), front: h.kind === 'house' && (p.what === 'door' || (p.what === 'wall' && p.side === 'front')), make: o => { o.begin(p, base, p.what === 'frame' ? (frameParts(p, far(p)) - 0.5) / (FRAME.posts + leaning(p)) : far(p)); if (h.kind === 'house') housePart(o, p, h); else shelterPart(o, p, h) } })), h.parts.map(p => p.what + (p.side ?? '')).join(), h)
    }
    const inHouse = (b: Built) => homes.some(h => h.kind === 'house' && within(h, b.x, b.z)), rowsOf = (b: Built) => { const i = things.filter(o => o.what === 'garden bed').indexOf(b); return s.rows.slice(i * 3, i * 3 + 3) }, levels = homes.map(h => done(partOf(h, 'floor') ?? { work: 1, left: 1 } as Built) > 0.5).join()
    // What he works on now changes often, so it is a group of its own.
    const works = a.kind === 'work' ? things.find(b => b.id === a.id) : undefined, one = (b: Built) => ({ id: b.id, key: this.#look(b, far(b)) + (b.what === 'garden bed' ? rowsOf(b).map(r => Math.round((r?.wet ?? 0) * 3)).join('') : ''), make: (all: Parts) => { all.begin(b, this.#base(b), far(b)); if (b.what === 'bed of leaves') all.lies = this.#lies(b); model(all, b, rowsOf(b), inHouse(b)) } })
    ids.add('things').add('work')
    this.#many('things', things.filter(b => b !== works).map(one), levels)
    this.#many('work', works ? [one(works)] : [], levels)
    ids.add('heaps')
    const kept = (h: State['heaps'][number]) => (h.in ? things.find(b => b.id === h.in && (b.what === 'shelf' || b.what === 'cold pit' || b.what === 'storehouse' || hangsOn(b))) : undefined)
    this.#many('heaps', s.heaps.map(h => ({ id: h.id, key: `${h.id}${h.in ?? ''}${vesselOf(h) ?? ''}${kept(h)?.turn.toFixed(2) ?? ''}${h.x.toFixed(1)},${h.z.toFixed(1)}${lifted(h)},${goodsKey(h.has)}`, make: all => {
      const b = kept(h)
      if (h.in && !b) return // in a box or a basket one does not see it
      if (!b) { all.begin({ id: h.id, craft: 1 }, new THREE.Matrix4().compose(new THREE.Vector3(h.x, standing(up, h.x, h.z), h.z), lying(up, h.x, h.z, hash(h.id) % 6, 0.35), ONE)); const v = vesselOf(h), goods = inside(h); return v ? filled(all, goods, v, Object.entries(goods).reduce((n, [k, g]) => n + stuff(k).kg * g.n, 0) / VESSELS[v]!.kg) : heap(all, h.has) }
      all.begin({ id: h.id, craft: 1 }, this.#base(b))
      if (hangsOn(b)) return hung(all, h.has, b, inHouse(b))
      if (b.what === 'storehouse') return stored(all, h.has)
      if (b.what === 'cold pit') return all.at(turned([0, 0.02, 0.42], [0, 0, 0]), () => heap(all, h.has, 0.8))
      Object.entries(h.has).slice(0, 10).forEach(([what, g], i) => { for (let n = 0; n < Math.min(8, g.n); n++) all.at(turned([-0.42 + (i % 5) * 0.21 + (n % 2) * 0.07, [0.13, 0.38][Math.floor(i / 5)]! + (n % 4 > 1 ? 0.05 : 0), -0.06 + (n % 2) * 0.1 + (n > 3 ? 0.05 : 0)], [0, H + n, 0]).scale(new THREE.Vector3(0.55, 0.55, 0.55)), () => piece(all, what, n)) })
    } })), levels)
    for (const [id, set] of this.#sets) if (!ids.has(id)) { this.#drop(set); this.#sets.delete(id); this.#ones.delete(id); this.changed++ }

    const key = this.#sets.get('things')!.key + this.#sets.get('work')!.key + homes.map(h => this.#sets.get(`home ${h.id}`)!.key).join() + s.fires.map(f => f.id).join() + this.#sets.get('heaps')!.key
    if (key === this.bare.key) return
    // What follows the things: ferns, lamps, chimes, signs, flowers, and the roofs for the rain and the snow.
    let n = 0
    const tone = new THREE.Color()
    for (const b of up) {
      const role = b.what === 'cover' ? 'cover' : b.what === 'bed' || b.what === 'bed of leaves' ? 'soft' : '', h = b.site ? homes.find(h => h.id === b.site) : undefined
      if (!role || madeOf(b, role) !== 'fern') continue
      let seed = (hash(b.id) % 2147483646) + 1, i = 0
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, base = this.#base(b).multiply(new THREE.Matrix4().makeTranslation(0, b.what === 'bed' ? 0.27 : 0, 0)), all = b.what === 'cover' ? 150 : 34, show = far(b)
      covers(b, h, rnd, (p, [tip, turn], size, thin) => {
        if (n >= 640 || i++ >= all * show || (i * 0.618034) % 1 < b.wear * 0.75) return
        M.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(E.set(tip, 0, 0)).multiply(Q.setFromAxisAngle(UP, turn)), new THREE.Vector3(1, thin, 1).multiplyScalar(size)).premultiply(base)
        tone.setRGB(1 + 0.5 * b.wear, 0.9 - 0.25 * b.wear, 0.75 - 0.3 * b.wear)
        if (b.what === 'bed of leaves') { const [x, z] = outOf(b, p[0], p[2]); M.premultiply(new THREE.Matrix4().makeTranslation(0, this.#lies(b)(x, z), 0)) }
        for (const f of this.#ferns) { f.setMatrixAt(n, M); f.setColorAt(n, tone) }
        n++
      })
    }
    for (const f of this.#ferns) { f.count = n; f.visible = n > 0; f.instanceMatrix.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true }
    for (const w of this.#swings) { w.mesh.removeFromParent(); w.mesh.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }
    if (this.#signs) { this.#signs.removeFromParent(); this.#signs.geometry.dispose(); this.#signs = null }
    const whole = things.filter(b => b.left <= 0)
    this.#lamps = whole.filter(b => b.what === 'lantern').map(b => new THREE.Vector3(...LAMP).applyMatrix4(this.#base(b)))
    this.#swings = whole.filter(b => b.what === 'swing').map(b => { const mesh = this.#swing(b); this.root.add(mesh); return { b, mesh } })
    this.#halo.geometry.dispose(); this.#halo.geometry = new THREE.BufferGeometry().setFromPoints(this.#lamps)
    this.#chimes = whole.filter(b => b.what === 'wind chime')
    this.#tubes.count = this.#chimes.length * TUBES; this.#tubes.visible = this.#tubes.count > 0
    const boxes = whole.filter(b => b.what === 'flower box').slice(0, 30)
    this.#flowers.forEach((a, k) => {
      a.count = boxes.length * 4; a.visible = a.count > 0
      boxes.forEach((b, i) => { for (let j = 0; j < 4; j++) { const p = new THREE.Vector3(-0.33 + j * 0.21 + k * 0.05, 0.2, k ? 0.07 : -0.06).applyMatrix4(this.#base(b)), s = [2, 1.5][k]! * (0.85 + 0.12 * Math.sin(j * 5 + i)); a.setMatrixAt(i * 4 + j, M.compose(p, Q.setFromAxisAngle(UP, j * 1.9 + k + i), new THREE.Vector3(s, s, s))) } })
      a.instanceMatrix.needsUpdate = true
    })
    this.#write(whole.filter(b => b.what === 'sign'))
    const roofs = homes.map(h => { const on = (p?: Built) => (p ? Math.max(0, Math.min(1, far(p) * 1.15 - 0.15 - p.wear * 0.5)) : 0); return h.kind === 'house' ? { h, y: level(h), l: on(partOf(h, 'roof', 'left')), r: on(partOf(h, 'roof', 'right')), low: 0 } : { h, y: ground(h.x, h.z), l: on(partOf(h, 'cover')), r: on(partOf(h, 'cover')), low: 1 } }).filter(r => r.l + r.r > 0).slice(0, 4)
    for (let i = 0; i < 4; i++) { const r = roofs[i]; air.roofs.value[i]!.set(r?.h.x ?? 0, r?.h.z ?? 0, Math.cos(r?.h.turn ?? 0), Math.sin(r?.h.turn ?? 0)); air.caps.value[i]!.set(r?.y ?? -99, r?.l ?? 0, r?.r ?? 0, r?.low ?? 0) }
    const small = things.filter(b => !['swing', 'bridge', 'fish trap', 'line', 'cold pit'].includes(b.what)), loose = s.heaps.filter(h => !h.in)
    this.bare = {
      key, where: [...homes.map(h => `${h.kind},${h.x},${h.z},${h.turn},${h.parts.some(p => p.what === 'floor')}`), ...small.map(b => `${b.what},${b.x},${b.z},${b.turn}`), ...s.fires.map(f => `${f.x},${f.z}`), ...loose.map(h => `${h.x},${h.z}`)].join('|'), near: [...homes.map(h => ({ x: h.x, z: h.z, r: 3 })), ...small.map(b => ({ x: b.x, z: b.z, r: 1.4 })), ...s.fires.map(f => ({ x: f.x, z: f.z, r: 0.6 })), ...loose.map(h => ({ x: h.x, z: h.z, r: 0.5 }))],
      at: (x, z) => homes.some(h => (h.kind === 'house' ? h.parts.some(p => p.what === 'floor') : true) && within(h, x, z, h.kind === 'house' ? 0.35 : -0.1)) || small.some(b => { const D = design(b.what), c = Math.cos(b.turn), k = Math.sin(b.turn), p = x - b.x, q = z - b.z; return Math.abs(p * c - q * k) < D.w / 2 + 0.05 && Math.abs(p * k + q * c) < D.d / 2 + 0.05 }) || s.fires.some(f => Math.hypot(f.x - x, f.z - z) < 0.55) || loose.some(h => Math.hypot(h.x - x, h.z - z) < 0.42),
    }
  }

  #swing(b: Built) {
    const o = new Parts(1), g = new THREE.Group(), seat = design('swing').seat!
    o.begin(b, new THREE.Matrix4(), 1)
    o.board(0.72, 0.045, 0.27, [0, -ROPE, 0]) // y 0 is the branch
    for (const x of [-0.3, 0.3]) { o.plain(new THREE.CylinderGeometry(0.011, 0.011, ROPE + 0.9, 6), 0xb59a6c, [x, -ROPE / 2 + 0.45, 0]); o.plain(new THREE.SphereGeometry(0.025, 8, 6), 0xb59a6c, [x, -ROPE - 0.04, 0]) }
    o.into(g, this.#m)
    g.position.set(b.x, ground(b.x, b.z) + seat + ROPE, b.z)
    g.rotation.order = 'YXZ'; g.rotation.y = b.turn
    return g
  }

  /** His words on all signs are in one picture. */
  #write(signs: Built[]) {
    if (!signs.length) return
    const x = this.#atlas.getContext('2d')!, W = 512, H = 204, list: THREE.BufferGeometry[] = []
    x.clearRect(0, 0, 1024, 2048); x.fillStyle = '#2a1a10'; x.textAlign = 'center'; x.textBaseline = 'middle'
    signs.slice(0, 20).forEach((b, i) => {
      const cx = (i % 2) * W, cy = Math.floor(i / 2) * H, words = (b.words ?? '').split(' '), size = (b.words ?? '').length > 26 ? 44 : 60
      x.font = `700 ${size}px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`
      const rows: string[] = ['']
      for (const w of words) { const t = `${rows.at(-1)} ${w}`.trim(); if (x.measureText(t).width > W - 50 && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = t }
      const show = rows.slice(0, 4), step = Math.min(size * 1.25, (H - 14) / show.length)
      show.forEach((r, k) => { x.save(); x.translate(cx + W / 2, cy + H / 2 + (k - (show.length - 1) / 2) * step); x.rotate((1 - b.craft) * 0.05 * Math.sin(i * 3 + k * 2 + 1)); x.fillText(r, 0, 0, W - 40); x.restore() })
      const g = new THREE.PlaneGeometry(0.74, 0.38), uv = g.attributes.uv!
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k) * W) / 1024, 1 - (cy + (1 - uv.getY(k)) * H) / 2048)
      list.push(g.translate(0, 0.525, 0.056).applyMatrix4(this.#base(b)))
    })
    this.#writing.needsUpdate = true
    this.#signs = new THREE.Mesh(mergeGeometries(list), this.#signM); this.#signs.receiveShadow = true
    this.root.add(this.#signs)
  }

  /** What lies open on the table. Visitors read it in the window, here it is only a sheet with writing on it. */
  page(title: string | null) {
    const p = this.#page
    this.#text = title !== null
    if (title === null || p.shown === title) return
    p.shown = title
    const x = p.at.getContext('2d')!
    x.fillStyle = '#efe6d2'; x.fillRect(0, 0, 256, 340); x.fillStyle = x.strokeStyle = '#3a2c22'; x.lineWidth = 2.5
    x.font = '700 26px "Bradley Hand", "Segoe Print", cursive'; x.textAlign = 'center'; x.fillText(title, 128, 44, 220)
    for (let r = 0; r < 11; r++) { x.beginPath(); const end = r === 10 ? 120 : 228 - 20 * Math.abs(Math.sin(r * 7)); for (let i = 28; i < end; i += 3) { if (Math.sin(i * 0.21 + r * 4) > 0.86) x.moveTo(i, 80 + r * 22); else x.lineTo(i, 80 + r * 22 + 5 * Math.sin(i * 0.9 + r) * Math.sin(i * 0.37)) } x.stroke() }
    p.map.needsUpdate = true
  }


  /** The drawings: the last one on the board or on a piece of bark, the others on the back wall of his house. While he draws, only a part of it is there. */
  drawings(s: State, now: number) {
    const a = s.activity, board = this.#built.find(b => b.what === 'drawing board' && b.left <= 0), home = homesOf(this.#built).find(h => h.kind === 'house' && partOf(h, 'wall', 'back'))
    const first = a.kind !== 'draw' && s.board && s.board.until > now ? s.board.drawing : s.drawings.at(-1), list = [first, ...s.wall], part = a.kind === 'draw' ? Math.max(0, (now - a.start) / (a.until - a.start)) : 1
    this.#papers.forEach((p, i) => {
      const d = list[i] ?? undefined, left = i === 0 && part < 1 ? Math.floor(part * (d ? d.strokes.reduce((n, s) => n + s.points.length / 2, 0) : 0)) : Infinity
      p.mesh.visible = !!d && (i === 0 ? s.drew?.on !== 'rock' && (!!s.drew || !!board) : !!home)
      if (!d || !p.mesh.visible) return
      const m = p.mesh
      if (i === 0 && s.drew && (!board || a.kind === 'draw')) { m.position.set(s.drew.x, standing(this.#built, s.drew.x, s.drew.z) + 0.05, s.drew.z); m.quaternion.copy(lying(this.#built, s.drew.x, s.drew.z, 0, 0.25)).multiply(Q.setFromEuler(new THREE.Euler(-H, 0, (d.at % 60) / 10, 'YXZ'))); m.scale.setScalar(0.6) }
      else if (i === 0) { M.copy(this.#base(board!)).multiply(turned([0, 0.87, 0.028], [-0.16, 0, 0])).decompose(m.position, m.quaternion, m.scale) }
      else { const [u, y, turn] = ([[1.1, 1.22, 0.04], [0.45, 1.27, -0.03], [-0.2, 1.23, 0.02], [-0.85, 1.26, -0.02], [-1.4, 1.2, 0.03]] as const)[i - 1]!, [x, z] = outOf(home!, u, -HV + 0.12); m.position.set(x, level(home!) + y, z); m.rotation.set(0, home!.turn, turn, 'YXZ') }
      const key = `${d.at},${left}`
      if (p.shown === key) return
      p.shown = key
      paint(p.at, d as Drawing, left)
      p.map.needsUpdate = true
    })
  }

  span = 0.1 // how far the load goes to each side of him
  /** What he carries in his paws: a thing he made, or what he gathered. */
  #paws(s: State, now: number, him: THREE.Object3D, between: THREE.Vector3) {
    const held = s.built.find(b => b.held), goods = Object.fromEntries(Object.entries(s.carry).filter(([k]) => !stuff(k)?.tool || k === 'basket').sort((a, b) => b[1].n * stuff(b[0]).kg - a[1].n * stuff(a[0]).kg).slice(0, 3)), key = held ? this.#look(held, done(held)) : goodsKey(goods), g = this.#load.on
    if (key !== this.#load.key) {
      this.#load.key = key
      for (const m of [...g.children]) { m.removeFromParent(); (m as THREE.Mesh).geometry?.dispose() }
      const o = new Parts(1)
      if (held) { // a long one is small, as if it is in parts
        o.begin(held, new THREE.Matrix4())
        if (held.what === 'bridge') for (let i = 0; i < 6; i++) o.board(0.9, 0.04, 0.12, [0, 0.05 + Math.floor(i / 3) * 0.05, (i % 3 - 1) * 0.13])
        else if (held.what === 'bed of leaves') rolled(o, held)
        else model(o, { ...held, x: 0, z: 0, turn: 0 })
      } else if (key) heap(o, Object.fromEntries(Object.entries(goods).map(([k, b]) => [k, { ...b, n: Math.min(6, b.n) }])), 0.75, true)
      o.into(g, this.#m)
      const box = new THREE.Box3(); for (const m of g.children) { const a = (m as THREE.Mesh).geometry; a.computeBoundingBox(); box.union(a.boundingBox!) }
      g.userData.box = box
    }
    const a = s.activity, busy = !['idle', 'walk', 'sing'].includes(a.kind) && !(a.kind === 'try' && a.then?.event.startsWith('Tried out ')), h = him.rotation.y
    g.visible = !!key && a.kind !== 'sleep' && a.kind !== 'toilet' && !((busy || a.kind === 'try') && !held)
    if (!g.visible) return
    const lap = held && busy ? atWork(s, now)?.holds.mine : undefined
    if (lap) { // he works on it, and it lies on his knees
      const box = g.userData.box as THREE.Box3, k = Math.min(0.85, 0.6 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.1))
      g.scale.setScalar(k); g.position.set(...lap.at); g.position.y -= k * box.min.y; g.rotation.y = lap.turn
      return
    }
    // It lies between his palms, wherever they are. A wide one rests on his arms, a small one is in the middle of his paws.
    const box = g.userData.box as THREE.Box3, long = box.max.x - box.min.x, k = busy ? 1 : (held ? 0.8 : 0.72) * Math.min(1, 1.1 / Math.max(long, 0.1)), rests = THREE.MathUtils.smoothstep((this.span = (long / 2) * k), 0.1, 0.19)
    g.scale.setScalar(k)
    if (busy) g.position.copy(him.position).add(new THREE.Vector3(Math.sin(h) * 0.6, 0, Math.cos(h) * 0.6))
    else { const x = -k * (box.min.x + box.max.x) / 2, z = -k * (box.min.z + box.max.z) / 2 + rests * k * (box.max.z - box.min.z) * 0.2, y = -k * THREE.MathUtils.lerp((box.min.y + box.max.y) / 2, box.min.y, rests); g.position.copy(between).add(new THREE.Vector3(x * Math.cos(h) + z * Math.sin(h), y, z * Math.cos(h) - x * Math.sin(h))) }
    g.rotation.y = h
  }

  /** open: he is in his house, and the front wall goes away so that one sees him. */
  update(s: State, now: number, t: number, night: boolean, camera: THREE.Vector3, him: THREE.Object3D, paw: THREE.Object3D, raised: number, between: THREE.Vector3, open: boolean) {
    const a = s.activity, rows = s.rows.map(r => Math.round((r?.wet ?? 0) * 3)).join('')
    if (s.built !== this.#last.built || s.heaps !== this.#last.heaps || rows !== this.#last.rows || (a.kind === 'work' && Math.abs(now - this.#last.at) > 250) || this.bare.key === '') { this.#last = { built: s.built, heaps: s.heaps, at: now, rows }; this.#make(s, now) }
    this.hearth.update(s, now, t, night, camera, paw)
    for (const set of this.#sets.values()) if (set.home?.kind === 'house') set.front.visible = !(open && within(set.home, him.position.x, him.position.z))
    this.#paws(s, now, him, between)
    ;(this.#m.glow as THREE.MeshBasicMaterial).color.set(night ? 0xffc672 : 0xd8a55a)
    this.#halo.visible = night && this.#lamps.length > 0
    // One light is enough: it goes to the lantern that is nearest to the one who looks.
    const near = night ? this.#lamps.reduce<THREE.Vector3 | null>((n, l) => (!n || l.distanceToSquared(him.position) + 0.3 * l.distanceToSquared(camera) < n.distanceToSquared(him.position) + 0.3 * n.distanceToSquared(camera) ? l : n), null) : null
    if (near) this.#light.position.copy(near)
    this.#light.intensity = near ? 7 + 0.5 * Math.sin(t * 7) * Math.sin(t * 3.1) : 0

    const rider = a.kind === 'rest' ? a.on : undefined
    for (const w of this.#swings) w.mesh.rotation.x = rider === w.b.id && a.kind === 'rest' ? -swingAngle(a, now) : 0.015 * Math.sin(t * 0.9)
    if (this.#chimes.length) {
      this.#chimes.forEach((b, i) => { const base = this.#base(b); for (let j = 0; j < TUBES; j++) { const l = 0.2 + 0.05 * (j % 3), sway = 0.09 * Math.sin(t * 1.9 + j * 1.3 + i) * (0.6 + 0.4 * Math.sin(t * 0.37 + i)); this.#tubes.setMatrixAt(i * TUBES + j, M.compose(new THREE.Vector3(CHIME[0] - 0.12 + j * 0.08, CHIME[1] + 0.02, 0), Q.setFromEuler(E.set(sway, j, sway * 0.7)), new THREE.Vector3(1, l, 1)).premultiply(base)) } })
      this.#tubes.instanceMatrix.needsUpdate = true
    }

    // The tool that he works with: up, and then down on the wood.
    const act = a.kind === 'work' || a.kind === 'try' ? a.act : '', has = (k: string) => !!s.carry[k], tool = atWork(s, now) || placeOf(s) ? '' : a.kind === 'write' ? 'pen' : act === 'hit' ? (has('stone axe') ? 'stone axe' : 'stone') : act === 'cut' ? (has('stone axe') ? 'stone axe' : 'stone') : act === 'dig' && has('digging stick') ? 'digging stick' : ''
    for (const [k, g] of Object.entries(this.#hold)) {
      g.visible = k === tool
      if (k !== tool) continue
      paw.getWorldPosition(g.position)
      if (k === 'pen') { g.position.y -= 0.02; g.rotation.set(-0.5, him.rotation.y, 0.25, 'YXZ') }
      else if (k === 'digging stick') g.rotation.set(-1.25 + 0.15 * raised, him.rotation.y + 0.75, 0, 'YXZ') // past his cheek, not through his face
      else g.rotation.set(0.12 - 1.25 * raised, him.rotation.y - 0.15, 0, 'YXZ')
    }
    const desk = this.#text ? this.#built.find(b => (b.what === 'table' || b.what === 'workbench') && b.left <= 0) : undefined, page = this.#page.mesh
    page.visible = !!desk
    if (desk) { const [x, z] = outOf(desk, 0.18, 0.1); page.position.set(x, standing(this.#built, desk.x, desk.z) + design(desk.what).surface! + 0.012, z); page.rotation.y = desk.turn + 0.2 }
    this.tools.eat.visible = a.kind === 'eat' && !!a.dish
    this.#plants(s)
  }

  /** Flowers and food in the rows of his garden beds. */
  #plants(s: State) {
    const beds = this.#built.filter(b => b.what === 'garden bed')
    s.rows.forEach((row, k) => {
      const bed = beds[Math.floor(k / 3)], grown = row?.grown ?? 0, r = (this.#rows[k] ??= (() => { const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.#m.plain, 7); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.root.add(mesh); return { mesh, key: '' } })())
      r.mesh.visible = !!row && !!bed && grown > 0.02
      if (!row || !bed || !r.mesh.visible) return
      const what = row.what, ripe = grown >= 1, key = `${bed.id},${what},${ripe},${Math.round(grown * 60)},${row.size}`
      if (key === r.key) return
      r.key = key
      const food = what && CROPS.includes(what), name = `${what}${ripe}`, f = food ? null : this.#flower((['flower_empodium', 'periwinkle_plant', 'flower_ursinia'] as const)[k % 3]!)[0]!, n = what === 'pumpkins' ? 4 : 7, base = this.#base(bed), z = (k % 3 - 1) * 0.38
      let g = f?.g ?? this.#crops.get(name)
      if (!g) this.#crops.set(name, g = crop(what!, ripe))
      r.mesh.geometry = g; r.mesh.material = f?.m ?? this.#m.plain; r.mesh.count = n
      for (let i = 0; i < n; i++) { const x = -0.63 + (i * 1.26) / (n - 1), q = (f ? 2.3 : 1) * (0.15 + 0.85 * grown) * (0.92 + 0.12 * Math.sin(i * 5 + k)) * (0.95 + 0.35 * (row.size ?? 0)); r.mesh.setMatrixAt(i, M.compose(new THREE.Vector3(x, ground(...outOf(bed, x, z)) - ground(bed.x, bed.z) + 0.1, z), Q.setFromAxisAngle(UP, i * 1.9 + k), new THREE.Vector3(q, q, q)).premultiply(base)) }
      r.mesh.instanceMatrix.needsUpdate = true
      this.changed++
    })
    for (let k = s.rows.length; k < this.#rows.length; k++) this.#rows[k]!.mesh.visible = false
  }
}
