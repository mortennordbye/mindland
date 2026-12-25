import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { LATER_TOOLS, MAKING_TOOLS, make } from '../src/server/making-tools.ts'
import { openWindow } from '../src/server/window.ts'
import { allSeen } from '../src/shared/seen.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { form, FORM_NAMES, SKILLS, type FormName } from '../src/shared/craft.ts'
import { behindTree, blocked, findPath, ground, height, type Pt } from '../src/shared/land.ts'
import { cook, deckY, design, fits, FOOD, MOST_BUILT, onDeck, outOf, placeFor, practise, seatOf, skillAt, standing, swingAngle, walkable, type Built, type Food, type Practice } from '../src/shared/made.ts'
import { KINDS } from '../src/shared/nature.ts'
import { live, needs, poseAt, type Drawing } from '../src/shared/state.ts'
import { fire, go, heap, house, LAND, NATURE, settle, SOURCES, spot, thing } from './home.ts'

/** What stands for itself and is no part of a home. */
const NAMES = FORM_NAMES.filter(k => !form(k).good && !form(k).part && k !== 'fish trap' && k !== 'line' && k !== 'cold pit' && k !== 'own') // the line hangs under a roof, and the pit is a hole with a lid: store.test.ts
const dir = () => mkdtempSync(join(tmpdir(), 'ai-making-'))
function world(t: TestContext, d = dir()) {
  const w = new World(d)
  w.state.seen = allSeen() // he has lived here for some time
  t.after(() => w.stop())
  return w
}
const START = Date.UTC(2026, 11, 23, 6)
const clock = (t: TestContext) => t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START })
const stand = (w: World, p: Pt, heading = 0) => { w.state.x = p[0]; w.state.z = p[1]; w.state.heading = heading }
const raw = (what: FormName): Built => ({ id: 'x', what, name: what, x: 0, z: 0, turn: 0, craft: 0.5, at: 0, mix: {}, work: 1, left: 0, wear: 0 })
let n = 5
const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
function bridgeSite(): [Pt, number] {
  for (let i = 0; i < 20_000; i++) {
    const p: Pt = [LAND.at[0] + rnd() * 100 - 50, LAND.at[1] + rnd() * 100 - 50], h = rnd() * 6.283
    if (!blocked(...p) && placeFor(raw('bridge'), [], { x: p[0], z: p[1], heading: h }, 0, [])) return [p, h]
  }
  throw new Error('no place for a bridge')
}
function swingSite(): [Pt, number] {
  for (let i = 0; i < 20_000; i++) {
    const p: Pt = [LAND.at[0] + rnd() * 60 - 30, LAND.at[1] + rnd() * 60 - 30], h = rnd() * 6.283
    if (!blocked(...p) && placeFor(raw('swing'), [], { x: p[0], z: p[1], heading: h }, 0, [])) return [p, h]
  }
  throw new Error('no place for a swing')
}
/** A spot from which this thing goes down. */
const SITE: Record<string, [Pt, number]> = { swing: swingSite(), bridge: bridgeSite() }
const PLACES: Pt[] = [...NATURE.map(p => p.stand), ...SOURCES.filter((_, i) => i % 4 === 0).map(o => o.at), behindTree(LAND.at)!.stand], HOME = LAND.at

/** Every place and source can be reached, and no path goes through a thing. */
function allOpen(built: Built[]) {
  const land = walkable(built)
  for (const g of PLACES) {
    const p = findPath(HOME, g, land), end = p.at(-1)!
    assert(Math.hypot(end[0] - g[0], end[1] - g[1]) < 1.2, `${g} is closed`)
    for (let i = 1; i < p.length; i++) for (let k = 0; k <= 30; k++) {
      const x = p[i - 1]![0] + ((p[i]![0] - p[i - 1]![0]) * k) / 30, z = p[i - 1]![1] + ((p[i]![1] - p[i - 1]![1]) * k) / 30
      for (const b of built) if (!['bridge', 'bed of leaves'].includes(b.what)) { const c = Math.cos(b.turn), s = Math.sin(b.turn), u = (x - b.x) * c - (z - b.z) * s, v = (x - b.x) * s + (z - b.z) * c, D = design(b.what); assert(!(Math.abs(u) < D.w / 2 && Math.abs(v) < D.d / 2), `a path goes through the ${b.what}`) }
      assert(standing(built, x, z) > -0.75, `a path goes through water at ${x},${z}`)
    }
  }
}

