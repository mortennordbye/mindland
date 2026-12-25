/** What he means with plain words: racks, lines, places and containers, work on a thing that stands there, a pine cone, and what lies within reach when he names it. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fire, heap, settle, shelter, SOURCES, spot, thing, TREES } from './home.ts'
import { fill, form } from '../src/shared/craft.ts'
import { World } from '../src/server/world.ts'
import type { Have } from '../src/shared/craft.ts'
import { setGrow } from '../src/shared/grow.ts'
import type { Goods } from '../src/shared/made.ts'
import { amountAt, sourcesNear } from '../src/shared/nature.ts'

const NOON = Date.UTC(2026, 11, 23, 9, 20) // it is light then, and dry
function world(t: TestContext, drive = false): World {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON })
  if (drive) setGrow(['drive'])
  const dir = mkdtempSync(join(tmpdir(), 'ai-understood-')), w = new World(dir)
  t.after(() => { w.stop(); if (drive) setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const [x, z] = spot(12, 1, 2.2); fresh(w, x, z)
  return w
}
/** Nothing is round him, and he is well. */
const fresh = (w: World, x = w.state.x, z = w.state.z) => Object.assign(w.state, { x, z, heading: 0, built: [], heaps: [], fires: [], items: [], carry: {}, taken: {}, holding: null, activity: { kind: 'idle' }, body: { ...w.state.body, food: 80, water: 80, warm: 90, health: 100 } })
const names = (g: Goods) => Object.fromEntries(Object.entries(g).map(([k, b]) => [k, b.n]))
const say = (w: World, action: string, things: string[], idea = '', on = '') => w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) })
/** At a place where this grows or lies. */
const to = (w: World, what: string) => { const o = SOURCES.find(o => o.what === what)!; fresh(w, o.at[0] + 0.5, o.at[1]); return o }

type Case = [action: string, has: Have, idea: string, begins: string | RegExp]
const FORMS: Case[] = [
  // A rack for food hangs in the wind, one for tools and pots is a shelf.
  ['tie', { stick: 6, vine: 2 }, 'a rack of sticks for drying fish', 'drying rack'], ['weave', { stick: 6, grass: 4 }, 'a rack for herbs', 'drying rack'], ['lean', { stick: 4, pole: 1, vine: 2 }, 'a leaning rack of sticks on a pole, to hang fish on', 'drying rack'],
  ['build', { stick: 6, vine: 2 }, 'a stand to dry fish on', 'drying rack'], ['lay', { stick: 6, vine: 2 }, 'a grid of sticks to dry herbs on', 'drying rack'], ['tie', { stick: 6, vine: 2 }, 'somewhere to dry my herbs, up from the ground', 'drying rack'],
  ['build', { pole: 3, vine: 2 }, 'a rack of crossed poles to dry food on', 'drying rack'], ['tie', { pole: 3, vine: 2 }, 'a third pole over two others, to hang things to dry', 'drying rack'], ['tie', { board: 3, pole: 2, vine: 2 }, 'a rack for my tools', 'shelf'], ['tie', { board: 3, pole: 2, vine: 2 }, 'a rack to put pots and stones on', 'shelf'], ['tie', { board: 3, pole: 2, vine: 2 }, 'a shelf to keep dried fish on', 'shelf'],
  // He only says what it is for.
  ['build', { stick: 10, pole: 1 }, 'a hut', 'frame'], ['build', { stick: 10, pole: 1 }, 'a place to hide from the rain', 'frame'], ['build', { stick: 10, pole: 1 }, 'a windbreak', 'frame'], ['build', { board: 3, pole: 2, vine: 2 }, 'something to sit on', 'chair'],
  ['spread', { stone: 6 }, 'a fire place', 'figure'], ['lay', { stone: 6 }, 'a circle of stones to keep the fire in', 'figure'], ['spread', { board: 8 }, 'a dry floor', 'floor'], ['spread', { leaves: 8 }, 'a nest to sleep in', 'bed of leaves'],
  // These are small, and go into his paws.
  ['weave', { vine: 8 }, 'a container for food', /You have 1 basket/], ['make', { vine: 8 }, 'something to carry nuts in', /You have 1 basket/], ['tie', { grass: 4 }, 'a drying line', /You have 1 rope/], ['twist', { vine: 3 }, 'a long rope for climbing', /You have 1 rope/], ['tie', { grass: 5 }, 'long grass twisted into a thread for binding', /balls of thread/],
  ['tie', { 'sharp stone': 1, stick: 1, grass: 5 }, 'a sharp stone bound to a stick, making an axe', /You have 1 stone axe/],
]
test('plain words for a thing begin that thing', t => {
  const w = world(t)
  for (const [action, has, idea, want] of FORMS) {
    fresh(w); heap(w, has)
    const says = say(w, action, Object.entries(has).map(([k, n]) => `${n} ${k}`), idea), begun = w.state.built.at(-1)?.what
    if (typeof want === 'string') assert.equal(begun, want, `${idea}: ${says}`); else assert.match(says, want, idea)
  }
})

