/** With "sense": what he made stays his until he means to use it up, an animal gets the food that he gives it, a fire gets as much as it takes, one answer for many things says it once, and who lies in his bed in the dark falls asleep. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fire, LAND, settle, shelter, SOURCES, spot, thing } from './home.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, MINUTE, until } from '../src/shared/clock.ts'
import { fill, form, partsOf, type Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { blocked } from '../src/shared/land.ts'
import { distanceTo, exposure, homesOf, outOf, walkable } from '../src/shared/made.ts'
import { isLight, rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'

const GROW = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout', AT = spot(12, 1, 2.2)
const DRY = (() => { let t = Date.UTC(2027, 3, 1); while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }) || !isLight(t + h * HOUR, { born: t }))) t += HOUR; return t })()
function world(t: TestContext, sense = true, now = DRY) {
  setGrow(growsIn(GROW + (sense ? ',sense' : ''))); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-keep-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { x: AT[0], z: AT[1], heading: 0, items: [], seen: allSeen(), sky: [] }); w.mortal = false; well(w)
  return w
}
const well = (w: World, awake = 0) => { w.state.body = { ...w.state.body, at: w.now(), food: 80, water: 80, warm: 75, health: 90, wet: 0, fear: 0, sick: 0, calm: 80 }; Object.assign(w.state, { woke: w.now() - awake * HOUR, relieved: w.now(), activity: { kind: 'idle' } }) }
const holds = (w: World, has: Have) => { w.state.heaps = []; w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const tries = (w: World, action: string, things: string[], on?: string, idea?: string) => w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) })
/** All of a kind that he has: in his paws, on his body, on the ground and in what he builds. */
const all = (w: World, k: string) => [w.state.carry, ...w.state.heaps.map(h => h.has)].reduce((n, g) => n + (g[k]?.n ?? 0), 0) + Number(w.state.wears?.what === k) + w.state.built.flatMap(b => Object.values(b.mix)).reduce((n, m) => n + (partsOf(m)[k] ?? 0), 0)
const loose = (w: World, k: string) => [w.state.carry, ...w.state.heaps.map(h => h.has)].reduce((n, g) => n + (g[k]?.n ?? 0), 0) + Number(w.state.wears?.what === k)
const bird = (w: World) => { const find = w.wild.find.bind(w.wild), at: [number, number] = [w.state.x + 2, w.state.z]; w.wild.find = o => (/^(birds?|sparrow)$/.test(o) ? { name: 'the sparrow', at, stand: at } : find(o)) }
const HAS = { rope: 1, pillow: 1, 'woven blanket': 1, basket: 1, thread: 1, stick: 4, stone: 2, grass: 3 }

