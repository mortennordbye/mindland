/** What the first long trial showed: he died with food in his paw and far from his home. The world must tell what he senses and what he has lived. */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Inner } from '../src/server/inner.ts'
import { Memory } from '../src/server/memory.ts'
import { keepBefore } from '../src/server/revisions.ts'
import { upgrade } from '../src/server/upgrade.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { setGrow } from '../src/shared/grow.ts'
import { freshBody } from '../src/shared/body.ts'
import { rain } from '../src/shared/weather.ts'
import { make } from '../src/server/making-tools.ts'
import type { Have } from '../src/shared/craft.ts'
import { BIRDS, birdAt } from '../src/shared/animals.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { blocked, canReach, ground, waterNear } from '../src/shared/land.ts'
import { landmarksNear, WET } from '../src/shared/landmarks.ts'
import { amountAt, grubsNear, sourceOf, sourcesNear } from '../src/shared/nature.ts'
import { allSeen, freshSeen, knownWater } from '../src/shared/seen.ts'
import { roundAt, type State } from '../src/shared/state.ts'
import { terrain } from '../src/shared/terrain.ts'
import { outOf } from '../src/shared/made.ts'
import { open } from '../src/web/known.ts'
import { lying } from '../src/web/parts.ts'
import { Vector3 } from 'three'
import { at as free, house, LAND, settle, shelter, thing } from './home.ts'

const DRY = (() => { let t = Date.UTC(2027, 0, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
/** He stands on free grass on a dry day of spring, and knows nothing yet. */
function world(t: TestContext, has: Have = {}, day = 0) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-lived-'))); t.after(() => w.stop())
  Object.assign(w.state, { born: DRY - day * DAY, woke: DRY, activity: { kind: 'idle' }, items: [], ...free(4, 4) })
  carry(w, has)
  return w
}
const carry = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const NEVER = /\d (m|hours?|points?)\b|\b(should|must|need to|have to|you could|try to|game|system|percent)\b/i

test('his nose tells a root from a mushroom', t => {
  const w = world(t, { roots: 1, mushrooms: 1, herbs: 1 })
  assert.match(w.lookAt('root'), /your mouth gets wet/); assert.match(w.lookAt('mushroom'), /does not tell you if it is good/); assert.match(w.lookAt('herbs'), /weighs almost nothing/)
  for (const f of ['root', 'mushroom', 'herbs']) assert.doesNotMatch(w.lookAt(f), NEVER)
})

test('what he ate and was well after is known to him, for as long as he lives', t => {
  const w = world(t, { roots: 3 })
  t.mock.method(Math, 'random', () => 0.5)
  w.state.body.food = 60; carry(w, { roots: 1 }); w.eat('root'); settle(t, w)
  carry(w, { roots: 2 })
  assert.match(w.lookAt('root'), /You have eaten this before\.$/); assert.doesNotMatch(w.describe(), /well after it/)
  t.mock.timers.tick(3 * HOUR); assert.doesNotMatch(w.describe(), /well after it/)
  t.mock.timers.tick(1.5 * HOUR)
  assert.match(w.describe(), /You have eaten roots before, and you were well after it\./); assert.match(w.lookAt('root'), /well after it\.$/)
  assert.deepEqual(w.state.events.map(e => e.text).filter(e => /^Was well/.test(e)), ['Was well after eating roots for the first time'])
  for (let i = 0; i < 500; i++) w.state.known[`place ${i}`] = w.now() - MINUTE
  w.state.items = [{ id: 'cone', name: 'pine cone', x: w.state.x, z: w.state.z }]; w.pickUp('pine cone')
  assert(w.state.known['well roots'])
  carry(w, {}); assert.equal(/eaten roots/.test(w.describe()), /roots/.test(w.describe().replaceAll('eaten roots', '')), 'only when there are some here')
})

test('a food that made him ill is known too, and is not called good', t => {
  const w = world(t, { mushrooms: 1 }), { state: s } = w
  s.activity = { kind: 'eat', what: 'mushrooms', food: 6, drink: 0, ill: true, start: w.now(), until: w.now() + 1000 }
  carry(w, { mushrooms: 1 }); w.changed(); w.again(); t.mock.timers.tick(2000)
  assert(w.state.body.sick); assert.match(w.state.events.map(e => e.text).join(), /Became ill from the mushrooms/)
  t.mock.timers.tick(5 * HOUR); carry(w, { mushrooms: 1 })
  assert.match(w.describe(), /You were ill one time after you ate mushrooms\./); assert.match(w.lookAt('mushroom'), /ill after it\.$/); assert.doesNotMatch(w.describe(), /well after it/)
})

test('his home never falls out of what he knows, however far he goes and whatever he calls it', t => {
  const w = world(t), s = w.state, h = shelter(w)
  s.seen = allSeen(LAND.at, 260)
  assert.doesNotMatch(w.describe(), /from here\./)
  Object.assign(s, { x: h.x + 40, z: h.z }); assert.match(w.describe(), /\nYour shelter is far from here\./)
  Object.assign(s, { x: h.x + 190, z: h.z })
  const says = w.describe()
  assert.match(says, /\nYour shelter is a long way from here\./); assert.match(says, /Places you know further away: /)
  for (const name of ['shelter', 'roof', 'reed roof', 'the roof of reeds', 'my shelter', 'my own home', 'leaning sticks']) {
    Object.assign(s, { ...free(20, 4), activity: { kind: 'idle' } })
    assert.match(w.walkTo(name), /^You walked to the (shelter|roof)\.$/, name)
    const a = s.activity as Extract<State['activity'], { kind: 'walk' }>, [x, z] = a.goal ?? a.path.at(-1)!
    assert(Math.hypot(x - h.x, z - h.z) < 3, name)
  }
  Object.assign(s, { x: h.x, z: h.z, activity: { kind: 'idle' } }); assert.match(w.lookAt('roof'), /cover on the sticks/)
  assert.match(w.walkTo('bird house'), /You know no/)
  s.built = []; assert.match(w.walkTo('roof'), /You know no "roof"/); assert.doesNotMatch(w.describe(), /shelter/)
})

test('"fire" is the one that burns, and not the cold ash beside him', t => {
  const w = world(t), s = w.state, far = free(16, 4)
  s.fires = [{ id: 'f1', x: s.x + 1, z: s.z, until: w.now() - 9 * HOUR }, { id: 'f2', ...far, until: w.now() + 5 * HOUR }]
  assert.equal(w.walkTo('fire'), 'You walked to the fire.')
  settle(t, w); assert(Math.hypot(w.state.x - far.x, w.state.z - far.z) < 2)
})

test('where he drank he finds water again, also at a stream that is no landmark', t => {
  const w = world(t)
  // A bank that is not at a landmark with water.
  let bank: { x: number; z: number } | undefined
  for (let r = 10; r < 160 && !bank; r += 3) for (let i = 0; i < 40 && !bank; i++) {
    const x = LAND.at[0] + r * Math.cos(i * 0.157), z = LAND.at[1] + r * Math.sin(i * 0.157)
    if (!blocked(x, z) && waterNear(x, z, 1) && !landmarksNear(x, z, 60).some(l => WET.has(l.name) && Math.hypot(l.stand[0] - x, l.stand[1] - z) < 14) && canReach(LAND.at)([x, z])) bank = { x, z }
  }
  assert(bank)
  w.state.seen = { ...freshSeen() }; Object.assign(w.state, bank)
  assert.equal(w.drink(), 'You drank water.'); settle(t, w); w.state.seen = { ...w.state.seen, news: [] }
  Object.assign(w.state, free(4, 4))
  assert.match(w.describe(), /(Around you|Places you know further away): .*(stream|river|lake|pool)/)
  for (const word of ['water', 'stream', 'the stream', 'river']) { w.state.activity = { kind: 'idle' }; assert.match(w.walkTo(word), /^You walked to the (water|stream|river)\.$/, word) }
  assert(knownWater(w.state).length)
})

test('when the food that he knew is gone, he is told where it was', t => {
  const w = world(t), herb = sourcesNear(LAND.at, 60).find(o => o.what === 'herbs')!
  w.state.seen = { ...allSeen(), things: { [herb.id]: 0 } }; Object.assign(w.state, free(4, 4))
  assert.match(w.walkTo('herbs'), /^You know where there were herbs(, by the [a-z ]+)?\. When you last looked, nothing was left there\.$/)
  w.state.taken = { [herb.id]: { at: w.now() - DAY, left: 0, what: 'herbs' } }; assert.match(w.walkTo('herbs'), /nothing was left there/)
  w.state.taken = { [herb.id]: { at: w.now() - 4 * DAY, left: 0, what: 'herbs' } }; assert.equal(w.walkTo('herbs'), 'You walked to the place where the herbs grew.', 'after some days he can go and look'); w.state.activity = { kind: 'idle' }
  w.state.seen = { ...allSeen(), things: {} }; assert.equal(w.walkTo('herbs'), 'You do not know a place with herbs.')
})

test('he feels in his belly how much a meal was, and when it is gone again', t => {
  const w = world(t, { herbs: 1 }); t.mock.method(Math, 'random', () => 0.5)
  w.state.body.food = 1
  const small = w.eat('herbs'); assert.match(small, /hardly feels it\. You are almost as empty as before\.$/); settle(t, w)
  assert.doesNotMatch(w.describe(), /nothing of it is left/)
  t.mock.timers.tick(2 * HOUR); assert.match(w.describe(), /You ate not long ago, and nothing of it is left in your belly\./)
  carry(w, { 'cooked roots': 4 }); w.state.body.food = 10
  assert.match(w.eat('cooked roots'), /It lies heavy and good in your belly\.$/); settle(t, w)
  t.mock.timers.tick(3 * HOUR); assert.doesNotMatch(w.describe(), /nothing of it is left/)
  carry(w, { roots: 1 }); w.state.body.food = 50; assert.match(w.eat('root'), /tastes of earth, and in the end a little sweet\. It is a little in your belly\.$/)
  for (const text of [small, w.describe()]) assert.doesNotMatch(text.replace(/[\d.]+ m, /g, ''), NEVER)
})

test('a spear in the water is for the fish, in his own words', t => {
  const w = world(t, { spear: 1 }), can = canReach(LAND.at), fish = sourcesNear(LAND.at, 120).find(o => o.what === 'fish' && sourcesNear(o.at, 0.1).length)!
  t.mock.method(Math, 'random', () => 0.5); assert(fish)
  const tries = (on?: string, idea = '') => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'hit', things: ['1 spear'], ...(on && { on }), idea }) }
  assert.equal(tries('river water', 'a fish caught in the open water for food'), 'There is no water within reach.')
  let there = false
  for (let r = 0.2; r < 1.4 && !there; r += 0.2) for (let i = 0; i < 24 && !there; i++) { const x = fish.at[0] + r * Math.cos(i * 0.262), z = fish.at[1] + r * Math.sin(i * 0.262); if (!blocked(x, z) && waterNear(x, z, 1.5) && can([x, z])) { there = true; Object.assign(w.state, { x, z }) } }
  assert(there)
  assert.match(tries('river water', 'a fish caught in the open water for food'), /You have (a|two) fish|The fish turns away faster/)
  assert.match(tries('stream'), /fish/)
  w.state.taken = { ...w.state.taken, [fish.id]: { at: w.now(), left: 0, what: 'fish' } }
  assert.match(tries('water'), /meets only water\. You see no fish here\.$/)
  assert.doesNotMatch(tries('stone'), /fish/)
})

