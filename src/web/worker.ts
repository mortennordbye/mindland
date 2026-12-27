/** Makes pieces of the land and squares of the map beside the window, so that no picture waits for them. */
import { KINDS, PIECE, STEP, openLand, Terrain, WATER, type Homeland, type Kind, type Piece, type Tree } from '../shared/terrain.ts'
import { squaresNear, type Square } from '../shared/stories.ts'

export const ROW = PIECE / STEP + 1
/** The kinds of land are asked for each 4 m. */
export const COARSE = 4, CELLS = PIECE / COARSE + 1
/** The order of the kinds in a mix. The garden is what is left. */
export const MIX: Kind[] = ['old forest', 'stone hill', 'pine slope', 'wild meadow', 'berry slope', 'clay bank']
/** A piece with all that the picture needs. slopes: the direction of the surface at each point, x and z. wide: the same for each 4th point, measured over 4 m, for ground that is far away: else a rock wall has a stripe at each point of the coarse grid. mix: how much of each kind, and how dark it is under the trees. */
export type Made = { piece: Piece; slopes: Int8Array; wide: Int8Array; mix: Uint8Array; shade: Uint8Array; wet: [number, number][]; square: Square }
/** A square of the map. fine ones have the trees, the others only their colour. */
export type Tile = { fine: boolean; i: number; j: number; pixels: Uint8ClampedArray<ArrayBuffer>; trees: Tree[]; rocks: { x: number; z: number; r: number; wood?: true }[] }
export const FINE = { side: 96, wide: 192 }, WIDE = { side: 384, wide: 128 }
export type Ask = { land: Homeland } | { i: number; j: number } | { tile: 'fine' | 'wide'; i: number; j: number }

const CROWN: Record<Tree['model'], number> = { great: 7.5, olive: 2.4, far: 6.5, pine: 0.2, birch: 0, rowan: 0, dead: 0 }
export const crown = (t: Tree) => (t.model === 'great' ? 7.5 : CROWN[t.model] * t.size)

export function makePiece(t: Terrain, i: number, j: number): Made {
  const piece = t.piece(i, j), h = piece.heights, x0 = i * PIECE, z0 = j * PIECE, slopes = new Int8Array(ROW * ROW * 2), wide = new Int8Array(((ROW - 1) / 4 + 1) ** 2 * 2), mix = new Uint8Array(CELLS * CELLS * MIX.length), shade = new Uint8Array(ROW * ROW), wet: [number, number][] = []
  const out = (a: number, b: number) => Math.round(t.shape(x0 + a * STEP, z0 + b * STEP) * 1000)
  for (let b = 0, k = 0; b < ROW; b++) for (let a = 0; a < ROW; a++, k++) {
    const dx = (a ? h[k - 1]! : out(-1, b)) - (a < ROW - 1 ? h[k + 1]! : out(ROW, b)), dz = (b ? h[k - ROW]! : out(a, -1)) - (b < ROW - 1 ? h[k + ROW]! : out(a, ROW)), l = Math.sqrt(dx * dx + dz * dz + 1e6 * 4 * STEP * STEP)
    slopes[2 * k] = Math.round((dx / l) * 127); slopes[2 * k + 1] = Math.round((dz / l) * 127)
  }
  const far = (a: number, b: number) => (a < 0 || b < 0 || a >= ROW || b >= ROW ? out(a, b) : h[b * ROW + a]!)
  for (let b = 0, k = 0; b < ROW; b += 4) for (let a = 0; a < ROW; a += 4, k += 2) {
    const dx = far(a - 4, b) - far(a + 4, b), dz = far(a, b - 4) - far(a, b + 4), l = Math.sqrt(dx * dx + dz * dz + 1e6 * 64 * STEP * STEP)
    wide[k] = Math.round((dx / l) * 127); wide[k + 1] = Math.round((dz / l) * 127)
  }
  for (let b = 0, k = 0; b < CELLS; b++) for (let a = 0; a < CELLS; a++) { const w = t.kinds(x0 + a * COARSE, z0 + b * COARSE); for (const m of MIX) mix[k++] = w[m] * 255 }
  // Also the trees of the next pieces, whose branches hang over the border.
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) for (const o of p || q ? t.treesOf(i + p, j + q) : piece.trees) {
    const r = crown(o) * 1.15, u = (o.x - x0) / STEP, v = (o.z - z0) / STEP, q = r / STEP
    for (let b = Math.max(0, Math.ceil(v - q)); b <= Math.min(ROW - 1, v + q); b++) for (let a = Math.max(0, Math.ceil(u - q)); a <= Math.min(ROW - 1, u + q); a++) { const d = Math.hypot(a - u, b - v) / q; if (d < 1) shade[b * ROW + a] = Math.max(shade[b * ROW + a]!, 255 * Math.min(1, (1 - d) * 1.8)) }
  }
  for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { let low = 1e6; for (let y = b * 12; y <= b * 12 + 12; y += 2) for (let x = a * 12; x <= a * 12 + 12; x += 2) low = Math.min(low, h[y * ROW + x]!); if (low < WATER * 1000) wet.push([x0 + a * 6 + 3, z0 + b * 6 + 3]) }
  return { piece, slopes, wide, mix, shade, wet, square: squaresNear(x0 + PIECE / 2, z0 + PIECE / 2, 0)[0]! }
}

// ---- the map

