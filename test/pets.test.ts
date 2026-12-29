/** The animals of "pets": they come one by one, one that trusts him chooses him, it follows, sleeps near and has needs, and an older program can go on with the same life. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { heap, house, LAND, SEED, spot } from './home.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import type { Being, Pets } from '../src/server/pets.ts'
import { isFact } from '../src/server/said.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { setGrow, type Grow } from '../src/shared/grow.ts'
import { findPath, height, type Pt } from '../src/shared/land.ts'
import { homeAt, walkable } from '../src/shared/made.ts'
import { arrives, beingAt, KINDS, NEWCOMERS, type Kind } from '../src/shared/pets.ts'
import { allSeen } from '../src/shared/seen.ts'
import { poseAt, walkEnd } from '../src/shared/state.ts'
import { openLand } from '../src/shared/terrain.ts'
import { visible } from '../src/shared/visible.ts'

const T0 = Date.UTC(2026, 10, 2, 1), said = new Set<string>(), keep = <T extends string | undefined>(text: T): T => { if (text) said.add(text); return text }
const off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
afterEach(() => { setGrow([]); openLand(LAND) })
/** A life of 6 days on the land of the tests, and a clock that a test moves by hand. */
function life(t: TestContext, grow: Grow[] = ['sense', 'pets'], dir = mkdtempSync(join(tmpdir(), 'ai-pets-'))) {
  setGrow(grow); process.env.SEED = String(SEED)
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const clock = { now: T0 }, open = () => { const w = new World(dir, () => clock.now, { now: () => clock.now, after: () => () => {}, wait: () => Promise.resolve() }); t.after(() => w.stop()); return w }
  let w = open()
  w.state.born = T0 - 6 * DAY - (T0 % DAY); w.state.woke = T0 - DAY; w.state.seen = allSeen()
  const pets = (): Pets => w.grown.part<Pets>('pets')!
  const all = {
    dir, clock, get w() { return w }, get s() { return w.state }, get p(): Pets { return pets() },
    again(grow: Grow[]) { w.save(); w.stop(); setGrow(grow); w = open(); return w },
    /** Lets time go on. each: after every step. */
    pass(ms: number, each?: () => void, step = MINUTE) { for (let k = 0; k < ms; k += step) { clock.now += step; const p = pets(); if (clock.now >= p.due) p.tick(clock.now); p.closeness(step / HOUR); p.sees(); for (const n of w.state.wild.news) keep(n.text); each?.() } },
    to(hour: number) { const by = ((hour - hourOf(clock.now) + 24) % 24) * HOUR; clock.now += by; return clock.now },
    stand([x, z]: Pt) { Object.assign(w.state, { x, z, heading: 0, activity: { kind: 'idle' } }) },
    /** One that is there already. */
    put(kind: Kind, more: Partial<Being> = {}, at: Pt = [w.state.x + 1, w.state.z]): Being {
      const b: Being = { id: `${kind}.${pets().file.all.length + 100}`, kind, look: 0, path: [at, [at[0] + 0.001, at[1]]], start: clock.now - 1000, pace: 0.7, then: 'look', until: clock.now + HOUR, job: 'by him', home: at, nature: 'bold', born: T0 - 40 * DAY, span: 250 * DAY, trust: 80, gained: 0, day: 0, days: 5, good: 3, bad: 0, name: null, met: true, his: clock.now, at: clock.now, food: 70, warm: 85, fear: 0, poor: 0, seen: clock.now, ...more }
      pets().file.all = [...pets().file.all, b]
      return b
    },
  }
  all.stand(spot(6, 4)); all.to(10)
  return all
}
const wild = { his: undefined, job: 'roam' as const }

