/** What last filled his belly, his traps that he has not looked into, and what he sees when he does. */
import { heap, LAND, NATURE, settle, SOURCES, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { ate, fromBefore, mealSays, noMeals, trapSays, trapsNow, type Look } from '../src/server/belly.ts'
import { waits } from '../src/server/keep.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, until } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { mayReachHim, setGrow } from '../src/shared/grow.ts'
import { blocked, waterNear, type Pt } from '../src/shared/land.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { allSeen } from '../src/shared/seen.ts'

const BORN = Date.UTC(2027, 5, 1), MORNING = BORN + 5 * DAY + until(6, BORN)
const MEAL = /\b(heavy and good|belly quiet|last quiet|you ate|did not fill)\b/, TRAP = /\b(looked into|made your fish trap)\b/, OURS = (l: string) => MEAL.test(l) || TRAP.test(l)
/** On dry ground at water where no fish lives. */
const BANK = (() => { for (const p of NATURE) if (['pool', 'lake', 'stream', 'river'].includes(p.name)) for (let r = 0; r < 9; r += 0.5) for (let a = 0; a < 6.28; a += 0.3) { const at: Pt = [p.stand[0] + Math.sin(a) * r, p.stand[1] + Math.cos(a) * r], w = blocked(...at) ? null : waterNear(...at, 1); if (w && !sourcesNear(at, 1.6).some(o => o.what === 'fish')) return { at, water: w } } throw new Error('no bank') })()
function world(t: TestContext, grow = true, now = MORNING) {
  setGrow(grow ? ['drive'] : []); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-belly-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, woke: now - 5 * HOUR, items: [], seen: allSeen() }); w.mortal = false; body(w, 80); w.describe()
  return { w, dir }
}
const body = (w: World, food: number) => { const now = w.now(); w.state.body = { ...w.state.body, at: now, food, water: 80, warm: 70, health: 90, wet: 0, fear: 0, sick: 0 }; Object.assign(w.state, { relieved: now, washed: now }) }
const carry = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const stand = (w: World, [x, z]: Pt) => Object.assign(w.state, { x, z, activity: { kind: 'idle' } })
const trap = (w: World) => { const b = thing(w, 'fish trap', { x: BANK.water[0], z: BANK.water[1], turn: 0 }, { mix: { weave: { of: 'reed', n: 7, has: 7, need: 7, fit: 0.65, parts: { reed: 7 } } } }); w.changed('Built the fish trap'); return b }
const fish = (w: World, b: { id: string; x: number; z: number }, n: number) => { w.state.heaps = [...w.state.heaps.filter(h => h.in !== b.id), ...(n ? [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { fish: { n, old: 0, wet: 0 } } }] : [])] }
const eats = (t: TestContext, w: World, what: string) => { t.mock.method(Math, 'random', () => 0.99); const says = w.eat(what); assert.equal(w.state.activity.kind, 'eat', says); t.mock.timers.tick(60_000); return says }
const lines = (w: World) => w.describe().split('\n').filter(OURS)
const later = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours; i++) t.mock.timers.tick(HOUR); w.state.activity = { kind: 'idle' } }

