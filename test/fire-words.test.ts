/** His fire comes first: what he says about it in his own words gets wood into the fire, and wood gets black only when he clearly wants that. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { wishesFire } from '../src/server/trying.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR } from '../src/shared/clock.ts'
import { STUFF, type Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import type { Kind } from '../src/shared/matter.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import { fire, heap, settle, spot } from './home.ts'

type Said = [action: string, things: string[], on?: string, idea?: string]
/** The fire gets it, and it burns longer. */
const FEED: Said[] = [
  ['feed', ['3 sticks'], 'fire'], ['feed', ['3 sticks'], undefined, 'keep the fire alive'], ['burn', ['3 sticks'], 'fire'], ['burn', ['3 sticks'], 'fire', 'bury the coals under ash so the fire lives until morning'],
  ['burn', ['3 sticks'], 'fire', 'keep the fire going, and cover myself from the wind on the cold ground'], ['burn', ['2 logs'], 'fire', 'under the clay pot'], ['burn', ['3 sticks'], 'fire', 'a bigger fire under the clay pot'],
  ['stoke', ['3 sticks'], 'fire', 'keep the fire going'], ['bank', ['2 logs'], 'fire', 'a slow fire that lasts through the night'], ['bank', ['2 logs'], 'fire', 'cover the coals with ash so they stay red'],
  ['keep', ['2 logs'], 'fire', 'the fire alive all night'], ['tend', ['3 sticks'], 'fire', 'keep the fire burning'], ['put', ['3 sticks'], 'fire', 'keep the fire burning'], ['add', ['3 sticks'], 'fire', 'feed the fire'],
  ['put', ['2 logs'], 'fire', 'so the fire lasts until morning'], ['place', ['2 logs'], 'fire', 'keep the fire alive through the night'], ['lay', ['2 logs'], 'fire', 'keep the fire going till morning'],
  ['light', ['3 sticks'], 'fire', 'light in the dark'], ['burn', ['3 sticks'], 'embers', 'wake the fire again from the embers'], ['burn', ['3 sticks'], 'fire', 'warm my paws, my back is under the cold clay wall'],
  ['burn', ['2 logs'], 'fire', 'a fire that holds under the ash until dawn'], ['burn', ['3 sticks'], 'fire', 'close to the ground, to warm me'], ['burn', ['3 sticks'], 'fire', 'cover the embers with ash after, to keep them hot'],
  ['burn', ['3 sticks'], 'fire', 'warmth while I sleep under the earth roof'], ['burn', ['3 sticks'], 'fire', 'dry the clay on the ground beside it'], ['burn', ['2 logs'], 'fire', 'harden the pot that is covered with ash'],
  ['burn', ['3 sticks'], 'charcoal'], ['burn', ['3 sticks'], 'fire', 'more wood on the charcoal'], ['burn', ['3 sticks'], 'fire', 'feed the coals'], ['kindle', ['3 sticks'], 'fire', 'make the fire higher'], ['burn', ['2 logs'], 'fire', 'cook food in the closed pot, keep the fire hot'],
]
/** The wood gets black, and the fire gets none of it. */
const BLACK: Said[] = [
  ['burn', ['10 sticks'], 'fire', 'covered with earth'], ['burn', ['10 sticks'], 'fire', 'make charcoal'], ['burn', ['10 sticks'], 'fire', 'charcoal'], ['burn', ['10 sticks'], 'fire', 'cover the wood with earth so it turns to charcoal'],
  ['burn', ['10 sticks'], 'fire', 'without air'], ['burn', ['10 sticks'], 'fire', 'cover the sticks with wet earth'], ['burn', ['10 sticks'], 'fire', 'bury them in ash'], ['cover', ['10 sticks'], 'fire', 'make charcoal under the earth'],
  ['burn', ['10 sticks'], 'fire', 'I want black coal to draw with'], ['burn', ['10 sticks'], 'fire', 'under wet earth, no air'], ['burn', ['10 sticks', 'earth'], 'fire', 'make charcoal'], ['make', ['10 sticks'], 'fire', 'charcoal'],
]
/** Earth or ash laid on the coals to hold them: the fire is not put out. */
const BANK: Said[] = [['bank', ['ash'], 'fire', 'keep the fire alive until morning'], ['cover', ['ash'], 'fire', 'keep the coals red through the night'], ['cover', ['earth'], 'fire', 'bank the fire so it lives until morning']]
/** And these put it out, as before. */
const OUT: Said[] = [['smother', ['earth'], 'fire'], ['put', ['earth'], 'fire', 'put the fire out']]

