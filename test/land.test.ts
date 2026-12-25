import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { around, told } from '../src/server/around.ts'
import { die } from '../src/server/death.ts'
import { landOf } from '../src/server/newland.ts'
import { Sense } from '../src/server/wander.ts'
import { heal } from '../src/server/revisions.ts'
import { outside } from '../src/server/window.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { blocked, canReach, CAVE, caveToWorld, cellPt, findPath, ground, inCave, land, nearestFree, STAGE, Walk, WATER, waterNear, type Pt } from '../src/shared/land.ts'
import { landmark, landmarksNear, WET } from '../src/shared/landmarks.ts'
import { homesOf, placesOf, walkable } from '../src/shared/made.ts'
import { amountAt, FOODS, KINDS, sourceOf, take, type Taken } from '../src/shared/nature.ts'
import { allSeen, knownPlaces, knownSource, placeCalled, placesFrom } from '../src/shared/seen.ts'
import { pathLength, type State } from '../src/shared/state.ts'
import { openLand, PIECE, terrain } from '../src/shared/terrain.ts'
import { heap, LAND, SOURCES, spot, thing } from './home.ts'

const NOON = Date.UTC(2027, 3, 10, 9), T0 = NOON - 4 * HOUR, [X, Z] = LAND.at
function world(t: TestContext, d = mkdtempSync(join(tmpdir(), 'ai-land-'))) { t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON }); const w = new World(d); t.after(() => w.stop()); return w }
/** Nothing is in the way, step by step. A step may touch an edge. */
const open = (p: Pt[], what: string) => { for (let i = 1; i < p.length; i++) for (let k = 0, n = Math.ceil(Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]) / 0.1); k <= n; k++) {
  const x = p[i - 1]![0] + ((p[i]![0] - p[i - 1]![0]) * k) / n, z = p[i - 1]![1] + ((p[i]![1] - p[i - 1]![1]) * k) / n
  assert(!blocked(x, z) || [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].some(([a, b]) => !blocked(x + a!, z + b!)), `${what}: blocked at ${x},${z}`)
} }

test('ways go over the border between two pieces, over a ford, and into a cave', () => {
  let over = 0
  for (let k = 0; k < 60; k++) {
    const a = k * 2.4, r = 10 + k, to: Pt = [X + Math.cos(a) * r, Z + Math.sin(a) * r], p = findPath(LAND.at, to), end = p.at(-1)!
    open(p, `to ${to}`)
    if (p.some(q => Math.floor(q[0] / PIECE) !== Math.floor(X / PIECE)) && Math.hypot(end[0] - to[0], end[1] - to[1]) < 0.3) over++
  }
  assert(over > 15, String(over))
  // From one bank of a river to the other: straight on there is deep water or a dry ford.
  const can = canReach(LAND.at), fords = landmarksNear(X, Z, 250).filter(l => l.name === 'ford')
  assert(fords.length > 1, String(fords.length))
  let crossed = 0
  for (const f of fords) for (const a of [0, 0.785, 1.571, 2.356]) {
    const p: Pt = [f.at[0] + Math.cos(a) * 5, f.at[1] + Math.sin(a) * 5], q: Pt = [f.at[0] * 2 - p[0], f.at[1] * 2 - p[1]]
    if (blocked(...p) || blocked(...q) || ground(...p) < 0 || ground(...q) < 0) continue
    const way = findPath(p, q), end = way.at(-1)!
    if (Math.hypot(end[0] - q[0], end[1] - q[1]) > 0.1 || pathLength(way) > 20) continue
    open(way, 'over a ford'); crossed++
  }
  assert(crossed > 0)
  const c = terrain().cavesNear(X, Z, 600)[0]!, floor = caveToWorld(c, 0, 0), front = caveToWorld(c, 0, 5), way = findPath(front, floor)
  assert(inCave(...floor) && !inCave(...front) && !blocked(...floor) && blocked(...caveToWorld(c, CAVE.wide + 0.6, 0)))
  assert(Math.hypot(way.at(-1)![0] - floor[0], way.at(-1)![1] - floor[1]) < 0.3); open(way, 'into the cave')
  assert(can(LAND.at))
})

