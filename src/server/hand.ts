/**
 * The hand of the owner in the world that runs: take, move, hide, break, burn, put something there, and send weather or a small wonder.
 * All acts are in the list ACTS, so a new one is one more entry. He sees only what came of it, as a fact, when he is there. He is never told whose hand it was.
 * No act may bring him nearer to death: see #harm. Before something that he built is destroyed, it asks once more and keeps a copy of his life.
 */
import { OVER } from '../shared/clothes.ts'
import { FRIEND, hogAt, hogWalkEnd } from '../shared/animals.ts'
import { DAY, dayOf, HOUR, hourOf, MINUTE } from '../shared/clock.ts'
import { list as andList, partsOf, plainOf, some, STUFF, stuff } from '../shared/craft.ts'
import { FINDS, LATE, lateFind, type Find } from '../shared/finds.ts'
import { freshHand, madeIt, STAR, type Ask, type Burn, type Deed, type HandState, type Hid, type ListName, type Piece, type Sign, type SkyKind, type Waiting } from '../shared/hand.ts'
import { findPath, ground, treesNear, waterNear, type Pt } from '../shared/land.ts'
import { cornerOf, design, distanceTo, exposure, fits, homeAt, homesOf, HU, HV, outOf, roofed, walkable, type Built, type Goods, type Heap } from '../shared/made.ts'
import { sourcesNear } from '../shared/nature.ts'
import { isLight, rainAt, snowfall, sunAt, wetness, yearAt, yearDay } from '../shared/seasons.ts'
import { knownPlaces } from '../shared/seen.ts'
import { feelingOf, poseAt, type Item, type State } from '../shared/state.ts'
import { back, isMat, onBed, openHeap } from '../shared/apart.ts'
import { called } from './begun.ts'
import { step } from './faults.ts'
import { grows } from '../shared/grow.ts'
import type { Journal } from './journal.ts'
import { unsaved } from './keep.ts'
import { keep } from './revisions.ts'
import { cleanWords } from './speech.ts'
import { indoors } from './wild.ts'
import type { World } from './world.ts'

export const A_DAY = 3 // strange things in one of his days. More make him afraid, so the page asks first
export const UNDO = 10 * MINUTE, WAITS = 10 * MINUTE
export const MOST_WAIT = 10 // acts that wait until he looks away. Fewer than the acts that can be taken back, so that this works for each of them
const POCKET = 20, LOG = 80, AT_ONCE = 4, TICK = 10_000, SEES = 7, SMOKE = 14, LONGEST_LETTER = 600
/** How long each weather lasts, in real time. */
export const LASTS: Record<SkyKind, number> = { rain: 20 * MINUTE, sun: 40 * MINUTE, wind: 4 * MINUTE, fog: 25 * MINUTE, bow: 8 * MINUTE, star: 1800 }

const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), an = (t: string) => (/^[aeiou]/i.test(t) ? 'an ' : 'a ') + t
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const many = (all: string) => { const t = all.split(/ (?:of|with|in|on|wrapped) /)[0]!; return /(^|\s)(leaves|sticks|poles|logs|stones|ferns|vines|reeds|fruits|berries|nuts|roots|herbs|mushrooms|seeds|boards|shavings|beans|carrots|tomatoes|pumpkins|grubs|ropes|shelves|beams|steps|\S+s)$/.test(t) && !/(grass|moss|glass|compass)$/.test(t) }
/** Not said as advice, only what is so: for the owner. */
class No extends Error {}
const no = (why: string): never => { throw new No(why) }

// ---- what a thing is

