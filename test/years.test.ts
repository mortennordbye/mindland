import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { aches, heart } from '../src/server/heart.ts'
import { Memory } from '../src/server/memory.ts'
import { World } from '../src/server/world.ts'
import { ROOM } from '../src/shared/made.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { FINDS, textOf } from '../src/shared/finds.ts'
import { allSeen } from '../src/shared/seen.ts'
import { LOW, needs } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'
import { heap, house, shelter, thing } from './home.ts'

const START = Date.UTC(2027, 0, 1) + 9 * HOUR
const folder = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-years-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test('after years his last years come to mind the most, some old days are still there, and a night is never made of the same ten', t => {
  const m = new Memory(folder(t)), R = dice(99), pick = <T>(a: T[]) => a[Math.floor(R() * a.length)]!, YEARS = 5, YEAR = 48
  const words = 'pool stone water bird smoke night rain leaf paw river moss branch light cloud wind root fern shell sky song'.split(' '), places = ['pool', 'house', 'great tree', 'meadow', 'cave', 'fire']
  const came = Array<number>(YEARS).fill(0), nights: number[] = []
  let now = START, last: number[] = []
  for (let d = 0; d < YEARS * YEAR; d++) {
    for (let k = 0; k < 8; k++) {
      now = START + d * DAY + (k * DAY) / 8
      const place = pick(places)
      if (k % 2) m.keep({ at: now, text: `The ${pick(words)} near the ${pick(words)} makes me think of ${pick(words)}, ${d} ${k}.`, kind: 'kept', place, feeling: 'good', mood: 40 + R() * 40, strength: 0.35 + R() * 0.45 })
      const found = m.recall(`${pick(words)} ${pick(words)} ${place}`, place, 60, now, new Set(last), 4)
      m.came(found, now); last = [...last, ...found.map(o => o.id)].slice(-24)
      if (d >= (YEARS - 1) * YEAR) for (const o of found) { const y = Math.floor((o.at - START) / DAY / YEAR); came[y] = came[y]! + 1 }
    }
    if (d >= YEARS * YEAR - 20) nights.push(...m.forNight(now, now, () => false, R).map(o => o.id))
  }
  const all = came.reduce((a, b) => a + b), late = came.at(-1)! + came.at(-2)!
  assert(late > 0.5 * all && came[0]! > 0.02 * all, `${came}`)
  const often = Math.max(...[...new Set(nights)].map(id => nights.filter(o => o === id).length))
  assert(nights.length >= 150 && often <= 6, `${often} of ${nights.length}`)
  // What he saw long ago still comes when only that fits.
  const otter = m.keep({ at: START + 2 * DAY, text: 'An otter swam round me.', kind: 'kept', place: 'river', feeling: 'glad', mood: 85, strength: 0.7 }); m.came([otter], START + 3 * DAY); m.came([otter], START + 6 * DAY); m.came([otter], START + 9 * DAY)
  assert.equal(m.recall('Is there an otter?', '', 60, now, new Set(), 4)[0]?.text, otter.text)
})

const life = (t: TestContext) => {
  const c = new Virtual(START), w = new World(folder(t), c.now, c); t.after(() => w.stop())
  Object.assign(w.state, { born: START, woke: START, activity: { kind: 'idle' }, seen: allSeen() }); w.mortal = false; w.save = () => {}
  return { c, w, s: () => w.state, t: w.making.tries }
}
const well = (w: World) => Object.assign(w.state.body, { food: 90, water: 90, warm: 80, calm: 80, health: 100 })
const free = (o: ReturnType<typeof life>) => o.c.run(o.c.now() + DAY, () => o.w.state.activity.kind === 'idle')

test('a hedgehog that knows him and sits beside him is small company, a stranger is none, and it never takes the place of a voice', async t => {
  const level = async (trust: number) => {
    const o = life(t), { x, z } = o.s()
    o.s().body.company = 0
    for (let i = 0; i < 40; i++) {
      Object.assign(o.s().wild.hog, { trust, met: true, path: [[x + 0.8, z], [x + 0.8, z + 0.001]], start: o.c.now(), then: 'sit', until: o.c.now() + 2 * HOUR }); well(o.w)
      o.w.mine(); await o.c.run(o.c.now() + HOUR / 5)
    }
    o.w.stop(); return o.s().body.company
  }
  const friend = await level(95), stranger = await level(5)
  assert(friend > 25 && friend < 55, `${friend}`); assert.equal(stranger, 0)
})