test('the dog or the cat comes in the first day, the others by and by, from far off and by day', t => {
  const a = life(t); a.p.pulse(a.s, a.clock.now)
  const since = a.clock.now, next = a.p.file.next, days = (k: (typeof NEWCOMERS)[number]) => (next[k]! - since) / DAY, [one, two] = [days('dog'), days('cat')].sort((x, y) => x - y)
  let came = 0
  assert(one! <= 0.8 && two! >= 3 && two! <= 5); assert(days('hen') >= 7 && days('pig') >= 12 && days('cow') >= 17 && days('horse') >= 26)
  a.pass(1.6 * DAY, () => { const n = a.p.here.length; assert(n <= 1); if (n && !came) { came = a.clock.now; assert(off(beingAt(a.p.here[0]!, a.clock.now, a.s), a.s) > 20, 'it comes at a distance'); assert(hourOf(a.clock.now) > 6 && hourOf(a.clock.now) < 20) } })
  assert(came && ['dog', 'cat'].includes(a.p.here[0]!.kind)); assert.equal(a.p.here[0]!.his, undefined)
})

test('trust takes days and something that he does, and then it chooses him by itself', t => {
  const a = life(t), b = a.put('dog', { ...wild, trust: 20, days: 0, good: 0, food: 40 })
  a.pass(8 * DAY, () => { b.food = 75; const p = beingAt(b, a.clock.now, a.s); if (off(p, a.s) > 3) a.stand([p.x + 1.5, p.z]) }, 2 * MINUTE)
  assert.equal(b.his, undefined, 'to be near is not enough'); assert(b.trust > 40 && b.trust <= 56, `${b.trust}`)
  let day = 0
  while (b.his === undefined && day++ < 12) { a.to(11); const p = beingAt(b, a.clock.now, a.s); a.stand([p.x + 1, p.z]); b.start = a.clock.now - 60_000; b.path = [[p.x, p.z], [p.x + 0.001, p.z]]; b.until = a.clock.now + HOUR; const had = b.trust; for (let i = 0; i < 9; i++) keep(a.w.making.tries.attempt({ action: 'stroke', things: [], on: 'the dog' })); assert(b.trust - had <= 15.01, 'one day gives only a part'); a.pass(2 * HOUR) }
  assert(b.his !== undefined); assert(a.s.wild.news.some(n => /does not go away/.test(n.text)) || [...said].some(n => /does not go away/.test(n)))
})

test('the hedgehog that chooses him keeps its name and its trust, in both files', t => {
  const a = life(t), hog = a.s.wild.hog
  Object.assign(hog, { path: [[a.s.x + 1, a.s.z], [a.s.x + 1.001, a.s.z]], start: a.clock.now - 1000, then: 'sniff', until: a.clock.now + DAY, met: true, trust: 90, name: 'Rusk' })
  a.pass(3 * HOUR, () => { if (!a.p.has('hedgehog')) hog.start = a.clock.now - 1000 })
  const b = a.p.here.find(b => b.kind === 'hedgehog')!
  assert(b?.his && b.name === 'Rusk' && b.trust >= 85); assert.equal(hog.then, 'den'); assert.equal(hog.name, 'Rusk')
  assert(a.p.find('Rusk') || off(beingAt(b, a.clock.now, a.s), a.s) > 7)
  // It is not cared for, and it goes. The old one lives on with the same name.
  Object.assign(b, { poor: 90, trust: 40 }); a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + DAY, bed: false }
  a.pass(5 * HOUR); assert(!a.p.has('hedgehog')); assert.equal(hog.name, 'Rusk'); assert(hog.trust >= 30)
})

test('its dog goes behind him, never through a wall or water, and stops before it stands on his spot', t => {
  const a = life(t); house(a.w)
  const b = a.put('dog'); let walks = 0, near = 0
  for (const [dx, dz] of [[14, 2], [0, 14], [-10, 0], [6, -9], [6, 4], [0, 16]] as const) {
    a.stand([...[a.s.x, a.s.z]] as Pt); const p = spot(dx, dz)
    const from: Pt = [a.s.x, a.s.z], way = findPath(from, p, walkable(a.s.built))
    if (way.length < 2) continue
    a.s.activity = { kind: 'walk', path: way, start: a.clock.now, to: 'there' }; a.p.walks(); walks++
    const end = walkEnd(a.s.activity), g = walkable(a.s.built)
    for (; a.clock.now < end + 4000; a.clock.now += 250) { const q = beingAt(b, a.clock.now, a.s); assert(!g.blocked(q.x, q.z) || off(q, a.s) < 0.1, 'free ground'); assert(height(q.x, q.z) > -0.6) }
    const at = poseAt(a.s, a.clock.now); a.stand([at.x, at.z])
    const d = off(beingAt(b, a.clock.now, a.s), a.s); if (d < 4) near++; assert(d > 0.6, 'it leaves him his spot')
    a.pass(HOUR / 2)
  }
  assert(walks >= 4 && near >= walks - 1, `${near} of ${walks}`)
})

