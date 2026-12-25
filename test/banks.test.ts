/** A stream is long. He goes to its nearest bank and follows it both ways, and he hears when an old thing of his was at the same spot. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { alongIn } from '../src/shared/bank.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { blocked, canReach, waterNear, type Pt } from '../src/shared/land.ts'
import { across, flowAt } from '../src/shared/play.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { bankAlong, bankHere, freshSeen, knownPlaces, namePlace, placesFrom } from '../src/shared/seen.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { LAND, settle, thing } from './home.ts'

const DRY = (() => { let t = Date.UTC(2027, 0, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5, 6].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const NEVER = /\d|\b(should|must|need to|have to|you can|try to|metres?|system|percent)\b/i
const carry = (w: World, has: Have) => { w.state.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const spotOf = (w: World) => ({ x: w.state.x, z: w.state.z })
const put = (w: World, at: Pt) => { Object.assign(w.state, { x: at[0], z: at[1], activity: { kind: 'idle' } }) }
function world(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY }); t.mock.method(Math, 'random', () => 0.5)
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-banks-'))); t.after(() => w.stop())
  Object.assign(w.state, { born: DRY, woke: DRY, activity: { kind: 'idle' }, items: [], built: [], seen: freshSeen() })
  return w
}
const goesTo = (t: TestContext, w: World, target: string) => { const says = w.walkTo(target); settle(t, w); return says }
/** A bank from which he can follow the stream some times both ways. He knows only this spot. */
function atStream(t: TestContext) {
  const w = world(t), can = canReach(LAND.at)
  for (let r = 10; r < 150; r += 4) for (let i = 0; i < 40; i++) {
    const x = LAND.at[0] + r * Math.cos(i * 0.157), z = LAND.at[1] + r * Math.sin(i * 0.157), at = blocked(x, z) ? null : waterNear(x, z, 1)
    if (!at || !across(...at) || !can([x, z])) continue
    put(w, [x, z]); w.state.seen = { ...freshSeen(), places: { [`${Math.floor(x / 48)},${Math.floor(z / 48)}:drank`]: { at: DRY, what: 'stream', spot: at, stand: [x, z] } } }
    const b = bankHere(w.state)!, up = bankAlong(w.state, b, -1), down = bankAlong(w.state, b, 1)
    if (!up || !down || !bankAlong(w.state, down, 1)) continue
    // Dry spots on his side of the stream, away from both ends.
    const away = (o: typeof b): Pt | undefined => { for (const d of [16, 18, 20, 22]) for (const e of [0, 0.4, -0.4, 0.8, -0.8]) { const a = Math.atan2(o.stand[0] - o.at[0], o.stand[1] - o.at[1]) + e, p: Pt = [o.stand[0] + Math.sin(a) * d, o.stand[1] + Math.cos(a) * d]; if (!blocked(...p) && !waterNear(...p, 15) && canReach(o.stand)(p)) return p } }
    const first = away(up), second = away(down)
    if (first && second) return { w, bank: b, up, down, first, second }
  }
  throw new Error('no such stream')
}

test('from two spots he comes to two banks of the same stream, and each is the near one', t => {
  const { w, bank, first, second } = atStream(t), seen = w.state.seen, ends: { x: number; z: number }[] = []
  for (const from of [first, second]) {
    put(w, from); w.state.seen = seen
    assert.equal(goesTo(t, w, 'stream'), 'You walked to the stream.')
    assert(waterNear(w.state.x, w.state.z, 1.2), 'he can drink there'); assert(flowAt(...waterNear(w.state.x, w.state.z, 1.3)!), 'it runs')
    assert(far(spotOf(w), { x: from[0], z: from[1] }) < Math.hypot(bank.stand[0] - from[0], bank.stand[1] - from[1]), 'it is nearer than the spot where he drank')
    assert.equal(w.walkTo('stream'), 'You are already at the stream.')
    ends.push(spotOf(w))
  }
  assert(far(ends[0]!, ends[1]!) > 10, `${far(ends[0]!, ends[1]!)} m between them`)
  put(w, first); w.state.seen = seen; const by = goesTo(t, w, 'water'); assert.equal(by, 'You walked to the water.'); assert(far(spotOf(w), ends[0]!) < 1.5)
})

