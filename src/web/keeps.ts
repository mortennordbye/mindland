/** How the places that keep his things look, and the real things on them, as many as he has: the rack, the line under his roof. */
import * as THREE from 'three'
import { stuff } from '../shared/craft.ts'
import type { Built, Goods } from '../shared/made.ts'
import { OVER } from '../shared/clothes.ts'
import { piece } from './goods.ts'
import { BARK, turned, type Parts, type V3 } from './parts.ts'

const H = Math.PI / 2, STRING = 0xb59a6c, DOWN = 0.3, MOST = 14, ALL = 34 // pieces of one kind, and of all kinds: more is not seen as more
/** One bar or line that things hang from. sag: how much lower its middle is. */
type Bar = { a: V3; b: V3; sag: number }
const on = ({ a, b, sag }: Bar, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]

const TOP = 1.12, LOW = 0.86, W = 0.5
const RACK: Bar[] = [{ a: [-W - 0.08, TOP, 0], b: [W + 0.08, TOP, 0], sag: 0 }, { a: [-W - 0.06, LOW, 0.17], b: [W + 0.06, LOW, 0.17], sag: 0 }, { a: [-W - 0.06, LOW, -0.17], b: [W + 0.06, LOW, -0.17], sag: 0 }]
/** In a shelter it goes along under the leaning sticks, in a house from wall to wall. */
const lines = (house: boolean): Bar[] => [house ? { a: [-1.72, 1.42, 0], b: [1.72, 1.42, 0], sag: 0.1 } : { a: [-0.98, 0.94, 0], b: [0.98, 0.95, 0], sag: 0.05 }]
const barsOf = (b: Built, house: boolean) => (b.what === 'line' ? lines(house) : RACK)

export function rack(o: Parts) {
  for (const s of [-1, 1]) for (const z of [-1, 1]) o.pole([s * W, -DOWN, z * (0.27 + DOWN * 0.24)], [s * (W - 0.02), TOP + 0.13, -z * 0.045], 0.026)
  for (const { a, b } of RACK) o.pole(a, b, a[2] ? 0.017 : 0.022, BARK)
  for (const { a } of RACK) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) o.plain(new THREE.TorusGeometry(a[2] ? 0.031 : 0.039, 0.007, 5, 12), STRING, [s * (W - 0.01), a[1] + (i - 0.5) * 0.02, a[2] * 0.97], [H * 0.35 * (i ? 1 : -1), H, 0])
}
export function line(o: Parts, b: Built, house: boolean) {
  const [l] = lines(house) as [Bar], curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...on(l, i / 8)))), rope = !!b.mix.line?.parts?.rope
  o.plain(new THREE.TubeGeometry(curve, 24, rope ? 0.009 : 0.0075, 6), rope ? STRING : 0x6c7440)
  for (const p of [l.a, l.b]) for (let i = 0; i < 3; i++) o.plain(new THREE.TorusGeometry(0.03, 0.007, 5, 12), rope ? STRING : 0x6c7440, [p[0] - Math.sign(p[0]) * 0.012 * i, p[1], p[2]], [0, H, 0.4 * i])
}

