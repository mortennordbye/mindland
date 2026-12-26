/** How the other raccoon looks: her fur, her poses, her camp as things, and how little of her is drawn when nobody is near. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as THREE from 'three'
import { freshWild } from '../src/shared/animals.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { campAt, otherAt, type OtherShown } from '../src/shared/other.ts'
import type { State } from '../src/shared/state.ts'
import { openLand, VERSION } from '../src/shared/terrain.ts'
import { quiet } from './quick.ts'
import { actOf, calmer, campThings, herFur, NEAR, OtherOne, PHONE, prints, stateOf, under } from '../src/web/other.ts'
import { Raccoon } from '../src/web/raccoon.ts'
import { Sprout } from '../src/web/sprout.ts'
import { Trails } from '../src/web/trails.ts'

const LAND = { version: VERSION, seed: 420, from: [0, -240], at: [0, -240] } as State['land']
openLand(LAND)
const now = 40 * DAY + 10 * HOUR, camp: [number, number] = [150, 150], o: OtherShown = { camp, came: now - 25 * DAY, spots: [[160, 150]], ways: [[camp, [159, 150]]], wary: 0.9 }
const life = { version: 7, land: LAND, born: now - 60 * DAY, x: 0, z: 0, heading: 0, activity: { kind: 'idle' }, holding: null, items: [], built: [], heaps: [], fires: [], rows: [], carry: {}, said: null, heard: [], taken: {}, known: {}, woke: 0, ate: 0, washed: 0, relieved: 0, drank: 0, fun: { at: now, level: 80 }, mood: { at: now, level: 60 },
  body: { at: now, food: 90, water: 90, warm: 90, calm: 90, company: 50, purpose: 50, chill: 0, hurt: 0, fear: 0, health: 100, sick: 0, wet: 0 }, wild: freshWild(now) } as unknown as State
const material = new THREE.MeshStandardMaterial(), materials = { wood: material, stone: material, plain: material, glow: material, kind: material, clear: material }
const eye = (x: number, y: number, z: number) => { const c = new THREE.PerspectiveCamera(34, 1, 0.05, 900); c.position.set(x, y, z); return c }
const bin = readFileSync(join(import.meta.dirname, '../assets/raccoon.bin')), body = () => new Raccoon(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length) as ArrayBuffer, 14)
const drawn = (r: THREE.Object3D) => { let n = 0; r.traverseVisible(m => { if (m instanceof THREE.Mesh) n++ }); return n }
const rules = campAt(o, now).length > 0, waits = rules ? false : 'the rules of her camp are not here yet'

test('her fur is lighter and warmer than his, and bare skin stays as it is', () => {
  const at = [0.3, 1, 0, 0.3, 1, 0], colour = new Uint8Array([60, 60, 60, 60, 60, 60])
  herFur(colour, at, [200, 0])
  assert.ok(colour[0]! > 85 && colour[0]! > colour[1]! + 10 && colour[1]! > colour[2]! + 10, `${colour}`)
  assert.deepEqual([...colour.slice(3)], [60, 60, 60])
})
test('the end of her tail is pale, and a pale line goes up between her eyes', () => {
  const colour = new Uint8Array([20, 20, 20, 20, 20, 20, 20, 20, 20]) // the tail, the brow and the mask at an eye
  herFur(colour, [-0.9, 0.95, -0.5, 0, 1.9, 0.3, 0.14, 1.88, 0.25], [200, 100, 100])
  assert.ok(colour[0]! > 180 && colour[3]! > 180, `${colour}`)
  assert.ok(colour[6]! < 90, 'round her eyes it is dark')
})
test('each thing that she does has a pose, and walking keeps her where the rules have her', () => {
  const kinds = (['sleep', 'sit', 'tend', 'walk', 'forage', 'drink', 'watch'] as const).map(does => actOf({ x: 5, z: 6, heading: 1, does }, now).kind)
  assert.deepEqual(kinds.filter((k, i) => kinds.indexOf(k) === i).length >= 5, true, kinds.join())
  const b = body(), s = stateOf(life, { x: 5, z: 6, heading: 1, does: 'walk' }, { built: [], heaps: [], fires: [] }, now)
  b.update(s, now, 100, new THREE.Vector3(9, 2, 9))
  assert.ok(Math.hypot(b.root.position.x - 5, b.root.position.z - 6) < 0.01)
})
test('in the window she walks where the rules have her and her legs go, and at her fire she sits', () => {
  const l = new OtherOne(materials, body); let at = now, steps = 0
  while (otherAt(o, at, life).does !== 'walk' || otherAt(o, at + 4000, life).does !== 'walk') at += 1000
  let seen: THREE.SkinnedMesh | undefined; const feet = new Set<string>()
  for (let i = 0; i < 60; i++) {
    const p = otherAt(o, at += 50, life); l.update(o, life, at, eye(p.x + 3, 2, p.z + 3), false)
    if (!seen) l.root.traverse(m => { if (m instanceof THREE.SkinnedMesh) seen ??= m })
    if (!seen || i < 30) continue
    l.root.updateMatrixWorld(true); const b = seen.parent!.getWorldPosition(new THREE.Vector3()), foot = seen.skeleton.bones.find(b => b.name === 'foot.L')!.getWorldPosition(new THREE.Vector3())
    assert.ok(Math.hypot(b.x - p.x, b.z - p.z) < 0.15, `${Math.hypot(b.x - p.x, b.z - p.z)} m from her place`); steps++
    feet.add(((foot.x - b.x) * Math.sin(p.heading) + (foot.z - b.z) * Math.cos(p.heading)).toFixed(1))
  }
  assert.ok(steps > 20 && feet.size > 2, `${steps} ${[...feet]}`)
  const a = actOf({ x: 5, z: 6, heading: 1, does: 'sit' }, now); assert.ok(a.kind === 'rest' && !a.on && now - a.start! < 60_000)
})
test('far away nothing is drawn, and nothing of him or of the state is changed', () => {
  const l = new OtherOne(materials, body), was = JSON.stringify(life)
  for (const [x, phone] of [[600, false], [600, true]] as const) { const c = eye(150 + x, 40, 150); assert.equal(l.among(o, life, now, c, phone), life); l.update(o, life, now, c, phone); assert.equal(drawn(l.root), 0) }
  l.update(undefined, life, now, eye(150, 2, 155), false)
  assert.equal(drawn(l.root), 0)
  assert.equal(JSON.stringify(life), was)
})
test('near her one body is made, smaller than his, with less fur when it is far', () => {
  let made = 0
  const l = new OtherOne(materials, () => { made++; return body() })
  let at = now
  const n = (far: number) => { l.update(o, life, at += 1000, eye(150, 3, 150 + far), false); return drawn(l.root) }
  const near = n(4), mid = n(35), last = n(100)
  assert.ok(near > mid && mid > last && last >= 1 && last <= 4, `${near} ${mid} ${last}`)
  assert.equal(made, 1)
  let size = 0
  l.root.traverse(m => { if (m instanceof THREE.SkinnedMesh) { m.updateWorldMatrix(true, false); size = m.getWorldScale(new THREE.Vector3()).y } })
  assert.ok(size > 0.5 && size < 0.6, `${size}`)
  assert.ok(PHONE < NEAR)
})
test('what all raccoons have in common stays his after a step of hers', () => {
  const b = body(), asked = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: '' }
  ;(b.skin.material as THREE.Material).onBeforeCompile(asked as never, undefined as never)
  asked.uniforms.uOld!.value = 0.7; asked.uniforms.uSoak!.value = 0.4
  new OtherOne(materials, body).update(o, life, now, eye(150, 3, 155), false)
  assert.deepEqual([asked.uniforms.uOld!.value, asked.uniforms.uSoak!.value], [0.7, 0.4])
})
test('her camp is made of things like his: ids of her own, one fire, and its flame follows her fire', { skip: waits }, () => {
  const { built, fires } = campThings(o, now, 1)
  assert.equal(fires.length, 1); assert.ok(fires[0]!.until > now)
  assert.ok(campThings(o, now, 0).fires[0]!.until < now)
  assert.ok(built.every(b => b.id.startsWith('her-')) && new Set(built.map(b => b.id)).size === built.length)
  assert.ok(built.some(b => b.what === 'frame') && built.some(b => b.what === 'cover') && built.some(b => b.what === 'drying rack'))
  assert.ok(!campThings({ ...o, came: now - HOUR }, now, 1).built.some(b => b.what === 'frame'), 'on the first day there is no shelter')
})
test('near her camp the drawing gets his things and hers, and the lists stay the same as long as nothing changed', { skip: waits }, () => {
  const l = new OtherOne(materials, body), c = eye(150, 2, 160), a = l.among(o, life, now, c, false), b = l.among(o, life, now + 16, c, false)
  assert.ok(a.built.length > life.built.length && a.fires.length === 1 && life.built.length === 0)
  assert.equal(a.built, b.built); assert.equal(a.heaps, b.heaps)
})
test('her own layer is at most three draws and one body', { skip: waits }, () => {
  const l = new OtherOne(materials, body)
  for (let h = 0; h < 24; h += 2) { l.update(o, life, now + h * HOUR, eye(150, 3, 250), false); assert.ok(drawn(l.root) <= 5, `${drawn(l.root)}`) }
})
test('a step of her layer costs little', () => {
  const l = new OtherOne(materials, body), c = eye(150, 3, 180)
  for (let i = 0; i < 60; i++) l.update(o, life, now + i * 16, c, true)
  let i = 60
  assert.ok(quiet(() => { for (let k = 0; k < 100; k++) l.update(o, life, now + i++ * 16, c, true) }) / 100 < 3)
})

test('the ground is dark under what lies on it, and not under what is high over it', () => {
  const p = under([{ x: 5, z: 5, high: 0.2, wide: 0.2 }, { x: 5.6, z: 5, high: 0.9, wide: 0.2 }])!
  assert.ok(p.near(5 - p.x, 5 - p.z) > 0.9 && p.near(5.6 - p.x, 5 - p.z) < 0.05)
  assert.equal(under([{ x: 5, z: 5, high: 1, wide: 0.2 }]), null)
})
test('when she sleeps one dark place lies under her, and it goes away when she stands', () => {
  const l = new OtherOne(materials, body), c = eye(150, 2, 160), sheet = () => { let n = 0; l.root.traverseVisible(m => { if (m instanceof THREE.Mesh && m.renderOrder === -3) n += m.geometry.index!.count }); return n }, dark = new Set<boolean>()
  for (let h = 0; h < 24; h++) { l.update(o, life, now + h * HOUR, c, false); dark.add(sheet() > 0) }
  assert.equal(dark.size, rules ? 2 : 1)
})
test('the fur shader still has the two places that her fire changes', () => {
  const s = { uniforms: {}, vertexShader: '', fragmentShader: '#include <opaque_fragment>' }, m = body().skin.material as THREE.Material
  m.onBeforeCompile(s as never, undefined as never)
  assert.equal(calmer(s.fragmentShader).split('uFire').length, 4)
})
test('a fire that burns near him takes the edge of moonlight from his fur, and a cold or far one does not', () => {
  const r = body(), s = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: '' }, at = (x: number, until: number) => { r.moonlit(1, [{ id: 'f', x, z: 0, until }], now); return s.uniforms.uFire!.value }
  ;(r.skin.material as THREE.Material).onBeforeCompile(s as never, undefined as never); r.root.position.set(0, 0, 0)
  assert.ok(at(1, now + 3 * HOUR) > 0.7); assert.equal(at(1, now - HOUR), 0); assert.equal(at(9, now + 3 * HOUR), 0)
  r.moonlit(1); assert.equal(s.uniforms.uFire!.value, 0)
})
test('her prints look up, so that one sees them from over them', () => {
  const n = prints([[150, 150], [151, 150]]).geometry.attributes.normal!
  for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > 0.5)
})
test('she, the thick green and his paths together at the size of a phone are few draws', { skip: waits }, t => {
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {})) // no pictures here
  const l = new OtherOne(materials, body), green = new Sprout({}), paths = new Trails({}), trails = { key: 'a', lines: [[[140, 150, 1], [160, 150, 1]] as [number, number, number][]] }, most: number[] = []; let at = now
  for (const far of [10, 20, 40]) { let n = 0; for (let h = 0; h < 24; h++) { const c = eye(150, 3, 150 + far); l.update(o, life, at += HOUR, c, true); green.update({ key: 'a', lush: [[152, 158, 1], [147, 157, 1]] }, c, true, trails); paths.update(trails, c, true); n = Math.max(n, drawn(l.root) + drawn(green.root) + drawn(paths.root)); assert(drawn(green.root) <= 1 && drawn(paths.root) === 1) } most.push(n) }
  t.diagnostic(`draws at 10, 20 and 40 m: ${most}`); const kinds: Record<string, number> = {}; l.root.traverseVisible(m => { if (m instanceof THREE.Mesh) { const k = `${m.type} ${m.renderOrder}`; kinds[k] = (kinds[k] ?? 0) + 1 } }); t.diagnostic(JSON.stringify(kinds))
  l.update(o, life, at, eye(150, 3, 160), true)
  assert(most[0]! <= 24 && most[1]! <= 20 && most[2]! <= 12, `${most}`)
})
