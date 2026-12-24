/** How changed ground looks: no line at an edge, no stone in the air, and the same data gives the same picture. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { AREA, dig, emptyArea, fill, highAt, lay, N, type AreaFile } from '../src/shared/ground.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { openLand, STEP, terrain, VERSION, WATER } from '../src/shared/terrain.ts'
import { Changes, damp, FINE, FINER, outside, PER, SIDE, TILE, type Tile } from '../src/web/ground.ts'
import { cutOut } from '../src/web/ground-draw.ts'
import { makePiece } from '../src/web/worker.ts'
import { made, ponds, WIRES } from '../tools/ground-look.ts'

openLand({ version: VERSION, seed: 420, from: [0, -240], at: [0, -240] })
const seed = (gx: number, gz: number) => terrain().ground(gx * STEP, gz * STEP), n = FINE + 1
const all = made(['hollow', 'yard', 'path', 'bank', 'dam', 'terrace', 'mixed'])
/** A dig, a heap and stones over the corner of four areas. */
const corner = (): AreaFile[] => [[0, -1], [-1, -1], [0, -2], [-1, -2]].map(([i, j]) => { let a = emptyArea(i!, j!); const x = 0, z = -AREA; a = dig(a, x + 0.4, z - 0.3, 1.6, 0.6).area; a = fill(a, x + 2.6, z + 1, 1.2, 300).area; return lay(a, x - 1, z + 2, 'flat stone', 12).area })
const open = (areas: AreaFile[]) => { const c = new Changes(seed), squares = new Map<string, [number, number]>(); for (const a of areas) for (const s of c.set(a)) squares.set(s.join(), s); return { c, tiles: [...squares.values()].filter(([i, j]) => c.covers(i, j)).map(([i, j]) => c.tile(i, j)) } }
const has = (t: Tile, a: number, b: number) => { const o = b * n + a; return { y: t.high[o]!, normal: [...t.normal.slice(3 * o, 3 * o + 3)], wild: t.wild[o]!, shut: t.shut[o]! } }

test('no line shows between two squares, two areas, or changed and unchanged ground', () => {
  for (const areas of [all, corner()]) {
    const { c, tiles } = open(areas), by = new Map(tiles.map(t => [`${t.i},${t.j}`, t])), pieces = new Map<string, ReturnType<typeof makePiece>>()
    let inner = 0, outer = 0, across = 0
    const usual = (i: number, j: number) => { const k = `${i},${j}`; let m = pieces.get(k); if (!m) pieces.set(k, m = c.piece(makePiece(terrain(), i, j))); return m }
    for (const t of tiles) for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      const o = by.get(`${t.i + di},${t.j + dj}`), edge = (e: number): [number, number] => (di ? [di > 0 ? FINE : 0, e] : [e, dj > 0 ? FINE : 0])
      for (let e = 0; e <= FINE; e++) {
        const [a, b] = edge(e), mine = has(t, a, b)
        if (o) { const [p, q] = [a - di * FINE, b - dj * FINE], its = has(o, p, q); assert(Math.abs(mine.y - its.y) < 1e-6, `${t.i},${t.j} ${a},${b}: ${mine.y} and ${its.y}`); assert.deepEqual(mine.normal, its.normal); assert.equal(mine.wild, its.wild); inner++; if (Math.floor(t.i / (AREA / TILE)) !== Math.floor(o.i / (AREA / TILE))) across++; continue }
        // Beside it is the usual ground: at each of its points the height, the light and the grass are the same, and between them it is a straight line.
        assert.equal(mine.wild, 0)
        const x = t.i * SIDE + a / FINER, z = t.j * SIDE + b / FINER, f = Math.floor(e / FINER), u = e / FINER - f, [x0, z0] = di ? [x, t.j * SIDE + f] : [t.i * SIDE + f, z], [x1, z1] = u ? (di ? [x0, z0 + 1] : [x0 + 1, z0]) : [x0, z0]
        assert(Math.abs(mine.y - (c.point(x0, z0) * (1 - u) + c.point(x1, z1) * u)) < 1e-4)
        if (u) continue
        const m = usual(Math.floor(t.i / PER), Math.floor(t.j / PER)), R = PER * SIDE, gx = x - m.piece.i * R, gz = z - m.piece.j * R, k = gz * (R + 1) + gx
        assert(Math.abs(mine.y - m.piece.heights[k]! / 1000) < 0.0011, 'the height is that of the usual ground')
        assert(Math.abs(mine.normal[0]! - m.slopes[2 * k]!) <= 1 && Math.abs(mine.normal[2]! - m.slopes[2 * k + 1]!) <= 1, `${mine.normal} and ${m.slopes[2 * k]},${m.slopes[2 * k + 1]}`)
        outer++
      }
    }
    assert(inner > 300 && outer > 60, `${inner} and ${outer}`)
    if (areas !== all) assert(across > 0)
  }
})

