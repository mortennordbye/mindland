import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { make } from '../src/server/making-tools.ts'
import { landOf } from '../src/server/newland.ts'
import { lived } from '../src/server/stories.ts'
import { World } from '../src/server/world.ts'
import { animalSpots } from '../src/shared/animals.ts'
import { DAY, HOUR, hourOf } from '../src/shared/clock.ts'
import { STUFF } from '../src/shared/craft.ts'
import { blocked, canReach, findPath, treesNear, type Pt } from '../src/shared/land.ts'
import { landmark, landmarksNear, landmarksOf } from '../src/shared/landmarks.ts'
import { firstSourcesNear, sourcesNear } from '../src/shared/nature.ts'
import { drawnAs, isOld, nameOf, PRIZES, printsAt, SIGNS, smokeAt, sunOf } from '../src/shared/olden.ts'
import { knownPlaces } from '../src/shared/seen.ts'
import { apply, diff } from '../src/shared/past.ts'
import { yearAt } from '../src/shared/seasons.ts'
import { ALONE, drawnIn, holdSquare, oldNear, oldOf, SQUARE, squareAt, squaresNear, squaresReady, wideOf, type Old, type Square, type Story } from '../src/shared/stories.ts'
import { openedLand, openLand, PIECE, terrain, type Homeland } from '../src/shared/terrain.ts'
import { visible } from '../src/shared/visible.ts'
import { makePiece, makeTile } from '../src/web/worker.ts'
import { heap, LAND, settle, thing } from './home.ts'

const NOON = Date.UTC(2027, 3, 10, 9)
function world(t: TestContext, d = mkdtempSync(join(tmpdir(), 'ai-stories-')), now = NOON) { t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now }); const w = new World(d); t.after(() => w.stop()); w.state.woke = now; return w }
/** All squares round the start, so many to each side. */
const round = (n: number, h: Homeland = openedLand()): Square[] => { const a = Math.floor((h.at[0] + h.from[0]) / SQUARE), b = Math.floor((h.at[1] + h.from[1]) / SQUARE), out: Square[] = []; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) out.push(squareAt(a + i, b + j)); return out }
/** He stands there now. */
const stand = (w: World, [x, z]: Pt, at: Pt = [x, z + 1]) => { Object.assign(w.state, { x, z, heading: Math.atan2(at[0] - x, at[1] - z), activity: { kind: 'idle' } }); w.stories.pass() }
const well = (w: World) => { const now = w.now(); Object.assign(w.state, { woke: now, relieved: now }); Object.assign(w.state.body, { at: now, food: 90, water: 90, warm: 80, health: 90 }) }
const at = (w: World, o: Old) => stand(w, o.stand, o.at)
const tries = (w: World, action: string, things: string[], on?: string, idea?: string) => make(w, 'try', { action, things, ...(on && { on }), ...(idea && { idea }) })!
/** The first mystery of a kind, near the start or further out. */
const storyOf = (kind: Story['kind']) => { const s = round(5).find(q => q.story?.kind === kind); assert(s, kind); return { square: s, story: s.story! } }
const said: string[] = [], keep = (text: string | undefined) => { assert(text); said.push(text); return text }

test('the land of world 33 stays as it is, to the last tree, and only new places come into it', () => {
  const h = landOf(33)
  openLand(h)
  try {
    const hash = createHash('sha256'), own = new Set(Object.keys(landmarksOfOld()))
    for (let j = -9; j <= 7; j++) for (let i = -6; i <= 10; i++) { const p = terrain().piece(i, j); hash.update(Buffer.from(p.heights.buffer)); hash.update(JSON.stringify([p.trees, p.rocks, p.caves, landmarksOf(i, j).filter(l => own.has(l.name)), firstSourcesNear([i * PIECE + 24, j * PIECE + 24], 24)])) }
    hash.update(JSON.stringify(animalSpots()))
    assert.equal(hash.digest('hex'), 'cc056efaa3c39969859e47f4d80bc238f8ddcedc971ef1d61c4946de98ee2ff1', 'written down before the first place with a story was there')
    assert.equal(oldNear(...h.at, 94).length, 0)
    assert(oldNear(...h.at, 200).length >= 2, 'some are within a short walk')
    assert(round(1, h).some(s => s.story), 'and a mystery is near')
  } finally { openLand(LAND) }
})
const landmarksOfOld = () => ({ lake: 1, pool: 1, river: 1, ford: 1, cave: 1, 'great tree': 1, 'tall rocks': 1, 'thick pines': 1, 'berry bushes': 1, 'clay bank': 1, 'long grass': 1 })

