/** Own things: what he puts together with an idea that this land has no form for. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { Inventions, inventionsIn } from '../src/server/inventions.ts'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Action, Have } from '../src/shared/craft.ts'
import { exposure, ROOM, walkable, type Built } from '../src/shared/made.ts'
import { does, holds, useOf, wished } from '../src/shared/own.ts'
import { live } from '../src/shared/state.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { waterNear } from '../src/shared/land.ts'
import { visible } from '../src/shared/visible.ts'
import { doing } from '../src/web/words.ts'
import { fire, heap, settle, SOURCES, spot, thing } from './home.ts'

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const AT = spot(12, 1, 2.2)
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY })
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-own-')))
  t.after(() => w.stop())
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, x: AT[0], z: AT[1] }); fresh(w)
  return w
}
function fresh(w: World, has: Have = {}) { const s = w.state; s.activity = { kind: 'idle' }; s.heaps = []; s.carry = {}; s.body = { ...s.body, food: 90, water: 90, warm: 90, health: 95, wet: 0 }; if (Object.keys(has).length) heap(w, has) }
/** He tries it with all of this, and it is over. */
function attempt(t: TestContext, w: World, action: string, has: Have, idea: string, more: Partial<Try> = {}) {
  fresh(w, has)
  const says = w.making.tries.attempt({ action, things: Object.entries(has).map(([k, n]) => `${n} ${k}`), idea, ...more } as Try)
  settle(t, w); fact(says)
  return says
}
const use = (t: TestContext, w: World, name: string, idea: string, action = 'use') => { w.state.activity = { kind: 'idle' }; const says = w.making.tries.attempt({ action, things: [name], idea } as Try); settle(t, w); fact(says); return says }
const owns = (w: World) => w.state.built.filter(b => b.what === 'own'), last = (w: World) => owns(w).at(-1)!
/** What reaches him has no number, no software word and no advice. */
const fact = (says: string) => assert.doesNotMatch(says.replace(/ (You have )?\d [a-z ]+\./g, ''), /\d|undefined|NaN|\bown thing\b|\b(you could|you should|try to|need to|must|unknown|object|item)\b/i, says)

test('an idea that no form fits becomes a thing with the name out of his words, small in his paws and large on the ground', t => {
  const w = world(t)
  assert.equal(attempt(t, w, 'tie', { stick: 2, leaves: 2, vine: 1 }, 'a kite to fly in the wind'), 'Sticks, leaves and a vine, tied together. It holds tight. You hold it in your paws. For you it is "kite" now.')
  assert.deepEqual([last(w).name, last(w).held, w.state.holding, w.state.heaps.length], ['kite', true, last(w).id, 0])
  assert.match(w.describe(), /"?kite"?/); const seen = w.making.tries.look('kite')!.text; fact(seen); assert.match(seen, /^Sticks, leaves and a vine, tied together\. It holds tight\./)
  assert.equal(w.making.heavy(), '', 'a small one does not fill his paws')
  assert.match(attempt(t, w, 'tie', { pole: 3, fern: 4, vine: 3 }, 'a flying machine'), /It stands in front of you\. For you it is "flying machine" now\.$/)
  assert(!last(w).held && Math.hypot(last(w).x - w.state.x, last(w).z - w.state.z) < 3)
  assert.match(attempt(t, w, 'weave', { vine: 5, fern: 2 }, 'a crown of ferns'), /woven into each other/); assert.equal(last(w).name, 'crown of ferns')
  assert.match(attempt(t, w, 'plant', { pole: 1, bark: 2, vine: 1 }, 'a flag'), /put together and set into the earth/)
  w.putDown(); assert.match(w.pickUp('flag'), /^The flag stands firm in the earth\. You cannot carry it\.$/)
})

