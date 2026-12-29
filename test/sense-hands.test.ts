/** With "sense" his paws do what he means: one fish is one fish, a fire takes what he has and spares his roof, and work that he began goes on with what fits. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fire, heap, NATURE, settle, shelter, spot, thing } from './home.ts'
import { halfDone } from '../src/server/begun.ts'
import { KNOWS_MAKING, knowsNow } from '../src/server/knows.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { fill, form, partsOf, stuff, type Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { exposure, outOf, type Home } from '../src/shared/made.ts'
import { blocked, waterNear, type Pt } from '../src/shared/land.ts'
import { isLight, rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'

const GROW = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout', AT = spot(12, 1, 2.2)
/** Dry ground at the water: where he stands, and where his trap lies. */
const SHORE = (() => { for (const p of NATURE) if (['pool', 'lake', 'stream', 'river'].includes(p.name)) for (let r = 0; r < 9; r += 0.5) for (let a = 0; a < 6.28; a += 0.3) { const at: Pt = [p.stand[0] + Math.sin(a) * r, p.stand[1] + Math.cos(a) * r], w = blocked(...at) ? undefined : waterNear(...at, 1); if (w) return { at, in: w } } throw new Error('no shore') })()
const DRY = (() => { let t = Date.UTC(2027, 3, 1); while (!isLight(t, { born: t }) || [0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }) || !isLight(t + h * HOUR, { born: t }))) t += HOUR; return t })()
function world(t: TestContext, sense = true, now = DRY) {
  setGrow(growsIn(GROW + (sense ? ',sense' : ''))); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-sense-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { x: AT[0], z: AT[1], heading: 0, items: [], seen: allSeen(), sky: [] }); w.mortal = false; well(w)
  return w
}
const well = (w: World, food = 60) => { w.state.body = { ...w.state.body, at: w.now(), food, water: 80, warm: 75, health: 90, wet: 0, fear: 0, sick: 0 }; Object.assign(w.state, { woke: w.now(), relieved: w.now(), activity: { kind: 'idle' } }) }
const holds = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const has = (w: World, k: string) => w.state.carry[k]?.n ?? 0
const tries = (w: World, action: string, things: string[], on?: string, idea?: string) => w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) })
/** Half a rack: two of its four sticks, tied. */
const rack = (w: World, dx = 0.9) => thing(w, 'drying rack', { x: w.state.x + dx, z: w.state.z, turn: 0 }, { mix: fill(form('drying rack'), { stick: 3, grass: 4 }).mix, left: form('drying rack').hours * 0.5 })
const legs = (w: World) => w.state.built.find(b => b.what === 'drying rack')!.mix.legs!.has
/** He lies on his bed, in a shelter with a cover that burns. */
function home(w: World): Home { const h = shelter(w); const [x, z] = outOf(h, 0, 0); thing(w, 'bed of leaves', { x, z, turn: h.turn }, { name: 'bed of long grass', mix: fill(form('bed of leaves'), { grass: 6 }).mix }); Object.assign(w.state, { x, z }); return h }

/** Lights a fire with the words that he uses, again and again until it burns. */
function lights(t: TestContext, w: World, act: string, things: string[], on?: string, idea?: string): { says: string; at: { x: number; z: number } } {
  for (let i = 0; i < 60; i++) {
    const says = tries(w, act, things, on, idea), a = w.state.activity, at = a.kind === 'try' ? a.then.fire : undefined
    settle(t, w)
    if (at) return { says, at }
    assert.match(says, /red point|small flame|the wind blows it out|rain (falls|comes through)|damp/, says)
    if (/rain falls|damp/.test(says)) { t.mock.timers.tick(HOUR); for (const b of Object.values(w.state.carry)) b.wet = 0 }
    well(w)
  }
  throw new Error('no fire came')
}

