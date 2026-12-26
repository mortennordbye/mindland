/**
 * What he always knows without thinking of it: what is in his paws, how his body is, where he is and where his home is, the work that he can finish, his trap, his food at home and what lies outside.
 * It goes into each thought, also when nothing of it is new. Facts only, no advice and no digits. It reads, and changes nothing. Only with "sense".
 */
import { stepOf } from '../shared/age.ts'
import { isMat } from '../shared/apart.ts'
import { isBed } from '../shared/clothes.ts'
import { dayNumber, HOUR, timeWords } from '../shared/clock.ts'
import { list, plainOf, stuff, type FormName, type Have } from '../shared/craft.ts'
import { grows, mayReachHim } from '../shared/grow.ts'
import { distanceTo, homeAt, homesOf, inPot, partOf, placesOf, roofed, type Built, type Goods, type Heap, type Home } from '../shared/made.ts'
import { FOOD_A_DAY, type NeedKey, type NeedStep } from '../shared/need.ts'
import { isLight } from '../shared/seasons.ts'
import { knownPlaces } from '../shared/seen.ts'
import { isDeed } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { called, farOf, wants } from './begun.ts'
import { isTrap } from './belly.ts'
import { sayable } from './grown.ts'
import { howFar, sideOf } from './sights.ts'
import { AGO } from './today.ts'
import type { World } from './world.ts'

export const MOST_LINES = 7
const BESIDE = 3, AROUND = 6, NEAR = 9, WALK = 90, SOME_WAY = 25 // metres: beside him, round a work or his home, so near he hears of each work, the furthest work that he hears of when he carries something for it, and from where on it is far
const LOOKED = 8 * HOUR, LONG_AGO = 12 * HOUR, WELL_AGAIN = 12 * HOUR, DUSK = 2 * HOUR
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
type Pt = { x: number; z: number }

