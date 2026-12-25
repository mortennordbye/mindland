/**
 * The models are lists of numbers that are close to the ones before them. In this form the file is a third smaller on its way, and no number is rounded:
 * what comes out of `whole` is bit for bit the file that went into `pack`. tools/pack-garden.ts makes the form when the page is built.
 * Each list is cut into its columns (x, y, z), each number is the difference to the one before it (0, -1, 1, -2, 2 are written as 0, 1, 2, 3, 4), and then come all low bytes, and after them all high ones.
 */
type Lists = { count: number; indices: number; small: boolean; p: number; uv: number; n: number; i: number }
/** Where each list is, how many columns it has, the bytes of one number, and if the difference is taken. Places on the pictures (uv) are smaller without it. */
const lists = (m: Lists): [at: number, long: number, columns: number, bytes: number, steps: boolean][] => [[m.p, m.count, 3, 2, true], [m.uv, m.count, 2, 2, false], [m.n, m.count, 3, 1, true], [m.i, m.indices, 1, m.small ? 2 : 4, true]]
/** The head says where the lists begin. It stays as it is, and so do the empty bytes between two lists. */
const parts = (file: ArrayBuffer): { from: number; all: ReturnType<typeof lists> } => { const n = new DataView(file).getUint32(0, true); return { from: 4 + n, all: (JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Lists[]).flatMap(lists) } }
const view = (to: ArrayBuffer, at: number, n: number, bytes: number) => (bytes === 1 ? new Uint8Array(to, at, n) : bytes === 2 ? new Uint16Array(to, at, n) : new Uint32Array(to, at, n))

export function pack(file: ArrayBuffer): ArrayBuffer {
  const out = file.slice(0), to = new Uint8Array(out), { from, all } = parts(file)
  for (const [at, long, columns, bytes, steps] of all) {
    const a = view(file, from + at, long * columns, bytes), free = 32 - 8 * bytes // it goes round at the end of what fits into the bytes
    for (let c = 0, o = from + at; c < columns; c++, o += long * bytes) for (let k = 0, last = 0; k < long; k++) {
      const v = a[k * columns + c]!, far = ((v - last) << free) >> free, d = steps ? (far << 1) ^ (far >> 31) : v
      for (let b = 0; b < bytes; b++) to[o + b * long + k] = d >> (8 * b)
      last = v
    }
  }
  return out
}

export function whole(packed: ArrayBuffer): ArrayBuffer {
  const out = packed.slice(0), of = new Uint8Array(packed), { from, all } = parts(packed)
  for (const [at, long, columns, bytes, steps] of all) {
    const a = view(out, from + at, long * columns, bytes)
    for (let c = 0, o = from + at; c < columns; c++, o += long * bytes) for (let k = 0, q = c, last = 0; k < long; k++, q += columns) {
      let d = of[o + k]!
      if (bytes > 1) d |= of[o + long + k]! << 8
      if (bytes > 2) d |= (of[o + 2 * long + k]! << 16) | (of[o + 3 * long + k]! << 24)
      a[q] = steps ? (last = (last + ((d >>> 1) ^ -(d & 1))) | 0) : d
    }
  }
  return out
}
