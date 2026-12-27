/** What hangs under his roof: one true end for all words that mean it, it dries there over hours, and he sees how far it is. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { house, shelter, spot } from './home.ts'
import { quiet } from './quick.ts'
import { faults } from '../src/server/faults.ts'
import { Hand } from '../src/server/hand.ts'
import { Journal } from '../src/server/journal.ts'
import { isFact } from '../src/server/said.ts'
import type { Lore } from '../src/server/lore.ts'
import { driesTo, Hangs } from '../src/server/stores.ts'
import { World } from '../src/server/world.ts'
import { belongings } from '../src/shared/belongings.ts'
import { fill, form, stuff, type FormName, type Have } from '../src/shared/craft.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { hangsUnder, hooks, UNDER_ROOF, whyNot } from '../src/shared/hung.ts'
import { homesOf, outOf, type Built, type Home } from '../src/shared/made.ts'
import { isLight, rainAt } from '../src/shared/seasons.ts'
import { live, type State } from '../src/shared/state.ts'
import { hangsOn, inOn, isUnder, placeAt, reaches, roomIn } from '../src/shared/store.ts'

const T0 = (() => { let t = Date.UTC(2026, 5, 10); while (!isLight(t, { born: t } as State) || isLight(t - 10 * MINUTE, { born: t } as State)) t += 10 * MINUTE; return t + HOUR })() // an hour after the light comes
afterEach(() => { setGrow([]); faults.goOn = false })
type Life = { w: World; clock: { now: number }; h: Home; dir: string }
const REEDS = (b: Built): Built => (b.what === 'cover' ? { ...b, craft: 0.8, mix: fill(form('cover'), { reed: 12 }).mix } : b)
/** He stands in his shelter with these things in his paws. */
function life(t: TestContext, has: Have, grow: Grow[] = ['hangs'], make: (w: World) => Home = shelter): Life {
  setGrow(grow)
  const clock = { now: T0 }, dir = mkdtempSync(join(tmpdir(), 'ai-hangs-')), w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() })
  t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) })
  const [x, z] = spot(3, 3); Object.assign(w.state, { x, z, heading: 0, heaps: [], carry: {}, sky: [] })
  const h = make(w); w.state.built = w.state.built.map(REEDS)
  stand(w, h); gives(w, has)
  return { w, clock, h: homesOf(w.state.built)[0]!, dir }
}
const stand = (w: World, h: Home, far = 0) => { const [x, z] = outOf(h, 0, 0.05 + far); Object.assign(w.state, { x, z }) }
const gives = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const free = (w: World) => { w.state.activity = { kind: 'idle', start: w.now() } as State['activity'] }
const tried = (w: World, action: string, things: string[], on = '', idea = '') => { const says = w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) }); free(w); return says }
/** What hangs under a roof. */
const up = (w: World): Have => Object.fromEntries(w.state.heaps.filter(h => w.state.built.some(b => b.id === h.in && isUnder(b))).flatMap(h => Object.entries(h.has).map(([k, b]) => [k, b.n])))
const all = (w: World, what: string) => [w.state.carry, ...w.state.heaps.map(h => h.has)].reduce((n, g) => n + (g[what]?.n ?? 0) + (g[`dried ${what}`]?.n ?? 0), 0)
const bare = (w: World) => { w.state.built = w.state.built.filter(b => b.what !== 'cover') }

type Said = [action: string, things: string[], on: string, idea: string]
/** The ways in which he can say it. */
const SAYS: Said[] = [
  ['hang', ['3 bunches of herbs', '4 sticks'], 'shelter', ''], ['hang', ['3 herbs', '4 sticks'], '', 'hang herbs on shelter with sticks'], ['tie', ['dried herbs'], 'the beam', ''], ['tie', ['dried herbs'], '', 'tie dried herbs to the beam'], ['tie', ['herbs'], 'pole', ''],
  ['tie', ['herbs', 'pole'], '', 'tie herbs to a pole'], ['tie', ['herbs', 'long grass'], 'pole', 'hanging high'], ['tie', ['herbs', 'long grass', 'pole'], '', 'tie herbs and long grass to a pole, hanging high'], ['weave', ['herbs'], 'long grass cover', ''],
  ['weave', ['herbs'], '', 'weave herbs into the long grass cover'], ['weave', ['herbs', 'long grass'], 'cover', 'weave herbs into the long grass cover'], ['hang', ['1 rope', '2 dried bunches of herbs'], 'shelter', ''], ['hang', ['1 rope', '2 dried bunches of herbs'], '', 'hang 1 rope and 2 dried bunches of herbs on the shelter'],
  ['tie', ['herbs', '2 sticks'], '', 'a line of herbs between two sticks'], ['hang', ['herbs', '2 sticks', 'long grass'], '', 'a line of herbs between two sticks'], ['tie', ['dried herbs'], '', 'tie dried herbs under the roof'], ['spread', ['3 herbs'], 'under the roof', 'lay herbs under the roof to dry'],
  ['lay', ['3 herbs'], 'under the roof', 'to dry'], ['hang', ['3 herbs'], 'under the roof', 'out of the wet'], ['hang', ['3 herbs', 'sticks', 'shelter'], '', ''],
]
const GOODS: Have = { herbs: 3, 'dried herbs': 2, stick: 4, pole: 1, grass: 4, rope: 1 }