test('"fish" is one fish, and he hears what he still holds', t => {
  const w = world(t); holds(w, { fish: 3 })
  assert.match(w.eat('fish'), /^You ate 1 fish\. It is raw and cold\. You still hold 2 fish\. /); assert.equal(has(w, 'fish'), 2); settle(t, w)
  assert.match(w.eat('the fish'), /^You ate 1 fish\..* You still hold 1 fish\./); settle(t, w); well(w, 20); holds(w, { fish: 3 })
  assert.match(w.eat('all the fish'), /^You ate 3 fish\. It is raw and cold\. It lies/); well(w, 20); holds(w, { fish: 3 }); assert.match(w.eat('2 fish'), /^You ate 2 fish\./)
  well(w, 20); holds(w, { 'cooked fish': 3 }); assert.match(w.eat('cooked fish'), /^You ate 3 cooked fish\./, 'from the fire it is no risk')
})
test('without the switch "fish" is all of them, as before', t => { const w = world(t, false); well(w, 20); holds(w, { fish: 3 }); assert.match(w.eat('fish'), /^You ate 3 fish\. It is raw and cold\. It lies/) })

test('a fire that he lights on his bed or beside it never takes his roof, and the bed is warm', t => {
  const w = world(t), h = home(w)
  for (let k = 0; k < 12; k++) {
    const [x, z] = outOf(h, k % 3 ? 0 : 0.5, k % 2 ? 0 : 0.35); w.state.fires = []; well(w); Object.assign(w.state, { x, z, heading: k * 0.55 }); holds(w, { stick: 8, grass: 2 })
    const { says, at } = lights(t, w, 'rub', ['2 sticks', '1 bunch of long grass'], undefined, 'a fire')
    assert.doesNotMatch(says, /close under the leaves/); assert(w.state.built.some(b => b.what === 'cover'), 'the roof stands'); assert(Math.hypot(at.x - h.x, at.z - h.z) < 1.75, 'it warms the bed')
  }
})
test('old ash under his roof is no place for a new fire', t => {
  const w = world(t), h = home(w); w.state.fires = [{ id: 'f900', x: h.x, z: h.z, until: w.now() - HOUR }]; holds(w, { stick: 8, grass: 2 })
  const { at } = lights(t, w, 'rub', ['2 sticks', 'grass'], undefined, 'a fire'); assert(Math.hypot(at.x - h.x, at.z - h.z) > 0.7); assert(w.state.built.some(b => b.what === 'cover'))
})
test('with no free spot he hears it before a flame is there', t => {
  const w = world(t), h = home(w)
  w.state.heaps = Array.from({ length: 64 }, (_, i) => ({ id: `h9${i}`, x: h.x + ((i % 8) - 3.5) * 0.7, z: h.z + (Math.floor(i / 8) - 3.5) * 0.7, has: { stone: { n: 1, old: 0, wet: 0 } } })); holds(w, { stick: 8, grass: 2 })
  assert.equal(tries(w, 'rub', ['2 sticks', 'grass'], undefined, 'a fire'), 'There is no free spot here that is away from the leaves of your roof. A flame would take them, and you light nothing.'); settle(t, w); assert.deepEqual(w.state.fires, []); assert.equal(has(w, 'stick'), 8)
})

test('what he lays on the fire is cooked, and it dries only when he says so', t => {
  const w = world(t); fire(w)
  for (const [act, on, idea] of [['spread', 'fire', ''], ['put', 'the fire', 'to cook them'], ['lay', 'on the fire', ''], ['hang', 'over the fire', ''], ['stack', 'fire', 'cook fish']] as const) { well(w); holds(w, { fish: 1 }); assert.match(tries(w, act, ['fish'], on, idea), /You have 1 cooked fish\.$/, `${act} ${on} ${idea}`) }
  for (const [act, on, idea] of [['put', 'over the fire', 'to dry in the smoke'], ['dry', 'fire', ''], ['smoke', 'fire', ''], ['spread', 'beside the fire', '']] as const) { well(w); holds(w, { fish: 1 }); assert.match(tries(w, act, ['fish'], on, idea), /You have 1 dried fish\.$/, `${act} ${on} ${idea}`) }
  well(w); holds(w, { roots: 2 }); assert.match(w.making.tries.layDown('roots', 'on the fire'), /You have 2 cooked roots\.( Cooked roots do not stay good as long as raw ones\.)?$/)
  well(w); w.state.fires = []; holds(w, { fish: 1 }); assert.equal(tries(w, 'put', ['fish'], 'fire'), 'There is no fire here that burns. You still hold the fish.')
})

