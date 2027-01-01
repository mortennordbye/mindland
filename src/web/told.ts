/**
 * What the card says about a thing that somebody pressed: its name, what it is, what it is made of, since which day, and how worn it is. It reads only what every window has.
 * It is for a person who looks, never for him. What he wants with a thing ("for" on a heap) is his own and is not said: the window does not even get it.
 */
import { BIRDS, hogAt } from '../shared/animals.ts'
import { fresh } from '../shared/belongings.ts'
import { dayNumber, HOUR } from '../shared/clock.ts'
import { stateOf } from '../shared/clothes.ts'
import { list, partsOf, plainOf, some, stuff, type Have } from '../shared/craft.ts'
import { isYoung } from '../shared/felled.ts'
import { sits } from '../shared/gestures.ts'
import { bushName, newBushesNear, treeName } from '../shared/grove.ts'
import { felledAt, rocksNear, treesNear } from '../shared/land.ts'
import { design, done, homeAt, homesOf, HOT_ASH, leaksIn, roofed, vesselOf, type Built, type Goods } from '../shared/made.ts'
import { amountAt, counted, sourceOf, type Material } from '../shared/nature.ts'
import { isOwn, joinWords } from '../shared/own.ts'
import { COATS } from '../shared/pets.ts'
import { isPegs, pegsLeft, pegsOf } from '../shared/pegs.ts'
import { howWet, isStack, overIt } from '../shared/stack.ts'
import { isRing } from '../shared/stone.ts'
import { hangsOn, inOn, inside, roomIn } from '../shared/store.ts'
import type { Scene } from './found.ts'
import { smallBushes } from './sight.ts'
import { doing, named, partDone } from './words.ts'

/** sub: the line under the name. */
export type Told = { name: string; sub: string; lines: string[] }

const big = (t: string) => t && t[0]!.toUpperCase() + t.slice(1), an = (t: string) => `${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}`
/** Do things lie in it, or on it? */
const into = (b: Built) => !isOwn(b) && !hangsOn(b) && design(b.what).surface === undefined && inOn(b, '').startsWith('in')
const GAVE = 'He gave it this name'
const worn = (wear: number) => (wear < 0.01 ? 'As good as new' : wear < 0.3 ? 'In good shape' : wear < 0.42 ? 'A little worn' : wear < 0.6 ? 'Half worn' : wear < 0.8 ? 'Worn' : 'Almost in pieces')
/** All that is in it. The tool that he only used for it is not in it. */
const stuffOf = (b: Built): Have => { const all: Have = {}; for (const m of Object.values(b.mix)) for (const [k, n] of Object.entries(partsOf(m))) if (stuff(k) && Math.round(n) > 0 && !stuff(k).tool) all[k] = (all[k] ?? 0) + Math.round(n); return all }
/** The heavy ones first: poles, then rope, then grass. */
const counts = (h: Have) => list(Object.entries(h).sort(([a], [b]) => stuff(b).kg - stuff(a).kg).map(([k, n]) => some(n, k)))
const shown = (g: Goods, hung = false) => list(Object.entries(g).filter(([, b]) => b.n > 0).map(([k, b]) => { const how = fresh(b, k, hung); return some(b.n, k) + (how ? ` (${how})` : '') }))
/** The names that the world gives: plainName in shared/own.ts, a heap in trying.ts, and the first parts of a cart. They stay when he adds something else later. */
const WORLDS = /^(weave|lump|heap|cone|mark|bundle) of |^axle$|^(pole with two|frame on) /
/** Did he think of this name himself? */
const invented = (b: Built) => ((isOwn(b) && !isStack(b) && !isPegs(b)) || (b.what === 'figure' && !isRing(b))) && !WORLDS.test(b.name)

