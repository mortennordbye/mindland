/** He on his horse in the picture: he sits on its back at each size, his legs lie on its sides and not in it, his paws are at the mane or at the rope, and no movement jumps. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import * as THREE from 'three'
import { World } from '../src/server/world.ts'
import { spot } from './home.ts'
import { ground } from '../src/shared/land.ts'
import { MOVES, TROT, WALK, type RideMove, type RideShown } from '../src/shared/ride.ts'
import { poseAt, type State } from '../src/shared/state.ts'
import { readAnimal, UNIT } from '../src/web/animals.ts'
import { Gait } from '../src/web/gait.ts'
import { Raccoon } from '../src/web/raccoon.ts'
import { Riding } from '../src/web/ride.ts'

const bytes = (f: string) => { const b = readFileSync(join(import.meta.dirname, '../assets', f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const horse = readAnimal(bytes('animals/horse.bin')), mesh = horse.levels[0]!, body = bytes('raccoon.bin'), out = new Float32Array(4096), F = 1000 / 60, NOW = Date.UTC(2027, 3, 1, 12), HERE = spot(12, 1, 2.2), EYE = new THREE.Vector3(HERE[0] + 5, 4, HERE[1] + 5)
const world = new World(mkdtempSync(join(tmpdir(), 'ai-ride-look-'))); world.stop()
const life: State = { ...structuredClone(world.state), born: NOW - 9e8, x: HERE[0], z: HERE[1], heading: 0, activity: { kind: 'idle' }, fires: [], said: null, heard: [], events: [], body: { ...world.state.body, at: NOW, food: 90, water: 90, warm: 90, health: 95, wet: 0 } } as State
/** Half of the horse as it was made is so wide at this height and place. */
function halfAt(y: number, z: number): number {
  let most = 0; const p = mesh.pos, i = mesh.idx
  for (let t = 0; t < i.length; t += 3) {
    const cut: [number, number][] = []; for (let k = 0; k < 3; k++) { const a = i[t + k]! * 3, b = i[t + ((k + 1) % 3)]! * 3, d = p[b + 2]! - p[a + 2]!, f = (z - p[a + 2]!) / d; if (d && f >= 0 && f <= 1) cut.push([p[a]! + (p[b]! - p[a]!) * f, p[a + 1]! + (p[b + 1]! - p[a + 1]!) * f]) }
    if (cut.length > 1 && (cut[0]![1] - y) * (cut[1]![1] - y) <= 0) { const [a, b] = cut as [[number, number], [number, number]], f = b[1] === a[1] ? 0 : (y - a[1]) / (b[1] - a[1]); most = Math.max(most, a[0] + (b[0] - a[0]) * f) }
  }
  return most
}
/** So many seconds on the horse. each: the look at both in each picture. */
function ride(o: { size?: number; rope?: boolean; pace?: number; slope?: [number, number]; move?: { how: RideMove; from: number } }, seconds: number, each: (q: { rac: Raccoon; gait: Gait; sat: boolean; at: (n: string) => THREE.Vector3; t: number }) => void) {
  const size = o.size ?? 1, rac = new Raccoon(body, 1), gait = new Gait(horse.head, 3), riding = new Riding(), s: State = o.pace ? { ...life, activity: { kind: 'walk', ride: true, path: [HERE, [HERE[0], HERE[1] + 20]], start: NOW, pace: o.pace, to: '' } } as unknown as State : life
  const how = o.move?.how, n: RideShown = { ...(how !== 'down' && how !== 'fall' && how !== 'slip' && { on: 'h' }), ...(o.rope && { gear: { h: { rope: true } } }), ...(how && { move: { how, id: 'h', at: NOW + 1000, from: how === 'up' || how === 'slip' ? [HERE[0] + 0.9, HERE[1], 0] : [HERE[0], HERE[1], 0] } }) }
  if (how && how !== 'up') Object.assign(s, { x: HERE[0] + 0.9 })
  for (let i = 0; i < seconds * 60; i++) {
    const now = NOW + i * F, p = poseAt(s, now), at = how ? { x: HERE[0], z: HERE[1] } : p
    gait.update({ does: o.pace ? (o.pace > 2.4 ? 'run' : 'walk') : 'stand', x: at.x, y: ground(at.x, at.z), z: at.z, heading: 0, walked: o.pace ? p.walked : 0, pace: o.pace ?? 0, size: size * UNIT.horse!, grown: size, slope: o.slope ?? [0, 0] }, i ? F / 1000 : 0, now / 1000, out)
    rac.update(s, now, i ? F / 1000 : 0, EYE); const r = riding.rider(n, s, now, () => gait); if (r) rac.sit(r, now / 1000)
    rac.root.updateMatrixWorld(true); each({ rac, gait, sat: !!r, t: i / 60, at: b => rac.root.getObjectByName(b)!.getWorldPosition(new THREE.Vector3()) })
  }
}