test('what he made is still his after a pointless act, with and without a fire', t => {
  const w = world(t), acts: [string, string[], string?, string?][] = [
    ['rub', ['rope']], ['rub', ['pillow', 'rope']], ['dig', ['pillow']], ['dig', ['rope', 'stone']], ['attach', ['rope']], ['attach', ['pillow', 'woven blanket']], ['roll', ['stone', 'rope']], ['roll', ['pillow']], ['weave', ['pillow']], ['cut', ['rope', 'stone']], ['hit', ['basket']], ['bury', ['pillow']],
    ['press', ['pillow'], '', 'to make it flat'], ['spread', ['woven blanket'], '', 'to sleep under it'], ['stack', ['pillow', 'woven blanket']], ['balance', ['basket'], 'stone'], ['blow', ['rope', 'stone']], ['cook', ['rope'], 'fire'], ['tie', ['thread']], ['put', ['pillow'], 'the fire'],
  ]
  for (const burns of [false, true]) for (const [act, things, on, idea] of acts) for (let k = 0; k < 6; k++) {
    w.state.fires = []; w.state.built = []; delete w.state.wears; holds(w, HAS); well(w); if (burns) fire(w)
    const says = tries(w, act, things, on, idea), what = `${act} ${things.join()} ${burns}: ${says}`
    settle(t, w); t.mock.timers.tick(977)
    for (const one of ['rope', 'pillow', 'woven blanket', 'basket', 'thread']) assert.equal(loose(w, one), 1, what)
    assert.doesNotMatch(says, /It breaks|small pieces fall off|fell to pieces|gets hot and black/, what)
  }
})
test('what he means to use up goes: a rope that ties, a pillow that he burns', t => {
  const w = world(t); holds(w, { rope: 1, stick: 6 }); tries(w, 'tie', ['4 sticks', 'rope'], undefined, 'a drying rack'); settle(t, w)
  assert.equal(loose(w, 'rope'), 0); assert.equal(all(w, 'rope'), 1, 'it is in the rack'); assert.equal(w.state.built[0]!.what, 'drying rack')
  w.state.built = []; for (const [act, on] of [['burn', undefined], ['throw', 'the fire']] as const) { well(w); holds(w, { pillow: 1 }); fire(w); assert.match(tries(w, act, ['pillow'], on), /burned up/); assert.equal(all(w, 'pillow'), 0) }
})
test('to make a fire he takes the wood, and not the rope that he names beside it', t => {
  const w = world(t)
  for (let k = 0; k < 20; k++) { w.state.fires = []; well(w); holds(w, { stick: 6, grass: 2, rope: 1 }); assert.match(tries(w, 'rub', ['2 sticks', 'grass', 'rope'], undefined, 'make a fire'), / You keep the rope\.$/); settle(t, w); assert.equal(all(w, 'rope'), 1); t.mock.timers.tick(977) }
})
test('berries go into the basket as they are', t => {
  const w = world(t); fire(w)
  for (const [act, things, on] of [['fill', ['basket', 'berries']], ['put', ['berries'], 'the basket'], ['fill the basket', ['berries']]] as const) for (const lies of [false, true]) { well(w); holds(w, { basket: 1, berries: 5 }); if (lies) w.state.heaps = [{ id: 'h900', x: AT[0] + 0.5, z: AT[1] + 0.5, has: { berries: w.state.carry.berries! } }], delete w.state.carry.berries; assert.match(tries(w, act, [...things], on), /in the basket now/); settle(t, w); assert.equal(all(w, 'berries'), 5) }
})

test('an animal that he names gets the food, also beside a fire', t => {
  const w = world(t); bird(w)
  for (const burns of [false, true]) for (const [act, things, on, idea] of [['feed', ['berries'], 'the bird'], ['feed', ['berries'], undefined, 'to the bird'], ['feed berries to the bird', []], ['give', ['berries', 'the bird']], ['offer', ['2 berries'], 'bird'], ['share', ['berries'], undefined, 'with the birds']] as [string, string[], string?, string?][]) {
    w.state.fires = []; well(w); holds(w, { berries: 5, fruit: 1, stick: 2 }); if (burns) fire(w); w.state.wild.fed = []
    assert.equal(tries(w, act, things, on, idea), 'You left small bits of food on the grass for the birds.', `${act} ${burns}`); settle(t, w)
    assert.deepEqual([all(w, 'berries'), all(w, 'fruit'), all(w, 'stick')], [4, 1, 2], 'what he names, and nothing else'); assert.equal(w.state.wild.fed.length, 1)
  }
  fire(w); well(w); assert.equal(tries(w, 'give', ['sticks'], 'the bird'), 'The sticks are no food, and you keep them.'); assert.equal(all(w, 'stick'), 2)
  assert.match(tries(w, 'feed', ['berries'], 'the fox'), /^You do not see /); assert.equal(all(w, 'berries'), 4)
  assert.match(tries(w, 'feed', ['sticks'], 'the fire'), /went into the fire/)
})

