/** A village as large as the limits let it be: he lives in it, what he is told stays short, and the page draws it with little more than one home. The village is made by tools/village.ts. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test, type TestContext } from 'node:test'
import * as THREE from 'three'
import './home.ts'
import { World } from '../src/server/world.ts'
import { homesOf, ROOM, roomNear, type Built } from '../src/shared/made.ts'
import { GROWS } from '../src/shared/grow.ts'
import type { OtherShown } from '../src/shared/other.ts'
import type { State } from '../src/shared/state.ts'
import { live } from '../tools/grow-lives.ts'
import { POLICIES } from '../tools/minds.ts'
import { settle, TODAY, VILLAGE, type Size } from '../tools/village.ts'

const g = globalThis as Record<string, unknown>
g.document ??= { createElement: () => ({ getContext: () => null }) }; g.innerWidth ??= 412; g.innerHeight ??= 915
THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {}) // no pictures here
const { fineAt, Made } = await import('../src/web/made.ts'), { joined, Parts, small } = await import('../src/web/parts.ts'), { OtherOne } = await import('../src/web/other.ts')

const NOON = Date.UTC(2027, 3, 10, 9), SOME: Size = { ...VILLAGE, own: 24 }, FULL: Size = { ...SOME, all: ROOM.land }, all = mkdtempSync(join(tmpdir(), 'room-'))
after(() => rmSync(all, { recursive: true, force: true }))
let made = 0
const folder = () => join(all, `f${++made}`)
function world(t: TestContext, size?: Size) { const dir = mkdtempSync(join(all, 'w')), w = new World(dir, () => NOON); t.after(() => w.stop()); if (size) settle(w, size); return Object.assign(w, { dir }) }

test('the land has room for a village: 300 things near him and 1000 in all, and what he hears at the end of it is true', t => {
  const w = world(t, FULL), s = w.state, near = () => s.built.filter(b => Math.hypot(b.x - s.x, b.z - s.z) < ROOM.round).length, homes = homesOf(s.built).filter(h => Math.hypot(h.x - s.x, h.z - s.z) < ROOM.round).length
  assert.equal(near(), ROOM.near); assert.equal(s.built.length, ROOM.land); assert.equal(homes, 30); assert.equal(roomNear(s), false)
  const tower = () => { s.heaps = [{ id: 'mine', x: s.x, z: s.z, has: { stone: { n: 5, old: 0, wet: 0 } } }]; return w.making.tries.attempt({ action: 'stack', things: ['5 stones'], idea: 'a tower' }) }
  s.activity = { kind: 'idle' } as never
  assert.match(tower(), /^There is no room for one more thing here\./)
  s.built = s.built.map((b, i) => (i < 40 ? { ...b, x: b.x + 4000 } : b)); assert(roomNear(s))
  assert.match(tower(), /You have made so many things in this land that you would lose sight of one more\./)
  s.built = s.built.slice(0, -1); assert.doesNotMatch(tower(), /no room|lose sight/); assert.equal(s.built.length, ROOM.land)
})

test('what he is told in a village is what is near, the same with 300 things and with 1000, and each sentence comes once', t => {
  const text = (size: Size) => { const w = world(t, size); w.state.activity = { kind: 'idle' } as never; return w.describe() }, village = text(SOME), full = text(FULL), today = text(TODAY)
  assert(Math.abs(full.length - village.length) < 80, `${village.length} and ${full.length} letters`); assert(village.length < 2000 && village.length < today.length + 1500, `${today.length} and ${village.length} letters`)
  assert.match(village, /Around you: .*; and more that you made\./); assert.doesNotMatch(today, /and more that you made/)
  assert.equal(village.match(/What you build|Your shelter \(/g)?.length, 2); assert(village.match(/The fire/g)!.length <= 3)
  const lines = village.split('\n').filter(Boolean); assert.equal(new Set(lines).size, lines.length)
})

test('what he lives by does not fall out of what he hears because other things stand nearer', t => {
  const w = world(t), s = w.state, { x, z } = s, thing = (what: Built['what'], name: string, dx: number, more: Partial<Built> = {}): Built => ({ id: `n${name}`, what, name, x: x + dx, z, turn: 0, craft: 0.7, at: NOON, mix: {}, work: 1, left: 0, wear: 0, ...more }), many = (from: number) => Array.from({ length: 12 }, (_, i) => thing('figure', `figure ${'abcdefghijkl'[i]}`, from + i / 10))
  s.activity = { kind: 'idle' } as never; s.heaps = [{ id: 'h', x: x - 20, z, has: { nuts: { n: 9, old: 0, wet: 0 } } }]; s.fires = [{ id: 'f', x: x - 21, z, until: NOON + 9 * 3_600_000, coal: 1 }]
  s.built = [...many(10), thing('fish trap', 'catcher', 20), thing('bed', 'soft place', 21), thing('frame', 'frame', 22, { site: 's' })]
  const line = /Around you: .*/.exec(w.describe())![0]; for (const name of ['catcher', 'soft place', 'shelter', 'heap', 'fire', 'figure a']) assert(line.includes(`${name} (`), `${name}: ${line}`)
  assert.equal(line.split(';').length, 10); assert.doesNotMatch(line, /figure l/)
})