test('at night it sleeps near him, a small one in his house and a cow outside', t => {
  const a = life(t), h = house(a.w), bed = a.s.built.find(b => b.what === 'bed')!, dog = a.put('dog'), cow = a.put('cow', {}, [h.x + 6, h.z + 2])
  a.stand([bed.x, bed.z]); a.to(22); a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + 9 * HOUR, bed: true }
  for (const b of [dog, cow]) { b.until = a.clock.now; b.at = a.clock.now; b.seen = a.clock.now; b.start = a.clock.now - 1000 }
  a.pass(4 * HOUR)
  const at = (b: Being) => beingAt(b, a.clock.now, a.s)
  assert(off(at(dog), a.s) < 6, `${off(at(dog), a.s)}`); assert.equal(at(dog).does, 'sleep'); assert(!homeAt(a.s.built, at(cow).x, at(cow).z))
})

test('company: with one of his beside him it goes up to that of a good friend and not further, also in his sleep', t => {
  const a = life(t), b = a.put('dog'), body = a.s.body, stay = () => Object.assign(b, { path: [[a.s.x + 1, a.s.z], [a.s.x + 1.001, a.s.z]], start: a.clock.now - 1000, until: a.clock.now + HOUR, food: 80 })
  body.company = 2; for (let i = 0; i < 12; i++) { stay(); a.p.closeness(1) }
  assert(body.company > 60 && body.company <= 70, `${body.company}`)
  body.company = 90; stay(); a.p.closeness(1); assert.equal(body.company, 90)
  body.company = 2; a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + DAY, bed: false }; stay(); a.p.closeness(5); assert(body.company > 30)
  b.his = undefined; a.s.activity = { kind: 'idle' }; body.company = 2; for (let i = 0; i < 20; i++) { stay(); a.p.closeness(1); if (b.his !== undefined) b.his = undefined; b.days = 0 }
  assert(body.company <= 60, 'one that is not his is less')
})

test('one bad day changes nothing, some days without care do, and with trust left it comes back', t => {
  const a = life(t), b = a.put('dog', { food: 10 })
  a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + 30 * DAY, bed: false }
  const hold = () => { b.food = 5; b.seen = a.clock.now }
  a.pass(DAY, hold); assert(b.left === undefined && b.his !== undefined)
  a.pass(3 * DAY, hold); assert(b.left !== undefined && b.his === undefined && b.back !== undefined, 'it is gone, and it lives')
  a.s.activity = { kind: 'idle' }; a.to(12)
  a.pass(6 * DAY, () => { a.s.activity = { kind: 'idle' } }, 2 * MINUTE)
  assert(b.left === undefined && !b.over, 'it is back')
})

test('his dog finds a little by itself: after days without his food it is thin and still there, his food makes it better, and only after a long time it goes', t => {
  const a = life(t), b = a.put('dog', { food: 40, trust: 95 }), days = (n: number) => a.pass(n * DAY, () => { b.seen = a.clock.now; b.warm = 80 }, 5 * MINUTE)
  a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + 60 * DAY, bed: false }
  days(5); assert(b.left === undefined && b.his !== undefined && b.poor < 10, `${b.poor}`); assert(b.food > 15 && b.food < 25, `${b.food}`)
  const sleep = a.s.activity; a.s.activity = { kind: 'idle' }; a.to(11); Object.assign(b, { path: [[a.s.x + 1, a.s.z], [a.s.x + 1.001, a.s.z]], start: a.clock.now - 1000, until: a.clock.now + HOUR })
  assert(a.p.tell(a.s, a.clock.now).some(f => /ribs of the dog show/.test(f.text)), 'one sees that it is thin')
  a.s.activity = sleep; a.p.fed(b.id, 'fish'); assert(b.food > 30, 'his food is better')
  days(6); assert(b.left === undefined && b.his !== undefined, 'the time counts from his food')
  days(5.5); assert(b.left !== undefined && b.his === undefined, 'nothing from his paw for a long time')
})

