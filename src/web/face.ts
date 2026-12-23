const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
export type FaceBone = { name: string; head: [number, number, number]; parent: string }
/** The model has no bones for the ears, the lower jaw and the teeth. They get theirs here: a part of the weight of the head goes to them. */
export const FACE: FaceBone[] = [
  { name: 'jaw', head: [0, 1.72, 0.17], parent: 'head' },
  { name: 'ear.L', head: [0.23, 2, -0.02], parent: 'head' },
  { name: 'ear.R', head: [-0.23, 2, -0.02], parent: 'head' },
  { name: 'teeth', head: [0, 1.72, 0.43], parent: 'head' }, // they are behind his lip while the mouth is closed
]
/** His paws have no bones for the fingers. Two for each paw are enough to close it: all fingers together, and their ends. The thumb stays with the paw. */
export const FINGERS: FaceBone[] = (['L', 'R'] as const).flatMap(side => { const k = side === 'L' ? 1 : -1; return [{ name: `fingers.${side}`, head: [k * 0.94, 1.3, 0.04], parent: `hand.${side}` }, { name: `tips.${side}`, head: [k * 1.02, 1.29, 0.04], parent: `fingers.${side}` }] as FaceBone[] })
/** first: the number of the first new bone. Changes the two arrays. */
export function fingerWeights(at: Float32Array, index: Uint8Array, weight: Uint8Array, first: number) {
  for (let i = 0; i < at.length / 3; i++) {
    const x = at[i * 3]!, side = Math.abs(x)
    if (side < 0.92 || at[i * 3 + 2]! > 0.112 || at[i * 3 + 2]! < -0.1 || Math.abs(at[i * 3 + 1]! - 1.3) > 0.1) continue // the end of the tail is as far to the side
    const all = step(0.92, 0.965, side), tip = step(1.0, 1.045, side), hand = [0, 1, 2, 3].reduce((a, b) => (weight[i * 4 + b]! > weight[i * 4 + a]! ? b : a)), from = index[i * 4 + hand]!, bone = first + (x > 0 ? 0 : 2), end = Math.round(255 * tip), mid = Math.round(255 * all) - end
    index.set([from, bone, bone + 1, 0], i * 4); weight.set([255 - mid - end, mid, end, 0], i * 4)
  }
}
/** first: the number of the first new bone. Changes the two arrays. */
export function faceWeights(at: Float32Array, index: Uint8Array, weight: Uint8Array, color: Uint8Array, head: number, first: number) {
  for (let i = 0; i < at.length / 3; i++) {
    const x = at[i * 3]!, y = at[i * 3 + 1]!, z = at[i * 3 + 2]!, side = Math.abs(x)
    const lip = 1.697 + 2.9 * x * x, tooth = color[i * 3 + 1]! > 200 && z > 0.41 && z < 0.445 && side < 0.09
    if (tooth) { index.set([first + 3, 0, 0, 0], i * 4); weight.set([255, 0, 0, 0], i * 4); continue }
    const jaw = (1 - step(lip - 0.008, lip + 0.01, y)) * step(0.14, 0.36, z) * (1 - step(0.13, 0.24, side)) * step(1.5, 1.6, y)
    const ear = step(1.99, 2.1, y) * step(0.09, 0.16, side), much = Math.max(jaw, ear)
    if (much < 0.004) continue
    const slot = [0, 1, 2, 3].find(k => index[i * 4 + k] === head && weight[i * 4 + k]! > 0)
    if (slot === undefined) continue
    const free = [0, 1, 2, 3].filter(k => k !== slot).reduce((a, b) => (weight[i * 4 + b]! < weight[i * 4 + a]! ? b : a)), all = weight[i * 4 + slot]! + weight[i * 4 + free]!
    index[i * 4 + free] = first + (jaw > ear ? 0 : x > 0 ? 1 : 2)
    weight[i * 4 + free] = Math.round(all * much)
    weight[i * 4 + slot] = all - weight[i * 4 + free]!
  }
}
