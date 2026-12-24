import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { STUFF, type Stuff } from '../src/shared/craft.ts'
import { HUES, SHAPES, type Hue, type More, type ShapeBase } from '../src/shared/matter.ts'
import { groupOf, MOST_GROUPS, shapeOf, type Shape } from '../src/shared/shape.ts'
import { SHOWN } from '../src/web/bench.ts'
import { byArea, Crowd, FINE, formOf, forms, PHONE, type Level, type Piece } from '../src/web/shapes.ts'
import { AREA } from '../src/shared/ground.ts'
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
  for (const detail of [0, 1, 2] as const) for (const { base, form } of forms(detail)) {
    const index = form.index!.array, what = `${base} ${detail}`
    assert.ok(index.length / 3 <= [480, 240, 42][detail]!, `${what}: ${index.length / 3} triangles`)
    for (const body of ['position', 'aSharp']) {
      const a = form.attributes[body]!, at = (i: number) => new THREE.Vector3().fromBufferAttribute(a as THREE.BufferAttribute, i), sides = new Map<string, number>()
      let volume = 0, low = Infinity
      const name = (i: number) => at(i).toArray().map(v => Math.round(v * 1e4) + 0).join()
      for (let i = 0; i < index.length; i += 3) {
        const [p, q, r] = [index[i]!, index[i + 1]!, index[i + 2]!]
        volume += at(p).dot(at(q).cross(at(r))) / 6; low = Math.min(low, at(p).y, at(q).y, at(r).y)
        for (const [x, y] of [[p, q], [q, r], [r, p]] as const) { const n = name(x), m = name(y); if (n !== m) sides.set(`${n}|${m}`, (sides.get(`${n}|${m}`) ?? 0) + 1) }
      }
      assert.ok(volume > 0.0005, `${what} ${body} is inside out: ${volume}`)
      assert.ok(detail ? low > -0.06 && low < 0.04 : Math.abs(low) < 1e-6, `${what} ${body} stands at ${low}`)
      // a heap and a pool have no underside: they lie on the ground. The simple bodies have none either
      if (detail < 2 && !['grain', 'drop'].includes(base)) for (const s of sides.keys()) assert.ok(sides.has(s.split('|').reverse().join('|')), `${what} ${body} has a hole`)
    }
    const size = form.boundingBox!.getSize(new THREE.Vector3()), long = Math.max(size.x, size.y, size.z)
    assert.ok(detail ? long > 0.8 && long < 1.15 : Math.abs(long - 1) < 1e-6, `${what} is ${long} long`)
    for (const v of form.attributes.normal!.array) assert.ok(Number.isFinite(v), what)
  }
  const all = (d: 0 | 1 | 2) => forms(d).reduce((n, f) => n + f.form.index!.count, 0)
  assert.ok(all(1) < 0.65 * all(0) && all(2) < 0.15 * all(0), `${all(0)}, ${all(1)}, ${all(2)}`)
})

test('at its end each form lies on its simple body and fills it, so the change is not seen', () => {
  const t = new THREE.Triangle(), q = new THREE.Vector3()
  for (const detail of [0, 1] as const) for (const base of SHAPES) {
    const g = formOf(base, detail), s = formOf(base, 2)
    for (const [mine, its] of [['aPlain', 'position'], ['aPlainSharp', 'aSharp']] as const) {
      const a = g.attributes[mine] as THREE.BufferAttribute, b = s.attributes[its] as THREE.BufferAttribute, box = new THREE.Box3().setFromBufferAttribute(a).getSize(new THREE.Vector3()), whole = new THREE.Box3().setFromBufferAttribute(b).getSize(new THREE.Vector3())
      for (let i = 0; i < a.count; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(a, i)
        let d = Infinity
        for (let f = 0; f < s.index!.count; f += 3) { t.setFromAttributeAndIndices(b, s.index!.getX(f), s.index!.getX(f + 1), s.index!.getX(f + 2)); if (t.getArea() > 1e-12) d = Math.min(d, t.closestPointToPoint(p, q).distanceTo(p)) }
        assert.ok(d < 1e-4, `${base} ${mine}: ${d}`)
      }
      assert.ok(box.x > 0.8 * whole.x && box.z > 0.7 * whole.z, `${base} ${detail} ${mine} fills ${box.x / whole.x} and ${box.z / whole.z}`)
    }
  }
})

