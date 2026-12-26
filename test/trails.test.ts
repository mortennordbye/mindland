/** His paths: how the ground wears and grows green again, the lines that come of it, what he hears of them, and the start from his old walks. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test, type TestContext } from 'node:test'
import { LAND, spot } from './home.ts'
import { quiet } from './quick.ts'
import { live } from '../tools/grow-lives.ts'
import { POLICIES } from '../tools/minds.ts'
import type { Lends } from '../src/server/part.ts'
import { isFact } from '../src/server/said.ts'
import { oldWalks, Trails } from '../src/server/trails.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, MINUTE, until } from '../src/shared/clock.ts'
import { setGrow } from '../src/shared/grow.ts'
import { findPath, type Pt } from '../src/shared/land.ts'
import { landmarksNear } from '../src/shared/landmarks.ts'
import type { State } from '../src/shared/state.ts'
import { openLand } from '../src/shared/terrain.ts'
import { BARE, fade, FLAT, freshTrails, HALF, joins, linesOf, MOST_CELLS, MOST_PATHS, MOST_POINTS, MOST_WEAR, STEP_ADDS, tread, wearAt, type TrailsFile } from '../src/shared/trails.ts'
import { feed, fresh, lushOf } from '../src/shared/sprout.ts'
import { tufts } from '../src/web/sprout.ts'
import { stands, worn } from '../src/web/trails.ts'

const T0 = Date.UTC(2026, 10, 2, 1), NOON = T0 + until(12, T0)
const newDir = (t: TestContext) => { const d = mkdtempSync(join(tmpdir(), 'ai-trails-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const lends = (dir: string) => ({ dir, body: undefined }) as unknown as Lends
afterEach(() => { setGrow([]); openLand(LAND) })
const often = (f: TrailsFile, n: number, a: Pt, b: Pt) => { for (let i = 0; i < n; i++) i % 2 ? tread(f, b, a) : tread(f, a, b) }
/** A state on this land, at noon, with a shelter there and a place that he knows. */
function state(t: TestContext): { s: State; home: Pt; place: Pt; what: string } {
  const w = new World(newDir(t), () => NOON, { now: () => NOON, after: () => () => {}, wait: () => Promise.resolve() }), home = spot(4, 4), k = landmarksNear(...home, 60).filter(l => { const d = Math.hypot(l.stand[0] - home[0], l.stand[1] - home[1]); return d > 22 && l.name !== 'stream' && l.name !== 'river' && Math.hypot(findPath(home, l.stand).at(-1)![0] - l.stand[0], findPath(home, l.stand).at(-1)![1] - l.stand[1]) < 0.5 })[0]!
  const s: State = { ...w.state, x: home[0], z: home[1], woke: NOON, activity: { kind: 'idle' }, built: [{ id: 'b1', what: 'frame', name: 'frame', x: home[0], z: home[1], turn: 0, craft: 0.5, at: NOON - DAY, mix: {}, work: 1, left: 0, wear: 0, site: 's1', side: '' } as unknown as State['built'][number]], seen: { places: { [k.id]: { at: NOON, what: k.name, spot: k.at, stand: k.stand } }, things: {}, own: [], news: [] } }
  return { s, home, place: k.stand, what: k.name }
}

test('9 walks on one line lay the grass flat, 17 make bare earth, and 12 days without a walk take half of it away', () => {
  const f = freshTrails(T0), a: Pt = [10.5, 20.5], b: Pt = [30.5, 20.5], mid = () => wearAt(f, 20, 20.5)
  often(f, 1, a, b); assert.equal(mid(), STEP_ADDS)
  often(f, 6, a, b); assert(mid() < FLAT)
  often(f, 2, a, b); assert(mid() >= FLAT && mid() < BARE)
  often(f, 8, a, b); assert(mid() >= BARE)
  const was = mid(); for (let h = 1; h <= HALF * 24; h++) fade(f, T0 + h * HOUR)
  assert(Math.abs(mid() - was / 2) < 0.01, `${was} became ${mid()}`)
  for (let h = 1; h <= 80 * 24; h++) fade(f, T0 + HALF * DAY + h * HOUR)
  assert.deepEqual(f.wear, {}, 'in the end nothing is left')
})

