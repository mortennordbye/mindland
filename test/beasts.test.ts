import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { make as makingTool } from '../src/server/making-tools.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { animalSpots, hogAt } from '../src/shared/animals.ts'
import { batAt, beastAt, birdHouse, ducksAt, frogAt, hogletsAt, mudNest, natureOf, out, sleepsIn, swallowAt, titsAt, underNest, WALKERS, type Beast, type Walker } from '../src/shared/beasts.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { blocked, canReach, ground, height } from '../src/shared/land.ts'
import { seasonOf } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State, View } from '../src/shared/state.ts'
import { visible } from '../src/shared/visible.ts'
import { at, house, LAND, spot, thing } from './home.ts'

const MINUTE = 60_000 // real ones: an hour of his is 20 of them
const dir = () => mkdtempSync(join(tmpdir(), 'ai-beasts-'))
const BORN = Date.UTC(2026, 11, 23, 22) + 8 * HOUR // 8 in his morning
const pass = (t: TestContext, ms: number, step = MINUTE) => { for (let k = 0; k < ms; k += step) t.mock.timers.tick(Math.min(step, ms - k)) }
/** His state as it is at this moment: the world makes a new one now and then. */
const now = (w: World) => new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => Reflect.set(w.state, k, v) })
/** A world on this day of his year, at this hour, with all four animals. He has lived there for some time. */
function world(t: TestContext, day = 6, hour = 10, d = dir()) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: BORN + (hour - 8) * HOUR })
  const w = new World(d), s = now(w)
  s.seen = allSeen(); s.born -= day * DAY
  Object.assign(s.wild, { next: Infinity, told: { ...s.wild.told, [`it is ${seasonOf(w.now(), s)}`]: w.now() } })
  Object.assign(s.wild.hog, { until: w.now() + 30 * DAY })
  t.after(() => w.stop())
  pass(t, HOUR / 3)
  for (const k of WALKERS) if (k !== 'mouse') assert(s.wild.beasts!.all[k], `${k} lives here`)
  for (const b of Object.values(s.wild.beasts!.all)) Object.assign(b, { next: Infinity, until: w.now() + 30 * DAY, met: true, ...(b.up ? {} : { then: 'away', path: [b.den, b.den] }) })
  s.wild.beasts!.gift = Infinity
  Object.assign(s.body, { food: 90, water: 95, health: 100, sick: 0 }); s.wild.news = []; s.wild.noticed = []
  return w
}
const beast = (w: World, k: Walker): Beast => w.state.wild.beasts!.all[k]!
/** It thinks again now. */
const soon = (w: World, k: Walker, more: Partial<Beast> = {}) => { Object.assign(beast(w, k), { next: 0, until: w.now(), ...more }); w.wild.beasts.arm() }
const news = (w: World) => w.state.wild.news.map(n => n.text).join('\n')
const put = (w: World, id: string, name: string, x: number, z: number, more = {}) => { w.state.items = [...w.state.items.filter(i => i.id !== id), { id, name, x, z, mine: true, ...more }] }
const stand = (w: World, x: number, z: number) => Object.assign(w.state, { x, z })
const nest = (w: World) => w.state.wild.beasts!.nests.at(-1)!
const near = (w: World, x: number, z: number, d: number) => Math.hypot(w.state.x - x, w.state.z - z) < d
const until = (t: TestContext, ms: number, done: () => boolean) => { for (let k = 0; k < ms && !done(); k += 1000) t.mock.timers.tick(1000); return done() }