const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)
const an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`, isAre = (t: string) => (/(?<!s)s$/.test(t.split(/ (?:of|on|for|in|with|from) /)[0]!) ? 'are' : 'is') // the first noun counts: "the cover on the sticks is"
/** "eight sticks", "a bunch of long grass", "many reeds". */
const amount = (what: string, n: number) => (n === 1 ? an(stuff(what).one) : `${NUMBERS[n] ?? 'many'} ${stuff(what).many}`)
/** A name of his own as it is, when it can stand in a sentence. Else what the thing is. */
const nameOf = (name: string, what: string) => (mayReachHim(`You see ${name}.`) ? name : what), own = (t: string) => /^\p{Lu}/u.test(t)
const your = (name: string) => (own(name) ? name : `your ${name.replace(/^(the|my|your|an?) /i, '')}`), the = (name: string) => (own(name) ? name : `the ${name.replace(/^the /i, '')}`)
/** "beside you", "not far, to your left", "far from here, behind you". */
function where(s: State, p: Pt, d = far(s, p)): string {
  return d < 1.5 ? 'beside you' : `${d < 12 ? howFar(d) : d < SOME_WAY ? 'some way off' : d <= WALK ? 'far from here' : 'a long way from here'}, ${sideOf(s, p.x, p.z)}`
}
/** The place of the land that is there: "the stream". */
function placeAt(s: State, p: Pt): string | undefined {
  const near = knownPlaces(s).filter(k => k.id).map(k => ({ name: k.name, d: Math.min(...[k.at, k.stand].map(q => Math.hypot(q[0] - p.x, q[1] - p.z))) })).filter(k => k.d < 8).sort((a, b) => a.d - b.d)[0]
  return near && the(nameOf(near.name, 'water'))
}

// ---- one line for each

function pawsLine(w: World): string {
  const s = w.state, held = w.held(), all = [...Object.entries(s.carry).filter(([, b]) => b.n > 0).map(([k, b]) => amount(k, b.n)), ...(held ? [the(nameOf(held.name, 'thing that you found'))] : [])]
  if (!all.length) return 'You have nothing in your paws.'
  const is = (ok: (k: string, b: Goods[string]) => boolean) => Object.entries(s.carry).filter(([k, b]) => ok(k, b)).map(([k]) => plainOf(k)), verb = (k: string[]) => (k.length > 1 ? 'are' : isAre(k[0]!))
  const wet = is((k, b) => b.wet > 0.4 && !stuff(k).food), old = is((k, b) => !!stuff(k).food && b.old > 0.7), { tries } = w.making
  return `${s.carry.basket ? 'In your paws and your basket' : 'In your paws'} you have ${list(all)}.${wet.length ? ` The ${list(wet)} ${verb(wet)} wet.` : ''}${old.length ? ` The ${list(old)} ${verb(old) === 'are' ? 'smell' : 'smells'} old.` : ''}${tries.room - tries.load < 0.6 ? ' You cannot carry more.' : ''}`
}

/** How it is at each step. The feeling of it, and since when, comes from need.ts at its own times. */
const IS: Record<NeedKey, readonly string[]> = {
  food: ['a little hungry', 'hungry', 'very hungry', 'starving'], water: ['a little thirsty', 'thirsty', 'very thirsty', 'terribly thirsty'], warm: ['a little cold', 'cold', 'very cold', 'freezing'],
  sleep: ['a little tired', 'tired', 'very tired', 'very tired'], clean: ['', 'dirty', 'very dirty', 'very dirty'], toilet: ['', '', '', ''],
}
const BLADDER = ['', 'Your bladder is full.', 'Your bladder is so full that it hurts.', 'Your bladder is so full that it hurts.']
function bodyLine(w: World, steps: Partial<Record<NeedKey, NeedStep>>): string {
  const s = w.state, now = w.now(), b = s.body, last = s.events.findLast(e => isDeed(/^(Became ill|Was well again)/, e.text)), from = b.sick ? /^Became ill from the (.+)$/.exec(last?.text ?? '')?.[1] : undefined, again = !b.sick && last?.text === 'Was well again' && now - last.at < WELL_AGAIN
  const adj = Object.entries(steps).map(([k, step]) => IS[k as NeedKey][step - 1]!).filter(Boolean).slice(0, 3), weak = stepOf(s) !== 'well', hurt = b.hurt > 0.1, sore = !!w.grown.needs?.sore(now), bladder = BLADDER[(steps.toilet ?? 1) - 1]!
  const out = [b.sick ? `You are ill${from && mayReachHim(`You see ${from}.`) ? ` from the ${from === 'fish' ? 'raw fish' : from} that you ate` : ''}.` : again ? 'The fever is gone, and you are well again.' : '', weak && 'Your body is weak.', adj.length ? `You are ${list(adj)}.` : '', bladder, hurt && 'A wound on your paw hurts.', sore && 'Your back is stiff.'].filter(t => typeof t === 'string' && t) as string[]
  const fed = !steps.food && !steps.water && !steps.warm
  if (fed && !adj.length) out.push(`${out.length || again ? 'You' : 'You are well, and you'} are not hungry, thirsty or cold.`)
  return out.join(' ')
}

const homeName = (h: Home) => { const name = placesOf({ built: h.parts, heaps: [], fires: [] })[0]?.name ?? h.kind; return name === 'posts' ? 'the house that you began' : your(nameOf(name, h.kind)) }
/** The home that he means, and each other one with a roof. What is in one of them does not lie outside. */
const homesWith = (s: State, home: Home | undefined) => (home ? [home, ...homesOf(s.built).filter(h => h !== home && roofed(h)).sort((a, b) => far(a, s) - far(b, s))] : [])
/** The home that he means: one with a roof before one without, then the nearest. */
const homeOf = (s: State) => [...homesOf(s.built)].sort((a, b) => Number(roofed(b)) - Number(roofed(a)) || far(a, s) - far(b, s))[0]
const bedsIn = (s: State, h: Home) => s.built.filter(b => isBed(b) && homeAt(s.built, b.x, b.z, 0.5)?.id === h.id)
/** told: the works that have a line of their own. A bed among them is not named here once more. */
function placeLine(w: World, home: Home | undefined, told: Work[]): string {
  const s = w.state, now = w.now(), inside = homeAt(s.built, s.x, s.z), dark = !inside && isLight(now, s) && !isLight(now + DUSK, s) ? ' Soon it will be dark.' : ''
  if (inside) { const [bed] = bedsIn(s, inside); return `You are in ${homeName(inside)}${bed && distanceTo(bed, s.x, s.z) < 1 ? ', at your bed' : ''}.${bed ? '' : ' There is no bed in it.'}` }
  if (home && distanceTo(home.parts[0]!, s.x, s.z) < BESIDE) return `You are at ${homeName(home)}.${dark}`
  const at = placeAt(s, s), here = at ? `You are at ${at}. ` : ''
  if (home) return `${here}${big(homeName(home))} is ${where(s, home)}.${dark}`
  const bed = w.grown.ties?.bed(s), real = bed && s.built.find(b => far(b, bed) < 1 && called(b) === bed.name) // where he knows it, and the bed itself when it is there
  return `${here}${bed ? `You have no roof.${told.some(o => o.id === real?.id) ? '' : ` ${big(your(nameOf(bed.name, 'bed')))} lies ${where(s, bed, real && distanceTo(real, s.x, s.z))}.`}` : 'You have no roof and no bed.'}${dark}`
}

/** rank: what he can finish comes first. */
type Work = { id: string; rank: number; d: number; says: string }
function haveAt(s: State, b: Pt, near: boolean): Have {
  const out: Have = {}
  for (const g of [s.carry, ...(near ? s.heaps.filter(h => !s.built.some(t => t.id === h.in && t.what === 'fish trap') && (far(h, s) < BESIDE || far(h, b) < AROUND)).map(h => h.has) : [])]) for (const [k, o] of Object.entries(g)) out[k] = (out[k] ?? 0) + o.n
  return out
}
/** What wants() says, in one sentence: "It still takes sticks or poles, and what you have here is enough for that." When its words are others, they stay as they are. */
function takesLine(says: string, near: boolean): string {
  const [, kinds, rest = ''] = /^(?:[^:.]* missing: |It takes )([^.]+)\.(.*)$/.exec(says) ?? [], here = near ? 'what you have here' : 'what you carry', no = /^ You have (no .+) here\.$/.exec(rest)?.[1]
  if (/^All that it takes/.test(says)) return 'All that it takes is in it, and only the work is not done.'
  return !kinds ? says : `It still takes ${kinds}${/enough/.test(rest) ? `, and ${here} is enough for that` : /a part/.test(rest) ? `, and ${here} is a part of that` : no ? `, and you have ${no} ${near ? 'here' : 'with you'}` : ''}.`
}
function works(w: World): Work[] {
  const s = w.state, out: Work[] = [], add = (b: Built, d: number, what: FormName, is: string, begun?: Built) => {
    const near = d < NEAR, says = wants(what, haveAt(s, b, near), begun), enough = /is enough for that/.test(says), whole = /^All that it takes/.test(says)
    if (near || (d < WALK && says !== wants(what, {}, begun))) // from far away only when he carries something for it
      out.push({ id: b.id, rank: enough || whole ? (near ? 0 : 1) : near ? 2 : 3, d, says: `${is} ${takesLine(says, near)}` })
  }
  for (const b of s.built) if (b.left > 0 && !b.held && b.what !== 'mailbox') {
    const d = distanceTo(b, s.x, s.z), name = nameOf(called(b), b.what), home = b.site ? homesOf(s.built).find(h => h.id === b.site) : undefined, is = isAre(name), how = farOf(b)
    add(b, d, b.what as FormName, `${big(the(name))}${home ? ` of ${homeName(home)}` : how === 'only begun' ? '' : ' that you began'} ${is} ${where(s, b, d)}, and ${is === 'are' ? 'they are' : 'it is'} ${how}.`, b)
  }
  for (const h of homesOf(s.built)) if (h.kind === 'shelter' && partOf(h, 'frame')?.left === 0 && !partOf(h, 'cover')) { const b = h.parts[0]!; add(b, distanceTo(b, s.x, s.z), 'cover', `${big(homeName(h))} has no cover, and rain comes in.`) }
  return out.sort((a, b) => a.rank - b.rank || a.d - b.d).filter((o, i, all) => all.findIndex(p => p.says === o.says) === i) // two that are the same to him are one sentence
}

/** The trap beside him, else the one that he has not looked into for the longest time. Only what he saw: what is in it now he cannot know from far away. */
function trapLine(w: World, hungry: boolean): string | undefined {
  const s = w.state, now = w.now(), looks = w.grown.feels?.looks ?? {}, traps = s.built.filter(isTrap), here = traps.filter(b => far(b, s) < BESIDE).sort((a, b) => far(a, s) - far(b, s))[0], b = here ?? [...traps].sort((a, b) => (looks[a.id]?.at ?? 0) - (looks[b.id]?.at ?? 0))[0]
  if (!b) return
  const name = big(your(nameOf(called(b), 'fish trap')))
  if (here) { const n = s.heaps.find(h => h.in === b.id)?.has.fish?.n ?? 0; return `${name} is beside you. ${n > 1 ? `${big(NUMBERS[n] ?? 'many')} fish are in it.` : n ? 'A fish is in it.' : 'No fish is in it now.'}` }
  const o = looks[b.id], since = o ? now - o.at : 0
  if (!hungry && since < LOOKED) return
  const day = o && (AGO[dayNumber(s.born, now) - dayNumber(s.born, o.at)] ?? 'many days ago'), seen = !o ? '' : o.is === 'made' ? ' You have not looked into it since you made it.' : o.is === 'unknown' ? (since >= LONG_AGO ? ' You have not looked into it for a long time.' : '') : ` You last looked into it ${day}${day === 'many days ago' ? '' : `, ${timeWords(o.at)}`}.`
  return `${name} lies ${where(s, b)}.${seen}`
}

const foods = (g: Goods) => Object.entries(g).filter(([k, b]) => stuff(k)?.food && b.n > 0)
/** His food as he last saw it. Not what swam into a trap or what the water or a hand laid somewhere: he cannot know that. */
function stores(w: World): Heap[] {
  const s = w.state, traps = new Set(s.built.filter(b => b.what === 'fish trap').map(b => b.id)), strange = new Set(s.hand?.signs.filter(g => g.kind === 'here').map(g => g.of))
  return [...(w.grown.needs?.stores ?? s.heaps)].filter(h => !(h.in && traps.has(h.in)) && !h.id.startsWith('w') && !strange.has(h.id) && foods(h.has).length)
}
const LASTS: readonly [days: number, says: string][] = [[0.35, 'It is only a few bites.'], [0.75, 'It is less than you eat in one day.'], [1.5, 'It is enough for about a day.'], [3, 'It is enough for about two days.'], [Infinity, 'It is enough for some days.']]
function foodLine(w: World, home: Home | undefined, all: Heap[]): string | undefined {
  const s = w.state, pot = inPot(s.pot, w.now()), carried = pot && s.carry.pot ? pot : undefined, with_ = foods(s.carry).length > 0
  if (!home) return with_ || all.length || pot ? undefined : 'You have no food.'
  const homes = homesWith(s, home), inHome = (p: Pt) => homes.find(h => atHome(p, h))
  const food = homes.map(h => {
    const sum = new Map<string, number>(), cooks = pot && !carried && pot.x !== undefined && inHome({ x: pot.x, z: pot.z! }) === h ? pot : undefined
    for (const o of all) if (inHome(o) === h) for (const [k, b] of foods(o.has)) sum.set(k, (sum.get(k) ?? 0) + b.n)
    const kinds = [...sum].sort((a, b) => stuff(b[0]).food! * b[1] - stuff(a[0]).food! * a[1]), what = [...(cooks ? [`${nameOf(cooks.name, 'soup')} in the pot`] : []), ...kinds.slice(0, 3).map(([k, n]) => amount(k, n))]
    const days = (kinds.reduce((n, [k, m]) => n + stuff(k).food! * m, 0) + (cooks ? cooks.bowls * (cooks.food ?? 20) : 0)) / FOOD_A_DAY
    return { h, some: what.length > 0, what: `${list(what)}${kinds.length > 3 ? ' and more' : ''} to eat. ${LASTS.find(([d]) => days < d)![1]}` }
  }), here = food[0]!, other = food.find(o => o !== here && o.some), name = homeName(home), its = other && (homeName(other.h) === name ? name.replace(/^your /, 'your other ') : homeName(other.h))
  if (here.some) return `${atHome(s, home) ? 'Here at home you have' : 'At home you left'} ${here.what}${other ? ` There is more to eat in ${its}.` : ''}`
  if (other) return `There is no food in ${name}. In ${its}, ${where(s, other.h)}, you left ${other.what}`
  return `You have no food at home${carried ? `, and ${nameOf(carried.name, 'soup')} is in the pot that you carry` : with_ ? '' : ', and none with you'}.`
}
const atHome = (p: Pt, h: Home) => far(p, h) < AROUND

/** Food that lies outside, else a mat that he can carry. The nearest one, and not what is beside him. */
function outsideLine(w: World, home: Home | undefined, all: Heap[]): string | undefined {
  const s = w.state, homes = homesWith(s, home), away = <T extends Pt>(o: T[]) => o.filter(p => far(p, s) >= BESIDE && !homes.some(h => atHome(p, h))).sort((a, b) => far(a, s) - far(b, s))[0], h = away(all), at = (p: Pt) => { const place = placeAt(s, p), here = placeAt(s, s); return place && place !== here ? `at ${place}, ${where(s, p)}` : where(s, p) }
  if (h) { const f = foods(h.has), what = list(f.slice(0, 2).map(([k, b]) => amount(k, b.n))), one = f.length === 1 && (f[0]![1].n === 1); return `${big(what)} ${one ? 'lies' : 'lie'} ${at(h)}, where you last saw ${one ? 'it' : 'them'}.` }
  const mat = home && away(s.built.filter(b => isMat(b) && !b.held && b.left <= 0))
  return mat && `${big(your(nameOf(called(mat), 'mat')))} lies outside ${at(mat)}.`
}

/** All that he knows of this moment, the most important first, MOST_LINES at most. The same moment gives the same words. */
export function presentOf(world: World): string[] {
  const s = world.state
  if (!grows('sense') || s.died) return []
  const steps = Object.fromEntries((world.grown.needs?.all ?? []).map(o => [o.key, o.step])) as Partial<Record<NeedKey, NeedStep>>, hungry = (steps.food ?? 0) > 0, pain = Math.max(0, ...Object.values(steps)), home = homeOf(s), all = stores(world)
  const food = [trapLine(world, hungry), foodLine(world, home, all)], outside = outsideLine(world, home, all), most = pain >= 4 ? 0 : pain === 3 || s.body.sick ? 1 : 2, [first, second] = works(world).slice(0, most)
  const lines = (told: Work[]) => { const work = told.map(o => o.says); return [pawsLine(world), bodyLine(world, steps), placeLine(world, home, told), ...((steps.food ?? 0) >= 2 ? [...food, ...work] : [...work, ...food]), outside].filter(t => t !== undefined) }
  const main = lines(first ? [first] : [])
  return (second && main.length < MOST_LINES ? lines([first!, second]) : main).slice(0, MOST_LINES).map(sayable)
}
