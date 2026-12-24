/**
 * The animals that do things to him and with him: a magpie, a fox, a squirrel and a mouse, each with a mind on the server (src/server/beasts.ts), and those that only live by what he built or by the water:
 * a pair of small birds, a swallow, a bat, a frog and a duck. Where each one is follows from the time and from the state, so every window, his own eyes and the look back in time show the same.
 */
import { animalSpots, hogAt, type Wild } from './animals.ts'
import { DAY, HOUR, hourOf } from './clock.ts'
import { asMade, blocked, connected, ground, height, rocksNear, treesNear, WATER, waterNear, type Pt } from './land.ts'
import { homesOf, HV, level, outOf, roofed, TOP, type Built, type Home } from './made.ts'
import { lightHours, rainAt, yearAt, yearDay, type Since } from './seasons.ts'
import { poseAt, SPEED, type Item, type State } from './state.ts'
import { openedLand, type Tree } from './terrain.ts'
import { chance } from './weather.ts'

export const WALKERS = ['magpie', 'fox', 'squirrel', 'mouse'] as const
export type Walker = (typeof WALKERS)[number]
export const NATURES = ['bold', 'shy', 'greedy'] as const
export type Then = 'away' | 'stand' | 'look' | 'peck' | 'eat' | 'dig' | 'sit' | 'sleep' | 'climb'
/** What it is about. It decides what comes next when it is there. */
export type Job = 'home' | 'visit' | 'steal' | 'carry' | 'gift' | 'food' | 'hide' | 'raid' | 'watch'
export type Beast = {
  path: Pt[]; up?: [from: number, to: number]; start: number; pace: number // it goes this way. up: it flies, from this height to that one
  then: Then; until: number; job: Job
  den: Pt // where it lives: the foot of its tree, its hole
  mouth?: string // the id of a thing, or a material, that it carries
  goal?: string // the thing or the heap that it goes to
  trust: number; gained: number; day: number; good: number; bad: number // how he was to it, for all of its life. Only for the world: the windows do not get it
  nature: (typeof NATURES)[number]; born: number; span: number; n: number // n: which one it is, 1 for the first. Its young come after it
  name: string | null; met: boolean; next: number // next: when it comes again for what it wants
  after?: string // the name of the old one whose place it took, until he has seen the new one
}
/** The nest of a magpie, in a tree. seen: he knows of it. */
export type Nest = { x: number; z: number; y: number; tree: Pt; has: Item[]; seen?: true }
/** What was there, and what an animal did when he was not looking. He finds out when he comes near. */
export type Missed = { x: number; z: number; at: number; text: string; event: string; of?: string; lies?: true } // of: the item that it is about. lies: it says that the item lies there, else that it is gone
export type Beasts = {
  at: Pt // the middle of the land where they live. When his home is far from it, they come after him
  all: Partial<Record<Walker, Beast>>; nests: Nest[]; dug: { x: number; z: number; n: number; at: number; saw?: true }[] // dug: the nuts of the squirrel
  missed: Missed[]; beak?: Item; gift: number; dice: number // beak: what the magpie carries. gift: when it brings something again. dice: how many chances were taken, so that the next one follows from the saved state
  hog: { born: number; span: number; n: number; young?: number; bed?: Pt; after?: string } // young: the year of its last young. bed: the heap of leaves where it sleeps in the winter
}

/** Small things that shine. A magpie takes no others. */
const SHINY = new Set(['shell', 'goldkey', 'key', 'blueglass', 'redglass', 'bell', 'button', 'coin', 'thimble', 'watch', 'amber', 'ring', 'cap', 'spoon', 'marble'])
export const shiny = (id: string) => SHINY.has(id.split('~')[0]!)
export const MEAT = ['fish', 'cooked fish', 'dried fish', 'grubs']
export const NIBBLES = ['nuts', 'seeds', 'cooked nuts', 'beans', 'roots', 'carrots', 'berries', 'dried berries', 'fruit']

