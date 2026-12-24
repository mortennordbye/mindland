import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { Worker } from 'node:worker_threads'
import { CANON_KINDS } from '../src/shared/canon.ts'
import { DAY } from '../src/shared/clock.ts'
import { depositOf, depositsIn, depositsNear, dig, findAll, lies, mostAt, offIt, RAWS, RULES, type Dug, type RawName } from '../src/shared/deposits.ts'
import { blocked, waterNear, type Pt } from '../src/shared/land.ts'
import { sourceOf, sourcesNear } from '../src/shared/nature.ts'
import { oldNear } from '../src/shared/stories.ts'
import { homeland, openLand, PIECE, terrain, VERSION, WADE, type Homeland } from '../src/shared/terrain.ts'
import type { Found } from './deposits-walk.ts'

/** Where 20 lands begin: their number, from, at. To find these takes half a second for each, and the land of a number never changes. The first test looks if they are right. */
const STARTS = [[33, 240, 240, 100.90092274546623, -55.99283980205655], [1, 240, 240, -103.03250013291836, -115.34969725459815], [2, 480, 0, -84.65310250595218, 71.85864756256342], [3, 0, 0, -63.586357437074184, 98.37651457637548], [4, 480, 0, -57.36370180919772, 85.66856833174825], [5, 0, 240, 112.50301437824965, -108.86124793812633], [6, 480, 240, -117.3976067192853, -62.91555867344141], [7, 240, 480, 51.37924922257656, 112.28118005022407], [8, 480, 0, -111.80131141841412, 117.27431730553508], [9, 0, -240, -51.67729879915716, 58.68504851683974], [10, 240, 480, 116.68782813474536, -54.821413565427065], [11, 0, 480, 57.56586771085858, -118.6051306836307], [12, 240, 0, -113.36127065494657, 88.1641393825412], [13, 240, 0, -111.82795413583517, 68.45609330758452], [14, 240, -240, -50.462109223008156, 99.43656181544065], [15, 480, 720, -79.48149073123938, -51.94781409576524], [16, 240, 240, -103.51667480170727, -68.42186914756894], [17, 240, 240, 72.08874730020756, -83.49221552163363], [18, 0, 480, 95.34681959822775, -51.79709871485829], [19, 240, 240, -81.42017179355025, -102.08053480088711]] as const
const SEEDS = STARTS.map(s => s[0]), homes = new Map<number, Homeland>(STARTS.map(([seed, a, b, x, z]) => [seed, { version: VERSION, seed, from: [a, b], at: [x, z], clear: [] }]))
const other = homes.get(1)!, another = homes.get(2)!
/** A land that nothing has asked anything yet. */
const fresh = (seed: number): Homeland => { let h = homes.get(seed); if (!h) homes.set(seed, h = { ...homeland(seed), clear: [] }); openLand(h === other ? another : other); openLand(h); return h }
const far = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** So many metres from where his life began each kind lies at most, on foot, in all 20 lands. */
const WITHIN: Record<RawName, number> = { sand: 350, gravel: 600, shell: 450, salt: 600, chalk: 300, 'red ochre': 450, 'yellow ochre': 400, ash: 400, magnetite: 750, malachite: 750, bitumen: 1000 }

test('every raw kind of the canon lies in the land', () => {
  assert.deepEqual([...RAWS].sort(), CANON_KINDS.map(k => k.is).sort())
  for (const seed of [33, 7]) { const { from, at } = homeland(seed), h = homes.get(seed)!; assert.deepEqual([from.map(v => v + 0), at], [h.from, h.at]) }
})

test('the same number has the same places, in any order, and wherever his world begins in it', () => {
  for (const seed of [33, 4711]) {
    const h = fresh(seed), [i0, j0] = h.at.map(v => Math.floor(v / PIECE)) as [number, number], all: [number, number][] = []
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) all.push([i0 + i, j0 + j])
    const first = all.map(p => depositsIn(...p)); assert.ok(first.flat().length > 10)
    fresh(seed); [...all].reverse().forEach(p => depositsIn(...p))
    assert.deepEqual(all.map(p => depositsIn(...p)), first)
    openLand({ ...h, from: [h.from[0] + 240, h.from[1]], at: [h.at[0] - 240, h.at[1]] }) // the same spot of the same land, with another middle
    assert.deepEqual(all.map(([i, j]) => depositsIn(i - 5, j).map(d => [d.what, d.long, d.wide, d.n])), first.map(l => l.map(d => [d.what, d.long, d.wide, d.n])))
  }
})

test('nothing of nature moves for them in 20 lands', () => {
  const hash = createHash('sha256')
  for (const seed of SEEDS) {
    const h = fresh(seed)
    depositsNear(h.at, 70)
    hash.update(JSON.stringify(sourcesNear(h.at, 70)))
  }
  assert.equal(hash.digest('hex').slice(0, 16), '332161d4ba21cc60') // as it was before the raw kinds came
  for (const d of depositsNear(fresh(33).at, 300)) { assert.equal(sourceOf(d.id), undefined, 'no id of theirs is one of nature'); assert.deepEqual(depositOf(d.id), d) }
})