test('all his words for it have one end: it hangs under the roof', t => {
  const { w, h } = life(t, GOODS), wrong: string[] = []
  for (const [action, things, on, idea] of SAYS) {
    w.state.heaps = []; stand(w, h); gives(w, GOODS)
    const says = tried(w, action, things, on, idea), { herbs = 0, 'dried herbs': dry = 0 } = up(w)
    if (herbs + dry < 2 || !/ from the sticks under your roof\. The rain does not reach them\./.test(says) || all(w, 'herbs') !== 5) wrong.push(`${action} ${things} | ${on} | ${idea} => ${says}`)
    assert.equal(up(w).stick ?? up(w).pole ?? up(w).grass, undefined)
  }
  assert.deepEqual(wrong, [])
})

test('sticks without a cover: one reason, the same each time, and he loses nothing', t => {
  const { w, h } = life(t, GOODS); bare(w)
  const said = new Set<string>()
  for (const [action, things, on, idea] of SAYS) for (let i = 0; i < 10; i++) {
    if (action === 'weave' && things.includes('long grass')) continue // that begins the cover
    stand(w, h); said.add(tried(w, action, things, on, idea).replace(/ You still hold .*/, ''))
  }
  assert.deepEqual([...said], ['Your sticks have no cover. Rain and wind reach all that hangs there.'])
  assert.deepEqual([up(w), all(w, 'herbs'), w.state.heaps.length], [{}, 5, 0])
  assert.match(tried(w, 'weave', ['herbs', 'long grass'], 'cover', 'weave herbs into the long grass cover'), /cover on the sticks/)
})

test('no roof beside him: named words get one reason, and plain drying is as it always was', t => {
  const { w, h, clock } = life(t, GOODS); stand(w, h, 9)
  assert.match(tried(w, 'hang', ['3 herbs'], 'shelter'), /^Nothing here holds it up in the air, and your roof is too far away\./)
  w.state.built = []; assert.match(tried(w, 'tie', ['herbs'], 'pole'), /^Nothing here holds it up in the air, and no roof is over it\./)
  while (rainAt(clock.now, w.state) > 0.01 || !isLight(clock.now, w.state)) clock.now += HOUR
  assert.match(tried(w, 'dry', ['3 herbs']), /In the sun and the wind the water goes out of it/); assert.deepEqual(up(w), {})
})

test('with a roof beside him nothing is dry at once, and what he means for another place does not go up', t => {
  const { w, h } = life(t, GOODS), stays: Said[] = [
    ['spread', ['3 herbs'], 'bed', 'a soft bed'], ['tie', ['herbs', '2 sticks'], '', 'a broom'], ['spread', ['herbs'], 'shelter', 'close the gaps in the roof'], ['hang', ['long grass'], 'shelter', 'a curtain'], ['hang', ['3 herbs'], 'fire', 'to dry in the smoke'], ['hang', ['3 herbs'], 'tree', ''],
    ['tie', ['herbs'], 'beside the shelter', ''], ['press', ['3 herbs'], 'shelter', ''], ['hang', ['4 sticks'], 'shelter', ''], ['burn', ['herbs'], 'fire', ''],
  ]
  assert.match(tried(w, 'dry', ['3 herbs']), /^The herbs hang from the sticks under your roof\./); assert.deepEqual(up(w), { herbs: 3 })
  for (const [action, things, on, idea] of stays) { w.state.heaps = []; stand(w, h); gives(w, GOODS); const says = tried(w, action, things, on, idea); assert.deepEqual(up(w), {}, `${action} ${things} ${on} ${idea}: ${says}`) }
})