test('a known form comes first, and so do his words for a home, a fire or a bed', t => {
  const w = world(t)
  for (const [act, has, idea, what] of [['tie', { 'sharp stone': 1, stick: 1, vine: 1 }, 'an axe', 'stone axe'], ['weave', { vine: 8 }, 'a bag', 'basket']] as const) { attempt(t, w, act, has, idea); assert(w.state.heaps.some(h => h.has[what]) || w.state.carry[what], what) }
  attempt(t, w, 'tie', { log: 2, pole: 2, vine: 1 }, 'a bench'); assert.equal(w.state.built.at(-1)!.what, 'bench'); assert.equal(owns(w).length, 0)
  for (const idea of ['a shelter', 'a roof over my bed', 'keep the rain out', 'a bigger fire', 'something to sleep on', 'a wall against the wind', 'a wooden table']) assert.equal(wished(idea), undefined, idea)
  assert.deepEqual([wished('a kite'), wished('I want to build a big wheel that turns'), wished('to see what happens')], [{ name: 'kite', sure: true }, { name: 'big wheel', sure: true }, { name: '', sure: false }])
})

test('there can be sixty things of his own idea, and with one more the most worn one falls to pieces', t => {
  const w = world(t); attempt(t, w, 'tie', { pole: 3, fern: 4, vine: 3 }, 'a flying machine'); const one = last(w)
  w.state.built = Array.from({ length: ROOM.own }, (_, i) => ({ ...one, id: `x${i}`, name: `machine ${i}`, x: one.x + 12 + (i % 8) * 3, z: one.z + Math.floor(i / 8) * 3, wear: i === 7 ? 0.8 : 0.1 }))
  attempt(t, w, 'tie', { pole: 3, fern: 4, vine: 3 }, 'a new wing'); assert.deepEqual([owns(w).length, last(w).name, owns(w).some(b => b.id === 'x7')], [ROOM.own, 'new wing', false])
})

test('what cannot hold does not hold, and he sees why', t => {
  const w = world(t), no = (act: Action, has: Have, why: RegExp) => { const says = attempt(t, w, act, has, 'a flying machine'); assert.match(says, why); assert.equal(owns(w).length, 0, says) }
  no('tie', { stick: 4, leaves: 2 }, /Nothing here goes round the rest and holds it/)
  no('tie', { log: 4, vine: 1 }, /the logs pull it open/)
  no('weave', { stick: 5 }, /breaks at each turn/)
  no('tie', { fruit: 2, vine: 1, stick: 1 }, /slide out of it again/)
  no('press', { stone: 3, stick: 2 }, /./)
  assert('grip' in holds('press', { clay: 3, stick: 2 }))
})

test('it does only what its parts can do, whatever its name is', t => {
  const w = world(t)
  attempt(t, w, 'tie', { stone: 2, stick: 1, vine: 2 }, 'a flying machine')
  assert.match(use(t, w, 'flying machine', 'fly up over the trees'), /^You throw it up\. It comes straight down and hits the ground/)
  assert.match(use(t, w, 'flying machine', 'shake it'), /The stones knock on each other, and it rings\./)
  attempt(t, w, 'tie', { leaves: 3, stick: 2, vine: 1 }, 'a kite')
  assert.match(use(t, w, 'kite', 'let it fly', 'throw'), /comes down slowly.*It does not stay up\./)
  const at = { water: true, wind: false, tree: false, sun: true, lifts: true }, b = (how: Action, parts: Have) => ({ ...last(w), id: 'x', how, mix: { body: { of: 'stick', n: 1, has: 1, need: 1, fit: 0.6, parts } } }) as Built
  assert.match(useOf(b('tie', { stick: 5, vine: 1 }), 'a boat on the water', at).says, /It floats/); assert.match(useOf(b('tie', { stone: 3, vine: 2 }), 'a boat on the water', at).says, /goes down at once/)
  assert.match(useOf(b('tie', { 'sharp stone': 1, stick: 1, vine: 1 }), 'cut', at).says, /The edge on it cuts/); assert.match(useOf(b('tie', { stick: 2, vine: 1 }), 'cut', at).says, /no edge/)
  assert.match(useOf(b('weave', { vine: 6 }), 'carry nuts', at).says, /Both stay in it/); assert.match(useOf(b('tie', { stick: 3, vine: 1 }), 'carry nuts', at).says, /falls through/)
  assert.match(useOf(b('tie', { stick: 3, vine: 1 }), 'talk to my friend', at).says, /no sound comes from it/)
  for (const idea of ['', 'dig', 'wear it on my head', 'sit on it', 'roll it', 'blow', 'reach the fruit', 'shade']) fact(useOf(b('tie', { stick: 3, vine: 1 }), idea, at).says)
})