test('all that lies there is in the ground and comes out of it, and nothing stands in the air', () => {
  const { c, tiles } = open([...all]), kinds = new Set<string>(); let stones = 0, bits = 0
  for (const t of tiles) {
    for (const o of t.laid) {
      stones++; kinds.add(o.how)
      const g = o.line.map(p => c.drawn(...p)), over = o.rim.map((y, i) => y - g[i]!)
      o.foot.forEach((y, i) => assert(y < g[i]! - 0.03, `a ${o.how} hangs ${y - g[i]!} over the ground`))
      assert(Math.max(...over) > 0.005 && o.top - c.drawn(o.x, o.z) > 0.003, `a ${o.how} is under the ground: ${Math.max(...over)}, ${o.top - c.drawn(o.x, o.z)}`)
      assert(Math.max(...over) < 0.35, `a ${o.how} stands ${Math.max(...over)} high`)
    }
    for (const o of t.bits) { bits++; const d = o.y - c.drawn(o.x, o.z); assert(d > -o.size && d < o.size, `${d}`) }
  }
  assert(stones > 80 && bits > 300, `${stones}, ${bits}`); assert.deepEqual([...kinds].sort(), ['flat', 'round', 'wood'])
  // No two flat stones lie in each other, also from one square to the next, and they are not all the same.
  const flat = tiles.flatMap(t => t.laid).filter(o => o.how !== 'wood'), sizes = new Set<number>()
  for (const a of flat) { sizes.add(Math.round(1000 * Math.max(...a.line.map(p => Math.hypot(p[0] - a.x, p[1] - a.z))))); for (const b of flat) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 1) for (const p of a.line) assert(outside(b.line, ...p) > -0.02, 'one stone is in another') }
  assert(sizes.size > flat.length / 3)
})

test('boards are long and thin and lie beside each other, and the yard has small stones between the large ones', () => {
  const { tiles } = open([...all]), laid = tiles.flatMap(t => t.laid), wood = laid.filter(o => o.how === 'wood'), flat = laid.filter(o => o.how === 'flat')
  const size = (o: typeof laid[number]) => { const [x, z] = o.along!, u = o.line.map(p => p[0] * x + p[1] * z), v = o.line.map(p => p[1] * x - p[0] * z); return [Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)] as const }
  assert(wood.length > 10); for (const o of wood) { const [l, w] = size(o); assert(l > 0.4 && w < 0.24, `${l} and ${w}`) }
  assert(wood.filter(o => size(o)[0] > 4 * size(o)[1]).length > wood.length / 2, wood.map(o => size(o).map(v => v.toFixed(2)).join('x')).join(' '))
  const r = flat.map(o => Math.max(...o.line.map(p => Math.hypot(p[0] - o.x, p[1] - o.z)))).sort((a, b) => a - b); assert(r[Math.floor(r.length * 0.1)]! < 0.5 * r[Math.floor(r.length * 0.9)]!, `${r[Math.floor(r.length * 0.1)]} and ${r[Math.floor(r.length * 0.9)]}`)
})

test('open ground is wet in the rain and dries after it', () => {
  const life = { born: 0, sky: [] } as unknown as Parameters<typeof damp>[1]; let wet = 0, dry = 0, after = 0
  for (let t = 0; t < 30 * 24; t++) { const now = t * 3600_000, k = damp(now, life); assert(k >= 0 && k <= 1); if (rainAt(now, life) > 0.45) { wet++; assert(k > 0.95) } else if (k === 0) dry++; else if (rainAt(now, life) === 0) after++ }
  assert(wet > 0 && dry > 0 && after > 0, `${wet}, ${dry}, ${after}`)
})

test('the same data gives the same picture data, in any order', () => {
  const areas = corner(), plain = (o: Tile[]) => JSON.stringify(o.sort((a, b) => a.i - b.i || a.j - b.j).map(t => ({ ...t, high: [...t.high], normal: [...t.normal], wild: [...t.wild], shut: [...t.shut], tint: [...t.tint] })))
  assert.equal(plain(open(areas).tiles), plain(open(JSON.parse(JSON.stringify(areas.toReversed())) as AreaFile[]).tiles))
})