test('two ways one step apart become one, and the faintest cells go first', () => {
  const f = freshTrails(T0)
  for (let i = 0; i < 12; i++) { f.last = undefined; tread(f, [0.5, 0.5 + (i % 2)], [25.5, 0.5 + (i % 2)]) }
  const { lines } = linesOf(f); assert.equal(lines.length, 1); assert(lines[0]!.length <= 6)
  often(f, 6, [0.5, 50.5], [40.5, 50.5])
  for (let j = 0; j < 60; j++) tread(f, [100.5, j * 3 + 0.5], [200.5, j * 3 + 0.5])
  assert(Object.keys(f.wear).length <= MOST_CELLS); assert(wearAt(f, 20.5, 50.5) > 0.2, 'what he goes often stays')
})

test('the lines of a crossing meet, and a window gets few of them', () => {
  const f = freshTrails(T0); often(f, 20, [0.5, 15.5], [30.5, 15.5]); often(f, 20, [15.5, 0.5], [15.5, 30.5])
  const { lines, key } = linesOf(f); assert.equal(lines.length, 4)
  const ends = lines.flatMap(l => [l[0]!, l.at(-1)!]).map(p => p.slice(0, 2).join()); assert(ends.some(e => ends.filter(o => o === e).length === 4), ends.join(' '))
  assert.equal(linesOf(f).key, key); assert.equal(linesOf(freshTrails(T0)).key, '')
  const many = freshTrails(T0); for (let j = 0; j < 45; j++) for (let k = 0; k < 9; k++) for (let i = 0; i < 24; i++) { many.last = undefined; tread(many, [i * 4 + 5 * Math.sin(i + j), j * 9], [i * 4 + 4 + 5 * Math.sin(i + 1 + j), j * 9]) }
  const all = linesOf(many); assert(all.lines.length <= MOST_PATHS); assert(all.lines.reduce((n, l) => n + l.length, 0) <= MOST_POINTS); assert(JSON.stringify(all).length < 8000)
  assert(quiet(() => linesOf(many), 3) < 60)
})

test('a line has the names of places that he knows at both ends, or none', t => {
  const { s, home, place, what } = state(t), line = [[...place, 0.5], [...home, 0.5]] as [number, number, number][]
  assert.deepEqual(joins(line, s), ['your shelter', `the ${what}`])
  for (const wet of ['river', 'stream'] as const) assert.deepEqual(joins(line, { ...s, seen: { ...s.seen, places: Object.fromEntries(Object.entries(s.seen.places).map(([k, p]) => [k, { ...p, what: wet }])) } }), ['your shelter', `the ${wet}`])
  assert.equal(joins([[...home, 0.5], [home[0] + 40, home[1] - 70, 0.5]], s), undefined)
  assert.equal(joins(line, { ...s, seen: { ...s.seen, places: {} } }), undefined)
})

test('his walks go into the ground as he turned round the trees, also when he stops on the way, and a jump does not', t => {
  const { s, home, place } = state(t), dir = newDir(t), p = new Trails(lends(dir)), path = findPath(home, place), there: State = { ...s, x: place[0], z: place[1] }
  p.pulse(s, NOON); assert.equal(existsSync(join(dir, 'trails.json')), false, 'no file before he went somewhere'); assert.equal(p.shows(), undefined)
  p.pulse({ ...s, activity: { kind: 'walk', path, start: NOON, to: 'x' } } as State, NOON); p.pulse(there, NOON + 60_000)
  const cells = Object.keys(p.file!.wear).length, long = path.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - path[i - 1]![0], q[1] - path[i - 1]![1]) : 0), 0)
  assert(cells > long * 0.8 && cells < long * 1.8, `${cells} cells for ${long} m`)
  const before = JSON.stringify(p.file!.wear)
  p.pulse({ ...s, x: home[0] + 200, z: home[1] }, NOON + 61_000); p.pulse(s, NOON + 62_000); assert.equal(JSON.stringify(p.file!.wear), before, 'nobody walked')
  p.pulse({ ...s, activity: { kind: 'walk', path, start: NOON + 63_000, to: 'x' } } as State, NOON + 63_000)
  const [a, b] = [path[0]!, path[1]!], half: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  p.pulse({ ...s, x: half[0], z: half[1] }, NOON + 64_000)
  const twice = Object.values(p.file!.wear).filter(v => v > STEP_ADDS * 1.5).length, part = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2
  assert(twice <= part * 1.8 + 2 && twice >= part * 0.6 - 2, `${twice} cells for ${part} m`)
})

