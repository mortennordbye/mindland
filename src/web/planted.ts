/** What he planted, while it is small: the seed under its dark earth, a shoot, a thin small tree, and the sticks round it. From LARGE on it is one of the trees of the land: see Trees.planted(). */
import * as THREE from 'three'
import { ground } from '../shared/land.ts'
import { highOf, shareOf, sortOf, UP, type PlantShown } from '../shared/planted.ts'
import type { Tree } from '../shared/terrain.ts'
import { leaf } from './bees.ts'
import type { Parts, V3 } from './parts.ts'

/** Metres: from here on it is drawn with the form of a tree of the land. */
export const LARGE = 1.45, LARGE_PINE = 0.45 // a needle tree of the land has branches down to the ground, so its form is right for a small one too
export const isLarge = (p: PlantShown): boolean => !p.dead && highOf(p.kind, p.size, p.up) >= (p.kind === 'pine' ? LARGE_PINE : LARGE)
export const treeFor = (p: PlantShown): Tree => ({ model: sortOf(p.kind).model, x: p.x, z: p.z, size: p.size * shareOf(p.kind, p.up), turn: p.turn, trunk: 0.3 })
const GREEN: Record<PlantShown['kind'], V3> = { oak: [0.185, 0.285, 0.032], pine: [0.085, 0.175, 0.045], apple: [0.17, 0.27, 0.045], nut: [0.205, 0.3, 0.035], birch: [0.2, 0.31, 0.05], rowan: [0.14, 0.26, 0.05] }, SIZE = { oak: 1, pine: 1, apple: 0.8, nut: 1.15, birch: 0.62, rowan: 0.7 }