type Ref = { list: ListName; id: string }
const listOf = (s: State, l: ListName) => s[l] as { id: string; x: number; z: number }[]
const get = (s: State, r: Ref): Piece | undefined => { const o = listOf(s, r.list).find(o => o.id === r.id); return o && ({ list: r.list, o } as Piece) }
/** The thing and all that lies in it or on it. */
function bundle(s: State, p: Piece): Piece[] {
  if (p.list !== 'built') return [p]
  const bed = p.o.what === 'garden bed' ? s.built.filter(b => b.what === 'garden bed').findIndex(b => b.id === p.o.id) : -1
  return [{ ...p, ...(bed >= 0 && { rows: s.rows.slice(bed * 3, bed * 3 + 3) }) }, ...[...s.heaps.filter(h => h.in === p.o.id), ...onBed(s.heaps, p.o)].map(o => ({ list: 'heaps' as const, o })), ...s.items.filter(i => i.on === p.o.id).map(o => ({ list: 'items' as const, o }))]
}
const main = (h: Heap) => Object.entries(h.has).sort((a, b) => b[1].n * stuff(b[0]).kg - a[1].n * stuff(a[0]).kg)[0]?.[0] ?? 'stick'
/** A name without what could close a quote or a sentence. */
const clean = (t: string) => t.replace(/["“”.!?\n]/g, '').replace(/^(the|my|your)\s+/i, '').trim()
/** Its name alone: "table", "heap of sticks", "cover of the shelter". */
function nameOf(s: State, p: Piece): string {
  if (p.list === 'items') return p.o.name
  if (p.list === 'heaps') { const k = main(p.o), kinds = Object.keys(p.o.has); return kinds.length === 1 && p.o.has[k]!.n === 1 ? stuff(k).one : `heap of ${plainOf(k)}` }
  const h = p.o.site && homesOf(s.built).find(h => h.id === p.o.site)
  return h ? `${called(p.o)} of the ${h.kind}` : clean(called(p.o)) || p.o.what
}
/** For him: what he built is his, and all else has only its name. */
const his = (s: State, p: Piece) => (p.list === 'built' && p.o.what !== 'mailbox' ? (p.o.site ? `The ${nameOf(s, p).replace(/ of the (house|shelter)$/, ' of your $1')}` : `Your ${nameOf(s, p)}`) : `The ${nameOf(s, p)}`)
const his_ = (s: State, p: Piece) => his(s, p).replace(/^The |^Your /, w => w.toLowerCase())
const dear = (p: Piece) => p.list === 'built' && p.o.what !== 'mailbox' && (p.o.name !== p.o.what || !!p.o.site || p.o.craft > 0.4) && p.o.what !== 'bed of leaves'
const stood = (p: Piece) => (p.list === 'built' && !/bed of leaves|floor|roof|cover|bridge/.test(p.o.what) ? 'stood' : 'lay')
/** Does he know it, so that he would miss it? */
const knows = (s: State, p: Piece) => p.list === 'built' ? true : p.list === 'heaps' && p.o.id.startsWith('w') ? false /* the water laid it there */ : p.list === 'items' ? !p.o.came || !!p.o.mine || p.o.id in s.wild.told : !s.hand?.signs.some(g => g.of === p.o.id && g.kind === 'here')

const PAPER = /^(letter|note|feather|redfeather|goldfeather|horse|boat|spool|whistle|top|driftwood|cone|branch|gift)/, SOFT = /^(cup|bottle|message|note|shell|snail|egg|marble|blueglass|redglass|crystal|horse|boat|top|whistle|spool|star|cone|lens|watch|compass|driftwood|feather|redfeather|goldfeather|amber)/
/** The things of paper, wood and feather, and what is made of what burns. Hours of burning, or 0. */
function burns(p: Piece): number {
  if (p.list === 'items') return PAPER.test(p.o.id) ? 0.5 : 0
  const has: [string, number][] = p.list === 'heaps' ? Object.entries(p.o.has).map(([k, b]) => [k, b.n]) : Object.values(p.o.mix).flatMap(m => Object.entries(partsOf(m)))
  let all = 0, hot = 0
  for (const [k, n] of has) if (STUFF[k]) { all += n * stuff(k).kg; hot += n * stuff(k).kg * (stuff(k).burns ?? 0) }
  return all && hot / all > 0.3 && !(p.list === 'built' && p.o.what === 'mailbox') ? Math.min(2, 0.6 + 0.1 * hot) : 0
}
/** Where the flames of a thing are. The parts of a home share one middle, so each has its own side. */
export function flameAt(built: Built[], b: Built): Pt {
  if (!b.site) return [b.x, b.z]
  const h = homesOf(built).find(h => h.id === b.site)!, side = b.side ?? '', [cu, cv] = cornerOf(b.side)
  if (h.kind === 'shelter') return outOf(h, 0, b.what === 'cover' ? -0.45 : -0.7)
  return outOf(h, ...((b.what === 'post' ? [cu, cv] : b.what === 'wall' || b.what === 'roof' ? [side === 'left' ? -HU * (b.what === 'roof' ? 0.55 : 1) : side === 'right' ? HU * (b.what === 'roof' ? 0.55 : 1) : 0, side === 'back' ? -HV : side === 'front' ? HV : 0] : b.what === 'door' ? [-0.5, HV] : [0.4, 0.2]) as Pt))
}
const spotOf = (s: State, p: Piece): { x: number; z: number } => { if (p.list !== 'built') return p.o; const [x, z] = flameAt(s.built, p.o); return { x, z } }
/** What touches it: the parts of the same home, what lies in or on it, and what stands close against it. */
function touches(s: State, p: Piece): Piece[] {
  const all: Piece[] = [...s.built.filter(b => !b.held).map(o => ({ list: 'built' as const, o })), ...s.heaps.map(o => ({ list: 'heaps' as const, o })), ...s.items.filter(i => i.id !== s.holding).map(o => ({ list: 'items' as const, o }))], at = spotOf(s, p)
  const gap = (a: Built, q: Piece) => {
    if (q.list !== 'built') return distanceTo(a, q.o.x, q.o.z)
    const D = design(q.o.what); let g = Infinity
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) g = Math.min(g, distanceTo(a, ...outOf(q.o, (u * D.w) / 2, (v * D.d) / 2)))
    return g
  }
  return all.filter(q => q.o.id !== p.o.id && burns(q) > 0 && (
    (p.list === 'built' && q.list === 'built' && p.o.site && p.o.site === q.o.site)
    || (p.list === 'built' && ((q.list === 'heaps' && q.o.in === p.o.id) || (q.list === 'items' && q.o.on === p.o.id)))
    || (q.list === 'built' && ((p.list === 'heaps' && p.o.in === q.o.id) || (p.list === 'items' && p.o.on === q.o.id)))
    || (p.list === 'built' && !p.o.site ? Math.min(gap(p.o, q), q.list === 'built' && !q.o.site ? gap(q.o, p) : Infinity) < 0.3 : q.list === 'built' && !q.o.site ? distanceTo(q.o, at.x, at.z) < 0.35 : far(at, spotOf(s, q)) < 0.6)))
}
/** All that a fire here can come to. */
function reach(s: State, p: Piece): Piece[] { const out = [p]; for (const q of out) for (const n of touches(s, q)) if (!out.some(o => o.o.id === n.o.id)) out.push(n); return out.slice(1) }

/** Near which place that he knows, in his words. */
export function by(s: State, x: number, z: number, but = ''): string {
  const all = knownPlaces(s).filter(p => p.name !== 'heap' && p.name !== 'fire' && p.name !== but && !p.name.startsWith('bed') && Math.hypot(p.at[0] - x, p.at[1] - z) < 14)
  return all.length ? ` near the ${clean(all.reduce((a, b) => (Math.hypot(b.at[0] - x, b.at[1] - z) < Math.hypot(a.at[0] - x, a.at[1] - z) ? b : a)).name)}` : ''
}

/** Earth on the coals for the night keeps them red, as ash does. His words say it: he covers the embers, or the fire must live until the morning. */
const BANKS = /\b(embers?|coals?|glow(s|ing)?|red)\b|\b(until|till|through|for|all) (the )?(morning|night|dawn|tomorrow)\b|\b(keep|keeps|stay|stays|live|lives|last|lasts|hold|holds|sleep|sleeps) (\w+ ){0,3}(alive|hot|warm|burning|longer)\b/, NOT_BANKS = /\b(cook|bake|roast|boil|dry|melt|pot|pit|hole|ring|dead|cold|dark)\b/
/** Water or earth on a fire that he stands at. It is his own act, and it works on each fire. Nothing when he means something else. */
export function quench(s: State, now: number, t: { action: string; things: string[]; on?: string; idea?: string }): { says: string; event?: string } | undefined {
  const act = t.action.toLowerCase(), on = (t.on ?? '').toLowerCase(), idea = (t.idea ?? '').toLowerCase(), things = t.things.map(x => x.toLowerCase())
  const WET = /\b(water|snow)\b/, DRY = /\b(earth|soil|sand|mud|dirt)\b/, ends = /^(douse|extinguish|quench|put out|smother|kill|end)/.test(act) || /\b(put|get|go(es)?) (it |them |the \w+ )?out\b|\bextinguish|(?<!\bnot (to )?)\b(stop|end|kill|smother|douse|quench|choke) (the |my |this )?(\w+ )?(fire|flames?|embers?|coals?|glow)\b/.test(idea)
  // Water or earth right on the flames ends them too. Water that he cooks, snow that he melts and earth round the fire do not.
  const right = /^(on |over |onto |into |in )?(the |my )?(\w+ )?(fire|flames?|burning [\w ]+)$/.test(on.trim()) || things.some(x => /\b(fire|flames?)\b/.test(x)), falls = /^(pour|throw|splash)/.test(act) || (/^(put|place|drop|spread|press|cover)/.test(act) && !things.some(x => /\bpot\b/.test(x)))
  const other = /\b(cook|boil|heat|hot|melt|warm|dry|bake|drink|tea|soup|(in|into) the pot|round|around|beside|ring)\w*\b/.test(`${act} ${on} ${idea}`), out = ends || (falls && right && !other)
  const coals = right || /^(on |over |onto |into |in )?(the |my )?(\w+ )?(embers|coals)$/.test(on.trim()), dry = things.concat(on).some(x => DRY.test(x)) && things.every(x => DRY.test(x) || /\b(paws?|hands?|fire|flames?|embers|coals)\b/.test(x))
  if (dry && coals && !ends && BANKS.test(`${on} ${idea}`) && !NOT_BANKS.test(idea) && s.fires.some(f => f.until > now && far(f, s) < 2.6)) return { says: 'You lay it round the coals, and they stay red. The fire burns on as before.', event: 'Laid earth round the fire' }
  if (!things.every(x => WET.test(x) || DRY.test(x) || /\b(pot|paws?|hands?|fire|flames?)\b/.test(x)) || !things.concat(on).some(x => WET.test(x) || DRY.test(x)) || !out) return
  const fire = s.fires.filter(f => f.until > now && far(f, s) < 2.6).sort((a, b) => far(a, s) - far(b, s))[0]
  if (!fire) return
  const wet = things.concat(on).some(x => WET.test(x))
  if (wet && !waterNear(s.x, s.z, s.carry.pot ? 40 : 9) && !(yearAt(now, s).snow > 0.4) && !s.built.some(b => b.what === 'stone basin' && (b.water ?? 0) > 0.1 && far(b, s) < (s.carry.pot ? 40 : 9))) return { says: 'The water is too far away. What your paws hold of it has run out before you are at the fire.' }
  s.fires = s.fires.map(f => (f === fire ? { ...f, until: now } : f))
  s.burns = s.burns?.filter(b => b.fire !== fire.id)
  return { says: wet ? 'The water hisses in the fire. White smoke comes up, and the flames are gone.' : 'The earth falls on the flames. They get small, and then there is only smoke.', event: `Put out the fire with ${wet ? 'water' : 'earth'}` }
}

/** What is in a thing that the hand put there, when he takes it up. Empty for all else. */
export function unwrap(world: World, item: Item): string {
  const s = world.state, now = world.now(), gone = () => { s.items = s.items.filter(i => i.id !== item.id); if (s.holding === item.id) s.holding = null }
  const lay = (has: Record<string, number>) => { s.heaps = [...s.heaps, { id: `h${++s.made}`, x: s.x + Math.sin(s.heading) * 0.5, z: s.z + Math.cos(s.heading) * 0.5, has: Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) }] }
  if (item.id.startsWith('note')) return ` The cork comes out, and there is a paper in it. ${world.wild.letterIn(item.id)}`
  if (item.id.startsWith('branch')) { gone(); lay({ stick: 1, fruit: 3 }); world.changed(); return ' Red fruits hang on it. They come off, and lie on the ground beside you with the bare stick.' }
  if (!item.id.startsWith('gift')) return ''
  const gift = s.hand?.gifts[item.id]
  if (!gift) return ' The leaf comes open. It is empty.'
  delete s.hand!.gifts[item.id]
  gone()
  if (gift.find) {
    const f = findOf(gift.find)!
    s.items = [...s.items, { id: f.id, name: f.name, x: s.x, z: s.z, came: now, mine: true }]
    s.holding = f.id
    world.changed(`Found ${an(f.name)} in a leaf`)
    return ` The leaf comes open. In it lies ${an(f.name)}, and you hold it now. ${f.text}`
  }
  const w = some(gift.n!, gift.what!)
  lay({ [gift.what!]: gift.n! })
  world.changed(`Found ${plainOf(gift.what!)} in a leaf`)
  return ` The leaf comes open. In it ${gift.n === 1 ? 'was' : 'were'} ${w}, on the ground beside you now.`
}
const findOf = (id: string): Find | undefined => (id.includes('~') ? lateFind(Number(id.split('~')[1])) : FINDS.find(f => f.id === id))

/** He goes to where he last knew it, and sees there that it is gone. */
export const lostAt = (s: State, name: string): Pt | undefined => { const n = name.toLowerCase(), g = s.hand?.signs.find(g => g.kind === 'gone' && g.name === n); return g && [g.x, g.z] }

