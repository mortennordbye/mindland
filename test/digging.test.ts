/** His work in the ground, in the real world and behind the flag: what he digs, heaps up, makes flat, lays and holds back, what he reads of it, and that everything asks the same ground. */
import assert from 'node:assert/strict'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Eyes } from '../src/server/eyes.ts'
import { Hand } from '../src/server/hand.ts'
import { Journal } from '../src/server/journal.ts'
import { forLife } from '../src/server/keep.ts'
import { heal, keepBefore, list, restore } from '../src/server/revisions.ts'
import { Past } from '../src/server/past.ts'
import { openWindow, outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { BANNED, growsIn, setGrow } from '../src/shared/grow.ts'
import { dig, type AreaFile, type Grounds } from '../src/shared/ground.ts'
import { blocked, blockedByLand, connected, findPath, ground, height, rocksNear, steep, treesNear, water, waterNear, WATER, type Pt } from '../src/shared/land.ts'
import { landmarksOf } from '../src/shared/landmarks.ts'
import { across, HOLDS } from '../src/shared/play.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State, View } from '../src/shared/state.ts'
import { STEP, terrain } from '../src/shared/terrain.ts'
import { atWork } from '../src/shared/work.ts'
import { Changes, outside as edgeOf } from '../src/web/ground.ts'
import { doing, progress } from '../src/web/words.ts'
import { eachCut } from './cut.ts'
import { heap, LAND, settle, spot, thing } from './home.ts'

const NOON = Date.UTC(2027, 5, 1) + 9 * HOUR, AT = spot(12, 1, 2.2)
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-dig-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
function world(t: TestContext, grow = 'ground', dir = newDir(t), at: Pt = AT) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  setGrow(growsIn(grow))
  const w = new World(dir)
  t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: NOON, x: at[0], z: at[1] }); well(w)
  return w
}
const well = (w: World) => { const s = w.state; s.activity = { kind: 'idle' }; s.woke = s.relieved = w.now(); s.body = { ...s.body, food: 90, water: 90, warm: 90, health: 95, wet: 0 } }
/** He tries it, or goes on with it, and it is over. All that he read goes into told. */
const told: string[] = []
function go(t: TestContext, w: World, what: string | { action: string; things?: string[]; on?: string; where?: string; idea?: string }): string {
  well(w)
  const says = typeof what === 'string' ? w.making.tries.goOn(what, 4) : w.making.tries.attempt({ things: [], ...what })
  settle(t, w)
  told.push(says, ...w.state.news, ...w.state.events.map(e => e.text), ...w.making.tries.digging?.tell(() => 'close') ?? [])
  return `${says} ${w.state.news.splice(0).join(' ')}`.trim()
}
const jobs = (w: World) => w.grown.earth!.jobs, areas = (w: World): AreaFile[] => w.grown.earth!.areas.near(AT[0], AT[1], 900)
/** All earth that he moved, in whole centimetres of a point. It must stay 0. */
const earth = (w: World) => areas(w).reduce((n, a) => n + Object.values(a.high).reduce((m, v) => m + Math.round(v * 100), 0), 0)
const pieces = (w: World) => areas(w).reduce((n, a) => n + Object.keys(a.laid).length, 0)
const has = (w: World): Have => { const out: Have = {}; for (const g of [w.state.carry, ...w.state.heaps.map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n; return out }
const stream = (() => { for (let r = 0; r < 160; r++) for (let i = 0; i < r * 3 + 1; i++) { const a = (i / (r * 3 + 1)) * 6.283, c = across(AT[0] + Math.cos(a) * r, AT[1] + Math.sin(a) * r); if (c && c.wide < 2.6 && !treesNear(c.x, c.z, 7).length && !rocksNear(c.x, c.z, 7).length) return c } throw new Error('no stream') })()
const bank = ((): Pt => { for (const side of [1, -1]) { const d = stream.wide / 2 + 1, p: Pt = [stream.x + stream.way[1] * d * side, stream.z - stream.way[0] * d * side]; if (!blocked(...p)) return p } throw new Error('no bank') })()

test('without the flag the ground gives the answers of always, and no file of it comes', t => {
  const dir = newDir(t), w = world(t, '', dir)
  assert.match(go(t, w, { action: 'dig' }), /There is only dark earth in it here\.$/)
  assert.match(go(t, w, { action: 'flatten', things: ['ground'], idea: 'a yard' }), /./)
  w.save()
  assert.equal(w.grown.earth, undefined); assert.deepEqual(w.ground, {})
  assert(!readdirSync(dir).some(f => /^(area\.|ground\.json)/.test(f)))
  assert.equal(ground(...AT), terrain().ground(...AT))
})

test('he scratches at the ground, and the place stays open. He digs on, and it is a hole that he can walk out of', t => {
  const w = world(t), was = ground(...AT)
  assert.match(go(t, w, { action: 'dig' }), /There is only dark earth in it here\. The earth that you took out lies beside it\.$/)
  const j = jobs(w)[0]!, low = ground(j.x, j.z) - terrain().ground(j.x, j.z)
  assert(low < -0.08 && low > -0.2, `${low}`); assert.equal(earth(w), 0); assert.equal(typeof was, 'number')
  for (let i = 0; i < 9 && !(jobs(w)[0]!.done && i > 2); i++) go(t, w, i ? 'hole' : { action: 'dig', idea: 'a deeper hole' })
  for (let i = 0; i < 40; i++) go(t, w, { action: 'dig', idea: 'a deep hole' })
  const deep = ground(j.x, j.z) - terrain().ground(j.x, j.z)
  assert(deep < -0.8 && deep >= -1.11, `${deep}`); assert.equal(earth(w), 0)
  assert(!blocked(j.x, j.z)); assert(connected([j.x, j.z], LAND.at)); assert(findPath([j.x, j.z], AT).length > 0)
})

test('a deep hole and a high heap on level ground never have a side that he cannot walk on', t => {
  const w = world(t)
  for (const idea of ['a big deep hole', 'a big heap of earth', 'a bank of earth']) for (let i = 0; i < 14; i++) go(t, w, { action: 'dig', things: ['earth'], idea })
  assert.equal(earth(w), 0)
  let n = 0
  for (let x = -7; x <= 7; x += 0.25) for (let z = -7; z <= 7; z += 0.25) { const p: Pt = [AT[0] + x, AT[1] + z]; if (Math.abs(ground(...p) - terrain().ground(...p)) > 0.05 && !blockedByLand(...p)) { n++; assert(steep(...p) <= 1.05, `${p}: ${steep(...p)}`); assert(!blocked(...p)) } }
  assert(n > 100, `${n}`)
})
test('the deepest hole that he can dig is done, and from its middle he walks out on each side', t => {
  const w = world(t), e = w.grown.earth!
  for (let i = 0; i < 12; i++) { go(t, w, { action: 'dig', things: ['earth'], idea: 'a big deep hole' }); for (let k = 0; k < 12 && !jobs(w)[0]!.done; k++) go(t, w, 'hole') }
  const j = jobs(w)[0]!; assert(j.done && j.deep === 1.1); assert(e.high(j.x, j.z) < -1, `${e.high(j.x, j.z)}`)
  let n = 0
  for (let x = -5; x <= 5; x += 0.125) for (let z = -5; z <= 5; z += 0.125) { const p: Pt = [j.x + x, j.z + z]; if (Math.abs(ground(...p) - terrain().ground(...p)) > 0.05 && !blockedByLand(...p)) { n++; assert(!blocked(...p), `${p}: ${steep(...p)}`) } }
  assert(n > 500, `${n}`)
  for (let a = 0; a < 6.28; a += 0.785) { const to: Pt = [j.x + Math.sin(a) * 6, j.z + Math.cos(a) * 6]; if (blocked(...to)) continue; const way = findPath([j.x, j.z], to), end = way.at(-1)!; assert(Math.hypot(end[0] - to[0], end[1] - to[1]) < 0.3, `${a}`); assert(way.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - way[i]![0], p[1] - way[i]![1]), 0) < 9, 'and nearly straight') }
})

