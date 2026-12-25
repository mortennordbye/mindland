/** He cuts down a whole tree, in the real world: the cut stays, the tree falls where nothing of his is, and it is gone for everything that asks about trees. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { heap, LAND, settle, thing, TREES } from './home.ts'
import { outside } from '../src/server/window.ts'
import { upgrade } from '../src/server/upgrade.ts'
import { World } from '../src/server/world.ts'
import { animalSpots, BIRDS, birdAt, treeUnder } from '../src/shared/animals.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { FALLS, fallen, GROWN, share, STEP_DAYS, type Felled } from '../src/shared/felled.ts'
import { BANNED } from '../src/shared/grow.ts'
import { asMade, blocked, connected, felledAt, findPath, land, putFelled, treesNear, type Tree } from '../src/shared/land.ts'
import { exposure, treeNear, walkable } from '../src/shared/made.ts'
import { amountAt, sourcesNear } from '../src/shared/nature.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { View } from '../src/shared/state.ts'
import { terrain } from '../src/shared/terrain.ts'
import { atWork } from '../src/shared/work.ts'
import { doing, progress } from '../src/web/words.ts'

const NOON = Date.UTC(2027, 5, 1) + 9 * HOUR
const beside = (t: Tree): [number, number] | undefined => { for (let i = 0; i < 16; i++) { const a = i * 0.3927, p: [number, number] = [t.x + Math.sin(a) * (t.trunk + 0.4), t.z + Math.cos(a) * (t.trunk + 0.4)]; if (!blocked(...p) && connected(LAND.at, p) && findPath(LAND.at, p).length) return p } }
/** A tree that stands alone, so that no other one is within his reach. */
const alone = (model: Tree['model'], ok = (_: Tree) => true) => TREES.find(t => t.model === model && ok(t) && beside(t) && !TREES.some(o => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < o.trunk + t.trunk + 2.4) && !sourcesNear([t.x, t.z], 0.1).length)!
const OLIVE = alone('olive'), GREAT = TREES.find(t => t.model === 'great' && beside(t))!, PINE = alone('pine')
const well = (w: World) => { const s = w.state; s.activity = { kind: 'idle' }; s.woke = s.relieved = w.now(); s.body = { ...s.body, food: 90, water: 90, warm: 90, health: 95, wet: 0 } }
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-fell-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
function world(t: TestContext, tree: Tree, dir = newDir(t)) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  const w = new World(dir), [x, z] = beside(tree)!
  t.after(() => { w.stop(); putFelled() })
  Object.assign(w.state, { seen: allSeen(), born: NOON, x, z }); well(w)
  return w
}
const told: string[] = []
function tries(w: World, t: { action: string; things?: string[]; on?: string; idea?: string }): string { well(w); const says = w.making.tries.attempt({ things: [], ...t }); told.push(says); return says }
/** He goes on until the tree is down. Gives the hours of work, and all that he read. */
function fells(t: TestContext, w: World): { hours: number; read: string[] } {
  const read = [tries(w, { action: 'fell', things: ['stone axe'], on: 'the tree' })], from = w.now()
  let hours = 0
  for (let i = 0; i < 12; i++) {
    const a = w.state.activity as { start: number; until: number }; hours += (a.until - a.start) / HOUR
    settle(t, w); read.push(...w.state.news); w.state.news = []
    if (w.state.woods?.at(-1)?.down) break
    well(w); read.push(w.making.tries.goOn('', 2))
  }
  assert(w.now() > from); told.push(...read)
  return { hours, read }
}