test('a magpie takes what shines and lies in the open. He sees which way it goes, or finds out later, and gets it back at the nest', t => {
  const w = world(t), s = now(w), [x, z] = spot(3, 3), n = nest(w)
  assert(canReach(LAND.at)(underNest(n)), 'he can walk to the nest')
  assert(Math.hypot(n.x - LAND.at[0], n.z - LAND.at[1]) > 15 && n.y > ground(n.x, n.z) + 0.8)
  // Before his eyes.
  put(w, 'shell', 'white shell', x, z); stand(w, x + 6, z)
  soon(w, 'magpie', { nature: 'bold' })
  assert(until(t, 40 * MINUTE, () => !s.items.some(i => i.id === 'shell')))
  assert.match(news(w), /^The magpie hops to the white shell, takes it in its beak and flies off with it, (straight ahead of you|away behind you|to your (left|right))/m)
  assert(until(t, 5 * MINUTE, () => n.has.some(i => i.id === 'shell')), 'it lies in the nest')
  // Not before his eyes: nothing is told, and nothing stands in his memory, until he comes to the spot.
  put(w, 'spoon', 'tin spoon', x, z); stand(w, x + 45, z); s.wild.news = []; s.events = []
  soon(w, 'magpie')
  assert(until(t, 40 * MINUTE, () => !s.items.some(i => i.id === 'spoon')))
  pass(t, 3 * MINUTE)
  assert(!/spoon|magpie/.test(news(w) + s.events.map(e => e.text).join()), 'he did not see it')
  stand(w, x + 1, z); s.wild.noticed = []
  assert(until(t, 3 * MINUTE, () => /spoon/.test(news(w))))
  assert.match(news(w), /The tin spoon is not where you laid it\. A black and white feather lies there\./)
  const feather = s.items.find(i => i.name === 'black and white feather')!
  assert(Math.hypot(feather.x - x, feather.z - z) < 0.01 && /feather/.test(JSON.stringify(w.lookAt('black and white feather'))))
  // At the nest.
  assert.equal(w.wild.beasts.tries('climb', 'tree nest'), 'There is no nest within reach.')
  n.seen = true; stand(w, ...underNest(n))
  assert.match(w.lookAt('nest'), /ball of sticks.*Something in it shines/)
  const says = makingTool(w, 'try', { action: 'climb up', things: [], on: 'tree', idea: 'to the nest' })
  assert.match(String(says), /white shell/); assert.match(String(says), /tin spoon/)
  assert.equal(n.has.length, 0)
  for (const id of ['shell', 'spoon']) { const i = s.items.find(o => o.id === id)!; assert(near(w, i.x, i.z, 1.3) && !blocked(i.x, i.z), `${id} is within his reach`) }
  assert.equal(s.activity.kind, 'try')
})

test('it leaves what lies on a shelf, in a house or in his paw, and it never fills its nest with his things', t => {
  const w = world(t), s = now(w), [x, z] = spot(3, 3), h = house(w)
  s.items = []
  put(w, 'ring', 'silver ring', x, z, { on: 'b1' }); put(w, 'bell', 'small bell', h.x, h.z); put(w, 'key', 'iron key', s.x, s.z); s.holding = 'key'; put(w, 'cone', 'pine cone', x, z)
  put(w, 'coin', 'old coin', x + 1, z, { mine: undefined, came: w.now() }) // he has not found this yet
  stand(w, x + 12, z)
  for (let i = 0; i < 12; i++) { soon(w, 'magpie'); pass(t, 5 * MINUTE) }
  assert.deepEqual(s.items.map(i => i.id).sort(), ['bell', 'coin', 'cone', 'key', 'ring'])
  nest(w).has = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, name: id, x: 0, z: 0, mine: true }))
  put(w, 'shell', 'white shell', x, z)
  for (let i = 0; i < 12; i++) { soon(w, 'magpie'); pass(t, 5 * MINUTE) }
  assert(s.items.some(i => i.id === 'shell'))
})

test('a magpie that trusts him brings something, and one that he frightened does not', t => {
  const w = world(t), s = now(w), b = beast(w, 'magpie'), n = nest(w)
  const [x, z] = spot(3, 3); stand(w, x, z)
  n.has = [{ id: 'spoon', name: 'tin spoon', x: 0, z: 0, mine: true }]
  s.items = s.items.filter(i => i.id !== 'spoon')
  s.wild.beasts!.gift = 0; soon(w, 'magpie', { trust: 20, next: Infinity }); pass(t, 5 * MINUTE)
  assert(!s.items.some(i => i.id === 'spoon'), 'it does not know him')
  soon(w, 'magpie', { trust: 70, bad: 9, next: Infinity }); pass(t, 5 * MINUTE)
  assert(!s.items.some(i => i.id === 'spoon'), 'it remembers what he did')
  soon(w, 'magpie', { bad: 0, next: Infinity })
  assert(until(t, 10 * MINUTE, () => s.items.some(i => i.id === 'spoon')))
  const i = s.items.find(o => o.id === 'spoon')!
  assert(near(w, i.x, i.z, 3.2))
  assert.match(news(w), /The magpie lands near you with something in its beak\. It lays the tin spoon that was gone on the ground/)
  assert(b.trust >= 70)
})