const AROUND: Said[] = [['stack', ['5 sticks'], 'fire', 'a windbreak so the fire stays alive'], ['lean', ['5 sticks'], undefined, 'a wall that keeps the fire burning in the wind'], ['stack', ['5 sticks'], undefined, 'a screen that keeps the fire going']]

const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })(), AT = spot(12, 1, 2.2)
function world(t: TestContext, grow = 'drive,matter,laws') {
  const dir = mkdtempSync(join(tmpdir(), 'ai-fire-')); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DRY }); setGrow(growsIn(grow))
  const w = new World(dir); t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  Object.assign(w.state, { seen: allSeen(), born: DRY, woke: DRY, x: AT[0], z: AT[1] })
  return w
}
/** A new kind in this world, made as the laws make one. */
const kindOf = (w: World, is: string, props: Partial<Kind> & { kg: number }) => w.grown.matters!.matter.add({ is, shape: 'lump', depth: 1, of: [], ...props }, w.now())!.id
const has = (w: World) => { const out: Have = {}; for (const g of [w.state.carry, ...w.state.heaps.map(h => h.has)]) for (const [k, b] of Object.entries(g)) out[k] = (out[k] ?? 0) + b.n; return out }
/** What comes of it: the hours that his fire has more, and what lies beside him after it. */
function say(t: TestContext, w: World, [action, things, on, idea]: Said, extra: Have = {}) {
  const s = w.state, now = w.now()
  Object.assign(s, { activity: { kind: 'idle' }, heaps: [], fires: [], carry: {}, holding: null, x: AT[0], z: AT[1], body: { ...s.body, at: now, food: 90, water: 90, warm: 90, health: 95, wet: 0 } })
  heap(w, { stick: 10, log: 2, ...extra }); fire(w)
  const was = Math.max(...s.fires.map(f => f.until)), had = has(w), says = w.making.tries.attempt({ action, things, ...(on && { on }), ...(idea && { idea }) })
  settle(t, w)
  return { says, more: (Math.max(0, ...w.state.fires.map(f => f.until)) - was) / HOUR, had, has: has(w) }
}

test('30 ways to feed, keep, bank and light his fire: each one gives it wood, and none makes charcoal', t => {
  const w = world(t), bad: string[] = []
  for (const said of FEED) { const o = say(t, w, said); if (!(o.more > 0.3) || (o.has.charcoal ?? 0) > 0) bad.push(`${JSON.stringify(said)} ${o.more.toFixed(2)} ${o.says}`) }
  assert.deepEqual(bad, []); assert(FEED.length >= 30)
})

test('12 ways to ask for charcoal: the wood gets black, and the fire gets no hour of it', t => {
  const w = world(t), bad: string[] = []
  for (const said of BLACK) { const o = say(t, w, said); if (!((o.has.charcoal ?? 0) > 0) || o.more > 0.01) bad.push(`${JSON.stringify(said)} ${o.more.toFixed(2)} ${o.says}`) }
  assert.deepEqual(bad, [])
})

test('what stands round a fire to hold the wind off goes the way it goes without the laws', t => {
  const all = (grow: string) => { const w = world(t, grow), out = AROUND.map(said => { const o = say(t, w, said); return [o.more > 0.01, o.has.stick] }); w.stop(); t.mock.timers.reset(); return out }
  assert.deepEqual(all('drive,matter,laws'), all(''))
})