test('the wood that he puts on the fire goes in while the fire has room, and the rest lies beside it', t => {
  const w = world(t), put = (what: string, has: Have, on: Have, hours = 1) => { w.state.fires = []; well(w); fire(w, hours); holds(w, has); if (Object.keys(on).length) w.state.heaps = [{ id: 'h900', x: AT[0] + 0.5, z: AT[1] + 0.5, has: Object.fromEntries(Object.entries(on).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }]; const says = w.making.tries.layDown(what, 'on the fire'); settle(t, w); return says }
  assert.match(put('logs', { log: 3 }, {}), /^3 logs went into the fire\. It grows\.( The \w+ are [^.]+\.)?$/); assert(w.state.fires[0]!.until - w.now() > 12 * HOUR, 'the whole night'); assert.equal(all(w, 'log'), 0)
  assert.match(put('sticks', { stick: 20 }, {}), /^20 sticks went into the fire\. It grows\.( The \w+ are [^.]+\.)?$/)
  assert.match(put('all sticks', { stick: 80 }, {}), /^\d+ sticks went into the fire\. It grows\.(?: The sticks are [^.]+\.)? The fire takes no more now\. \d+ sticks lie on the ground beside you now\.$/); assert(!w.state.carry.stick); assert(all(w, 'stick') > 20)
  w.state.fires[0]!.until = w.now() + HOUR; well(w); const lay = all(w, 'stick'); assert.match(w.making.tries.layDown('sticks', 'on the fire'), /sticks went into the fire/, 'he can put on what lies beside it'); settle(t, w); assert(all(w, 'stick') < lay)
  assert.match(put('all sticks', { stick: 8 }, { stick: 9 }), /^8 sticks went into the fire\. It grows\.( The \w+ are [^.]+\.)?$/); assert(!w.state.carry.stick, 'what he holds goes first'); assert.equal(all(w, 'stick'), 9)
  put('8 sticks', { stick: 3 }, { stick: 9 }); assert(!w.state.carry.stick); assert.equal(all(w, 'stick'), 4)
  assert.match(put('sticks', { stick: 3 }, {}, 14), /as large as it gets\. .*you keep it\.$/); assert.equal(all(w, 'stick'), 3)
  assert.equal(put('rope', {}, { rope: 1 }), 'You have no ropes in your paws. 1 rope is here beside you already.'); assert.equal(all(w, 'rope'), 1)
})
test('wood that he puts on the fire for the night goes into it, whatever word he takes', t => {
  const w = world(t)
  for (const idea of ['to last all night', 'warm until morning', 'a big fire for the whole night']) { w.state.fires = []; well(w); fire(w, 1); holds(w, { stick: 8, log: 2 }); assert.match(tries(w, 'put', ['sticks', 'logs'], 'the fire', idea), /^8 sticks and 2 logs went into the fire/, idea); settle(t, w) }
})
test('when he names the fire, it is the fire, also when his idea names an animal', t => {
  const w = world(t); bird(w)
  for (const [act, on, idea] of [['feed', 'the fire', 'hot coals for the fish'], ['feed', 'the fire', 'keep the fire going for the birds'], ['feed', undefined, 'keep the fire going for the birds'], ['feed the fire', undefined, 'hot coals for the fish']] as const) { w.state.fires = []; well(w); fire(w); holds(w, { stick: 5, fish: 1 }); assert.match(tries(w, act, ['sticks'], on, idea), /^5 sticks went into the fire/, idea); settle(t, w); assert.equal(all(w, 'fish'), 1) }
  well(w); holds(w, { stick: 5, fish: 1 }); assert.match(tries(w, 'feed', ['sticks', 'fish'], 'the fire'), /You (have|got) 1 cooked fish/)
  for (const [act, things, on] of [['feed', ['berries'], 'the bird near the fire'], ['feed berries to the bird near the fire', [], undefined]] as [string, string[], string?][]) { well(w); holds(w, { berries: 5, stick: 2 }); assert.match(tries(w, act, things, on), /for the birds\.$/); settle(t, w); assert.deepEqual([all(w, 'berries'), all(w, 'stick')], [4, 2]) }
})
test('the bird gets the raw fish when he names that, and the cooked one when he names that', t => {
  const w = world(t); bird(w)
  for (const [name, left] of [['raw fish', [1, 2]], ['fish', [1, 2]], ['cooked fish', [2, 1]]] as const) { well(w); holds(w, { fish: 2, 'cooked fish': 2 }); tries(w, 'give', [name], 'the bird'); settle(t, w); assert.deepEqual([all(w, 'fish'), all(w, 'cooked fish')], left, name) }
})
test('the fish that he shares with a visitor is not the one who gets it', t => {
  const w = world(t); holds(w, { fish: 2, berries: 5 })
  for (const [things, idea] of [[['fish', 'berries'], undefined], [['berries'], 'a meal with fish']] as const) { assert.doesNotMatch(tries(w, 'share', [...things], 'Ann', idea), /water/); settle(t, w); well(w) }
  assert.deepEqual([all(w, 'fish'), all(w, 'berries')], [2, 5])
})
test('he stacks sticks and a rope: he hears of both', t => {
  const w = world(t); holds(w, { stick: 4, rope: 1 }); assert.match(tries(w, 'stack', ['sticks', 'rope']), /4 sticks lie .*1 rope lies /); assert.deepEqual([loose(w, 'stick'), loose(w, 'rope')], [4, 1])
})

test('one answer for five things says it once', t => {
  const w = world(t); thing(w, 'drying rack', { x: AT[0] + 12, z: AT[1], turn: 0 }, { mix: fill(form('drying rack'), { stick: 4, grass: 4 }).mix }); holds(w, { stick: 5, grass: 1, fern: 2, reed: 4, vine: 1 })
  const five = 'two ferns, four reeds, a bunch of long grass, a vine and five sticks'
  assert.equal(w.making.tries.layDown(five, 'drying rack'), 'The drying rack is too far away to reach. It stands far away, to your left. You still hold 2 ferns, 4 reeds, 1 bunch of long grass, 1 vine and 5 sticks.')
  assert.match(w.making.tries.layDown(five, 'the fire'), /^There is no fire here that burns\. You still hold 2 ferns, 4 reeds, 1 bunch of long grass, 1 vine and 5 sticks\.$/)
  assert.equal(loose(w, 'stick'), 5)
})

test('long grass that he gathers is what grows, and what hangs on his rack stays there', t => {
  const w = world(t), src = SOURCES.find(o => o.what === 'grass' && SOURCES.every(p => p === o || p.what !== 'grass' || Math.hypot(p.at[0] - o.at[0], p.at[1] - o.at[1]) > 5))!, side = [0, 1, 2, 3, 4, 5].map(k => [src.at[0] + Math.sin(k) * 4, src.at[1] + Math.cos(k) * 4] as const).find(p => !blocked(...p) && !blocked(p[0] + (p[0] - src.at[0]) * 0.25, p[1] + (p[1] - src.at[1]) * 0.25))!
  const b = thing(w, 'drying rack', { x: side[0], z: side[1], turn: 0 }, { mix: fill(form('drying rack'), { stick: 4, grass: 4 }).mix }); holds(w, {})
  w.state.heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { grass: { n: 1, old: 0, wet: 0 } } }]; well(w); Object.assign(w.state, { x: b.x + (b.x - src.at[0]) * 0.25, z: b.z + (b.z - src.at[1]) * 0.25 })
  assert.match(w.making.tries.gather('3 bunches of long grass', 3), /hangs on the drying rack, and it stays there/)
  assert.equal(w.goNear('gather', '3 bunches of long grass'), 'You walked to the long grass.'); const a = w.state.activity; assert(a.kind === 'walk')
  const [x, z] = a.path.at(-1)!; assert(Math.hypot(x - src.at[0], z - src.at[1]) < 1.3, 'he goes to what grows'); settle(t, w)
  assert.match(w.making.tries.gather('3 bunches of long grass', 3), /^You have \d bunch(es)? of long grass now|^You (have|took) /); assert.equal(w.state.heaps.find(h => h.id === 'h900')!.has.grass!.n, 1)
})