test('a fox takes one fish from the open ground in the evening, and never when he has little', t => {
  const w = world(t, 6, 19), s = now(w), [x, z] = spot(3, 3), lay = () => { s.heaps = [{ id: 'hf', x, z, has: { fish: { n: 4, old: 0, wet: 0 } } }, { id: 'hn', x: x + 1, z, has: { nuts: { n: 60, old: 0, wet: 0 } } }] }
  const b = beast(w, 'fox'), home = { then: 'away', job: 'home', path: [b.den, b.den] } as Partial<Beast>
  /** Does it set out for the food, in some evenings? */
  const comes = () => { let n = 0; for (let i = 0; i < 9; i++) { soon(w, 'fox', home); pass(t, 1000, 500); if (b.job === 'steal') n++ } Object.assign(b, home, { until: Infinity }); return n > 0 }
  stand(w, x + 12, z)
  // What keeps it off.
  lay(); s.fires = [{ id: 'f1', x: x + 3, z, until: w.now() + DAY, coal: 0 }]; assert(!comes(), 'a fire near the food'); s.fires = []
  lay(); s.heaps[0]!.in = thing(w, 'box', { x, z, turn: 0 }).id; assert(!comes(), 'a box'); s.built = []
  lay(); s.heaps[0]!.in = thing(w, 'drying rack', { x, z, turn: 0 }).id; assert(!comes(), 'it hangs too high'); s.built = []
  lay(); stand(w, x + 1.5, z); assert(!comes(), 'he stands beside it'); stand(w, x + 12, z)
  lay(); s.body.food = 30; assert(!comes(), 'he is hungry'); s.body.food = 90
  lay(); s.heaps[1]!.has.nuts!.n = 1; s.heaps[0]!.has.fish!.n = 1; assert(!comes(), 'nothing much would be left for him')
  lay(); s.body.sick = 0.5; assert(!comes(), 'he is ill'); s.body.sick = 0
  lay(); assert(comes(), 'food in the open, and he is not near')
})
test('the fox takes a fish before his eyes, he can drive it off, and then it lets the food fall and stays away', t => {
  const w = world(t, 6, 19), s = now(w), [x, z] = spot(3, 3), b = beast(w, 'fox')
  s.heaps = [{ id: 'hf', x, z, has: { fish: { n: 4, old: 0, wet: 0 } } }, { id: 'hn', x: x + 1, z, has: { nuts: { n: 60, old: 0, wet: 0 } } }]
  stand(w, x + 8, z); s.heading = -Math.PI / 2
  const health = s.body.health
  for (let i = 0; i < 20 && b.job !== 'steal'; i++) { soon(w, 'fox'); pass(t, 1000, 500) }
  assert.equal(b.job, 'steal')
  assert(until(t, 4 * MINUTE, () => !!b.mouth))
  assert.equal(s.heaps.find(h => h.id === 'hf')!.has.fish!.n, 3)
  assert.match(news(w), /The fox stands where your food lies, takes a fish in its mouth and runs away with it/)
  assert(s.body.health >= health - 1, 'it does nothing to him')
  // It is still on its way: a loud voice is too late when it runs. The next time it stands there with the food.
  pass(t, 4 * MINUTE)
  const p: [number, number] = [x + 2, z]
  Object.assign(b, { path: [p, [p[0] + 0.01, p[1]]], start: w.now() - 5000, then: 'look', job: 'visit', mouth: 'fish', until: w.now() + HOUR, bad: 0, next: 0 })
  w.wild.said('Go away!')
  assert.match(news(w), /The fox turns round and runs.*\. A fish falls out of its mouth and lies in the grass\./)
  assert(b.next > w.now() + DAY && b.bad === 1)
  assert(s.heaps.some(h => Math.hypot(h.x - p[0], h.z - p[1]) < 0.1 && h.has.fish?.n === 1))
})

