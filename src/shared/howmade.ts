/**
 * How each thing is made, for a person who looks. He never gets anything of this: he must find it out by himself, and test/howmade.test.ts asks that no file of the server reads it.
 * What fits, how many pieces and how long comes from the rules themselves (craft.ts, gets.ts), so this list cannot get old. Here are only the plain words for it.
 * What he can do now follows from what every window has: his things, and the places that he has seen.
 */
import { OVER } from './clothes.ts'
import { fill, form, FORM_NAMES, goodness, plainOf, some, spark, STUFF, stuff, type Form, type FormName, type Have, type Mix, type Role } from './craft.ts'
import { hoursOf, isDown, tooBig } from './felled.ts'
import { AIR, BARK, BRANCHES, CLAY, COAL, COOKS, DEAD, EDGES, LIGHT, sure } from './gets.ts'
import { treesNear } from './land.ts'
import { done, FOOD, homesOf, inPot, partOf, roofed, type Built } from './made.ts'
import { MATERIALS } from './nature.ts'
import { isOwn, madeWords, partsIn } from './own.ts'
import { isPegs } from './pegs.ts'
import { stackWords } from './stack.ts'
import { knownSources, knownWater, RUNS } from './seen.ts'
import type { State } from './state.ts'

export const GROUPS = { shelter: 'Shelter', tools: 'Tools and small things', things: 'Things that stand', house: 'House', cloth: 'To wear and to sleep under', nature: 'From trees, fire and air', own: 'What he invented himself' } as const
export type Group = keyof typeof GROUPS
/** made: it is there. can: all parts are there or he knows where they lie. seldom: the same, but this material mostly goes wrong. missing: a part is not there. */
export type Now = 'made' | 'can' | 'seldom' | 'missing'
/** One material for a part. n: so many pieces of it are enough. best: nothing is much better. */
export type Fit = { key: string; name: string; n: number; best: boolean }
/** point: 0 nothing of it, 1 too little, 2 enough. of: the card of something that must stand there first. more: so many others fit too. */
export type Part = { name: string; point: 0 | 1 | 2; pieces: string; fits: Fit[]; more: number; may?: true; of?: string }
export type Card = { key: string; name: string; group: Group; hours?: [least: number, most: number]; now: Now; parts: Part[]; says: string[]; gives: string[] }
/** One material: has it, a place for it, and the cards of what gives it. */
export type Source = { key: string; name: string; now: 'has' | 'place' | 'none'; says: string[]; ways: string[] }

// ---- the words