test('his only rope hangs some steps away: he walks to it and takes it', t => {
  const w = world(t), b = thing(w, 'drying rack', { x: AT[0] + 4, z: AT[1], turn: 0 }, { mix: fill(form('drying rack'), { stick: 4, grass: 4 }).mix }); holds(w, {})
  w.state.heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { rope: { n: 1, old: 0, wet: 0 } } }]; assert.match(w.goNear('gather', 'rope') ?? '', /^You walked to /); settle(t, w); well(w)
  assert.equal(w.making.tries.gather('rope'), 'You took 1 rope off the drying rack. You have 1 rope now.'); settle(t, w); assert.equal(w.state.carry.rope?.n, 1)
})

const BORN = Date.UTC(2027, 5, 1), at = (n: number, hour: number) => BORN + n * DAY + until(hour, BORN)
/** In his bed under a roof, after so many hours awake. */
function inBed(t: TestContext, hour: number, awake: number, sense = true) {
  const w = world(t, sense, at(5, hour)); w.state.born = BORN; const h = shelter(w), [x, z] = outOf(h, 0, 0); thing(w, 'bed of leaves', { x, z, turn: h.turn }, { name: 'bed of long grass', mix: fill(form('bed of leaves'), { grass: 8 }).mix }); Object.assign(w.state, { x, z }); well(w, awake)
  return w
}
const goes = (t: TestContext, w: World, hours: number) => { for (let k = 0; k < hours * 12; k++) t.mock.timers.tick(HOUR / 12) }
test('a long rest in his bed in the dark becomes sleep, and he hears that', t => {
  const w = inBed(t, 22, 4); assert.match(w.rest(120), /^You rested on the bed of long grass/); goes(t, w, 1)
  assert.equal(w.state.activity.kind, 'sleep'); assert(w.state.events.some(e => e.text === 'Went to sleep in the bed of long grass'))
  while (w.state.activity.kind === 'sleep') t.mock.timers.tick(HOUR / 12)
  assert(isLight(w.now() + HOUR, w.state), `${hourOf(w.now())}`); assert.match(w.describe(true), /You fell asleep while you lay there\./); assert.doesNotMatch(w.describe(true), /You fell asleep while you lay there\. You fell asleep/)
})
for (const [name, hour, awake, minutes, set] of [
  ['by day', 12, 6, 180], ['when he slept a short time ago', 22, 0.5, 120], ['for a short rest that he means', 22, 5, 60], ['in fear', 22, 5, 120, (w: World) => { w.state.body.fear = 80 }], ['when he is ill', 22, 5, 120, (w: World) => { w.state.body.sick = w.now() + DAY }], ['when he is hurt', 22, 5, 120, (w: World) => { w.state.body.health = 20 }],
  ['away from his bed', 22, 5, 120, (w: World) => { Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1] }) }],
] as [string, number, number, number, ((w: World) => void)?][]) test(`he stays awake ${name}`, t => { const w = inBed(t, hour, awake); set?.(w); w.rest(minutes); for (let k = 0; k < minutes / 5 + 2; k++) { t.mock.timers.tick(5 * MINUTE); assert.notEqual(w.state.activity.kind, 'sleep') } })
test('he waits for somebody who spoke, and a voice ends a sleep that began as a rest', t => {
  const w = inBed(t, 21, 4), does = (w: World): string => w.state.activity.kind; w.hear('wait here, I come back', 'Ann'); w.rest(120); goes(t, w, 0.9); assert.equal(does(w), 'rest', 'no sleep within an hour of a voice')
  goes(t, w, 0.7); assert.equal(does(w), 'sleep'); w.hear('I am here', 'Ann'); t.mock.timers.tick(MINUTE); assert.notEqual(does(w), 'sleep'); assert.match(w.describe(true), /You fell asleep while you lay there\. A voice woke you\./)
  well(w, 14); w.sleep(); goes(t, w, 1); w.hear('hello', 'Ann'); t.mock.timers.tick(MINUTE); assert.equal(does(w), 'sleep', 'a sleep that he chose goes on')
})
test('without the switch a rest stays a rest', t => { const w = inBed(t, 22, 5, false); w.rest(120); goes(t, w, 1.9); assert.equal(w.state.activity.kind, 'rest') })

