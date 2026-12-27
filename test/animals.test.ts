import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as THREE from 'three'
import { COATS, KINDS } from '../src/shared/pets.ts'
import { Animals, MODELS, readAnimal } from '../src/web/animals.ts'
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
test('one pose goes over into the next: no bone jumps, and its feet do not slide when it stops', () => {
  const all = ['stand', 'look', 'walk', 'sit', 'lie', 'sleep', 'look', 'run', 'stroked', 'eat', 'stand', 'carried', 'look', 'sit', 'walk', 'sleep', 'stand'] as const
  for (const k of MODELS) for (const size of [1, 0.45]) {
    const { head } = body(k), g = new Gait(head, 5), at0 = head.bones.map(b => [b[2], b[3], b[4]] as const), leg = head.bones.find(b => b[0] === 'h0l')![3] * size; let z = 0, walked = 0, i = 0, worst = 0, where = '', slid = 0, last: number[] | undefined
    for (const does of all) {
      const pace = does === 'walk' ? leg * 1.6 : does === 'run' ? leg * 6 : 0; walked = 0; let was: { x: number; y: number; z: number }[] | undefined
      for (let n = 0; n < 150; n++, i++) {
        z += pace / 60; walked += pace / 60; g.update(at({ does, z, walked, pace: pace || 0.5, size, grown: size, him: [0.8, 1.1, z + 0.6] }), i ? 1 / 60 : 0, i / 60, out)
        const now = at0.flatMap(([x, y, q], b) => [0, 1, 2].map(r => out[b * 12 + r * 4]! * x + out[b * 12 + r * 4 + 1]! * y + out[b * 12 + r * 4 + 2]! * q + out[b * 12 + r * 4 + 3]! - (r === 2 ? z : 0)))
        last?.forEach((v, c) => { const d = Math.abs(now[c]! - v) / head.span / size - pace / 60 / head.span / size * 2.5; if (d > worst) { worst = d; where = `${does} ${n} ${head.bones[Math.floor(c / 3)]![0]}` } }); last = now
        const feet = g.feet.map(f => ({ x: f.x, y: f.y, z: f.z })); if ((does === 'stand' || does === 'look') && n > 0 && was) feet.forEach((f, j) => { if (f.y < leg * 0.02 && was![j]!.y < leg * 0.02) slid = Math.max(slid, Math.hypot(f.x - was![j]!.x, f.z - was![j]!.z) / leg) }); was = feet
      }
    }
    assert.ok(worst < 0.11, `${k} ${size} jumps ${worst.toFixed(3)} of its length: ${where}`); assert.ok(slid < 0.03, `${k} ${size} slides ${slid.toFixed(3)} of a leg`)
  }
})
test('each kind that "pets" can show has a shape', () => assert.deepEqual([...KINDS].sort(), [...MODELS, 'magpie'].sort()))

const raw = (k: string) => { const b = readFileSync(join(dir, `${k}.bin`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
test('a file that is cut, too long or no body at all is not taken', () => {
  for (const k of MODELS) { const b = raw(k); assert.throws(() => readAnimal(b.slice(0, b.byteLength - 400)), k); assert.throws(() => readAnimal(b.slice(0, 900)), k) }
  assert.throws(() => readAnimal(new TextEncoder().encode('<!doctype html><p>Not here</p>').buffer as ArrayBuffer))
})
test('a body that did not come is asked for again after some time, and then it is there', async t => {
  let clock = 1000; t.mock.method(performance, 'now', () => clock); t.mock.method(console, 'warn', () => {})
  const all = new Animals(new THREE.Scene(), {} as never), asked: string[] = []; all.open()
  let answer: () => Promise<ArrayBuffer> = () => Promise.reject(new Error('404')); t.mock.method(globalThis, 'fetch', async (f: string) => { asked.push(String(f)); return new Response(await answer()) })
  assert.equal(all.has('hen'), false); await all.settled(); assert.equal(asked.length, 1)
  assert.equal(all.has('hen'), false); assert.equal(asked.length, 1, 'not in each picture'); clock += 20_000
  assert.equal(all.has('hen'), false); await all.settled(); assert.equal(asked.length, 2); clock += 20_000
  assert.equal(all.has('hen'), false); assert.equal(asked.length, 2, 'it waits longer after each fault'); clock += 20_000
  answer = async () => raw('hen'); all.has('hen'); await all.settled(); assert.equal(asked.length, 3); assert.equal(all.has('hen'), true)
})
test('the tail of one that lies, sleeps or sits is on the ground and not in it', () => {
  for (const k of MODELS) for (const does of ['lie', 'sleep', 'sit'] as const) {
    const { head } = body(k), i = head.bones.findIndex(b => b[0] === 't3'); if (i < 0 || ['hen', 'squirrel', 'mouse', 'hedgehog'].includes(k)) continue
    const g = new Gait(head, 5), b = head.bones[i]!; for (let n = 0; n < 60; n++) g.update(at({ does }), n ? 0.05 : 0, n * 0.05, out)
    const o = i * 12 + 4, y = out[o]! * b[5] + out[o + 1]! * b[6] + out[o + 2]! * b[7] + out[o + 3]!; assert.ok(y > -0.01 * head.span, `${k} ${does}: ${(y / head.span).toFixed(3)}`)
  }
})
