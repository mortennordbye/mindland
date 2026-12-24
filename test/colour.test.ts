/** Colour on things: what the laws make of a powder, water and something to paint, and how the window shows a wall of it. And the mound of grains. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { form, forgetStuff, stuff, type Action } from '../src/shared/craft.ts'
import { CANON_LAWS } from '../src/shared/canon.ts'
import { kindLook, learn, lookOf } from '../src/shared/kinds.ts'
import { apply, find, kindFrom, worthOf, type Around } from '../src/shared/laws.ts'
import type { Built } from '../src/shared/made.ts'
import { wordsOf } from '../src/shared/matter.ts'
import { housePart } from '../src/web/home.ts'
import { dyeOf, kindPiece, likeOf } from '../src/web/newkind.ts'
import { Parts } from '../src/web/parts.ts'
import './home.ts'
import { table } from './laws/table.ts'

THREE.ImageBitmapLoader.prototype.loadAsync = () => new Promise(() => {})
function doing() {
  const t = table()
  return { ...t, does(act: Action, of: string[], around: Partial<Around> = {}) {
    const q = { act, of: of.map(is => ({ is, n: 5, kg: t.kindOf(is)!.kg, props: {} })), around: { heat: 0 as const, water: false, air: 'open' as const, light: true, ...around } }, f = find(CANON_LAWS, q, t.kindOf)
    if (!f) return
    const r = apply(f.law, q, f.rounds, t.kindOf); for (const g of r.gives) if (!t.kindOf(g.is)) t.add(kindFrom(g, r.uses, t.kindOf, f.law.id)!)
    return { gives: r.gives.map(g => g.is), uses: Object.keys(r.uses), sees: r.sees }
  } }
}

test('a powder and a little water is a soft mass, it colours bark, wood and cloth, and the thing is as heavy and burns as long as before', () => {
  const { does, kindOf } = doing(), water = { water: true }
  assert.deepEqual(does('press', ['red ochre'], water)!.gives, ['red ochre paste']); assert.deepEqual(does('rub', ['chalk', 'stone'])!.gives, ['ground chalk']); assert.deepEqual(does('rub', ['ground chalk'], water)!.gives, ['chalk paste'])
  for (const [on, name] of [['bark', 'red bark'], ['board', 'red board'], ['pole', 'red pole'], ['stone', 'red stone'], ['cloth', 'red cloth']] as const) {
    assert.deepEqual(does('spread', [on, 'red ochre paste'])?.gives, [name], on); const a = kindOf(on)!, b = kindOf(name)!
    assert.deepEqual(worthOf({ ...b, id: undefined as never }), worthOf({ ...a, id: undefined as never })); assert.equal(b.hue, 'red'); assert.equal(b.hard, a.hard); assert.equal(b.bend, a.bend); assert.equal(b.cloth, a.cloth)
    assert.equal(does('spread', [name, 'chalk paste']), undefined, 'what comes of a second colour is not said')
  }
  // Dry: a powder on a stone, a soft rock on wood.
  assert.deepEqual(does('rub', ['stone', 'yellow ochre'])!.gives, ['yellow stone']); assert.deepEqual(does('rub', ['board', 'charcoal'])!.gives, ['black board']); assert.deepEqual(does('cut', ['chalk'])!.gives, ['ground chalk'])
  // It dries, and water makes it soft again.
  assert.deepEqual(does('dry', ['red ochre paste'])!.gives, ['dried red ochre paste']); assert.deepEqual(does('press', ['dried red ochre paste'], water)!.gives, ['red ochre paste'])
})
test('where nothing comes of it, nothing is used up', () => {
  const { does } = doing()
  for (const [act, is] of [['hang', 'red ochre'], ['hit', 'red ochre'], ['press', 'red ochre'], ['spread', 'red ochre'], ['cut', 'red ochre'], ['lean', 'red ochre'], ['dry', 'yellow ochre'], ['tie', 'chalk'], ['hang', 'chalk'], ['lean', 'stick'], ['press', 'stick'], ['hit', 'leaves'], ['hang', 'leaves'], ['dry', 'stone'], ['cut', 'resin'], ['dig', 'resin'], ['dig', 'grass'], ['cut', 'stick'], ['rub', 'mushrooms'], ['press', 'vine'], ['spread', 'bark']] as const) {
    const r = does(act, [is]); assert(r, `${act} ${is}`); assert.deepEqual(r.gives, [], `${act} ${is}`); assert.deepEqual(r.uses, [], `${act} ${is}`)
  }
  assert.deepEqual(does('float', ['red ochre'], { water: true })!.uses, ['red ochre'], 'a stream takes it')
})

const id = '~col1', wallOf = (of: string): Built => ({ id: 'w', what: 'wall', name: 'wall', side: 'back', x: 0, z: 0, turn: 0, craft: 1, at: 0, mix: { body: { of, n: 14, need: 14, has: 14, fit: 1 } }, work: 1, left: 0, wear: 0, site: 's' }) as never
/** The middle colour of all parts of a wall. */
function colourOf(of: string): [number, number, number] {
  const o = new Parts(1), b = wallOf(of); o.begin(b, new THREE.Matrix4()); housePart(o, b, { id: 's', kind: 'house', x: 0, z: 0, turn: 0, parts: [b] } as never)
  const sum = [0, 0, 0], a = o.merged('wood')!.attributes.color!
  for (let i = 0; i < a.count; i++) { sum[0]! += a.getX(i); sum[1]! += a.getY(i); sum[2]! += a.getZ(i) }
  return sum.map(v => v / a.count) as [number, number, number]
}
test('a wall of red bark is drawn as bark and is red, and a wall of plain bark is as it always was', t => {
  const { does, kindOf } = doing(); does('press', ['red ochre'], { water: true }); does('spread', ['bark', 'red ochre paste'])
  learn({ [id]: kindLook({ ...kindOf('red bark')!, ...wordsOf(kindOf('red bark')!), id }) }); t.after(() => forgetStuff(id))
  assert.equal(likeOf(id), 'bark'); assert.equal(likeOf('bark'), 'bark'); assert.equal(dyeOf('bark'), null)
  assert(form('wall').roles.body!.is(stuff(id)) > 0, 'he can build with it')
  const red = colourOf(id), plain = colourOf('bark'); assert(red[0] / red[1] > 1.5 * (plain[0] / plain[1]), `${red} ${plain}`)
})
test('grains are a low cone with a thin foot, and single crumbs lie round it', t => {
  const { kindOf } = doing(); learn({ [id]: kindLook({ ...kindOf('red ochre')!, ...wordsOf(kindOf('red ochre')!), id }) }); t.after(() => forgetStuff(id)); assert.equal(lookOf(id).base, 'grain')
  const o = new Parts(1); o.begin({ id: 'h', craft: 1 }, new THREE.Matrix4()); kindPiece(o, id, 0, 5)
  const a = o.merged('kind')!.attributes.position!, all = Array.from({ length: a.count }, (_, i) => ({ r: Math.hypot(a.getX(i), a.getZ(i)), y: a.getY(i) }))
  const top = Math.max(...all.map(p => p.y)), size = lookOf(id).size * Math.cbrt(5), R = size * 0.72
  assert(top > 0.2 * R && top < 0.5 * R, `${top} over ${R}`); assert(Math.max(...all.filter(p => p.r > R * 0.95).map(p => p.y)) < 0.25 * top); assert(all.some(p => p.r > R * 1.3)); assert(all.every(p => p.r < R * 2.2))
})
