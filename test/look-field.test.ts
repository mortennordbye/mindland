/** How the field looks: ten beds stay light, each stage is another one, and without "farm" nothing of it is drawn. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { FIELD, type BedShown, type FarmShown, type RowShown, type Stage } from '../src/shared/farm.ts'
import { nameStuff } from '../src/shared/craft.ts'
import { putOver } from '../src/shared/land.ts'
import { outOf, type Built } from '../src/shared/made.ts'
import './home.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {})
const { Field } = await import('../src/web/field.ts'), { farmed, harvestOf, harvest } = await import('../src/web/harvest.ts'), { heap } = await import('../src/web/goods.ts'), { filled } = await import('../src/web/keeps.ts'), { image, whole } = await import('../src/web/air.ts'), { plant } = await import('../src/web/crops.ts'), { Parts } = await import('../src/web/parts.ts'), { FARM_KINDS } = await import('../src/server/farm-stuff.ts')
const thing = (id: string, what: string, x: number, z: number, turn = 0) => ({ id, what, name: what, x, z, turn, craft: 0.7, at: 0, wear: 0, work: 2, left: 0, mix: {} }) as unknown as Built
const row = (crop: RowShown['crop'], stage: Stage, more: object = {}): RowShown => ({ crop, stage, part: 0.5, dry: 0, eaten: 0, ...more })
const beds = Array.from({ length: 10 }, (_, i) => thing(`b${i}`, 'garden bed', (i % 5 - 2) * 1.8, Math.floor(i / 5) * 1.4))
const shown = (rows: (i: number) => BedShown['rows'], more: object = {}): FarmShown => ({ beds: beds.map((b, i) => ({ bed: b.id, rows: rows(i), dry: 0.3, weeds: 0.5, tired: 0, ...more })), wild: [] })
const eye = (x = 0, y = 2, z = -4) => { const c = new THREE.PerspectiveCamera(); c.position.set(x, y, z); return c }
const look = (f: FarmShown | undefined, built: Built[], phone = false, all = true, camera = eye()) => { const o = new Field(); o.update(f, built, camera, phone, all); return o }
const size = (o: InstanceType<typeof Field>) => { const m = o.root.children as THREE.Mesh[], n = m.map(m => Math.min(m.geometry.drawRange.count, m.geometry.index!.count) / 3); return { calls: m.length, all: n.reduce((a, n) => a + n, 0) + m.reduce((a, m) => a + (m.castShadow ? (m.geometry.userData.shade as number[])[1]! / 3 : 0), 0) } }

// A ring of fence round all ten beds
const ring = [-3.2, -1.6, 0, 1.6, 3.2].flatMap((x, i) => [thing(`fa${i}`, 'fence', x * 1.1, -1.6), thing(`fb${i}`, 'fence', x * 1.1, 3)]).concat([-0.8, 0.8, 2.2].flatMap((z, i) => [thing(`fc${i}`, 'fence', -4.8, z, Math.PI / 2), thing(`fd${i}`, 'fence', 4.8, z, Math.PI / 2)]))
test('ten full beds with a fence round them are three calls, and with their shadows they stay light on a laptop and on a phone', () => {
  let most = [0, 0]
  for (const stage of [0, 1, 2, 3, 4] as const) for (const shift of [0, 3]) {
    const f = shown(i => [0, 1, 2].map(k => row(FIELD[(i + k * 2 + shift) % 6]!, stage))), all = [...beds, ...ring], laptop = size(look(f, all)), phone = size(look(f, all, true)); most = [Math.max(most[0]!, laptop.all), Math.max(most[1]!, phone.all)]
    assert.ok(laptop.calls <= 3 && laptop.all < 250_000, `stage ${stage}: ${laptop.all}`)
    assert.ok(phone.calls <= 3 && phone.all < 80_000, `phone, stage ${stage}: ${phone.all}`)
  }
  if (process.env.COUNT) console.log(most)
})
test('each stage of each crop is another plant, and a dry or eaten one too', () => {
  const box = (o: { p: number[] }) => o.p.map(n => n.toFixed(3)).join()
  for (const crop of FIELD) for (const level of [0, 1, 2] as const) {
    const of = (stage: Stage, more: object = {}) => plant({ crop, stage, level, seed: 1, dry: 0, ...more }), forms = [of(1), of(2), of(3), of(4), of(4, { dry: 2 }), of(4, { eaten: true })]
    if (crop === 'beans') forms.splice(2, 1) // the pods hang where the flowers were
    assert.equal(new Set(forms.map(box)).size, forms.length, `${crop} ${level}`)
    for (const f of [...forms, of(3)]) { assert.ok(f.p.every(Number.isFinite) && f.n.every(Number.isFinite), `${crop} ${level}`); assert.ok(f.i.every(i => i < f.t.length)) }
  }
})
test('without "farm" it draws nothing and leaves all to the old look. With it a bed, a fence and a figure of poles are its own', () => {
  const built = [beds[0]!, thing('f1', 'fence', 3, 0), { ...thing('m1', 'figure', 4, 0), mix: { body: { of: 'pole', n: 3, need: 3, has: 3, fit: 1, parts: { pole: 3 } } } } as unknown as Built, { ...thing('m2', 'figure', 5, 0), mix: { body: { of: 'stone', n: 3, need: 3, has: 3, fit: 1, parts: { stone: 3 } } } } as unknown as Built, thing('t1', 'table', 6, 0)]
  assert.equal(Field.takes(undefined, built).size, 0); assert.equal(look(undefined, built).root.children.length, 0)
  assert.deepEqual([...Field.takes(shown(() => [null, null, null]), built)], ['b0', 'f1', 'm1'])
  assert.deepEqual([...Field.takes({ beds: [], wild: [] }, built)], ['f1', 'm1'])
})
test('one thing in a frame is made, and nothing when nothing is new', () => {
  const o = new Field(), f = shown(() => [row('cabbage', 4), null, null])
  for (let i = 0; i < 10; i++) o.update(f, beds, eye(), false, false)
  assert.equal(o.changed, 10)
  o.update(f, beds, eye(), false, false); assert.equal(o.changed, 10)
  o.update({ ...f, beds: f.beds.slice(1) }, beds, eye(), false, false); assert.equal(o.changed, 11)
})
test('a piece of fence that swung open has the wood of a gate, and one that is shut in the row has it when the world says that it is a gate', () => {
  const row = [thing('f0', 'fence', 0, 0), thing('f2', 'fence', 3.2, 0)], [x, z] = outOf({ x: 1.6 - 0.8, z: 0, turn: 0 }, 0, 0.8), wood = (built: Built[], gates?: string[]) => (look({ beds: [], wild: [], ...(gates && { gates }) }, built).root.children[0] as THREE.Mesh).geometry.index!.count
  const open = wood([...row, thing('f1', 'fence', x, z, Math.PI / 2)]), shut = wood([...row, thing('f1', 'fence', 1.6, 0)])
  assert.notEqual(open, shut)
  const gate = wood([...row, thing('f1', 'fence', 1.6, 0)], ['f1']); assert.notEqual(gate, shut); assert.equal(wood([...row, thing('f1', 'fence', 1.6, 0)], []), shut)
})
test('what the field gives has its own look, also cooked, by the words that the world gives it', () => {
  const plain = new Set(['carrot seeds', 'cabbage seeds', 'onion seeds', 'grain', 'flour', 'dung', 'ash'])
  farmed.on = true
  Object.entries(FARM_KINDS).forEach(([is, k], i) => {
    nameStuff(`~${900 + i}`, k); const h = harvestOf(`~${900 + i}`)
    assert.equal(!!h, !plain.has(is), is); if (!h) return
    assert.equal(h.cooked, is.startsWith('cooked'), is)
    const o = new Parts(1); o.begin({ id: 'h1', craft: 1 }, new THREE.Matrix4()); assert.ok(harvest(o, `~${900 + i}`, 0)); const g = o.all().get('crop')!; assert.ok(g.attributes.position!.count > 60 && g.attributes.aTile, is)
  })
  assert.equal(harvestOf('stone'), undefined)
  farmed.on = false
})
test('ten beds full of the heaviest plant, with all weeds and a ring of fence, keep the limit also from near', () => {
  for (const [phone, most] of [[false, 250_000], [true, 80_000]] as const) for (const crop of FIELD) for (const at of [[0, 2, -4], [0.9, 1.6, -1.2]] as const) {
    const n = size(look(shown(() => [0, 1, 2].map(() => row(crop, 4)), { weeds: 1 }), [...beds, ...ring], phone, true, eye(...at))).all
    assert.ok(n < most, `${crop}${phone ? ' on a phone' : ''}: ${n}`)
  }
})
test('a camera that moves a little between two beds that are equally far does not make them again and again', () => {
  const o = new Field(), f = shown(() => [row('cabbage', 4), null, null])
  for (let i = 0; i < 60; i++) o.update(f, [...beds, ...ring], eye(), false, false)
  const was = o.changed
  for (let i = 0; i < 60; i++) o.update(f, [...beds, ...ring], eye(i % 2 ? 0.02 : -0.02, 2, i % 3 ? -4 : -4.01), false, false)
  assert.equal(o.changed, was)
})
test('when he changes the ground, a fence and a bed go with it, and a fence grows while he works on it', () => {
  const o = new Field(), f1 = thing('f1', 'fence', 3, 0), f: FarmShown = { beds: [{ bed: 'b0', rows: [null, null, null], dry: 0, weeds: 0, tired: 0 }], wild: [] }, high = () => (o.root.children as THREE.Mesh[]).map(m => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.y }), up = (dug: number, work?: (b: Built) => number) => o.update(f, [beds[0]!, f1], eye(), false, true, dug, work)
  up(0); const was = high()
  const over = { high: () => 0.5, water: () => 0 }; putOver(over)
  try { up(1); high().forEach((y, i) => assert.ok(Math.abs(y - was[i]! - 0.5) < 0.02, `${o.root.children[i]!.name}: ${was[i]} to ${y}`)) } finally { putOver(undefined, over) }
  const wood = () => (o.root.children.find(m => m.name === 'field wood') as THREE.Mesh).geometry.index!.count
  up(2); const all = wood(); up(2, () => 0.4); assert.ok(wood() < all)
})
test('the earth is drawn before the water, the rain and the smoke, and it makes no shadow that nobody uses', () => {
  const earth = look(shown(() => [row('beans', 4), null, null]), beds).root.children.find(m => m.name === 'field earth') as THREE.Mesh
  assert.ok(earth.renderOrder < -2 && earth.renderOrder > -3); assert.equal(earth.castShadow, false)
})
test('without "farm" a kind with such a name by chance, and loose stuff in a pot, look as before and load nothing', () => {
  nameStuff('~980', { ...FARM_KINDS.dough }); nameStuff('~981', { ...FARM_KINDS.flour })
  const kinds = (make: (o: InstanceType<typeof Parts>) => void) => { const o = new Parts(1); o.begin({ id: 'h1', craft: 1 }, new THREE.Matrix4()); make(o); const all = o.all(); return { crop: all.has('crop'), n: all.get('kind')?.attributes.position!.count ?? 0 } }
  const goods = { '~980': { n: 2, old: 0, wet: 0 }, '~981': { n: 4, old: 0, wet: 0 } }, off = kinds(o => heap(o, goods)), pot = kinds(o => filled(o, { '~981': goods['~981'] }, 'pot', 0.5))
  assert.ok(!off.crop && off.n > 0)
  farmed.on = true
  try { assert.ok(kinds(o => heap(o, goods)).crop); assert.notEqual(kinds(o => filled(o, { '~981': goods['~981'] }, 'pot', 0.5)).n, pot.n) } finally { farmed.on = false }
})
test('what he sees waits for the pictures of his first bed', async () => {
  let draws = 0, came = false
  const real = THREE.ImageBitmapLoader.prototype.loadAsync
  THREE.ImageBitmapLoader.prototype.loadAsync = async () => { came = true; return {} as ImageBitmap }
  try { const { loading } = await import('../src/web/air.ts'); loading.length = 0; await whole(() => { draws++; image('of this test') }); assert.ok(came); assert.equal(draws, 2); await whole(() => { draws++; image('of this test') }); assert.equal(draws, 3) } finally { THREE.ImageBitmapLoader.prototype.loadAsync = real }
})
