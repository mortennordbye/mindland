/** What the world answers when he tries something. A wrong answer teaches him a wrong thing. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import './tmp.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { CANON_KINDS } from '../src/shared/canon.ts'
import { plainOf, STUFF, stuff } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { type State } from '../src/shared/state.ts'
import { allSeen, knownPlaces } from '../src/shared/seen.ts'
import { sourcesNear } from '../src/shared/nature.ts'

process.env.SEED = '500000' // always the same land: the places in these tests are of this one
const T0 = 1_800_000_000_000
/** A dry day in the spring, and he stands on free grass at a place that he called Fire Ring. */
function land(t: TestContext, has: Record<string, number> = {}, day = 3): World {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: T0 }); t.mock.method(Math, 'random', () => 0.5)
  const w = new World(mkdtempSync(join(tmpdir(), 'ai-answers-'))); t.after(() => w.stop()); w.begin()
  w.state.born = T0 - day * DAY; w.state.seen = { ...allSeen(), own: [{ name: 'Fire Ring', at: [5, -8] }] } as State['seen']
  return at(w, 5, -8, has)
}
function at(w: World, x: number, z: number, has: Record<string, number> = {}): World {
  Object.assign(w.state, { x, z, heading: 0, activity: { kind: 'idle' }, carry: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }); return w
}
/** He stands at the nearest place of this kind. */
const go = (w: World, name: string) => { const p = knownPlaces(w.state).filter(p => p.name === name).sort((a, b) => Math.hypot(...a.at) - Math.hypot(...b.at))[0]!; return at(w, ...p.stand) }
const tries = (w: World, action: string, things: string[], idea = '', on?: string) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action, things, idea, ...(on && { on }) } as Parameters<typeof w.making.tries.attempt>[0]) }
const bed = (w: World, left = 0) => { w.state.built = []; at(w, 5, -8, { leaves: 12 }); tries(w, 'spread', ['leaves'], 'a soft bed'); Object.assign(w.state.built[0]!, { left }); w.state.activity = { kind: 'idle' }; w.state.heaps = []; return w }

test('a place with a name that he gave is a place to lay things and to work, where he stands', t => {
  const w = land(t, { stick: 9 })
  for (const on of ['Fire Ring', 'the fire ring', 'in the Fire Ring']) assert.match(w.making.tries.layDown('2 sticks', on), /^2 sticks lie (with the other sticks )?on the ground beside you now\.$/, on)
  assert.match(tries(w, 'stack', ['3 sticks'], 'a fire tonight', 'Fire Ring'), /in a heap beside you/)
  at(w, -3, -8, { stick: 5 })
  assert.equal(w.making.tries.layDown('5 sticks', 'Fire Ring'), 'Fire Ring is too far away to reach.'); assert.equal(w.state.carry.stick!.n, 5)
  assert.match(w.making.tries.layDown('5 sticks', 'moon'), /There is no "moon"/)
})

test('a mat of grass is a mat, a blanket is a blanket, and a thin bed says that it is thin', t => {
  const w = land(t)
  for (const [idea, says] of [['a soft grass mat for the bed', /^You began the mat of long grass/], ['a warm blanket to lie under', /^It begins to be a woven blanket\. .* Only a little is missing: long grass or reeds\. You still hold the long grass\.$/]] as const) { w.state.built = []; at(w, 5, -8, { grass: 6 }); assert.match(tries(w, 'weave', ['6 bunches of long grass'], idea), says) }
  bed(w, 0.4)
  assert.match(w.lookAt('bed of leaves'), /thin, and you feel the ground through it/); w.state.built[0]!.left = 0
  assert.equal(w.lookAt('bed of leaves'), 'A bed of leaves. It is thick and soft.')
})

test('a sharp edge cuts shavings from a stick, and a round stone says why it does not', t => {
  const w = land(t, { stick: 2, stone: 1 }), idea = 'fine dry shavings to catch the spark'
  assert.match(tries(w, 'cut', ['1 stick', '1 stone'], idea), /no edge here that goes into the wood/); assert(!w.state.carry.shavings)
  at(w, 5, -8, { stick: 2, 'sharp stone': 1 })
  assert.match(tries(w, 'cut', ['1 stick', '1 sharp stone'], idea), /Thin curls of wood fall off/); t.mock.timers.tick(HOUR);
  assert.equal((w.state.carry as State['carry']).shavings?.n, 3)
})