test('a yard gets flat, earth goes from the high side to the low one, and the hole gets full again', t => {
  const w = world(t), rough = (j: { x: number; z: number; turn: number }) => { const h: number[] = []; for (let f = -1.5; f <= 1.5; f += 0.5) for (let v = -1.5; v <= 1.5; v += 0.5) h.push(ground(j.x + f * Math.sin(j.turn) + v * Math.cos(j.turn), j.z + f * Math.cos(j.turn) - v * Math.sin(j.turn))); return Math.max(...h) - Math.min(...h) }
  go(t, w, { action: 'level', things: ['the ground'], idea: 'a yard' })
  const j = jobs(w)[0]!
  for (let i = 0; i < 12 && !jobs(w)[0]!.done; i++) go(t, w, 'yard')
  assert(jobs(w)[0]!.done); assert(rough(j) < 0.06, `${rough(j)}`); assert.equal(earth(w), 0)
  assert.match(go(t, w, 'yard'), /^The yard is done\.$/)
  w.state.x += 9; go(t, w, { action: 'dig', idea: 'a hole' }); const h = jobs(w).find(j => j.how === 'hole')!
  assert(ground(h.x, h.z) < terrain().ground(h.x, h.z) - 0.05)
  for (let i = 0; i < 8 && jobs(w).some(j => j.how === 'close' || j.how === 'hole'); i++) go(t, w, i ? '' : { action: 'fill', idea: 'the hole' })
  assert(Math.abs(ground(h.x, h.z) - terrain().ground(h.x, h.z)) < 0.02); assert(!jobs(w).some(j => j.how === 'hole')); assert.equal(earth(w), 0)
})

test('what he lays comes out of his heap, one piece for each point, and he can take it up again', t => {
  const w = world(t); heap(w, { 'flat stone': 30, stone: 4 })
  assert.match(go(t, w, { action: 'lay', things: ['flat stones'], idea: 'a path' }), /^You lay flat stones into the ground/)
  assert(pieces(w) >= 10, `${pieces(w)}`); assert.equal(pieces(w) + has(w)['flat stone']!, 30); assert.equal(has(w).stone, 4)
  const got = go(t, w, 'path'); assert(got, got); assert.equal(pieces(w) + (has(w)['flat stone'] ?? 0), 30)
  const j = jobs(w)[0]!; [w.state.x, w.state.z] = [j.x, j.z]
  const n = pieces(w); well(w); assert.match(w.making.tries.takeApart('path'), /^You take the flat stones up from the ground\./); settle(t, w)
  assert(pieces(w) < n); assert.equal(pieces(w) + has(w)['flat stone']!, 30)
  assert(bareAt(w, j.x, j.z), 'where they lay the earth is open in the picture too')
  assert.match(go(t, w, { action: 'spread', things: ['3 stone'], on: 'the ground' }), /^You lay stones into the ground/)
  assert.equal(w.making.tries.nameWay('path', 'Long Way'), 'For you this place is "Long Way" now.')
  assert(w.making.tries.digging!.tell(() => 'close').some(s => s.includes('path of flat stones, "Long Way"')))
})