test('to be alone comes over him and lets go again, more in the evening and after a visit', t => {
  const { w } = life(t), s = w.state, share = (hours: number[], gone = Infinity) => { let n = 0; for (let d = 0; d < 300; d++) for (const h of hours) { const now = START - hourOf(START) * HOUR + d * DAY + h * HOUR; s.heard = [now - gone]; if (aches(s, now)) n++ } return n / 300 / hours.length }
  const day = share([9, 11, 13]), evening = share([19, 21]), visit = share([9, 11, 13], 5 * HOUR)
  assert(day > 0.03 && day < 0.25 && evening > 0.35 && evening < 0.7 && visit > day + 0.15, `${[day, evening, visit]}`)
  s.body.company = 0; s.heard = []
  const looks = Array.from({ length: 24 }, (_, h) => heart(s, needs(s, START + h * HOUR), START + h * HOUR).company < LOW)
  assert(looks.includes(true) && looks.includes(false)); assert.equal(s.body.company, 0, 'the need itself is still there')
  // Alone for years he can still have a good day.
  const n = needs({ ...s, body: { ...s.body, food: 100, water: 100, warm: 100, calm: 100, purpose: 100 } }, START); assert(n.happy > 60, `${n.happy}`)
})

test('he hears that he has made nothing only when it is so', async t => {
  const o = life(t); well(o.w); o.s().body.purpose = 5; o.w.changed('Made a basket')
  assert.doesNotMatch(o.w.describe(), /made nothing|nothing has come out/)
  await o.c.run(o.c.now() + 1.2 * DAY); o.s().body.purpose = 5; well(o.w)
  assert.match(o.w.describe(), /made nothing|nothing has come out/)
})

test('a letter and the thought of somebody he likes warm him a little, and not again and again', t => {
  const { w } = life(t), b = () => w.state.body
  b().company = 10; w.state.wild.mail = [{ at: START, from: 'Ann', text: 'Hello' }]; w.wild.read(); assert.equal(b().company, 22)
  for (let i = 0; i < 9; i++) w.thinksOf(); assert.equal(b().company, 26)
  b().company = 70; w.thinksOf(); assert.equal(b().company, 70)
})

test('a fire that burns never goes away, however many he makes. The oldest cold ash does', async t => {
  const o = life(t), now = o.c.now(), { x, z } = o.s()
  o.s().fires = Array.from({ length: ROOM.fires }, (_, i) => ({ id: `old${i}`, x: x + 40 + 3 * i, z, until: i === 0 ? now + 14 * HOUR : now - (i + 1) * DAY, coal: 0 }))
  for (let i = 0; i < 40 && !o.s().fires.some(f => !f.id.startsWith('old')); i++) { o.s().carry = { flint: { n: 2, old: 0, wet: 0 }, grass: { n: 2, old: 0, wet: 0 }, stick: { n: 3, old: 0, wet: 0 } }; o.t.attempt({ action: 'hit', things: ['2 flint', '1 grass', '3 sticks'], idea: 'fire' }); await free(o) }
  assert.deepEqual(o.s().fires.map(f => f.id.startsWith('old') ? f.id : 'new'), [...Array.from({ length: ROOM.fires - 1 }, (_, i) => `old${i}`), 'new'])
  // Also when more than so many burn at the same time.
  o.s().fires = Array.from({ length: ROOM.fires + 3 }, (_, i) => ({ id: `old${i}`, x: x + 40 + 3 * i, z, until: o.c.now() + (i + 1) * DAY, coal: 0 }))
  for (let i = 0; i < 40 && !o.s().fires.some(f => !f.id.startsWith('old')); i++) { o.s().carry = { flint: { n: 2, old: 0, wet: 0 }, grass: { n: 2, old: 0, wet: 0 }, stick: { n: 3, old: 0, wet: 0 } }; o.t.attempt({ action: 'hit', things: ['2 flint', '1 grass', '3 sticks'], idea: 'fire' }); await free(o) }
  assert.equal(o.s().fires.length, ROOM.fires + 4)
})

test('food that rots far away says nothing. Near him it says where it lies', async t => {
  const heard = async (dx: number) => {
    const o = life(t), trap = thing(o.w, 'fish trap', { x: o.s().x + dx, z: o.s().z, turn: 0 })
    o.s().heaps = [{ id: 'h', x: trap.x, z: trap.z, in: trap.id, has: { fish: { n: 1, old: 0.99, wet: 0 } } }]
    well(o.w); await o.c.run(o.c.now() + 3 * HOUR); o.w.stop(); return o.s().news.filter(n => /smells bad/.test(n))
  }
  assert.deepEqual(await heard(50), []); assert.deepEqual(await heard(1), ['The fish in the fish trap smells bad. You cannot eat that any more.'])
})

