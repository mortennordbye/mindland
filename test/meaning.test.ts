/** What a natural sentence means, by what stands beside him: no later change may turn the roof into a wall, or the floor of the house into stones in the ground. And the thing that he names is the one that he gets. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { shelter, spot, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { distanceTo, siteFor, type Built } from '../src/shared/made.ts'
import { parse, type Have } from '../src/shared/craft.ts'

const CORNERS = ['front left', 'front right', 'back right', 'back left'] as const
type Place = { x: number; z: number; turn: number }
type Stands = 'nothing' | 'shelter' | 'posts' | 'beams' | 'shelter, posts' | 'shelter, beams'
/** A shelter, and the site of a house close beside it. */
function bench(t: TestContext, also = 'home') {
  const h = his(t, DRY, also), { w, s } = h, first = shelter(w), old: Place = { x: first.x, z: first.z, turn: first.turn }
  let site: Place | undefined, near = 9
  for (let r = 3; r < 7; r += 0.4) for (let a = 0; a < 6.28; a += 0.4) for (let k = 0; k < 6.3; k += 0.8) {
    const o = siteFor('house', s.built, { x: old.x + Math.cos(a) * r, z: old.z + Math.sin(a) * r, heading: k }, [])
    if (typeof o === 'string') continue
    const d = distanceTo({ ...o, what: 'floor' } as Built, old.x, old.z)
    if (d < near) [site, near] = [{ x: o.x, z: o.z, turn: o.turn }, d]
  }
  const at = site!
  const scene = (stands: Stands, has: Have, by: 'shelter' | 'house' = stands === 'shelter' ? 'shelter' : 'house') => {
    Object.assign(s, { built: [], heaps: [], fires: [], items: [], taken: {}, holding: null, did: [] })
    if (stands.includes('shelter')) { thing(w, 'frame', old, { site: 's1', side: '' }); thing(w, 'cover', old, { site: 's1', side: '', wear: 0.5 }) }
    if (/posts|beams/.test(stands)) for (const side of CORNERS) thing(w, 'post', at, { site: 's2', side })
    if (stands.includes('beams')) thing(w, 'beams', at, { site: 's2', side: '' })
    const [o, q] = by === 'house' ? [at, old] : [old, at], d = Math.hypot(q.x - o.x, q.z - o.z)
    h.stand([o.x + ((q.x - o.x) / d) * 1.2, o.z + ((q.z - o.z) / d) * 1.2]); h.holds(has); w.changed()
  }
  /** Does it, and says what came of it. */
  const comes = async (input: Record<string, unknown>) => {
    const was = new Map(s.built.map(b => [b.id, b.wear])), { says } = await h.act('try', input)
    const made = s.built.find(b => !was.has(b.id)), mended = s.built.find(b => (was.get(b.id) ?? 0) > b.wear + 1e-6)
    return { says, is: made ? made.what as string : mended ? `mends ${mended.what}` : /The beams on the posts are whole/.test(says) ? 'whole' : '-' }
  }
  return { ...h, scene, comes, old, at }
}
const STUFF = { wood: [{ stick: 10, pole: 1 }, ['10 sticks', '1 pole'], 'lean'], poles: [{ pole: 4, rope: 2 }, ['4 poles', '2 ropes'], 'tie'], sticks: [{ stick: 8 }, ['8 sticks'], 'lay'], grass: [{ grass: 6 }, ['6 bunches of long grass'], 'spread'], stones: [{ 'flat stone': 6 }, ['6 flat stones'], 'lay'], boards: [{ board: 8 }, ['8 boards'], 'lay'] } as const
type Row = [stands: Stands, stuff: keyof typeof STUFF, idea: string, gives: string, on?: string, by?: 'shelter' | 'house']
const many = (stands: Stands[], stuff: keyof typeof STUFF, gives: string, ideas: string[], on?: string, by?: 'shelter' | 'house'): Row[] => stands.flatMap(o => ideas.map((idea): Row => [o, stuff, idea, gives, on, by]))

