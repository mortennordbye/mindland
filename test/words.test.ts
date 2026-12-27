/**
 * Words and what they lead to in the world. Each row: what he has, what he says, what is true after it, and the most minutes that it takes.
 * A silent fault is an answer that sounds right while the world did another thing or nothing, so each row looks at the world and not only at the answer.
 */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { heap, fire, NATURE, SOURCES, spot, thing } from './home.ts'
import { DRY, his, WET } from './his.ts'
import { forgetStuff, exactly, meant, nameStuff, stuff, STUFF, whichOf, type Have } from '../src/shared/craft.ts'
import { canKeep, cook, potFood, siteFor, type Built } from '../src/shared/made.ts'
import { waterNear } from '../src/shared/land.ts'

type Row = [has: Start, name: string, input: Record<string, unknown> | [action: string, things: string[], on?: string, idea?: string], want: Want, most?: number]
type Start = { paws?: Have; by?: Have; wet?: Have; rack?: Have; fire?: true; food?: number; at?: 'stream'; built?: [string, number][] }
/** paws, by, rack: so many of these are there after it. says, no: what he hears and what he does not. */
type Want = { paws?: Have; by?: Have; rack?: Have; says?: RegExp; no?: RegExp; new?: string | null }

const SPOT = spot(3, 3, 2.2)
const STREAM = (() => { for (const p of [...NATURE, ...SOURCES]) { const [x, z] = 'stand' in p ? p.stand : p.at; if (waterNear(x, z, 1.2)) return [x, z] as const } throw new Error('no water') })()
function bench(t: TestContext, now = DRY) {
  const h = his(t, now), { w, s } = h
  const run = async ([has, name, input, want, most = 60]: Row) => {
    s.built = []; s.heaps = []; s.fires = []; s.items = []; s.taken = {}; s.holding = null; s.pot = null; h.stand(has.at ? STREAM : SPOT); h.holds(has.paws ?? {})
    if (has.food !== undefined) s.body = { ...s.body, food: has.food }
    const [x, z] = [s.x, s.z]
    if (has.by) heap(w, has.by)
    if (has.wet) { heap(w, has.wet, 0.9); s.heaps = s.heaps.map((o, i, all) => (i < all.length - 1 ? o : { ...o, z: z - 0.5 })) }
    let rack: Built | undefined
    if (has.rack) { rack = thing(w, 'drying rack', { x, z: z - 1, turn: 0 }); if (Object.keys(has.rack).length) s.heaps = [...s.heaps, { id: 'hung', x: rack.x, z: rack.z, in: rack.id, has: Object.fromEntries(Object.entries(has.rack).map(([k, n]) => [k, { n, old: 0, wet: 0, air: 0.2 }])) }] }
    if (has.fire) fire(w, 12)
    for (const [what, far] of has.built ?? []) if (what === 'mailbox') s.built = [...s.built, { id: 'mail', what, name: what, x: x + 0.9, z: z + 0.9, turn: 0, craft: 1, at: w.now(), mix: {}, work: 0, left: 0, wear: 0 }]; else thing(w, what as never, { x: x + 0.9, z: z + 0.9, turn: 0 }, what === 'frame' ? { site: 's1' } : what === 'post' ? { site: 's1', side: 'front left' } : {}, far)
    s.built = s.built.map(b => (b.what === 'frame' && b.left > 0 ? { ...b, mix: { ...b.mix, lean: { ...b.mix.lean!, has: 3 } } } : b)) // sticks are still missing in it
    w.changed()
    const before = s.built.length, [action, things, on, idea] = Array.isArray(input) ? input : [], { says, minutes } = await h.act(name, Array.isArray(input) ? { action, things, ...(on && { on }), ...(idea && { idea }) } : input)
    const count = (g: Record<string, { n: number }>[], k: string) => g.reduce((n, o) => n + (o[k]?.n ?? 0), 0), wrong: string[] = []
    const is = (where: string, wants: Have | undefined, g: Record<string, { n: number }>[]) => { for (const [k, n] of Object.entries(wants ?? {})) if (count(g, k) !== n) wrong.push(`${where}: ${count(g, k)} ${k}, and not ${n}`) }
    is('paws', want.paws, [s.carry]); is('ground', want.by, s.heaps.filter(o => !o.in).map(o => o.has)); is('rack', want.rack, s.heaps.filter(o => o.in && o.in === rack?.id).map(o => o.has))
    if (want.says && !want.says.test(says)) wrong.push('he does not hear it'); if (want.no?.test(says)) wrong.push('he hears what is not true')
    if (want.new === null ? s.built.length > before : want.new && !s.built.some(b => b.what === want.new)) wrong.push(`built: ${s.built.map(b => b.what)}`)
    if (minutes > most) wrong.push(`${Math.round(minutes)} minutes`)
    return wrong.length ? `${name} ${JSON.stringify(input)} with ${JSON.stringify(has)}: ${wrong.join('; ')}. "${says}"` : ''
  }
  return { ...h, run, all: async (rows: Row[]) => { const bad: string[] = []; for (const r of rows) { const o = await run(r); if (o) bad.push(o) } assert.deepEqual(bad, []) } }
}

