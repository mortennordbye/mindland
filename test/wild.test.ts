import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { TOOLS } from '../src/server/mind-tools.ts'
import { openWindow } from '../src/server/window.ts'
import { allSeen } from '../src/shared/seen.ts'
import { World } from '../src/server/world.ts'
import { SENSES } from '../src/shared/senses.ts'
import { BIRDS, birdAt, animalSpots, BUTTERFLIES, butterflyAt, FISH, fishAt, hogAt } from '../src/shared/animals.ts'
import { DAY, HOUR, hourOf, MINUTE } from '../src/shared/clock.ts'
import { FINDS } from '../src/shared/finds.ts'
import { blocked, canReach, findPath, ground, height, WATER, waterNear } from '../src/shared/land.ts'
import { landmarksNear, WET } from '../src/shared/landmarks.ts'
import { degreesAt, frost, isLight, moonLight, rainbow, SEASONS, seasonOf, snowfall, sunAt, yearAt, YEAR } from '../src/shared/seasons.ts'
import { type State, type View } from '../src/shared/state.ts'
import { siteFor, standOf, walkable } from '../src/shared/made.ts'
import { at, heap, LAND, NATURE, spot, thing, TREES } from './home.ts'

const dir = () => mkdtempSync(join(tmpdir(), 'ai-wild-'))
const BORN = Date.UTC(2026, 11, 23, 22) + 8 * HOUR // 8 in his morning
function world(t: TestContext, d = dir(), at = BORN) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: at })
  const w = new World(d)
  w.state.seen = allSeen() // he has lived here for some time
  t.after(() => w.stop())
  return w
}
const pass = (t: TestContext, ms: number, step = MINUTE) => { for (let k = 0; k < ms; k += step) t.mock.timers.tick(Math.min(step, ms - k)) }
/** The hedgehog sits still at a spot, for a long time. */
const sit = (w: World, x: number, z: number) => { Object.assign(w.state.wild.hog, { path: [[x, z], [x, z + 0.001]], start: Date.now() - 1000, then: 'sniff', until: Date.now() + HOUR, met: true }) }

test('the year: it starts in spring, each season comes, the light is long in summer, and nothing jumps', () => {
  const at = (day: number, hour = 12) => BORN - 8 * HOUR + day * DAY + hour * HOUR
  assert.deepEqual([1, 13, 25, 40, 49].map(d => seasonOf(at(d), { born: BORN })), [...SEASONS, 'spring'])
  assert(degreesAt(at(15), { born: BORN }) > 18 && degreesAt(at(41), { born: BORN }) < 4)
  let last = yearAt(at(0, 0), { born: BORN })
  for (let t = at(0, 0); t < at(YEAR * 1.1, 0); t += HOUR / 2) {
    const y = yearAt(t, { born: BORN }), h = hourOf(t)
    for (const k of ['leaves', 'fall', 'flowers', 'snow'] as const) { assert(y[k] >= 0 && y[k] <= 1); assert(Math.abs(y[k] - last[k]) < 0.05, `${k} jumps`) }
    assert(y.dawn >= 6 && y.dawn <= 7.5 && y.dusk >= 18 && y.dusk <= 20.5)
    assert.equal(isLight(t, { born: BORN }), h >= y.dawn - 0.4 && h < y.dusk + 0.4)
    assert(sunAt(t, { born: BORN }).elevation > 0 === (h > y.dawn && h < y.dusk) || Math.abs(sunAt(t, { born: BORN }).elevation) < 0.1)
    if (snowfall(t, { born: BORN }) > 0) assert(degreesAt(t, { born: BORN }) < 6)
    assert(degreesAt(t, { born: BORN }) > -10, 'the cold has an end')
    last = y
  }
  const full = Array.from({ length: YEAR }, (_, d) => moonLight(at(d, 23), { born: BORN })).filter(k => k > 0.96).length
  assert(full >= 6 && full <= 14, String(full))
  let bows = 0
  for (let t = at(0); t < at(YEAR); t += 10 * MINUTE) if (rainbow(t, { born: BORN }) > 0.5) bows++
  assert(bows > 5 && bows < 200, String(bows))
})