test('no new place stands in or on what he has built, laid down or knows well, and later nothing moves', t => {
  const d = mkdtempSync(join(tmpdir(), 'ai-stories-')), w = world(t, d), before = round(1).flatMap(s => s.all).filter(o => o.name !== 'marked tree')
  assert(before.length > 8)
  // A life from before has these things right where the plan would put its places.
  const [a, b, c] = before as [Old, Old, Old]
  thing(w, 'table', { x: a.at[0], z: a.at[1], turn: 0 }); w.state.fires = [{ id: 'f9', x: b.at[0], z: b.at[1], until: 0 }]
  const known = sourcesNear(c.at, 40).filter(s => Math.floor(s.at[0] / PIECE) === Math.floor(c.at[0] / PIECE) && Math.floor(s.at[1] / PIECE) === Math.floor(c.at[1] / PIECE))
  assert(known.length > 5)
  w.state.seen.things = Object.fromEntries(known.map(s => [s.id, 1]))
  w.save(); w.stop()
  const file = join(d, 'world.json'), old = JSON.parse(readFileSync(file, 'utf8')); delete old.land.clear; writeFileSync(file, JSON.stringify(old))
  const again = new World(d); t.after(() => again.stop())
  const clear = again.state.land.clear!
  assert(clear.length > 3); assert.deepEqual(clear, lived(old))
  const now = round(1).flatMap(s => s.all).filter(o => o.name !== 'marked tree')
  for (const o of now) for (const s of clear) assert(Math.hypot(o.at[0] - s.x, o.at[1] - s.z) >= s.r + wideOf(o.name), `${o.id} stands on his land`)
  assert(!blocked(...a.at) && now.length > 8)
  // What he builds later changes nothing: the circles are kept, and the same places come again.
  thing(again, 'table', { x: now[0]!.at[0] + 8, z: now[0]!.at[1], turn: 0 }); again.save(); again.stop()
  const third = new World(d); t.after(() => third.stop())
  assert.deepEqual(third.state.land.clear, clear); assert.deepEqual(round(1).flatMap(s => s.all).filter(o => o.name !== 'marked tree'), now)
  openLand(LAND)
})

test('each place is free, dry and off the things of the land, and he can stand there', () => {
  const all = round(4)
  for (const s of all) for (const o of s.all) {
    assert(!blocked(...o.stand), `${o.id}: he cannot stand there`)
    if (o.name === 'marked tree') continue
    for (const c of o.solids) {
      assert(blocked(c.x, c.z), `${o.id} is not in the way`)
      assert(!terrain().treesNear(c.x, c.z, 6).some(t => Math.hypot(t.x - c.x, t.z - c.z) < t.trunk + c.r) && !terrain().rocksNear(c.x, c.z, 6).some(t => Math.hypot(t.x - c.x, t.z - c.z) < t.r + c.r), o.id)
      assert(!sourcesNear([c.x, c.z], c.r + 0.2).length, `${o.id} stands on something that he could take`)
    }
  }
  for (const s of all) for (const p of s.story?.trail ?? []) { const [i, j] = [...p].map((v, k) => Math.floor((v + terrain().from[k]!) / SQUARE)); assert.equal(`${i},${j}`, s.key, 'a trail stays in its square, or he does not see it') }
  // From one square to the next no place is the same, and all kinds are there.
  const names = new Set(all.flatMap(s => s.all.map(o => o.name))), kinds = new Set(all.flatMap(s => s.story?.kind ?? []))
  assert(ALONE.every(n => names.has(n))); assert.equal(kinds.size, 5)
  for (const s of round(2)) { const [a, b] = s.key.split(',').map(Number) as [number, number], next = squareAt(a + 1, b); if (s.all[0] && next.all[0]) assert.notEqual(s.all[0].name, next.all[0].name) }
  const share = all.filter(s => s.story).length / all.length
  assert(share > 0.4 && share < 0.85, String(share))
  // The same number gives the same ones, and another number others.
  const was = JSON.stringify(round(1)); openLand({ ...LAND, seed: 5 }); assert.notEqual(JSON.stringify(round(1, LAND)), was); openLand(LAND); assert.equal(JSON.stringify(round(1)), was)
})

