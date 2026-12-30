/** With "knack" a pile keeps the reason for which he laid it down, he fetches what a work needs in one act, and what he did well three times his body does by itself. Without it all is as before. */
import { SEED } from './home.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRY, his, WET } from './his.ts'
import { HIS } from './ways.ts'
import { toolsFor } from '../src/server/mind-tools.ts'
import { actWords } from '../src/server/onmind.ts'
import { forWords, kept, mayTake, openIn, reasonIn } from '../src/server/reasons.ts'
import { outside } from '../src/server/window.ts'
import { World } from '../src/server/world.ts'
import { Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind } from '../src/server/mind.ts'
import { Acts } from '../src/server/acts.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { isLight } from '../src/shared/seasons.ts'
import type { Heap } from '../src/shared/made.ts'

assert(SEED)
const ROWS = 'voice,rows', ON = `${ROWS},knack`
const pile = (id: string, [x, z]: readonly [number, number], has: Record<string, number>, why?: string): Heap => ({ id, x, z, ...(why && { for: why, since: DRY }), has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) })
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

test('a reason keeps a pile only from another work that the world knows, and in doubt from none', async t => {
  const { s } = his(t, DRY, ON), no = (why: string, said: string, has: Record<string, number> = { grass: 4, stick: 4 }) => kept(s, pile('h', [0, 0], has, why), said)
  for (const why of ['later', 'tomorrow', 'the morning', 'the fine stuff I need', 'the next spark', 'the fire after rain', 'the cold', 'the pile I want under my roof', 'the pile', 'the grass', 'the morning to dry it', 'your shelter', 'the strike', 'the embers']) assert(!no(why, 'hit flint fire'), why)
  for (const said of ['burn fire', 'hit flint a spark that catches in the dry long grass', 'a warm glow', 'blow embers', 'a spear', 'stack']) assert(!no('the fire', said), said)
  assert(no('the fire', 'weave a rope') && no('the beams', 'burn 2 poles fire') && no('the house', 'burn fire') && !no('the house', 'beams on the posts') && !no('your shelter', 'weave a basket') && !no('the fire', 'dig 1 stick roots to lay by in the basket'))
  s.carry = { basket: { n: 1, old: 0, wet: 0 } }; assert(!no('the basket', 'burn fire'), 'he has a basket, so it is a place')
})

test('a reason ends with its work, also for a work that never began, and when he freezes or his fire goes out at night', async t => {
  const { s, w, act, clock, well } = his(t, DRY, ON), h = pile('h', [s.x + 0.8, s.z], { pole: 2 }, 'the beams'), burn = 'burn pole fire'
  const part = (what: string, left: number, side = '') => ({ id: `${what}${side}`, what, name: what, side, site: 'home', x: s.x + 6, z: s.z, at: DRY, left, work: 1, wear: 0, mix: {} })
  s.built = [part('post', 0, 'front left'), part('beams', 1)] as never; assert(kept(s, h, burn))
  s.built = [part('post', 0, 'front left'), part('beams', 0)] as never; assert(!kept(s, h, burn), 'they are whole'); assert(kept(s, { ...h, for: 'the house' }, burn), 'and the house is not')
  s.built = []; assert(kept(s, h, burn)); s.body = { ...s.body, at: DRY + 3 * DAY }; assert(!kept(s, h, burn)); s.body = { ...s.body, at: DRY }
  s.body.warm = 20; assert(kept(s, h, burn) && mayTake(s, h, burn) && !mayTake(s, h, 'weave a rope')); s.body.warm = 80; assert(!mayTake(s, h, burn))
  while (isLight(clock.now(), s)) await clock.run(clock.now() + HOUR / 2)
  await clock.run(clock.now() + HOUR); well(); const near = { ...pile('h', [s.x + 0.8, s.z], { pole: 2 }, 'the beams'), since: clock.now() }; s.activity = { kind: 'idle' }; s.heaps = [near]
  s.fires = [{ id: 'f1', x: s.x + 0.5, z: s.z, until: w.now() + 5 * HOUR }] as never; assert(!mayTake(s, near, burn)); s.fires = [{ id: 'f1', x: s.x + 0.5, z: s.z, until: w.now() + HOUR / 2 }] as never
  const { says } = await act('try', { action: 'burn', things: ['1 pole'], on: 'fire' }); assert.equal(all(w, 'pole'), 1, says); assert.match(says, /You took 1 pole that you kept for the beams\.$/)
})