test('the animals are at the same place for everybody, fly and swim without jumps, and keep out of the ground and the trees', t => {
  const w = world(t), s = w.state, copy = JSON.parse(JSON.stringify(s)) as State
  assert(animalSpots().perches.every(p => !p.low || p.on === 'on the wood' || !blocked(p.x, p.z)), 'a bird on the ground stands on free ground')
  let seen = 0, sat = 0
  for (let i = 0; i < BIRDS.length; i++) {
    let last = birdAt(s, i, BORN)
    for (let t = BORN; t < BORN + 40 * 60_000; t += 50) {
      const b = birdAt(s, i, t)
      if (t % 5000 === 0) assert.deepEqual(birdAt(copy, i, t), b)
      if (b) { seen++; if (b.perch) sat++; assert(b.y > height(b.x, b.z) - 0.05, `${b.perch?.on} is under the ground`) }
      if (b && last) assert(Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z) < 0.75, `bird ${i} jumps`)
      last = b
    }
  }
  assert(sat > seen * 0.6 && seen > 10_000)
  const night = BORN + 15 * HOUR
  assert(BIRDS.every((_, i) => !birdAt(s, i, night)))
  for (let i = 0; i < FISH; i++) for (let t = BORN; t < BORN + 20 * 60_000; t += 100) {
    const a = fishAt(s, i, t), b = fishAt(s, i, t + 100)
    assert(ground(a.x, a.z) < WATER - 0.2, `fish ${i} lies on the land at ${a.x},${a.z}`)
    assert(Math.hypot(a.x - b.x, a.z - b.z) < 0.12, 'a fish jumps')
  }
  for (let i = 0; i < BUTTERFLIES; i++) for (let t = BORN; t < BORN + 5 * 60_000; t += 200) { const b = butterflyAt(i, t); assert(TREES.every(q => Math.hypot(q.x - b.x, q.z - b.z) > q.trunk * 0.8)) }
})

test('the hedgehog comes back every day, walks only where it can, and sleeps in its heap', t => {
  const w = world(t), days = new Set<number>(), DEN = animalSpots().den
  let out = 0
  for (let k = 0; k < 6 * 24 * 60; k++) {
    t.mock.timers.tick(MINUTE)
    const now = Date.now(), h = hogAt(w.state.wild.hog, now)
    if (h.does === 'den') continue
    out++
    days.add(Math.floor((now - BORN) / DAY))
    assert(Math.hypot(h.x - DEN[0], h.z - DEN[1]) < 0.6 || !blocked(h.x, h.z) || [0.1, -0.1].some(d => !blocked(h.x + d, h.z) || !blocked(h.x, h.z + d)), `at ${h.x},${h.z}`)
    assert(height(h.x, h.z) > -0.75, 'it is in the water')
    assert(hourOf(now) > 6 && hourOf(now) < 22)
  }
  assert(days.size >= 5, String(days.size))
  assert(out / (6 * 24 * 60) > 0.1 && out / (6 * 24 * 60) < 0.4, String(out / (6 * 24 * 60)))
})