test('he lays them there with his paws, takes them down again, and there is an end to the room', t => {
  const { w, h } = life(t, { herbs: 3 })
  assert.match(w.making.tries.layDown('herbs', 'on the shelter'), /^The herbs hang from the sticks under your roof\./); free(w); assert.deepEqual(up(w), { herbs: 3 })
  assert.match(tried(w, 'hang', ['herbs'], 'shelter'), /^The herbs hang under your roof already\./)
  assert.match(w.lookAt('shelter'), /Under the roof hang 3 bunches of herbs/); assert.match(w.describe(), /Under the roof: 3 bunches of herbs/)
  assert(belongings(w.state, w.now()).store.some(o => /3 bunches of herbs/i.test(o.name) && /under the roof/.test(o.note)))
  assert.match(w.making.tries.gather('2 herbs'), /You took 2 bunches of herbs|You have 2 bunches of herbs/); assert.deepEqual(up(w), { herbs: 1 }); free(w)
  assert.match(w.eat('herbs'), /^You ate/)
  w.state.heaps = []; gives(w, { herbs: 90 }); stand(w, h); free(w)
  assert.match(tried(w, 'hang', ['herbs'], 'shelter'), /No more hangs under your roof\. The sticks are full\./); assert.equal(up(w).herbs, Math.round(UNDER_ROOF / stuff('herbs').kg)); assert.equal(all(w, 'herbs'), 90)
  bare(w); gives(w, { herbs: 1 }); w.state.heaps = []; assert.match(w.making.tries.layDown('herbs', 'on the shelter'), /^Your sticks have no cover\..* You still hold 1 bunch of herbs\.$/)
})

/** Hours go by, with this weather. */
const passes = (s: State, hours: number, of: 'sun' | 'rain'): State => { let n: State = { ...s, sky: [{ kind: of, from: T0 - DAY, until: T0 + 4 * DAY }] as State['sky'], body: { ...s.body, at: T0 } }; for (let h = 1; h <= hours; h++) n = live(n, T0 + h * HOUR); return n }
test('it dries in hours, not at once: in the sun, slowly under the roof when it rains, and not on open sticks in the rain', t => {
  const { w } = life(t, { herbs: 3 }); tried(w, 'hang', ['herbs'], 'shelter'); assert.deepEqual(up(w), { herbs: 3 }, 'still green')
  const frame = w.state.built.find(b => b.what === 'frame')!, open = w.state.built.filter(b => b.what !== 'cover'), of = (s: State) => { const g = s.heaps.find(h => h.in === frame.id)!.has; return g['dried herbs'] ? 1 : g.herbs!.air ?? 0 }
  const [sun, rain, wet] = [of(passes(w.state, 6, 'sun')), of(passes(w.state, 6, 'rain')), of(passes({ ...w.state, built: open }, 6, 'rain'))]
  assert(sun > rain && rain > 0.2 && sun < 1 && wet === 0, `${sun} ${rain} ${wet}`); assert.equal(of(passes(w.state, 30, 'sun')), 1); assert(of(passes(w.state, 48, 'rain')) > rain)
  const p = placeAt(w.state.built, { x: frame.x, z: frame.z, in: frame.id }); assert(!reaches('fox', p) && reaches('mouse', p), 'the fox does not come to it, and the mouse climbs')
})

test('what he hears of it: green, half dry, dry, each once, and only when he can see it', t => {
  const { w, clock, h } = life(t, { herbs: 3 }), heard: string[] = [], look = () => { const d = w.describe(); w.told(); return d }
  tried(w, 'hang', ['3 herbs'], 'under the roof')
  for (let i = 0; i < 40 && !up(w)['dried herbs']; i++) { clock.now += HOUR; w.state.sky = []; w.state.body.food = w.state.body.water = 90; free(w); stand(w, h); heard.push(...(look().match(/The herbs under your roof [^.]*\.( They are small, hard and light\.)?/g) ?? [])) }
  for (let i = 0; i < 12; i++) { clock.now += HOUR; w.state.body.food = w.state.body.water = 90; free(w); stand(w, h); heard.push(...(look().match(/The herbs under your roof [^.]*\.( They are small, hard and light\.)?/g) ?? [])) }
  assert.deepEqual(heard, ['The herbs under your roof are still green and soft.', 'The herbs under your roof are half dry.', 'The herbs under your roof are dry. They are small, hard and light.'])
  assert.doesNotMatch(w.state.news.join(' '), /herbs/, 'one voice says it'); assert.deepEqual(up(w), { 'dried herbs': 3 })
  const part = new Hangs({ dir: '', body: undefined as never }); assert.equal(part.tell(w.state, T0 + 3 * HOUR).length, 1)
  w.state.x += 9; assert.deepEqual(part.tell(w.state, T0), [])
})

