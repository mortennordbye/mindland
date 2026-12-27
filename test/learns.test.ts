/** His questions come to an end: a crumb on his tongue, what the animals eat, fish that he sees, the first steps of trust, and the last thing that the world can say to the third same question. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { at, heap, SOURCES, thing } from './home.ts'
import { quiet } from './quick.ts'
import { ENDS, Learns, MOST_ASKED, MOST_TAKES, type Asks, type LearnsFile } from '../src/server/learns.ts'
import { isFact } from '../src/server/said.ts'
import { whereItIs } from '../src/server/sights.ts'
import { World } from '../src/server/world.ts'
import { live } from '../tools/grow-lives.ts'
import { stepsOf } from '../tools/measure.ts'
import { POLICIES, type Policy } from '../tools/minds.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { plainOf, spark, STUFF, stuff } from '../src/shared/craft.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { waterNear } from '../src/shared/land.ts'
import { EATS, earlyStep, earlyWords, FELT, fishSeen, tongueOf, trapFish } from '../src/shared/learns.ts'
import { amountAt, inSeason, MATERIALS, sourceOf } from '../src/shared/nature.ts'
import { isLight, rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'

const T0 = Date.UTC(2026, 10, 2, 1)
afterEach(() => setGrow([]))
type Life = { w: World; s: State; l: Learns; dir: string; clock: { now: number }; free(): void }
/** A world whose clock goes only when the test says so. His body is free at once. */
function life(t: TestContext, grow: Grow[] = ['learns'], dir = mkdtempSync(join(tmpdir(), 'ai-learns-'))): Life {
  setGrow(grow)
  const clock = { now: T0 }, w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() })
  t.after(() => w.stop())
  const s = new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => Reflect.set(w.state, k, v) })
  s.seen = allSeen(); Object.assign(s.body, { food: 60, water: 90, health: 90, calm: 80, sick: 0 })
  return { w, s, l: w.grown.part<Learns>('learns')!, dir, clock, free: () => { s.activity = { kind: 'idle' } } }
}
/** A time from here on at which this is so. */
const when = (o: Life, ok: () => boolean) => { for (let i = 0; i < 48 * 24 && !ok(); i++) o.clock.now += HOUR; assert(ok(), 'such a time comes'); return o.clock.now }
const has = (s: State, what: string, n = 3, old = 0) => { s.carry = { ...s.carry, [what]: { n, old, wet: 0 } } }
/** A crumb of what he carries. */
const crumb = ({ s, l }: Pick<Life, 's' | 'l'>, words: string) => l.crumb(words, what => (s.carry[what] ? { what, old: s.carry[what].old } : undefined))
const stand = (s: State, [x, z]: readonly [number, number]) => Object.assign(s, { x, z })
const LETTERS = 'abcdefghijklmnopqrstuvwxyz', word = (i: number) => [...String(i)].map(c => LETTERS[+c]).join('')

test('off is nothing: no part, no file, and the words of before', t => {
  const { w, s, dir } = life(t, ['drive']), src = SOURCES.find(o => o.what === 'mushrooms')!
  assert.equal(w.grown.part('learns'), undefined); stand(s, [src.at[0] + 6, src.at[1]]); s.seen.things[src.id] = 1
  assert.match(w.lookAt('mushrooms'), /to see more\.$|You see no|^A mushroom/); assert.equal(whereItIs(s, src.at), '')
  has(s, 'mushrooms'); w.eat('a crumb of mushroom'); assert.equal(s.activity.kind, 'eat', 'as before he eats a whole one')
  w.save(); assert(!existsSync(join(dir, 'learns.json')))
})

test('his tongue says what eating it does: what is mild has no risk of its own, and what has one is not mild', () => {
  for (const k in STUFF) {
    const { risk = 0 } = stuff(k), tongue = tongueOf(k)
    assert.equal(tongue !== 'mild', risk >= FELT, `${k}: ${tongue}`); assert(tongue !== 'mild' || risk < 0.01, k)
  }
  assert.deepEqual(['mushrooms', 'cooked mushrooms', 'fish', 'cooked fish', 'roots', 'berries'].map(tongueOf), ['burns', 'bitter', 'sour', 'mild', 'mild', 'mild'])
  for (const [name, all] of Object.entries(EATS)) for (const k of all) assert(stuff(k).food, `${name}: ${k}`)
})