test('what he builds is in the way, also on the border between two pieces, and only there the land is looked at again', t => {
  const w = world(t)
  let at: Pt | undefined
  const bx = Math.round(X / PIECE) * PIECE
  for (let z = Z - 60; z < Z + 60 && !at; z++) if ([-2, -1, 0, 1, 2].every(a => [-2, -1, 0, 1, 2].every(b => !blocked(bx + a, z + b)))) at = [bx, z]
  assert(at, 'no free spot on a border')
  const free = findPath([at[0] - 2, at[1]], [at[0] + 2, at[1]]); assert.equal(free.length, 2)
  thing(w, 'table', { x: at[0], z: at[1], turn: 0 })
  const g = walkable(w.state.built), round = findPath([at[0] - 2, at[1]], [at[0] + 2, at[1]], g)
  assert(g.blocked(...at) && round.length > 2 && pathLength(round) > 4 && pathLength(round) < 8)
  const i = Math.floor(at[0] / PIECE), j = Math.floor(at[1] / PIECE)
  assert.notEqual(g.nav(i, j), land().nav(i, j)); assert.equal(g.nav(i + 3, j), land().nav(i + 3, j))
})

test('he goes 2 km away and comes back: his things are still there, and the memory of the program does not grow', async t => {
  const w = world(t), there = spot(3, 3), home = thing(w, 'table', { x: there[0] + 1, z: there[1], turn: 0 }), s = w.state
  s.x = there[0]; s.z = there[1]; heap(w, { stone: 3 }); s.seen = allSeen()
  const source = SOURCES.find(o => o.what === 'stone')!, touched = { [source.id]: { at: Date.now(), left: 0, what: source.what } }
  s.taken = { ...touched }
  const step = () => { t.mock.timers.tick(5000); Object.assign(s.body, { food: 90, water: 90, warm: 90, health: 90 }); w.state.woke = w.state.relieved = Date.now() }
  const go = (to: Pt) => { w.goTo(to); for (let k = 0; k < 4000 && w.state.activity.kind === 'walk'; k++) step() }
  let off = 0
  // In parts, always a little further, with a turn when a lake is in the way.
  for (let k = 0; k < 40 && off < 2000; k++) { go([X + (off + 400) * Math.cos(0.3 + 0.2 * (k % 5)), Z + (off + 400) * Math.sin(0.3 + 0.2 * (k % 5))]); off = Math.hypot(w.state.x - X, w.state.z - Z) }
  assert(off >= 2000, `he came ${off.toFixed(0)} m far`)
  const heapNow = process.memoryUsage().heapUsed
  assert(JSON.stringify(w.state).length < 250_000, `the saved world has ${JSON.stringify(w.state).length} letters`)
  assert(Object.keys(w.state.seen.things).length <= 1500 && Object.keys(w.state.seen.places).length <= 150)
  for (let k = 0; k < 60 && Math.hypot(w.state.x - there[0], w.state.z - there[1]) > 1; k++) { go(there); if (w.state.activity.kind === 'idle' && Math.hypot(w.state.x - there[0], w.state.z - there[1]) > 1) go([w.state.x + 60 * Math.sin(k), w.state.z + 60 * Math.cos(k)]) }
  assert(Math.hypot(w.state.x - there[0], w.state.z - there[1]) < 1, `he is at ${w.state.x},${w.state.z}`)
  assert(w.state.built.some(b => b.id === home.id && b.x === home.x) && w.state.heaps[0]!.has.stone!.n === 3)
  assert.equal(amountAt(source.id, w.state.taken, Date.now(), w.state), 0, 'where he took all, there is nothing yet')
  assert(process.memoryUsage().heapUsed < heapNow + 150e6)
  assert.match(w.describe(), /table/)
})

test('a far walk goes in parts, and he is told the truth when he does not get there', t => {
  const w = world(t), s = w.state
  s.seen = allSeen()
  const [far] = landmarksNear(X, Z, 420).filter(l => l.name === 'great tree' && Math.hypot(l.at[0] - X, l.at[1] - Z) > STAGE * 2)
  s.seen.places = { ...s.seen.places, [far!.id]: { at: 0, what: far!.name, spot: far!.at, stand: far!.stand, name: 'Old One' } }
  w.walkTo('Old One')
  const a = w.state.activity
  assert(a.kind === 'walk' && a.goal && pathLength(a.path) < 3 * STAGE)
  t.mock.timers.tick(20_000)
  w.state.relieved = Date.now() - 7.9 * HOUR; t.mock.timers.tick(HOUR)
  assert(w.state.events.some(e => /^Walked a part of the way to Old One/.test(e.text)), w.state.events.map(e => e.text).join('|'))
  assert(!w.state.events.some(e => e.text === 'Walked to Old One'))
})