test('a fire takes what he has for it, and he hears what', t => {
  const w = world(t), say = (act: string, things: string[], idea = '') => { well(w); w.state.fires = []; holds(w, { stick: 8, grass: 2, fish: 1, basket: 1 }); const { says } = lights(t, w, act, things, undefined, idea); assert.equal(has(w, 'fish'), 1); assert.equal(has(w, 'basket'), 1); return says }
  for (const act of [['burn', ''], ['burn', 'a small fire near home'], ['rub', 'to make a fire'], ['use', 'make a fire']] as const) assert.match(say(act[0], [], act[1]), / For it you took 4 sticks and 1 bunch of long grass that you had\.$/)
  assert.match(say('rub', ['2 sticks'], 'a fire'), / For it you took 1 bunch of long grass that you had\.$/); assert.equal(has(w, 'stick'), 6)
  assert.doesNotMatch(say('rub', ['2 sticks', '1 grass'], 'a fire'), /that you had/)
  well(w); w.state.fires = []; holds(w, { stick: 8 }); assert.match(tries(w, 'burn', [], '', 'a fire'), /There is nothing fine that catches it\./, 'that is true, and it stays')
  well(w); holds(w, { fish: 2 }); assert.equal(tries(w, 'burn', [], '', 'a fire'), 'There is nothing in your paws that can burn.')
  well(w); holds(w, { stick: 8, grass: 2 }); assert.doesNotMatch(tries(w, 'rub', ['2 sticks'], '', 'smooth sticks, not for a fire'), /that you had/)
})
test('what he does not name still burns nothing without the switch', t => { const w = world(t, false); holds(w, { stick: 8, grass: 2 }); assert.equal(tries(w, 'burn', [], '', 'a fire'), 'There is nothing in your paws that can burn.') })

test('raw fish made him ill, and not fish', t => {
  const w = world(t), lines = () => w.describe().split('\n').filter(l => /\bill\b|filled you the most/.test(l)).join(' | ')
  Object.assign(w.state.known, { 'ill fish': w.now(), 'well fish': w.now() - DAY, 'well roots': w.now() - DAY, 'well herbs': w.now() - DAY }); holds(w, { fish: 1 })
  assert.match(lines(), /Of all that you have eaten, fish filled you the most\. \| Raw fish made you ill one time, and not each time\.$/)
  w.state.known['well cooked fish'] = w.now(); assert.match(lines(), /not each time\. After fish from the fire you were well\.$/)
})
const noticed = (w: World) => { w.describe(true); return w.making.tries.notices }
test('each food has its own hint, also when he dried another one before', t => {
  const w = world(t); w.state.ways = [{ key: 'dried', by: 'hang', of: ['herbs'], at: w.now(), times: 1 }, { key: 'cooked', by: 'cook', of: ['roots'], at: w.now(), times: 1 }]
  holds(w, { fish: 2 }); assert.deepEqual(noticed(w), { key: 'dried fish', says: 'The water could go out of the fish in the sun and the wind. What is dry keeps for long.' })
  holds(w, { herbs: 2 }); assert.equal(noticed(w), undefined); fire(w); holds(w, { fish: 2 }); assert.equal(noticed(w)!.key, 'cooked fish'); holds(w, { roots: 2 }); assert.equal(noticed(w), undefined)
})
test('that wood could burn comes to him in the dark too, first of all with raw fish, and not again soon', t => {
  let night = DRY; while (isLight(night, { born: night }) || isLight(night + 3 * HOUR, { born: night }) || rainAt(night, { born: night })) night += HOUR
  const w = world(t, true, night), dark = () => noticed(w)
  holds(w, { stick: 8, grass: 2, reed: 12 }); assert.match(dark()!.says, /^The sticks would get hot .* With the sticks it would burn for some time\. It would be light and warm round you\.$/); w.describe(); assert.equal(dark(), undefined)
  w.state.known['saw fire']! -= 10 * HOUR; assert.equal(dark(), undefined); w.state.known['saw fire']! -= 11 * HOUR; assert.equal(dark()!.key, 'fire'); holds(w, { reed: 12 }); assert.equal(dark(), undefined, 'nothing else in the dark')
})
test('by day raw fish brings the fire first', t => { const w = world(t); holds(w, { stick: 8, grass: 2, vine: 8, fish: 1 }); assert.match(noticed(w)!.says, /Raw fish can make a belly ill, and fish from a fire does not\.$/) })
test('what he knows of a fire is true, and no word longer than there is room for', t => {
  const w = world(t); assert.match(knowsNow(KNOWS_MAKING), /A fire warms, dries wet fur and gives light\..* Fire makes roots better, and raw fish safe\./); assert(knowsNow(KNOWS_MAKING).trim().split(/\s+/).length <= 320)
  assert(stuff('fish').risk! > 0 && stuff('cooked fish').risk === 0 && stuff('cooked roots').food! > stuff('roots').food!)
  const dries = (burns: boolean) => { w.state.fires = []; well(w); w.state.body.wet = 0.9; if (burns) fire(w); t.mock.timers.tick(0.3 * HOUR); w.describe(); return w.state.body.wet }
  assert(dries(true) < dries(false)); setGrow([]); assert.equal(knowsNow(KNOWS_MAKING), KNOWS_MAKING)
})