test('no work at a tree, at a rock, under what he built, at the water, and where another thing is meant nothing changes', t => {
  const w = world(t), at = (p: { x: number; z: number }, d: number) => { for (let i = 0; i < 24; i++) { const a = i * 0.262, q: Pt = [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]; if (!blocked(...q)) return q } }
  // Trees that stand close leave no free ground on any side of him.
  const tree = treesNear(...LAND.at, 90).filter(o => treesNear(o.x, o.z, 3).length >= 3).map(o => at(o, o.trunk + 0.5)).find(p => p)
  if (tree) { [w.state.x, w.state.z] = tree; go(t, w, { action: 'dig', idea: 'a big hole' }) }
  ;[w.state.x, w.state.z] = AT
  thing(w, 'table', { x: AT[0], z: AT[1] + 1, turn: 0 }); w.state.heading = 0
  for (let i = 0; i < 6; i++) go(t, w, { action: 'dig', idea: 'a big hole' })
  for (const a of areas(w)) for (const k of Object.keys(a.high)) {
    const [cx, cz] = k.split(',').map(Number), x = (a.i * 384 + cx!) * STEP, z = (a.j * 384 + cz!) * STEP
    assert(!treesNear(x, z, 3).some(o => Math.hypot(o.x - x, o.z - z) < o.trunk + 0.6)); assert(!rocksNear(x, z, 5).some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.3)); assert(Math.hypot(x - AT[0], z - AT[1] - 1) > 0.5)
  }
  ;[w.state.x, w.state.z] = waterNear(...bank, 3) ? bank : AT
  const lake = w.making.tries.attempt({ action: 'dig', things: [], idea: 'a latrine' }); assert(!/heap beside/.test(lake)); well(w)
  const n = jobs(w).length
  for (const idea of ['a garden bed', 'a hole for the post of my house', 'roots']) go(t, w, { action: 'dig', idea })
  assert.equal(jobs(w).length, n)
})

test('a wall of earth across a stream: the water behind it rises slowly, all that asks for water knows it, and no landmark moves', t => {
  const before = landmarksOf(Math.floor(stream.x / 48), Math.floor(stream.z / 48)).map(l => l.id).join(), w = world(t, 'ground', newDir(t), bank), up: Pt = [-stream.way[0], -stream.way[1]], at = (d: number): Pt => [stream.x + up[0] * d, stream.z + up[1] * d]
  heap(w, { 'digging stick': 1 }); w.state.heading = Math.atan2(stream.x - bank[0], stream.z - bank[1])
  assert.match(go(t, w, { action: 'make', things: ['earth'], idea: 'a dam', where: 'across the stream' }), /^You carry earth from the bank/)
  assert.equal(w.grown.earth!.pools.length, 0); assert.equal(water(...at(3)), WATER)
  let first = Infinity
  for (let i = 0; i < 40 && !jobs(w)[0]!.done; i++) { go(t, w, 'dam'); const p = w.grown.earth!.pools[0]; if (p) first = Math.min(first, p.rise) }
  assert(jobs(w)[0]!.done); assert.equal(earth(w), 0); assert.equal(w.grown.earth!.pools.length, 1); assert(first < HOLDS + 1e-6)
  well(w); for (let i = 0; i < 60; i++) { t.mock.timers.tick(HOUR / 6); well(w) }
  const rise = water(...at(3)) - WATER, p = w.grown.earth!.pools[0]!
  assert(rise > 0.1 && rise <= HOLDS + 1e-6, `${rise}`); assert.equal(water(...at(-3)), WATER); assert(water(...at(14)) === WATER)
  assert(ground(p.x, p.z) > water(...at(1.5))) // it does not run over
  assert(waterNear(...at(3), 0.5)); assert(blocked(...at(3)))
  assert.match(w.making.tries.digging!.tell(() => 'close').join(' '), /Behind your wall of earth the water/)
  assert.equal(landmarksOf(Math.floor(stream.x / 48), Math.floor(stream.z / 48)).map(l => l.id).join(), before)
  // A window works out the same ground and the same pool from what it gets.
  const g = JSON.parse(JSON.stringify(w.ground.ground)) as Grounds, c = new Changes((x, z) => terrain().ground(x * STEP, z * STEP))
  c.today = g.today; for (const a of Object.values(g.areas)) c.set(a)
  for (let d = -5; d < 12; d += 0.7) for (let v = -3; v < 3; v += 0.7) { const q: Pt = [stream.x + up[0] * d + up[1] * v, stream.z + up[1] * d - up[0] * v]; assert(Math.abs(terrain().ground(...q) + c.high(...q) - ground(...q)) < 1e-6) }
  assert(Math.abs(c.pond(g.pools[0]!.x, g.pools[0]!.z, g.pools[0]!.up, g.pools[0]!.rise)!.rise - p.rise) < 1e-6)
})