/** A role has the same name in each form, if the form does not say it in another way. */
const ROLES: Record<string, string> = {
  lace: 'To tie it', legs: 'Legs', top: 'Top', head: 'Head', handle: 'Handle', point: 'Point', shaft: 'Shaft', weave: 'To weave', fibre: 'To twist', core: 'Stone to break', hammer: 'Stone to hit with', wood: 'Wood', edge: 'An edge that cuts', strands: 'To pull thin strands from', threads: 'Threads', cloth: 'Cloth', seam: 'To sew it', soft: 'Something soft', clay: 'Clay', berries: 'Berries',
  ridge: 'Long top pole', lean: 'Leaning sticks', cover: 'Cover against the rain', post: 'Post', long: 'Long wood', leaf: 'The door itself', step: 'Steps', floor: 'Floor', rafters: 'Sticks under the cover', body: 'Body', fill: 'Clay for the gaps', frame: 'Frame', sides: 'Sides', line: 'Line', lid: 'Lid', posts: 'Posts', screen: 'Screen round it', light: 'What burns', bells: 'Stones that ring', seat: 'Seat', rope: 'Ropes', stones: 'Ring of stones', seal: 'To close the gaps',
}
type Words = { name: string; roles?: Record<string, string>; note?: string }
export const WORDS: Record<Exclude<FormName, 'own'>, Words> = {
  frame: { name: 'Shelter: leaning sticks', note: 'A tree or a rock can take the place of the top pole.' }, cover: { name: 'Shelter: cover' },
  'sharp stone': { name: 'Sharp stone' }, 'stone axe': { name: 'Stone axe' }, 'digging stick': { name: 'Digging stick', roles: { edge: 'Something hard for the point' } }, spear: { name: 'Spear' }, rope: { name: 'Rope' }, basket: { name: 'Basket' }, board: { name: 'Boards' }, shavings: { name: 'Wood shavings', note: 'A pole gives them some times before it is used up.' }, 'soft pot': { name: 'Soft pot of clay', note: 'It must dry and go into the fire before it holds water.' }, 'berry colour': { name: 'Berry colour' },
  thread: { name: 'Thread' }, cloth: { name: 'Cloth' }, 'cloth blanket': { name: 'Blanket of cloth' }, 'cloth cloak': { name: 'Cloak of cloth' }, 'woven blanket': { name: 'Woven blanket' }, 'woven cloak': { name: 'Woven cloak' }, pillow: { name: 'Pillow' },
  post: { name: 'House: post', note: 'A house needs one at each corner. A digging stick makes the work faster.' }, beams: { name: 'House: beams' }, roof: { name: 'House: one side of the roof', note: 'A roof has two sides.' }, wall: { name: 'House: wall', roles: { body: 'Wall' }, note: 'A house has four walls. Clay in the gaps keeps more wind out.' }, floor: { name: 'House: floor' }, door: { name: 'House: door' }, steps: { name: 'House: steps' },
  bed: { name: 'Bed', roles: { frame: 'Frame', soft: 'Something soft on top' } }, 'bed of leaves': { name: 'Bed of leaves, or a mat' }, table: { name: 'Table' }, chair: { name: 'Chair' }, bench: { name: 'Bench' }, workbench: { name: 'Workbench', note: 'Beside it he works faster.' }, shelf: { name: 'Shelf' }, box: { name: 'Box' }, 'drying rack': { name: 'Drying rack', note: 'What hangs on it dries by itself in the sun and the wind.' }, line: { name: 'Line for hanging things' }, 'cold pit': { name: 'Cold pit', note: 'Food stays fresh longer in it.' }, storehouse: { name: 'Storehouse', roles: { cover: 'Roof' } },
  'fish trap': { name: 'Fish trap' }, fence: { name: 'Fence' }, latrine: { name: 'Toilet', note: 'It is a deep hole. The screen can come later.' }, 'garden bed': { name: 'Garden bed', note: 'He opens the ground with his paws. A digging stick makes the work faster.' }, 'drawing board': { name: 'Drawing board' }, sign: { name: 'Sign' }, 'bird house': { name: 'Bird house', roles: { post: 'Pole that it stands on' } }, 'flower box': { name: 'Flower box' }, lantern: { name: 'Lantern', roles: { post: 'Pole' } }, 'wind chime': { name: 'Wind chime', roles: { post: 'Pole' } }, swing: { name: 'Swing', note: 'It hangs on a strong branch of a tree.' }, bridge: { name: 'Bridge' }, 'stone basin': { name: 'Stone basin', note: 'The rain fills it.' }, figure: { name: 'Figure, tower or ring of stones', roles: { body: 'Anything that holds together' } },
}
/** The name of a role for a person. Without words here it is the name in the code: the test does not let that happen. */
export const roleName = (what: FormName, role: string): string | undefined => (WORDS as Record<string, Words | undefined>)[what]?.roles?.[role] ?? ROLES[role]

// ---- what else he makes

/** Something that must be there first and is no material. of: the card that says how he gets it. */
type First = { name: string; of?: string; lacks: string; ok: (r: Round) => boolean }
type Recipe = { key: string; name: string; group: Group; hours?: [number, number]; roles: Record<string, Role>; words: (role: string) => string; note?: string; gives: string[]; first: First[]; there: (r: Round) => boolean; luck?: (mix: Mix, tool?: string) => number; ok?: (all: Have) => boolean }
/** What is true now. deep: he dug a deep hole. */
type Round = { s: State; now: number; deep: boolean; has: Have; all: Have }