test('each sentence is a fact, and each lack has its own', t => {
  const { w, h } = life(t, {}), s = w.state, cover = h.parts.find(p => p.what === 'cover')!, frame = h.parts.find(p => p.what === 'frame')!, near = house(life(t, {}).w), part = (what: FormName) => near.parts.filter(p => p.what === what)
  const lacks = [whyNot(undefined, []), whyNot(undefined, s.built), whyNot({ ...cover, site: undefined }, []), whyNot(frame, [frame]), whyNot(frame, [frame, { ...cover, left: 1.5 }]), whyNot(cover, [{ ...frame, left: 1.8 }, cover]), whyNot(part('post')[0], part('post')), whyNot(part('beams')[0], part('beams')), whyNot(part('beams')[0], [...part('beams'), part('roof')[0]!])]
  assert.equal(new Set(lacks).size, lacks.length)
  for (const text of [...lacks, ...['herbs', 'fish', 'mushrooms', 'berries', 'fruit'].flatMap(k => (['green', 'half', 'dry'] as const).map(how => driesTo(k, how)))]) assert(isFact(text), text)
  assert.equal(whyNot(frame, s.built), ''); assert.equal(hangsUnder(frame, s.built), UNDER_ROOF); assert.equal(hangsUnder(cover, s.built), UNDER_ROOF); assert.equal(hangsUnder(frame, [frame]), 0)
  assert.equal(inOn(frame, 'x'), 'under the roof'); assert.equal(roomIn(frame), 0, 'nothing else lies on it'); assert(hangsOn(frame))
})

test('in a house they hang from the beams', t => {
  const { w, h } = life(t, { herbs: 3 }, ['hangs'], house), beams = h.parts.find(p => p.what === 'beams')!
  assert.match(tried(w, 'tie', ['3 herbs'], 'the beams'), /^The herbs hang from the beams under your roof\./); assert.deepEqual(up(w), { herbs: 3 }); assert.equal(w.state.heaps[0]!.in, beams.id); assert.equal(hooks(beams, w.state.built).length, 8)
})

test('for the window: at most eight spots, all of them under the cover, and the middle is free', t => {
  const { w, h } = life(t, {}), at = hooks(h.parts[0]!, w.state.built)
  assert.equal(at.length, 8); assert.equal(new Set(at.map(p => p.x)).size, 8)
  for (const p of at) assert(Math.abs(p.x) > 0.25 && Math.abs(p.x) < 0.9 && p.y > 1.1 && p.y < 1.2 && p.z < 0.43)
  assert.deepEqual(hooks({ ...h.parts[0]!, site: undefined }, w.state.built), [])
})

test('off is nothing, and what hung there before stays: he can take it down, and nothing new goes up', t => {
  const { w, dir, h } = life(t, GOODS, [])
  assert.doesNotMatch(tried(w, 'hang', ['3 herbs'], 'shelter'), /under your roof/); assert.deepEqual(up(w), {}); assert.equal(w.grown.part('hangs'), undefined); assert(!existsSync(join(dir, 'said.json')))
  w.state.heaps = []; gives(w, { herbs: 3 }); stand(w, h); setGrow(['hangs']); tried(w, 'hang', ['3 herbs'], 'shelter'); setGrow([])
  assert.deepEqual(up(w), { herbs: 3 }); assert.match(w.describe(), /Under the roof: 3 bunches of herbs/)
  assert.match(w.making.tries.gather('herbs'), /3 bunches of herbs/); assert.deepEqual(up(w), {})
})