test('he follows the stream up and down, some way each time, and goes on the way that he is turned', t => {
  const { w, bank } = atStream(t)
  for (const [words, d, name] of [['further up the stream', -1, 'up'], ['downstream', 1, 'down'], ['the bank down the river', 1, 'down']] as const) {
    put(w, bank.stand)
    assert.equal(goesTo(t, w, words), `You walked to a place further ${name} the stream.`)
    const gone: Pt = [w.state.x - bank.stand[0], w.state.z - bank.stand[1]], long = Math.hypot(...gone)
    assert(long > 5 && long < 28, `${words}: ${long} m`); assert(waterNear(w.state.x, w.state.z, 1.2))
    assert((gone[0] * bank.way[0] + gone[1] * bank.way[1]) * d > 0, `${words} is where the water ${d > 0 ? 'goes' : 'comes from'}`)
  }
  put(w, bank.stand); goesTo(t, w, 'down the stream'); const once = spotOf(w)
  assert.equal(goesTo(t, w, 'further along the stream'), 'You walked to a place further down the stream.')
  assert(far(spotOf(w), once) > 5 && Math.hypot(w.state.x - bank.stand[0], w.state.z - bank.stand[1]) > far(once, { x: bank.stand[0], z: bank.stand[1] }), 'he does not go to and fro')
})

test('at the stream he is told which way it goes, that the bank goes on, and what he knows to be there', t => {
  const { w, bank } = atStream(t)
  put(w, bank.stand)
  const says = w.describe(), look = w.lookAt('stream')
  assert.match(says, /The stream goes (to your (left|right)|in front of you|behind you)\./)
  for (const text of [says, look]) { assert.match(text, /The bank goes on up the stream and down the stream\./); assert.doesNotMatch(text, /you know of/) }
  assert.match(look, /^You look at the stream\. The water is clear, and it moves a little\. The stream goes to your (left|right)\./); assert.doesNotMatch(look.replace('that you could take', ''), NEVER)
  w.state.seen = { ...w.state.seen, things: Object.fromEntries(sourcesNear(bank.stand, 40).map(o => [o.id, 2])) }
  assert.match(w.lookAt('stream'), / Further (up|down) the stream you know of [a-z ,]+\./)
})

test('without a stream there is nothing to follow, and other words are no way along it', t => {
  const w = world(t)
  let dry: Pt = LAND.at
  for (let i = 0; i < 400 && waterNear(...dry, 15); i++) dry = [LAND.at[0] + i % 20 * 5, LAND.at[1] + Math.floor(i / 20) * 5]
  put(w, dry); assert(!waterNear(...dry, 15))
  assert.equal(w.walkTo('further along the stream'), 'You do not know where there is a stream.')
  for (const [words, way] of [['upstream', -1], ['up the stream', -1], ['down along the river', 1], ['the place further downstream', 1], ['along the bank', 0], ['further along the stream', 0], ['further along', 0]] as const) assert.equal(alongIn(words), way, words)
  for (const words of ['stream', 'the water', 'bank', 'reeds further down the stream', 'fish trap down the stream', 'clay bank', 'down to the stream', 'up', 'along the wall']) assert.equal(alongIn(words), undefined, words)
})