test('he hears of a path once for each step, one in a day, when he sees it, and all of it is a fact', t => {
  const { s, home, place, what } = state(t), dir = newDir(t), f = freshTrails(NOON), path = findPath(home, place), walk = (n: number) => { for (let k = 0; k < n; k++) { f.last = undefined; for (let i = 1; i < path.length; i++) tread(f, path[i - 1]!, path[i]!) } }
  const texts: string[] = [], part = (now: number) => { writeFileSync(join(dir, 'trails.json'), JSON.stringify(f)); const p = new Trails(lends(dir)); p.pulse(s, now); return p }
  walk(10)
  let p = part(NOON), facts = p.tell(s, NOON); assert.equal(facts.length, 1); assert.match(facts[0]!.text, new RegExp(`(lies|trodden) flat in a line from your shelter to the ${what}\\. Your own feet made it\\.$`)); texts.push(facts[0]!.text)
  assert.deepEqual(p.tell({ ...s, x: home[0] + 300 }, NOON), [], 'he does not see it from there'); assert.deepEqual(p.tell(s, NOON + 12 * HOUR), [], 'and not in the dark')
  p.told([facts[0]!.key], NOON); assert.deepEqual(p.tell(s, NOON + HOUR), [])
  Object.assign(f, structuredClone(p.file)); assert.deepEqual(part(NOON).tell(s, NOON + DAY), [], 'nothing new, also after a new start')
  walk(12); p = part(NOON); assert.deepEqual(p.tell(s, NOON), [], 'one in a day')
  facts = p.tell(s, NOON + DAY); assert.equal(facts[0]!.text, `The path from your shelter to the ${what} is bare earth.`); texts.push(facts[0]!.text); p.told([facts[0]!.key], NOON + DAY)
  Object.assign(f, structuredClone(p.file)); const at = f.heard![`your shelter>the ${what}`]!.at; f.wear = {}; p = part(NOON)
  facts = p.tell({ ...s, x: at[0], z: at[1] }, NOON + 2 * DAY); assert.match(facts[0]!.text, new RegExp(`old path to the ${what}\\.$`)); texts.push(facts[0]!.text); p.told([facts[0]!.key], NOON + 2 * DAY)
  Object.assign(f, structuredClone(p.file)); walk(20); p = part(NOON)
  facts = p.tell(s, NOON + 3 * DAY); assert.match(facts[0]!.text, /^A line of bare earth goes from your shelter/); assert.match(facts[0]!.key, / 2$/); texts.push(facts[0]!.text)
  for (const x of texts) assert(isFact(x), x)
  assert(quiet(() => { for (let i = 0; i < 20; i++) p.tell(s, NOON + 3 * DAY) }) < 20)
})

/** A journal as it is on the disk, of a life that went between two places. No word of a real one. */
const journal = (what: string, n: number) => { let id = 0; const step = (at: number, place: string, to?: string) => JSON.stringify({ id: ++id, at, kind: 'thought', place, did: to ? [{ name: 'walk_to', input: { target: to }, result: `You walked to the ${to}.`, ok: true }] : [] }); return Array.from({ length: n }, (_, i) => `${step(NOON - DAY + i * 600_000, i % 2 ? what : 'shelter', i % 2 ? 'shelter' : what)}\n`).join('') }
const settled = async (p: Trails) => { while (p.reading) await new Promise(r => setImmediate(r)) }