test('what hangs under his roof is the food that he lives by', t => {
  const w = world(t), s = w.state, { x, z } = s, part = (site: string, what: 'frame' | 'cover', dx: number): Built => ({ id: `${what}${site}`, what, name: what, site, x: x + dx, z, turn: 0, craft: 0.8, at: NOON, mix: { [what === 'cover' ? 'cover' : 'lean']: { of: what === 'cover' ? 'reed' : 'stick', n: 10, has: 10, need: 10, fit: 0.9 } }, work: 1, left: 0, wear: 0 })
  s.activity = { kind: 'idle' } as never; s.heaps = []; s.fires = []; s.built = [...Array.from({ length: 12 }, (_, i): Built => ({ ...part('', 'frame', 10 + i / 10), id: `n${i}`, what: 'figure', name: `figure ${'abcdefghijkl'[i]}`, site: undefined }) as Built), part('a', 'frame', 14), part('a', 'cover', 14), part('b', 'frame', 20), part('b', 'cover', 20)]
  const homes = () => /Around you: .*/.exec(w.describe())![0].match(/[Ss]helter \(/g)?.length
  assert.equal(homes(), 1, 'the other home is behind twelve figures'); s.heaps = [{ id: 'h', x: x + 20, z, in: 'frameb', has: { 'dried fish': { n: 3, old: 0, wet: 0 } } }]; assert.equal(homes(), 2)
})

test('of many homes and fires round him he hears of the home that he is at and of the fire that burns, and of a large garden only the nearest beds', t => {
  const w = world(t), s = w.state, { x, z } = s, part = (site: string, dx: number, left: number): Built => ({ id: `p${site}`, what: 'frame', name: 'frame', site, x: x + dx, z, turn: 0, craft: 0.7, at: NOON, mix: {}, work: 1, left, wear: 0.4 }), fire = (dx: number, until: number) => ({ id: `f${dx}`, x: x + dx, z, until: NOON + until * 3_600_000, coal: 1 })
  s.activity = { kind: 'idle' } as never; s.heaps = []; s.built = [part('a', 1, 0), part('b', 4, 0.5), part('c', 6, 0.5)]; s.fires = [fire(-1, -1), fire(-2, -1), fire(-3, -1), fire(-4, 5)]
  const text = w.describe(); assert.match(text, /Your shelter \(1\.0 m/); assert.match(text, /Your shelter \(4\.0 m/); assert.doesNotMatch(text, /Your shelter \(6\.0 m/); assert.match(text, /The fire burns \(4\.0 m/)
  s.built = Array.from({ length: 30 }, (_, i) => ({ ...part('', 3 + i, 0), id: `g${i}`, what: 'garden bed', name: 'garden bed', site: undefined }) as Built); s.rows = s.built.flatMap(() => [null, null, null]) as never
  assert.match(w.describe(), /In your garden, row 1 is empty.*row 12 is empty[^;]*$/m)
})

test('he lives in a full village for two days: no fault, his words stay short, and what is saved comes back the same', async t => {
  const run = async (size?: Size) => {
    const dir = folder(), mind = POLICIES.keeper(); let begun = !size
    return { dir, m: await live({ dir, days: 2, seed: 420, life: 1, grow: GROWS, policy: (w, chance, n) => { if (!begun) { begun = true; settle(w, size!) } return mind(w, chance, n) } }) }
  }
  const few = await run(), many = await run(FULL)
  assert(!many.m.died && Math.abs(many.m.days - 2) < 0.01); assert(many.m.acts > 40, `${many.m.acts} acts`)
  assert(many.m.request.mean < 1.35 * few.m.request.mean, `a thought has ${few.m.request.mean} letters, and ${many.m.request.mean} in the village`)
  const saved = JSON.parse(readFileSync(join(many.dir, 'world.json'), 'utf8')) as State & { now: number }
  const his = saved.built.filter(b => b.what !== 'mailbox').length, own = saved.built.filter(b => b.what === 'own').length; assert(his > 900 && his <= ROOM.land && own <= ROOM.own && saved.fires.length <= ROOM.fires, `${his} things, ${own} of his own idea, ${saved.fires.length} fires`)
  const again = new World(many.dir, () => NOON); t.after(() => again.stop())
  assert.deepEqual(again.state.built.map(b => b.id), saved.built.map(b => b.id)); assert.deepEqual(homesOf(again.state.built).map(h => [h.id, h.parts.length]), homesOf(saved.built).map(h => [h.id, h.parts.length]))
})

// ---- the page

/** Many homes on the page, looked at from a point. */
function page(t: TestContext, size: Size) {
  const paper: object = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 512 * 512) : paper), apply: () => paper, set: () => true }), was = g.document
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) }; t.after(() => { g.document = was })
  const w = world(t, size), s = { ...w.state, activity: { kind: 'idle' } } as State, m = new Made(() => [{ g: new THREE.BoxGeometry(), m: new THREE.MeshBasicMaterial() }]), him = new THREE.Object3D(), first = new Set<THREE.Object3D>()
  m.root.traverse(o => { first.add(o) }); him.position.set(s.x, 0, s.z); Object.assign(m.view, { sharp: 1656, all: true })
  const look = (x = s.x, z = s.z, built: Built[] = s.built) => { m.update({ ...s, built }, NOON, 0, false, new THREE.Vector3(x, 2, z), him, him, 0, new THREE.Vector3(), false) }
  const meshes = () => { const l: THREE.Mesh[] = []; m.root.traverse(o => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !first.has(o) && o.geometry.attributes.color && o.geometry.attributes.color.itemSize === 4) l.push(o) }); return l }
  return { s, m, look, meshes, count: () => ({ meshes: meshes().length, corners: meshes().reduce((n, o) => n + o.geometry.attributes.position!.count, 0) }) }
}