test('he goes on with other stuff that fits there, and hears what is still missing', t => {
  const w = world(t), end = () => { let says = ''; for (let i = 0; i < 9; i++) { settle(t, w); well(w); says = w.making.tries.goOn('rack'); if (w.state.activity.kind === 'idle') break } return says } // an animal can end his work before its time
  rack(w); holds(w, { pole: 2 }); assert.equal(w.making.tries.goOn('drying rack'), 'You went on with the drying rack. 2 poles went into it.'); assert.equal(legs(w), 3); assert.equal(end(), 'The drying rack is whole.')
  w.state.built = []; rack(w); well(w); holds(w, { stick: 1, rope: 1, basket: 1 }); assert.equal(w.making.tries.goOn('rack'), 'You went on with the drying rack. 1 stick went into it.'); assert.equal(end(), 'The drying rack is not done. A good part is missing: sticks or poles. You have no sticks or poles here.'); assert.equal(has(w, 'rope'), 1)
  w.state.built = []; const b = rack(w, 9); assert.equal(w.making.tries.workAt('the rack')?.id, b.id); assert.equal(w.making.tries.workAt()?.id, b.id); assert.equal(w.making.tries.workAt('fish trap'), undefined)
  w.state.built = [{ ...b, left: 0 }]; assert.equal(w.making.tries.workAt('rack'), undefined)
})
test('a look at his work says what is missing, and nothing says that a stick across it is', t => {
  const w = world(t), b = rack(w); holds(w, { stick: 5 }); assert.equal(w.lookAt('drying rack'), 'It is half done. A good part is missing: sticks or poles. You have sticks here, enough for that.')
  holds(w, {}); assert.equal(w.lookAt('drying rack'), 'It is half done. A good part is missing: sticks or poles. You have no sticks or poles here.')
  assert.equal(halfDone(b, { herbs: 2 }), 'The drying rack is only half done. Some of its sticks are not there yet, and the herbs fall through. ')
})
test('a part that he makes for his work goes into it, or he hears that the work is as it was', t => {
  const w = world(t); rack(w); holds(w, { stick: 6, grass: 3 })
  assert.equal(tries(w, 'tie', ['2 sticks', 'grass'], '', 'a long bar for the top of the rack'), 'You went on with the drying rack. 2 sticks went into it.'); assert.equal(legs(w), 2.5)
  w.state.built = []; rack(w); well(w); assert.match(tries(w, 'tie', ['2 sticks', 'grass']), /^You went on with the drying rack\./, 'with no other wish')
  w.state.built = []; rack(w); well(w); holds(w, { grass: 6 }); tries(w, 'spread', ['grass'], 'beside the rack', 'a soft bed'); assert.equal(legs(w), 1.5); assert(w.state.built.some(b => b.what === 'bed of leaves'))
  w.state.built = []; rack(w, 12); well(w); holds(w, { stick: 5, grass: 3 }); assert.match(tries(w, 'tie', ['2 sticks', 'grass'], '', 'a bar for the drying rack'), /For you it is "bar" now\. The drying rack is as it was\.$/)
})

