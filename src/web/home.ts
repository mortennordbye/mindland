import * as THREE from 'three'
import { HIGH, HU, HV, level, outOf, partOf, TOP, cornerOf, type Built, type Home } from '../shared/made.ts'
import { ground } from '../shared/land.ts'
import { stuff } from '../shared/craft.ts'
import { leaning } from '../shared/work.ts'
import { BARK, DARK, LIGHT, turned, type Parts, type V3 } from './parts.ts'
import { dyeOf, likeOf } from './newkind.ts'
import { frond, FROND, LEAF, REED, STRAW, tieColour } from './goods.ts'
import { DAY } from '../shared/clock.ts'

const H = Math.PI / 2, SLOPE = Math.atan2(TOP - HIGH, HU), LEN = Math.hypot(TOP - HIGH, HU) + 0.5
/** What a thing is mostly made of, in one of its roles. */
export const madeOf = (b: Built, role: string) => likeOf(b.mix[role]?.of ?? '')
/** The parts that f draws have the colour of what this role is made of. */
export const inColour = (o: Parts, b: Built, role: string, f: () => void) => { const was = o.dye; o.dye = dyeOf(b.mix[role]?.of); f(); o.dye = was }
/** What holds it together, as he has it in this thing: its colour. null: nothing does. */
export const tieOf = (b: Built, role = 'lace') => (b.mix[role]?.of ? tieColour(madeOf(b, role)) : null)
const colours = (of: string) => (of === 'reed' ? REED : of === 'grass' ? STRAW : of === 'fern' ? FROND : LEAF)
const MUD: V3 = [1.5, 1.14, 0.84]
const round = (of: string) => (of === 'log' ? 0.085 : of === 'pole' ? 0.05 : 0.024)
const flat = (of: string) => (stuff(of)?.flat ?? 0) > 0.9 && !!stuff(of).stiff