test('the way to fire is told with the names that he sees, and only when enough is here for it', t => {
  const w = world(t, { flint: 1, grass: 1, stick: 3 })
  w.state.ways = [{ key: 'fire', by: 'hit', of: ['flint', 'grass', 'stick'], at: 1, times: 1 }]
  assert.doesNotMatch(w.describe(), /You know a way/)
  assert.match(w.making.tries.attempt({ action: 'hit', things: ['1 dark smooth stone', '1 bunch of long grass'], idea: 'fire' }), /Only one stone is there, and it hits nothing hard/)
  carry(w, { flint: 2, grass: 1, stick: 3 }); w.state.activity = { kind: 'idle' }
  assert.match(w.describe(), /You know a way with what you have here: fire \(dark smooth stones, long grass and sticks, hit\)\./)
  carry(w, {})
  w.state.seen = { ...allSeen(), things: Object.fromEntries(sourcesNear(LAND.at, 60).filter(o => o.what === 'flint').map(o => [o.id, 2])) }
  assert.doesNotMatch(w.describe() + w.making.tries.known() + w.walkTo('flint'), /flint/); w.state.activity = { kind: 'idle' }; assert.doesNotMatch(w.making.tries.gather('flint'), /flint/)
})

test('he is told why he cannot take the grass, and where the nearest is', t => {
  const w = world(t, { grass: 6 }), grass = sourcesNear(LAND.at, 60).find(o => o.what === 'grass' && !sourcesNear([o.at[0] + 8, o.at[1]], 1.6).some(n => n.what === 'grass'))
  assert(grass, 'grass with a bare spot 8 metres from it')
  w.state.seen = { ...freshSeen() }
  w.making.tries.attempt({ action: 'spread', things: ['6 bunches of long grass'], idea: 'a soft bed' }); settle(t, w); w.state.taken = {}
  assert.equal(w.making.tries.gather('long grass'), 'There is no loose long grass within reach. The long grass here is in the bed of long grass.')
  w.state.built = []; Object.assign(w.state, { x: grass.at[0] + 8, z: grass.at[1], heading: Math.PI / 2 }); w.state.seen = { ...freshSeen(), things: { [grass.id]: 3 } }
  assert.equal(w.making.tries.gather('grass'), 'There is no long grass within reach. The nearest that you have seen is not far, behind you.')
})

