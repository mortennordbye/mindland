import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { STUFF, type Stuff } from '../src/shared/craft.ts'
import { HUES, SHAPES, type Hue, type More, type ShapeBase } from '../src/shared/matter.ts'
import { groupOf, MOST_GROUPS, shapeOf, type Shape } from '../src/shared/shape.ts'
import { SHOWN } from '../src/web/bench.ts'
import { Crowd, FAR, forms, MOST_NEAR, type Piece } from '../src/web/shapes.ts'
import { disk, drawn, madeKinds, PASS } from '../tools/bench.ts'

type Like = Stuff & More & { shape?: ShapeBase }
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const PROPS = ['long', 'stiff', 'bend', 'sticky', 'burns', 'tinder', 'sharp', 'hard', 'tight', 'leafy', 'flat', 'soft', 'heavy', 'food', 'clear', 'shine', 'dye', 'brittle', 'grain', 'wet', 'melts', 'fires', 'holdsHeat', 'conducts', 'pulls', 'springy', 'rings', 'dissolves', 'bites', 'salt', 'glows'] as const
/** Any mix of properties, also ones that no real thing has. */
function anything(r: () => number): Like {
  const o: Record<string, unknown> = { one: 'thing', many: 'things', kg: 0.001 + 200 * r() ** 8 }
  for (const p of PROPS) if (r() < 0.35) o[p] = p === 'melts' || p === 'fires' ? Math.floor(r() * 6) : r() < 0.1 ? 1 : r()
  if (r() < 0.8) o.hue = HUES[Math.floor(r() * HUES.length)]
  if (r() < 0.9) o.shape = SHAPES[Math.floor(r() * SHAPES.length)]
  return o as Like
}
function right(s: Shape, what: string) {
  assert.ok(SHAPES.includes(s.base), what)
  assert.ok(s.size >= 0.03 && s.size <= 2.4, `${what}: ${s.size} m`)
  assert.ok(Number.isInteger(s.colour) && s.colour >= 0 && s.colour <= 0xffffff, `${what}: colour ${s.colour}`)
  for (const k of ['shine', 'clear', 'rough', 'edge', 'streak', 'metal', 'glow'] as const) assert.ok(s[k] >= 0 && s[k] <= 1, `${what}: ${k} ${s[k]}`)
}

test('each kind has a look, the same properties always the same one, and all fall into few groups', () => {
  const r = chance(11), groups = new Set<string>()
  for (let i = 0; i < 5000; i++) {
    const k = anything(r), s = shapeOf(k)
    right(s, JSON.stringify(k))
    assert.deepEqual(shapeOf(Object.fromEntries(Object.entries(k).reverse()) as Like), s, 'the order of the properties does not matter')
    groups.add(groupOf(s))
  }
  assert.ok(groups.size > SHAPES.length && groups.size <= MOST_GROUPS, `${groups.size} groups`)
})

test('his words and the true name do not change the look, and a broken number does no harm', () => {
  const k = SHOWN[0]![1], s = shapeOf(k)
  assert.deepEqual(shapeOf({ ...k, one: 'moon tear', many: 'moon tears', id: '~4', is: 'glass', named: 'moon tear', at: 5, depth: 3 } as Like), s)
  assert.deepEqual(shapeOf({ ...k, soft: 0, wet: undefined }), s, 'none of it is the same as nothing said')
  for (const bad of [NaN, Infinity, -Infinity, -1, 0, 1e30, 'much', null]) right(shapeOf({ one: '', many: '', kg: bad, hard: bad, clear: bad, wet: bad, hue: bad, long: bad } as unknown as Like), `all ${bad}`)
})

test('the fixed table gets a look too, and the forms that one expects', () => {
  for (const [key, k] of Object.entries(STUFF)) right(shapeOf(k), key)
  const base = (key: string) => shapeOf(STUFF[key]!).base
  assert.deepEqual(['stick', 'log', 'stone', 'flat stone', 'board', 'rope', 'thread', 'cloth', 'bark', 'clay'].map(base), ['rod', 'rod', 'lump', 'plate', 'plate', 'thread', 'thread', 'sheet', 'sheet', 'lump'])
  const long = shapeOf(STUFF.stick!).size, stone = shapeOf(STUFF.stone!).size
  assert.ok(long > 0.4 && long < 1.1, `a stick is ${long} m`); assert.ok(stone > 0.07 && stone < 0.2, `a stone is ${stone} m`)
})