test('a name of his own stays at its spot, also when he drinks at another bank', t => {
  const { w, first, second } = atStream(t)
  put(w, first); goesTo(t, w, 'stream'); const named = spotOf(w)
  assert(w.namePlace('stream', 'Reed Bend'))
  put(w, second); assert.equal(goesTo(t, w, 'Reed Bend'), 'You walked to Reed Bend.'); assert(far(spotOf(w), named) < 1.5)
  put(w, second); assert.equal(goesTo(t, w, 'stream'), 'You walked to the stream.'); assert(far(spotOf(w), named) > 8)
  w.drink(); settle(t, w)
  const place = knownPlaces(w.state).find(p => p.name === 'Reed Bend')!; assert(Math.hypot(place.stand[0] - named.x, place.stand[1] - named.z) < 1.5)
})

test('two known pieces of one stream are one bank for him where he stands', t => {
  const { w, bank, down } = atStream(t)
  w.state.seen = { ...w.state.seen, places: { ...w.state.seen.places, '900,900:drank': { at: DRY, what: 'stream', spot: down.at, stand: down.stand } } }
  put(w, bank.stand); assert.equal(knownPlaces(w.state).length, 2); assert.equal(placesFrom(w.state).length, 1)
})

test('he weaves a second trap further along, and it lies at another spot. At the old spot he is told so', t => {
  const { w, bank } = atStream(t), weave = () => { carry(w, { reed: 8 }); return w.making.tries.attempt({ action: 'weave', things: ['8 reeds'], idea: 'a trap for fish' }) }, traps = () => w.state.built.filter(b => b.what === 'fish trap'), done = () => { w.state.built = w.state.built.map(b => ({ ...b, left: 0 })) }
  put(w, bank.stand)
  assert.doesNotMatch(weave(), /old/); settle(t, w); assert.equal(traps().length, 1); done(); const one = traps()[0]!
  goesTo(t, w, 'further along the stream')
  assert.doesNotMatch(weave(), /old|Another trap/); settle(t, w); assert.equal(traps().length, 2); assert(far(traps()[1]!, one) > 5); done()
  // The first one is gone, and he makes a new one there.
  put(w, bank.stand); w.making.tries.takeApart('fish trap'); settle(t, w); assert.equal(traps().length, 1)
  const again = weave(); assert.match(again, / Your old fish trap lay just here\.$/); assert.doesNotMatch(again, NEVER); settle(t, w)
  assert.doesNotMatch(weave(), /old/, 'the same work goes on')
})

test('old spots are few, end after some time, and another kind does not count', t => {
  const w = world(t), at = { x: LAND.at[0], z: LAND.at[1], turn: 0 }, bench = () => { carry(w, { log: 2, pole: 3, vine: 2 }); return w.making.tries.attempt({ action: 'tie', things: ['2 logs', '3 poles', '2 vines'], idea: 'a bench to sit on' }) }
  const spots = () => Object.keys(w.state.known).filter(k => k.startsWith('gone '))
  const apart = (b: { id: string }) => { w.state.activity = { kind: 'apart', id: b.id, start: w.now(), until: w.now() }; w.making.finish(w.state.activity) }
  put(w, LAND.at); assert.equal(spots().length, 0)
  apart(thing(w, 'table', at)); assert.match(bench(), /^You began the bench[^.]*\.$/)
  const made = w.state.built.find(b => b.what === 'bench')!; apart(made); put(w, LAND.at); assert.match(bench(), / Your old bench stood just here\.$/)
  apart(w.state.built.find(b => b.what === 'bench')!); put(w, LAND.at); for (const k of spots()) w.state.known[k]! -= 11 * DAY; assert.doesNotMatch(bench(), /old/)
  for (let i = 0; i < 20; i++) apart(thing(w, 'chair', { x: at.x + 3 * i, z: at.z, turn: 0 })); assert.equal(spots().length, 12); assert(spots().every(k => w.state.known[k]! > w.now() - DAY), 'what is too old goes first')
})

