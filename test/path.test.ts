/** With "order": a path of stones between two places at his home. It begins at the first one, goes straight to the second one and never another way. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { heap, house, LAND, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { HOUR } from '../src/shared/clock.ts'
import { N } from '../src/shared/ground.ts'
import { ground, isWet, rocksNear, treesNear, type Pt } from '../src/shared/land.ts'
import { HV, keptFree, outOf, placeFor, type Built } from '../src/shared/made.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { airOf, SENSES } from '../src/shared/senses.ts'
import { STEP } from '../src/shared/terrain.ts'
import type { Try } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'

const tries = (action: string, things: string[], idea?: string, on?: string, where?: string): Try => ({ action, things, ...(idea && { idea }), ...(on && { on }), ...(where && { where }) })
const FLAT = ['flat stones'], LIVE = 'home,turns,rows,evening,knack,order,sense,hangs', SHOW = (t: string) => { if (process.env.SHOW) console.log('  ', t); return t }

/** From his door to the fire. */
const PATHS = [
  tries('lay', FLAT, 'a path of flat stones from the door to the fire'), tries('spread', FLAT, 'a path from my door to the fire, so I walk on stone'), tries('make', FLAT, 'a stone path between the door and the fire'), tries('lay', FLAT, 'a path', 'ground', 'from the door to the fire'),
  tries('put', FLAT, 'a straight, narrow path from the house to the fire'), tries('lay', FLAT, 'a good dry way from the door of the house to the ash'), tries('build', FLAT, 'a damn path of flat stones from my house to the fireplace so my feet stay out of the mud'), tries('lay', FLAT, 'path', 'from the door to the fire'),
  tries('pave', FLAT, 'the way between my house and the fire'), tries('press', FLAT, 'a path of stones pressed into the ground from the door towards the fire'), tries('lay', FLAT, 'flat stones from the door to the fire to walk on'),
  tries('lay', FLAT, 'a path from the door down to the fire'), tries('lay', FLAT, 'a path from the door straight out towards the fire'),
]
/** Other things, and words that are not sure. */
const NOT = [
  tries('lay', FLAT, 'a floor of flat stones from the door to the fire'), tries('lay', FLAT, 'a fire ring'), tries('stack', FLAT, 'a ring of flat stones for the fire'), tries('stack', FLAT, 'a wall from the door to the fire'), tries('stack', FLAT, 'a low wall beside the path from the door to the fire'),
  tries('stack', ['1 pole', '3 flat stones'], 'the prop pole standing up on the flat stones, reaching to the left beam', 'flat stones', 'left'), tries('stack', FLAT, 'a prop of flat stones for the beam'), tries('stack', FLAT, 'a heap of flat stones for the path from the door to the fire'),
  tries('stack', FLAT, 'a pile of stones by the door, for a path later'), tries('put', FLAT, 'a heap for later', 'ground by the door'), tries('lay', FLAT, 'a path from the door to the fire, for later'), tries('lay', FLAT, 'stones from the door to the fire'), tries('throw', FLAT, 'from the door to the fire'),
  tries('stack', FLAT, 'a tower on the way from the door to the fire'), tries('lay', FLAT, 'steps for the door'), tries('put', FLAT, 'hot stones from the fire to the door of the house'), tries('lay', FLAT, 'a line of stones from the door to the fire, to show the border of my yard'),
  tries('put', FLAT, 'Flat stones, out of the way, from the door to the wall'), tries('lay', FLAT, 'flat stones, out of the way, from the door to the fire'),
]

