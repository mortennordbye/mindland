import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { COATS, KINDS } from '../src/shared/pets.ts'
import { MODELS, readAnimal } from '../src/web/animals.ts'
import { Gait, type Does, type Moment } from '../src/web/gait.ts'

const dir = join(import.meta.dirname, '../assets/animals'), body = (k: string) => { const b = readFileSync(join(dir, `${k}.bin`)); return readAnimal(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer) }

test('each animal has one small file, with a coat for each look and a maker that is named', () => {
  const files = readdirSync(dir).filter(f => f.endsWith('.bin')), licence = readFileSync(join(dir, 'LICENSE'), 'utf8')
  assert.deepEqual(files.map(f => f.slice(0, -4)).sort(), [...MODELS].sort())
  assert.ok(files.reduce((n, f) => n + statSync(join(dir, f)).size, 0) < 2.5e6)
  for (const k of MODELS) {
    const { head, levels } = body(k); assert.ok(KINDS.includes(k)); assert.equal(head.looks, COATS[k].length, k); assert.ok(licence.includes(`${k}.bin`), k)
    assert.ok(levels[0]!.idx.length / 3 < 13000 && levels[1]!.idx.length / 3 < 1900, k)
    assert.ok(head.belly > 0.1 * head.bones[0]![3] && head.belly < head.bones[0]![3], `${k} has its belly over the ground`)
    for (const l of levels) {
      let room = 0; const p = (i: number, c: number) => l.pos[l.idx[i]! * 3 + c]!; for (let t = 0; t < l.idx.length; t += 3) for (const c of [0, 1, 2]) { const d = (c + 1) % 3, e = (c + 2) % 3; room += p(t, c) * (p(t + 1, d) * p(t + 2, e) - p(t + 1, e) * p(t + 2, d)) }
      assert.ok(room > 0, `${k} has its skin on the outside`)
      assert.ok(l.idx.every(i => i < l.n), k); for (let i = 0; i < l.n; i++) assert.ok(Math.abs(l.much[i * 4]! + l.much[i * 4 + 1]! + l.much[i * 4 + 2]! + l.much[i * 4 + 3]! - 255) <= 1, k) }
  }
})

const at = (o: Partial<Moment> & { does: Does }): Moment => ({ x: 0, y: 0, z: 0, heading: 0, walked: 0, size: 1, ...o }), out = new Float32Array(12 * 40)
test('a foot on the ground stays where it is while the body walks over it', () => {
  for (const k of MODELS.filter(k => k !== 'squirrel' && k !== 'mouse')) { // those two hop
    const g = new Gait(body(k).head, 3), leg = g.shape.bones.find(b => b[0] === 'h0l')![3], pace = leg * 1.6; let slid = 0, held = 0, last: { y: number; z: number }[] = []
    for (let t = 0; t < 8; t += 1 / 60) {
      const z = pace * t; g.update(at({ does: 'walk', z, walked: z, pace }), t ? 1 / 60 : 0, t, out)
      const low = Math.min(...g.feet.map(f => f.y)), now = g.feet.map(f => ({ y: f.y, z: f.z }))
      if (t > 2) now.forEach((f, i) => { const p = last[i]!; if (f.y < low + leg * 0.012 && p.y < low + leg * 0.012) { held++; slid += Math.abs(f.z - p.z) } })
      last = now
    }
    assert.ok(held > 300, `${k} stands on its feet: ${held}`); assert.ok(slid / held < (pace / 60) * 0.25, `${k} slides ${(slid / held / (pace / 60)).toFixed(2)} of its way`)
  }
})
test('each pose is whole: no bone is lost, and nothing is far under the ground', () => {
  for (const k of MODELS) for (const does of ['stand', 'look', 'eat', 'sit', 'lie', 'sleep', 'stroked', 'carried', 'walk', 'run', 'dig', 'drink', 'sniff'] as const) {
    const { head } = body(k), g = new Gait(head, 5); for (let i = 0; i < 90; i++) g.update(at({ does, him: [1, 1.2, 1], pace: 1, walked: i * 0.02, z: i * 0.02 }), i ? 0.05 : 0, i * 0.05, out)
    const n = head.bones.length * 12; assert.ok(out.subarray(0, n).every(Number.isFinite), `${k} ${does}`); assert.ok(g.feet.every(f => f.y > -0.12 * head.span && f.y < head.span), `${k} ${does}`)
  }
})