test('what lies and grows can be taken where it is, only as much as his paws hold, and it comes back', t => {
  clock(t)
  const w = world(t), log = SOURCES.find(o => o.what === 'log')!, stick = SOURCES.find(o => o.what === 'stick')!
  stand(w, log.at)
  assert.equal(w.making.tries.gather('log'), 'You have 1 log now. More does not go into your paws.'); settle(t, w)
  assert.match(w.making.tries.gather('log'), /Your paws are full\. 1 log is too much on top of it\./)
  assert.match(w.describe(), /In your paws: 1 log\./)
  assert.equal(w.making.tries.layDown(), '1 log lies on the ground beside you now.')
  assert.match(w.describe(), /On the ground \([^)]*\): 1 log, where you laid it\./)
  stand(w, stick.at)
  assert.equal(w.pickUp('sticks'), `You have ${KINDS.stick.most} sticks now.`); settle(t, w)
  assert.match(w.making.tries.gather('fish'), /no fish within reach/); assert.match(w.making.tries.gather('gold'), /no gold within reach/)
  assert.match(w.making.tries.layDown('stone'), /no stones in your paws/)
  assert.equal(w.making.tries.layDown('2 sticks'), '2 sticks lie on the ground beside you now.')
  assert.equal(w.state.carry.stick!.n, KINDS.stick.most - 2)
  w.state.taken = { [stick.id]: { at: Date.now(), left: 0 } }; w.making.tries.layDown()
  w.state.heaps = []
  assert.match(w.making.tries.gather('stick'), /no sticks here now/)
  t.mock.timers.tick(KINDS.stick.back * DAY); w.state.activity = { kind: 'idle' }; stand(w, stick.at)
  assert.match(w.making.tries.gather('stick'), /You have \d+ sticks? now/)
})

test('each thing can be put down, moved, used and taken apart, and some of the material comes back', t => {
  clock(t)
  const w = world(t)
  for (const what of NAMES) {
    const [at, heading] = SITE[what] ?? [spot(12, 1, 2.2), 0]
    Object.assign(w.state, { items: [], woke: Date.now(), relieved: Date.now(), body: { ...w.state.body, health: 90, food: 80, water: 80, warm: 80 } })
    stand(w, at, heading); w.state.activity = { kind: 'idle' }
    const to = placeFor(raw(what), [], w.state, 0, [])!
    assert(to, what)
    const b = thing(w, what, to, { ...(what === 'garden bed' && { mix: {} }) }), D = design(what)
    if (!['bridge', 'bed of leaves'].includes(what)) assert(walkable(w.state.built).blocked(b.x, b.z), what)
    allOpen(w.state.built)
    if (D.fixed) assert.match(w.pickUp(what), /stays where it is/, what)
    else {
      if (what === 'bridge') go(t, w, 'lake')
      go(t, w, what); settle(t, w)
      assert.match(w.pickUp(what), what === 'bed of leaves' ? /^You took up the bed of leaves, and you hold it in your arms now\.$/ : /^You hold the/, what)
      assert.match(w.making.tries.gather('stick'), /paws are full/)
      stand(w, at, heading)
      assert.match(w.putDown(undefined, what === 'bridge' ? 0 : 30), /now\.$/, what)
    }
    w.state.items = []; w.state.heaps = []; w.state.activity = { kind: 'idle' }
    w.state.built = w.state.built.map(b => ({ ...b, mix: { a: { of: 'stick', n: 10, has: 10, need: 10, fit: 1 } } }))
    assert.match(w.making.tries.takeApart(what), /^You took the .* apart\. Some of it is still good\.$/, what); settle(t, w)
    assert.equal(w.state.built.length, 0, what); assert([6, 7].includes(w.state.heaps[0]!.has.stick!.n), what) // the weather takes a little
  }
})