test('a thing gets simpler with the distance, is gone at the end, and does not change to and fro at the border', () => {
  const at = (far: number, was?: 0 | 1 | 2 | 3) => fineAt(far, 1656, was, 300)
  assert.deepEqual([5, 25, 60, 301].map(d => at(d)), [0, 1, 2, 3]); assert.equal(fineAt(200, Infinity, undefined, 300), 0)
  assert.equal(at(17.6), 0); assert.equal(at(18), 1); assert.equal(at(17.6, 1), 1, 'a little nearer changes nothing'); assert.equal(at(15, 1), 0)
  assert.equal(at(43, 2), 2); assert.equal(at(30, 2), 1); assert.equal(at(299, 3), 3); assert.equal(at(5, 3), 0)
  assert.equal(fineAt(30, 3312, undefined, 300), 0, 'a sharper picture shows all of it from further away')
})

test('a village has a few times the shapes of one home and not thirty times, and with 1000 things hardly more', t => {
  const one = page(t, TODAY), many = page(t, VILLAGE), full = page(t, FULL); for (const p of [one, many, full]) p.look()
  const [a, b, c] = [one, many, full].map(p => p.count()) as [Record<'meshes' | 'corners', number>, Record<'meshes' | 'corners', number>, Record<'meshes' | 'corners', number>]
  many.m.view.sharp = Infinity; many.look(many.s.x + 1); const whole = many.count()
  assert(b.corners < whole.corners / 2, `${b.corners} of ${whole.corners}`); assert(c.corners < 1.8 * b.corners && c.meshes < b.meshes + 80, JSON.stringify([a, b, c, whole]))
})