test('he hears where his trap is, and never that he laid the fish down there', t => {
  const w = world(t), b = thing(w, 'fish trap', { x: AT[0] + 20, z: AT[1], turn: 0 }); w.changed('Built the fish trap'); w.state.heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { fish: { n: 3, old: 0, wet: 0 } } }]
  for (const says of [w.eat('fish'), w.making.tries.gather('fish')]) { assert.match(says, / Your fish trap lies in the water far away, to your left\. You have not looked into it since you made it\./); assert.doesNotMatch(says, /laid/) }
})
test('what he hung up stays there until he says that he means it', t => {
  const w = world(t); home(w); holds(w, { herbs: 3 }); assert.match(tries(w, 'hang', ['herbs'], 'roof'), /hang from the sticks/); well(w)
  assert.match(w.making.tries.gather('herbs'), /^3 bunches of herbs hang under the roof, and they stay there\. They come down when you gather "herbs that hang there"\. There are no other herbs within reach\./); assert.equal(has(w, 'herbs'), 0)
  w.making.tries.gather('herbs that hang there'); settle(t, w); assert.equal(has(w, 'herbs'), 3)
})

test('his plain words for mending, keeping and carrying do what they say', t => {
  const w = world(t); home(w); w.state.built = w.state.built.map(b => (b.what === 'cover' ? { ...b, wear: 0.4 } : b)); holds(w, { fern: 6, stick: 6, herbs: 3 })
  assert.match(tries(w, 'repair', ['ferns'], 'roof'), /The cover on the sticks is whole again\.$/); settle(t, w); assert(w.state.built.find(b => b.what === 'cover')!.wear < 0.01)
  assert.equal(tries(w, 'store', ['2 sticks'], 'home'), '2 sticks lie on the ground under your roof now.'); assert.equal(tries(w, 'bring', ['herbs'], 'under the roof'), '3 bunches of herbs lie on the ground under your roof now.')
  holds(w, { ...{ fern: 3, stick: has(w, 'stick') }, herbs: 1 }); assert.match(w.making.tries.layDown('herbs', 'on the shelter'), /hangs? from the sticks under your roof/); well(w)
  assert.equal(w.making.tries.layDown('sticks', 'home', 1), '1 stick lies on the ground under your roof now.'); assert.equal(has(w, 'stick'), 3); for (const h of w.state.heaps) assert(exposure(w.state.built, h.x, h.z).rain < 0.5)
  assert.equal(tries(w, 'make', ['sticks'], '', 'something'), 'You turn the sticks round in your paws. You do not see yet how they hold together.')
  assert.match(tries(w, 'wiggle', ['sticks']), /^Your paws do not know how to "wiggle"\. They know how to tie, .* burn, .* cook and plant\.$/)
  w.state.x += 30; assert.match(tries(w, 'carry', ['sticks'], 'home'), /^Your shelter is far away, to your \w+\. You still hold 3 sticks\.$/); w.state.x -= 30
  rack(w); assert.match(tries(w, 'add', ['2 sticks'], 'rack'), /^You went on with the drying rack\. 2 sticks went into it\./)
})

