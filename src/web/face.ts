const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
export type FaceBone = { name: string; head: [number, number, number]; parent: string }
/** The model has no bones for the ears and the lower jaw. They get theirs here: a part of the weight of the head goes to them. */
export const FACE: FaceBone[] = [
  { name: 'jaw', head: [0, 1.72, 0.17], parent: 'head' },
  { name: 'ear.L', head: [0.23, 2, -0.02], parent: 'head' },
  { name: 'ear.R', head: [-0.23, 2, -0.02], parent: 'head' },
]
/** first: the number of the first new bone. Changes the two arrays. */
export function faceWeights(at: Float32Array, index: Uint8Array, weight: Uint8Array, color: Uint8Array, head: number, first: number) {
  for (let i = 0; i < at.length / 3; i++) {
    const x = at[i * 3]!, y = at[i * 3 + 1]!, z = at[i * 3 + 2]!, side = Math.abs(x)
    const lip = 1.697 + 2.9 * x * x, tooth = color[i * 3 + 1]! > 200 && z > 0.41 && z < 0.445 && side < 0.09 // the upper teeth stay
    const jaw = tooth ? 0 : (1 - step(lip - 0.008, lip + 0.01, y)) * step(0.14, 0.36, z) * (1 - step(0.13, 0.24, side)) * step(1.5, 1.6, y)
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