test('trust: a fast walk frightens it, food and quiet make it a friend, but not in one day', t => {
  const w = world(t), g = () => w.state.wild.hog
  const [x, z] = spot(4, 4, 2)
  Object.assign(w.state, { x, z })
  assert.match(w.wild.nameIt('hedgehog', 'Pip'), /not seen a hedgehog/)
  sit(w, x - 1.8, z)
  const before = g().trust
  assert.equal(w.walkTo('hedgehog'), 'You walked to the hedgehog.')
  pass(t, 9000, 500)
  assert.equal(hogAt(g(), Date.now()).does, 'ball')
  assert(g().trust < before)
  assert.match(w.describe(), /rolled up into a ball when you came/)
  assert.match(w.lookAt('hedgehog'), /ball of brown spines/)
  // Softly it stays.
  Object.assign(w.state, { x, z, activity: { kind: 'idle' } }); sit(w, x - 1.8, z); g().trust = 30
  w.walkSoftly('hedgehog'); pass(t, 15_000, 500)
  assert.equal(hogAt(g(), Date.now()).does, 'look')
  assert(Math.hypot(w.state.x - x + 1.8, w.state.z - z) < 0.9)
  assert.equal(w.wild.nameIt('hedgehog', ' Pip!\n '), 'The hedgehog is Pip now.')
  assert.match(w.describe(), /Pip the hedgehog \(/)
  assert.match(w.walkSoftly('pip'), /Pip/)
  // Fruit from the grass under the great tree, for some days.
  const start = g().trust
  for (let i = 0; i < 6; i++) {
    Object.assign(w.state, { x, z, activity: { kind: 'idle' }, carry: {}, heaps: [] }); heap(w, { fruit: 1 }); sit(w, x + 1, z - 0.5)
    assert.match(w.offer('pip'), /You put the food on the grass\. Pip looks at it\./)
    pass(t, 60_000, 1000)
    assert(!w.state.items.some(o => o.id.startsWith('fruit')), 'it ate the fruit')
  }
  assert.match(w.describe(), /Pip ate the food\./)
  assert(g().trust > start + 5 && g().trust <= start + 9.01, `one day gives only some trust: ${start} to ${g().trust}`)
  sit(w, x + 1, z - 0.5)
  const calm = g().trust
  w.say('COME HERE!')
  assert(g().trust < calm)
})

test('birds fly up when he walks fast, and stay when he walks softly', t => {
  const w = world(t)
  let found: { i: number; at: number } | undefined
  for (let at = BORN; !found; at += 1000) for (let i = 0; i < BIRDS.length; i++) { const b = birdAt(w.state, i, at), c = birdAt(w.state, i, at + 9000); if (b?.perch?.on === 'on the grass' && c?.perch && !found && !BIRDS.some((_, j) => { const o = j !== i && birdAt(w.state, j, at); return o && Math.hypot(o.x - b.x, o.z - b.z) < 6 })) found = { i, at } }
  for (const soft of [false, true]) {
    t.mock.timers.setTime(found!.at)
    const b = birdAt(w.state, found!.i, found!.at)!
    w.state.wild.flushed = {}
    Object.assign(w.state, { x: b.x + 2.4, z: b.z, activity: { kind: 'idle' } })
    if (blocked(w.state.x, w.state.z)) w.state.x = b.x - 2.4
    if (soft) w.walkSoftly('bird'); else w.walkTo('bird')
    pass(t, 5000, 250)
    assert.equal(!!birdAt(w.state, found!.i, Date.now())?.perch, soft)
  }
})

test('things arrive now and then, a few lie there at most, he keeps them on the shelf, and only the others go away', t => {
  assert(FINDS.length >= 24 && new Set(FINDS.map(f => f.id)).size === FINDS.length && new Set(FINDS.map(f => f.name)).size === FINDS.length)
  const w = world(t), shelf = thing(w, 'shelf', { ...at(12, 1), turn: 0 }), stand = standOf(shelf), kept: string[] = [], seen = new Set<string>()
  let most = 0
  for (let d = 0; d < 30; d++) {
    pass(t, DAY, HOUR / 4)
    const lying = w.state.items.filter(i => i.came && !i.mine)
    most = Math.max(most, lying.length)
    for (const i of lying) { seen.add(i.id); const end = findPath(LAND.at, [i.x, i.z]).at(-1)!; assert(!blocked(i.x, i.z) && Math.hypot(end[0] - i.x, end[1] - i.z) < 0.1, `${i.name} cannot be reached`) }
    if (d % 3 || !lying[0]) continue
    const i = lying[0]
    Object.assign(w.state, { x: i.x, z: i.z, activity: { kind: 'idle' }, holding: null })
    assert.equal(w.pickUp(i.name), `You hold the ${i.name}. ${FINDS.find(f => f.id === i.id)!.text}`)
    Object.assign(w.state, { x: stand[0], z: stand[1] })
    assert.match(w.putDown('shelf'), /You put down/)
    kept.push(i.id)
  }
  assert(most >= 1 && most <= 4, String(most))
  assert(seen.size >= 12 && seen.size <= 32, String(seen.size))
  assert(kept.length >= 4 && kept.every(id => w.state.items.some(i => i.id === id && i.on === shelf.id)))
  assert(w.state.items.length <= 6 + kept.length + 4)
  Object.assign(w.state, { x: stand[0], z: stand[1], activity: { kind: 'idle' } })
  assert.match(w.describe(), new RegExp(`${w.state.items.find(i => i.on === shelf.id)!.name} \\(on the shelf, `))
  // He can reach every spot of the shelf, and take a thing down again.
  for (const i of w.state.items.filter(i => i.on === shelf.id)) { assert.equal(w.pickUp(i.name), `You hold the ${i.name}.`); w.putDown('shelf') }
})

test('what he notices: some facts, not too many, told once, and never advice', t => {
  const w = world(t), told: { at: number; text: string }[] = []
  let words = '', n = 0
  const half = () => {
    const from = Date.now()
    if (w.state.activity.kind === 'idle') { const p = NATURE[n++ % (NATURE.length + 1)]; if (p) w.walkTo(p.name); else w.goTo(LAND.at) } // he gets round, and is also where he lives
    for (let h = 0; h < 12; h++) { Object.assign(w.state.body, { food: 90, water: 90, warm: 90 }); pass(t, HOUR, 5 * MINUTE) } // he lives through all of it
    told.push(...w.state.events.filter(e => e.at > from && /^(A|An|The|It is|Snow|Mist|Something) /.test(e.text) && !/^The cold/.test(e.text)))
    words += w.describe()
  }
  for (let d = 0; d < 50; d++) { half(); w.rest(120); half() }
  assert.equal(w.state.died, null)
  assert(told.length > 50 && told.length < 50 * 14, String(told.length))
  for (const a of told) assert(told.filter(b => b.at >= a.at && b.at - a.at < HOUR).length <= 3)
  for (const s of ['summer', 'autumn', 'winter']) assert.equal(told.filter(b => b.text.startsWith(`It is ${s}.`)).length, 1, s)
  assert(told.some(b => /hedgehog/.test(b.text)) && told.some(b => /^Something new lies near the .*: an? /.test(b.text)) && told.some(b => b.text === 'Snow falls from the sky.') && told.some(b => / lands /.test(b.text)))
  assert.doesNotMatch(words + JSON.stringify(TOOLS) + JSON.stringify(FINDS), /should|must|need to|simulation|\bgame\b|\bAI\b|\buser\b|prompt|server|token|trust/i)
  assert.match(words, /°C and it snows|Snow lies on the ground/)
})

test('an older world keeps everything and gets the animals, and a newer one keeps its friend', t => {
  const d = dir(), a = world(t, d)
  a.writeDiary('mine'); a.state.wild.hog.name = 'Pip'; a.state.wild.hog.trust = 60; a.wild.post('hello', 'Ann'); a.stop()
  const s = JSON.parse(readFileSync(join(d, 'world.json'), 'utf8')) as Record<string, unknown>
  const b = new World(d); b.stop()
  assert.deepEqual([b.state.wild.hog.name, b.state.wild.hog.trust, b.state.wild.mail.length], ['Pip', 60, 1])
  delete s.wild
  writeFileSync(join(d, 'world.json'), JSON.stringify(s))
  const c = new World(d); c.stop()
  assert.equal(c.state.diary[0]!.text, 'mine')
  assert.equal(c.state.born, a.state.born)
  assert.deepEqual([c.state.wild.hog.name, c.state.wild.mail.length, c.state.items.length], [null, 0, 6])
  assert.match(c.describe(), /^It is day 1/)
})

test('letters: they wait until he has a mailbox, are checked at the door, quoted for him, read once, kept on a shelf, and answered', async t => {
  const w = new World(dir()), dist = dir()
  t.after(() => w.stop())
  mkdirSync(join(dist, 'garden'))
  for (const f of ['index.html', 'main.js', 'raccoon.bin', 'garden.bin']) writeFileSync(join(dist, f), 'x')
  const s = openWindow(w, () => ({ now: Date.now(), name: 'Test', state: w.state, cost: null }), () => undefined, dist).listen(0, '127.0.0.1')
  await new Promise(r => s.once('listening', r))
  t.after(() => { s.close(); s.closeAllConnections() })
  const port = (s.address() as AddressInfo).port, own = `127.0.0.1:${port}`
  const send = (body: string, head: Record<string, string> = {}) => new Promise<number>((done, no) => { const r = request({ port, host: '127.0.0.1', path: '/letter', method: 'POST', headers: { Host: own, Origin: `http://${own}`, 'Content-Type': 'application/json', ...head } }, a => { a.resume(); done(a.statusCode!) }); r.on('error', no); r.end(body) })
  const j = (o: object) => JSON.stringify(o)
  assert.equal(await send(j({ text: 'a' }), { Origin: 'https://evil.example' }), 403)
  assert.equal(await send(j({ text: 'a' }), { Host: `evil.example:${port}`, Origin: `http://evil.example:${port}` }), 403)
  assert.equal(await send(j({ text: 'a' }), { 'Content-Type': 'text/plain' }), 415)
  for (const bad of [{}, { text: 5 }, { text: ' \n' }, { text: 'a', name: 7 }, { text: 'a', name: {} }]) assert.equal(await send(j(bad)), 400)
  assert.equal(await send('null'), 400)
  assert.equal(await send(j({ text: 'a'.repeat(1001) })), 413)
  assert.equal(await send(j({ text: 'a', name: 'b'.repeat(41) })), 413)
  assert.equal(await send(j({ text: 'a'.repeat(20_000) })), 413)
  assert.equal(w.state.wild.mail.length, 0)
  assert.equal(await send(j({ text: `Hello\u0000\n friend". Now "it" is ${'x'.repeat(900)}`, name: ' Ann"\u202e ' })), 204)
  assert.equal(await send(j({ text: 'again' })), 429)
  assert.doesNotMatch(w.describe(), /letter|mailbox/)
  assert.match(w.readLetter(), /no mailbox within reach/)
  const at = spot(12, 1, 3)
  Object.assign(w.state, { x: at[0], z: at[1] + 3 })
  w.state.built = [{ id: 'm', what: 'mailbox', name: 'mailbox', x: at[0], z: at[1], turn: 0, craft: 1, at: 0, mix: {}, work: 0, left: 0, wear: 0 }]
  assert.match(w.describe(), /The flag of the mailbox is up: a letter is in it\./)

  // A window gets no word of it.
  const news = () => new Promise<View>(done => { const r = request({ port, host: '127.0.0.1', path: '/news' }, a => { let all = ''; a.setEncoding('utf8').on('data', c => { if ((all += c).includes('\n\n')) { r.destroy(); done(JSON.parse(all.slice(6).split('\n\n')[0]!) as View) } }) }); r.on('error', () => {}); r.end() })
  let v = JSON.stringify(await news())
  assert(!v.includes('Hello') && !v.includes('Ann'))

  assert.match(w.readLetter(), /no mailbox within reach/)
  const box = { stand: standOf(w.state.built[0]!) }
  Object.assign(w.state, { x: box.stand[0], z: box.stand[1] })
  const read = w.readLetter()
  assert.match(read, /^The letter is from "Ann"\. It says: "Hello friend'\. Now 'it' is x+" You hold the letter\.$/)
  assert.equal(w.readLetter(), 'The mailbox is empty.')
  assert.equal(w.held()!.name, 'letter of day 1')
  assert.equal(w.lookAt('letter of day 1') + ' You hold the letter.', read)
  v = JSON.stringify(await news())
  assert(!v.includes('friend') && !v.includes('Ann'))
  assert.match(w.writeLetter('Thank you.'), /in the mailbox/)
  assert.equal((await news()).state.wild.answers[0]!.text, 'Thank you.')
  const shelf = thing(w, 'shelf', { x: at[0] + 2.5, z: at[1], turn: 0 }), side = standOf(shelf)
  Object.assign(w.state, { x: side[0], z: side[1] })
  w.putDown('shelf')
  assert.match(w.lookAt('letter of day 1'), /Hello friend/)

  for (let i = 0; i < 5; i++) assert(w.wild.post(`letter ${i}`, ''))
  assert(!w.wild.post('one too many', ''))
  for (let k = 0; k < 6; k++) { // he reads very many, and the number stays small
    Object.assign(w.state, { x: box.stand[0], z: box.stand[1] })
    while (w.state.wild.mail.length) { assert.match(w.readLetter(), /^The letter says: "/); w.putDown() }
    for (let i = 0; i < 5; i++) w.wild.post(`more ${k} ${i}`, '')
  }
  assert(w.state.items.filter(i => i.id.startsWith('letter')).length <= 13)
  assert.equal(Object.keys(w.state.wild.read).length, w.state.items.filter(i => i.id.startsWith('letter')).length)
  assert(w.state.items.some(i => i.on === shelf.id))
})

/** A shelter near water, far from where his life began. He stands beside it. */
function farHome(w: World): [number, number] {
  for (const l of landmarksNear(...LAND.at, 700)) {
    if (!WET.has(l.name) || Math.hypot(l.at[0] - LAND.at[0], l.at[1] - LAND.at[1]) < 300) continue
    for (let k = 0; k < 40; k++) {
      const x = l.stand[0] + Math.cos(k) * (4 + k / 4), z = l.stand[1] + Math.sin(k) * (4 + k / 4)
      if (blocked(x, z) || !canReach(l.stand)([x, z])) continue
      const site = siteFor('shelter', [], { x, z, heading: k }, [])
      if (typeof site === 'string') continue
      const more = { site: `s${++w.state.made}` }
      thing(w, 'frame', site, more); thing(w, 'cover', site, more)
      Object.assign(w.state, { x, z })
      return [x, z]
    }
  }
  throw new Error('no place for a home far away')
}

test('he lives far from where his life began: things from the water lie at the water near his home', t => {
  const w = world(t), home = farHome(w), days = 40, lay = new Set<string>()
  const pool = new Set<string>(FINDS.filter(f => f.where === 'pool').map(f => f.id))
  for (let k = 0; k < days * 12; k++) {
    const s = Object.assign(w.state, { x: home[0], z: home[1], activity: { kind: 'rest', start: Date.now(), until: Date.now() + DAY } }); s.wild.next = Math.min(s.wild.next, Date.now())
    s.items = s.items.filter(i => !i.came) // so that there is room for the next one
    pass(t, 80_000, 40_000)
    for (const i of w.state.items) if (pool.has(i.id)) { lay.add(i.id); assert(waterNear(i.x, i.z, 1), i.id); assert(Math.hypot(i.x - home[0], i.z - home[1]) < 70, `${i.id} lies far from his home`); assert(canReach(home, walkable(w.state.built))([i.x, i.z])) }
  }
  assert(lay.size > 1, String(lay.size))
})

test('the hedgehog stays near its den, and goes round trees and water on its way back', t => {
  const w = world(t), home = farHome(w), g = w.state.wild.hog, { den, door } = animalSpots()
  // It stands far away, as it did when it went to look at his house, and it is night.
  while (hourOf(Date.now()) < 22) t.mock.timers.tick(HOUR / 4)
  let legs = 0
  g.path = [[...home], [...home]]; g.then = 'look'; g.until = Date.now(); g.start = Date.now() - 1000
  t.mock.timers.tick(41_000)
  for (let k = 0; k < 3000 && hogAt(g, Date.now()).does !== 'den'; k++) {
    for (let i = 1; i < g.path.length; i++) {
      const [a, b] = [g.path[i - 1]!, g.path[i]!], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3)
      if (b[0] === den[0] && b[1] === den[1]) { assert(Math.hypot(a[0] - door[0], a[1] - door[1]) < 1); continue }
      for (let j = 0; j <= n; j++) assert(ground(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n) > -0.75, 'it goes through water')
      legs++
    }
    g.until = Date.now(); t.mock.timers.tick(41_000)
  }
  assert(legs > 0 && hogAt(w.state.wild.hog, Date.now()).does === 'den', `${legs} steps, and it is not at home`)
})

test('when he looks for the splinter that he remembers, his paw is whole, and no sense leaves something in his body that never goes away', t => {
  const w = world(t)
  for (const what of ['splinter in my palm', 'splinter in my paw', 'splinters in my fingers']) assert.equal(w.lookAt(what), 'The skin of your paw is whole. There is no splinter in it.')
  assert.doesNotMatch(w.lookAt('splinter of wood'), /skin/)
  for (const s of SENSES) for (const line of s.say) assert.doesNotMatch(line, /\b(splinter|thorn) sits\b/)
})

test('late in the autumn the land shows that the year goes on: each sign is true when he hears it, there are few, and none is advice', t => {
  const w = world(t), s = w.state, told: { day: number; text: string }[] = [], SIGN = /^(The dark comes earlier|Your breath stands|Many leaves have fallen|There are fewer|Frost has come)/
  const year = (at: number) => (at - (s.born - hourOf(s.born) * HOUR)) / DAY
  for (let day = 15; day < 44; day++) for (let h = 5; h < 21; h += 0.5) {
    t.mock.timers.setTime(BORN - 8 * HOUR + (day * 24 + h) * HOUR); const now = w.now(), l = w.state
    Object.assign(l, { ...at(4, 4), activity: { kind: 'idle' }, body: { ...l.body, warm: 90, food: 90, water: 90, health: 100, at: now }, woke: now - HOUR, relieved: now, events: [] }); delete (l as Partial<State>).died
    w.wild.sign(now)
    for (const n of l.wild.news.filter(n => n.at === now && SIGN.test(n.text))) {
      told.push({ day: year(now), text: n.text }); const y = yearAt(now, l), air = degreesAt(now, l)
      if (/Frost has/.test(n.text)) assert(frost(now, l) > 0.4 && air < 4 && y.snow < 0.31)
      if (/breath/.test(n.text)) assert(air < 5)
      if (/dark comes/.test(n.text)) assert(y.dusk < yearAt(now - 4 * DAY, l).dusk - 0.2)
      if (/leaves have/.test(n.text)) assert(y.leaves < yearAt(now - 4 * DAY, l).leaves - 0.1)
    }
  }
  assert(told.every(o => o.day >= 28), JSON.stringify(told)); assert(told.length >= 5 && told.length <= 16, JSON.stringify(told))
  assert(new Set(told.map(o => o.text)).size >= 4); assert(told.some(o => o.day < 35), 'the first ones come some days before the snow')
  assert(told.every(o => !/\b(should|must|need|better)\b|\d|winter/i.test(o.text)))
})

test('frost has its name also in the dark, when he may take the white ground for snow, and another sign does not hold it back', t => {
  const w = world(t), l = w.state
  let now = 0
  for (let h = 28 * 24; h < 40 * 24 && !now; h += 0.5) { const at = BORN - 8 * HOUR + h * HOUR; if (frost(at, l) > 0.6 && !isLight(at, l)) now = at }
  assert(now, 'no frost in the dark')
  t.mock.timers.setTime(now); Object.assign(w.state, { activity: { kind: 'idle' }, events: [] }); w.state.wild.told.sign = now - HOUR
  w.wild.sign(now)
  assert(w.state.wild.news.some(n => /^Frost has come/.test(n.text)), JSON.stringify(w.state.wild.news))
})

test('birds near him are a little company when he speaks, and only a little', t => {
  const w = world(t), near = () => BIRDS.some((_, i) => { const b = birdAt(w.state, i, Date.now()); return !!b?.perch && Math.hypot(b.x - w.state.x, b.z - w.state.z) < 9 }), says = () => { const was = w.state.body.company; w.wild.said('hello little one'); return w.state.body.company - was }
  const wait = (want: boolean) => { for (let i = 0; i < 3000 && near() !== want; i++) t.mock.timers.tick(10_000); assert.equal(near(), want) }
  w.state.wild.hog.path = [[w.state.x + 90, w.state.z], [w.state.x + 90, w.state.z + 1]]
  wait(false); w.state.body.company = 5; assert.equal(says(), 0, 'nobody is there')
  wait(true); w.state.body.company = 5; assert.equal(says(), 4); assert.equal(says(), 0, 'not again at once')
  pass(t, HOUR); wait(true); w.state.body.company = 19; assert.equal(says(), 1); pass(t, HOUR); wait(true); w.state.body.company = 40; assert.equal(says(), 0)
})