test('he sits on its back at each size, on a slope, in the walk and in the trot: his legs are on its sides and his paws at the mane', () => {
  for (const o of [{}, { size: 0.9 }, { size: 0.95, rope: true }, { slope: [0.3, 0.1] as [number, number] }, { pace: WALK }, { pace: TROT, rope: true }, { pace: TROT, size: 0.9 }]) {
    const back = new THREE.Matrix4(); let n = 0
    ride(o, 3, ({ gait, at, t }) => {
      if (t < 1 || n++ % 7) return
      gait.matrix('spine', back).invert(); const say = JSON.stringify(o)
      const hips = at('hips').applyMatrix4(back); assert(Math.abs(hips.x) < 0.05 && hips.y > 1.48 && hips.y < 1.66 && Math.abs(hips.z + 0.03) < 0.1, `${say} he sits in the middle of its back: ${hips.toArray().map(v => v.toFixed(2))}`)
      for (const [side, e] of [['L', 1], ['R', -1]] as const) {
        const shin = at(`shin.${side}`), foot = at(`foot.${side}`)
        for (const k of [0, 0.5, 1]) { const p = shin.clone().lerp(foot, k).applyMatrix4(back), half = halfAt(p.y, p.z); assert(e * p.x > half + 0.02, `${say} his leg is in the horse: ${p.toArray().map(v => v.toFixed(2))} and it is ${half.toFixed(2)} wide`); assert(e * p.x < half + 0.17, `${say} his leg is far from the horse: ${(e * p.x - half).toFixed(2)}`) }
        const paw = at(`hand.${side}`), mane = gait.on('chest', new THREE.Vector3(0, 1.72, 0.29), new THREE.Vector3()); assert(paw.distanceTo(mane) < ('rope' in o ? 0.3 : 0.16), `${say} his paw is ${paw.distanceTo(mane).toFixed(2)} from the mane`)
      }
      const head = at('head'); assert(head.y - at('hips').y > 0.5, 'he sits upright')
    })
  }
})

test('each way up and down is one movement: it begins where he stood, ends where he is then, and nothing jumps', () => {
  for (const how of Object.keys(MOVES) as RideMove[]) {
    let last: THREE.Vector3[] | undefined, worst = 0, where = '', sat = 0, deep = 0, in_ = ''; const back = new THREE.Matrix4()
    ride({ move: { how, from: 0 } }, 1 + MOVES[how] / 1000 + 1, q => {
      const now = ['hips', 'chest', 'head'].map(q.at); if (q.sat) sat++
      if (q.sat) { q.gait.matrix('spine', back).invert(); for (const k of [0, 0.5, 1]) { const p = q.at('hips').lerp(q.at('chest'), k).applyMatrix4(back), half = p.y > 0.7 && p.y < 1.42 ? halfAt(p.y, p.z) : 0, d = half ? half + 0.13 - Math.abs(p.x) : 0; if (d > deep) { deep = d; in_ = `${q.t.toFixed(2)} s, ${k}` } } }
      if (last && !(how === 'up' && q.t < 1.03) && !((how === 'down' || how === 'fall') && q.t < 1.03)) now.forEach((p, i) => { const d = p.distanceTo(last![i]!); if (d > worst) { worst = d; where = `${q.t.toFixed(2)} s ${['hips', 'chest', 'head'][i]}` } })
      last = now
    })
    assert(deep < 0.13, `${how}: ${deep.toFixed(2)} m of him in the horse at ${in_}`)
    assert(sat > 40, how); assert(worst < 0.12, `${how}: ${worst.toFixed(2)} m in one picture at ${where}`)
    const y = last![0]!.y - ground(HERE[0], HERE[1]); assert(how === 'up' ? y > 1.2 : y < 0.6, `${how} ends at ${y.toFixed(2)}`)
  }
})

test('a window whose clock is a little behind sees him where the movement begins, and not where it ends', () => {
  const g = new Gait(horse.head, 3), s = { ...life, x: HERE[0], z: HERE[1] }; g.update({ does: 'stand', x: HERE[0], y: ground(...HERE), z: HERE[1], heading: 0, walked: 0, size: 0.92 }, 0, 0, out)
  const n: RideShown = { on: 'h', move: { how: 'up', id: 'h', at: NOW + 200, from: [HERE[0] + 0.9, HERE[1], 0] } }, r = new Riding().rider(n, s, NOW, () => g)!; assert(Riding.busy(n, NOW)); assert.equal(r.up, 0); assert.equal(r.along, 0)
})

test('without its body from the file he stands, and nothing falls over', () => {
  const r = new Riding(); assert.equal(r.rider({ on: 'h' }, life, NOW, () => undefined), undefined); assert(Riding.busy({ on: 'h' }, NOW)); assert(!Riding.busy(undefined, NOW)); assert(!Riding.busy({ gear: { h: { rope: true } } }, NOW))
  r.wears({ gear: { h: { rope: true, cloth: true } } }, [{ id: 'h' } as never], EYE, () => undefined)
  r.root.traverse(o => { if (o instanceof THREE.Mesh) assert(!o.visible) })
})

test('the rope and the cloth are two calls and few triangles', () => {
  const r = new Riding(), g = new Gait(horse.head, 3); g.update({ does: 'stand', x: HERE[0], y: 0, z: HERE[1], heading: 0, walked: 0, size: 0.92 }, 0, 0, out)
  r.wears({ on: 'h', gear: { h: { rope: true, cloth: true } } }, [{ id: 'h' } as never], EYE, () => g, [new THREE.Vector3(HERE[0], 1.6, HERE[1]), new THREE.Vector3(HERE[0] + 0.1, 1.6, HERE[1])])
  r.root.traverse(o => assert(!o.layers.isEnabled(0), 'the animals are not in the mirror of the water, and so their rope is not'))
  let calls = 0, triangles = 0; r.root.traverse(o => { if (o instanceof THREE.Mesh && o.visible) { calls++; const d = o.geometry.drawRange.count, n = o.geometry.index!.count; triangles += Math.min(d, n) / 3; const p = o.geometry.attributes.position!; assert((p.array as Float32Array).every(Number.isFinite)) } })
  assert.equal(calls, 2); assert(triangles > 500 && triangles < 5000, `${triangles}`); console.log(`    ${calls} calls, ${triangles} triangles`)
})
