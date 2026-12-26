/** How he looks for food (src/server/forage.ts): what he comes upon, a long walk that new food ends, the way along the water, and what he knows of food when he is hungry. Only with "sense". */
import { at as free, LAND, settle, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { cameUpon, FAR_WALK, howFills, knowsFood, SHORT_WALK, untilFood } from '../src/server/forage.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import { MOST_LINES, presentOf } from '../src/server/present.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { fill, form } from '../src/shared/craft.ts'
import { BANNED, setGrow } from '../src/shared/grow.ts'
import { blocked, canReach, findPath, waterNear, type Pt } from '../src/shared/land.ts'
import { across } from '../src/shared/play.ts'
import { amountAt, sourcesNear, type Source } from '../src/shared/nature.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { bankAlong, bankHere, freshSeen } from '../src/shared/seen.ts'

const BORN = (() => { let t = Date.UTC(2027, 0, 1); while ([10, 11, 12, 13, 14].some(h => rainAt(t + 8 * DAY + h * HOUR, { born: t }))) t += DAY; return t })(), NOON = BORN + 8 * DAY + until(11, BORN)
const ON = ['drive', 'needs', 'pace', 'sense'] as const, NEVER = /\d|\b(should|must|need to|have to|you can|try to|better|metres?)\b/i
function world(t: TestContext, food: number, grow: readonly (typeof ON)[number][] = ON) {
  setGrow(grow); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON }); t.mock.method(Math, 'random', () => 0.5)
  const dir = mkdtempSync(join(tmpdir(), 'ai-forage-')), w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { born: BORN, woke: NOON, relieved: NOON, washed: NOON, items: [], built: [], news: [], seen: freshSeen(), known: { 'well roots': 1, 'well herbs': 1, 'well fish': 1, 'ill fish': 1 }, activity: { kind: 'idle' } })
  w.state.body = { ...w.state.body, at: NOON, food, water: 80, warm: 80, health: 90, wet: 0, fear: 0 }
  return w
}
const CAN = canReach(LAND.at), far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]), here = (w: World): Pt => [w.state.x, w.state.z], says = (w: World) => w.describe(true)
/** A straight free way that goes past roots or herbs, with nothing else to eat before them. */
function way(w: World, long: number): { from: Pt; turn: number; food: Source; past: number } {
  for (const food of sourcesNear(LAND.at, 110).filter(o => (o.what === 'roots' || o.what === 'herbs') && amountAt(o, {}, NOON, w.state) > 0)) for (let k = 0; k < 24; k++) for (const past of [12, 6]) {
    const a = k * 0.2618, side = 2, from: Pt = [food.at[0] - Math.sin(a) * past + Math.cos(a) * side, food.at[1] - Math.cos(a) * past - Math.sin(a) * side], to: Pt = [from[0] + Math.sin(a) * long, from[1] + Math.cos(a) * long]
    if (blocked(...from) || blocked(...to) || !CAN(from) || findPath(from, to).length !== 2) continue
    w.state.x = from[0]; w.state.z = from[1]; w.state.heading = a
    const cut = untilFood({ ...w.state, body: { ...w.state.body, food: 20 } }, [from, to], NOON)
    if (cut && far(cut.at(-1)!, from) > 2 && far(cut.at(-1)!, from) < long - 4) return { from, turn: a, food, past }
  }
  throw new Error('no way past food')
}
const go = (w: World, o: { from: Pt; turn: number }) => { Object.assign(w.state, { x: o.from[0], z: o.from[1], heading: o.turn, activity: { kind: 'idle' }, seen: freshSeen() }) }

/** A spot in running or still water that he can reach from its edge. */
const BANK = (w: World): Pt => { for (let r = 12; r < 60; r += 2) for (let i = 0; i < 24; i++) { const p: Pt = [LAND.at[0] + r * Math.cos(i * 0.262), LAND.at[1] + r * Math.sin(i * 0.262)], at = blocked(...p) ? null : waterNear(...p, 1); if (at && CAN(p) && w) return [at[0], at[1]] } throw new Error('no water') }

