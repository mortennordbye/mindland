import { LOOKS as OLD } from '../src/shared/stories.ts' // places that came later: they only stand beside the others
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { landmarksOf } from '../src/shared/landmarks.ts'
import { homeland, KINDS, openLand, PIECE, STEP, Terrain, terrain, VERSION, WADE } from '../src/shared/terrain.ts'

const SEEDS = [1, 2, 3, 4711, 90210]

test('the same number makes the same land, in any order, and wherever his world begins in it', () => {
  const a = new Terrain(4711), b = new Terrain(4711), moved = new Terrain(4711, [PIECE * 10, -PIECE * 10])
  const spots = [[0, 0], [-1, 0], [5, -7], [-30, 12], [200, -300]] as const, first = spots.map(([i, j]) => a.piece(i, j))
  ;[...spots].reverse().forEach(([i, j]) => b.piece(i, j))
  spots.forEach(([i, j], n) => assert.deepEqual(b.piece(i, j), first[n]))
  const there = moved.piece(-10, 10), here = first[0]!
  assert.deepEqual(there.heights, here.heights)
  assert.deepEqual(there.trees.map(t => [t.model, t.size]), here.trees.map(t => [t.model, t.size]))
  assert.deepEqual(there.sources.map(s => s.what), here.sources.map(s => s.what))
  assert.notDeepEqual(new Terrain(4712).piece(0, 0).heights, first[0]!.heights)
})

test('no step between two pieces, also far away', () => {
  for (const seed of SEEDS) { const t = new Terrain(seed); for (const [i, j] of [[0, 0], [-3, 4], [100, 100]] as const) {
    const n = PIECE / STEP, a = t.piece(i, j).heights, right = t.piece(i + 1, j).heights, below = t.piece(i, j + 1).heights
    for (let k = 0; k <= n; k++) { assert.equal(a[k * (n + 1) + n], right[k * (n + 1)]); assert.equal(a[n * (n + 1) + k], below[k]) }
  } }
})

test('trees and rocks stand on dry land, and each kind of land is there', () => {
  for (const seed of SEEDS) {
    const t = new Terrain(seed), kinds = new Set<string>(); let caves = 0
    for (let j = -6; j < 6; j++) for (let i = -6; i < 6; i++) {
      const p = t.piece(i, j); caves += p.caves.length
      for (const o of [...p.trees, ...p.rocks]) assert.ok(t.ground(o.x, o.z) > 0, `seed ${seed}: ${o.x} ${o.z}`)
      for (const c of p.caves) assert.ok(Math.abs(t.ground(c.x + c.out[0] * 3, c.z + c.out[1] * 3) - t.ground(c.x, c.z)) < 0.1, 'flat before the cave')
      kinds.add(t.kindAt(i * PIECE + 24, j * PIECE + 24))
    }
    assert.equal(kinds.size, KINDS.length, `seed ${seed}`); assert.ok(caves > 0, `seed ${seed}`)
  }
})

test('he can go on foot to almost all of the land: rivers have fords', () => {
  for (const seed of SEEDS) {
    const t = new Terrain(seed), n = 480, free = new Uint8Array(n * n), of = new Int32Array(n * n), size = [0]
    let land = 0
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (t.ground(i - n / 2 + 0.5, j - n / 2 + 0.5) > WADE) { free[j * n + i] = 1; land++ }
    for (let c = 0; c < n * n; c++) if (free[c] && !of[c]) {
      const id = size.length, open = [c]; let many = 0; of[c] = id
      while (open.length) { const q = open.pop()!, x = q % n; many++; for (const d of [x ? q - 1 : -1, x < n - 1 ? q + 1 : -1, q - n, q + n]) if (d >= 0 && d < n * n && free[d] && !of[d]) { of[d] = id; open.push(d) } }
      size.push(many)
    }
    assert.ok(Math.max(...size) / land > 0.85, `seed ${seed}: ${(Math.max(...size) / land).toFixed(2)}`)
  }
})

test('each number has a fair start, and what grows there can be reached', () => {
  for (const seed of SEEDS) {
    const b = Terrain.begin(seed); assert.ok(b, `seed ${seed}`)
    const t = new Terrain(seed, b.from)
    assert.deepEqual(t.missing(...b.at), []) // the same after the move
    const near = t.sourcesNear(...b.at, 100)
    assert.equal(new Set(near.map(s => s.id)).size, near.length)
    for (const s of near) assert.ok(t.ground(...s.at) > WADE, s.what)
  }
})

/** The land of version 1, near and far. A life is in it, and it may never move. */
const FIXED: Record<number, [begin: string, land: string, landmarks: string]> = {
  1: ['7037b9c46ca0c4fb', '5ef7e1b8a254d634', '2687a40fb7c887e4'],
  3: ['5bd5521d020df30b', '631f0d9eea86dfcd', '52528f8cac8a507b'],
  111: ['1377375d739b418c', '8956de2ae8fd88e1', 'bcd30d7522a720d4'],
  475068: ['0569a57ae524c398', '660d1dfa07426002', '94671e44a4f19e2d'],
}
test('the land of a living world never changes', () => {
  assert.equal(VERSION, 1, 'a new version of the land needs its own hashes beside these, and the generator of version 1 has to stay')
  const hash = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 16), now: typeof FIXED = {}
  for (const seed of [1, 3, 111, 475068]) {
    const h = homeland(seed)
    openLand(h)
    const spots = [0, 104, 10_400].flatMap(off => [[off, 0], [off - 1, 0], [off, -1], [off + 1, 2], [-off - 2, 1]] as const)
    now[seed] = [hash([h.from, h.at]), hash(spots.map(([i, j]) => { const p = terrain().piece(i, j); return { ...p, heights: [...p.heights] } })), hash(spots.map(([i, j]) => landmarksOf(i, j).filter(l => !(l.name in OLD)).map(l => [l.id, ...[...l.at, ...l.stand].map(v => v.toFixed(6))])))]
  }
  assert.deepEqual(now, FIXED, 'His land, or the places in it that his memory points to, would change under him. Undo it, or make a new VERSION and keep the old generator: see src/shared/terrain.ts')
})

test('he wakes up on even, dry ground', () => {
  // 4: beside a slope before. 310 and 369: in a rock. 149: on a steep slope.
  for (const seed of [2, 4, 5, 6, 149, 310, 369]) {
    const h = homeland(seed), t = new Terrain(seed, h.from), [x, z] = h.at, near: number[] = []
    for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) near.push(t.ground(x + a, z + b))
    assert.ok(Math.min(...near) > 0 && Math.max(...near) - Math.min(...near) < 1.3, `seed ${seed}: from ${Math.min(...near)} to ${Math.max(...near)}`)
    assert.ok(t.rocksNear(x, z, 4).every(o => Math.sqrt((o.x - x) ** 2 + (o.z - z) ** 2) > o.r + 0.5), `seed ${seed}: in a rock`)
    assert.deepEqual(t.missing(x, z), [])
  }
})