/** "It is a pile of 3 flat stones." */
function figure(b: Built): string {
  const parts = stuffOf(b), all = Object.values(parts).reduce((a, n) => a + n, 0), hard = Object.keys(parts).some(k => stuff(k).hard || (stuff(k).sticky ?? 0) > 0.5)
  return !all ? '' : isRing(b) ? `It is a ring of ${counts(parts)}.` : hard ? `It is a pile of ${counts(parts)}.` : `It is ${counts(parts)}, put up against each other.`
}
/** The day of a thing. "at" is the end of the work for what has a form, and the start for what is his own idea: that takes up to two hours, so late in the evening only its start is sure. A fish trap has no day, because its "at" is the last look for a fish. */
function since(born: number, b: Built): string {
  const day = dayNumber(born, b.at)
  return b.what === 'fish trap' && b.left <= 0 ? '' : `${b.left > 0 || ((isOwn(b) || isRing(b)) && dayNumber(born, b.at + 2 * HOUR) !== day) ? 'Begun' : 'Made'} on day ${day}. `
}
/** A wood stack: its cover, and how much wood lies in it and how dry that is. The cover says how worn it is, and without one the stack itself says it. */
function stacked({ s }: Scene, b: Built, burns: string | false | undefined): Told {
  const has = Object.entries(s.heaps.find(h => h.in === b.id)?.has ?? {}).filter(([, g]) => g.n > 0), full = has.reduce((n, [k, g]) => n + g.n * stuff(k).kg, 0) > roomIn(b) - 0.5, whole = b.left <= 0
  return { name: big(b.name), sub: !whole ? 'He is making it' : 'He keeps his wood in it', lines: [burns, has.length ? `In it: ${list(has.map(([k, g]) => `${some(g.n, k)} (${howWet(g.wet)})`))}.${full ? ' It is full.' : ''}` : 'No wood lies in it now.', overIt(b), `Made of ${counts(stuffOf(b))}.`, `${since(s.born, b)}${whole ? (/^N/.test(overIt(b)) ? `${worn(b.wear)}.` : '') : `${big(partDone(done(b)))}.`}`.trim()].filter((t): t is string => !!t) }
}
/** Pegs in a wall: what hangs on them, and how many of them are broken. */
function onPegsOf({ s }: Scene, b: Built, burns: string | false | undefined): Told {
  const has = s.heaps.find(h => h.in === b.id)?.has ?? {}, all = shown(has, true), gone = pegsOf(b) - pegsLeft(b), one = pegsOf(b) === 1, whole = b.left <= 0
  return { name: big(b.name), sub: !whole ? 'He is making it' : `${one ? 'A short stick' : 'Short sticks'} in the ${b.pegs!.side} wall of his house`, lines: [burns, all ? `On ${one ? 'it' : 'them'}: ${all}.` : `Nothing hangs on ${one ? 'it' : 'them'} now.`, gone > 0 && (one ? 'It is broken.' : pegsLeft(b) ? `${gone} of them ${gone === 1 ? 'is' : 'are'} broken.` : 'All of them are broken.'), `Made of ${counts(stuffOf(b))}.`, `${since(s.born, b)}${whole ? `${worn(b.wear)}.` : `${big(partDone(done(b)))}.`}`].filter((t): t is string => !!t) }
}
function made(w: Scene, b: Built): Told {
  const { s, next } = w, day = dayNumber(s.born, b.at), parts = stuffOf(b), whole = b.left <= 0, of = counts(parts), lines: string[] = []
  const burns = s.burns?.some(o => o.of === b.id) && 'It burns.', kept = s.heaps.filter(h => h.in === b.id).map(h => shown(h.has, hangsOn(b))).filter(Boolean), lies = s.items.filter(i => i.on === b.id && i.id !== s.holding).map(i => i.name)
  const holds = [kept.length && `${into(b) || (isOwn(b) && inOn(b, '').startsWith('in')) ? 'In' : 'On'} it: ${kept.join(', ')}.`, lies.length && `${into(b) ? 'In' : 'On'} it: ${list(lies)}.`]
  const add = (...all: (string | false | 0 | undefined)[]) => { for (const t of all) if (t) lines.push(t) }
  if (b.site) {
    const h = homesOf(s.built).find(h => h.id === b.site), own = h?.parts.find(p => p.home)?.home
    add(burns, leaksIn(b) ? `${worn(b.wear)}. The weather has ${b.wear > 0.5 ? 'torn large holes in' : 'worn'} it, and the rain comes in here.` : whole ? `Whole. ${worn(b.wear)}.` : `${big(partDone(done(b)))}.`, of && whole ? `Made of ${of} on day ${day}.` : of && `In it until now: ${of}.`, ...holds, own && `He calls this ${h!.kind} ${own}.`)
    return { name: big(b.what === 'post' && b.side ? `${b.side} post` : b.what === 'frame' ? 'leaning sticks' : b.what === 'cover' ? 'cover on the sticks' : named(b)), sub: `A part of his ${h?.kind ?? 'house'}`, lines }
  }
  if (isStack(b)) return stacked(w, b, burns)
  if (isPegs(b)) return onPegsOf(w, b, burns)
  if (b.what === 'mailbox') return { name: 'Mailbox', sub: 'Letters to him come into it', lines: [`It stands here since day ${day}.`] }
  const beds = s.built.filter(o => !o.held && (o.what === 'bed' || (o.what === 'bed of leaves' && /^bed/.test(o.name)))), isBed = beds.includes(b), room = homeAt(s.built, b.x, b.z)
  const his = isBed && (beds.length === 1 || (s.activity.kind === 'sleep' && s.activity.on === b.id) || (!!room && roofed(room) && !beds.some(o => o !== b && homeAt(s.built, o.x, o.z))))
  const join = isOwn(b) && Object.values(parts).reduce((a, n) => a + n, 0) > 1 ? joinWords(b.how ?? 'tie') : ''
  add(burns, b.what === 'figure' ? figure(b) : of && `Made of ${of}${join && `, ${join}`}.`, b.words && `On it stands: "${b.words}"`, ...holds)
  if (b.what === 'garden bed' && whole) {
    const i = s.built.filter(o => o.what === 'garden bed').indexOf(b), rows = next?.farm ? next.farm.beds.find(o => o.bed === b.id)?.rows.map(r => r?.crop) : s.rows.slice(i * 3, i * 3 + 3).map(r => r && (r.what ?? 'some plants')), all = [...new Set((rows ?? []).filter(r => !!r))] as string[]
    add(all.length ? `${big(list(all))} grow in it.` : 'Nothing grows in it now.')
  }
  add(`${since(s.born, b)}${whole ? worn(b.wear) : big(partDone(done(b)))}.`)
  return { name: big(b.name), sub: invented(b) ? GAVE : his ? 'He sleeps here' : isBed ? 'A bed that he made' : 'He made it', lines }
}

