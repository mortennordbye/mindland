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
import { outOf } from '../src/shared/made.ts'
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
  for (const [act, things, on] of [['fill', ['basket', 'berries']], ['put', ['berries'], 'the basket']] as const) { well(w); holds(w, { basket: 1, berries: 5 }); assert.match(tries(w, act, [...things], on), /in the basket now/); settle(t, w); assert.equal(all(w, 'berries'), 5) }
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

test('all his sticks on the fire: it gets as much as it takes, and the rest lies beside it', t => {
  const w = world(t), f = fire(w, 1); holds(w, { stick: 20 }); const was = f.until, says = w.making.tries.layDown('all sticks', 'on the fire'); settle(t, w)
  assert.match(says, /^\d+ sticks went into the fire\. It grows\. The fire takes no more at one time\. \d+ sticks lie on the ground beside you now\.$/)
  assert(!w.state.carry.stick); assert(all(w, 'stick') > 5 && all(w, 'stick') < 20, `${all(w, 'stick')}`); assert(w.state.fires[0]!.until > was + 2 * HOUR && w.state.fires[0]!.until < was + 6 * HOUR)
  well(w); holds(w, { stick: 3 }); assert.equal(w.making.tries.layDown('sticks', 'fire'), '3 sticks went into the fire. It grows.'); settle(t, w)
  well(w); w.state.fires[0]!.until = w.now() + 14 * HOUR; holds(w, { stick: 3 }); assert.match(w.making.tries.layDown('sticks', 'fire'), /as large as it gets\. .*you keep it\.$/); assert.equal(all(w, 'stick'), 3)
})

test('one answer for five things says it once', t => {
  const w = world(t); thing(w, 'drying rack', { x: AT[0] + 12, z: AT[1], turn: 0 }, { mix: fill(form('drying rack'), { stick: 4, grass: 4 }).mix }); holds(w, { stick: 5, grass: 1, fern: 2, reed: 4, vine: 1 })
  const five = 'two ferns, four reeds, a bunch of long grass, a vine and five sticks'
  assert.equal(w.making.tries.layDown(five, 'drying rack'), 'The drying rack is too far away to reach.')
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
test('without the switch a rest stays a rest', t => { const w = inBed(t, 22, 5, false); w.rest(120); goes(t, w, 1.9); assert.equal(w.state.activity.kind, 'rest') })
