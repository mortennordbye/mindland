/** The clay cup keeps water: he fills it, carries it, drinks from it far from the stream, and a fire, the rain, the frost and a basket do with it what they do with water. */
import { spot, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { presentOf } from '../src/server/present.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { after, feel, much, type Filled } from '../src/shared/cup.ts'
import { GROWS, growsIn, mayReachHim, setGrow } from '../src/shared/grow.ts'
import { blocked, waterNear } from '../src/shared/land.ts'

const ALL = 'drive,matter,laws,needs,pace,hangs,learns,lore,sense,wise,turns,interest,better,cup'
type Out = { w: World; dir: string; again(): World }
function life(t: TestContext, grow = ALL): Out {
  setGrow(growsIn(grow)); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2027, 5, 1, 9) })
  const dir = mkdtempSync(join(tmpdir(), 'ai-cup-')), all: World[] = []
  const open = () => { const w = new World(dir); w.mortal = false; w.wild.stop(); all.push(w); return w }
  t.after(() => { for (const w of all) w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  const w = open(), s = w.state; Object.assign(s, { items: [{ id: 'cup', name: 'clay cup', x: s.x, z: s.z, mine: true }], activity: { kind: 'idle' }, holding: 'cup', built: [], fires: [] })
  return { w, dir, again: () => { w.stop(); return open() } }
}
const says = (w: World, action: string, on?: string, idea?: string, things = ['clay cup']) => { w.state.activity = { kind: 'idle' }; return w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) }) }
function toWater(w: World) { const s = w.state; for (let r = 1; r < 90; r++) for (let i = 0; i < 24; i++) { const x = s.x + Math.cos(i / 3.82) * r, z = s.z + Math.sin(i / 3.82) * r; if (waterNear(x, z, 1) && !blocked(x, z)) { [s.x, s.z] = [x, z]; return } } throw new Error('no water') }
function away(w: World) { const s = w.state; [s.x, s.z] = spot(4, 4); w.changed() }
const full = (w: World) => { toWater(w); const out = says(w, 'fill', 'stream'); away(w); return out }
const fire = (w: World, hours = 6) => { const s = w.state; s.fires = [{ id: 'f1', x: s.x + 0.9, z: s.z, until: w.now() + hours * HOUR } as never] }
const goes = (t: TestContext, w: World, hours: number) => { for (let i = 0; i < hours * 12; i++) { t.mock.timers.setTime(w.now() + HOUR / 12); w.state.activity = { kind: 'idle' }; Object.assign(w.state.body, { sick: null, hurt: 0 }); w.changed() } }
const inside = (w: World) => w.grown.next.next?.cup?.cup
const hears = (w: World) => { const c = w.grown.part('cup')!, f = c.tell(w.state, w.now()); for (const o of f) assert(mayReachHim(o.text), o.text); c.told(f.map(o => o.key), w.now()); return f[0]?.text }

