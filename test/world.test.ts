import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { openWindow } from '../src/server/window.ts'
import { refuseOld, World } from '../src/server/world.ts'
import { blocked, findPath, height, type Pt } from '../src/shared/land.ts'
import { homeAt, level, outOf, standing, walkable } from '../src/shared/made.ts'
import { setGrow } from '../src/shared/grow.ts'
import { terrain } from '../src/shared/terrain.ts'
import { allSeen } from '../src/shared/seen.ts'
import { degrees, rain } from '../src/shared/weather.ts'
import { clockTime, DAWN, DAY, HOUR, hourOf, MINUTE, sun, until } from '../src/shared/clock.ts'
import { live, LOW, needs, poseAt } from '../src/shared/state.ts'
import { at, fire, go, heap, house, LAND, NATURE, settle, SOURCES, spot, thing, TREES } from './home.ts'

const dir = () => mkdtempSync(join(tmpdir(), 'ai-world-'))
function world(t: TestContext, d = dir()) {
  const w = new World(d)
  w.state.seen = allSeen() // he has lived here for some time
  t.after(() => w.stop())
  return w
}

test('every place can be reached from every other place, and no path goes through an obstacle', () => {
  const spots: Pt[] = [...NATURE.map(p => p.stand), spot(-11.5, 6.2), spot(3.2, 10.4), spot(8.4, -11.2), spot(15, 6), ...SOURCES.filter((_, i) => i % 6 === 0).map(o => o.at)]
  for (const s of spots) assert(!blocked(...s), `cannot stand at ${s}`)
  for (const a of spots) for (const b of spots) {
    const p = findPath(a, b)
    assert.deepEqual(p.at(-1), b)
    for (let i = 1; i < p.length; i++) for (let k = 0; k <= 40; k++) {
      const x = p[i - 1]![0] + ((p[i]![0] - p[i - 1]![0]) * k) / 40, z = p[i - 1]![1] + ((p[i]![1] - p[i - 1]![1]) * k) / 40
      assert(!blocked(x, z) || edge(x, z), `${a} to ${b} is blocked at ${x},${z}`)
      assert(height(x, z) > -0.75, `${a} to ${b} goes through water at ${x},${z}`)
      assert(TREES.every(t => Math.hypot(t.x - x, t.z - z) > t.trunk - 0.05))
    }
  }
})
const edge = (x: number, z: number) => [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]].some(([a, b]) => !blocked(x + a!, z + b!))

test('it walks, arrives, and the pose is the same for every window', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t)
  w.walkTo('great tree')
  const mid = poseAt(w.state, 1_001_000)
  assert(mid.moving && Math.abs(mid.walked - 0.55) < 1e-9)
  let done = false
  void w.settled().then(() => { done = true })
  t.mock.timers.tick(60_000)
  await Promise.resolve()
  assert(done)
  assert.equal(w.state.activity.kind, 'idle')
  const [x, z] = NATURE.find(p => p.name === 'great tree')!.stand; assert(Math.hypot(w.state.x - x, w.state.z - z) < 0.1)
})

test('it carries a thing from one place to another', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t)
  assert.match(w.pickUp('red cap'), /too far/)
  go(t, w, 'red cap')
  assert.equal(w.pickUp('red cap'), 'You hold the red cap.')
  assert.equal(w.pickUp('smooth stone'), 'You hold the red cap already. One paw does not hold the smooth stone too.')
  w.walkTo('lake'); t.mock.timers.tick(60_000)
  w.putDown()
  const cap = w.state.items.find(i => i.id === 'cap')!
  assert.equal(cap.on, undefined)
  assert(Math.hypot(cap.x - w.state.x, cap.z - w.state.z) < 0.5)
  assert.match(w.pickUp('sword'), /no "sword"/)
})

test('a restart continues in the same place, and a walk that ended meanwhile is finished', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const d = dir(), a = world(t, d)
  a.writeDiary('one'); a.walkTo('thick pines'); a.stop()
  t.mock.timers.setTime(1_600_000)
  const b = world(t, d)
  t.mock.timers.tick(1)
  assert.equal(b.state.activity.kind, 'idle')
  const [x, z] = NATURE.find(p => p.name === 'thick pines')!.stand; assert(Math.hypot(b.state.x - x, b.state.z - z) < 0.1)
  assert.equal(b.state.diary[0]!.text, 'one')
})

