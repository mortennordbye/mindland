/** With "order": the night hears how his place is, and has a place for how he wants it. And the probe of it: what it asks, what it may spend, and what it takes for an answer. */
import { house } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { counted, Purse } from '../src/server/cost.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { MY_PLACE, WANTED, type Picture } from '../src/server/picture.ts'
import { NOW_HERE, placeNow, spotsOf, WHERE } from '../src/server/place.ts'
import { World } from '../src/server/world.ts'
import { DAY, HOUR, until } from '../src/shared/clock.ts'
import { NEEDS, setGrow, type Grow } from '../src/shared/grow.ts'
import { outOf } from '../src/shared/made.ts'
import { asksOf, dreamIn, fits, keyOf, piecesIn, reads, withPlace, type Night, type Row } from '../tools/place-probe.ts'

const NOON = Date.UTC(2027, 3, 1), START = NOON + until(21, NOON), PLAIN = { dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [], my_place: [{ what: 'sticks', where: 'behind the house' }] }
const usage = { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
/** "order" and all that it needs. */
const all = (g: Grow): Grow[] => [...new Set([...(NEEDS[g] ?? []).flatMap(all), g])], ORDER = all('order')

function life(t: TestContext, grow: Grow[]) {
  setGrow(grow); const dir = mkdtempSync(join(tmpdir(), 'ai-place-')), sent: Anthropic.MessageCreateParamsNonStreaming[] = []; let at = START; const now = () => at
  const raw: Client = { messages: { create: async p => { sent.push(structuredClone(p)); return { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify(PLAIN) }] } as unknown as Anthropic.Message } } }
  const world = new World(dir, now, { now, after: () => () => {}, wait: () => Promise.resolve() }), purse = new Purse(dir, 1, now), memory = new Memory(dir), journal = new Journal(dir); world.mortal = false
  Object.assign(world.state, { born: START - 3 * DAY, events: [], woke: START - 14 * HOUR, heaps: [], items: [], fires: [] })
  t.after(() => { world.stop(); setGrow([]) })
  const mind = new Mind({ world, client: counted(raw, purse), purse, see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', dreams: 'claude-sonnet-5-6', gap: 0, memory, journal, long: false })
  const h = house(world), lay = (u: number, v: number, what: string) => { const [x, z] = outOf(h, u, v); world.state.heaps.push({ id: `h${900 + world.state.heaps.length}`, x, z, has: { [what]: { n: 7, old: 0, wet: 0 } } }) }
  const night = async (from = START) => { at = from; world.state.activity = { kind: 'sleep', start: at, until: at + 8 * HOUR, bed: false }; world.state.events.push({ at, text: 'Fell asleep' }); world.changed(); while (mind.dreaming) await new Promise(r => setTimeout(r, 1)); const p = sent.at(-1)!; return { words: p.messages[0]!.content as string, form: p.output_config!.format!.schema as { required: string[]; properties: Record<string, unknown> } } }
  return { world, memory, h, lay, night, s: world.state }
}

test('each thing is told where it lies at his house, and no number comes with it', t => {
  const a = life(t, ORDER); for (const [u, v, k] of [[-1.5, 0, 'stick'], [1.5, 0, 'stone'], [-0.5, 1.7, 'grass'], [0, 0, 'rope'], [0, -3, 'pole'], [3, 0, 'fern'], [30, 0, 'flint']] as const) a.lay(u, v, k)
  const is = placeNow(a.s), at = (spot: string) => is.find(l => l.startsWith(spot)) ?? ''
  assert.match(at('In the doorway: '), /long grass/); assert.match(at('In the middle of the house: '), /ropes/); assert.match(at('Behind the house: '), /poles/)
  assert.match(is.find(l => /^Inside (by|on) the left/.test(l)) ?? '', /sticks/); assert.match(is.find(l => /^Outside (by|on) the right/.test(l)) ?? '', /ferns/)
  assert.doesNotMatch(is.join('\n'), /\d|dark smooth|untidy|in the way/); assert.match(at('Nothing lies or stands in th'), /outside (by|on) the left/); assert.doesNotMatch(at('Nothing'), /behind the house/)
})
test('a wall that is not built is no wall, and without a roof nothing is said', t => {
  const a = life(t, ORDER); a.s.built = a.s.built.filter(b => !(b.what === 'wall' && b.side === 'right')); a.lay(1.5, 0, 'stone')
  assert.match(placeNow(a.s).join('\n'), /^Inside on the right side, where no wall is: .*stones/m); assert.doesNotMatch(placeNow(a.s).join('\n'), /by the right wall/)
  a.s.built = a.s.built.filter(b => b.what !== 'roof'); assert.deepEqual(placeNow(a.s), [])
})
test('one spot can be two places, and what is in another house is not outside of this one', t => {
  const a = life(t, ORDER), at = (u: number, v: number) => { const [x, z] = outOf(a.h, u, v); return { x, z } }, is = (u: number, v: number) => spotsOf(a.s, a.h, at(u, v))
  assert.deepEqual(is(-1.5, -1.3).sort(), ['inside by the back wall', 'inside by the left wall']); assert.deepEqual(is(2.5, 0), ['outside by the right wall'])
  a.s.fires = [{ id: 'f1', ...at(3, 0), until: START + HOUR }]; assert.deepEqual(is(2.5, 0), ['by the fire', 'outside by the right wall']); assert.deepEqual(is(1.5, 0), ['inside by the right wall'], 'the fire is outside')
  a.s.built = [...a.s.built, ...a.s.built.filter(b => b.site === a.h.id).map(b => { const [x, z] = outOf(a.h, 4.4, 0); return { ...b, id: `${b.id}x`, site: 's999', x: b.x + x - a.h.x, z: b.z + z - a.h.z } })]; assert.deepEqual(is(3, 0), [])
})
test('the night gets both with "order" and a house, and neither without', async t => {
  const a = life(t, ORDER); a.lay(0, 0, 'stick'); const n = await a.night(); assert(n.words.includes(`\n\n${NOW_HERE}\n${placeNow(a.s).join('\n')}\n\n`)); assert(n.form.properties[MY_PLACE] && n.form.required.includes(MY_PLACE)); assert.equal(a.memory.dreams.length, 1)
  const picture = a.world.grown.part<Picture>('order')!; assert.deepEqual(picture.forOwner(), [{ text: 'Sticks behind the house', done: false }]); assert.deepEqual(picture.forNight(a.s), ['You want the sticks behind the house. They lie in the middle of the house.'])
  const again = await a.night(START + 24 * HOUR); assert(again.words.includes(`\n\n${WANTED}\nYou want the sticks behind the house. They lie in the middle of the house.\n\n`))
  for (const [grow, roof] of [[ORDER.filter(g => g !== 'order'), true], [ORDER, false]] as const) { const b = life(t, [...grow]); if (!roof) b.s.built = b.s.built.filter(o => o.what !== 'roof'); const m = await b.night(); assert(!m.words.includes(NOW_HERE)); assert(!m.form.properties[MY_PLACE] && !m.form.required.includes(MY_PLACE)) }
})
test('the probe puts the block where the dream has it, asks both ways first, and stops before the limit', () => {
  assert.equal(withPlace('What you want:\n1. Food.\n\nWhat lies where, from here:\nClose: sticks.\n\nYou dream.', ['By the fire: sticks.']), `What you want:\n1. Food.\n\n${NOW_HERE}\nBy the fire: sticks.\n\nWhat lies where, from here:\nClose: sticks.\n\nYou dream.`)
  const asks = asksOf([{ id: 1 }, { id: 2 }] as Night[], 1); assert.deepEqual(asks.slice(0, 4).map(keyOf).sort(), ['1-field-1', '1-was-1', '2-field-1', '2-was-1']); assert(asks.slice(4).every(a => a.turn === 2 && a.arm === 'with the field')); assert.deepEqual(asks, asksOf([{ id: 1 }, { id: 2 }] as Night[], 1))
  assert.equal(fits([1, 1, 1], 0.5, () => 0.2, 0.95).length, 2); assert.equal(fits([1], 0.9, () => 0.1, 0.95).length, 0)
})
test('only a whole answer counts, and the world says what it can read', t => {
  const a = life(t, ORDER), row = (o: object, stop = 'end_turn') => ({ stop, content: [{ type: 'text', text: JSON.stringify(o) }] }) as unknown as Row; a.lay(0, 0, 'stick')
  assert.equal(piecesIn(dreamIn(row(PLAIN))).length, 1); assert.equal(dreamIn(row(PLAIN, 'max_tokens')), undefined); assert.equal(piecesIn(dreamIn(row({ ...PLAIN, my_place: [{ what: ' ', where: 'gone' }] }))).length, 0)
  const is = (what: string, where: string = WHERE[0]) => { const r = reads({ what, where }, a.s); return r.known && r.place }
  assert(is('dry sticks')); assert(!is('peace')); assert(!is('sticks', 'on the moon'))
})
