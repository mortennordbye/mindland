/** "ride": he rides his horse. Each step from the first day with a horse to a ride, what it needs, what he hears, that he is never stuck, and that a life without a horse or without the switch is as before. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { house, LAND, settle, shelter, spot } from './home.ts'
import { Acts } from '../src/server/acts.ts'
import type { Memory } from '../src/server/memory.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import type { Boat } from '../src/server/boat.ts'
import { landing, Sea } from '../src/shared/boat.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { presentOf } from '../src/server/present.ts'
import type { Rides } from '../src/server/ride.ts'
import { isFact } from '../src/server/said.ts'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { growsIn, setGrow, type Grow } from '../src/shared/grow.ts'
import { ground, land, WADE, water, WATER, type Pt } from '../src/shared/land.ts'
import { homeAt, walkable } from '../src/shared/made.ts'
import { beingAt, lowest } from '../src/shared/pets.ts'
import { horseLand } from '../src/shared/ride.ts'
import { rainAt, wind } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { pace, pathLength, poseAt, roundAt, walkEnd } from '../src/shared/state.ts'

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }) || wind(t + h * HOUR, { born: t }) > 0.7)) t += DAY; return t })()
const AT = spot(12, 1, 2.2), ON: Grow[] = ['drive', 'needs', 'pace', 'sense', 'pets', 'ride'], OFF = ON.filter(g => g !== 'ride'), ID = 'horse.7'
const dirs = new WeakMap<World, string>(), dirOf = (w: World) => dirs.get(w)!
const dirNew = () => mkdtempSync(join(tmpdir(), 'ai-ride-'))
function world(t: TestContext, grow = ON, dir = dirNew(), at = DRY) {
  t.mock.method(process, 'threadCpuUsage', () => ({ user: 0, system: 0 }))
  setGrow(grow); t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: at })
  const w = new World(dir); dirs.set(w, dir); t.after(() => { w.stop(); setGrow([]) })
  return w
}
const well = (w: World) => { w.state.body = { ...w.state.body, food: 80, water: 90, warm: 90, health: 95, wet: 0, sick: 0 } }
function life(t: TestContext, grow = ON, horse: Partial<Being> | null = {}) {
  const w = world(t, grow)
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, relieved: DRY, x: AT[0], z: AT[1], heading: 0.3 }); well(w)
  pets(w).pulse(w.state, w.now())
  if (horse) pets(w).file.all = [steed(horse)]
  return w
}
const steed = (more: Partial<Being> = {}): Being => { const at: Pt = [AT[0] + 1.3, AT[1]]; return { id: ID, kind: 'horse', look: 0, path: [at, [at[0] + 0.001, at[1]]], start: DRY - 1000, pace: 0.7, then: 'look', until: DRY + 3 * HOUR, job: 'by him', home: at, nature: 'bold', born: DRY - 60 * DAY, span: 400 * DAY, trust: 90, gained: 0, day: 0, days: 9, good: 9, bad: 0, name: 'Rask', met: true, his: DRY - DAY, at: DRY, food: 80, warm: 90, fear: 0, poor: 0, seen: DRY, ...more } as Being }
const live = (w: World) => w.watch(!w.state.watched)
const pets = (w: World) => w.grown.part<Pets>('pets')!, ride = (w: World) => w.grown.part<Rides>('ride')!, horse = (w: World) => pets(w).file.all.find(b => b.id === ID)!, at = (w: World, now = w.now()) => beingAt(horse(w), now, w.state)
const fact = (says: string) => { assert.doesNotMatch(says, /undefined|NaN|~|\d|\b(you could|you should|try to|need to|must|unknown|object|item|metres?|mounted|trust)\b/i, says); return says }
const raw = (w: World, action: string, things: string[] = [], more: Partial<Try> = {}) => w.making.tries.attempt({ action, things, ...more } as Try)
function does(t: TestContext, w: World, action: string, things: string[] = [], more: Partial<Try> = {}) { well(w); const says = fact(raw(w, action, things, more)); settle(t, w); return says }
const acts = (w: World) => new Acts({ world: w, memory: {} as Memory }, { here: () => ({}), told() {}, kept() {}, lived: () => undefined, planned() {}, means() {}, marks() {}, trouble() {} } as never)
function act(t: TestContext, w: World, name: string, input: Record<string, unknown> = {}) { well(w); const [says] = acts(w).do(name, input); settle(t, w); return fact(says) }
const known = { leaned: DRY - DAY, sat: DRY - DAY, walked: DRY - DAY, rides: 8, failed: 2, tired: 0, drink: 80, at: DRY }
/** A horse that has carried him often, and he sits on it. */
function up(t: TestContext, more: object = {}, being: Partial<Being> = {}) { const w = life(t, ON, being); files(w).horses[ID] = { ...known, ...more }; assert.match(does(t, w, 'climb on', ['the horse']), /on the back of Rask/); assert(ride(w).on); return w }
/** He and his horse are there now. */
const bring = (w: World, [x, z]: Pt) => { Object.assign(w.state, { x, z }); horse(w).path = [[x, z], [x + 0.001, z]]; w.changed() }
/** What ride.json says, as it is in the program now. */
const files = (w: World) => ride(w).file as unknown as { on?: { id: string }; horses: Record<string, Record<string, number>>; dice: number }
const stands = (w: World) => { const g = walkable(w.state.built), { x, z } = w.state; assert(!g.blocked(x, z), 'he stands where he can stand') }
const said = (w: World) => ride(w).tell(w.state, w.now()).map(f => f.text)
/** A spot so many metres away on open land that he and the horse can reach. */
const FAR = (() => { for (const [x, z] of [[25, 0], [0, 25], [-20, 5], [20, 12], [5, -22]] as const) try { return spot(12 + x, 1 + z, 1.5) } catch { /* the next one */ } throw new Error('no place') })()