test('it is hungry and cold where he can see it, in facts, and each one waits a long time before it comes again', t => {
  const a = life(t), b = a.put('dog', { food: 5, warm: 20, fear: 80, poor: 40, born: T0 - 240 * DAY })
  const facts = a.p.tell(a.s, a.clock.now); facts.forEach(f => keep(f.text))
  assert(facts.some(f => /ribs of the dog show/.test(f.text)) && facts.some(f => /shivers/.test(f.text)) && facts.some(f => /shakes/.test(f.text)) && facts.some(f => /further away/.test(f.text)))
  assert(facts.every(f => (f.again ?? 0) >= 10 && f.spots))
  Object.assign(b, { food: 80, warm: 90, fear: 0, poor: 0, born: T0 - 40 * DAY }); assert.deepEqual(a.p.tell(a.s, a.clock.now), [])
  a.p.forNight(a.clock.now).forEach(keep); assert.match(a.p.forNight(a.clock.now)[0]!, /by its own choice/)
  a.stand([a.s.x + 60, a.s.z]); assert.deepEqual(a.p.tell(a.s, a.clock.now), [])
})

test('he strokes it, lifts a small one, sets it down, calls it and names it', t => {
  const a = life(t), cat = a.put('cat'), at = (b: Being) => beingAt(b, a.clock.now, a.s), tried = (action: string, on: string, things: string[] = []) => keep(a.w.making.tries.attempt({ action, things, on }))
  assert.match(tried('stroke', 'the cat'), /purrs/); assert.equal(at(cat).does, 'stroked'); assert.match(tried('rub', 'cat'), /purrs/)
  assert.match(keep(a.p.lift('cat')!), /in your arms/); assert.equal(at(cat).does, 'carried'); assert(at(cat).y > 0.5 + height(a.s.x, a.s.z) - 0.2)
  const list = a.p.near(() => 'near')[0]!; assert.match(list, /in your arms/)
  assert.match(keep(a.p.putDown('cat', false)!), /beside you/); assert(off(at(cat), a.s) < 0.7)
  a.put('cow', {}, [a.s.x, a.s.z + 1.5]); assert.match(keep(a.p.lift('the cow')!), /too heavy/)
  assert.equal(a.p.lift('stone'), undefined); assert.equal(a.p.lift('horse'), undefined)
  assert.equal(keep(a.w.wild.nameIt('cat', 'Mira')), 'The cat is Mira now.'); assert.match(a.p.nameIt('Mira', 'Dog', 'Dog')!, /cannot be/)
  assert.equal(visible(a.s.events.at(-1)!.text), null, 'the name is his')
  const far: Pt = spot(16, 6); Object.assign(cat, { path: [far, [far[0] + 0.001, far[1]]], start: a.clock.now - 1000, until: a.clock.now + HOUR, job: 'by him' })
  let word = ''; for (let i = 0; i < 6 && !/comes to you/.test(word); i++) word = keep(a.w.say('Mira, come.'))
  assert.match(word, /Mira lifts its head and comes to you/); a.clock.now = Math.ceil(arrives(cat)) + 10; assert(off(at(cat), a.s) < 3)
})

test('one that does not know him steps back, and blows cost trust', t => {
  const a = life(t); a.put('horse', { ...wild, trust: 10 }, [a.s.x + 1.8, a.s.z])
  assert.match(keep(a.w.making.tries.attempt({ action: 'stroke', things: ['horse'] })), /steps back/)
  const c = a.put('dog', { trust: 80 }, [a.s.x - 1, a.s.z]); assert.match(keep(a.w.making.tries.attempt({ action: 'hit', things: ['dog'] })), /runs away/)
  assert(c.trust <= 50 && c.his !== undefined)
})