test('landmarks: the same piece has the same ones, he can stand there, and their words are plain', () => {
  const all = landmarksNear(X, Z, 300), names = new Set(all.map(l => l.name))
  assert(names.size >= 9, [...names].join()); assert.equal(new Set(all.map(l => l.id)).size, all.length)
  for (const l of all) {
    assert.deepEqual(landmark(l.id), l); assert(!blocked(...l.stand), l.id)
    if (WET.has(l.name)) assert(waterNear(...l.stand, 1.1), `${l.id} has no water within reach`)
  }
  assert.equal(landmark('nothing'), undefined)
})

test('the same number gives the same land in a window: the news carry it, and a saved life opens its own land', t => {
  const d = mkdtempSync(join(tmpdir(), 'ai-land-')), w = world(t, d)
  assert.deepEqual(w.state.land, LAND)
  const news = JSON.parse(JSON.stringify(outside({ now: 0, name: '', state: w.state, cost: null }))) as { state: typeof w.state }
  assert.deepEqual(news.state.land, LAND)
  w.save(); w.stop(); openLand({ ...LAND, seed: 5 })
  const again = new World(d); t.after(() => again.stop())
  assert.equal(terrain().seed, LAND.seed); assert.deepEqual(again.state.land, LAND)
  const s = JSON.parse(readFileSync(join(d, 'world.json'), 'utf8')) as Record<string, unknown>; delete s.land
  const old = mkdtempSync(join(tmpdir(), 'ai-land-')); writeFileSync(join(old, 'world.json'), JSON.stringify(s))
  assert.throws(() => new World(old), /small fixed land/)
})

test('what he takes grows back with the season, rare things are richer far away, and only touched places are saved', () => {
  const s = SOURCES.find(o => o.what === 'berries') ?? terrain().sourcesNear(X, Z, 120).find(o => o.what === 'berries')!, summer = T0 + 16 * DAY, winter = T0 + 40 * DAY
  let taken: Taken = {}
  assert.equal(amountAt(s.id, taken, summer, { born: T0 }), KINDS.berries.most); assert.equal(amountAt(s.id, taken, winter, { born: T0 }), 0)
  const got = take(s.id, 4, taken, summer, { born: T0 }); taken = got.taken
  assert.equal(got.got, 4); assert.deepEqual(Object.keys(taken), [s.id])
  assert.equal(amountAt(s.id, taken, summer, { born: T0 }), KINDS.berries.most - 4)
  assert.equal(amountAt(s.id, taken, summer + KINDS.berries.back * DAY, { born: T0 }), KINDS.berries.most)
  assert.deepEqual(Object.keys(take(s.id, 1, taken, summer + 6 * DAY, { born: T0 }).taken), [s.id])
  const most = (r: number) => Math.max(...terrain().sourcesNear(X + r, Z, 90).filter(o => o.what === 'flint').map(o => amountAt(o, {}, summer, { born: T0 })))
  assert.equal(most(0), KINDS.flint.most); assert(most(700) > KINDS.flint.most)
  assert.equal(sourceOf('no id'), undefined); assert.equal(amountAt('no id', {}, summer, { born: T0 }), 0)
  assert(FOODS.every(f => KINDS[f].season))
})

test('he knows only what he saw, by its plain word or his own name, and it is told to him once', t => {
  const w = world(t), where = () => 'there'
  assert(!placeCalled(w.state, 'thick pines'))
  const tree = landmarksNear(X, Z, 48).find(l => l.name === 'great tree')!
  Object.assign(w.state, { x: tree.stand[0], z: tree.stand[1] }); t.mock.timers.tick(20 * MINUTE)
  assert(placeCalled(w.state, 'the great tree')); assert.match(around(w.state, where), /great tree/)
  assert.match(w.namePlace('great tree', 'Grandfather')!, /This place is Grandfather now/)
  assert.equal(placeCalled(w.state, 'Grandfather')!.id, tree.id); assert.equal(placeCalled(w.state, 'great tree')!.id, tree.id)
  assert(knownPlaces(w.state).some(p => p.name === 'Grandfather')); assert.match(w.namePlace('here', 'lake')!, /cannot be the name/)
  w.state.seen = allSeen()
  const fruit = knownSource(w.state, 'fruit'); assert(fruit && canReach([w.state.x, w.state.z])(fruit.at))
})