/** The sticks round one that has the form of a tree already. */
export const fence = (o: Parts, p: PlantShown): void => o.at(new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, ground(p.x, p.z), p.z), () => ring(o))
/** leaves: 0 to 1, how much of them the season has. fall: how yellow they are. fine: less when many of them stand here. */
export function plant(o: Parts, p: PlantShown, leaves: number, fall: number, fine = 1) {
  const y = ground(p.x, p.z), high = Math.max(0.05, highOf(p.kind, p.size, p.up)), put = new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, y, p.z)
  o.at(put, () => {
    if (p.up < 30) { // the earth that he opened
      const R = 0.155, fade = Math.min(1, p.up / 30), g = new THREE.SphereGeometry(R, 20, 6, 0, 6.2832, 0, 1.4).scale(1, 0.2, 1), q = g.attributes.position!
      for (let i = 0; i < q.count; i++) { const k = 1 + 0.14 * Math.sin(q.getX(i) * 51 + p.x) * Math.sin(q.getZ(i) * 47); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k * (1 - 0.6 * fade) - 0.012, q.getZ(i) * k) }
      g.computeVertexNormals(); o.plain(g, p.dry ? 0x6b5a44 : 0x3a2a1c)
    }
    if (p.fence) ring(o)
    if (p.up < UP) return
    const G = GREEN[p.kind], dry = p.dry || p.dead, mix = (k: number): V3 => { const c = [...G] as V3, f: V3 = p.dead ? [0.2, 0.12, 0.05] : p.dry ? [0.19, 0.18, 0.06] : [0.36, 0.2, 0.03], t = p.dead ? 1 : p.dry ? 0.6 : p.kind === 'pine' ? 0 : fall * 0.85; return [0, 1, 2].map(i => (c[i]! + (f[i]! - c[i]!) * t) * k) as V3 }, tall = p.eaten ? high * 0.6 : high
    if (tall < 0.45) shoot(o, p, tall, mix, dry ? 0.5 : 0, leaves); else small(o, p, tall, mix, dry ? 0.12 : 0, leaves, fine)
  })
}
const stem = (o: Parts, all: V3[], r: number, colour: V3, thin = 0.35, around = 6, fine = 4) => {
  const line = new THREE.CatmullRomCurve3(all.map(a => new THREE.Vector3(...a))), n = fine * (all.length - 1), g = new THREE.TubeGeometry(line, n, r, around), p = g.attributes.position!, P = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / (around + 1)) / n, m = line.getPoint(t); P.fromBufferAttribute(p, i).sub(m).multiplyScalar(1 - (1 - thin) * t).add(m); p.setXYZ(i, P.x, P.y, P.z) }
  g.computeVertexNormals(); o.plain(g, new THREE.Color(...colour).getHex()); return line
}
/** A stem with a few large leaves at its top. A needle tree opens like a small star. */
function shoot(o: Parts, p: PlantShown, high: number, green: (k: number) => V3, hangs: number, leaves: number) {
  const H = Math.max(high, 0.09), bend = 0.12 * H, line = stem(o, [[0, 0, 0], [bend * 0.3, H * 0.5, 0], [bend, H, bend * 0.4]], 0.0045 + 0.008 * H, p.kind === 'pine' ? [0.2, 0.12, 0.05] : [0.16, 0.17, 0.06])
  if (p.eaten) return
  if (p.kind === 'pine') { const rows = 1 + Math.round(H * 9); for (let k = 0; k < rows; k++) { const m = line.getPoint(1 - (k / rows) * 0.8), l = 0.055 + 0.03 * k ** 0.7; for (let i = 0; i < 11; i++) { const a = i * 0.571 + k, e: V3 = [m.x + Math.sin(a) * l, m.y + 0.028 - hangs * 0.05 + 0.012 * Math.sin(i * 3), m.z + Math.cos(a) * l]; leaf(o, [m.x, m.y, m.z], e, 0.007, green(0.8 + 0.4 * o.rnd()), 0.01) } } return }
  const n = Math.max(2, Math.round((2 + H * 26) * Math.max(0.15, leaves)))
  for (let i = 0; i < n; i++) { const t = i < 2 ? 1 : 1 - (i / n) * 0.6, m = line.getPoint(t), a = i * 2.4 + (i === 1 ? 0.74 : 0), l = (0.055 + 0.055 * Math.min(1, H * 4) * (0.7 + 0.5 * o.rnd())) * SIZE[p.kind], e: V3 = [m.x + Math.sin(a) * l, m.y + l * (0.45 - hangs * 2), m.z + Math.cos(a) * l]; leaf(o, [m.x, m.y, m.z], e, l * 0.52, green(0.85 + 0.4 * o.rnd()), l * 0.2) }
}
/** A thin trunk with some branches, and the leaves on them. */
function small(o: Parts, p: PlantShown, H: number, green: (k: number) => V3, hangs: number, leaves: number, fine: number) {
  const bark: V3 = p.kind === 'pine' ? [0.17, 0.105, 0.06] : p.kind === 'nut' ? [0.2, 0.15, 0.1] : p.kind === 'birch' ? [0.42, 0.36, 0.3] : [0.19, 0.15, 0.11], R = 0.006 + 0.011 * H, line = stem(o, [[0, -0.03, 0], [0.03 * H, H * 0.35, -0.02 * H], [-0.02 * H, H * 0.7, 0.02 * H], [0.01, H, 0]], R, bark, 0.3, 7), many = Math.round(9 + 14 * H)
  for (let k = 0; k < many; k++) {
    const t = (p.kind === 'pine' ? 0.1 : 0.27) + ((p.kind === 'pine' ? 0.88 : 0.7) * (k + 0.5)) / many, m = line.getPoint(t), a = k * 2.4 + p.turn + (o.rnd() - 0.5), L = H * (p.kind === 'pine' ? 0.4 * (1.04 - t) + 0.02 : 0.34 * Math.sin(Math.PI * (0.22 + 0.72 * t)) + 0.05) * (0.8 + 0.4 * o.rnd()), up = p.kind === 'pine' ? 0.12 : 0.45 + 0.5 * o.rnd() - hangs, e: V3 = [m.x + Math.sin(a) * L, m.y + L * up, m.z + Math.cos(a) * L], from: V3 = [m.x, m.y, m.z]
    const twig = stem(o, [from, [(m.x + e[0]) / 2, (m.y + e[1]) / 2 + L * 0.06, (m.z + e[2]) / 2], e], R * 0.42 * (1.15 - 0.6 * t), bark, 0.3, 3, 2)
    if (p.kind === 'pine') { const n = Math.round((8 + 46 * L) * fine); for (let i = 0; i < n; i++) { const q = twig.getPoint((i + 1) / n), w = i * 2.1, l = 0.06 + 0.02 * o.rnd(); leaf(o, [q.x, q.y, q.z], [q.x + Math.sin(a + Math.sin(w) * 1.4) * l, q.y + Math.cos(w) * 0.022 + 0.008, q.z + Math.cos(a + Math.sin(w) * 1.4) * l], 0.021, green(0.7 + 0.6 * o.rnd()), 0, 0, true) } continue }
    // The leaves stand in loose bunches round the end of each branch, and not in a row.
    const n = Math.round((9 + 32 * L) * leaves * fine), l = 0.115 * SIZE[p.kind]
    for (let i = 0; i < n; i++) { const q = twig.getPoint(0.35 + 0.65 * ((i + 1) / n) ** 0.7), w = o.rnd() * 6.283, v = o.rnd() * 1.7 - 0.6, b = (0.02 + 0.32 * L) * o.rnd(), x = q.x + Math.sin(w) * b, z = q.z + Math.cos(w) * b, h = q.y + v * b * 0.8, s = l * (0.7 + 0.55 * o.rnd()), g = w + o.rnd() - 0.5; leaf(o, [x, h, z], [x + Math.sin(g) * s, h + s * (0.9 * o.rnd() - 0.35 - hangs * 5), z + Math.cos(g) * s], s * 0.6, green((0.62 + 0.5 * o.rnd()) * (0.85 + 0.3 * v)), s * 0.25, 2.4 * (o.rnd() - 0.5), true) }
  }
}
/** The fence: sticks in the earth, close to each other, with two thin ones bound round them. */
function ring(o: Parts) {
  const R = 0.34, N = 15
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832 + 0.05 * Math.sin(i * 7), h = 0.52 + 0.1 * Math.sin(i * 4.1), l = 0.05 * Math.sin(i * 2.7); stem(o, [[Math.sin(a) * R, -0.08, Math.cos(a) * R], [Math.sin(a) * (R + 0.01), h * 0.5, Math.cos(a) * (R + 0.01)], [Math.sin(a + l) * (R + 0.03), h, Math.cos(a + l) * (R + 0.03)]], 0.0125 + 0.003 * Math.sin(i * 3), i % 3 ? [0.24, 0.17, 0.11] : [0.3, 0.23, 0.16], 0.7, 5, 1) }
  for (const y of [0.17, 0.37]) { const g = new THREE.TorusGeometry(R + 0.008, 0.0085, 4, 34).rotateX(Math.PI / 2), q = g.attributes.position!; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getX(i), q.getZ(i)), k = 1 + 0.05 * Math.sin(a * N * 0.5 + y * 40); q.setXYZ(i, q.getX(i) * k, q.getY(i) + 0.012 * Math.sin(a * 3 + y * 9), q.getZ(i) * k) } g.computeVertexNormals(); o.plain(g, 0x7a5c3a, [0, y, 0]) }
}