/** One part of a house, in the directions of the house. y 0 is the upper side of the floor. The order of the pieces is the order of the work. */
/** How far the fern in a thing is on its way to dry and brown: from the day when he laid it. In steps that one can see. */
export const dryOf = (b: Built, now: number) => Math.round(5 * Math.max(b.wear, Math.min(1, Math.max(0, now - b.at) / (6 * DAY)))) / 5
/** dry: see dryOf. */
export function housePart(o: Parts, b: Built, h: Home, dry = 0) {
  const y0 = level(h), low = (u: number, v: number) => ground(...outOf(h, u, v)) - y0
  switch (b.what) {
    case 'post': { const [u, v] = cornerOf(b.side), t = low(u, v); o.stone(0.13, [u, t + 0.01, v], 0.35, [0.5, 0.38, 0.28]); o.branch(0.095, HIGH - t + 0.35, [u, t - 0.35, v], BARK); break }
    case 'floor': {
      const of = madeOf(b, 'floor')
      for (const u of [-1.5, 0, 1.5]) o.pole([u, -0.1, -HV - 0.12], [u, -0.1, HV + 0.12], 0.05, DARK)
      inColour(o, b, 'floor', () => {
      if (of === 'clay') { for (let i = 0; i < 24; i++) o.put('stone', new THREE.BoxGeometry(0.63, 0.1, 0.92), [1.35, 1.02, 0.76], [-1.55 + (i % 6) * 0.62, -0.05, -1.35 + Math.floor(i / 6) * 0.9]) }
      else if (flat(of)) for (let i = 0; i < 20; i++) o.board(0.182, 0.05, 2 * HV + 0.32 + o.rr(-0.05, 0.05), [-HU - 0.07 + i * 0.196, -0.026, 0], LIGHT)
      else { const r = round(of) * 0.9, n = Math.floor((2 * HU + 0.2) / (r * 1.9)); for (let i = 0; i < n; i++) { const u = -HU - 0.1 + (i + 0.5) * r * 1.9; o.pole([u, -r * 0.9, -HV - 0.14 + o.rr(-0.05, 0.05)], [u, -r * 0.9, HV + 0.14 + o.rr(-0.05, 0.05)], r, BARK) } }
      })
      const rim = (a: V3, c: V3, n: number) => { for (let i = 0; i < n; i++) o.pole([a[0], a[1] - i * 0.16, a[2]], [c[0], c[1] - i * 0.16, c[2]], 0.082, BARK) }
      const deep = (...p: [number, number][]) => Math.max(1, Math.min(6, Math.ceil((-0.12 - Math.min(...p.map(q => low(...q)))) / 0.16)))
      rim([-HU - 0.2, -0.16, HV + 0.1], [HU + 0.2, -0.16, HV + 0.1], deep([-HU, HV], [HU, HV])); rim([-HU - 0.12, -0.16, -HV - 0.2], [-HU - 0.12, -0.16, HV + 0.2], deep([-HU, -HV], [-HU, HV])); rim([HU + 0.12, -0.16, -HV - 0.2], [HU + 0.12, -0.16, HV + 0.2], deep([HU, -HV], [HU, HV])); rim([-HU - 0.2, -0.16, -HV - 0.1], [HU + 0.2, -0.16, -HV - 0.1], deep([-HU, -HV], [HU, -HV]))
      break
    }
    case 'beams': {
      const r = 0.075, e = 0.24
      for (const v of [HV, -HV]) o.pole([-HU - e, HIGH + 0.03, v], [HU + e, HIGH + 0.03, v], r, BARK)
      for (const u of [-HU, HU]) o.pole([u, HIGH + 0.15, -HV - e], [u, HIGH + 0.15, HV + e], r, BARK)
      { const tie = tieOf(b); if (tie !== null) for (const u of [-HU, HU]) for (const v of [-HV, HV]) { o.lash([u, HIGH + 0.09, v], [1, 0, 0], [0, 0, 1], r, r, tie, 4, 0.12); o.lash([u, HIGH - 0.12, v], [0, 1, 0], null, 0.098, 0.098, tie, 4) } }
      for (const v of [-HV, HV]) o.pole([0, HIGH + 0.05, v], [0, TOP - 0.02, v], 0.065, BARK)
      o.pole([0, TOP, -HV - 0.35], [0, TOP, HV + 0.35], 0.07, BARK)
      break
    }
    case 'wall': wall(o, b, h, low); break
    case 'roof': {
      const s = b.side === 'left' ? -1 : 1, of = madeOf(b, 'cover'), r = Math.max(0.03, round(madeOf(b, 'rafters')) * 0.75), at = (t: number, v: number, lift = 0): V3 => [s * t * Math.cos(SLOPE), TOP + 0.09 + lift - t * Math.sin(SLOPE), v], tip = -s * (SLOPE - 0.1)
      for (let i = 0; i < 6; i++) { const v = -HV - 0.25 + i * ((2 * HV + 0.5) / 5); o.pole(at(LEN, v), at(-0.04, v), r, BARK) }
      for (let i = 0; i < 4; i++) o.pole(at(0.35 + i * 0.55, -HV - 0.32, 0.05), at(0.35 + i * 0.55, HV + 0.32, 0.05), 0.022, BARK)
      const long = 2 * HV + 0.75
      inColour(o, b, 'cover', () => {
      if (flat(of)) for (let k = 8; k >= 0; k--) for (let i = 0; i < 12; i++) o.board(0.34, 0.032, long / 12 - 0.01, [...at((k + 0.5) * (LEN / 9), -long / 2 + (i + 0.5) * (long / 12) + (k % 2) * 0.08, 0.1)] as V3, [1.9, 1.62, 1.35], [o.rr(-0.02, 0.02), 0, tip], true)
      else if (of === 'bark') for (let k = 4; k >= 0; k--) for (let i = 0; i < 9; i++) o.at(turned(at((k + 0.1) * (LEN / 5), -long / 2 + (i + 0.5) * (long / 9), 0.08 + 0.02 * (i % 2)), [0, s * H, 0]), () => o.at(turned([0, 0, 0], [-(H - SLOPE) + 0.08, 0, 0]), () => o.bark(long / 9 + 0.09, 0.62, [0, -0.25, 0], [0, 0, 0], [0.95, 0.7, 0.52])))
      else for (let k = 8; k >= 0; k--) for (let i = 0; i < 16; i++) thatched(o, dry, at((k - 0.35) * (LEN / 9) + 0.02, -long / 2 + (i + 0.5) * (long / 16), 0.13), s, of, long / 16)
      })
      o.pole([s * 0.06, TOP + 0.17, -HV - 0.4], [s * 0.06, TOP + 0.17, HV + 0.4], 0.05, BARK)
      if (partOf(h, 'wall', 'back')) for (let i = 0; i < 9; i++) { const y = HIGH + 0.18 + i * 0.13, w = HU * (1 - (y - HIGH) / (TOP - HIGH)); if (w > 0.1) o.board(w, 0.14, 0.04, [(s * w) / 2, y, -HV], DARK) }
      break
    }
    case 'door': {
      const of = madeOf(b, 'leaf'), at = turned([-0.95, 0, HV + 0.05], [0, -0.5, 0])
      o.at(at, () => {
        for (const y of [0.3, 1.25]) o.board(0.8, 0.09, 0.03, [0.44, y, -0.03], DARK)
        inColour(o, b, 'leaf', () => {
        if (of === 'bark') for (let i = 0; i < 6; i++) o.bark(0.46, 0.62, [0.22 + (i % 2) * 0.42, 0.33 + Math.floor(i / 2) * 0.45, 0.01], [0, 0, 0], [0.95, 0.68, 0.5], false)
        else if (flat(of)) for (let i = 0; i < 5; i++) o.board(0.165, 1.5, 0.032, [0.09 + i * 0.175, 0.78, 0], LIGHT)
        else for (let i = 0; i < 15; i++) o.branch(0.024, 1.5, [0.05 + i * 0.058, 0.03, 0], BARK)
        })
        { const tie = tieOf(b); if (tie !== null) for (const y of [0.3, 1.25]) o.lash([0, y, -0.02], [0, 1, 0], [1, 0, 0], 0.03, 0.03, tie, 3) }
      })
      break
    }
    case 'steps': {
      const of = madeOf(b, 'step'), t = Math.min(-0.2, low(-0.5, HV + 0.6)), stone = !!stuff(of)?.hard
      for (let i = 1; i >= 0; i--) { const y = t * (i ? 0.72 : 0.36), v = HV + 0.3 + i * 0.32; if (stone) for (const u of [-0.75, -0.3]) o.stone(0.27, [u, y - 0.08, v], 0.42); else { o.board(0.95, 0.08, 0.3, [-0.5, y, v], LIGHT); for (const u of [-0.85, -0.15]) o.branch(0.05, 0.5, [u, y - 0.52, v], BARK) } }
    }
  }
}
/** A bundle of straw, reed, ferns or leaves on a slope that goes down to one side (s) of the house. */
function thatched(o: Parts, dry: number, p: V3, s: number, of: string, w: number) {
  // The blades lie on x and y and point down. They are turned to the slope, and look to the side.
  o.at(turned(p, [0, s * H, 0]), () => {
    const tip: V3 = [-(H - SLOPE) + 0.1, 0, 0]
    if (of === 'reed' || of === 'grass') o.thatch(w * 1.25, 0.46, [0, 0, 0], tip, colours(of), 12)
    else if (of === 'fern') { const was = o.dry; o.dry = { to: [1.02, 0.78, 0.3], k: dry }; for (const s of [-1, 1]) frond(o, 0.52, FROND, 8, [s * w * 0.27, 0.02, 0.02], [H + tip[0], s * 0.12 + o.rr(-0.2, 0.2), 0], true); o.dry = was }
    else o.at(turned([0, 0, 0], tip), () => o.leaves(11, i => ({ p: [o.rr(-0.6, 0.6) * w, -0.42 * ((i % 8) / 8), o.rr(0, 0.05)], r: [H - 0.25, o.rr(-0.5, 0.5), o.rr(-0.3, 0.3)], s: 0.2 }), colours(of)))
  })
}
function wall(o: Parts, b: Built, h: Home, low: (u: number, v: number) => number) {
  const of = madeOf(b, 'body'), clay = b.mix.fill, much = clay ? clay.has / clay.need : 0, side = b.side
  // Where the wall begins and how long it is: x goes along it, z looks out.
  const runs: [Matrix: THREE.Matrix4, long: number, ends: [number, number, number, number]][] = side === 'back' ? [[turned([0, 0, -HV], [0, Math.PI, 0]), 2 * HU, [-HU, -HV, HU, -HV]]]
    : side === 'front' ? [[turned([-1.375, 0, HV], [0, 0, 0]), 0.85, [-HU, HV, -0.95, HV]], [turned([0.875, 0, HV], [0, 0, 0]), 1.85, [-0.05, HV, HU, HV]]]
    : [[turned([side === 'left' ? -HU : HU, 0, 0], [0, side === 'left' ? -H : H, 0]), 2 * HV, [side === 'left' ? -HU : HU, -HV, side === 'left' ? -HU : HU, HV]]]
  const L = runs.reduce((n, r) => n + r[1], 0), panels = runs.map(([m, l, e]) => ({ m, l: l - 0.12, y: partOf(h, 'floor') ? -0.1 : Math.min(low(e[0], e[1]), low(e[2], e[3])) - 0.05 }))
  const each = (f: (l: number, y: number, tall: number) => void) => { for (const p of panels) o.at(p.m, () => f(p.l, p.y, HIGH - p.y)) }
  const covered = much > 0.8
  inColour(o, b, 'body', () => {
  if (of === 'log' || of === 'pole') each((l, y, tall) => { const r = of === 'log' ? 0.09 : 0.052, n = Math.ceil(tall / (r * 1.86)); for (let i = 0; i < n; i++) o.pole([-l / 2 - 0.14, y + r + i * r * 1.86, 0], [l / 2 + 0.14, y + r + i * r * 1.86, 0], r, BARK) })
  else if (flat(of)) each((l, y, tall) => { for (const k of [0.25, 0.75]) o.pole([-l / 2, y + tall * k, -0.04], [l / 2, y + tall * k, -0.04], 0.03, BARK); const n = Math.round(l / 0.18); for (let i = 0; i < n; i++) o.board(l / n - 0.012, tall - 0.02 - 0.03 * o.rnd(), 0.034, [-l / 2 + (i + 0.5) * (l / n), y + tall / 2, 0.01], LIGHT) })
  else if (stuff(of)?.hard) each((l, y, tall) => { const n = Math.ceil(tall / 0.15), m = Math.ceil(l / 0.25); for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) o.stone(0.14, [-l / 2 + (i + 0.5 + (j % 2) * 0.35) * (l / m), y + 0.07 + j * 0.15, o.rr(-0.02, 0.02)], 0.68, [1.1 * o.rr(0.8, 1.15), 1.08, 1], false) })
  else {
    each((l, y, tall) => { const n = Math.round(l / 0.3); for (let i = 0; i <= n; i++) o.branch(0.024, tall, [-l / 2 + (i * l) / n, y, 0], BARK) })
    if (of === 'bark') each((l, y, tall) => { const n = Math.ceil(l / 0.4); for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) o.bark(l / n + 0.08, tall / 4 + 0.1, [-l / 2 + (i + 0.5) * (l / n), y + (j + 0.5) * (tall / 4), 0.03 + 0.012 * ((i + j) % 2)], [-0.03, 0, 0]) })
    else each((l, y, tall) => { const step = covered ? 0.12 : 0.058, n = Math.floor(tall / step); for (let i = 0; i < n; i++) if (covered || i % 4 < 2 || (i + 2) * step > tall * much) /* behind the clay nobody sees them all */ o.woven(l + 0.06, of === 'vine' || of === 'reed' ? 0.012 : 0.017, i % 2 ? 1 : -1, [0, y + 0.04 + i * step, 0], of === 'reed' ? [1.9, 1.7, 1.05] : of === 'vine' ? [0.8, 0.9, 0.5] : i % 3 ? BARK : DARK) })
  }
  })
  if (much > 0) o.still(() => { // clay from the ground up, in fields, so that one sees how far it is. Where it ends, its edge is as his paws left it
    const rows = 9, up = Math.max(1, Math.round(rows * Math.min(1, much)))
    for (let j = 0; j < up; j++) each((l, y, tall) => { const n = Math.max(1, Math.round((l / L) * 9)); for (let i = 0; i < n; i++) plaster(o, l / n + 0.004, tall / rows + 0.004, [-l / 2 + (i + 0.5) * (l / n), y + (j + 0.5) * (tall / rows), 0], of === 'log' || of === 'pole' ? 0.13 : 0.1, j === up - 1 && up < rows) })
  })
  if (side === 'front') o.pole([-1.02, 1.55, HV], [0.02, 1.55, HV], 0.05, BARK)
}
/** A field of clay, with the flat marks of paws. open: nothing is over it yet, so its upper edge is thin and goes up and down. */
function plaster(o: Parts, w: number, h: number, p: V3, thick: number, open: boolean) {
  const g = new THREE.BoxGeometry(w, h, thick, [5, 2, 1][o.fine], o.fine ? 1 : 3, 1), a = g.attributes.position!, uv = g.attributes.uv!, N = g.attributes.normal!, s = o.base.elements[12]! * 3 + o.base.elements[14]!, own: V3[] = []
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i) + p[0], y = a.getY(i) + p[1], z = a.getZ(i), flat = Math.abs(N.getZ(i)) > 0.5, top = open && a.getY(i) > h * 0.49, mark = Math.sin(x * 9 + s + 1.7 * Math.sin(y * 7)) * Math.sin(y * 13 + 1.3 * Math.sin(x * 6 + s))
    if (top) a.setY(i, a.getY(i) - h * (0.42 + 0.3 * Math.sin(x * 7 + s) + 0.22 * Math.sin(x * 17 + s * 2)))
    const dry = open ? 1 - 0.32 * Math.max(0, a.getY(i) / h + 0.5) : 1; a.setZ(i, (z + Math.sign(z) * 0.011 * mark) * (top ? 0.62 : 1)); own.push([1, 1, 1].map((k, j) => k * (0.93 + 0.1 * mark) * (dry - (1 - dry) * 0.2 * j)) as V3)
    if (flat) uv.setXY(i, x * 0.7, y * 0.7)
  }
  g.computeVertexNormals(); o.put('stone', g, MUD, p, [0, 0, 0], false, 0, i => own[i]!)
}

