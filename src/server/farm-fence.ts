/** Fences of "farm": the ring round a bed or a pen, if it is closed, and a piece of it that he opens like a gate. Each piece is a "fence" of the old kind, so an older program knows it. */
import { local, outOf, walkable, type Built } from '../shared/made.ts'
import type { Pt } from '../shared/land.ts'

export const PIECE = 1.6 // metres, as in craft.ts
/** The ground that a ring stands round. bed: the id of the garden bed in it. Without one it is a pen. */
export type Ring = { id: string; x: number; z: number; turn: number; w: number; d: number; bed?: string }
export type Slot = { x: number; z: number; turn: number }
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
/** The places of its pieces: front and back, then the two sides. */
export function slots(r: Ring): Slot[] {
  const out: Slot[] = [], along = Math.round(r.w / PIECE), deep = Math.round(r.d / PIECE)
  const put = (u: number, v: number, turn: number) => { const [x, z] = outOf(r, u, v); out.push({ x, z, turn }) }
  for (const v of [r.d / 2, -r.d / 2]) for (let i = 0; i < along; i++) put((i + 0.5) * PIECE - r.w / 2, v, r.turn)
  for (const u of [r.w / 2, -r.w / 2]) for (let i = 0; i < deep; i++) put(u, (i + 0.5) * PIECE - r.d / 2, r.turn + Math.PI / 2)
  return out
}
export const isFence = (b: Built) => b.what === 'fence' && !b.held
/** The pieces that stand in it, done or not. gates: where an open one belongs. */
export const free = (r: Ring, built: Built[], gates: Record<string, Slot> = {}): Slot[] => slots(r).filter(p => !built.some(b => isFence(b) && near(gates[b.id] ?? b, p) < 0.35))
export const inside = (r: Ring, p: { x: number; z: number }, more = 0) => { const [u, v] = local(r, p.x, p.z); return Math.abs(u) < r.w / 2 + more && Math.abs(v) < r.d / 2 + more }
/** Is there no way on foot from this ground to the open land? Work that has just begun closes nothing, as with all that he builds: it stands from its first moment, so only done pieces count here. */
export function closed(built: Built[], r: Ring): boolean {
  const g = walkable(built.filter(b => !(b.what === 'fence' && b.left > 0))), step = 0.25, far = Math.hypot(r.w, r.d) / 2 + 2.5, seen = new Set<string>(), todo: [number, number][] = []
  const at = (i: number, j: number): Pt => outOf(r, i * step, j * step)
  for (let i = -Math.floor(r.w / 2 / step) + 1; i < r.w / 2 / step - 0.5; i++) for (let j = -Math.floor(r.d / 2 / step) + 1; j < r.d / 2 / step - 0.5; j++) if (!g.blocked(...at(i, j))) { todo.push([i, j]); seen.add(`${i},${j}`) }
  while (todo.length) {
    const [i, j] = todo.pop()!
    if (Math.hypot(i, j) * step > far) return false
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const k = `${i + a},${j + b}`; if (!seen.has(k) && !g.blocked(...at(i + a, j + b))) { seen.add(k); todo.push([i + a, j + b]) } }
  }
  return true
}
/** Where a piece stands when it is open: it swings out about its left end. */
export function swung(p: Slot, r: Ring): Slot {
  const [hx, hz] = outOf(p, -PIECE / 2, 0), out = [0.8, -0.8].map(v => outOf(p, 0, v)).sort((a, b) => near({ x: b[0], z: b[1] }, r) - near({ x: a[0], z: a[1] }, r))[0]!, dx = out[0] - p.x, dz = out[1] - p.z
  return { x: hx + dx, z: hz + dz, turn: p.turn + Math.PI / 2 }
}
