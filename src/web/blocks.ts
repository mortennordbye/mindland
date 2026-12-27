/** The blocks that come out of a rock, and those with flat sides. Each one has its own size, tone and broken corners: he works with a stone in his paw, and not with a saw. */
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { stuff } from '../shared/craft.ts'
import { lookOf } from '../shared/kinds.ts'
import type { Parts, V3 } from './parts.ts'

/** Is it a large, hard piece that he moves one at a time? */
export const isBlock = (id: string): boolean => { if (id[0] !== '~') return false; const s = stuff(id); return s.kg > 3 && (s.hard ?? 0) >= 0.7 && lookOf(id).base === 'block' }
/** Metres: how long a block is, how high and how deep. */
export const BLOCK_SIZE: V3 = [0.32, 0.19, 0.22]

const wave = (x: number, y: number, z: number, o: number) => Math.sin(x * 9 + o + 2 * Math.sin(z * 7 + o)) * 0.5 + Math.sin(y * 17 + z * 13 + o * 3) * 0.3 + Math.sin(x * 29 - z * 23 + o * 5) * 0.2
/** One block on y 0, long along x. soot: the way of the fire, seen from the block. */
export function block(o: Parts, id: string, soot?: V3): void {
  const flat = Math.min(1, Math.max(0, ((stuff(id).flat ?? 0) - 0.6) / 0.35)), rough = 1 - 0.62 * flat, own = o.rnd() * 20, grey = o.rnd(), [w, h, d] = BLOCK_SIZE.map((v, i) => v * o.rr(i === 1 ? 0.86 : 0.8, i === 1 ? 1.1 : 1.16)) as V3
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(w, h, d, ...((o.fine ? [2, 1, 1] : [7, 4, 5]) as V3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4)
  const a = g.attributes.position!, p = new THREE.Vector3(), cuts: { n: THREE.Vector3; d: number }[] = []
  // Pieces that jumped off at its corners and edges.
  for (let i = 0; i < (o.fine ? 2 : 9); i++) {
    const s = [0, 1, 2].map(() => (o.rnd() < 0.5 ? -1 : 1)), edge = i % 3 ? Math.floor(o.rnd() * 3) : -1, n = new THREE.Vector3(...s.map((v, k) => (k === edge ? v * o.rr(0, 0.25) : v * o.rr(0.5, 1))) as V3).normalize(), far = Math.abs(n.x) * w / 2 + Math.abs(n.y) * h / 2 + Math.abs(n.z) * d / 2
    cuts.push({ n, d: far - o.rr(0.008, 0.034) * (0.65 + 0.7 * rough) })
  }
  const lean = [o.rr(-0.09, 0.09), o.rr(-0.1, 0.1), o.rr(-0.09, 0.09)].map(v => v * rough) as V3
  for (let i = 0; i < a.count; i++) {
    p.fromBufferAttribute(a, i); const [x, y, z] = [p.x, p.y, p.z]
    p.x += y * lean[0] + z * lean[1]; p.z += y * lean[2]; p.y += (x * lean[0] + z * lean[2]) * 0.8 * (y > 0 ? 1 : 0)
    const k = 0.013 * rough + 0.0025
    if (Math.abs(x) > w * 0.49) p.x += k * wave(y * 3, z, x, own) * Math.sign(x)
    if (y > h * 0.49) p.y += k * wave(x, y, z, own + 3)
    if (Math.abs(z) > d * 0.49) p.z += k * wave(x, y, z, own + 7) * Math.sign(z)
    for (const c of cuts) { const over = p.dot(c.n) - c.d; if (over > 0) p.addScaledVector(c.n, -over) }
    a.setXYZ(i, p.x, p.y + h / 2, p.z)
  }
  g = g.toNonIndexed(); g.computeVertexNormals()
  const at = g.attributes.position!, N = g.attributes.normal!, uv = new Float32Array(at.count * 2), warm = o.rr(-0.05, 0.06), tone: V3[] = []
  for (let i = 0; i < at.count; i++) {
    const n: V3 = [N.getX(i), N.getY(i), N.getZ(i)], q: V3 = [at.getX(i), at.getY(i), at.getZ(i)], f = n.map(Math.abs), k = f.indexOf(Math.max(...f)), [u, v] = [0, 1, 2].filter(j => j !== k) as [number, number]
    uv[i * 2] = q[u]! * 1.4 + own; uv[i * 2 + 1] = q[v]! * 1.4 + own * 0.7
    // Earth at its foot, a paler place where a chip is gone, and black on the side to the fire.
    const chip = Math.max(...f) < 0.93 ? 1.1 : 1, foot = 0.72 + 0.28 * Math.min(1, q[1] / 0.06), fire = soot ? Math.max(0, n[0] * soot[0] + n[1] * soot[1] + n[2] * soot[2]) : 0, black = soot ? 1 - Math.min(0.86, 1.25 * fire * (0.75 + 0.25 * Math.sin(q[0] * 31 + own)) + 0.3 * Math.max(0, (q[0] * soot[0] + q[2] * soot[2]) / (d / 2)) * (n[1] > 0.6 ? 1 : 0)) : 1, l = chip * foot * black
    tone.push([l * (1 + warm), l, l * (1 - warm * 0.8)])
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const l = 0.86 + 0.34 * grey
  o.put('stone', g, [1.0 * l, 0.965 * l, 0.89 * l], [0, 0, 0], [0, 0, 0], false, 0.1, i => tone[i]!)
}

/** Where the blocks of a heap lie: each on its own place, and from the fifth on over the others. In metres from the middle. */
export const pileOf = (i: number): { p: V3; turn: number } => {
  const t = (k: number) => { const v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v) - 0.5 }, up = Math.floor(i / 4), k = i % 4, spread = up ? 0.2 : 0.29
  return { p: [(k % 2 ? 1 : -1) * spread * (up ? 0.75 : 1) + 0.05 * t(12.9), up * BLOCK_SIZE[1] * 0.96 - 0.02, (k > 1 ? 1 : -1) * spread * 0.62 + 0.04 * t(78.2)], turn: t(37.7) * (up ? 1.3 : 0.45) + (up % 2 ? 1.2 : 0) }
}