const WILD: Record<string, [name: string, what: string]> = { tit: ['Small bird', 'It lives in the bird house'], swallow: ['Swallow', 'A wild bird'], bat: ['Bat', 'It flies when it gets dark'], frog: ['Frog', 'A wild animal'], duck: ['Duck', 'A wild bird'], hoglet: ['Young hedgehog', 'A wild animal'], other: ['Another raccoon', 'She has her own camp'] }
/** How well it knows him, as far as a window can know: it came to stay with him, he gave it a name, or he has only seen it. */
const beast = (kind: string, name: string | null | undefined, met: boolean, what = ''): Told => ({ name: big(name ?? kind), sub: what || big(an(`wild ${kind}`)), lines: [...(name ? [`${GAVE}.`] : []), met || name ? 'He has met it before.' : 'He has not met it yet.'] })
function animal(w: Scene, kind: string, id: string): Told | undefined {
  const { s, next, now } = w, wild = s.wild
  if (kind === 'hog') { const t = beast('hedgehog', wild.hog.name, wild.hog.met), d = hogAt(wild.hog, now, s.built).does; return { ...t, lines: [...t.lines, ...(d === 'ball' ? ['It has rolled up into a ball.'] : [])] } }
  if (kind === 'beast') { const b = wild.beasts?.all[id as keyof NonNullable<typeof wild.beasts>['all']]; return b && beast(id, b.name, b.met) }
  if (kind === 'pet') {
    const b = next?.pets?.all.find(b => b.id === id); if (!b) return
    const coat = COATS[b.kind]?.[b.look]
    return { name: big(b.name ?? b.kind), sub: `${big(an(`${b.size < 0.75 ? 'young ' : ''}${b.kind}`))}${coat ? `, ${coat}` : ''}`, lines: [b.his ? 'It knows him well, and it stays with him.' : 'It does not belong to him.', ...(b.name ? [`${GAVE}.`] : b.his ? ['It has no name yet.'] : []), ...(b.thin > 0.5 ? ['It is thin.'] : []), ...(b.cold ? ['It is cold.'] : [])] }
  }
  if (kind === 'bird') { const k = BIRDS[Number(id)]; return k && { name: big(k), sub: 'A wild bird', lines: [] } }
  const is = WILD[kind]; return is && { name: is[0], sub: is[1], lines: [] }
}

const GROWS = new Set<Material>(['fern', 'grass', 'reed', 'vine', 'berries', 'nuts', 'fruit', 'roots', 'mushrooms', 'herbs', 'seeds', 'resin'])
const ONE: Partial<Record<Material, string>> = { fern: 'ferns', grass: 'long grass', reed: 'reeds', berries: 'berry bush', leaves: 'dry leaves', bark: 'pieces of bark' }
function nature(w: Scene, kind: string, id: string): Told | undefined {
  const { s, now } = w, [x = 0, z = 0] = id.split(',').map(Number), same = (o: { x: number; z: number }) => o.x === x && o.z === z
  if (kind === 'plant') {
    const o = sourceOf(id); if (!o) return
    const n = amountAt(o, s.taken, now, s), name = big(ONE[o.what] ?? stuff(o.what).many)
    return { name, sub: o.what === 'berries' ? 'A bush' : GROWS.has(o.what) ? 'It grows here' : 'It lies on the ground', lines: [o.what === 'berries' && !n ? 'There are no berries on it now.' : `There ${n === 1 ? 'is' : 'are'} ${counted(n, o.what)}${o.what === 'berries' ? ' on it' : ' here'}.`] }
  }
  if (kind === 'rock') return rocksNear(x, z, 0.5).some(same) ? { name: 'Rock', sub: 'A part of the land', lines: w.next?.stone?.rocks.some(r => same(r) && r.split) ? ['He split it in two.'] : [] } : undefined
  if (kind === 'bush') { const b = newBushesNear(x, z, 0.5).find(same), name = b ? bushName(b.kind) : smallBushes(x, z, 0.5).find(same)?.kind; return name || b ? { name: big(name ?? 'bush'), sub: 'A bush', lines: [] } : undefined }
  const t = treesNear(x, z, 0.5).find(same); if (!t) return
  const name = t.model === 'far' ? 'oak' : t.model === 'olive' ? 'fruit tree' : t.model === 'great' ? 'great tree' : treeName(t), again = felledAt(t)
  return { name: big(name), sub: t.model === 'dead' ? 'It has no leaves any more' : t.model === 'great' ? 'An old and very wide tree' : isYoung(t) ? 'A young tree' : 'A tree', lines: again ? ['He cut down the tree that stood here. This one grows from its stump.'] : [] }
}