test('far away there are always new ones, for years', () => {
  let n = 0
  for (let k = 1; k <= 12; k++) { const s = squareAt(60 * k, -45 * k); n += s.all.length; for (const o of s.all) assert(landmark(o.id)) }
  assert(n > 12, String(n))
})

test('he walks round a place, and not through it', () => {
  let seen = 0
  for (const o of oldNear(...LAND.at, 500).filter(o => ['old well', 'hollow tree', 'old boat'].includes(o.name))) {
    const a: Pt = [o.at[0] + 4 * o.out[1], o.at[1] - 4 * o.out[0]], b: Pt = [o.at[0] - 4 * o.out[1], o.at[1] + 4 * o.out[0]]
    if (blocked(...a) || blocked(...b)) continue
    const way = findPath(a, b)
    for (let i = 1; i < way.length; i++) for (let k = 0; k <= 20; k++) { const x = way[i - 1]![0] + ((way[i]![0] - way[i - 1]![0]) * k) / 20, z = way[i - 1]![1] + ((way[i]![1] - way[i - 1]![1]) * k) / 20; assert(!o.solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r - 0.13), o.id) }
    seen++
  }
  assert(seen > 2)
})

test('he comes to a place: it is a place that he knows, with a name, and it is something large', t => {
  const w = world(t), o = round(1).flatMap(s => s.all).find(o => o.name === 'hollow tree')!
  w.turn(0)
  stand(w, [o.stand[0] + o.out[0] * 6, o.stand[1] + o.out[1] * 6], o.at); w.turn(0)
  assert(w.state.seen.places[o.id], 'he sees it from some steps away'); assert(!w.state.events.some(e => /^Came to/.test(e.text)))
  keep(w.walkTo('hollow tree')); t.mock.timers.tick(60_000)
  assert(w.state.events.some(e => e.text === 'Came to a hollow tree'))
  assert.match(w.describe(), /Around you:.*hollow tree/); assert.equal(visible('Came to a hollow tree'), 'Came to a hollow tree')
  assert(knownPlaces(w.state).some(p => p.name === 'hollow tree'))
  assert.match(keep(w.lookAt('hollow tree')), /has a room in it.*Nuts lie in it/)
  w.namePlace('hollow tree', 'Old Belly'); assert.match(w.lookAt('Old Belly'), /has a room in it/)
  assert.match(keep(make(w, 'gather', { what: 'nuts' })), /take the nuts out/); settle(t, w); assert.equal(w.state.carry.nuts!.n, 4)
  assert.doesNotMatch(w.lookAt('Old Belly'), /Nuts/)
  // It is all in the state, so a window and the look back see it too, and a new start of the program keeps it.
  assert(w.state.seen.old!.did[`${o.id}/nuts`]); assert.deepEqual(JSON.parse(JSON.stringify(w.state.seen.old)), w.state.seen.old)
})