/** A long rest at noon in his home, and how many hours of his day it took. */
const sat = (t: TestContext, w: World, minutes = 180) => { const from = w.now(); w.rest(minutes); while (w.state.activity.kind === 'rest') t.mock.timers.tick(MINUTE); return (w.now() - from) / HOUR }
/** An animal can still make him get up, so the words tell why. */
const staysOn = (t: TestContext, w: World) => { const h = sat(t, w); assert(h > 1.1, `${h}`); assert.doesNotMatch(w.describe(), /You have sat for a good while/) }
/** A dry day, so that no rain keeps him under his roof. */
const noon = (() => { let d = 5; while ([0, 1, 2, 3, 4].some(h => rainAt(at(d, 11) + h * HOUR, { born: BORN }) > 0)) d++; return at(d, 11) })()
function byDay(t: TestContext, order: boolean, sense = true) {
  const w = inBed(t, 12, 5, sense); w.wild.stop(); t.mock.timers.setTime(noon); well(w, 5)
  if (order) { const h = homesOf(w.state.built)[0]!; w.state.heaps = [{ id: 'h1', x: h.x, z: h.z, has: { nuts: { n: 60, old: 0, wet: 0 } } }]; w.state.ways.push({ key: 'fire', act: 'rub', of: ['sticks'], at: w.now() } as never) }
  return w
}
const restless = (t: TestContext, hour: number, awake: number) => { const w = inBed(t, hour, awake); w.wild.stop(); setGrow(growsIn(GROW + ',sense,restless')); return w }
const restlessDay = (t: TestContext) => { const w = restless(t, 12, 5); t.mock.timers.setTime(noon); well(w, 5); w.state.ways.push({ key: 'fire', act: 'rub', of: ['sticks'], at: w.now() } as never); return w }
test('restless: legs that slept enough end a rest, sooner after each one', t => {
  const a = restlessDay(t), first = sat(t, a); assert(first >= 0.49 && first < 0.6, `${first}`); assert.match(a.describe(), /Your legs became restless, and you are not tired\. There is no food at home\./)
  const says: string[] = []; for (let i = 0; i < 6; i++) { const h = sat(t, a); assert(i < 3 ? h > 0.15 && h < 0.25 : h <= 0.06, `${h}`); says.push(a.describe()) } assert.match(says[0]!, /became restless, and you are not tired\.(?! There is)/); assert.match(says[5]!, /Your legs do not want to be still\. You have rested much in these hours, and you are not tired\.|You sat down, and your legs did not want to sit\./); assert.doesNotMatch(says.join('\n').match(/Your legs[^.]*\.[^.]*\./g)!.join(), /\d|should|must/)
  t.mock.timers.tick(5 * HOUR); well(a, 5); assert(sat(t, a) >= 0.49, 'after hours without a rest he can sit again'); a.describe(); assert(sat(t, a, 5) < 0.1, 'a short one ends by itself'); assert.doesNotMatch(a.describe(), /restless/)
})
for (const [name, needs] of [['ill', w => { w.state.body.sick = w.now() + DAY }], ['afraid', w => { w.state.body.fear = 80 }], ['tired', w => { w.state.woke = w.now() - 16 * HOUR }]] as [string, (w: World) => void][]) test(`restless: who is ${name} rests as long as he wants`, t => { const w = restlessDay(t); needs(w); w.rest(55); t.mock.timers.tick(0.8 * HOUR); assert.equal(w.state.activity.kind, 'rest'); assert.doesNotMatch(w.describe(), /restless/) })
test('restless: many hours after he woke he is still not tired, and his long rest ends too', t => { const w = restlessDay(t); w.state.woke = w.now() - 9.5 * HOUR; assert(sat(t, w) < 0.6); assert.match(w.describe(), /became restless, and you are not tired/); assert.doesNotMatch(w.describe(), /You are (a little |very )?tired/) })
test('restless: when no sleep comes he lies there for some minutes', t => { const n = restless(t, 22, 1); n.sleep(); const from = n.now(); while (n.state.activity.kind === 'rest') t.mock.timers.tick(MINUTE); assert(n.now() - from <= 11 * MINUTE) })
test('restless: who can sleep in his night falls asleep as before', t => { const s = restless(t, 22, 5); s.rest(120); goes(t, s, 1); assert.equal(s.state.activity.kind, 'sleep') })
test('by day he sits for an hour while his life is not in order, and hears what is missing', t => {
  const w = byDay(t, false), h = sat(t, w); assert(h >= 1 && h < 1.2, `${h}`)
  const says = w.describe(); assert.match(says, /You have sat for a good while, and it is still day\. There is no food at home and you have never made a fire\./); assert.doesNotMatch(says.match(/You have sat[^.]*\.[^.]*\./)![0], /\d|should|must/)
  assert.doesNotMatch(w.describe(), /You have sat for a good while/, 'one time'); assert(sat(t, w, 40) > 0.6, 'a short rest is his own')
})
test('when his life is in order he sits as long as he likes', t => { staysOn(t, byDay(t, true)) })
test('without the switch he sits as long as before', t => { staysOn(t, byDay(t, false, false)) })
for (const [name, set] of [['when he is ill', w => { w.state.body.sick = w.now() + DAY }], ['when he is hurt', w => { w.state.body.health = 20 }], ['when he is tired', w => { w.state.woke = w.now() - 13 * HOUR }]] as [string, (w: World) => void][]) test(`he may rest long by day ${name}`, t => { const w = byDay(t, false); set(w); staysOn(t, w) })

