/** How his things look: a string is a part of its pole, one thing always looks the same, and the ground is bare only where he walks. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { fill, form } from '../src/shared/craft.ts'
import { HIGH, level, type Built, type Home } from '../src/shared/made.ts'
import type { State } from '../src/shared/state.ts'
import { FRAME, frameParts, leaning } from '../src/shared/work.ts'
import './home.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {})
const { ground, putOver } = await import('../src/shared/land.ts'), { bevelled, Parts, WOOD } = await import('../src/web/parts.ts'), { dryOf, shelterPart, tieOf } = await import('../src/web/home.ts'), { Floors, groundAt, patches, Trod } = await import('../src/web/trod.ts'), { frond, FROND, piece } = await import('../src/web/goods.ts'), { rack } = await import('../src/web/keeps.ts'), { Made } = await import('../src/web/made.ts'), { plainSkin, woodSkin } = await import('../src/web/skins.ts')
const thing = (what: Parameters<typeof form>[0], has: Record<string, number>, more: object = {}) => ({ id: 'b1', what, name: what, x: 0, z: 0, turn: 0, craft: 0.7, at: 0, wear: 0, work: 2, left: 0, mix: fill(form(what), has).mix, ...more }) as unknown as Built
const corners = (g: THREE.BufferGeometry | null) => g?.attributes.position!.count ?? 0

test('a string comes and goes with the wood that it holds, and is no part of its own', () => {
  const at = (far: number) => { const o = new Parts(1); o.begin({ id: 'a', craft: 1 }, new THREE.Matrix4(), far); for (let i = 0; i < 4; i++) { o.board(1, 0.1, 0.1, [0, i, 0]); o.lash([0, i, 0], [1, 0, 0], [0, 1, 0], 0.05, 0.05, 0xb59a6c) } return o.all() }
  const whole = at(1), half = at(0.5)
  assert.equal(corners(half.get('wood')!), corners(whole.get('wood')!) / 2); assert.equal(corners(half.get('plain')!), corners(whole.get('plain')!) / 2); assert.equal(at(0).size, 0)
})
test('the frame of a shelter shows as many sticks as he put there, and has no string that he did not use', () => {
  const b = thing('frame', { stick: 10, pole: 1 }, { site: 's1' }), h = { id: 's1', kind: 'shelter', x: 0, z: 0, turn: 0, parts: [b] } as unknown as Home, all = FRAME.posts + leaning(b)
  const cut = (n: number) => { const o = new Parts(1); o.begin(b, new THREE.Matrix4(), (n - 0.5) / all); shelterPart(o, b, h); return o.all() }
  assert.equal(frameParts(b, 1), all); assert.equal(tieOf(b), null); assert.ok(!cut(all).has('plain'))
  for (let n = 2; n <= all; n++) assert.ok(corners(cut(n).get('wood')!) > corners(cut(n - 1).get('wood')!), `stick ${n}`)
})
test('one thing looks the same after each reload', () => {
  const at = () => { const o = new Parts(1); o.begin({ id: 'h7', craft: 0.5 }, new THREE.Matrix4()); for (const [i, what] of ['pot', 'basket', 'fish', 'log', 'reed', 'stone axe'].entries()) piece(o, what, i); return [...o.all()].flatMap(([k, g]) => [k, ...g.attributes.position!.array, ...g.attributes.color!.array]) }
  assert.deepEqual(at(), at())
})
test('a branch has bark on its side and rings at its ends, and what is worn keeps that', () => {
  const o = new Parts(1); o.begin({ id: 'a', craft: 1, wear: 0.9 }, new THREE.Matrix4(), 1); o.branch(0.05, 1, [0, 0, 0])
  const c = o.all().get('wood')!.attributes.color!, faces = new Set(Array.from({ length: c.count }, (_, i) => Math.floor(c.getW(i) + 0.02)))
  assert.equal(c.itemSize, 4); assert.deepEqual([...faces].sort(), [WOOD.bark, WOOD.cut])
})
test('the edges of a board are worn off, it is closed, and it looks to the outside', () => {
  const g = bevelled(1, 0.1, 0.3, 0.01).toNonIndexed(), a = g.attributes.position!, p = (i: number) => new THREE.Vector3().fromBufferAttribute(a, i)
  let size = 0
  for (let i = 0; i < a.count; i += 3) size += p(i).dot(p(i + 1).cross(p(i + 2))) / 6
  assert.equal(a.count / 3, 44); assert.ok(size > 0.029 && size < 0.03, `${size}`)
})
test('the ground is bare in front of what he uses and round a fire, not round a sign, and it is dark under a thing', () => {
  const table = thing('table', { board: 3, pole: 2, vine: 2 }), sign = thing('sign', { board: 2, stick: 2, vine: 1 }, { x: 20 }), all = patches([], [table, sign], [{ id: 'f', x: 40, z: 0, until: 0 }], [])
  const floors = new Floors(all)
  const share = (x: number, z: number) => { let n = 0; for (let i = 0; i < 25; i++) n += Number(floors.bare(x + (i % 5) * 0.1 - 0.2, z + Math.floor(i / 5) * 0.1 - 0.2)); return n / 25 }
  assert.ok(share(0, 0.7) > 0.7); assert.equal(share(20, 0.7), 0); assert.ok(share(40, 0.8) > 0.7); assert.equal(share(10, 0), 0)
  assert.ok(groundAt(all, 0, 0).near > 0.2); assert.equal(groundAt(all, 10, 0).near, 0)
  const begun = patches([], [{ ...table, left: 2 }], [], []); assert.ok(groundAt(begun, 0, 0.7).trod < groundAt(all, 0, 0.7).trod)
})
/** What the sheet over the ground shows: the height and the tint of each corner that it draws. */
const shown = (t: InstanceType<typeof Trod>) => new Map(t.root.children.flatMap(m => { const g = (m as THREE.Mesh).geometry, p = g.attributes.position!, h = g.attributes.how!; return [...g.index!.array].map(n => [`${p.getX(n).toFixed(2)},${p.getZ(n).toFixed(2)}`, [p.getY(n), h.getX(n), h.getY(n)].map(v => v.toFixed(4)).join()] as const) }))
const same = (a: InstanceType<typeof Trod>, b: InstanceType<typeof Trod>) => { const p = shown(a), q = shown(b); assert.deepEqual([...p].filter(([k, v]) => q.get(k) !== v).slice(0, 3), []); assert.equal(p.size, q.size) }
const camp = (x: number) => new Floors(patches([], Array.from({ length: 99 }, (_, i) => thing('table', { board: 3 }, { id: `b${i}`, x: (i % 10) * 3, z: Math.floor(i / 10) * 3 })), [], [{ x, z: 1.4 }]))
test('one heap that moves changes the ground only where it was and where it is, and the picture is the same as a new one', () => {
  const t = new Trod(), all = new Trod(); t.lay(camp(1)); const whole = t.asked
  const near = t.lay(camp(4.3)); all.lay(camp(4.3))
  assert.deepEqual(near.map(p => p.x).sort(), [1, 4.3]); assert.ok(t.asked > 0 && t.asked < whole / 50, `${t.asked} of ${whole}`); same(t, all)
  assert.deepEqual(t.lay(camp(4.3)), []); assert.equal(t.asked, 0)
})
test('after he moved far away many times the sheet is still right, and says where things were', () => {
  const at = (n: number) => new Floors(patches([], Array.from({ length: 60 }, (_, i) => thing('table', { board: 3 }, { x: n * 90 + (i % 10) * 3, z: Math.floor(i / 10) * 3 })), [], [])), t = new Trod(), all = new Trod()
  const size = () => t.root.children.reduce((n, m) => n + (m as THREE.Mesh).geometry.attributes.position!.count, 0)
  let one = 0
  for (let n = 0; n < 9; n++) { const near = t.lay(at(n)); assert.equal(near.length, n ? 120 : 60); one ||= size(); assert.ok(size() < 5 * one, `${size()} of ${one}`) }
  all.lay(at(8)); same(t, all)
})
test('when he digs beside a table, the bare ground goes down with the earth', () => {
  const t = new Trod(), floors = camp(1), low = { high: (x: number, z: number) => (Math.hypot(x - 1.3, z) < 0.5 ? -0.4 : 0), feet: () => 0, water: () => 0 }
  t.lay(floors); const was = shown(t)
  try { putOver(low); t.lay(floors);  t.again(); t.lay(floors); const all = new Trod(); all.lay(floors); assert.ok([...shown(t)].some(([k, v]) => was.get(k) !== v)); same(t, all) } finally { putOver() }
})
test('a new wall is a new place on the ground, and what is only worn is not', () => {
  const home = (...parts: object[]) => patches([{ id: 's1', kind: 'house', x: 0, z: 0, turn: 0, parts } as unknown as Home], [], [], [])[0]!.key, frame = { what: 'frame', wear: 0 }, wall = { what: 'wall', side: 'back', wear: 0 }
  assert.notEqual(home(frame), home(frame, wall)); assert.notEqual(home(frame, wall), home(frame, { ...wall, side: 'left' })); assert.equal(home(frame, wall), home(frame, { ...wall, wear: 0.4 }))
})
test('nothing is wet in the small pictures of things, as there is no snow in them', () => {
  for (const m of [plainSkin(), woodSkin()]) { const s = { uniforms: {}, vertexShader: '', fragmentShader: '#include <map_fragment>' }; m.onBeforeCompile(s as never, null as never); assert.match(s.fragmentShader, /rain_=uWet>[^:]*smoothstep\(-\.5,-\.4,wq\.y\):0\./) }
})
test('fern that he laid is long light leaves, green on the first day and brown when it is old', () => {
  const at = (dry: number) => { const o = new Parts(1); o.begin({ id: 'f', craft: 1 }, new THREE.Matrix4()); if (dry) o.dry = { to: [1.02, 0.78, 0.3], k: dry }; frond(o, 1, FROND); const g = o.all().get('plain')!, c = g.attributes.color!; g.computeBoundingBox(); return { box: g.boundingBox!, green: c.getY(0) / c.getX(0) } }
  const { box } = at(0); assert.ok(box.max.z - box.min.z > 1.5 * (box.max.x - box.min.x)); assert.ok(at(0).green > 1.2 && at(1).green < 1)
  const bed = thing('bed', { pole: 5, fern: 8 }, { at: 1000 }); assert.equal(dryOf(bed, 1000), 0); assert.equal(dryOf(bed, 1e12), 1); assert.equal(dryOf({ ...bed, wear: 0.6 }, 1000), 0.6)
})
test('a drying rack has its ties and no second string round them', () => {
  const at = (has: Record<string, number>) => { const o = new Parts(1), b = thing('drying rack', has); o.begin(b, new THREE.Matrix4()); rack(o, b); return o.all() }
  assert.ok(!at({ pole: 5 }).has('plain')); assert.ok(at({ pole: 5, vine: 3 }).has('plain'))
})