test('a crumb costs nothing of the thing, and only words for so little are a crumb', t => {
  const { w, s, l, dir, free } = life(t)
  has(s, 'mushrooms'); has(s, 'berries'); has(s, 'stick')
  const food = s.body.food
  assert.match(w.eat('a small bite of mushroom'), /burns on your tongue, and you spit it out/); assert.equal(s.carry.mushrooms!.n, 3); assert.equal(s.body.calm, 76); assert.equal(s.body.food, food)
  assert.equal(s.activity.kind, 'try'); free()
  assert.equal(w.making.tries.attempt({ action: 'taste', things: ['berries'] }), 'The crumb is mild on your tongue, and a little sweet. Nothing burns.'); assert.equal(s.body.calm, 76); free()
  assert.match(w.making.tries.attempt({ action: 'lick', things: ['stick'] }), /no food/); free()
  for (const no of ['mushroom', 'a bite of mushroom', 'two mushrooms', 'a crumb of nuts', 'crumb', 'bite stick']) assert.equal(crumb({ s, l }, no), undefined, no)
  has(s, 'fruit', 1, 0.9); assert.match(crumb({ s, l }, 'taste the fruit')!, /sour .* not fresh/); assert.equal(l.file.tongue.fruit, undefined, 'only this one is bad'); free()
  assert.match(w.lookAt('mushrooms'), /A crumb of it burned on your tongue\.$/)
  w.save(); assert.deepEqual(Object.keys((JSON.parse(readFileSync(join(dir, 'learns.json'), 'utf8')) as LearnsFile).tongue).sort(), ['berries', 'mushrooms', 'stick'])
})

test('a crumb never becomes a meal: he reaches for it as far as for a meal, and one of what is cooked is one of that', t => {
  const { w, s, free } = life(t); s.carry = {}
  heap(w, { mushrooms: 4 }); s.heaps.at(-1)!.x = s.x + 2 // further than his paws, and beside him
  assert.match(w.eat('a crumb of mushroom'), /^The crumb burns/); assert.equal(s.heaps.at(-1)!.has.mushrooms!.n, 4); assert.equal(s.activity.kind, 'try'); free()
  s.heaps = []; has(s, 'cooked fish'); assert.match(w.eat('a crumb of fish'), /^The crumb is mild/); assert.equal(s.carry['cooked fish']!.n, 3); free()
  // Cooked mushrooms are good food: they are a little bitter, and that costs him nothing.
  const { calm } = s.body; s.carry = {}; has(s, 'cooked mushrooms'); assert.equal(w.eat('a crumb of mushroom'), 'The crumb is a little bitter on your tongue.'); assert.equal(s.body.calm, calm); free()
  s.carry = {}; has(s, 'mushrooms'); assert.match(w.eat('mushroom'), /They taste of earth, and they burn a little on your tongue\./, 'a whole one is as its crumb')
})

test('what was salty stays salty', t => {
  const { w, s, l, free } = life(t); has(s, 'stone'); const old = stuff('stone'); Object.assign(old, { salt: 1 }); t.after(() => { delete (old as { salt?: number }).salt })
  assert.match(crumb({ s, l }, 'lick the stone')!, /^It is salty/); free(); assert.match(w.lookAt('stone'), /It was salty on your tongue\.$/)
})

test('a crumb of the worst stuff takes a little health, once a day, and never below its limit', t => {
  const { s, l, clock, free } = life(t), old = stuff('mushrooms').risk
  has(s, 'mushrooms'); stuff('mushrooms').risk = 0.8; t.after(() => { stuff('mushrooms').risk = old })
  const bite = () => { free(); crumb({ s, l }, 'nibble the mushroom'); return s.body.health }
  assert.equal(bite(), 88); assert.equal(bite(), 88, 'once a day'); clock.now += DAY; assert.equal(bite(), 86)
  s.body.health = 61; clock.now += DAY; assert.equal(bite(), 60); clock.now += DAY; assert.equal(bite(), 60); s.body.health = 30; clock.now += DAY; assert.equal(bite(), 30)
})

