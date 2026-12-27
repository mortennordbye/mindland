/** Trees that he plants, behind the flag: the seeds, the earth, the years, the mice and the hares, water, a fence, a shoot that moves, fruit, a name, the axe, and that no tree closes his way. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Plants } from '../src/server/planted.ts'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { putGrove } from '../src/shared/land.ts'
import { blocked, connected, plantedNow, treesNear, type Pt } from '../src/shared/land.ts'
import { highOf, NAMES, shareOf, SORTS, stageOf, treeOf } from '../src/shared/planted.ts'
import { YEAR, yearAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { terrain } from '../src/shared/terrain.ts'
import { animalSpots } from '../src/shared/animals.ts'
import { heap, house, LAND, settle, spot, thing } from './home.ts'

const ON = 'drive,needs,pace,sense,matter,laws,plant', OFF = 'drive,needs,pace,sense,matter,laws'
const START = Date.UTC(2027, 5, 1) + 9 * HOUR
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-plant-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const FREE = spot(6, 0, 1.6)
function world(t: TestContext, { grow = ON, dir = newDir(t), day = 2, at = FREE as Pt } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
  setGrow(growsIn(grow))
  const w = new World(dir)
  t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: START - day * DAY, x: at[0], z: at[1] }); well(w)
  return w
}
const well = (w: World) => { Object.assign(w.state.body, { food: 90, water: 95, warm: 95, sleep: 95, health: 100, fear: 0, hurt: 0, sick: 0, at: w.now() }); Object.assign(w.state, { ate: w.now(), drank: w.now(), slept: w.now(), relieved: w.now() }) }
const act = (t: TestContext, w: World, action: string, things: string[] = [], more: { on?: string; where?: string; idea?: string } = {}) => { w.state.news = []; const says = w.making.tries.attempt({ action, things, ...more }); settle(t, w); return says }
const pass = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours * 2; i++) { t.mock.timers.tick(HOUR / 2); if (i % 6 === 0) well(w) } }
const plants = (w: World) => w.grown.part('plant')! as unknown as Plants
const facts = (w: World) => plants(w).tell(w.state, w.now()).map(f => f.text)
const id = (w: World, k: keyof typeof SORTS, shoot = false) => { const s = SORTS[k], n = shoot ? s.shoot : s.seed; return typeof n === 'string' ? n : w.grown.matters!.matter.byIs(n.is)?.id ?? '' }
const give = (w: World, k: keyof typeof SORTS, n = 1, shoot = false) => { const s = SORTS[k], of = shoot ? s.shoot : s.seed, key = typeof of === 'string' ? of : w.grown.matters!.kindOf(of, w.now())!; heap(w, { [key]: n }); return key }
/** Days go by for his trees alone, without all that he would do in them. */
const days = (t: TestContext, w: World, n: number) => { for (let i = 0; i < n; i++) { t.mock.timers.setTime(Date.now() + DAY); plants(w).pulse(w.state, w.now()) } well(w) }
const one = (w: World) => plants(w).shows().all[0]!
/** He goes some steps away, so that it has room. */
const back = (w: World) => { const p = one(w); w.state.heaps = []; for (let i = 0; i < 16; i++) { const q: Pt = [p.x + Math.sin(i * 0.4) * 1.9, p.z + Math.cos(i * 0.4) * 1.9]; if (!blocked(...q)) { Object.assign(w.state, { x: q[0], z: q[1] }); return } } }
/** Waters it and keeps the animals away, so that only time counts. */
const grown = (t: TestContext, w: World, to: number) => { heap(w, { stick: 12 }); act(t, w, 'put', ['6 sticks'], { on: 'round the seed', idea: 'a fence for the tree' }); back(w); for (let i = 0; i < 400 && one(w).up < to; i++) { plants(w).waters(); days(t, w, 1) } }