const isFree = ([x, z]: Pt) => !treesNear(x, z, 3).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + 1.2) && !rocksNear(x, z, 5).some(r => Math.hypot(r.x - x, r.z - z) < r.r + 0.9) && !isWet(x, z) && ground(x, z) > 0.15 && !sourcesNear([x, z], 1).length
function at(t: TestContext, far = 5.3) {
  const a = his(t, DRY, LIVE), h = house(a.w), door = outOf(h, -0.5, HV + 0.5), line = (to: Pt, d: number): Pt => { const l = Math.hypot(to[0] - door[0], to[1] - door[1]); return [door[0] + ((to[0] - door[0]) * d) / l, door[1] + ((to[1] - door[1]) * d) / l] }
  const fire = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9].map(q => outOf(h, -0.5 + far * Math.sin(q), HV + 0.5 + far * Math.cos(q))).find(p => { for (let d = 0; d <= far; d += 0.25) if (!isFree(line(p, d))) return false; return true })
  assert(fire, 'the land of the test has room for a path')
  a.s.heaps = []; a.s.items = []; a.s.fires = [{ id: 'f900', x: fire[0], z: fire[1], until: a.w.now() - 5 * HOUR }]
  const stones = () => a.w.grown.earth!.areas.near(h.x, h.z, 40).flatMap(g => Object.keys(g.laid).map((k): Pt => { const [x, z] = k.split(',').map(Number); return [(g.i * N + x!) * STEP, (g.j * N + z!) * STEP] }))
  const s = (fire[0] - door[0]) / far, c = (fire[1] - door[1]) / far, along = ([x, z]: Pt) => (x - door[0]) * s + (z - door[1]) * c, aside = ([x, z]: Pt) => Math.abs((x - door[0]) * c - (z - door[1]) * s)
  const left = () => (a.s.carry['flat stone']?.n ?? 0) + a.s.heaps.reduce((n, o) => n + (o.has['flat stone']?.n ?? 0), 0)
  /** He stands beside his door, looks along his wall, and the stones lie beside him. */
  const begins = (n: number) => { a.stand(outOf(h, 1.5, HV + 0.8)); a.s.heading = h.turn + 1.6; if (n) heap(a.w, { 'flat stone': n }) }
  const does = async (words: Try) => { a.s.news = []; const { says } = await a.act('try', { ...words }); return SHOW(`${JSON.stringify(words)}\n   ${says} ${a.s.news.join(' ')}`).split('\n   ')[1]! }
  return { ...a, h, door, fire, far, stones, along, aside, left, begins, does, line, jobs: () => a.w.grown.earth!.jobs.filter(j => j.how === 'lay') }
}
/** All that he laid is on the line, from the door on, without a gap. */
function isOnLine(a: ReturnType<typeof at>, to: number) {
  const all = a.stones(), d = all.map(a.along).sort((p, q) => p - q)
  for (const p of all) assert(a.aside(p) <= 0.31, `${a.aside(p)} aside`)
  assert(d[0]! > -0.1 && d[0]! < 0.75, `it begins ${d[0]} from the door`); assert(d.at(-1)! <= to + 0.01, `${d.at(-1)} of ${to}`); d.forEach((v, i) => assert(!i || v - d[i - 1]! < 0.75, `a gap at ${v}`))
  return d.at(-1)!
}

test('with these words he lays a narrow path from his door to the fire, whichever way he looks', async t => {
  for (const words of PATHS) {
    const a = at(t); a.begins(40); const says = await a.does(words), n = a.stones().length
    assert(n >= 6 && n < 26, `${JSON.stringify(words)}: ${n}. ${says}`); assert(isOnLine(a, a.far - 1.1) > a.far - 1.85, says); assert.equal(n + a.left(), 40); assert.equal(a.jobs().length, 1); assert(a.jobs()[0]!.done)
    assert.match(says, /^You lay flat stones into the ground/); assert.match(says, /from the door to the (fire|ash|fireplace) is done\./); assert.doesNotMatch(says, /\d|mud|better|help|faster/)
  }
})
test('other words and words that are not sure lay no path', async t => {
  for (const words of NOT) { const a = at(t); a.begins(40); a.holds({ pole: 1 }); const says = await a.does(words); assert(!a.jobs().some(j => /^path/.test(j.name)), `${JSON.stringify(words)}: ${says}`) }
})
test('the other way round it begins at the fire', async t => {
  const a = at(t); a.begins(0); a.stand(a.line(a.fire, a.far - 2)); heap(a.w, { 'flat stone': 4 }); const says = await a.does(tries('lay', FLAT, 'a path from the fire to the door'))
  assert.equal(a.stones().length, 4); for (const p of a.stones()) assert(a.along(p) < a.far - 1 && a.along(p) > a.far - 3.2, `${a.along(p)}`); assert.match(says, /begins at the fire and reaches/)
})