/** For each row of ENDS: a question that gets this end, and one that is near and does not. */
const ROWS: Record<string, { yes: (o: Life) => Omit<Asks, 's' | 'now'>; no: (o: Life) => Omit<Asks, 's' | 'now'> }> = {
  'an open cone': {
    yes: ({ s }) => { s.items = [{ id: 'cone', name: 'pine cone', x: s.x + 1, z: s.z }]; return { act: 'walk to', of: 'pine cone', says: 'You walked to the pine cone.' } },
    no: ({ s }) => { s.items = [{ id: 'cone07', name: 'pine cone', x: s.x + 1, z: s.z }]; return { act: 'walk to', of: 'pine cone', says: 'You walked to the pine cone.' } },
  },
  'the look of a stuff': { yes: ({ w, s }) => { has(s, 'mushrooms'); return { act: 'look', of: 'mushrooms', says: w.lookAt('mushrooms') } }, no: () => ({ act: 'look', of: 'mushrooms', says: 'You are too far away from the mushrooms to see more.' }) },
  'the look of a find': { yes: ({ w, s }) => { s.items = [{ id: 'spoon', name: 'tin spoon', x: s.x + 1, z: s.z }]; return { act: 'look', of: 'tin spoon', says: w.lookAt('tin spoon') } }, no: ({ w, s }) => { s.items = [{ id: 'spoon', name: 'tin spoon', x: s.x + 9, z: s.z }]; return { act: 'look', of: 'tin spoon', says: w.lookAt('tin spoon') } } },
  'the look of a bird': { yes: () => ({ act: 'look', of: 'robin', says: 'A small brown bird with an orange breast. What it picks out of the grass is smaller than the tip of your claw.' }), no: () => ({ act: 'look', of: 'robin', says: 'You do not see a robin now.' }) },
  'he took it here': {
    yes: o => { const src = SOURCES.find(q => q.what === 'herbs')!; when(o, () => inSeason('herbs', o.clock.now, o.s) >= 1); stand(o.s, src.at); o.s.taken = { [src.id]: { at: o.clock.now, left: 0, what: 'herbs' } }; return { act: 'gather', of: 'herbs', says: o.w.making.tries.gather('herbs') } },
    no: o => { for (const id in o.s.taken) o.l.took(id, o.s.taken[id]!.at); return { act: 'gather', of: 'herbs', says: 'There are no herbs within reach.' } },
  },
  'it slides down': {
    yes: ({ w, s }) => { const p = at(3, 3); thing(w, 'frame', { ...p, turn: 0 }, { site: 's9', name: 'leaning sticks' }); stand(s, [p.x, p.z]); has(s, 'stone'); return { act: 'put down', of: 'leaning sticks', says: w.making.tries.layDown('stone', 'leaning sticks') } },
    no: () => ({ act: 'put down', of: 'table', says: 'It does not stay on the table. 1 stone lies on the ground beside you now.' }),
  },
  'it stays where it is': {
    yes: ({ w, s }) => { thing(w, 'fish trap', { x: s.x + 0.5, z: s.z, turn: 0 }); return { act: 'pick up', of: 'fish trap', says: w.pickUp('fish trap') } },
    no: () => ({ act: 'pick up', of: 'mailbox', says: 'The mailbox stays where it is. You cannot carry it.' }),
  },
  'damp tinder': { yes: () => ({ act: 'hit', of: 'flint,stone', says: spark({ flint: 1, stone: 1, grass: 2 }, 'hit', 0.44, 0.5, 0, 0).says }), no: () => ({ act: 'hit', of: 'flint,stone', says: spark({ flint: 1, stone: 1, grass: 2 }, 'hit', 0.46, 0.5, 0, 0).says }) },
}
for (const [row, { yes, no }] of Object.entries(ROWS)) test(`the end of a question, true by its own rule: ${row}`, t => {
  const o = life(t), others = (id: string, at: number) => o.l.others(id, at), of = { ...yes(o) }, end = ENDS[row]!({ ...of, s: o.w.state, now: o.clock.now, others })
  assert(end && isFact(end), `${of.says} -> ${end}`)
  assert.equal(ENDS[row]!({ ...no(o), s: o.w.state, now: o.clock.now, others }), undefined)
})
test('a picked place answers a "pick_up" as it answers a "gather"', t => { const o = life(t), of = { ...ROWS['he took it here']!.yes(o), act: 'pick up' }; assert.match(ENDS['he took it here']!({ ...of, s: o.w.state, now: o.clock.now, others: () => false })!, /^You took the herbs here/) })
test('each end has its test, and there are not too many of them', () => { assert.deepEqual(Object.keys(ENDS), Object.keys(ROWS)); assert(Object.keys(ENDS).length <= 20) })