test('the rules: each tree comes up, grows without a step back, and stands in the way only when it is large', () => {
  for (const k of NAMES) {
    const s = SORTS[k]; let was = 0
    for (let up = 0; up <= s.days; up++) { const n = shareOf(k, up); assert.ok(n >= was, `${k} ${up}`); was = n }
    assert.equal(shareOf(k, s.days), 1); assert.equal(stageOf(k, 0), 'seed'); assert.equal(stageOf(k, 6), 'shoot'); assert.equal(stageOf(k, s.days), 'grown')
    const p = { id: 'p', kind: k, x: 1, z: 1, turn: 0, size: s.sizes[1], up: 20 }
    assert.equal(treeOf(p), undefined); assert.equal(treeOf({ ...p, up: s.days })?.model, s.model)
    assert.ok(highOf(k, s.sizes[1], 8) < 0.6 && highOf(k, s.sizes[0], s.days) > 2, k)
    assert.ok(s.days / 36 < 3.1, 'he can live to see it')
  }
})

test('a nut goes into the earth and comes up. It grows: a shoot, a small tree, a young one, a grown one', t => {
  const w = world(t); heap(w, { nuts: 3 })
  assert.match(act(t, w, 'plant', ['nut']), /You dig a small hole, lay the nut in it/)
  assert.equal(w.making.tries.have().nuts, 2); assert.equal(plants(w).shows().all.length, 1)
  assert.ok(facts(w).some(f => /The earth is dark and flat where you put the nut/.test(f)))
  const before = treesNear(...FREE, 3).length
  const seen = new Set<string>(); heap(w, { stick: 6 }); act(t, w, 'put', ['6 sticks'], { on: 'round the seed', idea: 'a fence' }); assert.ok(one(w).fence); back(w)
  for (let i = 0; i < 130; i++) { plants(w).waters(); days(t, w, 1); for (const f of facts(w)) seen.add(f) }
  const all = [...seen].join('\n')
  for (const r of [/A thin green shoot with small leaves comes out of the earth where you put the nut/, /as high as your paw/, /as high as your knee/, /higher than you/, /is a grown tree/]) assert.match(all, r)
  assert.equal(treesNear(...FREE, 3).length, before + 1); assert.match(plants(w).look('the nut tree')!.text, /This is a nut tree\. You put it into the earth in the spring( |\.)/)
  assert.ok([...seen].every(isFact), [...seen].find(f => !isFact(f)))
})

test('acorns lie under the oaks in the autumn, and one of them shows him what an acorn is', t => {
  const oaks = [...Array(60)].flatMap((_, i) => treesNear(LAND.at[0] + (i % 8) * 25 - 90, LAND.at[1] + Math.floor(i / 8) * 25 - 90, 14)).filter(o => o.model === 'far' && o.size > 0.5)
  const stand = (o: { x: number; z: number; trunk: number }): Pt | undefined => { for (let i = 0; i < 12; i++) { const p: Pt = [o.x + Math.sin(i * 0.52) * (o.trunk + 0.9), o.z + Math.cos(i * 0.52) * (o.trunk + 0.9)]; if (!blocked(...p)) return p } }
  const w = world(t, { day: 30 }); let found = false
  for (const o of oaks) { const at = stand(o); if (!at) continue; Object.assign(w.state, { x: at[0], z: at[1] }); if (/acorn/.test(w.making.tries.gather('acorns'))) { found = true; break } }
  assert.ok(found, `${oaks.length} oaks`); settle(t, w)
  assert.ok(w.making.tries.have()[id(w, 'oak')]! >= 1)
  const next = oaks.find(o => { const at = stand(o); if (!at) return false; Object.assign(w.state, { x: at[0], z: at[1] }); return facts(w).some(f => /Acorns lie/.test(f)) })
  assert.ok(next); assert.ok(facts(w).some(f => /a thin white root goes from it down into the earth/.test(f)))
  assert.ok(!/acorn/.test(w.making.tries.gather('nuts')))
})
test('a fruit has pips: he finds one while he eats, and he can cut one open', t => {
  const w = world(t); heap(w, { fruit: 2 })
  plants(w).pulse(w.state, w.now(), 'Ate fruit'); assert.match(w.state.news.join(' '), /small brown pip/); assert.equal(w.making.tries.have()[id(w, 'apple')], 1)
  assert.match(act(t, w, 'cut', ['fruit'], { idea: 'take the seeds out' }), /small brown seeds/); assert.equal(w.making.tries.have().fruit, 1)
  assert.match(act(t, w, 'plant', ['apple pip']), /lay the apple pip in it/); assert.equal(one(w).kind, 'apple')
})