test('the properties are seen: heavy is larger, wet has gloss, broken has edges, a hue is that hue', () => {
  const k: Like = { one: '', many: '', kg: 1, shape: 'lump', hard: 0.5 }
  assert.ok(shapeOf({ ...k, kg: 8 }).size > 1.9 * shapeOf(k).size)
  assert.ok(shapeOf({ ...k, wet: 1 }).rough < shapeOf(k).rough - 0.3)
  assert.ok(shapeOf({ ...k, brittle: 1 }).edge > 0.9 && shapeOf({ ...k, soft: 1, hard: 0 }).edge === 0)
  const rgb = (hue: Hue, n: number) => { const c = shapeOf({ ...k, hue, stiff: n / 100 }).colour; return [c >> 16, (c >> 8) & 255, c & 255] as [number, number, number] }
  for (let n = 1; n < 60; n++) { // also with the small differences between kinds
    const [r, g, b] = rgb('red', n); assert.ok(r > g && r > b)
    const [x, y, z] = rgb('green', n); assert.ok(y > x && y > z)
    const [u, v, w] = rgb('blue', n); assert.ok(w > u && w > v)
    assert.ok(Math.min(...rgb('white', n)) > 140 && Math.max(...rgb('black', n)) < 70)
  }
  assert.ok(new Set(Array.from({ length: 30 }, (_, n) => rgb('red', n + 1).join())).size > 25, 'two red kinds are not the same red')
})

test('each form is a closed body that is seen from outside, stands on the ground and is one long', () => {
  for (const { base, form } of forms()) {
    const index = form.index!.array
    assert.ok(index.length / 3 <= 480, `${base}: ${index.length / 3} triangles`)
    for (const body of ['position', 'aSharp']) {
      const a = form.attributes[body]!, at = (i: number) => new THREE.Vector3().fromBufferAttribute(a as THREE.BufferAttribute, i), sides = new Map<string, number>()
      let volume = 0, low = Infinity
      const name = (i: number) => at(i).toArray().map(v => Math.round(v * 1e4) + 0).join()
      for (let i = 0; i < index.length; i += 3) {
        const [p, q, r] = [index[i]!, index[i + 1]!, index[i + 2]!]
        volume += at(p).dot(at(q).cross(at(r))) / 6; low = Math.min(low, at(p).y, at(q).y, at(r).y)
        for (const [x, y] of [[p, q], [q, r], [r, p]] as const) { const n = name(x), m = name(y); if (n !== m) sides.set(`${n}|${m}`, (sides.get(`${n}|${m}`) ?? 0) + 1) }
      }
      assert.ok(volume > 0.001, `${base} ${body} is inside out: ${volume}`)
      assert.ok(Math.abs(low) < 1e-6, `${base} ${body} stands at ${low}`)
      // a heap and a pool have no underside: they lie on the ground
      if (!['grain', 'drop'].includes(base)) for (const s of sides.keys()) assert.ok(sides.has(s.split('|').reverse().join('|')), `${base} ${body} has a hole`)
    }
    const size = form.boundingBox!.getSize(new THREE.Vector3())
    assert.ok(Math.abs(Math.max(size.x, size.y, size.z) - 1) < 1e-6, base)
    for (const v of form.attributes.normal!.array) assert.ok(Number.isFinite(v), base)
  }
})

/** What a window would draw: how often each piece is there by itself, and how often in the mesh of its area. The rule of the shader is read from its own numbers. */
function seen(crowd: Crowd) {
  const s = { uniforms: {} as Record<string, { value: number & THREE.Vector3 }>, vertexShader: '', fragmentShader: '' }
  crowd.materials.far.onBeforeCompile(s as never, null as never)
  const from = s.uniforms.uFrom!.value, near = s.uniforms.uNear!.value, small = s.uniforms.uSmall!.value, plain = s.uniforms.uPlain!.value, alone = new Map<string, number>(), merged = new Map<string, number>(), m = new THREE.Matrix4()
  const add = (to: Map<string, number>, x: number, y: number, z: number) => { const k = [x, y, z].map(v => Math.round(v * 100) + 0).join(); to.set(k, (to.get(k) ?? 0) + 1) }
  let tiny = 0
  for (const o of crowd.root.children) {
    if (o instanceof THREE.InstancedMesh) { if (o.visible) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); add(alone, m.elements[12]!, m.elements[13]!, m.elements[14]!) } } else if (o instanceof THREE.Mesh) {
      const a = o.geometry.attributes.aAt!
      for (let i = 0; i < a.count; i += 8) {
        const x = Math.fround(a.getX(i) + o.position.x), y = a.getY(i), z = Math.fround(a.getZ(i) + o.position.z), far = Math.fround(Math.hypot(x - from.x, y - from.y, z - from.z)), w = a.getW(i)
        if (w < far * small) tiny++
        else if (!(far < near && w >= far * plain)) { assert.ok(o.visible, 'an area is hidden, but has something to show'); add(merged, x, y, z) }
      }
    }
  }
  return { alone, merged, tiny, both: [...alone.keys()].filter(k => merged.has(k)).length }
}
const shapes = SHOWN.map(([, k]) => shapeOf(k)), sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0)
const spread = (n: number, wide: number, seed = 3): Piece[] => { const r = chance(seed); return Array.from({ length: n }, (_, i) => ({ shape: shapes[i % shapes.length]!, x: (r() - 0.5) * wide, y: r(), z: (r() - 0.5) * wide, turn: r() * 6, scale: 0.5 + 2 * r() })) }

