/** The field of "farm": the earth of his garden beds and what grows there, wild plants, and fences. All of it is three meshes, one for each skin: earth, leaves and wood. Only what is new is made again, one thing in a frame. The plants are in crops.ts, and what grows is what the world says, see src/shared/farm.ts. */
import * as THREE from 'three'
import { FIELD, type BedShown, type FarmShown, type FieldCrop, type RowShown, type WildShown } from '../shared/farm.ts'
import { stuff } from '../shared/craft.ts'
import { ground, numbers } from '../shared/land.ts'
import { done, hash, local, outOf, type Built } from '../shared/made.ts'
import { madeOf } from './home.ts'
import { image, material, NO_MIRROR } from './air.ts'
import { cropSkin, crowd, WIDE, HIGH, plant, ROW, straws, weed, type Form } from './crops.ts'
import { blend, Body, clamp, fbm, mix, noise, smooth, TAU, timber, tint, timberSkin, lash, V, Wood, type P3 } from './timber.ts'

const SEEN = 95, HALF = [1.12, 0.92] as const, LONG = 0.84, APART = 0.38
type Level = 0 | 1 | 2
type Lists = { p: number[]; n: number[]; u: number[]; c: number[]; t: number[]; i: number[] }
type Part = { p: Float32Array; n: Float32Array; u: Float32Array; c: Float32Array; t: Float32Array; i: Uint32Array }
const firm = (b: Lists): Part => ({ p: new Float32Array(b.p), n: new Float32Array(b.n), u: new Float32Array(b.u), c: new Float32Array(b.c), t: new Float32Array(b.t), i: new Uint32Array(b.i) })
const isField = (r: RowShown | null): r is RowShown & { crop: FieldCrop } => !!r && (FIELD as readonly string[]).includes(r.crop)

/** Copies of plants. */
class Growing implements Lists {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; t: number[] = []; i: number[] = []
  add(o: Lists, x: number, y: number, z: number, turn: number, size: number, c: P3 = [1, 1, 1], lean: [number, number] = [0, 0]) {
    const base = this.p.length / 3, k = Math.cos(turn), s = Math.sin(turn)
    for (let j = 0; j < o.p.length; j += 3) {
      const a = o.p[j]! * size, b = o.p[j + 1]! * size, d = o.p[j + 2]! * size, e = o.n[j]!, g = o.n[j + 2]!
      this.p.push(x + a * k + d * s + lean[0] * b, y + b, z - a * s + d * k + lean[1] * b); this.n.push(e * k + g * s, o.n[j + 1]!, -e * s + g * k)
      this.c.push(o.c[j]! * c[0], o.c[j + 1]! * c[1], o.c[j + 2]! * c[2])
    }
    for (const v of o.u) this.u.push(v)
    for (const v of o.t) this.t.push(v)
    for (const v of o.i) this.i.push(base + v)
  }
}
let earth_: THREE.Material | undefined
const earthSkin = () => (earth_ ??= material({ vertexColors: true, map: image('field_soil_d'), normalMap: image('field_soil_n', false), normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.93, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }))