/** Each place is compared with each thing: slow, and what told() must give. */
function slowly(s: State) {
  const far = ([x, z]: readonly [number, number]) => Math.hypot(x - s.x, z - s.z), mine = placesOf(s), homes = homesOf(s.built)
  const all = placesFrom(s).filter(p => { const o = mine.find(m => m.name === p.name && m.at[0] === p.at[0] && m.at[1] === p.at[1]); return !o || homes.some(h => h.x === p.at[0] && h.z === p.at[1]) || (far(p.at) >= 9 && !mine.some(m => m.name === p.name && far(m.at) < far(p.at))) })
  return { all, home: all.filter(p => homes.some(h => h.x === p.at[0] && h.z === p.at[1]) || (!homes.length && s.built.some(b => /^bed/.test(b.what) && b.left <= 0 && b.x === p.at[0] && b.z === p.at[1]))) }
}

test('what he is told of the places round him is the same as when each place is compared with each thing', t => {
  const w = world(t), s = w.state; let seed = 7, homes = 0, beds = 0, equal = 0
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!
  s.x = Math.round(X); s.z = Math.round(Z); s.seen = allSeen()
  // Whole steps on a small grid: many things have the same spot, or the same distance. Names are those of other things and of the land too.
  const at = () => { const far = pick([4, 9, 12, 30, 100]); return pick([[far, 0], [-far, 0], [0, far], [0, -far], [Math.floor(rnd() * 60) - 30, Math.floor(rnd() * 60) - 30]] as Pt[]) }, names = ['bench', 'bed', 'fire', 'heap', 'great tree', 'shelter', 'Two words', '1,2 bench']
  for (let k = 0; k < 150; k++) {
    s.built = []; s.heaps = []; s.seen.own = []; s.fires = []
    for (let i = 0, n = pick([0, 3, 20, 60]); i < n; i++) { const [x, z] = at(), what = pick(['bench', 'bed', 'table'] as const); thing(w, what, { x: s.x + x, z: s.z + z, turn: 0 }, { name: pick(names), ...(k % 3 === 0 && rnd() < 0.2 && { what: pick(['frame', 'post'] as const), site: `s${i}` }), ...(rnd() < 0.1 && { held: true }) }, pick([1, 1, 0.5])) }
    for (let i = 0, n = pick([0, 2, 12]); i < n; i++) { const [x, z] = at(); s.heaps.push({ id: `h${i}`, x: s.x + x, z: s.z + z, has: {} }) }
    for (let i = 0, n = pick([0, 1, 3]); i < n; i++) { const [x, z] = at(); s.fires.push({ id: `f${i}`, x: s.x + x, z: s.z + z, until: 0 }) }
    for (let i = 0, n = pick([0, 6]); i < n; i++) { const [x, z] = at(); s.seen.own.push({ name: pick(names), at: [s.x + x, s.z + z] }) }
    const slow = slowly(s), { made, ...quick } = told(s); assert.deepEqual(quick, slow)
    const his = placesOf(s); assert.deepEqual([...made], quick.all.filter(p => his.some(m => m.name === p.name && m.at[0] === p.at[0] && m.at[1] === p.at[1])))
    if (homesOf(s.built).length) homes++; else if (slow.home.length) beds++
    const mine = placesOf(s).map(p => `${p.name} ${Math.hypot(p.at[0] - s.x, p.at[1] - s.z)}`); if (new Set(mine).size < mine.length) equal++
  }
  assert(homes > 20 && beds > 20 && equal > 50, `${[homes, beds, equal]}`)
})