test('what is near looks as it did, and from far away each thing still stands in its place', t => {
  const p = page(t, VILLAGE), box = () => { const b = new THREE.Box3(); for (const o of p.meshes()) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox!) } return b }
  p.look(); const near = p.count(), as = box()
  p.look(p.s.x + 100); const far = p.count(), then = box(); assert(far.corners < near.corners / 2 && far.meshes < near.meshes / 2, JSON.stringify([near, far]))
  for (const k of ['min', 'max'] as const) assert(as[k].distanceTo(then[k]) < 0.6, `${k} ${as[k].distanceTo(then[k])}`)
  p.look(p.s.x + 2000); assert(p.count().meshes <= 2 * p.s.fires.length, 'only the wood of his fires'); p.look(); const back = p.count(); assert(back.meshes > 0.7 * near.meshes && back.corners <= near.corners && back.corners > 0.7 * near.corners, 'and back')
})

test('what hangs under each roof and the camp of the other raccoon are drawn at each distance, and go away when they are gone', t => {
  const p = page(t, VILLAGE), { s } = p, frames = s.built.filter(b => b.what === 'frame'), hang = frames.map((b, i) => ({ id: `u${i}`, x: b.x, z: b.z, in: b.id, has: { herbs: { n: 6, old: 0, wet: 0, air: 0.5 } } })), had = s.heaps
  const camp: [number, number] = [s.x + 6, s.z + 200], o: OtherShown = { camp, came: NOON - 200 * 28_800_000, spots: [[camp[0] + 10, camp[1]]], ways: [[camp, [camp[0] + 9, camp[1]]]], wary: 0.9 }, she = new OtherOne({}, () => { throw new Error('no body here') }), count = (x: number, z: number) => { p.look(x, z); return p.count().corners }
  assert(hang.length > 5)
  for (const far of [0, 30, 60, 120]) { s.heaps = had; const none = count(s.x + far, s.z); s.heaps = [...had, ...hang]; const some = count(s.x + far, s.z); assert(some > none, `${far} m: ${none} and ${some}`); s.heaps = had; assert.equal(count(s.x + far, s.z), none, 'and it is gone') }
  const { built, heaps } = s
  for (const far of [6, 30]) {
    const eye = new THREE.PerspectiveCamera(); eye.position.set(camp[0] + far, 2, camp[1]); const none = count(eye.position.x, camp[1]), all = she.among(o, { ...s, built, heaps } as State, NOON, eye, true)
    assert(all.built.length > built.length); Object.assign(s, { built: all.built, heaps: all.heaps }); assert(count(eye.position.x, camp[1]) > none, `${far} m`); Object.assign(s, { built, heaps }); assert.equal(count(eye.position.x, camp[1]), none, 'nothing of her stays')
  }
})