type Made = { earth?: Part; leaf?: Part; wood?: Part }
/** One bed: x and z are from its middle, y is the height in the land. */
function bed(b: Built, shown: BedShown, level: Level, on: readonly [boolean, boolean], shade = false): Made { // on: another bed goes on from this end. shade: only what makes a shadow, and the earth makes none
  const { rr, rnd } = numbers(hash(b.id) + 5), s = hash(b.id) % 61, leaves = new Growing(), wood = new Wood(hash(b.id), level > 0), at = (u: number, v: number) => { const [x, z] = outOf(b, u, v); return [x - b.x, z - b.z] as const }, land = (u: number, v: number) => ground(...outOf(b, u, v))
  const bare = (k: number) => !shown.rows[k], edge = (u: number, v: number) => Math.min(HALF[0] - Math.abs(u), HALF[1] - Math.abs(v)) + 0.13 * (fbm(u * 2.6 + s, v * 2.6) - 0.5) + 0.06 * (noise(u * 11 + s, v * 11) - 0.5)
  const line = (k: number, u: number) => (k - 1) * APART + 0.018 * Math.sin(u * 4 + k * 2 + s) + 0.01 * Math.sin(u * 9 + k), over = (k: number, u: number, v: number) => (1 - smooth(Math.abs(v - line(k, u)) / (0.145 * (0.92 + 0.25 * noise(u * 5 + s, k * 7))), 0.3, 1.15)) * (1 - smooth(Math.abs(u), LONG - 0.02, LONG + 0.13))
  const rowAt = (v: number) => clamp(Math.round(v / APART) + 1, 0, 2)
  const holes: { u: number; v: number; r: number; deep: number; dark: number }[] = []
  const high = (u: number, v: number) => {
    const e = smooth(edge(u, v), 0, 0.2), k = rowAt(v), r = over(k, u, v), rough = 0.03 * (fbm(u * 8 + s, v * 8) - 0.5) + 0.018 * (noise(u * 23, v * 23 + s) - 0.5)
    let h = mix(0.004, 0.028, e) + e * ((bare(k) ? 0.05 * (0.6 + 0.8 * noise(u * 4, k + s)) : 0.08) * r + rough * (bare(k) ? 1.5 : 1))
    for (const o of holes) { const d = Math.hypot(u - o.u, v - o.v); if (d < o.r * 1.6) h -= o.deep * (1 - smooth(d, o.r * 0.35, o.r)) - o.deep * 0.35 * smooth(d, o.r * 0.8, o.r * 1.05) * (1 - smooth(d, o.r * 1.15, o.r * 1.6)) }
    return h
  }
  const set = (f: Form, u: number, v: number, size: number, turn = rnd() * TAU, c?: P3, lean?: [number, number]) => { const [x, z] = at(u, v); leaves.add(plant(f), x, land(u, v) + high(u, v) - 0.004, z, turn, size, c, lean) }
  const beanAt = (k: number, i: number, n: number) => mix(-0.66, 0.66, i / (n - 1)) + 0.03 * Math.sin(i * 7 + k * 3 + s)
  const standing = (f: Parameters<typeof crowd>[0], u: number, v: number, size: number, turn: number, c: P3) => { const [x, z] = at(u, v), from = leaves.p.length; leaves.add(crowd(f), x, 0, z, turn, size, c); for (let i = from; i < leaves.p.length; i += 3) { const [p, q] = local({ x: 0, z: 0, turn: b.turn }, leaves.p[i]!, leaves.p[i + 2]!); leaves.p[i + 1]! += land(p, q) + high(clamp(p, -LONG, LONG), line(rowAt(q), p)) - 0.02 } }
  // What is taken out leaves a hole, and so does a seed.
  shown.rows.forEach((r, k) => { if (r && r.stage > 0) return; for (let i = 0; i < (r ? 11 : 4); i++) { const u = r ? mix(-0.68, 0.68, i / 10) + rr(-0.015, 0.015) : rr(-0.68, 0.68), big = r ? 1 : rr(1.3, 2); holes.push({ u, v: line(k, u) + rr(-0.01, 0.01) * big, r: 0.029 * big, deep: r ? 0.022 : 0.016, dark: r ? 0.32 : 0.8 }) } })
  shown.rows.forEach((r, k) => {
    if (!isField(r) || r.stage === 0) return
    const strip = r.crop === 'grain' && r.stage > 2, n = strip ? [60, 34, 9][level]! : ROW[r.crop][level], grows = [0, mix(0.8, 1.25, r.part), mix(0.72, 1.2, r.part), mix(0.82, 1, r.part), 1][r.stage]!, dry = Math.round(r.dry * 2) as 0 | 1 | 2, many = r.crop === 'grain'
    // Grain is one strip: it goes on to the next bed, and where there is none it gets thin and low.
    if (strip) for (let i = 0; i < 2; i++) { if (noise(i * 5.3 + 2, k + s) < r.eaten * 1.15 - 0.1) continue; const u = (i - 0.5) * WIDE; const c = rr(0.92, 1.06); standing({ stage: r.stage, level, seed: Math.floor(rnd() * 3), dry, end: !on[i]!, ...(r.stem && { pale: true }) }, u, line(k, u), grows, b.turn + (i ? 0 : Math.PI), [c, c, c]) }
    const left = Array.from({ length: n }, (_, i) => i).sort((a, c) => noise(a * 7.7, k + s) - noise(c * 7.7, k + s)), gone = new Set(left.slice(0, Math.round(r.eaten * n)))
    for (let i = 0; i < n; i++) {
      const pole = r.crop === 'beans', u = pole ? beanAt(k, i, n) : mix(many ? -0.9 : -0.7, many ? 0.9 : 0.7, (many ? i + rnd() * 0.9 : i) / (n - 1 + (many ? 0.9 : 0))) + rr(-0.3, 0.3) * (many ? 0 : 1.4 / n), v = line(k, u) + (pole ? 0 : rr(-1, 1) * (many ? (strip ? 0.125 : 0.1) : 0.014)), size = pole && r.stage > 1 ? 1 : grows * (strip ? rr(0.74, 1.1) : rr(0.88, 1.1)), eaten = gone.has(i), light = rr(0.88, 1.1)
      set({ crop: r.crop, stage: r.stage, level, seed: Math.floor(rnd() * (level ? 3 : 4)), dry, ...(eaten && { eaten }), ...(r.stem && { pale: true }) }, u, v, size, undefined, [light * rr(0.95, 1.05), light, light])
      if (!many) holes.push({ u, v, r: r.stage < 2 ? 0.03 : 0.06 + 0.05 * Number(r.crop === 'cabbage') * r.stage, deep: 0, dark: r.stage < 2 ? 0.8 : 0.45 })
    }
  })
  // ---- the poles that beans climb, with one along their tops
  shown.rows.forEach((r, k) => {
    if (r?.crop !== 'beans') return
    const n = ROW.beans[level], tops: THREE.Vector3[] = [], o = numbers(k + 3)
    for (let i = 0; i < n; i++) { const u = beanAt(k, i, n), v = line(k, u), [x, z] = at(u, v), y = land(u, v) + high(u, v), top = V(x + o.rr(-0.012, 0.012), y + HIGH + o.rr(0.05, 0.12), z + o.rr(-0.012, 0.012)); timber(wood, V(x, y - 0.03, z), top, 0.0125, 0.009, { bend: 0.006, sides: [7, 5, 4][level]!, steps: [6, 4, 2][level]!, c: tint([1.05, 0.95, 0.85], o.rr(0.8, 1.1)) }); tops.push(V(x, y + HIGH + 0.02, z)) }
    const a = tops[0]!, z = tops.at(-1)!, way = z.clone().sub(a).normalize(), [sx, sz] = at(0, 1), side = V(sx, 0, sz).multiplyScalar(0.02)
    timber(wood, a.clone().addScaledVector(way, -0.1).add(side), z.clone().addScaledVector(way, 0.1).add(side), 0.012, 0.0095, { bend: 0.006, sides: [7, 5, 4][level]!, steps: [10, 5, 2][level]! })
    if (!level) for (const t of tops) lash(wood, t.clone().addScaledVector(side, 0.5), V(0, 1, 0), way, 0.011, 0.011, { turns: 2, thick: 0.0045 })
  })
  // ---- what he did not sow
  for (let i = 0, n = Math.round(shown.weeds * [54, 34, 14][level]!); i < n; i++) { const u = rr(-1, 1) * (HALF[0] - 0.12), v = (Math.floor(rnd() * 4) - 1.5) * APART + rr(-0.09, 0.09), [x, z] = at(u, v), l = rr(0.85, 1.15); leaves.add(weed(Math.floor(rnd() * 6), level), x, land(u, v) + high(u, v) - 0.004, z, rnd() * TAU, rr(0.6, 1.1) * mix(0.8, 1.35, shown.weeds) * (level === 2 ? 1.4 : 1), [l, l, l]) }
  const plants: Made = { ...(leaves.i.length && { leaf: firm(leaves) }), ...(wood.of('bark').i.length && { wood: firm(wood.of('bark')) }) }
  if (shade) return plants
  // ---- the earth
  const g = new Body(), nu = [54, 28, 14][level]!, nv = [44, 23, 11][level]!, damp: P3 = [0.62, 0.55, 0.49], pale: P3 = [1.52, 1.45, 1.34], poor: P3 = [1.25, 1.28, 1.3]
  g.sheet(nu, nv, (p, q) => {
    const u = (p - 0.5) * 2 * (HALF[0] + 0.12), v = (0.5 - q) * 2 * (HALF[1] + 0.12), k = rowAt(v), r = shown.rows[k], up = over(k, u, v), e = edge(u, v), [x, z] = at(u, v), dries = clamp(shown.dry + (r ? 0.12 : 0.3) + 0.45 * (up - 0.5) + 0.7 * (fbm(u * 5 + 3, v * 5 + s) - 0.5) - (r?.stage === 0 ? 0.9 * up : 0), 0, 1)
    let c = blend(damp, pale, dries); c = blend(c, poor, 0.5 * shown.tired); let dark = 1.12
    for (const o of holes) { const d = Math.hypot(u - o.u, v - o.v); if (d < o.r * 1.5) dark *= mix(o.dark, 1, smooth(d, o.r * 0.3, o.r * 1.5)) }
    return { p: V(x, land(u, v) + high(u, v), z), uv: [x * 0.85 + s, z * 0.85], c: tint(c, dark), t: smooth(e, 0, 0.14) }
  })
  for (let i = 0; i < [70, 22, 0][level]!; i++) { // small lumps, and a few stones
    const u = rr(-1, 1) * (HALF[0] - 0.08), v = rr(-1, 1) * (HALF[1] - 0.08), stone = rnd() < 0.1 + 0.2 * shown.tired, R = rr(0.006, 0.02) * (stone ? 0.8 : 1), [x, z] = at(u, v), m = V(x, land(u, v) + high(u, v) + R * 0.3, z), c: P3 = stone ? [2.2, 2.4, 2.7] : tint(blend(damp, pale, clamp(shown.dry + rr(0, 0.5), 0, 1)), rr(0.8, 1.15)), n = level ? 4 : 5
    g.sheet(n, 3, (p, q) => { const a = -p * TAU, e = (q - 0.5) * Math.PI, w = Math.cos(e), j = 0.75 + 0.5 * noise(Math.cos(a) * 2 + i * 3, Math.sin(a) * 2 + q * 4); return { p: V(Math.cos(a) * w * R * j, Math.sin(e) * R * 0.75 * j, Math.sin(a) * w * R * j).add(m), uv: [p * 0.06 + i * 0.13, q * 0.05 + i * 0.07], c, t: 1 } }, true)
  }
  return { earth: firm(g), ...plants }
}

