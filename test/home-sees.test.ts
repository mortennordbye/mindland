/** With "home": what he sees of a shelter that is too small, wood for his shelter goes to his shelter, and a second one that he only began is never taken for it. */
import { at as free, house, shelter, thing } from './home.ts'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { begun } from '../src/server/begun.ts'
import { counted, Purse } from '../src/server/cost.ts'
import { atEase, homeForNight, lowHome } from '../src/server/feels.ts'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Mind, type Client } from '../src/server/mind.ts'
import { presentOf } from '../src/server/present.ts'
import { Sense } from '../src/server/wander.ts'
import { markEnds, Wishes, type Wish } from '../src/server/wishes.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, until } from '../src/shared/clock.ts'
import { fill, form, type Have } from '../src/shared/craft.ts'
import { BANNED, setGrow, type Grow } from '../src/shared/grow.ts'
import { homesOf, outOf, roofed, type Built, type Home } from '../src/shared/made.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { Virtual } from '../tools/virtual.ts'

const SENSE: Grow[] = ['drive', 'needs', 'pace', 'sense'], ON: Grow[] = [...SENSE, 'home']
const BORN = Date.UTC(2027, 5, 1), NOON = BORN + 6 * DAY + until(12, BORN)
const ADVICE = /\b(should|must|have to|ought|need to|try|better|maybe|perhaps)\b/i
const usage = { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
const goods = (has: Have, wet = 0) => Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet }]))
const plain = (l: string) => { assert.doesNotMatch(l, /\d|undefined|NaN|~|\s\s/, l); assert.doesNotMatch(l, BANNED); assert.doesNotMatch(l, ADVICE); assert.match(l, /^\p{Lu}.*\.$/u, l) }

