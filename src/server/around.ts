import { colourInSight, knownPlaces, knownSources, KNOWS, placesFrom } from '../shared/seen.ts'
import { some, stuff } from '../shared/craft.ts'
import { calledPlace, homesOf, placesOf } from '../shared/made.ts'
import { KINDS, MATERIALS } from '../shared/nature.ts'
import type { Place } from '../shared/land.ts'
import type { State } from '../shared/state.ts'
import { plainOf } from '../shared/craft.ts'
import { offIt } from '../shared/deposits.ts'
import { knownRaws } from '../shared/raws.ts'
import { colourOf, slopeOf } from '../shared/slopes.ts'
import { sideOf } from './sights.ts'
import { isTrap } from './belly.ts'

const HOMES = 2, LONG_WAY = 90 // so many homes that he is away from are told, and from so many metres on it is a long way back
const NEAR = 25, FAR_PLACES = 8, NEAR_MADE = 9, MOST = 7 // NEAR_MADE: in a village he hears of so many of his own things round him, what he lives by and then the nearest ones, and that there are more
/** Metres: so near to him the look names what lies and grows. */
export const HERE = 8
const spot = ([x, z]: readonly [number, number]) => `${x},${z}`, there = (o: { x: number; z: number }) => spot([o.x, o.z])
/** The places that the lines are about, and which of them are his home. One look at each thing, so that many things do not make it slow. */
export function told(s: State): { all: Place[]; home: Place[]; made: Set<Place> } {
  const far = ([x, z]: readonly [number, number]) => Math.hypot(x - s.x, z - s.z), homes = homesOf(s.built), homeSpots = new Set(homes.map(there)), mine = new Set<string>(), nearest = new Map<string, number>()
  for (const m of placesOf(s)) { mine.add(`${spot(m.at)} ${m.name}`); nearest.set(m.name, Math.min(nearest.get(m.name) ?? Infinity, far(m.at))) }
  // What he made and what stands near him has its own line. Of the rest of his things the nearest one of each name.
  const all = placesFrom(s).filter(p => !mine.has(`${spot(p.at)} ${p.name}`) || homeSpots.has(spot(p.at)) || (far(p.at) >= 9 && nearest.get(p.name)! >= far(p.at)))
  // His home never falls out of what he knows, so it has a line of its own, however far he goes.
  const beds = homes.length ? homeSpots : new Set(s.built.filter(b => /^bed/.test(b.what) && b.left <= 0).map(there))
  return { all, home: all.filter(p => beds.has(spot(p.at))), made: new Set(all.filter(p => mine.has(`${spot(p.at)} ${p.name}`))) }
}
/** Where the things are that he lives by: the nearest home, bed, trap, food and fire. They never fall out of what he hears because other things of his stand nearer. */
function livesBy(s: State): Set<string> {
  const far = (o: { x: number; z: number }) => Math.hypot(o.x - s.x, o.z - s.z), whole = s.built.filter(b => b.left <= 0 && !b.held), food = s.heaps.filter(h => Object.keys(h.has).some(k => stuff(k).food)).map(h => whole.find(b => b.id === h.in) ?? h)
  return new Set([homesOf(s.built), whole.filter(b => /^bed/.test(b.what)), whole.filter(isTrap), food, s.fires].flatMap(l => (l.length ? [there(l.reduce((a, b) => (far(b) < far(a) ? b : a)))] : [])))
}
/** What he knows of the land round him, in lines. What is far away has no distance, so that the line stays the same while he walks and is told only once. */
export function around(s: State, where: (x: number, z: number) => string): string {
  const far = ([x, z]: readonly [number, number]) => Math.hypot(x - s.x, z - s.z), { all, home, made } = told(s), isHome = new Set(home), dear = livesBy(s), later = (p: Place) => Number(!dear.has(spot(p.at)))
  const close = all.filter(p => far(p.at) < NEAR), first = new Set(close.filter(p => made.has(p)).sort((a, b) => later(a) - later(b) || far(a.at) - far(b.at)).slice(0, NEAR_MADE)), near = close.filter(p => first.has(p) || !made.has(p)), away = all.filter(p => far(p.at) >= NEAR && !isHome.has(p)), left = home.filter(p => far(p.at) >= NEAR).sort((a, b) => far(a.at) - far(b.at)).slice(0, HOMES)
  const list = away.length > FAR_PLACES ? new Set([...away].sort((a, b) => far(a.at) - far(b.at)).slice(0, FAR_PLACES)) : null
  const out: string[] = [], fresh = s.seen.news.flatMap(n => all.filter(p => p.id === n && far(p.at) >= NEAR))
  if (near.length) out.push(`Around you: ${near.map(p => `${calledPlace(s, p)} (${where(...p.at)})`).join('; ')}${near.length < close.length ? '; and more that you made' : ''}.`)
  if (fresh.length) out.push(`You see something in the distance: ${fresh.map(p => `${p.name} (${where(...p.at)})`).join('; ')}.`)
  // A colour far away. He came near to it since then, and saw what it is: then this says nothing new.
  for (const d of s.seen.news.map(slopeOf)) if (d && s.seen.things[d.id] === undefined) out.push(colourInSight(s, d, s.body.at) ? `Far off, a slope is ${colourOf(d)}, ${sideOf(s, ...d.at)}.` : `Far off you saw a slope that is ${colourOf(d)}. It lies ${sideOf(s, ...d.at)} now.`)
  out.push(...new Set(left.map(p => `${/^\p{Lu}/u.test(p.name) ? p.name : `Your ${p.name}`} is ${far(p.at) > LONG_WAY ? 'a long way from here' : 'far from here'}.`)))
  if (away.length) out.push(`Places you know further away: ${[...new Set(away.filter(p => !list || list.has(p)).map(p => calledPlace(s, p)))].join(', ')}.`)
  // Of each kind only the nearest one.
  const seen = knownSources(s), here = MATERIALS.flatMap(what => { const o = seen.filter(o => o.what === what && s.seen.things[o.id]! > 0 && far(o.at) < HERE).sort((a, b) => far(a.at) - far(b.at))[0]; return o ? [o] : [] }).sort((a, b) => far(a.at) - far(b.at)).slice(0, MOST)
  // The raw kinds lie in wide places, so what counts is how far their edge is. Small pieces at the water never hide the slope that they came from.
  const raws = knownRaws(s, KNOWS).filter(o => o.n > 0).map(o => ({ ...o, off: offIt(o.d, s.x, s.z) })).sort((a, b) => a.off - b.off), lie = raws.filter((o, i) => o.off < HERE && raws.findIndex(r => r.what === o.what && (r.d.lie === 'wash') === (o.d.lie === 'wash')) === i)
  const say = [...here.map(o => `${some(s.seen.things[o.id]!, o.what)} (${where(...o.at)})`), ...lie.map(o => { const k = o.off / (far(o.at) || 1); return `${some(o.n, o.what)} (${o.off ? where(s.x + (o.at[0] - s.x) * k, s.z + (o.at[1] - s.z) * k) : 'under your paws'}${o.d.lie === 'wash' ? ', in small round pieces at the edge of the water' : ''})` })]
  if (say.length) out.push(`On the ground and on the plants near you: ${say.join('; ')}.`)
  const also = MATERIALS.filter(what => !here.some(o => o.what === what) && seen.some(o => o.what === what && s.seen.things[o.id]! > 0)).map(what => KINDS[what].many as string)
  for (const o of raws) if (!lie.some(r => r.what === o.what) && !also.includes(plainOf(o.what))) also.push(plainOf(o.what))
  if (also.length) out.push(`You have also seen: ${also.join(', ')}.`)
  return out.join('\n')
}