test('right is right: a thing at -x is to the right of a raccoon that looks to +z', t => {
  const w = world(t)
  const [x, z] = NATURE.find(p => p.name === 'great tree')!.at
  Object.assign(w.state, { x: x + 6, z, heading: 0 })
  assert.match(w.describe(), /great tree \([\d.]+ m, to your right\)/)
  w.turn(90)
  assert(Math.sin(w.state.heading) < -0.99)
})

test('his day: 8 hours outside, the sun rises and sets each day, and it is evening for us when he is awake', () => {
  const night = Date.UTC(2026, 11, 23, 22) // 23:00 in Oslo
  assert.equal(clockTime(night), '00:00')
  assert.equal(clockTime(night + DAY / 2), '12:00')
  assert.equal(clockTime(night + 8 * 3_600_000), '00:00')
  assert(sun(night).elevation < -25 && sun(night + 13 * HOUR).elevation > 45)
  assert(Math.abs(sun(night + DAWN * HOUR).elevation) < 0.01)
  assert.equal(until(6, night), 6 * HOUR)
  assert(Math.abs(hourOf(Date.UTC(2026, 11, 23, 18)) - 12) < 1e-9) // 19:00 in Oslo is midday for him
})

test('a house that he built: he stands on its floor, and cannot walk through the walls or the furniture', t => {
  const w = world(t), h = house(w), land = walkable(w.state.built), bed = w.state.built.find(b => b.what === 'bed')!, inside = outOf(h, -0.4, 0.4)
  assert.equal(standing(w.state.built, ...inside), level(h))
  assert(land.blocked(bed.x, bed.z) && land.blocked(...outOf(h, 0, -1.7)) && !blocked(...outOf(h, 0, -1.7)))
  const behind = outOf(h, 0, -2.6), p = findPath(behind, inside, land) // round to the front
  assert(p.length > 3); assert.deepEqual(p.at(-1), inside)
  assert.equal(homeAt(w.state.built, ...inside)!.id, h.id)
})

test('he sleeps in the bed, wakes up by himself and is not tired any more', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t), hour = HOUR
  thing(w, 'bed', { ...at(0.9, 5), turn: 0 })
  assert.doesNotMatch(w.describe(), /tired|hungry/)
  for (let m = 0; m < 18.5 * 60; m++) t.mock.timers.tick(MINUTE) // small steps: he goes behind a tree on the way
  assert.match(w.describe(), /You are tired\./)
  w.walkTo('bed'); t.mock.timers.tick(60_000)
  w.sleep()
  assert.deepEqual([w.state.activity.kind, 'bed' in w.state.activity && w.state.activity.bed], ['sleep', true])
  t.mock.timers.tick(4 * hour)
  assert.equal(w.state.activity.kind, 'sleep')
  t.mock.timers.tick(5 * hour)
  assert.equal(w.state.activity.kind, 'idle')
  assert.doesNotMatch(w.describe(), /tired/)
})

test('he eats what he has and what grows within reach, it fills him, and it comes back', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t), src = SOURCES.find(o => o.what === 'fruit')!, left = () => w.making.tries.have().fruit ?? 0
  Object.assign(w.state, at(0.6, 9.6))
  w.state.heaps = []
  assert.match(w.eat(), /nothing to eat within reach/)
  Object.assign(w.state, { x: src.at[0], z: src.at[1] }); w.state.body.food = 40
  assert.match(w.eat('fruit'), /^You ate [2-5] fruits\./); settle(t, w)
  assert(needs(w.state, Date.now()).food > 50)
  w.state.taken = { [src.id]: { at: Date.now(), left: 0 } }
  assert.match(w.eat('fruit'), /no fruit here/)
  t.mock.timers.tick(40 * HOUR)
  Object.assign(w.state, { x: src.at[0], z: src.at[1], activity: { kind: 'idle' } })
  assert.match(w.pickUp('fruit'), /You have [1-5] fruits? now\./); settle(t, w)
  assert(left() >= 1)
})

test('a week in which he does nothing: he only falls asleep, and he gets weak until he is dying', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t)
  let slept = 0
  for (let h = 0; h < 7 * 24; h++) { w.state.body.fade = Math.min(w.state.body.fade, 0.5); t.mock.timers.tick(HOUR); if (w.state.activity.kind === 'sleep') slept++ }
  assert(slept > 20 && slept < 70, String(slept))
  const n = needs(w.state, Date.now())
  assert.deepEqual([n.food, n.water, n.health], [0, 0, 1])
  assert.match(w.describe(), /It is the thirst\.[^]*You are dying/)
  const lake = NATURE.find(p => p.name === 'lake')!.stand; Object.assign(w.state, { x: lake[0], z: lake[1], activity: { kind: 'idle' } })
  assert.equal(w.drink(), 'You drank water.'); t.mock.timers.tick(30_000)
  assert.equal(needs(w.state, Date.now()).water > 95, true)
})