/** Enough of a page for his things. */
function page(t: TestContext) {
  const paper: object = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 512 * 512) : paper), apply: () => paper, set: () => true }), g = globalThis as Record<string, unknown>
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) }; g.innerWidth = g.innerHeight = 900
  t.after(() => { delete g.document; delete g.innerWidth; delete g.innerHeight })
  const made = new Made(() => [{ g: new THREE.BoxGeometry(), m: new THREE.MeshBasicMaterial() }]); made.view.all = true
  return made
}
const HIM = new THREE.Object3D()

test('one new thing makes only its own square of the land again, and what goes away takes its square with it', t => {
  const made = page(t), [x, z] = [300, 300], him = HIM
  const things = Array.from({ length: 40 }, (_, i) => thing('box', { board: 4, vine: 1 }, { id: `b${i}`, x: x + 8 * (i % 8), z: z + 8 * Math.floor(i / 8) }))
  const show = (built: Built[]) => made.update({ built, heaps: [], rows: [], fires: [], carry: {}, drawings: [], wall: [], activity: { kind: 'idle' }, x, z, born: 0, items: [], sky: [] } as unknown as State, 1e6, 0, false, new THREE.Vector3(x, 2, z), him, him, 0, new THREE.Vector3(), false)
  const meshes = () => { const all: THREE.Mesh[] = []; for (const o of made.root.children) if (o instanceof THREE.Group) o.traverse(m => { if (m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh) && m.geometry.attributes.color) all.push(m) }); return new Set(all) }, size = () => [...meshes()].reduce((n, m) => n + corners(m.geometry), 0)
  show(things); const first = meshes(), whole = size(), key = made.bare.key, count = made.changed
  assert(first.size > 6, `${first.size} groups`)
  show([...things]); assert.deepEqual([made.bare.key, made.changed, meshes()], [key, count, first], 'nothing is new')
  show([...things, thing('box', { board: 4, vine: 1 }, { id: 'new', x: x + 1, z: z + 1 })])
  const then = meshes(), gone = [...first].filter(m => !then.has(m))
  assert(gone.length >= 1 && gone.length <= 2, `${gone.length} of ${first.size} are made again`); assert.notEqual(made.bare.key, key); assert.equal(made.changed, count + 1, 'the shadows are drawn again'); assert(size() > whole)
  show(things); assert.equal(size(), whole); assert.equal(made.bare.key, key)
  show(things.slice(0, 1)); assert.ok(size() < whole / 10, `${size()} of ${whole}: empty squares are gone, and only the tools for his paws stay`)
})
test('what hangs in a house without a floor hangs from its beams, also on a slope, and goes away with its heap', t => {
  let [x, z] = [300, 300]; while (level({ x, z, turn: 0 }) - ground(x, z) < 0.3 || ground(x, z) < 0.3) x += 1
  const made = page(t), part = (what: 'post' | 'beams', has: Record<string, number>, side = '') => thing(what, has, { id: `${what}${side}`, x, z, site: 's1', side }), built = [part('post', { log: 1 }, 'front left'), part('beams', { pole: 4, vine: 4 })]
  const show = (heaps: object[]) => made.update({ built, heaps, rows: [], fires: [], carry: {}, drawings: [], wall: [], activity: { kind: 'idle' }, x: x + 9, z, born: 0, items: [], sky: [] } as unknown as State, 1e6, 0, false, new THREE.Vector3(x, 2, z), HIM, HIM, 0, new THREE.Vector3(), false)
  const meshes = () => { const all = new Set<THREE.Mesh>(); for (const o of made.root.children) if (o instanceof THREE.Group) o.traverse(m => { if (m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh) && m.geometry.attributes.color) all.add(m) }); return all }
  show([]); const was = meshes(); let freed = 0
  show([{ id: 'h1', x, z, in: 'beams', has: { herbs: { n: 9, old: 0, wet: 0 } } }]); const more = [...meshes()].filter(m => !was.has(m)), box = new THREE.Box3()
  assert(more.length > 0 && more.length <= 3, `${more.length} new draws`); for (const m of more) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); m.geometry.addEventListener('dispose', () => freed++) }
  assert(Math.abs(box.max.y - level({ x, z, turn: 0 }) - HIGH - 0.27) < 0.06, `${box.max.y - level({ x, z, turn: 0 }) - HIGH}`)
  show([]); assert.equal(freed, more.length); assert.equal(meshes().size, was.size)
})
test('a fire does not bring the pictures of the field, and goods get their look with the field and lose it without', async t => {
  const { images } = await import('../src/web/air.ts'), { nameStuff } = await import('../src/shared/craft.ts'), { FARM_KINDS } = await import('../src/server/farm-stuff.ts')
  nameStuff('~990', FARM_KINDS.potato)
  const made = page(t), [x, z] = [300, 300], heaps = [{ id: 'h1', x, z, has: { '~990': { n: 3, old: 0, wet: 0 } } }], built: Built[] = [], field = () => [...images.keys()].some(k => k.startsWith('field'))
  const show = (now: number) => made.update({ built, heaps, rows: [], fires: [{ id: 'f1', x: x + 2, z, until: 9e6 }], carry: {}, drawings: [], wall: [], activity: { kind: 'idle' }, x, z, born: 0, items: [], sky: [] } as unknown as State, now, 0, false, new THREE.Vector3(x, 2, z), HIM, HIM, 0, new THREE.Vector3(), false)
  const crops = () => { let n = 0; made.root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry.attributes.aTile) n++ }); return n }
  show(1e6); assert.ok(!field()); assert.equal(crops(), 0)
  made.field = { beds: [], wild: [] }; show(1e6); assert.ok(field()); assert.equal(crops(), 1)
  made.field = undefined; show(1e6); assert.equal(crops(), 0) // a look back to an older day
})