test('wood that is laid for a fire is not rubbed, and he can take it again', t => {
  const w = land(t, { stick: 5 })
  const says = tries(w, 'stack', ['5 sticks'], 'a stack of sticks in the fire ring for a fire tonight', 'Fire Ring')
  assert.match(says, /^5 sticks lie in a heap beside you\. Nothing in it is hot/); assert.equal(w.state.built.length, 0)
  assert.match(w.making.tries.gather('sticks'), /5 sticks/)
})

test('wood on leaves or on stone stays cool, and he sees why', t => {
  const w = land(t, { log: 1, leaves: 4, stick: 1, stone: 1 })
  assert.match(tries(w, 'burn', ['4 armfuls of leaves', '1 log'], 'a fire'), /soft and slide away under it.*No other wood is there/)
  assert.match(tries(w, 'rub', ['1 stick', '1 stone'], 'a fire'), /gets smooth there and stays cool/)
})

test('nothing stands up beside a loose bed, and the bed is as it was', t => {
  const w = land(t), idea = 'a wall that closes the side of the bed of leaves'
  for (const left of [0, 0.4]) for (const act of ['weave', 'lean', 'hang']) { bed(w, left); w.state.carry = { stick: { n: 5, old: 0, wet: 0 } }; assert.match(tries(w, act, ['5 sticks'], idea, 'bed of leaves'), /too loose to hold them, and they fall over beside it/, `${act} ${left}`) }
  bed(w); w.state.carry = { stone: { n: 4, old: 0, wet: 0 } }
  assert.match(tries(w, 'stack', ['4 stones'], 'stones along the sides to hold the leaves in place', 'bed of leaves'), /along the edge of the bed\. The bed of leaves is as thick and as soft as before/)
  assert.equal(w.state.built.length, 1)
})

test('a look at the berry bushes says if berries hang there', t => {
  const w = land(t); go(w, 'berry bushes')
  assert.match(w.lookAt('berry bushes'), /No berries hang there/); assert.match(w.making.tries.gather('berries'), /no berries within reach\. Only leaves/); assert.match(w.eat('berries'), /^There are no berries.*Only leaves/)
  w.state.born = T0 - 18 * DAY; assert.match(w.lookAt('berry bushes'), /Dark berries hang there/)
  w.state.x += 40; assert.match(w.lookAt('berry bushes'), /too far away to see/)
})

test('he sees how mushrooms and nuts look, and not only how they smell', t => {
  const w = land(t, { mushrooms: 2, nuts: 2 })
  assert.match(w.lookAt('mushrooms'), /round brown cap on a pale stem.*nose does not tell you if it is good/); assert.match(w.lookAt('nuts'), /brown and hard/)
})

test('he can look at the water, the sky, the ground and a tree', t => {
  const w = land(t); go(w, 'pool')
  for (const what of ['water', 'the stream', 'sky', 'ground', 'trees', 'my paws']) assert.doesNotMatch(w.lookAt(what), /There is no|do not see more|You see no (water|tree)/, what)
  assert.equal(w.lookAt('bed of leaves (not far, to your right)'), 'You see no bed of leaves here.')
})

test('the grass at his feet is there when he looks at it, and a stream is more than its bank', t => {
  const w = land(t), grass = sourcesNear([5, -8], 60).filter(o => o.what === 'grass').sort((a, b) => Math.hypot(a.at[0] - 5, a.at[1] + 8) - Math.hypot(b.at[0] - 5, b.at[1] + 8))[0]!
  w.state.seen = { ...w.state.seen, places: {}, own: [], things: { [grass.id]: 3 } }; at(w, grass.at[0] + 0.5, grass.at[1])
  assert.doesNotMatch(w.lookAt('long grass'), /You see no|too far away/)
  at(w, grass.at[0] + 2.5, grass.at[1]); assert.doesNotMatch(w.lookAt('long grass'), /You see no/)
  at(w, grass.at[0] + 0.5, grass.at[1]); w.state.taken = Object.fromEntries(sourcesNear([5, -8], 200).map(o => [o.id, { left: 0, at: T0 }])); assert.match(w.lookAt('long grass'), /^You see no long grass here now\.$/)
  w.state.seen = { ...allSeen(), own: [] } as State['seen']; go(w, 'pool')
  assert.match(w.lookAt('pool'), /^You look at the pool\. The water is (clear|dark), and it moves a little\. (What you see there|You see nothing there)/)
})