test('a life from before is refused with plain words, and not one byte of it is changed', () => {
  const d = dir(), file = join(d, 'world.json'), old = JSON.stringify({ born: 5, x: 0, z: 0, heading: 0, activity: { kind: 'idle' }, holding: 'cap', items: [], fire: 0, eaten: {}, store: { wood: 3 }, diary: [{ at: 6, text: 'old' }], events: [] })
  writeFileSync(file, old)
  const files = readdirSync(d)
  assert.throws(() => new World(d), /is from before: there he had a house from the start\.[^]*Nothing was changed\. Start with an empty folder/)
  assert.equal(readFileSync(file, 'utf8'), old); assert.deepEqual(readdirSync(d), files)
  refuseOld(dir()) // no life there: that is fine
})

test('behind a tree, and later at the latrine that he dug', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t)
  t.mock.timers.tick(6 * HOUR)
  assert.match(w.describe(), /Your bladder is full/)
  assert.match(w.relieve(), /^You went behind a tree\./); settle(t, w)
  assert(needs(w.state, Date.now()).toilet > 95)
  t.mock.timers.tick(6 * HOUR)
  const hole = thing(w, 'latrine', { x: w.state.x + 0.9, z: w.state.z, turn: 0 }), { x, z } = w.state
  assert.equal(w.relieve(), 'You used the latrine.')
  assert.equal(w.state.activity.kind === 'toilet' && w.state.activity.on, hole.id); settle(t, w)
  assert.deepEqual([w.state.x, w.state.z], [x, z])
  assert(needs(w.state, Date.now()).toilet > 99); assert(w.state.events.some(e => /Used the latrine/.test(e.text)))
})

test('he washes only with water within reach', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t)
  w.state.washed -= 40 * HOUR
  assert.match(w.describe(), /You are dirty\./)
  go(t, w, 'berry bushes')
  assert.match(w.wash(), /no water/)
  w.walkTo('lake'); t.mock.timers.tick(150_000)
  assert.equal(w.wash(), 'You washed.')
  t.mock.timers.tick(20_000)
  assert.doesNotMatch(w.describe(), /dirty/)
})

test('if he ignores the toilet, he goes behind a tree by himself, also when his mind is always busy', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t), seen = new Set<string>()
  for (let h = 0; h < 9 * 60; h++) {
    if (w.state.activity.kind === 'idle') w.walkTo(h % 2 ? 'lake' : 'great tree')
    t.mock.timers.tick(MINUTE)
    if (w.state.activity.kind === 'toilet') seen.add(String(w.state.activity.on))
  }
  assert.deepEqual([...seen], ['undefined'])
  assert(needs(w.state, Date.now()).toilet > 60)
  assert.match(w.describe(), /went behind a tree/)
  assert.doesNotMatch(w.describe(), /went behind a tree/)
})

test('fun comes from new places and things, not from the same one again', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const w = world(t), fun = () => needs(w.state, Date.now()).fun
  w.wild.stop() // the animals are fun too
  t.mock.timers.tick(6 * HOUR)
  assert.match(w.describe(), /You are (very )?bored\./)
  const visit = (p: string) => { const f = fun(); w.walkTo(p); t.mock.timers.tick(90_000); return fun() - f }
  assert(visit('great tree') > 24)
  assert(visit('thick pines') > 24)
  assert(visit('great tree') < 0)
})