/** What must fit together: the pieces in the ground and in his heaps, the earth, and how far the work is. */
const all = (w: World) => ({ laid: pieces(w), has: has(w)['flat stone'] ?? 0, earth: earth(w), high: areas(w).map(a => a.high), jobs: structuredClone(jobs(w)), pools: structuredClone(w.grown.earth!.pools) })
const edge = ((): Pt => { for (let z = AT[1] - 90; z < AT[1] + 90; z += 3) for (const x of [0, 192, -192]) if (!blocked(x + 1.2, z) && ground(x, z) > 0.5 && !treesNear(x, z, 4).length && !rocksNear(x, z, 4).length) return [x + 1.2, z]; throw new Error('no free edge') })()
for (const [place, at] of [['inside an area', AT], ['over the edge of two', edge]] as const) for (const [what, work] of [
  ['digs', (w: World) => w.making.tries.attempt({ action: 'dig', things: [], idea: 'a big hole' })],
  ['lays', (w: World) => w.making.tries.attempt({ action: 'lay', things: ['flat stones'], idea: 'a yard' })],
  ['takes up', (w: World) => w.making.tries.takeApart('yard')],
] as const) test(`the power goes at each write of a save while he ${what}, ${place}: all is as before or all is as after, and nothing comes from nothing`, t => {
  const dir = newDir(t), w = world(t, 'drive,matter,laws,ground', dir, at); heap(w, { 'flat stone': 40 }); w.state.heading = -Math.PI / 2
  if (what === 'takes up') { go(t, w, { action: 'lay', things: ['flat stones'], idea: 'a yard' }); go(t, w, 'yard'); const j = jobs(w)[0]!; [w.state.x, w.state.z] = [j.x, j.z] }
  well(w); w.save()
  const old = join(newDir(t), 'old'), before = all(w), total = (o: typeof before) => o.laid + o.has; assert.equal(total(before), 40); assert.equal(before.earth, 0)
  cpSync(dir, old, { recursive: true }); w.save = () => {}
  const says = work(w); if (what === 'takes up') assert.match(says, /^You take the flat stones up/); else { t.mock.timers.tick(HOUR / 2); assert(jobs(w).at(-1)!.did > 0, says) }
  const after = all(w); assert.notDeepEqual(after.high.concat(after.laid as never), before.high.concat(before.laid as never)); assert.equal(total(after), 40); w.stop()
  let was = 0, is = 0
  const cuts = eachCut(cutHere => {
    rmSync(dir, { recursive: true }); cpSync(old, dir, { recursive: true })
    const off = cutHere(() => World.prototype.save.call(w)); assert.equal(heal(dir, w.now()), undefined)
    const next = new World(dir), found = all(next); next.stop()
    assert.equal(total(found), 40); assert.equal(found.earth, 0)
    if (JSON.stringify(found) === JSON.stringify(before)) was++; else { assert.deepEqual(found, after); is++ }
    const once = new World(dir); assert.deepEqual(all(once), found, 'and the start after it finds the same'); once.stop()
    return off
  })
  assert(cuts >= 6 && was && is > 1, `${cuts} cuts, ${was} old, ${is} new`)
})
test('while the disk takes nothing neither his world nor the ground goes on alone, and then all of it is there', t => {
  const dir = newDir(t), w = world(t, 'ground', dir); t.mock.method(console, 'error', () => {}); heap(w, { 'flat stone': 40 }); w.save()
  forLife({ mine: () => {} }); t.after(() => forLife(undefined))
  chmodSync(dir, 0o555); hole(w, AT[0] + 3, AT[1]); w.save(); hole(w, AT[0] + 6, AT[1]); w.save(); assert(!readdirSync(dir).some(f => f.startsWith('area'))); chmodSync(dir, 0o755)
  w.save(); const now = all(w); w.stop(); const next = new World(dir); t.after(() => next.stop()); assert.deepEqual(all(next).high, now.high); assert.equal(all(next).has, 40)
})

test('it comes back with him: a new start, and a copy of before', t => {
  const dir = newDir(t), a = world(t, 'ground', dir)
  a.save(); keepBefore(dir)
  go(t, a, { action: 'dig', idea: 'a hole' }); const j = jobs(a)[0]!, low = ground(j.x, j.z); a.save(); a.stop()
  assert(low < terrain().ground(j.x, j.z)); assert(existsSync(join(dir, 'ground.json')))
  const b = new World(dir); assert.equal(ground(j.x, j.z), low); assert.equal(jobs(b)[0]!.id, j.id); b.stop()
  assert.equal(ground(j.x, j.z), terrain().ground(j.x, j.z)) // no world with a changed ground is there now
  const first = list(dir)[0]!; restore(dir, first.name)
  assert(!readdirSync(dir).some(f => f.startsWith('area.'))); const c = new World(dir); assert.equal(ground(j.x, j.z), terrain().ground(j.x, j.z)); c.stop()
})