test('each place that stands alone has something to do', t => {
  const w = world(t), one = (name: string) => { const o = oldNear(...LAND.at, 1500).find(o => o.name === name && !squareOf(o).story?.hides.includes(o.id)); assert(o, name); w.state.carry = {}; w.state.holding = null; at(w, o); return o }, squareOf = (o: Old) => squaresNear(...o.at, 0)[0]!
  one('old boat'); keep(w.lookAt('boat')); assert.match(keep(tries(w, 'hit', [], 'the loose boards of the boat')), /come off/); settle(t, w); assert.equal(w.state.carry.board!.n, 3)
  one('broken cart'); keep(w.lookAt('cart')); keep(make(w, 'gather', { what: 'poles' })); settle(t, w); assert.equal(w.state.carry.pole!.n, 2)
  one('old fireplace'); keep(w.lookAt('old fireplace')); keep(make(w, 'gather', { what: 'charcoal' })); settle(t, w); assert(w.state.carry.charcoal!.n > 0)
  one('standing stones'); keep(w.lookAt('standing stones')); keep(tries(w, 'hit', [], 'standing stones')); settle(t, w); heap(w, { stone: 1 })
  const tones = [0, 1, 2].map(() => { const r = keep(tries(w, 'hit', ['1 stone'], 'tall stone')); settle(t, w); return r }); assert.equal(new Set(tones).size, 3, 'they do not all sound the same')
  one('old stump'); keep(w.lookAt('stump')); for (let i = 0; i < 3; i++) { keep(make(w, 'gather', { what: 'axe head' })); settle(t, w) } assert.equal(w.state.carry['axe head']!.n, 1); keep(w.lookAt('stump'))
  heap(w, { stick: 1, vine: 2 }); assert.match(keep(tries(w, 'tie', ['axe head', '1 stick', '2 vines'], undefined, 'an axe')), /full of rust/); settle(t, w); assert(!w.state.carry['stone axe'])
  // The well gives water when its stone is away, and with a long stick that is easier.
  one('old well'); keep(w.lookAt('well')); assert.match(w.drink(), /no water/)
  keep(tries(w, 'press', [], 'the lid of the well')); settle(t, w); assert.match(w.drink(), /no water/); keep(tries(w, 'press', [], 'the lid of the well')); settle(t, w)
  w.state.body.water = 20; assert.equal(w.drink(), 'You drank water.'); settle(t, w); assert(w.state.body.water > 95); keep(w.lookAt('well'))
  const [second] = oldNear(...LAND.at, 1500).filter(o => o.name === 'old well' && !w.state.seen.old!.did[`${o.id}/open`]); at(w, second!); w.state.carry = {}; heap(w, { pole: 1 }); assert.match(keep(tries(w, 'press', ['1 pole'], 'stone lid')), /lean on it/)
})

test('a drawing on a rock, a key and a box: he can solve it with what he sees', t => {
  const w = world(t), { square, story } = storyOf('chest'), rock = oldOf(story.tells!)!, hide = oldOf(story.shows!)!, chest = oldOf(story.end)!
  at(w, rock)
  const picture = keep(w.lookAt('painted rock'))
  assert(picture.includes(story.sign) && picture.includes(drawnAs(hide.id)) && picture.includes(sunOf(story.side)), picture)
  const dx = hide.at[0] - rock.at[0], dz = hide.at[1] - rock.at[1]; assert.equal(story.side, Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 'sunrise' : 'sunset') : dz < 0 ? 'midday' : 'night')
  at(w, chest)
  assert.match(keep(w.lookAt('box')), new RegExp(`a ${story.sign} is scratched`)); assert.match(keep(tries(w, 'press', [], 'box')), /does not|stops/); settle(t, w)
  at(w, hide)
  assert.match(w.describe(), /something/i, 'on his way he sees that something is there'); keep(w.pickUp('something')); settle(t, w)
  const key = w.state.items.find(i => i.id === w.state.holding)!; assert.equal(key.name, `iron key with a ${story.sign}`)
  assert.equal(w.lookAt(key.name), keep(w.lookAt(key.name)))
  assert.doesNotMatch(w.stories.near(hide), /something/i)
  // The key of another box does not fit.
  at(w, chest); const other = w.state.items; w.state.items = [...other.filter(i => i !== key), { ...key, id: 'old:key:99,99:snail', name: 'iron key with a snail' }]; w.state.holding = 'old:key:99,99:snail'
  assert.match(keep(tries(w, 'press', ['iron key with a snail'], 'box')), /does not turn/); settle(t, w)
  w.state.items = other; w.state.holding = key.id
  const opened = keep(w.putDown('the box')); assert.match(opened, /The lid|the lid/); settle(t, w)
  assert(w.state.items.some(i => i.id === `old:${story.prize}:${square.key}`) || w.state.carry['old knife'] || w.state.carry.pot, story.prize)
  assert.match(keep(w.lookAt('box')), /stands open/); assert(w.state.events.some(e => /old box/.test(e.text)))
})