test('two weeks, careful and careless: the bars stay in order, long cold makes him ill, and rest makes him well', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 23, 6) })
  const now = (w: World) => needs(live(w.state, Date.now()), Date.now())
  for (const careful of [true, false]) {
    const w = world(t)
    if (careful) { house(w); heap(w, { fruit: 60, nuts: 60 }) } else w.wild.stop() // something to see right after he wakes up would look like a jump
    const store = [w.state.x, w.state.z], base = () => { w.goTo([store[0]! + 0.2, store[1]! + 0.2]); t.mock.timers.tick(90_000) }, bed = () => go(t, w, careful ? 'bed' : 'great tree')
    let worst = 100, before = now(w), kind = 'idle', ill = false
    for (let i = 0; i < 14 * 24 * 6; i++) {
      const n = now(w)
      if (careful && w.state.activity.kind === 'idle') {
        if (n.water < 45) { go(t, w, 'lake'); w.drink() } else if (n.food < 45) { base(); w.eat() } else if (n.toilet < LOW) w.relieve(); else if (n.clean < LOW) { go(t, w, 'lake'); w.wash() }
        else if (n.sleep < LOW) { bed(); w.sleep() } else if (n.warm < 45 || n.calm < LOW) { bed(); w.rest(60) } else if (n.company < LOW) w.hear('hello'); else if (n.fun < 50) go(t, w, NATURE[i % NATURE.length]!.name)
      }
      if (!careful && i === 9 * 24 * 6) { Object.assign(w.state.body, { warm: 5, wet: 1, chill: 0.95 }) }
      w.state.body.fade = Math.min(w.state.body.fade, 0.5) // how he dies is in death.test.ts
      t.mock.timers.tick(10 * MINUTE)
      const m = now(w)
      for (const [k, v] of Object.entries(m)) assert(v >= 0 && v <= 100, `${k} is ${v}`)
      if (!careful && (kind === 'sleep') !== (w.state.activity.kind === 'sleep')) for (const k of ['sleep', 'toilet', 'water', 'fun'] as const) assert(Math.abs(m[k] - before[k]) < 8 || (k === 'toilet' && w.state.events.some(e => e.text === 'Went behind a tree' && Date.now() - e.at < 10 * MINUTE)), `${k} jumps from ${before[k]} to ${m[k]}`)
      ill ||= !!w.state.body.sick; before = m; kind = w.state.activity.kind
      worst = Math.min(worst, m.health)
    }
    if (careful) { assert(!ill); assert(worst > 60, String(worst)) }
    else {
      assert(ill, 'a careless one gets ill'); assert(worst <= 1.01)
      Object.assign(w.state, { activity: { kind: 'idle' }, woke: Date.now(), relieved: Date.now(), washed: Date.now() })
      heap(w, { nuts: 30 }); Object.assign(w.state.body, { water: 100, food: 90, warm: 80, health: 20, fade: 0 })
      fire(w, 60)
      for (let i = 0; i < 12; i++) { w.rest(180); settle(t, w); w.state.body.water = 90; w.state.relieved = w.state.woke = Date.now(); w.eat(); settle(t, w) }
      assert(!w.state.body.sick && now(w).health > 45, JSON.stringify(now(w)))
    }
    w.stop()
  }
})

test('a record that is older than a part of the state gets that part, and keeps everything else', t => {
  const d = dir(), old = world(t, d)
  old.writeDiary('mine'); old.stop()
  const s = JSON.parse(JSON.stringify(old.state)) as Record<string, unknown>
  for (const k of ['relieved', 'washed', 'fun', 'known', 'drank', 'body', 'fires', 'rows', 'carry', 'heaps', 'taken', 'used', 'ways', 'drew', 'waits', 'drawings', 'heard', 'unheard', 'watched', 'mood', 'feeling', 'time']) delete s[k]
  writeFileSync(join(d, 'world.json'), JSON.stringify(s))
  const w = world(t, d), n = needs(w.state, Date.now())
  assert.equal(w.state.diary[0]!.text, 'mine')
  assert.equal(w.state.born, old.state.born)
  assert(Object.values(n).every(v => v > 59 && v <= 100), JSON.stringify(n))
  assert.deepEqual([w.state.carry, w.state.heaps, w.state.fires, w.state.ways, w.state.waits], [{}, [], [], [], null])
})

/** The first time after a moment with this much rain. */
function when(from: number, ok: (k: number) => boolean) { let t = from; while (!ok(rain(t))) t += 60_000; return t }

test('the weather: mostly dry, cool nights, and no sudden change', () => {
  let wet = 0, n = 0
  for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2027, 2, 1); t += MINUTE, n++) {
    if (rain(t) > 0) wet++
    assert(Math.abs(rain(t + MINUTE) - rain(t)) < 0.1)
    assert(degrees(t) > 0 && degrees(t) < 22)
  }
  assert(wet / n > 0.03 && wet / n < 0.15, String(wet / n))
})

