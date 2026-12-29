/** The world says what is there: which of his things fit a work, what is in his paws, his basket and his store, and what a thing is like that he looks at. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { at, fire, shelter, spot, thing } from './home.ts'
import { his, WET } from './his.ts'
import { wants, wantsOf } from '../src/server/begun.ts'
import { knownOf } from '../src/server/matters.ts'
import { presentOf } from '../src/server/present.ts'
import { HOUR } from '../src/shared/clock.ts'
import { fill, form, FORMS, plainOf, stuff, type FormName, type Have } from '../src/shared/craft.ts'
import { outOf } from '../src/shared/made.ts'
import { Matter } from '../src/shared/matter.ts'
import { roofOver } from '../src/shared/store.ts'

test('a work names those of his things that go into it, and what is not there', t => {
  const l = his(t), p = spot(12, 1, 2.2); l.stand(p); l.s.heaps = []
  thing(l.w, 'beams', { x: p[0], z: p[1], turn: 0 }, { mix: fill(form('beams'), { pole: 2 }).mix }, 0.4)
  const line = (has: Have) => { l.holds(has); l.w.changed(); return presentOf(l.w).find(o => /It still takes/.test(o))! }
  assert.match(line({ pole: 2, grass: 6 }), /It still takes poles or logs, and vines, rope or long grass\. You have poles here, and long grass, enough for that\./)
  assert.match(line({ pole: 2 }), /You have poles here, and no vines, rope or long grass\./)
  assert.match(line({ grass: 6 }), /You have long grass here, and no poles or logs\./)
  assert.match(line({ stone: 3 }), /and you have no poles or logs, and no vines, rope or long grass here\./)
})
test('for each work: a kind is named only when it goes into it, and enough is really enough', t => {
  his(t)
  const kinds = ['stick', 'pole', 'log', 'board', 'reed', 'grass', 'fern', 'leaves', 'bark', 'vine', 'rope', 'stone', 'clay', 'flat stone', 'resin', 'roots', 'fish', 'sharp stone']
  for (const what of Object.keys(FORMS) as FormName[]) {
    const f = form(what), needs = Object.entries(f.roles).filter(([, r]) => !r.may && !r.stays)
    for (const some of [kinds, ...kinds.map(k => [k]), ...kinds.map((k, i) => [k, kinds[(i + 5) % kinds.length]!])]) for (const n of [1, 3, 40]) {
      const have = Object.fromEntries(some.map(k => [k, n])), w = wantsOf(what, have), says = wants(what, have)
      for (const o of w.open) for (const k of o.fits) assert(needs.some(([, r]) => r.is(stuff(k)) > 0), `${what} ${k}: ${says}`)
      if (/enough for that/.test(says) && !/not enough/.test(says)) { const { mix } = fill(f, have); for (const [k, r] of needs) assert((mix[k]?.has ?? 0) >= r.need - 1e-6, `${what} ${k}: ${says}`) }
      assert.doesNotMatch(says, /undefined|\d|, ,| {2}| a (?:[^ ]+ of )?(?:sticks|vines)\b/, says)
    }
  }
})
const basket = (l: ReturnType<typeof his>, has: Have, at: readonly [number, number]) => { const id = `h${++l.s.made}`; l.s.heaps = [...l.s.heaps, { id, x: at[0], z: at[1], into: 'basket', has: Object.fromEntries(['basket', ...Object.keys(has)].map(k => [k, { n: has[k] ?? 1, old: 0, wet: 0 }])) }]; return id }
const holds = (l: ReturnType<typeof his>) => Object.fromEntries(Object.entries(l.s.carry).map(([k, b]) => [k, b.n]))

test('"the basket with the leaves, ferns and sticks" is the whole basket, and "the leaves out of the basket" are the leaves', async t => {
  const l = his(t), p = spot(12, 1, 2.2), full = { leaves: 4, fern: 3, stick: 2 }
  for (const [what, off] of [['the basket with the leaves, ferns and sticks', 0.5], ['basket with all in it', 0.5], ['my basket and all that is in it', 0.5], ['the full basket', 0.5], ['basket full of leaves', 2.6]] as const) {
    l.stand(p); l.s.carry = {}; l.s.heaps = []; basket(l, full, [p[0] + off, p[1]])
    const { says } = await l.act('pick_up', { thing: what }); assert.match(says, /You took up the basket, with .* in it\./, `${what}: ${says}`); assert.deepEqual(holds(l), { basket: 1, ...full }); assert.equal(l.s.heaps.length, 0)
  }
  l.stand(p); l.s.carry = {}; l.s.heaps = []; basket(l, full, [p[0] + 0.5, p[1]])
  await l.act('pick_up', { thing: 'the leaves out of the basket' }); assert.deepEqual(holds(l), { leaves: 4 })
  l.stand(p); l.holds({ stone: 5 }); l.s.heaps = []; basket(l, { stone: 9 }, [p[0] + 0.5, p[1]])
  assert.match((await l.act('pick_up', { thing: 'the basket with the stones' })).says, /^The basket is too heavy with all that is in it and with what you carry\. In it: 9 stones\.$/); assert.deepEqual(holds(l), { stone: 5 })
})
test('"the empty basket" and "the basket with the roots" are not the one that only stands nearer', async t => {
  const l = his(t), p = spot(12, 1, 2.2)
  for (const [what, has] of [['the empty basket', { basket: 1 }], ['basket with the herbs', { basket: 1, herbs: 2 }]] as const) {
    l.stand(p); l.s.carry = {}; l.s.heaps = []; basket(l, { roots: 3 }, [p[0] + 0.4, p[1]]); basket(l, {}, [p[0], p[1] + 0.9]); basket(l, { herbs: 2 }, [p[0], p[1] - 1])
    const { says } = await l.act('pick_up', { thing: what }); assert.deepEqual(holds(l), has, says)
  }
})
test('a basket that he puts on or under something keeps its food, or he hears what stays in his paws', async t => {
  const l = his(t), home = shelter(l.w), food = { basket: 1, roots: 5, herbs: 2 }, near = outOf(home, 0, 1.6), rack = thing(l.w, 'drying rack', { ...at(14, 6), turn: 0 }, { mix: fill(form('drying rack'), { stick: 9, vine: 3 }).mix })
  for (const on of ['shelter', 'under the roof of my shelter', 'in the shelter']) for (const what of ['basket', 'the basket with the roots']) {
    l.stand(near); l.s.heaps = []; l.holds(food); const { says } = await l.act('put_down', { what, on })
    assert.match(says, /The basket stands .*under your roof now, with .*5 roots.* in it\./, `${what} ${on}: ${says}`); assert.deepEqual(holds(l), {}); assert.equal(l.s.heaps.length, 1); assert.equal(l.s.heaps[0]!.into, 'basket'); assert.ok(roofOver(l.s.built, l.s.heaps[0]!))
  }
  l.stand([rack.x, rack.z + 0.9]); l.s.heaps = []; l.holds(food); const { says } = await l.act('put_down', { what: 'basket', on: 'drying rack' })
  assert.match(says, /You still hold 5 roots and 2 bunches of herbs\.$/); assert.deepEqual(holds(l), { roots: 5, herbs: 2 })
  l.stand([rack.x, rack.z + 0.9]); l.s.heaps = []; l.holds(food); await l.act('put_down', { what: 'basket', on: 'beside the drying rack' }); assert.equal(l.s.heaps[0]!.into, 'basket'); assert.deepEqual(holds(l), {})
})
test('a basket says if it stands under his roof or in the open, and when the rain falls into it', t => {
  const l = his(t, WET), home = shelter(l.w), [x, z] = outOf(home, 0, 1.4); l.stand([x, z]); l.s.heaps = []
  const id = basket(l, { roots: 3 }, outOf(home, 0.6, 0)); const line = () => l.w.describe().split('\n').find(o => /basket/.test(o))!
  assert.match(line(), /^In a basket that stands there \([^)]*, under your roof\): 3 roots\.( Some of the rain comes through and falls into it\.)?$/); assert.match(l.w.lookAt('basket'), /stands .*under your roof\./)
  l.s.heaps = l.s.heaps.map(h => (h.id === id ? { ...h, x: x + 0.4, z: z + 0.9 } : h)); l.w.changed()
  assert.match(line(), /^In a basket that stands there \([^)]*, in the open\): 3 roots\. The rain falls into it\.$/); assert.match(l.w.lookAt('basket'), /in the open\..* The rain falls into it\./)
})
test('what he lays down near his home, and not under its roof, lies in the open', async t => {
  const l = his(t), home = shelter(l.w); l.stand(outOf(home, 0, 3)); l.s.heaps = []; l.holds({ herbs: 3 })
  assert.match((await l.act('put_down', { what: 'herbs' })).says, /lie on the ground beside you now, in the open\./)
})
test('when his paws are full he hears what is in them, and what takes both paws', async t => {
  const l = his(t), p = spot(12, 1, 2.2); l.stand(p); l.s.heaps = [{ id: 'h900', x: p[0] + 0.5, z: p[1], has: { log: { n: 1, old: 0, wet: 0 }, herbs: { n: 3, old: 0, wet: 0 } } }]; l.holds({ log: 1, stone: 2 })
  assert.match((await l.act('pick_up', { thing: 'log' })).says, /^Your paws are full\. You hold 1 log and 2 stones\. 1 log is too much on top of it\.$/)
  l.holds({}); l.s.built = [...l.s.built, { ...thing(l.w, 'chair', { x: p[0], z: p[1], turn: 0 }), held: true as const }].slice(-1); l.s.holding = l.s.built[0]!.id
  assert.match((await l.act('gather', { what: 'herbs' })).says, /^Your paws are full\. You hold the chair\. The chair takes both paws\.$/)
})
test('what his herbs are worth against the best that he ate, once until it changes', t => {
  const l = his(t), p = spot(12, 1, 2.2), WORTH = /All the herbs here together fill you [a-z ]+\./; l.stand(p)
  const look = (n: number) => { l.s.heaps = [{ id: 'h900', x: p[0] + 0.5, z: p[1], has: { herbs: { n, old: 0, wet: 0 } } }]; l.w.changed(); const says = WORTH.exec([l.w.describe()].join())?.[0]; l.w.told(); return says }
  assert.equal(look(8), undefined, 'he ate nothing yet')
  l.s.known = { ...l.s.known, 'well herbs': 1, 'well cooked fish': 1 }
  assert.equal(look(4), 'All the herbs here together fill you far less than one cooked fish.'); assert.equal(look(4), undefined)
  assert.equal(look(8), 'All the herbs here together fill you less than one cooked fish.'); assert.equal(look(9), undefined); assert.match(look(14)!, /about as much as one cooked fish/); assert.equal(look(60), undefined)
})
test('cooked roots do not keep as long as raw ones: he hears it when he cooks them, and not each time', async t => {
  const l = his(t), p = spot(12, 1, 2.2), SOON = /Cooked roots do not stay good as long as raw ones\./; l.stand(p); l.s.heaps = []; fire(l.w, 90)
  const cook = async (k: string) => { l.stand(p); l.holds({ [k]: 2 }); return (await l.act('try', { action: 'cook', things: [`2 ${k}`], idea: 'a warm meal', on: 'fire' })).says }
  assert.doesNotMatch(await cook('fish'), /stay good/); assert.match(await cook('roots'), SOON); assert.doesNotMatch(await cook('roots'), SOON)
})
test('each answer about an empty trap says that there are holes in it', async t => {
  const l = his(t), p = spot(12, 1, 2.2); l.stand(p); l.s.heaps = []
  const b = thing(l.w, 'fish trap', { x: p[0] + 0.8, z: p[1], turn: 0 }), torn = (wear: number) => { l.s.built = l.s.built.map(o => (o.id === b.id ? { ...o, wear } : o)); l.w.changed() }
  const all = async () => { l.stand(p); return [presentOf(l.w).find(o => /trap/.test(o))!, l.w.lookAt('fish trap'), (await l.act('gather', { what: 'fish' })).says, (await l.act('eat', { what: 'fish' })).says] }
  torn(0.1); for (const says of await all()) assert.doesNotMatch(says, /holes/)
  torn(0.7); for (const says of await all()) assert.match(says, /large holes in it/)
  torn(0.95); for (const says of await all()) { assert.match(says, /large holes in it/); assert.match(says, /a fish swims out through/i) }
})
test('a log in the fire is another thing than a stick, and he hears it once', async t => {
  const l = his(t), p = spot(12, 1, 2.2); l.stand(p); l.s.heaps = []; fire(l.w, 3)
  const put = async (k: string) => { l.stand(p); l.holds({ [k]: k === 'stick' ? 3 : 1 }); return (await l.act('put_down', { what: k, on: 'fire' })).says }
  assert.match(await put('stick'), /3 sticks went into the fire\. It grows\. The sticks are thin, and the flames eat them quickly\./); assert.doesNotMatch(await put('stick'), /thin/)
  assert.match(await put('pole'), /The pole is thicker than a stick, and it lasts longer in the flames\./); assert.match(await put('log'), /The log is thick, and the flames eat it slowly\./)
})
test('charcoal in cold ash is named, and with the words of the line he takes it', async t => {
  const l = his(t), p = spot(12, 1, 2.2), LIES = /Pieces of charcoal lie in it\./, ash = (off: number, ago: number, coal: number) => { l.stand(p); l.s.carry = {}; l.s.heaps = []; l.s.fires = [{ id: 'f900', x: p[0] + off, z: p[1], until: l.w.now() - ago * HOUR, ...(coal && { coal }) }]; l.w.changed() }
  for (const ago of [1, 20]) { ash(0.8, ago, 6); assert.match(l.w.describe(), LIES); assert.match(l.w.lookAt('ash'), LIES); ash(0.8, ago, 0); assert.doesNotMatch(l.w.describe() + l.w.lookAt('ash'), /charcoal/) }
  ash(0.8, -2, 6); assert.doesNotMatch(l.w.describe(), /charcoal/, 'it burns')
  for (const off of [0.8, 5]) for (const [act, name] of [['pick_up', 'thing'], ['gather', 'what']] as const) for (const what of ['charcoal', 'pieces of charcoal', 'the charcoal in the cold ash', 'charcoal from the ash']) {
    ash(off, 20, 6); const { says } = await l.act(act, { [name]: what }); assert.ok((l.s.carry.charcoal?.n ?? 0) > 0, `${act} ${what} ${off}: ${says}`)
  }
})
test('from some steps away he sees what hangs on his rack, and that the fire burns', async t => {
  const l = his(t), p = spot(12, 1, 2.2), b = thing(l.w, 'drying rack', { x: p[0] + 5, z: p[1], turn: 0 }, { mix: fill(form('drying rack'), { stick: 9, vine: 3 }).mix })
  l.stand(p); l.s.heaps = [{ id: 'h900', x: b.x, z: b.z, in: b.id, has: { herbs: { n: 4, old: 0, wet: 0 }, fern: { n: 3, old: 0, wet: 0 } } }, { id: 'h901', x: b.x, z: b.z + 0.8, has: { roots: { n: 2, old: 0, wet: 0 } } }]; l.w.changed()
  for (const what of ['drying rack', 'the rack', 'my drying rack']) assert.match(l.w.lookAt(what), /4 bunches of herbs/, what); assert.match(l.w.lookAt('drying rack'), /3 ferns \(dry\)/); assert.match((await l.act('look_at', { target: 'drying rack' })).says, /4 bunches of herbs/)
  for (const off of [0.8, 5, 8]) { l.stand(p); l.s.fires = [{ id: 'f900', x: p[0], z: p[1] + off, until: l.w.now() + 3 * HOUR }]; l.w.changed(); for (const what of ['fire', 'the fire']) assert.match(l.w.lookAt(what), /The fire burns/, `${what} ${off}`) }
})
test('dry ferns are dry, and nothing in the words reads as wet', t => {
  const l = his(t), p = spot(12, 1, 2.2), look = (wet: number, k = 'fern') => { l.stand(p); l.s.heaps = []; l.s.carry = { [k]: { n: 3, old: 0, wet } }; return l.w.lookAt(plainOf(k)) }
  assert.match(look(0), /It is dry\./); assert.doesNotMatch(look(0), /water|wet/); assert.match(look(0.8), /It is wet now\./); assert.doesNotMatch(look(0.8), /dry/); assert.doesNotMatch(look(0.25), /dry|is wet/); assert.match(look(0, 'grass'), /dry/); assert.doesNotMatch(look(0, 'roots'), /It is dry/)
})
test('what he made with his own paws is not told as a lump that something became', () => {
  const m = new Matter(), stiff = { kg: 1, hard: 0.6 } as never
  const tray = m.add({ ...(stiff as object), is: 'a stiff tray', shape: 'lump', depth: 1, of: ['stick'], law: 'own' } as never, 1)!, glass = m.add({ ...(stiff as object), is: 'glass', shape: 'lump', depth: 1, of: ['stick'], law: 'some law' } as never, 2)!
  assert.equal(knownOf({ stick: 2, [tray.id]: 1 }, [], m).length, 1, 'only what came of it in another way'); assert.deepEqual(knownOf({ [tray.id]: 1 }, [], m), []); assert.equal(knownOf({ [glass.id]: 1 }, [], m).length, 1)
})
test('"under the cover" and "under the shelter roof" are under his roof', async t => {
  const l = his(t), home = shelter(l.w)
  for (const on of ['under the cover of my shelter', 'under the cover', 'under the shelter roof', "under my shelter's roof"]) {
    l.stand(outOf(home, 0, 1.6)); l.s.heaps = []; l.holds({ basket: 1, roots: 5 }); const { says } = await l.act('put_down', { what: 'basket', on })
    assert.match(says, /under your roof now, with 5 roots in it\./, `${on}: ${says}`); assert.ok(roofOver(l.s.built, l.s.heaps[0]!), on)
  }
})
test('his words for a basket count when he fills it and when he looks at it', async t => {
  const l = his(t), p = spot(12, 1, 2.2), set = () => { l.stand(p); l.s.heaps = []; basket(l, { roots: 3 }, [p[0] + 0.4, p[1]]); return basket(l, {}, [p[0], p[1] + 0.9]) }
  const empty = set(); l.holds({ herbs: 2 }); await l.act('put_down', { what: 'herbs', on: 'in the empty basket' }); assert.equal(l.s.heaps.find(h => h.id === empty)!.has.herbs?.n, 2)
  set(); l.holds({}); assert.match(l.w.lookAt('the empty basket'), /It is empty\./); assert.match(l.w.lookAt('basket'), /3 roots/)
})
test('"a basket of leaves" is an amount of leaves, when no basket with leaves stands there', async t => {
  const l = his(t), p = spot(12, 1, 2.2)
  for (const what of ['a basket of leaves', 'a basket full of leaves']) for (const has of [undefined, {}, { leaves: 2 }] as (Have | undefined)[]) {
    l.stand(p); l.s.carry = {}; l.s.heaps = [{ id: 'h900', x: p[0] + 0.5, z: p[1], has: { leaves: { n: 4, old: 0, wet: 0 } } }]; if (has) basket(l, has, [p[0], p[1] + 0.9])
    const { says } = await l.act('gather', { what }); if (has?.leaves) assert.deepEqual(holds(l), { basket: 1, leaves: 2 }, says); else { assert.deepEqual(Object.keys(holds(l)), ['leaves'], `${what}: ${says}`); assert.match(says, /leaves that lay there/) }
  }
})
test('"the full basket" is not an empty one that stands nearer', async t => {
  const l = his(t), p = spot(12, 1, 2.2)
  for (const thing of ['the full basket', 'the basket with all that is in it', 'the basket and everything in it']) {
    l.stand(p); l.s.carry = {}; l.s.heaps = []; basket(l, {}, [p[0] + 0.4, p[1]]); basket(l, { roots: 3 }, [p[0], p[1] + 0.9])
    const { says } = await l.act('pick_up', { thing }); assert.deepEqual(holds(l), { basket: 1, roots: 3 }, `${thing}: ${says}`)
  }
})
test('he walks to the basket that he names, and not to the nearest one', async t => {
  const l = his(t), p = spot(12, 1, 2.2)
  for (const [name, arg] of [['pick_up', 'thing'], ['gather', 'what']] as const) for (const [what, has] of [['the empty basket', { basket: 1 }], ['the basket with the herbs', { basket: 1, herbs: 2 }]] as const) {
    l.stand(p); l.s.carry = {}; l.s.heaps = []; basket(l, { roots: 3 }, [p[0] + 4, p[1]]); basket(l, {}, [p[0], p[1] + 7]); basket(l, { herbs: 2 }, [p[0], p[1] - 7])
    const { says } = await l.act(name, { [arg]: what }); assert.deepEqual(holds(l), has, `${name} ${what}: ${says}`)
  }
})