test('his real days again: fish from the trap filled him, he looked one time and it was empty, and he lives on herbs', t => {
  const { w } = world(t), b = trap(w), heard: string[] = [], home: Pt = LAND.at
  stand(w, BANK.at); later(t, w, 3); fish(w, b, 2); body(w, 20); assert.match(eats(t, w, 'fish'), /lies heavy and good/); w.state.body.sick = 0
  t.mock.timers.tick(until(6, w.now())); stand(w, BANK.at); fish(w, b, 0); assert.match(w.making.tries.gather('fish'), /^There is no fish within reach\. Your fish trap is empty now\./)
  stand(w, home); const start = w.now()
  for (let h = 1; h <= 40; h++) {
    later(t, w, 1); const hour = hourOf(w.now()); body(w, 14); if (h === 6) fish(w, b, 2)
    if (h % 7 === 0) { carry(w, { herbs: 3 }); eats(t, w, 'herbs') }
    if (hour > 21 || hour < 5.5) { w.state.woke = w.now(); continue } // he sleeps
    for (const l of lines(w)) heard.push(`${h}: ${l}`)
  }
  t.diagnostic(heard.join(' | '))
  assert(heard.some(l => /fish from your fish trap/.test(l) && /yesterday|two days ago/i.test(l)), heard.join('\n')); assert(heard.some(l => /The herbs of today did not fill it\./.test(l)))
  assert(heard.some(l => /(You last looked into your fish trap yesterday, early in the morning\.|Yesterday, early in the morning, you looked into your fish trap)/.test(l)))
  assert(heard.length >= 4 && heard.length <= 10, `${heard.length} in ${(w.now() - start) / DAY} days`)
  for (const l of heard) { const says = l.replace(/^\d+: /, ''); assert(mayReachHim(says), says); assert.doesNotMatch(says, /\b(should|could|must|maybe|perhaps|need|better|try|now)\b/i) }
  stand(w, BANK.at); assert.match(w.lookAt('fish trap'), /(A fish is|Some fish are) in it\.$/); stand(w, home); later(t, w, 3); assert.deepEqual(w.describe().split('\n').filter(l => TRAP.test(l)), [])
})

test('beside his own trap he always sees what is in it, and from further away he sees that he cannot', t => {
  const { w } = world(t), b = trap(w), eatsNone = () => w.eat('fish')
  stand(w, BANK.at); assert.equal(w.lookAt('fish trap'), 'A fish trap of reed. No fish is in it now.'); assert.match(eatsNone(), /^There is no fish here that you can eat\. Your fish trap is empty now\./)
  fish(w, b, 1); assert.equal(w.lookAt('fish trap'), 'A fish trap of reed. A fish is in it.'); fish(w, b, 2); assert.equal(w.lookAt('fish trap'), 'A fish trap of reed. Some fish are in it.')
  stand(w, LAND.at); assert.match(w.lookAt('fish trap'), /^You look at the fish trap\. It is (not far|far away|a few steps away), and you cannot see into it from here\.$/)
  // What swam into it he did not lay there, and he cannot know of it.
  assert.doesNotMatch(w.making.tries.gather('fish'), /once laid|trap/)
})

test('with the switch off all is as before', t => {
  const { w, dir } = world(t, false), b = trap(w); stand(w, BANK.at); assert.doesNotMatch(w.making.tries.gather('fish'), /trap/)
  stand(w, LAND.at); assert.doesNotMatch(w.lookAt('fish trap'), /see into/); fish(w, b, 2); assert.match(w.making.tries.gather('fish'), /once laid/)
  body(w, 20); later(t, w, 30); assert.deepEqual(lines(w), []); assert.throws(() => readFileSync(join(dir, 'feels.json')))
})

test('where the food was from is said only when one place can be meant', t => {
  const { w, dir } = world(t), b = trap(w), last = () => { w.save(); return (JSON.parse(readFileSync(join(dir, 'feels.json'), 'utf8')) as { meals: { last?: { from?: string } } }).meals.last?.from }
  stand(w, BANK.at); fish(w, b, 2); body(w, 25); w.making.tries.gather('fish'); settle(t, w); stand(w, LAND.at); w.state.heaps = []; body(w, 25); eats(t, w, 'fish'); assert.equal(last(), 'your fish trap')
  stand(w, LAND.at); heap(w, { fish: 2 }); stand(w, BANK.at); fish(w, b, 2); t.mock.timers.tick(2 * HOUR); fish(w, b, 2); stand(w, BANK.at); w.state.carry = {}; body(w, 25); w.making.tries.gather('fish'); settle(t, w); stand(w, LAND.at); body(w, 25); eats(t, w, 'fish'); assert.equal(last(), undefined, 'other fish lay at his place')
  stand(w, [LAND.at[0] + 0.5, LAND.at[1]]); w.state.carry = {}; heap(w, { fish: 2 }); fish(w, b, 2); t.mock.timers.tick(2 * HOUR); stand(w, BANK.at); fish(w, b, 2); w.grown.feels!.got(w.state, 'fish', 1); body(w, 25); eats(t, w, 'fish'); assert.equal(last(), undefined)
})

