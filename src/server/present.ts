/**
 * What he always knows without thinking of it: what is in his paws, how his body is, where he is and where his home is, the work that he can finish, his trap, his food at home and what lies outside.
 * It goes into each thought, also when nothing of it is new. Facts only, no advice and no digits. It reads, and changes nothing. Only with "sense".
 */
import { stepOf } from '../shared/age.ts'
import { isMat } from '../shared/apart.ts'
import { isBed } from '../shared/clothes.ts'
import { dayNumber, HOUR, hourOf, partOfDay, timeWords } from '../shared/clock.ts'
import { list, plainOf, spark, stuff, type FormName, type Have } from '../shared/craft.ts'
import { grows, mayReachHim } from '../shared/grow.ts'
import { distanceTo, exposure, homeAt, homesOf, inPot, isStray, partOf, placesOf, roofed, type Built, type Goods, type Heap, type Home } from '../shared/made.ts'
import { atHome, foodHeaps, homeOf, homesWith, larders } from '../shared/store.ts'
import { trapCalled } from '../shared/ties.ts'
import { FOOD_A_DAY, type NeedKey, type NeedStep } from '../shared/need.ts'
import { isLight, lightHours, rainAt, snowfall, wetness, wind, yearDay, YEAR } from '../shared/seasons.ts'
import { knownPlaces } from '../shared/seen.ts'
import { isDeed } from '../shared/speech.ts'
import type { State } from '../shared/state.ts'
import { called, farOf, homeCalled, onlyPosts, wants } from './begun.ts'
import { woodAt, whyOut, type AtHome } from './firewood.ts'
import { howFills, knowsFood } from './forage.ts'
import { isTrap } from './belly.ts'
import { sayable } from './sayable.ts'
import { WALK, where } from './sights.ts'
import { AGO } from './today.ts'
import type { Lore } from './lore.ts'
import type { Kept } from './needs.ts'
import type { World } from './world.ts'

export const MOST_LINES = 8
const BESIDE = 3, AROUND = 6, NEAR = 9, CLOSE = 12 // metres: beside him, round a work or his home, so near he hears of each work, and so near food that he left comes to his mind more often
const LOOKED = 8 * HOUR, LONG_AGO = 12 * HOUR, WELL_AGAIN = 12 * HOUR, DUSK = 2 * HOUR
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
type Pt = { x: number; z: number }