test('a walk tells the food that he passes, once, and nothing without the switch', t => {
  const w = world(t, 80), o = way(w, 18); go(w, o); w.walk(0, 18); settle(t, w)
  const line = says(w).split('\n').find(l => l.startsWith('On the way'))!; t.diagnostic(line)
  assert.match(line, /^On the way you came upon .*(roots|herbs) \((beside you|close|a few steps away|not far|some way off), .*\)\.$/); assert.doesNotMatch(line, NEVER)
  assert(far(here(w), o.from) > 17, 'he is not hungry, and a short walk has its own goal'); w.told()
  go(w, o); w.state.seen = { ...freshSeen(), things: Object.fromEntries(sourcesNear(here(w), 40).map(s => [s.id, amountAt(s, {}, w.now(), w.state)])) }; w.walk(0, 18); settle(t, w); assert.doesNotMatch(says(w), /On the way/, 'he knew it')
  setGrow(['drive', 'needs', 'pace']); go(w, o); w.walk(0, 18); settle(t, w); assert.doesNotMatch(says(w), /On the way/)
})
test('a hungry one stops on a long walk where new food comes in sight, and a full one goes on', t => {
  const w = world(t, 20), o = way(w, 30); go(w, o)
  assert.equal(w.walk(0, 30), 'You walked until new food came in sight.'); settle(t, w)
  assert(far(here(w), o.from) < 27); assert.match(says(w), /^On the way you came upon /m); assert(Object.values(w.state.seen.things).some(n => n > 0)); w.told()
  w.state.body.food = 80; go(w, o); assert.equal(w.walk(0, 30), 'You walked to another spot.'); settle(t, w); assert(far(here(w), o.from) > 28)
  assert(FAR_WALK > SHORT_WALK); setGrow(['drive', 'needs', 'pace']); w.state.body.food = 20; go(w, o); w.walk(0, 30); settle(t, w); assert(Math.abs(far(here(w), o.from) - SHORT_WALK) < 0.5, 'as before')
})
test('along the water he goes on until food comes in sight, or for a long way', t => {
  const w = world(t, 80); let bank: ReturnType<typeof bankHere>
  for (let r = 10; r < 150 && !bank; r += 4) for (let i = 0; i < 40 && !bank; i++) {
    const p: Pt = [LAND.at[0] + r * Math.cos(i * 0.157), LAND.at[1] + r * Math.sin(i * 0.157)], at = blocked(...p) ? null : waterNear(...p, 1)
    if (!at || !across(...at) || !CAN(p)) continue
    Object.assign(w.state, { x: p[0], z: p[1], seen: freshSeen() })
    const b = bankHere(w.state), one = b && bankAlong(w.state, b, 1); if (one && bankAlong(w.state, one, 1)) bank = b
  }
  const from = here(w), first = bankAlong(w.state, bank!, 1)!.stand, length = () => { const a = w.state.activity; return a.kind === 'walk' ? a.path.slice(1).reduce((n, p, i) => n + far(p, a.path[i]!), 0) : 0 }
  assert.equal(w.walkTo('further down the stream'), 'You walked to a place further down the stream.'); const long = length(); settle(t, w); assert(far(here(w), first) > 6, 'further than one piece')
  setGrow(['drive', 'needs', 'pace']); Object.assign(w.state, { x: from[0], z: from[1], activity: { kind: 'idle' } }); w.walkTo('further down the stream'); assert(length() < long - 6)
})
test('when he is hungry he knows where he saw food, what he emptied and when, how much land he has not seen, and what fills him', t => {
  const w = world(t, 20), h = shelter(w), roots = sourcesNear([h.x, h.z], 60).filter(o => o.what === 'roots' && Math.hypot(o.at[0] - h.x, o.at[1] - h.z) < 45), herbs = sourcesNear([h.x, h.z], 60).find(o => o.what === 'herbs')!
  assert(roots.length > 1); Object.assign(w.state, { x: h.x, z: h.z }); w.state.heaps = [{ id: 'h900', x: h.x + 0.3, z: h.z, has: { fish: { n: 2, old: 0, wet: 0 }, herbs: { n: 3, old: 0, wet: 0 } } }]
  w.state.taken = Object.fromEntries(roots.map((o, i) => [o.id, { at: NOON - (i ? 1 : 3) * DAY, left: -9 }])); w.state.seen = { ...freshSeen(), things: { ...Object.fromEntries(roots.map(o => [o.id, 0])), [herbs.id]: 4 } }
  w.describe(true); const all = presentOf(w), text = all.join('\n'); t.diagnostic(text)
  assert.match(text, /You know of herbs that grow [^.]*\. The places where you took roots were empty when you last looked\. At one of them, [^.]*, you last took some three days ago\./); assert.match(text, /You have seen little of the land further off (to your (left|right)|behind you|in front of you)\./)
  assert.match(text, /Fish fill you well and herbs hardly fill you\. It takes many bunches of herbs to feel as full as after one fish\./)
  for (const l of all) { assert.doesNotMatch(l, NEVER); assert.doesNotMatch(l, BANNED) }
  assert.doesNotMatch(text, /mushroom|berries|nuts/, 'what he has not seen or does not know as food he does not hear of')
  w.state.body.food = 90; w.describe(true); assert.doesNotMatch(presentOf(w).join('\n'), /You know of|seen little|fill you/, 'a full one does not think of it')
})
test('how food fills him he knows only of what he ate', () => {
  const s = { known: { 'well herbs': 1 } } as unknown as World['state']
  assert.equal(howFills(s, ['fish', 'herbs']), 'Herbs hardly fill you.'); assert.equal(howFills(s, ['fish']), undefined)
  assert.equal(howFills({ ...s, known: { 'well roots': 1, 'ate dried herbs': 1 } } as typeof s, ['roots', 'dried herbs']), 'Roots fill you a little and herbs hardly fill you.')
})
test('his acts say how far he can go and that the water shows a way, only with the switch', t => {
  const w = world(t, 60), text = () => JSON.stringify(toolsFor(w).filter(o => o.name === 'walk' || o.name === 'walk_to'))
  assert.match(text(), /up to 60/); assert.match(text(), /further up the stream/); assert.match(text(), /you stop where new food comes in sight/)
  setGrow(['drive', 'needs', 'pace']); assert.match(text(), /up to 20/); assert.doesNotMatch(text(), /further up the stream|comes in sight/)
})