test('nothing is said when nothing filled him, when he is not hungry, or right after the meal', () => {
  const now = MORNING + 8 * HOUR, s = (food: number) => ({ born: BORN, woke: MORNING, body: { food } }) as never, small = ate(noMeals, 'herbs', 6, 20, MORNING); assert.equal(small.last, undefined); assert.equal(mealSays(small, s(10), now), undefined)
  const good = ate(small, 'fish', 32, 60, now - DAY); assert.equal(mealSays(good, s(40), now), undefined); assert.equal(mealSays(good, s(20), now - DAY + HOUR), undefined); assert.equal(mealSays(good, s(20), now), 'Yesterday fish lay heavy and good in your belly.')
  assert.equal(mealSays(ate(good, 'roots', 21, 58, now - 5 * HOUR), s(20), now), 'Yesterday fish lay heavy and good in your belly.', 'his belly was quiet after the roots'); assert.equal(mealSays(ate(good, 'roots', 7, 20, now - 5 * HOUR), s(20), now), 'Yesterday fish lay heavy and good in your belly. The roots of today did not fill it.')
  assert.equal(ate(ate(noMeals, 'fish', 16, 26, now), 'nuts', 24, 50, now + HOUR / 4).last?.after, 50, 'two parts of one meal')
  assert.equal(mealSays(ate(noMeals, 'nuts', 24, 70, now - 2 * DAY), s(20), now), 'Two days ago nuts made your belly quiet.')
})

test('a life from before this was written down: only what his memory holds, and of a trap only that he did not look today', t => {
  const old = fromBefore([{ at: MORNING - 2 * DAY, text: 'Ate fish' }, { at: MORNING - DAY, text: 'Ate bunches of herbs' }, { at: MORNING - DAY, text: 'Bo said: "Ate fish"' }]), s = { born: BORN, woke: MORNING, body: { food: 13 } } as never
  assert.equal(mealSays(old, s, MORNING), 'Two days ago you ate fish.'); assert.equal(mealSays(ate(old, 'herbs', 6, 19, MORNING), s, MORNING), 'Two days ago you ate fish. The herbs of today did not fill your belly.'); assert.deepEqual(fromBefore([{ at: 1, text: 'Ate roots' }]), noMeals)
  const { w, dir } = world(t); stand(w, LAND.at); trap(w); w.save(); w.stop(); const file = join(dir, 'feels.json'), { traps, meals, by, ...rest } = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>; assert(traps && by); void meals; writeFileSync(file, JSON.stringify(rest))
  const again = new World(dir); t.after(() => again.stop()); again.mortal = false; again.describe(); stand(again, LAND.at); assert.deepEqual(lines(again), []); later(t, again, 25); body(again, 80); assert.deepEqual(lines(again), ['You have not looked into your fish trap today.'])
  // Another program ran for some time and wrote nothing here: what he did then nobody knows.
  again.lookAt('fish trap'); stand(again, BANK.at); again.lookAt('fish trap'); again.save(); again.stop(); const saved = join(dir, 'world.json'), s2 = JSON.parse(readFileSync(saved, 'utf8')) as { events: object[] }; s2.events.push({ at: again.now() + HOUR, text: 'Sat down' }); writeFileSync(saved, JSON.stringify(s2))
  t.mock.timers.tick(2 * HOUR); const third = new World(dir); t.after(() => third.stop()); third.mortal = false; third.changed('Stood up'); third.save(); assert.equal((JSON.parse(readFileSync(file, 'utf8')) as { traps: Record<string, Look> }).traps[third.state.built[0]!.id]!.is, 'unknown')
})