const whole = (s: State, what: FormName) => s.built.filter(b => b.what === what && b.left <= 0)
const inHouse = (r: Round, f: (part: (what: FormName, side?: Built['side']) => number, posts: number) => boolean) => homesOf(r.s.built).some(h => h.kind === 'house' && f((what, side) => { const p = partOf(h, what, side); return p ? done(p) : 0 }, h.parts.filter(p => p.what === 'post' && p.left <= 0).length))
const FIRE: First = { name: 'A fire that burns', of: 'fire', lacks: 'No fire burns now.', ok: r => r.s.fires.some(f => f.until > r.now) }
const POSTS: First = { name: 'A post at each corner', of: 'post', lacks: 'First he must set posts at the four corners.', ok: r => inHouse(r, (_, posts) => posts >= 4) }
/** What must stand or be there before the work, by the form. The world asks for the same in trying.ts. */
const FIRST: Partial<Record<FormName, First[]>> = {
  cover: [{ name: 'Leaning sticks', of: 'frame', lacks: 'First the leaning sticks must stand.', ok: r => r.s.built.some(b => b.what === 'frame' && done(b) >= 0.5) }],
  beams: [POSTS], roof: [{ name: 'Beams on the posts', of: 'beams', lacks: 'First the beams must lie on the posts.', ok: r => inHouse(r, part => part('beams') >= 1) }],
  wall: [{ name: 'Posts at both ends', of: 'post', lacks: 'First he must set posts at both ends of it. Only a wall of logs or stones stands without them.', ok: r => inHouse(r, (_, posts) => posts >= 2) }],
  door: [{ name: 'Front wall', of: 'wall', lacks: 'First the front wall must stand.', ok: r => inHouse(r, part => part('wall', 'front') >= 0.8) }], steps: [{ name: 'A house', of: 'post', lacks: 'First he must begin a house.', ok: r => inHouse(r, () => true) }],
  line: [{ name: 'A roof over it', of: 'cover', lacks: 'He has no roof under which it can hang.', ok: r => homesOf(r.s.built).some(roofed) }], 'cold pit': [{ name: 'A deep hole in the ground', lacks: 'He has not dug a deep hole.', ok: r => r.deep }],
  'fish trap': [{ name: 'Water', lacks: 'He knows no place with water.', ok: r => knownWater(r.s).length > 0 }], bridge: [{ name: 'A river or a stream', lacks: 'He knows no river and no stream.', ok: r => Object.values(r.s.seen.places).some(k => RUNS.has(k.what)) }],
}
/** So many of them make one house. */
const SIDES: Partial<Record<FormName, number>> = { post: 4, wall: 4, roof: 2 }