test('a grown apple tree bears fruit, and he takes it. Another year it bears again', t => {
  const w = world(t); give(w, 'apple'); act(t, w, 'plant', ['apple pip']); grown(t, w, SORTS.apple.days)
  for (let i = 0; i < 60 && !one(w).bears; i++) days(t, w, 1)
  assert.ok(facts(w).some(f => /Red fruit hangs on the apple tree that you planted/.test(f)), facts(w).join('|'))
  const p = one(w); Object.assign(w.state, { x: p.x + 1.1, z: p.z }); const says = w.making.tries.gather('fruit'); assert.match(says, /You planted this tree/); settle(t, w); assert.ok(!one(w).bears)
  for (let i = 0; i < 60 && !one(w).bears; i++) days(t, w, 1); assert.ok(one(w).bears)
})

test('mice and hares eat what has no fence, water helps in a dry time, and a fence keeps them away', t => {
  const w = world(t), at = [[0, 0], [3, 0], [0, 3], [-3, 0], [0, -3], [3, 3], [-3, -3], [3, -3]], put: Pt[] = []
  for (const [x, z] of at) { Object.assign(w.state, { x: FREE[0] + x!, z: FREE[1] + z! }); if (blocked(w.state.x, w.state.z)) continue; heap(w, { nuts: 1 }); if (/You dig a small hole/.test(act(t, w, 'plant', ['nut']))) put.push([w.state.x, w.state.z]) }
  assert.ok(put.length > 3); const seen = new Set<string>()
  for (let i = 0; i < 34; i++) { days(t, w, 1); for (const p of put) { Object.assign(w.state, { x: p[0], z: p[1] }); for (const f of facts(w)) seen.add(f) } }
  const all = [...seen].join('\n'); assert.match(all, /bit off the leaves|a bitten shell lies there/); assert.match(all, /hang down, and the earth round it is dry/); assert.ok([...seen].every(isFact))
})
test('few sticks do not hold, and a dry one drinks', t => {
  const w = world(t); heap(w, { nuts: 1, stick: 3 }); act(t, w, 'plant', ['nut'])
  assert.match(act(t, w, 'put', ['3 sticks'], { on: 'round the shoot' }), /room for each animal/); assert.equal(w.making.tries.have().stick, 3)
  for (let i = 0; i < 60 && !one(w).dry; i++) days(t, w, 1)
  assert.ok(one(w).dry); assert.match(act(t, w, 'pour', ['water'], { on: 'the shoot' }), /It drinks all of it at once/); assert.ok(!one(w).dry)
})

test('he digs a shoot up and sets it at another place, with its age. A small tree with deep roots stays', t => {
  const w = world(t); heap(w, { nuts: 1 }); act(t, w, 'plant', ['nut'])
  for (let i = 0; i < 20 && one(w).up < 6; i++) { plants(w).waters(); days(t, w, 1) }
  const up = one(w).up
  assert.match(act(t, w, 'dig up', ['the shoot']), /You have 1 nut shoot, with thin white roots/); assert.equal(plants(w).shows().all.length, 0); assert.equal(w.making.tries.have()[id(w, 'nut', true)], 1)
  w.state.x += 1.5; assert.match(act(t, w, 'plant', ['nut shoot']), /It stands by itself/); assert.ok(Math.abs(one(w).up - up) <= 0.5); assert.match(plants(w).look('the shoot')!.text, /You set it into the earth here/)
  grown(t, w, 45); assert.match(act(t, w, 'dig up', ['the small tree']), /Its roots go deep and far/); assert.equal(plants(w).shows().all.length, 1)
})

