/** What he sees when he looks at something that is no thing and no animal: the water, the sky, the ground, a tree, or a place that he knows. Facts of this moment. */
import { bareFoot, treesNear, waterNear, type Place, type Pt, type Tree } from '../shared/land.ts'
import { tall } from '../shared/felled.ts'
import { DAY } from '../shared/clock.ts'
import { textOf } from '../shared/finds.ts'
import { WET } from '../shared/landmarks.ts'
import { flowAt } from '../shared/play.ts'
import type { Way } from '../shared/bank.ts'
import { grows } from '../shared/grow.ts'
import { groupIn, list, plainOf, stuff, stuffIn } from '../shared/craft.ts'
import { amountAt, beforeSeason, HANGS, inSeason, MATERIALS, sourcesNear } from '../shared/nature.ts'
import { bankAlong, bankHere, from, knownAlong, knownPlaces, knownSource, knownSources, knownWater, KNOWS, RUNS, standAt } from '../shared/seen.ts'
import { isLight, mist, moonLight, rainAt, snowfall, yearAt, type Since } from '../shared/seasons.ts'
import type { Material } from '../shared/nature.ts'
import type { State } from '../shared/state.ts'
import { knownRaws, rawsNear } from '../shared/raws.ts'
import { knownSlopes, slopeIn } from '../shared/slopes.ts'

