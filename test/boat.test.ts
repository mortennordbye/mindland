/** Rafts and boats, behind the flag: each step that he can see, what carries him, the way over the water and home, the danger, and that his life is safe on dry land in every file. */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { aboard, woodAt } from '../src/shared/aboard.ts'
import { faults } from '../src/server/faults.ts'
import { make } from '../src/server/making-tools.ts'
import type { Pets } from '../src/server/pets.ts'
import type { Boat } from '../src/server/boat.ts'
import { canWalk, deckOf, floatsAt, goes, isBoat, isCraftWord, isIsland, isRaft, landing, lift, PADDLE, roomRound, Sea, spare, speed, steps, type Craft } from '../src/shared/boat.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { STUFF, type Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked, ground, rocksNear, treesNear, WATER, waterNear, type Pt } from '../src/shared/land.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { wind, yearAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { beingAt } from '../src/shared/pets.ts'
import { poseAt } from '../src/shared/state.ts'
import { atWork } from '../src/shared/work.ts'
import * as THREE from 'three'
import { Boats } from '../src/web/boat.ts'
import { heap, LAND } from './home.ts'
import { stringsOf } from './texts.ts'

const BASE = 'drive,needs,pace,sense,matter,laws', ON = `${BASE},boat`
/** The first morning from this day on when the wind of the next hours is of this kind. */
const morning = (from: number, is: (w: number) => boolean, hours = 9) => { for (let d = 0; d < 400; d++) { const at = from + d * DAY + 9 * HOUR; if (Array.from({ length: hours }, (_, i) => wind(at + i * HOUR, { born: at })).every(is)) return at } throw new Error('no such day') }
const SUMMER = morning(Date.UTC(2027, 5, 1), w => w < 0.5), STORM = morning(Date.UTC(2027, 5, 1), w => w > 0.8, 3)
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-boat-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
/** A lake near the start of this land, the shore on one side of it, and the other shore. */
const LAKE = new Sea(149, -15.5), EDGE = [...LAKE.all()].flatMap(o => { const l = landing(o.at); return l ? [l] : [] })
const [SHORE, OTHER] = EDGE.flatMap(a => EDGE.map(b => [a, b, Math.hypot(a[0] - b[0], a[1] - b[1])] as const)).sort((a, b) => b[2] - a[2])[0]!.slice(0, 2) as [Pt, Pt]
function world(t: TestContext, grow = ON, dir = newDir(t), at: Pt | undefined = SHORE, now = SUMMER) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  setGrow(growsIn(grow))
  const w = new World(dir)
  t.after(() => { w.stop(); setGrow([]) })
  Object.assign(w.state, { seen: allSeen(), born: now }); if (at) Object.assign(w.state, { x: at[0], z: at[1] }); well(w)
  return w
}
const well = (w: World) => { Object.assign(w.state.body, { food: 95, water: 95, warm: 95, health: 100, fear: 0, hurt: 0, sick: 0, wet: 0, at: w.now() }); Object.assign(w.state, { ate: w.now(), drank: w.now(), slept: w.now(), woke: w.now(), relieved: w.now() }) }
const boat = (w: World) => w.grown.part('boat')! as unknown as Boat
const news = (w: World) => { const n = w.state.news.join(' '); w.state.news = []; return n }
/** Until he does nothing any more. */
const settle = (t: TestContext, w: World, most = 400) => { for (let i = 0; i < most && w.state.activity.kind !== 'idle'; i++) { t.mock.timers.tick(20_000); well(w) } assert.equal(w.state.activity.kind, 'idle') }
const act = (t: TestContext, w: World, action: string, things: string[], more: { on?: string; idea?: string; where?: string } = {}) => { well(w); w.state.news = []; const says = make(w, 'try', { action, things, ...more })!; settle(t, w); return `${says} ${news(w)}` }
const facts = (w: World) => boat(w).tell(w.state, w.now()).map(f => f.text)
const pass = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours * 6; i++) { t.mock.timers.tick(HOUR / 6); well(w) } }
const raft = (w: World, more: Partial<Craft> = {}, at: Pt = SHORE) => { const q = boat(w).water(at)!; return boat(w).add({ kind: 'logs', n: 5, tied: 5, hold: 1, soak: 0, x: q[0], z: q[1], turn: 0, ...more }) }
const events = (w: World) => w.state.events.map(e => e.text)

test('the rules: wood floats, three logs carry him, and wet wood lies deeper', () => {
  const logs = (n: number, soak = 0) => ({ kind: 'logs' as const, n, soak })
  assert.ok(spare(logs(1), 0) < 0 && spare(logs(3), 0) > 0 && spare(logs(3, 1), 0) < 0 && spare(logs(5), 6) > 0)
  assert.ok(deckOf(logs(5), 0) > deckOf(logs(5), 10) && deckOf(logs(5), 0) > deckOf(logs(5, 1), 0))
  assert.ok(lift({ kind: 'boat', n: 1, soak: 0 }) > lift(logs(3)))
  const v = (kind: 'logs' | 'boat', by: 'paws' | 'pole' | 'paddle') => speed({ kind, n: 5, soak: 0 }, by, 0)
  assert.ok(v('logs', 'paws') < v('logs', 'pole') && v('logs', 'pole') < v('boat', 'paddle') && v('boat', 'paddle') > 0.55)
  assert.ok(LAKE.size > 200 && Math.hypot(SHORE[0] - OTHER[0], SHORE[1] - OTHER[1]) > 15)
})