test('a new world waits in its own folder with its number, and never takes the place of another one', t => {
  const worlds = mkdtempSync(join(tmpdir(), 'ai-worlds-')), dir = join(worlds, '7'), make = (n: string) => spawnSync(process.execPath, [join(import.meta.dirname, '../tools/new.ts'), n], { env: { ...process.env, WORLDS_DIR: worlds }, encoding: 'utf8' })
  mkdirSync(dir); writeFileSync(join(dir, 'world.json'), 'his life')
  const again = make('7'); assert.equal(again.status, 1); assert.match(again.stderr, /There is a world with the number 7 already.*Nothing was changed/s)
  assert.deepEqual(readdirSync(dir), ['world.json']); assert.equal(readFileSync(join(dir, 'world.json'), 'utf8'), 'his life')
  assert.equal(make('seven').status, 1); assert.deepEqual(readdirSync(worlds), ['7'])
  // A folder with only the land in it is ready for a first life, and not a lost one.
  const next = mkdtempSync(join(tmpdir(), 'ai-land-')), h = { ...LAND, at: spot(4, 4) }
  writeFileSync(join(next, 'land.json'), JSON.stringify(h))
  assert.equal(heal(next), undefined); assert.deepEqual(world(t, next).state.land, h)
})

test('his grave is on dry, free ground, also when he dies beside the water', t => {
  for (const l of landmarksNear(X, Z, 90).filter(l => WET.has(l.name) || l.name === 'ford')) {
    const dir = mkdtempSync(join(tmpdir(), 'ai-land-')), w = world(t, dir)
    Object.assign(w.state, { x: l.stand[0], z: l.stand[1] })
    const g = die(dir, w.state, NOON).died!.grave
    assert(!blocked(...g) && ground(...g) > -0.3 && Math.hypot(g[0] - l.stand[0], g[1] - l.stand[1]) < 14, `${l.id}: ${g}`)
    t.mock.timers.reset()
  }
})

test('he can always come back: the way to the other side of a river goes round over a ford', () => {
  let round = 0
  openLand(landOf(3)) // his life begins beside a river there
  const [x, z] = landOf(3).at
  for (let k = 0; k < 60; k++) {
    const p: Pt = [x + Math.cos(k * 2.4) * (8 + k / 2), z + Math.sin(k * 2.4) * (8 + k / 2)]
    if (blocked(...p)) continue
    for (const way of [findPath([x, z], p), findPath(p, [x, z])]) { open(way, `${p}`); assert(Math.hypot(way.at(-1)![0] - way[0]![0], way.at(-1)![1] - way[0]![1]) > 6, `no way between ${p} and his home`) }
    if (!canReach([x, z])(p)) round++
  }
  openLand(LAND)
  assert(round > 5, String(round))
})

test('he comes home from the other side of a river, also when the way first leads away from home', t => {
  const seed = process.env.SEED, d = mkdtempSync(join(tmpdir(), 'ai-land-'))
  process.env.SEED = '3'
  try {
    const w = world(t, d), [x, z] = w.state.land.at
    w.namePlace('here', 'Camp'); Object.assign(w.state, { x: 221, z: 185 })
    w.walkTo('Camp')
    for (let i = 0; i < 600 && w.state.activity.kind === 'walk'; i++) t.mock.timers.tick(2000)
    assert(Math.hypot(w.state.x - x, w.state.z - z) < 1, `he stands at ${w.state.x}, ${w.state.z}: ${w.state.events.at(-1)?.text}`)
    assert(w.state.events.some(e => e.text === 'Walked to Camp'))
  } finally { process.env.SEED = seed; openLand(LAND) }
})

test('a search for a way goes in small steps, and a goal in a closed pocket does not cost a long one', () => {
  openLand(landOf(1))
  const cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000 }, long: number[] = []
  const run = (from: Pt, to: Pt) => { const work = new Walk(to).next(from); for (;;) { const t = cpu(), r = work.next(); long.push(cpu() - t); if (r.done) return r.value.path } }
  const end = run([-438, 1223], [-538, 1314]).at(-1)!
  assert(Math.hypot(end[0] + 538, end[1] - 1314) < 16, String(end))
  assert(long.length < 420, `${long.length} steps for a goal that nobody can reach`)
  // Home from 1.5 km away, part by part.
  const home = landOf(1).at, way = new Walk(home)
  let at = cellPt(nearestFree(home[0] + 1300, home[1] + 700)!), parts = 0
  for (let more = true; more && parts < 40; parts++) { const work = way.next(at); for (;;) { const t = cpu(), r = work.next(); long.push(cpu() - t); if (r.done) { at = r.value.path.at(-1)!; more = r.value.more; break } } }
  assert(Math.hypot(at[0] - home[0], at[1] - home[1]) < 1 && parts > 8, `${at} after ${parts} parts`)
  // The first two may be the computer itself. All steps together show how fast it is. The third longest is about 0.9 percent of them.
  const third = long.sort((a, b) => b - a)[2]!, all = long.reduce((a, b) => a + b, 0)
  assert(third < Math.min(100, all * 0.015), `one step took ${third.toFixed()} ms of ${all.toFixed()} ms`)
  openLand(LAND)
})