test('a fox that he did not see leaves steps, and a fox that knows him lies down at a distance', t => {
  const w = world(t, 6, 19.2), s = now(w), [x, z] = spot(3, 3), b = beast(w, 'fox')
  s.heaps = [{ id: 'hf', x, z, has: { fish: { n: 1, old: 0, wet: 0 } } }, { id: 'hn', x: x + 1, z, has: { nuts: { n: 60, old: 0, wet: 0 } } }]
  stand(w, x + 40, z)
  for (let i = 0; i < 30 && b.job !== 'steal'; i++) { soon(w, 'fox'); pass(t, 1000, 500) }
  assert(until(t, 4 * MINUTE, () => !s.heaps.some(h => h.id === 'hf')))
  pass(t, 3 * MINUTE); assert(!/fox|fish/.test(news(w)))
  stand(w, x + 1, z); s.wild.noticed = []
  assert(until(t, 3 * MINUTE, () => /fish/.test(news(w))))
  assert.match(news(w), /The fish is not where you laid it\. The steps of an animal with narrow paws lie in the earth here/)
  s.heaps = []; soon(w, 'fox', { trust: 60 })
  for (let i = 0; i < 40 && b.job !== 'watch'; i++) { soon(w, 'fox', { trust: 60 }); pass(t, 1000, 500) }
  assert(until(t, 3 * MINUTE, () => beastAt(b, w.now()).does === 'sit'))
  const d = Math.hypot(beastAt(b, w.now()).x - s.x, beastAt(b, w.now()).z - s.z)
  assert(d > 4 && d < 11, String(d))
})

test('animals are small company and never take the place of a voice', t => {
  const w = world(t, 6, 19), s = now(w), b = beast(w, 'fox'), [x, z] = spot(3, 3)
  stand(w, x, z)
  Object.assign(b, { path: [[x + 5, z], [x + 5, z + 0.01]], start: 0, then: 'sit', job: 'watch', trust: 100, until: w.now() + 5 * DAY })
  s.body.company = 0
  for (let i = 0; i < 200; i++) w.wild.beasts.closeness(0.5)
  assert(s.body.company > 5 && s.body.company <= 27, String(s.body.company))
  b.trust = 0; b.gained = 0
  for (let i = 0; i < 200; i++) w.wild.beasts.closeness(0.5)
  assert(b.trust <= 9, 'it takes days')
})

test('a mouse eats a little of what lies open and nothing from a box', t => {
  const w = world(t, 8, 19.5), s = now(w), [x, z] = spot(3, 3)
  s.heaps = [{ id: 'hn', x, z, has: { nuts: { n: 40, old: 0, wet: 0 }, basket: { n: 1, old: 0, wet: 0 } } }]
  stand(w, x + 30, z)
  pass(t, HOUR / 2)
  assert(beast(w, 'mouse'), 'it comes when there is a store')
  for (let i = 0; i < 6; i++) { soon(w, 'mouse'); pass(t, 3 * MINUTE) }
  const n = s.heaps[0]!.has.nuts!.n
  assert(n < 40 && n >= 34, String(n))
  stand(w, x + 1, z); s.wild.noticed = []
  assert(until(t, 3 * MINUTE, () => /tooth marks/.test(news(w))))
  assert.match(news(w), /There are small tooth marks on some of the nuts in the basket/)
  s.heaps[0]!.in = thing(w, 'box', { x, z, turn: 0 }).id; stand(w, x + 30, z)
  for (let i = 0; i < 6; i++) { soon(w, 'mouse'); pass(t, 3 * MINUTE) }
  assert.equal(s.heaps[0]!.has.nuts!.n, n)
  // It climbs up to a shelf, and not to what hangs on a rack.
  for (const [what, less] of [['drying rack', false], ['shelf', true]] as const) {
    const b = thing(w, what, { x, z, turn: 0 }); s.heaps = [{ id: 'hn', x, z, in: b.id, has: { nuts: { n: 40, old: 0, wet: 0 } } }]
    for (let i = 0; i < 6; i++) { soon(w, 'mouse'); pass(t, 3 * MINUTE) }
    assert.equal(s.heaps[0]!.has.nuts!.n < 40, less, what); s.built = s.built.filter(o => o.id !== b.id)
  }
})