test('stones for a path are no floor of a house, and wood over the stream is a bridge', t => {
  const w = world(t)
  heap(w, { 'flat stone': 4, log: 2 })
  say(w, 'spread', ['4 flat stones'], 'a path from the shelter to the stream'); assert.equal(w.state.built.length, 0)
  say(w, 'lay', ['2 logs'], 'a way over the stream'); assert(!w.state.built.some(b => b.what === 'floor'))
})

test('long grass is too weak for a line, and he hears that it is too little for a rope', t => {
  const w = world(t), h = shelter(w); Object.assign(w.state, { x: h.x, z: h.z }); heap(w, { grass: 2 })
  const says = say(w, 'tie', ['2 bunches of long grass'], 'a line under the roof to hang herbs and fish to dry', 'the sticks under the roof')
  assert.match(says, /long grass is at an end/); assert.doesNotMatch(says, /tears/)
})

test('work on a rack that is begun goes on with it, and a whole one stays the only one', t => {
  const w = world(t), at = { x: w.state.x + 0.9, z: w.state.z, turn: 0 }, bind = 'bind the sticks across the drying rack with vines so the rack holds fish to dry'
  const b = thing(w, 'drying rack', at, { mix: { legs: { of: 'stick', n: 3, has: 1.5, need: 3, fit: 0.6, parts: { stick: 3 } } } }, 0.3)
  heap(w, { stick: 3, vine: 4 })
  assert.match(say(w, 'tie', ['3 sticks', '2 vines'], bind), /^You went on with the drying rack/); assert.equal(w.state.built.length, 1); settle(t, w)
  w.state.built = w.state.built.map(o => (o.id === b.id ? { ...o, left: 0 } : o)); w.state.heaps = []; heap(w, { stick: 6, vine: 4 })
  for (const idea of [bind, 'a finished drying rack with a woven side, so fish dry in the wind']) assert.match(say(w, 'tie', ['3 sticks', '2 vines'], idea, 'drying rack'), /^The drying rack is whole\./)
  assert.equal(w.state.built.length, 1); settle(t, w)
  say(w, 'tie', ['6 sticks', '2 vines'], 'a second drying rack'); assert.equal(w.state.built.length, 2)
})

test('what he binds, lashes, leans or lays across the rack is work on the rack, and what he hangs there hangs', t => {
  const w = world(t), rack = (far: number) => { fresh(w); heap(w, { stick: 8, grass: 8, rope: 1, log: 1, pole: 1 }); thing(w, 'drying rack', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }, { mix: { legs: { of: 'stick', n: 3, has: 1.5, need: 3, fit: 0.6, parts: { stick: 3 } }, lace: { of: 'grass', n: 1, has: 1, need: 2, fit: 0.6, parts: { grass: 1 } } } }, far) }
  const WORK: [string, string[], string][] = [
    ['tie', ['1 rope', '4 sticks'], 'sticks lashed across the drying rack, so they hold'], ['tie', ['1 log'], 'a long pole lashed across the top of the drying rack'], ['lean', ['4 sticks', '1 rope'], 'lean the sticks against the crossbars of the rack, bound with rope'], ['lean', ['1 pole'], 'a pole across the top of the rack'],
    ['spread', ['4 sticks', '1 rope'], 'sticks flat across the crossbars of the drying rack, side by side'], ['weave', ['4 sticks', '3 bunches of long grass'], 'weave the sticks into the crossbars of the drying rack so they hold'], ['tie', ['4 sticks', '3 bunches of long grass'], 'bind the drying rack so its sticks hold together'],
  ]
  for (const [action, things, idea] of WORK) for (const [far, want] of [[0.3, /^You went on with the drying rack/], [1, /^The drying rack is whole\./]] as const) { rack(far); assert.match(say(w, action, things, idea, 'drying rack'), want, idea); assert.equal(w.state.built.length, 1) }
  rack(1); assert.match(say(w, 'hang', ['3 bunches of long grass'], 'dry the grass', 'drying rack'), /^3 bunches of long grass hang on the drying rack/)
  rack(1); assert.match(say(w, 'stack', ['4 sticks'], '', 'drying rack'), /do not hang there/)
  // Sticks that he bound to one thing of his own first are the same work.
  rack(1); say(w, 'tie', ['1 rope', '4 sticks'], 'a crooked comb'); settle(t, w); assert(w.state.built.some(b => b.name === 'crooked comb'))
  assert.match(say(w, 'lean', ['crooked comb'], 'a top bar on the drying rack, high and firm', 'drying rack'), /^The drying rack is whole\./)
})