test('the way there: it steps aside, he leans on it, he sits on it, it walks some steps, and then it carries him', t => {
  const w = life(t, ON, { trust: 20, his: undefined })
  assert.match(does(t, w, 'climb on', ['the horse']), /^Rask steps aside when you come to its back/); assert(!ride(w).on)
  Object.assign(horse(w), steed({ trust: 60, his: undefined })); assert.match(does(t, w, 'climb on', ['Rask']), /When your weight comes on its back, it steps away/); assert(!ride(w).on)
  pets(w).file.all = [steed()]; w.state.x = AT[0]; w.state.z = AT[1]; assert.match(said(w).join(), /Its back is broad, and a little higher than your eyes/)
  assert.match(does(t, w, 'climb on', ['Rask']), /You lay your arms and your chest over the back of Rask/); assert(!ride(w).on); assert.match(w.state.events.at(-1)!.text, /Leaned on the horse/)
  assert.match(said(w).join(), /weight of your body|no higher than your chest/)
  let says = ''; const all: string[] = []; for (let i = 0; i < 4 && !ride(w).on; i++) all.push(says = does(t, w, 'jump', ['on the back of Rask']))
  assert(ride(w).on, all.join('\n')); assert(all.length <= 3); assert.match(says, /sit high over the ground/); assert.match(said(w).join(), /lifts a foot under you/)
  const from = { ...w.state }; const first = act(t, w, 'walk', { turn_degrees: 0, metres: 15 }); assert.match(first, /takes some slow steps with you on its back/); assert(Math.hypot(w.state.x - from.x, w.state.z - from.z) < 9.5)
  stands(w); assert.equal(files(w).horses[ID]!.rides, 1)
  if (!ride(w).on) { assert.match(w.state.news.join(' '), /slide off and fall to the ground/); for (let i = 0; i < 4 && !ride(w).on; i++) does(t, w, 'ride', ['Rask']) }
  assert(ride(w).on); w.state.news = []
  const says2 = w.goTo(FAR); fact(says2); assert.match(says2, /^You ride/); settle(t, w); assert(Math.hypot(w.state.x - FAR[0], w.state.z - FAR[1]) < 12); stands(w)
})
test('the first fall is soft: a little pain, earth in his fur, never more, and at most one', t => {
  let falls = 0
  for (let dice = 0; dice < 12; dice++) {
    const w = life(t); files(w).horses[ID] = { ...known, walked: undefined as never, rides: 0 }; files(w).dice = dice; for (let i = 0; i < 4 && !ride(w).on; i++) does(t, w, 'mount', ['horse'])
    const h = w.state.body.health; act(t, w, 'walk', { turn_degrees: 0, metres: 12 }); if (ride(w).on) { w.stop(); continue }
    falls++; assert(w.state.body.hurt > 0 && w.state.body.hurt <= 0.1); assert(w.state.body.health >= h - 3); assert(w.now() - w.state.washed > 10 * HOUR); assert(w.state.events.some(e => e.text === 'Fell off the horse')); stands(w)
    for (let i = 0; i < 4 && !ride(w).on; i++) does(t, w, 'mount', ['horse']); for (let i = 0; i < 4; i++) act(t, w, 'walk', { turn_degrees: 170, metres: 12 })
    assert.equal(w.state.events.filter(e => e.text === 'Fell off the horse').length, 1); w.stop()
  }
  assert(falls >= 4 && falls < 12, `${falls}`)
})
test('a rope round its head and a cloth on its back: each comes from his paws, does something, and comes back', t => {
  const w = up(t); act(t, w, 'rest', { minutes: 5 }); w.state.carry = { rope: { n: 2, old: 0, wet: 0 }, 'woven blanket': { n: 1, old: 0, wet: 0 } }
  assert.match(does(t, w, 'tie', ['1 rope'], { on: 'the head of the horse' }), /round the nose of Rask and behind its ears/); assert.equal(w.state.carry.rope!.n, 1)
  assert.match(does(t, w, 'put', ['woven blanket'], { on: 'the back of the horse' }), /blanket stays there/); assert(!Object.keys(w.state.carry).includes('woven blanket'))
  assert.deepEqual(ride(w).shows()!.gear, { [ID]: { rope: true, cloth: true } })
  assert.match(does(t, w, 'climb on', ['Rask']), /soft under you/); assert.match(ride(w).holds!, /you hold its rope/); does(t, w, 'get down')
  assert.match(does(t, w, 'take', ['the blanket'], { idea: 'take the blanket off the horse', on: 'the horse' }), /You take the woven blanket from Rask/); assert.match(does(t, w, 'untie', ['rope'], { on: 'Rask' }), /You take the rope/)
  assert.equal(w.state.carry.rope!.n, 2); assert.equal(w.state.carry['woven blanket']!.n, 1); assert.equal(ride(w).shows()?.gear, undefined)
})
test('he and the horse are at one place at each moment of a ride, and it is faster than his feet', t => {
  const w = up(t, { rope: 'rope' as never }), from = { x: w.state.x, z: w.state.z }; w.goTo(FAR); const a = w.state.activity; assert.equal(a.kind, 'walk'); if (a.kind !== 'walk') return
  assert(a.ride); assert(pace(a) > 0.9, `${pace(a)}`); assert(Math.hypot(FAR[0] - from.x, FAR[1] - from.z) > 15)
  for (let k = 0; k <= 1; k += 0.05) { const now = a.start + (walkEnd(a) - a.start) * k, him = poseAt(w.state, now), it = at(w, now); assert(Math.hypot(him.x - it.x, him.z - it.z) < 0.02); if (k > 0.05 && k < 0.95) { assert.equal(it.does, 'walk'); assert(Math.abs(Math.sin(him.heading - it.heading)) < 0.01) } }
  assert.equal(roundAt(w.state, w.now(), w.state).busy, false); const { ride: _, ...foot } = a; assert.equal(roundAt({ ...w.state, activity: foot }, w.now(), w.state).busy, true)
  settle(t, w); const h = at(w); assert(Math.hypot(h.x - w.state.x, h.z - w.state.z) < 0.05); assert.equal(horse(w).job, 'ridden'); assert(ride(w).spare() > 10_000); assert.equal(ride(w).spare(), 0)
})
test('work on the ground, sleep and food get him down first, and looking, speaking and thinking do not', t => {
  for (const [name, input] of [['look_at', { target: 'the horse' }], ['say', { words: 'Good horse.' }], ['turn', { degrees: 40 }], ['sing', { words: 'La la' }], ['try', { action: 'stroke', things: ['the horse'] }]] as const) { const w = up(t); act(t, w, name, input); assert(ride(w).on, name); w.stop() }
  for (const [name, input] of [['rest', { minutes: 5 }], ['sleep', {}], ['gather', { what: 'sticks' }], ['drink', {}], ['relieve_yourself', {}], ['try', { action: 'dig', things: ['stick'] }], ['try', { action: 'climb', things: ['the stone'] }]] as const) {
    const w = up(t), says = acts(w).do(name, input)[0]; assert.match(says, /^You get down from Rask\. /, name); assert(!ride(w).on); stands(w); const h = at(w); assert(Math.hypot(h.x - w.state.x, h.z - w.state.z) > 0.6); w.stop()
  }
  const w = up(t); assert.match(does(t, w, 'get down'), /slide down from Rask, and stand beside it/); stands(w); assert.equal(w.state.events.at(-1)!.text, 'Got down from the horse')
})
test('what his body does by itself, or a life without a mind, also gets him off it', t => {
  for (const what of ['relieve', 'sleep', 'rest'] as const) { const w = up(t); if (what === 'rest') w.rest(5); else w[what](); assert(!ride(w).on, what); assert.notEqual(horse(w).job, 'ridden'); settle(t, w); stands(w); w.stop() }
  const w = up(t); assert.equal(w.stroll(60_000), false); t.mock.timers.tick(3 * HOUR); w.watch(true); assert(!ride(w).on, 'nobody sits there for ever'); stands(w)
})
test('why it does not go: he sees it, gets down, and goes on foot', t => {
  for (const [more, being, says] of [[{ tired: 90 }, {}, /breathes fast/], [{ drink: 5 }, {}, /mouth of Rask is dry/], [{}, { food: 20 }, /pulls its head down to the ground/], [{}, { warm: 20 }, /shivers with cold/]] as const) {
    const w = up(t); Object.assign(files(w).horses[ID]!, more); Object.assign(horse(w), being)
    const heard = act(t, w, 'walk', { turn_degrees: 0, metres: 10 }); assert.match(heard, says); assert.match(heard, /You get down\./); assert(!ride(w).on); stands(w); assert(w.state.events.slice(-4).some(e => /^Walked/.test(e.text)))
    assert.match(does(t, w, 'climb on', ['Rask']), new RegExp(`${says.source}|too far away`)); assert(!ride(w).on); w.stop()
  }
  const w = up(t); t.mock.timers.tick(1); const night = world(t, ON, dirNew(), DRY + 14 * HOUR); Object.assign(night.state, { seen: allSeen(), born: DRY, woke: DRY + 13 * HOUR, x: AT[0], z: AT[1] }); pets(night).pulse(night.state, night.now()); pets(night).file.all = [steed({ until: DRY + 20 * HOUR })]; files(night).horses[ID] = { ...known }; assert.match(fact(raw(night, 'climb on', ['Rask'])), /^It is dark\./); w.stop()
})
test('a young one, a horse at a cart and full paws do not carry him', t => {
  const w = life(t, [...ON, 'cart'], { born: DRY - 3 * DAY }); assert.match(does(t, w, 'ride', ['Rask']), /is young/); assert.equal(ride(w).words, false)
  Object.assign(horse(w), { born: DRY - 60 * DAY }); w.grown.by('cart', c => { (c as unknown as { shows: () => object }).shows = () => ({ tied: { b1: ID } }) }); assert.match(does(t, w, 'ride', ['Rask']), /two shafts/); assert(!ride(w).on)
})
test('a horse that is ridden too much likes him less, and rest makes it well', t => {
  const w = up(t, { tired: 78, rope: 'rope' as never }), was = horse(w).trust; w.goTo(FAR); settle(t, w); assert(horse(w).trust < was, `${was} ${horse(w).trust}`); assert.match(said(w).join(), /sweat on the neck/)
  does(t, w, 'get down'); const { tired } = files(w).horses[ID]!; t.mock.timers.tick(3 * HOUR); w.grown.pulse(w.state, w.now()); assert(files(w).horses[ID]!.tired! < tired! - 20)
})
/** From one bank to the other through water where he cannot stand, and a horse can. */
const FORD = (() => {
  const walk = land(), g = horseLand(walk, [])
  for (let r = 4; r < 70; r += 1.5) for (let a = 0; a < 6.283; a += 1.5 / r) {
    const p: Pt = [LAND.at[0] + Math.cos(a) * r, LAND.at[1] + Math.sin(a) * r]; if (!walk.blocked(...p) || g.blocked(...p)) continue
    for (let b = 0; b < 3.1; b += 0.26) { const ends = [1, -1].map(s => { for (let d = 0.5; d < 9; d += 0.25) { const q: Pt = [p[0] + s * Math.sin(b) * d, p[1] + s * Math.cos(b) * d]; if (g.blocked(...q)) return; if (!walk.blocked(...q) && ground(...q) > -0.4) return [q[0] + s * Math.sin(b), q[1] + s * Math.cos(b)] as Pt } return undefined }); if (ends[0] && ends[1] && ends.every(e => !g.blocked(...e!) && !walk.blocked(...e!))) return ends as [Pt, Pt] }
  }
})()
test('through shallow water: he stays dry, each stop is on the bank, and he can stop nowhere in it', t => {
  assert(FORD, 'there is such a place in this land'); const [a, b] = FORD, w = up(t); bring(w, a); assert(ride(w).on)
  assert.match(fact(w.goTo(b)), /^You ride/); let deep = 0
  for (let i = 0; i < 400 && w.state.activity.kind === 'walk'; i++) { const p = poseAt(w.state, w.now()), top = water(p.x, p.z) - ground(p.x, p.z); assert(top < 0.5); if (walkable([]).blocked(p.x, p.z)) { deep++; w.hear('Hello') } t.mock.timers.tick(150) }
  assert(deep > 3, `${deep}`); settle(t, w); stands(w); assert(Math.hypot(w.state.x - b[0], w.state.z - b[1]) < 3.1); assert(ride(w).on)
})
test('the program stops in the middle of the water, and he comes out on the other side, also with an older program', t => {
  for (const grow of [ON, OFF, ['drive', 'needs', 'pace', 'sense'] as Grow[]]) {
    const [a, b] = FORD!, w = up(t); bring(w, a); w.goTo(b); let i = 0; while (!walkable([]).blocked(poseAt(w.state, w.now()).x, poseAt(w.state, w.now()).z) && i++ < 300) t.mock.timers.tick(150)
    assert(i < 300); w.changed(); w.save(); const now = w.now(); w.stop()
    const o = world(t, grow, dirOf(w), now + 20_000); settle(t, o); stands(o); assert(!o.state.died); w.stop(); o.stop()
  }
})
test('on, off, on, and a broken file: he is never stuck', t => {
  const w = up(t), dir = dirOf(w); w.save(); const now = w.now(); w.stop(); assert(existsSync(join(dir, 'ride.json')))
  let o = world(t, OFF, dir, now + 1000); assert.equal(o.grown.part('ride'), undefined); stands(o); assert.doesNotMatch(o.goTo(FAR), /ride/); settle(t, o); t.mock.timers.tick(2 * HOUR); pets(o).tick(o.now()); assert.notEqual(horse(o).job, 'ridden', 'it does again what it wants'); o.changed(); o.save(); const later = o.now(); o.stop()
  o = world(t, ON, dir, later + 1000); o.changed(); assert(!ride(o).on); stands(o); assert.equal(files(o).horses[ID]!.rides, 8, 'it still knows him'); o.stop()
  for (const bad of ['{', '[]', 'null', '{"on":5,"horses":[1]}', '{"on":{"id":"horse.99"},"horses":{"a":null,"horse.7":{"rides":"x"}}}', '{"on":{"id":"horse.7","trip":7}}']) { writeFileSync(join(dir, 'ride.json'), bad); o = world(t, ON, dir, later + 1000); o.changed(); assert(o.describe()); fact(o.goTo(AT)); settle(t, o); stands(o); o.stop() }
})
test('while he sits there the program can stop and start again', t => {
  const w = up(t), dir = dirOf(w), now = w.now(); w.save(); w.stop(); const o = world(t, ON, dir, now + 5000); o.changed(); assert(ride(o).on); assert.equal(horse(o).job, 'ridden'); assert.match(does(t, o, 'get down'), /slide down/); stands(o)
})
test('the horse is gone under him: he stands on the ground, and his walk ends', t => {
  for (const gone of [(w: World) => { pets(w).file.all = [] }, (w: World) => { horse(w).left = w.now() }, (w: World) => { delete horse(w).his }]) {
    const w = up(t); gone(w); w.changed(); assert(!ride(w).on); stands(w); act(t, w, 'walk', { turn_degrees: 0, metres: 5 }); w.stop()
    const [a, b] = FORD!, o = up(t); bring(o, a); o.goTo(b); let i = 0; while (!walkable([]).blocked(poseAt(o.state, o.now()).x, poseAt(o.state, o.now()).z) && i++ < 300) t.mock.timers.tick(150)
    gone(o); o.changed(); settle(t, o); assert(!ride(o).on); stands(o); assert.equal(o.state.activity.kind, 'idle'); o.stop()
  }
})
test('he dies on it, also in the water: he lies on dry ground, and the horse steps aside', t => {
  const [a, b] = FORD!, w = up(t); bring(w, a); w.goTo(b); let i = 0; while (!walkable([]).blocked(poseAt(w.state, w.now()).x, poseAt(w.state, w.now()).z) && i++ < 300) t.mock.timers.tick(150)
  w.state.body = { ...w.state.body, food: 0, water: 0, warm: 0, health: 1, fade: 1 }; live(w)
  assert(w.state.died); stands(w); assert(!ride(w).on); assert.notEqual(horse(w).job, 'ridden')
})
test('the clock goes back, or his time stood still: he sits there as before', t => {
  const w = up(t); ride(w).wentBack(w.now() - DAY, DAY); ride(w).held(HOUR); w.changed(); assert(ride(w).on); act(t, w, 'walk', { turn_degrees: 0, metres: 6 }); assert(ride(w).on); stands(w); for (const k of Object.values(files(w).horses)) assert(Number.isFinite(k.tired) && k.at! <= w.now())
})
test('his time stands still for a moment while he gets up: he stays on it', t => {
  const w = life(t); files(w).horses[ID] = { ...known }; raw(w, 'climb on', ['the horse']); if (!ride(w).on) raw(w, 'climb on', ['the horse']); if (!ride(w).on) raw(w, 'climb on', ['the horse'])
  assert(ride(w).on); ride(w).held(12_000); ride(w).pulse(w.state, w.now()); assert(ride(w).on); assert.equal(horse(w).job, 'ridden'); settle(t, w); assert(ride(w).on)
})
test('it carries more for him, and on foot that stays on the ground: nothing is lost', t => {
  const w = up(t), bare = (w: World) => w.making.tries.room; const on = bare(w); w.state.carry = { stone: { n: 12, old: 0, wet: 0 } } as World['state']['carry']; w.changed(); assert(w.making.tries.load < on)
  act(t, w, 'walk', { turn_degrees: 0, metres: 5 }); assert.equal(w.state.carry['stone']!.n, 12)
  does(t, w, 'get down'); act(t, w, 'walk', { turn_degrees: 180, metres: 12 }); const lies = w.state.heaps.reduce((n, h) => n + (h.has.stone?.n ?? 0), 0), kept = w.state.carry.stone?.n ?? 0; assert(lies > 0); assert.equal(lies + kept, 12); assert.match(w.state.news.join(' '), /too much for your paws/); assert(w.making.tries.load <= on - 9.9)
})
test('it goes into no home, and he goes in on foot', t => {
  const w = up(t), h = house(w); w.changed(); const says = fact(w.goTo([h.x, h.z], 'your house')); settle(t, w); assert(!ride(w).on || Math.hypot(w.state.x - h.x, w.state.z - h.z) > 1.4, says); stands(w); assert(Math.hypot(w.state.x - h.x, w.state.z - h.z) < 3.2, says); if (!ride(w).on) assert.match(`${says} ${w.state.news.join(' ')}`, /on foot|get down/)
  const o = up(t), s = shelter(o); o.changed(); o.goTo([s.x, s.z], 'your shelter'); settle(t, o); stands(o); o.stop()
})
test('fifty ways to say something: new words lead to the horse, and old words keep their answers', t => {
  const NEW: [string, string[], Partial<Try>?][] = [['ride', ['the horse']], ['climb on', ['Rask']], ['climb', ['the horse']], ['get on', ['the horse']], ['mount', ['Rask']], ['sit', [], { on: 'the horse' }], ['sit on', ['the back of the horse']], ['jump', [], { on: "the horse's back" }], ['jump on', ['Rask']], ['climb', ['onto the horse']], ['get up on', ['the horse']], ['ride', [], { on: 'Rask' }], ['use', ['the horse'], { idea: 'ride it to the lake' }], ['climb', ['the stone'], { idea: 'to get on the horse' }], ['jump', ['stone'], { idea: 'from the stone onto the back of Rask' }], ['swing', ['my leg'], { on: 'the horse' }], ['hop on', ['horse']], ['ride', []], ['straddle', ['the brown horse']], ['climb up', ['the horse']]]
  for (const [action, things, more] of NEW) { const w = life(t); files(w).horses[ID] = { ...known }; const says = fact(raw(w, action, things, more)); assert(ride(w).on, `${action} ${things.join()} ${more?.on ?? ''}: ${says}`); w.stop() }
  for (const [action, things, more] of [['lean', ['the horse']], ['lean', [], { on: 'Rask' }], ['lean on', ['the horse']], ['lean against', ['Rask']], ['lie', [], { on: 'the back of the horse' }]] as [string, string[], Partial<Try>?][]) { const w = life(t); assert.match(fact(raw(w, action, things, more)), /You lay your arms and your chest/, action); w.stop() }
  for (const [action, things, more] of [['get down', []], ['get off', ['the horse']], ['climb down', []], ['dismount', []], ['jump off', ['Rask']], ['slide down', ['from the horse']], ['get', [], { on: 'down' }]] as [string, string[], Partial<Try>?][]) { const w = up(t); fact(raw(w, action, things, more)); assert(!ride(w).on, action); w.stop() }
  const OLD: [string, string[], Partial<Try>?][] = [['climb', ['the stone']], ['climb', ['the tree']], ['climb on', ['the stone'], { idea: 'to see the lake' }], ['climb', ['the stone'], { idea: 'to look at the horse' }], ['sit', ['down']], ['sit down', []], ['sit', [], { on: 'the stone' }], ['sit beside', ['the horse']], ['sit', [], { on: 'beside the horse' }], ['jump', ['over the stream']], ['jump', [], { on: 'over the horse' }], ['jump', ['in the water']], ['get up', []], ['get', ['the stick']], ['lead', ['the horse'], { on: 'the cart' }], ['put', ['rope'], { on: 'the horse' }], ['tie', ['rope'], { on: 'the horse' }], ['tie', ['rope'], { on: 'the horse', idea: 'hitch it to the cart' }], ['stroke', ['the horse']], ['pat', ['the neck of the horse']], ['feed', ['grass'], { on: 'the horse' }], ['give', ['grass'], { on: 'Rask' }], ['call', ['Rask']], ['push', ['the horse']], ['lean', ['2 sticks'], { on: 'the stone' }], ['lean', ['stick', 'stick']], ['stand', ['up']], ['stand', ['the stick']], ['ride', ['the raft']], ['ride', ['the log']], ['get', ['water']], ['step', [], { on: 'the log' }], ['use', ['the stick'], { idea: 'draw a horse' }], ['throw', ['stick'], { on: 'the horse' }], ['milk', ['the horse']], ['go', ['to the horse']], ['rub', ['stick', 'stick']], ['lie', ['down']], ['take', ['the rope']], ['tie', ['stick', 'rope']]]
  for (const [action, things, more] of OLD) { const answer = [OFF, ON].map(g => { const w = life(t, g); w.state.carry = { rope: { n: 1, old: 0, wet: 0 }, stick: { n: 4, old: 0, wet: 0 }, grass: { n: 2, old: 0, wet: 0 } }; const says = raw(w, action, things, more); if (g === ON) assert(!ride(w).on, action); w.stop(); return says }); assert.equal(answer[1], answer[0], `${action} ${things.join()} ${more?.on ?? ''}`) }
  assert(NEW.length + OLD.length + 12 >= 50 && OLD.length * 2 >= NEW.length + OLD.length)
})
test('a life without a horse: no text, no file, no words in the tools, nothing for a window', t => {
  const w = life(t, ON, null), o = JSON.stringify(toolsFor(w)); assert.deepEqual(said(w), []); assert.equal(ride(w).shows(), undefined); assert.equal(ride(w).room, 0); act(t, w, 'walk', { turn_degrees: 0, metres: 5 }); assert(raw(w, 'ride', ['the horse'])); w.save(); assert(!existsSync(join(dirOf(w), 'ride.json'))); w.stop()
  const off = life(t, OFF, null); assert.equal(JSON.stringify(toolsFor(off)), o); off.stop()
  const his = life(t), a = toolsFor(his), e = JSON.stringify(a); assert.equal(a.length, toolsFor(life(t, OFF)).length); assert(e.length - o.length < 40 && e.includes('"get down"'), `${e.length - o.length}`)
})
test('all that he hears may be said, and while he sits there one line says so', t => {
  const seen = new Set<string>(), w = life(t), look = () => { for (const f of said(w)) seen.add(f) }, k = () => files(w).horses[ID]!
  look(); files(w).horses[ID] = { ...known, sat: undefined as never, walked: undefined as never }; look(); k().sat = 1; look(); k().walked = 1; w.state.carry = { rope: { n: 1, old: 0, wet: 0 } }; look(); k().tired = 70; look(); k().tired = 0; k().drink = 10; look(); k().drink = 80; horse(w).trust = 55; look()
  assert(seen.size >= 6, [...seen].join('\n')); for (const f of seen) assert(isFact(f), f)
  const o = up(t); assert.match(presentOf(o).join(' '), /You sit on the back of Rask, and your paws are in its mane\./)
})
test('the switch needs pets', () => { assert.throws(() => growsIn('ride'), /needs/); assert(growsIn('drive,needs,pace,sense,pets,ride').has('ride')) })
test('with a raft at the shore: he gets down before he goes over the water, and the horse goes on no raft', t => {
  const lake = new Sea(149, -15.5), edge = [...lake.all()].flatMap(o => { const l = landing(o.at); return l ? [l] : [] }), [shore, other] = edge.flatMap(a => edge.map(b => [a, b, Math.hypot(a[0] - b[0], a[1] - b[1])] as const)).sort((a, b) => b[2] - a[2])[0]!
  const w = life(t, [...ON, 'matter', 'laws', 'boat'], {}); files(w).horses[ID] = { ...known }; const g = walkable([]); let at: Pt = shore as Pt
  for (let a = 0; a < 6.3; a += 0.3) { const p: Pt = [shore[0] + 1.2 * Math.sin(a), shore[1] + 1.2 * Math.cos(a)]; if (!g.blocked(...p) && !horseLand(g, []).blocked(...p)) { at = p; break } }
  bring(w, at); for (let i = 0; i < 4 && !ride(w).on; i++) does(t, w, 'climb on', ['the horse']); assert(ride(w).on)
  const b = w.grown.part<Boat>('boat')!, q = b.water(shore as Pt)!; b.add({ kind: 'logs', n: 5, tied: 5, hold: 1, soak: 0, x: q[0], z: q[1], turn: 0 }); well(w)
  const says = fact(w.goTo(other as Pt, 'the other shore')); const a = w.state.activity; assert(a.kind === 'walk')
  if (a.trip) { assert.match(says, /^You get down from the horse\./); assert(!ride(w).on) } else assert(a.ride, says) // or it carries him round the water
  bring(w, at); w.state.activity = { kind: 'idle' }; if (!ride(w).on) for (let i = 0; i < 4 && !ride(w).on; i++) does(t, w, 'climb on', ['the horse']); assert(ride(w).on)
  const over = fact(w.walkTo('the other shore')), go = w.state.activity as World['state']['activity']; assert(go.kind === 'walk' && go.trip, over); assert.match(over, /^You get down from the horse\./); assert(!ride(w).on)
  settle(t, w); assert(!ride(w).on)
})
test('hours without the program: nobody sleeps on the back of a horse', t => {
  for (const goes of [false, true]) for (const h of [2, 9]) { const w = up(t), dir = dirOf(w); if (goes) w.goTo(FAR); w.save(); const now = w.now(); w.stop(); const o = world(t, ON, dir, now + h * HOUR); assert(!ride(o).on); assert.equal(o.state.activity.kind, 'idle'); stands(o); o.stop() }
})
test('through a wall and over water there is no way to its back', t => {
  const w = life(t), h = house(w); files(w).horses[ID] = { ...known }; Object.assign(w.state, { x: h.x, z: h.z })
  const out = Array.from({ length: 60 }, (_, i): Pt => { const r = 2 + (i % 10) * 0.1, a = Math.floor(i / 10) * 1.05; return [h.x + Math.sin(a) * r, h.z + Math.cos(a) * r] }).find(p => !homeAt(w.state.built, ...p))!; horse(w).path = [out, [out[0] + 0.001, out[1]]]; w.changed()
  for (const a of ['climb on', 'lean on']) assert.match(fact(raw(w, a, ['Rask'])), /You are inside, and Rask stands outside/)
  assert(!ride(w).on); w.stop(); const o = life(t); files(o).horses[ID] = { ...known }; o.state.afloat = { id: 'r' } as never; assert.match(fact(raw(o, 'climb on', ['Rask'])), /Water is between you and Rask/); assert(!ride(o).on); o.state.afloat = undefined
})
test('two horses: he comes to the one that he means', t => {
  const w = life(t), by: Pt = [AT[0], AT[1] + 1.6]; files(w).horses[ID] = { ...known }; const { name: _, his: __, ...wild } = steed({ look: 1, trust: 30, path: [by, [by[0], by[1] + 0.001]] }); pets(w).file.all.push({ ...wild, name: null, id: 'horse.8' } as Being); w.changed()
  for (const n of ['the pale yellow horse', 'the yellow horse', 'the other horse']) { const it = pets(w).file.all.at(-1)!; it.path = [by, [by[0], by[1] + 0.001]]; it.job = 'visit'; assert.match(fact(raw(w, 'climb on', [n])), /steps aside|too far|walks on/, n); assert(!ride(w).on, n) }
  assert.match(does(t, w, 'climb on', ['the brown horse']), /on the back of Rask/)
})
test('the words of the horse and another animal, and no horse at all in them', t => {
  const w = life(t), by: Pt = [AT[0], AT[1] + 1.6]; files(w).horses[ID] = { ...known }; pets(w).file.all.push({ ...steed({ kind: 'cow', name: 'Mu', path: [by, [by[0], by[1] + 0.001]] }), id: 'cow.8' } as Being); w.changed()
  assert.match(does(t, w, 'ride', ['the cow']), /Mu steps aside|no place for you/); assert.match(does(t, w, 'get down'), /You stand on the ground/); assert(!ride(w).on)
  assert.doesNotMatch(raw(w, 'press', ['my paw'], { on: 'the horse' }), /lay your arms and your chest/); settle(t, w)
  assert.match(does(t, w, 'climb on'), /on the back of Rask/); assert.match(does(t, w, 'get down'), /slide down/)
  assert.match(does(t, w, 'climb on', ['the stone'], { idea: 'reach the back of Rask' }), /on the back of Rask/)
})
test('a horse that sleeps gets up first', t => { const w = life(t, ON, { then: 'sleep' }); files(w).horses[ID] = { ...known }; assert.match(does(t, w, 'climb on', ['Rask']), /^Rask gets up on its legs\. You jump/); assert.equal(at(w).does, 'stand') })
test('the words of a ride are true on each ground: nothing of grass, which snow can cover', t => {
  const w = up(t, { rides: 0, walked: undefined }), says = [w.goTo(FAR)]; settle(t, w); says.push(...w.state.news); assert.doesNotMatch(says.join(' '), /grass/)
})
test('in shallow water each animal stands on the bed, and its body is over the water', () => {
  assert.equal(lowest('horse'), WATER - 0.45 * 1.35); assert(lowest('horse') < WADE - 0.3); assert(lowest('cow') < WADE); assert(lowest('pig') < WADE); assert.equal(lowest('mouse'), WATER - 0.07); assert(lowest('horse', 0.3) > lowest('horse'))
  const wet = (() => { for (let r = 5; r < 160; r += 1.5) for (let a = 0; a < 6.28; a += 0.1) { const p: Pt = [LAND.at[0] + Math.sin(a) * r, LAND.at[1] + Math.cos(a) * r], y = ground(...p); if (y < WATER - 0.2 && y > WATER - 0.4) return p } throw new Error('no water') })()
  for (const kind of ['horse', 'cow'] as const) { const p = beingAt({ kind, path: [wet, [wet[0] + 0.001, wet[1]]], start: 0, pace: 0.7, then: 'stand' }, 1e6, { built: [] } as never); assert(Math.abs(p.y - ground(p.x, p.z)) < 0.01, kind) }
})