test('what lies loose in the open goes back into the ground, and what is under a roof stays', async t => {
  const o = life(t), h = house(o.w), x = h.x + 12
  const goods = () => ({ leaves: { n: 8, old: 0, wet: 0 }, stick: { n: 8, old: 0, wet: 0 }, stone: { n: 8, old: 0, wet: 0 } })
  o.s().heaps = [{ id: 'out', x, z: h.z, has: goods() }, { id: 'in', x: h.x, z: h.z, has: goods() }]
  for (let d = 0; d < 40; d++) { well(o.w); o.s().built.forEach(b => { b.wear = 0 }); await o.c.run(o.c.now() + DAY) }
  const n = (id: string) => Object.fromEntries(Object.entries(o.s().heaps.find(h => h.id === id)!.has).map(([k, b]) => [k, b.n]))
  assert.equal(n('in').leaves, 8); assert.equal(n('in').stick, 8); assert((n('out').leaves ?? 0) < 3); assert(n('out').stick! < 7 && n('out').stick! > 2); assert.equal(n('out').stone, 8)
  assert.doesNotMatch(o.w.describe(), /smell old/)
})

test('new things lie there also after many years, each another one, and none that he has seen comes again as new', async t => {
  const o = life(t), names: string[] = []
  for (let d = 0; d < 110; d++) { well(o.w); await o.c.run(o.c.now() + DAY); for (const i of o.s().items) if (i.came && !i.mine) { i.mine = true; names.push(i.name); assert(textOf(i.id).length > 20) } }
  const late = names.slice(FINDS.length)
  assert(names.length > FINDS.length + 1 && late.length < 14, `${names.length}`); assert.equal(new Set(names).size, names.length); assert.match(late[0]!, / with an? \w+ thread$/)
  assert.match(textOf('key~6'), /^A heavy iron key.* thread is tied round it, with /)
})

test('the mailbox comes to the home where he lives now, and not because of one visit', async t => {
  const o = life(t); shelter(o.w); for (const b of o.s().built) b.at = START - 10 * DAY
  assert.equal(o.w.making.post(), 'new'); assert.equal(o.w.making.post(), false)
  const old = o.s().built.find(b => b.what === 'mailbox')!, h = { x: o.s().x, z: o.s().z }
  o.s().built = o.s().built.filter(b => b.what === 'mailbox').map(b => ({ ...b, x: h.x + 60 }))
  for (const what of ['frame', 'cover'] as const) thing(o.w, what, { ...h, turn: 0 }, { site: 's9', at: START - 10 * DAY })
  const at = () => o.s().built.find(b => b.what === 'mailbox')!.x
  const until = async (days: number) => { const end = o.c.now() + days * DAY; while (o.c.now() < end) { well(o.w); o.w.mine(); await o.c.run(o.c.now() + HOUR) } }
  await until(1.5); assert.equal(at(), h.x + 60)
  await until(3); assert(Math.abs(at() - h.x) < 8, `${at()} ${h.x} ${old.x}`); assert.equal(o.s().built.filter(b => b.what === 'mailbox').length, 1)
})

test('what is taken apart says if anything of it is good, and a full place is only full where he stands', async t => {
  const o = life(t); thing(o.w, 'garden bed', { x: o.s().x, z: o.s().z + 1, turn: 0 }); assert.match(o.t.takeApart('garden bed'), /Nothing of it is good for anything now/); await free(o)
  for (let i = 0; i < 70; i++) thing(o.w, 'fence', { x: o.s().x + 60 + (i % 10) * 2, z: o.s().z + Math.floor(i / 10) * 2, turn: 0 })
  heap(o.w, { leaves: 12 }); assert.doesNotMatch(o.t.attempt({ action: 'spread', things: ['8 leaves'], idea: 'a bed' }), /no room/)
})

test('a skill gets words also after years, and he feels it when he has not done a thing for long', t => {
  const o = life(t), k = 'singing' as const, sing = (level: number, at: number, told: number) => { o.s().news = []; o.s().skills = { [k]: { level, at, day: 0, times: 0, told } }; o.w.making.finish({ kind: 'sing', start: 0, until: 0 }); return o.s().news.join(' ') }
  assert.match(sing(0.899, START, 3), /not have to think about singing/); assert.match(sing(0.9799, START, 4), /cannot remember how it was/)
  assert.match(sing(0.9, START - 40 * DAY, 4), /slower at singing/); assert.equal(sing(0.9, START - DAY, 4), '')
})