test('the third same answer on one day gets its end, once. On a later day it comes at the first time', t => {
  const o = life(t), { w, s, clock } = o; has(s, 'nuts')
  const END = 'Your eyes and your nose have told you all that they can about the nuts.', look = () => w.repeats('look', w.lookAt('nuts'), '', 'nuts').includes(END)
  assert.deepEqual([look(), look(), look(), look(), look()], [false, false, true, false, false])
  clock.now += DAY; assert.deepEqual([look(), look(), look(), look()], [true, false, false, false])
  // One that did not come to its end begins again on the next day.
  has(s, 'roots'); const roots = () => w.repeats('look', w.lookAt('roots'), '', 'roots').includes('all that they can')
  roots(); roots(); clock.now += DAY; assert.deepEqual([roots(), roots(), roots()], [false, false, true])
})

test('what he gathers, lays down and picks up is asked too, and with nothing to say the answer stays as it is', t => {
  const { w, s } = life(t); thing(w, 'fish trap', { x: s.x + 0.5, z: s.z, turn: 0 })
  const pick = () => w.asks('pick_up', 'fish trap', w.pickUp('fish trap'))
  pick(); pick(); assert.equal(pick(), 'The fish trap stays where it is. You cannot carry it. The fish trap does not come away in one piece.'); assert.doesNotMatch(pick(), /one piece/)
  for (let i = 0; i < 4; i++) assert.equal(w.asks('gather', 'gold', 'There is no gold within reach that you can take.'), 'There is no gold within reach that you can take.')
})

test('its file: a cap for each list, a new start keeps it, and an unknown field stays', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-learns-')); writeFileSync(join(dir, 'learns.json'), JSON.stringify({ v: 1, more: 7, ended: ['old'] }))
  const { w, l, clock } = life(t, ['learns'], dir)
  for (let i = 0; i < MOST_ASKED + 20; i++) for (let k = 0; k < 3; k++) l.asked('hit', word(i), 'It smokes a little. Then the smoke goes away, because all of it is damp.', clock.now)
  assert.equal(Object.keys(l.file.asked).length, MOST_ASKED); assert.equal(l.file.ended.length, MOST_ASKED); assert(!l.file.ended.includes('old'))
  l.sawEat('squirrel', 'mushrooms', T0); l.sawEat('squirrel', 'stone', T0); assert.deepEqual(l.file.ate, { mushrooms: 'squirrel' })
  w.save(); assert.equal(JSON.parse(readFileSync(join(dir, 'learns.json'), 'utf8')).more, 7)
  const again = new Learns({ dir, body: {} as never }); assert.deepEqual(again.file, l.file)
})