const DENIES = /\bYou have no\b|\bThere (is|are) no\b|\bYou see no\b|\bThere is no "/
const WORDS: Record<string, string[]> = {
  fish: ['fish', 'the fish', '2 fish', 'my fish'], herbs: ['herbs', 'the herbs', '2 bunches of herbs', 'bunch of herbs'], roots: ['roots', '2 roots', 'root'], berries: ['berries', 'the berries'], mushrooms: ['mushrooms', '2 mushrooms'], fruit: ['fruit'], nuts: ['nuts'],
}
test('no tool says that a food is not there while he has it, in each of its states', async t => {
  const h = bench(t), bad: string[] = []
  for (const [base, words] of Object.entries(WORDS)) for (const k of [base, `cooked ${base}`, `dried ${base}`].filter(k => STUFF[k])) for (const word of [...words, 'food']) {
    const paws = { paws: { [k]: 3 } }, by = { by: { [k]: 3 } }
    const tools: [Start, string, Record<string, unknown>][] = [[paws, 'put_down', { what: word }], [paws, 'put_down', { what: word, on: 'ground' }], [paws, 'eat', { what: word }], [by, 'eat', { what: word }], [by, 'gather', { what: word }], [by, 'pick_up', { thing: word }], [paws, 'try', { action: 'throw', things: [word] }], [by, 'try', { action: 'hang', things: [word] }]]
    if (word !== 'food') tools.push([paws, 'look_at', { target: word }], [by, 'look_at', { target: word }])
    for (const [has, name, input] of tools) { const o = await h.run([has, name, input, { no: DENIES }, 120]); if (o) bad.push(o) }
  }
  assert.deepEqual(bad, [])
})
test('a pot of clay is his pot when it is still soft, and also when it is dry', async t => {
  const h = bench(t), rows: Row[] = []
  for (const k of ['soft pot', 'dry pot', 'pot']) for (const word of ['pot', 'the pot', 'clay pot']) rows.push([{ paws: { [k]: 1 } }, 'put_down', { what: word }, { by: { [k]: 1 }, no: DENIES }], [{ paws: { [k]: 1 }, fire: true }, 'put_down', { what: word, on: 'beside the fire' }, { by: { [k]: 1 }, no: DENIES }], [{ paws: { [k]: 1 } }, 'look_at', { target: word }, { no: DENIES }])
  rows.push([{ paws: { 'soft pot': 1 }, fire: true }, 'try', ['burn', ['pot'], 'fire', 'make the pot hard'], { paws: { 'soft pot': 0 }, no: DENIES }, 240], [{ paws: { 'soft pot': 1 } }, 'try', ['dry', ['pot'], 'sun'], { paws: { 'dry pot': 1 } }, 600])
  await h.all(rows)
})
test('a word finds the thing itself, then another state of it, and never another thing', () => {
  const on = (...k: string[]) => (o: string) => k.includes(o)
  assert.equal(whichOf('fish', on('dried fish', 'cooked fish'))!.what, 'cooked fish'); assert.equal(whichOf('fish', on('dried fish', 'fish'))!.what, 'fish'); assert.equal(whichOf('fish', on('dried fish'), on('fish', 'dried fish'))!.what, 'fish')
  assert.equal(exactly('fish trap', on('dried fish')), 'fish trap'); assert.equal(exactly('raw fish', on('dried fish')), 'raw fish'); assert.equal(exactly('dry fish', on('dried fish')), 'dried fish'); assert.equal(exactly('soft pot', on('pot')), 'soft pot')
  nameStuff('~901', { ...stuff('roots'), one: 'potato', many: 'potatoes' }); nameStuff('~902', { ...stuff('roots'), one: 'cooked potato', many: 'cooked potatoes' })
  try { assert.equal(whichOf('2 potatoes', on('~902'))!.what, '~902'); assert.equal(exactly('2 potatoes', on('~902')), '2 cooked potatoes'); assert.equal(whichOf('food', on('~902'))!.what, '~902') } finally { forgetStuff('~901'); forgetStuff('~902') }
})