/** Beside the bed, but behind the slope of the roof: the place where he sat in the rain. */
function behind(t: TestContext, now: number, sense = true) {
  const w = inBed(t, 12, 5, sense); w.wild.stop(); t.mock.timers.setTime(now); well(w, 5); const h = homesOf(w.state.built)[0]!, bed = w.state.built.find(b => b.what === 'bed of leaves')!
  const spots = Array.from({ length: 48 }, (_, i) => { const a = (i * Math.PI) / 24; return [bed.x + 1.25 * Math.sin(a), bed.z + 1.25 * Math.cos(a)] as [number, number] }), at = spots.find(([x, z]) => !walkable(w.state.built).blocked(x, z) && exposure(w.state.built, x, z).rain === 1 && distanceTo(bed, x, z) < 1)
  assert(at, 'a place in the open beside the bed'); Object.assign(w.state, { x: at[0], z: at[1] })
  return { w, h, bed, off: () => Math.hypot(w.state.x - bed.x, w.state.z - bed.z) }
}
/** By day, and it rains for more than an hour and a half: no rain here is much longer. */
const RAIN = (() => { for (let k = at(5, 6); k < at(60, 6); k += HOUR / 4) if ([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5].every(h => rainAt(k + h * HOUR, { born: BORN }) > 0.1) && isLight(k, { born: BORN }) && isLight(k + 2 * HOUR, { born: BORN })) return k; throw new Error('no rain') })()
test('who rests at his bed goes in and is on it, under the roof', t => {
  const { w, off } = behind(t, noon); assert(off() > 1); assert.match(w.rest(40), /^You rested on the bed of long grass/); assert(off() < 0.1, `${off()}`)
  assert(exposure(w.state.built, w.state.x, w.state.z).rain < 0.6); settle(t, w); assert.match(w.walk(0, 5), /^You walked/, 'he gets out again')
})
test('without the switch he sits where he stood', t => { const { w, off } = behind(t, noon, false), d = off(); w.rest(40); assert.equal(off(), d) })
test('rain on him ends his rest in the open, and under his roof he waits for its end', t => {
  const { w } = behind(t, RAIN); for (const b of w.state.built) b.x += 40 // his home is far away
  w.state.built = [...w.state.built]; const h = sat(t, w); assert(h < 1.2, `${h}`); assert.match(w.describe(), /You sat in the rain, with no roof over you\./)
})
test('in rain he goes to his bed for a rest, and stays there until it ends', t => {
  const { w, bed, off } = behind(t, RAIN); w.rest(150); assert(off() < 0.1); goes(t, w, 1.4); assert.equal(w.state.activity.kind, 'rest'); assert.equal(bed.held, undefined)
})