test('it eats what he gives it, when it is food for it', t => {
  const a = life(t), dog = a.put('dog', { food: 30 }), cow = a.put('cow', { food: 40 }, [a.s.x, a.s.z + 2])
  a.s.carry = { fish: { n: 2, old: 0, wet: 0 }, grass: { n: 3, old: 0, wet: 0 } }
  assert.match(keep(a.w.wild.offer('dog', 1.6, 'fish')), /put the food on the grass/)
  a.pass(HOUR / 3); assert(dog.food > 45); assert([...said].some(l => /eats the fish/.test(l)))
  assert.match(keep(a.w.making.tries.attempt({ action: 'feed', things: ['grass'], on: 'cow' })), /chews/); assert(cow.food > 50); assert.equal(a.s.carry.grass?.n, 2)
})

test('eggs and milk are food that he can take, cook and drink, and the kinds are in the file of the stuff', t => {
  const a = life(t), hen = a.put('hen', { egg: a.clock.now }), cow = a.put('cow', {}, [a.s.x, a.s.z + 1.5])
  hen.until = a.clock.now; a.p.tick(a.clock.now)
  const egg = a.w.grown.matters!.matter.byIs('egg')!.id, lies = a.s.heaps.find(h => h.has[egg])
  assert(lies); a.stand([lies.x, lies.z]); a.w.making.tries.gather('egg'); assert.equal(a.s.carry[egg]?.n ?? (a.s.activity.kind === 'gather' ? 1 : 0), 1)
  a.s.activity = { kind: 'idle' }; a.s.heaps = []; a.s.carry = { [egg]: { n: 1, old: 0, wet: 0 } }
  a.s.fires = [{ id: 'f1', x: a.s.x + 1, z: a.s.z, until: a.clock.now + 5 * HOUR }]
  assert.match(keep(a.w.making.tries.attempt({ action: 'cook', things: ['1 egg'], on: 'fire' })), /firm inside/); assert.equal(a.s.carry[egg], undefined)
  const act = a.s.activity as { kind: string; then?: { good?: Record<string, number> } }; assert.equal(Object.values(act.then!.good!)[0], 1)
  a.s.activity = { kind: 'idle' }; a.s.carry = {}; const at = beingAt(cow, a.clock.now, a.s); a.stand([at.x + 1, at.z])
  assert.match(keep(a.w.making.tries.attempt({ action: 'milk', things: ['cow'] })), /nothing here that holds it/)
  a.s.carry = { pot: { n: 1, old: 0, wet: 0 } }; assert.match(keep(a.w.making.tries.attempt({ action: 'milk', things: [], on: 'the cow' })), /runs into the pot/)
  a.s.activity = { kind: 'idle' }; assert.match(keep(a.w.making.tries.attempt({ action: 'milk', things: ['cow'] })), /No milk comes/)
})

test('old age: it goes away for it, and its fur is grey before', t => {
  const a = life(t), b = a.put('cat', { born: T0 - 260 * DAY }); assert(a.p.shows()!.all[0]!.grey > 0.5)
  a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + DAY, bed: false }; a.pass(3 * HOUR)
  assert(b.over && b.back === undefined); a.s.activity = { kind: 'idle' }; a.stand(b.home); a.to(11); a.pass(7 * HOUR)
  assert([...said].some(l => /It was old, and it walked slowly/.test(l)))
})

test('time that was not his is not theirs, and an older hour of his life takes them back too', t => {
  const a = life(t), b = a.put('dog'); a.p.pulse(a.s, a.clock.now); const until = b.until, next = { ...a.p.file.next }
  a.p.held(HOUR); assert.equal(b.until, until + HOUR); assert.equal(a.p.file.next.pig, next.pig! + HOUR)
  a.clock.now -= 5 * HOUR; a.p.wentBack(a.clock.now, 5 * HOUR); assert(a.p.file.all[0]!.at <= a.clock.now + HOUR)
})

test('off and on again: the world file has no new form, the old animals are there, and nothing is lost', t => {
  const a = life(t), b = a.put('dog', { name: 'Rask' }); a.p.pulse(a.s, a.clock.now); a.p.closeness(0.1)
  const w = a.again(['sense']); assert.equal(w.grown.part('pets'), undefined); assert.equal(w.wild.find('Rask'), null); assert.equal(JSON.parse(readFileSync(join(a.dir, 'world.json'), 'utf8')).version ?? 7, 7)
  a.again(['sense', 'pets']); const c = a.p.file.all[0]!; assert.equal(c.name, 'Rask'); assert.equal(c.id, b.id); assert(c.his)
})