test('his words for a stuff are the stuff, and what he holds is not missing', t => {
  const w = land(t, { stick: 3, grass: 2, stone: 3 })
  assert.doesNotMatch(tries(w, 'burn', ['wood', 'dry grass'], 'a fire'), /There is no|You have no/)
  assert.match(tries(w, 'stack', ['3 rocks'], 'a tower'), /You began the tower/); w.state.activity = { kind: 'idle' }
  assert.match(w.eat('grass'), /It is no food, and you spit it out/)
  assert.match(tries(w, 'press', []), /with empty paws/)
})

test('he walks to water that he sees or knows, and a walk says when he did not move', t => {
  const w = land(t); go(w, 'pool')
  assert.match(w.walkTo('stream'), /^You (walked to|are already at) the water\.$/); w.state.activity = { kind: 'idle' }
  const pool = knownPlaces(w.state).filter(p => p.name === 'pool').sort((a, b) => Math.hypot(a.stand[0] - w.state.x, a.stand[1] - w.state.z) - Math.hypot(b.stand[0] - w.state.x, b.stand[1] - w.state.z))[0]!
  w.state.heading = Math.atan2(pool.at[0] - w.state.x, pool.at[1] - w.state.z)
  const says = new Set<string>()
  for (let i = 0; i < 4; i++) { const { x, z } = w.state, r = w.walk(0, 3), a = w.state.activity as State['activity']; says.add(r); if (a.kind === 'walk') { [w.state.x, w.state.z] = a.path.at(-1)!; w.state.activity = { kind: 'idle' } } else assert.doesNotMatch(r, /walked|another spot/, `${x} ${z}`) }
  assert([...says].some(r => /The water is in the way/.test(r)), [...says].join())
  assert.equal(w.walk(0, 0), 'You did not take a step.')
  assert.match(w.walkTo('sky'), /No way goes up to the sky/); assert.match(w.walkTo('house'), /You know no "house" to walk to/)
  assert.match(w.walkTo('wood'), /^You (walked to|are already at) the wood/); w.state.activity = { kind: 'idle' }
  go(w, 'great tree'); assert.match(w.walkTo('nearest tree'), /the nearest tree/)
})

for (const grow of ['', 'drive,matter,laws,ground']) test(`he can want to walk to anything that has a name, also to what grows nowhere, and the answer is of his world. Flags: ${grow || 'none'}`, t => {
  t.after(() => setGrow([])); setGrow(growsIn(grow)); const w = land(t), odd: string[] = []
  for (const k of CANON_KINDS) w.grown.matters?.matter.add(k, T0)
  const keys = Object.keys(STUFF)
  assert.equal(keys.some(k => k.startsWith('~')), !!grow, 'the kinds of the laws are there only with the flag')
  for (const k of keys) for (const name of new Set([k, stuff(k).one, stuff(k).many, plainOf(k)])) for (const [has, go] of [[0, 'walkTo'], [1, 'walkTo'], [3, 'walkSoftly']] as const) {
    if (name.startsWith('~')) continue // he never sees such a word
    let said: string
    try { said = at(w, 5, -8, has ? { [k]: has } : {})[go](name) } catch (e) { said = `${e}` }
    if (!/^[A-Z][^~]*[.]$/.test(said) || /undefined|NaN|Error|season/.test(said)) odd.push(`${name}: ${said}`)
  }
  assert.deepEqual(odd, [], grow)
  assert.equal(at(w, 5, -8).walkTo('stone axe'), 'You do not know a place with stone axes.')
  assert.equal(at(w, 5, -8, { 'stone axe': 1 }).walkSoftly('the stone axe'), 'You carry the stone axe.')
  assert.equal(at(w, 5, -8, { rope: 2 }).walkTo('rope'), 'You carry the ropes.'); assert.equal(at(w, 5, -8, { grubs: 2 }).walkTo('worms'), `You carry the ${stuff('grubs').many}.`)
})