test('the whole way: from the first floating log to the far shore and home again', t => {
  const w = world(t)
  heap(w, { log: 5, vine: 8, rope: 2, pole: 1 })
  const says: string[] = [], say = (s: string) => { says.push(s); return s }
  say(facts(w).join(' '))
  assert.match(say(act(t, w, 'push', ['log'], { on: 'the water' })), /It floats/)
  assert.ok(facts(w).some(f => /does not sink/.test(f)), facts(w).join('|'))
  assert.match(say(act(t, w, 'climb', ['log'], { on: 'the log in the water' })), /rolls over/)
  assert.match(say(act(t, w, 'float', ['2 logs'])), /side by side/)
  assert.match(say(act(t, w, 'tie', ['3 logs', 'rope'], { idea: 'so that they stay together' })), /Two of the three/)
  assert.match(say(act(t, w, 'tie', ['logs', 'vine'], { idea: 'a raft' })), /carry you/)
  assert.ok(isRaft(boat(w).crafts[0]!) && events(w).includes('Made a raft'))
  say(facts(w).join(' '))
  const from: Pt = [w.state.x, w.state.z]
  assert.match(say(w.walkTo('the other shore')), /pole finds the ground/)
  t.mock.timers.tick(30_000)
  assert.ok(w.state.afloat && poseAt(w.state, w.now()).y > WATER, 'he stands on it')
  assert.ok(atWork(w.state, w.now())?.holds.long?.of === 'pole')
  say(facts(w).join(' ')); settle(t, w); say(news(w))
  assert.ok(!w.state.afloat && Math.hypot(w.state.x - from[0], w.state.z - from[1]) > 10, `${w.state.x},${w.state.z}`)
  assert.ok(events(w).some(e => e === 'Went over the water to the other shore'), events(w).join('|'))
  say(facts(w).join(' '))
  assert.match(say(act(t, w, 'pole', ['raft'], { on: 'the lake', idea: 'across to the other side' })), /pole/)
  assert.ok(Math.hypot(w.state.x - from[0], w.state.z - from[1]) < 8, 'he is home again')
  if (process.env.SHOW) console.log(says.join('\n'))
  for (const s of says) assert.ok(isFact(s.replace(/\?|"/g, '')) || !/\d|undefined|null|NaN/.test(s), s)
})

const POLE: Have = { pole: 1 }
/** He is out on the water of the lake, and nothing moves him. */
function out(t: TestContext, w: World) { w.walkTo('out on the lake'); settle(t, w); assert.ok(w.state.afloat && !w.state.afloat.land, events(w).slice(-3).join('|')); w.state.news = [] }
const file = (dir: string) => JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as World['state']
const dry = (p: { x: number; z: number }) => !blocked(p.x, p.z) && ground(p.x, p.z) > WATER - 0.2

test('every file says that he stands on dry land, and a short stop leaves him on the water', t => {
  const dir = newDir(t), w = world(t, ON, dir); raft(w); heap(w, POLE)
  w.walkTo('out on the lake')
  let wet = 0
  for (let i = 0; i < 60; i++) { t.mock.timers.tick(15_000); well(w); w.save(); const f = file(dir); assert.ok(dry(f), `${f.x},${f.z}`); if (w.state.afloat) { wet++; assert.equal(f.activity.kind, 'idle'); assert.ok(Math.hypot(f.x - SHORE[0], f.z - SHORE[1]) < 4) } }
  assert.ok(wet > 20)
  const at = [w.state.x, w.state.z]; w.save(); w.stop()
  const b = new World(dir); t.after(() => b.stop())
  assert.ok(b.state.afloat, 'on the water still'); assert.deepEqual([b.state.x, b.state.z], at); assert.ok(poseAt(b.state, b.now()).y > WATER - 0.05)
  assert.match(b.walkTo('the shore'), /raft goes on/); settle(t, b); assert.ok(!b.state.afloat && dry(b.state))
})

test('a stop in the middle of the way: he goes on from there', t => {
  const dir = newDir(t), w = world(t, ON, dir); raft(w); heap(w, POLE)
  w.walkTo('the other shore'); t.mock.timers.tick(25_000)
  assert.ok(w.state.afloat && w.state.activity.kind === 'walk'); w.save(); w.stop()
  const b = new World(dir); t.after(() => b.stop())
  assert.equal(b.state.activity.kind, 'walk'); settle(t, b)
  assert.ok(!b.state.afloat && dry(b.state) && Math.hypot(b.state.x - SHORE[0], b.state.z - SHORE[1]) > 10)
})

test('the program is off for a night: he is on dry land, and the raft too', t => {
  const dir = newDir(t), w = world(t, ON, dir); raft(w); heap(w, POLE); out(t, w); w.save(); w.stop()
  t.mock.timers.tick(9 * HOUR)
  const b = new World(dir); t.after(() => b.stop())
  assert.ok(!b.state.afloat && dry(b.state)); const c = boat(b).crafts[0]!
  assert.ok(Math.hypot(c.x - SHORE[0], c.z - SHORE[1]) < 7, 'it lies where he set out')
})

test('off, and an older program that lived on: he stands on the shore, and what lay on the raft lies there', t => {
  const dir = newDir(t), w = world(t, ON, dir); raft(w); heap(w, { pole: 1, berries: 6 })
  assert.match(act(t, w, 'put', ['6 berries'], { on: 'the raft' }), /lie on the raft/)
  out(t, w); assert.equal(w.state.heaps.filter(h => h.has.berries).length, 1); w.save(); w.stop()
  setGrow(growsIn(BASE))
  const b = new World(dir); assert.ok(!('afloat' in b.state) && dry(b.state)); assert.ok(b.making.tries.have().berries, 'he can reach them')
  b.walk(30, 3); t.mock.timers.tick(HOUR / 4); b.save(); b.stop(); assert.ok(existsSync(join(dir, 'boat.json')))
  setGrow(growsIn(ON))
  const c = new World(dir); t.after(() => c.stop()); assert.ok(!c.state.afloat && dry(c.state)); const r = boat(c).crafts[0]!
  assert.ok(Math.hypot(r.x - SHORE[0], r.z - SHORE[1]) < 7 && goes(r), 'it is there again')
  // An older program keeps the field that it does not know, and the time of his body went on.
  Object.assign(c.state, { x: SHORE[0], z: SHORE[1] }); heap(c, POLE); out(t, c); c.save(); c.stop()
  const f = file(dir); f.body.at += 1000; f.x += 0.5; writeFileSync(join(dir, 'world.json'), JSON.stringify(f))
  const d = new World(dir); t.after(() => d.stop()); assert.ok(!d.state.afloat); assert.equal(d.state.x, f.x)
})

test('a broken file, or no file of the rafts: he is on dry land', t => {
  for (const bad of ['{', '{"v":1,"all":[{"id":"r1","kind":"ship"}]}', undefined]) {
    const dir = newDir(t), w = world(t, ON, dir); raft(w); heap(w, POLE); out(t, w); w.save(); w.stop()
    if (bad === undefined) rmSync(join(dir, 'boat.json')); else writeFileSync(join(dir, 'boat.json'), bad)
    const b = new World(dir); assert.ok(!b.state.afloat && dry(b.state)); b.stop(); t.mock.timers.reset()
  }
})

test('he dies out there: he lies on dry land, and what he had is with him', t => {
  const dir = newDir(t), w = world(t, ON, dir); raft(w); heap(w, POLE); out(t, w)
  Object.assign(w.state.body, { food: 0, water: 0, health: 0, fade: 1, at: w.now() })
  t.mock.timers.tick(HOUR / 3)
  assert.ok(w.state.died); assert.ok(!w.state.afloat && dry(w.state)); assert.ok(dry(file(dir)))
})

test('sleep out there: he comes to the shore first', t => {
  const w = world(t); raft(w); heap(w, POLE); out(t, w); w.state.woke = w.now() - 23 * HOUR
  w.sleep(); assert.equal(w.state.activity.kind, 'sleep'); assert.ok(!w.state.afloat && dry(w.state))
})

test('waves: he sees them first, and after a fall the wood brings him to the shore', t => {
  const w = world(t, ON, undefined, SHORE, STORM); raft(w, { hold: 0.05, tied: 5 }); heap(w, POLE)
  assert.ok(facts(w).some(f => /gaps as wide/.test(f)) && facts(w).some(f => /High waves/.test(f)), facts(w).join('|'))
  Object.assign(boat(w).crafts[0]!, { hold: 0.2 })
  w.walkTo('the other shore'); settle(t, w)
  assert.ok(w.state.afloat, `the first sign is only a sign: ${events(w).slice(-4)}`); assert.match(news(w), /wave|rope/)
  boat(w).luck = () => 0
  w.walkTo('the other shore'); for (let i = 0; i < 40 && !events(w).includes('Fell into the water'); i++) t.mock.timers.tick(20_000)
  assert.ok(events(w).includes('Fell into the water')); assert.ok(w.state.body.wet > 0.7 && w.state.body.warm < 90 && w.state.body.health > 90); assert.match(news(w), /arms round the wood/)
  for (let i = 0; i < 200 && w.state.afloat; i++) t.mock.timers.tick(20_000)
  assert.ok(!w.state.afloat && dry(w.state) && !w.state.died && events(w).includes('Came out of the water')); assert.equal(boat(w).crafts[0]!.tied, 0, 'only logs are left')
})

test('too much on it: the water comes over the logs, and he sees it', t => {
  const w = world(t); raft(w, { n: 3, tied: 3 }); heap(w, { pole: 1, stone: 6 })
  const says = act(t, w, 'put', ['6 stones'], { on: 'the raft' }); assert.match(says, /take (them|it) off again|water comes over/)
  w.state.carry = { stone: { n: 5, old: 0, wet: 0 } }
  w.walkTo('out on the lake'); settle(t, w); assert.ok([...facts(w), news(w)].some(f => /[Ww]ater (comes|runs) over/.test(f)), facts(w).join('|'))
})

test('ice in winter: it stands fast, and the shore stays', t => {
  const at = morning(Date.UTC(2027, 5, 1) + 39 * DAY, w => w < 0.6), w = world(t); raft(w); heap(w, POLE); w.state.born = w.now() - 41 * DAY; well(w)
  assert.ok(yearAt(w.now(), w.state).snow > 0.6 && at > 0); assert.match(w.walkTo('the other shore'), /ice/i); assert.ok(!w.state.afloat)
  assert.ok(facts(w).some(f => /ice/.test(f)))
})

const ISLE: Pt = [-553, -374.5]
function atIsle(t: TestContext, dir = newDir(t), grow = ON) { const sea = new Sea(ISLE[0], ISLE[1] - 5), l = [...sea.all()].sort((a, b) => a.so - b.so).flatMap(o => { const p = landing(o.at); return p && Math.hypot(p[0] - ISLE[0], p[1] - ISLE[1]) > 14 ? [p] : [] })[0]!, w = world(t, grow, dir, l); raft(w, {}, l); heap(w, POLE); return { w, dir, from: l } }
test('an island that the land has: he goes there, sleeps there and comes home, and no raft is needed for it', t => {
  const { w, dir, from } = atIsle(t)
  assert.ok(facts(w).some(f => /piece of land/.test(f)), facts(w).join('|')); assert.match(w.walkTo('the island'), /way to the island/); settle(t, w)
  assert.ok(w.state.afloat?.land && dry(w.state)); assert.ok(facts(w).some(f => /water on all sides/i.test(f))); const at = [w.state.x, w.state.z]
  w.save(); assert.ok(Math.hypot(file(dir).x - from[0], file(dir).z - from[1]) < 4, 'the file says: the shore'); w.stop()
  const b = new World(dir); t.after(() => b.stop()); assert.deepEqual([b.state.x, b.state.z], at)
  b.walk(90, 2); settle(t, b); assert.ok(b.state.afloat?.land, 'he can walk about there')
  boat(b).set({ v: 1, made: 1, all: [] }) // it is gone, whatever took it
  assert.match(b.walkTo('the other shore'), /arms round the wood/); for (let i = 0; i < 300 && b.state.afloat; i++) { t.mock.timers.tick(20_000); well(b) }
  assert.ok(!b.state.afloat && dry(b.state))
})

test('it stays where he leaves it when a rope holds it, and else the wind takes it', t => {
  const w = world(t, ON, undefined, SHORE, STORM), c = raft(w); heap(w, { rope: 1 })
  assert.match(act(t, w, 'tie', ['rope', 'raft'], { on: 'a root at the shore' }), /holds|stays/)
  const o = LAND.at; Object.assign(w.state, { x: o[0], z: o[1] }); pass(t, w, 4)
  assert.ok(Math.hypot(boat(w).crafts[0]!.x - c.x, boat(w).crafts[0]!.z - c.z) < 0.01)
  boat(w).change(boat(w).crafts[0]!, { moored: undefined }); boat(w).sailing.blown = (p, now) => ({ vx: 0.01, vz: 0, from: now, until: now + HOUR }); pass(t, w, 3)
  assert.ok(boat(w).crafts[0]!.x > c.x + 5, 'it is gone from there'); Object.assign(w.state, { x: SHORE[0], z: SHORE[1] })
  assert.ok(facts(w).some(f => /not (where|at the shore where) you left it/.test(f)), facts(w).join('|'))
})

test('he fishes from the raft, and a day has an end', t => {
  const w = world(t); raft(w); heap(w, { pole: 1, spear: 1 }); w.pickUp('spear'); out(t, w)
  let n = 0; const all: string[] = []
  for (let i = 0; i < 12; i++) { const says = make(w, 'gather', { what: 'fish' })!; all.push(says); assert.equal(w.state.activity.kind, 'try'); assert.ok(atWork(w.state, w.now())?.sit); settle(t, w) }
  n = events(w).filter(e => e === 'Caught a fish').length; assert.ok(n >= 1 && n < 9, `${n}`); assert.ok(w.making.tries.have().fish, all.join('|'))
})

test('a boat: fire and a sharp stone, day after day, and then a paddle', t => {
  const w = world(t); heap(w, { log: 1, 'sharp stone': 2, board: 1 }); const says: string[] = [], [x, z] = [w.state.x, w.state.z]
  says.push(act(t, w, 'burn', ['log'], { idea: 'hollow it out for a canoe' })); assert.match(says[0]!, /no fire/)
  const fire = () => { w.state.fires = [{ id: 'f1', x: x + 1, z, until: w.now() + 9 * HOUR }] }
  let rounds = 0
  for (; rounds < 14 && !boat(w).crafts.some(isBoat); rounds++) { fire(); says.push(act(t, w, 'burn', ['log'], { on: 'the log', idea: 'hollow it out for a canoe' })); says.push(facts(w).join(' ')); says.push(act(t, w, 'scrape', ['sharp stone'], { on: 'the black wood of the log', idea: 'a hollow log' })) }
  assert.ok(boat(w).crafts.some(isBoat), says.join('\n')); assert.ok(rounds >= 4 && rounds < 9, `${rounds}`)
  assert.match(act(t, w, 'cut', ['board', 'sharp stone'], { idea: 'a paddle' }), /paddle/); const paddle = w.grown.matters!.matter.byIs(PADDLE.is)!; assert.ok(w.making.tries.have()[paddle.id])
  assert.match(act(t, w, 'push', ['boat'], { on: 'the water' }), /floats high/)
  assert.match(w.walkTo('the other shore'), /paddle/); t.mock.timers.tick(20_000); assert.equal(atWork(w.state, w.now())?.holds.long?.of, 'paddle'); settle(t, w); assert.ok(!w.state.afloat && events(w).some(e => /over the water/.test(e)))
  if (process.env.SHOW) console.log(says.join('\n'))
})

test('the land is the same with it and without it', () => {
  const list = () => [[...LAND.at], [-553, -374], [2400, 1900], [-5100, 800]].map(([x, z]) => [treesNear(x!, z!, 70), rocksNear(x!, z!, 70), sourcesNear([x!, z!], 70), Array.from({ length: 900 }, (_, i) => ground(x! + (i % 30) * 4 - 60, z! + Math.floor(i / 30) * 4 - 60))])
  setGrow(growsIn(BASE)); const off = JSON.stringify(list()); setGrow(growsIn(ON)); assert.equal(JSON.stringify(list()), off); setGrow([])
  // A piece of land that is made stays as it is in this process, so the list alone would not see a change. No file asks for the word.
  const src = new URL('../src/', import.meta.url), asks = (readdirSync(src, { recursive: true }) as string[]).filter(f => f.endsWith('.ts') && /grows\(['"]boat['"]\)/.test(readFileSync(new URL(f, src), 'utf8'))); assert.deepEqual(asks, [])
})

test('without the word nothing of it is there', t => {
  const dir = newDir(t), w = world(t, BASE, dir); heap(w, { log: 3, rope: 2 })
  act(t, w, 'push', ['log'], { on: 'the water' }); w.save(); assert.ok(!existsSync(join(dir, 'boat.json')) && !('afloat' in file(dir)) && !w.next.next?.boat)
  assert.throws(() => growsIn('boat'))
})

test('an island: the raft goes away from it, and he still comes home', t => {
  const { w } = atIsle(t); w.walkTo('the island'); settle(t, w); assert.ok(w.state.afloat?.isle)
  act(t, w, 'float', ['raft'], { on: 'the water' }); pass(t, w, 2); assert.ok(facts(w).some(f => /Nothing holds the raft/.test(f)))
  const c = boat(w).crafts[0]!; boat(w).change(c, { x: c.x + 60, z: c.z + 30, up: undefined }); pass(t, w, 1)
  assert.ok(facts(w).some(f => /grey log lies in the water/.test(f)), facts(w).join('|')); assert.ok(!facts(w).some(f => /Your log/.test(f)))
  for (const words of [() => w.walkTo('the mainland'), () => make(w, 'try', { action: 'float', things: ['log'], idea: 'cross the water' })!]) {
    const s = structuredClone(w.state); assert.match(words(), /arms round the wood/); t.mock.timers.tick(20_000); assert.ok(w.state.body.wet > 0.8, 'he is in the water himself')
    for (let i = 0; i < 300 && w.state.afloat; i++) { t.mock.timers.tick(20_000); well(w) }
    assert.ok(!w.state.afloat && dry(w.state)); w.state = { ...s, body: w.state.body }
  }
})
test('land that hangs together is no island, also at its very edge', () => {
  assert.deepEqual(EDGE.filter(l => isIsland(l)), [])
  const sea = new Sea(ISLE[0], ISLE[1] - 5), all = [...sea.all()].flatMap(o => { const l = landing(o.at); return l ? [l] : [] })
  assert.ok(all.some(l => isIsland(l)) && all.filter(l => isIsland(l)).every(l => !canWalk(SHORE, l)))
  assert.ok(all.filter((_, i) => i % 40 === 0 && !isIsland(all[i]!)).every(l => roomRound(l) > 5000))
})
test('steps to one side end at the water, and no way goes on for ever', t => {
  const w = world(t); raft(w); heap(w, POLE)
  for (const m of [5, 12, 20, 60]) { Object.assign(w.state, { x: SHORE[0], z: SHORE[1], heading: Math.atan2(OTHER[0] - SHORE[0], OTHER[1] - SHORE[1]) }); w.walk(0, m); settle(t, w); assert.ok(!w.state.afloat) }
  assert.ok(!events(w).some(e => /over the water/.test(e)))
  Object.assign(w.state, { x: SHORE[0], z: SHORE[1] }); w.walkTo('out on the lake'); settle(t, w); w.walk(0, 14); settle(t, w); assert.ok(events(w).filter(e => /over the water/.test(e)).length < 2)
  // A place to which he can walk, also when the way round is long.
  Object.assign(w.state, { x: SHORE[0], z: SHORE[1] }); delete w.state.afloat; assert.ok(canWalk(SHORE, LAND.at) && canWalk(SHORE, OTHER)); w.goTo(LAND.at, 'home'); assert.ok(w.state.activity.kind === 'walk' && !w.state.activity.trip)
})
test('nothing of his is lost: a key out there, a vine at the shore, the logs of the raft', t => {
  const w = world(t); raft(w); heap(w, { pole: 1, vine: 1 })
  w.state.items = [...w.state.items, { id: 'k1', name: 'old key', x: SHORE[0], z: SHORE[1], mine: true } as (typeof w.state.items)[number]]
  assert.match(act(t, w, 'tie', ['raft', 'vine'], { on: 'a root at the shore' }), /stays/); assert.ok(!w.making.tries.have().vine)
  w.pickUp('old key'); out(t, w); assert.match(w.putDown(), /take it up again/); assert.equal(w.state.holding, 'k1'); w.walkTo('the shore'); settle(t, w); assert.equal(w.state.holding, 'k1')
  const has = [w.state.carry, ...w.state.heaps.map(h => h.has)]; assert.equal(has.reduce((n, h) => n + (h.vine?.n ?? 0), 0), 1); assert.ok(!has.some(h => h.rope))
  assert.match(make(w, 'take_apart', { thing: 'raft' })!, /Five logs lie beside you/); settle(t, w); assert.equal(boat(w).crafts.length, 0); assert.equal(w.state.heaps.reduce((n, h) => n + (h.has.log?.n ?? 0), 0), 5); assert.ok(w.state.heaps.every(h => !h.in))
})
test('that part of the program breaks while he is out: he stands on the shore', t => {
  const w = world(t); raft(w); heap(w, POLE); out(t, w); const was = faults.goOn, log = t.mock.method(console, 'error', () => {}); faults.goOn = true
  try { boat(w).sailing.pulse = () => { throw new Error('a test') }; for (let i = 0; i < 6; i++) t.mock.timers.tick(HOUR / 6); assert.ok(!w.state.afloat && dry(w.state)) } finally { faults.goOn = was; log.mock.restore() }
})
test('to the raft and off it he never goes under the wood', t => {
  const w = world(t); raft(w); heap(w, POLE); w.walkTo('the other shore'); const a = w.state.activity; assert.ok(a.kind === 'walk' && a.trip && !w.state.afloat)
  const c = boat(w).crafts[0]!, floor = WATER + 0.02
  for (let ms = 0; ms < 20_000 && !w.state.afloat; ms += 100) { const p = poseAt(w.state, w.now()), off = Math.hypot(p.x - c.x, p.z - c.z); assert.ok(p.y >= WATER - 0.29 && (off > 0.7 || p.y > floor), `${off} ${p.y - WATER}`); t.mock.timers.tick(100) }
  assert.ok(w.state.afloat); assert.ok(steps(WATER - 1, 0) > floor && steps(WATER - 1, 3) < WATER - 0.2 && steps(WATER + 0.5, 3) === WATER + 0.5)
})
test('he turns round in the middle of a way, and goes on from there', t => {
  const w = world(t); raft(w); heap(w, POLE); w.walkTo('the other shore'); for (let i = 0; i < 400 && !(w.state.afloat && poseAt(w.state, w.now()).x > SHORE[0] + 8); i++) t.mock.timers.tick(500)
  const was = poseAt(w.state, w.now()); w.walkTo('the shore'); const is = poseAt(w.state, w.now()); assert.ok(Math.hypot(was.x - is.x, was.z - is.z) < 0.1); settle(t, w); assert.ok(!w.state.afloat && dry(w.state))
})
test('the cart that he pulls stays on the shore', t => {
  const w = world(t, `${ON},cart`), s = w.state; raft(w); heap(w, POLE)
  s.built = [...s.built, { id: 'b9', what: 'own', name: 'cart', x: s.x - 1, z: s.z - 1, turn: s.heading, craft: 0.7, at: w.now(), left: 0, wear: 0, work: 1, how: 'tie', haul: 'cart', mix: { body: { of: 'pole', n: 9, has: 9, need: 9, fit: 0.75, parts: { pole: 5, vine: 2 } } } } as (typeof s.built)[number]]
  const says = w.making.tries.attempt({ action: 'pull', things: ['cart'] } as never); assert.ok(w.grown.by('cart', c => c.pulls), String(says)); settle(t, w); assert.match(w.walkTo('the other shore'), /^You let go\. The cart stands beside you\. You push the raft/)
  assert.ok(!w.grown.by('cart', c => c.pulls)); settle(t, w); const b = w.state.built.find(b => b.id === 'b9')!; assert.ok(Math.hypot(b.x - SHORE[0], b.z - SHORE[1]) < 4 && Math.hypot(w.state.x - SHORE[0], w.state.z - SHORE[1]) > 20)
})
test('the paddle goes into the water beside the raft and never through its logs', t => {
  const w = world(t), kind = w.grown.matters!.matter.add(PADDLE, w.now())!; raft(w); heap(w, { [kind.id]: 1 }); w.walkTo('the other shore'); for (let i = 0; i < 100 && !w.state.afloat; i++) t.mock.timers.tick(500)
  assert.ok(w.state.afloat?.wide); const a = w.state.activity; assert.ok(a.kind === 'walk' && a.trip?.by === 'paddle')
  for (let ms = 0; ms < 10_400; ms += 200) { const at = w.now() + ms, p = poseAt(w.state, at), d = aboard(w.state, at)!.holds.long!, wood = woodAt(w.state, 'logs', 5), side = (d.from[0] - p.x) * Math.cos(p.heading) - (d.from[2] - p.z) * Math.sin(p.heading); assert.ok(side > wood.side + (5 * 0.21) / 2, `${side}`) }
})
test('what he hears is true in ice, in fog and beside his logs', t => {
  const w = world(t); heap(w, { log: 2 }); const h = w.state.heaps.at(-1)!, wet = waterNear(SHORE[0], SHORE[1], 3)!, off = Math.hypot(wet[0] - SHORE[0], wet[1] - SHORE[1]) || 1
  Object.assign(h, { x: wet[0], z: wet[1] }); assert.ok(facts(w).some(f => /its end touches/.test(f)))
  Object.assign(h, { x: SHORE[0] - (2.6 * (wet[0] - SHORE[0])) / off, z: SHORE[1] - (2.6 * (wet[1] - SHORE[1])) / off }); if (!waterNear(h.x, h.z, 0.9)) assert.ok(!facts(w).some(f => /its end touches/.test(f)))
  w.state.heaps = []; w.state.carry = { log: { n: 1, old: 0, wet: 0 } }; assert.ok(!facts(w).some(f => /its end touches/.test(f)), 'it lies on his shoulder')
  w.state.carry = {}; raft(w); w.state.born = w.now() - 41 * DAY; well(w); assert.ok(facts(w).some(f => /ice/.test(f)) && !facts(w).some(f => /each wave|carries your weight/.test(f)), facts(w).join('|'))
})

type Said = [name: string, input: Record<string, unknown>]
const T = (action: string, things: string[], on?: string, idea?: string): Said => ['try', { action, things, ...(on && { on }), ...(idea && { idea }) }]
/** What he did at the water before there were rafts. A raft lies beside him, and the answer is the same as without the word. */
const OLD: Said[] = [
  T('float', ['bark'], 'the water', 'a little boat'), T('throw', ['stone'], 'the lake'), T('throw', ['flat stone'], 'the water', 'let it jump over the water'), T('float', ['leaves'], 'the water'), T('float', ['stick'], 'the stream'), T('wash', ['berries'], 'the water'),
  T('press', ['clay'], 'the shore', 'a pot'), T('dig', ['digging stick'], 'the shore'), T('tie', ['3 sticks', 'vine'], undefined, 'a frame'), T('tie', ['4 poles', 'rope'], undefined, 'a frame for a hut'), T('weave', ['vine'], undefined, 'a rope'), T('weave', ['8 sticks'], 'the water', 'a trap for fish'),
  T('cut', ['log', 'sharp stone'], undefined, 'boards'), T('hit', ['stone'], 'flat stone', 'a sharp stone'), T('stack', ['stones'], 'the shore', 'a tower'), T('burn', ['log'], undefined, 'keep the fire alive'), T('burn', ['sticks', 'leaves'], undefined, 'a fire'), T('rub', ['2 sticks'], undefined, 'make fire'),
  T('spread', ['leaves'], undefined, 'a bed'), T('hang', ['vine'], 'a branch'), T('dry', ['berries'], 'a flat stone'), T('cook', ['berries'], 'the fire'), T('lean', ['log'], 'the tree', 'a seat'), T('press', ['log'], 'the ground', 'a post'), T('cut', ['stick', 'sharp stone'], undefined, 'a spear'), T('cut', ['board', 'sharp stone'], undefined, 'a smooth table'),
  T('blow', ['leaves']), T('roll', ['stone'], 'the slope'), T('plant', ['seeds'], 'the ground'), T('hit', ['log', 'stone'], undefined, 'small pieces for the fire'), T('tie', ['rope', 'stick'], 'the tree', 'a swing'), T('float', ['berries'], 'the pot', 'a soup'), T('use', ['spear'], 'the fish in the water'), T('hit', ['spear'], 'the fish'),
  T('look', ['old boat']), T('open', ['old boat']), T('put', ['stones'], 'the old boat'), ['gather', { what: 'fish' }], ['gather', { what: 'sticks' }], ['gather', { what: 'reeds' }], ['gather', { what: 'log' }],
]
test('what he did at the water before keeps its answer, with a raft beside him', t => {
  const run = (grow: string, [name, input]: Said) => { const w = world(t, grow); try { heap(w, { log: 3, stick: 9, bark: 2, stone: 5, 'flat stone': 2, vine: 5, rope: 2, pole: 4, leaves: 4, clay: 4, berries: 5, 'sharp stone': 1, board: 2, seeds: 2, spear: 1 }); if (grow === ON) raft(w); try { return make(w, name, structuredClone(input)) } catch (e) { return String(e) } } finally { w.stop(); t.mock.timers.reset() } }
  assert.ok(OLD.length >= 40)
  const other = OLD.flatMap(o => { const a = run(BASE, o), b = run(ON, o); return a === b ? [] : [`${JSON.stringify(o)}\n  ${a}\n  ${b}`] })
  assert.deepEqual(other, [])
})
/** The same acts with logs that float beside him, and with a log that he began to hollow: he means the other wood. */
const WOOD: Said[] = [
  T('use', ['log'], 'the water', 'soak it'), T('burn', ['log'], 'the fire'), T('burn', ['log'], undefined, 'glowing coals for the night'), T('stack', ['3 logs'], 'the shore', 'a pile of wood'), T('roll', ['log'], undefined, 'roll it home'), T('press', ['log'], 'the water', 'a dam that holds the water'), T('stack', ['logs', 'stones'], 'the stream', 'a dam'), T('spread', ['logs'], 'the stream', 'a bridge'),
  T('cut', ['log', 'sharp stone']), T('cut', ['log', 'sharp stone'], undefined, 'a bowl'), T('cut', ['log', 'sharp stone'], undefined, 'a hollow to keep water in'), T('cut', ['log', 'sharp stone'], undefined, 'a trough for water'), T('dig', ['log'], undefined, 'look for beetles inside the log'), T('hit', ['log', 'stone']), T('rub', ['log', 'sharp stone'], undefined, 'smooth'), T('rub', ['stick'], 'the log', 'make fire'),
  T('press', ['log'], 'the ground', 'a post of the house'), T('use', ['log'], undefined, 'sit on it'), T('use', ['log'], 'the shore', 'a seat by the water'), T('use', ['log'], undefined, 'cross the stream'), T('use', ['rope'], 'the log', 'pull it home'), T('tie', ['rope', 'log'], undefined, 'drag it home'), T('lean', ['log'], 'the shore', 'a seat to look over the lake'), T('tie', ['3 logs', 'rope'], undefined, 'a bench'), T('spread', ['2 logs'], 'the ground', 'a floor'),
]
test('another log beside him is still wood for all that it was good for', t => {
  const run = (grow: string, [name, input]: Said, more?: Partial<Craft>) => { const w = world(t, grow); try { heap(w, { log: 4, stick: 9, stone: 5, vine: 5, rope: 2, pole: 4, 'sharp stone': 1, board: 2 }); w.state.fires = [{ id: 'f', x: SHORE[0] + 1, z: SHORE[1], until: w.now() + 5 * HOUR }]; if (more) raft(w, more); return make(w, name, structuredClone(input)) } finally { w.stop(); t.mock.timers.reset() } }
  const other = WOOD.flatMap(o => { const a = run(BASE, o); return ([{ n: 1, tied: 0 }, {}, { kind: 'boat', n: 1, tied: 0, hollow: 0.3, up: true, x: SHORE[0] + 0.8, z: SHORE[1] + 0.4 }] as Partial<Craft>[]).flatMap(c => { const b = run(ON, o, c); return a === b ? [] : [`${JSON.stringify([o, c])}\n  ${a}\n  ${b}`] }) })
  assert.deepEqual(other, [])
})
test('a place that he can walk to is on the land, and only the other side of the water is behind it', t => {
  const w = world(t); raft(w); heap(w, POLE)
  for (const to of ['the other side of the hill', 'the far side of the meadow', 'the other side of the tree', 'the other side of the stream', 'across the stream', 'out to the meadow', 'out into the forest', 'to the water', 'along the shore', 'the shore', 'the lake']) { w.walkTo(to); assert.ok(!(w.state.activity.kind === 'walk' && w.state.activity.trip), to); w.state.activity = { kind: 'idle' }; Object.assign(w.state, { x: SHORE[0], z: SHORE[1] }) }
  for (const input of [{ action: 'cross', things: [], on: 'the ford' }, { action: 'cross', things: ['stream'] }, { action: 'cross', things: ['bridge'] }]) { make(w, 'try', input); assert.notEqual(w.state.activity.kind, 'walk') }
  for (const to of ['the other shore', 'the other side of the lake', 'across the lake', 'onto the raft', 'the middle of the lake']) { assert.match(w.walkTo(to), /You push the raft away/, to); settle(t, w); w.state.news = []; if (w.state.afloat) { w.walkTo('the shore'); settle(t, w) } const c = boat(w).crafts[0]!, q = boat(w).water(SHORE)!; boat(w).change(c, { x: q[0], z: q[1] }); Object.assign(w.state, { x: SHORE[0], z: SHORE[1] }) }
})
/** New words: what he says, what there is, and what comes of it. */
const NEW: [Said, 'logs' | 'two' | 'raft' | 'boat' | 'up' | 'begun' | 'none', RegExp][] = [
  [T('push', ['log'], 'into the water'), 'none', /It floats/], [T('float', ['log']), 'none', /It floats/], [T('roll', ['the log'], 'the lake'), 'none', /It floats/], [T('put', ['2 logs'], 'the water'), 'none', /They float/], [T('throw', ['1 log'], 'the water', 'see if it floats'), 'none', /It floats/],
  [T('tie', ['logs', 'rope']), 'logs', /pull until they lie close/], [T('build', ['5 logs', '4 vines'], undefined, 'a raft'), 'none', /5|five logs into the water/i], [T('tie', ['5 logs', 'rope'], undefined, 'a raft to cross the lake'), 'none', /into the water/], [T('bind', ['the logs', 'vine'], 'the water'), 'logs', /pull until/], [T('make', ['logs', 'rope', '2 poles'], undefined, 'raft'), 'logs', /two poles across/],
  [T('weave', ['vine'], 'the logs', 'hold the logs together'), 'logs', /pull until/], [T('mend', ['raft', 'rope']), 'raft', /ropes|tight/], [T('tie', ['raft', 'rope'], 'a tree'), 'raft', /root at the shore/], [T('moor', ['raft']), 'raft', /root at the shore/], [T('pull', ['raft'], 'ashore'), 'raft', /comes up on the shore/], [T('drag', ['the raft'], 'out of the water'), 'raft', /comes up on the shore/], [T('push', ['raft'], 'the water'), 'up', /over the edge of the shore/], [T('launch', ['raft']), 'up', /over the edge/],
  [T('paddle', ['raft'], 'the lake'), 'raft', /on the way to/], [T('row', [], 'across the lake'), 'raft', /other shore/], [T('pole', ['raft'], 'the other shore'), 'raft', /other shore/], [T('sail', ['raft'], undefined, 'out on the lake'), 'raft', /open water/], [T('cross', ['lake']), 'raft', /other shore/], [T('use', ['raft', 'pole'], undefined, 'go to the other side of the lake'), 'raft', /other shore/], [T('float', ['raft'], 'across the lake'), 'raft', /other shore/], [T('ride', ['raft']), 'raft', /on the way to/], [T('stand', ['raft']), 'raft', /on the way to/], [T('use', ['spear', 'raft'], undefined, 'fish from the raft'), 'raft', /open water/], [T('go', ['raft'], 'along the shore'), 'raft', /along the shore/],
  [T('dig', ['log', 'sharp stone'], undefined, 'hollow out the log'), 'none', /fresh wood/], [T('cut', ['log', 'sharp stone'], undefined, 'a canoe'), 'none', /fresh wood/], [T('hollow', ['log', 'sharp stone']), 'none', /fresh wood/], [T('burn', ['log'], undefined, 'hollow it for a boat'), 'none', /red coals/], [T('scrape', ['sharp stone'], 'the log'), 'begun', /scrape/], [T('cut', ['the hollow log', 'sharp stone']), 'begun', /scrape/], [T('burn', ['the log']), 'begun', /coals|black wood/], [T('push', ['boat'], 'the water'), 'boat', /floats high/], [T('paddle', ['boat'], 'across the lake'), 'boat', /sit down in it/], [T('cut', ['board', 'sharp stone'], undefined, 'a paddle'), 'none', /paws go round it/], [T('carve', ['board'], undefined, 'an oar'), 'none', /paws go round it/],
  // The tool of his paws knows only some acts, so each step must be possible with these.
  [T('use', ['raft']), 'raft', /open water/], [T('use', ['raft', 'pole'], 'the lake', 'push off from the shore'), 'raft', /open water/], [T('use', ['raft'], undefined, 'step on it'), 'raft', /open water/], [T('float', ['raft'], undefined, 'ride on it'), 'raft', /open water/], [T('use', ['pole'], 'the raft', 'push the raft over the lake'), 'raft', /other shore/], [T('press', ['raft'], undefined, 'see if it carries me'), 'raft', /it carries you/], [T('use', ['boat'], undefined, 'sit in it and cross the lake'), 'boat', /other shore/],
  [T('use', ['rope', 'raft'], 'a tree', 'so that it does not drift away'), 'raft', /root at the shore/], [T('roll', ['raft'], 'the shore', 'pull it out of the water'), 'raft', /comes up on the shore/], [T('float', ['raft'], 'the water'), 'up', /over the edge/], [T('use', ['logs'], undefined, 'climb on them'), 'logs', /stand in the water/], [T('press', ['logs'], undefined, 'stand on them'), 'logs', /stand in the water/], [T('use', ['rope', 'logs'], undefined, 'hold the logs together'), 'logs', /pull until/],
  [T('tie', ['5 logs', '4 vines'], undefined, 'something that floats and carries me'), 'none', /into the water/], [T('tie', ['5 logs', 'rope'], undefined, 'a floating platform'), 'none', /into the water/], [T('roll', ['log'], 'the shore', 'take it out again'), 'logs', /pull the logs out/], [['gather', { what: 'log' }], 'logs', /pull the logs out/], [T('cut', ['board', 'sharp stone'], undefined, 'something wide to push the water with'), 'none', /paws go round it/],
  [T('put', ['5 berries'], 'the raft'), 'raft', /lie on the raft/], [T('climb', ['the floating log']), 'logs', /stand in the water/], [['go_on', { thing: 'raft' }], 'logs', /pull until/], [['go_on', { thing: 'boat' }], 'begun', /scrape|coals/], [['go_on', {}], 'logs', /pull until/],
]
test('new words for the wood on the water', t => {
  const bad: string[] = []
  for (const [[name, input], what, is] of NEW) {
    const w = world(t); heap(w, { ...(what === 'none' && { log: 5 }), vine: 5, rope: 2, pole: 3, berries: 5, 'sharp stone': 1, board: 2, spear: 1 })
    if (what !== 'none') raft(w, what === 'logs' ? { n: 3, tied: 0 } : what === 'up' ? { up: true, x: SHORE[0], z: SHORE[1] } : what === 'boat' ? { kind: 'boat', n: 1, tied: 0, hollow: 1, up: true, x: SHORE[0], z: SHORE[1] } : what === 'begun' ? { kind: 'boat', n: 1, tied: 0, hollow: 0.3, char: 0.1, up: true, x: SHORE[0], z: SHORE[1] } : {})
    if (/burn|go_on/.test(`${input.action} ${name}`)) w.state.fires = [{ id: 'f', x: SHORE[0] + 1, z: SHORE[1], until: w.now() + 5 * HOUR }]
    const says = make(w, name, input) ?? ''
    if (!is.test(says)) bad.push(`${JSON.stringify([name, input, what])}: ${says}`)
    w.stop(); t.mock.timers.reset()
  }
  assert.deepEqual(bad, []); assert.ok(NEW.length >= 40)
})

test('the cat in his arms goes with him, and the dog waits on the shore', t => {
  const w = world(t, `${ON},pets`), p = w.grown.part<Pets>('pets')!, now = w.now(), at: Pt = [SHORE[0] - 0.5, SHORE[1]]; raft(w)
  const put = (kind: 'cat' | 'dog') => { const b = { id: `${kind}.1`, kind, look: 0, path: [at, [at[0] + 0.001, at[1]]], start: now - 1000, pace: 0.7, then: 'look', until: now + 5 * HOUR, job: 'by him', home: at, nature: 'bold', born: now - 40 * DAY, span: 250 * DAY, trust: 90, gained: 0, day: 0, fear: 0, food: 90, water: 90, his: now, poor: 0 } as unknown as (typeof p.file.all)[number]; p.file.all = [...p.file.all, b]; return b }
  const cat = put('cat'), dog = put('dog')
  assert.match(p.lift('cat')!, /in your arms/); w.walkTo('out on the lake'); settle(t, w)
  const pose = () => beingAt(cat, w.now(), w.state)
  assert.ok(w.state.afloat && Math.hypot(pose().x - w.state.x, pose().z - w.state.z) < 0.4); assert.match(p.putDown('cat', true)!, /holds on/)
  assert.ok(Math.hypot(beingAt(dog, w.now(), w.state).x - at[0], beingAt(dog, w.now(), w.state).z - at[1]) < 3)
  assert.equal(p.swims(at), 'the cat'); assert.ok(!blocked(pose().x, pose().z))
})
test('each sentence is a fact without a number, and none is advice', t => {
  const from = new URL('../src/server/', import.meta.url), all = ['boat.ts', 'sailing.ts'].flatMap(f => stringsOf(readFileSync(new URL(f, from), 'utf8'))).filter(s => /^[A-Z…].*[a-z].*\.$/.test(s) && s.includes(' '))
  assert.ok(all.length > 60, `${all.length}`)
  assert.deepEqual(all.filter(s => /\d|percent|\b(should|could|must|try|maybe|perhaps|try to|can use|need|press|click)\b(?! on it)/i.test(s)), [])
  if (process.env.SHOW) console.log(all.join('\n'))
  void t
})

test('the window: few pieces and few corners, it moves with him, and an old state without it is no trouble', t => {
  const w = world(t); raft(w, { n: 7, tied: 7, beams: true }); heap(w, POLE); act(t, w, 'put', ['1 pole'], { on: 'the raft' }); w.state.carry = { pole: { n: 1, old: 0, wet: 0 } }
  boat(w).add({ kind: 'boat', n: 1, tied: 0, hold: 1, soak: 0, hollow: 1, up: true, x: SHORE[0] + 2, z: SHORE[1], turn: 0 }); boat(w).add({ kind: 'boat', n: 1, tied: 0, hold: 1, soak: 0, hollow: 0.4, char: 0.2, up: true, x: SHORE[0] - 2, z: SHORE[1], turn: 0 }); boat(w).add({ kind: 'logs', n: 7, tied: 7, hold: 1, soak: 0, moored: true, x: LAKE.from[0], z: LAKE.from[1], turn: 0 })
  out(t, w)
  const m = new THREE.MeshStandardMaterial(), b = new Boats({ wood: m, stone: m, plain: m, glow: m, kind: m, clear: m, crop: m }), eye = new THREE.PerspectiveCamera(); eye.position.set(w.state.x, 2, w.state.z + 4)
  b.update(w.next.next!.boat, w.state, w.now(), eye)
  let draws = 0, corners = 0; b.root.traverse(o => { if (o instanceof THREE.Mesh) { draws++; corners += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 } })
  if (process.env.SHOW) console.log('draws', draws, 'triangles', corners)
  assert.ok(draws <= 10 && corners <= 40_000, `${draws} ${corners}`)
  const his = b.root.children[0]!, d = () => Math.hypot(his.position.x - w.state.x, his.position.z - w.state.z); assert.ok(d() < 1.3 && Math.abs(his.position.y - poseAt(w.state, w.now()).y) < 1e-6)
  const { afloat: _, ...old } = w.state; b.update(undefined, old as World['state'], w.now(), eye); b.update(w.next.next!.boat, old as World['state'], w.now(), eye); assert.ok(b.root.children.length > 1)
  const bare = { key: '', where: '', at: () => false, near: [] }; assert.ok(b.clear(bare).at(SHORE[0] + 2, SHORE[1])); assert.ok(!b.clear(bare).at(SHORE[0] + 4, SHORE[1]))
})