test('what an animal took: beside the save, with a cap, after a new start, and as the clock of his world', t => {
  const { w, s, l, dir, clock } = life(t), src = SOURCES.find(o => o.what === 'mushrooms')!, at = clock.now
  l.took(src.id, at); s.taken = { [src.id]: { at, left: 0, what: 'mushrooms' } }; w.save()
  const saved = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State; assert.deepEqual(Object.keys(saved.taken[src.id]!).sort(), ['at', 'left', 'what'])
  const again = new Learns({ dir, body: {} as never }); assert(again.others(src.id, at)); assert(!again.others(src.id, at + 1), 'he took from it later'); assert(!again.others('0,0:1', at))
  again.wentBack(at - HOUR, 2 * HOUR); assert(again.others(src.id, at - 2 * HOUR)); assert(!again.others(src.id, at))
  for (let i = 0; i < MOST_TAKES + 5; i++) l.took(word(i), at); assert.equal(l.file.animals.length, MOST_TAKES); assert(!l.others(src.id, at))
})

test('too far away to see: how far it is, and that he turned to it', t => {
  const { w, s } = life(t), src = SOURCES.find(o => o.what === 'mushrooms')!
  s.items = [{ id: 'spoon', name: 'tin spoon', x: s.x + 8, z: s.z }]; s.heading = 0
  assert.equal(w.lookAt('tin spoon'), 'The tin spoon is too far away to see it well. It is not far, to your left.'); assert.equal(s.heading, 0, 'he did not turn')
  assert.equal(whereItIs(s, [s.x - 20, s.z], true), ' You turn to your right. They are far away, in front of you.'); assert.equal(whereItIs(s, [s.x, s.z - 8]), ' You turn round. It is not far, in front of you.')
  s.x = src.at[0]; s.z = src.at[1] - 7; s.heading = Math.PI; s.seen.things = { [src.id]: 2 }
  assert.equal(w.lookAt('mushrooms'), 'You are too far away from the mushrooms to see more. You turn round. They are not far, in front of you.')
  assert.equal(w.lookAt('mushrooms'), 'You are too far away from the mushrooms to see more. They are not far, in front of you.', 'he has turned')
})

test('too far away to see: the side is the side of his own body, from each direction, and then he looks there', t => {
  const { w, s } = life(t), src = SOURCES.find(o => o.what === 'mushrooms')!, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); s.seen.things = { [src.id]: 2 }
  for (const heading of [0, 1, 2.5, -2]) for (let deg = -170; deg <= 180; deg += 35) {
    // deg: how far he has to turn to his right, as walk() and turn() count it
    const a = heading - (deg * Math.PI) / 180; Object.assign(s, { heading, x: src.at[0] - Math.sin(a) * 7, z: src.at[1] - Math.cos(a) * 7 })
    const side = Math.abs(deg) < 25 ? '' : Math.abs(deg) > 140 ? ' You turn round.' : ` You turn to your ${deg > 0 ? 'right' : 'left'}.`
    assert.equal(w.lookAt('mushrooms'), `You are too far away from the mushrooms to see more.${side} They are not far, in front of you.`, `${heading} ${deg}`)
    assert(Math.abs(turn(s.heading - a)) < 0.01); assert.equal(s.activity.kind, 'idle')
  }
})

test('beside a trap that can still catch he does not hear that there is no fish', t => {
  const o = life(t), { w, s, l, clock } = o, src = SOURCES.find(q => q.what === 'fish')!; stand(s, src.at)
  s.taken = Object.fromEntries(SOURCES.filter(q => q.what === 'fish').map(q => [q.id, { at: clock.now, left: 0, what: 'fish' as const }]))
  const none = () => { for (const k in s.taken) s.taken[k]!.at = clock.now; return /You see no fish|Red, white and golden/.test(l.water(s, clock.now) ?? '') }
  when(o, none); s.built = []; thing(w, 'fish trap', { x: s.x + 1, z: s.z, turn: 0 }); assert.equal(l.water(s, clock.now), undefined); assert.doesNotMatch(w.lookAt('fish trap'), /You see no fish/)
  s.built = []; assert(none())
})