/** Where he lives, or where his life began. */
export const middleOf = (s: State): Pt => { const h = homesOf(s.built)[0]; return h ? [h.x, h.z] : openedLand().at }
const BRANCH: Partial<Record<Tree['model'], Pt3>> = { great: [-0.801, 1.407, 0.083], olive: [-0.801, 1.407, 0.083] }
type Pt3 = [number, number, number]
const salt = () => Math.abs(openedLand().seed % 100000)
/** A tree with a strong fork for the nest, some way from the middle, that he can walk to. */
export function nestTree(at: Pt, not: Pt[] = []): Nest | undefined {
  const from = Math.hypot(at[0] - openedLand().at[0], at[1] - openedLand().at[1]) < 40 ? 24 : 18
  const all = treesNear(...at, 90).filter(t => BRANCH[t.model] && !not.some(p => p[0] === t.x && p[1] === t.z)).map(t => ({ t, d: Math.hypot(t.x - at[0], t.z - at[1]) })).filter(o => o.d > from)
    .sort((a, b) => a.d + (a.t.model === 'great' ? 25 : 0) - b.d - (b.t.model === 'great' ? 25 : 0))
  for (const { t } of all.slice(0, 40)) {
    const [bx, by, bz] = BRANCH[t.model]!, c = Math.cos(t.turn), s = Math.sin(t.turn), x = t.x + (bx * c + bz * s) * t.size, z = t.z + (bz * c - bx * s) * t.size, foot = footOf(t, [x, z])
    if (foot && connected(openedLand().at, foot)) return { x, z, y: ground(t.x, t.z) + by * t.size, tree: [t.x, t.z], has: [] }
  }
}
/** Free ground at the foot of a tree, on the side of a point. */
function footOf(t: Tree, to: Pt): Pt | undefined {
  const a = Math.atan2(to[0] - t.x, to[1] - t.z)
  for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5, 3.1]) { const p: Pt = [t.x + Math.sin(a + off) * (t.trunk + 0.45), t.z + Math.cos(a + off) * (t.trunk + 0.45)]; if (!blocked(...p) && ground(...p) > -0.2) return p }
}
export const treeOfNest = (n: Nest) => treesNear(...n.tree, 1).find(t => t.x === n.tree[0] && t.z === n.tree[1])
/** Where he stands to climb up to it, or to shake its tree. */
export const underNest = (n: Nest): Pt => { const t = treeOfNest(n); return (t && footOf(t, [n.x, n.z])) ?? [n.x, n.z] }
/** The den of a fox: at the foot of a stone or a tree, further away. The squirrel lives in a tree that is nearer. */
export function denFor(kind: 'fox' | 'squirrel', at: Pt): Pt | undefined {
  const [from, to] = kind === 'fox' ? [30, 75] : [7, 45], foot = (x: number, z: number, r: number): Pt | undefined => { for (let i = 0; i < 12; i++) { const a = chance(i + salt(), 61) * 6.283, p: Pt = [x + Math.sin(a) * r, z + Math.cos(a) * r]; if (!blocked(...p) && ground(...p) > 0 && connected(openedLand().at, p)) return p } }
  const all = [...(kind === 'fox' ? rocksNear(...at, to).map(r => ({ x: r.x, z: r.z, r: 1.1 })) : []), ...treesNear(...at, to).filter(t => kind === 'fox' || t.model !== 'pine').map(t => ({ x: t.x, z: t.z, r: t.trunk + (kind === 'fox' ? 0.7 : 0.35) }))]
    .map(o => ({ ...o, d: Math.hypot(o.x - at[0], o.z - at[1]) })).filter(o => o.d > from && o.d < to).sort((a, b) => a.d - b.d)
  for (const o of all.slice(0, 60)) { const p = foot(o.x, o.z, o.r); if (p) return p }
}

/** His years stop while he waits because of us, and so do theirs. */
export const lived = (life: Since, now: number) => now - (life.away ?? 0)
/** How long one lives: his days. */
const SPAN: Record<Walker | 'hedgehog', number> = { magpie: 4 * 48, fox: 4 * 48, squirrel: 3 * 48, mouse: 60, hedgehog: 5 * 48 }
export const spanOf = (kind: Walker | 'hedgehog', n: number) => SPAN[kind] * (0.75 + 0.5 * chance(n * 31 + salt(), 62)) * DAY
/** From the land. A young one is never like the old one, and two that live next to each other are not the same. */
export const natureOf = (kind: Walker, n: number) => NATURES[(Math.floor(chance(salt(), 63) * NATURES.length) + WALKERS.indexOf(kind) + n) % NATURES.length]!
/** 0 until its last years, and then up to 1. */
export const greyOf = (b: { born: number; span: number }, life: Since, now: number) => Math.min(1, Math.max(0, ((lived(life, now) - b.born) / b.span - 0.8) * 5))

// ---- where the ones with a mind are

