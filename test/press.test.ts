/** A press on a thing in the window: which thing is found, where the card goes, and what it says. Everything here is made up. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { at, house, LAND, shelter, SOURCES, thing, TREES } from './home.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { level, outOf, standing, type Built } from '../src/shared/made.ts'
import { ground } from '../src/shared/land.ts'
import { plainName } from '../src/shared/own.ts'
import type { State } from '../src/shared/state.ts'
import * as THREE from 'three'
import { Virtual } from '../tools/virtual.ts'
import { found, JOINTS, moves, stillAt, type Found, type Scene } from '../src/web/found.ts'
import type { V3 } from '../src/web/pick.ts'
import { openPress, placeOf } from '../src/web/press.ts'
import { Gait } from '../src/web/gait.ts'
import { readAnimal } from '../src/web/animals.ts'
import { Raccoon } from '../src/web/raccoon.ts'
import { tell } from '../src/web/told.ts'
import { onThePegs, stack } from '../src/web/keeps.ts'
import { pegAt } from '../src/shared/pegs.ts'
import { Parts } from '../src/web/parts.ts'
import { STACK } from '../src/shared/stack.ts'

const NOW = Date.UTC(2027, 0, 1) + 10 * HOUR
function life(t: TestContext) {
  const clock = new Virtual(NOW), w = new World(mkdtempSync(join(tmpdir(), 'ai-press-')), clock.now, clock), s = w.state
  Object.assign(s, { born: NOW - 9 * DAY, items: [], heaps: [], built: [], fires: [], activity: { kind: 'idle' } }); s.x = LAND.at[0] + 40
  s.wild.hog.then = 'den'
  t.after(() => w.stop())
  const scene = (more: Partial<Scene> = {}): Scene => ({ s, now: clock.now(), name: 'Kåre', ...more })
  return { w, s, scene }
}
const look = (from: V3, to: V3) => { const d = to.map((v, i) => v - from[i]!), far = Math.hypot(...d); return { from, way: d.map(v => v / far) as V3 } }
const on = (s: State, p: { x: number; z: number }, up: number): V3 => [p.x, standing(s.built, p.x, p.z) + up, p.z]
const says = (w: Scene, f: Found | undefined) => { const t = f && tell(w, f.of); return t && [t.name, t.sub, ...t.lines] }
const mix = (of: string, n: number, parts: Record<string, number> = { [of]: n }, need = 1) => ({ body: { of, parts, n, has: n, need, fit: 1 } })
const made = (w: World, what: 'own' | 'figure', p: { x: number; z: number }, more: Partial<Built>) => { const b = thing(w, what, { ...p, turn: 0 }, { at: NOW - 2 * DAY, ...more }); return b }

test('a small thing wins over the large one on which it lies, and only ground is nothing', t => {
  const { w, s, scene } = life(t), p = at(-3, -4, 1.2), bed = thing(w, 'bed of leaves', { ...p, turn: 0 }, { name: 'bed of fern' }), from = on(s, { x: p.x - 3, z: p.z }, 3)
  assert.equal(found(scene(), look(from, on(s, p, 0.1)))?.of, `built:${bed.id}`)
  s.items.push({ id: 'marble', name: 'glass marble', x: p.x, z: p.z + 0.2, came: NOW - 3 * DAY, mine: true })
  assert.equal(found(scene(), look(from, on(s, s.items[0]!, 0.08)))?.of, 'items:marble')
  const pile = made(w, 'figure', { x: p.x + 0.5, z: p.z }, { name: 'small tower', mix: mix('flat stone', 3) })
  assert.equal(found(scene(), look(from, on(s, pile, 0.3)))?.of, `built:${pile.id}`)
  assert.equal(found(scene(), { from, way: [0, 1, 0] }), undefined)
})

test('in a house one gets what one sees: through the open front the things and the floor, from outside the wall and the roof', t => {
  const { w, s, scene } = life(t), h = house(w), y = level(h), p = (u: number, v: number, up: number): V3 => { const [x, z] = outOf(h, u, v); return [x, y + up, z] }, part = (what: string, side = '') => `built:${h.parts.find(p => p.what === what && (p.side ?? '') === side)!.id}`
  const table = s.built.find(b => b.what === 'table')!, front = p(0.9, 4.5, 1.2), to: V3 = [table.x, y + 0.45, table.z], press = (from: V3, to: V3) => found(scene(), look(from, to))?.of
  assert.equal(press(front, to), part('wall', 'front'), 'he is not in it, so the front stands')
  assert.equal(press(p(0.9, 2.4, 1.2), to), `built:${table.id}`, 'so near to a wall of sticks one looks through its gaps')
  const [x, z] = outOf(h, -0.3, 0.3); Object.assign(s, { x, z })
  assert.equal(press(front, to), `built:${table.id}`)
  assert.equal(press(front, p(0.9, 0.2, 0)), part('floor'))
  assert.equal(press(front, p(-0.3, 0.3, 0.7)), 'him')
  assert.equal(press(front, p(0.3, -1.7, 1.4)), part('wall', 'back'))
  assert.equal(press(p(-5, 0.3, 1), to), part('wall', 'left')); assert.equal(press(p(5, 0.3, 1), p(0, 0.3, 1)), part('wall', 'right'))
  assert.equal(press(p(-4, 0, 6), p(-0.9, 0, 2.4)), part('roof', 'left')); assert.equal(press(p(4, 0, 6), p(0.9, 0, 2.4)), part('roof', 'right'))
  assert.equal(press(p(0.2, 0, 1), p(0.9, 0, 2.4)), part('roof', 'right'), 'also from below')
  const line = thing(w, 'line', { x: h.x, z: h.z, turn: h.turn }); assert.equal(press(front, p(0.9, 0.2, 0)), part('floor')); assert.equal(press(p(0.9, 2.4, 1.2), p(0.9, 0, 0)), part('floor'), 'the line hangs high over the floor')
  assert.equal(press(front, p(0.9, 0, 1.36)), `built:${line.id}`)
  const hit = found(scene(), look(front, p(0.9, 0, 1.36)))!, later = stillAt(scene(), hit)!
  assert.ok(Math.abs(later.y - hit.y) < 0.1 && later.y > y + 1, 'the ring stays at the line, and does not go to the floor under it')
  s.built = s.built.filter(b => b !== line); assert.equal(stillAt(scene(), hit), undefined)
})

test('a shelter, a tree, a bush with berries, a fire and a dog are found, and the card closes when one is gone', t => {
  const { w, s, scene } = life(t), h = shelter(w), [cx, cz] = outOf(h, 0, -4)
  assert.equal(found(scene(), look([cx, standing(s.built, h.x, h.z) + 1.5, cz], on(s, { x: outOf(h, 0, -0.6)[0], z: outOf(h, 0, -0.6)[1] }, 0.5)))?.of, `built:${h.parts.find(p => p.what === 'cover')!.id}`)
  const tree = TREES.find(o => o.trunk > 0.3 && !TREES.some(q => q !== o && Math.hypot(q.x - o.x, q.z - o.z) < 8))!, near = (o: { x: number; z: number }, r: number, up: number): V3 => { for (let a = 0; a < 6.3; a += 0.4) { const x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r; if (Math.abs(ground(x, z) - ground(o.x, o.z)) < 1) return [x, ground(o.x, o.z) + up, z] } throw new Error('no place') }
  const t1 = found(scene(), look(near(tree, 4, 1.4), [tree.x, ground(tree.x, tree.z) + 1, tree.z])); assert.equal(t1?.of, `tree:${tree.x},${tree.z}`)
  assert.match(says(scene(), t1)!.join(' '), /tree|Pine|Oak/)
  const bush = SOURCES.find(o => o.what === 'berries')!, b = { x: bush.at[0], z: bush.at[1] }
  assert.equal(found(scene(), look(near(b, 2.5, 1.2), [b.x, ground(b.x, b.z) + 0.45, b.z]))?.of, `plant:${bush.id}`)
  const p = at(6, -6), pet = { id: 'dog.1', kind: 'dog', look: 0, size: 1, grey: 0, thin: 0, his: true, path: [[p.x, p.z]], start: 0, pace: 1, then: 'stand' } as const, world = scene({ next: { pets: { all: [pet as never] } } })
  const dog = found(world, look(near(p, 3, 1.5), on(s, p, 0.3)))!; assert.equal(dog.of, 'pet:dog.1')
  assert.deepEqual(says(world, dog), ['Dog', 'A dog, brown with a white chest', 'It knows him well, and it stays with him.', 'It has no name yet.'])
  assert.equal(stillAt(scene(), dog), undefined)
  s.fires = [{ id: 'f1', x: p.x, z: p.z, until: NOW + HOUR }]
  const f = found(scene(), look(near(p, 3, 1.5), on(s, p, 0.15)))!; assert.deepEqual(says(scene(), f), ['Fire', 'It burns'])
  assert.deepEqual(says(scene({ now: NOW + 2 * HOUR }), f), ['Fireplace', 'The fire is out', 'The ash is still warm.'])
  assert.deepEqual(says(scene({ now: NOW + 9 * HOUR }), f), ['Fireplace', 'The fire is out', 'The ash is cold.'])
})

test('the words for what he made: only his own names are called so, and a figure says what it really is', t => {
  const { w, s, scene } = life(t), p = at(-3, -4), of = (b: Built) => { const t = tell(scene(), `built:${b.id}`)!; return [t.name, t.sub, ...t.lines] }
  const parts = { pole: 2, rope: 6, grass: 18 }
  assert.deepEqual(of(made(w, 'own', p, { name: 'poles lashed', how: 'tie', wear: 0.02, mix: mix('pole', 26, parts) })), ['Poles lashed', 'He gave it this name', 'Made of 2 poles, 6 ropes and 18 bunches of long grass, tied together.', 'Made on day 8. In good shape.'])
  assert.equal(of(made(w, 'own', p, { name: plainName('tie', parts), how: 'tie', mix: mix('pole', 26, parts) }))[1], 'He made it')
  assert.deepEqual(of(made(w, 'figure', p, { name: 'prop pole standing up', mix: mix('flat stone', 3) })), ['Prop pole standing up', 'He gave it this name', 'It is a pile of 3 flat stones.', 'Made on day 8. As good as new.'])
  assert.equal(of(made(w, 'figure', p, { name: 'heap of stones', mix: mix('stone', 4) }))[1], 'He made it')
  assert.deepEqual(of(made(w, 'figure', p, { name: 'ring of stones', mix: mix('stone', 8, { stone: 8 }, 0) })).slice(1, 3), ['He made it', 'It is a ring of 8 stones.'])
  const bed = thing(w, 'bed of leaves', { ...p, turn: 0 }, { name: 'bed of long grass', wear: 0.48, at: NOW - 2 * DAY, mix: mix('grass', 6) })
  assert.deepEqual(of(bed), ['Bed of long grass', 'He sleeps here', 'Made of 6 bunches of long grass.', 'Made on day 8. Half worn.'])
  const rack = thing(w, 'drying rack', { ...p, turn: 0 }, { at: NOW - DAY })
  s.heaps = [{ id: 'h1', x: p.x, z: p.z, in: rack.id, has: { fish: { n: 2, old: 0.9, wet: 0, air: 0 } } }]
  assert(of(rack).some(l => /^On it: 2 fish \(.*going bad\)\.$/.test(l)), of(rack).join('|'))
  s.wild.mail = []
})

test('a part of his house says which part, how worn, and that a half of the roof leaks', t => {
  const { w, scene } = life(t), h = house(w), roof = h.parts.find(p => p.what === 'roof' && p.side === 'right')!, floor = h.parts.find(p => p.what === 'floor')!, of = (b: Built) => tell(scene(), `built:${b.id}`)!
  assert.deepEqual([of(floor).name, of(floor).sub, of(floor).lines[0]], ['Floor', 'A part of his house', 'Whole. As good as new.'])
  roof.wear = 0.63; assert.equal(of(roof).name, 'Right half of the roof'); assert.match(of(roof).lines[0]!, /^Worn\. The weather has torn large holes in it, and the rain comes in here\.$/)
  floor.left = floor.work / 2; assert.match(of(floor).lines[0]!, /half done/i)
})

test('heaps, baskets and finds, without what he keeps to himself', t => {
  const { s, scene } = life(t), g = (n: number, old = 0) => ({ n, old, wet: 0 })
  s.heaps = [{ id: 'h1', x: 0, z: 0, into: 'basket', for: 'SECRET', has: { basket: g(1), nuts: g(1) } }, { id: 'h2', x: 0, z: 0, for: 'SECRET', has: { pole: g(2) } }, { id: 'h3', x: 0, z: 0, into: 'basket', has: { basket: g(1) } }, { id: 'h4', x: 0, z: 0, has: { stone: g(2), fish: g(1, 0.9) } }] as State['heaps']
  s.items = [{ id: 'watch', name: '<b>pocket</b> watch', x: 0, z: 0, came: NOW - 3 * DAY, mine: true }, { id: 'coin', name: 'coin', x: 0, z: 0, came: NOW }]
  const of = (id: string) => { const t = tell(scene(), id)!; return [t.name, t.sub, ...t.lines] }
  assert.match(of('heaps:h1').join('|'), /^Basket\|He keeps things in it\|In it: 1 handful of nuts \(fresh\)\.$/); assert.deepEqual(of('heaps:h2'), ['2 poles', 'They lie on the ground']); assert.deepEqual(of('heaps:h3'), ['Basket', 'Nothing is in it'])
  assert.match(of('heaps:h4').join('|'), /2 stones and 1 fish \(.*going bad.*\)/)
  assert.doesNotMatch(JSON.stringify(s.heaps.map(h => of(`heaps:${h.id}`))), /SECRET/)
  assert.deepEqual(of('items:watch'), ['<b>pocket</b> watch', 'A thing that he found', 'It came here on day 7, and he keeps it.'], 'the card puts it there as text')
  assert.equal(of('items:coin')[1], 'He has not picked it up yet')
  s.holding = 'coin'; assert.equal(tell(scene(), 'items:coin'), undefined); assert.deepEqual(of('him').slice(0, 3), ['Kåre', 'Standing still', 'In his paw: coin.'])
})

test('the card stands beside the thing, over no box, and in the picture of a phone', () => {
  const hit = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  for (const [room, boxes] of [[{ w: 1500, h: 950 }, [{ x: 16, y: 16, w: 330, h: 190 }, { x: 16, y: 800, w: 250, h: 130 }]], [{ w: 390, h: 844 }, [{ x: 16, y: 16, w: 358, h: 60 }, { x: 16, y: 770, w: 358, h: 58 }]]] as const)
    for (let x = 30; x < room.w; x += 60) for (let y = 120; y < room.h - 110; y += 60) {
      const size = { w: 270, h: 150 }, thing = { x: x - 17, y: y - 17, w: 34, h: 34 }, me = { ...placeOf(size, thing, boxes, room), ...size }
      assert(!hit(me, thing) && !boxes.some(b => hit(me, b)), `${x}, ${y}`); assert(me.x >= 12 && me.y >= 12 && me.x + me.w <= room.w - 12 && me.y + me.h <= room.h - 12)
    }
})

const file = (name: string) => { const f = readFileSync(new URL(`../assets/${name}`, import.meta.url)); return f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer }
const SIDES = [0, 1, 2, 3, 4, 5, 6, 7].map(i => (i * Math.PI) / 4)
test('he is found where his body is: standing, sitting, lying and asleep, from all sides, also with poles beside him', t => {
  const { s, w, scene } = life(t), p = at(-3, -4, 1.2), eye = new THREE.Vector3(p.x + 5, ground(p.x, p.z) + 2, p.z + 5), until = NOW + 9 * HOUR
  Object.assign(s, p, { heading: 0 })
  const high: Record<string, number> = {}
  for (const [how, activity] of Object.entries({ stands: { kind: 'walk', path: Array.from({ length: 20 }, (_, i) => [p.x, p.z + (i % 2)]), start: NOW, to: 'x' }, sits: { kind: 'rest', start: NOW - 10_000, until }, lies: { kind: 'rest', start: NOW - 10_000, until, awake: true }, sleeps: { kind: 'sleep', start: NOW - HOUR, until, bed: false } })) {
    s.activity = activity as State['activity']; s.built = []
    const rac = new Raccoon(file('raccoon.bin'), 1); for (let i = 0; i < 300; i++) rac.update(s, NOW + i * 16, i ? 0.016 : 0, eye)
    let asked = 0; const body = rac.joints(JOINTS), here = scene({ him: () => { asked++; return body } }); high[how] = body.head[1] - ground(p.x, p.z)
    const press = (from: V3, to: V3) => found(here, look(from, to))?.of
    for (const part of ['hips', 'chest', 'head', 'teeth', 'ear.L', 'ear.R'] as const) for (const a of SIDES) {
      const to = body[part], from: V3 = [to[0] + Math.sin(a) * 2.2, to[1] + 1.1, to[2] + Math.cos(a) * 2.2]
      s.built = []; assert.equal(press(from, to), 'him', `${how}, ${part}, side ${a}`)
      const poles = made(w, 'own', { x: to[0] - Math.sin(a) * 0.6, z: to[2] - Math.cos(a) * 0.6 }, { name: 'poles', how: 'tie', mix: mix('pole', 3) })
      assert.equal(press(from, to), 'him', `${how}, ${part}, side ${a}, with ${poles.name} behind`)
    }
    asked = 0; const ball = found(here, look([p.x + 9, body.hips[1] + 9, p.z], [p.x + 9, 0, p.z + 0.1])); assert(asked <= 1 && ball?.of !== 'him')
    asked = 0; stillAt(here, { of: 'fires:f1', x: 0, y: 0, z: 0, r: 1 }); assert.equal(asked, 0, 'only his own card asks for it')
  }
  assert(high.lies! < 0.6 && high.sleeps! < 0.5 && high.stands! > 0.7, JSON.stringify(high))
})

test('a cat and a dog are found at the head and at the back, also when they lie and sleep', t => {
  const { s, scene } = life(t), p = at(6, -6), miss: string[] = []
  for (const kind of ['cat', 'dog'] as const) for (const does of ['stand', 'sit', 'lie', 'sleep'] as const) {
    const { head } = readAnimal(file(`animals/${kind}.bin`)), g = new Gait(head, 5), out = new Float32Array(12 * 60), y = standing(s.built, p.x, p.z), turn = 0.7
    for (let n = 0; n < 90; n++) g.update({ does, x: p.x, y, z: p.z, heading: turn, walked: 0, size: 1 }, n ? 0.05 : 0, n * 0.05, out)
    const bone = (name: string): V3 => { const i = head.bones.findIndex(b => b[0] === name), b = head.bones[i]!; return [0, 1, 2].map(r => out[i * 12 + r * 4]! * b[2] + out[i * 12 + r * 4 + 1]! * b[3] + out[i * 12 + r * 4 + 2]! * b[4] + out[i * 12 + r * 4 + 3]!) as V3 }
    const pet = { id: `${kind}.1`, kind, look: 0, size: 1, grey: 0, thin: 0, his: true, path: [[p.x, p.z]], start: NOW - 1000, pace: 1, then: does, turn }, here = scene({ next: { pets: { all: [pet as never] } } })
    for (const name of ['pelvis', 'head']) for (const a of SIDES) { const to = bone(name), f = found(here, look([to[0] + Math.sin(a) * 2, to[1] + 1, to[2] + Math.cos(a) * 2], to)); if (f?.of !== `pet:${kind}.1`) miss.push(`${kind} ${does} ${name} ${a.toFixed(1)}: ${f?.of}`) }
  }
  assert.deepEqual(miss, [])
})

test('the card says only what is sure: no day for a fish trap, and no word on a thing of the first land', t => {
  const { w, s, scene } = life(t), p = at(-3, -4, 1.2), words = (b: Built) => tell(scene(), `built:${b.id}`)!.lines.join(' ')
  const trap = thing(w, 'fish trap', { ...p, turn: 0 }, { at: NOW - HOUR }); assert.doesNotMatch(words(trap), /day/); assert.match(words(trap), /As good as new/)
  const own = (at: number) => words(made(w, 'own', p, { how: 'tie', name: 'kite', mix: mix('pole', 2), at })), midnight = s.born - ((s.born - Date.UTC(2027, 0, 1)) % DAY) + 3 * DAY
  const days = Array.from({ length: 48 }, (_, i) => own(midnight + (i * HOUR) / 2)), begun = days.filter(t => /Begun on day/.test(t)).length
  assert(begun >= 3 && begun <= 9 && days.every(t => /(Begun|Made) on day \d+\./.test(t)), `${begun}`)
  s.items = [{ id: 'cone', name: 'pine cone', x: 0, z: 0 }]; assert.equal(tell(scene(), 'items:cone')!.sub, 'A small thing')
})

test('a name that the world gave stays one when he adds other things', t => {
  const { w, scene } = life(t), p = at(-3, -4, 1.2), sub = (b: Built) => tell(scene(), `built:${b.id}`)!.sub
  for (const how of ['weave', 'press', 'stack', 'lean', 'dig', 'tie'] as const) assert.notEqual(sub(made(w, 'own', p, { how, name: plainName(how, { stick: 4 }), mix: mix('pole', 9, { pole: 5, stick: 4 }) })), 'He gave it this name', how)
  for (const name of ['bundle of sticks', 'axle', 'pole with two round slices']) assert.notEqual(sub(made(w, 'own', p, { how: 'tie', name, mix: mix('pole', 2) })), 'He gave it this name', name)
  assert.equal(sub(made(w, 'own', p, { how: 'tie', name: 'wind catcher', mix: mix('pole', 2) })), 'He gave it this name')
})

test('a press works again after a menu or another window kept the end of the one before', () => {
  const page = new EventTarget(), canvas = new EventTarget(), g = globalThis as Record<string, unknown>, had = { add: g.addEventListener, doc: g.document }
  g.addEventListener = page.addEventListener.bind(page); g.document = { pointerLockElement: null }
  try {
    let looks = 0; openPress({ canvas: canvas as HTMLCanvasElement, ray: () => ({ from: [0, 0, 0], way: [0, 0, 1] }), screen: () => null, off: () => false, shown: () => { looks++; return undefined } })
    const say = (to: EventTarget, type: string, pointerId = 1, button = 0) => to.dispatchEvent(Object.assign(new Event(type), { pointerId, button, clientX: 5, clientY: 5 })), press = (id = 1) => { say(canvas, 'pointerdown', id); say(page, 'pointerup', id) }
    press(); assert.equal(looks, 1)
    say(canvas, 'pointerdown', 1, 2); press(); assert.equal(looks, 2, 'the menu of the right button')
    say(canvas, 'pointerdown', 7); say(page, 'blur'); press(); assert.equal(looks, 3, 'another window')
    say(canvas, 'pointerdown', 2); press(3); assert.equal(looks, 3, 'two fingers are no press')
  } finally { g.addEventListener = had.add; g.document = had.doc }
})

test('a wood stack says what wood lies in it, how dry that is and how its cover is, and the ring fits it', t => {
  const { w, s, scene } = life(t), p = at(-3, -4, 1.2), parts = { stick: 4, grass: 5, pole: 2 }, b = made(w, 'own', p, { name: 'wood stack', store: 'wood', how: 'tie', mix: mix('grass', 11, parts) }), tells = () => says(scene(), { of: `built:${b.id}`, x: 0, y: 0, z: 0, r: 0 })
  assert.deepEqual(tells(), ['Wood stack', 'He keeps his wood in it', 'No wood lies in it now.', 'Long grass lies over it, tied with more of it.', 'Made of 2 poles, 4 sticks and 5 bunches of long grass.', 'Made on day 8.'])
  s.heaps.push({ id: 'h1', x: b.x, z: b.z, in: b.id, has: { stick: { n: 12, old: 0, wet: 0 }, log: { n: 2, old: 0, wet: 0.8 } } })
  const change = (more: Partial<Built>) => { s.built = s.built.map(o => (o.id === b.id ? { ...o, ...more } : o)) }; change({ wear: 0.4 })
  assert.deepEqual(tells()!.slice(2, 4), ['In it: 12 sticks (dry) and 2 logs (wet).', 'Long grass lies over it, tied with more of it. There are holes in it.'])
  s.heaps[0]!.has.stick!.n = 90; assert.match(tells()![2]!, / It is full\.$/)
  change({ mix: mix('stick', 4) }); assert.deepEqual(tells()!.slice(3), ['Nothing lies over the wood.', 'Made of 4 sticks.', 'Made on day 8. A little worn.']); change({ mix: mix('grass', 11, parts), wear: 0 })
  // Each press on what one sees of it finds it: the wood, the ends and the cover. What is beside it or over it is not the stack.
  const o = new Parts(1, 2); o.begin({ ...b, turn: 0 }, new THREE.Matrix4()); stack(o, b); const box = new THREE.Box3(); for (const g of o.all().values()) { g.computeBoundingBox(); box.union(g.boundingBox!) }
  const ring = stillAt(scene(), { of: `built:${b.id}`, x: 0, y: 0, z: 0, r: 0 })!, from = on(s, { x: p.x - 3, z: p.z + 2 }, 1.6), press = (u: number, up: number, v: number) => found(scene(), look(from, [b.x + u, standing(s.built, b.x, b.z) + up, b.z + v]))?.of
  assert(ring.r * 2 > STACK.w && ring.r * 2 < (box.max.x - box.min.x) * 1.15, `${ring.r} ${box.max.x - box.min.x}`); assert(Math.abs(ring.y - standing(s.built, b.x, b.z) - box.max.y / 2) < 0.12, `${box.max.y}`)
  for (const [u, up, v] of [[0, 0.3, 0.2], [-0.55, 0.3, 0.3], [0.55, 0.3, 0.3], [0, 0.72, 0], [-0.5, 0.7, -0.3]] as const) assert.equal(press(u, up, v), `built:${b.id}`, `${u} ${up} ${v}`)
  for (const [u, up, v] of [[0, 1.3, 0], [-1.3, 0.1, 0]] as const) assert.notEqual(press(u, up, v), `built:${b.id}`, `${u} ${up} ${v}`)
})

test('pegs say what hangs on them, and each thing there is found and told by itself', t => {
  const { s, scene, w } = life(t), p = at(-3, -4, 1.2), b = made(w, 'own', p, { name: 'pegs', how: 'press', pegs: { home: 's1', side: 'back' }, mix: mix('stick', 5) }), tells = (of: string) => says(scene(), { of, x: 0, y: 0, z: 0, r: 0 })
  assert.deepEqual(tells(`built:${b.id}`), ['Pegs', 'Short sticks in the back wall of his house', 'Nothing hangs on them now.', 'Made of 5 sticks.', 'Made on day 8. As good as new.'])
  const g = (wet = 0) => ({ n: 1, old: 0, wet }), has = { 'stone axe': g(), spear: g(), rope: g(), basket: g(), 'digging stick': g() }; s.heaps.push({ id: 'h1', x: b.x, z: b.z, in: b.id, has })
  assert.equal(tells(`built:${b.id}`)![2], 'On them: 1 stone axe, 1 spear, 1 rope, 1 basket and 1 digging stick.'); assert.deepEqual(tells('hung:h1:stone axe:0'), ['Stone axe', 'It hangs on a peg in the back wall of his house'])
  const low = standing(s.built, b.x, b.z), from = on(s, { x: p.x + 0.2 * Math.cos(b.turn) + 1.6 * Math.sin(b.turn), z: p.z + 1.6 * Math.cos(b.turn) }, 1.4), press = (u: number, up: number, v: number) => { const [x, z] = outOf(b, u, v); return found(scene(), look(from, [x, low + up, z])) }
  for (const what of Object.keys(has)) { // where it is drawn, from its top to its lower end
    const o = new Parts(1, 0); o.begin({ ...b, craft: 1 }, new THREE.Matrix4()); onThePegs(o, has, b)
    const k = Object.keys(has).indexOf(what), { u, y } = pegAt(5, k), box = new THREE.Box3(), v = new THREE.Vector3()
    for (const q of o.all().values()) { const a = q.attributes.position!; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (Math.abs(v.x - u) < 0.1) box.expandByPoint(v) } }
    for (const part of [0.25, 0.5, 0.75]) { const f = press(u, y - (y - box.min.y) * part, -0.04); assert.equal(f?.of, `hung:h1:${what}:0`, `${what} ${part}`); assert(stillAt(scene(), f)); assert(!moves(f.of)) }
  }
  assert.equal(press(0.15, 1.16, -0.1)?.of, `built:${b.id}`)
  s.built = s.built.map(o => (o.id === b.id ? { ...o, wear: 0.45 } : o)); assert.match(tells(`built:${b.id}`)!.join(' '), /2 of them are broken\./)
  s.heaps = []; assert.equal(tells('hung:h1:stone axe:0'), undefined); assert.equal(stillAt(scene(), { of: 'hung:h1:stone axe:0', x: 0, y: 0, z: 0, r: 0 }), undefined)
})

test('stones that he laid into the ground are found and told, and what stands on them wins', t => {
  const { w, s, scene } = life(t), p = at(-3, -4, 1.2), x = Math.round(p.x * 2) / 2, z = Math.round(p.z * 2) / 2, laid = (a: number, b: number) => (Math.abs(a - x) < 0.01 && Math.abs(b - z) < 1.01 ? 'flat stone' : undefined), now = scene({ laid }), from = on(s, { x: x - 2, z }, 1.6)
  const press = (b: number, up = 0) => found(now, look(from, on(s, { x, z: z + b }, up)))
  assert.deepEqual(says(now, press(0)), ['Flat stones', 'He laid them into the ground']); assert.match(press(0.5)!.of, /^laid:/); assert.equal(press(2.5), undefined); assert(stillAt(now, press(0)!)); assert.equal(stillAt(scene(), press(0)!), undefined)
  const pile = made(w, 'figure', { x, z }, { name: 'small tower', mix: mix('flat stone', 3) }); assert.equal(press(0, 0.1)?.of, `built:${pile.id}`)
})