test('a trap that he made and never looked into, and one of two; it does not come again soon, and less when it is of no use to him', () => {
  const b = (id: string) => ({ id, what: 'fish trap', name: 'fish trap', x: 0, z: 0, left: 0, work: 2, mix: {}, wear: 0 }), s = (food: number, ids: string[]) => ({ born: BORN, x: 90, z: 0, heaps: [], built: ids.map(b), body: { food } }) as never
  const at = MORNING - DAY, made: Record<string, Look> = { a: { at, is: 'made', n: 0 } }; assert.equal(trapSays(made, s(80, ['a']), MORNING)?.says, 'You made your fish trap yesterday, and you have not looked into it since then.')
  assert.equal(trapSays({ a: { at: MORNING - 5 * HOUR, n: 0 } }, s(10, ['a']), MORNING), undefined); assert.equal(trapSays({ ...made, c: { at: at - DAY, n: 0 } }, s(80, ['a', 'c']), MORNING)?.says, 'You last looked into one of your fish traps two days ago, early in the morning.')
  const days = (food: number) => { let look: Look = { at, n: 0 }, n = 0; for (let h = 0; h < 240; h++) { const now = MORNING + h * HOUR; if (hourOf(now) < 5.5 || hourOf(now) > 21) continue; if (trapSays({ a: look }, s(food, ['a']), now)) { n++; look = { ...look, told: now, n: look.n + 1 } } } return n }
  assert(days(80) <= 8, `${days(80)}`); assert(days(10) <= 13, `${days(10)}`)
})

// ---- from the review

const fromOf = (w: World, dir: string, what: string) => { w.save(); return (JSON.parse(readFileSync(join(dir, 'feels.json'), 'utf8')) as { meals?: { from: Record<string, { of: string; n: number }> } }).meals?.from[what]?.of }
const drops = (w: World, has: Have) => { heap(w, has); w.changed() } // a gift, a fox, or what a bag held
test('any other way in takes the place away from a food: a gift, what an animal drops, and what he holds; what is lost does not', t => {
  const { w, dir } = world(t), b = trap(w), catches = () => { w.state.carry = {}; w.state.heaps = []; w.changed(); stand(w, BANK.at); fish(w, b, 2); w.making.tries.gather('fish'); assert.equal(fromOf(w, dir, 'fish'), 'your fish trap'); settle(t, w); stand(w, LAND.at); assert.equal(fromOf(w, dir, 'fish'), 'your fish trap'); assert.equal(w.state.carry.fish?.n, 2) }
  catches(); drops(w, { 'cooked fish': 1 }); assert.equal(fromOf(w, dir, 'fish'), '')
  catches(); w.state.carry = {}; w.changed(); drops(w, { 'cooked fish': 2 }); assert.equal(fromOf(w, dir, 'fish'), '', 'all of his own was gone before'); body(w, 5); eats(t, w, 'cooked fish'); body(w, 14); later(t, w, 20); body(w, 14); const says = lines(w).join(); assert.match(says, /cooked fish/); assert.doesNotMatch(says, /from your fish trap/)
  catches(); w.state.carry = { fish: { n: 1, old: 0, wet: 0 } }; w.changed(); assert.equal(fromOf(w, dir, 'fish'), 'your fish trap'); w.state.carry = { 'cooked fish': { n: 1, old: 0, wet: 0 } }; w.changed(); body(w, 5); eats(t, w, 'cooked fish'); assert.equal(fromOf(w, dir, 'fish'), 'your fish trap')
  const f = w.grown.feels!; w.state.carry = {}; w.state.heaps = []; f.got(w.state, 'fruit', 1); f.loose('fruit'); assert.equal(fromOf(w, dir, 'fruit'), '')
})