const long = (p: Pt[]) => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1]), 0)
const climbs = (b: Beast) => (b.up ? Math.hypot(long(b.path), b.up[1] - b.up[0]) : long(b.path))
export const thereAt = (b: Beast) => b.start + (climbs(b) / b.pace) * 1000
export type Pose = { x: number; y: number; z: number; heading: number; pitch: number; walked: number; does: 'walk' | 'run' | 'fly' | Then; k: number } // k: how much of a flight is over
const RUNS = 1.6 // metres each second: faster than this it runs
export function beastAt(b: Beast, now: number, built: State['built'] = []): Pose {
  const end = thereAt(b), last = b.path.at(-1)!, first = b.path[0]!
  if (b.up && now < end) {
    const k = Math.max(0, (now - b.start) / Math.max(1, end - b.start)), dx = last[0] - first[0], dz = last[1] - first[1], dy = b.up[1] - b.up[0], d = Math.hypot(dx, dz), lift = Math.min(2.4, d * 0.1), e = k + (0.12 * Math.sin(2 * Math.PI * k)) / (2 * Math.PI), x = first[0] + dx * e, z = first[1] + dz * e
    return { x, y: Math.max(b.up[0] + dy * e + lift * 4 * e * (1 - e), height(x, z)), z, heading: Math.atan2(dx, dz), pitch: Math.atan2(dy + lift * 4 * (1 - 2 * e), d || 1) * 0.6, walked: 0, does: 'fly', k }
  }
  const p = poseAt({ x: 0, z: 0, heading: 0, built, activity: { kind: 'walk', path: b.path, start: b.start, to: '', tempo: b.pace / SPEED } } as unknown as State, now), walks = p.moving && !b.up
  let heading = p.heading
  if (!p.moving || b.up) for (let i = b.path.length - 1; i > 0; i--) { const [c, d] = [b.path[i - 1]!, b.path[i]!]; if (Math.hypot(d[0] - c[0], d[1] - c[1]) > 1e-6) { heading = Math.atan2(d[0] - c[0], d[1] - c[1]); break } }
  const up = b.then === 'climb' && !walks ? Math.min(1, Math.max(0, (now - end) / 3000)) : 0 // up the trunk, and out of sight between the leaves
  return { x: p.x, y: b.up ? b.up[1] : Math.max(p.y, WATER - 0.07) + 5 * up, z: p.z, heading, pitch: up ? 1.45 : 0, walked: p.walked, does: walks ? (b.pace > RUNS ? 'run' : 'walk') : up >= 1 ? 'away' : b.then, k: 1 }
}
/** All of them that somebody could see now. */
export function out(s: State, now: number): { kind: Walker; b: Beast; at: Pose }[] {
  const all = s.wild.beasts?.all
  return all ? WALKERS.flatMap(kind => { const b = all[kind], at = b && beastAt(b, now, s.built); return b && at!.does !== 'away' ? [{ kind, b, at: at! }] : [] }) : []
}
export const calledBeast = (kind: Walker, b: Beast) => b.name ?? `the ${kind}`

// ---- the small birds in the bird house