/** Pieces of a fence with the posts that they share. A piece that he swung open at its end hangs there like a gate. */
const PIECE = 1.6, away = (a: At, b: At) => Math.hypot(a[0] - b[0], a[1] - b[1]), ends = (b: Built): [At, At] => [outOf(b, -PIECE / 2, 0), outOf(b, PIECE / 2, 0)]
type At = readonly [number, number]
function hingeOf(b: Built, all: Built[]): -1 | 1 | undefined { // one end is loose. At the other one there is a post, and past that a gap as wide as the piece, with the next post behind it
  const e = ends(b), by = (p: At) => all.filter(o => o !== b && ends(o).some(q => away(p, q) < 0.4)), beside = [by(e[0]), by(e[1])]
  for (const [i, j] of [[0, 1], [1, 0]] as const) {
    if (beside[i].length === 0 || beside[j].length > 0) continue
    const h = e[i], way = [(e[j][0] - h[0]) / PIECE, (e[j][1] - h[1]) / PIECE] as const
    for (const s of [-1, 1]) { const far: At = [h[0] - way[1] * PIECE * s, h[1] + way[0] * PIECE * s]; if (by(far).length && !all.some(o => away([o.x, o.z], [(h[0] + far[0]) / 2, (h[1] + far[1]) / 2]) < 0.3)) return i ? 1 : -1 }
  }
  return undefined
}
function fence(b: Built, all: Built[], level: Level, work: number, gates: ReadonlySet<string>): Made {
  const o = new Wood(hash(b.id), level > 0, [0.4, 0.31, 0.18]), { rr } = o.r, at = (u: number, h: number, v = 0) => { const [x, z] = outOf(b, u, v); return V(x - b.x, ground(x, z) + h, z - b.z) }, half = PIECE / 2, swings = hingeOf(b, all), e = ends(b), by = (i: 0 | 1) => all.some(q => q !== b && ends(q).some(p => away(p, e[i]) < 0.4)), hinge = swings ?? (gates.has(b.id) ? (by(1) && !by(0) ? 1 : -1) : undefined), [sx, sz] = outOf({ x: 0, z: 0, turn: b.turn }, 0, 1), side = V(sx, 0, sz), up = V(0, 1, 0), sides = [9, 6, 4][level]!, steps = [6, 3, 2][level]!
  const gate = (q: Built) => gates.has(q.id) || hingeOf(q, all) !== undefined, mine = (i: 0 | 1) => !all.some(q => q !== b && (hinge ? !gate(q) : q.id < b.id && !gate(q)) && ends(q).some(p => away(p, e[i]) < 0.35)), bark = (): P3 => tint([1.0, 0.9, 0.8], rr(0.8, 1.15))
  const post = (u: number, h: number, r: number) => { const lean = V(rr(-0.03, 0.03), 0, rr(-0.03, 0.03)); timber(o, at(u, -0.08), at(u, h).add(lean), r, r * 0.86, { sides, steps, c: bark(), bend: 0.012, stubs: level ? 0 : 1, end: [1.05, 0.95, 0.8] }) }
  const rail = (u0: number, u1: number, h0: number, h1: number, off: number, r = 0.022) => timber(o, at(u0, h0, off), at(u1, h1, off), r, r * 0.8, { sides: Math.max(4, sides - 1), steps: steps + 2, c: bark(), bend: 0.012, stubs: level ? 0 : 1 })
  const tie = (u: number, h: number, off: number, r: number) => { if (!level) lash(o, at(u, h, off / 2), up, V(e[1][0] - e[0][0], 0, e[1][1] - e[0][1]).normalize(), r, 0.021, { turns: 2, thick: 0.0052, apart: side.clone().multiplyScalar(Math.sign(off)) }) }
  if (hinge && work >= 1) { // the gate: two short posts, three rails and one across them. It hangs at the post of its neighbour, and when it is shut a ring of vine holds its other end
    const shut = by(0) && by(1); for (const [u, i] of [[-half, 0], [half, 1]] as const) if (mine(i) && (shut || Math.sign(u) === hinge)) post(u, rr(0.95, 1.05), 0.044)
    const u0 = hinge * (half - 0.11), u1 = -hinge * (half - 0.09), hs = [0.2, 0.46, 0.74]
    for (const u of [u0, u1]) timber(o, at(u, 0.1), at(u, 0.86), 0.027, 0.023, { sides, steps: 3, c: bark(), bend: 0.006 })
    for (const h of hs) { rail(u0 + hinge * 0.06, u1 - hinge * 0.06, h, h, 0.043, 0.019); tie(u0, h, 0.043, 0.026); tie(u1, h, 0.043, 0.026) }
    timber(o, at(u0, 0.14, 0.074), at(u1, 0.8, 0.074), 0.017, 0.014, { sides: Math.max(4, sides - 1), steps: steps + 2, c: bark(), bend: 0.01 })
    if (!level) for (const [h, hang] of [[0.28, hinge], [0.66, hinge], ...(shut ? [[0.8, -hinge]] : [])] as [number, number][]) { const m = at(hang * (half - 0.055), h); o.of('rope').tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 8) * TAU, p = side.clone().multiplyScalar(Math.sin(a) * 0.045), q = at(hang * (half - 0.055) + Math.cos(a) * 0.095, h); return q.add(p).setY(m.y + (i / 24 - 0.5) * 0.035) }), 0.0055, 4, tint(o.tie, 1.05), { steps: 24, long: 14 }) }
    return { wood: firm(o.of('bark')) }
  }
  // He sets the posts first, and then he ties the rails to them.
  const posts = [[-half, 0], [half, 1], [0, 2]] as const, n = work * 5
  posts.forEach(([u, i], k) => { if (k < n && (i === 2 || mine(i))) post(u, rr(0.86, 1.02) - (i === 2 ? 0.12 : 0), i === 2 ? 0.032 : 0.042) })
  for (const [k, h] of [0.32, 0.66].entries()) if (3 + k < n) { const off = k ? 0.055 : -0.055, a = h + rr(-0.03, 0.03), c = h + rr(-0.03, 0.03), x0 = -half - rr(0.07, 0.16), x1 = half + rr(0.07, 0.16); rail(x0, x1, a, c, off); for (const u of [-half, 0, half]) tie(u, mix(a, c, (u + half) / PIECE), off, u ? 0.038 : 0.029) }
  return o.of('bark').i.length ? { wood: firm(o.of('bark')) } : {}
}
/** A figure of poles that stands like a man, so the birds stay away. It has straw only when he put something like that in it. */
const isMan = (b: Built) => b.what === 'figure' && b.mix.body?.need !== 0 && !(stuff(madeOf(b, 'body'))?.hard || (stuff(madeOf(b, 'body'))?.sticky ?? 0) > 0.5)
function man(b: Built, level: Level): Made {
  const o = new Wood(hash(b.id), level > 0), { rr, rnd } = o.r, leaves = new Growing(), y = ground(b.x, b.z), p = (u: number, h: number, v = 0) => { const [x, z] = outOf(b, u, v); return V(x - b.x, y + h, z - b.z) }, sides = [9, 6, 4][level]!, parts = Object.keys(b.mix.body?.parts ?? {}).map(k => stuff(k)), soft = parts.some(s => (s?.leafy ?? 0) > 0.3 || s?.cloth)
  timber(o, p(0, -0.1), p(0.02, 1.32), 0.036, 0.028, { sides, c: [1, 0.9, 0.8], stubs: level ? 0 : 2 }); timber(o, p(-0.52, 0.93, 0.05), p(0.52, 0.99, 0.05), 0.025, 0.019, { sides, bend: 0.03, c: [1.05, 0.95, 0.82] }); timber(o, p(0.2, -0.05, -0.16), p(-0.02, 0.8, -0.035), 0.022, 0.017, { sides, c: [0.95, 0.85, 0.75] })
  lash(o, p(0.01, 0.96, 0.025), V(0, 1, 0), p(1, 0).sub(p(0, 0)), 0.031, 0.024, { turns: 4, thick: 0.007 })
  if (soft) { const straw = straws(level); const put = (m: THREE.Vector3, turn: number, size: number, lean: [number, number] = [0, 0]) => leaves.add(straw, m.x, m.y, m.z, turn, size, tint([1, 1, 1], rr(0.85, 1.1)), lean)
    for (let i = 0; i < 3; i++) { put(p(0.01, 0.62 + i * 0.13, 0.02), rnd() * TAU, 0.95 - i * 0.12) }; put(p(0.02, 1.12), 0, 0.62); for (const e of [-1, 1]) for (let i = 0; i < 2; i++) put(p(e * (0.28 + i * 0.16), 0.82, 0.05), rnd() * TAU, 0.42) }
  return { wood: firm(o.of('bark')), ...(leaves.i.length && { leaf: firm(leaves) }) }
}
/** Some plants of one kind that nobody sowed, in the grass. */
function wild(w: WildShown, level: Level): Made {
  const { rr, rnd } = numbers(hash(w.id) + 3), leaves = new Growing(), n = Math.round({ carrots: 7, cabbage: 3, onions: 8, potatoes: 4, beans: 4, grain: 30 }[w.crop] * Math.max(w.much, 0.15)), wide = w.crop === 'grain' ? 0.55 : 0.5
  if (w.much <= 0) return {}
  for (let i = 0; i < n; i++) { const a = i * 2.4 + rr(-0.4, 0.4), q = wide * Math.sqrt((i + 0.5) / n), x = Math.cos(a) * q, z = Math.sin(a) * q; leaves.add(plant({ crop: w.crop, stage: w.stage || 1, level, seed: Math.floor(rnd() * 3), dry: 0 }), x, ground(w.x + x, w.z + z) - 0.008, z, rnd() * TAU, rr(0.68, 0.92), [0.95, 0.95, 0.9]) }
  return { leaf: firm(leaves) }
}

