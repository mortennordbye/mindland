/** A thread of deposits.test.ts: for each of some lands the nearest place of each raw kind that he can walk to, and how long the way is. */
import { parentPort, workerData } from 'node:worker_threads'
import { findAll, RAWS, type RawName } from '../src/shared/deposits.ts'
import type { Pt } from '../src/shared/land.ts'
import { openLand, WADE, type Homeland, type Terrain } from '../src/shared/terrain.ts'

export type Found = { seed: number; what: RawName; way: number }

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

const { homes, within } = workerData as { homes: Homeland[]; within: Record<RawName, number> }, out: Found[] = []
for (const h of homes) {
  const t = openLand(h), high = new Map<number, number>()
  for (const what of RAWS) {
    const tried = new Set<string>()
    let way = Infinity
    for (let r = 60; r < within[what] && way > within[what]; r += 40) for (const d of findAll(what, h.at, r)) { if (tried.has(d.id)) continue; tried.add(d.id); way = onFoot(t, high, h.at, d.stand); if (way <= within[what]) break }
    out.push({ seed: h.seed, what, way })
  }
}
parentPort!.postMessage(out)