/** What is dry is browner and duller than what is fresh. */
const DRY: Record<string, V3> = { fish: [1.15, 0.72, 0.42], herbs: [1.1, 0.98, 0.55], mushrooms: [0.95, 0.68, 0.45], berries: [0.75, 0.38, 0.42], fruit: [1.05, 0.5, 0.32] }
const cord = (o: Parts, p: V3, l: number) => o.plain(new THREE.CylinderGeometry(0.0028, 0.0028, l, 4), STRING, [p[0], p[1] - l / 2, p[2]])
/** What hangs there: fish by the tail, herbs with the flowers down, small food in a row on a string, cloth over the bar. */
export function hung(o: Parts, has: Goods, b: Built, house: boolean) {
  const bars = barsOf(b, house), list: { what: string; n: number; i: number }[] = []
  for (const [what, g] of Object.entries(has)) { const raw = what.replace('dried ', ''), row = ['berries', 'mushrooms', 'fruit'].includes(raw) ? 3 : 1, all = Math.min(MOST, g.n); for (let i = 0; i < all; i += row) list.push({ what, n: Math.min(row, all - i), i }) }
  const shown = list.slice(0, ALL), long = bars.map(({ a, b }) => Math.hypot(a[0] - b[0], a[1] - b[1])), sum = long.reduce((a, n) => a + n, 0)
  // The upper bar is filled first, and then the lower ones, each with the same room between two pieces.
  let from = 0
  bars.forEach((bar, k) => {
    const n = k === bars.length - 1 ? shown.length - from : Math.min(shown.length - from, Math.ceil(Math.max(shown.length, 5) * (long[k]! / sum)))
    for (let j = 0; j < n; j++) {
      const it = shown[from + j]!, p = on(bar, 0.12 + 0.76 * (n > 1 ? j / (n - 1) : 0.5)), raw = it.what.replace('dried ', ''), s = stuff(it.what), way = 0.5 * Math.sin((from + j) * 2.4), food = (q: number) => { o.dye = raw === it.what ? null : DRY[raw] ?? null; piece(o, it.what, q); o.dye = null }
      if (s.cloth || OVER[it.what]) drape(o, p, it.what)
      else if (it.n > 1 || ['berries', 'mushrooms', 'fruit'].includes(raw)) { cord(o, p, 0.06 + 0.11 * it.n); for (let q = 0; q < it.n; q++) o.at(turned([p[0], p[1] - 0.12 - 0.115 * q, p[2]], [0, q * 1.7 + j, 0]).scale(new THREE.Vector3(0.8, 0.8, 0.8)), () => food(q)) }
      else if (raw === 'fish') { cord(o, p, 0.05); o.at(turned([p[0], p[1] - 0.22, p[2]], [0, H + way, 0]).multiply(turned([-0.03, 0, 0], [0, 0, -H])), () => food(it.i)) }
      else if (raw === 'herbs') { cord(o, p, 0.05); o.at(turned([p[0], p[1] - 0.16, p[2]], [0, way * 3, 0]).multiply(turned([-0.05, 0, 0], [0, 0, -H])), () => food(it.i)) }
      else if (it.what === 'vine' || it.what === 'rope') o.at(turned([p[0], p[1] - 0.11, p[2]], [H, 0, H + way]).multiply(turned([0, -0.02, 0], [0, 0, 0])), () => piece(o, it.what, it.i))
      else if (it.what === 'basket') o.at(turned([p[0], p[1] - 0.32, p[2]], [0, way, 0]), () => piece(o, it.what, it.i))
      else { cord(o, p, 0.06); o.at(turned([p[0], p[1] - (it.what === 'stone axe' ? 0.29 : s.tool ? 0.4 : 0.3), p[2]], [0, H + way, 0]).multiply(turned([-0.03, 0, 0], [0, 0, -H])).scale(new THREE.Vector3(0.75, 0.9, 0.9)), () => piece(o, it.what, it.i)) }
    }
    from += n
  })
}
/** A piece of cloth or a blanket over the bar, with the two sides down. */
function drape(o: Parts, [x, y, z]: V3, what: string) {
  const wide = OVER[what] ? 0.5 : 0.3, long = OVER[what] ? 0.42 : 0.28, g = new THREE.PlaneGeometry(wide, 2 * long, 8, 14), a = g.attributes.position!
  for (let i = 0; i < a.count; i++) { const u = a.getX(i), v = a.getY(i), d = Math.abs(v); a.setXYZ(i, u, 0.014 - Math.max(0, d - 0.02), Math.sign(v) * Math.min(0.02, d) + Math.sign(v) * 0.018 * Math.sin(u * 22) * Math.min(1, d * 6)) }
  g.computeVertexNormals(); o.plain(g, what.startsWith('woven') ? 0xa9985a : 0xc9b893, [x, y, z])
}