test('new stuff that burns feeds his fire like the wood does, by what it weighs, and what does not burn feeds nothing', t => {
  const w = world(t), m = w.grown.matters!.matter
  const dry = kindOf(w, 'dried fern', { kg: 0.05, burns: 0.9, tinder: 0.8 }), rich = kindOf(w, 'dried bark', { kg: 0.2, burns: 0.8, fuel: 0.3 }), clay = kindOf(w, 'dried clay', { kg: 0.5, brittle: 0.5 })
  assert(m.size >= 3)
  for (const idea of ['feed the fire', 'keep the fire alive until morning', undefined]) for (const id of [dry, rich]) {
    const o = say(t, w, ['burn', [`8 ${STUFF[id]!.many}`], 'fire', idea], { [id]: 8 })
    assert(o.more > 0.05, `${id} ${idea}: ${o.more} ${o.says}`); assert.match(o.says, /went into the fire|burned up at once/); assert((o.has[id] ?? 0) < 8)
  }
  const o = say(t, w, ['burn', [`2 ${STUFF[clay]!.many}`], 'fire', 'feed the fire'], { [clay]: 2 }); assert(o.more < 0.01, o.says)
})

test('ash on the coals keeps them, and earth on the fire puts it out only when he wants that', t => {
  const w = world(t), bad: string[] = []
  for (const said of BANK) { const o = say(t, w, said, { ash: 3 }); if (o.more < -0.01) bad.push(`${JSON.stringify(said)} ${o.more.toFixed(2)} ${o.says}`) }
  for (const said of OUT) { const o = say(t, w, said, { ash: 3 }); if (!(o.more < -0.5)) bad.push(`${JSON.stringify(said)} ${o.more.toFixed(2)} ${o.says}`) }
  assert.deepEqual(bad, [])
})

test('without the flag of the laws no word of this is asked: the same wood goes the same way', t => {
  const w = world(t, ''), o = say(t, w, ['burn', ['10 sticks'], 'fire', 'covered with earth'])
  assert(o.more > 0.3, o.says); assert.equal(o.has.charcoal, undefined)
})

/** He denies the fire, or only says that it must live. */
const DENIES = ['save them so the fire does not eat them','keep the sticks dry, but not on the fire','dry them where the smoke does not reach','so that it is safe from fire','keep smoke out','keep the smoke out of my eyes','put out the fire','put the fire out','stop the fire','a ring of stones so the fire does not spread','I do not want a fire','do not put them in the fire','not to make a fire, only to keep them','no fire, only a heap','dry wood without smoke','so the flames cannot reach them',"so the fire can't burn them","so the fire doesn't take them",'keep them away from the fire','a heap that no fire touches','so that nothing catches fire','not for the fire','save the wood, the fire must not get it','store them, not to feed the fire','lay them down without making a fire','wood that must never go into the fire','protect them from the flames','a heap, not near the fire','dry in the wind where no smoke comes']
const WISHES = ['make a fire','so the fire does not go out','do not let the fire die','the fire does not die','I do not want the fire to go out','there is no fire here, so I want a fire','I have no fire, make sparks','feed the fire','put them on the fire','the fire is not big enough','so the fire does not get cold','a fire without smoke','stop the fire from going out','keep the fire from going out','a fire that does not burn the night away','no fire yet, make one','a bigger fire so I am not cold','it is not warm, put wood on the fire','the fire does not burn all night, give it more','not a big fire, a small fire','the fire is not out, wake the flames','a fire so the cold does not reach me','light the fire','more smoke','so the smoke dries the fish','the fire does not catch, more dry grass on the fire', 'never let the fire end']
test('a fire that he denies is no wish for fire, and one that must not go out is', () => {
  for (const act of ['stack', 'rub'] as const) { assert.deepEqual(DENIES.filter(t => wishesFire(t, act)), []); assert.deepEqual(WISHES.filter(t => !wishesFire(t, act)), []) }
})
test('sticks and grass that he keeps from the fire do not burn', t => {
  for (const grow of ['', 'drive,matter,laws']) {
    const w = world(t, grow)
    for (const said of [['stack', ['10 sticks'], undefined, 'save them so the fire does not eat them'], ['stack', ['10 sticks'], undefined, 'keep the sticks dry, but not on the fire'], ['spread', ['10 bunches of long grass'], undefined, 'dry them where the smoke does not reach']] as Said[]) {
      const o = say(t, w, said, { grass: 10 }); assert(o.more < 0.01, o.says); assert.doesNotMatch(o.says, /into the fire|burned|the save/)
    }
    const o = say(t, w, ['stack', ['10 sticks'], undefined, 'on the fire, so it does not go out']); assert(o.more > 0.3, o.says)
    w.stop(); t.mock.timers.reset()
  }
})