test('none lies in deep water, in a tree, in a rock, in a place with a story, on another thing or at his home, and he can stand at each', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    const h = fresh(seed), t = terrain(), all = depositsNear(h.at, 230); assert.ok(all.length > 20, `seed ${seed}: ${all.length}`)
    for (const d of all) {
      const say = `seed ${seed}: ${d.what} ${d.id}`, [x, z] = d.at
      assert.ok(t.ground(x, z) > WADE && t.ground(...d.stand) > WADE, say)
      assert.ok(!blocked(...d.stand), `${say}: he cannot stand there`)
      assert.ok(far(d.stand, d.at) <= 1.3, `${say}: out of his reach`)
      assert.ok(offIt(d, ...h.at) > 5 && far(d.at, h.at) > RULES[d.what].from, `${say}: at his home`)
      for (const o of t.treesNear(x, z, 9)) assert.ok(offIt(d, o.x, o.z) >= o.trunk - 0.05, `${say}: in a tree`)
      for (const o of t.rocksNear(x, z, 9)) assert.ok(offIt(d, o.x, o.z) >= o.r - 0.05, `${say}: in a rock`)
      for (const o of oldNear(x, z, 9)) for (const s of o.solids) assert.ok(offIt(d, s.x, s.z) >= s.r, `${say}: in the ${o.name}`)
      for (const s of sourcesNear(d.at, 9)) assert.ok(offIt(d, ...s.at) > 0.2, `${say}: on ${s.what}`)
      for (const q of all) assert.ok(q === d || far(q.at, d.at) > (q.long + d.long) / 2 - 0.5, `${say}: in ${q.id}`)
      if (d.lie === 'bank') assert.ok(waterNear(x, z, 2.8), `${say}: no water`)
      if (d.what === 'magnetite' || d.what === 'malachite') assert.equal(t.kindAt(x, z), 'stone hill', say)
    }
  }
})

test('where something of his life is already, none comes', () => {
  const h = fresh(33), d = depositsNear(h.at, 200)[0]!, clear = [{ x: d.at[0], z: d.at[1], r: 3 }]
  assert.ok(!depositsNear(h.at, 200, clear).some(o => o.id === d.id))
  openLand({ ...h, clear }); assert.ok(!depositsNear(h.at, 200).some(o => o.id === d.id))
})

test('he can walk to every kind in 20 of 20 lands: common ones near, rare ones far', async () => {
  // Most of the time goes into making 20 lands, so six threads share them.
  const parts = await Promise.all([0, 1, 2, 3, 4, 5].map(k => new Promise<Found[]>((done, no) => { new Worker(new URL('deposits-walk.ts', import.meta.url), { workerData: { homes: [...homes.values()].slice(0, 20).filter((_, i) => i % 6 === k), within: WITHIN } }).once('message', done).once('error', no) })))
  const found = parts.flat(), ways = (w: RawName) => found.filter(f => f.what === w).map(f => f.way)
  assert.equal(found.length, 20 * RAWS.length)
  for (const f of found) assert.ok(f.way <= WITHIN[f.what], `seed ${f.seed}: no ${f.what} within ${WITHIN[f.what]} m on foot`)
  console.log(`the longest way on foot to the nearest one, in 20 lands: ${RAWS.map(w => `${w} ${Math.round(Math.max(...ways(w)))} m`).join(', ')}`)
  const mean = (w: RawName) => ways(w).reduce((a, b) => a + b, 0) / 20
  for (const a of ['sand', 'chalk', 'red ochre', 'yellow ochre'] as const) for (const b of ['magnetite', 'malachite', 'bitumen'] as const) assert.ok(mean(a) * 1.8 < mean(b), `${a} ${mean(a)}, ${b} ${mean(b)}`)
})

test('what he takes is gone, and only what nature brings again comes back', () => {
  const h = fresh(33), sand = findAll('sand', h.at, 200)[0]!, ore = findAll('malachite', h.at, 600)[0]!, now = 1e12
  let dug: Dug = {}
  const a = dig(sand, 1000, dug, now), b = dig(ore, 2, a.dug, now); dug = b.dug
  assert.equal(a.got, mostAt(sand)); assert.equal(b.got, 2)
  assert.equal(lies(sand, dug, now), 0); assert.equal(dig(sand, 1, dug, now).got, 0)
  assert.ok(lies(sand, dug, now + 3 * DAY) > 0 && lies(sand, dug, now + 3 * DAY) < mostAt(sand)); assert.equal(lies(sand, dug, now + 6 * DAY), mostAt(sand))
  assert.equal(lies(ore, dug, now + 1000 * DAY), mostAt(ore) - 2)
  const later = dig(ore, 1, dug, now + 1000 * DAY).dug
  assert.deepEqual(Object.keys(later), [ore.id], 'the full place is forgotten, the ore is not')
  assert.equal(dig(ore, -1, dug, now).got, 0); assert.equal(dig(ore, NaN, dug, now).got, 0)
})

test('one area is quick, also in a land that is not made yet, and a question makes no far land', () => {
  const h = fresh(33), t = terrain(), i = Math.floor(h.at[0] / PIECE), j = Math.floor(h.at[1] / PIECE)
  const own: number[] = []
  for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { t.piece(i + a, j + b); oldNear((i + a) * PIECE, (j + b) * PIECE, 1); const s = performance.now(); depositsIn(i + a, j + b); own.push(performance.now() - s) }
  const mean = own.reduce((a, b) => a + b, 0) / own.length; own.sort((a, b) => a - b)
  console.log(`one area of 48 m, when its land is there: ${mean.toFixed(2)} ms, 99 of 100 under ${own[Math.floor(own.length * 0.99)]!.toFixed(1)} ms`)
  assert.ok(mean < 5, `${mean} ms`)
  const again = performance.now(); for (let k = 0; k < 1000; k++) depositsNear(h.at, 24); assert.ok((performance.now() - again) / 1000 < 0.3)
  fresh(33); const t2 = terrain(); depositsIn(i + 3, j + 2)
  let far2 = 0; for (let b = -40; b <= 40; b++) for (let a = -40; a <= 40; a++) if (t2.has(i + a, j + b) && Math.max(Math.abs(a - 3), Math.abs(b - 2)) > 6) far2++
  assert.equal(far2, 0)
})