test('it floats on real water, and without water he hears that there is none', t => {
  const w = world(t)
  attempt(t, w, 'tie', { stick: 5, vine: 2 }, 'a raft'); assert.match(use(t, w, 'raft', 'float'), /no water within reach/)
  const [x, z] = SOURCES.find(o => o.what === 'fish' && waterNear(...o.at, 1.4))!.at; Object.assign(w.state, { x, z })
  assert.match(use(t, w, 'raft', 'float'), /It floats/)
})

test('an edge on it does the work of a sharp stone, a woven one holds things, a wide one above him keeps off rain, and a soft one is a seat', t => {
  const w = world(t)
  attempt(t, w, 'tie', { 'sharp stone': 1, stick: 2, bark: 1, vine: 1 }, 'a claw'); fresh(w, { stick: 1 })
  assert(does(last(w)).edge); w.state.heaps = []; heap(w, { stick: 1 })
  const says = w.making.tries.attempt({ action: 'cut', things: ['claw', '1 stick'], idea: 'a point' }); settle(t, w)
  assert(w.state.heaps.some(h => h.has['digging stick']) || w.state.carry['digging stick'], says); assert(last(w).wear > 0)
  const room = w.making.tries.room; w.state.built = []; w.state.holding = null
  assert(does({ ...last({ state: { built: [thing(w, 'own', { x: 0, z: 0, turn: 0 })] } } as never), how: 'weave', mix: { body: { of: 'vine', n: 6, has: 6, need: 6, fit: 0.6, parts: { vine: 6 } } } }).room); w.state.built = []
  attempt(t, w, 'weave', { vine: 5, fern: 1 }, 'a hat'); assert(last(w).held); assert(w.making.tries.room > room)
  w.state.built = []; w.state.holding = null
  attempt(t, w, 'lean', { pole: 4, bark: 6, vine: 2 }, 'an umbrella'); const b = last(w); assert.equal(b?.name, 'umbrella')
  assert(exposure(w.state.built, b.x, b.z).rain < 0.8 && exposure(w.state.built, b.x + 3, b.z).rain === 1); assert(!walkable(w.state.built).blocked(b.x, b.z), 'he can go in under it')
  w.state.built = []; attempt(t, w, 'tie', { grass: 5, vine: 1 }, 'a ball'); assert(does(last(w)).soft)
})

test('he can add to it, name it, carry it, put it down and take it apart, and most of it comes back', t => {
  const w = world(t)
  attempt(t, w, 'tie', { stick: 2, vine: 1 }, 'a puppet'); const id = last(w).id
  heap(w, { fern: 2, vine: 1 }); w.state.activity = { kind: 'idle' }
  const says = w.making.tries.attempt({ action: 'tie', things: ['puppet', '2 fern', '1 vine'], idea: 'hair' }); settle(t, w); fact(says)
  assert.match(says, /^You put (the ferns and the vine|the vine and the ferns) on the puppet\./); assert.deepEqual([last(w).id, last(w).mix.body!.parts], [id, { stick: 2, vine: 2, fern: 2 }])
  assert.match(w.putDown(), /puppet/); assert(!last(w).held); assert.match(w.pickUp('puppet'), /^You hold the puppet/)
  w.making.name('puppet', 'Bobo'); assert.equal(last(w).name, 'Bobo'); assert.equal(w.making.tries.own.list.all.find(o => o.name === 'puppet')!.called, 'Bobo')
  assert.match(w.making.tries.takeApart('Bobo'), /You took/); settle(t, w)
  const back = w.state.heaps.reduce<Have>((h, o) => { for (const [k, b] of Object.entries(o.has)) h[k] = (h[k] ?? 0) + b.n; return h }, {})
  assert.deepEqual([back, owns(w).length, w.state.holding], [{ stick: 2, vine: 2, fern: 2 }, 0, null])
})