test('his looks cost nothing', t => {
  const { w } = life(t, { herbs: 3 }); tried(w, 'hang', ['3 herbs'], 'shelter')
  const part = new Hangs({ dir: '', body: undefined as never }), s = w.state
  s.heaps = [...s.heaps, ...Array.from({ length: 200 }, (_, i) => ({ id: `q${i}`, x: s.x + i, z: s.z, has: { stick: { n: 1, old: 0, wet: 0 } } }))]
  assert(quiet(() => { for (let i = 0; i < 100; i++) part.tell(s, T0 + i) }) < 100)
})

/** All pieces of it, in his paws, on the ground and in the air. */
const pieces = (w: World) => ({ herbs: all(w, 'herbs'), fish: all(w, 'fish') })
const FIVE = { herbs: 5, fish: 2 }

test('no piece is lost or doubled: the cover goes, the sticks go, his life stops and goes on, and the switch goes off and on', async t => {
  for (const make of [shelter, house]) {
    const { w, h, clock, dir } = life(t, FIVE, ['hangs'], make), carrier = make === shelter ? 'frame' : 'beams', roof = make === shelter ? 'cover' : 'roof'; tried(w, 'hang', ['herbs', 'fish'], 'roof'); assert.deepEqual(up(w), FIVE)
    assert.match(w.making.tries.takeApart(carrier), /^The things that hang from it would fall down\.$/)
    w.making.tries.takeApart(roof); assert.equal(w.state.activity.kind, 'apart'); w.making.tries.finish(w.state.activity); free(w); assert.deepEqual([up(w), pieces(w)], [FIVE, FIVE])
    w.changed(); w.stop()
    let left = 5
    for (const grow of [['hangs'], [], ['hangs']] as Grow[][]) {
      setGrow(grow); const next = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); stand(next, h)
      assert.deepEqual([up(next), next.making.tries.have().herbs], [{ herbs: left, fish: 2 }, 5]); next.making.tries.gather('1 herbs'); next.making.tries.finish(next.state.activity); free(next)
      assert.deepEqual([up(next).herbs, pieces(next)], [--left, FIVE]); next.changed(); next.stop()
    }
  }
})

test('the hand of the owner breaks what carries it: all of it lies on the ground, and taken back it hangs again', t => {
  const { w, dir } = life(t, FIVE), hand = new Hand({ world: w, journal: new Journal(dir), dir, second: () => {} }); t.after(() => hand.stop())
  tried(w, 'hang', ['herbs', 'fish'], 'roof'); const frame = w.state.built.find(b => b.what === 'frame')!, [x, z] = spot(60, 10); Object.assign(w.state, { x, z, born: T0 - 3 * DAY }); w.state.body.food = 90 // it is no cold time and he is not hungry: else the hand leaves his roof and his food alone
  assert('done' in hand.act({ act: 'break', of: `built:${frame.id}`, sure: true })); assert.deepEqual([up(w), pieces(w)], [{}, FIVE]); assert(w.state.heaps.every(h => !h.in))
  assert('done' in hand.act({ act: 'undo', n: hand.show().log.at(-1)!.id })); assert.deepEqual([up(w), pieces(w)], [FIVE, FIVE])
})

test('what he names first is where it goes: a shelf in the shelter is no roof, and high above the ground is no ground', t => {
  const { w, h } = life(t, GOODS), put = (on: string) => { w.state.heaps = []; stand(w, h); gives(w, { herbs: 3 }); const says = w.making.tries.layDown('herbs', on); free(w); assert.equal(all(w, 'herbs'), 3); return says }
  for (const on of ['shelf in the shelter', 'basket in the shelter', 'bed in my shelter', 'floor of the shelter', 'ground in front of the shelter', 'box beside the shelter']) { put(on); assert.deepEqual(up(w), {}, on) }
  for (const on of ['shelter', 'shelter by the pool', 'the sticks of the shelter', 'roof of the shelter']) { put(on); assert.deepEqual(up(w), { herbs: 3 }, on) }
  w.state.heaps = []; gives(w, GOODS); tried(w, 'dry', ['3 herbs'], 'fire in my shelter'); assert.deepEqual(up(w), {})
  w.state.heaps = []; gives(w, GOODS); tried(w, 'tie', ['2 dried herbs', '1 pole'], 'pole', 'herbs hanging from a pole, high above the ground'); assert.deepEqual(up(w), { 'dried herbs': 2 })
})

