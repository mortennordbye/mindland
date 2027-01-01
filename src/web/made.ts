import * as THREE from 'three'
import { MIXED, type FarmShown } from '../shared/farm.ts'
import { cropSkin } from './crops.ts'
import { Field } from './field.ts'
import { farmed } from './harvest.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { asMade, ground } from '../shared/land.ts'
import { HOUR } from '../shared/clock.ts'
import { stuff } from '../shared/craft.ts'
import { isRing } from '../shared/stone.ts'
import { CROPS, deckY, design, done, HIGH, homesOf, HU, HV, level, outOf, partOf, ROPE, hash, standing, swingAngle, vesselOf, within, type Built, type Crop, type Home } from '../shared/made.ts'
import type { Drawing, Row, State } from '../shared/state.ts'
import { air, NO_MIRROR } from './air.ts'
import { rolls } from '../shared/apart.ts'
import { DRIED, frond, FROND, goodsKey, heap, LEAF, piece, REED, STRAW, tieColour } from './goods.ts'
import { BLOCK_SIZE, block, isBlock } from './blocks.ts'
import { kindPiece, kindSkin, sizeOf } from './newkind.ts'
import { Hearth, inPaw } from './hearth.ts'
import { covers, dryOf, housePart, inColour, madeOf, shelterPart, tieOf } from './home.ts'
import { BARK, DARK, joined, LIGHT, lying, ONE, Parts, small, turned, UP, type Fine, type Kind, type Made as Shapes, type V3 } from './parts.ts'
import { Floors, patches, Trod, type Round } from './trod.ts'
import { ownThing } from './own.ts'
import { damp } from './ground.ts'
import { plainSkin, stoneSkin, wet, woodSkin } from './skins.ts'
import { airOf, filled, hung, line, onThePegs, pegs, pit, rack, stack, stacked, stored, storehouse } from './keeps.ts'
import { isPegs, pegsLeft } from '../shared/pegs.ts'
import { isStack } from '../shared/stack.ts'
import { hangsOn, inside, isUnder, VESSELS } from '../shared/store.ts'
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
  if (of === 'fern') return // copies of a leaf of fern, see covers()
  if (of === 'grass' || of === 'reed') for (let i = 0; i < 24; i++) { const a = (i % 5 === 4 ? o.rr(-0.5, 0.5) : H * (i % 2 ? 1 : -1) + o.rr(-0.35, 0.35)), l = of === 'reed' ? 0.62 : 0.46, x = (((i * 0.382 + 0.1) % 1) - 0.5) * (w - l) - (Math.sin(a) * l) / 2, z = (((i * 0.236 + 0.3) % 1) - 0.5) * (d - 0.12) - (Math.cos(a) * l) / 2; o.at(turned([x, y + 0.008 + i * 0.0012, z], [0, a, 0]), () => o.thatch(0.27, l, [0, 0, 0], [-H - 0.03, 0, 0], of === 'reed' ? REED : STRAW, 14)) }
  else for (let k = 0; k < 6; k++) o.leaves(40, () => { const x = o.rr(-1, 1), z = o.rr(-1, 1); return { p: [(x * w) / 2, y + 0.11 * Math.max(0, 1 - x * x) * Math.max(0, 1 - z * z) * o.rnd() + 0.015, (z * d) / 2], r: [o.rr(-0.5, 0.5), o.rr(0, 6), o.rr(-0.5, 0.5)], s: 0.13 } }, LEAF)
}

const WOODS = new Set(['log', 'pole', 'stick', 'board'])
/** What his tool took off: small thin flakes, bent and pale. They lie in front of the thing, and most of them are near it. Too small to be a stick. */
function chips(o: Parts, D: { w: number; d: number }, n: number) {
  const v: number[] = [], c: number[] = []
  for (let i = 0; i < n; i++) {
    const a = o.rr(-0.5, 0.5) * (D.w + 0.5), b = D.d / 2 + 0.75 * o.rnd() ** 1.7 - 0.12, t = o.rnd() * 6.28, l = o.rr(0.008, 0.024), w = l * o.rr(0.3, 0.55), up = l * o.rr(0.1, 0.5), k = o.rr(0.75, 1.2), at = (x: number, y: number, z: number) => v.push(a + x * Math.cos(t) - z * Math.sin(t), 0.018 + y, b + x * Math.sin(t) + z * Math.cos(t))
    at(-l, up, -w); at(0, 0, w); at(0, 0, -w); at(-l, up, -w); at(-l, up, w); at(0, 0, w); at(0, 0, -w); at(l, up * 0.7, w * 0.6); at(l, up * 0.7, -w); at(0, 0, -w); at(0, 0, w); at(l, up * 0.7, w * 0.6)
    for (let j = 0; j < 12; j++) c.push(0.4 * k, 0.25 * k, 0.125 * k)
  }
  o.sheet(v, c)
}
/** A mat on the ground: strands side by side, and lines across them that go over and under. The part of it that is done lies there, from one end to the other. */
function mat(o: Parts, of: string, w: number, d: number, worn: number) {
  const tone = (of === 'reed' ? REED : STRAW).map(c => new THREE.Color(c)), PARTS = 14, EACH = o.fine ? 3 : 9, all = PARTS * EACH, step = w / all, LINES = o.fine ? 0 : 5
  o.still(() => { for (let k = 0; k < PARTS; k++) {
    const v: number[] = [], c: number[] = [], tri = (a: V3, b: V3, e: V3, C: THREE.Color, m: number[]) => { v.push(...a, ...b, ...e); for (const q of m) c.push(C.r * q, C.g * q, C.b * q) }
    for (let j = 0; j < EACH; j++) {
      const i = k * EACH + j, x = (i + 0.5) * step - w / 2, r = step * 0.62, C = tone[(i * 7) % tone.length]!, m = 0.95 + 0.5 * o.rnd(), from = -d / 2 - 0.035 * o.rnd(), to = d / 2 + 0.035 * o.rnd(), lean = o.rr(-0.006, 0.006), N = o.fine ? 1 : 2
      if ((i * 0.618034) % 1 < worn * 0.45) continue // it broke and is gone
      for (let q = 0; q < N; q++) { // each one has a round back
        const at = (t: number, s: number): V3 => [x + s * r + lean * t, s ? 0.008 : 0.021, from + (to - from) * t], a = q / N, b = (q + 1) / N
        for (const s of [-1, 1]) { tri(at(a, 0), at(b, s), at(b, 0), C, [m, 0.6 * m, m]); tri(at(a, 0), at(a, s), at(b, s), C, [m, 0.6 * m, 0.6 * m]) }
      }
    }
    for (let l = 0; l < LINES; l++) for (let j = 0; j < 3; j++) { // across them
      const z = (l / (LINES - 1) - 0.5) * (d - 0.07) + 0.004 * Math.sin(k * 3 + l), x0 = (k * 3 + j) * 3 * step - w / 2, x1 = x0 + 3 * step, xm = (x0 + x1) / 2, up = (k * 3 + j + l) % 2 ? 0.028 : 0.0215, C = tone[(l + 1) % tone.length]!, t = 0.0075
      tri([x0, 0.017, z - t], [xm, up, z + t], [xm, up, z - t], C, [0.4, 0.95, 0.95]); tri([x0, 0.017, z - t], [x0, 0.017, z + t], [xm, up, z + t], C, [0.4, 0.4, 0.95]); tri([xm, up, z - t], [xm, up, z + t], [x1, 0.017, z + t], C, [0.95, 0.95, 0.4]); tri([xm, up, z - t], [x1, 0.017, z + t], [x1, 0.017, z - t], C, [0.95, 0.4, 0.4])
    }
    o.sheet(v, c, [0, 0, 0], [0, 0, 0], false, 0.6)
  } })
}
/** A mat that he carries: strands in a roll along x, with a tie near each end. Loose leaves are an armful. */
function rolled(o: Parts, b: Built) {
  const of = madeOf(b, 'soft'), L = 0.7
  if (!rolls(b)) return heap(o, { [stuff(of) ? of : 'leaves']: { n: 9, old: 0, wet: 0 } }, 0.9, true)
  const tone = of === 'reed' ? REED : STRAW
  const TURNS = 4.2, N = 150, v: number[] = [], c: number[] = [], C = new THREE.Color(), at = (k: number, out: number, x: number): V3 => { const w = k * TURNS * 6.283, r = 0.018 + 0.08 * k + out; return [x, 0.11 + r * Math.sin(w), r * Math.cos(w)] }
  for (let i = 0; i < N; i++) { // the strands go along it, round and round, each with a round back and dark beside it
    const k = (i + 0.5) / N, e = 0.55 / N, l = (L / 2) * o.rr(0.95, 1.06), m = o.rr(0.7, 1.25), x = [-l, l] as const; C.set(tone[Math.floor(o.rnd() * tone.length)]!)
    for (const s of [-1, 1]) { const [a, b, d, f] = [at(k + s * e, -0.002, x[0]), at(k + s * e, -0.002, x[1]), at(k, 0.006, x[1]), at(k, 0.006, x[0])]; v.push(...a, ...b, ...d, ...a, ...d, ...f); for (const q of [0.3, 0.3, 1, 0.3, 1, 1]) c.push(C.r * m * q, C.g * m * q, C.b * m * q) }
  }
  o.sheet(v, c)
  for (let i = 0; i < 7; i++) o.plain(new THREE.TorusGeometry(0.1045, 0.003, 3, 20), tone[(i * 2) % tone.length]!, [(i - 3) * 0.096, 0.11, 0], [0, H, 0]) // and others go across them
  for (const s of [-1, 1]) o.lash([s * 0.2, 0.11, 0], [1, 0, 0], null, 0.1045, 0.1045, 0x7a6236, 2)
}