/** Thousands of triangles of one thing with its shadow, at each level, at the most. By them the limit of all is kept: LIMIT for a laptop and for a phone. ROWS: one row from a young plant on. EARTH: a bed without what grows in it. */
type Cost = readonly [number, number, number]
const LIMIT = [240, 77] as const, ROWS: Record<FieldCrop, Cost> = { carrots: [5.8, 1.8, 0.5], cabbage: [11.6, 2.7, 0.85], onions: [7.9, 2.5, 1.15], potatoes: [4.7, 1.6, 0.45], beans: [27.6, 6.8, 1.7], grain: [9.5, 3.4, 1.5] }, YOUNG: Cost = [2, 0.9, 0.35], EARTH: Cost = [6.9, 1.9, 0.35], PIECES: Cost = [5.5, 0.9, 0.85], OTHERS: Cost = [15, 4.1, 2.4]
const costOf = (s: BedShown): Cost => [0, 1, 2].map(l => EARTH[l]! + s.rows.reduce((a, r) => a + (isField(r) && r.stage > 1 ? ROWS[r.crop] : YOUNG)[l]!, 0)) as unknown as Cost
type Item = { id: string; x: number; z: number; small?: true; cost: Cost; key: string; make: (level: Level, shade?: boolean) => Made }
/** shade: what makes its shadow, one step simpler than what one sees. */
type Had = { x: number; z: number; key: string; level: Level; made: Made; shade: Made }
export class Field {
  readonly root = new THREE.Group()
  changed = 0
  #had = new Map<string, Had>()
  #mesh: Partial<Record<keyof Made, THREE.Mesh>> = {}
  #lies = new Map<string, string>(); #dug = 0
  /** How high the ground is there, for its key: when he digs, what stands there is made again. It is read again only when the ground is another one. */
  #lie(b: { x: number; z: number; turn: number }, u: number, v: number): string { const k = `${b.x},${b.z},${b.turn},${u}`, had = this.#lies.get(k); if (had !== undefined) return had; const is = [[0, 0], [-u, -v], [u, -v], [-u, v], [u, v]].map(p => ground(...outOf(b, p[0]!, p[1]!)).toFixed(2)).join(); this.#lies.set(k, is); return is }
  /** The beds and fences that this draws. made.ts leaves them out. */
  static takes(shown: FarmShown | undefined, built: Built[]): Set<string> { const beds = new Set(shown?.beds.map(b => b.bed)); return new Set(shown ? built.filter(b => beds.has(b.id) || b.what === 'fence' || isMan(b)).map(b => b.id) : []) }
  /** dug: another number when he changed the ground. work: how much of a thing is done now. */
  update(shown: FarmShown | undefined, built: Built[], camera: THREE.Camera, phone: boolean, all: boolean, dug = 0, work: (b: Built) => number = done): void {
    if (dug !== this.#dug || this.#lies.size > 500) { this.#dug = dug; this.#lies.clear() }
    const c = camera.position, items: (Item & { far: number })[] = [], put = (o: Item) => { const far = Math.hypot(o.x - c.x, o.z - c.z); if (far < SEEN) items.push({ ...o, far: far - 0.3 * (2 - (this.#had.get(o.id)?.level ?? 2)) }) } // what is fine already counts as a little nearer, so two things that are equally far do not change places all the time
    const laid = (shown?.beds ?? []).flatMap(s => { const b = built.find(b => b.id === s.bed); return b ? [{ b, s }] : [] })
    for (const { b, s } of laid) { const on = [-1, 1].map(i => { const [x, z] = outOf(b, i * 1.76, 0); return laid.some(o => Math.hypot(o.b.x - x, o.b.z - z) < 0.35) }) as [boolean, boolean]; put({ id: b.id, x: b.x, z: b.z, cost: costOf(s), key: `${b.turn.toFixed(2)} ${this.#lie(b, 1, 0.8)} ${JSON.stringify([on, s.rows, s.dry, s.weeds, s.tired])}`, make: (l, shade) => bed(b, s, l, on, shade) }) }
    const fences = shown ? built.filter(b => b.what === 'fence' && !b.held) : [], gates = new Set(shown?.gates ?? []), spot = (b: Built) => `${b.x.toFixed(2)},${b.z.toFixed(2)},${b.turn.toFixed(2)}`
    for (const b of fences) { const is = Math.round(5 * work(b)) / 5, by = fences.filter(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < 3.4); put({ id: b.id, x: b.x, z: b.z, small: true, cost: PIECES, key: `${is} ${this.#lie(b, PIECE / 2, 0)} ${[b, ...by].map(b => spot(b) + (gates.has(b.id) ? 'gate' : '')).join()}`, make: l => fence(b, fences, l, is, gates) }) }
    for (const b of shown ? built : []) if (isMan(b) && !b.held) put({ id: b.id, x: b.x, z: b.z, small: true, cost: OTHERS, key: `${spot(b)} ${this.#lie(b, 0.5, 0)} ${Object.keys(b.mix.body?.parts ?? {}).join()}`, make: l => man(b, l) })
    for (const w of shown?.wild ?? []) put({ id: `wild ${w.id}`, x: w.x, z: w.z, small: true, cost: OTHERS, key: `${w.stage} ${w.much.toFixed(1)} ${this.#lie({ ...w, turn: 0 }, 0.4, 0.4)}`, make: l => wild(w, l) })
    items.sort((a, b) => a.far - b.far)
    const reach = phone ? [1.7, 9] : [7, 26], most = phone ? [1, 3] : [2, 12]
    let fresh = false, budget = all ? Infinity : 1
    const want = new Set(items.map(o => o.id))
    for (const id of this.#had.keys()) if (!want.has(id)) { this.#had.delete(id); fresh = true }
    let beds = 0, others = 0, left = LIMIT[phone ? 1 : 0] - items.reduce((a, o) => a + o.cost[2], 0)
    items.forEach(o => {
      const i = o.small ? others++ : beds++, had = this.#had.get(o.id), near = (l: 0 | 1) => i < (o.small ? (phone ? 2 : 3) : 1) * most[l]! && o.far < reach[l]! * (had && had.level <= l ? 1.2 : 1) && o.cost[l] - o.cost[2] <= left, level: Level = near(0) ? 0 : near(1) ? 1 : 2
      left -= o.cost[level] - o.cost[2]
      if ((had?.key === o.key && had.level === level) || budget <= 0) return
      budget--; fresh = true; const made = o.make(level); this.#had.set(o.id, { x: o.x, z: o.z, key: o.key, level, made, shade: level < 2 ? o.make((level + 1) as Level, true) : made })
    })
    if (fresh) { this.changed++; this.#join() }
  }
  /** One mesh for each skin, with all things in it. */
  #join() {
    const list = [...this.#had.values()], first = list[0]
    if (first) this.root.position.set(Math.round(first.x), 0, Math.round(first.z))
    for (const k of ['earth', 'leaf', 'wood'] as const) {
      const parts = list.flatMap(h => (h.made[k] ? [{ h, m: h.made[k] }] : [])), seen = parts.length, was = this.#mesh[k]
      was?.geometry.dispose()
      if (!parts.length) { if (was) { was.visible = false; was.geometry = new THREE.BufferGeometry() } continue }
      if (k !== 'earth') for (const h of list) if (h.shade[k]) parts.push({ h, m: h.shade[k] })
      let dots = 0, corners = 0, main = 0
      for (const { m } of parts) { dots += m.t.length; corners += m.i.length }
      const wide = k === 'earth' ? 4 : 3, p = new Float32Array(dots * 3), n = new Float32Array(dots * 3), u = new Float32Array(dots * 2), c = new Float32Array(dots * wide), t = new Float32Array(dots), ix = new Uint32Array(corners)
      let a = 0, b = 0
      for (const [j, { h, m }] of parts.entries()) {
        if (j === seen) main = b
        const dx = h.x - this.root.position.x, dz = h.z - this.root.position.z
        n.set(m.n, a * 3); u.set(m.u, a * 2); t.set(m.t, a)
        for (let i = 0; i < m.t.length; i++) { const q = (a + i) * 3; p[q] = m.p[i * 3]! + dx; p[q + 1] = m.p[i * 3 + 1]!; p[q + 2] = m.p[i * 3 + 2]! + dz; for (let j = 0; j < 3; j++) c[(a + i) * wide + j] = m.c[i * 3 + j]!; if (wide === 4) c[(a + i) * 4 + 3] = m.t[i]! }
        for (let i = 0; i < m.i.length; i++) ix[b + i] = m.i[i]! + a
        a += m.t.length; b += m.i.length
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, wide)); if (k !== 'earth') g.setAttribute('aTile', new THREE.BufferAttribute(t, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1))
      if (!main) main = corners
      g.setDrawRange(0, main); g.userData.shade = [main, corners - main]
      if (was) { was.geometry = g; was.visible = true; continue }
      const mesh = (this.#mesh[k] = new THREE.Mesh(g, k === 'earth' ? earthSkin() : k === 'leaf' ? cropSkin() : timberSkin()))
      mesh.name = `field ${k}`; mesh.receiveShadow = true; mesh.castShadow = k !== 'earth'; mesh.layers.set(NO_MIRROR); this.root.add(mesh)
      if (k === 'earth') mesh.renderOrder = -2.5 // over the trodden ground, and before all that is clear: the water, the rain, the smoke, the light of a lamp and the shade under an animal
      mesh.onBeforeShadow = (_r, _o, _c, _s, g) => { const [from, many] = g.userData.shade as [number, number]; g.setDrawRange(from, many) }; mesh.onAfterShadow = (_r, _o, _c, _s, g) => { g.setDrawRange(0, (g.userData.shade as [number, number])[0]) }
    }
  }
}
