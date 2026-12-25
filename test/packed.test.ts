import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { pack, whole } from '../src/web/packed.ts'

const bits = (b: ArrayBuffer) => Buffer.from(b)
const file = (path: string) => { const b = readFileSync(path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer }

test('the models come out of the small form with each number as it was, and they are much smaller on the way', () => {
  const was = file('assets/garden.bin'), small = pack(was)
  assert(!bits(small).equals(bits(was))); assert.equal(small.byteLength, was.byteLength)
  const back = whole(small), n = new DataView(was).getUint32(0, true)
  for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(was, 4, n))) as { model: string; part: string; count: number; indices: number; small: boolean; p: number; uv: number; n: number; i: number }[])
    for (const [name, at, long] of [['places', m.p, m.count * 6], ['places on the picture', m.uv, m.count * 4], ['directions', m.n, m.count * 3], ['triangles', m.i, m.indices * (m.small ? 2 : 4)]] as const) assert(bits(back).subarray(4 + n + at, 4 + n + at + long).equals(bits(was).subarray(4 + n + at, 4 + n + at + long)), `${m.model} ${m.part}: ${name}`)
  assert(bits(back).equals(bits(was)), 'and all that is between them')
  const [a, b] = [gzipSync(bits(was)).length, gzipSync(bits(small)).length]; assert(b < 0.72 * a, `${b} of ${a}`)
})

test('the largest and the smallest numbers come back too', () => {
  const count = 6, indices = 7, at = { p: 0, uv: 36, n: 60, i: 80 }, long = 80 + 4 * indices
  let head = JSON.stringify([{ model: 'x', part: 'y', count, indices, small: false, ...at }]); head += ' '.repeat((4 - (head.length % 4)) % 4)
  const was = new ArrayBuffer(4 + head.length + long), o = 4 + head.length
  new DataView(was).setUint32(0, head.length, true); new Uint8Array(was, 4).set(new TextEncoder().encode(head))
  new Uint16Array(was, o, 18).set([0, 65535, 32768, 65535, 0, 32767, 1, 65534, 0, 32768, 1, 65535, 0, 0, 0, 65535, 65535, 1])
  new Uint16Array(was, o + 36, 12).set([65535, 0, 0, 65535, 256, 255, 1, 2, 3, 4, 65280, 128])
  new Int8Array(was, o + 60, 18).set([-128, 127, 0, 127, -128, -1, 0, 0, 1, -127, 127, -128, 5, 6, 7, -5, -6, -7])
  new Uint32Array(was, o + 80, indices).set([0, 4294967295, 0, 2147483648, 2147483647, 65536, 1])
  assert(bits(whole(pack(was))).equals(bits(was)))
})
