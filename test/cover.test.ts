/** What grows round the camera: the same place always looks the same, and nothing grows where it may not. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { ground } from '../src/shared/land.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { openLand, terrain, VERSION } from '../src/shared/terrain.ts'
import { Bushes } from '../src/web/bushes.ts'
import { clump, Cover, type Bare } from '../src/web/cover.ts'
import type { Piece, Quality } from '../src/web/air.ts'
import { own } from '../src/web/trees.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {}) // a test has no pictures
openLand({ version: VERSION, seed: 420, from: [0, -240], at: [0, -240] })
const FULL: Quality = { grass: 34000, flowers: 1, shadow: 2048, mirror: 768, reach: 420 }, PHONE: Quality = { grass: 14000, flowers: 0.5, shadow: 1024, mirror: 512, reach: 260 }
const models = (): Piece[] => Array.from({ length: 5 }, () => ({ part: 'x', g: new THREE.BoxGeometry(0.1, 0.1, 0.1), long: 0.1 }))
const cover = (q = FULL) => new Cover(models, () => new THREE.MeshBasicMaterial(), q)
const look = (c: Cover, x: number, z: number) => { const camera = new THREE.PerspectiveCamera(); camera.position.set(x, ground(x, z) + 1.6, z); c.update(camera, true) }
const meshes = (c: Cover) => (c.root.children as THREE.InstancedMesh[]).filter(m => !m.name.endsWith(' near')) // the fine forms near the camera are the same plants once more
/** All plants, also the ones that are too far away to be drawn now. Each square keeps its number of plants in the part of the list that it sends. */
const plants = (c: Cover) => meshes(c).flatMap(m => { const all: { what: number; name: string; x: number; y: number; z: number }[] = [], e = m.instanceMatrix.array, n = m.instanceMatrix.updateRanges[0]!.count / 16; for (let i = 0; i < n; i++) all.push({ what: m.instanceMatrix.count, name: m.name, x: e[16 * i + 12]!, y: e[16 * i + 13]!, z: e[16 * i + 14]! }); return all })
const near = (c: Cover, x: number, z: number, r: number) => plants(c).filter(p => Math.hypot(p.x - x, p.z - z) < r).map(p => `${p.what},${p.x},${p.y},${p.z}`).sort()
/** A place of each kind of land near his first spot. */
const places = (['old forest', 'pine slope', 'wild meadow', 'garden'] as const).map(kind => { for (let r = 0; r < 600; r += 8) for (let a = 0; a < 6.28; a += 0.4) { const x = 104 + r * Math.cos(a), z = 54 + r * Math.sin(a); if (terrain().kinds(x, z)[kind] > 0.9 && ground(x, z) > 0) return [x, z] as const } throw new Error(`no ${kind}`) })

test('a place looks the same for each visitor, whichever way he came', () => {
  for (const q of [FULL, PHONE]) for (const [x, z] of places) {
    const a = cover(q), b = cover(q)
    look(a, x, z)
    for (const d of [90, 30, 12, 0]) look(b, x + d, z - d)
    const one = near(a, x, z, 9)
    assert(one.length > 50, `${one.length} plants at ${x},${z}`)
    assert.deepEqual(near(b, x, z, 9), one)
  }
})

test('nothing grows through his things, and it comes back when they are gone', () => {
  const [x, z] = places[2]!, c = cover(), r = 1.7, inside = () => plants(c).filter(p => Math.hypot(p.x - x, p.z - z) < r).length, his: Bare = { key: 'a', where: 'a', at: (a, b) => Math.hypot(a - x, b - z) < r, near: [{ x, z, r }] }
  look(c, x, z); const was = inside()
  assert(was > 20)
  c.clear(his); look(c, x, z); assert.equal(inside(), 0)
  c.clear({ key: '', where: '', at: () => false, near: [] }); look(c, x, z); assert.equal(inside(), was)
})

test('no plant hides what he can take from the ground', () => {
  let seen = 0
  for (const [x, z] of places) { const c = cover(), all = plants((look(c, x, z), c)); for (const o of sourcesNear([x, z], 14)) if (['stick', 'herbs', 'nuts', 'mushrooms', 'roots', 'stone', 'fern', 'fruit', 'resin', 'bark', 'vine', 'clay', 'flint'].includes(o.what)) { seen++; assert(!all.some(p => Math.hypot(p.x - o.at[0], p.z - o.at[1]) < (o.what === 'flint' ? 0.59 : 0.31)), o.what) } }
  assert(seen > 1, `${seen}`)
})

test('the fern that he can take is high, and the ferns for the eye are low and stand away from it', () => {
  const g = clump(); g.computeBoundingBox()
  assert(g.boundingBox!.max.y > 0.78 && g.boundingBox!.max.y < 0.95, `${g.boundingBox!.max.y}`)
  const file = readFileSync(new URL('../assets/garden.bin', import.meta.url)), wild = (JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()) as { model: string; span: number[] }[]).find(m => m.model === 'wild_fern')!
  let seen = 0, some = 0
  for (const o of sourcesNear([104, 54], 300).filter(o => o.what === 'fern').slice(0, 8)) { const c = cover(); look(c, ...o.at); seen++; for (const m of meshes(c)) if (m.name === 'fern') for (let i = 0, e = m.instanceMatrix.array; i < m.instanceMatrix.updateRanges[0]!.count / 16; i++) { some++; assert(Math.hypot(e[16 * i + 12]! - o.at[0], e[16 * i + 14]! - o.at[1]) >= 1.99); assert(e[16 * i + 5]! * wild.span[1]! < 0.5) } }
  assert(seen > 3 && some > 50, `${seen} ${some}`)
})

