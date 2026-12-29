/** Things that answer him: the water carries, slopes roll, stones stand or fall, a dam holds, and he finds again what went away. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Body } from '../src/server/making.ts'
import { Playing } from '../src/server/playing.ts'
import { World } from '../src/server/world.ts'
import { HOUR, MINUTE } from '../src/shared/clock.ts'
import { ACTIONS } from '../src/shared/craft.ts'
import { blocked, ground, steep, treesNear, waterNear, WATER, type Pt } from '../src/shared/land.ts'
import { amountAt, sourcesNear } from '../src/shared/nature.ts'
import { diff, tidy } from '../src/shared/past.ts'
import * as play from '../src/shared/play.ts'
import { wind } from '../src/shared/seasons.ts'
import type { Item } from '../src/shared/state.ts'
import { visible } from '../src/shared/visible.ts'
import { heap, LAND, settle, thing } from './home.ts'

const START = Date.UTC(2026, 11, 23, 9, 20)
function world(t: TestContext, at: Pt, now = START): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-play-')))
  t.after(() => w.stop())
  Object.assign(w.state, { x: at[0], z: at[1], heading: 0, items: [] })
  return w
}
/** The first spot round the middle of the land where this holds. */
function find(ok: (x: number, z: number) => unknown, from = 0, most = 95): Pt {
  for (let r = from; r < most; r += 1.1) for (let i = 0, n = Math.max(1, Math.round(r * 2)); i < n; i++) { const a = (i / n) * 6.283, x = LAND.at[0] + Math.cos(a) * r, z = LAND.at[1] + Math.sin(a) * r; if (!blocked(x, z) && ok(x, z)) return [x, z] }
  throw new Error('no such spot')
}
const streamAt = (x: number, z: number) => { const q = ground(x, z) > WATER + 0.05 ? waterNear(x, z, 1) : null, a = q && play.across(...q); return a && a.wide < 3.4 ? a : null }
const BANK = find((x, z) => streamAt(x, z)), MEADOW = find((x, z) => steep(x, z) < 0.08 && !waterNear(x, z, 12) && !treesNear(x, z, 10).length && ground(x, z) > 0.2)
const tries = (w: World, action: string, things: string[], idea = '', on?: string) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action, things, idea, ...(on && { on }) }) }
const going = (w: World) => w.state.play!.going
/** No digits, no software, no advice and no broken words. */
const plain = (text: string) => { assert.doesNotMatch(text, /\d|undefined|NaN|\ba [aeiou]|\b(you (should|must|could|can|need)|try to|percent|item|object)\b/i, text); return text }

test('the stream goes one way along all of it, and a lake stands still', () => {
  const a = streamAt(...BANK)!
  let [x, z] = [a.x, a.z], way = a.way, n = 0
  for (; n < 60; n++) { const f = play.flowAt(x, z); if (!f) break; assert(f.way[0] * way[0] + f.way[1] * way[1] > 0.5, 'it never turns round'); way = f.way; x += way[0] * 0.5 - f.way[1] * f.off * 0.5; z += way[1] * 0.5 + f.way[0] * f.off * 0.5 }
  assert(n > 30)
  const lake = waterNear(...find((x, z) => { const q = waterNear(x, z, 1.4); return q && [0, 1, 2, 3, 4, 5, 6, 7].some(i => [2, 4, 6, 8, 10].every(d => ground(q[0] + Math.sin(i * 0.785) * d, q[1] + Math.cos(i * 0.785) * d) < WATER)) && !play.flowAt(...q) }), 1.4)!
  assert.equal(play.flowAt(...lake), null)
})

