/** He cuts down a whole tree, in the real world: the cut stays, the tree falls where nothing of his is, and it is gone for everything that asks about trees. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { heap, LAND, settle, thing, TREES } from './home.ts'
import { outside } from '../src/server/window.ts'
import { upgrade, VERSION } from '../src/server/upgrade.ts'
import { World } from '../src/server/world.ts'
import { animalSpots, BIRDS, birdAt, treeUnder } from '../src/shared/animals.ts'
import type { Beast } from '../src/shared/beasts.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { broad, FALLS, fallen, GROWN, share, STEP_DAYS, tall, type Felled } from '../src/shared/felled.ts'
import { BANNED } from '../src/shared/grow.ts'
import { asMade, blocked, connected, felledAt, findPath, land, putFelled, treesNear, type Tree } from '../src/shared/land.ts'
import { distanceTo, exposure, treeNear, walkable } from '../src/shared/made.ts'
import { amountAt, sourcesNear } from '../src/shared/nature.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { View } from '../src/shared/state.ts'
import { squaresNear } from '../src/shared/stories.ts'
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
const treeNow = (w: World) => { const { x, z } = w.state; return TREES.filter(o => Math.hypot(o.x - x, o.z - z) < o.trunk + 2).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] }
/** He goes on until the tree is down. Gives the hours of work, and all that he read. */
function fells(t: TestContext, w: World): { hours: number; read: string[] } {
  const read = [tries(w, { action: 'fell', things: ['stone axe'], on: 'the tree' })], from = w.now()
  let hours = 0
  for (let i = 0; i < 12; i++) {
    const a = w.state.activity as { start: number; until: number }; hours += (a.until - a.start) / HOUR
    settle(t, w); read.push(...w.state.news); w.state.news = []
    if (w.state.woods?.some(f => f.down && f.x === treeNow(w)?.x)) break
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
  const nests = w.state.wild.beasts!.nests; w.state.wild.beasts!.nests = [{ x: OLIVE.x, y: 3, z: OLIVE.z, tree: [OLIVE.x, OLIVE.z], has: [] }]; no({ 'stone axe': 1 }, /^High in this tree is a nest\. You lower the axe\.$/); w.state.wild.beasts!.nests = nests
  // Things of his all round, some steps away.
  const ring = Array.from({ length: 24 }, (_, i) => thing(w, 'table', { x: OLIVE.x + Math.sin(i * 0.2618) * 3.4, z: OLIVE.z + Math.cos(i * 0.2618) * 3.4, turn: 0 })); no({ 'stone axe': 1 }, /^You look up along the trunk\. On each side something of yours/); w.state.built = w.state.built.filter(b => !ring.includes(b))
  const [x, z] = beside(GREAT)!; Object.assign(w.state, { x, z }); no({ 'stone axe': 1 }, /^This tree is much wider than you are long\. The axe takes thin chips/)
})

