/** Silent faults: he says something sensible in his own words, the answer sounds right, and the world did another thing or nothing. Each row is a phrase and what the world must be after it. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { LAND, shelter, SOURCES, spot, thing, heap, fire } from './home.ts'
import { World } from '../src/server/world.ts'
import { Acts } from '../src/server/acts.ts'
import { Fishing } from '../src/server/fishing.ts'
import { strikesFire } from '../src/server/fires.ts'
import { quench } from '../src/server/hand.ts'
import { presentOf } from '../src/server/present.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { meant, shelterFrame, type Action, type Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { waterNear } from '../src/shared/land.ts'
import { homeAt, homesOf, outOf, siteFor, type Built } from '../src/shared/made.ts'
import { amountAt, KINDS, sourcesNear, take, type Taken } from '../src/shared/nature.ts'
import { isLoose } from '../src/shared/names.ts'
import { wished } from '../src/shared/own.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'

import { HIS } from './ways.ts'

const NONE = { frame: false, cover: false, posts: 0, beams: false, wall: false, water: false, tree: false }
const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
const WET = (() => { let t = DRY; while ([0, 1, 2].some(h => rainAt(t + (h * HOUR) / 2, { born: DRY }) < 0.4)) t += HOUR / 2; return t })()

/** His world with his switches, on a clock of its own, and his acts as his mind does them. */
function his(t: TestContext, now = DRY) {
  setGrow(growsIn(HIS))
  const dir = mkdtempSync(join(tmpdir(), 'ai-silent-')), clock = new Virtual(now), w = new World(dir, clock.now, clock)
  const s = new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => { Object.assign(w.state, { [k]: v }); return true } }) // a walk makes a new state
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  w.mortal = false
  const well = () => { Object.assign(s, { woke: w.now(), relieved: w.now() }); s.body = { ...s.body, at: w.now(), food: 60, water: 80, warm: 75, health: 90, wet: 0, fear: 0, sick: 0 } }
  const stand = ([x, z]: readonly [number, number]) => { Object.assign(s, { x, z, activity: { kind: 'idle' } }); well() }
  const acts = new Acts({ world: w, memory: {} } as never, { here: () => ({}), told() {}, kept() {}, lived: () => undefined, planned() {}, means() {}, marks() {}, trouble(at: string, e: unknown) { assert.fail(`${at} ${e}`) } } as never)
  /** Does it, and waits until his body has ended it. */
  const act = async (name: string, input: Record<string, unknown>) => {
    let out: [string, boolean, boolean] | undefined
    const from = clock.now(), all = acts.near(name, { in_your_head: '', ...input }, () => {}).then(o => { out = o })
    await clock.run(clock.now() + HOUR, () => !!out); await all; await clock.run(clock.now() + 12 * HOUR, () => s.activity.kind === 'idle')
    return { says: out![0], minutes: ((clock.now() - from) / MINUTE) }
  }
  Object.assign(s, { born: DRY, seen: allSeen() }); stand([LAND.at[0], LAND.at[1]])
  return { w, s, stand, act, clock, well, holds: (has: Have) => { s.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) } }
}
/** A shelter with a roof and his bed, and nearer to him one that he only began, with an old mat in the open beside it. */
function two(t: TestContext, now = DRY) {
  const h = his(t, now), { w, s } = h, whole = shelter(w), bed = thing(w, 'bed of leaves', { x: whole.x, z: whole.z, turn: whole.turn }, { name: 'bed of long grass' })
  let site: ReturnType<typeof siteFor> = ''
  for (let r = 14; r < 24 && typeof site === 'string'; r += 2) for (let a = 0; a < 6.28 && typeof site === 'string'; a += 0.4) { const p = [whole.x + Math.cos(a) * r, whole.z + Math.sin(a) * r] as const; site = siteFor('shelter', s.built, { x: p[0], z: p[1], heading: a }, []) }
  assert(typeof site !== 'string')
  thing(w, 'frame', site, { site: `s${++s.made}` }, 0.3)
  const begun = homesOf(s.built).find(o => o.id !== whole.id)!, mat = thing(w, 'bed of leaves', { x: outOf(begun, 0, 3)[0], z: outOf(begun, 0, 3)[1], turn: 0 }, { name: 'mat of long grass' })
  w.changed(); h.stand(outOf(begun, 0, 2.2))
  return { ...h, whole, bed, begun, mat }
}