test('he can cut into it, mend it, and work beside it without touching it', t => {
  const w = world(t); attempt(t, w, 'stack', { stone: 4, stick: 3, clay: 1 }, 'an owl'); const at = (o: Partial<Try>) => { w.state.activity = { kind: 'idle' }; const says = w.making.tries.attempt(o as Try); settle(t, w); fact(says); return says }
  heap(w, { 'sharp stone': 1, fern: 6, stone: 6, stick: 4, clay: 2 }); assert.match(at({ action: 'cut', things: ['sharp stone'], on: 'owl' }), /^The edge goes into the owl/); const worn = last(w).wear; assert(worn >= 0.2)
  assert.doesNotMatch(at({ action: 'spread', things: ['6 fern'], on: 'ground beside the owl', idea: 'a bed' }), /on the owl/); assert.deepEqual(last(w).mix.body!.parts, { stone: 4, stick: 3, clay: 1 })
  w.state.activity = { kind: 'idle' }; const says = w.making.tries.goOn('owl', 2); settle(t, w); assert(last(w).wear < worn, says); assert.equal(last(w).what, 'own')
})

test('it burns when it is of wood and leaves, and the stones stay', t => {
  const w = world(t); attempt(t, w, 'tie', { stick: 4, stone: 1, vine: 2 }, 'a puppet'); w.state.activity = { kind: 'idle' }; fire(w, 2); const f = w.state.fires[0]!; Object.assign(f, { x: w.state.x + 1, z: w.state.z }); const until = f.until
  const says = w.making.tries.attempt({ action: 'burn', things: ['puppet'], idea: '' }); settle(t, w); fact(says)
  assert.equal(owns(w).length, 0, says); assert(w.state.fires[0]!.until > until); assert(w.state.heaps.some(h => h.has.stone?.n === 1))
})

test('use and weather end it, it gives some material back, and the land never fills with them', t => {
  const w = world(t); attempt(t, w, 'tie', { stick: 3, vine: 1 }, 'a kite'); let says = ''
  for (let i = 0; i < 30 && owns(w).length; i++) says = use(t, w, 'kite', 'throw it up')
  assert.match(says, /Then it comes to pieces, and the parts lie on the ground\.$/); assert.equal(owns(w).length, 0); assert(w.state.heaps.some(h => h.has.stick)); assert.equal(w.state.holding, null)
  // the weather alone, for the hardest one
  attempt(t, w, 'press', { stone: 5, clay: 4 }, 'an oven'); const b = last(w) ?? thing(w, 'own', { x: AT[0] + 1, z: AT[1], turn: 0 }, { how: 'press', mix: { body: { of: 'stone', n: 9, has: 9, need: 9, fit: 0.9, parts: { stone: 5, clay: 4 } } } })
  let s: typeof w.state = { ...w.state, activity: { kind: 'idle' }, body: { ...w.state.body } }, days = 0
  for (; days < 700 && s.built.find(o => o.id === b.id)!.wear < 0.9; days++) s = { ...live(s, DRY + (days + 1) * DAY), body: { ...w.state.body, at: DRY + (days + 1) * DAY } }
  assert(days > 5 && days < 700, `${days}`)
  w.state.built = w.state.built.map(o => (o.what === 'own' ? { ...o, held: undefined, wear: 0.95 } : o)); w.making.tries.traps(); assert.equal(owns(w).length, 0); assert(w.state.news.some(n => / fell to pieces\. What is left of it lies on the ground\.$/.test(n)))
  for (let i = 0; i < 40; i++) { w.state.built = [...w.state.built, { ...b, id: `x${i}`, held: undefined, wear: 0, at: DRY + i, x: AT[0] + 30 + i, z: AT[1] + 30, name: `old ${i}` } as Built]; if (w.state.holding) w.putDown(); attempt(t, w, 'tie', { stick: 2, vine: 1 }, 'a toy') }
  assert(owns(w).length > 50 && owns(w).length <= ROOM.own + 1, `${owns(w).length}`)
})