/** His sentences: what he does, with what, on what, where, and what for. */
type Says = [action: string, things: string[], on?: string, idea?: string, where?: string]
const FELLS: Says[] = [
  ['cut', ['stone axe'], 'the tree', 'cut it down'], ['chop', ['stone axe'], 'tree', 'chop it down for poles'],
  ['fell', [], 'the tree'], ['fell', ['stone axe'], 'the tree'], ['fell', ['the tree']], ['fell', ['stone axe'], 'the tree', 'logs for my house'], ['cut', ['stone axe'], 'the tree', 'cut down the whole tree'], ['cut', ['the tree'], undefined, 'cut it down'],
  ['chop', ['stone axe'], 'the trunk'], ['chop', ['stone axe'], 'the trunk', 'logs for my house'], ['chop', ['the whole tree']], ['chop down', ['the tree']], ['cut down', [], 'the tree'], ['cut', ['stone axe'], 'the tree', 'bring the tree down'], ['hack', ['axe'], 'the trunk of the tree', 'until the tree falls'],
  ['hew', ['1 stone axe'], 'trunk'], ['cut', ['stone axe'], 'the tree', 'cut through the trunk'], ['cut', ['stone axe'], 'the tree', 'I want the tree to fall, for poles and bark'], ['saw', ['stone axe'], 'the trunk of the tree'], ['cut', ['stone axe'], 'the small tree', 'take this tree down'], ['chop', ['stone axe', 'tree'], undefined, 'chop down a tree for wood'],
  ['cut', ['stone axe'], 'the base of the trunk', 'the tree comes down'], ['fell', ['stone axe'], 'the tree', 'boards and firewood'], ['cut', ['stone axe'], 'the whole tree'],
]
const OTHER: Says[] = [
  ['cut', ['stone axe'], 'a branch of the tree', 'cut it down'], ['cut', ['stone axe'], 'the low branch of this tree', 'to cut it down for a pole'], ['cut', ['stone axe'], 'the vine on the tree', 'cut it down'], ['cut', ['stone axe'], 'the bark of the tree', 'cut it down in long pieces'],
  ['make', ['grass'], undefined, 'a soft place at the trunk of the tree'], ['split', ['log'], undefined, 'split the tree trunk into boards'], ['split', ['log'], 'the trunk', 'boards'], ['get', ['ball'], undefined, 'get it down from the tree'], ['make', ['fern'], undefined, 'a bed beside the trunk'], ['use', ['grass'], 'the trunk', 'sit down against the tree'],
  ['make', ['grass'], undefined, 'a bed', 'beside the tree'], ['hit', ['stone'], 'the trunk', 'make a drum sound'], ['cut', ['stone axe'], 'the trunk', 'carve my mark'], ['make', ['boards', 'vine'], undefined, 'a ladder against the trunk of the tree'], ['cut', ['log'], 'the trunk of the tree', 'boards'], ['chop', ['2 logs'], undefined, 'firewood', 'under the tree'],
  ['cut', ['stone axe'], 'the tree', 'branches'], ['cut', ['stone axe'], 'the trunk', 'bark'], ['cut', ['stone axe'], 'the tree', 'cut down some branches of the tree'], ['cut', ['stone axe'], undefined, "the tree's branches"], ['cut', ['stone axe'], 'the tree', 'a branch from the whole tree'], ['cut', ['stone axe', 'pole'], 'the trunk', 'a point'],
  ['hit', ['stone axe'], 'the tree', 'the birds fly up'], ['try', ['stone axe'], 'the trunk', 'how hard it is'], ['tie', ['rope'], 'the trunk of the tree', 'a line to hang things on'], ['lean', ['10 sticks'], 'the trunk', 'a shelter'], ['cut', ['reeds'], undefined, 'cut down the reeds by the tree'], ['cut', ['stone axe'], undefined, 'cut down the grass at the tree'],
  ['cut', ['stone axe'], 'the tree', 'steps in the trunk to climb up'], ['cut', ['stone axe'], 'the trunk', 'a hole for my things'], ['take', ['bark'], 'the trunk'], ['dig', ['digging stick'], 'the trunk', 'roots'], ['swing', ['stone axe'], undefined, 'a dance round the trunk'], ['break', ['stick'], 'the trunk', 'two halves'], ['cut', ['stone axe'], 'the tree', 'resin'], ['hang', ['rope'], 'the tree', 'let it come down'],
  ['cut', ['stone axe'], 'the tree', 'a name in the trunk'], ['cut', ['stone axe'], 'the fallen tree', 'a log'], ['knock', ['stone'], 'the tree', 'nuts'], ['cut', ['vines'], 'the tree', 'take them down'], ['make', ['stone axe'], 'the trunk', 'my mark'],
]
const go = (w: World, [action, things, on, idea, where]: Says) => { w.state.heaps = []; w.state.built = []; w.state.trees = {}; heap(w, { 'stone axe': 1, pole: 6, vine: 3, log: 2, board: 4, grass: 8, fern: 8, reed: 8, stone: 4, stick: 12, rope: 1, 'digging stick': 1 }); const says = tries(w, { action, things, ...(on && { on }), ...(idea && { idea }), ...(where && { where }) }), a = w.state.activity; return { says, fells: a.kind === 'try' && !!a.then.tree } }