/** How high the edge of a hole is over its bottom, on the lower side of it. The heap of earth beside it does not count. */
const rim = (b: Built) => { const y = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ground(b.x + 1.12 * Math.cos(i * 0.785), b.z + 1.12 * Math.sin(i * 0.785))).sort((a, c) => a - c); return Math.max(0, y[3]! - ground(b.x, b.z)) }

/** The stones round his fire: the large ones make the ring, one row over the other, and the small ones close it. Each one goes a little into the ground under it. */
function ringOf(o: Parts, b: Built) {
  const cos = Math.cos(b.turn), sin = Math.sin(b.turn), low = (x: number, z: number) => ground(b.x + x * cos + z * sin, b.z - x * sin + z * cos) - ground(b.x, b.z)
  const all = Object.entries(b.mix.body?.parts ?? {}).flatMap(([k, n]) => { const own = k[0] === '~', big = isBlock(k), long = big ? BLOCK_SIZE[0] : own ? sizeOf(k).size : k === 'flat stone' ? 0.27 : 0.22; return Array.from({ length: Math.min(n, 60) }, () => ({ k, own, big, long, high: big ? BLOCK_SIZE[1] : own ? long * 0.66 : k === 'flat stone' ? 0.09 : 0.13 })) }).sort((p, q) => Number(q.own) - Number(p.own) || q.long - p.long)
  // Few stones lie in a smaller ring, so that what he is told is closed also looks closed.
  const wide = Math.max(0.42, Math.min(all[0]?.big ? 0.66 : 0.58, all.reduce((a, p) => a + p.long, 0) * 1.08 / 6.283))
  let y = 0
  for (let row = 0; all.length; row++) {
    const R = wide - 0.012 * row, round = 6.283 * R, here: typeof all = []
    let used = 0
    while (all.length && used + all[0]!.long * 0.96 <= round) { const p = all.shift()!; here.push(p); used += p.long }
    if (!here.length) break
    // A row that is nearly full closes. A few stones on top lie side by side.
    const each = used > 0.62 * round || !row ? round / used : 1
    let a = row * 1.9 + 0.4
    for (const { k, own, big, long, high } of here) {
      const part = (long * each) / R, at = a + part / 2, r = R + o.rr(-0.02, 0.02), x = Math.cos(at) * r, z = Math.sin(at) * r, up = row ? y - 0.012 : low(x, z) - (big ? 0.045 : 0.03)
      a += part
      if (own) o.at(turned([x, up, z], [o.rr(-0.05, 0.05), -at + Math.PI / 2 + o.rr(-0.1, 0.1), o.rr(-0.05, 0.05)]), () => (big ? block(o, k, [0, 0, -1]) : kindPiece(o, k, 0)))
      else o.stone(long * 0.53 * o.rr(0.88, 1.1), [x, up + high * 0.5, z], k === 'flat stone' ? 0.34 : 0.72, o.rnd() < 0.3 ? [1.05, 1, 0.9] : undefined)
    }
    y += Math.max(...here.map(p => p.high)) * 0.94
  }
}

