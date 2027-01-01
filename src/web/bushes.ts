/**
 * Bushes round the camera, and the dark on the ground under them and under the trees. They are only for the eye: he cannot take them, they have no berries, and they do not stop him, so none is higher than he is, and they lie down where he goes.
 * Near the camera a bush has all its twigs, further away a part of them, and it goes from the one form to the other in half a second.
 * None stands on his things, his paths, a cleared place, something that he can take, or in front of a cave.
 */
import * as THREE from 'three'
import { ground, treesNear, WATER } from '../shared/land.ts'
import { groveNow, newBushesNear, newTreesNear } from '../shared/grove.ts'
import { sourcesNear } from '../shared/nature.ts'
import { terrain, type Tree } from '../shared/terrain.ts'
import { air, material, NO_MIRROR, turns, type Lines, type Quality } from './air.ts'
import { weights, type Bare, type Weights } from './cover.ts'
import { changes } from './ground.ts'
import type { Leafy } from './sight.ts'
import { bush, TWIG } from './species.ts'
import { LIVING, twigs } from './twigs.ts'

type Bush = { x: number; y: number; z: number; s: number; turn: number; kind: number }
/** at: how likely it is at a place. edge: how near the border of a wood is, wet: at the water. patch, from: how large its groups are, and how rare. wide, high: metres to the side and up at size 1. */
type Kind = { shape: (coarse: boolean) => THREE.BufferGeometry; ever?: true; at: (w: Weights, edge: number, wet: number) => number; patch: number; from: number; wide: number; high: number }
const KINDS: Kind[] = [
  { shape: c => bush(31, [TWIG.hazel], c ? 20 : 46, 0.8, 1.3, c ? 0.62 : 0.46, { stems: c ? 5 : 8, segs: c ? 1 : 2 }), at: (w, edge) => 0.7 * edge + 0.55 * w.forest + 0.25 * w.pine + 0.2 * w.stone + 0.3 * w.clay + 0.1 * w.middle, patch: 0.17, from: 0.56, wide: 0.8, high: 1.3 },
  { shape: c => bush(33, [TWIG.willow], c ? 20 : 48, 0.8, 1.3, c ? 0.66 : 0.5, { stems: c ? 5 : 9, rise: 1.4, segs: c ? 1 : 2 }), at: (_, __, wet) => 0.75 * wet, patch: 0.2, from: 0.42, wide: 0.8, high: 1.3 },
  { shape: c => bush(35, [TWIG.juniper], c ? 60 : 150, 0.46, 1, c ? 0.25 : 0.19, { rise: 1.2, bend: 0.1, fold: 0.5, dark: 0.3 }), ever: true, at: (w, edge) => 0.45 * w.stone + 0.2 * w.pine + 0.3 * edge, patch: 0.23, from: 0.6, wide: 0.5, high: 1 },
  { shape: c => bush(37, [TWIG.bramble], c ? 12 : 32, 0.75, 0.6, c ? 0.62 : 0.5, { stems: c ? 3 : 6, rise: 0.75, bend: 0.65, segs: c ? 1 : 3 }), at: (w, edge) => 0.6 * edge + 0.35 * w.forest + 0.3 * w.clay + 0.08 * w.middle, patch: 0.21, from: 0.64, wide: 0.75, high: 0.6 },
  { shape: c => bush(38, [TWIG.rose], c ? 14 : 36, 0.7, 1, c ? 0.56 : 0.4, { stems: c ? 4 : 7, bend: 0.35, segs: c ? 1 : 2 }), at: (w, edge) => 0.7 * edge + 0.13 * w.middle + 0.1 * w.meadow + 0.2 * w.clay, patch: 0.19, from: 0.6, wide: 0.7, high: 1 },
]
const NAMES = ['hazel', 'willow', 'juniper', 'bramble', 'wild rose'] // in the order of KINDS
const WILLOW = 1, CELL = 2.2, BLOCK = 8 // cells in one block
const MOST = 360
export const CAST = 32 // metres from the camera up to where a bush has a shadow
/** The lists are right for the two places that the forms are chosen for, and so for all frames until these are other ones. */
export const within = (line: number) => { const a = air.was.value, b = air.now.value; return (o: { x: number; z: number }) => Math.min(Math.hypot(o.x - a.x, o.z - a.z), Math.hypot(o.x - b.x, o.z - b.z)) < line }
const SPOTS = 600, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3()
const noise = (x: number, z: number, f: number, k: number) => { const a = x * f + k, b = z * f + k * 1.7; return 0.5 + 0.25 * Math.sin(a + 1.7 * Math.sin(b * 0.8)) + 0.25 * Math.sin(b * 1.13 + 1.4 * Math.sin(a * 0.9 + k)) }
/** The nearest ones come first in its list, and only they make a shadow: the simple form for all distances, so that a shadow does not change when the bush does. */
export const shades = (a: THREE.InstancedMesh) => { let all = 0; a.onBeforeShadow = () => { all = a.count; a.count = Math.min(all, a.userData.cast as number ?? 0) }; a.onAfterShadow = () => { a.count = all } }
export class Bushes {
  root = new THREE.Group()
  #far: number; #near: number
  #kinds: { near: THREE.InstancedMesh; coarse: THREE.InstancedMesh }[]
  #spots: THREE.InstancedMesh
  #blocks = new Map<string, Bush[]>()
  #bare: Bare = { key: '', where: '', at: () => false, near: [] }
  #turn = -1; #todo = true; #last = 0