test('a bush stands on nothing that he has, takes or walks on, is not higher than he is, and is the same for each visitor', () => {
  let seen = 0
  for (const q of [FULL, PHONE]) for (const [x, z] of [...places, [150, -34], [106, 10]] as const) {
    const at = (b: Bushes) => { const all: { x: number; z: number; s: number }[] = []; for (const m of b.root.children as THREE.InstancedMesh[]) if (m.geometry.userData.wood !== undefined || m.castShadow) for (let i = 0, e = m.instanceMatrix.array; i < m.count; i++) all.push({ x: e[16 * i + 12]!, z: e[16 * i + 14]!, s: Math.hypot(e[16 * i]!, e[16 * i + 2]!) }); return all }
    const camera = new THREE.PerspectiveCamera(), b = new Bushes(q); camera.position.set(x, ground(x, z) + 1.6, z); b.update(camera, true)
    const all = at(b), again = new Bushes(q); again.update(camera, true); assert.deepEqual(at(again), all)
    for (const o of all.slice(0, 9)) assert(new Bushes(q).near(o.x, o.z, 1).some(p => Math.hypot(p.x - o.x, p.z - o.z) < 0.01 && p.high < 1.5), 'the camera knows it too')
    for (const o of all) { seen++; for (const t of terrain().treesNear(o.x, o.z, 3)) assert(Math.hypot(t.x - o.x, t.z - o.z) > t.trunk + 0.4); for (const s of sourcesNear([o.x, o.z], 2)) assert(Math.hypot(s.at[0] - o.x, s.at[1] - o.z) > 0.9); assert(ground(o.x, o.z) > -0.1) }
    const near = all[0]; if (!near) continue
    b.clear({ key: 'a', where: 'a', at: (p, r) => Math.hypot(p - near.x, r - near.z) < 1, near: [{ x: near.x, z: near.z, r: 1 }] }); b.update(camera, true)
    assert(!at(b).some(o => Math.hypot(o.x - near.x, o.z - near.z) < 1.5))
    for (const m of b.root.children as THREE.InstancedMesh[]) if (m.castShadow) { m.geometry.computeBoundingBox(); assert(m.geometry.boundingBox!.max.y * 1.1 < 1.7, `${m.geometry.boundingBox!.max.y}`) }
  }
  assert(seen > 60, `${seen}`)
})

test('only grass stands in the wet edge of the water, and nothing in the deep', () => {
  let wet = 0
  for (const [x, z] of [[106, 10], [136, 52], [142, 40], [184, 46]] as const) { const c = cover(); look(c, x, z); for (const p of plants(c)) { const y = ground(p.x, p.z); assert(y > -0.61, `${y}`); if (y < -0.365) { wet++; assert.equal(p.name, 'grass') } } }
  assert(wet > 20, `${wet}`)
})

test('a phone gets fewer plants, and far away a plant has fewer triangles', () => {
  for (const [x, z] of places) {
    const full = cover(), phone = cover(PHONE); look(full, x, z); look(phone, x, z)
    assert(plants(phone).length < 0.75 * plants(full).length)
    assert(meshes(full).filter(m => m.visible).length < 260)
    const tris = (m: THREE.InstancedMesh) => (m.geometry.index ?? m.geometry.attributes.position!).count / 3, by = new Map<THREE.Material | number, [number, number]>()
    for (const m of meshes(full)) { const d = Math.hypot(m.boundingSphere!.center.x - x, m.boundingSphere!.center.z - z), k = m.instanceMatrix.count, o = by.get(k) ?? [0, Infinity]; by.set(k, d < 4 ? [Math.max(o[0], tris(m)), o[1]] : d > 22 ? [o[0], Math.min(o[1], tris(m))] : o) }
    for (const [close, far] of by.values()) if (close && far < Infinity) assert(far <= close)
  }
})

test('a tree has the same tone while it falls and lies', () => {
  const tone = (m: THREE.Matrix4) => { const e = m.elements, long = (i: number) => Math.hypot(e[i]!, e[i + 1]!, e[i + 2]!); return own(long(0) / long(4)) } // as in the shader, from the matrix of the copy
  for (const wide of [0.88, 0.97, 1.06, 1.14]) for (const s of [0.4, 1.7, 11]) for (const lean of [0, 0.3, 1.2, 1.7]) {
    const turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.6, 0, -0.8), lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2.1))
    assert(Math.abs(tone(new THREE.Matrix4().compose(new THREE.Vector3(40 + lean, lean, -9), turned, new THREE.Vector3(s * wide, s, s * wide))) - own(wide)) < 1e-6)
  }
})