test('a tree falls after some hours of work over more than one go, and its wood lies beside him', t => {
  const w = world(t, OLIVE); heap(w, { 'stone axe': 1 })
  assert.equal(treeNear(w.state.x, w.state.z)?.x, OLIVE.x)
  assert.match(tries(w, { action: 'chop', things: ['stone axe'], on: 'the tree', idea: 'cut down the whole tree' }), /^You hit the trunk low down/)
  t.mock.timers.tick(HOUR)
  const s = w.state, a = s.activity
  assert(a.kind === 'try' && a.then.tree); assert.equal(atWork(s, w.now())?.kind, 'hit'); assert.equal(doing(s), 'Cutting down a tree'); assert(progress(s, w.now())!.whole)
  settle(t, w)
  // It still stands, the cut is kept, and the state that is saved has it.
  const f = w.state.woods![0]!
  assert.equal(w.state.woods!.length, 1); assert(f.cut > 0.3 && f.cut < 0.8 && f.down === undefined); assert.match(w.state.news.join(' '), /The cut goes .+, and the tree still stands\./); assert(treesNear(OLIVE.x, OLIVE.z, 0.1).length)
  assert.match(w.describe(), /A tree is cut open low on its trunk/)
  const { hours, read } = fells(t, w); assert(hours > 0.5 && hours < 6, `${hours}`)
  assert.match(read.join(' '), /You go on where the trunk is open/); assert.match(read.join(' '), /falls (away from|beside) you with a loud crash/)
  const has = w.making.tries.have(); assert(has.log! >= 3 && has.pole! >= 3 && has.stick! >= 4 && has.bark! >= 3, JSON.stringify(has))
  assert.match(w.describe(), /There is the stump of a tree that you cut down/)
  // He never stands where it falls.
  const g = w.state.woods![0]!; assert(Math.cos(g.way - Math.atan2(OLIVE.x - w.state.x, OLIVE.z - w.state.z)) > 0.1)
})

test('a felled tree is gone for the way, the sight and the shade, and the land itself is as it was', t => {
  const w = world(t, OLIVE); heap(w, { 'stone axe': 1 })
  const edge: [number, number] = [OLIVE.x + OLIVE.trunk * 0.85, OLIVE.z], spots = JSON.stringify(animalSpots()), was = land(), rain = exposure([], OLIVE.x + 1, OLIVE.z).rain
  assert(blocked(...edge)); assert(rain < 1); fells(t, w)
  assert.equal(treesNear(OLIVE.x, OLIVE.z, 0.1).length, 0); assert.equal(treeNear(OLIVE.x + 0.5, OLIVE.z), undefined)
  assert(!blocked(...edge)); assert(blocked(OLIVE.x, OLIVE.z), 'the stump is in the way'); assert(!walkable([]).blocked(...edge)); assert.notEqual(land(), was, 'the ways are looked for again')
  assert.equal(exposure([], OLIVE.x + 1, OLIVE.z).rain, 1)
  assert.equal(terrain().treesNear(OLIVE.x, OLIVE.z, 0.1).length, 1); assert(asMade(() => blocked(...edge))); assert.equal(JSON.stringify(animalSpots()), spots)
  assert.match(tries(w, { action: 'cut', things: ['stone axe'], on: 'the tree' }), /There is no tree within reach|chips/)
  putFelled(); assert(blocked(...edge)); assert.equal(treesNear(OLIVE.x, OLIVE.z, 0.1).length, 1)
})

test('no bird sits in the air where a tree stood', t => {
  const w = world(t, OLIVE), sits = () => { const at = new Set<string>(); for (let i = 0; i < BIRDS.length; i++) for (let k = 0; k < 600; k++) { const b = birdAt(w.state, i, w.now() + k * 60_000); const o = b?.perch && treeUnder(b.perch); if (o) at.add(`${o.x},${o.z}`) } return at }
  const before = [...sits()]; assert(before.length); const [x, z] = before[0]!.split(',').map(Number) as [number, number]
  putFelled([{ x, z, cut: 1, at: 0, way: 0, down: 1, up: 0 }]); assert(!sits().has(before[0]!)); putFelled(); assert(sits().has(before[0]!))
})

test('what hangs on a tree is gone with it, and mushrooms at its foot are not', t => {
  const w = world(t, OLIVE), all = TREES.filter(o => o.model !== 'great').flatMap(o => sourcesNear([o.x, o.z], o.trunk + 0.86).map(s => ({ o, s })))
  const put = (o: Tree) => putFelled([{ x: o.x, z: o.z, cut: 1, at: 0, way: 0, down: 1, up: 0 }]), vine = all.find(a => a.s.what === 'vine')!, soft = all.find(a => a.s.what === 'leaves')!
  assert(amountAt(vine.s, {}, w.now(), w.state) > 0); put(vine.o); assert.equal(amountAt(vine.s, {}, w.now(), w.state), 0); put(soft.o); assert(amountAt(soft.s, {}, w.now(), w.state) > 0)
})