test('what he takes inside a try is from that place too, and what was there before makes it uncertain', t => {
  const at = SOURCES.find(o => o.what === 'roots')!, { w, dir } = world(t); w.state.carry = {}; w.state.heaps = []; stand(w, at.at as Pt); const roots = () => (w.state.carry.roots?.n ?? 0) + w.state.heaps.reduce((n, h) => n + (h.has.roots?.n ?? 0), 0)
  w.making.tries.attempt({ action: 'rub', things: ['1 root'], idea: 'to clean the root' }); settle(t, w); assert(roots() > 0 || fromOf(w, dir, 'roots') !== undefined, 'the try took it'); const place = fromOf(w, dir, 'roots'); assert(place !== undefined); drops(w, { roots: 2 }); assert.equal(fromOf(w, dir, 'roots'), '')
})

test('a meal that lies heavy always fills, also when he was almost empty', t => {
  const { w } = world(t), b = trap(w); stand(w, BANK.at); fish(w, b, 2); body(w, 6); assert.match(eats(t, w, 'fish'), /It lies heavy and good in your belly/); stand(w, LAND.at); later(t, w, 8); body(w, 14)
  const says = lines(w).join(); assert.match(says, /fish from your fish trap/); assert.doesNotMatch(says, /did not fill/)
})

test('of the time before this was written down he never hears that nothing filled him since then', () => {
  const s = { born: BORN, woke: MORNING, body: { food: 13 } } as never, m = ate(fromBefore([{ at: MORNING - 3 * DAY, text: 'Ate fish' }]), 'herbs', 6, 19, MORNING - DAY)
  assert.equal(mealSays(m, s, MORNING), 'Three days ago you ate fish.')
})

test('a stop of the program while he does nothing takes nothing from what is known', t => {
  const { w, dir } = world(t); trap(w); stand(w, BANK.at); w.lookAt('fish trap'); w.grown.feels!.ate(w.state, 'nuts', 30, w.now()); stand(w, LAND.at); w.changed('Sat down'); w.save(); w.stop(); t.mock.timers.tick(3 * HOUR)
  const again = new World(dir); t.after(() => again.stop()); again.save(); assert(again.state.events.some(e => e.text === 'Woke up'), 'he slept through it')
  const f = JSON.parse(readFileSync(join(dir, 'feels.json'), 'utf8')) as { meals: { last?: object }; traps: Record<string, Look> }; assert(f.meals.last); assert.deepEqual(Object.values(f.traps).map(o => o.is), [undefined])
})

test('to mend his trap and to begin to take it apart is a look into it', t => {
  for (const does of [(w: World) => { carry(w, { reed: 8 }); return w.making.tries.attempt({ action: 'weave', things: ['8 reeds'], idea: 'to mend the fish trap', on: 'fish trap' }) }, (w: World) => w.making.tries.takeApart('fish trap')]) {
    const { w, dir } = world(t), b = trap(w); b.wear = 0.6; stand(w, BANK.at); const look = () => { w.save(); return (JSON.parse(readFileSync(join(dir, 'feels.json'), 'utf8')) as { traps: Record<string, Look> }).traps[b.id]! }
    assert.equal(look().is, 'made'); const says = does(w); assert(['work', 'apart'].includes(w.state.activity.kind), says); w.state.activity = { kind: 'idle' }; assert.deepEqual([look().is, look().at], [undefined, w.now()], says); w.stop(); t.mock.timers.reset()
  }
})

const one = { id: 'a', what: 'fish trap', name: 'fish trap', x: 0, z: 0, left: 0, work: 2, mix: {}, wear: 0 }, some = (food: number, events: [number, string][] = []) => ({ born: BORN, x: 90, z: 0, heaps: [], built: [one], body: { food }, events: events.map(([at, text]) => ({ at, text })) }) as never
test('"today" begins in the early morning, never at midnight', () => {
  const look: Record<string, Look> = { a: { at: MORNING - 16 * HOUR, is: 'unknown', n: 0 } }, at = (h: number) => trapSays(look, some(20), MORNING + (h - 6) * HOUR)?.says
  for (const h of [0, 0.5, 2, 4.9]) assert.equal(at(h), undefined, `${h}`); assert.equal(at(5.1), 'You have not looked into your fish trap today.')
})

