/** With "knack" a pile keeps the reason for which he laid it down, he fetches what a work needs in one act, and what he did well three times his body does by itself. Without it all is as before. */
import { SEED } from './home.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRY, his } from './his.ts'
import { HIS } from './ways.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import { actWords } from '../src/server/onmind.ts'
import { forWords, isFor, reasonIn } from '../src/server/reasons.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { Acts } from '../src/server/acts.ts'
import { HOUR, MINUTE } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { isLight } from '../src/shared/seasons.ts'
import type { Heap } from '../src/shared/made.ts'

assert(SEED)
const ROWS = 'voice,rows', ON = `${ROWS},knack`
const pile = (id: string, [x, z]: readonly [number, number], has: Record<string, number>, why?: string): Heap => ({ id, x, z, ...(why && { for: why }), has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) })
/** His whole act, as his mind waits for it. */
async function fetch(o: ReturnType<typeof his>, to: string, things: [string, number][], meanwhile?: () => void) {
  let out: [string, boolean, boolean] | undefined
  void new Acts({ world: o.w, memory: {} } as never, { trouble(at: string, e: unknown) { throw new Error(`${at} ${e}`) } } as never).bring({ to, things: things.map(([what, how_many]) => ({ what, how_many })) }).then(r => { out = r })
  if (meanwhile) { await o.clock.run(o.clock.now() + 2 * MINUTE); meanwhile() }
  await o.clock.run(o.clock.now() + 8 * HOUR, () => !!out); assert(out); return out[0]
}
const way = (key: 'fire' | 'rope', of: string[], times: number) => ({ key, by: key === 'fire' ? 'hit' as const : 'weave' as const, of, at: 1, times })
const all = (w: World, k: string) => w.state.heaps.reduce((n, h) => n + (h.has[k]?.n ?? 0), 0)

test('the switch: off, his tools are as before and a reason is no word that his body knows', async t => {
  assert.throws(() => growsIn('knack'), /needs/)
  const a = his(t, DRY, ROWS), was = structuredClone(toolsFor(a.w)); a.holds({ pole: 2 }); const says = (await a.act('put_down', { what: 'poles', for: 'the beams' })).says
  assert(!/beams/.test(says) && a.s.heaps.every(h => !('for' in h)))
  assert.equal(says, (a.holds({ pole: 2 }), a.s.heaps = [], (await a.act('put_down', { what: 'poles' })).says))
  const b = his(t, DRY, ON), is = toolsFor(b.w)
  assert.deepEqual(is.map(o => o.name).filter(n => n !== 'bring'), was.map(o => o.name)); assert.equal(is[is.findIndex(o => o.name === 'bring') + 1]!.name, 'gather')
  const same = is.filter(o => o.name !== 'bring' && JSON.stringify(o) !== JSON.stringify(was.find(p => p.name === o.name))).map(o => o.name)
  assert.deepEqual(same.sort(), ['put_down', 'walk', 'walk_softly_to', 'walk_to'])
})

test('his words for what a pile is for', () => {
  assert.equal(reasonIn('For the beams of my house.'), 'the beams of your house'); assert.equal(reasonIn('to make a rope'), 'to make a rope'); assert.equal(reasonIn(' null '), undefined); assert.equal(reasonIn(3), undefined)
  assert.equal(forWords('the beams'), 'for the beams'); assert.equal(forWords('to make a rope'), 'to make a rope')
  const h = pile('h', [0, 0], { pole: 2 }, 'the beams')
  assert(isFor(h, 'beams on the posts') && isFor(h, 'house') && !isFor(h, 'burn pole fire') && !isFor(h, 'a spear')); assert(isFor(pile('h', [0, 0], { stick: 4 }, 'the night'), 'burn fire'))
})

test('a pile for the beams: he reads it, more poles for nothing do not go into it, and his fire leaves it alone until he names it', async t => {
  const { w, s, act, holds } = his(t, DRY, ON)
  s.heaps = []; holds({ pole: 2 }); const says = (await act('put_down', { what: 'poles', for: 'the beams' })).says
  assert.match(says, /They lie there for the beams\.$/); assert.match(w.making.tries.describe(() => 'left').join(' '), /2 poles.*, for the beams\./)
  holds({ pole: 1 }); await act('put_down', { what: 'pole' }); assert.equal(s.heaps.length, 2, 'two piles'); s.heaps = s.heaps.filter(h => h.for)
  s.fires = [{ id: 'f1', x: s.x + 0.5, z: s.z, until: w.now() + HOUR }] as never
  const no = (await act('try', { action: 'burn', things: ['pole'], on: 'fire' })).says; assert.equal(all(w, 'pole'), 2, no); assert.match(no, /The 2 poles beside you lie there for the beams\./)
  const down = (await act('put_down', { what: 'pole', on: 'fire' })).says; assert.equal(all(w, 'pole'), 2, down); assert(!/You have no/.test(down), down)
  await act('try', { action: 'burn', things: ['1 pole for the beams'], on: 'fire' }); assert.equal(all(w, 'pole'), 1, 'he named that pile')
  await act('pick_up', { thing: 'pole' }); assert.equal(s.carry.pole?.n, 1, 'and he can always take it up himself')
})