const f = Math.fround, HIGH = 800
const camera = (x: number, y: number, z: number, fov = 34, layers = [0, 1]) => { const c = new THREE.PerspectiveCamera(fov, 1.6, 0.05, 900); c.position.set(x, y, z); c.layers.disableAll(); for (const l of layers) c.layers.enable(l); c.updateMatrixWorld(); return c }
/** What the graphics chip draws, worked out with its short numbers: which pieces show their form, and which their simple body. */
function seen(crowd: Crowd) {
  const s = { uniforms: {} as Record<string, { value: number & THREE.Vector3 & THREE.Vector2 }>, vertexShader: '', fragmentShader: '' }
  crowd.materials.far.onBeforeCompile(s as never, null as never)
  const base = s.uniforms.uBase!.value.toArray().map(f), low = s.uniforms.uLow!.value.toArray().map(f), scale = f(s.uniforms.uScale!.value), plain = f(s.uniforms.uPx!.value.x), tiny = f(s.uniforms.uPx!.value.y), form = new Map<string, number>(), simple = new Map<string, number>()
  const dots = (o: THREE.Object3D, at: number[], w: number) => { const d = at.map((v, i) => f(f(f(o.position.toArray()[i]!) - base[i]!) + f(f(v) - low[i]!))); return f(f(f(w) * scale) / f(Math.hypot(...d))) }
  const add = (to: Map<string, number>, o: THREE.Object3D, at: number[]) => { const k = at.map((v, i) => Math.round((o.position.toArray()[i]! + v) * 20) + 0).join(); to.set(k, (to.get(k) ?? 0) + 1) }
  let small = 0
  for (const o of crowd.root.children as THREE.Mesh[]) {
    const g = o.geometry.attributes, tint = g.aTint!
    if (o instanceof THREE.InstancedMesh) { if (o.visible) for (let i = 0; i < o.count; i++) { const at = [12, 13, 14].map(k => o.instanceMatrix.array[i * 16 + k]!); if (dots(o, at, tint.getW(i)) > plain) add(form, o, at) } } else {
      let last = ''
      for (let i = 0; i < g.aAt!.count; i++) {
        const at = [g.aAt!.getX(i), g.aAt!.getY(i), g.aAt!.getZ(i)], k = at.join()
        if (k === last) continue
        last = k
        const px = dots(o, at, tint.getW(i))
        if (px < tiny) small++
        else if (!(px > plain)) { assert.ok(o.visible, 'an area is hidden, but has something to show'); add(simple, o, at) }
      }
    }
  }
  return { form, simple, small, both: [...form.keys()].filter(k => simple.has(k)).length }
}
const shapes = SHOWN.map(([, k]) => shapeOf(k)), sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0)
const spread = (n: number, wide: number, x = 0, z = 0): Piece[] => { const r = chance(3); return Array.from({ length: n }, (_, i) => ({ shape: shapes[i % shapes.length]!, x: x + (r() - 0.5) * wide, y: r(), z: z + (r() - 0.5) * wide, turn: r() * 6, scale: 0.5 + 2 * r() })) }
const crowdOf = (pieces: readonly Piece[], o: { level?: Level; layer?: number } = {}) => { const c = new Crowd(new THREE.Scene(), o); for (const a of byArea(pieces)) c.set(a.i, a.j, a.pieces); return c }

test('each piece is drawn once, its form or its simple body, from the start to 200 km away', () => {
  let forms = 0, looks = 0
  for (const level of [FINE, PHONE]) for (const [x, z] of [[0, 0], [100_000, -100_000], [-200_000, 200_000]] as const) for (const wide of [60, 300, 2500]) {
    const n = 1500, crowd = crowdOf(spread(n, wide, x, z), { level }), r = chance(looks + 5)
    for (let i = 0; i < 40; i++) { // steps under 2 m, after which nothing is chosen again, and jumps
      const far = i % 4 ? 1.1 : wide * 0.6, last = crowd.root.userData as { x?: number; z?: number }
      last.x = (i % 4 ? last.x! : x) + (r() - 0.5) * far; last.z = (i % 4 ? last.z! : z) + (r() - 0.5) * far
      crowd.look(camera(last.x, 1.7, last.z), HIGH)
      const s = seen(crowd)
      assert.equal(sum(s.form) + sum(s.simple) + s.small, n, `${x}, ${z}: look ${i} of ${wide}`); assert.equal(s.both, 0); assert.ok(sum(s.form) <= level.most)
      forms += sum(s.form); looks++
    }
    crowd.dispose()
  }
  assert.ok(forms / looks > 100, 'the test sees both')
})