test('he eats what is in his paws first, then what is fresh, and what he keeps for later only when he names it or has nothing else', async t => {
  const h = bench(t), store = { 'dried herbs': 5, 'dried fish': 2 }
  await h.all([
    [{ paws: { fish: 1 }, rack: store }, 'eat', { what: 'food' }, { paws: { fish: 0 }, rack: store }],
    [{ paws: { 'dried fish': 1 }, by: { berries: 4 }, rack: store }, 'eat', { what: 'food' }, { paws: { 'dried fish': 0 }, by: { berries: 4 }, rack: store }],
    [{ by: { berries: 4, 'cooked fish': 1 }, rack: store }, 'eat', { what: 'food' }, { by: { berries: 4, 'cooked fish': 0 }, rack: store }],
    [{ by: { herbs: 2 }, rack: store }, 'eat', { what: 'herbs' }, { by: { herbs: 0 }, rack: store }],
    [{ rack: store }, 'eat', { what: 'food' }, { rack: store, says: /hang on the drying rack, and you ate nothing of/ }],
    [{ rack: store }, 'eat', { what: 'herbs' }, { rack: store, says: /5 dried bunches of herbs hang on the drying rack/ }],
    [{ rack: store }, 'eat', {}, { rack: store }],
    [{ rack: store }, 'eat', { what: '2 dried bunches of herbs' }, { rack: { 'dried herbs': 3, 'dried fish': 2 } }],
    [{ rack: { 'dried fish': 4 } }, 'eat', { what: 'dried fish' }, { rack: { 'dried fish': 3 } }],
    [{ rack: { 'dried fish': 4 } }, 'eat', { what: 'fish from the rack' }, { rack: { 'dried fish': 3 } }],
    [{ rack: { 'dried fish': 4 }, food: 8 }, 'eat', { what: 'food' }, { rack: { 'dried fish': 3 } }],
    [{ rack: { 'dried fish': 4 }, food: 8 }, 'eat', {}, { rack: { 'dried fish': 3 } }],
    [{ by: { 'dried herbs': 9 }, food: 8 }, 'eat', { what: 'herbs' }, { by: { 'dried herbs': 4 } }],
    [{ paws: { fish: 1, nuts: 3 } }, 'eat', { what: 'nuts and fish' }, { paws: { fish: 0, nuts: 0 } }],
    [{ paws: { nuts: 3 } }, 'eat', { what: 'nuts and fish' }, { paws: { nuts: 0 }, says: /You see no fish here/ }],
    [{}, 'eat', { what: 'a dried fish' }, { says: /There is no dried fish here/ }],
  ])
})
test('dry wood and tinder: the dry ones first, and he hears when they are wet', async t => {
  const h = bench(t, WET)
  await h.all([
    [{ by: { grass: 2 }, wet: { grass: 3 } }, 'gather', { what: 'dry long grass' }, { paws: { grass: 2 }, no: /wet/ }],
    [{ wet: { grass: 3 } }, 'gather', { what: 'dry grass' }, { paws: { grass: 3 }, says: /They are wet/ }],
    [{ wet: { stick: 3 } }, 'gather', { what: 'dry sticks' }, { paws: { stick: 3 }, says: /They are wet/ }],
    [{ wet: { stick: 3 } }, 'gather', { what: 'sticks' }, { paws: { stick: 3 }, no: /wet/ }],
    [{ by: { stick: 3 } }, 'gather', { what: 'firewood' }, { paws: { stick: 3 } }], [{ by: { stick: 3 } }, 'gather', { what: 'dead wood' }, { paws: { stick: 3 } }],
    [{ by: { grass: 3 } }, 'gather', { what: 'tinder' }, { paws: { grass: 3 } }], [{ by: { leaves: 2 } }, 'gather', { what: 'something dry for the fire' }, { paws: { leaves: 2 } }],
  ])
})
test('what hangs dry comes down when he takes it, and one word with "and" means both things', async t => {
  const h = bench(t)
  await h.all([
    [{ rack: { 'dried fish': 2 } }, 'gather', { what: 'dry fish' }, { paws: { 'dried fish': 2 } }], [{ rack: { 'dried fish': 2 } }, 'gather', { what: 'fish' }, { paws: { 'dried fish': 2 } }], [{ rack: { 'dried herbs': 3 } }, 'gather', { what: 'herbs' }, { paws: { 'dried herbs': 3 } }],
    [{ rack: { 'dried fish': 2 } }, 'pick_up', { thing: 'dried fish', how_many: 2 }, { paws: { 'dried fish': 2 } }],
    [{ rack: { fish: 2 } }, 'gather', { what: 'fish' }, { rack: { fish: 2 }, says: /they stay there/ }],
    [{ by: { stick: 3, stone: 2 } }, 'gather', { what: 'sticks and stones' }, { paws: { stick: 3, stone: 2 } }], [{ by: { stick: 3, stone: 2 } }, 'gather', { what: '2 sticks and 1 stone' }, { paws: { stick: 2, stone: 1 } }],
    [{ by: { stick: 3, stone: 2 } }, 'pick_up', { thing: 'the sticks and the stones' }, { paws: { stick: 3, stone: 2 } }], [{ by: { stick: 3 } }, 'gather', { what: 'nuts and sticks' }, { paws: { stick: 3 }, says: /You see no nuts here/ }],
    [{ by: { stick: 3, stone: 2 } }, 'gather', { what: 'sticks or stones' }, { paws: { stick: 3, stone: 0 } }],
  ])
})
test('he lays down what he names, where he names it, and else he hears why not', async t => {
  const h = bench(t)
  await h.all([
    [{ paws: { fish: 2, roots: 3 } }, 'put_down', { what: 'food' }, { by: { fish: 2, roots: 3 } }], [{ paws: { stick: 3 } }, 'put_down', { what: 'wood' }, { by: { stick: 3 } }],
    [{ paws: { stone: 1 }, by: { stick: 3 } }, 'put_down', { what: 'sticks' }, { by: { stick: 3 }, says: /You have no sticks in your paws\. 3 sticks are here beside you already/ }],
    [{ paws: { roots: 3 }, built: [['bed of leaves', 1]] }, 'put_down', { what: '3 roots', on: 'bed of long grass' }, { by: { roots: 3 }, says: /beside the bed of leaves/ }],
    [{ paws: { stick: 4 }, built: [['frame', 0.3]] }, 'put_down', { what: '4 sticks', on: 'row of leaning sticks' }, { paws: { stick: 0 }, by: { stick: 0 }, no: /ground/ }, 400],
    [{ paws: { roots: 2 }, rack: {} }, 'put_down', { what: 'roots', on: 'drying rack' }, { says: /do not dry in the air/ }], [{ paws: { roots: 2 } }, 'try', ['dry', ['roots']], { says: /do not dry in the air/ }],
  ])
})
test('all that he names goes over the fire or into the pot, or he hears what stayed out', async t => {
  const h = bench(t)
  await h.all([
    [{ paws: { fish: 4, roots: 3 }, fire: true }, 'try', ['cook', ['4 fish', '3 roots'], 'fire'], { paws: { fish: 0 }, says: /cooked roots?.*1 root did not go over the fire/ }, 120],
    [{ paws: { fish: 2, herbs: 2 }, fire: true }, 'try', ['cook', ['fish', 'herbs'], 'fire'], { paws: { fish: 0, herbs: 2 }, says: /2 bunches of herbs did not go over the fire/ }, 120],
    [{ paws: { fish: 2, roots: 2, pot: 1 }, fire: true }, 'try', ['put', ['fish', 'roots'], 'pot', 'soup'], { paws: { fish: 0, roots: 0, 'dried fish': 0 }, says: /in the pot, enough/ }, 120],
    [{ paws: { fish: 6, roots: 2, pot: 1 }, fire: true }, 'try', ['cook', ['fish', 'roots'], 'pot', 'soup'], { paws: { fish: 2, roots: 1 }, says: /The pot is full, and 2 fish and 1 root stay outside/ }, 120],
    [{ paws: { fish: 1, grubs: 2, pot: 1 }, fire: true }, 'try', ['cook', ['fish', 'grubs'], 'pot', 'soup'], { paws: { fish: 0, grubs: 2 }, says: /2 grubs stay outside the pot/ }, 120],
    [{ paws: { fish: 2, pot: 1 }, fire: true }, 'try', ['cook', ['pot'], 'fire', 'fish soup'], { paws: { fish: 0 }, says: /in the pot, enough/ }, 120],
    [{ paws: { fish: 2 }, fire: true }, 'try', ['use', ['fire'], 'fish', 'cook the fish'], { paws: { fish: 0, 'cooked fish': 2 } }, 120],
  ])
})
test('field food goes into the pot, and no recipe is saved that an older program cannot read', () => {
  assert.equal(potFood('cooked potato'), 'potatoes'); assert.equal(potFood('onion'), 'onions'); assert.equal(potFood('cabbage'), 'cabbage'); assert.equal(potFood('dried fish'), 'fish'); assert.equal(potFood('grubs'), undefined)
  const dish = cook(['potatoes', 'onions', 'cabbage', 'fish'], 0.5, DRY); assert.match(dish.plain, /soup|stew/); assert(!/undefined|NaN/.test(JSON.stringify(dish))); assert(!canKeep(dish.key)); assert(canKeep(cook(['fish', 'roots'], 0, DRY).key))
})
test('"use" with a thing that is there never begins other work', async t => {
  const h = bench(t)
  await h.all([
    [{ built: [['mailbox', 1]] }, 'try', ['use', ['mailbox'], undefined, 'open it'], { new: null, says: /mailbox is empty/ }, 2], [{ built: [['mailbox', 1]] }, 'try', ['open', ['mailbox']], { new: null, says: /mailbox/ }, 2],
    [{ built: [['fish trap', 1]], by: { reed: 3 } }, 'try', ['use', ['fish trap'], undefined, 'empty the trap'], { new: null, no: /falls to pieces/, by: { reed: 3 } }, 3], [{ built: [['fish trap', 1]] }, 'try', ['use', ['fish trap'], undefined, 'move the trap to deeper water'], { says: /stays where it is/ }, 2],
    [{ paws: { pot: 1 } }, 'try', ['use', ['pot'], 'stream', 'fill the pot with water'], { paws: { pot: 1 }, says: /no water within reach/ }, 2], [{ paws: { pot: 1 }, at: 'stream' }, 'try', ['use', ['pot'], 'stream', 'fill the pot with water'], { paws: { pot: 1 }, says: /pour it out/ }, 3],
    [{ paws: { basket: 1, 'dried fish': 2 } }, 'try', ['use', ['basket'], undefined, 'put the dried fish in the basket'], { says: /2 dried fish are in the basket/ }, 2], [{ rack: { fish: 2 } }, 'try', ['turn', ['fish'], 'drying rack'], { rack: { fish: 2 }, says: /You turn the fish round/ }, 2],
    [{ rack: { fish: 2 } }, 'try', ['use', ['fish'], 'drying rack', 'take the fish down'], { rack: { fish: 0 }, paws: { fish: 2 } }, 3],
  ])
})

