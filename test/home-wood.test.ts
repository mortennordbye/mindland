/** He looked in vain for loose sticks while dead ones stuck out of each tree, and he did not know if his wood was enough for a night. Only with "home". */
import { fire, heap, LAND, settle, shelter, TREES } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { live } from '../tools/grow-lives.ts'
import { POLICIES } from '../tools/minds.ts'
import { Acts } from '../src/server/acts.ts'
import { deadWords } from '../src/server/firewood.ts'
import { Memory } from '../src/server/memory.ts'
import { MOST_LINES, presentOf, woodFor } from '../src/server/present.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { BANNED, growsIn, setGrow } from '../src/shared/grow.ts'
import { canReach, treesNear } from '../src/shared/land.ts'
import { knownSource } from '../src/shared/seen.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { rainAt } from '../src/shared/seasons.ts'

const BORN = Date.UTC(2027, 5, 1), ON = 'drive,matter,laws,ground,needs,pace,hangs,learns,lore,swift,trails,sprout,sense'
const dry = (hour: number, hours: number) => { let t = BORN + 5 * DAY + until(hour, BORN); while (Array.from({ length: hours * 4 }, (_, i) => rainAt(t + (i * HOUR) / 4, { born: BORN })).some(r => r > 0.02)) t += DAY; return t }
const NOON = dry(12, 9), DUSK = dry(18, 6), MORNING = dry(8, 4)
/** A pine that stands alone enough: no loose sticks are within his reach there. */
const PINE = (() => { const can = canReach(LAND.at); return TREES.find(t => t.model === 'pine' && can([t.x + t.trunk + 0.6, t.z]) && !sourcesNear([t.x, t.z], 4).some(o => ['stick', 'pole', 'bark', 'log'].includes(o.what)))! })()
function world(t: TestContext, now = NOON, home = true) {
  setGrow(growsIn(ON + (home ? ',home' : ''))); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now })
  const dir = mkdtempSync(join(tmpdir(), 'ai-wood-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }); t.mock.timers.reset() })
  w.mortal = false
  Object.assign(w.state, { born: BORN, items: [], news: [], sky: [], carry: {}, relieved: now, washed: now, woke: now - 6 * HOUR, waits: null, activity: { kind: 'idle' }, x: PINE.x + PINE.trunk + 0.6, z: PINE.z })
  w.state.body = { ...w.state.body, at: now, food: 90, water: 90, warm: 90, health: 95, wet: 0, fear: 0, sick: 0, hurt: 0 }
  w.state.seen = { ...w.state.seen, things: {} }
  return { w, dir }
}
const sticks = (w: World) => w.state.carry.stick?.n ?? 0
/** All trees round him have given their dead branches. */
const bare = (w: World) => { w.state.trees = Object.fromEntries(treesNear(w.state.x, w.state.z, 40).map(t => [`${t.x.toFixed(1)},${t.z.toFixed(1)} dead`, { at: w.now(), left: 0 }])) }
const seen = (w: World) => w.describe(true).split('\n').filter(l => /dead branches/.test(l))
const fair = (l: string) => { assert.doesNotMatch(l, /\d|undefined|\b(should|could|must|try|better|need)\b/i); assert.doesNotMatch(l, BANNED); assert(l.length < 260) }

test('his words for the dead branches', t => {
  t.after(() => setGrow([])); setGrow(growsIn(ON + ',home'))
  for (const o of ['dead branches', 'thin dead branches', 'sticks from the tree', 'dead wood from the pine', 'pine branches', 'low branches', 'the dead branch on the pine']) assert.equal(deadWords(o), 'dead', o)
  for (const o of ['branches', 'twigs', 'firewood', 'dry wood']) assert.equal(deadWords(o), 'wood', o)
  for (const o of ['sticks', 'leaves from the tree', 'bark of the pine', 'fallen branches on the ground', 'pine needles', 'nuts from the tree', 'stones', 'a pole', 'living branches']) assert.equal(deadWords(o), undefined, o)
  setGrow(growsIn(ON)); assert.equal(deadWords('dead branches'), undefined)
})

test('he breaks them off with the words that he would use', async t => {
  const { w, dir } = world(t), acts = new Acts({ world: w, memory: new Memory(dir) } as never, { here: () => ({ at: 0, place: '', feeling: '', mood: 0 }), told() {}, kept() {}, lived: () => 0, planned() {}, means() {}, marks() {}, trouble(_: string, e: unknown) { throw e } } as never)
  const all: [string, object][] = [
    ...['dead branches', 'sticks from the tree', 'branches', 'twigs', 'firewood', 'dead wood from the pine'].map((what): [string, object] => ['gather', { what }]), ...['branch', 'dead branch', 'stick from the pine'].map((thing): [string, object] => ['pick_up', { thing }]),
    ...['break', 'snap', 'pull', 'hit', 'cut', 'gather'].map((action): [string, object] => ['try', { action, things: ['dead branches'], on: 'pine' }]),
    ['try', { action: 'break', things: ['sticks'], on: 'pine' }], ['try', { action: 'break', things: ['pine'] }], ['try', { action: 'collect', things: ['sticks'], on: 'tree' }], ['try', { action: 'cut', things: ['tree'], idea: 'sticks' }],
  ]
  for (const [name, input] of all) {
    w.state.trees = {}; w.state.carry = {}
    const r = await acts.near(name, input as never, () => {}); settle(t, w)
    assert.equal(sticks(w), 3, `${name} ${JSON.stringify(input)}: ${r[0]}`)
  }
})

test('a tree gives as many as before, and then the answer is true', t => {
  const { w } = world(t)
  for (const n of [3, 6]) { w.making.tries.gather('dead branches'); settle(t, w); assert.equal(sticks(w), n) }
  bare(w); const no = w.making.tries.gather('dead branches')
  assert.match(no, /^There are no dead branches within reach that you can break off\./); assert.doesNotMatch(no, /Thin dead/); assert.equal(sticks(w), 6)
  assert.deepEqual(seen(w), []); assert.match(w.walkTo('dead branches'), /^You see no dead branches near you/)
})

test('at an empty place the answer leads to another one, and not to the empty one', t => {
  const { w } = world(t), s = w.state, can = canReach(LAND.at), all = sourcesNear(LAND.at, 60).filter(o => o.what === 'stick' && can(o.at)), [empty, other] = [all[0]!, all.find(o => Math.hypot(o.at[0] - all[0]!.at[0], o.at[1] - all[0]!.at[1]) > 6)!]
  ;[s.x, s.z] = empty.at; s.taken = Object.fromEntries(all.filter(o => o !== other).map(o => [o.id, { at: w.now(), left: 0 }])); s.seen.things = Object.fromEntries(all.map(o => [o.id, o === other ? 5 : 0]))
  assert.match(w.making.tries.gather('sticks'), /^There are no sticks here now\..* The nearest that you have seen are /); assert.deepEqual(w.making.tries.lies('sticks'), other.at)
})

test('"no sticks" says what hangs on the tree beside him', t => {
  const { w } = world(t), no = w.making.tries.gather('sticks')
  assert.match(no, /^There are no sticks within reach\. Thin dead branches stick out low on the pine beside you\./); fair(no); assert.equal(sticks(w), 0)
  assert.match(w.lookAt('dead branches'), /^Thin dead branches stick out low on the pine beside you\./)
})

test('without the switch nothing of it is there', t => {
  const { w } = world(t, NOON, false)
  assert.equal(w.making.tries.gather('sticks').includes('dead'), false); assert.match(w.making.tries.gather('dead branches'), /^There are no sticks within reach/)
  assert.deepEqual(seen(w), []); shelter(w); w.state.ways = [{ key: 'fire', by: 'rub', at: 0, of: [], times: 1 }]; assert.equal(woodFor(w), undefined)
})

test('he sees them by himself, and seldom', t => {
  const { w } = world(t)
  const [one] = seen(w); assert.match(one!, /^Thin dead branches stick out low on the pine beside you\.$/); assert.equal(seen(w).length, 1, 'it did not reach him yet')
  w.told(); assert.deepEqual(seen(w), [])
  t.mock.timers.tick(7 * HOUR); w.state.activity = { kind: 'idle' }; assert.deepEqual(seen(w), [])
})

test('he goes to a place with some sticks, and not to the single one that he left', t => {
  const { w } = world(t), s = w.state, all = sourcesNear([s.x, s.z], 60).filter(o => o.what === 'stick')
  s.heaps = [{ id: 'h1', x: s.x + 2, z: s.z, has: { stick: { n: 1, old: 0, wet: 0 } } }]
  s.seen.things = Object.fromEntries(all.map(o => [o.id, 4])); const far = knownSource(s, 'stick' as never)!
  assert.deepEqual(w.making.tries.lies('sticks'), far.at); assert.deepEqual(w.making.tries.lies('stick'), [s.x + 2, s.z])
  s.seen.things = {}; assert.deepEqual(w.making.tries.lies('sticks'), [s.x + 2, s.z], 'the one is all that he knows')
})

/** At home, with a fire that he made one time. */
function athome(t: TestContext, now: number, has: Have = {}, wet = 0, home = true) {
  const o = world(t, now, home), h = shelter(o.w); Object.assign(o.w.state, { x: h.x, z: h.z, ways: [{ key: 'fire', by: 'rub', at: 0, of: [], times: 1 }] })
  if (Object.keys(has).length) heap(o.w, has, wet)
  return o
}
const line = (w: World) => { const all = presentOf(w), l = all.filter(o => /for a fire|wood/.test(o)); assert(all.length <= MOST_LINES); assert(l.length <= 1, l.join('\n')); if (l[0]) fair(l[0]); return l[0] ?? '' }

for (const [has, says] of [
  [{}, /^There is no wood for a fire here at home\.$/], [{ stick: 2 }, /^Here at home you have two sticks for a fire\. A fire eats that in a short time\.$/],
  [{ stick: 4 }, /A fire eats that in less than an evening\.$/], [{ stick: 4, pole: 2 }, /It is enough for a fire in the evening, and not for a whole night\.$/], [{ log: 3 }, /It is enough for a fire through a whole night\.$/],
] as [Have, RegExp][]) test(`his wood towards the evening: ${JSON.stringify(has)}`, t => { const { w } = athome(t, DUSK, has); assert.match(line(w), says) })

test('wet wood is told as wet, and only where he sees it', t => {
  const { w } = athome(t, DUSK, { stick: 5 }, 0.9); assert.match(line(w), /, and all of it is wet\. /)
  heap(w, { pole: 1 }); assert.match(line(w), / A part of it is wet\. /)
  w.state.x += 40; assert.match(line(w), /^At home you left /); assert.doesNotMatch(line(w), /wet/)
})

test('the same words wait, and new ones come when it changed', t => {
  const { w } = athome(t, DUSK, { stick: 5 })
  assert(line(w)); w.describe(true); assert(line(w)); w.told(); assert.equal(line(w), ''); w.describe(true); assert.equal(line(w), '')
  w.state.heaps = []; assert.match(line(w), /^There is no wood/)
})

test('no word of it at noon, before his first fire, without a home, in illness or in pain, but in the cold', t => {
  const { w } = athome(t, DUSK, { stick: 5 }), s = w.state, body = s.body
  assert(line(w)); s.ways = []; assert.equal(line(w), ''); s.ways = [{ key: 'fire', by: 'rub', at: 0, of: [], times: 1 }]
  s.body = { ...body, sick: 60 }; assert.equal(line(w), ''); for (const [more, says] of [[{ food: 12 }, false], [{ warm: 8 }, true]] as const) { s.body = { ...body, at: w.now(), ...more }; w.describe(true); assert(w.grown.needs!.quiet); assert.equal(!!line(w), says) }; s.body = body; w.describe(true)
  s.built = []; assert.equal(line(w), '')
})
test('at noon only a low fire makes it matter', t => {
  const { w } = athome(t, NOON, { stick: 5 }); assert.equal(line(w), '')
  fire(w, 0.5); assert.match(presentOf(w).find(l => /Here at home/.test(l)) ?? '', /five sticks/)
  assert.equal(presentOf(w).filter(l => /sticks/.test(l)).length, 1, 'the line of the fire does not say it too')
})

for (const rain of [false, true]) test(`in the morning he hears why the fire went out: ${rain ? 'rain' : 'no more wood'}`, t => {
  const { w } = athome(t, MORNING), s = w.state, lay = MORNING - 9 * HOUR
  let out = MORNING - 4 * HOUR
  const wet = (at: number) => rainAt(at, { born: BORN }) > 0.3
  if (rain) { let to = MORNING; while (!wet(to - 4 * HOUR)) to += HOUR / 4; t.mock.timers.setTime(to); s.body.at = to; out = to - 4 * HOUR } else assert(!wet(out))
  s.events = [{ at: rain ? out - 5 * HOUR : lay, text: 'Fell asleep' }] as never; s.woke = w.now() - HOUR / 4; s.relieved = s.washed = w.now()
  s.fires = [{ id: 'f1', x: s.x + 3, z: s.z + 3, until: out, coal: 0 } as never]
  const l = presentOf(w).find(o => /went out/.test(o)) ?? ''
  assert.match(l, rain ? /^The fire went out while you slept\. Rain fell into it\./ : /^The fire went out while you slept\. It had eaten all its wood\. There is no wood for a fire here at home\.$/); fair(l)
  w.describe(true); assert(presentOf(w).some(o => /went out/.test(o))); w.told(); assert(!presentOf(w).some(o => /went out/.test(o)))
})

test('the dream gets one line of it at each hour', t => {
  const { w } = athome(t, NOON, { log: 3 }); assert.match(woodFor(w)!, /three logs for a fire\. It is enough for a fire through a whole night\.$/); assert.equal(line(w), '')
})

test('in a made-up life of some days each fact is there, and it is seldom', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-wood-life-')), n = { thoughts: 0, dead: 0, wood: 0, both: 0 }
  try {
    await live({ dir: join(dir, 'l'), policy: POLICIES.keeper(), days: 2, seed: 420, life: 1, grow: growsIn('drive,matter,laws,ground,shapes,walls,needs,pace,hangs,learns,lore,swift,trails,sprout,sense,wise,home'), watch: () => p => {
      if (p.output_config?.format) return
      const last = p.messages.at(-1)!.content, text = typeof last === 'string' ? last : last.map(b => (b.type === 'text' ? b.text : '')).join('\n'), wood = text.split('\n').filter(l => /(at home you (have|left) .* for a fire|no wood for a fire)/i.test(l))
      n.thoughts++; n.dead += +/^Thin dead branches/m.test(text); n.wood += +(wood.length > 0); n.both += +(wood.length > 1)
      for (const l of wood) fair(l)
    } })
  } finally { rmSync(dir, { recursive: true, force: true }) }
  assert(n.thoughts > 100); assert(n.dead > 0 && n.dead < n.thoughts / 25, JSON.stringify(n)); assert(n.wood > 0 && n.wood < n.thoughts / 8, JSON.stringify(n)); assert.equal(n.both, 0)
})