const ROOF = ['rafters for the roof of the house', 'rafters for the roof', 'rafters', 'poles across the beams for the roof', 'poles that carry the roof of the house', 'the left half of the roof', 'a roof on the house', 'a row of poles over the beams, so that long grass can lie on it']
const WALL = ['the back wall', 'a wall of the house', 'a wall between the posts', 'walls against the wind', 'the wall below the roof']
const MEND = ['mend the cover of my shelter', 'the holes in the cover of the shelter closed', 'long grass over the holes in my shelter', 'a thicker roof on my shelter', 'close the gaps in the shelter']
const ROWS: Row[] = [
  ...many(['beams', 'shelter, beams'], 'poles', 'roof', ROOF),
  ...many(['beams', 'shelter, beams'], 'sticks', 'roof', ['rafters for the roof of the house', 'poles across the beams for the roof', 'the left half of the roof']),
  ...many(['beams', 'shelter, beams'], 'poles', 'roof', [''], 'the beams'),
  ...['roof', 'the roof', 'the roof of the house'].flatMap(on => many(['beams', 'shelter, beams'], 'poles', 'roof', [''], on)), // in the list of a walk he gives no idea
  ...many(['shelter, beams'], 'poles', 'roof', ['poles for the right half'], 'roof'),
  ...many(['shelter, beams'], 'grass', 'mends cover', [''], 'the roof of my shelter'),
  ...many(['beams', 'shelter, beams'], 'poles', 'wall', WALL),
  ...many(['beams', 'shelter, beams'], 'sticks', 'wall', WALL),
  ...many(['posts', 'shelter, posts'], 'poles', 'beams', ['beams across the posts', 'a beam from post to post', 'rafters for the roof of the house', 'a roof on the house']),
  ...many(['beams', 'shelter, beams'], 'poles', 'whole', ['beams across the posts', 'a beam from post to post']),
  ...many(['posts', 'beams', 'shelter, posts', 'shelter, beams'], 'stones', 'floor', ['the floor', 'a floor', 'the floor of the house', 'a dry floor to stand on', 'the floor between the posts']),
  ...many(['posts', 'shelter, beams'], 'boards', 'floor', ['the floor', 'the floor between the posts']),
  ...many(['posts', 'beams', 'shelter, beams'], 'stones', '-', ['a path to the stream', 'a yard in front of the house']), // it lies in the ground
  ...many(['shelter', 'shelter, posts', 'shelter, beams'], 'grass', 'mends cover', MEND, undefined, 'shelter'),
  ...many(['shelter, posts', 'shelter, beams'], 'grass', 'mends cover', MEND, undefined, 'house'),
  ...many(['shelter', 'shelter, posts', 'shelter, beams'], 'grass', 'mends cover', ['', 'a cover that keeps the rain off'], 'shelter', 'shelter'),
  ...many(['nothing'], 'wood', 'frame', ['a shelter', 'a row of leaning sticks for a shelter']),
]
test('what he says is what he builds, with his old shelter beside the house or without it', async t => {
  const h = bench(t), bad: string[] = []
  for (const [stands, stuff, idea, gives, on, by] of ROWS) {
    const [has, things, action] = STUFF[stuff]
    h.scene(stands, { ...has }, by)
    const o = await h.comes({ action, things: [...things], ...(on && { on }), ...(idea && { idea }) })
    if (o.is !== gives) bad.push(`${stands} | ${stuff} | ${on ?? ''} | ${idea}: ${o.is}, not ${gives}. ${o.says.slice(0, 120)}`)
  }
  assert.deepEqual(bad, [])
})