/** All that he owns: in his paws, on the ground, in what stands there, and what comes when he is done. */
const owns = (w: World): Have => { const o: Have = {}, a = w.state.activity, put = (k: string, n: number) => { o[k] = (o[k] ?? 0) + n }; for (const g of [w.state.carry, ...w.state.heaps.map(h => h.has)]) for (const [k, b] of Object.entries(g)) put(k, b.n); for (const b of w.state.built) for (const m of Object.values(b.mix)) for (const [k, n] of Object.entries(partsOf(m))) put(`in ${k}`, n); if (a.kind === 'try') for (const [k, n] of Object.entries(a.then.good ?? {})) put(k, n); return o }
const FULL: Have = { stick: 9, grass: 6, fish: 3, 'cooked fish': 1, 'dried fish': 1, herbs: 2, 'woven blanket': 1, 'woven cloak': 1, pillow: 1, spear: 1, basket: 1, pole: 1, rope: 1 }
test('at the fire, to it and beside it is the ground there: nothing of it burns, and raw food cooks', t => {
  const w = world(t), go = (burns: boolean, act: string, thing: string, on: string, idea = '') => { w.state.built = []; w.state.heaps = []; w.state.fires = []; well(w); home(w); if (burns) fire(w); holds(w, FULL); const had = owns(w), says = act === 'put_down' ? w.making.tries.layDown(thing, on) : tries(w, act, thing ? [thing] : [], on, idea); return { says, had, has: owns(w), fires: w.state.fires.length } }
  for (const burns of [true, false]) for (const act of ['put_down', 'bring', 'carry', 'keep', 'store', 'leave', 'put', 'lay']) for (const on of ['at the fire', 'to the fire', 'beside the fire', 'by the fire']) for (const thing of ['sticks', 'woven blanket', 'spear', 'cooked fish', ...(act === 'put_down' ? [''] : [])]) {
    const { says, had, has: now, fires } = go(burns, act, thing, on, 'dry wood for the night'), name = `${burns} ${act} ${thing} ${on}: ${says}`
    assert.deepEqual(now, had, name); assert.equal(fires, burns ? 1 : 0, name); assert.match(says, burns || /ground/.test(says) ? / (on the|with the other) / : /There is no fire here/, name)
  }
  for (const act of ['put_down', 'bring', 'keep']) assert.match(go(true, act, 'fish', 'at the fire').says, /cooked fish/, act)
  for (const [act, on] of [['put_down', 'on the fire'], ['put', 'over the fire'], ['bring', 'into the fire'], ['spread', 'fire']] as const) for (const thing of ['woven blanket', 'woven cloak', 'pillow']) { const { says, had, has: now } = go(true, act, thing, on); assert.deepEqual(now, had, `${act} ${thing}`); assert.match(says, /^You keep the .*\. A flame would take it\.$/) }
  const { has: fed } = go(true, 'put_down', 'sticks', 'on the fire'); assert((fed.stick ?? 0) < 9, 'on it, the wood burns'); assert.equal(go(false, 'put_down', 'sticks', 'on the fire').has.stick, 9)
})
test('to take, to keep and to save is to lay down only when he names a place for it', t => {
  const w = world(t); home(w); const held = () => { well(w); w.state.heaps = []; holds(w, { spear: 1, fish: 3, stick: 9, herbs: 3 }) }
  for (const [act, thing, on, idea] of [['keep', 'spear', '', ''], ['keep', 'fish', '', 'carry it with me'], ['take', 'spear', '', 'to go hunting'], ['take', 'sticks', '', ''], ['save', 'fish', '', 'for later'], ['keep', 'spear', 'in my paws', ''], ['take', 'fish', '', 'eat it'], ['take', 'fish', 'home', 'to eat it there'], ['carry', 'sticks', '', ''], ['save', 'herbs', 'from the shelter', '']] as const) { held(); const says = tries(w, act, [thing], on, idea); assert.deepEqual(w.state.heaps, [], `${act} ${thing} ${on} ${idea}: ${says}`); assert.match(says, /^You hold /, says) }
  for (const act of ['take', 'keep', 'save']) { held(); assert.match(tries(w, act, ['sticks'], 'home'), /^9 sticks lie on the ground under your roof now\.$/) }
  rack(w); w.state.built = w.state.built.map(b => (b.what === 'drying rack' ? { ...b, left: 0 } : b)); held(); assert.match(tries(w, 'keep', ['fish'], 'on the rack'), /hang on the drying rack/); well(w); assert.equal(has(w, 'fish'), 0); tries(w, 'take', ['fish'], 'from the rack'); settle(t, w); assert.equal(has(w, 'fish'), 3)
})
test('beside the rack is not in the rack', t => {
  const w = world(t); for (const [act, things, on, idea] of [['stack', ['sticks'], 'beside the rack', ''], ['stack', ['sticks'], '', 'dry wood beside the rack'], ['stack', ['sticks'], '', 'a heap by the drying rack'], ['spread', ['grass'], 'the ground by the rack', 'dry grass for tinder'], ['stack', ['sticks'], 'rack', 'wood that I want to keep dry']] as [string, string[], string, string][]) { w.state.built = []; w.state.heaps = []; well(w); rack(w); holds(w, { stick: 6, grass: 6 }); const says = tries(w, act, things, on, idea); assert.equal(legs(w), 1.5, `${act} ${on} ${idea}: ${says}`); assert.match(says, /lies? in a heap beside you/, says); assert.deepEqual(w.state.built.map(b => b.what), ['drying rack']) }
})
test('dried fish is not raw', t => { const w = world(t); well(w, 5); holds(w, { 'dried fish': 4 }); assert.match(w.eat('dried fish'), /^You ate 4 dried fish\./) })
test('what he cooks later, or lays away from the heat, does not go into the fire now', t => {
  const w = world(t); for (const [act, on, idea] of [['stack', 'in a heap', 'to cook tomorrow'], ['spread', 'on the ground', 'cooked later'], ['spread', 'on the ground', 'away from the heat'], ['press', 'on a stone', 'for baked clay'], ['spread', 'on the ground', 'colour for baked clay']] as const) { w.state.built = []; w.state.fires = []; well(w); fire(w); holds(w, { roots: 2, stone: 1 }); assert.doesNotMatch(tries(w, act, ['roots'], on, idea), /cooked/, `${act} ${idea}`) }
})
test('one post is no house', t => { const w = world(t); thing(w, 'post', { x: AT[0], z: AT[1], turn: 0 }, { site: 's9', side: 'front left' }); holds(w, { fish: 2 }); const says = w.making.tries.layDown('fish', 'home'); assert.match(says, /^2 fish lie on the ground .*at your post now\.$/) })
test('to repair a basket says something of the basket', t => {
  const w = world(t); rack(w); holds(w, { basket: 1, spear: 1, stick: 5, fish: 2 })
  for (const k of ['basket', 'spear', 'my basket']) { const says = tries(w, 'repair', [k]); assert.match(says, new RegExp(`^You see no broken place on the ${k.replace('my ', '')}\\.$`)); assert.equal(legs(w), 1.5) }
  assert.match(tries(w, 'repair', ['stone axe']), /stone axe/); assert.equal(legs(w), 1.5); assert.doesNotMatch(tries(w, 'finish', ['fish']), /There is no|rack/)
})
test('to drop is the ground here, with a home and without one', t => {
  const w = world(t); for (const idea of ['', 'too heavy']) for (const act of ['drop', 'leave']) { well(w); w.state.heaps = []; holds(w, { stone: 2 }); assert.match(tries(w, act, ['stones'], '', idea), /^2 stones lie on the ground beside you now\.$/) }
  home(w); well(w); w.state.heaps = []; w.state.x += 30; holds(w, { stone: 2 }); assert.match(tries(w, 'drop', ['stones']), /^2 stones lie on the \w+ beside you now\.$/)
})
test('a rack that he wants to burn takes none of his sticks', t => {
  const w = world(t); for (const [things, on] of [[['drying rack'], ''], [[], 'drying rack'], [['the rack'], '']] as [string[], string][]) { w.state.built = []; well(w); rack(w); holds(w, { stick: 9, grass: 4 }); for (let i = 0; i < 6; i++) { well(w); assert.doesNotMatch(tries(w, 'burn', things, on), /that you had|fire burns/); assert.equal(has(w, 'stick'), 9) } }
})