test('the first start puts his old walks into the ground, and only once', async t => {
  const { s, home, what } = state(t), dir = newDir(t)
  writeFileSync(join(dir, 'journal.jsonl'), `${journal(what, 24)}{"id":99,"at":1,"pla`)
  const p = new Trails(lends(dir)); p.pulse(s, NOON); assert.equal(p.shows(), undefined); await settled(p)
  const { lines } = p.shows()!; assert(lines.some(l => joins(l, s)?.join() === `your shelter,the ${what}`), JSON.stringify(lines))
  assert(wearAt(p.file!, ...home) > 0 || Object.keys(p.file!.wear).length > 15); assert.equal(p.shows(), p.shows(), 'the same object until something changes')
  assert.doesNotMatch(JSON.stringify(p.file), /thought|walk/)
  writeFileSync(join(dir, 'trails.json'), JSON.stringify(p.file)); const q = new Trails(lends(dir)); q.pulse(s, NOON); assert.equal(q.reading, false); assert.equal(q.shows()!.key, p.shows()!.key)
  const other = newDir(t); writeFileSync(join(other, 'journal.jsonl'), 'no journal\n[]\nnull\n'); const r = new Trails(lends(other)); r.pulse(s, NOON); await settled(r); assert.deepEqual(r.file!.wear, {})
  const cut = new Trails(lends(dir)); rmSync(join(dir, 'trails.json')); cut.pulse(s, NOON); cut.close(); await new Promise(r => setTimeout(r, 20)); assert.equal(existsSync(join(dir, 'trails.json')), false, 'a start that was cut begins again')
})

test('a broken file is none, so his old walks give the paths again', async t => {
  const { s, what } = state(t), dir = newDir(t); writeFileSync(join(dir, 'journal.jsonl'), journal(what, 24))
  for (const bad of ['{"v":1,"wear":{"1,', 'null', '{"v":1,"wear":null}']) { writeFileSync(join(dir, 'trails.json'), bad); const p = new Trails(lends(dir)); p.pulse(s, NOON); assert(p.reading, bad); await settled(p); assert(p.shows(), bad) }
})

test('the first start makes the land in small pieces before it asks for a place', t => {
  const { s } = state(t), data = Buffer.from('no journal\n'), steps = () => { let n = 0; for (const _ of oldWalks(data, s, freshTrails(NOON))) n++; return n }
  openLand({ ...LAND, seed: (LAND as { seed: number }).seed + 1 } as typeof LAND); assert(steps() > 50)
})

test('a day that is still to come does not keep him silent, and a path that no window gets is not gone', t => {
  const { s, home, place, what } = state(t), dir = newDir(t), f = freshTrails(NOON), path = findPath(home, place), open = () => { writeFileSync(join(dir, 'trails.json'), JSON.stringify(f)); const p = new Trails(lends(dir)); p.pulse(s, NOON); return p }
  const today = Math.floor((NOON - T0) / DAY); f.wear = { '900,900': 0.02 }
  for (let k = 0; k < 10; k++) { f.last = undefined; for (let i = 1; i < path.length; i++) tread(f, path[i - 1]!, path[i]!) }
  const p = open(); p.told([p.tell(s, NOON)[0]!.key], NOON); Object.assign(f, structuredClone(p.file)); const id = `your shelter>the ${what}`, h = f.heard![id]!
  f.heard = { 'your bench>the pool': { ...h, day: h.day + 9 } }; assert.equal(open().tell(s, NOON).length, 1, `after a clock that was wrong, day ${today}`)
  // Forty longer paths of others in the land: this one is not in the list for a window any more.
  f.heard = { [id]: { ...h, day: h.day - 1 } }; for (let j = 0; j < 45; j++) for (let k = 0; k < 9; k++) { f.last = undefined; tread(f, [home[0] + 300, home[1] + 300 + j * 9], [home[0] + 400, home[1] + 300 + j * 9]) }
  assert.deepEqual(open().tell({ ...s, x: h.at[0], z: h.at[1] }, NOON), [])
})