test('only a cutting word that means the whole tree fells it, and with a cut that is open nothing else goes on with it', t => {
  const w = world(t, OLIVE), open: Felled[] = [{ x: OLIVE.x, z: OLIVE.z, cut: 0.3, at: w.now(), way: 0, side: 0 }]
  assert(FELLS.length + OTHER.length >= 40)
  const wrong = [undefined, open].flatMap(woods => [...FELLS.map(o => [o, true] as const), ...OTHER.map(o => [o, false] as const)].filter(([o, is]) => { if (woods) w.state.woods = woods; else delete w.state.woods; const r = go(w, o); return r.fells !== is || (!is && /your paw hurts|sits in the wood/.test(r.says)) }).map(([o, is]) => `${woods ? 'open cut' : 'whole tree'}, ${is ? 'should fell' : 'should not'}: ${JSON.stringify(o)}`))
  assert.deepEqual(wrong, [])
  // With an open cut the plain words are enough.
  for (const o of [['cut', ['stone axe'], 'the tree'], ['chop', ['stone axe'], 'the tree', 'deeper']] as Says[]) { w.state.woods = open; assert(go(w, o).fells, JSON.stringify(o)) }
  // The same without any edge: what is not felling never hurts his paw.
  delete w.state.woods; for (const [action, things, on, idea] of OTHER.filter(o => !o[1].includes('stone axe') && /^(make|use|get|split|tie|lean)$/.test(o[0]))) { w.state.heaps = []; heap(w, { grass: 8, fern: 8, log: 2 }); assert.doesNotMatch(tries(w, { action, things, ...(on && { on }), ...(idea && { idea }) }), /pale mark/) }
  // "Go on" with something else.
  w.state.woods = open; w.state.built = []; w.state.heaps = []; heap(w, { 'stone axe': 1 })
  for (const [name, is] of [['', true], ['the tree', true], ['cutting down the tree', true], ['the trunk', true], ['the cut', true], ['the tree house', false], ['the cut stone', false], ['the log', false]] as const) { well(w); w.making.tries.goOn(name, 2); const a = w.state.activity; assert.equal(a.kind === 'try' && !!a.then.tree, is, name) }
})