test('he fills it at the water in his own words, carries it and puts it down, and the water stays', t => {
  const { w } = life(t); assert(GROWS.includes('cup')); assert.equal(inside(w), undefined)
  assert.match(says(w, 'fill', undefined, 'water for my home'), /^There is no water within reach\./)
  for (const [a, on, idea] of [['fill', 'stream'], ['dip', 'the water'], ['fill', undefined, 'with water from the stream'], ['put', 'stream', 'fill it with water'], ['use', 'water', 'get water to carry home']] as const) {
    toWater(w); assert.match(says(w, a, on, idea), /The clay cup is full of (fresh )?water/, a); assert.equal(inside(w)?.water, 1)
    assert.match(says(w, 'pour', 'ground'), /^The water runs out/); assert.equal(inside(w), undefined)
  }
  full(w); assert.equal(inside(w)?.water, 1); assert.match(presentOf(w).join(' '), /In your paws you have the clay cup with water in it\./)
  w.putDown('ground'); assert.equal(w.state.holding, null); assert(inside(w)!.water > 0.95); assert.match(w.describe(), /clay cup \([^)]*with water in it\)/)
  assert.match(w.lookAt('clay cup'), /It is full of water, up to the chip in its rim\./)
})
test('he drinks from it far from the stream: a small drink, and the cup is empty', t => {
  const { w } = life(t); full(w); const s = w.state; s.body.water = 20; const was = Object.keys(s.seen.places)
  assert.match(w.drink(), /^You drank the water from the clay cup\./); assert.equal(s.activity.kind, 'drink'); assert.equal(inside(w), undefined)
  t.mock.timers.tick(20_000); const b = w.state; assert.equal(b.activity.kind, 'idle'); assert(b.body.water > 45 && b.body.water < 55, `${b.body.water}`); assert.deepEqual(Object.keys(b.seen.places).filter(k => !was.includes(k) && /drank|:d/.test(k)), [])
  assert.match(w.drink(), /^There is no water within reach\./); assert.match(says(w, 'drink'), /is empty/)
  toWater(w); w.drink(); t.mock.timers.tick(20_000); assert(w.state.body.water > 95, 'at the stream he drinks as before')
})
test('by the fire it steams, then less is in it, and then it is dry and hot. He hears each change once, as a fact', t => {
  const { w } = life(t); full(w); fire(w); const by = w.putDown('by the fire'); assert.match(by, /^The clay cup stands close beside the fire\. The water in it is cold\./); assert.equal(hears(w), undefined)
  const all: string[] = []; let steams = 0, dry = 0
  for (let h = 0; h < 4; h += 0.25) { goes(t, w, 0.25); const f = hears(w); if (f) all.push(f); if (inside(w)?.steams) steams ||= h + 0.25; if (!inside(w)) dry ||= h + 0.25 }
  assert(steams >= 0.25 && steams <= 0.75, `${steams}`); assert(dry >= 1.75 && dry <= 3, `${dry}`)
  assert.equal(all[0], 'White steam comes up from the clay cup.'); assert(all.includes('Less water is in the clay cup than before.')); assert.equal(all.at(-1), 'The water in the clay cup is gone. The cup is empty, dry and hot.'); assert.equal(new Set(all).size, all.length - all.filter(o => o.startsWith('Less')).length + 1)
})
test('hot water hurts his lips, and warm water warms him', t => {
  const { w } = life(t); full(w); fire(w, 0.8); w.putDown('fire'); goes(t, w, 0.75); assert.match(says(w, 'drink'), /is hot\. It hurts your lips/)
  goes(t, w, 0.6); w.state.body.warm = 50; assert.match(says(w, 'drink'), /It was warm, and the warmth goes down into your belly\./); assert(w.state.body.warm > 50)
})
test('no fire burns: he keeps the cup in his paws, and is told so', t => {
  const { w } = life(t); full(w); w.state.fires = [{ id: 'f1', x: w.state.x + 0.9, z: w.state.z, until: w.now() - 1 } as never]
  assert.match(w.putDown('by the fire'), /^No fire burns here\. You still hold the clay cup\./); assert.equal(w.state.holding, 'cup')
})
test('in a basket it falls over', t => {
  const { w } = life(t); full(w); const s = w.state; s.heaps = [{ id: 'h1', x: s.x + 0.5, z: s.z, into: 'basket', has: { basket: { n: 1, old: 0, wet: 0 } } } as never]
  assert.match(w.putDown('basket'), /in the basket now\. It falls over, and the water runs out\./); assert.equal(inside(w), undefined); assert.equal(hears(w), undefined)
})
test('on a table it stands, and a hand that takes it away tips it', t => {
  const { w } = life(t); full(w); const s = w.state, b = thing(w, 'table', { x: s.x + 0.8, z: s.z, turn: 0 })
  assert.match(w.putDown(b.name), /^You put down the clay cup\./); assert(inside(w)!.water > 0.95)
  const i = s.items[0]!; delete i.on; i.x += 9; w.changed(); assert.equal(inside(w), undefined)
})
test('rain, sun, frost and fire: what the hours make of it', () => {
  const c: Filled = { water: 0.5, heat: 9 }, mild = { fire: 0, rain: 0, air: 12, frost: false }
  assert(after(c, { ...mild, rain: 0.8 }, 1).water > 0.99); const dry = after(c, mild, 24).water; assert(dry > 0.3 && dry < 0.45, `${dry}`)
  const ice = after(c, { ...mild, air: -5, frost: true }, 3); assert.equal(feel(ice), 'ice'); assert.equal(much(ice.water), 'half'); assert.equal(after(ice, { ...mild, frost: true, rain: 1, air: -5 }, 5).water, ice.water)
  const thaw = after(ice, { ...mild, fire: 0.95, frost: true }, 0.2); assert(thaw.heat > 0); assert.equal(much(after({ water: 0, heat: 9 }, { ...mild, fire: 0.9 }, 9).water), 'none')
  const long = after(c, mild, 10), steps = Array.from({ length: 40 }).reduce<Filled>(o => after(o, mild, 0.25), c); assert(Math.abs(long.water - steps.water) < 0.01)
})
test('ice in the cup: he hears it, cannot drink it, and by the fire it is water again', t => {
  const { w } = life(t); t.mock.timers.setTime(w.now() + 1); full(w); const c = (w.grown.part('cup') as never as { file: { all: Record<string, { heat: number }> } }).file.all.cup!; c.heat = -4
  assert.match(presentOf(w).join(' '), /clay cup with ice in it/); assert.match(says(w, 'drink'), /is ice\. You lick it/); assert.match(says(w, 'pour'), /The ice sits fast in it\./); toWater(w); assert.match(says(w, 'fill', 'stream'), /^The ice sits fast/)
})
test('it lasts over a new start, and an older program sees an empty cup', t => {
  const { w, again } = life(t); full(w); w.putDown('ground'); const b = again(); assert(inside(b)!.water > 0.95)
  setGrow(growsIn('drive,needs,pace,sense')); const c = again(); assert.equal(c.grown.next.next?.cup, undefined); assert(c.state.items.some(i => i.id === 'cup'))
})
test('what is not about water in the cup stays as it was', t => {
  const { w } = life(t)
  for (const [a, on, idea] of [['press', undefined, 'a flat cup'], ['hit', 'stone', 'break it'], ['rub', 'stone', 'make it smooth']] as const) assert.doesNotMatch(says(w, a, on, idea), /water|empty/)
  full(w); w.state.carry = { berries: { n: 3, old: 0, wet: 0 } } as never; assert.doesNotMatch(says(w, 'put', undefined, 'keep them', ['berries', 'clay cup']), /full of water/)
})
test('the clock went back, or a pause: the cup has no time for it', t => {
  const { w } = life(t); full(w); w.putDown('ground'); const c = w.grown.part('cup')!; c.held(DAY); c.pulse!(w.state, w.now()); assert(inside(w)!.water > 0.9); c.wentBack(w.now(), DAY); t.mock.timers.tick(HOUR); c.pulse!(w.state, w.now()); assert(inside(w)!.water > 0.9)
})
test('he is thirsty, and his full cup stands some steps away: he goes to it, and to the water when it is empty or nearer', t => {
  const { w } = life(t), s = w.state, goes = () => { const was = [s.x, s.z] as const, says = w.goNear('drink', 'water'); t.mock.timers.tick(HOUR / 6); s.activity = { kind: 'idle' }; const end = [w.state.x, w.state.z] as const; Object.assign(w.state, { x: was[0], z: was[1] }); return { says, end } }
  full(w); const [x, z] = [s.x, s.z]; assert.match(w.putDown(), /./); const cup = s.items.find(i => i.id === 'cup')!, off = spot(8, 4); Object.assign(s, { x: off[0], z: off[1] }); w.changed()
  assert(Math.hypot(cup.x - off[0], cup.z - off[1]) > 2.5 && Math.hypot(x - off[0], z - off[1]) < 9); const o = goes(); assert.match(o.says ?? '', /You walked to the clay cup\./); assert(Math.hypot(o.end[0] - cup.x, o.end[1] - cup.z) < 1.8)
  Object.assign(w.state, { x: o.end[0], z: o.end[1] }); assert.match(w.drink(), /^You drank the water from the clay cup\./)
  w.state.activity = { kind: 'idle' }; w.state.holding = null; Object.assign(w.state, { x: off[0], z: off[1] }); assert.doesNotMatch(goes().says ?? '', /cup/, 'it is empty')
})