/** A shelter of leaning sticks. y 0 is the ground in its middle. */
export function shelterPart(o: Parts, b: Built, h: Home) {
  const y0 = ground(h.x, h.z), low = (u: number, v: number) => ground(...outOf(h, u, v)) - y0, top = 1.2, of = madeOf(b, b.what === 'frame' ? 'lean' : 'cover')
  if (b.what === 'frame') {
    for (const s of [-1, 1]) { o.pole([s * 0.95, low(s, 0.35) - 0.2, 0.35], [s * 0.93, top - 0.12, 0.3], 0.042); o.pole([s * 0.93, top - 0.17, 0.3], [s * 0.93 + 0.02, top + 0.07, 0.39], 0.027); o.with(() => o.pole([s * 0.93, top - 0.17, 0.3], [s * 0.93 - 0.02, top + 0.05, 0.215], 0.025)) } // the upper end is a fork, and the beam lies in it
    o.pole([-1.12, top - 0.05, 0.3], [1.15, top - 0.02, 0.3], 0.04)
    const thick = of === 'pole' ? 0.045 : 0.026, n = leaning(b)
    for (let i = 0; i < n; i++) { const u = -1 + (i * 2) / (n - 1); o.pole([u + o.rr(-0.03, 0.03), low(u, -1.05) - 0.06, -1.05 + o.rr(-0.06, 0.06)], [u + o.rr(-0.06, 0.06), top + 0.12 + o.rr(-0.03, 0.08), 0.43], thick * o.rr(0.8, 1.2)) }
    return
  }
  if (of === 'fern') return // many copies of one leaf, see covers()
  const slope = Math.atan2(top + 0.1, 1.42), long = Math.hypot(top + 0.1, 1.42), at = (t: number, u: number, lift: number): V3 => [u, low(u, -1.05) * (1 - t) + t * (top + 0.06) + lift * Math.cos(slope), -1.08 + t * 1.44 - lift * Math.sin(slope)], rows = 6
  inColour(o, b, 'cover', () => { for (let k = 0; k < rows; k++) for (let i = 0; i < 9; i++) {
    const t = (k + 1.1) / rows, u = -1 + (i + 0.5) * (2 / 9)
    o.at(turned(at(Math.min(1, t), u, 0.06), [0, Math.PI, 0]), () => {
      const tip: V3 = [-(H - slope) + 0.08, 0, 0]
      if (of === 'bark') { if (i % 2 === 0) o.at(turned([0, -0.16, 0], tip), () => o.bark(0.5, long / rows + 0.2, [0, 0, 0], [0, 0, 0])) }
      else if (flat(of)) o.at(turned([0, -0.13, 0], tip), () => o.board(0.215, long / rows + 0.1, 0.026, [0, 0, 0], [1.9, 1.62, 1.35], [0.05, 0, 0], true))
      else if (of === 'reed' || of === 'grass') o.thatch(0.3, 0.44, [0, 0, 0], tip, colours(of), 13)
      else o.at(turned([0, 0, 0], tip), () => o.leaves(16, j => ({ p: [o.rr(-0.16, 0.16), -0.4 * (j / 16), o.rr(0, 0.07)], r: [H - 0.3, o.rr(-0.6, 0.6), o.rr(-0.4, 0.4)], s: 0.19 }), LEAF))
    })
  } })
}
/** The places of single leaves of fern, on a shelter or in a bed. In metres in the directions of the thing. */
export function covers(b: Built, h: Home | undefined, rnd: () => number, put: (p: V3, r: [tip: number, turn: number], s: number, flat: number) => void) {
  const rr = (a: number, c: number) => a + (c - a) * rnd()
  // Each one is laid with its stem up and its tip down, from the ground to the top, so that the upper ones lie over the lower ones.
  if (b.what === 'cover' && h) { const y0 = ground(h.x, h.z), slope = Math.atan2(1.3, 1.45), n = 150; for (let i = 0; i < n; i++) { const t = 0.2 + 0.84 * (i / n), u = rr(-1.02, 1.02); put([u, 0.05 + t * 1.24 + (ground(...outOf(h, u, -1.05)) - y0) * (1 - t), -1.05 + t * 1.38], [-slope + rr(-0.05, 0.08), Math.PI + rr(-0.4, 0.4)], rr(0.5, 0.72), 0.5) } }
  else for (let i = 0; i < 34; i++) { const l = rr(0.42, 0.6), a = H * (i % 2 ? 1 : -1) + rr(-0.6, 0.6), x = (((i * 0.382 + 0.1) % 1) - 0.5) * 0.95, z = (((i * 0.618) % 1) - 0.5) * 0.42; put([x - (Math.sin(a) * l) / 2, 0.02 + 0.05 * (i / 34), z - (Math.cos(a) * l) / 2], [0, a], l, 0.35) }
}