test('the frame of a tray, a net or a door is no shelter, and the frame of a shelter is one', () => {
  const has: Have = { stick: 6, vine: 3 }, on = (idea: string, where = '', near = {}) => meant('tie', has, idea, where, { ...NONE, ...near })
  const FOR = ['a small tray frame of two sticks bound with vine, with edges', 'a frame for a net', 'a frame for a tray', 'a stiff frame so the roots lie flat', 'a flat frame for carrying fish', 'a small frame with edges', 'a frame for my drawing', 'a square frame to stretch the skin', 'a round frame', 'a frame that holds the pot over the fire', 'a frame to carry wood']
  for (const what of ['tray', 'net', 'sieve', 'door', 'picture', 'kite', 'mirror']) FOR.push(`a ${what} frame`, `the frame of a ${what}`, `a light frame for the ${what}`)
  assert.deepEqual(FOR.filter(o => ['frame', 'cover', 'post'].includes(on(o)!)), [])
  const HOME = ['a frame', 'a strong frame of sticks', 'a frame for a shelter', 'the frame of my lean-to', 'a frame that carries a roof of reeds', 'a frame for a roof over my head', 'a wooden frame to sleep under', 'a frame against the rain']
  assert.deepEqual(HOME.filter(o => !shelterFrame(o)), [])
  assert.deepEqual(HOME.filter(o => meant('lean', { stick: 6, pole: 1 }, o, '', NONE) !== 'frame'), [])
})
test('words with fish make a trap only when it catches them', () => {
  const makes = (idea: string) => meant('weave', { reed: 8, vine: 3 }, idea, '', { ...NONE, water: true })
  for (const o of ['a flat frame for carrying fish', 'something to hold the fish over the fire', 'a tray for my fish', 'a mat to lay the fish on', 'a cover for the dried fish', 'a wrap for one fish']) assert.notEqual(makes(o), 'fish trap', o)
  for (const o of ['a fish trap', 'a trap', 'a trap for fish', 'a cage that holds fish', 'something to catch fish in the stream', 'a funnel where fish swim in']) assert.equal(makes(o), 'fish trap', o)
})
test('a pole along the top of the shelter belongs to the shelter, and one for a house is a post', () => {
  const lean = (idea: string, on: string, near = {}) => meant('lean', { pole: 1 }, idea, on, { ...NONE, frame: true, ...near })
  for (const [idea, on] of [['the long pole leans along the top beam of the shelter, under the vine', 'top beam of the shelter'], ['a pole along the top beam', 'shelter'], ['a stronger top beam', 'row of leaning sticks']]) assert.equal(lean(idea!, on!), 'frame', `${idea} / ${on}`)
  assert.equal(lean('the corner post of my house', ''), 'post')
})
test('open earth is a garden only when he says so', () => {
  const dig = (idea: string, on = '') => meant('dig', {}, idea, on, NONE)
  for (const o of ['', 'a bare patch', 'see what is under the grass', 'a small tree, to carry it home', 'a flat floor', 'a place for the fire', 'dark earth', 'soft soil for the wall', 'the lid of the box']) assert.notEqual(dig(o), 'garden bed', o)
  for (const o of ['a garden', 'a bed for the seeds', 'to plant carrots', 'where vegetables grow']) assert.equal(dig(o), 'garden bed', o)
  assert.equal(dig('loosen the earth', 'garden bed'), 'garden bed')
})
test('the name of a thing of his own has the thing in it, and never ends with how it looks', () => {
  const bad: string[] = []
  for (const look of ['', 'flat ', 'small round ', 'long ', 'strong ']) for (const made of ['', 'woven ', 'bent ', 'tied ', 'pressed ']) for (const noun of ['tray', 'sieve', 'kite', 'mask', 'wheel']) for (const after of ['', ' where roots can dry', ' woven from grass', ', tied tight', ' bound with vine']) {
    const o = wished(`a ${look}${made}${noun}${after}`)
    if (!o?.sure || !o.name.endsWith(noun)) bad.push(`a ${look}${made}${noun}${after}: ${o?.name}`)
  }
  assert.deepEqual(bad, [])
  for (const o of ['to warm my paws', 'to boil water', 'something flat', 'flat', 'woven', 'a flat thing']) assert(!wished(o)?.sure, o)
})
test('home, shelter, roof and bed are the ones that he lives in, also when one that he only began is nearer', async t => {
  const { s, act, stand, whole, begun, w } = two(t), from = [s.x, s.z] as const, near = (h: { x: number; z: number }) => Math.hypot(h.x - s.x, h.z - s.z)
  assert(near(begun) < near(whole))
  for (const target of ['home', 'my home', 'shelter', 'my shelter', 'the shelter', 'roof', 'my roof', 'bed', 'my bed', 'my hut', 'the shelter with my bed', 'shelter with the roof']) { stand(from); const { says } = await act('walk_to', { target }); assert(near(whole) < near(begun), `${target}: ${says}`); assert.doesNotMatch(says, /the my/) }
  for (const target of ['the shelter that I began', 'my unfinished shelter', 'the other shelter']) { stand(outOf(whole, 0, 2)); const { says } = await act('walk_to', { target }); assert(near(begun) < near(whole), target); if (!/other/.test(target)) assert.match(says, /the shelter that you began/) }
  stand(from); assert(!presentOf(w).some(l => /at your shelter/.test(l)), presentOf(w).join('\n'))
})
test('he sleeps in the bed under his roof when it is near enough, and not on the old mat in the open', async t => {
  const { s, w, bed, clock } = two(t); Object.assign(s, { woke: w.now() - 20 * HOUR }); const says = w.sleep(true)
  assert.match(says, /^You walked to the bed of long grass/); await clock.run(clock.now() + HOUR / 2, () => s.activity.kind === 'idle'); w.sleep(true)
  assert.equal((s.activity as { on?: string }).on, bed.id)
})
test('his mat comes to lie in the shelter that he names, and never outside it without a word that he can use', async t => {
  for (const on of ['shelter', 'under the roof', 'in the shelter', 'in my shelter', 'home']) for (const d of [1.7, 6]) {
    const { s, w, stand, act } = his(t), h = shelter(w), mat = thing(w, 'bed of leaves', { x: h.x, z: h.z, turn: 0 }, { name: 'mat of long grass', held: true }); s.holding = mat.id; w.changed(); stand(outOf(h, 0, d))
    const { says } = await act('put_down', { what: 'mat', on }), b = s.built.find(o => o.id === mat.id)!
    assert(!b.held && homeAt(s.built, b.x, b.z)?.id === h.id, `${on} ${d}: ${says}`); w.stop()
  }
})
test('he goes to what he looks at when he cannot see into it from where he stands, and to stones on which he lays something', async t => {
  const { s, w, stand, act } = his(t), src = SOURCES.find(o => o.what === 'flat stone')!, p = [src.at[0] + 5, src.at[1]] as const
  stand(p); s.carry = { herbs: { n: 2, old: 0, wet: 0 } }; const { says } = await act('put_down', { what: 'herbs', on: 'flat stones' })
  assert.doesNotMatch(says, /^There is no/); assert(!s.carry.herbs, says)
  const water = waterNear(...LAND.at, 60)!; thing(w, 'fish trap', { x: water[0], z: water[1], turn: 0 }); w.changed()
  const back = Math.hypot(LAND.at[0] - water[0], LAND.at[1] - water[1]), k = 6 / back; stand([water[0] + (LAND.at[0] - water[0]) * k, water[1] + (LAND.at[1] - water[1]) * k])
  assert.doesNotMatch((await act('look_at', { target: 'fish trap' })).says, /cannot see into it/)
})
test('flint, a second stone and something fine give a fire, whatever he wants it for, but not when he names another thing', t => {
  const { s, w, stand } = his(t), p = spot(12, 1, 2.2), tries = (idea?: string) => { stand(p); Object.assign(s, { carry: { flint: { n: 1, old: 0, wet: 0 }, stone: { n: 1, old: 0, wet: 0 }, grass: { n: 3, old: 0, wet: 0 }, stick: { n: 5, old: 0, wet: 0 } }, fires: [], heaps: [] }); return w.making.tries.attempt({ action: 'hit', things: ['1 dark smooth stone', '1 stone', '3 bunches of long grass'], ...(idea && { idea }) }) }
  for (const o of ['to cook my fish', 'to dry my herbs', 'warmth to sleep by', 'to boil water', 'to keep the animals away', 'to warm my paws', 'light for the night', undefined]) assert.match(tries(o), /spark|flame|red|smoke/i, o)
  for (const o of ['a sharp edge', 'a flute', 'only the sound, no fire', 'to make the grass soft']) assert.doesNotMatch(tries(o), /spark|flame|smoke/i, o)
})
test('under a roof that leaks he hears that the rain comes through it', t => {
  const { s, w, stand } = his(t, WET), h = shelter(w); s.built = s.built.map((b): Built => (b.what === 'cover' ? { ...b, wear: 0.7 } : b)); w.changed(); stand([h.x, h.z]); heap(w, { flint: 1, stone: 1, grass: 3, stick: 5 })
  assert.match(w.making.tries.attempt({ action: 'hit', things: ['1 dark smooth stone', '1 stone', '3 bunches of long grass', '5 sticks'], idea: 'a fire' }), /rain comes through your roof|leaves of your roof/)
})
test('earth on the coals for the night keeps them, and earth on the flames ends them', t => {
  const { s, w, stand } = his(t), p = spot(12, 1, 2.2), burns = (action: string, idea?: string, on = 'fire') => { stand(p); fire(w); const o = quench(s, w.now(), { action, things: ['earth'], on, ...(idea && { idea }) }); return o && s.fires[0]!.until > w.now() ? 'burns' : o ? 'out' : '' }
  for (const [act, idea] of [['spread', 'cover the embers for the night'], ['press', 'so that it glows until morning'], ['cover', 'keep the coals red'], ['put', 'the fire must live until morning'], ['dig', 'cover the coals with earth']]) assert.equal(burns(act!, idea), 'burns', idea)
  assert.equal(burns('put', undefined, 'embers'), 'burns')
  for (const [act, idea] of [['spread', undefined], ['put', 'put the fire out'], ['smother', 'no fire at night'], ['throw', 'so it goes out before I sleep']]) assert.equal(burns(act!, idea), 'out', `${act} ${idea}`)
})
test('a trap where fish live catches no less than one in empty water', () => {
  const src = SOURCES.find(o => o.what === 'fish')!.at
  let empty: readonly [number, number] | undefined
  for (let r = 5; r < 60 && !empty; r++) for (let a = 0; a < 6.28 && !empty; a += 0.2) { const p = waterNear(LAND.at[0] + r * Math.cos(a), LAND.at[1] + r * Math.sin(a), 1); if (p && !sourcesNear(p, 4).some(o => o.what === 'fish')) empty = p }
  const catches = (p: readonly [number, number]) => {
    let n = 0
    for (let k = 0; k < 12; k++) {
      let now = DRY + k * 7 * HOUR
      const s = { ...structuredClone({ born: DRY }), taken: {}, heaps: [], built: [{ id: `b${k}`, what: 'fish trap', name: 'fish trap', x: p[0], z: p[1], turn: 0, at: now, left: 0, work: 2, wear: 0, mix: {}, craft: 0.5 }], activity: { kind: 'idle' } } as unknown as State, f = new Fishing({ body: { state: s, now: () => now } } as never)
      for (let h = 0; h < 14 * 24; h++) { now += HOUR; f.tick(); n += s.heaps[0]?.has.fish?.n ?? 0; s.heaps = [] }
    }
    return n
  }
  assert(catches(src) >= catches(empty!), `${catches(src)} ${catches(empty!)}`)
})
test('what began to grow stays when he takes the rest: who picks often gets as much as who waits, and never more than the land has', () => {
  const life = { born: DRY }
  for (const what of ['herbs', 'roots', 'berries', 'stick'] as const) {
    const src = SOURCES.find(o => o.what === what)
    if (!src) continue
    const got = (every: number) => { let taken: Taken = {}, n = 0; for (let t = DRY; t < DRY + 20 * DAY; t += every * HOUR) { const o = take(src.id, 99, taken, t, life); n += o.got; taken = o.taken; assert.equal(amountAt(src.id, taken, t, life), 0) } return n }
    const all = [2, 12, 24].map(got), most = amountAt(src.id, {}, DRY, life) + (20 * KINDS[what].most) / KINDS[what].back
    assert(Math.max(...all) - Math.min(...all) <= KINDS[what].most, `${what} ${all}`); assert(Math.max(...all) <= most + 1, `${what} ${all} ${most}`)
  }
})