test('with the switch off the tools are as before, and with it a few words more', t => {
  const a = life(t), on = JSON.stringify(toolsFor(a.w)), b = JSON.stringify(toolsFor(a.again(['sense'])))
  assert(on.includes('"stroke","milk"') && !b.includes('stroke')); assert(on.length - b.length < 60, `${on.length - b.length}`)
})

test('the page gets the same object as long as nothing is new, with all it needs and no trust', t => {
  const a = life(t); a.put('dog', { name: 'Rask' }); const x = a.p.shows()!, y = a.p.shows()!; assert.equal(x, y); assert.equal(a.w.grown.next.next!.pets, x)
  assert(!JSON.stringify(x).includes('trust')); assert(KINDS.includes(x.all[0]!.kind))
})

// ---- what a natural wording does

test('he gives food in many ways, and it gets the food that it eats', t => {
  const fed = (go: (a: ReturnType<typeof life>) => string | undefined) => { const a = life(t), b = a.put('dog', { food: 30, look: 3 }); a.s.carry = { herbs: { n: 2, old: 0, wet: 0 }, fish: { n: 2, old: 0, wet: 0 } }; keep(go(a)); a.pass(HOUR / 3); assert(b.food > 45, `${go}`); assert(b.trust >= 80, `${go}`); assert.equal(a.s.carry.herbs?.n, 2, 'it does not get the herbs') }
  const tried = (action: string, things: string[], on?: string) => (a: ReturnType<typeof life>) => a.w.making.tries.attempt({ action, things, ...(on && { on }) })
  fed(a => a.w.wild.offer('dog', 1.6)); fed(a => a.w.wild.offer('the thin dog', 1.6)); fed(tried('throw', ['fish'], 'the dog')); fed(tried('push', ['1 fish'], 'dog')); fed(tried('use', ['fish'], 'the hungry yellow dog')); fed(tried('spread', ['fish'], 'the ground in front of the dog'))
  fed(a => a.p.putDown('fish', false, 'the dog'))
})

test('food that it does not eat stays, and he sees that', t => {
  const a = life(t); a.put('dog', { food: 30 }); a.s.carry = { herbs: { n: 2, old: 0, wet: 0 } }
  assert.match(keep(a.w.wild.offer('dog', 1.6)), /The dog (looks|smells) at the piece of herbs and (does not come for it|turns its head away)/)
})

test('a stick that he throws is a game, a stone is a blow, and a push is only a push', t => {
  const a = life(t), b = a.put('dog', { trust: 60 }), tried = (action: string, things: string[], on?: string) => keep(a.w.making.tries.attempt({ action, things, ...(on && { on }) }))
  a.s.carry = { stick: { n: 2, old: 0, wet: 0 }, stone: { n: 1, old: 0, wet: 0 } }
  tried('throw', ['stick'], 'the dog'); assert(b.trust >= 60)
  const c = a.put('cow', { trust: 60 }, [a.s.x, a.s.z + 1.5]); assert.match(tried('push', ['cow']), /some steps away/); assert(c.trust >= 57)
  const d = a.put('cat', { trust: 60 }, [a.s.x - 1, a.s.z]); tried('throw', ['stone'], 'the cat'); assert(d.trust <= 40)
})

test('he strokes a part of it, or the one that is beside him, and presses milk from a cow', t => {
  const a = life(t), tried = (action: string, things: string[], on?: string, idea?: string) => keep(a.w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) }))
  a.put('cat', { name: 'Pus' }); assert.match(tried('stroke', ["Pus's ear"]), /purrs/); assert.match(tried('stroke', []), /purrs/); assert.match(tried('stroke', [], 'behind the ear of the cat'), /purrs/)
  a.put('cow', {}, [a.s.x, a.s.z + 1.5]); a.s.carry = { pot: { n: 1, old: 0, wet: 0 } }
  assert.match(tried('press', ['pot'], 'the udder of the cow', 'milk'), /runs into the pot/)
})