test('to add wood to the fire, to feed it and to put more on it is the same as wood on the fire', t => {
  const w = world(t)
  for (const [act, things, on, idea] of [['add', ['sticks'], 'fire', ''], ['add', ['2 sticks'], 'to the fire', ''], ['add', ['wood'], 'the fire', ''], ['add', ['log'], 'to the fire', 'so it burns long'], ['add', ['sticks'], '', 'to the fire'], ['add more', ['sticks'], 'fire', ''], ['feed', ['sticks'], 'fire', ''], ['feed', ['sticks'], 'to the fire', ''], ['feed', ['log'], '', 'the fire'], ['feed the fire', ['sticks'], '', ''], ['put more', ['sticks'], 'on the fire', ''], ['put more', ['sticks'], 'to the fire', '']] as [string, string[], string, string][]) for (const burns of [true, false]) {
    w.state.built = []; w.state.heaps = []; w.state.fires = []; well(w); if (burns) fire(w); holds(w, { stick: 6, log: 1, fish: 1, 'woven blanket': 1 }); const says = tries(w, act, things, on, idea), name = `${burns} ${act} ${things} ${on} ${idea}: ${says}`, wood = has(w, 'stick') + has(w, 'log')
    if (burns) { assert(wood < 7, name); assert.match(says, /went into the fire/, name) } else { assert.equal(wood, 7, name); assert.match(says, /^There is no fire here that burns\. You still hold /, name); assert.deepEqual(w.state.fires, []) }
    assert.equal(has(w, 'fish') + has(w, 'woven blanket'), 2, name)
  }
  const bird = (sense: boolean) => { setGrow(growsIn(GROW + (sense ? ',sense' : ''))); w.state.fires = []; well(w); fire(w); holds(w, { berries: 3, stick: 4 }); return [tries(w, 'feed', ['berries'], 'bird'), has(w, 'berries'), has(w, 'stick')] }
  assert.deepEqual(bird(true), ['You left small bits of food on the grass for the birds.', 2, 4], 'the bird gets it, and not the fire')
})
test('what he named beside the sticks and the grass is no wood for the fire', t => {
  const w = world(t)
  for (const act of ['light', 'blow']) for (const thing of ['woven blanket', 'woven cloak', 'rope']) for (const on of ['', 'fire', 'beside the fire']) for (const idea of ['', 'a fire']) {
    w.state.fires = []; w.state.heaps = []; well(w); fire(w); holds(w, { stick: 4, grass: 2, [thing]: 1 }); const says = tries(w, act, ['sticks', 'grass', thing], on, idea); assert.equal(owns(w)[thing], 1, `${act} ${thing} ${on} ${idea}: ${says}`)
    assert(has(w, 'stick') < 4, says); assert.doesNotMatch(says, new RegExp(`${thing} went`))
  }
  w.state.fires = []; well(w); fire(w); holds(w, { 'woven blanket': 1 }); tries(w, 'burn', ['woven blanket']); assert.equal(has(w, 'woven blanket'), 0, 'when he says that he burns it, it burns')
})