test('to go on with the roof is the roof of his house when beams lie there, and the shelter is mended by its own name', async t => {
  const h = bench(t), go = async (word: string, wear: number) => { h.scene('shelter, beams', { pole: 6, rope: 3 }); h.s.built = h.s.built.map(b => (b.what === 'cover' ? { ...b, wear } : b)); const { says } = await h.act('go_on', { thing: word }); return { says, roof: h.s.built.some(b => b.what === 'roof') } }
  for (const word of ['the roof of the house', 'the roof of my house', 'house']) { const o = await go(word, 0.5); assert.ok(o.roof, `${word}: ${o.says}`) }
  for (const word of ['roof', 'the roof']) { const o = await go(word, 0); assert.ok(o.roof, `${word}: ${o.says}`) }
  for (const word of ['the roof of my shelter', 'shelter']) { const o = await go(word, 0.5); assert.ok(!o.roof, `${word}: ${o.says}`) }
})
/** A thing of his some metres beside where he stands. */
const beside = (h: ReturnType<typeof his>, what: Parameters<typeof thing>[1], d: number, more: Partial<Built> = {}) => { const at = spot(d, 0); return thing(h.w, what, { x: at[0], z: at[1], turn: 0 }, more) }
test('he takes apart only the thing that he names, and no word costs him his bed', async t => {
  const h = his(t), [x] = spot(0, 0)
  const bed = beside(h, 'bed of leaves', 0, { name: 'bed of long grass' }), mat = beside(h, 'bed of leaves', 18, { name: 'mat of long grass' })
  assert.ok(Math.abs(bed.x - x) < 0.1)
  h.stand([bed.x + 0.8, bed.z])
  const has = (b: Built) => h.s.built.some(o => o.id === b.id)
  for (const word of ['mat of long grass', 'the mat of long grass', 'mat']) { const { says } = await h.act('take_apart', { thing: word }); assert.ok(has(bed) && has(mat), `${word}: ${says}`); assert.match(says, /mat of long grass is /) }
  for (const word of ['old mat', 'grass mat', 'mat of grass', 'the mat at the stream']) { const { says } = await h.act('take_apart', { thing: word }); assert.ok(has(bed) && has(mat), `${word}: ${says}`) }
  await h.act('take_apart', { thing: 'bed of long grass' }); assert.ok(!has(bed) && has(mat))
})
test('what he ties on a thing of his goes there and does not become a rope', async t => {
  const h = bench(t)
  for (const on of ['shelter', 'roof', 'cover on the sticks']) {
    h.scene('shelter', { grass: 4 })
    const o = await h.comes({ action: 'tie', things: ['4 bunches of long grass'], on })
    assert.equal(o.is, 'mends cover', `${on}: ${o.says}`); assert.ok(!h.s.carry.rope)
  }
  h.scene('nothing', { grass: 4 }); await h.comes({ action: 'tie', things: ['4 bunches of long grass'] }); assert.ok(h.s.carry.rope, 'with no thing named it is a rope still')
})
test('he goes to the fire that he names and makes no second one', async t => {
  const h = his(t), at = spot(0, 0), f = spot(6, 0)
  h.stand(at); h.s.fires = [{ id: 'f1', x: f[0], z: f[1], until: h.w.now() + 3 * 1_200_000 }]; h.holds({ stick: 3 })
  const { says } = await h.act('try', { action: 'burn', things: ['3 sticks'], on: 'fire' })
  assert.match(says, /^You walked to the fire\. 3 sticks went into the fire/); assert.equal(h.s.fires.length, 1); assert.ok(!h.s.carry.stick)
})
test('the cold ash of an old fire far away keeps him from no fire here', async t => {
  const h = his(t), f = spot(0, 0)
  h.stand(spot(23, 0)); h.s.fires = [{ id: 'f1', x: f[0], z: f[1], until: h.w.now() - 3 * 1_200_000 }]; h.holds({ flint: 2, grass: 3, stick: 4 })
  const { says } = await h.act('try', { action: 'hit', things: ['2 dark smooth stones'], on: 'long grass on the ash', idea: 'a fire' }), more = await h.act('try', { action: 'hit', things: ['2 dark smooth stones'], on: 'the ash', idea: 'a fire' })
  for (const o of [says, more.says]) assert.doesNotMatch(o, /too far away/)
})
test('a thing of his that is far away is not here: he hears where it is, and nothing begins', async t => {
  const h = his(t), rack = beside(h, 'drying rack', 0)
  h.stand(spot(25, 0)); h.holds({ herbs: 4 })
  const { says } = await h.act('try', { action: 'hang', things: ['4 bunches of herbs'], on: 'drying rack' })
  assert.match(says, /^The drying rack is too far away to reach\. It is .*You still hold 4 bunches of herbs\.$/); assert.equal(h.s.carry.herbs!.n, 4); assert.equal(rack.wear, 0)
})
test('the house is the one that he builds, and home is where his bed is', t => {
  const h = bench(t); h.scene('shelter, beams', {}, 'shelter')
  const is = (word: string, o: Place) => { const p = h.w.place(word)!; assert.ok(Math.hypot(p.at[0] - o.x, p.at[1] - o.z) < 0.5, `${word}: ${p.name}`) }
  is('house', h.at); is('my house', h.at); is('home', h.old); is('shelter', h.old)
})
test('he lays down all that he names, also the find in his paw, and picks up a find by its whole name', async t => {
  const h = his(t), at = spot(0, 0), find = (id: string, name: string, x: number) => ({ id, name, x, z: at[1], found: true }) as never
  h.stand(at); h.s.items = [find('i1', 'spool of red thread', at[0]), find('i2', 'clay cup', at[0] + 4)]; h.s.holding = 'i1'; h.holds({ stone: 1, roots: 2 })
  let { says } = await h.act('put_down', { what: 'stone and spool of red thread' })
  assert.match(says, /^1 stone lies .*You put down the spool of red thread\.$/); assert.equal(h.s.holding, null); assert.equal(h.s.carry.roots!.n, 2)
  ;({ says } = await h.act('put_down', { what: 'everything' })); assert.match(says, /2 roots lie/); assert.deepEqual(h.s.carry, {})
  ;({ says } = await h.act('gather', { what: 'clay cup' })); assert.match(says, /You hold the clay cup\.$/)
})
test('he hears what did not go into the work', async t => {
  const h = bench(t); h.scene('posts', { pole: 9, rope: 4 })
  const { says } = await h.act('try', { action: 'tie', things: ['9 poles', '4 ropes'], idea: 'beams across the posts' })
  assert.ok(h.s.carry.pole); assert.match(says, new RegExp(`${h.s.carry.pole!.n} poles?.* did not go into it\\.`))
})
test('he wants more than lies in his basket: he goes on to where it grows, and his own words decide', async t => {
  const h = his(t), at = h.w.making.tries.source('grass', 200)!, [x, z] = spot(0, 0), from = Math.atan2(z - at[1], x - at[0])
  h.stand([at[0] + Math.cos(from) * 7, at[1] + Math.sin(from) * 7])
  const here = [h.s.x, h.s.z] as const, put = (id: string, x: number, z: number, n: number) => ({ id, x, z, into: 'basket', has: { basket: { n: 1, old: 0, wet: 0 }, grass: { n, old: 0, wet: 0 } } })
  const lay = (n = 1) => { h.stand(here); h.s.heaps = [put('h1', here[0] + 0.4, here[1], n)]; h.s.carry = {}; h.w.changed() }
  lay(); const more = await h.act('gather', { what: 'long grass', how_many: 3 })
  assert.match(more.says, /^You walked to the long grass\./); assert.equal(h.s.carry.grass?.n, 3, more.says)
  lay(5); await h.act('gather', { what: 'long grass', how_many: 3 }); assert.deepEqual([h.s.x, h.s.z], [...here], 'there is enough of it in his basket')
  lay(); const mine = await h.act('gather', { what: 'long grass from my basket', how_many: 3 })
  assert.deepEqual([h.s.x, h.s.z], [...here]); assert.equal(h.s.carry.grass?.n, 1, mine.says); assert.match(mine.says, /No more of it is here\./)
})