test('one that is asleep opens its eyes, and one that was here all the time is not back', t => {
  const a = life(t); a.put('dog', { ...wild, met: false, then: 'sleep' }); a.p.sees()
  const seen = a.s.wild.news.map(n => keep(n.text)); assert(seen.length); assert(seen.every(n => !/stands|is back/.test(n)), seen.join(' '))
})

test('he hears nothing of hunger right after it ate', t => {
  const a = life(t), _ = a.put('dog', { food: 28, ate: a.clock.now }), hungry = () => a.p.tell(a.s, a.clock.now).some(f => /where food was/.test(f.text)); assert(!hungry())
  a.clock.now += 7 * HOUR; assert(hungry())
})

// ---- his save

test('a long time off is no time for them: none gets hungry or leaves, and the others do not all come at once', t => {
  const a = life(t), b = a.put('dog', { food: 70, name: 'Rask' }); a.p.pulse(a.s, a.clock.now); a.p.tick(a.clock.now)
  const next = { ...a.p.file.next }, before = a.clock.now
  a.clock.now += 30 * DAY; a.p.tick(a.clock.now) // the world lived on, and this part did not see it
  const c = a.p.file.all.find(o => o.id === b.id)!; assert(c.his && c.name === 'Rask' && c.food > 60 && c.poor === 0)
  for (const k of ['hen', 'pig', 'cow', 'horse'] as const) assert(Math.abs(a.p.file.next[k]! - a.clock.now - (next[k]! - before)) < HOUR, k)
})

test('a clock that is held two times never puts their times after now', t => {
  const a = life(t), b = a.put('dog'); a.p.pulse(a.s, a.clock.now); a.p.tick(a.clock.now); a.clock.now += HOUR
  a.p.held(HOUR); a.p.held(HOUR); assert(b.at <= a.clock.now && b.seen <= a.clock.now)
})

test('what an old animal of his learned in an older program stays: the new name, the trust, and only one of it', t => {
  const a = life(t); a.put('hedgehog', { name: 'Rusk' }); a.p.pulse(a.s, a.clock.now); a.p.tick(a.clock.now)
  a.again(['sense']); Object.assign(a.s.wild.hog, { name: 'Pigg', trust: 85 }); a.clock.now += HOUR
  a.again(['sense', 'pets']); assert(a.s.waits, 'his time stands still yet'); assert(a.w.wild.find('Pigg'))
  const all = a.p.file.all.filter(b => b.kind === 'hedgehog'); assert.equal(all.length, 1); assert.equal(all[0]!.name, 'Pigg'); assert.equal(Math.round(all[0]!.trust), 85); assert.equal(a.s.wild.hog.then, 'den')
})

test('a hedgehog of his that got old is gone, and the one that comes later is another one', t => {
  const a = life(t), b = a.put('hedgehog', { name: 'Rusk', born: T0 - 260 * DAY }); Object.assign(a.s.wild.hog, { name: 'Rusk', trust: 90, met: true }); a.w.wild.beasts.d.hog.born = b.born
  a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + DAY, bed: false }; a.pass(5 * HOUR)
  assert(b.over); assert.equal(a.s.wild.hog.name, null); assert(a.s.wild.hog.trust < 30)
})

test('a broken or half file of them never stops his world', t => {
  const a = life(t); a.put('dog'); a.w.save(); a.w.stop()
  for (const bad of ['{"v":1,"all":[{', 'null', '[]', '{"v":1,"since":5,"all":null,"next":null}', '{"v":1,"all":[null,{"kind":"dragon"}]}']) {
    writeFileSync(join(a.dir, 'pets.json'), bad); const w = new World(a.dir, () => a.clock.now, { now: () => a.clock.now, after: () => () => {}, wait: () => Promise.resolve() })
    const p = w.grown.part<Pets>('pets')!; assert.deepEqual(p.here, [], bad); p.pulse(w.state, a.clock.now); p.tick(a.clock.now); assert(w.describe()); w.stop()
  }
})

test('he dies with the cat in his arms: it stands on the ground', t => {
  const a = life(t), cat = a.put('cat'); a.p.lift('cat'); assert.equal(cat.job, 'carried')
  a.s.died = { at: a.clock.now, why: 'cold' } as NonNullable<typeof a.s.died>; a.clock.now += MINUTE; a.p.tick(a.clock.now); assert.notEqual(cat.job, 'carried')
})