test('the shelter that he began is the one without a roof, and never a post beside his home', async t => {
  const { w, s, stand, act, whole, begun } = two(t)
  thing(w, 'post', { x: whole.x + 3, z: whole.z + 3, turn: 0 }, { site: `s${++s.made}`, side: 'front left' }, 0.3); w.changed()
  const at = (name: string) => { const p = w.place(name); return p && (p.at[0] === begun.x && p.at[1] === begun.z ? 'begun' : p.at[0] === whole.x && p.at[1] === whole.z ? 'whole' : 'post') }
  stand(outOf(whole, 0, 2.2))
  for (const o of ['the shelter that I began', 'my unfinished shelter', 'the shelter that you began', 'the other shelter']) assert.equal(at(o), 'begun', o)
  assert.equal(at('the house that I began'), 'post'); assert.equal(at('shelter'), 'whole'); assert.equal(at('home'), 'whole')
  s.built = s.built.filter(b => b.site === begun.parts[0]!.site); w.changed(); stand(outOf(begun, 0, 6))
  assert.equal(at('the shelter that you began'), 'begun', 'he hears these words, so he can walk to it'); assert.match((await act('walk_to', { target: 'the shelter that you began' })).says, /^You walked to/)
})
test('no home without a roof is "your shelter", and what he brings home does not stay in it while he has a better one', async t => {
  const { s, stand, act, holds, whole, begun, mat } = two(t), by = (h: typeof whole) => s.heaps.some(o => o.has.herbs && homeAt(s.built, o.x, o.z)?.id === h.id)
  for (const on of ['home', 'shelter', 'in the shelter']) {
    s.heaps = []; stand(outOf(begun, 0, 0.9)); holds({ herbs: 3 }); const { says } = await act('put_down', { what: 'herbs', on }); assert(!by(begun), `${on}: ${says}`); assert(by(whole) || /You still hold/.test(says), says)
  }
  holds({})
  for (const on of ['home', 'shelter']) { s.built = s.built.map(b => (b.id === mat.id ? { ...b, held: true as const } : b)); s.holding = mat.id; stand(outOf(begun, 0, 0.9)); const { says } = await act('put_down', { on }), m = s.built.find(b => b.id === mat.id)!; assert(m.held || homeAt(s.built, m.x, m.z)?.id === whole.id, `${on}: ${says}`); assert.doesNotMatch(says, /in your shelter now/) }
  s.built = s.built.map(b => (b.id === mat.id ? { ...b, held: true as const } : b)); s.holding = mat.id; stand(outOf(begun, 0, 0.9)); assert.match((await act('put_down', { on: 'the shelter that I began' })).says, /lies in the shelter that you began now/)
  s.built = s.built.filter(b => b.site === begun.parts[0]!.site); s.heaps = []; stand(outOf(begun, 0, 0.9)); holds({ herbs: 3 }); assert.match((await act('put_down', { what: 'herbs', on: 'home' })).says, /in the shelter that you began now/); assert(by(begun))
})
test('herbs for the row of leaning sticks do not go to loose sticks', async t => {
  const { w, s, stand, act, holds, whole } = two(t), [x, z] = outOf(whole, 0, 8); heap(w, { stick: 5 }); s.heaps = s.heaps.map(h => ({ ...h, x, z })); stand(outOf(whole, 0, 6.5)); holds({ herbs: 3 })
  for (const on of ['row of leaning sticks', 'the row of leaning sticks', 'my leaning sticks']) { const { says } = await act('put_down', { what: 'herbs', on }); assert.doesNotMatch(says, /walked to the sticks|next to the sticks/, says); assert(!s.heaps.some(h => h.has.herbs && h.has.stick), says); holds({ herbs: 3 }); s.heaps = s.heaps.filter(h => h.has.stick); stand(outOf(whole, 0, 6.5)) }
})
test('only the stuff itself is loose stuff', () => {
  for (const o of ['the sticks', 'a pile of stones', 'flat stones', 'bunch of long grass', 'the stones by the stream']) assert(isLoose(o), o)
  for (const o of ['row of leaning sticks', 'leaning sticks', 'a row of sticks', 'mat of long grass', 'the roof of leaves']) assert(!isLoose(o), o)
})
test('words for stones, fires and earth that have one clear meaning', () => {
  const flint: Have = { flint: 1, stone: 1, grass: 2 }
  for (const o of ['a cutting tool', 'something to cut with', 'to cut fish', 'a piece that cuts', 'a thin piece', 'to scrape bark', 'break it']) { assert(!strikesFire('hit', flint, o), o); if (/cut/.test(o)) assert.equal(meant('hit', flint, o, '', NONE), 'sharp stone', o) }
  for (const o of ['', 'warm sparks', 'a spark that catches']) assert(strikesFire('hit', flint, o), o)
  const s = { x: 0, z: 0, fires: [{ id: 'f', x: 0.5, z: 0, until: 9e9 }], heaps: [], built: [], items: [], carry: {} }, ends = (idea: string, action = 'spread') => { const o = { ...s, fires: [...s.fires] } as unknown as State, q = quench(o, 1, { action, things: ['earth'], on: 'fire', idea }); return !!q && !/stay red/.test(q.says) }
  for (const o of ['end the fire', 'smother the coals', 'kill the embers']) assert(ends(o), o)
  for (const o of ['keep the fire alive', 'not to kill the embers', 'keep the embers until the morning']) assert(!ends(o), o)
  for (const o of ['turn the soil', 'loosen the soil', 'a patch for roots', 'a place for my carrots', 'a row for beans', 'put the herbs in the ground']) assert.equal(meant('dig', { stick: 1 }, o, '', NONE), 'garden bed', o)
  for (const o of ['a bare patch of earth for a fire', 'a bare patch', 'a clear area']) { assert.notEqual(meant('dig', { stick: 1 }, o, '', NONE), 'garden bed', o); assert(!wished(o)?.sure, `${o} is no thing`) }
  assert.notEqual(meant('dig', { stick: 1 }, 'a cool place for the roots to keep', '', NONE), 'garden bed')
})