test('a side of the land where he has gone is not named again', t => {
  const w = world(t, 20), says_ = () => /further off (.*)\.$/.exec(knowsFood(w.state, w.now(), { tried: w.tried }) ?? '')?.[1], heard: string[] = []; Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1] })
  for (let i = 0; i < 8; i++) { // he goes there, sees nothing, and is back at the same spot, turned as before
    const side = says_(); if (!side) break
    heard.push(side); w.state.seen = freshSeen(); const { heading } = w.state; w.walk({ 'in front of you': 0, 'behind you': 180, 'to your left': -90, 'to your right': 90 }[side]!, 60); settle(t, w)
    Object.assign(w.state, { x: LAND.at[0], z: LAND.at[1], heading, seen: freshSeen(), activity: { kind: 'idle' } })
  }
  t.diagnostic(heard.join(', ')); assert(heard.length > 0 && heard.length < 5); assert.equal(new Set(heard).size, heard.length)
  const worn = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(k => [`${Math.floor(LAND.at[0] + 45 * Math.sin(k * 0.785))},${Math.floor(LAND.at[1] + 45 * Math.cos(k * 0.785))}`, 0.04]))
  assert.doesNotMatch(knowsFood(w.state, w.now(), { worn }) ?? '', /seen little/, 'his feet have been on each side')
})
test('the side is counted as he hears it: what he has seen on his left is not little because one part of it is new', t => {
  const w = world(t, 20), s = w.state; Object.assign(s, { x: LAND.at[0], z: LAND.at[1], heading: 0 }) // left is the east
  const all = sourcesNear(here(w), 70), turn = (o: Source) => Math.atan2(o.at[0] - s.x, o.at[1] - s.z)
  s.seen = { ...freshSeen(), things: Object.fromEntries(all.filter(o => Math.abs(turn(o) - Math.PI / 2) > 0.4).map(o => [o.id, 1])) }
  assert.doesNotMatch(knowsFood(s, w.now()) ?? '', /seen little/)
})
test('hungry and near a fire, no line about food is cut away', t => {
  const w = world(t, 17), h = shelter(w), s = w.state, half = free(8, 3, 1.5), away = free(-26, -8)
  thing(w, 'drying rack', { ...half, turn: 0 }, { mix: fill(form('drying rack'), { stick: 3 }).mix }, 0.3); const b = BANK(w); thing(w, 'fish trap', { x: b[0], z: b[1], turn: 0 })
  Object.assign(s, { x: half.x, z: half.z + 1 }); s.fires = [{ id: 'f900', x: half.x + 1.5, z: half.z + 1, until: NOON + 3 * HOUR, wood: 2 } as never]; s.carry = { stick: { n: 8, old: 0, wet: 0 } }
  s.heaps = [{ id: 'h901', ...away, has: { herbs: { n: 4, old: 0, wet: 0 } } }, { id: 'h902', x: h.x + 0.3, z: h.z, has: { fish: { n: 1, old: 0, wet: 0 } } }]
  const herbs = sourcesNear([h.x, h.z], 60).find(o => o.what === 'herbs')!; s.seen = { ...freshSeen(), things: { [herbs.id]: 4 } }
  for (const p of [away, h, { x: half.x, z: half.z + 1 }]) { Object.assign(w.state, { x: p.x, z: p.z }); w.describe(true) }
  const all = presentOf(w), text = all.join('\n'); t.diagnostic(text); assert(all.length <= MOST_LINES)
  assert.match(text, /fire/i); assert.match(text, /^Four bunches of herbs lie /m); assert.doesNotMatch(text, /You know of herbs/, 'the same food only once')
})
test('a voice ends a long walk after some steps, and a short one goes on', t => {
  const w = world(t, 80), o = way(w, 50); go(w, o); w.walk(0, 50); t.mock.timers.tick(20_000); w.hear('Hello Kåre', 'Anna'); settle(t, w)
  const d = far(here(w), o.from); assert(d > 8 && d < 16, `${d}`); assert.match(says(w), /^You heard a voice, and you stopped on the way\./m); assert.match(says(w), /Hello/); w.told()
  go(w, o); w.walk(0, 18); t.mock.timers.tick(10_000); w.hear('Hello', 'Anna'); settle(t, w); assert(far(here(w), o.from) > 17); w.told()
  go(w, o); w.goTo([o.from[0] + Math.sin(o.turn) * 50, o.from[1] + Math.cos(o.turn) * 50], 'the hill'); t.mock.timers.tick(20_000); w.hear('Hello', 'Anna'); settle(t, w); assert(far(here(w), o.from) < 16); assert.match(says(w), /stopped on the way to the hill/)
})
test('only what he ate and was well after is food for him', t => {
  const s = (known: Record<string, number>) => ({ known }) as unknown as World['state']
  assert.equal(howFills(s({ 'ill fish': 2, 'well herbs': 1 }), ['fish', 'herbs']), 'Herbs hardly fill you.'); assert.equal(howFills(s({ 'ill fish': 2, 'ate fish': 2 }), ['fish', 'herbs']), undefined); assert.match(howFills(s({ 'ill fish': 2, 'ate fish': 3, 'well herbs': 1 }), ['fish', 'herbs'])!, /^Fish fill you well/)
  const w = world(t, 20), m = sourcesNear(LAND.at, 100).find(o => o.what === 'mushrooms')!; Object.assign(w.state, { x: m.at[0] + 3, z: m.at[1], known: { 'ill mushrooms': 1 }, seen: { ...freshSeen(), things: { [m.id]: 2 } } }); assert.doesNotMatch(knowsFood(w.state, w.now()) ?? '', /mushrooms/)
})
test('what grew again at a place that he had emptied has its own words', t => {
  const w = world(t, 20), o = way(w, 30); go(w, o); w.state.seen = { ...freshSeen(), things: { [o.food.id]: 0 } }; w.walk(0, 30); settle(t, w)
  assert.match(says(w), new RegExp(`On the way you came upon [^.]*${o.food.what} that grew again \\(`)); assert.match(cameUpon(w.state, { [o.food.id]: 'new' })!, new RegExp(`${o.food.what} \\(`))
})
test('on each long walk of a hungry one the food that comes in sight ends it, and he sees it then', t => {
  const w = world(t, 20); let n = 0, stopped = 0
  for (let k = 0; k < 40; k++) {
    const from = sourcesNear(LAND.at, 90)[k * 5]?.at; if (!from || blocked(...from) || !CAN([from[0], from[1]])) continue
    w.told(); w.state.body.food = 20; Object.assign(w.state, { x: from[0], z: from[1], heading: k * 1.7, activity: { kind: 'idle' }, seen: freshSeen(), relieved: w.now(), woke: w.now() })
    const until = w.walk(0, 60) === 'You walked until new food came in sight.'; if (w.state.activity.kind !== 'walk') continue
    settle(t, w); n++; if (until) stopped++
    const upon = /^On the way you came upon .*$/m.exec(says(w))?.[0] ?? ''
    if (until) assert.match(upon, /in front of you/, `walk ${k}: ${upon}`); assert.doesNotMatch(upon, /far from here/, `walk ${k}: ${upon}`)
  }
  t.diagnostic(`${stopped} of ${n}`); assert(n > 15 && stopped > 5)
})
test('what he came upon is not lost when he must go behind a tree', t => {
  const w = world(t, 80), o = way(w, 18); go(w, o); w.state.relieved = w.now() - 100 * HOUR; w.walk(0, 18); settle(t, w); settle(t, w)
  assert.match(says(w), /could not wait/); assert.match(says(w), /came upon/)
})
test('the little seen side does not lead him far from his home', t => {
  const w = world(t, 20), s = w.state; shelter(w); Object.assign(s, { x: LAND.at[0], z: LAND.at[1], heading: 0, seen: freshSeen() })
  const side = () => /further off (.*)\.$/.exec(knowsFood(s, w.now()) ?? '')?.[1], first = side(), way: Record<string, [number, number]> = { 'in front of you': [0, 1], 'behind you': [0, -1], 'to your left': [1, 0], 'to your right': [-1, 0] }
  assert(first && way[first]); const [x, z] = way[first]!
  s.built = s.built.map(b => ({ ...b, x: b.x - x * 110, z: b.z - z * 110 })) // his home lies 110 metres the other way
  s.seen = freshSeen(); assert.notEqual(side(), first)
})