test('the box opens with hard blows too', t => {
  const w = world(t), { story } = storyOf('chest'); at(w, oldOf(story.end)!); heap(w, { stone: 2 })
  for (let i = 0; i < 6; i++) { keep(tries(w, 'hit', ['1 stone'], 'box')); settle(t, w) }
  assert(w.state.seen.old!.did[`${story.end}/open`])
})

test('cuts in trees lead from one tree to the next, and to a stone with something under it', t => {
  const w = world(t), { square, story } = storyOf('marks'), first = square.all.find(o => o.name === 'marked tree')!, end = oldOf(story.end)!
  assert(story.trail.every(p => treesNear(...p, 0.5).length))
  at(w, first); assert(w.state.news.some(n => /Three old cuts/.test(n))); keep(w.lookAt('marked tree'))
  for (let i = 0; i < 6 && Math.hypot(w.state.x - end.at[0], w.state.z - end.at[1]) > 3; i++) { keep(w.walkTo('marked tree')); t.mock.timers.tick(120_000); w.turn(0) }
  assert(Math.hypot(w.state.x - end.at[0], w.state.z - end.at[1]) < 3, 'the line on each tree points to the next one')
  assert.match(keep(w.lookAt('marked stone')), /Three cuts/); assert.match(keep(tries(w, 'press', [], 'marked stone')), /falls over/); settle(t, w); assert(w.state.seen.old!.did[`${end.id}/open`]); keep(w.lookAt('marked stone'))
})

test('three pieces of a plate show a place together, and there he can dig', t => {
  const w = world(t), { square, story } = storyOf('plate'), end = oldOf(story.end)!
  for (const id of story.hides) { w.state.holding = null; at(w, oldOf(id)!); keep(make(w, 'gather', { what: 'something' })); settle(t, w); const i = w.state.items.find(i => i.id === w.state.holding)!; keep(w.lookAt(i.name)) }
  const all = w.state.items.filter(i => i.id.startsWith('old:plate')); assert.equal(all.length, 3); assert.equal(new Set(all.map(i => i.name)).size, 3)
  for (const i of all) Object.assign(i, { x: w.state.x + 0.3, z: w.state.z }); w.state.holding = null
  const whole = keep(tries(w, 'press', all.map(i => i.name), undefined, 'the plate')); assert(whole.includes(sunOf(story.side)) && whole.includes(drawnAs(story.shows!)), whole); settle(t, w)
  const by = oldOf(story.shows!)!, dx = end.at[0] - by.at[0], dz = end.at[1] - by.at[1]; assert(Math.hypot(dx, dz) < 15); assert.equal(story.side, Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 'sunrise' : 'sunset') : dz < 0 ? 'midday' : 'night')
  at(w, end); keep(w.lookAt('low mound')); assert.match(keep(tries(w, 'dig', [], 'ground')), /thin old lid/); settle(t, w); assert(w.state.seen.old!.did[`${end.id}/open`]); assert(square)
})