test('no metres reach him, also when a thing has a name with quotes', t => {
  const w = world(t), inner = new Inner(w, new Memory(mkdtempSync(join(tmpdir(), 'ai-lived-m-'))))
  assert.equal(inner.soften('What stands here: "the red tower" (0.8 m, in front of you).', true), 'What stands here: "the red tower" (close, in front of you).')
  assert.equal(inner.soften('Ada says: "I am 0.8 m, tall"', true), 'Ada says: "I am 0.8 m, tall"')
})

test('in winter the ground gives no roots, and digging without an idea starts no garden', t => {
  const w = world(t, { 'digging stick': 1 }), can = canReach(LAND.at), root = sourcesNear(LAND.at, 200).find(o => o.what === 'roots' && !blocked(...o.at) && can(o.at) && can([o.at[0] + 3, o.at[1]]))
  assert(root, 'roots that he can walk to')
  const dig = (idea?: string, on?: string) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'dig', things: ['1 digging stick'], ...(idea && { idea }), ...(on && { on }) }) }
  assert.match(dig(), /There is only dark earth in it here\.$/); assert.equal(w.state.built.length, 0)
  const side = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ x: root.at[0] + Math.cos(i * 0.785) * 0.5, z: root.at[1] + Math.sin(i * 0.785) * 0.5 })).find(p => !blocked(p.x, p.z))!
  Object.assign(w.state, side)
  assert.match(dig(), /root/); assert(w.state.carry.roots || w.state.activity.kind !== 'idle')
  w.state.born = w.now() - 41 * 24 * HOUR; w.state.taken = {}; w.state.carry = { 'digging stick': { n: 1, old: 0, wet: 0 } }
  for (const text of [dig(), dig(undefined, 'the roots'), dig('roots to eat')]) assert.match(text, /What is left of the roots is brown and soft, and there is nothing in it to eat\.$/)
  assert.equal(w.state.built.length, 0)
  // He walks to where they grew, and sees it when he is there.
  Object.assign(w.state, { x: root.at[0] + 3, z: root.at[1], activity: { kind: 'idle' } }); w.state.seen = { ...allSeen(), things: { [root.id]: 3 } }
  assert.equal(w.walkTo('roots'), 'You walked to the roots.'); settle(t, w)
  assert.match(w.describe(), /There are no roots here now\./); assert.match(w.state.events.at(-1)!.text, /Walked to where the roots were/)
  assert.match(dig('a garden for my seeds'), /garden bed/)
})

test('a sentence is no name, and sticks in the gap of the shelter are for the shelter', t => {
  const w = world(t, { stick: 5 })
  assert.match(w.making.tries.attempt({ action: 'stack', things: ['5 sticks'], idea: 'to see how high they go before they fall' }), /heap of sticks/)
  t.mock.reset(); t.mock.timers.reset()
  const b = world(t, { stick: 5 }), home = shelter(b), out = [1.4, 1.7, 2].flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ x: home.x + r * Math.cos(i * 0.785), z: home.z + r * Math.sin(i * 0.785) }))).find(p => !blocked(p.x, p.z))!
  Object.assign(b.state, out); b.state.built = b.state.built.map(o => ({ ...o, side: '' as const })) // as when he builds it himself
  const says = b.making.tries.attempt({ action: 'stack', things: ['5 sticks'], on: 'shelter', idea: 'close the gap in the shelter with the sticks' })
  assert.match(says, /is whole.* One side is open\. You go in and out there\./); assert(!b.state.built.some(o => o.what === 'figure'))
})

test('he puts down each thing that he names, and knows why a paw does not hold one more', t => {
  const w = world(t, { reed: 5, bark: 2 })
  w.making.tries.layDown('3 reeds and 1 piece of bark')
  assert.equal(w.state.carry.reed?.n, 2); assert.equal(w.state.carry.bark?.n, 1)
  w.state.items = [{ id: 'feather', name: 'blue feather', x: w.state.x, z: w.state.z }, { id: 'spoon', name: 'spoon', x: w.state.x, z: w.state.z }]
  w.pickUp('blue feather'); assert.equal(w.pickUp('spoon'), 'You hold the blue feather already. One paw does not hold the spoon too.')
})

test('the green plants and the flowers of the picture are nothing to eat', t => {
  const w = world(t)
  assert.match(w.lookAt('green leafy plant'), /It does not smell like food\.$/)
  assert.match(w.lookAt('white flowers'), /do not smell like food|no flowers here now/)
})

test('a root tastes of what it is, and he knows which food filled him the most', t => {
  const w = world(t, { herbs: 2, roots: 2 }); w.state.body.food = 20; t.mock.method(Math, 'random', () => 0.5)
  const says = w.eat('roots'); assert.match(says, /a little sweet\. Your belly has something in it now, and it is quieter\./); assert.doesNotMatch(says, /bitter/)
  settle(t, w); w.eat('herbs'); settle(t, w); t.mock.timers.tick(5 * HOUR); w.state.activity = { kind: 'idle' }
  carry(w, { herbs: 1 }); assert.match(w.describe(), /Of all that you have eaten and were well after, roots filled you the most\. You have eaten herbs before|Of all that you have eaten and were well after, roots filled you the most\.\n/)
})

test('he digs with a stick, a spoon or a paw, and he hears what is in the ground', t => {
  const w = world(t, { stick: 5 }), dig = (thing: string, idea?: string) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'dig', things: [thing], on: 'soft earth', ...(idea && { idea }) }) }
  t.mock.method(Math, 'random', () => 0.9)
  assert.match(dig('1 stick'), /There is only dark earth in it here\.$/)
  w.state.items = [{ id: 'spoon', name: 'tin spoon', x: 0, z: 0 }]; w.state.holding = 'spoon'
  for (const thing of ['1 tin spoon', 'tin spoon', '1 paw']) assert.match(dig(thing), /There is only dark earth/, thing)
  assert.match(w.making.tries.attempt({ action: 'hit', things: ['1 tin spoon'] }), /^The tin spoon stays as it is/)
  assert.match(dig('1 stick', 'find worms to eat'), /You open the ground a little and feel in it\. It is dry and firm here, and nothing in it moves\./)
})