test('he sees if a fish is in his trap, and that he stands at the tree now', t => {
  const w = world(t), id = 'b900', at = spotOf(w)
  w.state.built = [...w.state.built, { id, what: 'fish trap', name: 'fish trap', x: at.x + 0.6, z: at.z, turn: 0, craft: 0.5, at: w.now(), mix: { weave: { of: 'reed', n: 7, has: 7, need: 7, fit: 0.65, parts: { reed: 7 } } }, work: 2, left: 0, wear: 0 }]
  assert.equal(w.lookAt('fish trap'), 'A fish trap of reed. No fish is in it now.')
  w.state.heaps = [...w.state.heaps, { id: 'h900', x: at.x + 0.6, z: at.z, in: id, has: { fish: { n: 1, old: 0, wet: 0 } } }]
  assert.equal(w.lookAt('fish trap'), 'A fish trap of reed. A fish is in it.')
  const says = w.relieve(), a = w.state.activity
  assert(a.kind === 'walk')
  const way = Math.hypot(a.path.at(-1)![0] - at.x, a.path.at(-1)![1] - at.z)
  assert.equal(/you are there now/.test(says), way > 3)
  carry(w, { leaves: 2 }); w.state.carry.leaves!.wet = 1
  assert.doesNotMatch(w.lookAt('leaves'), /dry/); assert.match(w.lookAt('leaves'), /It is wet now/)
})

test('two streams are two: the one that he knows far away stays where it is, also when he names the one before him', t => {
  const w = world(t), rivers = landmarksNear(...LAND.at, 260).filter(l => l.name === 'river')
  let seen = 0
  for (const here of rivers) for (const known of rivers) {
    const d = Math.hypot(here.at[0] - known.at[0], here.at[1] - known.at[1])
    if (d < 100 || seen > 7 || !waterNear(...here.stand, 1.2) || !across(...waterNear(...here.stand, 1.2)!)) continue
    seen++
    put(w, here.stand); w.state.seen = { ...freshSeen(), places: { [known.id]: { at: DRY, what: 'river', spot: known.at, stand: known.stand } } }
    const p = placesFrom(w.state).find(p => p.id === known.id)!
    assert(Math.hypot(p.at[0] - known.at[0], p.at[1] - known.at[1]) < 40, `it is ${d} m away and stands in his list at ${p.at}`)
    assert.equal(w.walkTo('river'), 'You are already at the river.') // the plain word is for any river
    const named = namePlace(w.state, 'river', 'Longwater')!
    assert.deepEqual(named.places[known.id]!.spot, known.at); assert.equal(named.places[known.id]!.name, undefined)
    assert(named.own.some(o => o.name === 'Longwater' && Math.hypot(o.at[0] - here.stand[0], o.at[1] - here.stand[1]) < 2))
  }
  assert(seen > 2, `${seen} pairs`)
})
test('at a pool or a lake no bank leads him to a stream far away', t => {
  const w = world(t), all = landmarksNear(...LAND.at, 260), river = all.filter(l => l.name === 'river')
  let seen = 0
  for (const q of all.filter(l => l.name === 'lake' || l.name === 'pool')) {
    const r = river.find(r => Math.hypot(r.at[0] - q.at[0], r.at[1] - q.at[1]) > 70), near = waterNear(...q.stand, 1.2)
    if (!r || !near || across(...near)) continue
    put(w, q.stand); w.state.seen = { ...freshSeen(), places: Object.fromEntries([q, r].map(l => [l.id, { at: DRY, what: l.name, spot: l.at, stand: l.stand }])) }
    const says = w.walkTo('along the bank'), a = w.state.activity
    if (a.kind === 'walk') assert(Math.hypot(a.path.at(-1)![0] - q.stand[0], a.path.at(-1)![1] - q.stand[1]) < 30, says); else { assert.match(says, /^(The water stands still here|You are not at a stream here)\.$/); seen++ }
  }
  assert(seen > 0)
  put(w, LAND.at); w.state.built = [thing(w, 'own', { x: w.state.x + 9, z: w.state.z, turn: 0 }, { name: 'Wind Tree' })]
  assert.doesNotMatch(w.walkTo('tree'), /Wind Tree/)
})