test('a change draws only what is near it again, and an undone change leaves nothing', () => {
  const a0 = all.find(a => a.i === 0 && a.j === -2)!, { c, tiles } = open([...all]), far = tiles.map(t => [t, Math.hypot((t.i + 0.5) * TILE - 56, (t.j + 0.5) * TILE + 203.5)] as const).filter(([, d]) => d > 11)
  const next = dig(a0, 56, -203.5, 0.8, 0.1).area, squares = c.set(next)
  assert(squares.length > 0 && squares.length <= 16, `${squares.length}`)
  for (const [i, j] of squares) assert(Math.hypot((i + 0.5) * TILE - 56, (j + 0.5) * TILE + 203.5) < 11)
  assert(far.length > 10); for (const [t] of far) assert.equal(c.tile(t.i, t.j), t)
  assert.deepEqual(c.set(structuredClone(next)), [], 'the same again is no change')
  assert(c.set(a0).length === squares.length); for (const [i, j] of squares) if (c.covers(i, j)) assert.deepEqual(c.tile(i, j).high, open([...all]).c.tile(i, j).high)
  const m = makePiece(terrain(), 1, -5); assert.notEqual(c.piece(m), m); assert(c.hole(1, -5))
  for (const a of all) c.set(a, true)
  assert(c.empty); assert.equal(c.piece(m), m); assert.equal(c.hole(1, -5), null); assert.equal(c.high(56, -203.5), 0); assert.equal(c.growth(56, -203.5, 0.5), undefined)
  // Many squares: what is far away costs nothing.
  const wide = new Changes(seed); wide.set(dig(emptyArea(0, 0), 90, 90, 1, 0.3).area); const t = performance.now(); for (let k = 0; k < 200; k++) for (let i = -10; i < 10; i++) for (let j = -10; j < 10; j++) wide.hole(i, j); assert(performance.now() - t < 1000)
})

test('grass goes away where the earth is bare, and leans to it at the edge', () => {
  const { c } = open([...all]); let none = 0, bent = 0
  for (let k = 0; k < 4000; k++) {
    const x = 52 + (k % 80) * 0.1, z = -207 + Math.floor(k / 80) * 0.14, g = c.growth(x, z, ((k * 7919) % 1000) / 1000)
    if (g === null) none++; else if (g) { assert(g.small > 0 && g.small <= 1.71 && Math.abs(g.y - c.drawn(x, z)) < 1e-9); if (Math.hypot(...g.lean) > 0.1) bent++ }
  }
  assert(none > 300 && bent > 40, `${none}, ${bent}`); assert.equal(c.growth(20, -230, 0.5), undefined)
})

test('a wall of earth in a stream holds water back, and only while no way goes round it', () => {
  const { c } = open(made(['dam'])), [p] = ponds(), pool = c.pond(p!.x, p!.z, p!.up)!
  assert(pool && pool.rise > 0.03 && pool.rise <= 0.37 && pool.wet.length > 40, `${pool?.rise}`)
  const ys = [...pool.position].filter((_, i) => i % 3 === 1); assert(Math.max(...ys) <= WATER + pool.rise + 1e-6 && Math.min(...ys) < WATER, 'up the stream it is under the usual water')
  for (const [x, z] of pool.wet) assert(c.point(x / STEP, z / STEP) < WATER + pool.rise + 1e-6)
  assert.equal(new Changes(seed).pond(p!.x, p!.z, p!.up), null)
  const a = made(['dam'])[0]!, gap = structuredClone(a), f = terrain().flow(p!.x, p!.z)! // he takes the middle out again
  for (const k of Object.keys(gap.high)) { const [x, z] = k.split(',').map(Number) as [number, number], gx = a.i * N + x, gz = a.j * N + z, across = -(gx * STEP - p!.x) * f.way[1] + (gz * STEP - p!.z) * f.way[0]; if (Math.abs(across + f.off) < 1) delete gap.high[k] }
  assert.equal(open([gap]).c.pond(p!.x, p!.z, p!.up), null)
  assert.equal(highAt(gap, 0, 0), 0)
})

test('the usual ground has a hole exactly where a square of ours is', () => {
  const hole = new Uint8Array(PER * PER); hole[0] = hole[PER * 5 + 7] = 1
  for (const step of [1, 2, 4]) {
    const q = 96 / step, index = new Uint16Array(q * q * 6 + 4 * q * 6).fill(9); cutOut(index, step, hole)
    const per = SIDE / step, gone = index.filter(v => v === 0).length
    assert.equal(gone, 6 * (2 * per * per + 2 * per)) // two squares, and two sides at the corner
  }
  const index = new Uint16Array(60).fill(9); cutOut(index, 1, null); assert(index.every(v => v === 9))
})

test('the lines of the wiring still have their place', () => {
  for (const [f, had] of WIRES) assert.equal(readFileSync(join(import.meta.dirname, '..', f), 'utf8').split(had).length, 2, `${f}: ${had}`)
})