test('without a good edge, at a great tree, and where something of his is, the tree does not come down, and he reads why', t => {
  const w = world(t, OLIVE), no = (has: Record<string, number>, why: RegExp) => { w.state.heaps = []; w.state.carry = {}; heap(w, has); assert.match(tries(w, { action: 'fell', things: [], on: 'the tree' }), why); settle(t, w); assert(!w.state.woods?.length) }
  no({}, /^The tree does not move/); no({ stone: 1 }, /^The tree does not move/); no({ 'sharp stone': 1 }, /goes no deeper, and the tree stands as before/)
  const swing = thing(w, 'swing', { x: OLIVE.x + 1, z: OLIVE.z, turn: 0 }); no({ 'stone axe': 1 }, /^The swing is at this tree\. It would come down with it\.$/); w.state.built = w.state.built.filter(b => b !== swing)
  // The nest of the magpie.
  const nests = w.state.wild.beasts!.nests; w.state.wild.beasts!.nests = [{ x: OLIVE.x, y: 3, z: OLIVE.z, tree: [OLIVE.x, OLIVE.z], has: [] }]; no({ 'stone axe': 1 }, /^High in this tree is a nest/); w.state.wild.beasts!.nests = nests
  // Things of his all round, some steps away.
  const ring = Array.from({ length: 24 }, (_, i) => thing(w, 'table', { x: OLIVE.x + Math.sin(i * 0.2618) * 3.4, z: OLIVE.z + Math.cos(i * 0.2618) * 3.4, turn: 0 })); no({ 'stone axe': 1 }, /^You look up along the trunk\. On each side something of yours/); w.state.built = w.state.built.filter(b => !ring.includes(b))
  const [x, z] = beside(GREAT)!; Object.assign(w.state, { x, z }); no({ 'stone axe': 1 }, /^This tree is much wider than you are long\. The axe takes thin chips/)
})

test('something that he builds at the tree between two goes keeps it up, and it falls to a free side', t => {
  const w = world(t, OLIVE); heap(w, { 'stone axe': 1 }); tries(w, { action: 'fell', on: 'the tree' }); settle(t, w); well(w); w.state.news = []
  // One side is free: behind the tree on his left.
  const off = Math.atan2(OLIVE.x - w.state.x, OLIVE.z - w.state.z); thing(w, 'table', { x: OLIVE.x + Math.sin(off) * 3, z: OLIVE.z + Math.cos(off) * 3, turn: 0 })
  fells(t, w); const f = w.state.woods![0]!; assert(f.down); assert(Math.abs(Math.sin(f.way - off)) > 0.4, 'not on the table')
  assert(w.state.built.some(b => b.what === 'table'))
})

test('with an axe at a tree he notices one time that the whole tree could come down, and not at a great one', t => {
  const w = world(t, OLIVE), look = () => { let all = ''; well(w); w.state.known = {}; for (let i = 0; i < 9; i++) { w.describe(true); all += w.making.tries.notices?.says ?? ''; for (const k of Object.keys(w.state.known)) w.state.known[k] = w.now() - 4 * HOUR; w.making.tries.told(); for (const k of Object.keys(w.state.known)) w.state.known[k] = w.now() - 4 * HOUR } return all }, line = /The stone axe could go all the way through the trunk of this tree/
  heap(w, { 'stone axe': 1, stone: 1 }); const says = look(); told.push(says); assert.match(says, line)
  w.state.heaps = []; heap(w, { 'sharp stone': 1, stone: 1 }); assert.doesNotMatch(look(), line)
  w.state.heaps = []; heap(w, { 'stone axe': 1, stone: 1 }); w.state.woods = [{ x: 9000, z: 0, cut: 1, at: 0, way: 0, down: 1, up: 0 }]; assert.doesNotMatch(look(), line, 'he knows it now'); delete w.state.woods
  const [x, z] = beside(GREAT)!; Object.assign(w.state, { x, z }); w.state.heaps = []; heap(w, { 'stone axe': 1, stone: 1 }); assert.doesNotMatch(look(), line)
})

test('when he stops in the middle, the cut is as deep as he came', t => {
  const w = world(t, PINE); heap(w, { 'stone axe': 1 }); tries(w, { action: 'cut', things: ['stone axe'], on: 'the tree', idea: 'bring the tree down' })
  const a = w.state.activity; assert(a.kind === 'try' && a.then.tree); const to = a.then.tree.to
  t.mock.timers.tick((a.until - a.start) / 2); w.making.finish(a); const f = w.state.woods?.[0]
  assert(f && f.cut > to * 0.4 && f.cut < to * 0.6, JSON.stringify([f, to]))
})