test('he digs a root up with a stick, and the stick is no thing that stands in the earth', t => {
  setGrow(['sense']); t.after(() => setGrow([]))
  const w = world(t, { stick: 2, vine: 2 }), can = canReach(LAND.at), root = sourcesNear(LAND.at, 200).find(o => o.what === 'roots' && amountAt(o.id, {}, w.now(), w.state) > 1 && !blocked(...o.at) && can(o.at))!
  const dig = (idea?: string, on?: string, things = ['1 stick']) => { w.state.activity = { kind: 'idle' }; w.state.carry = {}; carry(w, { stick: 2, vine: 2 }); w.state.taken = {}; return w.making.tries.attempt({ action: 'dig', things, ...(idea && { idea }), ...(on && { on }) }) };
  [w.state.x, w.state.z] = root.at
  // The first two are his own words of 26 December 2026.
  for (const [idea, on] of [['a root dug up whole from the bank', 'root'], ['loosen the root from the earth so it comes up whole', 'root'], ['a root', 'bank'], ['the roots, to eat them', undefined], [undefined, 'roots'], ['roots for my belly', 'ground']] as const) {
    assert.match(dig(idea, on), /^You (have|took) \d roots?/, `${idea} on ${on}`); assert.equal(w.state.carry.stick?.n, 2); assert.equal(w.state.built.length, 0); settle(t, w)
  }
  assert.doesNotMatch(dig('a post in the earth, to mark the roots', 'ground'), /^You (have|took) \d root/); settle(t, w); w.state.built = []
  w.state.x += 30; w.state.taken = {}; const none = dig('a root dug up whole from the bank', 'root'); assert.match(none, /There are no roots in it here/); assert.equal(w.state.built.length, 0)
})

test('he picks up one when he names one, and how many he names', t => {
  setGrow(['sense']); t.after(() => setGrow([]))
  const w = world(t), pick = (name: string, n?: number) => { w.state.activity = { kind: 'idle' }; w.state.carry = {}; w.state.heaps = [{ id: 'h1', x: w.state.x, z: w.state.z + 0.3, at: w.state.body.at, has: { fish: { n: 3, old: 0, wet: 0 }, stick: { n: 3, old: 0, wet: 0 } } } as never]; const says = w.pickUp(name, n); settle(t, w); return says }
  assert.equal(pick('fish'), 'You took up 1 fish that lay there. You have 1 fish now.'); assert.equal(w.state.heaps[0]!.has.fish!.n, 2); assert.equal(pick('fish', 2), 'You took up 2 fish that lay there. You have 2 fish now.'); assert.equal(pick('3 fish'), 'You took up 3 fish that lay there. You have 3 fish now.')
  assert.match(pick('stick'), / You have 1 stick now\.$/); assert.match(pick('sticks'), / You have 3 sticks now\.$/)
  setGrow([]); assert.equal(pick('fish'), 'You have 3 fish now.')
})

test('a number without a name lays nothing down when he holds more than one kind', t => {
  setGrow(['sense']); t.after(() => setGrow([]))
  const w = world(t, { fern: 2, vine: 2, fish: 3 }), put = (what = '', n?: number) => { w.state.activity = { kind: 'idle' }; return w.making.tries.layDown(what, '', n) }
  assert.equal(put('', 2), 'You hold 2 ferns, 2 vines and 3 fish, and you did not choose which 2 of them. You still hold them all.'); assert.equal(w.state.carry.fish!.n, 3); assert.equal(w.state.carry.fern!.n, 2)
  assert.match(put('fish', 2), /^2 fish lie/); assert.equal(w.state.carry.fish!.n, 1); assert.match(put(), /2 ferns, 2 vines and 1 fish lie/)
})

test('a name ends where the sentence goes on, and he finds the thing by the first words of its name', t => {
  const w = world(t, { stick: 5 })
  assert.match(w.making.tries.attempt({ action: 'stack', things: ['5 sticks'], idea: 'a standing frame of sticks, held by stones at the base, to carry a roof' }), /standing frame of sticks,? for|standing frame of sticks\./)
  settle(t, w); assert.equal(w.state.built[0]!.name, 'standing frame of sticks')
  w.state.built[0]!.name = 'standing frame of sticks, held'; assert.equal(w.making.find('standing frame of sticks')?.id, w.state.built[0]!.id)
})

test('grubs are in the wet ground at the water: he digs them out, they fill him little, and the place needs a day', t => {
  const w = world(t), s = w.state, wet: [number, number][] = []
  for (let x = -60; x < 60; x += 2) for (let z = -60; z < 60; z += 2) { const o = grubsNear([s.x + x, s.z + z], {}, w.now(), s); if ('left' in o && ground(s.x + x, s.z + z) > 0 && waterNear(s.x + x, s.z + z, 1.4)) wet.push([s.x + x, s.z + z]) }
  assert(wet.length > 5, `${wet.length}`)
  const [at] = wet.filter(p => !sourcesNear(p, 2).length); [s.x, s.z] = at!; s.body.food = 20
  const dig = () => { s.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'dig', things: ['paws'], idea: 'worms' }) }
  assert.match(dig(), /Something soft bends between your paws\. You have [123] grubs? now, white and fat\.$/); settle(t, w)
  assert(w.state.carry.grubs!.n >= 1 && w.state.carry.grubs!.n <= 3); assert.match(dig(), /It is loose here, and nothing in it moves now\./); settle(t, w)
  s.activity = { kind: 'idle' }; w.state.activity = { kind: 'idle' }; assert.match(w.making.tries.attempt({ action: 'dig', things: ['paws'], idea: 'roots or grubs to eat', on: 'wet bank' }), /loose here/); w.state.activity = { kind: 'idle' }
  assert.match(w.making.tries.attempt({ action: 'dig', things: ['paws'], on: 'damp bank' }), /loose here/, 'also without an idea'); settle(t, w)
  assert.match(w.eat('worms'), /^You ate \d grubs?\. (They are|It is) soft and fat/)
  const later = grubsNear([w.state.x, w.state.z], w.state.taken, w.now() + DAY, w.state); assert('left' in later && later.left > 0)
  const winter = { ...s, born: s.born - 41 * DAY }; const cold = grubsNear([w.state.x, w.state.z], {}, w.now(), winter); assert('left' in cold && cold.left === 0, 'none in the frozen ground')
})

test('the roots that came later have ids of their own, and stand where nothing of the first land is', t => {
  const w = world(t), first = terrain().sourcesNear(w.state.x, w.state.z, 200), all = sourcesNear([w.state.x, w.state.z], 200), later = all.filter(o => !first.includes(o))
  assert.deepEqual(all.filter(o => first.includes(o)), first); assert(later.length > 20 && later.every(o => (o.what === 'roots' && /:r[0-3]$/.test(o.id)) || (o.what === 'flint' && /:f\d+$/.test(o.id))))
  for (const o of later.filter(o => o.what === 'roots')) { assert(!first.some(f => Math.hypot(f.at[0] - o.at[0], f.at[1] - o.at[1]) < 2.6)); assert(ground(...o.at) > 0); assert.equal(sourceOf(o.id)?.at, o.at); assert(amountAt(o.id, {}, w.now(), w.state) > 0) }
})

