/** A thread of deposits.test.ts. It takes the next land that no thread has, until none is left: is nature there as it was, does each place lie right, and how long is the way to the nearest place of each raw kind that he can walk to? */
import assert from 'node:assert/strict'
import { parentPort, workerData } from 'node:worker_threads'
import { depositOf, depositsIn, depositsNear, findAll, offIt, RAWS, RULES, type RawName } from '../src/shared/deposits.ts'
import { blocked, waterNear, type Pt } from '../src/shared/land.ts'
import { firstSourcesNear, sourceOf, sourcesNear } from '../src/shared/nature.ts'
import { oldNear } from '../src/shared/stories.ts'
import { homeland, openLand, PIECE, WADE, type Homeland, type Terrain } from '../src/shared/terrain.ts'

export type Found = { seed: number; what: RawName; way: number }
/** What a thread found out: about a land, where a land begins, or if its places are always the same. */
export type Land = { seed: number; nature?: string; looked?: number; wrong: string[]; found: Found[]; same: string[]; begins?: { seed: number; from: readonly number[]; at: readonly number[] } }

/** The length of a way on foot over a grid of 2 m, with a look at the middle of each step: not through deep water and not up a wall. Infinity: there is none. It looks first where the goal is, so the way can be longer than the best one. */
function onFoot(t: Terrain, high: Map<number, number>, from: Pt, to: Pt): number {
  const N = 4096, h = (c: number) => { let v = high.get(c); if (v === undefined) high.set(c, v = t.shape(Math.floor(c / N) - 2048 + from[0], (c % N) - 2048 + from[1])); return v } // cells of 1 m, and each second one is a step
  const off = (c: number) => Math.hypot(Math.floor(c / N) - 2048 + from[0] - to[0], (c % N) - 2048 + from[1] - to[1]), start = 2048 * N + 2048, so = new Map([[start, 0]]), rows: number[][] = [], done = new Set<number>()
  rows[Math.floor(1.5 * off(start))] = [start]
  for (let k = 0; k < rows.length && done.size < 90_000; k++) for (let c; (c = rows[k]?.pop()) !== undefined;) {
    if (done.has(c)) continue
    done.add(c)
    const d = so.get(c)!
    if (off(c) < 1.6) return d
    for (const [step, long] of [[1, 2], [-1, 2], [N, 2], [-N, 2], [N + 1, 2.83], [N - 1, 2.83], [1 - N, 2.83], [-N - 1, 2.83]] as const) {
      const n = c + 2 * step, m = c + step
      if (done.has(n) || (so.get(n) ?? Infinity) <= d + long || h(n) < WADE || h(m) < WADE || Math.abs(h(n) - h(m)) > long / 2 || Math.abs(h(m) - h(c)) > long / 2) continue
      so.set(n, d + long); (rows[Math.max(k, Math.floor(d + long + 1.5 * off(n)))] ??= []).push(n)
    }
  }
  return Infinity
}

const far = (a: Readonly<Pt>, b: Readonly<Pt>) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** Everything within 230 m of where his life begins. How many places, and what is wrong with them. */
function look(h: Homeland, t: Terrain, wrong: string[]): number {
  const all = depositsNear(h.at, 230)
  for (const d of all) try {
    const say = `seed ${h.seed}: ${d.what} ${d.id}`, [x, z] = d.at
    assert.ok(t.ground(x, z) > WADE && t.ground(...d.stand) > WADE, say)
    assert.equal(sourceOf(d.id), undefined, `${say}: an id of nature`); assert.deepEqual(depositOf(d.id), d)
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
  } catch (e) { wrong.push((e as Error).message) }
  return all.length
}

/** The places of 49 pieces, asked in two orders, and with another middle of the world. */
function same(seed: number, homes: Homeland[]): string[] {
  const h = homes.find(h => h.seed === seed) ?? { ...homeland(seed), clear: [] }, fresh = () => { openLand(homes.find(o => o.seed !== seed)!); openLand(h) }, [i0, j0] = h.at.map(v => Math.floor(v / PIECE)) as [number, number], all: [number, number][] = []
  try {
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) all.push([i0 + i, j0 + j])
    fresh(); const first = all.map(p => depositsIn(...p)); assert.ok(first.flat().length > 10)
    fresh(); [...all].reverse().forEach(p => depositsIn(...p))
    assert.deepEqual(all.map(p => depositsIn(...p)), first)
    openLand({ ...h, from: [h.from[0] + 240, h.from[1]], at: [h.at[0] - 240, h.at[1]] }) // the same spot of the same land, with another middle
    assert.deepEqual(all.map(([i, j]) => depositsIn(i - 5, j).map(d => [d.what, d.long, d.wide, d.n])), first.map(l => l.map(d => [d.what, d.long, d.wide, d.n])))
  } catch (e) { return [`seed ${seed}: ${(e as Error).message}`] }
  return []
}

const { next, homes, within, look: most, same: twice, begins } = workerData as { next: Int32Array; homes: Homeland[]; within: Record<RawName, number>; look: number; same: number[]; begins: number[] }, out: Land[] = []
const none = { wrong: [], found: [], same: [] }, jobs = [...twice.map(seed => () => out.push({ ...none, seed, same: same(seed, homes) })), ...begins.map(seed => () => { const { from, at } = homeland(seed); out.push({ ...none, seed, begins: { seed, from: from.map(v => v + 0), at } }) }), ...homes.map((_, i) => () => land(i))]
for (let i; (i = Atomics.add(next, 0, 1)) < jobs.length;) jobs[i]!()
parentPort!.postMessage(out)


function land(i: number) {
  const h = homes[i]!, t = openLand(h), high = new Map<number, number>(), wrong: string[] = [], found: Found[] = []
  depositsNear(h.at, 70) // first the raw kinds, then nature: it must not see them
  const nature = JSON.stringify(firstSourcesNear(h.at, 70)), looked = i < most ? look(h, t, wrong) : undefined
  for (const what of RAWS) {
    const tried = new Set<string>()
    let way = Infinity
    for (let r = 60; r < within[what] && way > within[what]; r += 40) for (const d of findAll(what, h.at, r)) { if (tried.has(d.id)) continue; tried.add(d.id); way = onFoot(t, high, h.at, d.stand); if (way <= within[what]) break }
    found.push({ seed: h.seed, what, way })
  }
  out.push({ seed: h.seed, nature, looked, wrong, found, same: [] })
}