test('three days by his own paws: the trap, a fire at home, a cooked fish, a dried one, the rack and the roof', t => {
  const w = world(t), h = home(w), said: string[] = [], bed = { x: w.state.x, z: w.state.z }
  w.mortal = true; w.state.built = w.state.built.map(b => (b.what === 'cover' ? { ...b, wear: 0.4 } : b))
  const water = SHORE, trap = thing(w, 'fish trap', { x: water.in[0], z: water.in[1], turn: 0 }, { mix: fill(form('fish trap'), { reed: 7 }).mix }); w.changed('Built the fish trap'); w.state.heaps = [{ id: 'h900', x: trap.x, z: trap.z, in: trap.id, has: { fish: { n: 2, old: 0, wet: 0 } } }]
  heap(w, { stick: 40, grass: 16, fern: 6 }); const [rx, rz] = outOf(h, 0, 2.6); thing(w, 'drying rack', { x: rx, z: rz, turn: 0 }, { mix: fill(form('drying rack'), { stick: 3, grass: 4 }).mix, left: 0.5 })
  const act = (says: string) => { said.push(says); settle(t, w); assert(!w.state.died, said.slice(-9).join('\n')); return says }, to = (x: number, z: number) => Object.assign(w.state, { x, z }), at = (hour: number) => { while (hourOf(w.now()) < hour) t.mock.timers.tick(10 * MINUTE) }
  for (let day = 0; day < 3; day++) {
    to(...water.at); act(w.drink()); act(w.making.tries.gather('fish')); act(w.drink()); assert(has(w, 'fish') >= 1, `day ${day}: ${said.slice(-4).join(' | ')}`)
    to(bed.x, bed.z)
    for (let i = 0; i < 60 && !w.state.fires.some(f => f.until > w.now()); i++) { act(w.making.tries.attempt({ action: 'burn', things: [], idea: 'a fire near home' })) }
    if (w.state.fires.some(f => f.until > w.now())) { act(w.making.tries.attempt({ action: 'put', things: ['1 fish'], on: 'fire' })); act(w.eat('cooked fish')) }
    if (has(w, 'fish')) act(w.making.tries.attempt({ action: 'dry', things: ['1 fish'] }))
    act(w.making.tries.goOn('drying rack')); act(w.making.tries.attempt({ action: 'repair', things: [], on: 'roof' }))
    to(bed.x, bed.z); at(20); act(w.sleep(true)); while (hourOf(w.now()) > 7) t.mock.timers.tick(10 * MINUTE); at(7); settle(t, w)
  }
  const all = said.join('\n'), built = (what: string) => w.state.built.find(b => b.what === what)
  assert.match(all, /You have \d cooked fish/); assert([w.state.carry, ...w.state.heaps.map(o => o.has)].some(g => g['dried fish']), 'one became dry'); assert.match(all, /whole again/); assert.equal(built('drying rack')?.left, 0); assert(built('cover')!.wear < 0.2 && built('frame') && built('fish trap')); assert(trap && !w.state.died && w.state.body.health > 50)
})