test('three short sticks with resin: he sees why they do not stand', t => {
  const w = world(t, { stick: 3, resin: 2 }); t.mock.method(Math, 'random', () => 0.9)
  assert.match(w.making.tries.attempt({ action: 'tie', things: ['3 sticks', '2 lumps of resin'], idea: 'a tripod frame of sticks bound with resin for a shelter' }), /hold together at the top for a moment\. They are short/)
})

test('a life that was saved before the new roots keeps its things, its places and all that it knows of the land', t => {
  for (const name of ['v1', 'v2', 'v3']) {
    const dir = join(mkdtempSync(join(tmpdir(), 'ai-kept-')), 'life'); cpSync(join(import.meta.dirname, 'saves', name), dir, { recursive: true })
    const was = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as State; upgrade(dir, keepBefore)
    t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: was.body.at })
    const w = new World(dir), s = w.state; t.after(() => w.stop())
    const { clear, ...land } = s.land; assert(clear?.length) // written down when it is loaded: no place with a story comes onto his land
    assert.deepEqual([s.x, s.z, land], [was.x, was.z, was.land], name)
    assert.deepEqual(s.items.map(o => [o.id, o.x, o.z]), was.items.map(o => [o.id, o.x, o.z])); assert.deepEqual(s.built.map(o => [o.id, o.what, o.x, o.z]), was.built.map(o => [o.id, o.what, o.x, o.z]))
    assert.deepEqual([s.seen.places, s.seen.own, s.seen.things, s.taken], [was.seen.places, was.seen.own, was.seen.things, was.taken])
    const ids = [...Object.keys(s.seen.things), ...Object.keys(s.taken)]; assert(ids.length > 5)
    for (const id of ids) assert.deepEqual(sourceOf(id), terrain().source(id), id)
  }
})

test('of a bird in a tree or on the snow nobody says that it picks in the grass', t => {
  const w = world(t), said = { grass: 0, not: 0 }
  for (let i = 0; i < 400; i++) {
    t.mock.timers.tick(10_000)
    for (const name of new Set(BIRDS)) {
      const found = w.wild.look(name), on = BIRDS.flatMap((n, i) => (n === name ? birdAt(w.state, i, w.now())?.perch?.on ?? [] : [])); if (typeof found === 'string' || !on.length) continue
      if (/picks out of the grass/.test(found.text)) { said.grass++; assert(on.includes('on the grass'), on.join()) } else said.not++
    }
  }
  assert(said.grass > 0 && said.not > 0, JSON.stringify(said))
})

test('what filled him the most is only said of food that he was well after, and not when he cooked in a pot', t => {
  const w = world(t, { herbs: 1 }), s = w.state; Object.assign(s.known, { 'well herbs': 1, 'well roots': 1, 'ill fish': 1 })
  assert.match(w.describe(), /Of all that you have eaten and were well after, roots filled you the most\./) // the fish filled him more, and made him ill
  s.recipes = [{ key: 'roots', name: 'earthy root stew', times: 1 }]; assert.doesNotMatch(w.describe(), /filled you the most/)
})

test('a hole for food or earth to grow food in is no search for food', t => {
  const dig = (idea: string) => { const w = world(t, { 'digging stick': 1 }), says = w.making.tries.attempt({ action: 'dig', things: ['digging stick'], on: 'ground', idea }); t.mock.timers.reset(); return says }
  for (const idea of ['a hole to keep food', 'a pit to store food']) assert.match(dig(idea), /^You began the hole/, idea)
  for (const idea of ['open the ground to grow food', 'loose earth, so that I can plant food']) assert.match(dig(idea), /^You began the garden bed/, idea)
  for (const idea of ['find food', 'something to eat']) assert.match(dig(idea), /only dark earth in it here/, idea)
})

test('the ground is not called dry in the rain, and not wet because old wood lies there', t => {
  let rain = DRY; while (rainAt(rain, { born: rain }) < 0.5) rain += HOUR / 4
  const dig = (w: World) => w.making.tries.attempt({ action: 'dig', things: ['paws'], idea: 'worms' }), w = world(t); w.now = () => rain; w.state.born = rain
  assert.match(dig(w), /It is firm here, and nothing in it moves/); t.mock.timers.reset()
  const dry = world(t), s = dry.state, wood = sourcesNear([s.x, s.z], 90).find(o => (o.what === 'bark' || o.what === 'log') && !waterNear(...o.at, 4) && !('left' in grubsNear(o.at, {}, dry.now(), s)))!
  ;[s.x, s.z] = wood.at; assert.match(dig(dry), /It is firm here, and nothing in it moves/)
})

test('the map shows the places of the later roots that he knows', t => {
  const { state: s } = world(t), root = sourcesNear([s.x, s.z], 60).find(o => /:r/.test(o.id))!; s.seen.things = { [root.id]: 3 }
  assert(open(s, {}, { x: s.x, z: s.z, across: 200 }).open.some(o => o[0] === root.at[0] && o[1] === root.at[1]))
})

test('a thing on the ground beside a floor lies flat, and on a slope it follows the slope', t => {
  const w = world(t), h = house(w), tilt = (x: number, z: number) => new Vector3(0, 1, 0).applyQuaternion(lying(w.state.built, x, z, 0, 0.12)).y
  for (let v = -2.4; v < 2.4; v += 0.02) for (const u of [-2.2, 2.2, 0.8]) assert(tilt(...outOf(h, u, v)) > 0.85, `${u} ${v}`)
  let slope = 1; for (let i = 0; i < 400; i++) { const p: [number, number] = [w.state.x + (i % 20) * 3 - 30, w.state.z + Math.floor(i / 20) * 3 - 30]; if (!blocked(...p)) slope = Math.min(slope, tilt(...p)) }
  assert(slope < 0.99)
})

test('he digs in the grass with grass in his paws, lays a thing at his bed, and walks to the cold ash', t => {
  const w = world(t, { grass: 3 }), s = w.state
  assert.match(w.making.tries.attempt({ action: 'dig', things: ['paws'], on: 'green grass' }), /You open the ground a little and feel in it/); settle(t, w); assert.equal(w.state.carry.grass!.n, 3)
  thing(w, 'bed of leaves', { x: s.x + 1, z: s.z, turn: 0 }, { name: 'mat of reeds' }); w.state.items = [{ id: 'cone', name: 'pine cone', x: s.x, z: s.z }]; w.state.holding = 'cone'
  assert.equal(w.putDown('mat of reeds'), 'You put down the pine cone at the edge of the mat of reeds.'); assert.equal(w.state.holding, null)
  w.state.fires = [{ id: 'f1', x: w.state.x + 6, z: w.state.z, until: w.now() - HOUR }] as State['fires']
  assert.match(w.walkTo('cold ash'), /^You walked to the ash of the fire\.|^You walked/)
})