test('footprints are there in the wet morning and not at noon, and they lead to a den; feathers lead to a hollow', t => {
  const w = world(t), hours = (from: number) => { let at = from; while (Math.floor(hourOf(at)) !== 7) at += HOUR / 4; return at }
  for (const kind of ['tracks', 'feathers'] as const) {
    const { story } = storyOf(kind), end = oldOf(story.end)!
    let now = hours(w.now() + DAY); t.mock.timers.setTime(now); well(w)
    stand(w, story.trail[0]!); assert(printsAt(now, w.state) > 0.25)
    assert(w.state.news.some(n => (kind === 'tracks' ? /Footprints/ : /feather/).test(n)), kind); said.push(...w.state.news)
    for (let i = 0; i < 9 && Math.hypot(w.state.x - end.at[0], w.state.z - end.at[1]) > 3; i++) { well(w); keep(w.walkTo(kind === 'tracks' ? 'footprints' : 'feathers')); settle(t, w); w.turn(0) }
    assert(Math.hypot(w.state.x - end.at[0], w.state.z - end.at[1]) < 3, `${kind} end at the place`)
    keep(w.lookAt(end.name)); assert.match(keep(make(w, 'gather', {})), kind === 'tracks' ? /arm into the hole/ : /feathers to one side/); settle(t, w); assert(w.state.seen.old!.did[`${end.id}/open`])
  }
  let dry = 0
  for (let d = 0; d < 20; d++) { let at = hours(NOON + d * DAY) + 7 * HOUR; if (yearAt(at, w.state).snow < 0.1 && printsAt(at, w.state) < 0.25) dry++ }
  assert(dry > 8, 'at noon the ground is mostly dry')
})

test('smoke far away on some mornings, and nobody at the ash when he comes there', t => {
  const w = world(t), fire = oldNear(...LAND.at, 1500).find(o => o.name === 'old fireplace')!
  let mornings = 0, at_ = 0
  for (let d = 0; d < 60; d++) for (let h = 0; h < 24; h++) { const now = NOON + d * DAY + h * HOUR, k = smokeAt(fire, now, w.state); if (k > 0) { const o = hourOf(now); assert(o > 4 && o < 12, String(o)) } if (k > 0.8 && !(at_ && now - at_ < DAY)) { mornings++; at_ = now } }
  assert(mornings >= 3 && mornings < 25, String(mornings))
  t.mock.timers.setTime(at_); w.state.woke = at_; w.state.relieved = at_
  const far: Pt = [[60, 0], [0, 60], [-60, 0], [0, -60], [50, 50], [-50, 50]].map(([a, b]): Pt => [fire.at[0] + a!, fire.at[1] + b!]).find(p => !blocked(...p))!
  stand(w, far, fire.at); assert(w.state.news.some(n => /thin smoke/.test(n))); said.push(...w.state.news); keep(w.lookAt('smoke'))
  const says = keep(w.walkTo('smoke')); assert.match(says, /where the smoke goes up/)
  assert.equal(smokeAt(fire, at_, w.state, 3), 0, 'near it there is none'); at(w, fire); assert.match(keep(w.lookAt('old fireplace')), /still warm. Nobody is here/)
})

test('the small things: flowers that he sows, a flute, a cloth, and his own paw on the wall', t => {
  const w = world(t), give = (what: string) => { const id = `old:${what}:3,4`; w.state.items = [...w.state.items, { id, name: nameOf(id), x: w.state.x, z: w.state.z, mine: true }]; w.state.holding = id; return keep(w.lookAt(nameOf(id))) }
  for (const p of PRIZES) if (p !== 'knife' && p !== 'pot') assert(give(p).length > 20)
  w.state.items = w.state.items.filter(i => !isOld(i.id)); give('flute'); keep(tries(w, 'press', ['wooden flute'], undefined, 'play')); settle(t, w); assert(w.state.events.some(e => e.text === 'Played on a wooden flute'))
  give('cloth'); keep(tries(w, 'spread', ['warm cloth'], 'my shoulders')); settle(t, w); assert(w.state.glow > w.now())
  w.state.glow = 0; assert.match(make(w, 'wear', { thing: 'warm cloth' })!, /round your shoulders/); settle(t, w); assert(w.state.glow > w.now()); assert.equal(w.state.wears ?? null, null)
  give('bag'); assert.match(keep(tries(w, 'plant', ['small bag of seeds'], 'ground')), /earth over them/); settle(t, w)
  assert.equal(w.state.seen.old!.flowers!.length, 1); assert(!w.state.items.some(i => i.id === 'old:bag:3,4')); keep(w.lookAt('seedlings'))
  t.mock.timers.setTime(w.now() + 7 * DAY); well(w); w.stories.pass(); assert(w.state.news.some(n => /flowers stand/.test(n))); said.push(...w.state.news); keep(w.lookAt('flowers'))
  // On the rock he leaves a print, and what he draws there needs no sheet and stays on it.
  const { story } = storyOf('chest'), rock = oldOf(story.tells!)!; at(w, rock); w.state.carry = {}; heap(w, { charcoal: 3 })
  keep(tries(w, 'press', ['charcoal'], 'rock')); settle(t, w); assert.equal(w.state.seen.old!.marks![rock.id]!.length, 1); assert.match(keep(w.lookAt('painted rock')), /print of your own paw/)
  well(w); assert.match(w.draw('A tree', [{ colour: 'black', width: 2, points: [10, 10, 50, 50] }]), /drew|picture/i); settle(t, w); w.stories.pass()
  assert(w.state.seen.old!.marks![rock.id]!.some(m => 'strokes' in m)); assert.equal(w.state.drew, null); assert.match(w.lookAt('painted rock'), /What you drew/)
  const cave = [...Array(20).keys()].flatMap(k => terrain().cavesNear(LAND.at[0], LAND.at[1], 80 + 40 * k)).find(c => drawnIn(c) !== undefined)!
  stand(w, [cave.x, cave.z]); assert(w.state.news.some(n => /Old drawings/.test(n))); keep(w.lookAt('drawings')); keep(w.lookAt('cave'))
})