test('he digs for a root, and makes a digging stick when that is what he wants', t => {
  const w = world(t)
  for (const idea of ['dig up a root along the bank', 'dig for worms', 'find roots to eat']) { fresh(w); heap(w, { stick: 1 }); assert.match(say(w, 'dig', ['1 stick'], idea), /^You open the ground a little and feel in it\./, idea); assert.equal(w.state.built.length, 0) }
  const point = 'a digging stick with a pointed end to open the soft ground'
  fresh(w); heap(w, { stick: 1 }); assert.match(say(w, 'dig', ['1 stick'], point, 'soft ground'), /^The end stays blunt\..*There is no sharp stone or axe in it\./)
  fresh(w); heap(w, { stick: 1, 'sharp stone': 1 }); assert.match(say(w, 'dig', ['1 stick'], point, 'soft ground'), /You have 1 digging stick\./)
})

test('he hears where his thing is when it is not beside him', t => {
  const w = world(t), { x, z } = w.state; thing(w, 'drying rack', { x: x + 8, z, turn: 0 }, {}, 0.4)
  assert.match(w.making.tries.goOn('drying rack'), /^There is no "drying rack" beside you\. The drying rack is not far, .+\.$/); assert.match(w.making.tries.goOn('boat'), /^There is no "boat" beside you\.$/)
})

const cone = (w: World, id: string) => { fresh(w); w.state.items = [{ id, name: 'pine cone', x: w.state.x + 0.2, z: w.state.z }] }
test('a closed pine cone gives its seeds one time: under a stone, in dry air or near a fire', t => {
  const w = world(t), seeds = () => names(w.state.carry).nuts ?? 0
  cone(w, 'cone012'); assert.match(w.lookAt('pine cone'), /closed and hard/)
  heap(w, { stone: 1 }); assert.match(say(w, 'hit', ['1 stone'], 'crack it open to get at the seeds', 'pine cone'), /breaks into pieces.*You have 1 handful of nuts/); assert.equal(w.state.items.length, 0); settle(t, w); assert.equal(seeds(), 1)
  cone(w, 'cone012'); assert.match(say(w, 'press', ['1 pine cone'], 'seeds'), /do not open between your paws/); settle(t, w)
  assert.match(say(w, 'dry', ['1 pine cone'], 'its scales open'), /in the air\. Its scales open/); settle(t, w); assert.equal(seeds(), 1)
  assert.match(say(w, 'dry', ['1 pine cone'], 'its scales open'), /They fell out when it opened\./); settle(t, w); assert.equal(seeds(), 1)
  cone(w, 'cone07'); fire(w); assert.match(say(w, 'cook', ['1 pine cone'], 'open the scales', 'the fire'), /near the fire\. Its scales open/)
})
test('only when he wants to open the cone it opens, and of two he takes the closed one', t => {
  const w = world(t), there = () => w.state.items.map(i => i.id)
  const OTHER: [string, Have, string[], string, string][] = [
    ['dig', { 'flat stone': 1 }, ['1 flat stone', 'pine cone'], '', 'bury the pine cone so a tree grows'], ['press', { clay: 3 }, ['3 lumps of clay', 'pine cone'], '', 'a print of the cone in clay'], ['cut', { vine: 1, 'sharp stone': 1 }, ['1 vine', '1 sharp stone'], 'pine cone', 'a string for the cone'], ['hang', {}, ['pine cone'], '', 'a decoration'], ['burn', {}, ['pine cone'], '', 'a warm fire'],
  ]
  for (const [action, has, things, on, idea] of OTHER) { cone(w, 'cone012'); heap(w, has); const says = say(w, action, things, idea, on); assert.deepEqual(there(), ['cone012'], `${idea}: ${says}`); assert.equal(names(w.state.carry).nuts, undefined) }
  cone(w, 'cone3'); assert.match(w.lookAt('pine cone'), /open and dry/) // one from before
  w.state.items = [...w.state.items, { id: 'cone04', name: 'pine cone', x: w.state.x + 0.3, z: w.state.z }]; heap(w, { stone: 1 })
  assert.match(say(w, 'hit', ['1 stone'], 'crack it open', 'pine cone'), /breaks into pieces/); assert.deepEqual(there(), ['cone3'])
})
test('a stone breaks the cone whatever he wants to do with the seeds, and dry air opens it', t => {
  const w = world(t), stays = () => w.state.items.filter(i => i.id === 'cone012').length
  for (const idea of ['crack it open to get seeds to plant', 'get the seeds so a new tree grows', 'open the cone from the pine tree', 'get the food inside', 'see what is inside', '']) { cone(w, 'cone012'); heap(w, { stone: 1 }); assert.match(say(w, 'hit', ['1 stone'], idea, 'pine cone'), /breaks into pieces/, idea) }
  for (const idea of ['its seeds fall out, to plant them', 'in the sun']) { cone(w, 'cone012'); assert.match(say(w, 'dry', ['1 pine cone'], idea), /Its scales open/, idea) }
  cone(w, 'cone012'); heap(w, { stone: 1 }); say(w, 'dig', ['1 stone', 'pine cone'], 'a hole to open the ground for the cone'); assert.equal(stays(), 1)
})