export type Bird = { x: number; y: number; z: number; heading: number; pitch: number; open: number; flap: number; peck: number; inside?: true }
const WINGS = 5.5
const fly = (a: Pt3, b: Pt3, k: number, t: number): Bird => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dz), lift = Math.min(0.9, d * 0.1), e = k * k * (3 - 2 * k)
  return { x: a[0] + dx * e, y: a[1] + dy * e + lift * 4 * e * (1 - e), z: a[2] + dz * e, heading: Math.atan2(dx, dz), pitch: Math.atan2(dy + lift * 4 * (1 - 2 * e), d || 1) * 0.6, open: 1, flap: Math.sin(t / 1000 * 42), peck: 0 }
}
/** A bird that goes between its nest and other spots. The round is always the same for the same time. */
function between(nest: Pt3, spots: (n: number) => Pt3, face: number, now: number, round: number, stay: number, hides: boolean): Bird {
  const n = Math.floor(now / round), t = now - n * round, from = spots(n), to = spots(n + 1), way = (a: Pt3) => (Math.hypot(a[0] - nest[0], a[1] - nest[1], a[2] - nest[2]) / WINGS) * 1000, a = way(from), b = way(to), rests = round - a - stay - b
  if (t < rests) return { x: from[0], y: from[1], z: from[2], heading: chance(n + Math.floor(t / 3100), 65) * 6.283, pitch: 0, open: 0, flap: 0, peck: Math.max(0, Math.sin(t / 300)) * (chance(n + Math.floor(t / 2300), 66) < 0.3 ? 1 : 0) }
  if (t < rests + a) return fly(from, nest, (t - rests) / a, now)
  if (t < rests + a + stay) return { x: nest[0], y: nest[1], z: nest[2], heading: face + Math.PI, pitch: 0.7, open: 0, flap: 0, peck: 0, ...(hides && t > rests + a + 900 && t < rests + a + stay - 900 && { inside: true as const }) }
  return fly(nest, to, (t - rests - a - stay) / b, now)
}
const NESTS = [3, 19] as const, HATCH = 10 // days of the year: the small birds build and feed, and their young are there from here on
/** The bird house where they live now. It has to stand there for a day first. */
export function birdHouse(s: State, now: number): Built | undefined {
  const d = yearDay(now, s)
  return d < NESTS[0] || d > NESTS[1] ? undefined : s.built.find(b => b.what === 'bird house' && !b.held && b.left <= 0 && now - b.at > DAY)
}
export const hatched = (s: State, now: number) => yearDay(now, s) > HATCH
const HOLE = 1.41
export function titsAt(s: State, now: number): Bird[] {
  const h = birdHouse(s, now), l = lightHours(now, s), hour = hourOf(now)
  if (!h || hour < l.from || hour > l.to - 0.3 || rainAt(now, s) > 0.6) return []
  const [x, z] = outOf(h, 0, 0.2), nest: Pt3 = [x, ground(h.x, h.z) + HOLE - 0.09, z]
  return [0, 1].map(i => between(nest, n => spotRound(h, n * 2 + i, 4, 9), h.turn, now + i * 21_000, 46_000 + 5000 * i, 7000, true))
}
/** A free spot on the ground round a thing, always the same for the same number. */
function spotRound(at: { x: number; z: number }, n: number, near: number, far: number): Pt3 {
  for (let j = 0; j < 6; j++) { const a = chance(n * 7 + j, 67) * 6.283, r = near + (far - near) * chance(n * 7 + j, 68), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; if (!blocked(x, z) && ground(x, z) > 0) return [x, height(x, z), z] }
  return [at.x + 1.5, height(at.x + 1.5, at.z), at.z]
}

// ---- the swallow and the bat at his roof

const COMES = 8, LEAVES = 29 // days of the year of the swallow
const house = (s: State): Home | undefined => homesOf(s.built).find(h => h.kind === 'house' && roofed(h))
/** The mud nest under the end of the roof. */
export function mudNest(s: State, now: number): { x: number; y: number; z: number; turn: number; young: boolean } | undefined {
  const h = house(s), d = yearDay(now, s)
  if (!h || d < COMES || d > 36) return
  const [x, z] = outOf(h, 0, HV + 0.13)
  return { x, y: level(h) + TOP - 0.62, z, turn: h.turn, young: d > 14 && d < 23 }
}
/** Round and round over the ground near the house, and now and then to the nest. */
export function swallowAt(s: State, now: number): Bird | null {
  const nest = mudNest(s, now), l = lightHours(now, s), hour = hourOf(now), h = house(s)
  if (!nest || !h || yearDay(now, s) > LEAVES || hour < l.from + 0.5 || hour > l.to - 0.5 || rainAt(now, s) > 0.3) return null
  const at = (t: number): Pt3 => loop(h, t, 7.5, 2.6, 0.55, 3), T = 48_000, t = now % T, n = now - t, home: Pt3 = [nest.x + Math.sin(nest.turn) * 0.17, nest.y - 0.04, nest.z + Math.cos(nest.turn) * 0.17]
  if (t < 2000) return { ...fly(home, at(n + 2000), t / 2000, now), flap: 0.5 * Math.sin(now / 50) }
  if (t > T - 9000) return { x: home[0], y: home[1], z: home[2], heading: nest.turn + Math.PI, pitch: 0.7, open: 0, flap: 0, peck: 0 }
  if (t > T - 11_000) return { ...fly(at(n + T - 11_000), home, (t - T + 11_000) / 2000, now), flap: 0.5 * Math.sin(now / 50) }
  const [x, y, z] = at(now), [a, b, c] = at(now + 60)
  return { x, y, z, heading: Math.atan2(a - x, c - z), pitch: Math.atan2(b - y, Math.hypot(a - x, c - z)), open: 1, flap: Math.sin(now / 900) > 0.1 ? 0.75 * Math.sin(now / 48) : 0.12, peck: 0 }
}
/** A way through the air round a home that never repeats soon and never goes into the ground or the roof. */
function loop(h: { x: number; z: number }, now: number, wide: number, high: number, fast: number, own: number): Pt3 {
  const t = ((now / 1000) % 1e6) * fast, r = wide * (0.78 + 0.22 * Math.sin(t * 0.37 + own)), x = h.x + Math.cos(t) * r + 1.1 * Math.sin(t * 2.3), z = h.z + Math.sin(t) * r + 1.1 * Math.cos(t * 1.7 + own)
  return [x, Math.max(ground(x, z), ground(h.x, h.z), 0) + high + 1.1 * Math.sin(t * 1.3 + own) + 0.3 * Math.sin(t * 3.1), z]
}
export function batAt(s: State, now: number): Bird | null {
  const d = yearDay(now, s), h = homesOf(s.built).find(roofed), y = yearAt(now, s), hour = hourOf(now)
  if (!h || d < 4 || d > 32 || hour < y.dusk + 0.1 || hour > y.dusk + 2.6 || rainAt(now, s) > 0.2) return null
  const wide = h.kind === 'house' ? 5.2 : 3.6, at = (t: number) => { const [x, y, z] = loop(h, t, wide, h.kind === 'house' ? 2.9 : 1.9, 0.9, 7), q = t / 1000 % 1e5; return [x + 0.35 * Math.sin(q * 5.3), y + 0.3 * Math.sin(q * 7.1), z + 0.35 * Math.cos(q * 4.7)] as Pt3 }, [x, up, z] = at(now), [a, b, c] = at(now + 60)
  return { x, y: up, z, heading: Math.atan2(a - x, c - z), pitch: 0.6 * Math.atan2(b - up, Math.hypot(a - x, c - z)), open: 1, flap: Math.sin(now / 34), peck: 0 }
}