test('without the switch the same pole goes into the fire, and an old and a new life open both ways', async t => {
  const a = his(t, DRY, ON); a.holds({ pole: 2 }); a.s.heaps = []; await a.act('put_down', { what: 'poles', for: 'the beams' }); a.w.save()
  setGrow(growsIn(`${HIS},${ROWS}`)); const old = new World(a.dir, a.clock.now, a.clock); t.after(() => old.stop())
  assert.equal(all(old, 'pole'), 2); assert(!/beams/.test(old.making.tries.describe(() => 'left').join(' ')))
  const v = { state: old.state } as never; assert(!JSON.stringify(outside(v).state.heaps).includes('beams'), 'no window reads his reason')
})

test('on his mind: what he fetches and for what', () => {
  assert.equal(actWords('bring', { to: 'my house', things: [{ what: 'poles', how_many: 4 }, { what: 'vines', how_many: 2 }] }), 'Fetch 4 poles and 2 vines for his house')
  assert.equal(actWords('put_down', { what: 'poles', for: 'for the beams' }), 'Lay down poles for the beams')
})

test('bring: he fetches both kinds in more than one walk, lays them down for the work, and hears what he does not know of', async t => {
  const o = his(t, DRY, ON), { s, w } = o; s.heaps = []
  const says = await fetch(o, 'the beams', [['poles', 4], ['vines', 3], ['unicorns', 1]])
  assert.match(says, /^You see no beams yet, so you brought it to where you stood\. You walked back (once|twice)\. 4 poles and 3 vines lie there now, for the beams\. You know of no unicorns that you can take\.$/)
  assert.deepEqual(s.heaps.map(h => [h.for, h.has.pole?.n, h.has.vine?.n]), [['the beams', 4, 3]]); assert.deepEqual(s.carry, {}); assert(w.now() > DRY + 15 * MINUTE, 'it takes the time of his walks')
})

test('bring: never more than three walks, and what is not there yet he hears', async t => {
  const o = his(t, DRY, ON); o.s.heaps = [pile('far', [o.s.x + 12, o.s.z], { log: 9 })]
  const says = await fetch(o, 'here', [['logs', 6]])
  assert.match(says, /^You walked back three times\. 3 logs lie there now\. Not there yet: 3 logs\.$/); assert(!o.s.heaps.some(h => h.for), 'a place is no reason')
})

test('bring: a voice and the night end it, and he hears how far he came', async t => {
  const o = his(t, DRY, ON), voice = await fetch(o, 'here', [['poles', 4]], () => { o.w.hear('Hello', 'Ola') })
  assert.match(voice, /^Somebody speaks to you\. You brought nothing\. Not there yet: 4 poles\./); assert.equal(o.s.unheard.length, 1)
  const a = his(t, DRY, ON); a.s.heaps = []; let dusk = a.w.now(); while (isLight(dusk, a.s)) dusk += MINUTE
  await a.clock.run(dusk - 6 * MINUTE); a.well(); a.s.activity = { kind: 'idle' }
  const dark = await fetch(a, 'here', [['poles', 9], ['clay', 5]])
  assert.match(dark, /It became dark\./); assert.match(dark, /Not there yet: /)
})

test('bring leaves a pile that is for another thing where it is', async t => {
  const o = his(t, DRY, ON); o.s.heaps = [pile('a', [o.s.x + 6, o.s.z], { rope: 2 }, 'the roof'), pile('b', [o.s.x - 12, o.s.z], { rope: 1 })]
  const says = await fetch(o, 'the fish trap', [['ropes', 2]])
  assert.match(says, /1 rope lies there now, for the fish trap\. Not there yet: 1 rope\./); assert.equal(o.s.heaps.find(h => h.id === 'a')!.has.rope!.n, 2)
})