test('held and wentBack move only the time, and a pulse is fast with all cells full', t => {
  const { s } = state(t), dir = newDir(t), f = freshTrails(NOON); for (let j = 0; j < 48; j++) tread(f, [0.5, j * 3 + 0.5], [100.5, j * 3 + 0.5], 0.5)
  writeFileSync(join(dir, 'trails.json'), JSON.stringify(f)); const p = new Trails(lends(dir)); p.pulse(s, NOON)
  p.held(HOUR); assert.equal(p.file!.at, NOON + HOUR); p.wentBack(NOON, HOUR); assert.equal(p.file!.at, NOON); assert.equal(Object.keys(p.file!.wear).length, Object.keys(f.wear).length)
  assert(quiet(() => { for (let i = 0; i < 100; i++) p.pulse(s, NOON + i) }) < 50, 'a pulse with nothing new')
  let h = 0; assert(quiet(() => p.pulse(s, NOON + ++h * HOUR)) < 20, 'a pulse with an hour of growing')
})

test('with many paths and much water that he knows, their names come in some pulses, and no pulse is long', t => {
  const { s, home, place, what } = state(t), dir = newDir(t), f = freshTrails(NOON), path = findPath(home, place)
  for (let j = 0; j < 15; j++) for (let k = 0; k < 9; k++) { f.last = undefined; tread(f, [home[0] - 40, home[1] - 40 + j * 5], [home[0] - 30, home[1] - 40 + j * 5]) }
  for (let k = 0; k < 10; k++) { f.last = undefined; for (let i = 1; i < path.length; i++) tread(f, path[i - 1]!, path[i]!) }
  writeFileSync(join(dir, 'trails.json'), JSON.stringify(f))
  const water = landmarksNear(...home, 300).filter(l => l.name === 'stream' || l.name === 'river').slice(0, 6); assert(water.length > 1)
  const all: State = { ...s, seen: { ...s.seen, places: { ...s.seen.places, ...Object.fromEntries(water.map((l, i) => [`w${i}`, { at: NOON, what: l.name, spot: l.at, stand: l.stand }])) } } } as State
  let p!: Trails; const ms = quiet(() => { p = new Trails(lends(dir)); p.pulse(all, NOON) }, 3); assert(ms < 25, `${ms} ms`)
  for (let i = 0; i < 40; i++) p.pulse(all, NOON + i)
  assert.match(p.tell(all, NOON)[0]!.text, /from your shelter to the /, what)
})

test('off is nothing', async t => {
  const dir = newDir(t), w = new World(dir, () => NOON, { now: () => NOON, after: () => () => {}, wait: () => Promise.resolve() })
  assert.equal(w.grown.part('trails'), undefined); assert.equal(w.next.next, undefined); assert.equal(existsSync(join(dir, 'trails.json')), false)
  assert.equal(stands(3, 4), 1, 'and the grass stands')
})

test('a life of three days has a path, and only true things reach him', async t => {
  const dir = join(newDir(t), 'life'), heard: string[] = []
  await live({ dir, policy: POLICIES.walker!(), days: 3, seed: 420, life: 1, grow: ['trails'], watch: w => () => { const p = w.grown.part<Trails>('trails'); if (p) heard.push(...p.tell(w.state, w.now()).map(f => f.text)) } })
  const f = JSON.parse(readFileSync(join(dir, 'trails.json'), 'utf8')) as TrailsFile
  assert(Object.keys(f.wear).length > 60, 'he went somewhere'); assert(Object.values(f.wear).every(v => v > 0 && v <= MOST_WEAR)); assert(JSON.stringify(f).length < 100_000)
  for (const x of heard) assert(isFact(x), x)
})