test('he takes and sees "the herbs" also when they are dry', t => {
  const { w } = life(t, { 'dried herbs': 3 }); tried(w, 'hang', ['dried herbs'], 'roof')
  assert.match(w.lookAt('herbs'), /dried bunch of herbs/i); assert.match(w.making.tries.gather('the herbs'), /3 dried bunches of herbs/); assert.deepEqual(up(w), {})
  setGrow([]); free(w); w.state.heaps = [{ id: 'q', x: w.state.x, z: w.state.z, has: { 'dried herbs': { n: 1, old: 0, wet: 0 } } }]; assert.match(w.making.tries.gather('herbs'), /^You have 1 dried bunch of herbs/, 'the word for a thing finds it also when it is dry, with every switch')
})

test('no word of a roof when it is gone, and none of green or dry herbs when some are dry and some are not', t => {
  const { w } = life(t, { herbs: 3 }), part = new Hangs({ dir: '', body: undefined as never }), says = () => part.tell(w.state, T0).map(f => f.text), has = (g: State['heaps'][number]['has']) => { w.state.heaps = w.state.heaps.map(h => ({ ...h, has: g })) }
  tried(w, 'hang', ['herbs'], 'roof'); has({ 'dried herbs': { n: 3, old: 0, wet: 0 } }); assert.equal(says().length, 1)
  has({ 'dried herbs': { n: 3, old: 0, wet: 0 }, herbs: { n: 1, old: 0, wet: 0, air: 0.1 } }); assert.deepEqual(says(), [])
  has({ herbs: { n: 1, old: 0, wet: 0, air: 0.9 } }); assert.deepEqual(says(), [], 'almost dry is not half dry')
  has({ 'dried herbs': { n: 3, old: 0, wet: 0 } }); bare(w); assert.deepEqual(says(), [])
  assert.match(w.describe(), /On the sticks: 3 dried/); assert.match(w.lookAt('shelter'), /On the sticks hang 3 dried/); assert.doesNotMatch(`${w.describe()} ${w.lookAt('shelter')} ${belongings(w.state, T0).store.map(o => o.note)}`, /under the roof/i)
})

test('a look at his house names what hangs there', t => {
  const { w } = life(t, { herbs: 3 }, ['hangs'], house); tried(w, 'hang', ['herbs'], 'beams'); assert.match(w.lookAt('house'), /Under the roof hang 3 bunches of herbs/)
})

test('who carries it somewhere does not hang it up', t => {
  const { w, h } = life(t, {}), HAS: Have = { fish: 1, stick: 2, vine: 1 }
  const says = (action: string, things: string[], on: string, idea: string) => { w.state.heaps = []; stand(w, h); gives(w, HAS); const text = tried(w, action, things, on, idea); return [text, up(w).fish ?? 0] as const }
  for (const action of ['tie', 'hang', 'put', 'carry']) for (const on of ['', 'stick']) for (const idea of ['carry the fish home on a stick', 'take the fish to the house on a stick', 'bring the fish home']) assert.deepEqual([says(action, ['fish', 'stick'], on, idea)[1], action, idea], [0, action, idea])
  for (const [action, on, idea] of [['hang', '', 'hang the fish on a stick under the roof'], ['tie', '', 'hang the fish on a stick under the roof'], ['hang', 'stick', ''], ['hang', 'roof', 'bring the fish in and hang it up']] as const) { const [text, n] = says(action, ['fish', 'stick'], on, idea); assert.equal(n, 1, `${action} ${on} ${idea}: ${text}`) }
})

test('what hangs is his own store: no place in the land, and nothing that he took from it', t => {
  const { w, clock, h } = life(t, { herbs: 3 }, ['hangs', 'learns', 'sprout', 'lore']), lore = () => w.grown.part<Lore>('lore')!; w.changed()
  const spots = JSON.stringify(lore().file.spots), taken = JSON.stringify(w.state.taken)
  assert.match(tried(w, 'hang', ['3 herbs'], 'under the roof'), /hang from the sticks/); w.changed()
  for (let i = 0; i < 3; i++) { stand(w, h); assert.match(w.making.tries.gather('herbs', 1), /herbs/); free(w); clock.now += MINUTE; w.changed(); assert.doesNotMatch(w.asks('gather', 'herbs', 'You have 1 bunch of herbs.'), /You took the/) }
  assert(!lore().tell(w.state, clock.now).some(f => /herbs/.test(f.text))); assert.equal(JSON.stringify(lore().file.spots), spots); assert.equal(JSON.stringify(w.state.taken), taken)
})