test('he cooks and no fire burns: what he did three times his paws do first, and not what he did twice, not without stones and not with the stuff for the beams', async t => {
  const cook = async (times: number, has: Record<string, number>, why?: string, also = ON) => {
    const o = his(t, DRY, also), { s } = o; s.heaps = [pile('h', [s.x + 1, s.z], has, why)]; o.holds({ fish: 1 }); s.ways = [way('fire', ['flint', 'grass', 'stick', 'stone'], times)]; s.skills = { 'making fire': { level: 1, at: s.woke, day: 0, times: 0, told: 0 } } as never
    const r = await o.act('try', { action: 'cook', things: ['1 fish'], on: 'fire' }); return { ...r, tried: s.events.filter(e => /^(Tried to make a fire|Made a fire)/.test(e.text)).length, cooked: !!s.carry['cooked fish'] || s.events.some(e => /^Cooked/.test(e.text)), fires: s.fires.length }
  }
  const all_ = { flint: 2, stone: 1, grass: 6, stick: 8 }, yes = await cook(3, all_)
  assert(yes.tried >= 1 && yes.tried <= 2, yes.says); assert.equal(yes.fires > 0, yes.cooked, yes.says)
  for (const no of [await cook(2, all_), await cook(3, { grass: 6, stick: 8 }), await cook(3, all_, 'the beams'), await cook(9, all_, undefined, ROWS)]) { assert.equal(no.tried, 0, no.says); assert.match(no.says, /^There is no fire here that burns\./) }
})

test('two sparks that do not catch, and he stops', async t => {
  const o = his(t, DRY, ON), { s } = o; s.heaps = [pile('h', [s.x + 1, s.z], { flint: 2, stone: 1, grass: 4, stick: 5 })]; o.holds({ fish: 1 }); s.ways = [way('fire', ['flint', 'grass'], 3)]
  const { says } = await o.act('try', { action: 'cook', things: ['1 fish'], on: 'fire' })
  assert.equal(s.events.filter(e => e.text.startsWith('Tried to make a fire')).length, 2); assert.match(says, /No fire burns, and you did not cook\.$/); assert.equal(s.carry.fish?.n, 1)
})

test('he ties with a rope and has none: his paws twist it first. Then he knows how much it took', async t => {
  const tie = async (times: number, why?: string) => { const o = his(t, DRY, ON); o.s.heaps = [pile('h', [o.s.x + 1, o.s.z], { grass: 8, pole: 2 }, why)]; o.s.ways = [way('rope', ['grass'], times)]; return { o, says: (await o.act('try', { action: 'tie', things: ['2 poles', '1 rope'], idea: 'a frame' })).says } }
  const { o, says } = await tie(3); assert.match(says, /You have 1 rope\./); assert(o.s.events.some(e => e.text === 'Made a rope'))
  assert.match((await o.act('look_at', { target: 'long grass' })).says, /5 bunches of long grass are here\. The last rope that you made took 3\.$/)
  for (const no of [await tie(2), await tie(3, 'the bed')]) { assert(!no.o.s.events.some(e => e.text === 'Made a rope')); assert(!/took/.test((await no.o.act('look_at', { target: 'long grass' })).says)) }
})

test('bring: his paws are full of other things, and he hears of what. A spot that was empty comes last, and he looks there again', async t => {
  const o = his(t, DRY, ON); o.holds({ stone: 3 }); o.s.heaps = []
  assert.match(await fetch(o, 'here', [['poles', 6]]), /Not there yet: \d poles\. .*you also hold 3 stones\.$/)
  const b = his(t, DRY, ON); for (const k of Object.keys(b.s.seen.things)) b.s.seen.things[k] = 0
  assert.match(await fetch(b, 'here', [['vines', 2]]), /2 vines lie there now\.$/)
})

test('the program ends while he fetches: he reads that he began, and the poles are there once', async t => {
  const o = his(t, DRY, ON), { w, dir, clock } = o, sent: string[] = []; o.s.heaps = []; w.state.events = [{ at: clock.now(), text: 'Woke up' }]
  const client = { messages: { create: async (p: { messages: { content: unknown }[] }) => { sent.push(JSON.stringify(p.messages.at(-1))); return { content: sent.length > 1 ? [{ type: 'text', text: 'Hm.' }] : [{ type: 'tool_use', id: 'c1', name: 'bring', input: { to: 'here', things: [{ what: 'poles', how_many: 4 }] } }], stop_reason: sent.length > 1 ? 'end_turn' : 'tool_use', usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null } } } } }
  const mind = (world: World) => new Mind({ world, client: client as never, purse: new Purse(dir, 1, clock.now), see: async () => Buffer.from('x'), model: 'claude-haiku-5-5', gap: 0, memory: new Memory(dir), journal: new Journal(dir) } as never)
  const m = mind(w); void m.think().catch(() => {}); await clock.run(clock.now() + HOUR, () => !!w.state.carry.pole); assert(w.state.carry.pole)
  void m.ends(); w.save(); w.stop(); const again = new World(dir, clock.now, clock); t.after(() => again.stop()); await clock.run(clock.now() + HOUR)
  let over = false; void mind(again).think().finally(() => { over = true }); await clock.run(clock.now() + HOUR, () => over)
  assert.match(sent[1]!, /You began to fetch it, and you did not come to the end of it\./); assert((again.state.carry.pole?.n ?? 0) + all(again, 'pole') <= 4)
})