const IN_SIGHT = 14, CLOSE = 12 // metres: water and trees that he finds by looking round, and from where he sees what hangs on a bush
/** Things that somebody builds: "bed of leaves" is no leaves. */
export const BUILT = /\b(bed|nest|shelter|house|hut|wall|fence|ring|table|roof|mat)\b/i
const WATER = /^(some |clear |open |the )*(water|stream|river|brook|pool|lake|pond)$/
/** His word without what the list says after a name: "bed of leaves (not far, to your right)". */
export const bare = (target: string) => target.replace(/\s*\(.*$/, '').trim() || target
const far = (s: State, [x, z]: readonly [number, number]) => Math.hypot(x - s.x, z - s.z)

/** How far a thing is, and on which side of him, in his words. */
export const howFar = (m: number) => (m < 1.5 ? 'close' : m < 5 ? 'a few steps away' : m < 12 ? 'not far' : 'far away')
export function sideOf(s: { x: number; z: number; heading: number }, x: number, z: number): string {
  const a = Math.atan2(x - s.x, z - s.z) - s.heading, r = Math.atan2(Math.sin(a), Math.cos(a)) * (180 / Math.PI)
  return Math.abs(r) < 25 ? 'in front of you' : Math.abs(r) > 140 ? 'behind you' : r < 0 ? 'to your right' : 'to your left'
}

/** The nearest water that he sees, else the nearest one that he knows. */
export function waterOf(s: State): Pt | undefined {
  const known = knownWater(s)[0]
  return waterNear(s.x, s.z, IN_SIGHT) ?? (known && standAt(s, known))
}
const treeOf = (s: State) => treesNear(s.x, s.z, IN_SIGHT + 4).sort((a, b) => far(s, [a.x, a.z]) - far(s, [b.x, b.z]))[0]
export const isWater = (word: string) => WATER.test(word.trim().toLowerCase())

/** Berry bushes that carry nothing now. */
export const bareBushes = (now: number, life: Since) => (yearAt(now, life).leaves > 0.3 ? 'Only leaves are on the bushes now.' : 'The twigs of the bushes are bare now.')

/** What grows only for a part of the year, and he sees before that time that it is not there yet. The other kinds are only gone in winter. */
const EARLY: Partial<Record<Material, (where: string) => string[]>> = { nuts: where => [`The nuts on ${where} are not grown yet.`, `No nuts hang on ${where} yet.`, `You look up into ${where}. There are no nuts in it yet.`], seeds: () => ['The seeds here are not grown yet.', 'The plants here carry no seeds yet.'], berries: () => ['', 'You look into the bushes. No berries hang there yet.', 'The bushes carry no berries yet.'] }
const LATE: typeof EARLY = { nuts: where => [`No nuts are left on ${where}.`, `You look up into ${where}. Its nuts are gone.`], berries: () => ['', 'No berries hang on the bushes any more.'] }
/** It is not the time for it, and he is where it grows: then this is what he sees. Nothing: it is the time for it, or none of it grows here. r: so near to the spot it must be. n: how often he was told, for other words. */
export function outOfSeason(s: State, now: number, what: Material, r = 7, at: Pt = [s.x, s.z], n = 0): string | undefined {
  const all = sourcesNear(at, r).filter(o => o.what === what && !(HANGS.has(what) && bareFoot(...o.at))) // a tree that he cut down has no season
  if (!all.length || all.some(o => amountAt(o, {}, now, s))) return
  const early = beforeSeason(what, now, s)
  const says = (early ? EARLY : LATE)[what]?.(all.some(o => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < 3) ? 'this tree' : 'the tree near you')
  return says && (says[n % says.length] || `${bareBushes(now, s)}${early ? ' The berries are not grown yet.' : ''}`)
}
/** What to say after "There are no nuts here", when the time of the year is why. Also for berry bushes that are empty because he took all. */
export function whyNone(s: State, now: number, what: string | undefined, r?: number): string {
  const all = what === 'berries' ? sourcesNear([s.x, s.z], 7).filter(o => o.what === what) : []
  const says = what && ((MATERIALS as readonly string[]).includes(what) ? outOfSeason(s, now, what as Material, r) : undefined) || (all.length && all.every(o => !amountAt(o.id, s.taken, now, s)) ? bareBushes(now, s) : undefined)
  return says ? ` ${says}` : ''
}

const waterLook = (now: number, life: Since) => `The water is ${isLight(now, life) ? 'clear' : 'dark'}, and it moves a little.`
/** Which way the water goes, when it runs. at: a spot in it. */
export const goes = (s: { x: number; z: number; heading: number }, at: Pt) => { const f = flowAt(...at); return f ? `The stream goes ${sideOf(s, at[0] + f.way[0] * 9, at[1] + f.way[1] * 9)}.` : '' }
/** Where he can go along the running water that he stands at, and what he knows to be there. */
export function runsOn(s: State, now: number): string {
  const bank = bankHere(s)
  if (!bank || far(s, bank.stand) > 2.2) return ''
  const ways = ([-1, 1] as Way[]).filter(d => bankAlong(s, bank, d)), name = (d: Way) => `${d < 0 ? 'up' : 'down'} the stream`
  const know = ways.map(d => ({ d, has: knownAlong(s, bank, d, now).map(plainOf) })).filter(o => o.has.length).map(o => ` Further ${name(o.d)} you know of ${list(o.has)}.`)
  return ways.length ? `The bank goes on ${ways.map(name).join(' and ')}.${know.join('')}` : ''
}
/** The same after he has turned to the water. */
const runs = (s: State, now: number, at: Pt) => { const said = [goes({ x: s.x, z: s.z, heading: far(s, at) > 0.1 ? Math.atan2(at[0] - s.x, at[1] - s.z) : s.heading }, at), runsOn(s, now)].filter(Boolean).join(' '); return said && ` ${said}` }
/** A place that he knows: what he can see of it from here. */
export function lookPlace(s: State, now: number, p: Place): string {
  const the = `You look at ${/^\p{Lu}/u.test(p.name) ? p.name : `the ${p.name}`}.`, d = Math.min(far(s, p.at), far(s, p.stand)), all = sourcesNear(p.at, CLOSE).map(o => ({ what: o.what, d: Math.hypot(o.at[0] - p.at[0], o.at[1] - p.at[1]), n: amountAt(o.id, s.taken, now, s) })), bushes = all.filter(o => o.what === 'berries')
  if (bushes.some(o => o.d < 1)) return d > CLOSE ? `${the} It is too far away to see if anything hangs there.` : bushes.some(o => o.n) ? `${the} Dark berries hang there.` : `${the} No berries hang there. ${inSeason('berries', now, s) > 0 ? 'Only leaves are left.' : outOfSeason(s, now, 'berries', CLOSE, p.at) ?? bareBushes(now, s)}`
  if (grows('drive') && s.built.some(b => b.what === 'fish trap' && !b.held && Math.hypot(b.x - p.at[0], b.z - p.at[1]) < 0.1)) return `${the} It is ${howFar(far(s, p.at))}, and you cannot see into it from here.`
  if (d > CLOSE) return `${the} It is too far away to see what lies there.`
  const lies = [...new Set([...all.filter(o => o.d < 5 && o.n).map(o => plainOf(o.what)), ...rawsNear(s, p.at, 2, now).filter(o => o.n).map(o => plainOf(o.what)), ...s.heaps.filter(h => !h.in && Math.hypot(h.x - p.at[0], h.z - p.at[1]) < 3).flatMap(h => Object.keys(h.has).map(plainOf))])]
  const kind = (p.id && s.seen.places[p.id]?.what) || '', wet = WET.has(kind) ? ` ${waterLook(now, s)}${RUNS.has(kind) ? runs(s, now, p.at) : ''}` : ''
  const nuts = outOfSeason(s, now, 'nuts', 5, p.at)
  return `${the}${wet} ${lies.length ? `What you see there: ${list(lies)}.` : 'You see nothing there that you could take.'}${nuts ? ` ${nuts}` : ''}`
}

/** What has no name of its own. at: where he turns to. */
export function sight(s: State, now: number, target: string, cone: (tree: Pick<Tree, 'x' | 'z'>) => boolean = () => true): { text: string; at: Pt } {
  const t = bare(target).toLowerCase().replace(/^(the|a|an|some|my|your) /, ''), me: Pt = [s.x, s.z], rain = rainAt(now, s), snow = snowfall(now, s), light = isLight(now, s), year = yearAt(now, s), say = (text: string, at = me) => ({ text, at })
  if (isWater(t)) {
    const at = waterOf(s)
    return !at ? say('You see no water near you.') : far(s, at) > IN_SIGHT ? say('You see no water near you. You know of some that is further away.', at) : say(`${waterLook(now, s)}${runs(s, now, at)}`, at)
  }
  if (/^(sky|clouds?)$/.test(t)) return say(snow > 0 ? 'The sky is grey, and snow falls out of it.' : rain > 0 ? 'The sky is grey, and rain falls out of it.' : mist(now, s) > 0.4 ? 'There is only mist above you.' : light ? 'The sky is light, and nothing falls out of it.' : 'The sky is dark, and nothing falls out of it.')
  if (t === 'sun') return say(!light || rain > 0 || snow > 0 ? 'You do not see the sun now.' : 'The sun is so bright that you turn your eyes away.')
  if (t === 'moon') return say(light || rain > 0 || snow > 0 || moonLight(now, s) < 0.1 ? 'You do not see the moon now.' : 'The moon is white, and it gives a little light.')
  if (/^(paws?|hands?)$/.test(t)) return say(s.body.hurt > 0.1 ? 'Your paws are dark, and one of them is hurt.' : s.body.wet > 0.4 ? 'Your paws are dark and wet.' : 'Your paws are dark, with thin claws.')
  if (/^(ground|earth|soil|grass)$/.test(t) && (t !== 'grass' || !s.carry.grass)) {
    const lies = [...new Set([...rawsNear(s, me, 1.5, now).filter(o => o.n).map(o => plainOf(o.what)), ...sourcesNear(me, 3).filter(o => amountAt(o.id, s.taken, now, s) > 0).map(o => plainOf(o.what))])]
    return say(`${year.snow > 0.5 ? 'Snow lies on the ground.' : 'You look at the ground in front of you.'} ${lies.length ? `What you see there: ${list(lies)}.` : 'You see nothing there that you could take.'}${year.snow > 0.5 ? '' : (['nuts', 'berries', 'seeds'] as const).flatMap(k => outOfSeason(s, now, k, 3) ?? []).map(t => ` ${t}`).join('')}`)
  }
  if (/^((pine|fir) ?)?cones?$/.test(t)) { // one that hangs, or some that lie there. A single one is known by its name. A young pine is no higher than he can reach, so it is not asked
    const lies = s.items.filter(i => i.name === 'pine cone' && far(s, [i.x, i.z]) < IN_SIGHT).sort((a, b) => far(s, [a.x, a.z]) - far(s, [b.x, b.z]))[0], pine = treesNear(s.x, s.z, 7).filter(o => o.model === 'pine' && tall(o) >= 4 && cone(o)).sort((a, b) => far(s, [a.x, a.z]) - far(s, [b.x, b.z]))[0]
    if (lies && (!pine || far(s, [lies.x, lies.z]) < 3)) return say(far(s, [lies.x, lies.z]) < 3 ? textOf(lies.id) : 'You are too far away from the pine cone to see more.', [lies.x, lies.z])
    return pine ? say('Brown cones hang between the dark needles, high over your head.', [pine.x, pine.z]) : say('You see no pine cones here.')
  }
  if (/^(\w+ )?trees?$/.test(t)) {
    const o = treeOf(s)
    const nuts = o && outOfSeason(s, now, 'nuts', o.trunk + 1, [o.x, o.z])
    return o ? say(`${o.model === 'pine' ? 'The tree has dark needles.' : year.leaves < 0.3 ? 'The branches of the tree are bare.' : year.fall > 0.5 ? 'The leaves of the tree are yellow and brown.' : 'The tree has green leaves.'}${nuts ? ` ${nuts}` : ''}`, [o.x, o.z]) : say('You see no tree near you.')
  }
  if (BUILT.test(t)) return say(`You see no ${t} here.`)
  const word = stuffIn(t), raw = word?.startsWith('~') ? knownRaws(s, KNOWS).filter(o => o.what === word).sort((a, b) => far(s, a.at) - far(s, b.at))[0] : undefined
  if (raw) return say(raw.n ? `You are too far away from the ${plainOf(raw.what)} to see more.` : `You see no ${plainOf(raw.what)} here now.`, raw.at)
  if (word?.startsWith('~')) return say(`You see no ${plainOf(word)} here.`)
  const what = (word ?? groupIn(t, k => knownSource(s, k as Material))?.what) as Material | undefined, at = what && knownSource(s, what)
  if (what) return at && far(s, at.at) < 4 && !amountAt(at.id, s.taken, now, s) ? say(`You see no ${plainOf(what)} here now.${whyNone(s, now, what)}`, at.at) : at ? say(`You are too far away from the ${plainOf(what)} to see more.`, at.at) : say(`You see no ${plainOf(what)} here.${whyNone(s, now, what)}`)
  const found = likely(s, t), like = found && from(s, found)
  if (like) return say(lookPlace(s, now, like), like.at)
  // What the picture shows and nobody can use: he learns that it is nothing for him.
  if (/\b(flowers?|blossoms?)\b/.test(t)) return say(year.flowers > 0.15 ? 'Small flowers stand in the grass. They do not smell like food.' : 'You see no flowers here now.')
  if (/\b(plants?|fronds?|leafy|bracken)\b/.test(t)) return say(year.snow > 0.5 ? 'It is a plant with long green leaves in the snow. It does not smell like food.' : 'It is a plant with long green leaves. It does not smell like food.')
  return say(`You look for "${target}". You do not see more than before.`)
}
/** A place with this word in its name: "bushes", "meadow". */
function likely(s: State, t: string): Place | undefined {
  const w = t.split(' '), one = (x: string) => x.replace(/(?<=\w{3})s$/, '')
  const near = (all: Place[]) => all.sort((a, b) => far(s, a.at) - far(s, b.at))[0], slope = slopeIn(t)
  return near(knownPlaces(s).filter(p => { const n = p.name.toLowerCase().split(' ').map(one); return w.every(x => n.includes(one(x))) })) ?? near(knownSlopes(s.seen.things).filter(p => p.name === slope))
}

/** The way to what has no name of its own. A text: there is no way, and why. */
export function wayTo(s: State, target: string, now: number): { name: string; to: Pt; face: Pt } | string {
  const t = bare(target).toLowerCase().replace(/^(the|a|an|some|my) /, '')
  if (isWater(t)) { const at = waterOf(s); return at ? { name: 'the water', to: at, face: at } : 'You do not know where there is water.' }
  if (/^(nearest |next )?trees?$/.test(t)) { const o = treeOf(s); return o ? { name: 'the nearest tree', to: [o.x + ((s.x - o.x) * (o.trunk + 0.6)) / far(s, [o.x, o.z]), o.z + ((s.z - o.z) * (o.trunk + 0.6)) / far(s, [o.x, o.z])], face: [o.x, o.z] } : 'You see no tree near you.' }
  if (/^(sky|sun|moon|stars?|clouds?)$/.test(t)) return `No way goes up to the ${t}.`
  if (/^((cold|old|warm) )?(ash(es)?|embers|coals|fire ?place|camp ?fire)$/.test(t)) { const f = knownPlaces(s).filter(p => p.name === 'fire').sort((a, b) => far(s, a.at) - far(s, b.at))[0]; if (f) return { name: 'the ash of the fire', to: f.stand, face: f.at } }
  if (/^(ground|earth|soil)$/.test(t)) return 'You stand on it.'
  const what = BUILT.test(t) ? undefined : stuffIn(t), like = likely(s, t), p = like && from(s, like)
  if (what && !p) { // where it was, when he has seen it before
    const grows = (MATERIALS as readonly string[]).includes(what), has = s.carry[what]?.n // rope, a stone axe and grubs have no season and no place where they come again
    if (!grows && has) return `You carry the ${has === 1 ? stuff(what).one : stuff(what).many}.`
    // It grows again. After some days he can go and look, and then he sees what is there.
    const long = grows && inSeason(what as Material, now, s) > 0 && knownSources(s).filter(o => o.what === what && s.taken[o.id] && now - s.taken[o.id]!.at > 3 * DAY).sort((a, b) => far(s, a.at) - far(s, b.at))[0]
    if (long && far(s, long.at) > 2) return { name: `the place where the ${plainOf(what)} grew`, to: long.at, face: long.at }
    const was = [...knownSources(s), ...knownRaws(s, KNOWS)].filter(o => o.what === what).sort((a, b) => far(s, a.at) - far(s, b.at))[0], by = was && knownPlaces(s).filter(k => k.name !== 'heap' && Math.hypot(k.at[0] - was.at[0], k.at[1] - was.at[1]) < 15).sort((a, b) => Math.hypot(a.at[0] - was.at[0], a.at[1] - was.at[1]) - Math.hypot(b.at[0] - was.at[0], b.at[1] - was.at[1]))[0]
    return was ? `You know where there ${/s$/.test(plainOf(what)) && !/grass$/.test(plainOf(what)) ? 'were' : 'was'} ${plainOf(what)}${by ? `, by ${/^\p{Lu}/u.test(by.name) ? by.name : `the ${by.name}`}` : ''}. When you last looked, nothing was left there.` : `You do not know a place with ${plainOf(what)}.${whyNone(s, now, what)}`
  }
  return p ? { name: `the ${p.name}`, to: standAt(s, like!), face: p.at } : `You know no "${bare(target)}" to walk to.`
}
/** What stops him between two points. */
export function inTheWay(from: Pt, to: Pt): string {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, at: Pt = [from[0] + ((to[0] - from[0]) / d) * 0.7, from[1] + ((to[1] - from[1]) / d) * 0.7]
  return waterNear(...at, 0.5) ? 'The water is in the way.' : treesNear(...at, 4).some(t => Math.hypot(t.x - at[0], t.z - at[1]) < t.trunk + 0.5) ? 'A tree is in the way.' : 'Something is in the way.'
}