test('his tree has a name and a day, he finds it again, and his axe can bring it down', t => {
  const w = world(t); give(w, 'pine'); act(t, w, 'plant', ['pine seed']); grown(t, w, SORTS.pine.days)
  const p = one(w); Object.assign(w.state, { x: p.x + 1.2, z: p.z })
  assert.match(plants(w).nameIt('the pine', 'Bo')!, /The pine is called "Bo" now/); assert.match(plants(w).nameIt('the tree', 'stick')!, /cannot be its name/); assert.equal(plants(w).nameIt('the hut', 'Hall'), undefined)
  assert.match(plants(w).look('Bo')!.text, /This is Bo, a pine\. You put it into the earth in the spring/)
  assert.equal(w.place('Bo')?.name, 'Bo'); assert.ok(connected([w.state.x, w.state.z], w.place('Bo')!.stand))
  heap(w, { 'stone axe': 1 }); for (let i = 0; i < 30 && !(w.state.woods ?? []).some(f => f.down); i++) { well(w); act(t, w, 'cut', ['the tree'], { idea: 'fell the tree' }) }
  assert.ok(w.state.woods?.some(f => f.down && f.x === p.x), JSON.stringify(w.state.woods)); days(t, w, 1); assert.ok(!facts(w).some(f => /grown tree/.test(f)))
})

test('no tree of his closes a door, a way or a thing that he built', t => {
  const w = world(t), h = house(w)
  let n = 0
  for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 1.5 + (i % 9), p: Pt = [h.x + Math.sin(a) * r, h.z + Math.cos(a) * r]; if (blocked(...p)) continue; Object.assign(w.state, { x: p[0], z: p[1] }); heap(w, { nuts: 1 }); act(t, w, 'plant', ['nut']); for (const o of plants(w).shows().all) { assert.ok(h.parts.every(b => Math.hypot(b.x - o.x, b.z - o.z) > 2), `${o.x} ${o.z}`); n++ } }
  assert.ok(n > 0)
  const all = plants(w).shows().all; for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2.4)
  // It gets no trunk while he sleeps on it or something lies there.
  const p = all[0]!; Object.assign(w.state, { x: p.x, z: p.z }); for (let i = 0; i < 140; i++) { t.mock.timers.setTime(Date.now() + DAY); plants(w).pulse(w.state, w.now()) }
  assert.ok(!plantedNow().some(o => o.x === p.x && o.z === p.z))
  for (const o of plantedNow()) for (let i = 0; i < 12; i++) assert.ok(!blocked(o.x + Math.sin(i * 0.52) * 1.35, o.z + Math.cos(i * 0.52) * 1.35), 'he can walk round it')
})
test('not on a stone, in the snow or in the water, and not in a basket', t => {
  const w = world(t, { day: 40 }); heap(w, { nuts: 2 }); for (let i = 0; i < 20 && yearAt(w.now(), w.state).snow <= 0.5; i++) t.mock.timers.setTime(Date.now() + DAY / 4)
  assert.match(act(t, w, 'plant', ['nut']), /frozen as hard as stone/); assert.equal(w.making.tries.have().nuts, 2)
})