test('one thing that changes in a village makes few meshes again, and what comes nearer gets its form in small pieces of work', t => {
  const p = page(t, FULL); p.look(); const was = new Set(p.meshes()), b = p.s.built.filter(b => !b.site).sort((a, b) => Math.hypot(a.x - p.s.x, a.z - p.s.z) - Math.hypot(b.x - p.s.x, b.z - p.s.z))[2]!
  p.look(p.s.x, p.s.z, p.s.built.map(o => (o === b ? { ...o, turn: o.turn + 0.3 } : { ...o }))); const is = p.meshes()
  assert(is.filter(m => !was.has(m)).length <= 4, `${is.filter(m => !was.has(m)).length} of ${is.length}`)
  p.look(); const from = p.count(); p.m.view.all = false
  const x = p.s.x + 60; let n = 0; const seen: number[] = []; do { p.look(x); seen.push(p.count().corners); n++ } while (n < 400 && (n < 9 || seen.slice(-6).some(c => c !== seen.at(-1))))
  assert(Math.min(...seen, Infinity) > from.corners / 8, 'nothing is empty on the way'); p.m.view.all = true; p.look(x + 0.6); p.look(x); assert(Math.abs(p.count().corners - seen.at(-1)!) < from.corners / 5)
})

test('the camera comes back from far beyond the haze: what is near is there in the first picture', t => {
  const p = page(t, VILLAGE), close = () => p.meshes().filter(o => { o.geometry.computeBoundingSphere(); const b = o.geometry.boundingSphere!; return Math.hypot(b.center.x - p.s.x, b.center.z - p.s.z) < 14 }).length
  p.look(); const was = close(); p.m.view.all = false; p.look(p.s.x + 2000); p.look(); assert(was > 5 && close() > 0.8 * was, `${close()} of ${was}`)
})

test('shapes with shorter numbers are the same shapes, and at each fineness the parts stay in their places', () => {
  const make = (fine: 0 | 1 | 2) => { const o = new Parts(5, fine); o.branch(0.04, 1.2, [0, 0, 0], [0.7, 0.5, 0.4]); o.board(0.5, 0.03, 0.2, [1, 0.5, 0]); o.woven(1, 0.01, 1, [0, 1, 0], [0.6, 0.5, 0.4]); o.stone(0.1, [2, 0, 0]); o.thatch(0.5, 0.4, [0, 2, 0], [0, 0, 0], [0xb3a05a]); o.board(0.3, 0.03, 0.2, [3, 0.5, 0]); return o.all() }
  const [a, b, c] = ([0, 1, 2] as const).map(make) as [ReturnType<typeof make>, ReturnType<typeof make>, ReturnType<typeof make>], size = (m: typeof a) => [...m.values()].reduce((n, g) => n + g.attributes.position!.count, 0)
  assert(size(b) < size(a) / 2 && size(c) < size(b)); assert.deepEqual([[...b.keys()], [...c.keys()]], [[...a.keys()], [...a.keys()]])
  for (const [k, whole] of a) for (const m of [b, c]) { const o = m.get(k)!; for (const x of [whole, o]) x.computeBoundingBox(); assert(whole.boundingBox!.min.distanceTo(o.boundingBox!.min) < 0.06 && whole.boundingBox!.max.distanceTo(o.boundingBox!.max) < 0.06, k) }
  for (const [k, whole] of a) {
    const was = whole.clone(), g = small(k, whole), n = g.attributes.normal!, col = g.attributes.color!, two = joined([g, g]); assert.equal(n.array.BYTES_PER_ELEMENT, 1)
    for (let i = 0; i < n.count; i += 7) { assert(Math.abs(n.getX(i) - was.attributes.normal!.getX(i)) < 0.01); assert(Math.abs(col.getY(i) - was.attributes.color!.getY(i)) < 0.002) }
    assert.equal(two.attributes.position!.count, 2 * g.attributes.position!.count); assert.equal(two.attributes.normal!.normalized, true)
  }
})