test('the squirrel hides nuts in the autumn. He can dig them up, and finds some in the spring', t => {
  const w = world(t, 27, 10), s = now(w), d = s.wild.beasts!, [x, z] = spot(3, 3)
  stand(w, x, z)
  for (let i = 0; i < 30 && !d.dug.length; i++) { soon(w, 'squirrel'); pass(t, MINUTE) }
  assert(d.dug.length, 'it hid some'); assert.match(news(w), /The squirrel digs a small hole .*, puts some nuts into it and pats the earth flat/)
  const o = d.dug[0]!; stand(w, o.x, o.z)
  assert.match(String(makingTool(w, 'try', { action: 'dig', things: [], where: 'where the squirrel was' })), /Some nuts lie under it/)
  assert(s.heaps.some(h => h.has.nuts && near(w, h.x, h.z, 0.1))); assert.equal(d.dug.length, 0)
  d.dug = [{ x, z, n: 3, at: w.now() - 20 * DAY, saw: true }]; s.activity = { kind: 'idle' }; stand(w, x + 1, z); s.born -= 24 * DAY; s.wild.noticed = []
  assert(until(t, 4 * MINUTE, () => /did not come back for it/.test(news(w))), news(w))
  assert(s.heaps.some(h => h.has.nuts?.n === 3)); assert.equal(d.dug.length, 0)
})

test('the hedgehog shows him its young in the summer, and sleeps in the winter in his heap of leaves', t => {
  const w = world(t, 18, 9), s = now(w), g = s.wild.hog, [x, z] = animalSpots().door
  stand(w, x + 2, z); if (blocked(s.x, s.z)) stand(w, ...spot(2, 2))
  Object.assign(g, { path: [[s.x + 2, s.z], [s.x + 2, s.z + 0.3]], start: w.now() - 1e4, then: 'sniff', until: w.now() + DAY, met: true, trust: 30 })
  pass(t, 3 * MINUTE); assert.equal(hogletsAt(s, w.now()).length, 0, 'it hides them')
  g.trust = 80; s.wild.noticed = []
  assert(until(t, 5 * MINUTE, () => /three small hedgehogs/.test(news(w))))
  assert.equal(hogletsAt(s, w.now()).length, 3)
  // Winter.
  const [lx, lz] = spot(4, 4); s.born -= 20 * DAY; s.heaps = [{ id: 'hl', x: lx, z: lz, has: { leaves: { n: 12, old: 0, wet: 0 } } }]
  Object.assign(g, { path: [[x, z], [x, z + 0.01]], start: 0, then: 'sniff', until: w.now() + 1000 }); stand(w, lx + 12, lz)
  assert(until(t, HOUR, () => !!sleepsIn(s, w.now())), JSON.stringify(s.wild.beasts!.hog))
  const lies = hogAt(g, w.now()); stand(w, lx + 1, lz); s.wild.noticed = []
  assert(until(t, 5 * MINUTE, () => /The leaves in your heap go up and down a little\. The hedgehog lies in them, rolled up, and sleeps\./.test(news(w))))
  w.walkTo('thick pines'); pass(t, 2 * MINUTE); Object.assign(s, { activity: { kind: 'idle' } })
  pass(t, 5 * HOUR); assert.deepEqual([hogAt(g, w.now()).x, hogAt(g, w.now()).z], [lies.x, lies.z], 'it sleeps on')
})

test('those that live by what he builds: small birds, a swallow, a bat, a frog and a duck, without jumps and the same for everybody', t => {
  const w = world(t, 5, 9), s = now(w), h = house(w), p = at(-6, 5), box = thing(w, 'bird house', { ...p, turn: 0.4 }), basin = thing(w, 'stone basin', { ...at(7, -3), turn: 0 }, { water: 0.8 })
  assert.equal(birdHouse(s, w.now()), undefined, 'it has to stand there for a day')
  box.at -= 2 * DAY
  const copy = JSON.parse(JSON.stringify(w.state)) as State, seen = { tits: 0, inside: 0, swallow: 0, bat: 0, frog: 0, basin: 0, duck: 0, young: 0 }
  const same = <T,>(f: (s: State, n: number) => T, n: number): T => { const o = f(s, n); assert.deepEqual(f(copy, n), o); return o }
  type P = { x: number; y?: number; z: number }
  const step = (a: P | null | undefined, b: P | null | undefined, most: number, what: string) => { if (a && b) assert(Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z) < most, `${what} jumps ${Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z)}`) }
  for (let day = 0; day < 20; day += 1.13) for (let k = 0; k < 900; k++) {
    const n = w.now() + day * DAY + k * 100 + (k > 450 ? 11 * HOUR : 0), m = n + 100
    const a = same(titsAt, n), b = titsAt(s, m)
    a.forEach((o, i) => { step(o, b[i], 1.6, 'a tit'); seen.tits++; if (o.inside) seen.inside++; assert(o.y > height(o.x, o.z) - 0.02) })
    const sw = same(swallowAt, n), bat = same(batAt, n); step(sw, swallowAt(s, m), 2.5, 'the swallow'); step(bat, batAt(s, m), 1.8, 'the bat')
    if (sw) { seen.swallow++; assert(sw.y > ground(sw.x, sw.z) + 0.4) } if (bat) { seen.bat++; assert(bat.y > ground(bat.x, bat.z) + 0.4) }
    const frog = same(frogAt, n); if (frog) { seen.frog++; if (frog.at === 'basin') { seen.basin++; assert(Math.hypot(frog.x - basin.x, frog.z - basin.z) < 0.5) } }
    const ducks = same(ducksAt, n), next = ducksAt(s, m); ducks.forEach((o, i) => step(o, next[i], 0.3, 'a duck')); if (ducks.length) seen.duck++; if (ducks.length > 1) seen.young++
  }
  for (const [k, n] of Object.entries(seen)) assert(n > 0, `${k} never came`)
  assert(mudNest(s, w.now() + 5 * DAY)); s.built = s.built.filter(b => b.what !== 'roof'); assert.equal(mudNest(s, w.now() + 5 * DAY), undefined, 'no roof, no nest')
  assert(h)
  s.built = [...s.built.filter(b => b !== box), box]; stand(w, p.x + 2, p.z); s.wild.noticed = []
  assert(until(t, 10 * MINUTE, () => /Two blue tits fly in and out of the .*bird house/.test(news(w))), news(w))
})