const KEY = new Map(Object.entries(STUFF).map(([k, s]) => [s, k]))
const by = (is: (key: string) => number): Role => ({ need: 1, is: s => is(KEY.get(s) ?? ''), miss: '' }), one = (...keys: string[]) => by(k => Number(keys.includes(k))), tool = (r: Role): Role => ({ ...r, stays: true }), sharp = tool({ need: 1, is: s => s.sharp ?? 0, miss: '' })
const gives = (h: Have) => or(Object.entries(h).map(([k, n]) => some(n, k)), 'and'), cooks = (how: 'cooked' | 'dried') => Object.keys(STUFF).filter(k => k.startsWith(`${how} `)), raw = (how: 'cooked' | 'dried') => by(k => Number(`${how} ${k}` in STUFF))
const cutAt = (r: Round, end: RegExp) => Object.keys(r.s.trees).some(k => end.test(k)), extra = (key: string, name: string, words: Record<string, string>, o: Partial<Recipe>): Recipe => ({ key, name, group: 'nature', roles: {}, words: k => words[k] ?? k, gives: [key], first: [], there: r => !!r.has[key], ...o })
/** What he gets without a form: the numbers are in gets.ts and felled.ts, and the work is in trying.ts, woodwork.ts and felling.ts. */
const EXTRA: Recipe[] = [
  extra('dead branches', 'Dry sticks from a tree', {}, { hours: [DEAD.hours, DEAD.hours], gives: Object.keys(DEAD.good), there: r => cutAt(r, / dead$/), note: `He breaks dead branches off with his bare paws: ${gives(DEAD.good)} each time.` }),
  extra('branches', 'Branches from a tree', { edge: 'An edge that cuts' }, { hours: [BRANCHES.axe.hours, BRANCHES.edge.hours], roles: { edge: sharp }, gives: Object.keys({ ...BRANCHES.axe.good, ...BRANCHES.edge.good }), there: r => cutAt(r, /\d$/), note: `A stone axe gives ${gives(BRANCHES.axe.good)}. A small edge gives ${gives(BRANCHES.edge.good)}.` }),
  extra('bark of a tree', 'Bark from a tree', { edge: 'An edge that cuts' }, { hours: [BARK.axe.hours, BARK.edge.hours], roles: { edge: sharp }, gives: ['bark'], there: r => cutAt(r, / bark$/), note: `A stone axe gives ${gives(BARK.axe.good)}. A small edge gives ${gives(BARK.edge.good)}.` }),
  extra('tree', 'A whole tree cut down', { axe: 'Axe' }, { roles: { axe: tool(one('stone axe', 'axe head')) }, gives: ['log', 'pole', 'stick', 'bark'], there: r => !!r.s.woods?.some(isDown), note: 'It gives logs, poles, sticks and bark. The thickest trees are too much for him.' }),
  extra('fire', 'Fire', { hot: 'To make it hot', fine: 'Something fine that catches it', wood: 'Wood that burns on' }, {
    hours: [LIGHT.lit, LIGHT.tried], gives: [], there: FIRE.ok, ok: all => (['hit', 'rub'] as const).some(act => spark(all, act, 1, 0, 0, 0).luck > 0), note: 'He rubs wood on wood, or hits a dark smooth stone with another stone. All of it must be dry. The first tries seldom work.',
    roles: { hot: { need: 2, is: s => ((s.hard ?? 0) >= 1 && !s.tool ? 0.75 : s.long && (s.stiff ?? 0) > 0.5 ? 0.45 : 0), counts: s => (s.hard ? 2 : 1), miss: '' }, fine: { need: 1, is: s => (s.long ? 0 : s.tinder ?? 0), miss: '' }, wood: { need: 1, is: s => ((s.fuel ?? 0) >= 0.3 && !s.tinder ? Math.min(1, s.fuel!) : 0), miss: '' } },
  }),
  extra('charcoal', 'Charcoal', {}, { first: [{ ...FIRE, name: 'A large fire', ok: r => FIRE.ok(r) || r.s.fires.some(f => f.coal) }], note: `It lies in the ash when the fire is out. All the wood of one time must burn for about ${say(COAL.from)} hours or more.` }),
  extra('dry pot', 'Dry pot of clay', { pot: 'Pot' }, { hours: [CLAY.dries, CLAY.dries], roles: { pot: one('soft pot') }, note: 'It dries in the air. Rain makes it soft again.' }),
  extra('pot', 'Hard pot of clay', { pot: 'Pot' }, { hours: [CLAY.burns, CLAY.burns], roles: { pot: by(k => (CLAY.luck as Record<string, number>)[k] ?? 0) }, first: [FIRE], luck: mix => mix.pot?.fit ?? 1, note: 'A pot that is still wet often breaks in the fire.' }),
  extra('cooked', 'Food over the fire', { food: 'Food' }, { hours: [COOKS.one + COOKS.each, COOKS.one + 6 * COOKS.each], roles: { food: raw('cooked') }, first: [FIRE], gives: cooks('cooked'), there: r => cooks('cooked').some(k => r.has[k]) }),
  extra('meal', 'Meal from the pot', { pot: 'Pot', food: 'Food' }, { hours: [COOKS.pot, COOKS.pot], roles: { pot: tool(one('pot')), food: by(k => Number((FOOD as readonly string[]).includes(k))) }, first: [FIRE], gives: [], there: r => !!inPot(r.s.pot, r.now), note: 'Up to five pieces go into it. Each mix has its own taste.' }),
  extra('dried', 'Food that dries', { food: 'Food' }, { hours: [AIR.smoke + AIR.each, AIR.sun + 12 * AIR.each], roles: { food: raw('dried') }, gives: cooks('dried'), there: r => cooks('dried').some(k => r.has[k]), note: 'It dries in the sun and the wind, and faster in the smoke of a fire. It keeps for very long.' }),
]
function ofForm(what: FormName): Recipe {
  const f = form(what), w = (WORDS as Record<string, Words | undefined>)[what], stands = !f.good
  return {
    key: what, name: w?.name ?? what, group: f.part ?? (OVER[what] || what === 'pillow' || what === 'thread' || what === 'cloth' ? 'cloth' : stands ? 'things' : 'tools'), hours: [f.hours, f.hours], roles: f.roles, words: k => roleName(what, k) ?? k, ...(w?.note && { note: w.note }),
    gives: stands ? [] : [what], first: FIRST[what] ?? [], there: r => (stands ? whole(r.s, what).length >= (SIDES[what] ?? 1) : !!r.has[what]), luck: (mix, t) => sure(what, goodness(f, mix), what === 'board' && !!t && EDGES.includes(t), 0),
  }
}
/** All that has a recipe. Only his own ideas have none, so "own" is not here. */
export const recipes = (): Recipe[] => [...FORM_NAMES.filter(n => n !== 'own').map(ofForm), ...EXTRA]