/** The home that it is a part of. */
const homeOf = (s: State, p: Piece): { site?: string; home?: string } => { const site = p.list === 'built' ? p.o.site : undefined, home = site && homesOf(s.built).find(h => h.id === site); return home ? { site: site!, home: home.kind } : {} }
/** Does the thing still lie where it was put? */
const liesAt = (s: State, g: Sign) => s.holding !== g.of && [...s.items, ...s.heaps, ...s.built].some(o => o.id === g.of && far(o, g) < 1)

// ---- the acts

/** What a window sends. of: the thing, as "built:b12". to: where. sure: the owner read the question and says yes. */
export type { Ask }
type Ctx = { hand: Hand; s: State; now: number; ask: Ask; p?: Piece; at?: { x: number; z: number }; deed: Deed }
type Act = {
  label: string; named?(p: Piece): string; on: 'thing' | 'pocket' | 'place' | 'sky'
  why?(c: Omit<Ctx, 'deed'>): string | undefined // why it cannot be done with this thing now, for the owner. "-" leaves it out of the menu
  destroys?: true // it asks once more, and a copy is kept
  sky?: SkyKind
  do(c: Ctx): string // what the hand did, for the log
}
const still = (s: State, p: Piece) => (p.list === 'built' && p.o.what === 'mailbox' ? 'The mailbox stays. It is the way for letters.' : undefined), whole = (p: Piece) => (p.list === 'built' && (p.o.site || ['bridge', 'fish trap', 'cold pit', 'line', 'storehouse'].includes(p.o.what)) ? 'It is a part of the place, and cannot be carried away.' : undefined)
/** One who is so weak needs all that he has, and no worse weather. */
const isWeak = ({ body: b }: State) => b.health < 45 || b.sick > 0 || b.fade > 0 || b.warm < 20 || b.food < 12 || b.water < 12, WEAK = 'He is weak now. Leave him alone until he is better.'
/** What comes out of the made things in a heap. A tool lies there as worn as he used it, when he has no other one with him. */
const opens = (s: State, h: Heap) => openHeap(h.has, s.ways, k => (s.carry[k] ? 0 : s.used[k] ?? 0))
const labelOf = (a: Act, p?: Piece) => (p && a.named?.(p)) ?? a.label
const sky = (label: string, kind: SkyKind, text: string, why: Act['why'] = () => undefined): Act => ({ label, on: 'sky', sky: kind, why, do: ({ hand }) => { hand.send(kind); return text } })

export const ACTS: Record<string, Act> = {
  take: { label: 'Take', on: 'thing', why: ({ s, p }) => still(s, p!) ?? whole(p!), do: c => c.hand.take(c) },
  move: { label: 'Move', on: 'thing', why: ({ s, p }) => still(s, p!) ?? whole(p!), do: c => c.hand.move(c) },
  hide: { label: 'Hide', on: 'thing', why: ({ s, p }) => still(s, p!) ?? whole(p!), do: c => c.hand.hide(c) },
  break: { label: 'Break', named: p => (p.list === 'items' ? 'Break' : 'Take apart'), on: 'thing', destroys: true, why: ({ s, p }) => { if (p!.list === 'heaps') { const o = opens(s, p!.o); return !o ? '-' : 'no' in o ? o.no : undefined } return p!.list === 'items' && !SOFT.test(p!.o.id) ? '-' : still(s, p!) }, do: c => c.hand.break(c) },
  burn: { label: 'Burn', on: 'thing', destroys: true, why: ({ s, p }) => (burns(p!) ? still(s, p!) : '-'), do: c => c.hand.burn(c) },
  put: { label: 'Put here', on: 'place', do: c => c.hand.put(c) },
  back: { label: 'Put it here', on: 'pocket', do: c => c.hand.out(c) },
  rain: sky('A rain shower', 'rain', 'Sent a shower', ({ s, now }) => (isWeak(s) ? WEAK : s.body.warm < 45 ? 'He is cold now. Rain would make it worse.' : rainAt(now, s) > 0.3 || snowfall(now, s) > 0.3 ? 'It falls already.' : undefined)),
  sun: sky('A clear sky', 'sun', 'Made the sky clear', ({ s, now }) => (isLight(now, s) ? undefined : 'It is night. The sun does not shine.')),
  wind: sky('A gust of wind', 'wind', 'Sent a gust of wind', ({ s }) => (isWeak(s) ? WEAK : s.body.warm < 45 ? 'He is cold now. Wind would make it worse.' : undefined)),
  fog: sky('Fog', 'fog', 'Sent fog', ({ s, now }) => (rainAt(now, s) > 0.1 || snowfall(now, s) > 0.1 ? 'Fog does not stay when it rains or snows.' : undefined)),
  bow: sky('A rainbow', 'bow', 'Sent a rainbow', ({ s, now }) => { const e = sunAt(now, s).elevation, d = yearDay(now, s); return d >= 37 && d < 45 ? 'There is no rainbow in the winter.' : e < 5 ? 'A rainbow needs the sun.' : e > 38 ? 'The sun is too high for a rainbow. In the morning or the late afternoon it can stand there.' : rainAt(now, s) > 0.35 ? 'It rains too hard.' : undefined }),
  star: sky('A shooting star', 'star', 'Let a star fall', ({ s, now }) => (sunAt(now, s).elevation > -7 ? 'It is not dark enough to see a star.' : rainAt(now, s) > 0.05 || snowfall(now, s) > 0.05 ? 'Clouds cover the stars.' : undefined)),
  animal: { label: 'An animal comes by', on: 'sky', why: ({ s, now }) => { const h = hourOf(now), y = yearAt(now, s); return s.activity.kind === 'sleep' ? 'He sleeps, and would not see it.' : y.snow > 0.3 || rainAt(now, s) > 0.3 ? 'The hedgehog does not come out in this weather.' : h < y.dawn || h > y.dusk + 2 ? 'The hedgehog sleeps at this hour.' : hogAt(s.wild.hog, now).does !== 'den' && far(hogAt(s.wild.hog, now), s) < 8 ? 'The hedgehog is there already.' : undefined }, do: c => c.hand.animal(c) },
}

/** What can be put into the world. Food that can make him ill is not there. */
const goods = (test: (k: string) => boolean) => Object.keys(STUFF).filter(test).map(k => ({ id: k, name: stuff(k).many }))
export const GIFTS = {
  'To build with': goods(k => !stuff(k).food && !stuff(k).tool && !/pot$/.test(k)),
  Food: goods(k => !!stuff(k).food && !(stuff(k).risk! > 0.01) && !['grubs', 'seeds'].includes(k)),
  Tools: goods(k => !!stuff(k).tool),
  Finds: FINDS.map(f => ({ id: f.id, name: f.name })),
  Special: [{ id: 'branch', name: 'a branch with fruit' }, { id: 'note', name: 'a letter in a bottle' }],
}

type Parts = { world: World; journal: Journal; dir: string; second?: () => void }