test('when he wants to taste one, he eats one', t => {
  const w = world(t, { grubs: 3 }); w.state.body.food = 20
  assert.match(w.eat('1 grub'), /^You ate 1 grub\./); settle(t, w); assert.equal(w.state.carry.grubs!.n, 2)
  assert.match(w.eat('grubs'), /^You ate 2 grubs\./)
})

test('grass that he lays on a thin bed makes it thicker', t => {
  const w = world(t, { grass: 2 }), s = w.state, bed = thing(w, 'bed of leaves', { x: s.x + 0.5, z: s.z, turn: 0 }, { name: 'bed of leaves', left: 0.33, mix: { soft: { of: 'leaves', n: 1, has: 1, need: 6, fit: 0.9 } } })
  w.making.tries.layDown('2 bunches of long grass', 'bed of leaves'); settle(t, w)
  const now = w.state.built.find(b => b.id === bed.id)!
  assert(now.mix.soft!.has >= 3, 'the grass is in the bed'); assert(now.left < 0.33); assert.equal(w.state.heaps.length, 0)
})

test('he weaves on the mat that he began, and says no more than its name: it goes on with the mat', t => {
  const mat = (w: World) => w.state.built.find(b => b.name === 'mat of long grass')!, count = (w: World) => [...Object.entries(w.state.carry), ...w.state.heaps.flatMap(h => Object.entries(h.has))].map(([k, b]) => `${b.n} ${k}`).sort()
  const start = () => { const w = world(t, { grass: 12 }); w.making.tries.attempt({ action: 'weave', things: ['3 bunches of long grass'], idea: 'a warm mat to lie on' }); settle(t, w); assert(mat(w).left > 0); assert.deepEqual(count(w), ['9 grass']); return w }
  for (const more of [{ on: 'mat of long grass' }, { on: 'the mat' }, { where: 'here', on: 'my mat of long grass', idea: 'so it is thick and soft' }, { on: 'mat of long grass', idea: 'the mat' }]) {
    const w = start(), was = mat(w); w.making.tries.attempt({ action: 'weave', things: ['3 bunches of long grass'], ...more }); settle(t, w)
    assert.deepEqual(count(w), ['6 grass'], JSON.stringify(more)); assert(mat(w).mix.soft!.has > was.mix.soft!.has && mat(w).left < was.left); w.stop(); t.mock.timers.reset()
  }
  // Another thing in his words, one with a name of his own too, or a place beside it: the mat stays as it is.
  for (const more of [
    ...['a hat', 'a lid', 'a toy bird', 'a gift for the hedgehog', 'a thick border for it', 'twist it into a strong line', 'something new', 'a new one, not this mat', 'to dry in the sun'].map(idea => ({ on: 'the mat', idea })),
    ...['beside the mat', 'next to the mat', 'far from the mat', 'on the ground by the mat', 'near my mat of long grass', 'not on the mat'].map(on => ({ on })), { on: 'next to the mat', idea: 'something new' }, { on: 'far from the mat', idea: 'a screen' },
  ]) { const w = start(), was = mat(w).mix; w.making.tries.attempt({ action: 'weave', things: ['3 bunches of long grass'], ...more }); settle(t, w); assert.deepEqual(mat(w).mix, was, JSON.stringify(more)); w.stop(); t.mock.timers.reset() }
  // Another mat is a second one, and another layer is more of the first.
  for (const [idea, n] of [['I start another mat beside it', 2], ['a second mat', 2], ['a new bed for the hedgehog', 2], ['another layer for the mat', 1], ['the mat, a new row', 1], ['press it flat', 1], ['only to look at it', 1]] as const) for (const on of n === 2 || idea.startsWith('the mat') ? [undefined, 'the mat'] : ['the mat']) {
    const w = start(), was = mat(w).mix; w.making.tries.attempt({ action: 'weave', things: ['3 bunches of long grass'], ...(on && { on }), idea }); settle(t, w)
    assert.equal(w.state.built.length, n, `${idea} ${on}`); if (n === 2) assert.deepEqual(w.state.built[0]!.mix, was); else assert(mat(w).mix.soft!.has > was.soft!.has); w.stop(); t.mock.timers.reset()
  }
  // With two that he began, it is the one that he names. And when he names something else, he gets that.
  const w = start(), was = structuredClone(mat(w)), other = thing(w, 'bed of leaves', { x: w.state.x + 0.4, z: w.state.z, turn: 0 }, { name: 'nest by the pine', left: 0.3, mix: { soft: { of: 'leaves', n: 1, has: 1, need: 6, fit: 0.9 } } })
  w.making.tries.attempt({ action: 'weave', things: ['3 bunches of long grass'], on: 'nest by the pine' }); settle(t, w); assert(w.state.built.find(b => b.id === other.id)!.mix.soft!.has > 1); assert.deepEqual(mat(w).mix, was.mix)
  w.making.tries.attempt({ action: 'weave', things: ['3 bunches of long grass'], on: 'mat of long grass', idea: 'a rope' }); settle(t, w); assert(count(w).includes('1 rope'), `${count(w)}`)
})

test('a roof of leaves becomes close when he lays better stuff over it', t => {
  const w = world(t, { reed: 10 }), h = shelter(w), roof = () => w.state.built.find(b => b.what === 'cover')!
  w.state.built = w.state.built.map(b => (b.what === 'cover' ? { ...b, side: '', mix: { cover: { of: 'leaves', n: 12, has: 12, need: 12, fit: 0.3 } } } : b))
  Object.assign(w.state, { x: h.x, z: h.z })
  assert.match(w.making.tries.attempt({ action: 'spread', things: ['reeds'], idea: 'a roof with no thin places', on: 'cover on the sticks' }), /^You lay the reeds over the leaves, where it was thin\. It lies on the leaning sticks/)
  assert(roof().mix.cover!.fit > 0.62); assert.equal(roof().left, 0); assert.deepEqual(roof().mix.cover!.parts, { leaves: 2, reed: 10 }); settle(t, w)
  w.state.carry = { leaves: { n: 3, old: 0, wet: 0 } } as unknown as State['carry']
  assert.match(w.making.tries.attempt({ action: 'spread', things: ['leaves'], idea: 'a thicker roof', on: 'cover on the sticks' }), /no room for more/)
})

test('after a cold sleep without a bed he knows where the cold came from', t => {
  const w = world(t, {}, 40), sleep = (bed: boolean) => { w.state.body.warm = 25; w.state.relieved = w.now(); w.state.activity = { kind: 'sleep', start: w.now(), until: w.now() + 2 * HOUR, bed }; settle(t, w); return w.describe() }
  assert.match(sleep(false), /You lay on the bare ground, and the cold came up from it\./); assert.doesNotMatch(sleep(true), /bare ground/)
})