/** The model of one thing. It stands on y 0 and looks to +z. */
function model(o: Parts, b: Built, rows: Row[] = [], house = false) {
  const D = design(b.what), w = D.w, d = D.d, c = 1 - b.craft, leg = (x: number, z: number, h: number, r = 0.034) => o.branch(r, h + DOWN, [x, -DOWN, z], BARK, [0, 0, (o.rnd() - 0.5) * 0.12 * c])
  const tie = tieOf(b), X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], lash = (at: V3, a: V3, c: V3 | null, ra: number, rc: number, n = 2, apart = 0) => { if (tie !== null) o.lash(at, a, c, ra, rc, tie, n, apart) }
  switch (b.what) {
    case 'own': if (isStack(b)) stack(o, b); else if (isPegs(b)) pegs(o, b); else ownThing(o, b); break
    case 'bench':
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.1), z * (d / 2 - 0.09), 0.27)
      for (const x of [-1, 1]) { o.board(0.06, 0.05, d - 0.04, [x * (w / 2 - 0.1), 0.25, 0], DARK); for (const z of [-1, 1]) lash([x * (w / 2 - 0.1), 0.235, z * (d / 2 - 0.09)], Z, Y, 0.036, 0.036) }
      top(o, b, w, d, 0.29)
      break
    case 'chair':
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.08), z * (d / 2 - 0.08), 0.27, 0.03)
      top(o, b, w - 0.02, d, 0.29)
      for (const x of [-1, 1]) { o.branch(0.027, 0.5, [x * (w / 2 - 0.08), 0.27, -d / 2 + 0.04], BARK, [-0.16, 0, 0]); lash([x * (w / 2 - 0.08), 0.23, -d / 2 + 0.07], Y, null, 0.036, 0.036, 3) }
      for (let i = 0; i < 3; i++) { o.branch(0.018, w, [-w / 2, 0.42 + i * 0.12, -d / 2 - 0.005 - i * 0.018], BARK, [0, 0, -H]); for (const x of [-1, 1]) lash([x * (w / 2 - 0.08), 0.42 + i * 0.12, -d / 2 + 0.003 - i * 0.019], X, Y, 0.02, 0.028, i === 2 ? 2 : 1) }
      break
    case 'table': case 'workbench': {
      const h = D.surface!, thick = b.what === 'workbench' ? 0.052 : 0.036
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.1), z * (d / 2 - 0.1), h - 0.03, thick)
      for (const x of [-1, 1]) { o.pole([x * (w / 2 - 0.1), h - 0.07, -d / 2 + 0.04], [x * (w / 2 - 0.1), h - 0.07, d / 2 - 0.04], 0.028, DARK); for (const z of [-1, 1]) lash([x * (w / 2 - 0.1), h - 0.075, z * (d / 2 - 0.1)], Z, Y, 0.032, thick + 0.004, 3) }
      if (b.what === 'workbench') o.pole([-w / 2 + 0.1, 0.15, 0], [w / 2 - 0.1, 0.15, 0], 0.03, DARK)
      top(o, b, w, d, h - 0.02)
      break
    }
    case 'shelf': {
      for (const x of [-1, 1]) for (const z of [-1, 1]) leg(x * (w / 2 - 0.05), z * (d / 2 - 0.05), D.surface! + 0.12, 0.026)
      for (const y of [0.12, 0.37, D.surface!]) { top(o, b, w, d, y - 0.02); for (const x of [-1, 1]) for (const z of [-1, 1]) lash([x * (w / 2 - 0.05), y - 0.045, z * (d / 2 - 0.05)], Y, null, 0.027, 0.027, 3) }
      break
    }
    case 'drying rack': rack(o, b); break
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
      for (const z of [-1, 1]) { o.pole([-w / 2, h - 0.04, z * (d / 2 - 0.05)], [w / 2, h - 0.04, z * (d / 2 - 0.05)], 0.042); for (const x of [-1, 1]) lash([x * (w / 2 - 0.06), h - 0.04, z * (d / 2 - 0.055)], X, Y, 0.045, 0.044, 3) }
      for (let i = 0; i < 9; i++) o.pole([-w / 2 + 0.12 + i * ((w - 0.24) / 8), h, -d / 2 + 0.02], [-w / 2 + 0.12 + i * ((w - 0.24) / 8), h, d / 2 - 0.02], 0.026)
      o.pole([-w / 2 + 0.05, 0.47, -d / 2 + 0.02], [-w / 2 + 0.05, 0.47, d / 2 - 0.02], 0.028); for (const z of [-1, 1]) lash([-w / 2 + 0.055, 0.47, z * (d / 2 - 0.06)], Z, Y, 0.03, 0.04)
      inColour(o, b, 'soft', () => soft(o, madeOf(b, 'soft'), w - 0.16, d - 0.14, h + 0.022))
      break
    }
    case 'bed of leaves': inColour(o, b, 'soft', () => (rolls(b) ? mat(o, madeOf(b, 'soft'), w, d, b.wear) : soft(o, madeOf(b, 'soft'), w, d, 0))); break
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
        const wet = Math.round((rows[k]?.wet ?? 0) * 3) / 3, col = new THREE.Color(0x6a4630).lerp(new THREE.Color(0x24160d), wet * 0.6)
        o.still(() => { for (let i = 0; i < 6; i++) { // one long mound of loose earth, in pieces that meet
          const x0 = -0.7 + i * 0.28, z0 = (k - 1) * 0.38, g = new THREE.PlaneGeometry(0.281, 0.4, [5, 2, 1][o.fine], [8, 6, 4][o.fine]).rotateX(-H), a = g.attributes.position!, uv = g.attributes.uv!, own: V3[] = []
          for (let j = 0; j < a.count; j++) {
            const x = a.getX(j) + x0, z = a.getZ(j) + z0, end = Math.max(0, 1 - Math.max(0, (Math.abs(x) - 0.66) / 0.18) ** 2), clod = 0.5 + 0.5 * Math.sin(x * 43 + 3 * Math.sin(z * 31) + k) * Math.sin(z * 47 + 2.4 * Math.sin(x * 29 + k * 2)), h = end * ((0.022 + 0.082 * Math.cos(Math.min(1, Math.abs(z - z0 + 0.012 * Math.sin(x * 11 + k)) / 0.2) * H) ** 1.5) * Math.min(1, Math.max(0, (0.62 - Math.abs(z)) / 0.08)) + 0.03 * (clod - 0.45))
            a.setXYZ(j, x, low(x, z) - 0.008 + h, z); uv.setXY(j, x * 1.6, z * 1.6); own.push([1, 1, 1].map(q => q * (0.5 + 4.6 * Math.max(0, h)) * (0.66 + 0.55 * clod)) as V3)
          }
          g.computeVertexNormals(); o.put('stone', g, [col.r * 3.4, col.g * 3.7, col.b * 3.9], [0, 0, 0], [0, 0, 0], false, 0, j => own[j]!)
        } })
      }
      for (let i = 0; i < 16; i++) { const a = i * 0.393; o.stone(0.085, [Math.cos(a) * 0.86, low(Math.cos(a) * 0.86, Math.sin(a) * 0.64) + 0.01, Math.sin(a) * 0.64], 0.6, [0.55, 0.4, 0.28], false) }
      break
    }
    case 'drawing board': {
      for (const s of [-1, 1]) o.pole([s * 0.42, -DOWN, 0.14], [s * 0.24, 1.42, -0.1], 0.027)
      o.pole([0, -DOWN * 0.6, -0.5], [0, 1.3, -0.08], 0.025); o.pole([-0.44, 0.5, 0.08], [0.44, 0.5, 0.08], 0.024, DARK); for (const s of [-1, 1]) lash([s * 0.348, 0.5, 0.075], X, [-s * 0.18, 1.7, -0.24], 0.026, 0.028); lash([0, 1.3, -0.085], X, Y, 0.028, 0.028)
      if (madeOf(b, 'top') === 'bark') o.bark(0.84, 0.64, [0, 0.87, 0.0], [-0.16, 0, 0], undefined, false); else for (let i = 0; i < 4; i++) o.board(0.84, 0.156, 0.022, [0, 0.62 + i * 0.16, 0.036 - i * 0.026], LIGHT, [-0.16, 0, 0])
      break
    }
    case 'fence':
      for (const x of [-1, 0, 1]) leg(x * (w / 2 - 0.07), 0, 0.66 + 0.05 * o.rnd(), 0.036)
      for (const y of [0.24, 0.5]) { o.branch(0.025, w + 0.08, [-w / 2 - 0.04, y, 0.05], DARK, [0, 0, -H]); for (const x of [-1, 0, 1]) lash([x * (w / 2 - 0.07), y, 0.03], X, Y, 0.027, 0.038, 2, 0.05) }
      for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.175; o.branch(0.018, 0.62 + 0.1 * o.rnd(), [x, -0.06, 0.085], BARK, [0, 0, o.rr(-0.06, 0.06)]); if (i % 4) for (const y of [0.24, 0.5]) lash([x, y, 0.07], X, Y, 0.026, 0.019, 1, 0.035) }
      break
    case 'fish trap': { // a cage of thin rods, with two strands round it that cross at each rod, and a narrow way in
      const of = b.mix.weave?.parts, rod = of?.stick || of?.pole ? BARK : null, colour = tieColour(madeOf(b, 'weave')), R = (z: number) => 0.13 - 0.06 * ((0.38 - z) / 0.78) + 0.065 * Math.cos(((0.38 - z) / 0.78) * 1.5), Y = (z: number) => R(z) + 0.01, N = 14
      for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, at = (z: number, r = R(z)): V3 => [Math.cos(a) * r, Y(z) + Math.sin(a) * r, z], c: V3 = rod ?? [1.3, 1.15, 0.6]; o.pole(at(0.41), at(0), 0.007, c); o.with(() => o.pole(at(0), at(-0.42, 0.045), 0.006, c)) }
      for (let k = 0; k < 9; k++) for (const way of [0, 1]) { const z = 0.37 - k * 0.093, r = R(z), g = new THREE.TorusGeometry(r, 0.0062, 4, N * 2), p = g.attributes.position!; for (let j = 0; j < p.count; j++) { const w = Math.atan2(p.getY(j), p.getX(j)), s = 1 + (0.0085 * Math.cos((w * N) / 2 + way * Math.PI)) / r; p.setXY(j, p.getX(j) * s, p.getY(j) * s) } g.computeVertexNormals(); const draw = () => o.plain(g, new THREE.Color(colour).multiplyScalar(way ? 0.85 : 1.15).getHex(), [0, Y(z), z]); if (way) o.with(draw); else draw() }
      for (let i = 0; i < 10; i++) { const a = i * 0.6283; o.with(() => o.pole([Math.cos(a) * R(0.38) * 0.97, Y(0.38) + Math.sin(a) * R(0.38) * 0.97, 0.38], [Math.cos(a) * 0.05, Y(0.1) + Math.sin(a) * 0.05, 0.12], 0.0045, rod ?? [1.3, 1.15, 0.6])) }
      break
    }
    case 'figure': {
      if (isRing(b)) { ringOf(o, b); break }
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
/** One that stands by itself in the land, and where. */
type Loose = One & { x: number; z: number }
/** Metres to each side of a square of loose things. When one of them is new, only its square goes to the graphics card again, and a square that is not in view is not drawn. FIELD: a larger one, in which all things of one fineness are one shape. */
const SQUARE = 16, FIELD = [0, 24, 48]
/** Things that come and go together: a home, or a square of the land. more: a word that changes all of them. wide: metres from its middle to its edge. least: smaller things, which are gone sooner. */
type Group = { id: string; list: One[]; more: string; key: string; x: number; z: number; wide: number; least?: true; always?: true }
/** How a group is drawn now, and the shapes of its single things at this fineness. */
type Shown = { fine: Fine | 3; key: string; ones: Map<string, { key: string; parts: Shapes }>; field: string }
type Meshes = { all: THREE.Group; front: THREE.Group }
/**
 * From so many metres away a thing is drawn with fewer corners (1) and then only as a form (2), and it is gone behind the haze (3). The numbers are for a picture that is 1 high for each metre of a thing at 1 metre: sharp / far, so a large screen and a long lens see all of it from further away.
 * At 1 a string is about one and a half dots wide, and at 2 a stick is.
 */
const FEWER = 93, FORMS = 37, LEAST = [14, 40] as const, BACK = 1.12 // and it goes back a little nearer, so that it does not change with each step
/** Milliseconds of a frame for things that get another form because the camera came nearer. When all is new, for example at the start, there is more. */
const SPARE = 3, HURRY = 24
/** Beyond this the haze has all of it. */
const GONE = 300
const SIGNS = 20 // so many have room in the picture with the words
export function fineAt(far: number, sharp: number, was: Fine | 3 | undefined, end: number): Fine | 3 {
  const one = Math.max(LEAST[0], sharp / FEWER), two = Math.max(LEAST[1], sharp / FORMS), at = (k: number) => (far > end * k ? 3 : far > two * k ? 2 : far > one * k ? 1 : 0), is = at(1)
  return was !== undefined && is < was ? (Math.max(is, Math.min(was, at(1 / BACK))) as Fine | 3) : is
}
/** How much of a part is done now, with the work that he does at this moment. */
export const doneNow = (b: Built, a: State['activity'], now: number) => (b.what === 'roof' && b.left === b.work && !b.mix.cover ? 0.07 /* only its wood lies there */ : a.kind === 'work' && a.id === b.id && b.work ? 1 - Math.max(0, b.left - (Math.max(0, Math.min(now, a.until) - a.start) / HOUR) * a.rate) / b.work : done(b))

/** How high the ground is where a thing is, for its key. Nothing on ground that he did not change. */
const lifted = (o: { x: number; z: number }) => { const by = ground(o.x, o.z) - asMade(() => ground(o.x, o.z)); return by ? `^${by.toFixed(2)}` : '' }
/** Everything that he makes and uses with his paws. Each home, and the other things and the heaps of each square of land, are some meshes, one for each material, and are made again only when they look different. */
export class Made {
  root = new THREE.Group()
  hearth: Hearth
  #m: Record<Kind, THREE.Material>
  #sets = new Map<string, Meshes>()
  #carried = new THREE.Group()
  #trod = new Trod()
  #floors = new Floors([])
  #sunk = false // the ground is another one since the sheet was laid
  /** An animal lies in his arms: what he carries besides is not drawn there too. */
  full = false
  #load = { key: '', on: new THREE.Group() }
  #last: { built: Built[] | null; heaps: unknown; at: number; rows: string; beds?: number | undefined } = { built: null, heaps: null, at: 0, rows: '' }
  #tubes: THREE.InstancedMesh
  #chimes: Built[] = []
  #swings: { b: Built; mesh: THREE.Group }[] = []
  #flowers: THREE.InstancedMesh[]
  #ferns: THREE.InstancedMesh
  #now = 0
  #lamps: THREE.Vector3[] = []
  #halo: THREE.Points
  /** The flames of his candles: see grows.ts. */
  candles: THREE.Vector3[] = []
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
  bare = { key: '', where: '', at: (_x: number, _z: number) => false as boolean, near: [] as Round[] }
  get materials() { return this.#m }
  /** For the paw: a bowl. */
  tools: Record<'eat', THREE.Group>
  /** The key of the round slices of wood. What he pulls, its load and these slices are in cart.ts. */
  slices: string | undefined
  /** His field, when the world has "farm": field.ts draws it. */
  get field(): FarmShown | undefined { return this.#field }
  set field(f) { if (!!f !== farmed.on) this.#load.key = ''; this.#field = f; farmed.on = !!f }
  #field: FarmShown | undefined
  /** The things have changed: the shadows must be drawn again. */
  changed = 0

  constructor(flower: Flower) {
    this.#m = { wood: woodSkin(), stone: stoneSkin(), plain: plainSkin(), glow: new THREE.MeshBasicMaterial(), kind: kindSkin(false), clear: kindSkin(true), get crop() { return cropSkin() } } // its picture comes only when there is something of the field
    this.#flower = flower
    this.hearth = new Hearth(this.#m)
    this.root.add(this.#trod.root, this.#carried, this.#load.on, this.#light, this.hearth.root)

    const o = new Parts(8); o.plain(new THREE.CylinderGeometry(0.003, 0.003, 1, 4).translate(0, -0.5, 0), 0xb59a6c); o.plain(new THREE.SphereGeometry(1, 8, 6).scale(0.034, 0.12, 0.012).translate(0, -1.05, 0), 0x8d9297)
    this.#tubes = new THREE.InstancedMesh(o.merged('plain')!, this.#m.plain, TUBES)
    this.#flowers = (['flower_ursinia', 'periwinkle_plant'] as const).map(n => { const f = flower(n)[0]!, a = new THREE.InstancedMesh(f.g, f.m, 4); a.castShadow = true; return a })
    const leaf = new Parts(12); frond(leaf, 1, FROND); this.#ferns = new THREE.InstancedMesh(leaf.merged('plain')!, this.#m.plain, 150); this.#ferns.castShadow = true; this.#ferns.setColorAt(0, new THREE.Color(1, 1, 1))
    for (const a of [this.#tubes, ...this.#flowers, this.#ferns]) { a.count = 0; a.visible = false; a.frustumCulled = false; a.receiveShadow = true; a.layers.set(NO_MIRROR); this.root.add(a) }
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

  /** The middle of a home, on its floor or, for a shelter, on the ground. */
  #homeBase(h: Home) { return new THREE.Matrix4().compose(new THREE.Vector3(h.x, h.kind === 'house' ? level(h) : ground(h.x, h.z), h.z), new THREE.Quaternion().setFromAxisAngle(UP, h.turn), ONE) }

  /** A bed of leaves or a mat has no legs: it follows the ground. */
  #lies(b: Built) { const y = standing(this.#built, b.x, b.z); return (x: number, z: number) => standing(this.#built, x, z) - y }

  #groups = new Map<string, Group>()
  #shown = new Map<string, Shown>()
  #next = new Map<string, Shown>() // the form that a group gets, thing after thing
  #eye = { x: Infinity, z: 0, sharp: 0, busy: true, hurry: true }
  #group(to: Map<string, Group>, g: Omit<Group, 'key'>) { to.set(g.id, { ...g, key: g.list.map(o => o.key).join('|') + g.more }) }
  /** Loose things, in a group for each square of land. */
  #squares(name: string, list: Loose[], more: string, to: Map<string, Group>, least?: true) {
    const by = new Map<string, Loose[]>()
    for (const o of list) { const id = `${name} ${Math.floor(o.x / SQUARE)},${Math.floor(o.z / SQUARE)}`, l = by.get(id); if (l) l.push(o); else by.set(id, [o]) }
    for (const [id, l] of by) { const [i, j] = id.slice(name.length + 1).split(',').map(Number) as [number, number]; this.#group(to, { id, list: l, more, x: (i + 0.5) * SQUARE, z: (j + 0.5) * SQUARE, wide: SQUARE / 2, ...(least && { least }) }) }
  }
  /** The shapes of a group at this fineness. Only a thing that looks new is made again, so a large home does not stop the picture when one thing changes. until: when the time is over it goes on in the next frame, and gives nothing back. */
  #shapes(g: Group, fine: Fine, until: number): Shown | undefined {
    const was = this.#shown.get(g.id), had = was?.fine === fine ? was : this.#next.get(g.id)?.fine === fine ? this.#next.get(g.id) : undefined, is: Shown = { fine, key: g.key, ones: new Map(), field: fine ? `field ${fine} ${Math.floor(g.x / FIELD[fine]!)},${Math.floor(g.z / FIELD[fine]!)}` : '' }
    let late = false
    for (const o of g.list) {
      const key = o.key + g.more, old = had?.ones.get(o.id)
      let parts = old?.key === key ? old.parts : undefined
      if (!parts) { if (late ||= performance.now() > until) continue; const one = new Parts(1, fine); o.make(one); parts = one.all(); for (const [k, s] of parts) small(k, s) }
      is.ones.set(o.id, { key, parts })
    }
    if (late) { this.#next.set(g.id, is); return }
    this.#next.delete(g.id); this.#shown.set(g.id, is)
    return is
  }
  /** Puts these on the graphics card, one mesh for each material. front: goes away when he is in his house. */
  #put(id: string, groups: Group[]) {
    const all = new Map<Kind, THREE.BufferGeometry[]>(), front: typeof all = new Map(), was = this.#sets.get(id)
    for (const g of groups) { const s = this.#shown.get(g.id)!; for (const o of g.list) for (const [k, p] of s.ones.get(o.id)!.parts) { const to = o.front && s.fine === 0 ? front : all, l = to.get(k); if (l) l.push(p); else to.set(k, [p]) } }
    if (was) this.#drop(was)
    this.#sets.delete(id); this.changed++
    if (!all.size && !front.size) return
    const s: Meshes = { all: new THREE.Group(), front: new THREE.Group() }
    for (const [to, from] of [[s.all, all], [s.front, front]] as const) for (const [k, l] of from) { const m = new THREE.Mesh(joined(l), this.#m[k]); m.castShadow = k !== 'glow'; m.receiveShadow = true; to.add(m) }
    this.root.add(s.all, s.front); this.#sets.set(id, s)
  }
  #drop(s: Meshes) { for (const g of [s.all, s.front]) { g.removeFromParent(); g.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) } }
  /** How many dots a thing of one metre is high at one metre from the camera, and if this picture must be right at once. Without it all is drawn as from near. */
  view = { sharp: Infinity, all: false }
  /** Gives each group the form that it has from here. A group that is new itself is new at once, and one that only comes nearer waits until its shapes are ready. */
  #forms(eye: THREE.Vector3) {
    const e = this.#eye, { sharp, all } = this.view, moved = Math.hypot(eye.x - e.x, eye.z - e.z)
    if (!e.busy && moved < 0.5 && (sharp === e.sharp || Math.abs(sharp / e.sharp - 1) < 0.02)) return
    const hurry = moved > 30 || (e.hurry && e.busy), until = all ? Infinity : performance.now() + (hurry ? HURRY : SPARE), fields = new Set<string>()
    const near = [...this.#groups.values()].map(g => ({ g, far: Math.max(0, Math.hypot(g.x - eye.x, g.z - eye.z) - g.wide) })).sort((a, b) => a.far - b.far)
    let busy = false, other = false
    for (const [id, was] of this.#shown) if (!this.#groups.has(id)) { this.#shown.delete(id); this.#next.delete(id); if (was.field) fields.add(was.field); else this.#put(id, []) }
    for (const { g, far } of near) {
      const was = this.#shown.get(g.id), fine = g.always || g.id === this.#in ? 0 : fineAt(far, sharp, was?.fine, g.least ? Math.min(GONE, sharp / 8) : GONE)
      if (was?.fine === fine && was.key === g.key) continue
      if (fine === 3) this.#shown.set(g.id, { fine, key: g.key, ones: new Map(), field: '' })
      // What he did just now is there in the same frame, in the form that it has. A better form can wait.
      else if (was && was.fine < 3 && was.key !== g.key) { this.#shapes(g, was.fine as Fine, Infinity); if (was.fine !== fine) busy = true }
      else if (!this.#shapes(g, fine, (!was || was.fine === 3) && far < 25 ? Infinity : until)) { busy = true; continue }
      const is = this.#shown.get(g.id)!
      other ||= was?.fine !== is.fine
      for (const s of [was, is]) if (s?.field) fields.add(s.field)
      if (is.fine === 0) this.#put(g.id, [g]); else if (was?.fine === 0) this.#put(g.id, [])
    }
    for (const id of fields) this.#put(id, near.flatMap(({ g }) => (this.#shown.get(g.id)?.field === id ? [g] : [])))
    this.#eye = { x: eye.x, z: eye.z, sharp, busy, hurry }
    this.#nearest(eye, other)
  }
  #in = '' // the home whose front is away
  /** He changed the ground: what stands or lies on it is looked at again. */
  again() { this.#last.built = null; this.#trod.again(); this.#sunk = true }
  #look(b: Built, far: number) { return `${b.id}${b.side ?? ''}${lifted(b)},${b.x.toFixed(2)},${b.z.toFixed(2)},${b.turn.toFixed(2)},${b.what === 'frame' ? `${frameParts(b, far)}/${leaning(b)}` : Math.ceil(far * 14)},${Math.round(b.wear * 5)},${Object.values(b.mix).map(m => m.of + Math.round((9 * m.has) / m.need) + (m.parts && b.what === 'own' ? b.how + JSON.stringify(m.parts) : '')).join('.')},${b.words ?? ''}${b.store ?? ''}${b.pegs ? `p${pegsLeft(b)}` : ''}${Object.values(b.mix).some(m => m.of === 'fern') ? `,dry${dryOf(b, this.#now)}` : ''}` }

  /** Makes what looks different now. */
  #make(s: State, now: number) {
    this.#now = now
    const a = s.activity, up = s.built.filter(b => !b.held), drawn = Field.takes(this.field, up), things = up.filter(b => !b.site && !b.haul && !drawn.has(b.id)), homes = homesOf(up), far = (b: Built) => doneNow(b, a, now), groups = (this.#groups = new Map<string, Group>())
    this.#built = up
    for (const h of homes) {
      const id = `home ${h.id}`, base = this.#homeBase(h)
      this.#group(groups, { id, x: h.x, z: h.z, wide: 2.5, more: h.parts.map(p => p.what + (p.side ?? '')).join(), list: h.parts.map(p => ({ id: p.id, key: this.#look(p, far(p)), front: h.kind === 'house' && (p.what === 'door' || (p.what === 'wall' && p.side === 'front')), make: o => { o.begin(p, base, p.what === 'frame' ? (frameParts(p, far(p)) - 0.5) / (FRAME.posts + leaning(p)) : far(p)); if (h.kind === 'house') housePart(o, p, h, dryOf(p, now)); else shelterPart(o, p, h) } })) })
    }
    const inHouse = (b: Built) => homes.some(h => h.kind === 'house' && within(h, b.x, b.z)), rowsOf = (b: Built) => { const i = things.filter(o => o.what === 'garden bed').indexOf(b); return this.field ? [] : s.rows.slice(i * 3, i * 3 + 3) }, levels = homes.map(h => done(partOf(h, 'floor') ?? { work: 1, left: 1 } as Built) > 0.5).join() + (this.field ? ' farm' : '') // the harvest has another look with "farm", so all is made again when a look back goes over that day
    // What he works on now changes often, so it is a group of its own.
    const works = a.kind === 'work' ? things.find(b => b.id === a.id) : undefined, one = (b: Built): Loose => ({ id: b.id, x: b.x, z: b.z, key: this.#look(b, far(b)) + (b.what === 'garden bed' ? rowsOf(b).map(r => Math.round((r?.wet ?? 0) * 3)).join('') : ''), make: (all: Parts) => { all.begin(b, this.#base(b), far(b)); if (b.what === 'bed of leaves') all.lies = this.#lies(b); model(all, b, rowsOf(b), inHouse(b)) } })
    this.#squares('things', things.filter(b => b !== works).map(one), levels, groups)
    const cuts = works && a.kind === 'work' && (a.act === 'hit' || a.act === 'cut') && !inHouse(works) && Object.values(works.mix).some(m => WOODS.has(m.of ?? '')) ? Math.ceil(far(works) * 6) : 0
    if (works) this.#group(groups, { id: 'work', x: works.x, z: works.z, wide: 1, always: true, more: levels, list: [one(works), ...(cuts ? [{ id: 'chips', key: `chips${works.id}${cuts}`, make: (all: Parts) => { all.begin({ id: works.id, craft: 1 }, this.#base(works), 1); all.lies = this.#lies(works); chips(all, design(works.what), cuts * 14) } }] : [])] })
    const kept = (h: State['heaps'][number]) => (h.in ? up.find(b => b.id === h.in && (b.what === 'shelf' || b.what === 'cold pit' || b.what === 'storehouse' || hangsOn(b) || isStack(b))) : undefined)
    const loose = this.slices ? s.heaps.flatMap(h => { if (h.in || !h.has[this.slices!]) return [h]; const { [this.slices!]: _, ...has } = h.has; return Object.keys(has).length ? [{ ...h, has }] : [] }) : s.heaps // cart.ts draws the round slices
    this.#squares('heaps', loose.map(h => ({ id: h.id, x: h.x, z: h.z, key: `${h.id}${h.in ?? ''}${vesselOf(h) ?? ''}${kept(h)?.turn.toFixed(2) ?? ''}${h.x.toFixed(1)},${h.z.toFixed(1)}${lifted(h)},${kept(h) && (isStack(kept(h)!) || isPegs(kept(h)!)) ? Object.entries(h.has).map(([k, g]) => `${k}${g.n}`).join() : goodsKey(h.has)}${kept(h) && hangsOn(kept(h)!) ? Object.values(h.has).map(airOf).join() : ''}`, make: all => {
      const b = kept(h)
      if (h.in && !b) return // in a box or a basket one does not see it
      if (!b) { all.begin({ id: h.id, craft: 1 }, new THREE.Matrix4().compose(new THREE.Vector3(h.x, standing(up, h.x, h.z), h.z), lying(up, h.x, h.z, hash(h.id) % 6, 0.35), ONE)); const v = vesselOf(h), goods = inside(h); return v ? filled(all, goods, v, Object.entries(goods).reduce((n, [k, g]) => n + stuff(k).kg * g.n, 0) / VESSELS[v]!.kg) : heap(all, h.has) }
      const home = isUnder(b) ? homes.find(o => o.id === b.site) : undefined
      all.begin({ id: h.id, craft: 1 }, home ? this.#homeBase(home) : this.#base(b))
      if (isPegs(b)) return onThePegs(all, h.has, b)
      if (hangsOn(b)) return hung(all, h.has, b, inHouse(b), up)
      if (b.what === 'storehouse') return stored(all, h.has)
      if (isStack(b)) return stacked(all, h.has)
      if (b.what === 'cold pit') return all.at(turned([0, 0.02, 0.42], [0, 0, 0]), () => heap(all, h.has, 0.8))
      Object.entries(h.has).slice(0, 10).forEach(([what, g], i) => { for (let n = 0; n < Math.min(8, g.n); n++) all.at(turned([-0.42 + (i % 5) * 0.21 + (n % 2) * 0.07, [0.13, 0.38][Math.floor(i / 5)]! + (n % 4 > 1 ? 0.05 : 0), -0.06 + (n % 2) * 0.1 + (n > 3 ? 0.05 : 0)], [0, H + n, 0]).scale(new THREE.Vector3(0.55, 0.55, 0.55)), () => piece(all, what, n)) })
    } })), levels, groups, true)
    this.#eye.busy = true
    const key = [...groups.values()].map(g => g.key).join() + s.fires.map(f => f.id).join() + [...drawn].join()
    if (key === this.bare.key) { if (this.#sunk) { this.#sunk = false; this.#trod.lay(this.#floors) } return }
    // What follows the things: ferns, lamps, chimes, signs, flowers, and the roofs for the rain and the snow. #nearest gives them to what is near.
    this.#leafy = up.flatMap(b => {
      const role = b.what === 'cover' ? 'cover' : b.what === 'bed' || b.what === 'bed of leaves' ? 'soft' : ''
      return role && madeOf(b, role) === 'fern' ? [{ b, h: b.site ? homes.find(h => h.id === b.site) : undefined, show: far(b) }] : []
    })
    for (const w of this.#swings) { w.mesh.removeFromParent(); w.mesh.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }
    const whole = things.filter(b => b.left <= 0)
    this.#lamps = whole.filter(b => b.what === 'lantern').map(b => new THREE.Vector3(...LAMP).applyMatrix4(this.#base(b)))
    this.#swings = whole.filter(b => b.what === 'swing').map(b => { const mesh = this.#swing(b); this.root.add(mesh); return { b, mesh } })
    this.#halo.geometry.dispose(); this.#halo.geometry = new THREE.BufferGeometry().setFromPoints(this.#lamps)
    this.#chimes = whole.filter(b => b.what === 'wind chime')
    this.#tubes = this.#room(this.#tubes, this.#chimes.length * TUBES)
    const boxes = whole.filter(b => b.what === 'flower box')
    this.#flowers = this.#flowers.map((a, k) => {
      a = this.#room(a, boxes.length * 4)
      boxes.forEach((b, i) => { for (let j = 0; j < 4; j++) { const p = new THREE.Vector3(-0.33 + j * 0.21 + k * 0.05, 0.2, k ? 0.07 : -0.06).applyMatrix4(this.#base(b)), s = [2, 1.5][k]! * (0.85 + 0.12 * Math.sin(j * 5 + i)); a.setMatrixAt(i * 4 + j, M.compose(p, Q.setFromAxisAngle(UP, j * 1.9 + k + i), new THREE.Vector3(s, s, s))) } })
      a.instanceMatrix.needsUpdate = true
      return a
    })
    this.#words = whole.filter(b => b.what === 'sign'); this.#told = ''
    this.#roofs = homes.map(h => { const on = (p?: Built) => (p ? Math.max(0, Math.min(1, far(p) * 1.15 - 0.15 - p.wear * 0.5)) : 0); return h.kind === 'house' ? { h, y: level(h), l: on(partOf(h, 'roof', 'left')), r: on(partOf(h, 'roof', 'right')), low: 0 } : { h, y: ground(h.x, h.z), l: on(partOf(h, 'cover')), r: on(partOf(h, 'cover')), low: 1 } }).filter(r => r.l + r.r > 0)
    this.#fresh = true
    const low = up.filter(b => !b.site && !b.haul && !['swing', 'bridge', 'fish trap', 'line', 'cold pit'].includes(b.what)), all = patches(homes, low.filter(b => !inHouse(b)), s.fires, s.heaps.filter(h => !h.in), low.filter(inHouse)), where = all.map(p => p.key).join('|')
    if (where === this.bare.where) { this.bare.key = key; if (this.#sunk) this.#trod.lay(this.#floors) }
    else { const floors = (this.#floors = new Floors(all)); this.bare = { key, where, near: this.#trod.lay(floors), at: (x, z) => floors.bare(x, z) } } // near: only where something is new, so the grass of the other places stays
    this.#sunk = false
  }

  #leafy: { b: Built; h: Home | undefined; show: number }[] = []
  #roofs: { h: Home; y: number; l: number; r: number; low: number }[] = []
  #words: Built[] = []
  #told = '' // the signs that have their words now
  #fresh = false
  /** Some things are only for the ones that are nearest: four roofs keep the rain and the snow off, and twenty signs have their words. Ferns are single leaves, fewer and larger ones from far away. */
  #nearest(eye: THREE.Vector3, other: boolean) {
    const near = <T,>(l: T[], at: (o: T) => { x: number; z: number }) => l.map(o => ({ o, far: Math.hypot(at(o).x - eye.x, at(o).z - eye.z) })).sort((a, b) => a.far - b.far).map(a => a.o), roofs = near(this.#roofs, r => r.h)
    for (let i = 0; i < 4; i++) { const r = roofs[i]; air.roofs.value[i]!.set(r?.h.x ?? 0, r?.h.z ?? 0, Math.cos(r?.h.turn ?? 0), Math.sin(r?.h.turn ?? 0)); air.caps.value[i]!.set(r?.y ?? -99, r?.l ?? 0, r?.r ?? 0, r?.low ?? 0) }
    const signs = this.#words.length > SIGNS ? near(this.#words, b => b).slice(0, SIGNS) : this.#words, told = signs.map(b => b.id).sort().join() || 'none'
    if (told !== this.#told) { this.#told = told; if (this.#signs) { this.#signs.removeFromParent(); this.#signs.geometry.dispose(); this.#signs = null } this.#write(signs) }
    if (!this.#fresh && !(other && this.#leafy.length)) return
    this.#fresh = false
    const ways: THREE.Matrix4[] = [], tones: THREE.Color[] = []
    for (const { b, h, show } of this.#leafy) {
      const fine = this.#shown.get(h ? `home ${h.id}` : `things ${Math.floor(b.x / SQUARE)},${Math.floor(b.z / SQUARE)}`)?.fine ?? 0, each = [1, 2, 5, 0][fine]!, wide = [1, 1.35, 2][fine]!
      if (!each) continue
      let seed = (hash(b.id) % 2147483646) + 1, i = 0
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, base = this.#base(b).multiply(new THREE.Matrix4().makeTranslation(0, b.what === 'bed' ? 0.27 : 0, 0)), all = b.what === 'cover' ? 150 : 34, dry = dryOf(b, this.#now)
      covers(b, h, rnd, (p, [tip, turn], size, thin) => {
        if (i++ >= all * show || i % each || (i * 0.618034) % 1 < b.wear * 0.75) return
        const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(E.set(tip, 0, 0)).multiply(Q.setFromAxisAngle(UP, turn)), new THREE.Vector3(wide, thin, 1).multiplyScalar(size)).premultiply(base)
        const old = Math.min(1, dry * (0.75 + 0.5 * ((i * 0.382) % 1))), light = 0.8 + 0.4 * ((i * 0.618) % 1), tone = new THREE.Color().setRGB(light * (1 + (DRIED[0] - 1) * old), light * (1 + (DRIED[1] - 1) * old), light * (1 + (DRIED[2] - 1) * old))
        if (b.what === 'bed of leaves') { const [x, z] = outOf(b, p[0], p[2]); m.premultiply(new THREE.Matrix4().makeTranslation(0, this.#lies(b)(x, z), 0)) }
        ways.push(m); tones.push(tone)
      })
    }
    const f = (this.#ferns = this.#room(this.#ferns, ways.length))
    ways.forEach((m, i) => { f.setMatrixAt(i, m); f.setColorAt(i, tones[i]!) })
    f.instanceMatrix.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true
  }
  /** The same mesh with places for so many. It is a new and larger one when they are more than ever before. */
  #room(a: THREE.InstancedMesh, n: number) {
    let to = a
    if (n > a.instanceMatrix.count) { to = new THREE.InstancedMesh(a.geometry, a.material, 2 * n); to.castShadow = a.castShadow; to.receiveShadow = true; to.frustumCulled = false; to.layers.mask = a.layers.mask; a.removeFromParent(); a.dispose(); this.root.add(to) }
    to.count = n; to.visible = n > 0
    return to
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
    signs.forEach((b, i) => {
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
    g.visible = !!key && !this.full && a.kind !== 'sleep' && a.kind !== 'toilet' && !((busy || a.kind === 'try') && !held)
    if (!g.visible || (s.afloat && atWork(s, now)?.holds.long && !(g.visible = false))) return // the pole or the paddle goes into the water, see workthings.ts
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
    if (s.built !== this.#last.built || s.heaps !== this.#last.heaps || rows !== this.#last.rows || this.field?.beds.length !== this.#last.beds || (a.kind === 'work' && Math.abs(now - this.#last.at) > 250) || Math.abs(now - this.#last.at) > HOUR /* fern gets brown */ || this.bare.key === '') { this.#last = { built: s.built, heaps: s.heaps, at: now, rows, beds: this.field?.beds.length }; this.#make(s, now) }
    this.hearth.update(s, now, t, night, camera, paw)
    wet.value = damp(now, s)
    const home = open ? homesOf(this.#built).find(h => h.kind === 'house' && within(h, him.position.x, him.position.z)) : undefined, id = home ? `home ${home.id}` : ''
    if (id !== this.#in) { const was = this.#sets.get(this.#in); if (was) was.front.visible = true; this.#in = id; this.#eye.busy = true }
    this.#forms(camera); this.#trod.from(camera)
    const front = this.#sets.get(id)?.front; if (front) front.visible = false
    this.#paws(s, now, him, between)
    ;(this.#m.glow as THREE.MeshBasicMaterial).color.set(night ? 0xffc672 : 0xd8a55a)
    this.#halo.visible = night && this.#lamps.length > 0
    // One light is enough: it goes to the lantern that is nearest to the one who looks.
    const near = night ? [...this.#lamps, ...this.candles].reduce<THREE.Vector3 | null>((n, l) => (!n || l.distanceToSquared(him.position) + 0.3 * l.distanceToSquared(camera) < n.distanceToSquared(him.position) + 0.3 * n.distanceToSquared(camera) ? l : n), null) : null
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
    // With "farm" only what comes from mixed seeds has these plants. field.ts draws the others.
    const f = this.field, beds = f ? f.beds.map(d => this.#built.find(b => b.id === d.bed)) : this.#built.filter(b => b.what === 'garden bed'), rows = f ? f.beds.flatMap(d => [0, 1, 2].map(i => { const r = d.rows[i]; return r && (MIXED as readonly string[]).includes(r.crop) ? { what: r.crop as Crop, grown: r.stage === 4 ? 1 : (r.stage + r.part) / 4.05, wet: 0, size: 0 } : null })) : s.rows
    rows.forEach((row, k) => {
      const bed = beds[Math.floor(k / 3)], grown = row?.grown ?? 0, r = (this.#rows[k] ??= (() => { const none = new THREE.BufferGeometry() /* with the lists that the shader of the skin asks for: it is made before the first plant grows */; for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]] as const) none.setAttribute(k, new THREE.Float32BufferAttribute([], n)); const mesh = new THREE.InstancedMesh(none, this.#m.plain, 7); mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh); return { mesh, key: '' } })())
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
      r.mesh.instanceMatrix.needsUpdate = true; r.mesh.computeBoundingSphere()
      this.changed++
    })
    for (let k = rows.length; k < this.#rows.length; k++) this.#rows[k]!.mesh.visible = false
  }
}