test('his first start with this version: he hears soon that he has not looked today, only when that is certain', () => {
  const now = MORNING + HOUR, said = (food: number, events: [number, string][], after = 0) => trapSays(trapsNow({}, some(food, events), now), some(food), now + after * HOUR)?.says, slept: [number, string][] = [[now - 9 * HOUR, 'Fell asleep on the ground'], [now - HOUR / 2, 'Woke up']]
  assert.equal(said(20, slept), 'You have not looked into your fish trap today.'); assert.equal(said(80, slept), undefined, 'he is not hungry, so it can wait')
  for (const e of ['Walked to the fish trap', 'Walked a part of the way to the lake', 'Went to sleep in the bed']) assert.equal(said(20, [...slept, [now - HOUR / 4, e]]), undefined, e)
  assert.equal(said(20, [[now - HOUR / 2, 'Woke up']]), undefined, 'nobody knows how his day began'); assert.equal(said(20, [...slept, [now - HOUR / 4, 'Walked to the lake']], 21.9), undefined); assert.equal(said(20, [...slept, [now - HOUR / 4, 'Walked to the lake']], 22.5), 'You have not looked into your fish trap today.')
})

test('after the guardian angel filled his belly no older meal is the last one that did', t => {
  for (const what of ['food', 'all', 'warm'] as const) { const { w } = world(t); stand(w, LAND.at); w.grown.feels!.ate(w.state, 'nuts', 30, w.now()); later(t, w, 8); body(w, 14); w.give(what); body(w, 14); w.state.news = []; assert.equal(lines(w).some(l => /nuts/.test(l)), what === 'warm', what); w.stop(); t.mock.timers.reset() }
})

test('a meal while he is ill already is written down, and the one that makes him ill is not', t => {
  for (const sick of [true, false]) {
    const { w, dir } = world(t); w.mortal = true; body(w, 40); if (sick) w.state.body.sick = w.now() + 20 * HOUR
    w.acts({ kind: 'eat', what: 'fish', food: 32, drink: 0, ill: true, start: w.now(), until: w.now() + 20_000 }); t.mock.timers.tick(30_000); w.save(); const f = JSON.parse(readFileSync(join(dir, 'feels.json'), 'utf8')) as { meals?: { last?: { of: Have } } }
    assert.equal(!!f.meals?.last?.of.fish, sick); w.stop(); t.mock.timers.reset()
  }
})

test('a start alone leaves nothing waiting for the disk', t => {
  const { w, dir } = world(t), file = join(dir, 'feels.json'); trap(w); w.save(); w.stop(); rmSync(file); const again = new World(dir); again.stop(); assert(!waits(file))
})

test('the fish in his trap come before those that swim there, and an empty trap leaves all as it is', t => {
  const wild = SOURCES.filter(o => o.what === 'fish').flatMap(o => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap(i => [0.6, 1, 1.4].map((r): Pt => [o.at[0] + Math.cos(i * 0.52) * r, o.at[1] + Math.sin(i * 0.52) * r]))).find(p => !blocked(...p) && waterNear(...p, 1.4)); assert(wild)
  const water = waterNear(...wild, 1.4)!, run = (grow: boolean, n: number) => { const { w } = world(t, grow), b = trap(w); Object.assign(b, { x: water[0], z: water[1] }); w.state.carry = {}; stand(w, wild); fish(w, b, n); const says = w.making.tries.gather('fish'), kind = w.state.activity.kind; settle(t, w); const left = w.state.heaps.find(h => h.in === b.id)?.has.fish?.n ?? 0, has = w.state.carry.fish?.n; w.stop(); t.mock.timers.reset(); return { says, kind, left, has } }
  const full = run(true, 2); assert.deepEqual([full.kind, full.left, full.has], ['gather', 0, 2], full.says)
  const empty = run(true, 0), before = run(false, 0); assert.deepEqual(empty, before); assert.equal(empty.kind, 'try'); assert.deepEqual([run(false, 2).kind, run(false, 2).left], ['try', 2], 'without his drive as before')
})