test('nothing that he puts down blocks a place, a path or himself: many random positions', () => {
  let put = 0, bridges = 0
  for (let garden = 0; garden < 4; garden++) {
    let built: Built[] = []
    for (let i = 0; i < 200 && built.length < 30; i++) {
      const what = i % 3 ? NAMES[Math.floor(rnd() * NAMES.length)]! : 'bridge', [mx, mz] = what === 'bridge' ? SITE.bridge![0] : LAND.at, wide = what === 'bridge' ? 8 : 60, p: Pt = [mx + rnd() * wide - wide / 2, mz + rnd() * wide - wide / 2], land = walkable(built)
      if (land.blocked(...p)) continue
      const me = { x: p[0], z: p[1], heading: rnd() * 6.283 }, to = placeFor({ ...raw(what), id: `${i}` }, built, me, rnd() * 3, [HOME, ...PLACES])
      if (!to) continue
      built = [...built, to]; put++
      if (what === 'bridge') bridges++
      const after = walkable(built)
      assert(what === 'bed of leaves' || !after.blocked(...p), 'he stands in it')
      const home = findPath(p, HOME, after).at(-1)!
      assert(Math.hypot(home[0] - HOME[0], home[1] - HOME[1]) < 0.3, `no way home from ${p}`)
    }
    allOpen(built)
  }
  assert(put > 60, String(put)); assert(bridges > 0, `${put} things`)
})

test('a soft bed goes to a nearly flat place when there is one in reach, and to a slope when there is none', () => {
  let moved = 0, sloping = 0
  for (let i = 0; i < 3000; i++) {
    const [x, z]: Pt = [LAND.at[0] + rnd() * 80 - 40, LAND.at[1] + rnd() * 80 - 40], heading = rnd() * 6.283, b = raw('bed of leaves')
    const here = { ...b, x, z, turn: heading + Math.PI }
    if (blocked(x, z) || !fits(here, [], [x, z], []) || fits(here, [], [x, z], [], 0.15)) continue
    const to = placeFor(b, [], { x, z, heading }, 0, [])
    assert(to, 'what fitted on a slope still has a place')
    if (fits(to, [], [x, z], [], 0.15)) moved++; else sloping++
  }
  assert(moved > 0 && sloping > 0, `${moved} went to a flat place, ${sloping} lie on a slope`)
})
test('no room and a name twice are told as facts', t => {
  clock(t)
  const w = world(t)
  stand(w, spot(12, 1, 2))
  const b = thing(w, 'bench', placeFor(raw('bench'), [], w.state, 0, [])!)
  assert.match(w.making.name('bench', 'red cap'), /already called/)
  assert.equal(w.making.name('bench', 'Old Friend'), 'The bench is called "Old Friend" now.')
  w.pickUp('Old Friend')
  assert.match(w.describe(), /You hold the Old Friend\./)
  w.state.built = [{ ...b, held: true, what: 'swing', name: 'swing' }]
  assert.match(w.putDown(), /There is no room for the swing here, and no strong branch above you/)
  w.state.holding = null; w.state.items = []
  w.state.built = Array.from({ length: MOST_BUILT }, (_, i) => ({ ...b, id: `x${i}`, name: `n${i}`, x: w.state.x + 20 + (i % 9), z: w.state.z + Math.floor(i / 9) }))
  heap(w, { stone: 5 })
  assert.match(w.making.tries.attempt({ action: 'stack', things: ['5 stones'], idea: 'a tower' }), /There is no room for one more thing here\./)
})