test('something that he builds at the tree between two goes keeps it up, and it falls to a free side', t => {
  const w = world(t, OLIVE); heap(w, { 'stone axe': 1 }); tries(w, { action: 'fell', on: 'the tree' }); settle(t, w); well(w); w.state.news = []
  // One side is free: behind the tree on his left.
  const off = Math.atan2(OLIVE.x - w.state.x, OLIVE.z - w.state.z); thing(w, 'table', { x: OLIVE.x + Math.sin(off + 0.8) * 4, z: OLIVE.z + Math.cos(off + 0.8) * 4, turn: 0 })
  fells(t, w); const f = w.state.woods![0]!; assert(f.down); assert(Math.sin(f.way - off) < -0.1, 'not on the table')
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

test('no stump goes from a long list, so no whole tree stands there at once, also inside his home', t => {
  const w = world(t, OLIVE), many = (n: number, up = 0): Felled[] => Array.from({ length: n }, (_, i) => ({ x: 9000 + i, z: 0, cut: 1, at: w.now() + i, way: 0, down: w.now() - 1e6 + i, up }))
  const first = TREES.find(o => o.model === 'olive' && o !== OLIVE)!; w.state.woods = [{ ...many(1)[0]!, x: first.x, z: first.z }, ...many(59)]; heap(w, { 'stone axe': 1 }); fells(t, w)
  assert.equal(w.state.woods.length, 61); assert.equal(treesNear(first.x, first.z, 0.1).length, 0)
  // A tree that is nearly as before may go, but not where a thing of his stands.
  const o = many(60, GROWN - 1); w.state.woods = o; putFelled(o); w.state.built = []; thing(w, 'table', { x: 9000, z: 0.5, turn: 0 }); w.state.heaps = []; heap(w, { 'stone axe': 1 }); fells(t, w)
  assert.equal(w.state.woods.length, 60); assert(w.state.woods.some(f => f.x === 9000)); assert(!w.state.woods.some(f => f.x === 9002), 'the first one with nothing beside it')
  // The longest list: he does not begin another one.
  w.state.woods = many(240); putFelled(w.state.woods); w.state.heaps = []; heap(w, { 'stone axe': 1 }); assert.match(tries(w, { action: 'fell', on: 'the tree' }), /^Stumps stand in many places/); assert.equal(w.state.activity.kind === 'try' && !!w.state.activity.then.tree, false); settle(t, w); assert.equal(w.state.woods.length, 240)
})

test('no part of the crown comes down on his house, and he stands free', t => {
  const w = world(t, OLIVE); let down = 0, up = 0
  for (const o of TREES.filter(o => o.model !== 'great' && !(o.model === 'far' && o.size > 0.75) && beside(o)).slice(0, 40)) for (const far of [0.6, 3]) {
    const [x, z] = beside(o)!, a = Math.atan2(o.x - x, o.z - z), H = tall(o), c = [o.x + Math.sin(a) * (H * 0.6 + far), o.z + Math.cos(a) * (H * 0.6 + far)] as const
    w.state.woods = []; w.state.used = {}; putFelled(); w.state.built = []; w.state.heaps = []; w.state.carry = {}; Object.assign(w.state, { x, z }); heap(w, { 'stone axe': 1 })
    const f = thing(w, 'floor', { x: c[0], z: c[1], turn: a }, { site: 's1' }); if (distanceTo(f, o.x, o.z) < 2.2) continue
    w.state.activity = { kind: 'idle' }; w.making.tries.attempt({ action: 'fell', things: [], on: 'the tree' }); for (let i = 0; i < 9 && !w.state.woods?.at(0)?.down; i++) { settle(t, w); well(w); if (!w.state.woods?.at(0)?.down) w.making.tries.goOn('', 2) }
    const g = w.state.woods?.[0]; if (!g?.down) { up++; continue } down++
    for (let r = 0.2; r <= H; r += 0.3) for (let k = -1; k <= 1; k += 0.1) { const b = broad(o, r) * k; assert(distanceTo(f, o.x + Math.sin(g.way) * r + Math.cos(g.way) * b, o.z + Math.cos(g.way) * r - Math.sin(g.way) * b) > 0, `${o.model} ${o.size}, ${r} ${b}`) }
  }
  assert(down > 15, `${down} down, ${up} stay`)
})

test('he reads the name of the edge that he has, and only what is true of the tree', t => {
  const w = world(t, OLIVE), says = (has: Record<string, number>, things: string[] = []) => { w.state.heaps = []; w.state.carry = {}; heap(w, has); const o = tries(w, { action: 'fell', things, on: 'the tree' }); return o }
  assert.match(says({ 'old knife': 1 }), /Then the old knife sits in the wood/); assert.match(says({ 'sharp stone': 1 }), /Then the sharp stone sits in the wood/); assert.match(says({ 'sharp stone': 1, 'old knife': 1 }, ['sharp stone']), /Then the sharp stone sits/)
  // The dens of the squirrel and the fox, and a tree with old signs: the same axe still takes its branches.
  const lives = (kind: 'squirrel' | 'fox', d: number) => { w.state.wild.beasts!.all = { [kind]: { den: [OLIVE.x + OLIVE.trunk + d, OLIVE.z] } as Beast } }
  lives('squirrel', 0.35); assert.match(says({ 'stone axe': 1 }), /^Small claws .+ A squirrel lives in it\. You lower the axe\.$/); assert(!w.state.woods)
  lives('fox', 0.7); assert.match(says({ 'stone axe': 1 }), /smells strongly of fox\. You lower the axe\.$/); lives('fox', 30); assert.match(says({ 'stone axe': 1 }), /^You hit the trunk/); w.state.wild.beasts!.all = {}; well(w); delete w.state.woods
  const q = squaresNear(...LAND.at, 900).find(q => q.story?.kind === 'marks')!, [mx, mz] = (q.story as { trail: [number, number][] }).trail[0]!, marked = treesNear(mx, mz, 0.2)[0]!, [x, z] = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [marked.x + Math.sin(i * 0.785) * (marked.trunk + 0.4), marked.z + Math.cos(i * 0.785) * (marked.trunk + 0.4)] as const).find(p => !blocked(...p))!
  Object.assign(w.state, { x, z }); assert.equal(says({ 'stone axe': 1 }), 'Somebody cut signs into the bark of this tree, long ago. You lower the axe.')
})

test('the wood lies on free ground, not on his tail, and he reaches it', t => {
  const w = world(t, OLIVE)
  for (const o of TREES.filter(o => (o.model === 'olive' || o.model === 'pine') && beside(o)).slice(0, 25)) {
    const [x, z] = beside(o)!; w.state.woods = []; w.state.used = {}; putFelled(); w.state.heaps = []; w.state.carry = {}; Object.assign(w.state, { x, z }); heap(w, { 'stone axe': 1 }); well(w)
    if (w.making.tries.attempt({ action: 'fell', things: [], on: 'the tree' }).startsWith('You hit')) { for (let i = 0; i < 9 && !w.state.woods?.at(0)?.down; i++) { settle(t, w); well(w); if (!w.state.woods?.at(0)?.down) w.making.tries.goOn('', 2) } } else continue
    const h = w.state.heaps.filter(h => h.has.log); assert.equal(h.length, 1); const d = Math.hypot(h[0]!.x - w.state.x, h[0]!.z - w.state.z); assert(d > 1.25 && d < 2.4, `${d}`); assert(!blocked(h[0]!.x, h[0]!.z)); assert(w.making.tries.have().log! >= 2)
  }
})

test('each page that opens the land for itself also takes the felled trees', () => {
  for (const f of ['admin', 'hand']) for (const line of readFileSync(new URL(`../src/web/${f}.ts`, import.meta.url), 'utf8').split('\n').filter(l => l.includes('openLand(') )) assert.match(line, /openLand\(([\w.]+)\.land\); putFelled\(\1\.woods\)/)
})

test('the list stays short, it is saved, an older life loads without it, and a window gets it', t => {
  const dir = newDir(t), w = world(t, OLIVE, dir), old: Felled[] = Array.from({ length: 60 }, (_, i) => ({ x: 9000 + i, z: 0, cut: i === 7 ? 0.5 : 1, at: w.now(), way: 0, ...(i !== 7 && { down: w.now() + i, up: 0 }) }))
  w.state.woods = old; heap(w, { 'stone axe': 1 }); fells(t, w)
  assert.equal(w.state.woods.length, 60); assert(!w.state.woods.some(f => f.x === 9007), 'the cut that he left goes first'); assert(w.state.woods.some(f => f.x === OLIVE.x && f.down))
  assert.equal(outside({ name: 'Bo', state: w.state, ...w.ground } as View).state.woods?.length, 60)
  w.save(); w.stop(); const text = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as Record<string, unknown>; assert.equal(text.version, VERSION); putFelled()
  upgrade(dir, () => { throw new Error('nothing to bring over') })
  const again = new World(dir); t.after(() => again.stop()); assert.equal(treesNear(OLIVE.x, OLIVE.z, 0.1).length, 0, 'known before the first beat')
})

test('the fall takes some seconds, first slowly and then fast', () => {
  const f: Felled = { x: 0, z: 0, cut: 1, at: 0, way: 0, down: 1000, up: 0 }, k = (s: number) => fallen(f, 1000 + s * 1000)
  assert.equal(k(-1), 0); assert(k(1) < 0.15 && k(2) < 0.5 && k(FALLS) > 0.95); assert(Math.abs(k(20) - 1) < 0.001)
})

test('no digit and no word of ours is in what he reads', () => { assert(told.length > 15); for (const s of told) { assert(!/\d/.test(s.replace(/\b\d+ [a-z]+/g, '')), s); assert(!BANNED.test(s), s) } })