test('rain and cold: outside he gets wet and cold, under a roof not, and the fire warms him', t => {
  const start = when(Date.UTC(2026, 11, 24), k => k > 0.8)
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: start - 5 * 60_000 })
  const out = world(t), inside = world(t), h = house(inside), [x, z] = outOf(h, -0.4, 0.4)
  Object.assign(inside.state, { x, z })
  t.mock.timers.tick(25 * 60_000)
  assert.match(out.describe(), /it rains/); assert.match(out.describe(), /You are wet\./)
  assert.doesNotMatch(inside.describe(), /You are wet\./)
  assert(needs(out.state, Date.now()).warm < needs(inside.state, Date.now()).warm)
  out.state.activity = { kind: 'idle' }
  heap(out, { flint: 2, grass: 1, stick: 8 })
  assert.match(out.making.tries.attempt({ action: 'hit', things: ['2 flint', 'grass', '8 sticks'], idea: 'fire' }), /The rain falls on it/)
  const dry = when(Date.now(), k => k === 0) + 5 * HOUR
  while (Date.now() < dry || rain(Date.now()) > 0) t.mock.timers.tick(60_000)
  Object.assign(out.state, { activity: { kind: 'idle' }, woke: Date.now(), relieved: Date.now() }); out.state.body.warm = 10
  fire(out, 2)
  assert.match(out.describe(), /The fire burns \(/)
  out.rest(20); t.mock.timers.tick(20 * 60_000)
  assert(needs(out.state, Date.now()).warm > 40)
  t.mock.timers.tick(3 * HOUR)
  assert.match(out.describe(), /The fire is out \([^)]*\)\. The ash is still warm\./)
})

test('a garden bed: seeds grow in some days with water, wait when they are dry, and never die', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 23, 6) })
  const w = world(t), plant = () => w.making.tries.attempt({ action: 'plant', things: ['1 seeds'] })
  assert.match(w.water(), /no plants of yours/)
  heap(w, { seeds: 5 })
  assert.match(plant(), /gone between the grass/); settle(t, w)
  const b = thing(w, 'garden bed', { x: w.state.x + 1.2, z: w.state.z - 0.6, turn: 0 })
  w.state.rows = [null, null, null]
  assert.match(w.water(), /Nothing is planted/)
  for (let i = 0; i < 3; i++) { assert.match(plant(), /in the loose earth/); settle(t, w) }
  assert.match(plant(), /All of the open earth/)
  assert.match(w.describe(), /row 1 has seeds in it/)
  assert(b.left === 0 && w.state.skills.gardening)
  let s = w.state
  for (let d = 0; d < 4; d++) { s = { ...s, rows: s.rows.map(r => r && { ...r, wet: 1 }) }; s = live(s, s.body.at + 24 * HOUR) }
  assert(s.rows.every(r => r!.grown === 1))
  const dry = live({ ...w.state, rows: [{ planted: 0, grown: 0.4, wet: 0, old: 0 }, null, null] }, Date.now() + 2 * HOUR)
  assert(dry.rows[0]!.grown >= 0.4)
})

test('a message box that takes only short messages from its own page, and not too many', async t => {
  const w = world(t), dist = dir()
  mkdirSync(join(dist, 'garden'))
  for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin']) writeFileSync(join(dist, f), 'x')
  const s: Server = openWindow(w, () => ({ now: Date.now(), name: 'Test', state: w.state, cost: null }), () => undefined, dist).listen(0, '127.0.0.1')
  await new Promise(r => s.once('listening', r))
  t.after(() => { s.close(); s.closeAllConnections() })
  const port = (s.address() as AddressInfo).port, own = `127.0.0.1:${port}`
  const send = (body: string, head: Record<string, string> = {}, method = 'POST') => new Promise<number>((done, no) => {
    const r = request({ port, host: '127.0.0.1', path: '/say', method, headers: { Host: own, Origin: `http://${own}`, 'Content-Type': 'application/json', ...head } }, a => { a.resume(); done(a.statusCode!) })
    r.on('error', no); r.end(body)
  })
  const say = (text: unknown) => JSON.stringify({ text }), before = JSON.stringify([w.state.x, w.state.z, w.state.items, w.state.unheard])
  assert.equal(await send(say('hi'), { Origin: 'https://evil.example' }), 403)
  assert.equal(await send(say('hi'), { Origin: 'null' }), 403)
  assert.equal(await send(say('hi'), { Host: `evil.example:${port}`, Origin: `http://evil.example:${port}` }), 403)
  assert.equal(await send(say('hi'), { 'Content-Type': 'text/plain' }), 415)
  assert.equal(await send('{'), 400)
  for (const bad of [5, null, '', '  \n ', { a: 1 }]) assert.equal(await send(say(bad)), 400)
  assert.equal(await send('null'), 400)
  assert.equal(await send(say('a'.repeat(301))), 413)
  assert.equal(await send(say('a'.repeat(5000))), 413)
  assert.equal(await send(say('hi'), {}, 'PUT'), 405)
  assert.equal(JSON.stringify([w.state.x, w.state.z, w.state.items, w.state.unheard]), before)
  assert.equal(await send(say(' hello\n\u0000 there ')), 204)
  assert.deepEqual(w.state.unheard.map(u => [u.name, u.text]), [['', 'hello there']])
  assert.equal(await send(say('again')), 429)
  assert.match(w.describe(), /^A voice says: "hello there"\n/)
  assert.doesNotMatch(w.describe(), /voice/)
})

