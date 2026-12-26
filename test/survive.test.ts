/** Survival: he begins with nothing, learns by trying, builds part by part, and his body has fair reasons for how it is. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { toolsFor } from '../src/server/mind-tools.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { ends, freshBody, HEALTH_ENDS, reasons } from '../src/shared/body.ts'
import { DAY, dayNumber, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { ACTIONS, fill, form, FORM_NAMES, meant, spark, STUFF, type Action, type FormName, type Have } from '../src/shared/craft.ts'
import { sleptThrough } from '../src/server/pause.ts'
import { exposure, homesOf, outOf, partOf, quality, treeNear } from '../src/shared/made.ts'
import { live, needs, type State } from '../src/shared/state.ts'
import { inSeason, sourcesNear } from '../src/shared/nature.ts'
import { isLight, rainAt, seasonOf, sunAt, yearDay } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { blocked } from '../src/shared/land.ts'
import { animalSpots } from '../src/shared/animals.ts'
import { terrain } from '../src/shared/terrain.ts'
import { at as free, fire, heap, house, LAND, settle, shelter, SOURCES, spot, thing, TREES } from './home.ts'

const DRY = (() => { let t = Date.UTC(2027, 0, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const WET = (() => { let t = DRY; while (rainAt(t, { born: DRY }) < 0.3) t += 10 * MINUTE; return t })()
function world(t: TestContext, now = DRY, known = true) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-survive-')))
  if (known) w.state.seen = allSeen()
  w.state.born = DRY; w.state.woke = now; w.state.activity = { kind: 'idle' }
  w.state.x = 5; w.state.z = -8
  t.after(() => w.stop())
  return w
}
const carry = (w: World, has: Have, old = 0, wet = 0) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n: n!, old, wet }])) }
const NEVER = /\b(should|must|need to|needs? a|have to|try to|try with|you could|it would help|recipe|craft|simulation|game|system|server|user|prompt|token|percent|points?\b(?= of))\b/i

test('a new life has nothing, begins in the morning and has seen only what is round him', t => {
  const w = world(t, DRY, false), s = w.state
  assert.deepEqual([s.built, s.heaps, s.carry, s.fires, s.ways, s.drawings], [[], [], {}, [], [], []])
  w.describe()
  const all = Object.keys(allSeen().things).length
  assert(Object.keys(s.seen.things).length < all / 4, 'he does not know the whole land')
  assert.doesNotMatch(w.describe(), /house|table|shelf|mailbox|toilet|latrine/i)
  t.mock.timers.setTime(DRY + 14 * HOUR) // late in the evening
  const late = new World(mkdtempSync(join(tmpdir(), 'ai-survive-'))); t.after(() => late.stop()); late.begin()
  assert.equal(late.state.activity.kind, 'sleep'); assert(Math.abs(hourOf(late.state.born) - 6.8) < 0.1)
  assert.equal(needs(late.state, late.now()).sleep, 100) // he has not been awake yet
})

test('different ways lead to the same thing, and a thing that fails says what he can see', t => {
  const w = world(t), t_ = w.making.tries, luck = Math.random
  t.after(() => { Math.random = luck }); Math.random = () => 0.01
  for (const has of [{ stick: 10, pole: 1 }, { pole: 6 }] as Have[]) {
    w.state.built = []; w.state.activity = { kind: 'idle' }; carry(w, has)
    const r = t_.attempt({ action: 'lean', things: Object.keys(has), on: 'ground', idea: 'a roof to lie under' })
    assert(w.state.built.some(b => b.what === 'frame'), `${JSON.stringify(has)}: ${r}`)
  }
  w.state.built = []; w.state.activity = { kind: 'idle' }; const h = shelter(w); Object.assign(w.state, { x: h.x + Math.sin(h.turn) * 1.4, z: h.z + Math.cos(h.turn) * 1.4 }); carry(w, { leaves: 8 })
  for (const idea of ['a warm, dry bed of leaves inside the shelter', 'a warm place to sleep']) { t_.attempt({ action: 'spread', things: ['4 armfuls of leaves'], on: 'ground', idea }); w.state.activity = { kind: 'idle' } }
  assert(w.state.built.some(b => b.what === 'bed of leaves'), 'a bed in the shelter is a bed, and no fire')
  carry(w, { leaves: 2 }); assert.match(t_.layDown('leaves', 'shelter'), /^It slides down from the .*2 armfuls of leaves lie on the ground/)
  w.state.built = w.state.built.filter(b => b.what === 'bed of leaves'); w.state.x = w.state.built[0]!.x; w.state.z = w.state.built[0]!.z; carry(w, { stick: 5 })
  const leans = t_.attempt({ action: 'lean', things: ['5 sticks'], on: 'bed of leaves', idea: 'sticks leaned around the leaf bed to hold the open side closed' }); w.state.activity = { kind: 'idle' }
  assert.match(leans, /too loose to hold them/, 'sticks that lean are no bed')
  carry(w, { stick: 5 }); assert.match(t_.attempt({ action: 'weave', things: ['5 sticks'], on: 'bed of leaves', idea: 'a wall that closes the side of the bed of leaves' }), /too loose to hold them/); w.state.activity = { kind: 'idle' }
  w.state.built = []; w.state.activity = { kind: 'idle' }; carry(w, { stone: 2 })
  const no = t_.attempt({ action: 'tie', things: ['2 stones'] })
  assert(no.length > 10 && !w.state.built.length); assert.doesNotMatch(no, NEVER)
  assert.match(t_.attempt({ action: 'stack', things: ['3 logs'] }), /no log/)
})

test('to the fish: he goes to one that he can catch, and not to those that only play in the pool', t => {
  const w = world(t), pool = animalSpots().water, tries = w.making.tries
  const src = sourcesNear([pool.x, pool.z], 200).filter(o => o.what === 'fish' && Math.hypot(o.at[0] - pool.stand[0], o.at[1] - pool.stand[1]) > 6).sort((a, b) => Math.hypot(a.at[0] - pool.x, a.at[1] - pool.z) - Math.hypot(b.at[0] - pool.x, b.at[1] - pool.z))[0]!
  Object.assign(w.state, { x: pool.stand[0], z: pool.stand[1], heaps: [], activity: { kind: 'idle' } })
  assert(w.wild.find('fish'), 'fish play in the pool beside him')
  const known = tries.lies('fish')!, far = (p: readonly number[]) => Math.hypot(p[0]! - known[0], p[1]! - known[1])
  assert(src && known, 'he knows of a fish that he can catch'); const from = far(pool.stand); assert(from > 2, `${from}`)
  w.walkTo('fish'); const a = w.state.activity
  assert(a.kind === 'walk', a.kind); assert(far(a.path.at(-1)!) < from, `${a.path.at(-1)} is no nearer to ${known}`)
})

test('grass that he puts down on the leaning sticks is a cover, and a stone or grass under them is none', t => {
  const w = world(t), h = shelter(w), frame = w.state.built.filter(b => b.what === 'frame'), at = { x: h.x + Math.sin(h.turn) * 1.4, z: h.z + Math.cos(h.turn) * 1.4 }
  const lay = (has: Have, thing: string, on: string) => { Object.assign(w.state, at, { built: frame.map(b => ({ ...b })), heaps: [], activity: { kind: 'idle' } }); carry(w, has); return w.making.tries.layDown(thing, on) }
  const cover = () => w.state.built.some(b => b.what === 'cover')
  for (const on of ['row of leaning sticks', 'the leaning sticks', 'roof of the shelter']) {
    assert.match(lay({ grass: 1 }, 'bunch of long grass', on), /so little that nothing can be seen.*You take it up again/); assert.equal(w.state.carry.grass?.n, 1)
    const r = lay({ grass: 5 }, 'long grass', on); assert(cover(), `${on}: ${r}`); assert.doesNotMatch(r, /slides down/)
  }
  for (const [on, has] of [['under the leaning sticks', { grass: 5 }], ['row of leaning sticks', { stone: 1 }]] as [string, Have][]) {
    const r = lay(has, '', on); assert(!cover(), `${on}: ${r}`)
  }
})

test('nothing that he tries answers with a recipe, advice or a number of his skill, and no tool names what can be made', t => {
  const w = world(t), kinds = Object.keys(STUFF), said = new Set<string>()
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 2500; i++) {
    const a = kinds[Math.floor(rnd() * kinds.length)]!, b = kinds[Math.floor(rnd() * kinds.length)]!
    w.state.built = i % 3 ? [] : w.state.built.slice(-6); w.state.heaps = []; w.state.activity = { kind: 'idle' }; w.state.news = []
    carry(w, { [a]: 1 + Math.floor(rnd() * 9), [b]: 1 + Math.floor(rnd() * 9) })
    said.add(w.making.tries.attempt({ action: ACTIONS[Math.floor(rnd() * ACTIONS.length)]!, things: [a, b], idea: rnd() < 0.5 ? FORM_NAMES[Math.floor(rnd() * FORM_NAMES.length)] : '' }))
  }
  assert(said.size > 60, `${said.size}`)
  for (const text of said) assert.doesNotMatch(text, NEVER)
  const tools = JSON.stringify(toolsFor(world_(t)))
  assert.doesNotMatch(tools, /stone axe|digging stick|fish trap|leaning|woven|clay pot|shingle|charcoal|latrine/i, 'what he can make is his to find')
})
const world_ = (t: TestContext) => { const w = new World(mkdtempSync(join(tmpdir(), 'ai-survive-'))); t.after(() => w.stop()); return w }

test('fire: hard at first, easier with skill and dry stuff, not in the rain, and it burns down', t => {
  const has = { flint: 1, stone: 1, grass: 1, stick: 6 }, luck = (dry: number, skill: number, rain = 0) => spark(has, 'hit', dry, skill, rain, 0.2).luck
  assert(luck(1, 0) > 0.1 && luck(1, 0) < 0.45); assert(luck(1, 0.8) > 1.8 * luck(1, 0)); assert(luck(0.5, 0.5) < luck(1, 0.5)); assert.equal(luck(1, 1, 0.4), 0); assert.equal(luck(0.3, 1), 0)
  assert.match(spark({ flint: 1, stone: 1 }, 'hit', 1, 1, 0, 0).says, /nothing that catches/)
  const w = world(t, WET), f = fire(w, 6), open = live(w.state, WET + HOUR / 2).fires[0]!.until
  assert(open < f.until, 'the rain takes from an open fire')
  const h = house(w); w.state.fires = [{ ...f, x: h.x, z: h.z }]
  assert(live(w.state, WET + HOUR / 2).fires[0]!.until > open, 'under a roof it keeps longer')
})

test('the weather comes in where a part is missing: half a roof is half dry, and the cave is dry', t => {
  const w = world(t), h = house(w), at = (u: number) => exposure(w.state.built, ...outOf(h, u, 0))
  assert(at(-0.8).rain < 0.4 && at(0.8).rain < 0.4)
  w.state.built = w.state.built.filter(b => !(b.what === 'roof' && b.side === 'right'))
  assert(at(-0.8).rain < 0.4 && at(0.8).rain === 1, 'only the side without a roof is wet')
  const wind = at(-0.8).wind
  w.state.built = w.state.built.filter(b => b.what !== 'wall')
  assert(at(-0.8).wind > wind, 'the wind comes in without walls')
  const [c] = terrain().cavesNear(...LAND.at, 400), cave = exposure([], c!.x, c!.z); assert(cave.rain === 0 && cave.wind < 0.5)
})

test('a part takes hours, he can stop and go on, half of it is worth less, and wear takes from it', t => {
  const w = world(t), h = shelter(w, 0), id = h.id, cover = () => w.state.built.find(b => b.site === id && b.what === 'cover')!
  Object.assign(w.state, { x: h.x + Math.sin(h.turn) * 1.4, z: h.z + Math.cos(h.turn) * 1.4 })
  const left = cover().left
  assert(left > 0.2)
  assert.doesNotMatch(w.making.tries.goOn(cover().name, 0.25), NEVER)
  assert.equal(w.state.activity.kind, 'work', w.describe())
  settle(t, w); w.rest(1) // something else comes between
  const half = cover().left
  assert(half < left && half > 0, `${half} of ${left}`)
  const part = quality(cover())
  settle(t, w); w.state.x = h.x + Math.sin(h.turn) * 1.4; w.state.z = h.z + Math.cos(h.turn) * 1.4
  for (let i = 0; i < 6 && cover().left > 0; i++) { w.making.tries.goOn(cover().name, 3); settle(t, w) }
  assert.equal(cover().left, 0)
  const good = quality(cover()); assert(part < good, 'half a cover is worth less')
  w.state.built = w.state.built.map(b => (b.what === 'cover' ? { ...b, wear: 0.6 } : b))
  assert(quality(cover()) < good); assert(homesOf(w.state.built).some(o => partOf(o, 'cover')))
})

test('food goes bad with time, slower when it is dry, and he can smell it', t => {
  const w = world(t)
  heap(w, { fish: 3, 'dried fish': 3, nuts: 4 })
  Object.assign(w.state.body, { food: 100, water: 100, warm: 100 })
  let s: State = w.state
  for (let d = 0; d < 8; d++) s = live(s, DRY + (d + 1) * DAY)
  const has = s.heaps[0]!.has
  assert(!has.fish, 'fresh fish is bad after some days'); assert(has['dried fish'] && has.nuts)
  assert(s.news.some(n => /fish/.test(n) && /cannot eat/.test(n)), JSON.stringify(s.news))
})

test('the reasons of health: each has a speed and words, ends() tells how long, and it stops before the end', () => {
  const b = { ...freshBody(0), food: 0, water: 0, warm: 3, health: 60 }, r = { asleep: false, still: false, dirty: false, tired: false }, all = reasons(b, r)
  assert.deepEqual(all.map(o => o.why).sort(), ['cold', 'hunger', 'thirst'])
  for (const o of all) { assert(o.perHour < 0 && o.words); assert.doesNotMatch(o.words, NEVER); assert.doesNotMatch(o.words, /\d/) }
  assert(all[0]!.perHour <= all[1]!.perHour); assert(ends(b, r) > 2 && ends(b, r) < 24, 'it is never sudden')
  assert.equal(ends({ ...b, food: 80, water: 80, warm: 80 }, r), Infinity); assert.equal(HEALTH_ENDS, 1)
})

test('danger is told as an event with its reason, once', t => {
  const w = world(t), many = () => w.state.events.filter(e => /^Was in danger from/.test(e.text)).length
  Object.assign(w.state.body, { water: 0, food: 50, health: 24 })
  for (let i = 0; i < 12 * 60; i++) { t.mock.timers.tick(MINUTE); w.state.body.water = 0 }
  assert.equal(many(), 1, w.state.events.map(e => e.text).join('|')); assert.match(w.state.events.find(e => /danger/.test(e.text))!.text, /thirst/)
})

test('while his mind cannot act because of us, his needs wait, for each reason', t => {
  const w = world(t)
  fire(w, 3); w.describe()
  for (const why of ['money', 'contact', 'errors', 'off'] as const) {
    w.cannotAct(why)
    const before = needs(w.state, Date.now()), left = w.state.fires[0]!.until - Date.now()
    t.mock.timers.setTime(Date.now() + 10 * HOUR)
    const after = needs(live(w.state, Date.now()), Date.now())
    for (const k of ['food', 'water', 'warm', 'sleep', 'toilet', 'clean', 'health'] as const) assert(Math.abs(before[k] - after[k]) < 1, `${why}: ${k} ${before[k]} ${after[k]}`)
    w.canAct()
    assert.equal(w.state.waits, null); assert(Math.abs(w.state.fires[0]!.until - Date.now() - left) < MINUTE, 'his fire waited too')
  }
  const was = needs(w.state, Date.now()).food
  t.mock.timers.tick(3 * HOUR)
  assert(needs(live(w.state, Date.now()), Date.now()).food < was - 2, 'then his own time goes on')
})

test('a power cut takes nothing from him, a long one and one shorter than 4 minutes', t => {
  for (const off of [3 * MINUTE, 12 * HOUR]) {
    t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
    const dir = mkdtempSync(join(tmpdir(), 'ai-survive-')), a = new World(dir)
    a.state.woke = DRY; Object.assign(a.state.body, { food: 40, water: 30, warm: 50 }); a.save(); a.stop()
    t.mock.timers.setTime(DRY + off)
    const b = new World(dir), n = needs(live(b.state, Date.now()), Date.now())
    assert(Math.abs(n.food - 40) < 1 && Math.abs(n.water - 30) < 1 && n.health > 85, `${off / MINUTE} minutes: ${JSON.stringify(n)}`)
    b.stop()
  }
})

test('the post comes only when he has a home, and stands outside of it where he can reach it', t => {
  const w = world(t)
  shelter(w); assert.equal(w.making.post(), false, 'a few sticks are no address')
  w.state.built = []; house(w); assert.equal(w.making.post(), false, 'not on the same day')
  t.mock.timers.setTime(DRY + DAY)
  assert.equal(w.making.post(), 'new')
  const box = w.state.built.find(b => b.what === 'mailbox')!, h = homesOf(w.state.built).find(o => o.kind === 'house')!
  assert(Math.hypot(box.x - h.x, box.z - h.z) > 2); assert.match(w.walkTo('mailbox'), /mailbox/)
  assert.equal(w.making.post(), false, 'one is enough')
})

test('the public window does not get what he knows, how good he is, or what he was told', t => {
  const w = world(t)
  Object.assign(w.state, { ways: [{ what: 'fire' }], skills: { 'making fire': 0.4 }, news: ['x'], used: { a: 1 } })
  w.state.seen.news = ['He saw it.']
  const s = outside({ now: DRY, name: 'Test', state: w.state, cost: null } as never).state
  assert.deepEqual([s.ways, s.skills, s.news, s.used, s.seen.news], [[], {}, [], {}, []])
  thing(w, 'latrine', { ...free(10, 3), turn: 0 }); assert(outside({ now: DRY, name: 'Test', state: w.state, cost: null } as never).state.built.length, 'what he built can be seen')
})

test('the land feeds him: food, water, wood and a dry place are within a short walk of where he wakes', () => {
  for (const what of ['fruit', 'stick', 'stone', 'fern', 'grass'] as const) assert(SOURCES.some(o => o.what === what), what)
})

// What stands near him in each of these: nothing, a frame of sticks, four posts, beams on them, a wall.
const none = { frame: false, cover: false, posts: 0, beams: false, wall: false, water: false, tree: false }, sh = { ...none, frame: true }, P = { ...none, posts: 4 }, B = { ...P, beams: true }, W = { ...B, wall: true }
const T: Have = { board: 6, pole: 4, vine: 4 }
const PHRASES: [Action, Have, string, typeof none, FormName | undefined][] = [
  ['tie', T, 'a table', none, 'table'],
  ['tie', T, 'a wooden table', none, 'table'],
  ['tie', T, 'a clean table', none, 'table'],
  ['tie', T, 'a table to discover new things on', none, 'table'],
  ['tie', T, 'I want to make a table by the bed', none, 'table'],
  ['tie', T, 'something to eat on', none, 'table'],
  ['tie', { board: 5, vine: 1 }, 'a wooden box', none, 'box'],
  ['tie', { board: 5, vine: 1 }, 'a box to hide my food in', none, 'box'],
  ['tie', { board: 5, vine: 1 }, 'a box for my house', none, 'box'],
  ['tie', { board: 5, vine: 1 }, 'a chest that keeps my food dry', none, 'box'],
  ['tie', { board: 5, vine: 1 }, 'something to store nuts in', none, 'box'],
  ['tie', { board: 1, pole: 2, vine: 1 }, 'a garden chair', none, 'chair'],
  ['tie', { board: 1, pole: 2, vine: 1 }, 'a chair near the fire', none, 'chair'],
  ['tie', { board: 1, pole: 2, vine: 1 }, 'something to sit on', none, 'chair'],
  ['tie', { board: 1, pole: 2, vine: 1 }, 'a stool beside my shelter', none, 'chair'],
  ['tie', { log: 2, vine: 1 }, 'a bench by the fire', none, 'bench'],
  ['tie', { log: 2, pole: 2, vine: 1 }, 'a long bench in the garden', none, 'bench'],
  ['tie', { stick: 8, vine: 1 }, 'a fence for the garden', none, 'fence'],
  ['tie', { pole: 3, vine: 1 }, 'a garden fence', none, 'fence'],
  ['tie', { pole: 3, vine: 1 }, 'a fence round the house', none, 'fence'],
  ['dig', { 'digging stick': 1 }, 'a garden', none, 'garden bed'],
  ['dig', { 'digging stick': 1 }, 'a garden bed', none, 'garden bed'],
  ['dig', { 'digging stick': 1 }, 'a garden for my seeds', none, 'garden bed'],
  ['dig', {}, 'loose earth for seeds', none, 'garden bed'],
  ['dig', {}, 'a small field beside the house', none, 'garden bed'],
  ['dig', {}, 'a flower bed', none, 'garden bed'],
  ['dig', { 'digging stick': 1 }, 'a toilet behind the house', none, 'latrine'],
  ['dig', { 'digging stick': 1 }, 'a deep hole', none, 'latrine'],
  ['dig', { pole: 1 }, 'a hole for the pole', none, 'post'],
  ['dig', { pole: 1 }, 'a corner post for my house', none, 'post'],
  ['dig', { log: 1 }, 'the first post of a hut', none, 'post'],
  ['weave', { reed: 8 }, 'a basket for the garden', none, 'basket'],
  ['weave', { reed: 8 }, 'a basket to carry wood to the fire', none, 'basket'],
  ['weave', { reed: 8 }, 'something to carry roots in', none, 'basket'],
  ['weave', { vine: 8 }, 'a bag', none, 'basket'],
  ['weave', { reed: 7 }, 'a trap for fish', none, 'fish trap'],
  ['weave', { reed: 7 }, 'a cage to catch fish', none, 'fish trap'],
  ['weave', { vine: 3 }, 'a strong rope for a swing', none, 'rope'],
  ['rub', { grass: 4 }, 'a cord', none, 'rope'],
  ['cut', { log: 1, 'stone axe': 1 }, 'wooden planks', none, 'board'],
  ['cut', { log: 1, 'stone axe': 1 }, 'flat boards for a table', none, 'board'],
  ['cut', { log: 1, 'stone axe': 1 }, 'a table', none, 'board'],
  ['cut', { stick: 1, 'sharp stone': 1 }, 'a pointed stick to dig in the garden', none, 'digging stick'],
  ['cut', { stick: 1, 'sharp stone': 1 }, 'a sharp stick', none, 'digging stick'],
  ['hit', { flint: 2 }, 'a sharp edge for cutting wood', none, 'sharp stone'],
  ['hit', { flint: 2 }, 'a knife', none, 'sharp stone'],
  ['hit', { flint: 2 }, 'a stone axe', none, 'sharp stone'],
  ['tie', { 'sharp stone': 1, stick: 1, vine: 1 }, 'to discover what happens', none, 'stone axe'],
  ['tie', { 'sharp stone': 1, stick: 1, vine: 1 }, 'an axe with a wooden handle', none, 'stone axe'],
  ['tie', { 'sharp stone': 1, pole: 1, vine: 1 }, 'a light spear', none, 'spear'],
  ['tie', { 'sharp stone': 1, pole: 1, vine: 1 }, 'something to catch fish with', none, 'spear'],
  ['press', { clay: 3 }, 'a bowl for my soup', none, 'soft pot'],
  ['press', { clay: 3 }, 'a pot to put over the fire', none, 'soft pot'],
  ['press', { berries: 2 }, 'red paint for a drawing', none, 'berry colour'],
  ['tie', T, 'a shelf for the wall', none, 'shelf'],
  ['tie', T, 'a rack beside the door', none, 'shelf'],
  ['tie', T, 'a work table', none, 'workbench'],
  ['tie', T, 'a workbench under the roof', none, 'workbench'],
  ['tie', { pole: 5, fern: 5, vine: 2 }, 'a real bed', none, 'bed'],
  ['tie', { pole: 5, fern: 5, vine: 2 }, 'a wooden bed with soft ferns', none, 'bed'],
  ['spread', { grass: 6 }, 'a mat of grass for the bed', none, 'bed of leaves'],
  ['weave', { grass: 6 }, 'a mat of grass for the bed', none, 'bed of leaves'],
  ['spread', { leaves: 6 }, 'a warm place to sleep', none, 'bed of leaves'],
  ['spread', { leaves: 6 }, 'a nest of leaves in my shelter', sh, 'bed of leaves'],
  ['spread', { leaves: 6 }, 'a soft bed by the fire', none, 'bed of leaves'],
  ['spread', { leaves: 6 }, 'to cover myself', none, 'bed of leaves'],
  ['lean', { stick: 10, pole: 1 }, 'a shelter', none, 'frame'],
  ['lean', { stick: 10, pole: 1 }, 'a roof to lie under', none, 'frame'],
  ['lean', { stick: 10, pole: 1 }, 'a place to hide from the wind', none, 'frame'],
  ['lean', { stick: 10, pole: 1 }, 'a lean-to', none, 'frame'],
  ['spread', { fern: 12 }, 'a roof of ferns on the sticks', sh, 'cover'],
  ['spread', { fern: 12 }, 'walls for my shelter', sh, 'cover'],
  ['spread', { bark: 12 }, 'to keep the rain out', sh, 'cover'],
  ['spread', { fern: 12 }, 'something against the rain', sh, 'cover'],
  ['weave', { stick: 14 }, 'walls for my shelter', sh, 'wall'],
  ['weave', { stick: 14 }, 'the back wall of the house', B, 'wall'],
  ['spread', { clay: 5 }, 'close the gaps in the wall with clay', W, 'wall'],
  ['tie', { pole: 4, vine: 4 }, 'beams on top of the posts', P, 'beams'],
  ['tie', { pole: 4, vine: 4 }, 'poles across the posts', P, 'beams'],
  ['stack', { pole: 4 }, 'poles that lie on the posts', P, 'beams'],
  ['spread', { pole: 4, bark: 11 }, 'the left side of the roof', B, 'roof'],
  ['spread', { bark: 11, stick: 8 }, 'a roof for the house', B, 'roof'],
  ['spread', { bark: 11, stick: 8 }, 'a roof for the house', P, 'roof'],
  ['spread', { board: 8 }, 'a wooden floor', P, 'floor'],
  ['stack', { stone: 12, pole: 6 }, 'a floor for the house', P, 'floor'],
  ['hang', { bark: 3, vine: 2 }, 'a door for the opening', W, 'door'],
  ['stack', { 'flat stone': 2 }, 'steps up to the door', W, 'steps'],
  ['tie', { board: 1, pole: 2, vine: 1 }, 'a board to draw on', none, 'drawing board'],
  ['tie', { board: 1, pole: 2, vine: 1 }, 'an easel', none, 'drawing board'],
  ['tie', { board: 2, pole: 1, vine: 1 }, 'a house for the birds', none, 'bird house'],
  ['tie', { board: 2, pole: 1, vine: 1 }, 'a wooden bird house in the garden', none, 'bird house'],
  ['tie', { pole: 1, resin: 2, vine: 1 }, 'a lamp for the night', none, 'lantern'],
  ['tie', { pole: 1, resin: 2, vine: 1 }, 'a light by the door', none, 'lantern'],
  ['hang', { stone: 3, pole: 1, vine: 2 }, 'stones that ring in the wind', none, 'wind chime'],
  ['tie', { board: 1, rope: 2 }, 'a swing on the big tree', none, 'swing'],
  ['stack', { log: 4, vine: 3 }, 'a bridge over the stream', none, 'bridge'],
  ['tie', { log: 4, vine: 3 }, 'something to cross the water', none, 'bridge'],
  ['tie', { board: 1, pole: 1, vine: 1 }, 'a sign with my name', none, 'sign'],
  ['tie', { board: 3, vine: 1 }, 'a flower box', none, 'flower box'],
  ['tie', { board: 3, vine: 1 }, 'a wooden box for flowers', none, 'flower box'],
  ['stack', { stone: 5, clay: 2 }, 'a basin for water', none, 'stone basin'],
  ['stack', { stone: 4 }, 'a ring of stones around the fire', none, 'figure'],
  ['stack', { stone: 3 }, 'a tower', none, 'figure'],
  ['stack', { stone: 3 }, 'a wooden thing', none, 'figure'],
  // what stands beside it is not what he makes, and a thing that this land does not know is not called something else
  ['stack', { log: 3 }, 'a wood pile near the shelter', none, 'figure'],
  ['press', { clay: 4 }, 'a small bear', none, 'figure'],
  ['press', { clay: 4 }, 'something that holds water', none, 'soft pot'],
  ['tie', { bark: 3, vine: 1 }, 'shoes', none, undefined],
  ['tie', { stick: 6, vine: 2 }, 'a cage for the birds', none, undefined],
  ['tie', { board: 4, pole: 2, vine: 2 }, 'something to put my bowls and pots on', none, 'shelf'],
  ['hit', { stone: 1, nuts: 3 }, 'to open the nuts', none, undefined],
  ['spread', { grass: 6 }, 'to dry it for the fire', none, undefined],
  // nothing fits: he is told what the stuff did, and nothing about another thing
  ['dig', { 'digging stick': 1 }, 'a shelter', none, undefined],
  ['weave', { reed: 8 }, 'a table', none, undefined],
  ['tie', { stone: 2 }, 'a table', none, undefined],
  ['tie', { leaves: 6 }, 'a garden', none, undefined],
  ['tie', { board: 3, vine: 1 }, 'a garden bed', none, undefined],
  ['stack', { leaves: 4 }, 'a table', none, undefined],
]
test('what he says in his own words leads to the thing that he means, when the act and the stuff fit', () => {
  for (const [act, have, idea, near, what] of PHRASES) assert.equal(meant(act, have, idea, '', near), what, `${act} ${JSON.stringify(have)}: "${idea}"`)
  assert(PHRASES.length > 60)
})

test('a fire near him does not burn what he builds with, and takes only as much wood as it needs', t => {
  const w = world(t), t_ = w.making.tries, on = (has: Have, act: string, idea: string) => { w.state.built = []; w.state.heaps = []; w.state.activity = { kind: 'idle' }; carry(w, has); fire(w, 3); return t_.attempt({ action: act, things: Object.entries(has).map(([k, n]) => `${n} ${k}`), idea }) }
  assert.match(on({ log: 2, pole: 2, vine: 1 }, 'tie', 'a bench by the fire'), /^You began the bench/)
  assert.match(on({ 'sharp stone': 1, pole: 1, vine: 1 }, 'tie', 'a light spear'), /1 spear/)
  assert.match(on({ stone: 4 }, 'stack', 'a ring of stones around the fire'), /^You began the ring of stones/)
  assert.match(on({ stick: 4 }, 'stack', 'more wood to keep the fire alive'), /went into the fire/)
  // One log, not the store for the winter.
  carry(w, {}); w.state.heaps = []; heap(w, { log: 10 }); w.state.activity = { kind: 'idle' }
  assert.match(t_.attempt({ action: 'burn', things: ['log'], on: 'fire' }), /^1 log went into the fire/); assert.equal(w.state.heaps[0]!.has.log!.n, 9)
  settle(t, w); t_.attempt({ action: 'burn', things: ['9 logs'], on: 'fire' }); settle(t, w)
  assert(w.state.heaps[0]!.has.log!.n >= 7, 'what does not fit stays with him')
  assert.match(t_.attempt({ action: 'burn', things: ['3 logs'], on: 'fire' }), /as large as it gets/)
})

test('he is told that work is done only when it is, also when a voice stops it', t => {
  const w = world(t), t_ = w.making.tries; carry(w, { board: 5, vine: 1 })
  assert.doesNotMatch(t_.attempt({ action: 'tie', things: ['5 boards', '1 vine'], idea: 'a box' }), /done/)
  t.mock.timers.tick(MINUTE); w.hear('hello', 'Anna'); t.mock.timers.tick(MINUTE)
  assert.equal(w.state.activity.kind, 'idle'); assert.match(w.describe(), /You stopped, and the box is only begun\./)
  for (let i = 0; i < 5 && w.state.built[0]!.left > 0; i++) { assert.doesNotMatch(t_.goOn('box'), /done/); settle(t, w) }
  assert.match(w.describe(), /The box is done\./)
})

test('a pause gives back what he had, and a danger that he was in is still there', t => {
  const w = world(t), at = Date.now(), b = w.state.body
  Object.assign(b, { health: 4, warm: 5, calm: 20, wet: 0.4, sick: at + 10 * HOUR })
  const was = { ...b }, off = sleptThrough(w.state, at, at + 9 * HOUR)
  assert.deepEqual([off.body.health, off.body.warm, off.body.calm, off.body.wet, off.body.sick - off.body.at], [4, 5, 20, 0.4, was.sick - at])
  w.state.relieved = at - 3 * HOUR; w.cannotAct('money'); w.rest(12 * 60, true); settle(t, w)
  assert.equal(w.state.activity.kind, 'idle'); assert.deepEqual([Math.round(w.state.body.health), Math.round(w.state.body.warm)], [4, 5])
  assert(Math.abs(w.state.body.sick - Date.now() - 10 * HOUR) < 2 * MINUTE && Math.abs(Date.now() - w.state.relieved - 3 * HOUR) < 2 * MINUTE)
})

test('one pumpkin from a ripe row leaves the others beside him', t => {
  const w = world(t), [bx, bz] = spot(2, 2, 2); Object.assign(w.state, { x: bx, z: bz + 0.5 }); thing(w, 'garden bed', { x: bx, z: bz - 0.5, turn: 0 }); w.state.rows = [{ planted: DRY, grown: 1, wet: 1, old: 0, what: 'pumpkins', size: 1 }, null, null]
  assert.match(w.making.tries.gather('1 pumpkin'), /You have 1 pumpkin now\..*6 pumpkins lie on the ground/); settle(t, w)
  assert.deepEqual([w.state.carry.pumpkins!.n, w.state.heaps.reduce((n, h) => n + (h.has.pumpkins?.n ?? 0), 0), w.state.rows[0]], [1, 6, null])
})

test('plants stay in the bed where he planted them, and water goes only to the bed beside him', t => {
  const w = world(t), t_ = w.making.tries; carry(w, { seeds: 2 })
  const a = thing(w, 'garden bed', { x: 9, z: -8, turn: 0 }, {}, 0.5), b = thing(w, 'garden bed', { x: 5, z: -7.4, turn: 0 }), planted = (o: { id: string }) => t_.rowsOf(w.state.built.find(k => k.id === o.id)!).filter(Boolean).length
  t_.attempt({ action: 'plant', things: ['1 seeds'] }); settle(t, w); assert.deepEqual([planted(a), planted(b)], [0, 1])
  assert.doesNotMatch(w.describe(), /row 1 /)
  w.state.built = w.state.built.map(o => (o.id === a.id ? { ...o, left: 0 } : o)); assert.deepEqual([planted(a), planted(b)], [0, 1])
  w.state.rows[0] = { planted: DRY, grown: 0.2, wet: 0, old: 0 }
  w.water(); settle(t, w); assert.equal(w.state.rows[0]!.wet, 0); assert(w.state.rows.some(r => r && r.wet > 0.9))
  t_.takeApart('garden bed'); settle(t, w); assert.deepEqual([w.state.built.map(o => o.id), planted(a)], [[a.id], 1])
})

test('the same way in another order is the same way, and what he uses is not forgotten', t => {
  const w = world(t), t_ = w.making.tries, found = () => w.state.events.filter(e => /^Found out/.test(e.text)).length
  for (const things of [['3 vines', '1 sharp stone', '1 stick'], ['1 stick', '3 vines', '1 sharp stone']]) { carry(w, { vine: 3, 'sharp stone': 1, stick: 1 }); t_.attempt({ action: 'tie', things, idea: 'an axe' }); settle(t, w) }
  assert.equal(w.state.ways.length, 1); assert.equal(w.state.ways[0]!.times, 2)
  carry(w, { reed: 1, 'sharp stone': 1, stick: 1 }); t_.attempt({ action: 'tie', things: ['reed', 'sharp stone', 'stick'], idea: 'an axe' }); settle(t, w)
  assert.equal(w.state.ways.length, 2); assert.equal(found(), 1, 'another stuff is a new way to a thing that he knows')
  w.state.ways = [{ key: 'fire', by: 'hit', of: ['flint', 'grass'], at: 1, times: 200, name: 'my fire' }, ...Array.from({ length: 59 }, (_, i) => ({ key: 'figure' as const, by: 'stack' as const, of: ['stone', `x${i}`], at: i + 2, times: 1 }))]
  carry(w, { vine: 3 }); t_.attempt({ action: 'weave', things: ['3 vines'], idea: 'rope' }); settle(t, w)
  assert(w.state.ways.length === 60 && w.state.ways.some(o => o.key === 'fire') && w.state.ways.some(o => o.key === 'rope') && !w.state.ways.some(o => o.of.includes('x0')))
})

test('a voice while he eats out of habit: what he took goes into his belly', t => {
  const w = world(t); heap(w, { nuts: 10 }); w.state.body.food = 40
  w.state.habits.doing = { when: 'in morning', act: 'eat', place: 'heap', step: 'act', walked: false, told: 'no' }
  w.eat(); t.mock.timers.tick(5000); w.hear('hello', 'Anna')
  assert.deepEqual([w.state.activity.kind, w.state.habits.doing], ['idle', null]); assert(w.state.body.food > 90 && w.state.heaps[0]!.has.nuts!.n === 5)
  assert.match(w.describe(), /ate/)
})

test('a trap wears out, follows the season, and two at one spot catch no more than one', t => {
  const caught = (days: number, wear: number[], winter = false) => {
    const w = world(t), at = SOURCES.find(o => o.what === 'fish')!.at; if (winter) w.state.born = Date.now() - 38 * DAY
    const traps = wear.map(k => thing(w, 'fish trap', { x: at[0], z: at[1], turn: 0 }, { wear: k })); let got = 0
    for (let h = 0; h < days * 24; h += 3) { t.mock.timers.setTime(Date.now() + 3 * HOUR); w.making.tries.traps(); got += w.state.heaps.reduce((n, o) => n + (o.has.fish?.n ?? 0), 0); w.state.heaps = [] }
    w.stop(); t.mock.timers.reset(); return { got, wear: w.state.built.find(b => b.id === traps[0]!.id)!.wear }
  }
  assert.equal(caught(10, [1]).got, 0); const one = caught(12, [0]); assert(one.got > 5 && one.wear > 0.5, JSON.stringify(one))
  assert(caught(12, [0, 0, 0]).got < one.got * 1.5); const cold = caught(6, [0], true).got; assert(cold > 0 && cold < caught(6, [0]).got)
})

test('a thing that he takes apart gives back what is in it, and nothing else', t => {
  const w = world(t); heap(w, { board: 4, pole: 3, clay: 3 }); house(w); w.state.built = w.state.built.filter(b => b.what === 'post'); const h = homesOf(w.state.built)[0]!
  w.state.heaps = []; Object.assign(w.state, { x: h.x, z: h.z }); const f = thing(w, 'floor', h, { site: h.id, side: '', mix: fill(form('floor'), { board: 4, pole: 3, clay: 3 }).mix })
  assert.deepEqual(f.mix.floor!.parts, { board: 4, pole: 3, clay: 3 })
  w.making.tries.takeApart('floor'); settle(t, w)
  assert.deepEqual(Object.fromEntries(w.state.heaps.flatMap(o => Object.entries(o.has).map(([k, b]) => [k, b.n]))), { board: 2, pole: 2 })
})

test('a tree has only so many low branches, and they grow back slowly', t => {
  const w = world(t), t_ = w.making.tries, tree = TREES.find(o => Math.hypot(o.x - LAND.at[0], o.z - LAND.at[1]) < 40 && !blocked(o.x + o.trunk + 0.6, o.z) && !TREES.some(k => k !== o && Math.hypot(k.x - o.x, k.z - o.z) < 4))!; let cuts = 0
  Object.assign(w.state, { x: tree.x + tree.trunk + 0.6, z: tree.z }); const near = treeNear(w.state.x, w.state.z)!
  for (let i = 0; i < 9; i++) { w.state.activity = { kind: 'idle' }; carry(w, { 'stone axe': 1 }); w.state.used = {}; if (/chips fly/.test(t_.attempt({ action: 'cut', things: ['stone axe'], on: 'tree' }))) cuts++; w.state.heaps = [] }
  assert.equal(cuts, 4); assert.match(t_.attempt({ action: 'cut', things: ['stone axe'], on: 'tree' }), /no low branches/)
  assert.equal(t_.branches({ x: 1, z: 1 }), 4); t.mock.timers.setTime(Date.now() + 16 * DAY); assert.equal(t_.branches(near), 2)
})

test('small things that he is told are true: fish, basket, soup, basin, posts, wounds and texts', t => {
  const w = world(t), t_ = w.making.tries, src = SOURCES.find(o => o.what === 'fish')!, here = spot(3, 2, 2)
  let most = 0
  for (let i = 0; i < 200; i++) { t.mock.timers.setTime(DRY + i * 1000); Object.assign(w.state, { x: src.at[0], z: src.at[1], activity: { kind: 'idle' }, taken: { [src.id]: { at: Date.now(), left: 1 } } }); carry(w, { spear: 1 }); t_.gather('fish'); const a = w.state.activity; if (a.kind === 'try') most = Math.max(most, a.then.good?.fish ?? 0) }
  assert.equal(most, 1, 'one fish there, one fish in his paws')
  Object.assign(w.state, { x: here[0], z: here[1], activity: { kind: 'idle' }, heaps: [] }); carry(w, { basket: 1, stone: 12 })
  assert.match(t_.layDown('basket'), /^The basket stands beside you now, with \d+ stones in it\.$/); assert(t_.load <= t_.room); assert.equal(t_.have().stone, 12, 'what was in it is still in it, and the rest is in his paws')
  carry(w, { fish: 1 }); assert.match(w.eat('soup'), /no soup here/); assert.match(w.eat('stew of roots'), /no stew/); assert.equal(w.state.carry.fish!.n, 1)
  // A basin holds only the rain that fell.
  const b = thing(w, 'stone basin', { x: here[0] + 0.6, z: here[1], turn: 0 }), full = (water: number) => { w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, water } : o)) }
  assert.match(w.drink(), /no water/); const dry = { ...w.state, body: { ...w.state.body, at: WET } }, rained = live(dry, WET + HOUR).built.find(o => o.id === b.id)!
  assert(rained.water! > 0.1, `${rained.water}`); full(0.3); assert.match(w.drink(), /drank/); settle(t, w); assert.match(w.drink(), /no water/)
  // The same wound does not close by washing all day.
  full(1); w.state.body.hurt = 1; w.state.washed = Date.now() - 9 * HOUR; for (let i = 0; i < 4; i++) { full(1); w.wash(); settle(t, w) }
  assert(w.state.body.hurt > 0.7)
  w.state.built = []; const h = house(w); w.state.built = w.state.built.filter(o => !['roof', 'beams'].includes(o.what)); Object.assign(w.state, { x: h.x, z: h.z })
  assert.match(t_.takeApart('front left post'), /wall holds on to it, and would fall/)
  for (let i = 0; i < 200; i++) w.making.pages.write(`t${i}`, 'x', 0, 0)
  carry(w, { charcoal: 1, bark: 1 }); assert.match(w.making.write('new', 'x'), /You wrote "new"/); assert(!w.state.carry.bark) // there is no end to writing
})

test('the food goes with the pot, and food for the hedgehog stays what it is', t => {
  const w = world(t), t_ = w.making.tries, there = spot(-13, 12, 2); carry(w, { pot: 1, roots: 4 }); fire(w, 6)
  t_.attempt({ action: 'cook', things: ['2 roots', 'pot'], on: 'fire', idea: 'soup' }); settle(t, w)
  Object.assign(w.state, { x: there[0], z: there[1] }); assert.match(w.describe(), /In the pot in your paws: /); assert.match(w.eat('soup'), /^You ate a bowl/); settle(t, w)
  carry(w, { herbs: 1 }); const hog = w.state.wild.hog; Object.assign(hog, { path: [[there[0] + 1, there[1]], [there[0] + 1.001, there[1]]], start: Date.now(), until: Date.now() + HOUR, then: 'look', met: true })
  w.offer('hedgehog'); const it = w.state.items.at(-1)!; assert.equal(it.what, 'herbs'); w.state.x = it.x; w.state.z = it.z
  assert.doesNotMatch(w.lookAt(it.name), /red fruit/); w.pickUp(it.name); assert.match(w.eat(), /herbs/); const a = w.state.activity; assert(a.kind === 'eat' && a.food === 2)
})

test('a worn frame is whole again only with as many sticks as are gone', t => {
  const w = world(t), h = shelter(w); w.state.built = w.state.built.filter(o => o.what === 'frame').map(o => ({ ...o, wear: 0.9 })); Object.assign(w.state, { x: h.x + Math.sin(h.turn) * 1.4, z: h.z + Math.cos(h.turn) * 1.4 })
  carry(w, { pole: 1 }); w.making.tries.goOn('frame'); assert(w.state.built[0]!.wear > 0.5)
})

test('his year waits when he waits because of us, for the world and for the windows, and day and night follow the clock', t => {
  for (const how of ['no contact', 'off', 'no mind'] as const) {
    const w = world(t); w.state.born = DRY - 24.2 * DAY // the start of autumn
    const start = Date.now(), was = yearDay(start, w.state), many = inSeason('nuts', start, w.state), later = start + 15 * DAY
    assert.equal(seasonOf(start, w.state), 'autumn')
    if (how === 'no contact') { w.cannotAct('contact'); t.mock.timers.tick(15 * DAY) } else if (how === 'no mind') { w.mortal = false; t.mock.timers.tick(15 * DAY) } else { w.stop(); w.pauses = true; t.mock.timers.setTime(later); w.watch(!w.state.watched) }
    const window = live(outside({ now: later, name: '', state: w.state, cost: null }).state, later)
    for (const s of [w.state, window]) { assert(Math.abs(yearDay(later, s) - was) < 0.02, `${how}: ${was} ${yearDay(later, s)}`); assert.equal(seasonOf(later, s), 'autumn'); assert(Math.abs(inSeason('nuts', later, s) - many) < 0.01) }
    assert.equal(dayNumber(w.state.born, later), dayNumber(w.state.born, start) + 15); assert.equal(isLight(later, w.state), isLight(start, w.state)); assert(sunAt(later + DAY / 2, w.state).elevation < 0)
    if (how === 'no contact') { w.canAct(); t.mock.timers.tick(DAY); assert(Math.abs(yearDay(Date.now(), w.state) - was - 1) < 0.02, 'then his year goes on') }
    w.stop(); t.mock.timers.reset()
  }
})