test('fish: the same count each time, from the places that a trap takes from, and only in still light', t => {
  const o = life(t), { w, s, l, clock } = o, src = SOURCES.find(q => q.what === 'fish')!, now = () => clock.now
  stand(s, src.at); when(o, () => isLight(now(), s) && rainAt(now(), s) === 0 && l.water(s, now()) !== undefined)
  const seen = fishSeen(s, ...src.at, now()); assert.deepEqual(seen, fishSeen(s, ...src.at, now())); assert.equal(seen.where, 'here')
  assert(seen.n >= amountAt(src, s.taken, now(), s) && seen.n > 0); assert.equal(trapFish(...src.at)!.what, 'fish'); assert(waterNear(...src.at, 2.5), 'he stands at the water')
  assert.match(l.water(s, now())!, /fish stands? still in the water not far from you\.$/); assert.equal(l.tell(s, now()).length, 1); assert.match(w.lookAt('water'), /still in the water/)
  s.taken = Object.fromEntries(SOURCES.filter(q => q.what === 'fish').map(q => [q.id, { at: now(), left: 0, what: 'fish' as const }]))
  const after = fishSeen(s, ...src.at, now()); if (!after.n) { assert.match(l.water(s, now())!, /You see no fish|Red, white and golden/); assert.deepEqual(l.tell(s, now()), []) }
  when(o, () => !isLight(now(), s)); assert.equal(l.water(s, now()), undefined); assert.deepEqual(l.tell(s, now()), [])
})

test('the first steps of trust: each has its own sentence, only while the animal stays, and those from 25 on do not move', t => {
  assert.deepEqual([0, 11.9, 12, 17, 18, 24.9, 25, 80].map(earlyStep), [0, 0, 1, 1, 2, 2, 3, 3])
  const all = [0, 12, 18].map(v => earlyWords(v, true)); assert.equal(new Set(all).size, 3); assert(all.every(isFact)); assert.equal(earlyWords(18, false), all[0])
  const { w, s, clock } = life(t), hog = s.wild.hog
  Object.assign(hog, { met: true, then: 'sniff', path: [[s.x + 2, s.z], [s.x + 2.001, s.z]], start: clock.now - HOUR, until: clock.now + HOUR })
  const at_ = (trust: number) => { hog.trust = trust; return w.lookAt('hedgehog') }
  assert.match(at_(5), /watches you and keeps away\.$/); assert.match(at_(13), /lifts its head and watches you, and it stays/); assert.match(at_(20), /looks up at you for a moment/); assert.match(at_(30), /It sniffs towards you/); assert.match(at_(60), /stays calm\.$/); assert.match(at_(90), /It knows you\./)
  hog.then = 'ball'; assert.match(at_(20), /ball of brown spines/)
})

test('an animal that sleeps does not look up at him', t => {
  const { w, s, clock } = life(t), on = (then: 'sit' | 'sleep') => { s.wild.beasts!.all.fox = { nature: 'calm', trust: 20, good: 0, bad: 0, met: true, path: [[s.x + 3, s.z], [s.x + 3.001, s.z]], start: clock.now - HOUR, until: clock.now + HOUR, then, job: 'watch', den: [s.x + 30, s.z], born: clock.now - 40 * DAY } as never; return w.lookAt('fox') }
  assert.match(on('sit'), /looks up at you for a moment/); assert.doesNotMatch(on('sleep'), /looks up|lifts its head and/)
})

test('a squirrel eats what grows there, and he sees it: one is gone, and he remembers who ate it', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 }); setGrow(['learns'])
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-learns-'))); t.after(() => w.stop())
  const s = new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => Reflect.set(w.state, k, v) })
  const near = SOURCES.filter(o => o.what === 'mushrooms' || o.what === 'nuts')
  s.seen = allSeen(); s.born -= 28 * DAY; t.mock.timers.tick(HOUR); t.mock.timers.tick(HOUR)
  const l = w.grown.part<Learns>('learns')!; let ate: string | undefined
  for (let i = 0; i < 60 * 24 * 3 && !(ate = Object.keys(l.file.ate)[0]); i++) {
    const b = s.wild.beasts?.all.squirrel, now = Date.now()
    Object.assign(s.body, { food: 90, water: 95, health: 100, sick: 0, energy: 90 })
    if (b && isLight(now, s) && b.then === 'away') { const src = near[i % near.length]!; Object.assign(s, { x: src.at[0] + 6, z: src.at[1], activity: { kind: 'idle' } }); b.until = now; b.den = [src.at[0] + 8, src.at[1] + 5]; b.path = [b.den, b.den]; w.wild.beasts.arm() }
    t.mock.timers.tick(20_000)
  }
  assert(ate && EATS.squirrel.includes(ate), 'he saw it'); assert.equal(l.file.ate[ate], 'squirrel')
  const gone = Object.entries(s.taken).filter(([id, o]) => l.others(id, o.at)); assert(gone.length && gone.every(([id]) => EATS.squirrel.includes(sourceOf(id)!.what)))
  assert.match(s.events.map(e => e.text).join('\n') + s.wild.news.map(n => n.text).join('\n'), /squirrel/)
})