test('he goes on with the house by any of its names, and hears that an open post comes before the next one', async t => {
  const h = bench(t), post: Start = { built: [['post', 0.4]], paws: { log: 2, pole: 2 } }
  await h.all([
    ...['house', 'the posts', 'the post', 'my house'].map((thing): Row => [post, 'go_on', { thing, hours: 1 }, { says: /^You went on with the post/ }, 90]),
    ...['a post at the next corner', 'another post for the house'].map((idea): Row => [post, 'try', ['raise', ['1 log'], undefined, idea], { says: /is not done yet, and you go on with it/, new: null }, 400]),
    [{ paws: { stick: 1 } }, 'try', ['dig', ['1 stick'], 'grass here', 'a bare patch of earth for a fire'], { new: null, paws: { stick: 1 } }, 60],
  ])
})

test('a hat is no roof, and leaves over his herbs dry nothing and hang nothing', async t => {
  const h = bench(t)
  for (const idea of ['a hat of ferns that keeps the rain off my head', 'a hat against the rain', 'mittens for the cold rain']) for (const frame of [true, false]) assert(!['cover', 'frame', 'wall'].includes(meant('tie', { fern: 6, vine: 1 }, idea, '', { frame, cover: false, posts: 0, beams: false, wall: false, water: false, tree: false }) ?? ''), idea)
  await h.all(([['spread', ['3 leaves'], 'herbs', 'cover the herbs with leaves'], ['cover', ['herbs'], undefined, 'cover them with leaves so they stay dry'], ['cover', ['the herbs', 'leaves'], undefined, 'keep the rain off the herbs'], ['use', ['leaves'], 'herbs', 'cover them']] as Exclude<Row[2], Record<string, unknown>>[]).map((input): Row => [{ paws: { leaves: 3 }, by: { herbs: 4 } }, 'try', input, { by: { herbs: 4, leaves: 3 }, says: /They slide off/ }, 10]))
})