// ---- the frog and the duck

/** Water that he made himself: a basin with rain in it. A pool that somebody digs counts too. */
export const ownWater = (s: State) => s.built.find(b => !b.held && b.left <= 0 && (b.what === 'stone basin' ? (b.water ?? 0) > 0.15 : /\b(pool|pond)\b/.test(b.name)))
const shore = new Map<string, Pt[]>()
/** Spots at the bank where a frog sits. */
function banks(): Pt[] {
  const w = animalSpots().water, key = `${w.x},${w.z},${w.r}`, had = shore.get(key)
  if (had) return had
  const all: Pt[] = []
  if (w.r) asMade(() => { for (let i = 0; i < 24; i++) for (let r = w.r * 0.8; r < w.r + 6; r += 0.2) { const a = i * 0.2618, x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r; if (ground(x, z) > WATER + 0.05) { if (!blocked(x, z) && waterNear(x, z, 0.6)) all.push([x, z]); break } } })
  if (shore.size > 4) shore.clear()
  shore.set(key, all)
  return all
}
export type Frog = { x: number; y: number; z: number; heading: number; hop: number; throat: number; at: 'water' | 'basin' }
/** It sits still for a minute or two, and is in the water when somebody comes too fast. */
export function frogAt(s: State, now: number): Frog | null {
  const d = yearDay(now, s), n = Math.floor(now / 95_000), t = now - n * 95_000, own = ownWater(s), l = lightHours(now, s), h = hourOf(now)
  if (d < 5 || d > 32 || (h < l.to - 7 && rainAt(now, s) < 0.05) || chance(n, 71) < 0.25) return null
  const him = poseAt(s, now), a = s.activity, fast = a.kind === 'walk' && !a.soft, throat = Math.max(0, Math.sin(now / 260)) * (chance(Math.floor(now / 9000), 72) < 0.6 ? 1 : 0), hop = Math.min(1, t / 420)
  const sit = (x: number, y: number, z: number, heading: number, at: Frog['at']): Frog | null => (Math.hypot(x - him.x, z - him.z) < (fast ? 2 : 0.5) ? null : { x, y, z, heading, hop: hop < 1 ? hop : 0, throat, at })
  if (own && chance(n, 73) < 0.6) { const D = own.what === 'stone basin' ? 0.235 : 0.8, turn = chance(n, 74) * 6.283; return sit(own.x + Math.sin(turn) * D, ground(own.x, own.z) + (own.what === 'stone basin' ? 0.315 : 0.02), own.z + Math.cos(turn) * D, turn + 1.2, 'basin') }
  const all = banks(), p = all[Math.floor(chance(n, 75) * all.length)], w = animalSpots().water
  return p ? sit(p[0], height(...p), p[1], Math.atan2(w.x - p[0], w.z - p[1]) + 2.4, 'water') : null
}
export const DUCKLINGS = 5
/** The duck swims on the widest water near the middle, in summer with her young behind her. n: 0 is the old one. */
export function ducksAt(s: State, now: number): { x: number; z: number; heading: number; dips: number; small: boolean }[] {
  const w = animalSpots().water, d = yearDay(now, s), l = lightHours(now, s), h = hourOf(now)
  if (w.r < 2 || d < 2 || d > 33 || h < l.from + 0.3 || h > l.to - 0.2 || chance(Math.floor(now / (3 * HOUR)), 76) < 0.3) return []
  const swim = (t: number): Pt => { const q = (t / 1000) % 1e6, a = q * 0.045 + 0.8 * Math.sin(q * 0.021), r = w.r * (0.5 + 0.22 * Math.sin(q * 0.033)); return [w.x + Math.cos(a) * r, w.z + Math.sin(a) * r] }
  const young = d > 13 && d < 25 ? DUCKLINGS : 0
  return Array.from({ length: 1 + young }, (_, i) => {
    const t = now - (i ? 1600 + i * 1150 : 0), [x, z] = swim(t), [a, b] = swim(t + 300), heading = Math.atan2(a - x, b - z), side = i ? 0.1 * Math.sin(now / 900 + i * 2) : 0
    return { x: x + Math.cos(heading) * side, z: z - Math.sin(heading) * side, heading: heading + side, dips: !i && chance(Math.floor(now / 21_000), 77) < 0.4 ? Math.max(0, Math.sin(((now % 21_000) / 21_000) * Math.PI * 3 - Math.PI)) : 0, small: i > 0 }
  })
}