test('where the form ends follows the height of the picture and the angle of the camera', () => {
  const at = (high: number, fov: number) => { // the largest distance at which a piece of half a metre has its form
    const crowd = crowdOf(Array.from({ length: 400 }, (_, i) => ({ shape: { ...shapes[0]!, size: 0.5 }, x: 0, y: 0, z: -i, turn: 0 })))
    crowd.look(camera(0, 0, 0, fov), high); const far = Math.max(...[...seen(crowd).form.keys()].map(k => -Number(k.split(',')[2]) / 20)); crowd.dispose(); return far
  }
  const a = at(800, 34)
  assert.ok(Math.abs(a - (0.5 * 400) / Math.tan((17 * Math.PI) / 180) / FINE.px) < 1.1, `${a} m`)
  assert.ok(Math.abs(at(1200, 34) / a - 1.5) < 0.05); assert.ok(at(800, 62) < 0.6 * a)
})

test('the layer is on every mesh, also on those that come later, so the mirror of the water draws none', () => {
  const crowd = crowdOf(spread(100, 40), { layer: 1 }), eye = camera(0, 2, 0), mirror = camera(0, -2, 0, 34, [0])
  crowd.look(eye, HIGH)
  const first = crowd.root.children.length
  for (const a of byArea(spread(3000, 500))) crowd.set(a.i, a.j, a.pieces) // groups grow, areas come
  crowd.look(eye, HIGH)
  const all = crowd.root.children
  assert.ok(all.length > first && all.some(o => o instanceof THREE.InstancedMesh) && all.some(o => !(o instanceof THREE.InstancedMesh)))
  for (const o of all) { assert.ok(o.layers.test(eye.layers)); assert.ok(!o.layers.test(mirror.layers)) }
  crowd.dispose()
})

test('many pieces on one spot: none is lost, and the limit holds', () => {
  for (const most of [0, 1, 7, 100]) {
    const crowd = crowdOf([...spread(200, 50), ...Array.from({ length: 50 }, (): Piece => ({ shape: shapes[0]!, x: 2, y: 0, z: 2, turn: 0 }))], { level: { ...FINE, most } })
    crowd.look(camera(0, 1, 0), HIGH)
    const s = seen(crowd)
    // 50 on one spot are one place in the mesh of the area
    assert.ok(sum(s.form) <= most); assert.ok(sum(s.form) + sum(s.simple) + s.small >= 201); assert.equal(s.both, 0)
    crowd.dispose()
  }
})

test('only what changed is made again, and a piece that its owner changes in place is seen whole', () => {
  const pieces = [...spread(1000, 1500), { shape: { ...shapes[1]! }, x: 5, y: 0, z: 5, turn: 0, scale: 3 }], mine = pieces.at(-1)!, crowd = crowdOf(pieces), here = () => pieces.filter(p => Math.floor(p.x / AREA) === 0 && Math.floor(p.z / AREA) === 0)
  const areas = () => crowd.root.children.filter(o => !(o instanceof THREE.InstancedMesh)).map(o => (o as THREE.Mesh).geometry), eye = camera(0, 2, 0)
  crowd.look(eye, HIGH)
  const was = areas(); assert.ok(was.length > 30)
  crowd.set(0, 0, here().map(p => ({ ...p, shape: { ...p.shape } }))); assert.deepEqual(areas().filter(g => !was.includes(g)), [], 'the same pieces make nothing new')
  mine.x = 9; mine.shape.colour ^= 0xff
  crowd.look(camera(3, 2, 0), HIGH)
  assert.ok(seen(crowd).form.has('100,0,100') && !seen(crowd).form.has('180,0,100'), 'before set() it is as it was, in both')
  crowd.set(0, 0, here()); crowd.look(eye, HIGH)
  assert.equal(areas().filter(g => !was.includes(g)).length, 1); assert.ok(seen(crowd).form.has('180,0,100') && !seen(crowd).form.has('100,0,100'))
  crowd.dispose()
})

test('a broken piece does no harm, and nothing stays after the end', () => {
  const scene = new THREE.Scene(), crowd = new Crowd(scene), shape = { ...shapes[0]!, size: 0.5 }, eye = camera(0, 2, 0)
  crowd.set(0, 0, [{ shape, x: NaN, y: 0, z: 0, turn: 0 }, { shape, x: 1, y: 0, z: 0, turn: 0, scale: 0 }, { shape, x: 1, y: 0, z: 1, turn: 0 }]); crowd.look(eye, HIGH)
  assert.equal(sum(seen(crowd).form), 1)
  crowd.look(camera(NaN, 0, 0), HIGH); assert.equal(sum(seen(crowd).form), 1)
  crowd.set(0, 0, []); crowd.look(eye, HIGH); assert.equal(crowd.calls, 0)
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
  assert.ok(rows[0]!.most <= 2) // the one that the bench adds after a second
  assert.ok(rows[1]!.near > 5 && rows[1]!.most > 10 && rows[1]!.most <= PASS.calls && rows[1]!.triangles > 5000, JSON.stringify(rows[1]))
})