// ---- now

function say(n: number): string { return String(Math.round(n * 10) / 10) }
export function or(a: string[], word = 'or'): string { return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${word} ${a.at(-1)}` }
const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), are = (names: string[]) => (names.length > 1 || (/[^s]s$/.test(names[0] ?? '') && !/grass$/.test(names[0]!)) ? 'are' : 'is')
const GOOD = 0.85, SHOWN = 8, OFTEN = 0.5 // from this on a material is one of the best, so many are named, and what goes wrong more often than this seldom works
const add = (to: Have, what: string, n: number) => { if (n > 0) to[what] = (to[what] ?? 0) + n }
const needs = (roles: Record<string, Role>) => Object.entries(roles).filter(([, r]) => !r.may)

/** What fits into a role, the best first. */
function fitsOf(r: Role): { fits: Fit[]; more: number; pieces: string } {
  const all = Object.keys(STUFF).map(key => ({ key, is: r.is(stuff(key)) })).filter(o => o.is > 0).sort((a, b) => b.is - a.is), top = all[0]?.is ?? 0
  const list = all.map(({ key, is }): Fit => ({ key, name: plainOf(key), n: Math.ceil(r.need / (r.counts?.(stuff(key)) ?? 1) - 1e-9), best: is >= GOOD || is === top })), shown = list.slice(0, SHOWN), n = shown.map(f => f.n), least = Math.min(...n), most = Math.max(...n)
  return { fits: shown, more: list.length - shown.length, pieces: !n.length ? '' : least === most ? `${least}` : `${least} to ${most}` }
}

/** All cards and all materials, as they are for him at this moment. deep: he has dug a deep hole. */
export function howMade(s: State, now: number, deep = false): { cards: Card[]; source: (key: string) => Source } {
  const has: Have = {}, all: Have = {}, list = recipes()
  for (const g of [s.carry, ...s.heaps.filter(h => !h.id.startsWith('w') || Math.hypot(h.x - s.x, h.z - s.z) < 14).map(h => h.has)]) for (const [k, b] of Object.entries(g)) add(has, k, b.n) // what the water took lies where he did not put it
  if (s.wears) add(has, s.wears.what, 1)
  Object.assign(all, has)
  const places = new Set<string>()
  for (const o of knownSources(s)) { const n = s.seen.things[o.id]!; if (n > 0) { add(all, o.what, n); places.add(o.what) } }
  const round: Round = { s, now, deep, has, all }, wearing = s.wears && !s.carry[s.wears.what]
  const trees = treesNear(s.x, s.z, 60).filter(t => !tooBig(t)).map(hoursOf)

  /** The points of a recipe with what is there. */
  const look = (r: Recipe, with_: Have, into: Mix = {}) => { const { mix, tool } = fill({ roles: r.roles } as Form, with_, into); return { mix, tool, point: (k: string): 0 | 1 | 2 => (r.roles[k]!.stays ? (tool && r.roles[k]!.is(stuff(tool)) > 0 ? 2 : 0) : (mix[k]?.has ?? 0) >= r.roles[k]!.need - 1e-6 ? 2 : mix[k]?.has ? 1 : 0) } }
  const begunOf = (r: Recipe) => (r.group === 'nature' ? undefined : s.built.filter(b => b.what === r.key && b.left > 0).sort((a, b) => done(b) - done(a))[0])
  const stateOf = (r: Recipe): Now => {
    if (r.there(round)) return 'made'
    const { mix, tool, point } = look(r, all, begunOf(r)?.mix)
    return needs(r.roles).some(([k]) => point(k) < 2) || r.first.some(f => !f.ok(round)) || (r.ok && !r.ok(all)) ? 'missing' : r.luck && r.luck(mix, tool) < OFTEN ? 'seldom' : 'can'
  }
  const states = new Map(list.map(r => [r.key, stateOf(r)]))
  /** Can he get this material now by work, from all that he has and knows? */
  const ways = (key: string) => list.filter(r => r.gives.includes(key)), gets = (key: string) => ways(key).some(r => {
    if (r.gives.length > 1 && r.roles.food && !all[key.replace(/^(cooked|dried) /, '')]) return false // to dry berries he needs berries, and not any food
    const now = states.get(r.key); return now === 'can' || (now === 'made' && needs(r.roles).every(([k]) => look(r, all).point(k) === 2) && r.first.every(f => f.ok(round))) })

  /** Why a part is not there: which places he does not know, and what he must make first. */
  function lacks(r: Recipe, k: string, name: string, point: number, mix: Mix): string {
    const { fits } = fitsOf(r.roles[k]!)
    if (point === 1) return `${name}: this is too little. He has or knows about ${Math.max(1, Math.round((100 * mix[k]!.has) / r.roles[k]!.need))} % of it.`
    const lie = fits.filter(f => (MATERIALS as readonly string[]).includes(f.key) && !gets(f.key)).map(f => f.name), can = fits.filter(f => gets(f.key)).map(f => f.name), make = fits.filter(f => !(MATERIALS as readonly string[]).includes(f.key) && !gets(f.key) && ways(f.key).length).map(f => f.name)
    return `${name}: ${[can.length && `he can get ${or(can)} now with some work`, lie.length && `he knows no place near him with ${or(lie)}`, !can.length && make.length && `${or(make)} he must make first`].filter(Boolean).map((t, i) => (i ? big(t as string) : t)).join('. ')}.`
  }
  function card(r: Recipe): Card {
    const begun = begunOf(r), { mix, point, tool } = look(r, all, begun?.mix), state = states.get(r.key)!, says: string[] = [], n = has[r.key] ?? 0, stand = r.group === 'nature' || r.gives.length ? 0 : whole(s, r.key as FormName).length, side = SIDES[r.key as FormName]
    const parts: Part[] = [
      ...Object.entries(r.roles).map(([k, role]): Part => ({ name: r.words(k), point: state === 'made' && !(k in mix) && !role.stays && stand ? 2 : point(k), ...fitsOf(role), ...(role.may && { may: true as const }) })),
      ...r.first.map((f): Part => ({ name: f.name, point: f.ok(round) ? 2 : 0, pieces: '', fits: [], more: 0, ...(f.of && { of: f.of }) })),
    ]
    if (state === 'made') {
      if (r.gives.length === 1 && n) says.push(wearing && s.wears!.what === r.key && n === 1 ? 'He wears it.' : `He has ${some(n, r.key)}.`)
      else if (stand > 1) says.push(`${stand} of them stand in his land.`)
    } else {
      if (stand && side) says.push(`${stand} of ${side} ${stand === 1 ? 'stands' : 'stand'} already.`)
      if (begun) says.push(`He has begun it. About ${Math.max(1, Math.round(done(begun) * 100))} % is done.`)
      if (state === 'missing') {
        for (const [k] of needs(r.roles)) if (point(k) < 2) says.push(lacks(r, k, r.words(k), point(k), mix))
        for (const f of r.first) if (!f.ok(round)) says.push(f.lacks)
        if (says.length === 0 || (r.ok && !r.ok(all) && needs(r.roles).every(([k]) => point(k) === 2))) says.push('He knows no second hard stone for the dark smooth one.')
      } else {
        if (state === 'seldom') {
          const [k, m] = Object.entries(mix).sort((a, b) => a[1].fit - b[1].fit)[0]!, better = fitsOf(r.roles[k]!).fits.filter(f => f.best && !all[f.key])
          says.push(`With ${plainOf(m.of)} it goes wrong more often than not.`, ...better.map(f => ((MATERIALS as readonly string[]).includes(f.key) ? `He knows no place near him with ${f.name}.` : `${big(f.name)} would be better.`)))
        }
        const own = look(r, has, begun?.mix), ready = needs(r.roles).every(([k]) => own.point(k) === 2)
        if (needs(r.roles).length && state === 'can') says.push(ready ? 'He has all parts.' : 'He knows places for all parts that he does not have.')
      }
    }
    if (r.note) says.push(r.note)
    const hours = r.key === 'tree' && trees.length ? [Math.min(...trees), Math.max(...trees)] as [number, number] : r.hours
    return { key: r.key, name: r.name, group: r.group, ...(hours && { hours }), now: state, parts, says, gives: r.gives }
  }
  /** What he put together with an idea of his own. It stands in no list, so only the thing itself says what is in it. */
  const invented = s.built.filter(isOwn).map((b): Card => ({ key: b.id, name: big(b.name), group: 'own', hours: [b.work, b.work], now: 'made', says: b.store ? [stackWords(b)] : isPegs(b) ? [`Short sticks in the ${b.pegs!.side} wall of his house. His things hang on them.`] : Object.keys(partsIn(b)).length ? [madeWords(b.how ?? 'tie', partsIn(b))] : [], gives: [], parts: Object.entries(partsIn(b)).map(([k, n]) => ({ name: big(plainOf(k)), point: 2, pieces: `${n}`, fits: [], more: 0 })) }))

  return {
    cards: [...list.map(card), ...invented],
    source(key) {
      const name = plainOf(key), lies = (MATERIALS as readonly string[]).includes(key), from = ways(key), here = places.has(key), n = has[key] ?? 0
      return {
        key, name: big(name), now: n ? 'has' : here ? 'place' : 'none', ways: from.map(r => r.key),
        says: [n ? `He has ${some(n, key)}.` : '', lies ? `${are([name]) === 'are' ? 'They are' : 'It is'} found in the land, and he takes ${are([name]) === 'are' ? 'them' : 'it'} with his paws.${key === 'flint' ? ' Most of them lie at the edge of the water.' : ''} ${here ? 'He knows a place near him.' : 'He knows no place near him.'}` : from.length ? '' : `Nobody can make ${are([name]) === 'are' ? 'them' : 'it'}. ${are([name]) === 'are' ? 'They come' : 'It comes'} from old places in the land.`].filter(Boolean),
      }
    },
  }
}
/** "about 2 hours", "about 1.5 to 1.8 hours". */
export const hoursWords = ([a, b]: [number, number]) => (say(a) === say(b) ? `about ${say(a)} ${say(a) === '1' ? 'hour' : 'hours'}` : `about ${say(a)} to ${say(b)} hours`)