test('each piece is drawn once: by itself when it is near, and in its area when it is far', () => {
  for (const wide of [60, 300, 2500]) {
    const crowd = new Crowd(new THREE.Scene()), pieces = spread(4000, wide)
    crowd.set(pieces)
    assert.equal(sum(seen(crowd).merged) + seen(crowd).tiny, 4000, 'before the first look all are far')
    for (const [x, z] of [[0, 0], [1, 0.5], [31, -14], [96, 96], [-192, 0], [900, -700], [5000, 0]]) {
      crowd.look(new THREE.Vector3(x, 1.7, z))
      const s = seen(crowd)
      assert.equal(sum(s.alone) + sum(s.merged) + s.tiny, 4000, `at ${x}, ${z} of ${wide}`)
      assert.equal(s.both, 0); assert.ok(sum(s.alone) <= MOST_NEAR)
      for (const k of s.alone.keys()) { const [a, b, c] = k.split(',').map(v => Number(v) / 100) as [number, number, number]; assert.ok(Math.hypot(a - x!, b - 1.7, c - z!) < FAR + 2 * 2 + 1) }
    }
    crowd.dispose()
  }
})

test('the simple bodies for far away are seen from outside too', () => {
  for (const base of SHAPES) {
    const crowd = new Crowd(new THREE.Scene()); crowd.set([{ shape: { ...shapes[0]!, base }, x: 3, y: 0, z: 3, turn: 1 }])
    const g = (crowd.root.children[0] as THREE.Mesh).geometry, a = g.attributes.position as THREE.BufferAttribute, index = g.index!.array, at = (i: number) => new THREE.Vector3().fromBufferAttribute(a, index[i]!).sub(new THREE.Vector3(3, 0, 3))
    let volume = 0
    for (let i = 0; i < index.length; i += 3) { const v = at(i).dot(at(i + 1).cross(at(i + 2))) / 6; assert.ok(v > -1e-6, base); volume += v }
    assert.ok(volume > 1e-5, `${base}: ${volume}`)
    crowd.dispose()
  }
})

test('many pieces on one spot, and a small limit: none is lost, and the limit holds', () => {
  for (const most of [0, 1, 7, 100]) {
    const crowd = new Crowd(new THREE.Scene(), most), pieces = [...spread(200, 50), ...Array.from({ length: 50 }, (): Piece => ({ shape: shapes[0]!, x: 2, y: 0, z: 2, turn: 0 }))]
    crowd.set(pieces); crowd.look(new THREE.Vector3(0, 1, 0))
    const s = seen(crowd)
    assert.ok(sum(s.alone) <= most); assert.equal(sum(s.alone) + sum(s.merged) + s.tiny, 250)
    crowd.dispose()
  }
})

test('one new piece makes one area again, a broken one does no harm, and nothing stays after the end', () => {
  const scene = new THREE.Scene(), crowd = new Crowd(scene), pieces = spread(1000, 1500), areas = () => crowd.root.children.filter(o => !(o instanceof THREE.InstancedMesh)).map(o => (o as THREE.Mesh).geometry)
  crowd.set(pieces); crowd.look(new THREE.Vector3(0, 2, 0))
  const was = areas()
  crowd.set([...pieces.map(p => ({ ...p, shape: { ...p.shape } })), { shape: shapes[1]!, x: 5, y: 0, z: 5, turn: 0 }])
  const is = areas()
  assert.ok(was.length > 30); assert.equal(is.filter(g => !was.includes(g)).length, 1)
  assert.ok([...seen(crowd).alone.keys()].includes('500,0,500'), 'the new one is there without a step of the camera')
  crowd.set([{ shape: shapes[0]!, x: NaN, y: 0, z: 0, turn: 0 }, { shape: shapes[0]!, x: 1, y: 0, z: 0, turn: 0, scale: 0 }, { shape: shapes[0]!, x: 1, y: 0, z: 1, turn: 0 }])
  assert.equal(sum(seen(crowd).alone), 1); assert.equal(areas().length, 1)
  crowd.set([]); assert.equal(crowd.calls, 0); assert.equal(areas().length, 0)
  crowd.dispose(); assert.equal(scene.children.length, 0)
})

test('the bench saves files as large as the contract says, and leaves nothing behind', () => {
  assert.ok(madeKinds(500).kinds.every(k => { const n = JSON.stringify(k).length; return n > 450 && n <= 600 }))
  const d = disk(1)
  assert.equal(d.length, 6)
  for (const r of d) assert.ok(r.save > 0 && r.read > 0 && r.kb > 1, r.what)
})

test('a real window draws them in few draw calls, and its shaders are right', { skip: !process.env.CHROMIUM_PATH && !['/Applications/Google Chrome.app', '/opt/google/chrome/chrome'].some(f => existsSync(f)) && 'no Chrome here' }, async () => {
  const { rows } = await drawn({ sec: 1, slow: 1, soft: true, w: 320, h: 200, rows: [{ n: 0, kinds: 1 }, { n: 600, kinds: 300 }] }) // it throws when a shader does not compile
  assert.equal(rows[0]!.most, 0) // the bench adds a piece only after a whole second
  assert.ok(rows[1]!.near > 50 && rows[1]!.most > 10 && rows[1]!.most <= PASS.calls && rows[1]!.triangles > 5000, JSON.stringify(rows[1]))
})