test('a bed that is only begun keeps away a part of the cold', t => {
  const w = world(t, {}, 40), s = w.state, warm = (left: number) => {
    w.state.built = []; const b = thing(w, 'bed of leaves', { x: s.x + 0.3, z: s.z, turn: 0 }, { mix: { soft: { of: 'leaves', n: 6, has: 6, need: 6, fit: 0.9 } }, left })
    w.state.activity = { kind: 'idle' }; w.state.woke = w.now() - 20 * HOUR; w.sleep(); const a = w.state.activity as State['activity']
    assert(a.kind === 'sleep' && a.on === b.id, 'he lies on it'); return roundAt(w.state, w.now(), w.state).bed
  }
  const whole = warm(0), half = warm(0.2)
  assert(half > 1.5 && half < whole * 0.7, `${half} of ${whole}`)
  w.state.body.warm = 10; w.state.relieved = w.now(); settle(t, w); assert.match(w.describe(), /Your bed is thin, and the cold came up from the ground through it\./)
})

test('he remembers the food that he laid down himself, also when it lies far away', t => {
  const w = world(t), s = w.state
  s.heaps = [{ id: 'h1', x: s.x + 40, z: s.z, has: { nuts: { n: 3, old: 0, wet: 0 } } }]
  assert.match(w.making.tries.gather('nuts'), /^There are no nuts within reach\..* You once laid 3 handfuls of nuts down far away, (in front of|behind|to your)/)
  assert.match(w.eat('nuts'), /You once laid 3 handfuls of nuts down far away/)
  s.heaps = []
  assert.doesNotMatch(w.making.tries.gather('nuts') + w.eat('nuts'), /once laid/)
  carry(w, { grass: 1 }); assert.doesNotMatch(w.eat('bunch of long grass'), /nearest/)
})

test('a row of leaning sticks that is not done says how much of it is open', t => {
  const w = world(t, { pole: 1, stick: 7 })
  w.making.tries.attempt({ action: 'lean', things: ['1 pole', '7 sticks'], idea: 'a shelter' }); settle(t, w)
  carry(w, { vine: 3 }); const f = w.state.built.find(b => b.what === 'frame')!, has = (n: number) => { w.state.built = w.state.built.map(b => (b.what === 'frame' ? { ...b, left: f.work * (1 - n / 10), mix: { ...b.mix, lean: { ...b.mix.lean!, has: n } } } : b)); return tie() }
  const tie = () => { const says = w.making.tries.attempt({ action: 'tie', things: ['3 vines'], on: 'row of leaning sticks', idea: 'a roof of sticks tied together to shed rain' }); w.state.activity = { kind: 'idle' }; return says }
  assert.match(has(7), /is not done\. All the sticks here are in it already\. There are wide gaps in it\. It takes sticks or poles\. You still hold the vines\.$/)
  assert.match(has(9), /in it already\. Only a narrow gap is left in it\. It takes sticks or poles\. You still hold the vines\.$/)
})

test('he hits a thing that he found with a stone, and hears what is true', t => {
  const w = world(t, { stone: 1 }); Object.assign(w.state, { items: [{ id: 'cone', name: 'pine cone', x: w.state.x, z: w.state.z }, { id: 'marble', name: 'glass marble', x: w.state.x, z: w.state.z }] })
  const hit = (on: string) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'hit', things: ['1 stone'], on, idea: 'pine cone split open, seeds loose to eat' }) }
  assert.equal(hit('pine cone'), 'The blow breaks some scales off the pine cone. No seeds are under them. They fell out long ago.')
  assert.equal(hit('the glass marble'), 'The blow knocks on the glass marble. It stays whole, and nothing comes out of it.')
  w.state.carry = {}; w.state.activity = { kind: 'idle' }
  assert.match(w.making.tries.attempt({ action: 'hit', things: [], on: 'pine cone', idea: '' }), /with nothing hard/)
})

// ---- the rain in his sleep, his bed near him, what is in his paws, and the same answer again

/** A time in a night of spring, some hours after he lay down at 21, when a strong shower begins. dry: no rain before it in this night. */
const SHOWER = (() => { for (let day = Date.UTC(2027, 0, 1) + until(21, Date.UTC(2027, 0, 1)); ; day += DAY) { const wet = Array.from({ length: 85 }, (_, i) => rain(day + (i * HOUR) / 10)), at = wet.findIndex(r => r > 0); if (at > 20 && at < 45 && Math.max(...wet) > 0.8 && wet.slice(at).findIndex(r => r === 0) > 13) return { lies: day, from: day + (at * HOUR) / 10 } } })()
function night(t: TestContext) {
  const w = world(t); t.mock.timers.setTime(SHOWER.lies)
  Object.assign(w.state, { born: SHOWER.lies - 6 * DAY, woke: SHOWER.lies - 15 * HOUR, relieved: SHOWER.lies, washed: SHOWER.lies, events: [] }); Object.assign(w.state.body, freshBody(SHOWER.lies), { warm: 100, food: 90, water: 90 })
  return { w, wakes: () => w.state.events.filter(e => /^Woke up/.test(e.text)).map(e => e.text), on: (hours: number) => { for (let i = 0; i < hours * 12; i++) t.mock.timers.tick(HOUR / 12) } }
}

test('rain that falls on him wakes him one time, and he can sleep on in it', t => {
  const { w, wakes, on } = night(t); w.sleep()
  for (let i = 0; i < 200 && w.state.activity.kind === 'sleep'; i++) on(0.1)
  assert.deepEqual(wakes(), ['Woke up from the rain']); assert(Date.now() - SHOWER.from < 1.5 * HOUR && w.state.body.wet > 0.6)
  const says = w.describe(); assert.match(says, /The rain woke you\. No roof was over you, and it fell on your face\./); assert.doesNotMatch(says, /bare ground/)
  assert.equal(w.sleep(true), 'You slept on the bare ground.'); w.state.body.warm = 100; on(2)
  assert.equal(w.state.activity.kind, 'sleep', 'the same rain does not wake him again')
  on(8); assert.equal(wakes().length, 2); assert.match(w.describe(), /Rain fell on you while you slept, and your fur was wet\./)
})

test('sleep that the rain or the cold took from him he can still sleep, also near the morning', t => {
  const { w } = night(t), s = w.state; s.woke = Date.now() - 2 * HOUR
  assert.match(w.sleep(), /You have slept enough/)
  for (const why of ['rain', 'snow', 'cold']) { s.activity = { kind: 'idle' }; s.events = [{ at: Date.now(), text: `Woke up from the ${why}` }]; w.sleep(); assert.equal(s.activity.kind, 'sleep', why) }
  s.activity = { kind: 'idle' }; s.events = [...s.events, { at: Date.now(), text: 'Woke up' }]; assert.match(w.sleep(), /You have slept enough/)
})

