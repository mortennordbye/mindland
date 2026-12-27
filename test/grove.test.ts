/** The trees and bushes that came later than the land: where they stand, how they grow, and that nothing of the first land moves for them. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { offIt, depositsIn } from '../src/shared/deposits.ts'
import { setGrow } from '../src/shared/grow.ts'
import { plantsOf, type Grove } from '../src/shared/grove.ts'
import { putFelled, putGrove, rocksNear, treesNear } from '../src/shared/land.ts'
import { landmarksOf } from '../src/shared/landmarks.ts'
import { sourcesNear } from '../src/shared/nature.ts'
import { openLand, PIECE, terrain } from '../src/shared/terrain.ts'

const far = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z)
/** Lands of some numbers, and in each one some areas. */
const LANDS = [{ seed: 33, from: [240, 240] as const, at: [100.9, -56] as const }, { seed: 7, from: [0, 0] as const, at: [5, 5] as const }, { seed: 4242, from: [-480, 720] as const, at: [20, 30] as const }]
const AREAS = [[100, -56], [-300, 200], [900, 700], [160, -30]] as const
const ALL: Grove = { at: 0, up: 0, home: [], gone: [] } // nothing is known: all are grown
const open = (l: (typeof LANDS)[number]) => openLand({ version: 1, seed: l.seed, from: l.from, at: l.at } as Parameters<typeof openLand>[0])
afterEach(() => { setGrow([]); putGrove(); putFelled() })

test('no rock, source, landmark or old tree is gone, moved or has another size with the later plants', () => {
  for (const l of LANDS) {
    open(l)
    const list = () => JSON.stringify(AREAS.map(([x, z]) => [rocksNear(x, z, 70), sourcesNear([x, z], 70), terrain().treesNear(x, z, 70), treesNear(x, z, 70).filter(t => !('id' in t)), landmarksOf(Math.floor(x / PIECE), Math.floor(z / PIECE))]))
    setGrow([]); putGrove(); const off = list()
    // The plants are made first in this second look, so that a land that would know them could not hide it.
    open(l); setGrow(['birch']); putGrove(ALL)
    for (const [x, z] of AREAS) for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) plantsOf(Math.floor(x / PIECE) + p, Math.floor(z / PIECE) + q)
    assert(AREAS.some(([x, z]) => treesNear(x, z, 70).some(t => 'id' in t)), 'there are later trees')
    assert.equal(list(), off)
    putGrove(); setGrow([]); assert.equal(list(), off)
  }
})

test('a plant gives way to each rock, source, old tree and raw place', () => {
  let n = 0
  for (const l of LANDS) {
    const t = open(l)
    for (const [x, z] of AREAS) {
      const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), { trees, bushes } = plantsOf(i, j)
      for (const o of [...trees.map(o => ({ ...o, r: o.trunk })), ...bushes]) {
        n++
        for (const r of t.rocksNear(o.x, o.z, 8)) assert(far(r, o.x, o.z) > r.r + o.r + 1, `${o.id} and a rock`)
        for (const r of t.treesNear(o.x, o.z, 8)) assert(far(r, o.x, o.z) > r.trunk + o.r + 1, `${o.id} and an old tree`)
        for (const s of sourcesNear([o.x, o.z], 4)) assert(Math.hypot(s.at[0] - o.x, s.at[1] - o.z) > o.r + 0.9, `${o.id} and ${s.id}`)
        for (const d of depositsIn(i, j)) assert(offIt(d, o.x, o.z) >= o.r + 0.5, `${o.id} and ${d.id}`)
      }
    }
  }
  assert(n > 100, `${n} plants`)
})