  constructor(q: Quality) {
    this.#far = q.exact ? 34 : q.grass > 20000 ? 58 : 24; this.#near = q.grass > 20000 ? 16 : 7
    const skins = (fade: Lines) => ({ green: twigs([1.08, 1.12, 0.95], 0.85, { ...LIVING, leafy: 1, fade }), ever: twigs([1.5, 1.5, 1.35], 0.45, { ...LIVING, fade }) }), wears = [skins([0, this.#near]), skins([this.#near, this.#far])] as const
    this.#kinds = KINDS.map((k, n) => {
      const one = (c: boolean) => { const a = new THREE.InstancedMesh(k.shape(c), wears[c ? 1 : 0][k.ever ? 'ever' : 'green'], MOST); Object.assign(a, { frustumCulled: false, castShadow: c, receiveShadow: true, count: 0, visible: false }); if (c) shades(a); this.root.add(a); return a }, near = one(false), coarse = one(true)
      if (n !== WILLOW) coarse.layers.set(NO_MIRROR) // only what stands at the water is in its mirror
      near.layers.set(NO_MIRROR)
      return { near, coarse }
    })
    // One soft dark spot on the ground for each plant: so nothing seems to float, also where no shadow falls.
    this.#spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2, 4, 4).rotateX(-Math.PI / 2), material({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, { dull: true, snow: 0, vhead: 'varying vec2 vS;', vbody: 'vS=position.xz;', head: 'varying vec2 vS;', body: 'float e_=max(0.,1.-length(vS));diffuseColor.a=.55*e_*e_*(3.-2.*e_)*smoothstep(48.,26.,vFogDepth)*(1.-.6*uYear.y);' }), SPOTS)
    Object.assign(this.#spots, { frustumCulled: false, count: 0, visible: false }); this.#spots.layers.set(NO_MIRROR)
    this.root.add(this.#spots)
  }

  /** Their leaves fall like those of the trees. The junipers keep their needles. */
  season(leaves: number) {
    this.#kinds.forEach((k, i) => { if (!KINDS[i]!.ever) for (const { geometry: g } of [k.near, k.coarse]) { const wood = g.userData.wood as number; g.setDrawRange(0, wood + Math.floor(((g.index!.count - wood) * leaves) / 3) * 3) } })
  }
  /** The large bushes and the later trees are other ones now: the small ones stand round them. */
  later() { this.#blocks.clear(); this.#todo = true }
  /** The places of his things are other ones now. */
  clear(bare: Bare) {
    if (bare.where === this.#bare.where) return
    const near = [...this.#bare.near, ...bare.near]
    this.#bare = bare
    for (const o of near) this.again(o.x, o.z, o.r)
    this.#todo = true
  }
  /** The ground is different here now, or a tree fell. */
  again(x: number, z: number, r: number) {
    const side = CELL * BLOCK
    for (const key of this.#blocks.keys()) { const [i, j] = key.split(',').map(Number) as [number, number]; if (Math.abs((i + 0.5) * side - x) < side / 2 + r + 2 && Math.abs((j + 0.5) * side - z) < side / 2 + r + 2) { this.#blocks.delete(key); this.#todo = true } }
  }

  #fill(i: number, j: number): Bush[] {
    const rich = !!groveNow() // with the large bushes there are more groups of the small ones in the open meadow too
    const t = terrain(), side = CELL * BLOCK, mx = (i + 0.5) * side, mz = (j + 0.5) * side, out: Bush[] = [], R = side * 0.71
    const solid = [...t.treesNear(mx, mz, R + 3).map(o => ({ x: o.x, z: o.z, r: o.trunk + 0.25 })), ...newTreesNear(mx, mz, R + 3).map(o => ({ x: o.x, z: o.z, r: o.trunk + 0.35 })), ...newBushesNear(mx, mz, R + 3).map(o => ({ x: o.x, z: o.z, r: 0.45 * o.size })), ...t.rocksNear(mx, mz, R + 3), ...sourcesNear([mx, mz], R + 3).map(o => ({ x: o.at[0], z: o.at[1], r: 0.7 })), ...t.cavesNear(mx, mz, R + 6).map(o => ({ x: o.x, z: o.z, r: 4 }))]
    const kinds = new Map<string, Weights>(), at = (x: number, z: number) => { const a = Math.floor(x / 4), b = Math.floor(z / 4), key = `${a},${b}`; let w = kinds.get(key); if (!w) kinds.set(key, w = weights((a + 0.5) * 4, (b + 0.5) * 4)); return w }
    const round = (x: number, z: number, d: number, what: (x: number, z: number) => boolean) => [[d, 0], [-d, 0], [0, d], [0, -d]].some(([a, b]) => what(x + a!, z + b!))
    for (let b = j * BLOCK; b < (j + 1) * BLOCK; b++) for (let a = i * BLOCK; a < (i + 1) * BLOCK; a++) {
      const luck = (k: number) => t.chance(a, b, 1900 + k), x = (a + 0.1 + 0.8 * luck(0)) * CELL, z = (b + 0.1 + 0.8 * luck(1)) * CELL, y = ground(x, z)
      if (y < WATER + 0.5) continue
      const w = at(x, z), open = w.middle + w.meadow > 0.4, edge = open && round(x, z, 4, (p, q) => { const o = at(p, q); return o.pine + o.forest > 0.5 }) ? 0.7 : 4 * w.pine * (1 - w.pine), wet = y < 0.75 && round(x, z, 3, (p, q) => ground(p, q) < WATER) ? 1 : 0
      const more = rich && open ? 0.08 : 0, kind = KINDS.findIndex((k, n) => noise(x, z, k.patch, 18.6 + 3.1 * n) > k.from - more && luck(2 + n) < (1 + 6 * more) * k.at(w, edge, wet))
      if (kind < 0) continue
      const s = 0.62 + 0.48 * luck(9), r = KINDS[kind]!.wide * s, free = (p: number, q: number) => !this.#bare.at(p, q) && (this.#bare.low?.(p, q) ?? 1) === 1 && changes.growth(p, q, 0.5) === undefined
      if (solid.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r) || !free(x, z) || round(x, z, r, (p, q) => !free(p, q)) || round(x, z, r + 1.1, (p, q) => !free(p, q)) || Math.abs(ground(x + 0.5, z) - ground(x - 0.5, z)) > 0.8 || Math.abs(ground(x, z + 0.5) - ground(x, z - 0.5)) > 0.8) continue
      out.push({ x, y: y - 0.04, z, s, turn: luck(10) * 6.283, kind })
    }
    return out
  }

  /** The small bushes round a point, for the camera that looks for him. Also where nobody has looked yet. */
  near(x: number, z: number, r: number): Leafy[] {
    const side = CELL * BLOCK, out: Leafy[] = []
    for (let j = Math.floor((z - r) / side); j <= Math.floor((z + r) / side); j++) for (let i = Math.floor((x - r) / side); i <= Math.floor((x + r) / side); i++) {
      const key = `${i},${j}`; let had = this.#blocks.get(key)
      if (!had) this.#blocks.set(key, had = this.#fill(i, j))
      for (const o of had) if (Math.hypot(o.x - x, o.z - z) < r + 1) out.push({ x: o.x, z: o.z, r: KINDS[o.kind]!.wide * o.s, high: KINDS[o.kind]!.high * o.s, kind: NAMES[o.kind]! })
    }
    return out
  }

  update(camera: THREE.Camera, all = false) {
    const { x, z } = camera.position
    if (turns === this.#turn && !this.#todo) return
    const side = CELL * BLOCK, end = all || performance.now() - this.#last > 500 ? Infinity : performance.now() + 1.5, near = Math.ceil((this.#far + 5) / side), ci = Math.floor(x / side), cj = Math.floor(z / side), list: Bush[] = []
    this.#turn = turns; this.#todo = false
    for (let j = cj - near; j <= cj + near; j++) for (let i = ci - near; i <= ci + near; i++) {
      if (Math.hypot((i + 0.5) * side - x, (j + 0.5) * side - z) > this.#far + side * 0.71 + 5) continue // a little sooner than it is seen
      const key = `${i},${j}`; let had = this.#blocks.get(key)
      if (!had) { if (performance.now() > end) { this.#todo = true; continue } this.#blocks.set(key, had = this.#fill(i, j)) }
      list.push(...had)
    }
    this.#last = performance.now()
    if (this.#blocks.size > 120) for (const key of this.#blocks.keys()) { const [i, j] = key.split(',').map(Number) as [number, number]; if (Math.hypot((i + 0.5) * side - x, (j + 0.5) * side - z) > 2 * this.#far + side) this.#blocks.delete(key) }
    const far = (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z), close = within(this.#near), seen = list.filter(within(this.#far)).sort((a, b) => far(a) - far(b))
    this.#kinds.forEach((k, kind) => { for (const [mesh, of] of [[k.near, seen.filter(o => o.kind === kind && close(o))], [k.coarse, seen.filter(o => o.kind === kind)]] as const) { this.#lay(mesh, of, o => M.compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.turn), S.setScalar(o.s))); mesh.userData.cast = of.filter(o => far(o) < CAST).length } })
    const dark = [...seen.filter(o => far(o) < 46).map(o => ({ x: o.x, z: o.z, r: 1.25 * KINDS[o.kind]!.wide * o.s })), ...treesNear(x, z, 46).map(t => ({ x: t.x, z: t.z, r: spot(t) })), ...newBushesNear(x, z, 46).map(o => ({ x: o.x, z: o.z, r: 0.75 * o.size }))].sort((a, b) => far(a) - far(b)) // when there is no room for all, a far one is left out, which nobody sees
    this.#lay(this.#spots, dark, ({ x, z, r }) => { const e = 0.35 * r; N.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); return M.compose(P.set(x, ground(x, z) + 0.05, z), T.setFromUnitVectors(UP, N), S.setScalar(r)) })
  }
  #lay<O>(mesh: THREE.InstancedMesh, list: O[], how: (o: O) => THREE.Matrix4) {
    mesh.count = Math.min(list.length, mesh.instanceMatrix.count); mesh.visible = mesh.count > 0
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, how(list[i]!))
    mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16); mesh.instanceMatrix.needsUpdate = true
  }
}
/** How wide the dark at the foot of a tree is. */
const spot = (t: Tree) => (t.model === 'dead' ? 0.8 : t.model === 'birch' || t.model === 'rowan' ? 0.4 + 0.16 * t.size : t.model === 'pine' ? 0.5 + 0.12 * t.size : t.model === 'far' ? 1 + 1.6 * t.size : t.model === 'olive' ? 1.5 * t.size : 4.2)
