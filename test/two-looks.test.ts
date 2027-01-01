/** What he hears when he lays a thing down, and what he sees at the next look, tell of the same place. When they did not, he took it up again and laid it down again, and he took the sticks of his own basket for new ones. */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { house, LAND, shelter, SOURCES, spot, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { vesselOf, type Home } from '../src/shared/made.ts'
import { ofLand } from '../src/server/firewood.ts'
import { setGrow } from '../src/shared/grow.ts'
import { Virtual } from '../tools/virtual.ts'

/** With what is in HIS, these are the switches of his life now. */
const LIVE = 'turns,interest,home,better,stone,restless,cup'
const ORDER = `${LIVE},rows,voice,knack,evening,order`
type Life = ReturnType<typeof his>
/** Open ground that is free, with no loose sticks near. */
const OPEN = spot(12, 1, 2.2), one = (n: number, wet = 0) => ({ n, old: 0, wet }), goods = (h: Have) => Object.fromEntries(Object.entries(h).map(([k, n]) => [k, one(n)]))
const life = (t: TestContext): Life => { const l = his(t, DRY, LIVE); l.stand(OPEN); return l }
const look = (l: { w: World }) => l.w.describe().split('\n')
/** The line of a look that tells where this lies. */
const seen = (l: { w: World }, what: string) => { const all = look(l).filter(t => /^(On|In|Under) (the|a|your) (?!ground and )[^:]*: /.test(t) && t.split(': ')[1]!.includes(what)); assert.equal(all.length, 1, `${what}: ${JSON.stringify(look(l))}`); return all[0]! }
const total = (l: Life, k: string) => [l.s.carry, ...l.s.heaps.map(h => h.has)].reduce((n, g) => n + (g[k]?.n ?? 0), 0)
const ash = (l: Life, out: number, dx = 1) => { l.s.fires = [{ id: 'f900', x: l.s.x + dx, z: l.s.z, until: l.w.now() - out * HOUR }]; return l.s.fires[0]! }
const inside = (l: Life, h: Home) => { l.stand([h.x, h.z]); return h }
const by = (what: Parameters<typeof thing>[1]) => (l: Life) => { thing(l.w, what, { x: l.s.x + 1, z: l.s.z, turn: 0 }) }
const vessel = (kind: string, dx = 0.8, has: Have = {}) => (l: Life) => { l.s.heaps = [...l.s.heaps, { id: `h9${l.s.heaps.length}`, x: l.s.x + dx, z: l.s.z, into: kind, has: goods({ [kind]: 1, ...has }) }] }

/** Each place: what stands there, what he lays on it and with which words, what he hears of the place, and what he sees then. */
const PLACES: [name: string, set: (l: Life) => unknown, what: string, on: string, hears: RegExp, sees: RegExp][] = [
  ['the open ground', () => {}, 'fern', 'on the ground', /lie on the ground beside you now\.$/, /^On the ground \(/],
  ['warm ash', l => ash(l, 1), 'fern', 'ash', /lie on the ash now\. The ash is still warm\.$/, /^On the ash \(/],
  ['cold ash', l => ash(l, 9), 'fern', 'the cold ash', /lie on the ash now\. The ash is cold/, /^On the ash \(/],
  ['a fire that is out', l => ash(l, 1), 'leaves', 'fire', /lie on the ash now\./, /^On the ash \(/],
  ['an old fireplace', l => ash(l, 9), 'fern', 'fireplace', /lie on the ash now\./, /^On the ash \(/],
  ['the ground beside a fire that burns', l => ash(l, -3), 'fern', 'beside the fire', /lie on the ground beside you now\.$/, /^On the ground \(/],
  ['the ground beside ash that is under his paws', l => ash(l, 9, 0.29), 'fern', 'on the ground', /lie on the ground beside you now\.$/, /^On the ground \(/],
  ['his shelter', l => inside(l, shelter(l.w)), 'roots', 'home', /lie on the ground under your roof now\.$/, /^On the ground under your roof \(/],
  ['in his shelter', l => inside(l, shelter(l.w)), 'fern', 'in the shelter', /lie on the ground under your roof now\.$/, /^On the ground under your roof \(/],
  ['only the frame of a shelter', l => inside(l, shelter(l.w, 0.1)), 'fern', 'in the shelter', /lie on the ground in the shelter that you began now\.$|lie on the ground in your shelter now\.$/, /^On the ground \(/],
  ['his house', l => inside(l, house(l.w)), 'fern', 'home', /lie on the floor under your roof now\.$/, /^On the floor under your roof \(/],
  ['his house without its floor', l => { inside(l, house(l.w)); l.s.built = l.s.built.filter(b => b.what !== 'floor') }, 'fern', 'home', /lie on the ground under your roof now\.$/, /^On the ground under your roof \(/],
  ['his bed', by('bed'), 'woven blanket', 'bed', /lie on the bed now\.$/, /^On the bed \(/],
  ['his drying rack', by('drying rack'), 'herbs', 'drying rack', /hang on the drying rack now\./, /^On the drying rack: /],
  ['his tray', l => { by('shelf')(l); Object.assign(l.s.built.at(-1)!, { what: 'own', name: 'tray', how: 'tie', mix: { body: { of: 'board', n: 2, fit: 1, parts: { board: 2 } } } }) }, 'roots', 'tray', /lie on the tray now\./, /^On the tray: /],
  ['his shelf', by('shelf'), 'roots', 'shelf', /lie on the shelf now\.$/, /^On the shelf: /],
  ['his box', by('box'), 'roots', 'box', /lie in the box now\.$/, /^In the box: /],
  ['his basket', vessel('basket'), 'roots', 'basket', /are in the basket now, and it stands beside you\.$/, /^In a basket that stands there \(/],
  ['his pot', vessel('pot'), 'roots', 'pot', /are in the pot now, and it stands beside you\.$/, /^In a pot that stands there \(/],
  // His own flat stones and what lies on them are one heap, side by side. The save does not know which of the two he meant.
  ['flat stones that he laid there', l => { l.s.heaps = [{ id: 'h900', x: l.s.x + 0.8, z: l.s.z, has: goods({ 'flat stone': 2 }) }] }, 'herbs', 'flat stones', /lie on the flat stones now\.$/, /^On the (ground|flat stones) \(.*flat stones.*herbs|^On the (ground|flat stones) \(.*herbs.*flat stones/],
  ['a flat stone of the land', l => { const o = SOURCES.find(o => o.what === 'flat stone')!; l.stand([o.at[0] + 0.5, o.at[1]]) }, 'herbs', 'flat stones', /lie on the flat stones? now\.$/, /^On the flat stones? \(/],
]
const WORD: Record<string, string> = { fern: 'ferns', leaves: 'leaves', roots: 'roots', herbs: 'herbs', 'woven blanket': 'woven blankets' }

for (const [name, set, what, on, hears, sees] of PLACES) test(`the answer and the next look agree: ${name}`, async t => {
  const l = life(t); set(l); l.holds({ [what]: 2 }); l.well()
  const { says } = await l.act('put_down', { what: WORD[what], on }); assert.match(says, hears); assert.match(seen(l, WORD[what]!), sees)
  // After a new start he does not know any more who laid it there, and it lies where it lay.
  l.w.save(); const dir = mkdtempSync(join(tmpdir(), 'ai-two-looks-')); cpSync(l.dir, dir, { recursive: true })
  const clock = new Virtual(l.w.now()), w = new World(dir, clock.now, clock); t.after(() => { w.stop(); rmSync(dir, { recursive: true, force: true }) }); assert.match(seen({ w }, WORD[what]!), sees)
})

test('with "order" the answer and the next look name the same place, in the words of his home', async t => {
  for (const [name, set, what, on] of PLACES) {
    const l = his(t, DRY, ORDER); l.stand(OPEN); set(l); l.holds({ [what]: 2 }); l.well()
    const { says } = await l.act('put_down', { what: WORD[what], on }), line = seen(l, WORD[what]!), is = / (?:lie|hang) on (?:the|your) (.+?) now\b/.exec(says)?.[1]?.replace(' beside you', '')
    if (is && !/^(flat stones that|only the frame)/.test(name)) assert(line.startsWith(`On the ${is}`), `${name}: ${says} | ${line}`)
    if (/shelter$|house/.test(name) && !name.startsWith('only')) assert.match(line, /^On the (floor|ground) .*(shelter|wall|house).* \(/, name)
  }
})

test('what lies on the ash is a heap of its own: more on the ground does not join it, and all on the ash burns', async t => {
  const l = life(t), f = ash(l, 1, 0.8); l.holds({ leaves: 1, stick: 2, fern: 3 })
  await l.act('put_down', { what: 'leaves', on: 'ash' }); assert.match((await l.act('put_down', { what: 'ferns', on: 'the ground' })).says, /^3 ferns lie on the ground beside you now\.$/)
  assert.match(seen(l, 'ferns'), /^On the ground /); assert.match(seen(l, 'leaves'), /^On the ash /); assert.match((await l.act('put_down', { what: 'sticks', on: 'ash' })).says, /^2 sticks lie on the ash now, next to the leaves\./)
  l.s.heaps = [...l.s.heaps, { id: 'h950', x: f.x + 0.2, z: f.z, has: goods({ grass: 1 }) }]; assert.match(seen(l, 'long grass'), /^On the ash /) // from an older life
  l.s.fires = [{ ...f, until: l.w.now() + HOUR }]; assert.match(seen(l, 'leaves'), /^On the ground /); l.s.fires = [f] // with flames there, no ash is to see
  for (let i = 0; i < 20 && total(l, 'leaves'); i++) { l.holds({ flint: 1, stone: 1, bark: 1 }); l.well(); await l.act('try', { action: 'hit', things: ['1 dark smooth stone', '1 stone'], on: '1 piece of bark', idea: 'a spark for a fire on the ash' }) }
  assert.deepEqual(['leaves', 'stick', 'grass', 'fern'].map(k => total(l, k)), [0, 0, 0, 3])
})
test('the ash lies some steps away, and he goes there; from far away he does not', async t => {
  for (const off of [3.4, 5]) for (const on of ['ash', 'the cold ash', 'fireplace', 'fire']) { const l = life(t); ash(l, on === 'the cold ash' ? 9 : 1, off); l.holds({ fern: 5 }); assert.match((await l.act('put_down', { what: 'ferns', on })).says, /^You walked to the ash\. 5 ferns lie on the ash now\. The ash is /, `${on} at ${off}`); assert.match(seen(l, 'ferns'), /^On the ash /) }
  const l = life(t), stays = async (what: string, on: string, says: RegExp) => { const { x, z } = l.s; assert.match((await l.act('put_down', { what, on })).says, says); assert.deepEqual([l.s.x, l.s.z], [x, z]) }
  ash(l, 1, 30); l.holds({ fern: 5, fish: 1 }); await stays('ferns', 'ash', /^There is no "ash" within reach\.$/); await stays('ferns', 'fire', /^There is no fire here/)
  ash(l, 1, 5); await stays('fish', 'fire', /^There is no fire here/) // food waits for a flame
  // A fire that burns comes before nearer ash.
  l.s.fires = [...l.s.fires, { id: 'f901', x: l.s.x, z: l.s.z + 6, until: l.w.now() + 5 * HOUR }]; assert.match((await l.act('put_down', { what: 'ferns', on: 'fire' })).says, /^You walked to the fire\./)
})
test('for "ash" he never goes to flames, and nothing of his burns there', async t => {
  const burning = (l: Life, off: number) => ({ id: 'f901', x: l.s.x, z: l.s.z + off, until: l.w.now() + 5 * HOUR })
  for (const [hot, cold] of [[4, 6], [1, 2.5]] as const) for (const what of ['fern', 'rope']) for (const on of ['the cold ash', 'ash', 'fireplace']) {
    const l = life(t); ash(l, 9, cold); l.s.fires = [...l.s.fires, burning(l, hot)]; l.holds({ [what]: 2 }); const { says } = await l.act('put_down', { what: `${what}s`, on }); assert.match(says, /lie on the ash now\. The ash is cold/, `${on}, ${hot}, ${cold}: ${says}`); assert.equal(total(l, what), 2)
    if (cold < 3) { l.holds({ [what]: 2 }); await l.act('try', { action: 'put', things: [`2 ${what}s`], on: 'ash', idea: '' }); assert.equal(total(l, what), 4) }
  }
  for (const on of ['ash', 'the cold ash', 'fireplace']) { const l = life(t); l.s.fires = [burning(l, 5)]; l.holds({ fern: 5 }); assert.match((await l.act('put_down', { what: 'ferns', on })).says, /^There is no "[a-z ]+" within reach\.$/); assert.equal(l.s.carry.fern!.n, 5) }
})
test('what lies on the ash takes no line from his stores', async t => {
  const l = life(t); for (const [i, k] of (['box', 'shelf', 'drying rack'] as const).entries()) { const b = thing(l.w, k, { x: l.s.x + 1.2 + 0.3 * i, z: l.s.z - 0.5 * i, turn: 0 }); l.s.heaps = [...l.s.heaps, { id: `h8${i}`, x: b.x, z: b.z, in: b.id, has: goods({ herbs: 1 }) }] }
  ash(l, 1, -0.7); l.holds({ leaves: 1, fern: 5 }); await l.act('put_down', { what: 'leaves', on: 'ash' }); await l.act('put_down', { what: 'ferns', on: 'the ground' })
  for (const place of ['In the box: ', 'On the shelf: ', 'On the drying rack: ', 'On the ash (', 'On the ground (']) assert(look(l).some(o => o.startsWith(place)), `${place} ${look(l).join(' | ')}`)
})
test('a blanket or a cloak is not laid on dead ash for the next flame', async t => {
  for (const what of ['woven blanket', 'cloth blanket', 'woven cloak', 'cloth cloak']) for (const off of [1, 5]) { const l = life(t); ash(l, 1, off); l.holds({ [what]: 1 }); assert.match((await l.act('put_down', { what, on: 'fire' })).says, /^There is no fire here/, what); assert.equal(l.s.carry[what]?.n, 1) }
  const l = life(t), f = ash(l, 1); l.s.heaps = [{ id: 'h900', x: f.x, z: f.z, has: goods({ 'woven blanket': 1, leaves: 1 }) }]
  for (let i = 0; i < 20 && total(l, 'leaves'); i++) { l.holds({ flint: 1, stone: 1, bark: 1 }); l.well(); await l.act('try', { action: 'hit', things: ['1 dark smooth stone', '1 stone'], on: '1 piece of bark', idea: 'a spark for a fire on the ash' }) }
  assert.deepEqual([total(l, 'leaves'), total(l, 'woven blanket')], [0, 1])
})
test('what his paws do not hold without the basket lies where he hears it', async t => {
  for (const on of ['ash', 'shelf']) { const l = life(t); ash(l, 1); thing(l.w, 'shelf', { x: l.s.x - 1, z: l.s.z, turn: 0 }); l.holds({ basket: 1, stick: 24, leaves: 2 }); assert.match((await l.act('put_down', { what: 'basket', on })).says, /Your paws do not hold the rest: .* lie on the ground beside you\. You still hold /, on); assert(look(l).some(o => /^On the ground \(.*sticks/.test(o)), look(l).join(' | ')) }
})
test('a thing that he built and named "fireplace" is not the ash', async t => {
  const l = life(t); ash(l, 9, -1); thing(l.w, 'shelf', { x: l.s.x + 1, z: l.s.z, turn: 0 }, { name: 'fireplace' }); l.holds({ roots: 2 }); assert.match((await l.act('put_down', { what: 'roots', on: 'fireplace' })).says, /^2 roots lie on the .*fireplace.* now\.$/)
})
test('which words mean the wood of the land', t => {
  setGrow(['sense', 'home']); t.after(() => setGrow([])); const things = [{ name: 'Long Arm' }]
  for (const o of ['fallen wood', 'dry sticks and fallen wood', 'dead branches', 'sticks from the ground', 'sticks from the tree', 'fallen wood for my house', 'sticks from the ground near my shelter', 'fallen sticks beside the pile']) assert(ofLand(o, things), o)
  for (const o of ['dead sticks on the stiff tray', 'fallen sticks that I gathered', 'fallen sticks that I brought home', 'sticks from the wood pile', 'dead branches from the sled', 'dead sticks in the cart', 'dead sticks on the line', 'my dead sticks', 'fallen sticks for the fire from my basket', 'dead sticks on Long Arm', 'fallen sticks under the roof', 'dry sticks', 'fallen leaves']) assert(!ofLand(o, things), o)
})
test('what he takes out of his own things he hears as his own, and it is no wood of the land', async t => {
  for (const off of [0.8, 5]) {
    const l = life(t), bare = l.s.heaps, walk = off > 3 ? 'You walked to the sticks. ' : ''; l.s.taken = {}
    const set = () => { l.stand(OPEN); l.s.carry = {}; l.s.heaps = bare; vessel('basket', off, { stick: 3 })(l) }, none = l.w.making.tries.source('stick', 12); assert(!none, 'no loose sticks grow near')
    set(); assert.equal((await l.act('gather', { what: 'sticks' })).says, `${walk}You took 3 sticks out of your basket. You have 3 sticks now.`); assert.equal(total(l, 'stick'), 3)
    set(); l.s.carry = goods({ stick: 2 }); assert.equal((await l.act('gather', { what: '2 sticks' })).says, `${walk}You took 2 sticks out of your basket. You have 4 sticks now.`); assert.equal(total(l, 'stick'), 5)
    for (const what of ['fallen wood', 'dry sticks and fallen wood', 'fallen sticks', 'sticks from the ground', 'dead branches']) { set(); const { says } = await l.act('gather', { what }); assert.doesNotMatch(says, /out of your|^You (have|walked to the sticks)/, what); assert.equal(l.s.heaps.find(vesselOf)!.has.stick!.n, 3, what) }
    set(); assert.match((await l.act('gather', { what: 'the dead sticks in my basket' })).says, /out of your basket/)
  }
  const l = life(t); vessel('basket', 0.8, { stick: 3 })(l); l.s.trees = {}
  assert.match((await l.act('gather', { what: 'fallen sticks' })).says, /^There are no loose sticks within reach\. The sticks here are in the basket\./)
  l.s.carry = {}; l.s.heaps = [{ ...l.s.heaps[0]!, has: { ...l.s.heaps[0]!.has, ...goods({ herbs: 1 }) } }]; assert.match((await l.act('gather', { what: 'herbs and fallen sticks' })).says, /You see no loose sticks here\. The sticks here are in the basket\./)
})
test('what he laid down himself, and what only lay there', async t => {
  const l = life(t); l.holds({ fern: 5 }); await l.act('put_down', { what: 'ferns', on: 'the ground' })
  assert.equal((await l.act('gather', { what: '2 ferns' })).says, 'You took up 2 ferns that you laid down. You have 2 ferns now.')
  assert.equal((await l.act('gather', { what: 'ferns' })).says, 'You took up the 3 ferns that you laid down. You have 5 ferns now.')
  await l.act('put_down', { what: '1 fern', on: 'the ground' }); assert.equal((await l.act('gather', { what: 'ferns' })).says, 'You took up the fern that you laid down. You have 5 ferns now.')
  l.s.carry = {}; l.s.heaps = [{ id: 'h900', x: l.s.x + 0.5, z: l.s.z, has: goods({ fern: 5 }) }]; assert.equal((await l.act('gather', { what: 'ferns' })).says, 'You took up 5 ferns that lay there. You have 5 ferns now.')
  l.s.carry = {}; by('shelf')(l); l.holds({ roots: 2, stone: 1 }); await l.act('put_down', { what: 'roots', on: 'shelf' }); assert.match((await l.act('gather', { what: 'roots from the shelf' })).says, /^You took 2 roots off the shelf\. You have 2 roots now\.$/)
  l.s.carry = {}; l.s.heaps = []; vessel('basket', 0.8, { roots: 2 })(l); l.s.heaps = [...l.s.heaps, { id: 'h901', x: l.s.x, z: l.s.z + 0.8, has: goods({ stone: 2 }) }]
  assert.equal((await l.act('gather', { what: 'stones and roots' })).says, 'You took up 2 stones that lay there. You have 2 stones now. You took 2 roots out of your basket too.')
})