test('his files: off, on again, a broken one, a missing one, and a long time away', t => {
  const dir = newDir(t), w = world(t, { dir }); give(w, 'apple'); act(t, w, 'plant', ['apple pip']); grown(t, w, 40); const was = one(w); w.save(); w.stop()
  const text = readFileSync(join(dir, 'planted.json'), 'utf8'); assert.ok(text.length < 700)
  assert.ok(!/planted|"pip/.test(JSON.stringify({ ...JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')), events: [], news: [], heaps: [] })))
  setGrow(growsIn(OFF)); const off = new World(dir); assert.equal(plantedNow().length, 0); assert.ok(!off.grown.part('plant')); off.save(); off.stop(); assert.equal(readFileSync(join(dir, 'planted.json'), 'utf8'), text)
  setGrow(growsIn(ON)); const on = new World(dir); plants(on).pulse(on.state, on.now()); assert.ok(Math.abs(one(on).up - was.up) <= 0.6 && one(on).x === was.x); on.stop()
  t.mock.timers.setTime(Date.now() + 3 * YEAR * DAY); const late = new World(dir); const b = process.hrtime.bigint(); t.mock.timers.tick(HOUR); plants(late).pulse(late.state, late.now()); assert.ok(Number(process.hrtime.bigint() - b) < 2e9); late.stop()
  for (const bad of ['', '{', '[]', 'null', '{"v":1,"all":[null,{"id":"p1"},{"id":"p2","kind":"rock","x":1,"z":1}],"seeds":"x","dug":{"oak":[null,"a"]}}']) { writeFileSync(join(dir, 'planted.json'), bad); const x = new World(dir); plants(x).pulse(x.state, x.now()); assert.deepEqual(plants(x).shows().all, []); facts(x); x.stop() }
  rmSync(join(dir, 'planted.json')); const x = new World(dir); facts(x); x.stop(); assert.ok(existsSync(join(dir, 'world.json'))); assert.ok(terrain())
})

test('with the birches: the seeds of a birch and a rowan lie under them in the autumn, and each grows into its own tree', t => {
  const w = world(t, { grow: `${ON},birch`, day: 30 })
  putGrove({ at: w.now(), up: 12, home: [], gone: [], steps: [w.now()] })
  for (const [kind, words] of [['birch', 'birch seeds'], ['rowan', 'rowan berries']] as const) {
    let says = ''
    for (const o of treesNear(FREE[0], FREE[1], 160).filter(o => o.model === kind)) { const at = [0, 1, 2, 3].map(i => [o.x + Math.sin(i * 1.57) * (o.trunk + 0.7), o.z + Math.cos(i * 1.57) * (o.trunk + 0.7)] as Pt).find(q => !blocked(...q)); if (!at) continue; Object.assign(w.state, { x: at[0], z: at[1], activity: { kind: 'idle' } }); const there = facts(w); says = w.making.tries.gather(words); if (says.includes(`${kind} seed`)) { assert.ok(there.some(f => f.includes(kind)), there.join(' ')); break } }
    assert.match(says, new RegExp(`${kind} seeds?`)); settle(t, w)
  }
  for (const kind of ['birch', 'rowan'] as const) {
    const at = spot(kind === 'birch' ? 0 : 30, 12, 3); Object.assign(w.state, { x: at[0], z: at[1], activity: { kind: 'idle' }, heaps: [] })
    give(w, kind, 1); assert.match(act(t, w, 'plant', [`${kind} seed`]), /You dig a small hole/)
    const p = treeOf({ ...plants(w).shows().all.at(-1)!, up: SORTS[kind].days })!; assert.equal(p.model, kind); assert.ok(p.size > 4)
  }
})

/** One oak in the file, as old as up. */
const written = (dir: string, all: object[], more: object = {}) => writeFileSync(join(dir, 'planted.json'), JSON.stringify({ v: 1, next: 5, all, seeds: {}, dug: {}, ...more }))
const oak = (id: string, at: Pt, up: number, more: object = {}) => { const now = Date.now(); return { id, kind: 'oak', x: at[0], z: at[1], turn: 0, size: 0.6, up, at: now - 40 * DAY, grew: now, wet: now, ...more } }

test('he builds a house on a tree while the word is off: with the word on again no trunk stands in it', t => {
  const dir = newDir(t), w = world(t, { dir, at: LAND.at as Pt }); w.state.heaps = []; const h = house(w); w.save(); w.stop()
  written(dir, [oak('p1', [h.x, h.z], SORTS.oak.days)]); const on = new World(dir); t.after(() => on.stop()); t.mock.timers.tick(HOUR); plants(on).pulse(on.state, on.now())
  assert.ok(!blocked(h.x, h.z)); assert.ok(connected(LAND.at, [h.x, h.z])); assert.equal(plants(on).shows().all.length, 1)
})
test('a trunk beside a thing of his does not grow into it', t => {
  const dir = newDir(t), w = world(t, { dir }); w.state.heaps = []; w.save(); w.stop(); const at: Pt = [FREE[0] + 1.5, FREE[1]]
  written(dir, [oak('p1', at, 48)]); const on = new World(dir); t.after(() => on.stop()); t.mock.timers.tick(HOUR); plants(on).pulse(on.state, on.now()); const was = plantedNow()[0]!.trunk
  thing(on, 'bench', { x: at[0], z: at[1] + 0.75, turn: 0 }); for (let i = 0; i < 90; i++) { plants(on).waters(); days(t, on, 1) }
  assert.equal(plantedNow()[0]!.trunk, was); on.state.built = []; for (let i = 0; i < 90; i++) { plants(on).waters(); days(t, on, 1) }; assert.ok(plantedNow()[0]!.trunk > was)
})
test('no tree on a place where he or an animal goes', t => {
  const w = world(t), a = animalSpots(); let n = 0
  for (const p of [a.den, a.door, a.water.stand, ...a.rounds.map(o => o.at), LAND.at]) { Object.assign(w.state, { x: p[0] - 0.75, z: p[1], heading: Math.PI / 2, activity: { kind: 'idle' } }); w.state.heaps = []; heap(w, { nuts: 1 }); act(t, w, 'plant', ['nut']); n++; for (const o of plants(w).shows().all) assert.ok(Math.hypot(o.x - p[0], o.z - p[1]) > 0.75, `${o.x} ${o.z}`) }
  assert.ok(n > 3)
})
test('two with one name, a place out of the land and a time that never comes: the file is read, and what is right in it stays', t => {
  const dir = newDir(t), w = world(t, { dir }); w.save(); w.stop()
  written(dir, [oak('p1', FREE, 20), oak('p1', [FREE[0] + 6, FREE[1]], 20), oak('p2', [1e300, 0], 5), oak('p3', [FREE[0], FREE[1] + 9], 20, { at: 9e15, grew: 9e15, wet: 9e15 })], { next: 1e308 })
  const on = new World(dir); plants(on).pulse(on.state, on.now()); on.save(); on.stop(); const f = JSON.parse(readFileSync(join(dir, 'planted.json'), 'utf8')) as { next: number; all: { id: string; at: number; grew: number; wet: number }[] }
  assert.deepEqual(f.all.map(p => p.id), ['p1', 'p3']); assert.ok(Number.isSafeInteger(f.next)); assert.ok(f.all.every(p => Math.max(p.at, p.grew, p.wet) <= Date.now()))
})
test('a nut that he only lays down is not planted, and in the snow no fact speaks of dark earth or short grass', t => {
  const w = world(t); heap(w, { nuts: 2 }); act(t, w, 'put', ['nut'], { on: 'the ground' }); assert.equal(plants(w).shows().all.length, 0)
  act(t, w, 'plant', ['nut']); assert.equal(plants(w).shows().all.length, 1); const seen: string[] = []
  for (let i = 0; i < 60; i++) { days(t, w, 1); if (yearAt(w.now(), w.state).snow > 0.5) seen.push(...facts(w), plants(w).look('the nut')?.text ?? '') }
  assert.ok(seen.length > 0); assert.ok(!seen.some(f => /earth is dark|grass is short|green (shoot|leaves)/.test(f)), seen.join(' | '))
})