// ---- what he lays on a work that is not done
type Lay = [what: string, on: string, gives: 'in' | 'down' | RegExp]
test('what he lays on a work that still takes it goes into the work, and the rest lies where it did', async t => {
  const h = bench(t), bad: string[] = [], { w, s } = h, near = (d: number) => ({ x: s.x + d, z: s.z, turn: 0 })
  const half = (more: Partial<Built> = {}) => { const b = thing(w, 'roof', h.at, { site: 's2', side: 'left', ...more }); const mix = { rafters: { ...b.mix.rafters!, n: 2, has: 2, of: 'pole', parts: { pole: 2 } }, cover: { ...b.mix.cover!, of: 'grass', n: 2, has: 2, parts: { grass: 2 } } }; s.built = s.built.map(o => (o.id === b.id ? { ...o, mix, left: o.work } : o)) }
  const all = async (stands: Stands, more: () => void, rows: Lay[]) => {
    for (const [what, on, gives] of rows) {
      h.scene(stands, Object.fromEntries(what.split(' and ').map(o => { const p = parse(o)!; return [p.what, p.n || 1] }))); more(); w.changed()
      const was = JSON.stringify(s.carry), parts = JSON.stringify(s.built.map(b => [b.id, b.mix])), { says } = await h.act('put_down', { what, on }), into = JSON.stringify(s.built.map(b => [b.id, b.mix])) !== parts
      const ok = gives === 'in' ? into && /went into it/.test(says) && !/slides|does not stay|lies? on the ground/.test(says) : gives === 'down' ? !into && JSON.stringify(s.carry) !== was : gives.test(says)
      if (!ok) bad.push(`${stands} | ${what} | ${on}: ${says.slice(0, 200)}`)
    }
  }
  for (const stands of ['beams', 'shelter, beams'] as const) await all(stands, half, [
    ['6 reeds', 'left half of the roof', 'in'], ['6 reeds', 'the left half of the roof', 'in'], ['6 bunches of long grass', 'roof of the house', 'in'], ['2 poles', 'left half of the roof', 'in'], ['2 poles', 'beams', 'in'], ['2 poles and 6 reeds', 'left half of the roof', 'in'],
    ['2 roots', 'left half of the roof', /slides? down|does not stay/], ['stone axe', 'left half of the roof', /slides? down|does not stay/], ['6 reeds', 'beside the left half of the roof', 'down'], ['6 reeds', 'under the roof', 'down'], ['6 reeds', 'the ground', 'down'],
  ])
  // As on day 20: the cover is all there, first with work left, then whole.
  const full = (left: number) => () => { half(); s.built = s.built.map(b => (b.side === 'left' ? { ...b, left, mix: Object.fromEntries(Object.entries(b.mix).map(([k, m]) => [k, { ...m, n: 11, has: m.need }])) } : b)) }
  await all('beams', full(2), [['3 reeds', 'left half of the roof', /^You went on with the left half of the roof.*needs no more of that\. You still hold 3 reeds\.$/]])
  await all('beams', full(0), [['3 reeds', 'left half of the roof', /^The left half of the roof is whole\. It slides down/], ['2 roots', 'left half of the roof', /^(?!The left half of the roof is whole)/]])
  await all('beams', () => {}, [['4 poles', 'beams', 'in'], ['4 poles', 'the beams on the posts', 'in'], ['2 roots', 'beams', /does not stay/], ['6 reeds', 'beams', /rafters|sticks or poles|falls? down between|takes/]])
  await all('beams', () => { thing(w, 'roof', h.at, { site: 's2', side: 'left' }) }, [['6 reeds', 'left half of the roof', /slides? down/]])
  await all('posts', () => { thing(w, 'beams', h.at, { site: 's2', side: '' }); const b = s.built.at(-1)!; s.built = s.built.map(o => (o.id === b.id ? { ...o, left: o.work, mix: { long: { ...b.mix.long!, n: 2, has: 2 } } } : o)) }, [['2 poles', 'beams', /missing: .*(rope|vine)/], ['2 poles and 3 ropes', 'beams', 'in']])
  await all('posts', () => {}, [['4 poles', 'posts', 'down'], ['4 poles and 3 ropes', 'posts', 'in']])
  const part = (what: Parameters<typeof thing>[1], role: string, place = near(1.2), more: Partial<Built> = {}) => () => { const b = thing(w, what, place, more), m = b.mix[role]!; s.built = s.built.map(o => (o.id === b.id ? { ...o, left: o.work, mix: { ...o.mix, [role]: { ...m, n: 1, has: 1 } } } : o)) }
  await all('beams', part('floor', 'floor', h.at, { site: 's2', side: '' }), [['4 boards', 'floor', 'in']])
  await all('beams', part('wall', 'body', h.at, { site: 's2', side: 'back' }), [['6 sticks', 'back wall', 'in']])
  await all('nothing', () => part('fence', 'posts', near(1.2))(), [['6 sticks', 'fence', 'in']])
  await all('nothing', () => part('bed', 'soft', near(1.2))(), [['6 bunches of long grass', 'bed', 'in']])
  await all('nothing', () => part('fish trap', 'weave', near(1.2))(), [['6 reeds', 'fish trap', 'in'], ['2 roots', 'fish trap', /./]])
  await all('nothing', () => { thing(w, 'table', near(1.2)) }, [['4 boards', 'table', 'down'], ['6 reeds', 'table', 'down']])
  await all('nothing', () => { thing(w, 'drying rack', near(1.2)) }, [['6 reeds', 'drying rack', 'down']])
  h.scene('beams', { reed: 6 }); half(); h.stand([h.at.x + 6, h.at.z]); w.changed()
  const { says } = await h.act('put_down', { what: '6 reeds', on: 'left half of the roof' }); assert.match(says, /^You walked to .*6 reeds went into it\./)
  assert.deepEqual(bad, [])
})