function life(t: TestContext, grow: Grow[] = ON) {
  setGrow(grow); const dir = mkdtempSync(join(tmpdir(), 'ai-home-sees-')), sent: Anthropic.MessageCreateParamsNonStreaming[] = []; let now = NOON
  const world = new World(dir, () => now, { now: () => now, after: () => () => {}, wait: () => Promise.resolve() }), purse = new Purse(dir, 1, () => now); world.mortal = false
  const raw: Client = { messages: { async create(p) { sent.push(structuredClone(p)); return { stop_reason: 'end_turn', usage, content: [{ type: 'text', text: p.output_config?.format ? JSON.stringify({ dream: 'Grass.', stays: [], i_am: '', wishes: [], no_longer_true: [] }) : 'Hm.' }] } as unknown as Anthropic.Message } } }
  const mind = new Mind({ world, client: counted(raw, purse), purse, see: async () => Buffer.from('x'), name: 'Test', model: 'claude-haiku-5-5', dreams: 'claude-sonnet-5-6', gap: 0, memory: new Memory(dir), journal: new Journal(dir), long: false })
  const s = () => world.state, text = () => { const c = sent.at(-1)!.messages.at(-1)!.content; return typeof c === 'string' ? c : c.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n') }
  const a = {
    world, s, dir, now: () => now, go: (h: number) => { now += h * HOUR },
    well: (more: Partial<World['state']['body']> = {}) => { Object.assign(s().body, { at: now, food: 90, water: 90, warm: 85, health: 100, calm: 80, company: 80, purpose: 80, sick: 0, hurt: 0, fear: 0, wet: 0, ...more }); Object.assign(s(), { drank: now, relieved: now, washed: now, woke: now - 4 * HOUR, waits: null }) },
    carry: (has: Have) => { s().carry = goods(has) },
    stand: (h: Home, u = 0, v = 1) => { const [x, z] = outOf(h, u, v); Object.assign(s(), { x, z, heading: h.turn, activity: { kind: 'idle' } }) },
    tries: (o: object) => world.making.tries.attempt(o as Parameters<typeof world.making.tries.attempt>[0]),
    day: async () => { a.well(); await mind.think(); return text() },
    dream: async () => { a.well(); s().activity = { kind: 'sleep', start: now, until: now + 8 * HOUR } as World['state']['activity']; s().events.push({ at: now, text: 'Fell asleep' }); await mind.dream(); return text() },
  }
  Object.assign(s(), { born: BORN, items: [], news: [], heaps: [], events: [] }); a.well(); world.changed()
  t.after(() => { world.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  return a
}
type Life = ReturnType<typeof life>
/** His shelter with his bed in it. The first part has no side, as in his world. */
function lives(a: Life): Home {
  const h = shelter(a.world); a.s().built = a.s().built.map(b => ({ ...b, side: '' as const })); const [x, z] = outOf(h, 0, -0.12)
  thing(a.world, 'bed of leaves', { x, z, turn: h.turn }); a.world.changed(); a.stand(h); return h
}
const begins = (a: Life, h: Home): Built => { const [x, z] = outOf(h, 0, 3.4), b = thing(a.world, 'post', { x, z, turn: h.turn }, { site: 's900', side: 'front left' }, 0.5); a.world.changed(); return b }
const second = (a: Life, dx = 22, dz = 6): Built => { const p = free(dx, dz, 1.5), b = thing(a.world, 'frame', { ...p, turn: 0 }, { site: 's901', side: '', mix: fill(form('frame'), { stick: 2 }).mix }, 0.2); a.world.changed(); return b }
const POLE = { action: 'lean', things: ['1 pole'], on: 'top beam of the shelter', where: 'front', idea: 'the long pole leans along the top beam of the shelter, under the vine' }


test('the exact act: the pole for the top beam goes to the shelter, and begins no post', t => {
  const run = (grow: Grow[], wear = 0) => { const a = life(t, grow), h = lives(a); a.s().built = a.s().built.map(b => (b.what === 'frame' ? { ...b, wear } : b)); a.carry({ pole: 1 }); const says = a.tries(POLE); return { says, posts: a.s().built.filter(b => b.what === 'post').length, pole: a.s().carry.pole?.n ?? 0, wear: a.s().built.find(b => b.site === h.id && b.what === 'frame')!.wear } }
  const off = run(SENSE); assert.deepEqual([off.posts, off.pole], [0, 1], 'the beam of a shelter begins no post, also without "home"')
  const on = run(ON); assert.deepEqual([on.posts, on.pole], [0, 1]); assert.match(on.says, /^The row of leaning sticks is whole, .*You still hold the pole\.$/); plain(on.says)
  const worn = run(ON, 0.3); assert.deepEqual([worn.posts, worn.pole], [0, 0]); assert(worn.wear < 0.3); assert.match(worn.says, /better than before/)
})
/** What he says, and what he wants to have of it. */
const FOR_SHELTER = [
  ['tie', 'top beam', 'a pole lashed along the top of the shelter, by the vine'], ['lean', 'top beam', ''], ['put', 'shelter', 'to make my home stronger'], ['stack', 'ridge of the shelter', 'so the sticks have something firm'],
  ['lean', 'leaning sticks', 'to hold them up in the wind'], ['lean', 'corner of the shelter', ''], ['lean', 'lean-to', 'to strengthen my lean-to'], ['lean', '', 'the pole leans along the top beam'], ['hit', 'corner of the shelter', 'fasten it'],
  ['press', 'roof', 'the pole holds the cover down'], ['lean', 'the front post of the shelter', 'more firm'], ['hang', 'top beam of the shelter', 'it hangs along the beam'], ['lean', 'ground', 'the pole leans on my shelter and holds it up'], ['lean', 'top beam', 'the pole holds the high roof of the shelter'], ['lean', 'vine', 'lay the strong pole along the top so the sticks have something firm to lean on'],
] as const
const FOR_HOUSE = [
  ['lean', 'beside the shelter', 'the first post of a house'], ['dig', 'ground beside the shelter', 'an upright post'], ['lean', 'corner of the shelter', 'an upright post beside the shelter'], ['set', 'ground', 'a corner post for a house'],
  ['lean', '', 'to begin a house'], ['lean', 'corner', 'a post for a hut next to my shelter'], ['lean', 'top beam of the house', 'post of the house'], ['dig', '', 'a post for a house beside my shelter'], ['plant', 'ground', 'the first post of my house'],
] as const
test('many ways to say it, in both directions', t => {
  for (const [all, posts] of [[FOR_SHELTER, 0], [FOR_HOUSE, 1]] as const) for (const [action, on, idea] of all) {
    const a = life(t); lives(a); const tie = action === 'tie'; a.carry({ pole: 1, ...(tie && { vine: 1 }) })
    const says = a.tries({ action, things: ['1 pole', ...(tie ? ['1 vine'] : [])], ...(on && { on }), idea }), name = `${action}, ${on}, ${idea}: ${says}`
    assert.equal(a.s().built.filter(b => b.what === 'post').length, posts, name); assert.equal(a.s().carry.pole?.n ?? 0, 1 - posts, name); if (!posts) assert.match(says, /leaning sticks is whole/, name)
  }
})
/** What stands on posts: he stands at his whole shelter, and says it in many ways. */
const HIGHER = [
  ['lean', 'my shelter', 'make my shelter bigger'], ['dig', 'the ground', 'poles upright in the ground at the corners'], ['dig', 'ground', 'a larger shelter that I can stand in'], ['lean', 'my shelter', 'extend the shelter with more poles'], ['lean', 'my shelter', 'make my shelter taller so I can stand up'],
  ['put', 'the ground', 'four poles upright in the earth to carry a roof'], ['build', '', 'a bigger shelter'], ['build', '', 'build a hut'], ['press', 'the earth', 'push the pole into the earth so it stands upright'], ['hit', 'the ground', 'drive the pole into the earth as a post'],
  ['dig', 'beside the shelter', 'a roof for my wood'], ['lean', '', 'a shelter with room for my bed and my food'], ['lean', '', 'a big shelter'], ['dig', 'ground', 'a second shelter, larger, with a roof high enough to stand under'], ['lean', 'the shelter', 'a porch in front of the shelter'],
] as const
test('a wish for a larger shelter or a hut begins with a post, and never ends at the small one', t => {
  for (const [action, on, idea] of HIGHER) for (const n of [1, 4]) {
    const a = life(t); lives(a); a.carry({ pole: n }); const says = a.tries({ action, things: [`${n} pole${n > 1 ? 's' : ''}`], ...(on && { on }), idea }), name = `${action}, ${on}, ${idea}: ${says}`
    assert.deepEqual(a.s().built.slice(3).map(b => b.what), ['post'], name); assert.equal(a.s().carry.pole?.n ?? 0, n - 1, name)
  }
  for (const [idea, has] of [['make my shelter bigger', { fern: 6 }], ['a higher roof', { stick: 4 }]] as const) { const a = life(t); lives(a); a.carry(has); const [k, n] = Object.entries(has)[0]!, says = a.tries({ action: 'stack', things: [`${n} ${k}s`], on: 'the shelter', idea }); assert.match(says, /A higher roof lies on beams, and beams lie on four posts of poles or logs/, idea); plain(says) }
})
test('dry sticks for his fire lie at his shelter, and are no part of it', t => {
  for (const [action, on, idea] of [['stack', 'under the shelter', 'keep dry sticks for the fire'], ['lean', '', 'keep some dry sticks under the roof so I can start a fire']] as const) { const a = life(t); lives(a); a.carry({ stick: 4 }); const says = a.tries({ action, things: ['4 sticks'], ...(on && { on }), idea }); assert.match(says, /lie in a heap beside you/, idea); assert.equal(a.s().carry.stick, undefined) }
})
test('from a larger shelter to a roof on beams, in his own words', async t => {
  const a = life(t), h = lives(a), say = (action: string, has: Have, on: string, idea: string) => { a.well(); a.s().activity = { kind: 'idle' }; a.carry(has); const says = a.tries({ action, things: Object.entries(has).map(([k, n]) => `${n} ${k}${n > 1 ? 's' : ''}`), ...(on && { on }), idea }); a.s().built = a.s().built.map(b => ({ ...b, left: 0 })); a.world.changed(); return says }
  for (const [i, idea] of ['make my shelter bigger', 'another pole for the bigger shelter', 'a pole at the next corner', 'the last corner'].entries()) { assert.match(say(['lean', 'lean', 'set', 'dig'][i]!, { pole: 1 }, i ? 'ground' : '', idea), /^You began the post/, idea); const posts = homesOf(a.s().built).filter(o => o.kind === 'house'); assert.equal(posts.length, 1); assert.equal(posts[0]!.parts.length, i + 1); const [x, z] = outOf(posts[0]!, 0, 1); Object.assign(a.s(), { x, z }) }
  assert.match(begun(a.s(), a.now()).join(), /has a post at each corner\. The beams lie across from post to post/)
  assert.match(say('tie', { pole: 4, vine: 4 }, 'the posts', 'make my shelter bigger'), /^You began the beams/)
  for (const idea of ['cover it so the rain stays out', 'a roof on the other side']) assert.match(say('stack', { stick: 8, reed: 14 }, 'the beams', idea), /half of the roof/)
  assert(homesOf(a.s().built).some(o => o.id !== h.id && roofed(o))); assert.equal(lowHome(a.s()), undefined)
})
const FEW = { stick: 2, vine: 2 }, few = (idea: string, action = 'tie', on?: string) => ({ action, things: ['2 sticks', '2 vines'], ...(on && { on }), idea })
test('two sticks for a tray begin no shelter, and a wish for a shelter does', t => {
  const TRAY = 'a flat tray frame made of two sticks and a vine, with a rim so that food stays on it', frames = (o: ReturnType<typeof few>, grow = ON) => { const a = life(t, grow); a.carry(FEW); const says = a.tries(o); return [a.s().built.filter(b => b.what === 'frame').length, says, a.s().built.map(b => b.name).join()] as const }
  assert.equal(frames(few(TRAY), SENSE)[0], 0, 'the frame of a tray begins no shelter, also without "home"')
  const [n, says, name] = frames(few(TRAY)); assert.equal(n, 0); assert.match(says, /"flat tray( frame)?"/); assert.equal(name, ''); plain(says.replace(/"/g, ''))
  for (const o of [few('a stand for my things', 'lean'), few('a picture frame', 'lean'), few('a small tray')]) assert.equal(frames(o)[0], 0, o.idea)
  for (const o of [few('a shelter', 'lean'), few('a frame of sticks'), few('a frame against the rain'), few('a place to hide', 'lean'), few('', 'lean'), few('lean the sticks together', 'lean'), few('a small roof to sleep under', 'lean')]) assert.equal(frames(o)[0], 1, `${o.idea}: ${frames(o)[1]}`)
})

test('a post that he began outside cannot be taken for his shelter', t => {
  const a = life(t), h = lives(a); begins(a, h)
  for (const day of [0, 1]) { const [text, ...rest] = begun(a.s(), a.now() + day * DAY); assert.deepEqual(rest, []); plain(text!); assert.match(text!, /house/); assert.match(text!, /is no part of the shelter/); assert.match(text!, /A post at each corner would carry beams and the roof of a house, high enough to stand under\./); assert.doesNotMatch(text!, /began a house|house that you began/, 'he only leaned a pole there'); assert(text!.length < 260, text) }
  const near = Array.from({ length: 24 }, (_, i) => begun(a.s(), a.now() + i * HOUR, 9)); assert.equal(near.filter(o => /would carry/.test(o.join())).length, 8, 'beside it the longer words come only now and then'); near.forEach(o => assert.match(o.join(), /is no part of the shelter/))
  Object.assign(a.s().built.at(-1)!, { left: 0 }); assert.match(begun(a.s(), a.now()).join(), /house.* It has a post\. Beams come on it when a post stands at each corner\./)
  Object.assign(a.s().built.at(-1)!, { left: 1 })
  const lines = presentOf(a.world); lines.forEach(plain); assert.match(lines.join('\n'), /^The post that you began outside your shelter is .*half done/m); assert.doesNotMatch(lines.join('\n'), /house/)
  const p = a.s().built.at(-1)!; Object.assign(a.s(), { x: p.x, z: p.z }); a.world.changed(); assert.match(presentOf(a.world).join('\n'), /^You are at your shelter\.|^Your shelter is /m)
})
test('one whole and one begun shelter: by day and in the dream only the whole one is his', async t => {
  const a = life(t), h = lives(a); const b = second(a), WRONG = /shelter that you began|You began a shelter|Your shelter is not done|leaning sticks of your shelter/i
  const seldom = [0, 1, 2, 3, 4, 5].map(d => begun(a.s(), a.now() + d * DAY)); assert.equal(seldom.filter(o => o.length).length, 2, 'far away he hears of it only on each third day')
  for (const o of seldom.flat()) { plain(o); assert.match(o, /^Some way off, .* stands another row of leaning sticks, only begun\. It is no part of your home\.$/) }
  a.go(24 * ((3 - (dayOf(a.now()) % 3)) % 3)); a.s().lastThought = 0
  const day = await a.day(); assert.doesNotMatch(day, WRONG); assert.match(day, /row of leaning sticks \(far away/); assert.doesNotMatch(day, /shelter \(far away/)
  const dream = await a.dream(); assert.doesNotMatch(dream, WRONG); assert.match(dream, /^The shelter where your bed lies is whole\.$/m); assert.match(dream, /stands another row of leaning sticks, only begun/)
  a.go(9); a.well(); Object.assign(a.s(), { x: b.x + 0.4, z: b.z + 1, activity: { kind: 'idle' } }); a.world.changed()
  const there = await a.day(); assert.doesNotMatch(there, WRONG); assert.match(there, /The row of leaning sticks of another shelter is beside you, and it is only begun\./)
  const { x, z } = b; a.world.walkTo('shelter'); const w = a.s().activity as { path?: [number, number][] }, end = w.path?.at(-1); assert(end && Math.hypot(end[0] - h.x, end[1] - h.z) < 3 && Math.hypot(end[0] - x, end[1] - z) > 9, 'his way home goes to the whole one')
  // The only one that he has is his, also when it is only begun.
  a.s().built = [b]; a.world.changed(); assert.match(begun(a.s(), a.now()).join(), /shelter/); assert.doesNotMatch(begun(a.s(), a.now()).join(), /another/)
})

test('he sees how small it is only when nothing presses, and never beside a house with a roof', t => {
  const a = life(t), h = lives(a); a.go(24 * (dayOf(a.now()) % 2)); a.well(); assert.equal(lowHome(a.s())?.id, h.id); assert(atEase(a.s(), a.now()))
  const night = () => homeForNight(a.s(), a.now()), LOW = /cannot stand up|lower than you|no box or rack|has no room/
  a.carry({ pole: 1 }); night().forEach(plain); assert.match(night().join('\n'), LOW); assert.match(night().join('\n'), /Four poles like yours, upright in the earth, would carry beams and a roof/)
  a.carry({}); begins(a, h); a.world.changed(); assert.match(night().join('\n'), /Four \w+ like yours, upright in the earth/, 'the post that he began is such wood too')
  for (const bad of [{ food: 20 }, { water: 20 }, { warm: 15 }, { sick: 1 }, { fear: 60 }]) { a.well(bad); assert.deepEqual(night(), ['The shelter where your bed lies is whole.'], JSON.stringify(bad)) }
  a.well(); house(a.world); a.world.changed(); assert.equal(lowHome(a.s()), undefined); assert.doesNotMatch(night().join('\n'), LOW)
})
test('a wish to finish a shelter that is whole hears that it is whole', t => {
  const a = life(t); lives(a); const wish = (text: string) => { const w = { id: 1, text, at: a.now(), is: 'open', plan: [{ text: 'Keep some dry sticks under the roof' }] } as unknown as Wish; markEnds(w, a.s(), a.now()); return new Wishes(a.dir).sayPlan(w) }
  assert.match(wish('To finish my shelter, so the rain and wind stay off me, my bed and my food.'), /^Your shelter is whole\.$/m); assert.doesNotMatch(wish('To build a bigger shelter.'), /is whole/); assert.doesNotMatch(wish('To finish my garden bed.'), /is whole/)
  a.s().built = a.s().built.map(b => (b.what === 'cover' ? { ...b, left: 2 } : b)); assert.doesNotMatch(wish('To finish my shelter.'), /is whole/)
  setGrow(SENSE); a.s().built = a.s().built.map(b => ({ ...b, left: 0 })); assert.doesNotMatch(wish('To finish my shelter.'), /is whole/)
})
test('what lies in the rain is said only when it lies in the rain', t => {
  const a = life(t), h = lives(a); while (rainAt(a.now(), a.s()) < 0.2 || dayOf(a.now()) % 2) a.go(1)
  const night = () => homeForNight(a.s(), a.now()).join('\n'), lay = (u: number, v: number, has: Have) => { const [x, z] = outOf(h, u, v); a.s().heaps = [{ id: 'h900', x, z, has: goods(has) }]; a.world.changed() }
  a.well(); lay(0, 3, { stick: 5 }); homeForNight(a.s(), a.now()).forEach(plain); assert.match(night(), /[Yy]our sticks/); lay(0, 3, { berries: 5 }); assert.match(night(), /[Yy]our berries/)
  lay(0, 3, { stick: 1 }); assert.doesNotMatch(night(), /stick lies|on your stick/, 'one stick is no store of wood')
  lay(0, -0.1, { stick: 5 }); assert.doesNotMatch(night(), /sticks lie|on your sticks/, 'under the cover it is dry'); lay(30, 0, { stick: 5 }); assert.doesNotMatch(night(), /sticks lie|on your sticks/)
})
test('with poles beside his small shelter he sees what four of them carry, also when a post is begun, and not each day', t => {
  const a = life(t), h = lives(a), SAYS = /^Four poles like yours, upright in the earth, would carry beams and a roof, high enough to stand under\.$/, look = () => a.world.describe().split('\n').find(l => /^Four .* like yours/.test(l))
  for (const begunPost of [false, true]) { if (begunPost) begins(a, h); a.s().known = {}; a.well(); a.stand(h); a.carry({ pole: 1 }); assert.match(look() ?? '', SAYS, `${begunPost}`); a.go(30); a.well(); assert.doesNotMatch(look() ?? '', SAYS); a.go(42); a.well(); assert.match(look() ?? '', SAYS) }
  a.s().known = {}; a.well({ food: 20 }); assert.doesNotMatch(look() ?? '', /like yours/)
  setGrow(SENSE); a.well(); a.s().known = {}; assert.doesNotMatch(look() ?? '', /high enough/)
})

/** Days of a made-up life with simple good sense, through the real world. low: his shelter stays all that he has, the worst case. It counts what he hears of his home, and what his dreams get. */
async function counts(t: TestContext, days: number, low: boolean, seed = 7) {
  setGrow(ON); let n = seed * 7919; const chance = () => (n = (n * 16807) % 2147483647) / 2147483647, real = Math.random; Math.random = chance
  const clock = new Virtual(BORN + until(7, BORN)), dir = mkdtempSync(join(tmpdir(), 'ai-home-days-')), w = new World(dir, clock.now, clock), sense = new Sense(w, chance), end = clock.now() + days * DAY; w.save = () => {}; w.mortal = false
  const day: Record<string, number> = {}, dream: Record<string, number> = {}, NEW: [string, RegExp][] = [['four posts', /^Four \w+ like yours/], ['small', /cannot stand up under|lower than you are|no box or rack beside|has no room/], ['food or wood out', /outside in the rain|in the open\.$|^It rained, and your /], ['whole', /^(The shelter where your bed lies|Your shelter) is whole/]], at: Record<string, string[]> = {}
  try {
    if (low) { const h = shelter(w); w.state.built = w.state.built.map(b => ({ ...b, side: '' as const })); const [x, z] = outOf(h, 0, -0.12); thing(w, 'bed of leaves', { x, z, turn: h.turn }); w.changed() }
    let was = false, thought = 0
    while (clock.now() < end) {
      sense.step(); if (low && w.state.built.some(b => b.what === 'beams' || (b.what === 'post' && b.left <= 0))) { w.state.built = w.state.built.filter(b => !['post', 'beams'].includes(b.what)); w.changed() }
      const asleep = w.state.activity.kind === 'sleep'; if (asleep && !was) for (const l of homeForNight(w.state, clock.now())) for (const [k, r] of NEW) if (r.test(l)) { plain(l); dream[k] = (dream[k] ?? 0) + 1 }
      was = asleep
      await clock.run(clock.now() + (w.state.activity.kind === 'idle' ? 21_000 : 1000)); await clock.run(clock.now() + 2 * DAY, () => w.state.activity.kind === 'idle' || !!w.state.died)
      if (clock.now() - thought > 120_000) { thought = clock.now(); for (const l of w.describe().split('\n')) for (const [k, r] of NEW) if (r.test(l)) { plain(l); day[k] = (day[k] ?? 0) + 1; (at[k] ??= []).push(((clock.now() - BORN) / DAY).toFixed(1)) } }
    }
  } finally { w.stop(); Math.random = real; rmSync(dir, { recursive: true, force: true }) }
  t.diagnostic(`${days} days, ${low ? 'only the shelter' : 'as he likes'}, ${seed}: by day ${JSON.stringify(day)}, dreams ${JSON.stringify(dream)}, on days ${JSON.stringify(at)}, house: ${homesOf(w.state.built).some(h => h.kind === 'house' && roofed(h))}`)
  return { day, dream }
}
test('in a life of some days each fact is seldom', { timeout: 120_000 }, async t => {
  const days = 8, { day, dream } = await counts(t, days, true)
  for (const k of ['four posts', 'small', 'food or wood out']) assert((day[k] ?? 0) <= days / 3 + 1, `${k}: ${day[k]}`)
  for (const all of [day, dream]) { assert(all['four posts']! >= 1); assert(all.small! >= 1) }
})