test('a voice ends a rest, but not sleep, and many voices are too much', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 23) })
  const w = world(t)
  w.rest(60); w.hear('a'); t.mock.timers.tick(10)
  assert.equal(w.state.activity.kind, 'idle')
  w.state.woke -= 16 * HOUR; w.sleep(); w.hear('b'); t.mock.timers.tick(10)
  assert.equal(w.state.activity.kind, 'sleep')
  const calm = w.state.body.calm, heard = () => { w.state.unheard = []; w.hear('c') } // his mind hears each one before the next comes
  for (let i = 0; i < 30; i++) heard()
  assert(w.state.body.calm >= calm) // a long talk with one he likes takes nothing from him
  for (let i = 0; i < 20; i++) heard()
  assert(w.state.body.calm < calm - 30)
  for (let i = 0; i < 20; i++) w.hear('c')
  assert.equal(w.state.unheard.length, 10)
})

test('he sits down beside a tree and not with his nose in it, and he sees the cones over him', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2027, 0, 1, 12) })
  setGrow(['drive']); t.after(() => setGrow([]))
  const w = world(t), s = w.state, pine = TREES.find(o => o.model === 'pine')!, off = () => { const a = Math.atan2(pine.x - s.x, pine.z - s.z) - s.heading; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) }
  s.items = []; assert.equal(w.lookAt('pine cone'), 'You see no pine cones here.')
  for (const [d, turn, is] of [[0.4, 0, Math.PI / 2], [0.4, -1, Math.PI / 2], [0.4, 2.5, 2.5], [1.5, 0, 0]] as const) {
    Object.assign(s, { x: pine.x + pine.trunk + d, z: pine.z, heading: -Math.PI / 2 + turn, activity: { kind: 'idle' } })
    if (TREES.some(o => o !== pine && Math.hypot(o.x - s.x, o.z - s.z) - o.trunk < 1)) continue
    w.rest(5); assert(Math.abs(off() - is) < 1e-6, `${d} ${turn}: ${off()}`)
  }
  Object.assign(s, { x: pine.x + pine.trunk + 0.4, z: pine.z }); const hangs = () => w.lookAt('cones')
  assert.match(hangs(), /^Brown cones hang/)
  const all = w.making.tries; t.mock.method(all, 'coneOn', () => false); assert.equal(hangs(), 'You see no pine cones here.'); t.mock.restoreAll()
  for (const [size, is] of [[3.9, false], [4, true]] as const) { const was = TREES.map(o => o.size), near = terrain().treesNear(s.x, s.z, 8); const had = near.map(o => o.size); for (const o of near) o.size = size; assert.equal(/^Brown/.test(hangs()), is, `${size}`); near.forEach((o, i) => { o.size = had[i]! }); assert.deepEqual(TREES.map(o => o.size), was) }
  s.items = [{ id: 'cone', name: 'pine cone', x: s.x + 0.5, z: s.z }]; for (const q of ['cones', 'pine cone']) assert.equal(w.lookAt(q), 'A brown pine cone. It is open and dry.')
})

test('the program was off for hours in the middle of a long walk: it starts, and he stands where he can stand', t => {
  const d = dir(), now = Date.UTC(2027, 5, 1, 9); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now }); let w = world(t, d)
  const a = spot(0, 0), b = spot(3, 0), far = spot(-13, 2); Object.assign(w.state, { x: a[0], z: a[1], activity: { kind: 'walk', path: findPath(a, b), start: now, to: 'another spot', goal: far } }); w.save(); w.stop()
  t.mock.timers.setTime(now + 9 * HOUR); w = world(t, d); const p = poseAt(w.state, w.now()); assert(!walkable(w.state.built).blocked(p.x, p.z)); assert.notEqual(w.state.activity.kind, 'sleep')
})