test('a worn thing: he hears that what he took does not mend it, and work on the little table or its other side begins no second one', t => {
  const w = world(t), rack = (o: object) => { fresh(w); heap(w, { stick: 6, vine: 4 }); return thing(w, 'drying rack', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }, { mix: fill(form('drying rack'), { stick: 6, vine: 3 }).mix, ...o }) }
  rack({ wear: 0.4 }); const says = say(w, 'tie', ['2 vines'], 'bind the rack so it stands firm', 'drying rack'); assert.match(says, /What you took does not mend it\. The sticks beside you were not used\./)
  for (const idea of ['bind the other side of the rack', 'make the little rack stronger']) { rack({}); say(w, 'tie', ['2 sticks', '2 vines'], idea, 'drying rack'); assert.equal(w.state.built.length, 1, idea) }
})

test('a pine gives one cone, and its seeds are food and nothing for the garden', t => {
  const w = world(t), pine = TREES.find(o => o.model === 'pine')!; fresh(w, pine.x + pine.trunk + 1.5, pine.z)
  const pines = TREES.filter(o => o.model === 'pine' && Math.hypot(o.x - w.state.x, o.z - w.state.z) < 7.1).length
  let fell = 0
  for (let k = 0; k < 60; k++) { heap(w, { stone: 1 }); if (/A cone comes loose/.test(say(w, 'throw', ['1 stone'], 'a cone falls down', 'the pine tree'))) fell++; settle(t, w); w.state.items = []; w.state.heaps = []; w.state.activity = { kind: 'idle' } }
  assert(fell > 0 && fell <= pines, `${fell} of ${pines}`)
  fresh(w); heap(w, { nuts: 1 }); say(w, 'plant', ['1 nuts'], 'a tree'); assert(!w.state.rows.some(r => r))
})
test('the pine cone from his first day was open already', t => {
  const w = world(t); cone(w, 'cone'); heap(w, { stone: 1 })
  assert.match(say(w, 'hit', ['1 stone'], 'seeds', 'pine cone'), /No seeds are under them\. They fell out long ago\./); assert.deepEqual(names(w.state.carry), {})
})