/** The words for what was pressed. undefined: it is not there any more. */
export function tell(w: Scene, of: string): Told | undefined {
  const { s, now } = w, at = of.indexOf(':'), kind = at < 0 ? of : of.slice(0, at), id = at < 0 ? '' : of.slice(at + 1)
  switch (kind) {
    case 'him': { const i = s.items.find(i => i.id === s.holding), b = s.built.find(b => b.held); return { name: w.name || 'The raccoon', sub: doing(s, sits(s, now)), lines: [i ? `In his paw: ${i.name}.` : '', b ? `In his arms: ${b.name}.` : '', s.wears ? `He wears ${an([stuff(s.wears.what).one, ...stateOf(s.wears.what, s.wears)].join(', '))}.` : ''].filter(Boolean) } }
    case 'built': { const b = s.built.find(b => b.id === id); return b && !b.held ? made(w, b) : undefined }
    case 'items': {
      const i = s.items.find(i => i.id === id); if (!i || i.id === s.holding) return
      const on = s.built.find(b => b.id === i.on), day = i.came && dayNumber(s.born, i.came)
      return { name: big(i.name), sub: i.mine ? 'A thing that he found' : i.came ? 'He has not picked it up yet' : 'A small thing' /* of the first land: nobody wrote down if he had it */, lines: [day ? `It came here on day ${day}${i.mine ? ', and he keeps it' : ''}.` : '', on ? `It lies ${into(on) ? 'in' : 'on'} the ${on.name}.` : ''].filter(Boolean) }
    }
    case 'hung': { // one thing on a peg
      const [heap, what = ''] = id.split(':'), h = s.heaps.find(h => h.id === heap), g = h?.has[what], b = h && s.built.find(b => b.id === h.in); if (!g || g.n < 1 || !b || !isPegs(b)) return
      const how = fresh(g, what, true)
      return { name: big(stuff(what).one), sub: `It hangs on a peg in the ${b.pegs!.side} wall of his house`, lines: how ? [`${big(how)}.`] : [] }
    }
    case 'heaps': {
      const h = s.heaps.find(h => h.id === id), all = h && Object.values(h.has).some(g => g.n > 0) ? Object.keys(h.has).filter(k => h.has[k]!.n > 0) : []; if (!h || !all.length) return
      const v = vesselOf(h), has = shown(inside(h))
      if (v) return { name: big(v), sub: has ? 'He keeps things in it' : 'Nothing is in it', lines: has ? [`In it: ${has}.`] : [] }
      const one = all.length === 1 ? all[0]! : undefined, g = one && h.has[one]!, how = one && g ? fresh(g, one, false) : ''
      return one && g ? { name: big(some(g.n, one)), sub: `${g.n === 1 ? 'It lies' : 'They lie'} on the ground`, lines: how ? [`${big(how)}.`] : [] } : { name: 'Heap', sub: 'Things that lie together', lines: [`In it: ${shown(h.has)}.`] }
    }
    case 'fires': {
      const f = s.fires.find(f => f.id === id); if (!f) return
      const burns = f.until > now, coal = Math.floor(f.coal ?? 0)
      return { name: burns ? 'Fire' : 'Fireplace', sub: burns ? 'It burns' : 'The fire is out', lines: [!burns && (now - f.until < HOT_ASH ? 'The ash is still warm.' : 'The ash is cold.'), !burns && coal > 0 && `${coal === 1 ? 'A piece' : 'Pieces'} of charcoal ${coal === 1 ? 'lies' : 'lie'} in it.`].filter(t => !!t) as string[] }
    }
    case 'laid': { const [x = NaN, z = NaN] = id.split(',').map(Number), of = w.laid?.(x, z), k = of && stuff(of) ? of : undefined; return of ? { name: k ? big(plainOf(k)) : 'Stones', sub: 'He laid them into the ground', lines: [] } : undefined }
    case 'plant': case 'tree': case 'rock': case 'bush': return nature(w, kind, id)
    default: return animal(w, kind, id)
  }
}