test('a life that asks the same again and again: each question ends once a day, and no body is hurt by a crumb', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-learns-')), real = POLICIES.real(), END = /all that they can about the (\w+)\./
  // He lives with good sense, and between his acts he looks at what he holds or sees, and tastes a crumb of it.
  const asks: Policy = (w, chance, n, heard) => [...real(w, chance, n, heard), ...(n % 2 ? [...Object.keys(w.state.carry), 'roots', 'water', 'pine cone'].map(target => ({ name: 'look_at', input: { target } })) : [{ name: 'eat', input: { what: 'a crumb of root' } }, ...Object.keys(w.state.carry).slice(0, 1).map(k => ({ name: 'try', input: { action: 'taste', things: [k] } }))])]
  const m = await live({ dir, policy: asks, days: 2, seed: 420, life: 1, grow: ['learns'] }); assert(!m.died)
  const did = stepsOf(dir).flatMap(s => (s.did ?? []).map(d => ({ at: s.at, says: d.result ?? '' }))), ends = did.filter(d => END.test(d.says)), days = new Map<string, number>()
  for (const e of ends) { const k = `${Math.floor((e.at - did[0]!.at) / DAY)} ${e.says}`; days.set(k, (days.get(k) ?? 0) + 1) }
  assert(ends.length > 1, 'questions came to their end'); assert(did.some(d => /tongue/.test(d.says))); assert(did.every(d => !/ a crumb of root/.test(d.says)))
  assert(did.some(d => /in front of you\.$/.test(d.says)), 'he hears where it is'); assert(did.some(d => /in the water/.test(d.says)))
  assert([...days.values()].every(n => n <= 2), 'at most once on one of his days') // a day of the count can hold the ends of two of his
})

test('all his words are plain facts', t => {
  const { s, l, free } = life(t), all: (string | undefined)[] = []
  for (const k in STUFF) { s.carry = {}; has(s, k); all.push(crumb({ s, l }, `lick the ${stuff(k).many}`)); free(); if (stuff(k).food) { l.sawEat('squirrel', k, T0); all.push(l.recalls(k, `${stuff(k).one.startsWith('fish') ? 'A fish' : `${/^[aeiou]/.test(stuff(k).one) ? 'An' : 'A'} ${stuff(k).one}`}.`)) } }
  for (const m of MATERIALS) all.push(ENDS['the look of a stuff']!({ act: 'look', of: plainOf(m), says: `${/^[aeiou]/.test(stuff(m).one) ? 'An' : 'A'} ${stuff(m).one}.`, s, now: T0 }))
  const said = [...new Set(all.filter(o => o !== undefined))]; assert(said.length > 50, String(said.length))
  for (const o of said) assert(isFact(o), o)
})

test('it is fast', t => {
  const { w, s, l, clock } = life(t), src = SOURCES.find(o => o.what === 'fish')!; stand(s, src.at); heap(w, { nuts: 3 })
  const ms = quiet(() => { for (let i = 0; i < 100; i++) { l.pulse(s, clock.now); l.tell(s, clock.now); l.water(s, clock.now); l.asked('look', 'nuts', 'A handful of nuts.', clock.now) } })
  assert(ms / 100 < 2, `${ms / 100} ms`)
})