test('roots lie on a row of sticks that is well bound, and where they fall through he sees why', t => {
  const w = world(t), lay = (parts: Have, how: 'tie' | 'weave' | 'press', fit: number, has: Have, what = '') => { const n = Object.values(parts).reduce((a, m) => a + m, 0); w.state.built = [{ id: 'b9', what: 'own', name: 'mesh', x: w.state.x + 0.5, z: w.state.z, turn: 0, craft: 0.5, at: w.now(), left: 0, wear: 0, how, work: 1, mix: { body: { of: Object.keys(parts)[0]!, n, has: n, need: n, fit, parts } } }]; holds(w, has); return w.making.tries.layDown(what, 'mesh') }
  const row = { stick: 5, vine: 2, grass: 1 }
  assert.equal(lay(row, 'tie', 1, { roots: 3 }), '3 roots lie on the mesh now.'); assert.deepEqual(w.state.heaps.map(h => [h.in, h.has.roots?.n]), [['b9', 3]]); assert.match(w.making.tries.gather('roots'), /^You took 3 roots off the mesh\. You have 3 roots now/)
  assert.equal(lay(row, 'tie', 1, { fish: 1 }), '1 fish lies on the mesh now.')
  assert.equal(lay(row, 'tie', 1, { nuts: 2 }), 'The nuts fall through between the sticks, vines and bunch of long grass of the mesh. 2 handfuls of nuts lie on the ground beside you now.')
  assert.match(lay(row, 'tie', 1, { nuts: 2, roots: 3 }), /2 handfuls of nuts lie on the ground beside you now\. 3 roots lie on the mesh now\.$/)
  assert.equal(lay({ vine: 2, stick: 1 }, 'weave', 0.5, { roots: 3 }), 'The roots fall through between the vines and stick of the mesh. 3 roots lie on the ground beside you now.')
  assert.equal(lay({ vine: 2, stick: 1 }, 'weave', 0.5, { roots: 1 }), 'The root falls through between the vines and stick of the mesh. 1 root lies on the ground beside you now.')
  assert.match(lay({ clay: 2, stick: 1 }, 'press', 0.5, { roots: 1 }), /^It does not stay on the mesh\. /)
  setGrow(growsIn(GROW)); assert.match(lay(row, 'tie', 1, { roots: 3 }), /^It does not stay on the mesh\. /); assert.match(lay({ vine: 2, stick: 1 }, 'weave', 0.5, { roots: 3 }), /^It does not stay on the mesh\. /)
})