test('under a roof the rain does not wake him, and after rain and cold he hears of both', t => {
  const a = night(t), h = shelter(a.w); Object.assign(a.w.state, { x: h.x, z: h.z }); a.w.state.built = a.w.state.built.map(b => ({ ...b, craft: 1, mix: Object.fromEntries(Object.entries(b.mix).map(([k, m]) => [k, { ...m, fit: 1 }])) }))
  a.w.sleep(); a.on(7); assert(!a.wakes().includes('Woke up from the rain')); assert.doesNotMatch(a.w.describe(), /Rain fell/)
  t.mock.timers.reset()
  const { w, wakes, on } = night(t); w.state.body.wet = 0.7; w.sleep(); t.mock.timers.setTime(SHOWER.from); w.state.body.at = Date.now(); w.state.body.wet = 0.7; on(1); w.state.body.warm = 8; on(0.5)
  assert.deepEqual(wakes(), ['Woke up from the cold'])
  assert.match(w.describe(), /The cold woke you\. You lay on the bare ground, and the cold came up from it\. Rain fell on you while you slept, and your fur was wet\./)
})

test('with his bed near, the first sleep of an evening only lays him down, and the next one sleeps', t => {
  const { w } = night(t), bed = (d: number) => { w.state.built = []; w.state.activity = { kind: 'idle' }; w.state.events = []; return thing(w, 'bed of leaves', { x: w.state.x + Math.sin(w.state.heading) * d, z: w.state.z + Math.cos(w.state.heading) * d, turn: 0 }, { name: 'mat of reeds', mix: { soft: { of: 'reed', n: 6, has: 6, need: 6, fit: 0.9 } } }) }
  bed(8); const says = w.sleep(true)
  assert.match(says, /^You lay down on the bare ground\. It is hard( and co(ol|ld))?, and you are still awake\. Your mat of reeds is not far, in front of you\.$/); assert.doesNotMatch(says, NEVER)
  assert.equal(w.state.activity.kind, 'idle'); assert.equal(w.sleep(true), 'You slept on the bare ground.'); assert.equal(w.state.activity.kind, 'sleep')
  bed(15); assert.match(w.sleep(true), /some way off, in front of you/)
  const sleeps = (why: string, act = () => w.sleep(true)) => { act(); assert.equal(w.state.activity.kind, 'sleep', why) }
  bed(8); sleeps('no mind', () => w.sleep()); bed(40); sleeps('far away'); bed(0.5); sleeps('in the bed'); w.state.built = []; w.state.activity = { kind: 'idle' }; sleeps('no bed')
  for (const ill of [{ sick: Date.now() + DAY }, { health: 30 }, { fade: 0.1 }, { food: 0 }]) { bed(8); const was = { ...w.state.body }; Object.assign(w.state.body, ill); sleeps(JSON.stringify(ill)); w.state.body = was }
  bed(8); w.state.woke = Date.now() - 23 * HOUR; w.state.relieved = Date.now(); w.rest(1); t.mock.timers.tick(2 * MINUTE); assert.equal(w.state.activity.kind, 'sleep', 'he falls asleep by himself')
})

test('what he hears about his paws is true', t => {
  const w = world(t, { stone: 1 }), heap = (has: Have) => { w.state.activity = { kind: 'idle' }; w.state.heaps = [{ id: 'h1', x: w.state.x + 0.3, z: w.state.z, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }] }
  assert.doesNotMatch(w.describe(), /You hold nothing/)
  heap({ stone: 3 }); assert.match(w.making.tries.gather('stones', 2), /^You took 2 stones\. You have 3 now\./); settle(t, w); assert.equal(w.state.carry.stone!.n, 3)
  w.state.carry = {}; assert.match(w.describe(), /You hold nothing\./); heap({ stone: 3 }); assert.match(w.making.tries.gather('stones', 2), /^You have 2 stones now\./); settle(t, w)
  carry(w, { roots: 3 }); w.state.body.food = 40; assert.match(w.eat('root'), /^You ate 1 root\./); settle(t, w); assert.match(w.eat('roots'), /^You ate 2 roots\./)
})

test('he hits a thing that he found, also when he names it with the things that he uses', t => {
  const w = world(t, { stone: 1 }), s = w.state, at = { x: s.x, z: s.z }; s.items = [{ id: 'cone', name: 'pine cone', ...at }, { id: 'stone', name: 'smooth stone', ...at }]
  const hit = (things: string[], on?: string) => { s.activity = { kind: 'idle' }; return w.making.tries.attempt({ action: 'hit', things, on, idea: 'seeds to eat' }) }
  for (const says of [hit(['1 stone', '1 pine cone']), hit(['pine cone', '1 stone'], 'pine cone'), hit(['the pine cone'], 'stone')]) assert.match(says, /^The blow breaks some scales off the pine cone\./)
  s.heaps = []; s.carry = {}
  assert.match(hit(['smooth stone', 'pine cone']), /^The blow breaks some scales/); assert.match(hit(['pine cone'], 'smooth stone'), /^The blow breaks some scales/); assert.match(hit(['pine cone']), /stays as it is/); assert.match(hit(['smooth stone']), /smooth stone stays as it is/)
})

test('from the third time on a day the same answer says that it is not new', t => {
  const w = world(t), s = w.state; s.items = [{ id: 'cone', name: 'pine cone', x: s.x, z: s.z }]
  const look = () => w.repeats('look', w.lookAt('pine cone')), dig = () => { s.activity = { kind: 'idle' }; return make(w, 'try', { action: 'dig', things: [], idea: 'a look at the clay' })! }
  const first = look(); assert.equal(look(), first); assert.equal(look(), `${first} You have looked more than once already today, and it was the same.`); assert.doesNotMatch(look(), NEVER)
  assert.doesNotMatch(w.repeats('look', w.lookAt('sky')), /already today/, 'another answer is new')
  const earth = dig(); assert.equal(dig(), earth); assert.equal(dig(), `${earth} You have tried more than once already today, and it was the same.`)
  t.mock.timers.setTime(Date.now() + DAY); assert.equal(look(), first)
  for (let i = 0; i < 4; i++) { s.activity = { kind: 'try', act: 'tie', then: { event: 'Made a rope' }, start: 0, until: 1 }; assert.equal(w.repeats('twist', 'You have a rope.', 'grass'), 'You have a rope.', 'what works is not in vain') }
  s.activity = { kind: 'idle' }; for (const what of ['a stone', 'a leaf', 'a reed', 'a shell']) assert.equal(w.repeats('hit', 'Nothing comes of it.', what), 'Nothing comes of it.', 'another thing is another try')
})