test('stones that he kept for another work still strike his fire, and the sticks beside them do not go into it until he is cold', async t => {
  const { s, act } = his(t, DRY, ON); s.carry = {}; s.heaps = [pile('h', [s.x + 0.8, s.z], { flint: 2, stick: 4, grass: 3 }, 'the beams')]
  const strike = { action: 'hit', things: ['2 dark smooth stones'], idea: 'a fire' }, first = await act('try', strike)
  assert.doesNotMatch(first.says, /You have no dark smooth stones?|dark smooth stones? beside you lies? there for/); assert.deepEqual(openIn(s, s.heaps[0]!, 'hit flint a fire'), { flint: s.heaps[0]!.has.flint }); assert.deepEqual(openIn(s, s.heaps[0]!, 'weave a rope'), {})
  s.body.warm = 36; assert(mayTake(s, s.heaps[0]!, 'hit flint a fire'), 'he is cold')
})
test('bring: the log is too much on top of the sticks, so he walks once more for it', async t => {
  const o = his(t, DRY, ON), { s } = o; s.carry = {}; s.heaps = [pile('far', [s.x + 14, s.z], { stick: 5, stone: 2, log: 1 })]
  const says = await fetch(o, 'here', [['stick', 5], ['log', 1]]); assert.match(says, /^You walked back twice\. 5 sticks and 1 log lie there now\.$/)
})
test('bring: what he brings to his basket goes into it, and beside the basket it lies there', async t => {
  for (const [to, into] of [['basket', true], ['my basket', true], ['beside the basket', false]] as const) {
    const o = his(t, DRY, ON), { s } = o; s.carry = {}; s.heaps = [{ ...pile('home', [s.x + 1, s.z], { basket: 1 }), into: 'basket' }, pile('far', [s.x + 14, s.z], { stick: 6 })] as never
    const says = await fetch(o, to, [['stick', 6]]), basket = s.heaps.find(h => h.has.basket)!
    assert.equal(basket.has.stick?.n ?? 0, into ? 6 : 0, `${to}: ${says}`); if (into) assert.match(says, /^You walked back once\. 6 sticks are in (?:the|your) basket now\.$/)
  }
})
test('his paws light a fire only for food that he lays on it, never with his poles, and not when one burns that he goes to', async t => {
  const kit = { flint: 2, stone: 1, grass: 6, stick: 8 }
  const go = async (input: Record<string, unknown>, has: Record<string, number> = kit, holds: Record<string, number> = {}, fire = 0, name = 'try') => {
    const o = his(t, DRY, ON), { s } = o; s.heaps = [pile('h', [s.x + 1, s.z], has)]; o.holds({ fish: 1, ...holds }); s.ways = [way('fire', ['flint', 'grass'], 5)]; s.skills = { 'making fire': { level: 1, at: s.woke, day: 0, times: 0, told: 0 } } as never
    if (fire) s.fires = [{ id: 'f1', x: s.x + fire, z: s.z, until: o.w.now() + 9 * HOUR }] as never
    const { says } = await o.act(name, input); return { says, tried: s.events.filter(e => /^(Tried to make a fire|Made a fire)/.test(e.text)).length, wood: (s.carry.pole?.n ?? 0) + (s.carry.log?.n ?? 0) + all(o.w, 'pole') + all(o.w, 'log') }
  }
  const cook = { action: 'cook', things: ['1 fish'], on: 'fire' }
  for (const no of [await go({ what: 'fish', on: 'stone by the old fire' }, kit, {}, 0, 'put_down'), await go({ what: 'fish', on: 'beside the fire' }, kit, {}, 0, 'put_down'), await go({ ...cook, on: 'sun', idea: 'dry in the sun, no fire' }), await go({ action: 'cook', things: ['1 fish'], idea: 'without fire' }), await go(cook, kit, {}, 9.5), await go(cook, kit, {}, 11)]) assert.equal(no.tried, 0, no.says)
  for (const [has, holds] of [[{ flint: 2, grass: 6 }, { pole: 2 }], [{ flint: 2, grass: 6, log: 1 }, {}]] as const) { const r = await go(cook, { ...has }, { ...holds }); assert.equal(r.tried, 0, r.says); assert.equal(r.wood, 'pole' in holds ? 2 : 1) }
  const yes = await go(cook, kit, { pole: 2 }); assert(yes.tried > 0, yes.says); assert.equal(yes.wood, 2)
})

test('bring: a basket takes along what lies in it, and that is there then', async t => {
  const o = his(t, DRY, ON); o.s.heaps = [{ ...pile('b', [o.s.x + 8, o.s.z], { basket: 1, stick: 6 }), into: 'basket' }]
  const says = await fetch(o, 'here', [['basket', 1], ['sticks', 6]]); assert(!/Not there yet/.test(says), says); assert.match(says, /6 sticks/)
  const none = his(t, DRY, ON); none.s.heaps = []; assert(!/you brought it/.test(await fetch(none, 'the raft', [['ropes', 2]])))
})

test('bring: a fox at his food, a strange animal and a storm that makes him cold end it, and nothing gets lost', async t => {
  for (const text of ['Saw a fox run away with a fish', 'Saw a wolf between the trees', 'The cover of the shelter fell to pieces', 'Became ill']) {
    const o = his(t, DRY, ON); o.s.heaps = []; const says = await fetch(o, 'here', [['poles', 9]], () => o.w.changed(text))
    assert.match(says, /^Something came between\. You brought nothing\./, text); const n = o.s.carry.pole?.n ?? 0; if (n) assert.match(says, new RegExp(`You still hold ${n} pole`))
  }
  const c = his(t, WET, ON); c.s.heaps = []; assert.match(await fetch(c, 'here', [['poles', 9]], () => { c.s.body = { ...c.s.body, warm: 8 } }), /^You are so cold that it hurts\. You brought nothing\./)
  const o = his(t, WET, ON); o.s.heaps = []; assert.match(await fetch(o, 'here', [['poles', 4]]), /4 poles lie there now\./, 'rain alone ends nothing')
})