test('he goes to his trap by each of its names, takes what he left, and names the place where he stands', async t => {
  const h = bench(t), trap: Start = { built: [['fish trap', 1]] }
  await h.all([
    ...['the reed trap', 'trap by the stream', 'my trap in the stream', 'the fish in the trap'].map((target): Row => [trap, 'walk_to', { target }, { says: /to the fish trap|already at the fish trap/ }]),
    [{ by: { roots: 2 } }, 'gather', { what: 'the roots that I left' }, { paws: { roots: 2 }, by: { roots: 0 } }],
    [{}, 'give_name', { thing: 'this place', name: 'Root Hollow' }, { says: /This place is Root Hollow now/ }], [{}, 'give_name', { thing: 'the place where I stand', name: 'Root Hollow' }, { says: /Root Hollow/, no: DENIES }],
  ])
})

test('fish from the rack is that fish, also when he holds another', async t => bench(t).all([[{ paws: { fish: 1 }, rack: { fish: 2 } }, 'eat', { what: 'fish from the rack' }, { paws: { fish: 1 }, rack: { fish: 1 } }]]))
test('grass that he rolls into a rope becomes a rope', async t => bench(t).all([[{ paws: { grass: 4 } }, 'try', ['roll', ['4 bunches of long grass'], undefined, 'roll the grass into a rope'], { paws: { rope: 1 } }, 90]]))
test('the ash is a place: wood lies on it, roots go into it while it is hot, and a fire is no work that ends', async t => {
  const h = bench(t), burns: Start = { fire: true, paws: { roots: 2, stick: 3 } }
  await h.all([
    [burns, 'try', ['dig', ['2 roots'], 'ash', 'bury the roots in the hot ash'], { paws: { roots: 0 }, no: /grass closes/ }, 90],
    [burns, 'put_down', { what: '3 sticks', on: 'ash' }, { paws: { stick: 0 }, says: /fire/ }],
    [burns, 'go_on', { thing: 'the fire', hours: 1 }, { says: /^The fire burns/, no: DENIES }],
  ])
})