const LOW = [98, 133, 70], MID = [139, 163, 90], HIGH = [178, 170, 120], ROCK = [150, 143, 128], DEEP = [44, 93, 108], SHALLOW = [92, 148, 158], WOOD = [70, 96, 48], PINES = [52, 78, 48]
// How each kind of land looks from above, as far as a point belongs to it.
const TINTS: Record<Kind, [number[], number]> = { 'old forest': [[70, 74, 44], 0.7], 'stone hill': [[156, 152, 138], 0.75], 'pine slope': [[116, 88, 56], 0.65], 'berry slope': [[116, 146, 72], 0.4], 'clay bank': [[176, 100, 62], 0.65], 'wild meadow': [[186, 172, 84], 0.7], garden: [LOW, 0] }
const blend = (c: number[], to: number[], k: number) => { for (let q = 0; q < 3; q++) c[q]! += (to[q]! - c[q]!) * k }

export function makeTile(t: Terrain, how: 'fine' | 'wide', i: number, j: number): Tile {
  const fine = how === 'fine', { side, wide } = fine ? FINE : WIDE, step = side / wide, x0 = i * side, z0 = j * side, n = wide + 2, h = new Float32Array(n * n), pixels = new Uint8ClampedArray(wide * wide * 4)
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) h[b * n + a] = t.shape(x0 + (a - 0.5) * step, z0 + (b - 0.5) * step)
  // The kinds change slowly: they are asked for each 6 m or more, and mixed between.
  const cells = Math.ceil(wide / Math.max(1, Math.round(6 / step))), cw = wide / cells, kinds = Array.from({ length: (cells + 1) ** 2 }, (_, k) => t.kinds(x0 + (k % (cells + 1)) * cw * step, z0 + Math.floor(k / (cells + 1)) * cw * step))
  for (let b = 0; b < wide; b++) for (let a = 0; a < wide; a++) {
    const k = (b + 1) * n + a + 1, y = h[k]!, dx = (h[k + 1]! - h[k - 1]!) / (2 * step), dz = (h[k + n]! - h[k - n]!) / (2 * step), px = x0 + (a + 0.5) * step, pz = z0 + (b + 0.5) * step, c = [0, 0, 0]
    if (y < WATER) { blend(c, SHALLOW, 1); blend(c, DEEP, Math.min(1, (WATER - y) * 1.6)) }
    else {
      const u = (a + 0.5) / cw, v = (b + 0.5) / cw, m = Math.floor(u), q = Math.floor(v), p = u - m, r = v - q, K = [kinds[q * (cells + 1) + m]!, kinds[q * (cells + 1) + m + 1]!, kinds[(q + 1) * (cells + 1) + m]!, kinds[(q + 1) * (cells + 1) + m + 1]!], W = [(1 - p) * (1 - r), p * (1 - r), (1 - p) * r, p * r]
      blend(c, LOW, 1); blend(c, MID, Math.min(1, Math.max(0, y) / 3)); blend(c, HIGH, Math.min(1, Math.max(0, y - 3) / 9))
      blend(c, ROCK, Math.min(0.8, Math.max(0, Math.hypot(dx, dz) - 0.55)))
      const much = (kind: Kind) => W.reduce((s, w, e) => s + w * K[e]![kind], 0)
      for (const kind of KINDS) { const w = much(kind); if (w > 0.01) blend(c, TINTS[kind][0], w * TINTS[kind][1]) }
      if (!fine) { // no single trees: the wood is one dark cloth with grains
        const e = t.chance(Math.floor(px / 3), Math.floor(pz / 3), 300)
        blend(c, WOOD, much('old forest') * (0.45 + 0.5 * e)); blend(c, PINES, much('pine slope') * (0.35 + 0.6 * e))
      }
      const light = (1 + Math.max(-0.38, Math.min(0.34, (dx + dz) * 0.62))) * (1 + 0.05 * Math.sin(px * 9.1 + Math.sin(pz * 7.3) * 2) * Math.sin(pz * 8.7 + px)) // light from the upper left, and a grain like grass
      for (let e = 0; e < 3; e++) c[e]! *= light
    }
    const o = (b * wide + a) * 4; pixels[o] = c[0]!; pixels[o + 1] = c[1]!; pixels[o + 2] = c[2]!; pixels[o + 3] = 255
  }
  // With the trees of the next pieces that hang over the border.
  const trees: Tree[] = [], rocks: Tile['rocks'] = []
  if (fine) {
    const p = Math.round(x0 / PIECE), q = Math.round(z0 / PIECE), over = (o: { x: number; z: number }) => o.x > x0 - 8 && o.z > z0 - 8 && o.x < x0 + side + 8 && o.z < z0 + side + 8
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) trees.push(...t.treesOf(p + a, q + b).filter(over))
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const o = t.piece(p + a, q + b); rocks.push(...o.rocks.map(r => ({ x: r.x, z: r.z, r: r.size / 2 })), ...o.caves.map(c => ({ x: c.x, z: c.z, r: 2.9 }))) }
    for (const s of squaresNear(x0 + side / 2, z0 + side / 2, side / 2 + 4)) for (const o of s.all) rocks.push(...o.solids.filter(over).map(c => ({ ...c, ...(/tree|stump|boat|cart|chest/.test(o.name) && { wood: true as const }) }))) // the places with a story
  }
  return { fine, i, j, pixels, trees, rocks }
}

/** The worker itself. */
export function work() {
  let t: Terrain | null = null
  addEventListener('message', (e: MessageEvent<Ask>) => {
    const m = e.data, post = postMessage as (m: unknown, give?: Transferable[]) => void
    if ('land' in m) { t = openLand(m.land); return }
    if ('tile' in m) { const made = makeTile(t!, m.tile, m.i, m.j); return post(made, [made.pixels.buffer]) }
    const made = makePiece(t!, m.i, m.j)
    post(made, [made.slopes.buffer, made.wide.buffer, made.mix.buffer, made.shade.buffer]) // the heights stay here too: the next piece asks for them
  })
}