test('the quick look at flat ground finds the same as the exact one', () => {
  const g = land(), S = PIECE / 0.25
  for (const [i, j] of [[0, 0], [-3, 2], [4, -5], [70, 9]] as const) {
    const { part } = g.nav(i, j)
    let lost = 0
    for (let c = 0; c < S * S; c++) { const no = blocked((i * S + (c % S)) * 0.25, (j * S + Math.floor(c / S)) * 0.25); if (part[c]) assert(!no, `${i},${j} cell ${c} is not free`); else if (!no) lost++ }
    assert(lost < 200, `${lost} free cells are missing`) // only pockets that are too small to stand in
  }
})

test('nobody wakes up in a rock or on a steep slope', () => {
  for (const seed of [310, 369, 149]) { openLand(landOf(seed)); const [x, z] = landOf(seed).at; assert(!blocked(x, z), `seed ${seed}`); assert(canReach([x, z])([x + 6, z]) || canReach([x, z])([x - 6, z])) }
  openLand(LAND)
})

test('a river goes on over a ford: he wades through it, and can drink there', () => {
  let crossed = 0
  const fords = landmarksNear(X, Z, 250).filter(l => l.name === 'ford')
  assert(fords.length > 3, String(fords.length))
  for (const f of fords) {
    assert(ground(...f.at) <= WATER, `${f.id} is dry`)
    assert(!blocked(...f.at) && waterNear(...f.at, 0.4), f.id)
    // From one bank to the other there is water in between.
    for (const a of [0, 0.785, 1.571, 2.356]) {
      const p: Pt = [f.at[0] + Math.cos(a) * 4, f.at[1] + Math.sin(a) * 4], q: Pt = [f.at[0] * 2 - p[0], f.at[1] * 2 - p[1]]
      if (blocked(...p) || blocked(...q) || ground(...p) < 0 || ground(...q) < 0) continue
      const way = findPath(p, q), end = way.at(-1)!
      if (Math.hypot(end[0] - q[0], end[1] - q[1]) > 0.1 || pathLength(way) > 14) continue
      let wet = false
      for (let i = 1; i < way.length; i++) for (let k = 0; k <= 40; k++) if (ground(way[i - 1]![0] + ((way[i]![0] - way[i - 1]![0]) * k) / 40, way[i - 1]![1] + ((way[i]![1] - way[i - 1]![1]) * k) / 40) < WATER) wet = true
      assert(wet, `${f.id}: a dry way through the river`); crossed++
    }
  }
  assert(crossed > 2, String(crossed))
})

test('he does not die of thirst above a lake: he leaves water that he cannot get to, and finds other water', t => {
  // Land 973: a steep edge goes along the lake, and there is no way down to the water. He asked for the same spot until he died.
  const old = process.env.SEED; process.env.SEED = '973'
  t.after(() => { process.env.SEED = old; openLand(LAND) })
  const w = world(t), lake = landmark('1,-3:lake')!, UP: Pt = [87.25, -131.5]
  assert.equal(terrain().seed, 973)
  assert(!canReach(UP)(lake.stand), 'there is no way to the lake')
  let dice = 7
  const sense = new Sense(w, () => (dice = (dice * 16807) % 2147483647) / 2147483647)
  Object.assign(w.state, { x: UP[0], z: UP[1], activity: { kind: 'idle' } }); w.state.body.water = 30
  w.state.seen.places[lake.id] = { at: Date.now(), what: 'lake', spot: lake.at, stand: lake.stand }
  const drank = () => w.state.events.some(e => /^Drank/.test(e.text))
  for (let k = 0; k < 1500 && !drank(); k++) { Object.assign(w.state.body, { food: 90, warm: 90, sleep: 90 }); if (w.state.activity.kind === 'idle') sense.step(); t.mock.timers.tick(21_000) }
  assert(drank(), `no water in ${(1500 * 21) / 3600} hours`)
})