test('the look back shows a place as it was, and a window gets the same places from its workers', t => {
  const w = world(t), { square, story } = storyOf('chest'), chest = oldOf(story.end)!, before = JSON.parse(JSON.stringify(w.state))
  at(w, chest); heap(w, { stone: 2 }); for (let i = 0; i < 6; i++) { tries(w, 'hit', ['1 stone'], 'box'); settle(t, w) }
  const after = JSON.parse(JSON.stringify(w.state)), then = apply(before, diff(before, after)!) as typeof after
  assert(!before.seen.old?.did[`${chest.id}/open`]); assert.deepEqual(then.seen.old, after.seen.old); assert(then.seen.old.did[`${chest.id}/open`])
  const own = terrain(), i = Math.floor(chest.at[0] / PIECE), j = Math.floor(chest.at[1] / PIECE), made = makePiece(own, i, j)
  assert.equal(made.square.key, square.key)
  openLand({ ...LAND, seed: 7 }); openLand(LAND) // a window that begins: it knows no square yet
  assert.equal(squaresReady(...chest.at, 0).length, 0); holdSquare(made.square); assert.deepEqual(squaresReady(...chest.at, 0), [square]); assert.deepEqual(squareAt(...square.key.split(',').map(Number) as [number, number]), square)
  const tile = makeTile(terrain(), 'fine', Math.floor(chest.at[0] / 96), Math.floor(chest.at[1] / 96))
  assert(tile.rocks.some(r => r.wood && Math.hypot(r.x - chest.at[0], r.z - chest.at[1]) < 1), 'it is on the map')
})

test('what he reads is a fact: no numbers, no words of ours, no advice, and nobody watches him', () => {
  const all = [...said, ...PRIZES, ...SIGNS]
  assert(all.length > 80, String(all.length))
  for (const text of all) {
    assert.doesNotMatch(text, /\d/, text)
    assert.doesNotMatch(text, /\b(you (can|could|should|must|need|may)|try to|perhaps|puzzle|mystery|quest|clue|solve|seed of the|generated|program|game|player|item|object|watch(es|ed|ing)? you|look(s|ing)? at you|undefined|NaN|null)\b/i, text)
  }
  for (const e of ['Came to an old boat', 'Opened an old box with a key', 'Found an iron key with a bird', 'Took boards from an old boat', 'Saw smoke far away', 'Played on a wooden flute']) assert.equal(visible(e), e)
  assert(STUFF['old knife'] && STUFF['axe head'])
  assert(landmarksNear(...LAND.at, 200).length > 5 && canReach(LAND.at)(LAND.at))
})