test('he gives one food and a name, a fast walk drives it off, and what he did stays for years, also for its young', t => {
  const d = dir(), w = world(t, 6, 10, d), s = now(w), b = beast(w, 'squirrel'), [x, z] = spot(3, 3)
  stand(w, x, z); s.carry = { nuts: { n: 5, old: 0, wet: 0 } }
  const [px, pz] = spot(6, 3)
  const sits = () => Object.assign(b, { path: [[px, pz], [px + 0.01, pz]], start: w.now() - 5000, then: 'look', job: 'visit', until: w.now() + HOUR, pace: 0.8 }); sits()
  assert.match(w.describe(), /Animals near you: .*squirrel \(/)
  assert.match(w.lookAt('squirrel'), /red-brown fur/)
  assert.match(w.wild.nameIt('squirrel', 'fox'), /cannot be its name/)
  assert.equal(w.wild.nameIt('squirrel', 'Pip'), 'The squirrel is Pip now.')
  assert.equal(w.wild.nameIt('mouse', 'Bo'), 'You have not seen a mouse yet.')
  b.nature = 'bold'
  assert.match(w.offer('Pip'), /You put the food on the grass\. Pip looks at it\./)
  assert(until(t, 4 * MINUTE, () => b.good === 1), 'it eats')
  assert(b.trust > 8)
  sits(); b.trust = 0; w.walkTo('Pip'); assert(until(t, MINUTE, () => ['run', 'climb', 'away'].includes(beastAt(b, w.now()).does)), 'it is afraid of a fast walk')
  let calls = 0; const after = w.clock.after; w.clock.after = (ms, f) => { calls++; return after.call(w.clock, ms, f) }; pass(t, 2 * MINUTE); assert(calls < 60, `${calls} timers`); w.clock.after = after
  s.activity = { kind: 'idle' }; Object.assign(b, { trust: 80, then: 'away', path: [b.den, b.den], job: 'home' })
  w.save(); w.stop()
  const later = new World(d), l = beast(later, 'squirrel'); t.after(() => later.stop())
  assert.equal(l.name, 'Pip'); assert.equal(l.trust, 80); assert.equal(l.good, 1)
  l.born -= 9 * 48 * DAY; pass(t, HOUR)
  const young = beast(later, 'squirrel')
  assert.equal(young.n, 2); assert.equal(young.trust, 32); assert.equal(young.name, null); assert.equal(young.after, 'Pip'); assert.notEqual(natureOf('squirrel', 2), natureOf('squirrel', 1))
  stand(later, x, z); Object.assign(young, { path: [[px, pz], [px + 0.01, pz]], start: 0, then: 'look', job: 'visit', until: later.now() + HOUR }); later.state.wild.noticed = []
  assert(until(t, 3 * MINUTE, () => /A young squirrel is .*You have not seen Pip for some days/.test(news(later))), news(later))
})

test('a window gets no trust and no secret, visitors hear only what can be seen, and an older life gets the animals', t => {
  const w = world(t), s = now(w)
  Object.assign(beast(w, 'fox'), { trust: 44, bad: 3 }); s.wild.beasts!.missed = [{ x: 0, z: 0, at: w.now(), text: 'gone', event: 'gone' }]
  const v = outside({ state: w.state } as View).state.wild.beasts!
  assert.equal(v.all.fox!.trust, 0); assert.equal(v.all.fox!.bad, 0); assert.deepEqual(v.missed, []); assert.equal(beast(w, 'fox').trust, 44)
  assert.equal(visible('Saw the magpie fly off with the tin spoon'), 'Saw the magpie fly off with the tin spoon')
  assert.equal(visible('Named the fox Red'), null)
  delete s.wild.beasts; pass(t, HOUR); assert(s.wild.beasts); assert.deepEqual(out(s, w.now()).filter(o => o.kind !== 'magpie'), [])
})

test('what the animals do is told in facts, never as advice, a number or a word of software', t => {
  const w = world(t, 10, 9), s = now(w), h = house(w), [x, z] = spot(3, 3), all = new Set<string>()
  thing(w, 'bird house', { ...at(-6, 5), turn: 0 }, { at: w.now() - 3 * DAY })
  for (let k = 0; k < 14 * 24; k++) {
    stand(w, x + (k % 5), z); Object.assign(s, { activity: { kind: 'idle' }, fires: [] }); Object.assign(s.body, { food: 90, water: 90, health: 100, sick: 0 }); s.woke = w.now(); s.relieved = w.now(); s.drank = w.now()
    if (k % 24 === 0) { s.heaps = [{ id: `x${k}`, x, z: z + 2, has: { nuts: { n: 40, old: 0, wet: 0 }, 'cooked fish': { n: 5, old: 0, wet: 0 } } }]; for (const kind of WALKERS) if (s.wild.beasts!.all[kind]) soon(w, kind, { trust: (k * 3) % 100 }) }
    pass(t, HOUR)
    for (const n of s.wild.news) all.add(n.text)
    assert(out(s, w.now()).filter(o => o.b.job !== 'home' && Math.hypot(o.at.x - s.x, o.at.z - s.z) < 14).length <= 3, 'it stays calm')
  }
  assert(h && all.size > 15)
  for (const text of all) { assert.doesNotMatch(text, /\b(should|must|need to|try to|can now|trust|level|percent|\d+)\b/i, text); assert.doesNotMatch(text, /undefined|NaN|\ba [aeiou]/, text) }
})

test('words like "reach" in other work do not make him climb to the nest over him', t => {
  const w = world(t), n = nest(w), foot = underNest(n)
  stand(w, foot[0], foot[1])
  for (const [act, words] of [['tie', '3 sticks 2 vines a long pole to reach the fruit'], ['plant', '1 stick a pole for a bean to climb'], ['weave', 'grass a rattle for the fish'], ['weave', 'grass a soft nest that I can reach at night'], ['tie', 'sticks to the tree to reach high']] as const) assert.equal(w.wild.beasts.tries(act, words), undefined, words)
  assert.match(w.wild.beasts.tries('climb', 'the tree') ?? '', /You climb up to the nest/)
})

test('what came back is no news any more, and one who is dead or waits is left in peace', t => {
  const w = world(t), b = w.state.wild.beasts!
  b.missed = [{ x: w.state.x + 1, z: w.state.z, at: w.now(), text: 'The iron key is not where you laid it.', event: 'Saw that the iron key is gone', of: 'key' }]
  put(w, 'key', 'iron key', w.state.x, w.state.z)
  soon(w, 'mouse' in b.all ? 'mouse' : 'magpie'); pass(t, HOUR / 2)
  assert.doesNotMatch(news(w), /iron key/); assert.deepEqual(w.state.wild.beasts!.missed.filter(m => m.of === 'key'), [])
  let ticks = 0; const real = w.clock.after.bind(w.clock); w.state.died = { at: w.now(), of: 'cold', x: 0, z: 0 } as unknown as State['died']
  Object.assign(w.clock, { after: (ms: number, f: () => void) => { ticks++; return real(ms, f) } })
  w.wild.beasts.arm(); pass(t, MINUTE, 50); assert(ticks < 30, `${ticks} times in one minute`)
})