export class Hand {
  #o: Parts
  #timer: (() => void) | undefined
  constructor(o: Parts) {
    this.#o = o
    o.journal.on('step', (j: { at: number; kind: string; self?: string[]; thinking?: string; did?: { name: string; input: unknown }[] }) => {
      if (j.kind !== 'thought' || !this.#s.hand) return
      const d = this.#s.hand.log.find(d => d.seen && !d.took && j.at >= d.seen && j.at - d.seen < 4 * HOUR), said = j.did?.find(x => x.name === 'say' || x.name === 'talk_to_yourself')?.input as { words?: string } | undefined
      const text = j.self?.join(' ') || said?.words || (grows('quiet') ? '' : j.thinking) // a go without words says nothing of it, and a later one can
      if (d && text) d.took = text.slice(0, 400)
    })
    this.#arm()
  }
  get #s() { return this.#o.world.state }
  get #now() { return this.#o.world.now() }
  get #h(): HandState { return (this.#s.hand ??= freshHand()) }
  /** With his world on the disk, so that a restart loses none of them. */
  get #waits(): Waiting[] { return this.#s.hand?.waits ?? [] }
  set #waits(all: Waiting[]) { const h = this.#h; if (all.length) h.waits = all; else delete h.waits }
  stop() { this.#timer?.() }
  #arm(least = 0) { this.#timer?.(); this.#timer = step(this.#o.world.clock, 'the hand of the owner', () => Math.max(TICK, least), () => this.tick(), least => this.#arm(least)) }

  // ---- what the page shows

  /** The list of acts for a thing or for the sky, the pocket, the log and the limit. */
  show(of?: string, s = this.#s, now = this.#now) {
    const h = s.hand ?? freshHand(), today = this.#today(s, now), c = { hand: this, s, now, ask: { act: '' } }
    const p = of ? this.#piece(of, s) : undefined
    const label = (on: Act['on'], p?: Piece) => Object.entries(ACTS).filter(([, a]) => a.on === on).map(([act, a]) => ({ act, label: labelOf(a, p), no: a.why?.({ ...c, ...(p && { p }) }) })).filter(a => a.no !== '-')
    return {
      ...(of && { of, name: p ? big(nameOf(s, p)) : '', acts: p ? label('thing', p) : [] }), sky: label('sky'), put: GIFTS,
      pocket: h.pocket.map(o => ({ id: o.id, name: o.name })), waits: this.#waits.map(w => w.text), today, most: A_DAY,
      log: h.log.toReversed().map(d => ({ ...d, undo: h.undo.some(u => u.deed === d.id && u.until > now) })),
    }
  }
  #today(s = this.#s, now = this.#now) { return (s.hand?.log ?? []).filter(d => d.strange && !d.undone && dayOf(d.at) === dayOf(now)).length }
  #piece(of: string, s = this.#s) { const [list, id] = of.split(':') as [ListName, string]; return ['items', 'built', 'heaps'].includes(list) && id ? get(s, { list, id }) : undefined }

  // ---- one act

  /** Does it, or asks first, or waits until he looks away. Throws in plain words when it cannot be done. was: it waited, and this is the next try. */
  act(ask: Ask, was?: Waiting): { done: string } | { ask: string } | { waits: string } {
    const { world } = this.#o, s = this.#s, now = this.#now
    if (ask.act === 'undo') return this.#undo(Number(ask.n), was)
    const a = Object.hasOwn(ACTS, ask.act) ? ACTS[ask.act]! : no('There is no such act.')
    if (s.died) no('He is dead. The hand does nothing now.')
    if (s.waits) no('His world waits now. Try again when he can act.')
    const p = ask.of && a.on === 'thing' ? this.#piece(ask.of) ?? no('It is not there any more.') : undefined
    if (a.on === 'thing' && !p) no('No thing was chosen.')
    const at = Number.isFinite(ask.x) && Number.isFinite(ask.z) ? { x: ask.x!, z: ask.z! } : undefined, c = { hand: this, s, now, ask, ...(p && { p }), ...(at && { at }) }
    if ((['place', 'pocket'].includes(a.on) || ask.act === 'move') && !at) no('No place was chosen.')
    if (at && far(at, s) > 400) no('That is too far away.')
    const why = a.why?.(c)
    if (why) no(why === '-' ? `That cannot be done with the ${nameOf(s, p!)}.` : why)
    if (p) { this.#free(p); if (ask.act !== 'move' || far(at!, p.o) > 30) this.#harm(ask.act, p) }
    if (ask.act === 'burn') this.#mayBurn(p!)
    // Questions first. One yes is for all of them.
    const asks: string[] = [], strange = a.on !== 'sky', hits = p && a.destroys ? [p, ...(ask.act === 'burn' ? reach(s, p) : [])] : [], made = hits.filter(o => (o.list === 'built' && o.o.what !== 'mailbox') || (o.list === 'heaps' && ask.act === 'break'))
    if (made.length) asks.push(ask.act === 'burn' ? `He made ${nameOf(s, made[0]!) === nameOf(s, p!) ? 'this' : `the ${nameOf(s, made[0]!)}`} with his own paws. The fire begins small, and he can put it out.${hits.length > 1 ? ` It can go over to: ${andList([...new Set(hits.slice(1).map(o => `the ${nameOf(s, o)}`))].slice(0, 6))}.` : ' Nothing else touches it.'} A copy of his life is kept first. Burn it?` : p!.list === 'heaps' ? `This takes the ${this.#opened(p!.o)} apart, and only some of the material is still good. A copy of his life is kept first. Take it apart?` : `He made the ${nameOf(s, p!)} with his own paws. It falls into its parts, and a copy of his life is kept first. Take it apart?`)
    // What waits comes too, so it counts already. Then nobody is asked again when it happens.
    const today = this.#today() + (was ? 0 : this.#waits.filter(w => w.ask.act !== 'undo').length)
    if (strange && today >= A_DAY) asks.push(`Today he has ${today} strange things to wonder about already. More on one day can make him afraid. Do it all the same?`)
    if (asks.length && !ask.sure) return { ask: asks.join(' ') }
    if (was && made.some(o => !was.made.includes(o.o.id))) no('It would also hit something else that he made now, so it needs a new yes.')
    // Nothing comes or goes before his eyes.
    const spots = a.on === 'sky' ? [] : [...(p ? [spotOf(s, p)] : []), ...(at && ask.act !== 'burn' ? [at] : [])]
    if (spots.some(o => this.#looksAt(o))) {
      const text = `${labelOf(a, p)}: ${p ? `the ${nameOf(s, p)}` : ask.act === 'put' ? this.#words(ask) : `the ${s.hand?.pocket.find(o => o.id === ask.what)?.name ?? 'thing'} from your pocket`}`
      if (!was) this.#wait({ ask: { ...ask, sure: true }, key: this.#key(ask), until: now + WAITS, text, made: made.map(o => o.o.id) })
      return { waits: 'He looks there now. It happens as soon as he looks away.' }
    }
    if (made.length) { world.save(); const bad = unsaved(); if (bad) no(`His files cannot be written now (${bad}). Nothing was changed.`); keep(this.#o.dir, 'by-hand') }
    const h = this.#h, deed: Deed = { id: (h.log.at(-1)?.id ?? 0) + 1, at: now, act: ask.act, text: '', ...(strange && { strange: true as const }) }
    h.undo = [...h.undo.filter(u => u.until > now), { deed: deed.id, until: now + UNDO, changes: [], pocket: structuredClone(h.pocket), hid: structuredClone(s.hid ?? []), ...(a.sky && { sky: structuredClone(s.sky ?? []) }), signs: structuredClone(h.signs), fires: [] }].slice(-12)
    try { deed.text = a.do({ ...c, deed }) } catch (e) { h.undo = h.undo.filter(u => u.deed !== deed.id); throw e }
    h.log = [...h.log, deed].slice(-LOG)
    if (made.length) this.#o.second?.()
    this.#note(`The hand: ${deed.text}. He does not know it`)
    world.changed()
    return { done: `${deed.text}.` }
  }
  /** All of an ask that makes it another act. The words count only for a letter, and the number only where one can choose it. */
  #key(ask: Ask) { return JSON.stringify([ask.act, ask.of ?? '', ask.what ?? '', ask.act === 'put' ? this.#n(ask) : ask.act === 'undo' ? ask.n : 0, ask.x ?? 0, ask.z ?? 0, ask.what === 'note' ? ask.words ?? '' : '', !!ask.gift]) }
  /** One more that waits. The same one twice is one, and none goes away for a new one. */
  #wait(w: Waiting) {
    const all = this.#waits.filter(o => o.key !== w.key)
    if (w.ask.act === 'back' && all.some(o => o.ask.act === 'back' && o.ask.what === w.ask.what)) no('It waits already, to go to another place.')
    if (all.length >= MOST_WAIT) no(`${MOST_WAIT} things wait already until he looks away. Try again when some of them have happened.`)
    this.#waits = [...all, w]
    this.#o.world.changed()
  }
  /** Only the page behind the scenes reads it. */
  #note(text: string) { const s = this.#s; this.#o.journal.write({ at: this.#now, kind: 'event', feeling: feelingOf(s, this.#now).word, mood: Math.round(s.mood.level), place: '', text }) }

  /** Does he see this spot now? */
  #looksAt(o: { x: number; z: number }): boolean {
    const s = this.#s, now = this.#now, a = s.activity
    if (a.kind === 'sleep') return false
    const me = poseAt(s, now), d = far(me, o), light = isLight(now, s)
    if (d < 1.5) return true
    if (d > (light ? 16 : 5)) return false
    return Math.cos(Math.atan2(o.x - me.x, o.z - me.z) - me.heading) > 0.1
  }
  /** Not what he holds, sits on, lies on or works on. */
  #free(p: Piece) {
    const s = this.#s, a = s.activity, id = p.o.id
    if (s.holding === id || (p.list === 'built' && p.o.held)) no('He has it in his paws.')
    if (('on' in a && a.on === id) || ('id' in a && a.id === id)) no(a.kind === 'sleep' ? 'He sleeps on it.' : 'He uses it now.')
    if (s.burns?.some(b => b.of === id)) no('It burns.')
  }
  /** He dies only from his own life. So the hand leaves what he needs to live, and a weak one is left alone. */
  #harm(act: string, p: Piece) {
    const s = this.#s, b = s.body, now = this.#now, cold = yearAt(now, s).warm < 0
    if (isWeak(s)) no('He is weak now and needs all that he has. Leave his things until he is better.')
    const has = act === 'break' && p.list === 'heaps' ? opens(s, p.o) : undefined, all: Piece[] = act === 'burn' ? [p, ...reach(s, p)] : has && 'kinds' in has && p.list === 'heaps' ? [{ ...p, o: { ...p.o, has: Object.fromEntries(has.kinds.map(k => [k, p.o.has[k]!])) } }] : bundle(s, p), homes = homesOf(s.built)
    // What burns already, and what those flames can come to, he has no more.
    const burning = (s.burns ?? []).flatMap(o => { const q = get(s, { list: o.list, id: o.of }); return q ? [q, ...reach(s, q)] : [] }), own = new Set(all.map(o => o.o.id)), lost = new Set([...own, ...burning.map(o => o.o.id)])
    const food = (g: Goods) => Object.entries(g).reduce((n, [k, o]) => n + (stuff(k)?.food ?? 0) * (o.old < 0.8 ? o.n : 0), 0), rest = s.heaps.filter(h => !lost.has(h.id)).reduce((n, h) => n + food(h.has), food(s.carry))
    if (all.some(o => o.list === 'heaps' && food(o.o.has) > 0) && rest < 60 && (cold || b.food < 70)) no('This is most of the food that he has.')
    if (!cold) return
    const roof = homes.filter(roofed), hit = (ids: Set<string>) => roof.filter(h => h.parts.some(o => ids.has(o.id))).length
    if (hit(own) && hit(lost) === roof.length) no('It is cold, and this is the only roof that he has. Without it he could die.')
    if (all.some(o => o.list === 'built' && /^bed/.test(o.o.what)) && !s.built.some(o => /^bed/.test(o.what) && !lost.has(o.id) && !o.held)) no('It is cold, and this is his only bed.')
    if (all.some(o => o.list === 'heaps' && o.o.has.flint) && !s.carry.flint && !s.heaps.some(h => h.has.flint && !lost.has(h.id))) no('It is cold, and he makes his fire with this.')
    const warm = (g: Goods) => Object.keys(g).some(k => OVER[k])
    if (!s.wears && all.some(o => o.list === 'heaps' && warm(o.o.has)) && !warm(s.carry) && !s.heaps.some(h => warm(h.has) && !lost.has(h.id))) no('It is cold, and this is all that he has to keep him warm.')
  }
  /** No fire on him, and none in a home that he is in. */
  #mayBurn(p: Piece) {
    const s = this.#s, now = this.#now, me = poseAt(s, now)
    if ((s.burns?.length ?? 0) >= AT_ONCE) no('Enough burns already.')
    if (this.#beside([p, ...reach(s, p)])) no(s.activity.kind === 'sleep' ? 'He sleeps too near to it.' : 'He is too near to it.')
    if (far(me, spotOf(s, p)) < 3) no('He is too near to it.')
    if (wetness(now, s) * exposure(s.built, p.o.x, p.o.z).rain > 0.3) no('It is too wet to burn in this rain.')
  }
  /** Is he in, on or close to one of these? */
  #beside(all: Piece[]): boolean {
    const s = this.#s, me = poseAt(s, this.#now), room = s.activity.kind === 'sleep' ? 4 : 2
    return all.some(p => far(me, spotOf(s, p)) < room || (p.list === 'built' && (distanceTo(p.o, me.x, me.z) < (s.activity.kind === 'sleep' ? 2.5 : 0.8) || (!!p.o.site && homeAt(s.built, me.x, me.z, 0.3)?.id === p.o.site))))
  }

  // ---- changes that can be taken back

  /** What of it counts when one asks if he has touched it. Rain and time change the rest. */
  #print(p: Piece | undefined): string | null {
    if (!p) return null
    const at = [p.o.x.toFixed(2), p.o.z.toFixed(2)]
    return p.list === 'items' ? [...at, p.o.on, p.o.mine, this.#s.holding === p.o.id].join() : p.list === 'built' ? [...at, p.o.held, p.o.left.toFixed(2), p.o.name].join() : [...at, p.o.in, ...Object.entries(p.o.has).map(([k, b]) => k + b.n).sort()].join()
  }
  /** The one way in which the hand changes a thing: it is written down, so that it can be taken back. */
  #set(deed: number, list: ListName, id: string, to: Piece | null) {
    const s = this.#s, was = get(s, { list, id }), u = this.#h.undo.find(u => u.deed === deed), old = u?.changes.find(c => c.id === id)
    const before = was ? structuredClone(list === 'built' ? bundle(s, was)[0]! : was) : null
    this.#place(list, id, to)
    const is = this.#print(get(s, { list, id }))
    if (old) old.is = is; else u?.changes.push({ list, id, was: before, is })
  }
  #place(list: ListName, id: string, to: Piece | null) {
    const s = this.#s, all = listOf(s, list), beds = () => s.built.filter(b => b.what === 'garden bed'), had = all.some(o => o.id === id)
    if (list === 'built' && !to) { const i = beds().findIndex(b => b.id === id); if (i >= 0) s.rows = s.rows.filter((_, k) => Math.floor(k / 3) !== i) }
    if (list === 'built' && to && !had && (to.o as Built).what === 'garden bed') { while (s.rows.length < 3 * beds().length) s.rows = [...s.rows, null]; s.rows = [...s.rows, ...((to.list === 'built' && to.rows) || [null, null, null])] }
    ;(s as unknown as Record<ListName, unknown[]>)[list] = to ? (had ? all.map(o => (o.id === id ? structuredClone(to.o) : o)) : [...all, structuredClone(to.o)]) : all.filter(o => o.id !== id)
  }
  #remove(deed: number, pieces: Piece[]) { for (const q of [...pieces].reverse()) this.#set(deed, q.list, q.o.id, null) }
  /** Lays them down again with their first one at this place. */
  #lay(deed: number, pieces: Piece[], x: number, z: number) {
    const [a] = pieces, dx = x - a!.o.x, dz = z - a!.o.z
    for (const q of pieces) this.#set(deed, q.list, q.o.id, { ...q, o: { ...q.o, x: q.o.x + dx, z: q.o.z + dz } } as Piece)
  }
  /** The nearest free and dry spot for it. */
  #spot(p: Piece, at: { x: number; z: number }): { x: number; z: number } {
    const s = this.#s, me = poseAt(s, this.#now), land = walkable(s.built), ways = homesOf(s.built).flatMap(h => [[h.x, h.z], outOf(h, 0, HV + 1.3)] as Pt[]) // no door is shut, from the inside or from the outside
    for (let r = 0; r < 2.4; r += 0.3) for (let i = 0; i < (r ? 10 : 1); i++) {
      const q = { x: at.x + Math.sin(i * 0.628) * r, z: at.z + Math.cos(i * 0.628) * r }
      if (ground(q.x, q.z) < -0.2 || far(q, me) < 0.7) continue
      if (p.list === 'built' ? fits({ ...p.o, ...q }, s.built, [me.x, me.z], ways) : !land.blocked(q.x, q.z)) return q
    }
    return no('There is no free, dry ground for it there.')
  }

  #sign(sign: Sign) { const h = this.#h; h.signs = [...h.signs.filter(g => !(g.of === sign.of && g.kind === sign.kind)), sign].slice(-40) }
  #gone(p: Piece, deed: number) {
    const s = this.#s, h = this.#h
    if (!knows(s, p)) { h.signs = h.signs.filter(g => g.of !== p.o.id); return }
    const verb = stood(p), are = many(nameOf(s, p)), text = `${his(s, p)} ${are ? 'are' : 'is'} not where ${are ? 'they' : 'it'} ${verb}.`
    h.signs = h.signs.filter(g => g.of !== p.o.id)
    this.#sign({ of: p.o.id, kind: 'gone', name: nameOf(s, p), x: p.o.x, z: p.o.z, far: SEES, text: dear(p) ? madeIt(text) : text, deed })
  }
  /** at: the same thing after it came to another place. */
  #here(at: Piece, deed: number, was = true) {
    const s = this.#s, name = his(s, at), are = many(nameOf(s, at)), v = stood(at), place = by(s, at.o.x, at.o.z, at.list === 'built' ? at.o.name : '')
    const text = was ? `${name} ${are ? 'lie' : v === 'stood' ? 'stands' : 'lies'}${place || ' there'}. ${are ? 'They' : 'It'} ${v === 'stood' ? 'stood' : 'lay'} somewhere else before.` : `Something new lies${place || ' on the ground'}: ${at.list === 'heaps' ? many(plainOf(main(at.o))) && at.o.has[main(at.o)]!.n > 1 ? plainOf(main(at.o)) : at.o.has[main(at.o)]!.n > 1 ? plainOf(main(at.o)) : an(stuff(main(at.o)).one) : an(at.o.name)}. It was not there before.`
    this.#sign({ of: at.o.id, kind: 'here', x: at.o.x, z: at.o.z, far: SEES, text, deed })
  }

  // ---- what the acts do

  take({ s, p, deed, now }: Ctx): string {
    const all = structuredClone(bundle(s, p!)), h = this.#h, name = nameOf(s, p!)
    if (h.pocket.length >= POCKET) no('Your pocket is full. Put something back first.')
    this.#gone(p!, deed.id)
    this.#remove(deed.id, all)
    h.pocket = [...h.pocket, { id: p!.o.id, name, at: now, x: p!.o.x, z: p!.o.z, pieces: all }]
    return `Took the ${name}`
  }
  move({ s, p, at, deed }: Ctx): string {
    const to = this.#spot(p!, at!), all = structuredClone(bundle(s, p!)), name = nameOf(s, p!), known = knows(s, p!)
    if (far(to, p!.o) < 0.05) no('It lies there already.')
    this.#gone(p!, deed.id)
    if (p!.list === 'items') { const q = all[0]!.o as Item; delete q.on; delete q.slot }
    if (p!.list === 'heaps') delete (all[0]!.o as Heap).in
    this.#lay(deed.id, all, to.x, to.z)
    this.#here(get(s, { list: p!.list, id: p!.o.id })!, deed.id, known)
    return `Moved the ${name}`
  }
  hide({ s, p, deed }: Ctx): string {
    const all = structuredClone(bundle(s, p!)), name = nameOf(s, p!), from = p!.o, me = poseAt(s, this.#now), land = walkable(s.built), spots: { x: number; z: number; behind: Hid['behind'] }[] = []
    for (const t of treesNear(from.x, from.z, 14)) { const d = far(t, me) || 1, r = t.trunk + 0.55; spots.push({ x: t.x + ((t.x - me.x) / d) * r, z: t.z + ((t.z - me.z) / d) * r, behind: 'tree' }) } // on the far side from him
    for (const o of sourcesNear([from.x, from.z], 12)) if (o.what === 'berries' || o.what === 'fern') spots.push({ x: o.at[0], z: o.at[1], behind: 'bush' })
    for (let i = 0; i < 12; i++) spots.push({ x: from.x + Math.sin(i * 2.4) * (3 + i * 0.4), z: from.z + Math.cos(i * 2.4) * (3 + i * 0.4), behind: '' })
    const ok = spots.filter(o => !land.blocked(o.x, o.z) && ground(o.x, o.z) > 0 && far(o, me) > 2.5 && far(o, from) > 2.5 && !homeAt(s.built, o.x, o.z, 0.5) && !(s.hid ?? []).some(h => far(h, o) < 1) && Math.hypot(...(findPath([from.x, from.z], [o.x, o.z], land).at(-1) ?? [1e3, 1e3]).map((v, i) => v - (i ? o.z : o.x)) as [number, number]) < 0.6)
    const best = ok.sort((a, b) => (a.behind ? 0 : 20) + far(a, from) - (b.behind ? 0 : 20) - far(b, from))[0] ?? no('There is no place near it to hide it.')
    this.#gone(p!, deed.id)
    this.#remove(deed.id, all)
    const dx = best.x - from.x, dz = best.z - from.z
    s.hid = [...(s.hid ?? []), { id: from.id, x: best.x, z: best.z, behind: best.behind, deed: deed.id, pieces: all.map(q => ({ ...q, o: { ...q.o, x: q.o.x + dx, z: q.o.z + dz } }) as Piece) }]
    return `Hid the ${name} under leaves${best.behind && ` ${best.behind === 'tree' ? 'behind a tree' : 'in a bush'}`}`
  }
  break({ s, p, deed }: Ctx): string {
    if (p!.list === 'heaps') return this.#openHeap(p!, deed.id)
    const name = nameOf(s, p!), text = his(s, p!), are = many(name), o = p!.o
    this.#h.signs = this.#h.signs.filter(g => g.of !== o.id)
    if (p!.list === 'items') {
      const q = p!.o, id = `bits${++s.made}`
      this.#set(deed.id, 'items', q.id, null)
      this.#set(deed.id, 'items', id, { list: 'items', o: { id, name: `broken ${q.name}`, x: q.x, z: q.z, ...(q.on && { on: q.on }), came: this.#now, mine: true } })
      this.#sign({ of: id, kind: 'other', x: q.x, z: q.z, far: SEES, text: `${text} is broken. Its pieces lie there.`, deed: deed.id })
      return `Broke the ${name}`
    }
    if (p!.list !== 'built') return no('That cannot be broken.')
    const b = p!.o, [x, z] = flameAt(s.built, b), rest = bundle(s, p!).slice(1), has: Goods = {}
    for (const m of Object.values(b.mix)) for (const [k, n] of Object.entries(partsOf(m))) { const good = isMat(b) ? back(b, n) : Math.floor(n * 0.7 * (b.work ? 1 - b.left / b.work : 1)); if (STUFF[k] && good > 0) has[k] = { n: (has[k]?.n ?? 0) + good, old: 0, wet: 0 } }
    for (const q of rest) this.#fall(deed.id, q)
    this.#set(deed.id, 'built', b.id, null)
    if (Object.keys(has).length) { const id = `h${++s.made}`; this.#set(deed.id, 'heaps', id, { list: 'heaps', o: { id, x, z, has } }) }
    const fact = `${text} ${are ? 'are' : 'is'} ${isMat(b) ? 'taken apart' : 'broken'}. Its parts lie on the ground.`
    this.#sign({ of: b.id, kind: 'other', x, z, far: SEES, text: Object.keys(has).length ? (dear(p!) ? madeIt(fact) : fact) : `${text} is not where it ${stood(p!)}.`, deed: deed.id })
    return isMat(b) ? `Took the ${name} apart` : `Broke the ${name}`
  }
  /** The made things in a heap, in words: "basket", "rope and spear". */
  #opened(h: Heap): string { const o = opens(this.#s, h); return o && 'kinds' in o ? andList(o.kinds.map(k => (h.has[k]!.n > 1 ? stuff(k).many : stuff(k).one))) : 'heap' }
  /** What he made and laid down comes apart, and the rest of the heap stays as it is. */
  #openHeap(p: Piece & { list: 'heaps' }, deed: number): string {
    const s = this.#s, o = opens(s, p.o), name = this.#opened(p.o), known = knows(s, p)
    if (!o || 'no' in o) return no(o?.no ?? 'That cannot be taken apart.')
    const are = o.kinds.length > 1 || p.o.has[o.kinds[0]!]!.n > 1, left = Object.keys(o.has).length > 0, to: Piece = { list: 'heaps', o: { ...p.o, has: o.has } }
    this.#h.signs = this.#h.signs.filter(g => g.of !== p.o.id)
    this.#set(deed, 'heaps', p.o.id, left ? to : null)
    if (known) this.#sign({ of: p.o.id, kind: 'other', x: p.o.x, z: p.o.z, far: SEES, deed, text: left ? `The ${name} ${are ? 'are' : 'is'} taken apart. ${are ? 'Their' : 'Its'} parts lie there.` : `The ${name} ${are ? 'are' : 'is'} not where ${are ? 'they' : 'it'} lay.` })
    else if (left) this.#here(to, deed, false)
    return `Took the ${name} apart`
  }
  /** What lay on or in a thing that is gone lies on the ground now. */
  #fall(deed: number, q: Piece) { const o = structuredClone(q.o) as Item & Heap; delete o.on; delete o.slot; delete o.in; this.#set(deed, q.list, o.id, { ...q, o } as Piece) }

  burn({ s, p, deed, now }: Ctx): string { const name = nameOf(s, p!); this.#light(p!, deed.id, now); return `Set fire to the ${name}` }
  #light(p: Piece, deed: number, now: number) {
    const s = this.#s, at = spotOf(s, p), id = `f${++s.made}`, text = his(s, p), are = many(nameOf(s, p))
    this.#h.signs = this.#h.signs.filter(g => g.of !== p.o.id)
    s.fires = [...s.fires, { id, x: at.x, z: at.z, until: now + 0.12 * HOUR }]
    this.#h.undo.find(u => u.deed === deed)?.fires.push(id)
    this.#set(deed, p.list, p.o.id, p) // as it was before the first flame
    s.burns = [...(s.burns ?? []), { fire: id, list: p.list, of: p.o.id, from: now, at: now, heat: 0.12, eaten: 0, all: burns(p), deed, ...homeOf(s, p) }]
    // One home that burns is one thing that he sees, and not one for each post of it.
    const { site, home } = homeOf(s, p)
    if (site && s.burns.some(b => b.of !== p.o.id && b.site === site)) return
    this.#sign({ of: site ?? p.o.id, kind: 'fire', x: at.x, z: at.z, far: SMOKE, text: site ? `Your ${home} burns. Smoke comes up from it.` : `${text} ${are ? 'burn' : 'burns'}. Smoke comes up from ${are ? 'them' : 'it'}.`, deed })
  }
  #words(ask: Ask) { const k = ask.what ?? ''; return `${ask.gift ? 'a present with ' : ''}${k === 'branch' ? 'a branch with fruit' : k === 'note' ? 'a letter in a bottle' : STUFF[k] ? some(this.#n(ask), k) : findOf(k) ? an(findOf(k)!.name) : 'something'}` }
  #n(ask: Ask) { return STUFF[ask.what ?? '']?.tool ? 1 : Math.min(20, Math.max(1, Math.round(Number(ask.n)) || 1)) }
  put({ s, ask, at, deed, now }: Ctx): string {
    const what = ask.what ?? '', ok = Object.values(GIFTS).flat().some(g => g.id === what)
    if (!ok) no('There is no such thing to put there.')
    const words = this.#words(ask), h = this.#h, item = (id: string, name: string): Piece => ({ list: 'items', o: { id, name, x: 0, z: 0, came: now } })
    /** One that is not in the world yet. A second one has a thread round it, as the later finds have. */
    const find = () => {
      const has = new Set([...s.items.map(i => i.id), ...h.pocket.map(o => o.id), ...(s.hid ?? []).map(o => o.id), ...s.wild.gone, ...Object.values(h.gifts).map(g => g.find)]), k = FINDS.findIndex(f => f.id === what)
      for (let n = k; n < LATE + FINDS.length; n += FINDS.length) { const f = n === k ? FINDS[k]! : lateFind(n - FINDS.length); if (!has.has(f.id)) { took = f.id; return f } }
      return no('He has all of these already.')
    }
    let took = '', leaf: (typeof h.gifts)[string] | undefined // written only when there is a place for it
    const special = what === 'branch' || what === 'note', stuffed = !!STUFF[what] && !special
    let p: Piece, letter: typeof s.wild.read = {}
    if (ask.gift && !special) {
      const id = `gift${++s.made}`
      leaf = stuffed ? { what, n: this.#n(ask) } : { find: find().id }
      p = item(id, 'small thing wrapped in a leaf')
    } else if (what === 'note') {
      const text = cleanWords((ask.words ?? '').slice(0, LONGEST_LETTER)).trim(), id = `note${++s.made}`
      if (!text) no('The letter has no words.')
      letter = { [id]: { at: now, from: '', text } }
      p = item(id, 'green bottle with a paper in it')
    } else if (what === 'branch') p = item(`branch${++s.made}`, 'branch with red fruits')
    else if (stuffed) p = { list: 'heaps', o: { id: `h${++s.made}`, x: 0, z: 0, has: { [what]: { n: this.#n(ask), old: 0, wet: 0 } } } }
    else { const f = find(); p = item(f.id, f.name) }
    const to = this.#spot(p, at!), o = { ...p, o: { ...p.o, x: Math.round(to.x * 100) / 100, z: Math.round(to.z * 100) / 100 } } as Piece
    if (took) s.wild.gone = [...s.wild.gone, took]
    if (leaf) h.gifts[p.o.id] = leaf
    s.wild.read = { ...s.wild.read, ...letter }
    this.#set(deed.id, p.list, p.o.id, o)
    if (p.list === 'items') s.wild.told[p.o.id] = now // the hand tells it, not the round of the finds
    if (p.o.id.startsWith('gift')) this.#sign({ of: p.o.id, kind: 'here', x: to.x, z: to.z, far: SEES, deed: deed.id, text: `Something small and wrapped in a leaf lies${by(s, to.x, to.z) || ' on the ground'}. It was not there before.` })
    else this.#here(o, deed.id, false)
    return `Put ${words} there`
  }
  out({ s, ask, at, deed }: Ctx): string {
    const h = this.#h, o = h.pocket.find(o => o.id === ask.what) ?? no('It is not in your pocket.'), to = this.#spot(o.pieces[0]!, at!), all = structuredClone(o.pieces)
    if (all[0]!.list === 'items') { const q = all[0]!.o as Item; delete q.on; delete q.slot }
    if (all[0]!.list === 'heaps') delete (all[0]!.o as Heap).in
    this.#lay(deed.id, all, to.x, to.z)
    h.pocket = h.pocket.filter(q => q !== o)
    const p = get(s, { list: all[0]!.list, id: o.id })!, missed = !h.signs.some(g => g.of === o.id && g.kind === 'gone')
    if (far(to, o) < 1.5) { h.signs = h.signs.filter(g => g.of !== o.id); if (missed && knows(s, p)) this.#again(p, deed.id) }
    else this.#here(p, deed.id, knows(s, p))
    return `Put the ${o.name} back into the world`
  }
  #again(p: Piece, deed: number) { const s = this.#s, are = many(nameOf(s, p)); this.#sign({ of: p.o.id, kind: 'here', x: p.o.x, z: p.o.z, far: SEES, deed, text: `${his(s, p)} ${are ? 'are' : 'is'} in ${are ? 'their' : 'its'} old place again.` }) }

  send(kind: SkyKind) {
    const s = this.#s, now = this.#now, stops: Partial<Record<SkyKind, SkyKind[]>> = { rain: ['sun', 'fog', 'bow'], sun: ['rain', 'fog'], fog: ['sun', 'bow'], bow: ['fog'] }
    const from = kind === 'star' ? now + 6000 : now
    s.sky = [...(s.sky ?? []).filter(o => now - o.until < DAY).map(o => (o.until > now && (o.kind === kind || stops[kind]?.includes(o.kind)) ? { ...o, until: now + MINUTE } : o)), { kind, from, until: from + LASTS[kind] }]
  }
  /** The hedgehog comes out near him, goes past and looks at him. After that it goes home by itself. */
  animal({ s, now }: Ctx): string {
    const g = s.wild.hog, me = poseAt(s, now), land = walkable(s.built), is = hogAt(g, now), free = (r: number, a: number): Pt | null => { const p: Pt = [me.x + Math.sin(a) * r, me.z + Math.cos(a) * r]; return !land.blocked(...p) && ground(...p) > 0 ? p : null }
    let from: Pt | null = is.does !== 'den' && far(is, me) < 25 ? [is.x, is.z] : null, to: Pt | null = null
    for (let i = 0; i < 24 && !from; i++) from = free(8.5, me.heading + Math.PI + (i % 2 ? -1 : 1) * i * 0.13) // from behind him, so that it does not come out of nothing
    for (let i = 0; i < 24 && !to; i++) to = free(2.2, me.heading + (i % 2 ? -1 : 1) * i * 0.2)
    const path = from && to ? findPath(from, to, land) : []
    if (path.length < 2 || Math.hypot(path.at(-1)![0] - to![0], path.at(-1)![1] - to![1]) > 1) no('There is no way for an animal to come here.')
    Object.assign(g, { path, start: now, then: 'look' })
    g.until = hogWalkEnd(g) + 40_000
    return `The ${FRIEND} comes by`
  }

  // ---- undo

  #undo(id: number, was?: Waiting): { done: string } | { waits: string } {
    const h = this.#h, s = this.#s, now = this.#now, u = h.undo.find(u => u.deed === id && u.until > now) ?? no('It is too late to take this back.'), d = h.log.find(d => d.id === id)!
    if (h.undo.some(o => o.deed > id && o.changes.some(c => u.changes.some(k => k.id === c.id)))) no('The hand did something else with it after that. Take that back first.')
    if (d.act === 'take' && !h.pocket.some(o => u.changes.some(c => c.id === o.id))) no('It is not in your pocket any more.')
    if (d.act === 'hide' && !s.hid?.some(o => o.deed === id)) no('He has found it. It stays as it is.')
    if (s.fires.some(f => u.fires.includes(f.id) && this.#fed(f))) no('He has put wood on the fire. It is his now.')
    if (u.changes.some(c => this.#print(get(s, c)) !== c.is)) no('He has touched it since. It stays as it is.')
    if (u.changes.some(c => [c.was?.o, get(s, c)?.o].some(o => o && this.#looksAt(o)))) {
      const ask = { act: 'undo', n: id }
      if (!was) this.#wait({ ask, key: this.#key(ask), until: u.until, text: `Undo: ${d.text}`, made: [] })
      return { waits: 'He looks there now. It goes back as soon as he looks away.' }
    }
    for (const c of u.changes) if (!c.was) this.#place(c.list, c.id, null)
    for (const c of u.changes) if (c.was) this.#place(c.list, c.id, c.was)
    s.items = s.items.map(i => { if (!i.on || !u.changes.some(c => c.id === i.id) || s.built.some(b => b.id === i.on)) return i; const { on: _, slot: __, ...rest } = i; return rest }) // the table under it can be gone
    if (d.act === 'put') s.wild.gone = s.wild.gone.filter(g => !u.changes.some(c => c.id === g))
    s.burns = s.burns?.filter(b => b.deed !== id)
    if (u.fires.length) s.fires = s.fires.filter(f => !u.fires.includes(f.id))
    const ids = new Set(u.changes.map(c => c.id))
    if (d.act === 'take' || d.act === 'back') h.pocket = [...h.pocket.filter(o => !ids.has(o.id)), ...(u.pocket ?? []).filter(o => ids.has(o.id))]
    if (d.act === 'hide') s.hid = s.hid?.filter(o => o.deed !== id)
    if (u.sky) s.sky = u.sky
    // What he saw he saw. Then he also sees that it is there again. What he did not see never happened.
    const seen = !!d.seen
    h.signs = [...h.signs.filter(g => g.deed !== id), ...u.signs.filter(g => ids.has(g.of))]
    if (seen) for (const c of u.changes) { const p = c.was && !['heaps'].includes(c.list) && get(s, c); if (p && knows(s, p) && ['take', 'hide', 'move', 'break', 'burn'].includes(d.act)) this.#again(p, id) }
    d.undone = now
    h.undo = h.undo.filter(o => o !== u)
    this.#note(`The hand: took back "${d.text}"`)
    this.#o.world.changed()
    return { done: `Taken back: ${d.text}.` }
  }

  // ---- what goes on by itself

  /** The fires go on, what waited is done, and he sees what is near him. */
  tick() {
    const s = this.#s, now = this.#now
    for (const w of this.#waits) {
      if (w.until > now && s.waits && !s.died) continue // his world waits, as after a start of the program, and the hand with it
      const all = this.#waits
      let why = 'He looked there for too long.'
      this.#waits = all.filter(o => o !== w) // it is off the list before it happens, so that no file has both
      if (w.until > now) try { if ('waits' in this.act(w.ask, w)) this.#waits = all; why = '' } catch (e) { why = e instanceof Error ? e.message : '-' }
      if (why) { this.#note(`The hand could not do this: ${w.text}. ${why}`); this.#o.world.changed() }
    }
    if (!s.hand) return
    if (s.burns?.length) this.#fires(now)
    this.#see(now)
  }

  #fires(now: number) {
    const s = this.#s
    for (const b of s.burns ?? []) {
      const p = get(s, { list: b.list, id: b.of }), f = s.fires.find(f => f.id === b.fire), h = (now - b.at) / HOUR
      b.at = now
      if (s.waits && !s.died) continue
      const was = f && { x: f.x, z: f.z }, at = p && spotOf(s, p)
      if (!p || !f || !at || far(at, was!) > 0.5 || (p.list === 'built' && p.o.held) || s.holding === b.of) { this.#ends(b, now); continue } // he took it away, so the fire has nothing more to eat
      const wet = Math.max(wetness(now, s), 0.4 * snowfall(now, s)) * exposure(s.built, at.x, at.z).rain
      if (this.#beside([p])) { b.heat -= 6 * h + 0.1 } // it never burns where he is
      b.heat = Math.min(1, b.heat + h * (2.2 - 9 * wet))
      if (b.heat <= 0) { this.#ends(b, now, p); continue }
      b.eaten += h * b.heat
      if (b.eaten >= b.all) { this.#eaten(b, p, now); continue }
      const to = now + HOUR * (0.12 + 2.4 * b.heat)
      if (f.until <= to || !this.#fed(f)) { s.fires = s.fires.map(o => (o === f ? { ...o, until: to } : o)); b.to = to }
      if (p.list === 'built') this.#set(b.deed, 'built', b.of, { list: 'built', o: { ...p.o, wear: Math.min(0.95, Math.max(p.o.wear, (0.75 * b.eaten) / b.all)) } })
      if (b.heat > 0.6 && b.eaten > 0.3 * b.all && s.burns!.length < AT_ONCE) {
        const next = touches(s, p).find(q => !s.burns!.some(o => o.of === q.o.id) && !this.#beside([q]) && s.holding !== q.o.id)
        if (next && this.#spares(next)) this.#light(structuredClone(next), b.deed, now)
      }
    }
    this.#o.world.changed()
  }
  /** The same rule for the flames as for the hand: may this burn too? */
  #spares(p: Piece) { try { this.#harm('burn', p); return true } catch { return false } }
  /** Did he put wood on this fire? Then it is his. */
  #fed(f: State['fires'][number]) { const b = this.#s.burns?.find(b => b.fire === f.id); return f.until > (b ? (b.to ?? b.at + HOUR * 0.12) + MINUTE : this.#now + 0.5 * HOUR) }
  /** Nothing of it burns any more, so nobody can see that. */
  #out(b: Burn) { const s = this.#s; if (!b.site || !s.burns!.some(o => o.site === b.site)) this.#h.signs = this.#h.signs.filter(g => !(g.kind === 'fire' && (g.of === b.of || g.of === b.site))) }
  /** The flames are gone, and the thing is still there. */
  #ends(b: Burn, now: number, p?: Piece) {
    const s = this.#s
    s.fires = s.fires.map(f => (f.id === b.fire && !this.#fed(f) ? { ...f, until: Math.min(f.until, now) } : f))
    s.burns = s.burns!.filter(o => o !== b)
    this.#out(b)
    if (p && b.eaten > 0.1 * b.all) this.#sign({ of: b.of, kind: 'other', x: p.o.x, z: p.o.z, far: SEES, deed: b.deed, text: `${his(s, p)} ${many(nameOf(s, p)) ? 'are' : 'is'} black on one side. The flames are gone.` })
  }
  /** It has burned down. What does not burn stays in the ash. */
  #eaten(b: Burn, p: Piece, now: number) {
    const s = this.#s, name = his_(s, p), v = stood(p), are = many(nameOf(s, p)), at = spotOf(s, p), made = dear(p)
    s.fires = s.fires.map(f => (f.id === b.fire && !this.#fed(f) ? { ...f, until: now } : f)) // the ash of it, and no camp fire
    s.burns = s.burns!.filter(o => o !== b)
    if (p.list === 'built') for (const q of bundle(s, p).slice(1)) this.#fall(b.deed, q)
    const rest = p.list === 'heaps' ? Object.entries(p.o.has).filter(([k]) => !((stuff(k).burns ?? 0) > 0.2 || stuff(k).food)) : []
    this.#set(b.deed, p.list, p.o.id, rest.length && p.list === 'heaps' ? { list: 'heaps', o: { ...p.o, has: Object.fromEntries(rest) } } : null)
    this.#h.signs = this.#h.signs.filter(g => g.of !== b.of)
    this.#out(b)
    const site = b.site, left = site && s.built.some(o => o.site === site)
    if (site && s.burns.some(o => o.site === site)) return // it burns on, and the ash of all of it is told at the end
    const text = site ? `Black ash lies where ${left ? 'a part of ' : ''}your ${b.home} stood.` : `Black ash lies where ${name} ${are && v === 'stood' ? 'stood' : v}.`
    this.#sign({ of: b.of, kind: 'other', x: at.x, z: at.z, far: SEES, deed: b.deed, text: made ? madeIt(text) : text })
  }

  /** One thing at a time, when he is awake and near enough. */
  #see(now: number) {
    const s = this.#s, h = this.#h, a = s.activity, { world } = this.#o
    if (s.died || s.waits || a.kind === 'sleep' || a.kind === 'toilet') return
    const me = poseAt(s, now), light = isLight(now, s), star = s.sky?.find(o => o.kind === 'star' && now >= o.from && now - o.from < 3 * TICK)
    if (star && h.last !== star.from && exposure(s.built, me.x, me.z).rain > 0.5) { h.last = star.from; world.strange(STAR); return }
    const found = (s.hid ?? []).find(o => far(o, me) < (light ? 2.2 : 1))
    if (found) {
      const p = found.pieces[0]!, name = his_(s, p), were = many(nameOf(s, p))
      for (const q of found.pieces) this.#place(q.list, q.o.id, q)
      s.hid = s.hid!.filter(o => o !== found)
      h.signs = h.signs.filter(g => g.of !== found.id)
      return this.#tell({ of: found.id, kind: 'other', x: found.x, z: found.z, far: 0, deed: found.deed, text: `Under the leaves ${found.behind === 'tree' ? 'behind a tree ' : found.behind === 'bush' ? 'in the bush ' : ''}${were ? 'lie' : 'lies'} ${name}.` }, now)
    }
    const inside = indoors(s, me), stale = h.signs.filter(g => g.kind === 'here' && !liesAt(s, g)) // he has it already, or it is somewhere else
    if (stale.length) h.signs = h.signs.filter(g => !stale.includes(g))
    const near = h.signs.filter(g => (!inside || indoors(s, g)) && far(g, me) < (g.kind === 'fire' ? g.far : light ? g.far : 2.2)), one = near.find(g => g.kind === 'fire') ?? near.find(g => g.kind === 'here') ?? near[0]
    if (!one) return
    // He sees both the old and the new place, so one fact is enough.
    h.signs = h.signs.filter(g => g !== one && !(g.of === one.of && one.kind === 'here' && near.includes(g)))
    this.#tell(one, now)
  }
  #tell(g: Sign, now: number) {
    const s = this.#s, h = this.#h, d = h.log.find(d => d.id === g.deed), first = !!d && !d.seen
    if (d) { d.seen ??= now; d.fact ??= g.text }
    const today = h.log.filter(d => d.seen && d.strange && dayOf(d.seen) === dayOf(now)).length
    if (first && today > A_DAY) { s.body.fear = Math.max(s.body.fear, Math.min(55, 25 + 10 * (today - A_DAY))); s.body.calm = Math.max(0, s.body.calm - 12) } // too much on one day
    this.#o.world.strange(g.text)
    this.#note(`He saw it: ${g.text}`)
  }
}