test('with his drive he first takes what he names and what grows within reach, as gathering does', t => {
  const w = world(t, true), o = to(w, 'grass'); heap(w, { stick: 6 })
  const only = () => { const a = w.state.activity; return 'until' in a ? a.until - a.start : 0 }
  assert.match(w.making.tries.gather('long grass', 3), /3 bunches of long grass/); const time = only(), gone = w.state.taken[o.id]
  to(w, 'grass'); heap(w, { stick: 6, grass: 3 }); say(w, 'tie', ['5 sticks', '3 bunches of long grass'], 'a drying rack'); const without = only()
  to(w, 'grass'); heap(w, { stick: 6 })
  assert.match(say(w, 'tie', ['5 sticks', '3 bunches of long grass'], 'a drying rack'), /^You began the drying rack.* For it you took 3 bunches of long grass that were within reach\.$/)
  assert(Math.abs(only() - without - time) < 5, `${only()}, ${without}, ${time}`); assert.deepEqual(w.state.taken[o.id], gone)
})
test('what he took is told like gathering, also when nothing came of the work', t => {
  const w = world(t, true); to(w, 'grass'); heap(w, { stick: 6 })
  const told = () => w.state.events.map(e => e.text).filter(o => o.startsWith('Gathered'))
  say(w, 'tie', ['5 sticks', '3 bunches of long grass'], 'a drying rack'); settle(t, w); assert.deepEqual(told(), ['Gathered 3 bunches of long grass'])
  to(w, 'stone'); w.state.events = []; assert.match(say(w, 'throw', ['1 stone'], 'see how far it goes'), /For it you took 1 stone that was within reach\.$/); settle(t, w); assert.deepEqual(told(), ['Gathered 1 stone'])
})
test('he takes nothing when another thing is not there, when his paws are full, or without his drive', t => {
  const w = world(t, true)
  to(w, 'grass'); assert.match(say(w, 'tie', ['5 sticks', '3 bunches of long grass'], 'a drying rack'), /^You have no sticks/); assert.deepEqual(names(w.state.carry), {}); assert.deepEqual(w.state.taken, {})
  to(w, 'stone'); w.state.carry = { grass: { n: 200, old: 0, wet: 0 } }
  assert.match(say(w, 'throw', ['1 stone'], 'see how far it goes'), /^Your paws are full\. 1 stone is too much on top of it\.$/); assert.deepEqual(w.state.taken, {})
  // What stands built is no heap of stuff.
  fresh(w, ...spot(12, 1, 2.2)); thing(w, 'fence', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }); assert.match(say(w, 'throw', ['1 stick'], 'see how far it goes'), /^You have no/)
})
test('nothing comes from nowhere: the same stuff named two times, an unknown word, clay in a hole, a hat', t => {
  const w = world(t, true), near = (what: string) => sourcesNear([w.state.x, w.state.z], 1.5).filter(o => o.what === what).reduce((n, o) => n + amountAt(o, w.state.taken, w.now(), w.state), 0)
  for (const things of [['3 bunches of long grass', '3 bunches of long grass'], ['3 bunches of long grass', '20 bunches of long grass', 'hay']]) {
    to(w, 'grass'); const before = near('grass'); say(w, 'spread', things, 'a bed', 'ground')
    const mix = w.state.built.flatMap(b => Object.values(b.mix)).reduce((n, m) => n + (m.parts?.grass ?? m.n), 0); assert.equal(before, near('grass') + (names(w.state.carry).grass ?? 0) + mix, things.join())
  }
  to(w, 'stick'); const sticks = near('stick'); say(w, 'throw', ['5 sticks', '3 branches'], 'see how far they go'); settle(t, w)
  assert((names(w.state.carry).stick ?? 0) + near('stick') <= sticks)
  to(w, 'grass'); say(w, 'tie', ['3 bunches of long grass', '1 kettle'], 'a rope'); assert.deepEqual([w.state.taken, names(w.state.carry)], [{}, {}])
  to(w, 'grass'); assert.match(say(w, 'make', ['3 bunches of long grass'], 'a hat'), /For it you took 3 bunches of long grass/)
  to(w, 'clay'); heap(w, { 'digging stick': 1 }); assert.doesNotMatch(say(w, 'dig', ['digging stick', '1 lump of clay'], 'a hole in the clay for water'), /lumps? of clay now/); assert.deepEqual(w.state.taken, {})
  to(w, 'clay'); heap(w, { 'digging stick': 1 }); say(w, 'dig', ['digging stick', '2 lumps of clay'], 'clay for a pot'); settle(t, w); assert.equal(names(w.state.carry).clay, 2)
})
test('what he puts on a worn table does not use up his boards, and work on it takes only what he named', t => {
  const w = world(t), worn = () => { fresh(w); heap(w, { nuts: 3, board: 2, vine: 2 }); return thing(w, 'table', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }, { wear: 0.4 }) }
  worn(); say(w, 'stack', ['3 nuts'], 'nuts on the table', 'table'); assert.equal(w.state.built[0]!.wear, 0.4); assert.equal(w.making.tries.have().board, 2)
  worn(); assert.match(say(w, 'tie', ['1 board', '1 vine'], 'mend the table with a board', 'table'), /better than before|whole again/); assert.equal(w.making.tries.have().board, 1)
  worn(); assert.doesNotMatch(say(w, 'stack', ['3 nuts'], 'nuts in the box', 'table'), /is whole\. More/)
})
test('a spear with only an axe: he hears what is not there', t => {
  const w = world(t); heap(w, { 'stone axe': 1, pole: 1, vine: 1 }); assert.match(say(w, 'tie', ['1 stone axe', '1 pole', '1 vine'], 'a spear'), /There is no sharp stone in it/)
})
test('without his drive the words stay as they were', t => {
  const w = world(t); to(w, 'grass'); heap(w, { stick: 6 })
  assert.match(say(w, 'tie', ['5 sticks', '3 bunches of long grass'], 'a drying rack'), /^You have no long grass/); assert.deepEqual(w.state.taken, {})
})