test('the words for branches still give branches', t => {
  const w = world(t, OLIVE); heap(w, { 'stone axe': 1 })
  for (const o of [{ action: 'chop', things: ['stone axe'], on: 'the tree' }, { action: 'cut', things: ['stone axe'], on: 'the tree', idea: 'branches for the roof' }, { action: 'cut', things: ['tree'], idea: 'cut down some branches of the tree' }]) { assert.match(tries(w, o), /^The chips fly\. A thick branch/, JSON.stringify(o)); assert(!w.state.woods) }
})

test('a young tree grows there over many of his days, and at the end it is the tree of before', t => {
  const w = world(t, OLIVE), s = w.state, on = (days: number) => { t.mock.timers.setTime(w.now() + days * DAY); w.state.body.at = w.now(); w.making.tries.traps() }
  const away = LAND.at; s.woods = [{ x: OLIVE.x, z: OLIVE.z, cut: 1, at: w.now(), way: 0, down: w.now(), up: 0 }]; Object.assign(s, { x: away[0], z: away[1] }); w.making.tries.traps()
  assert.equal(treesNear(OLIVE.x, OLIVE.z, 0.1).length, 0); let before = 0, days = 0, seen = 0
  while (w.state.woods && days < 400) { on(1); days++; const f = w.state.woods?.[0]; if (f) { assert(share(f) >= before && share(f) < 1); before = share(f) } const [now] = treesNear(OLIVE.x, OLIVE.z, 0.1); if (now && f) { seen++; assert(now.size < OLIVE.size); assert(blocked(OLIVE.x, OLIVE.z)) } }
  assert(days > (GROWN - 1) * STEP_DAYS && days < 200, `${days} days`); assert(seen > 10); assert.deepEqual(treesNear(OLIVE.x, OLIVE.z, 0.1), [OLIVE]); assert(!('woods' in w.state)); assert.equal(felledAt(OLIVE), undefined)
  // Where he built something meanwhile it does not grow into it.
  w.state.woods = [{ x: OLIVE.x, z: OLIVE.z, cut: 1, at: w.now(), way: 0, down: w.now(), up: 1 }]; thing(w, 'table', { x: OLIVE.x + 0.6, z: OLIVE.z, turn: 0 }); for (let i = 0; i < 60; i++) on(1); assert.equal(w.state.woods[0]!.up, 1)
})

test('the list stays short, it is saved, an older life loads without it, and a window gets it', t => {
  const dir = newDir(t), w = world(t, OLIVE, dir), old: Felled[] = Array.from({ length: 60 }, (_, i) => ({ x: 9000 + i, z: 0, cut: i === 7 ? 0.5 : 1, at: w.now(), way: 0, ...(i !== 7 && { down: w.now() + i, up: 0 }) }))
  w.state.woods = old; heap(w, { 'stone axe': 1 }); fells(t, w)
  assert.equal(w.state.woods.length, 60); assert(!w.state.woods.some(f => f.x === 9007), 'the cut that he left goes first'); assert(w.state.woods.some(f => f.x === OLIVE.x && f.down))
  assert.equal(outside({ name: 'Bo', state: w.state, ...w.ground } as View).state.woods?.length, 60)
  w.save(); w.stop(); const text = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as Record<string, unknown>; assert.equal(text.version, 6); putFelled()
  upgrade(dir, () => { throw new Error('nothing to bring over') })
  const again = new World(dir); t.after(() => again.stop()); assert.equal(treesNear(OLIVE.x, OLIVE.z, 0.1).length, 0, 'known before the first beat')
})

test('the fall takes some seconds, first slowly and then fast', () => {
  const f: Felled = { x: 0, z: 0, cut: 1, at: 0, way: 0, down: 1000, up: 0 }, k = (s: number) => fallen(f, 1000 + s * 1000)
  assert.equal(k(-1), 0); assert(k(1) < 0.15 && k(2) < 0.5 && k(FALLS) > 0.95); assert(Math.abs(k(20) - 1) < 0.001)
})

test('no digit and no word of ours is in what he reads', () => { assert(told.length > 15); for (const s of told) { assert(!/\d/.test(s.replace(/\b\d+ [a-z]+/g, '')), s); assert(!BANNED.test(s), s) } })