test('something stands on the line: he hears what, he keeps his stones, and nothing is laid anywhere', async t => {
  const a = at(t, 6.5), [x, z] = a.line(a.fire, 3.6), put = (o: () => void) => { a.s.heaps = []; a.begins(40); o() }, was = a.s.built, words = PATHS[0]!
  const site = `s${++a.w.state.made}`, older = () => { for (const what of ['frame', 'cover'] as const) thing(a.w, what, { x, z, turn: a.h.turn }, { site, at: a.w.now() - 30 * HOUR }) }
  put(older); assert.match(await a.does(words), /^The old shelter stands between the door and the fire\./); assert.equal(a.stones().length, 0); assert.equal(a.left(), 40); assert.equal(a.jobs().length, 0)
  // He asks for the part before it in his own words.
  put(() => {}); const part = await a.does(tries('lay', FLAT, 'a path from the door to the old shelter')); assert.match(part, /^You lay flat stones/); const end = isOnLine(a, 3.6 - 0.9); assert(end > 0.8, `${end}`); assert.equal(a.stones().length + a.left(), 40)
  a.s.built = was; const n = a.stones().length
  put(() => { a.s.heaps = [...a.s.heaps, { id: 'h901', x, z, has: { stick: { n: 3, old: 0, wet: 0 } } }] }); assert.match(await a.does(words), /^3 sticks lie between the door and the fire\./); assert.equal(a.stones().length, n); assert.equal(a.left(), 40)
  put(() => { thing(a.w, 'table', { x, z, turn: a.h.turn }) }); assert.match(await a.does(words), /^The table stands between the door and the fire\./); assert.equal(a.stones().length, n)
})
test('a place that is not there gives no path in another direction', async t => {
  const a = at(t); a.begins(40); a.s.fires = []; assert.match(await a.does(PATHS[0]!), /^There is no fire or ash at your home\./); assert.equal(a.stones().length, 0); assert.equal(a.left(), 40)
  assert.match(await a.does(tries('lay', FLAT, 'a path from the door to the green tower')), /^You know no "green tower" here\./); assert.equal(a.stones().length, 0)
})
test('with few stones he lays as far as they go from the door, hears how far that is, and goes on later', async t => {
  const a = at(t); a.begins(4); const says = await a.does(PATHS[0]!)
  assert.match(says, /These are enough for .* of the way to the fire\./); assert.match(says, /The path begins at the door and reaches .* of the way to the fire\. You have no more flat stones here\./); assert.equal(a.stones().length, 4); const end = isOnLine(a, 2.8); assert(end < 2.8)
  assert(a.w.describe().includes('path of flat stones from the door to the fire'))
  a.begins(30); assert.match(await a.does(PATHS[2]!), /is done\./); assert(isOnLine(a, a.far - 1.1) > a.far - 1.85); assert.equal(a.jobs().length, 1); assert.equal(a.stones().length + a.left(), 34)
  a.begins(0); assert.match(await a.does(PATHS[0]!), /already/); assert.equal(a.stones().length + a.left(), 34)
})

test('he is stopped before the first stone lies, or after one: he hears just that', async t => {
  for (const laid of [0, 1, 3]) {
    const a = at(t); a.begins(40); a.s.news = []; a.w.making.tries.attempt({ ...PATHS[0]! }); const now = a.s.activity; assert(now.kind === 'try'); const n = now.then.earth!.n
    await a.clock.run(now.start + ((now.until - now.start) * (laid + 0.4)) / n); a.w.making.tries.finish(a.s.activity)
    const says = SHOW(a.s.news.join(' ')), sees = a.w.describe(); assert.equal(a.stones().length, laid, says); assert.equal(a.stones().length + a.left(), 40); assert.equal(a.s.activity.kind, 'idle')
    if (!laid) { assert.match(says, /You stopped\. No flat stone lies between the door and the fire yet\. You still have all that you wanted to lay\./); assert.match(sees, /to the fire \([^)]*nothing lies there yet\)/); assert(!a.s.events.some(e => /Worked on the path/.test(e.text))) }
    if (laid === 1) { assert.match(says, /You stopped\. Only one flat stone lies there, where the path begins at the door\./); assert.match(sees, /only one piece lies there yet/) }
    if (laid < 2) assert.doesNotMatch(says, /reaches/); else assert.match(says, /begins at the door and reaches/)
  }
  const a = at(t); a.begins(1); assert.match(await a.does(PATHS[0]!), /It is only one, and it lies where the path begins\..* Only one flat stone lies there, where the path begins at the door\. You have no more flat stones here\./s)
})