test('one that went away does not come and go for ever: it comes near again only when he does something for it', t => {
  const a = life(t), b = a.put('dog', { trust: 100, poor: 90 }); a.s.activity = { kind: 'sleep', start: a.clock.now, until: a.clock.now + 9 * DAY, bed: false }
  a.pass(6 * HOUR, () => { b.poor = 90 }); assert(b.left !== undefined && b.trust <= 50)
})

test('to talk with a dog that knows him brings them together, and then it chooses him', t => {
  const a = life(t), b = a.put('dog', { ...wild, job: 'visit', trust: 55, good: 0 }), c = a.s.body
  c.company = 10; assert.match(keep(a.p.said('Hello, dog. I am a little lonely today.'))!, /turns its ears/)
  assert(b.trust > 56 && c.company > 15); const [had, was] = [b.trust, c.company]
  a.p.said('Hello, dog.'); assert.equal(b.trust, had, 'many words at once are one talk'); assert.equal(c.company, was)
  a.clock.now += HOUR; a.p.said('Go away, dog.'); assert.equal(b.trust, had, 'an angry word brings nobody closer')
  for (let i = 0; i < 3; i++) { a.clock.now += HOUR; a.p.said('Good evening, dog.') }
  assert(b.trust >= 60); b.until = a.clock.now + DAY
  a.pass(6 * HOUR, () => { b.path = [[a.s.x + 1, a.s.z], [a.s.x + 1.001, a.s.z]] }); assert(b.his !== undefined)
})

test('a dog that knows him is more company than a strange one, and it goes along with him', t => {
  const a = life(t), near = (trust: number) => { a.p.file.all = []; const b = a.put('dog', { ...wild, job: 'visit', trust, days: 0, until: a.clock.now + 2 * DAY }); a.s.body.company = 10; for (let i = 0; i < 40; i++) a.p.closeness(0.5); return b && a.s.body.company }
  const some = near(25), more = near(55); assert(more > some + 3 && more > 35 && more < 60, `${some} ${more}`)
  const walks = (trust: number) => { let n = 0; for (let i = 0; i < 20; i++) { a.p.file.all = []; const b = a.put('dog', { ...wild, job: 'visit', trust }), from: Pt = [a.s.x, a.s.z]; a.s.activity = { kind: 'walk', path: findPath(from, spot(12, 4), walkable(a.s.built)), start: a.clock.now } as typeof a.s.activity; a.p.walks(); if (b.job === 'follow') n++ } return n }
  assert(walks(55) > 5); assert.equal(walks(30), 0)
})

test('he sees what a hungry dog looks at, feels it when it is close, and misses it when it is gone', t => {
  const a = life(t), b = a.put('dog', { ...wild, job: 'visit', trust: 55, food: 40 }), tell = () => a.p.tell(a.s, a.clock.now).map(f => keep(f.text)).join(' ')
  a.s.body.company = 80; a.s.carry = {}; a.s.heaps = []; assert.equal(tell(), '')
  a.s.carry = { herbs: { n: 1, old: 0, wet: 0 } }; assert.equal(tell(), '', 'a dog eats no herbs')
  a.s.carry = { fish: { n: 1, old: 0, wet: 0 } }; assert.match(tell(), /The dog looks at the fish in your paws/)
  b.food = 80; assert.equal(tell(), ''); a.s.carry = {}; b.food = 40
  heap(a.w, { fish: 1 }); assert.match(tell(), /fish near you/); a.s.heaps = []
  a.s.body.company = 11; assert.match(tell(), /close to you\. The quiet around you feels smaller/)
  b.job = 'follow'; assert.match(tell(), /came along with you/)
  a.stand([a.s.x + 60, a.s.z]); assert.match(tell(), /The dog is not here\. Your ears listen for it/)
  a.s.body.company = 80; assert.equal(tell(), '')
})

test('all that he read in these tests is a fact: no advice, no number and no word of software', () => {
  assert(said.size > 25); for (const l of said) assert(isFact(l.replace(/ is Mira now\.$/, ' is Mira.')), l)
})