test('he sits on what he built, swings, walks over his bridge and puts things on his table', t => {
  clock(t)
  const w = world(t), give = (what: FormName, at: Pt, heading: number) => {
    thing(w, what, { x: 0, z: 0, turn: 0 }, { held: true })
    w.state.holding = w.state.built.at(-1)!.id
    stand(w, at, heading)
    assert.match(w.putDown(), /now\.$/, what)
    return w.state.built.at(-1)!
  }
  const bench = give('bench', [12, 1], 0)
  go(t, w, 'bench')
  assert.equal(w.rest(60), 'You rested on the bench.')
  const a = w.state.activity as { start: number; until: number }, seat = seatOf(bench, a, 0), mid = poseAt(w.state, (a.start + a.until) / 2)
  assert(Math.hypot(mid.x - seat.x, mid.z - seat.z) < 0.01 && mid.y > height(bench.x, bench.z) + 0.2)
  assert(Math.hypot(poseAt(w.state, a.start).x - w.state.x, poseAt(w.state, a.until).z - w.state.z) < 1e-6)
  const calm = (on: object) => { const s = structuredClone(w.state); s.body.calm = 20; s.activity = { kind: 'rest', start: Date.now(), until: Date.now() + HOUR, ...on }; return live(s, Date.now() + HOUR).body.calm }
  assert(calm({ on: bench.id }) > calm({}) + 10)
  t.mock.timers.tick(60 * MINUTE + 10)

  const swing = give('swing', ...SITE.swing!)
  go(t, w, 'swing'); w.rest(10)
  const s = w.state.activity as { start: number; until: number }
  let far = 0
  for (let k = s.start; k < s.until; k += 100) { const p = poseAt(w.state, k); far = Math.max(far, Math.hypot(p.x - swing.x, p.z - swing.z)); assert(Math.hypot(poseAt(w.state, k + 16).x - p.x, poseAt(w.state, k + 16).z - p.z) < 0.05) }
  assert(far > 0.4 && Math.abs(swingAngle(s, s.start)) + Math.abs(swingAngle(s, s.until)) < 1e-9)
  t.mock.timers.tick(10 * MINUTE + 10)

  const bridge = give('bridge', ...SITE.bridge!), L = design('bridge').d
  const ends = [-1, 1].map(k => [bridge.x + Math.sin(bridge.turn) * k * (L / 2 + 0.1), bridge.z + Math.cos(bridge.turn) * k * (L / 2 + 0.1)] as Pt)
  const path = findPath(ends[0]!, ends[1]!, walkable(w.state.built)), long = path.slice(1).reduce((d, p, i) => d + Math.hypot(p[0] - path[i]![0], p[1] - path[i]![1]), 0)
  assert(long < L + 1, `the way over the bridge is ${long} m`)
  assert(onDeck(bridge, bridge.x, bridge.z) && standing(w.state.built, bridge.x, bridge.z) === deckY(bridge, 0) && deckY(bridge, 0) > ground(bridge.x, bridge.z) + 0.3)
  stand(w, [bridge.x, bridge.z])
  assert.equal(w.pickUp('bridge'), 'You stand on the bridge.')

  const table = give('table', [-13, 2], 0)
  w.state.holding = 'stone'
  table.name = 'low table'
  assert.equal(w.putDown('low table'), 'You put down the smooth stone.')
  assert.match(w.describe(), /smooth stone \(on the low table,/)
  assert.equal(w.pickUp('low table'), 'The smooth stone lies on the low table.')
  assert.equal(w.pickUp('smooth stone'), 'You hold the smooth stone.')
})

test('what he planted can be eaten: ripe plants give food and some seeds, and the row is free again', t => {
  clock(t)
  const w = world(t)
  thing(w, 'garden bed', { x: w.state.x, z: w.state.z - 1.2, turn: 0 }, { mix: {} })
  w.state.rows = [{ planted: 0, grown: 1, wet: 0.5, old: 0, what: 'carrots', size: 1 }, { planted: 0, grown: 0.5, wet: 0.5, old: 0, what: 'beans' }, null]
  assert.match(w.describe(), /row 1 has ripe carrots; row 2 has half-grown plants of beans; row 3 is empty/)
  assert.match(w.making.tries.gather('beans'), /no beans within reach/)
  assert.equal(w.making.tries.gather('carrots'), 'You have 7 carrots now.'); settle(t, w)
  assert.deepEqual([w.state.carry.carrots!.n, w.state.rows[0], w.state.heaps[0]!.has.seeds!.n], [7, null, 1])
})

test('cooking: the same things give the same dish, others another, and a meal is better than a fruit', t => {
  clock(t)
  const a = cook(['carrots', 'herbs'], 0, 0), all = new Set<string>(), says = new Set<string>()
  assert.deepEqual(cook(['herbs', 'carrots'], 0, 0), a)
  assert(cook(['herbs', 'carrots'], 1, 0).good > a.good + 0.2)
  for (const x of FOOD) for (const y of FOOD) for (const z of FOOD) { const d = cook([x, y, z] as Food[], 0.5, 0); all.add(d.name); says.add(d.taste); assert(d.good >= 0.2 && d.good <= 1) }
  assert(all.size > 40, String(all.size)); assert(says.size > 20, String(says.size))
  const w = world(t), pot = (...things: string[]) => { const r = w.making.tries.attempt({ action: 'cook', things, idea: 'soup in the pot' }); settle(t, w); return r }
  heap(w, { carrots: 4, herbs: 4, pot: 1, stone: 2 })
  assert.match(pot('1 carrots'), /no fire here that burns/)
  fire(w)
  assert.match(pot('1 beans'), /You have no beans/)
  assert.match(pot('1 carrots', '1 herbs'), /in the pot, enough for 1 bowl\. It is /)
  assert.equal(w.making.name('dish', 'Morning Pot'), 'The dish is called "Morning Pot" now. You know what goes in: carrots, herbs.')
  assert.match(w.describe(), /In the pot at the fire: 1 bowl of Morning Pot\./)
  Object.assign(w.state.body, { warm: 40, calm: 40, food: 40 })
  const mood = w.state.mood.level, before = needs(w.state, Date.now())
  assert.match(pot('1 carrots', '1 herbs'), /There is still Morning Pot in the pot/)
  assert.equal(w.eat(), 'You ate a bowl of Morning Pot.'); settle(t, w)
  const after = needs(w.state, Date.now())
  assert(after.food > before.food + 12 && after.warm > before.warm + 20 && after.calm > before.calm + 10 && w.state.mood.level > mood)
  assert.equal(w.state.pot!.bowls, 0)
})

test('what he writes is in its own file, private, and only the open text can be read from outside', async t => {
  const d = dir(), w = new World(d)
  t.after(() => w.stop())
  assert.match(w.making.write('x', 'y'), /nothing here that leaves a mark/)
  heap(w, { charcoal: 6 })
  assert.match(w.making.write('x', 'y'), /nothing flat here/)
  heap(w, { bark: 9 }); thing(w, 'table', { x: w.state.x, z: w.state.z - 1, turn: 0 })
  const free = () => { w.state.activity = { kind: 'idle' } }
  assert.match(w.making.write('The Moon Boat', 'My secret boat.'), /You wrote "The Moon Boat"/); free()
  assert.match(w.making.write('the moon boat', 'It sails.'), /more at the end/); free()
  assert.match(w.making.write('Open Song', 'a'.repeat(5000)), /You wrote/); free()
  assert.equal(w.making.pages.find('open song')!.text.length, 3000)
  for (let i = 0; i < 9; i++) { w.making.write('Open Song', 'b'.repeat(3000)); free() }
  assert(w.making.pages.find('open song')!.text.length <= 12_000)
  assert.match(w.making.write('Open Song', 'b'.repeat(3000)), /no room for more/)
  assert.equal(w.making.read('The Moon Boat'), 'The Moon Boat\n\nMy secret boat.\n\nIt sails.')
  assert.equal(w.making.name('the moon boat', 'Moon'), 'The text is called "Moon" now.')
  assert.doesNotMatch(readFileSync(join(d, 'world.json'), 'utf8') + w.describe(), /secret|Moon/)
  const again = new World(d); again.stop()
  assert.equal(again.making.pages.all.length, 2)
  const dist = dir(); mkdirSync(join(dist, 'garden')); for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin']) writeFileSync(join(dist, f), 'x')
  const s = openWindow(w, () => ({ now: Date.now(), name: 'Test', state: w.state, cost: null }), () => undefined, dist).listen(0, '127.0.0.1')
  await new Promise(r => s.once('listening', r))
  t.after(() => { s.close(); s.closeAllConnections() })
  const page = () => fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/page`)
  assert.equal((await page()).status, 404)
  w.making.lay('Open Song')
  const got = await (await page()).json() as { title: string; text: string }
  assert.equal(got.title, 'Open Song'); assert.doesNotMatch(JSON.stringify(got), /secret/)
  assert.match(w.making.read(), /"Open Song" \(open on the table\)/)
  w.making.lay(); assert.equal((await page()).status, 404)
})

test('drawings: he hangs them, looks at old ones again, and the ones that hung before stay', t => {
  clock(t)
  const d = dir(), old = world(t, d), line = [{ colour: 'red' as const, width: 1, points: [1, 1, 2, 2] }]
  const four = ['a', 'b', 'c', 'd'].map((title, i): Drawing => ({ at: i + 1, title, strokes: line }))
  old.state.drawings = four; old.stop()
  writeFileSync(join(d, 'drawings.jsonl'), four.map(f => JSON.stringify(f) + '\n').join(''))
  const w = world(t, d)
  assert.match(w.making.hang(1, 'd'), /no wall here/)
  assert.match(w.making.look(), /the newest first: "d"; "c"; "b"; "a"/)
  assert.match(w.making.look('A'), /"a" lies on the ground in front of you/); assert.equal(w.state.board!.drawing.title, 'a')
  const h = house(w); stand(w, outOf(h, 0, 0.3))
  for (const [i, d] of ['c', 'b', 'a'].entries()) assert.match(w.making.hang(i + 1, d), /hangs on the wall/)
  assert.match(w.making.hang(4, 'c'), /"c" hangs on the wall/)
  assert.deepEqual(w.state.wall.map(o => o?.title ?? null), [null, 'b', 'a', 'c', null])
  assert.match(w.making.hang(2), /is empty/); assert.match(w.making.hang(9, 'a'), /5 places/)
  assert.match(w.describe(), /On the wall: "a" in place 3; "c" in place 4\./)
})

test('a try that fails now and then costs a leaf or a stick, but never a whole log', t => {
  const w = world(t)
  for (let i = 0; i < 40; i++) {
    w.state.activity = { kind: 'idle' }; w.state.carry = { log: { n: 1, old: 0, wet: 0 } }
    const said = w.making.tries.attempt({ action: 'cut', things: ['log'] }); assert.equal(w.state.carry.log?.n, 1, said); assert.doesNotMatch(said, /log broke/)
  }
})

test('getting better: slowly, less from the same work again and again, a little lost without use, and told once', t => {
  clock(t)
  let often: Practice | undefined, calm: Practice | undefined, days = 0
  for (let i = 0; i < 40; i++) often = practise(often, START)
  while (skillAt(calm, START + days * DAY) < 0.5) { for (let i = 0; i < 3; i++) calm = practise(calm, START + days * DAY + i * HOUR); days++ }
  assert(often!.level < 0.12, String(often!.level)); assert(days > 5 && days < 25, String(days))
  const later = skillAt(calm, START + (days + 25) * DAY)
  assert(later < calm!.level * 0.85 && later > calm!.level * 0.5)
  assert.equal(skillAt(calm, calm!.at + 3 * DAY), calm!.level)
  const w = world(t)
  w.state.skills = { building: { level: 0.245, at: START, day: 0, times: 0, told: 0 } }; stand(w, spot(12, 1, 2)); heap(w, { log: 2, pole: 2, vine: 1 })
  assert.match(w.making.tries.attempt({ action: 'tie', things: ['2 logs', '2 poles', '1 vine'], idea: 'a bench' }), /began the bench/); settle(t, w); w.making.tries.goOn(); settle(t, w)
  assert.match(w.describe(), /The joints of this bench are tight/); assert.doesNotMatch(w.describe(), /joints/)
})

test('he is told facts, never advice, no numbers of his skill, and only words that fit his life', t => {
  clock(t)
  const w = world(t), out: string[] = [JSON.stringify([MAKING_TOOLS, LATER_TOOLS])], call = (name: string, input: object) => { const r = make(w, name, input as Record<string, unknown>); assert(r !== undefined, name); out.push(r!); settle(t, w); out.push(w.describe()) }
  const h = house(w); stand(w, outOf(h, 0.3, -0.2))
  for (const step of [0.24, 0.49, 0.74]) {
    heap(w, { stick: 20, vine: 9, carrots: 9, herbs: 9, pot: 1, charcoal: 4, bark: 9 }); fire(w); w.state.pot = null; w.state.activity = { kind: 'idle' }
    for (const k of SKILLS) w.state.skills = { ...w.state.skills, [k]: { level: step, at: Date.now(), day: 0, times: 0, told: Math.round(step * 4) - 1 } }
    for (const [name, input] of [['try', { action: 'cook', things: ['2 carrots', '1 herbs'], idea: 'soup' }], ['try', { action: 'weave', things: ['9 vines'], idea: 'basket' }], ['write_text', { title: 'One', text: 'Two' }], ['read_text', {}], ['leave_text_open', { title: 'One' }], ['sing', { words: 'La la' }], ['look_at_drawing', {}], ['hang_drawing', { place: 1 }], ['gather', {}], ['go_on', {}], ['take_apart', { thing: 'table' }], ['give_name', { thing: 'One', name: 'One' }]] as const) call(name, input)
    thing(w, 'table', { x: outOf(h, 1.1, -1.2)[0], z: outOf(h, 1.1, -1.2)[1], turn: h.turn })
  }
  for (const s of out) assert.doesNotMatch(s, /\b(should|must|need to|level|skill|score|simulation|game|AI|model|user|prompt|system|server|token|page|website|virtual)\b/i)
  assert.throws(() => make(w, 'try', { action: 'cook', things: 'soup' }), TypeError); assert.throws(() => make(w, 'hang_drawing', { place: '1' }), TypeError)
  assert.equal(make(w, 'fly', {}), undefined)
  assert(w.describe().length < 3200, String(w.describe().length))
})