test('the ideas are counted, the most wanted first, also those that failed, and the file stays small', t => {
  const w = world(t), all = () => w.making.tries.own.list.all
  attempt(t, w, 'tie', { stick: 2, vine: 1 }, 'a kite'); use(t, w, 'kite', 'throw it up'); attempt(t, w, 'tie', { stick: 3 }, 'a wagon'); attempt(t, w, 'tie', { stick: 3 }, 'a wagon'); attempt(t, w, 'tie', { stick: 3 }, 'a Wagon for wood'); attempt(t, w, 'tie', { log: 2, pole: 2, vine: 1 }, 'a bench')
  assert.deepEqual(all().map(o => [o.name, o.tries, o.made, o.used]), [['wagon', 3, 0, 0], ['kite', 1, 1, 1]])
  assert.match(all()[0]!.says, /Nothing here goes round/); assert.equal(all()[0]!.idea, 'a Wagon for wood')
  const dir = mkdtempSync(join(tmpdir(), 'ai-inv-')), l = new Inventions(dir)
  for (let i = 0; i < 400; i++) { l.tried(`idea ${i}`, 'x'.repeat(900), 'tie', { stick: 2 }, 'y'.repeat(900), false, DRY + i); l.tried('kite', 'a kite', 'tie', { stick: 2 }, 'It holds.', true, DRY + i) }
  assert.equal(inventionsIn(dir)[0]!.name, 'kite'); assert.equal(inventionsIn(dir)[0]!.tries, 400); assert(inventionsIn(dir).length <= 120); assert(readFileSync(join(dir, 'inventions.json')).length < 120_000)
  assert.equal(new Inventions(dir).all.length, inventionsIn(dir).length)
})

test('a visitor sees that he made it and tried it out, and never his idea', t => {
  const w = world(t); fresh(w, { stick: 2, vine: 1 }); w.making.tries.attempt({ action: 'tie', things: ['2 stick', '1 vine'], idea: 'a kite because I miss Anna' }); settle(t, w); w.state.activity = { kind: 'idle' }
  w.making.tries.attempt({ action: 'use', things: ['kite'], idea: 'throw it' } as Try); assert.equal(doing(w.state), 'Trying out the kite'); settle(t, w)
  const seen = w.state.events.map(e => visible(e.text)).filter(Boolean).join('\n'); assert.match(seen, /Made a thing: kite/); assert.match(seen, /Tried out the kite/); assert(!JSON.stringify(w.state.built).includes('Anna') && !seen.includes('Anna'))
})

test('an own thing answers for itself when he throws it, and a stone that he throws is play', t => {
  const w = world(t)
  assert.match(attempt(t, w, 'tie', { stick: 2, leaves: 1, vine: 1 }, 'a kite that flies'), /"kite" now/)
  assert.match(use(t, w, 'kite', 'see if it flies', 'throw'), /You throw it up/)
  settle(t, w)
  const stone = attempt(t, w, 'throw', { stone: 1 }, 'as far as I can')
  assert.doesNotMatch(stone, /kite|do not know/); assert(w.state.play, 'the stone flies')
})