test('a lost area: the world goes on, says it one time, and never writes over it', t => {
  const dir = newDir(t), a = world(t, 'ground', dir), said: string[] = []
  go(t, a, { action: 'dig', idea: 'a hole' }); a.save(); a.stop()
  const file = readdirSync(dir).find(f => f.startsWith('area.'))!, good = readFileSync(join(dir, file)); writeFileSync(join(dir, file), '{"v":1,"half')
  new World(dir).stop(); assert.deepEqual(readFileSync(join(dir, file)), good, 'its last state is still in the file that goes first'); rmSync(join(dir, 'ground-next.json')); writeFileSync(join(dir, file), '{"v":1,"half')
  t.mock.method(console, 'error', (...o: unknown[]) => { said.push(o.join(' ')) })
  const b = new World(dir); [b.state.x, b.state.z] = AT
  assert.match(go(t, b, { action: 'dig', idea: 'a hole' }), /^You cannot dig here now\./)
  t.mock.timers.tick(2 * HOUR); b.save()
  assert.equal(said.filter(s => s.startsWith('A part of the ground')).length, 1); assert.equal(readFileSync(join(dir, file), 'utf8'), '{"v":1,"half'); b.stop()
  writeFileSync(join(dir, file), good); const c = new World(dir); assert(jobs(c).length); c.stop(); cpSync(dir, `${dir}x`, { recursive: true }); rmSync(`${dir}x`, { recursive: true })
})

test('an hour of digging costs his body what an hour of other work costs, also in the cold', t => {
  const costs = (work: (w: World) => string) => {
    const w = world(t); heap(w, { stick: 20, pole: 3 }); w.state.born = w.now() - 41 * DAY; well(w); w.state.body.warm = 60; const was = { ...w.state.body }
    assert(work(w)); t.mock.timers.tick(HOUR / 2); w.describe(); assert.notEqual(w.state.activity.kind, 'idle'); const b = w.state.body; w.stop(); t.mock.timers.reset(); return [b.food - was.food, b.water - was.water, b.warm - was.warm, b.health - was.health].map(v => Math.round(v * 10))
  }
  const dig = costs(w => w.making.tries.attempt({ action: 'dig', things: [], idea: 'a big hole' })); assert(dig[0]! < 0)
  assert.deepEqual(dig, costs(w => w.making.tries.attempt({ action: 'lean', things: ['3 poles', '20 sticks'], idea: 'a shelter' })))
})

test('grass comes back where he does not go, and his body and the bar show the work', t => {
  const w = world(t)
  well(w); w.making.tries.attempt({ action: 'dig', things: [], idea: 'a hole' })
  t.mock.timers.tick(HOUR); const s = w.state, a = s.activity
  assert(a.kind === 'try' && a.then.earth); assert.equal(atWork(s, w.now())?.kind, 'dig'); assert.equal(doing(s), 'Digging')
  const p = progress(s, w.now())!; assert(p.whole && p.now > 0 && p.then > p.now && p.then <= 1); assert(a.then.earth.did > 0) // the hole grows while he digs
  settle(t, w)
  const g = w.ground.ground!, c = new Changes((x, z) => terrain().ground(x * STEP, z * STEP)), j = jobs(w)[0]!, tile: [number, number] = [Math.floor(j.x / 4), Math.floor(j.z / 4)]
  c.today = g.today; for (const o of Object.values(g.areas)) c.set(o); assert(c.covers(...tile))
  const d = new Changes((x, z) => terrain().ground(x * STEP, z * STEP)); d.today = g.today + 200; for (const o of Object.values(g.areas)) d.set(o); assert(!d.covers(...tile)); assert.equal(d.high(j.x, j.z), c.high(j.x, j.z))
  Object.assign(w.state, { x: j.x, z: j.z }); t.mock.timers.setTime(w.now() + 3 * DAY); w.making.tries.traps(); assert.equal(w.grown.earth!.day(j.x, j.z), Math.floor(w.now() / DAY))
})

test('every word of it can reach him: no number, no word of ours', () => {
  assert(told.length > 60)
  for (const s of told) { assert(!/\d|undefined|NaN|~/.test(s.replace(/^(\d+ [a-z ]+)/, '')), s); assert(!BANNED.test(s), s) }
})

test('at most nine squares are in memory, however far he goes and digs', t => {
  const w = world(t), e = w.grown.earth!, dug: Pt[] = []
  for (let k = 0; k < 16; k++) {
    const x = AT[0] + 192 * (k % 4), z = AT[1] + 192 * Math.floor(k / 4)
    e.change(x, z, 1, w.now(), a => dig(a, x, z, 0.5, 0.1).area); dug.push([x, z]); e.view(x, z, w.now()); w.save()
    assert(e.areas.open <= 9, `${e.areas.open}`)
  }
  assert.equal(e.areas.list().length, 16)
  for (const [x, z] of dug) assert(ground(x, z) < terrain().ground(x, z) - 0.05) // and what left the memory is still true
  assert(e.areas.open <= 9)
})