test('what floats goes with the stream and lies at a bank further down, where he finds it again', t => {
  const w = world(t, BANK); heap(w, { bark: 1, stone: 1 })
  const says = plain(tries(w, 'float', ['bark'], '', 'water')), [g] = going(w), s = () => w.state
  assert.match(says, /^The piece of bark lies on the water\. The stream takes it along, .+, and it turns slowly round\.$/)
  assert(!w.making.tries.have().bark, 'it is not in his paws any more')
  const far = (p: play.Spot) => Math.hypot(p[0] - BANK[0], p[1] - BANK[1]), end = g!.path.at(-1)!
  assert(far(end) > 5 && g!.path.slice(0, -14).every(p => ground(p[0], p[1]) < WATER))
  assert(play.canGet(end[0], end[1]) && ground(end[0], end[1]) > WATER - 0.2, 'he can get it there')
  t.mock.timers.tick(20_000)
  assert.match(w.describe(), /The piece of bark goes along on the water \([\d.]+ m, /)
  const q = play.whereIs(g!, w.now())!, to = w.making.tries.lies('bark')!
  assert(q.moves && Math.hypot(to[0] - q.x, to[1] - q.z) < 25, 'he can follow it')
  t.mock.timers.tick(play.endOf(g!) - w.now() + 1000); Object.assign(s(), { x: BANK[0], z: BANK[1], activity: { kind: 'idle' } }); w.describe()
  assert.equal(going(w).length, 0)
  const h = s().heaps.find(h => h.has.bark)!
  assert(Math.hypot(h.x - end[0], h.z - end[1]) < 0.01)
  if (far(end) > 14) { assert.equal(s().play!.lost.length, 1); assert.doesNotMatch(w.making.tries.gather('bark'), /You once laid/) }
  Object.assign(s(), { x: end[0], z: end[1] })
  assert.match(w.describe(), /(Here lies the piece of bark that the water took with it|The piece of bark (hangs|came))/)
  assert.match(w.making.tries.gather('bark'), /You have 1 piece of bark/)
})

test('a boat of bark goes further than a leaf, a heavy thing goes down, and where no water is nothing floats', t => {
  const long = (what: string) => { let n = 0; for (let i = 0; i < 40; i++) { const a = streamAt(...BANK)!; n += play.floating(what, [a.x, a.z], i * 7919 + 5, [], START).path.length } return n / 40 }
  assert(long('boat') > 1.5 * long('leaves'))
  const w = world(t, BANK); heap(w, { bark: 2, leaves: 2, stone: 2 })
  assert.match(plain(tries(w, 'float', ['a piece of bark', '1 leaf'], 'a small boat', 'stream')), /^The bark lies on the water, with the armful of leaves on it\. It stands well/)
  assert.deepEqual(going(w)[0]!.has, { bark: 1, leaves: 1 })
  assert.match(plain(tries(w, 'float', ['a stone'])), /^The stone goes down at once\./)
  Object.assign(w.state, { x: MEADOW[0], z: MEADOW[1] }); heap(w, { stick: 1 })
  assert.equal(tries(w, 'float', ['stick']), 'There is no water within reach.')
})

test('to lay something on the water is the same as to let it float, also for a thing that he holds', t => {
  const w = world(t, BANK), feather: Item = { id: 'feather', name: 'blue feather', x: BANK[0], z: BANK[1] }
  w.state.carry = { stick: { n: 2, old: 0, wet: 0 } }; w.state.items = [feather]; w.state.holding = 'feather'
  assert.match(w.putDown('water'), /^The blue feather lies on the water/)
  const it = w.state.items[0]!, [g] = going(w)
  assert.equal(w.state.holding, null)
  assert.deepEqual([it.x, it.z], g!.path.at(-1)!.slice(0, 2), 'it lies at the end of its way, and the windows show it on the way')
  assert.match(w.making.tries.layDown('stick', 'the stream'), /^The sticks lie on the water\. The stream takes them along/)
  assert.deepEqual(w.state.carry, {})
})

test('the same number gives the same way, and the record of the past has all of it', t => {
  const a = streamAt(...BANK)!, one = play.floating('stick', [a.x, a.z], 77, [], START)
  assert.deepEqual(play.floating('stick', [a.x, a.z], 77, [], START + DAY_), one)
  assert.notDeepEqual(play.floating('stick', [a.x, a.z], 78, [], START).path, one.path)
  const w = world(t, BANK); heap(w, { stick: 1 }); const was = tidy(w.state); tries(w, 'float', ['stick'])
  assert(diff(was, w.state) && JSON.stringify(diff(was, w.state)).includes('"going"'))
  const g = going(w)[0]!, kept = tidy(g) as play.Going
  for (const ms of [500, 9000, 30_500]) { const p = play.whereIs(g, g.at + ms)!, q = play.whereIs(kept, g.at + ms)!; assert(Math.hypot(p.x - q.x, p.z - q.z) < 1e-3) }
  assert.equal(play.whereIs(g, g.at - 1), null)
})
const DAY_ = 24 * HOUR

test('a dam closes a small stream, a pool rises behind it over hours, what floats stops there, and heavy rain can take it', t => {
  const w = world(t, BANK), a = streamAt(...BANK)!, s = () => w.state
  heap(w, { stone: 30, clay: 6, stick: 2 })
  assert.match(plain(tries(w, 'stack', ['3 stones'], 'a dam')), /^The stones lie in the stream now\./)
  assert.equal(s().play!.dams[0]!.at, 0)
  assert.match(w.describe(), /What you laid into the stream does not reach the other bank/)
  assert.match(plain(tries(w, 'stack', ['20 stones'], 'a dam to hold the water')), /The water cannot go on as before\. It stands behind the dam and rises slowly\. Much of it still runs through the holes/)
  const leaks = play.tight(s().play!.dams[0]!)
  assert.match(plain(tries(w, 'press', ['6 clay'], 'close the holes in the dam')), /It closes the holes, and less water runs through\.$/)
  const [d] = s().play!.dams
  assert(play.tight(d!) > leaks && s().play!.dams.length === 1)
  const up = [0, 1, 4, 20].map(h => play.rise(d!, d!.at + h * HOUR))
  assert(up[0] === 0 && up[1]! < up[2]! && up[2]! < up[3]! && up[3]! <= play.HOLDS)
  assert.equal(play.floating('stick', [a.x - 4 * a.way[0], a.z - 4 * a.way[1]], 3, [d!], d!.at + HOUR).end, 'dam')
  // Rain. The world looks each time how strong it is.
  const now = d!.at + 9 * HOUR; let wet = now
  while (play.breaks(d!, wet, s()) < 0.05 && wet < now + 90 * DAY_) wet += HOUR / 4
  assert(play.breaks(d!, wet, s()) > 0 && play.runsOver(d!, wet, s()))
  assert(play.breaks({ ...d!, has: { stick: 40 } }, wet, s()) > play.breaks(d!, wet, s()), 'sticks hold less than stones')
  assert(play.breaks(d!, wet, s()) > 0.02 && play.rise({ ...d!, broke: wet }, wet + 5 * MINUTE) < 0.02, 'then the water is gone')
})
test('nothing of his stands in the pool of a dam, and wide water takes no dam', t => {
  const w = world(t, BANK), a = streamAt(...BANK)!; heap(w, { stone: 30 })
  thing(w, 'table', { x: a.x + 1.5, z: a.z, turn: 0 })
  assert.match(plain(tries(w, 'stack', ['20 stones'], 'a dam')), /^Something that you built stands at the water here/)
  assert.equal(w.making.tries.have().stone, 30)
  assert(WATER + play.HOLDS < -0.15, 'the pool stays under the ground that a house can stand on')
  assert.equal(play.across(...find((x, z) => { const q = waterNear(x, z, 1); return q && !play.flowAt(...q) })), null)
})
test('a bowl, a roof and wet clay are no dam, and nothing of his goes away for them', t => {
  const w = world(t, BANK)
  for (const [action, thing, idea] of [['bend', 'bark', 'a bowl to hold water'], ['press', 'clay', 'make it soft in the water'], ['spread', 'leaves', 'to stop the water from the sky']] as const) {
    w.state.play = undefined; heap(w, { bark: 3, clay: 3, leaves: 3 })
    assert.doesNotMatch(tries(w, action, [thing], idea), /brown cloud|other bank|in the stream now|comes up to the top/, idea)
    assert.equal((w.state.play as play.Play | undefined)?.dams.length ?? 0, 0)
  }
})
test('strong rain takes a dam once, he hears of it once, and what is left lies at the bank', t => {
  const w = world(t, BANK), s = () => w.state; heap(w, { stick: 40, stone: 12 }); tries(w, 'stack', ['12 stones', '30 sticks'], 'a dam')
  const [d] = s().play!.dams; assert(d!.at)
  let wet = d!.at + 9 * HOUR; while (play.breaks(d!, wet, s()) < 0.02) wet += HOUR / 4
  // Look at it again and again in the same hour of rain. The clock of the world itself never goes back.
  s().activity = { kind: 'idle' }; Object.assign(s(), { x: BANK[0], z: BANK[1] })
  let clock = wet; const nothing = () => {}, eye = new Playing({ get state() { return s() }, now: () => clock, changed: nothing, heavy: () => '', blocked: () => false, face: nothing, start: nothing, proud: nothing, touch: nothing, enjoy: nothing } as unknown as Body, { have: () => ({}), use: nothing, old: () => 0, skill: () => 0, practised: nothing, cone: () => true, coned: nothing })
  for (let i = 0; i < 900 && !s().play!.dams[0]!.broke; i++) { clock = wet - HOUR + i; eye.tick(); clock = wet + i; eye.tick() }
  assert(s().play!.dams[0]!.broke && s().play!.dams[0]!.saw && s().news.some(n => /the water breaks through your dam/.test(n)))
  assert(s().heaps.some(h => h.has.stone && Math.hypot(h.x - d!.x, h.z - d!.z) < 4), 'a part of its stones lies at the bank')
  s().play = { ...s().play!, dams: [{ ...d!, broke: wet - HOUR }] }
  t.mock.timers.setTime(wet); s().activity = { kind: 'idle' }; Object.assign(s(), { x: BANK[0], z: BANK[1], news: [] })
  for (let i = 0; i < 3; i++) w.making.tries.play.tick()
  assert.equal(s().news.filter(n => /The water took your dam/.test(n)).length, 1); assert.equal(s().play!.dams.length, 0)
})
test('small fish come into an old pool, and they are no food', t => {
  const w = world(t, BANK); heap(w, { stone: 30, clay: 6 }); tries(w, 'stack', ['20 stones', '6 clay'], 'a dam')
  const d = w.state.play!.dams[0]!; let at = d.at
  assert.equal(play.smallFish(d, at + HOUR), 0)
  while (!play.smallFish(d, at)) at += HOUR
  assert(at < d.at + 12 * DAY_)
  const f = play.smallFishAt(d, 0, at); assert(ground(f.x, f.z) < WATER + play.rise(d, at))
  assert(play.atPool(w.state.play, 0, [...Array(60).keys()].find(n => play.atPool(w.state.play, 0, n, at + DAY_))!, at + DAY_), 'a bird sits at it now and then')
})

test('a round thing goes down a slope by itself and lies where he can get it, a flat stone does not, and on flat ground nothing goes', t => {
  const hill = find((x, z) => { if (steep(x, z) < 0.42 || waterNear(x, z, 9)) return false; const h = ground(x, z); return [0, 1, 2, 3, 4, 5, 6, 7].some(i => { const r = play.rolling('stone', [x, z], i * 0.785, 1), e = r.path.at(-1)!; return h - ground(e[0], e[1]) > 1.5 && Math.hypot(e[0] - x, e[1] - z) > 6 }) })
  const w = world(t, hill); heap(w, { stone: 1, 'flat stone': 1 })
  const says = plain(tries(w, 'roll', ['stone'], 'down the hill')), g = going(w)[0]!, end = g.path.at(-1)!
  assert.match(says, /^The stone goes down the slope/); assert(ground(end[0], end[1]) < ground(...hill) - 0.8 && play.canGet(end[0], end[1]))
  assert(g.path.every(p => p[2]! >= ground(p[0], p[1]) - 0.05), 'it is never in the ground')
  settle(t, w); w.describe(); assert(w.state.heaps.some(h => h.has.stone && Math.hypot(h.x - end[0], h.z - end[1]) < 0.01))
  assert.match(tries(w, 'roll', ['flat stone']), /does not roll/)
  Object.assign(w.state, { x: MEADOW[0], z: MEADOW[1] }); heap(w, { stone: 1 })
  assert.match(plain(tries(w, 'roll', ['stone'])), /lies still again/)
})

test('a tower that falls far from him is no memory until he sees its stones', t => {
  const w = world(t, LAND.at), [x, z] = LAND.at, said = () => w.state.events.filter(e => /tower of stones fell/.test(e.text)).length
  const tower: play.Tower = { id: 't1', x, z, of: Array(6).fill('flat stone'), at: 1, from: 0, each: 1 }
  w.state.play = { ...play.freshPlay(), towers: [tower] }
  Object.assign(w.state, { x: x + 60, z })
  w.state.wild.hog = { ...w.state.wild.hog, path: [[x, z], [x, z]], start: w.now(), until: w.now() + 9 * HOUR, then: 'sniff' }
  for (let i = 0; i < 40 && !w.state.play!.towers.some(o => o.fell); i++) { t.mock.timers.tick(7000); w.making.tries.play.tick() }
  assert(w.state.play!.towers[0]!.fell); assert.equal(said(), 0)
  for (let i = 0; i < 3; i++) { t.mock.timers.tick(7000); w.making.tries.play.tick() }
  Object.assign(w.state, { x: x + 2, z }); w.making.tries.play.tick()
  assert.equal(said(), 1)
})

test('flat stones make a higher tower than round ones, a storm and the hedgehog take it, and then its stones lie there', t => {
  const falls = (k: string, n: number, skill = 0) => play.shaky(Array.from({ length: n }, () => k), skill)
  assert(falls('stone', 6) > 2 * falls('flat stone', 6) && falls('stone', 8) > falls('stone', 4) && falls('stone', 6, 1) < falls('stone', 6))
  const w = world(t, MEADOW), s = () => w.state; heap(w, { 'flat stone': 5, stone: 5 })
  const says = plain(tries(w, 'stack', ['4 flat stones'], 'to see how high it goes'))
  const [tower] = s().play!.towers
  if (tower!.fell) assert.match(says, /fall|slides/)
  else {
    assert.match(says, /^Four stones stand on each other\./); settle(t, w); assert.match(w.describe(), /Your tower of four stones stands/)
    assert.equal(s().play!.best, play.highOf(tower!.of))
    // The hedgehog goes by.
    s().play = { ...s().play!, towers: [{ ...tower!, of: ['flat stone', 'flat stone', 'flat stone', 'flat stone', 'flat stone', 'flat stone'], at: 1 }] }
    s().wild.hog = { ...s().wild.hog, path: [[tower!.x, tower!.z], [tower!.x, tower!.z]], start: w.now(), until: w.now() + 9 * HOUR, then: 'sniff' }
    for (let i = 0; i < 40 && !s().play!.towers.some(o => o.fell) && s().play!.towers.length; i++) { t.mock.timers.tick(7000); w.making.tries.play.tick() }
    assert(s().news.some(n => /The hedgehog pushed against your tower/.test(n)))
    t.mock.timers.tick(3000); w.making.tries.play.tick()
    assert.equal(s().play!.towers.length, 0); assert(s().heaps.some(h => h.has['flat stone']?.n === 6))
  }
  assert(play.blownDown(Array(8).fill('stone'), 0.9) > play.blownDown(Array(8).fill('flat stone'), 0.9) && play.blownDown(Array(8).fill('stone'), 0.3) === 0)
  assert.match(tries(w, 'stack', ['3 stones'], 'a tower'), /You began the tower|no room/, 'a work of some hours is as before')
})

test('a flat stone jumps over calm water, more often from a better throw, and a round one does not', t => {
  const a = streamAt(...BANK)!, from: play.Spot = [BANK[0], BANK[1], ground(...BANK) + 0.85], way = Math.atan2(a.x - BANK[0], a.z - BANK[1])
  assert(play.skipping(from, way, 0).times === 0)
  const w = world(t, BANK); heap(w, { 'flat stone': 40, stone: 3 })
  const says = Array.from({ length: 38 }, (_, i) => { t.mock.timers.tick(9000 + i); return plain(tries(w, 'throw', ['flat stone'], 'let it jump over the water', 'stream')) })
  assert(says.some(s => /touches the water and jumps up again, (once|two times)/.test(s)) && says.some(s => /edge first/.test(s)))
  assert(going(w).every(g => !g.rings || g.rings.every(i => g.path[i])))
  assert.match(plain(tries(w, 'throw', ['stone'], '', 'stream')), /with a deep sound/)
  const before = w.state.skills.throwing; settle(t, w); assert(w.state.skills.throwing!.level > (before?.level ?? 0))
})

test('a throw at what hangs in a tree brings it down now and then, and then it is gone from the tree', t => {
  const at = (() => { for (let r = 2; r < 95; r += 1) for (let i = 0; i < 40; i++) { const x = LAND.at[0] + Math.cos(i * 0.157) * r, z = LAND.at[1] + Math.sin(i * 0.157) * r, q = sourcesNear([x, z], 3).find(o => o.what === 'fruit'); if (!blocked(x, z) && q && Math.hypot(q.at[0] - x, q.at[1] - z) > 1.5 && treesNear(...q.at, 3).some(t => t.model !== 'pine')) return [x, z] as Pt } throw new Error('no fruit') })()
  const w = world(t, at), s = () => w.state; heap(w, { stone: 40 })
  const src = () => sourcesNear(at, 9).filter(o => o.what === 'fruit' || o.what === 'nuts').reduce((n, o) => n + amountAt(o, s().taken, w.now(), s()), 0), had = src()
  let says = ''; for (let i = 0; i < 40 && !/hits the branch/.test(says); i++) { t.mock.timers.tick(8000 + 13 * i); says = plain(tries(w, 'throw', ['stone'], 'to bring a fruit down', 'the tree')) }
  assert.match(says, /^The stone hits the branch, and it shakes\. (A fruit comes|Nuts come) loose and falls? to the ground\.$/)
  assert(src() < had)
  t.mock.timers.tick(10_000); w.describe(); assert(s().heaps.some(h => h.has.fruit || h.has.nuts), 'it lies there')
})

test('the wind carries a leaf, and in still air it comes down at his feet', () => {
  const [x, z] = MEADOW, y = ground(x, z) + 0.9, far = (blows: number) => { const e = play.drifting([x, z, y], blows, 1, 5).path.at(-1)!; return Math.hypot(e[0] - x, e[1] - z) }
  assert(far(0) < 1 && far(0.8) > 6)
  assert(play.drifting([x, z, y], 0.8, 1, 5).path.some(p => p[2]! > y + 0.5))
  assert(Math.abs(play.windWay(START) - play.windWay(START + MINUTE)) < 0.05 && wind(START) >= 0)
})

test('a reed has a sound, a log has none, and to blow on the fire stays what it was', t => {
  const w = world(t, MEADOW); heap(w, { reed: 1, log: 1, stone: 1 })
  assert.match(plain(tries(w, 'blow', ['reed'])), /note comes out of the reed/)
  assert.match(plain(tries(w, 'blow', ['log'])), /stays silent/)
  assert.doesNotMatch(tries(w, 'blow', ['reed'], 'to light the fire'), /note/)
})

test('near the water a hole fills, a loud voice comes back from the rock, and soft ground keeps the marks of his feet', t => {
  const low = find((x, z) => ground(x, z) < WATER + 0.45 && ground(x, z) > WATER + 0.1 && waterNear(x, z, 2) && !sourcesNear([x, z], 2.5).length && play.softGround(x, z, START, { born: START }) !== 'snow'), w = world(t, low), s = () => w.state
  let says = ''; for (let i = 0; i < 6 && !/hole fills/.test(says); i++) says = tries(w, 'dig', [], 'a deep hole')
  assert.match(plain(says), /Water comes up from below, slowly and brown, and the hole fills\.$/)
  const [h] = s().play!.holes; assert(play.holeWater(h!, h!.at) === 0 && play.holeWater(h!, h!.at + HOUR) > 0.9)
  assert.match(w.describe(), /Water stands in the hole that you dug/)
  const p = w.making.tries.play
  p.walked([low, [low[0] + 1.5, low[1]], low], w.now() - 9000); assert.equal(s().play?.trails.length ?? 0, 0, 'he is where he was')
  p.walked([[low[0] + 2, low[1]], low], w.now() - 9000); assert.equal(s().play!.trails[0]!.in, 'mud'); assert(s().news.some(n => /marks in the wet ground/.test(n)))
  assert.equal(p.heard('Hello!'), '', 'no rock is here')
  const rock = (() => { for (let r = 5; r < 400; r += 6) for (let i = 0; i < 30; i++) { const x = LAND.at[0] + Math.cos(i * 0.21) * r, z = LAND.at[1] + Math.sin(i * 0.21) * r; if (play.echoes(x, z)) return [x, z] as Pt } throw new Error('no rock') })()
  Object.assign(s(), { x: rock[0], z: rock[1] })
  assert.match(w.say('Hello!'), /^You spoke aloud\. A moment later the end of it comes back from the rock/)
  assert.equal(w.say('It is quiet here.'), 'You spoke aloud.')
})

test('a play that goes another way than before is worth more to him than the tenth equal one', t => {
  const w = world(t, MEADOW), s = () => w.state; heap(w, { stone: 5 })
  const gain = (how: string) => { t.mock.timers.tick(4 * HOUR); s().fun = { at: w.now(), level: 20 }; s().play!.last.throw = { ...s().play!.last.throw!, times: how === 'same' ? 9 : 1, how: how === 'same' ? s().play!.last.throw!.how : 'other' }; tries(w, 'throw', ['stone'], 'far'); return s().fun.level }
  tries(w, 'throw', ['stone'], 'far')
  const same = gain('same'), other = gain('other'); assert(other > same + 3, `${other} and ${same}`)
})

test('a splash, a knock and falling stones are heard once, at the moment when they happen', () => {
  const a = streamAt(...BANK)!, way = Math.atan2(a.x - BANK[0], a.z - BANK[1]), skip = play.skipping([BANK[0], BANK[1], ground(...BANK) + 0.85], way, 0), g: play.Going = { id: 'g1.0', how: 'flies', what: 'flat stone', n: 1, at: START, step: skip.step, path: skip.path, end: skip.end, rings: skip.rings }
  const p: play.Play = { ...play.freshPlay(), going: [g], towers: [{ id: 't1', x: 0, z: 0, of: ['stone'], at: 1, from: 0, each: 1, fell: START }] }, all: string[] = []
  for (let t = START; t < START + 6000; t += 37) all.push(...play.noises(p, t, t + 37).map(n => n.what))
  assert.deepEqual(all.sort(), ['clatter', 'splash'])
})

test('who looks in reads what he did, and not what he knows', () => {
  for (const e of ['Threw a stone into the water', 'Let a small boat of bark go with the water', 'Rolled a log down the slope', 'Blew into a reed, and it made a sound', 'Put stones on each other, and they fell', 'Built a dam across the stream', 'The dam broke', 'The tower of stones fell']) assert.equal(visible(e), e)
  assert.equal(visible('Found out that a stick stays on the water'), null)
  for (const a of ['throw', 'float', 'roll', 'blow']) assert((ACTIONS as readonly string[]).includes(a))
})

test('the whistle that he names gives its note, also beside a fire, and his breath on the fire stays that', t => {
  const w = world(t, MEADOW), s = w.state, NOTE = 'A high, soft note comes out of the whistle.'; s.items = [{ id: 'whistle', name: 'wooden whistle', x: s.x, z: s.z }]
  for (const [id, until] of [['none', 0], ['burns', w.now() + 9 * HOUR], ['ash', w.now() - HOUR]] as const) {
    s.fires = id === 'none' ? [] : [{ id, x: s.x + 1, z: s.z, until } as never]
    for (const [action, idea, on] of [['blow', ''], ['blow', 'softly into it'], ['use', 'blow softly into it'], ['blow', 'a sound'], ['blow', 'a note beside the fire'], ['blow', '', 'fire']] as const) { s.holding = 'whistle'; assert.equal(tries(w, action, ['wooden whistle'], idea, on), NOTE, `${id} ${action} ${idea}`) }
    if (id === 'none') continue
    s.holding = 'whistle'; assert.notEqual(tries(w, 'blow', [], 'the fire gets bigger'), NOTE)
  }
})