test('nothing is put down or built on it by itself, and a new home does not come there', async t => {
  const a = at(t, 6.5); a.begins(40); await a.does(PATHS[0]!); a.s.heaps = []; const mid = a.line(a.fire, 3), off = ([x, z]: Pt, d: number): Pt => [x + ((a.fire[1] - a.door[1]) / a.far) * d, z - ((a.fire[0] - a.door[0]) / a.far) * d]
  assert.equal(keptFree(a.s, ...mid), 'path'); assert.equal(keptFree(a.s, ...off(mid, 1.2)), undefined); assert.equal(keptFree(a.s, ...off(mid, -1.2)), undefined)
  for (const turn of [0, 1.6, 3.2, 4.8]) { a.stand(mid); a.s.heading = a.h.turn + turn; a.s.carry = {}; a.holds({ stick: 2 }); await a.act('put_down', { what: 'sticks' }); const o = a.s.heaps.at(-1)!; assert(a.aside([o.x, o.z]) > 0.3 || a.along([o.x, o.z]) < 0, `${turn}: ${a.aside([o.x, o.z])}`); a.s.heaps = [] }
  const bench = { ...a.s.built.find(b => b.what === 'table')!, id: '', what: 'bench', name: 'bench' } as Built
  for (const turn of [0, 1.6, 3.2, 4.8]) { const to = placeFor(bench, a.s.built, { x: mid[0], z: mid[1], heading: a.h.turn + turn }, 0, [], a.s.fires); if (to) assert.equal(keptFree(a.s, to.x, to.z), undefined) }
})
test('on the stones no mud comes between his toes and the grass is not cold, and one step beside them it is as before', async t => {
  const a = at(t, 6.5), mid = a.line(a.fire, 3), feels = (key: string, [x, z]: Pt, wet: boolean) => { const air = airOf({ ...a.w.state, x, z } as never, a.w.now()); return SENSES.find(o => o.key === key)!.is({ ...air, inside: false, soil: 1, year: { ...air.year, snow: 0 }, rain: wet ? 0.7 : 0, damp: wet ? 0.7 : 0, warm: 5, hour: 7 }) }
  const before = [feels('mud', mid, true), feels('cold grass', mid, false)]; assert(before.every(v => v > 0), `${before}`); a.begins(40); await a.does(PATHS[0]!)
  const on = a.stones().find(p => Math.abs(a.along(p) - 3) < 0.6)!, beside = a.line(a.fire, 3).map((v, i) => v + [1.5 * (a.fire[1] - a.door[1]) / a.far, -1.5 * (a.fire[0] - a.door[0]) / a.far][i]!) as Pt
  assert.equal(feels('mud', on, true), 0); assert.equal(feels('cold grass', on, false), 0); assert(feels('mud', beside, true) > 0); assert(feels('cold grass', beside, false) > 0)
})
test('his path is there after a new start, and a life without one opens as it was', async t => {
  const a = at(t); a.begins(5); await a.does(PATHS[0]!); const jobs = JSON.stringify(a.jobs()), n = a.stones().length; a.w.save(); a.w.stop()
  const w = new World(a.dir, a.clock.now, a.clock); t.after(() => w.stop())
  assert.equal(JSON.stringify(w.grown.earth!.jobs.filter(j => j.how === 'lay')), jobs); assert.equal(w.grown.earth!.areas.near(LAND.at[0], LAND.at[1], 60).reduce((m, g) => m + Object.keys(g.laid).length, 0), n)
})