/** A world whose clock stands still, so nothing in it happens by itself between two messages. */
const still = (dir: string) => { const at = Date.now(), now = () => at; return new World(dir, now, { now, after: () => () => {}, wait: async () => {} }) }
type Page = { view: View; ground: Grounds | undefined; got: number; close(): Promise<void> }
/** A server with windows. Each one keeps the ground that it was told last, as the page does. */
async function windowsOf(t: TestContext, w: World) {
  const dist = newDir(t); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin']) writeFileSync(join(dist, f), '<html ')
  const s = openWindow(w, () => ({ now: w.now(), name: 'Bo', state: w.state, cost: null, ...w.ground }), () => undefined, dist); await new Promise<void>(r => s.listen(0, '127.0.0.1', r))
  t.after(() => { w.stop(); s.closeAllConnections(); s.close() })
  const pages: { o: Page; next: () => Promise<View> }[] = [], take = async (p: (typeof pages)[number]) => { const v = p.o.view = await p.next(); if (v.ground) { p.o.ground = v.ground; p.o.got++ } }
  const open = async (): Promise<Page> => {
    const stop = new AbortController(), read = (await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/news`, { signal: stop.signal })).body!.getReader(), words = new TextDecoder(); let had = ''
    const next = async () => { let end; while ((end = had.indexOf('\n\n')) < 0) had += words.decode((await read.read()).value, { stream: true }); const m = had.slice(0, end); had = had.slice(end + 2); return JSON.parse(m.slice(m.indexOf('data: ') + 6)) as View }
    const n = s.windows(), p = { next, o: { view: {} as View, ground: undefined, got: 0, close: async () => { pages.splice(pages.indexOf(p), 1); stop.abort(); while (s.windows() > n) await new Promise(r => setImmediate(r)) } } as Page }
    await take(p); pages.push(p); return p.o
  }
  return { open, change: async () => { w.changed(); for (const p of pages) await take(p) } }
}
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const hole = (w: World, x: number, z: number, deep = 0.1) => w.grown.earth!.change(x, z, 1, w.now(), a => dig(a, x, z, 0.5, deep).area)

test('a window gets the ground when it opens, and then only when it is another one', async t => {
  setGrow(growsIn('ground')); t.after(() => setGrow([]))
  const w = still(newDir(t)), { open, change } = await windowsOf(t, w), { x, z } = w.state, a = await open(); assert(a.ground)
  await change(); await change(); assert.equal(a.got, 1); assert.equal(a.view.ground, undefined)
  // The first change of an area, and a second and a third one of the same area.
  for (const [i, deep] of [0.1, 0.2, 0.3].entries()) { hole(w, x + 3, z, deep); await change(); assert.equal(a.got, 2 + i); assert.deepEqual(a.ground, plain(w.ground.ground)); await change(); assert.equal(a.got, 2 + i) }
  w.save(); await change(); assert(w.state.whole && !('whole' in a.view.state), 'the number of a save is no matter of a window')
  assert.equal(Object.keys(a.ground!.areas).length, 1)
  const b = await open(); assert.deepEqual(b.ground, plain(w.ground.ground)); await change(); assert.deepEqual([a.got, b.got], [4, 1], 'another window that opens is no news for the first one')
  hole(w, x + 3, z + 2); await change(); for (const o of [a, b]) assert.deepEqual(o.ground, plain(w.ground.ground)); assert.deepEqual([a.got, b.got], [5, 2])
})
test('each window has the ground that he stands on, also when he went away and came back while another one or nobody looked', async t => {
  setGrow(growsIn('ground')); t.after(() => setGrow([]))
  const w = still(newDir(t)), { open, change } = await windowsOf(t, w), { x, z } = w.state, go = async (dx: number) => { w.state.x = x + dx; await change() }, right = (o: Page, why: string) => { assert.equal(Object.keys(o.ground!.areas).length, 1, why); assert.deepEqual(o.ground, plain(w.ground.ground), why) }
  hole(w, x + 3, z); hole(w, x + 803, z)
  await go(800); const first = await open(); await change(); right(first, 'at the second hole'); await first.close()
  await go(0); const second = await open(); right(second, 'it opens at home') // nobody looked while he went
  await go(800); right(second, 'he goes back to the hole that the closed window saw')
  const late = await open(); right(late, 'one more opens there'); await go(0); right(second, 'both are told'); right(late, 'both are told')
  await second.close(); hole(w, x + 3, z, 0.3); const again = await open(); right(again, 'a new contact gets all'); await change(); right(late, 'and the one that stayed gets the change')
})
test('his own eyes get all the ground with each look, also in a browser that is new', async t => {
  const w = world(t), seen: (Grounds | undefined)[] = [], eyes = new Eyes('', undefined, async (_, tell) => { const b = { close: async () => {}, kill: async () => {} }; tell(b); return { ...b, page: { evaluate: (async (_: unknown, v: View) => { seen.push(v.ground); return 'data:,aGk=' }) as never } } })
  hole(w, AT[0] + 3, AT[1]); const view = () => ({ now: w.now(), name: 'Bo', state: w.state, cost: null, ...w.ground })
  await eyes.see(view()); await eyes.see(view()); await eyes.close(); await eyes.see(view())
  assert.equal(seen.length, 3); for (const g of seen) assert.deepEqual(plain(g), plain(w.ground.ground)); assert.equal(Object.keys(seen[2]!.areas).length, 1)
})

test('what the hand of the owner puts on changed ground stands on it, not in the air and not under water', t => {
  const w = world(t), dir = newDir(t), hand = new Hand({ world: w, journal: new Journal(dir), dir, second: () => {} }), at = spot(12, 1, 2.2), j = { x: at[0] + 7, z: at[1] }, it = thing(w, 'box', { x: at[0], z: at[1] - 2, turn: 0 })
  w.grown.earth!.change(j.x, j.z, 4, w.now(), a => { const high = { ...a.high }; for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) high[`${Math.round(j.x * 2) + x - a.i * 384},${Math.round(j.z * 2) + z - a.j * 384}`] = 0.3; return { ...a, high } }) // a wide low table of earth
  well(w); Object.assign(w.state, { x: at[0] - 30, z: at[1] }); const r = hand.act({ act: 'move', of: `built:${it.id}`, x: j.x, z: j.z }); assert('done' in r, JSON.stringify(r))
  const now = w.state.built.find(i => i.id === it.id)!
  assert(Math.hypot(now.x - j.x, now.z - j.z) < 2, `it is on the earth: ${JSON.stringify([now.x, now.z, j, w.state.x, w.state.z])}`)
  assert(Math.abs(ground(now.x, now.z) - terrain().ground(now.x, now.z) - 0.3) < 0.02) // the one height that he, his eyes and the picture ask for it
})

test('a look back at an hour long ago shows the ground of that hour', t => {
  const dir = newDir(t), w = world(t, 'ground', dir), kept = () => ({ name: 'Bo', state: w.state, ...w.ground }) as View, past = new Past(dir, kept, v => outside(v as View), w)
  w.on('change', past.note)
  const high = (g?: Grounds) => Object.values(g?.areas ?? {}).map(a => a.high)
  go(t, w, { action: 'dig', idea: 'a hole' }); w.changed()
  const then = w.now(), was = structuredClone(high(w.ground.ground)); assert(was.length)
  t.mock.timers.tick(HOUR); go(t, w, 'hole'); w.changed()
  assert.notDeepEqual(high(w.ground.ground), was)
  assert.deepEqual(high(past.at(then)!.v.ground), was)
  assert.deepEqual(high(past.at(w.now())!.v.ground), high(w.ground.ground))
})

test('a way out and home again is no new ground for the record: what he left stays in it as it was', t => {
  const dir = newDir(t), w = world(t, 'ground', dir), kept = () => ({ name: 'Bo', state: w.state, ...w.ground }) as View, past = new Past(dir, kept, v => outside(v as View), w), size = () => readdirSync(join(dir, 'past')).reduce((n, f) => n + statSync(join(dir, 'past', f)).size, 0)
  const [x, z] = AT, e = w.grown.earth!, deep = (dx: number, r: number) => e.change(x + dx, z, r + 1, w.now(), a => dig(a, x + dx, z, r, 0.4).area), go = (dx: number) => { w.state.x = x + dx; past.note() }
  for (let i = 0; i < 6; i++) deep(20 + i * 12, 5); deep(800, 1); past.note() // a much dug home, and one hole far away
  const home = JSON.stringify(w.ground.ground!.areas).length, before = size(); assert(home > 20_000, `${home}`)
  for (let i = 0; i < 5; i++) { go(800); go(0) }
  assert(size() - before < 5000, `${size() - before} bytes for five ways, and the ground at home is ${home}`)
  for (const [k, a] of Object.entries(w.ground.ground!.areas)) assert.deepEqual(past.at(w.now())!.v.ground!.areas[k], plain(a))
  // What changes at home is written, and an area that is as the seed made it again is gone from the picture.
  const was = size(); deep(20, 6); past.note(); assert(size() > was); for (const [k, a] of Object.entries(w.ground.ground!.areas)) assert.deepEqual(past.at(w.now())!.v.ground!.areas[k], plain(a))
  go(800); const key = Object.keys(w.ground.ground!.areas)[0]!; e.change(x + 800, z, 3, w.now(), a => ({ ...a, high: {}, day: {} })); e.areas.change(x + 800, z, 3, a => ({ ...a, day: {} })); past.note()
  assert.equal(w.ground.ground!.areas[key], undefined); const g = past.at(w.now())!.v.ground!.areas; assert.equal(g[key], undefined); assert(Object.keys(g).length, 'home is still there')
  // The next day begins with what is round him, and not with all that he ever saw.
  t.mock.timers.setTime(w.now() + DAY); past.note(); assert.deepEqual(Object.keys(past.at(w.now())!.v.ground!.areas), []); go(0); assert.deepEqual(past.at(w.now())!.v.ground!.areas, plain(w.ground.ground!.areas))
})

/** Does the window draw open earth here, and no grass? */
function bareAt(w: World, x: number, z: number): boolean { const c = new Changes((a, b) => terrain().ground(a * STEP, b * STEP)); c.today = Math.floor(w.now() / DAY); for (const a of areas(w)) c.set(a); return c.growth(x, z, 0.9) === null || (c.growth(x, z, 0.9)?.small ?? 1) < 1 }

test('he wants to gather stones where only laid ones are: he hears that they are his, and none comes from nothing', t => {
  const w = world(t); heap(w, { 'flat stone': 20 })
  go(t, w, { action: 'lay', things: ['flat stones'], idea: 'a yard' }); go(t, w, 'yard')
  const j = jobs(w)[0]!; [w.state.x, w.state.z] = [j.x, j.z]; well(w)
  const rest = has(w)['flat stone'] ?? 0, n = pieces(w); if (rest) w.state.heaps = []
  const says = w.making.tries.gather('flat stones'); told.push(says)
  assert.match(says, /^There are no loose flat stones within reach\. The flat stones here lie in the ground, where you laid them\./)
  assert.equal(pieces(w), n); assert.equal(has(w)['flat stone'] ?? 0, 0); assert.equal(w.state.activity.kind, 'idle')
})

test('feet stand on the stones and the clods that are drawn, and the world calculates with the plain ground', t => {
  const w = world(t); heap(w, { 'flat stone': 30 }); go(t, w, { action: 'lay', things: ['flat stones'], idea: 'a yard' }); go(t, w, 'yard'); go(t, w, { action: 'heap up', things: ['earth'], idea: 'a heap of earth' })
  const c = new Changes((a, b) => terrain().ground(a * STEP, b * STEP)); for (const a of areas(w)) c.set(a)
  let under = 0, on = 0, most = 0; const j = jobs(w)[0]!
  for (let x = -3; x <= 3; x += 0.11) for (let z = -3; z <= 3; z += 0.11) {
    const p: Pt = [j.x + x, j.z + z], y = ground(...p) + c.feet(...p), sq = [Math.floor(p[0] / 4), Math.floor(p[1] / 4)] as const, stone = (c.covers(...sq) ? c.tile(...sq).laid : []).find(o => edgeOf(o.line, ...p) < -0.08)
    assert.equal(height(...p), ground(...p), 'the world has no feet in a picture')
    if (!stone) continue
    on++; const top = stone.base + (p[0] - stone.x) * stone.tilt[0] + (p[1] - stone.z) * stone.tilt[1]; under = Math.max(under, top - y); most = Math.max(most, top - ground(...p))
  }
  assert(on > 40); assert(most > 0.015, 'without this he would stand in the stone'); assert(under < 0.012, `${under}`)
})

test('bare earth for a fire: a small spot, soon done, and never a garden bed. Other work near a fire stays what it was', t => {
  const w = world(t), SPOT = 'You begin to take the grass off in a small round spot in front of you.', fresh = () => { w.state.activity = { kind: 'idle', start: w.now() } as State['activity'] }
  const says = (action: string, idea: string, things: string[] = [], on = 'ground') => { const r = w.making.tries.attempt({ action, things, on, idea }), a = w.state.activity; fresh(); return { r, hours: a.kind === 'try' ? (a.until - a.start) / HOUR : 0 } }
  const places: Pt[] = []
  for (let a = 0; a < 80; a++) { const p = spot(8 + (a % 8) * 3, -9 + Math.floor(a / 8) * 3, 2); if (places.every(o => Math.hypot(o[0] - p[0], o[1] - p[1]) > 3.8)) places.push(p) }
  for (const [action, idea, things] of [['dig', 'a bare patch of earth for a fire'], ['clear', 'a bare patch of earth for a fire'], ['dig', 'clear the ground for a fire place'], ['scrape', 'bare ground for the fire'], ['clear', '', ['a spot for a campfire']], ['clear', 'a bare place where I can make a fire and cook my fish near my home']] as [string, string, string[]?][]) {
    let r = '', hours = 0; do { const [x, z] = places.shift()!; Object.assign(w.state, { x, z }); ({ r, hours } = says(action, idea, things)) } while (/^The earth slides back/.test(r)) // on a steep side it does
    assert.equal(r, SPOT, `${action} ${idea}`); assert(hours > 0 && hours < 0.6, `${hours}`)
  }
  assert(!w.state.built.some(b => b.what === 'garden bed'))
  for (const [action, idea] of [['dig', 'a fire pit'], ['dig', 'a hole for the fire'], ['dig', 'a garden bed near the fire'], ['clear', 'the ashes from the fire place'], ['dig', 'roots near the fire'], ['dig', 'a place for my seeds'], ['clear', 'a place for fire wood'], ['clear', 'a place for my firewood'], ['clear', 'a bare spot, not for a fire'], ['dig', 'bare ground, no fire here, for a bed']]) { const [x, z] = spot(20, 5); Object.assign(w.state, { x, z }); assert.notEqual(says(action!, idea!).r, SPOT, idea) }
})
test('the spot for a fire is really bare earth when it is done', t => {
  const w = world(t); w.making.tries.attempt({ action: 'dig', things: [], on: 'ground', idea: 'a bare patch of earth for a fire' }); const a = w.state.activity; assert(a.kind === 'try' && a.then.earth); const { x, z } = a.then.earth, BARE = 'The grass is off in the small round spot, and the earth is bare there.'
  assert(!w.state.news.includes(BARE)); settle(t, w); assert(w.state.news.includes(BARE), 'he hears it when it is so'); Object.assign(w.state, { x, z }); assert.match(w.describe(true), /What you made in the ground here: the small open place \([^)]*\)\./); assert.doesNotMatch(w.describe(true), /only begun|half done|garden/)
  assert.equal(w.making.tries.attempt({ action: 'dig', things: [], on: 'ground', idea: 'a bare patch of earth for a fire' }), 'The earth is bare here already, where you opened the ground.')
})