test('the sheet of a path is one, broad where it is worn, thin at a loose end, and the grass keeps off it', () => {
  const w = worn([[[0, 0, 0.9], [10, 0, 0.9], [20, 3, 0.9]], [[20, 3, 0.9], [30, 3, 0.4]], [[20, 3, 0.9], [20, 14, 0.9]]]), across = (x: number) => [...w.at.values()].filter(o => o.i === Math.round(x / w.step)).length
  assert(across(0.2) < across(8))
  assert.equal(new Set([...w.at.values()].map(o => `${o.i},${o.j}`)).size, w.at.size); assert([...w.at.values()].every(o => o.near > 0 && o.near <= 1 && o.w >= 0 && o.w <= 1 && Number.isFinite(o.gx + o.gz)))
})

test('a new path is as wide as his shoulders, and months of walks make it broad', () => {
  // bare: metres of bare earth across, in the middle of many places of a long straight path
  const bare = (w: number) => { const s = worn([[[0, 0, w], [60, 0, w]]]), all = [...s.at.values()].filter(o => o.i * s.step > 4 && o.i * s.step < 56), open = all.filter(o => o.near > 0.44).length * s.step * s.step; return { bare: open / 52, all: (all.length * s.step * s.step) / 52, rows: Map.groupBy(all.filter(o => o.near > 0.44), o => o.i) } }
  const now = bare(1), old = bare(MOST_WEAR); assert(now.bare > 0.3 && now.bare < 0.5, `${now.bare}`); assert(now.all < 0.85, `${now.all}`); assert(old.bare > now.bare * 1.6 && old.bare < 0.95, `${old.bare}`)
  const wide = [...now.rows.values()].map(r => r.length); assert(Math.max(...wide) >= 2 * Math.min(...wide), 'not the same width all along')
  const f = freshTrails(T0); let day = 0; const go = (days: number) => { for (const to = day + days; day < to; day++) { often(f, 4, [0.5, 0.5], [20.5, 0.5]); fade(f, T0 + (day + 1) * DAY) } return wearAt(f, 10, 0.5) }
  assert(go(8) < 1.3); assert(go(60) > 2)
})

test('a real path goes through thick green: no tuft stands on the bare earth, also when it got broad', t => {
  const { s, home, place } = state(t), path = findPath(home, place); setGrow(['sprout', 'trails'])
  const p = new Trails(lends(newDir(t))); p.pulse(s, NOON); let now = NOON
  const walk = (n: number) => { for (let i = 0; i < n; i++) { const way = i % 2 ? [...path].reverse() : path, to = way.at(-1)!; p.pulse({ ...s, activity: { kind: 'walk', path: way, start: now, to: 'x' } } as State, now); p.pulse({ ...s, x: to[0], z: to[1] }, now += MINUTE) } }
  walk(24); let fed = fresh() // green all along it
  for (const l of p.shows()!.lines) for (const [i, q] of l.entries()) if (i) for (const k of [0.25, 0.5, 0.75]) for (let n = 0; n < 9; n++) fed = feed(fed, q[0] + (l[i - 1]![0] - q[0]) * k, q[1] + (l[i - 1]![1] - q[1]) * k, NOON)
  const { lush } = lushOf(fed, NOON), free = lush.flatMap(o => tufts(o)); assert(lush.length > 10 && free.length > 60)
  for (const n of [0, 240]) {
    walk(n); const shown = p.shows()!, { at, step } = worn(shown.lines), bare = [...at.values()].filter(o => o.near > 0.44), on = (all: typeof free) => all.filter(o => bare.some(c => Math.hypot(c.i * step - o.x, c.j * step - o.z) < step * 0.7)).length, all = lush.flatMap(o => tufts(o, shown))
    assert(shown.lines.some(l => l.some(q => q[2] >= BARE))); assert(on(free) > 3, 'the green would stand on it'); assert.equal(on(all), 0, `${on(all)} of ${on(free)} after ${24 + n} walks`); assert(all.length > 20, 'and beside it the green stays')
  }
})