// ---- the hedgehog has young, and sleeps in the winter

const YOUNG = [14, 27] as const, SLEEPS = [36.5, 45.5] as const
export const yearOf = (s: Since, now: number) => Math.floor((lived(s, now) - s.born) / DAY / 48 + 1e-9)
export const youngTime = (s: Since, now: number) => { const d = yearDay(now, s); return d > YOUNG[0] && d < YOUNG[1] }
export const winterSleep = (s: Since, now: number) => { const d = yearDay(now, s); return d > SLEEPS[0] && d < SLEEPS[1] }
/** Three small ones behind it, in a row. how: 0 to 1, how big they are already. */
export function hogletsAt(s: State, now: number): { x: number; z: number; heading: number }[] {
  const h = s.wild.beasts?.hog
  if (h?.young === undefined || h.young !== yearOf(s, now) || !youngTime(s, now)) return []
  const g = hogAt(s.wild.hog, now, s.built)
  if (g.does === 'den' || g.does === 'ball') return []
  return [1, 2, 3].map(i => { const a = g.heading + 0.28 * Math.sin(now / 4000 + i * 2), d = 0.3 + 0.21 * i; return { x: g.x - Math.sin(a) * d, z: g.z - Math.cos(a) * d, heading: g.heading + 0.4 * Math.sin(now / 2600 + i * 2.6) } })
}
/** It sleeps in a heap that he laid. */
export const sleepsIn = (s: State, now: number): Pt | undefined => { const bed = s.wild.beasts?.hog.bed; if (!bed || !winterSleep(s, now)) return; const g = hogAt(s.wild.hog, now); return Math.hypot(g.x - bed[0], g.z - bed[1]) < 0.4 && g.does === 'ball' ? bed : undefined }

/** For a window: how he was to them is no news for others, and what he has not found out is not told. */
export const closedBeasts = (w: Wild): Wild['beasts'] => w.beasts && { ...w.beasts, missed: [], all: Object.fromEntries(Object.entries(w.beasts.all).map(([k, b]) => [k, { ...b, trust: 0, gained: 0, good: 0, bad: 0 }])) }
/** The same animals at another time, for a look at another hour. */
export const shifted = (w: Wild, by: number): Wild['beasts'] => w.beasts && { ...w.beasts, all: Object.fromEntries(Object.entries(w.beasts.all).map(([k, b]) => [k, { ...b, start: b.start + by, until: b.until + by }])) }