const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)
const an = (t: string) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`, isAre = (t: string) => (/(?<!s)s$/.test(t.split(/ (?:of|on|for|in|with|from) /)[0]!) ? 'are' : 'is') // the first noun counts: "the cover on the sticks is"
/** "eight sticks", "a bunch of long grass", "many reeds". */
export const amount = (what: string, n: number) => (n === 1 ? an(stuff(what).one) : `${NUMBERS[n] ?? 'many'} ${stuff(what).many}`)
/** A name of his own as it is, when it can stand in a sentence. Else what the thing is. */
const nameOf = (name: string, what: string) => (mayReachHim(`You see ${name}.`) ? name : what), own = (t: string) => /^\p{Lu}/u.test(t)
const your = (name: string) => (own(name) ? name : `your ${name.replace(/^(the|my|your|an?) /i, '')}`), the = (name: string) => (own(name) ? name : `the ${name.replace(/^the /i, '')}`)
/** The place of the land that is there: "the stream". */
function placeAt(s: State, p: Pt): string | undefined {
  const near = knownPlaces(s).filter(k => k.id).map(k => ({ name: k.name, d: Math.min(...[k.at, k.stand].map(q => Math.hypot(q[0] - p.x, q[1] - p.z))) })).filter(k => k.d < 8).sort((a, b) => a.d - b.d)[0]
  return near && the(nameOf(near.name, 'water'))
}

// ---- one line for each

function pawsLine(w: World): string {
  const s = w.state, held = w.held(), pulls = w.grown.by('cart', c => c.holds), all = [...(pulls ? [pulls] : []), ...Object.entries(s.carry).filter(([, b]) => b.n > 0).map(([k, b]) => amount(k, b.n)), ...(held ? [[the(nameOf(held.name, 'thing that you found')), w.grown.by('cup', c => c.holds(held.id))].filter(Boolean).join(' ')] : [])]
  const rides = w.grown.by('ride', r => r.holds)
  if (rides) return all.length ? `${rides} With you ${all.length > 1 ? 'are' : 'is'} ${list(all)}.` : rides
  if (!all.length) return 'You have nothing in your paws.'
  const is = (ok: (k: string, b: Goods[string]) => boolean) => Object.entries(s.carry).filter(([k, b]) => ok(k, b)).map(([k, b]) => (b.n === 1 && !/ of /.test(stuff(k).one) ? stuff(k).one : plainOf(k))), verb = (k: string[]) => (k.length > 1 ? 'are' : isAre(k[0]!))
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
const bedsIn = (s: State, h: Home) => s.built.filter(b => isBed(b) && homeAt(s.built, b.x, b.z, 0.5)?.id === h.id)
/** A shelter that has no roof yet is only begun, and it is not called his. */
const livesIn = (h: Home) => (homeCalled(h) === 'the shelter that you began' ? homeCalled(h) : homeName(h))
/** told: the works that have a line of their own. A bed among them is not named here once more. */
function placeLine(w: World, home: Home | undefined, told: Work[]): string {
  const s = w.state, now = w.now(), in_ = homeAt(s.built, s.x, s.z), inside = in_ && grows('home') && (isStray(in_, s.built) || onlyPosts(in_)) ? undefined : in_, dark = !inside && isLight(now, s) && !isLight(now + DUSK, s) ? ' Soon it will be dark.' : ''
  if (inside) { const [bed] = bedsIn(s, inside); return `You are in ${livesIn(inside)}${bed && distanceTo(bed, s.x, s.z) < 1 ? ', at your bed' : ''}.${bed ? '' : ' There is no bed in it.'}` }
  if (home && distanceTo(home.parts[0]!, s.x, s.z) < BESIDE) return `You are at ${livesIn(home)}.${dark}`
  const at = placeAt(s, s), here = at ? `You are at ${at}. ` : ''
  if (home) return `${here}${big(livesIn(home))} is ${where(s, home)}.${dark}`
  const bed = w.grown.ties?.bed(s), real = bed && s.built.find(b => far(b, bed) < 1 && called(b) === bed.name) // where he knows it, and the bed itself when it is there
  return `${here}${bed ? `You have no roof.${told.some(o => o.id === real?.id) ? '' : ` ${big(your(nameOf(bed.name, 'bed')))} lies ${where(s, bed, real && distanceTo(real, s.x, s.z))}.`}` : 'You have no roof and no bed.'}${dark}`
}

const DRY = 0.25, NOT_WET = 0.4, HOT_ASH = 3 * HOUR, LOW_FIRE = HOUR, WET_FUR = 0.3 // from NOT_WET on the line of his paws says that it is wet
/** He reads this when all that a fire begins with is here. src/server/mind.ts looks for it, and then a step of his own plan that speaks of a fire comes to his mind too. */
export const ALL_FOR_FIRE = 'that is all that a fire begins with.'
/** The fire that he sees, else what he has for one. That his things are dry again is said, because he only heard that they were wet. For one that does not burn yet only when it matters: raw fish, cold, wet fur or the dark. */
function fireLine(w: World, home: Home | undefined, all: Heap[], cold: boolean): string | undefined {
  const s = w.state, now = w.now(), { tries } = w.making, have = tries.have(), sticks = Object.keys(have).filter(k => stuff(k).long && stuff(k).stiff! > 0.5 && !stuff(k).flat && !stuff(k).tool)
  const raw = !!have.fish || (!!home && all.some(h => h.has.fish && atHome(h, home))), fish = raw ? ' Raw fish can make a belly ill, and fish from a fire does not.' : ''
  const [f] = s.fires.filter(f => f.until > now - HOT_ASH && far(f, s) <= WALK).sort((a, b) => Number(a.until <= now) - Number(b.until <= now) || far(a, s) - far(b, s)), d = f ? far(f, s) : Infinity
  if (f && d < NEAR) {
    const at = d < 2 ? 'beside you' : where(s, f, d)
    if (f.until <= now) return `The fire is out, ${at}. Its ash is still warm.`
    const rains = wetness(now, s) * exposure(s.built, f.x, f.z).rain > 0.05, low = f.until - now < LOW_FIRE
    return `The fire burns ${at}${low ? ', and it is low' : d < 2 ? ', and it is warm there' : ''}.${rains ? ' The rain falls into it, and it gets smaller.' : ''}${low && sticks.length ? ` You have ${list(sticks.map(plainOf))} that it can eat.` : ''}${fish}`
  }
  if (!raw && !cold && s.body.wet <= WET_FUR && isLight(now, s)) return
  if (f) return `The fire that you left lies ${where(s, f)}.${fish}`
  const wet = (k: string) => Math.min(...[s.carry, ...tries.heaps().map(h => h.has)].flatMap(g => g[k]?.wet ?? [])), [fine] = Object.keys(have).filter(k => (stuff(k).tinder ?? 0) >= 0.5 && !stuff(k).long && wet(k) <= NOT_WET).sort((a, b) => wet(a) - wet(b))
  if (!fine || !sticks.length) return
  const e = exposure(s.built, s.x, s.z), stones = Object.keys(have).filter(k => stuff(k).hard && !stuff(k).tool), hit = !!have.flint && stones.reduce((n, k) => n + have[k]!, 0) > 1, use: Have = { [fine]: 1, ...Object.fromEntries((hit ? [...sticks, ...stones] : sticks).map(k => [k, have[k]!])) }
  if (spark(use, hit ? 'hit' : 'rub', 1 - wet(fine), s.skills['making fire']?.level ?? 0, rainAt(now, s) * e.rain, wind(now, s) * e.wind).luck < 0.1) return
  return `No fire burns here. The ${plainOf(fine)} that you have ${isAre(plainOf(fine))} ${wet(fine) <= DRY ? 'dry' : 'almost dry'}. With ${list([...(hit ? stones.map(k => `the ${plainOf(k)}`) : []), ...sticks.map(k => `the ${plainOf(k)}`)])}, ${ALL_FOR_FIRE}${fish}`
}

const EATS: Record<AtHome['lasts'], string> = { 0: '', 1: 'a fire eats that in a short time.', 2: 'a fire eats that in less than an evening.', 3: 'that feeds a fire in the evening, and not through a whole night.', 4: 'that feeds a fire through a whole night.' }
/** His wood as he hears of his food, with what a fire eats, and not that it is for a fire. A fire that burns takes wet wood as dry wood. From far away he cannot know if the rain came to it. */
function woodSays(s: State, now: number, home: Home, { has, wet, lasts, held }: AtHome): string {
  const here = atHome(s, home), all = Object.entries(has), one = all.length === 1 && all[0]![1] === 1, falls = here && lasts > 2 ? (snowfall(now, s) > 0.1 ? 'snow' : rainAt(now, s) > 0.05 ? 'rain' : '') : ''
  if (!lasts) return `You have no sticks, poles or logs for a fire ${here ? 'here ' : ''}at home.`
  return `${here ? 'Here at home you have' : 'At home you left'} ${list(all.map(([k, n]) => amount(k, n)))}${held ? ', with what is in your paws' : ''}.${here && wet !== 'no' ? ` ${one ? 'It' : wet === 'all' ? 'All of it' : 'A part of it'} is wet, and a fire that burns eats wet wood too.` : ''} ${falls ? `When no ${falls} falls into it, ${EATS[lasts]}` : big(EATS[lasts])}`
}
const TOWARDS = 3 // hours: so long before the dark he thinks of his wood
/** With "home": in the morning why his fire is out, towards the evening and beside a low fire how much wood he has. Not again while it is the same. */
function woodLine(w: World, home: Home | undefined): string | undefined {
  const s = w.state, now = w.now(), { firewood } = w.making.tries, wood = woodAt(s, now, home)
  if (!wood || !home || s.activity.kind === 'sleep') return
  const out = whyOut(s, now), h = hourOf(now), low = s.fires.some(f => f.until > now && f.until - now < LOW_FIRE && far(f, s) < NEAR), said = `${wood.lasts}`, evening = lightHours(now, s).to - TOWARDS
  if (out && firewood.due('out', `${s.woke}`, Infinity)) { firewood.due('wood', said, 0); return `${out} ${woodSays(s, now, home, wood)}` }
  return firewood.dueWood(said, h >= evening ? now - (h - evening) * HOUR : undefined, low) ? woodSays(s, now, home, wood) : undefined
}
/** For his dream: how much wood lies at his home. */
export const woodFor = (w: World): string | undefined => { const s = w.state, home = homeOf(s), wood = woodAt(s, w.now(), home); return wood && home && woodSays(s, w.now(), home, wood) }

/** rank: what he can finish comes first. lacks: the stuff that is neither with him nor at the work, one list for each part of it, and one kind of a list is enough. at: where the work is. */
type Work = { id: string; rank: number; d: number; says: string; lacks: string[][]; at: Pt; is: string; holds: boolean } // is: how far it is and what is missing, without where it stands and what he has. holds: he carries something that goes into it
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
/** The kinds after "You have no" in what wants() says. */
const lacksIn = (says: string): string[][] => / You have no (.+) here\.$/.exec(says)?.[1]!.split(', and no ').map(part => part.split(/, | or /)) ?? []
function works(s: State): Work[] {
  const out: Work[] = [], add = (b: Built, d: number, what: FormName, is: string, begun?: Built) => {
    const near = d < NEAR, says = wants(what, haveAt(s, b, near), begun), enough = /is enough for that/.test(says), whole = /^All that it takes/.test(says)
    if (near || (d < WALK && says !== wants(what, {}, begun))) // from far away only when he carries something for it
      out.push({ id: b.id, rank: enough || whole ? (near ? 0 : 1) : near ? 2 : 3, d, is: `${what} ${begun ? farOf(begun) : ''} ${wants(what, {}, begun)}`, holds: wants(what, haveAt(s, b, false), begun) !== wants(what, {}, begun), says: `${is} ${takesLine(says, near)}`, lacks: lacksIn(near ? says : wants(what, haveAt(s, b, true), begun)), at: { x: b.x, z: b.z } })
  }
  for (const b of s.built) if (b.left > 0 && !b.held && b.what !== 'mailbox') {
    const d = distanceTo(b, s.x, s.z), name = nameOf(called(b), b.what), home = b.site ? homesOf(s.built).find(h => h.id === b.site) : undefined, is = isAre(name), how = farOf(b), stray = !!home && isStray(home, s.built)
    if (stray && d >= NEAR) continue // it is not his home, and what he carries is not for it
    // With "home": one begun post beside his shelter is not yet a house to him, and no part of the shelter.
    const of = !home ? (how === 'only begun' ? '' : ' that you began') : stray ? ' of another shelter' : grows('home') && onlyPosts(home) ? ` that you began${homesOf(s.built).some(h => h.kind === 'shelter' && far(h, home) < AROUND * 2) ? ' outside your shelter' : ''}` : ` of ${homeName(home)}`
    add(b, d, b.what as FormName, `${big(the(name))}${of} ${is} ${where(s, b, d)}, and ${is === 'are' ? 'they are' : 'it is'} ${how}.`, b)
  }
  for (const h of homesOf(s.built)) if (h.kind === 'shelter' && partOf(h, 'frame')?.left === 0 && !partOf(h, 'cover') && !(isStray(h, s.built) && far(h, s) >= NEAR)) { const b = h.parts[0]!; add(b, distanceTo(b, s.x, s.z), 'cover', `${isStray(h, s.built) ? `Another shelter, ${where(s, h)},` : big(homeName(h))} has no cover, and rain comes in.`) }
  return out.sort((a, b) => a.rank - b.rank || a.d - b.d).filter((o, i, all) => all.findIndex(p => p.says === o.says) === i) // two that are the same to him are one sentence
}

/** Only with "lore": the work that he thinks of first, with where he knew the stuff that it lacks. kind: that stuff. lore.ts asks for it too, so that its own fact of the day is about another one. */
export function placeForWork(s: State, lore: Pick<Lore, 'forWork'>, now: number, first = works(s)[0]): { kind: string; says: string } | undefined {
  const knows = first?.lacks.length ? lore.forWork(first.lacks, first.at, s, now) : undefined
  return knows && { kind: knows.kind, says: `${first!.says} ${knows.says}` }
}

/** The trap beside him, else the one that he has not looked into for the longest time. Only what he saw: what is in it now he cannot know from far away. */
const trapHere = (s: State) => s.built.filter(b => isTrap(b) && far(b, s) < BESIDE).sort((a, b) => far(a, s) - far(b, s))[0]
function trapLine(w: World, hungry: boolean): string | undefined {
  const s = w.state, now = w.now(), looks = w.grown.feels?.looks ?? {}, traps = s.built.filter(isTrap), here = trapHere(s), b = here ?? [...traps].sort((a, b) => (looks[a.id]?.at ?? 0) - (looks[b.id]?.at ?? 0))[0]
  if (!b) return
  const name = big(trapCalled(s, b)) // the one beside him is always the nearest
  if (here) { const n = s.heaps.find(h => h.in === b.id)?.has.fish?.n ?? 0; return `${name} is beside you. ${n > 1 ? `${big(NUMBERS[n] ?? 'many')} fish are in it.` : n ? 'A fish is in it.' : 'No fish is in it now.'}` }
  const o = looks[b.id], since = o ? now - o.at : 0
  if (!hungry && since < LOOKED) return
  const day = o && (AGO[dayNumber(s.born, now) - dayNumber(s.born, o.at)] ?? 'many days ago'), seen = !o ? '' : o.is === 'made' ? ' You have not looked into it since you made it.' : o.is === 'unknown' ? (since >= LONG_AGO ? ' You have not looked into it for a long time.' : '') : ` You last looked into it ${day}${day === 'many days ago' ? '' : `, ${timeWords(o.at)}`}.`
  return `${name} lies ${where(s, b)}.${seen}`
}

const foods = (g: Goods) => Object.entries(g).filter(([k, b]) => stuff(k)?.food && b.n > 0)
/** His food as he last saw it. Not what swam into a trap or what the water or a hand laid somewhere: he cannot know that. */
const stores = (w: World): Kept[] => foodHeaps(w.state, w.grown.needs?.stores)
const LASTS: readonly [days: number, says: string][] = [[0.35, 'It is only a few bites.'], [0.75, 'It is less than you eat in one day.'], [1.5, 'It is enough for about a day.'], [3, 'It is enough for about two days.'], [Infinity, 'It is enough for some days.']]
function foodLine(w: World, home: Home | undefined, all: Heap[]): string | undefined {
  const s = w.state, pot = inPot(s.pot, w.now()), carried = pot && s.carry.pot ? pot : undefined, with_ = foods(s.carry).length > 0
  if (!home) return with_ || all.length || pot ? undefined : 'You have no food.'
  const homes = homesWith(s, home), inHome = (p: Pt) => homes.find(h => atHome(p, h))
  const food = larders(s, all, homes).map(({ h, heaps }) => {
    const sum = new Map<string, number>(), cooks = pot && !carried && pot.x !== undefined && inHome({ x: pot.x, z: pot.z! }) === h ? pot : undefined
    for (const o of heaps) for (const [k, b] of foods(o.has)) sum.set(k, (sum.get(k) ?? 0) + b.n)
    const kinds = [...sum].sort((a, b) => stuff(b[0]).food! * b[1] - stuff(a[0]).food! * a[1]), what = [...(cooks ? [`${nameOf(cooks.name, 'soup')} in the pot`] : []), ...kinds.slice(0, 3).map(([k, n]) => amount(k, n))]
    const days = (kinds.reduce((n, [k, m]) => n + stuff(k).food! * m, 0) + (cooks ? cooks.bowls * (cooks.food ?? 20) : 0)) / FOOD_A_DAY
    return { h, some: what.length > 0, what: `${list(what)}${kinds.length > 3 ? ' and more' : ''} to eat. ${LASTS.find(([d]) => days < d)![1]}` }
  }), here = food[0]!, other = food.find(o => o !== here && o.some), name = homeName(home), its = other && (homeName(other.h) === name ? name.replace(/^your /, 'your other ') : homeName(other.h))
  if (here.some) return `${atHome(s, home) ? 'Here at home you have' : 'At home you left'} ${here.what}${other ? ` There is more to eat in ${its}.` : ''}`
  if (other) return `There is no food in ${name}. In ${its}, ${where(s, other.h)}, you left ${other.what}`
  return `You have no food at home${carried ? `, and ${nameOf(carried.name, 'soup')} is in the pot that you carry` : with_ ? '' : ', and none with you'}.`
}

/** Does he think of this food again? When he has not heard of it since he saw it, once on each day, and each hour when he is hungry or not far from it. */
const comes = (h: Kept, s: State, now: number, soon: boolean) => h.told === undefined || dayNumber(s.born, h.told) !== dayNumber(s.born, now) || (soon && now - h.told >= HOUR)
const MEAL = 8 // points of food. Less than that far away is no meal, and he thinks of it only near it or when the hunger presses
/** Food that lies outside, else a mat that he can carry. The nearest one, and not what is beside him. */
function outsideLine(w: World, home: Home | undefined, all: Kept[], hungry: boolean, really: boolean): { id?: string; says: string; comes: boolean } | undefined {
  const s = w.state, homes = homesWith(s, home), away = <T extends Pt>(o: T[]) => o.filter(p => far(p, s) >= BESIDE && !homes.some(h => atHome(p, h))).sort((a, b) => far(a, s) - far(b, s))[0], meal = (h: Kept) => foods(h.has).reduce((n, [k, b]) => n + stuff(k).food! * b.n, 0) >= MEAL || really || far(h, s) < CLOSE, h = away(all.filter(meal)) ?? away(all), at = (p: Pt) => { const place = placeAt(s, p), here = placeAt(s, s); return place && place !== here ? `at ${place}, ${where(s, p)}` : where(s, p) }
  if (h) {
    const f = foods(h.has), what = list(f.slice(0, 2).map(([k, b]) => amount(k, b.n))), one = f.length === 1 && (f[0]![1].n === 1), days = h.at === undefined ? 0 : dayNumber(s.born, w.now()) - dayNumber(s.born, h.at)
    return { id: h.id, says: days < 1 ? `${big(what)} ${one ? 'lies' : 'lie'} ${at(h)}, where you last saw ${one ? 'it' : 'them'}.` : `You left ${what} ${at(h)}, and you last saw ${one ? 'it' : 'them'} ${days < 2 ? 'yesterday' : days < 7 ? 'some days ago' : 'many days ago'}.`, comes: meal(h) && comes(h, s, w.now(), hungry || far(h, s) < CLOSE) }
  }
  const mat = home && away(s.built.filter(b => isMat(b) && !b.held && b.left <= 0))
  return mat && { says: `${big(your(nameOf(called(mat), 'mat')))} lies outside ${at(mat)}.`, comes: true }
}

/** Only with "turns". In the winter and in the last weeks before it, what he has at home and with him is less than he eats in one day. What lies further away does not count: in the frost it is no store. Then his food matters before he is hungry: when he is, the day is over and he freezes too. All that he reads of it is as without "turns". */
export function lean(w: World): boolean {
  const s = w.state, year = yearDay(w.now(), s) / YEAR
  if (year < COLD_NEAR) return false
  const homes = homesWith(s), here = (p: Pt) => homes.some(h => atHome(p, h)), pot_ = inPot(s.pot, w.now()), pot = pot_ && (s.carry.pot || (pot_.x !== undefined && here({ x: pot_.x, z: pot_.z! }))) ? pot_ : undefined, all = [s.carry, ...stores(w).filter(here).map(h => h.has)].flatMap(foods).reduce((n, [k, b]) => n + stuff(k).food! * b.n, 0) + (pot ? pot.bowls * (pot.food ?? 20) : 0)
  return all < FOOD_A_DAY
}
const COLD_NEAR = 2 / 3 // of his year: the last third of the autumn, and then the winter
/** Not hungry: one line of his food at most, at his trap, at his home, or in the morning and in the evening, and not the same one again and again. */
function fewWords(w: World, home: Home | undefined, all: Heap[], heard: Heard): string | undefined {
  const s = w.state, now = w.now(), trap = trapLine(w, false), here = !!home && atHome(s, home), part = partOfDay(now), says = trap?.includes(' is beside you.') ? trap : here ? foodLine(w, home, all) : MORNING_AND_EVENING.test(part) ? trap ?? foodLine(w, home, all) : undefined
  return says && heard.food?.text === says && now - heard.food.at < SAME_FOOD ? undefined : says
}

/** All that he knows of this moment, the most important first, MOST_LINES at most. The same moment gives the same words. */
export const presentOf = (world: World): string[] => presentAt(world, true).lines
/** Only with "turns": what he heard of his food last, and on which day of the mat that lies outside. Below real hunger the same line comes again only after some hours. */
export type Heard = { food?: { text: string; at: number }; mat?: number; works?: Record<string, string> } // works: how each work stood when he last heard of it in this conversation
const SAME_FOOD = 3 * HOUR, MORNING_AND_EVENING = /^(morning|evening)$/
const BESIDE_WORK = 1.5 // metres: where() calls it "beside you"
/** Does this work come to his mind now? When it is new to him in this conversation or stands in another way than he heard, when he has all for it now and had not, when he is beside it, or when he holds something for it. */
const isNews = (o: Work, was?: string): boolean => o.d < BESIDE_WORK || o.holds || !was?.startsWith(o.is) || (o.rank < 2 && !was.endsWith(ENOUGH))
const ENOUGH = ' +', heardAs = (o: Work, was?: string) => `${o.is}${o.rank < 2 || (was?.startsWith(o.is) && was.endsWith(ENOUGH)) ? ENOUGH : ''}`
/** The same for a thought. known: the works that he does not hear of now, because he knows how they stand. all: also what he heard a short time ago. left: the heap outside that a line is about. When that line has reached him, needs.ts keeps it. trap: the one beside him, when a line says what is in it. When that has reached him, he has looked into it. */
export function presentAt(world: World, all_ = false, heard?: Heard): { lines: string[]; known?: string[]; left?: string; trap?: Built; heard?: Heard } {
  const s = world.state
  if (!grows('sense') || s.died) return { lines: [] }
  const steps = Object.fromEntries((world.grown.needs?.all ?? []).map(o => [o.key, o.step])) as Partial<Record<NeedKey, NeedStep>>, turns = grows('turns'), bare = turns && lean(world), hungry = (steps.food ?? 0) > (turns && !bare ? 1 : 0), pain = Math.max(0, ...Object.values(steps)), home = homeOf(s), all = stores(world)
  const lies = outsideLine(world, home, all, hungry, (steps.food ?? 0) > 1), few = turns && !bare && !hungry && !!heard, today = dayNumber(s.born, world.now()), mat = !!lies && !lies.id, outside = lies && (few && !mat ? false : mat && turns && !bare && heard ? heard.mat !== today : all_ || lies.comes) ? lies.says : undefined, foodSeen = hungry ? knowsFood(s, world.now(), { others: (id, at) => !!world.grown.by('learns', l => l.others(id, at)), worn: world.grown.by('trails', t => t.file)?.wear, tried: world.tried, told: outside }) : undefined, fills = hungry ? howFills(s, [...Object.keys(s.carry), ...all.flatMap(h => Object.keys(h.has))].filter(k => stuff(k)?.food)) : undefined
  const food = few ? [fewWords(world, home, all, heard!)] : [trapLine(world, hungry), [foodLine(world, home, all), fills].filter(Boolean).join(' ') || undefined, foodSeen], fire = fireLine(world, home, all, (steps.warm ?? 0) > 0), most = pain >= 4 ? 0 : pain === 3 || s.body.sick ? 1 : 2, open = works(s).slice(0, most), now = open.filter(o => !turns || !heard || isNews(o, heard.works?.[o.id])), [work, second] = now, known = work && world.grown.by('lore', l => placeForWork(s, l, world.now(), work)), first = known ? { ...work, says: known.says } : work
  const lines = (told: Work[]) => { const work = told.map(o => o.says); return [pawsLine(world), bodyLine(world, steps), placeLine(world, home, told), fire, ...((steps.food ?? 0) >= 2 ? [...food, ...work] : [...work, ...food]), outside].filter(t => t !== undefined) }
  // What does not fit is his work, and not the food at the end: then he is hungry.
  // His wood is silent when something hurts, but not in the cold. It comes seldom, and then a work waits for it, or what lies outside: never his body or his food.
  const wood = !s.body.sick && !Object.entries(steps).some(([k, step]) => step >= 3 && k !== 'warm') ? woodLine(world, home) : undefined, room = MOST_LINES - (wood ? 1 : 0)
  const out = ([[first, second], [first], []].map(o => lines(o.filter(w => !!w))).find(l => l.length <= room) ?? lines([])).slice(0, room)
  const at = fire ? out.indexOf(fire) : -1
  if (wood && fire && /Here at home you have/.test(wood)) out[at] = fire.replace(/ You have [^.]* that it can eat\./, '') // it is said one time
  if (wood) out.splice(fire ? at + 1 : 3, 0, wood)
  const beside = trapHere(s), seen = food.find(f => f?.includes(' is beside you.'))
  const told = turns && heard ? { ...heard, ...(few && food[0] && out.includes(food[0]) && { food: { text: food[0], at: world.now() } }), ...(mat && outside && out.includes(outside) && { mat: today }), works: { ...heard.works, ...Object.fromEntries([first, second].flatMap(o => (o && out.includes(o.says) ? [[o.id, heardAs(o, heard.works?.[o.id])]] : []))) } } : undefined
  return { lines: out.map(sayable), ...(now.length < open.length && { known: open.filter(o => !now.includes(o)).map(o => sayable(o.says)) }), ...(lies?.id && outside && out.includes(outside) && { left: lies.id }), ...(beside && seen && out.includes(seen) && { trap: beside }), ...(told && { heard: told }) }
}
