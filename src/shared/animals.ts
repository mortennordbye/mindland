/**
 * The animals. Where they are is a function of time and of the state, so every window and his own eyes see the same.
 * They live round the spot where his life began. Their spots there come from the land, so nothing of that is saved. Birds also come to him when he is far away.
 * Birds, fish and butterflies need no state, only what he did to them. The hedgehog has a mind of its own on the server: see src/server/wild.ts.
 */
import { HOUR, hourOf } from './clock.ts'
import { areaAt, asMade, blocked, connected, felledAt, findPath, ground, height, numbers, treesNear, WATER, waterNear, type Pt, type Tree } from './land.ts'
import { homesOf, level, outOf, roofed, TOP } from './made.ts'
import { atPool } from './play.ts'
import { lightHours, rainAt, yearAt } from './seasons.ts'
import { poseAt, SPEED, type State } from './state.ts'
import { openedLand, terrain, type Terrain } from './terrain.ts'
import { chance } from './weather.ts'
import type { Beasts } from './beasts.ts'

export type Letter = { at: number; from: string; text: string }
export type HogDoes = 'walk' | 'sniff' | 'eat' | 'drink' | 'look' | 'sit' | 'ball' | 'den'
export type Hog = {
  path: Pt[]; start: number; pace: number // it walks this, and then does "then" until "until"
  then: Exclude<HogDoes, 'walk'>; until: number
  trust: number // 0 to 100. Only for the world: he is never told a number, and the windows do not get it
  gained: number; day: number // how much today
  name: string | null; met: boolean
}
export type Wild = {
  hog: Hog
  flushed: Record<number, [stay: number, at: number]> // which bird flew away from which stay
  fed: { at: number; x: number; z: number }[] // where he gave fruit to the birds or the fish
  roam?: { at: number; x: number; z: number; far?: true }[] // where he is when he is far from the middle: birds come there too
  next: number // when the next thing arrives
  gone: string[] // finds that were here already
  mail: Letter[]; read: Record<string, Letter> // in the mailbox, and taken out: by the id of the thing
  answers: { at: number; text: string }[] // his own letters
  news: { at: number; text: string }[] // what he has not been told yet
  told: Record<string, number>; noticed: number[] // when he noticed what
  beasts?: Beasts // the magpie, the fox, the squirrel and the mouse: see beasts.ts. An older life gets them when the world starts
}

// ---- the birds

const tall = (x: number, z: number, up: number) => ({ x, y: height(x, z) + up, z })
/** The tree of a perch that is in one. */
const treeOf = new WeakMap<Perch, Tree>()
export const treeUnder = (p: Perch): Tree | undefined => treeOf.get(p)
export type Perch = { x: number; y: number; z: number; on: string; low?: true }
/** Where birds sit in each model of a tree, at size 1 and without a turn. */
const BRANCHES: Record<Tree['model'], [x: number, y: number, z: number][]> = {
  great: [[-0.801, 1.407, 0.083], [0.073, 1.365, 0.192]], olive: [[-0.801, 1.407, 0.083], [0.073, 1.365, 0.192]], far: [[-0.413, 8.956, -4.956]], pine: [], birch: [], rowan: [], dead: [],
}
/** The spots of the animals round the place where his life began. */
type Spots = {
  perches: Perch[]; den: Pt; door: Pt // the home of the hedgehog: a heap of old leaves at the foot of a tree, and where it comes out
  rounds: { at: Pt; then: Hog['then'] }[] // where the hedgehog goes
  flowers: Pt[] // where the butterflies are
  water: { x: number; z: number; r: number; stand: Pt } // where the fish live: the widest water near, and where he can stand beside it
}
const spots = new WeakMap<Terrain, Spots>()
export function animalSpots(): Spots {
  const land = terrain()
  let all = spots.get(land)
  if (!all) spots.set(land, all = asMade(() => findSpots(land)))
  return all
}
function findSpots(land: Terrain): Spots {
  const [mx, mz] = openedLand().at, { rnd } = numbers(4242 + Math.abs(openedLand().seed % 100000))
  const free = (x: number, z: number, d = 0.4) => ![[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].some(([a, b]) => blocked(x + a!, z + b!)) && ground(x, z) > 0
  const round = (from: number, to: number): Pt => { const a = rnd() * 6.283, r = from + (to - from) * rnd(); return [mx + Math.cos(a) * r, mz + Math.sin(a) * r] }
  /** So many spots that are good, not too near each other. */
  const some = (n: number, from: number, to: number, gap: number, good: (x: number, z: number) => boolean) => {
    const out: Pt[] = []
    for (let i = 0; i < 900 && out.length < n; i++) { const p = round(from, to); if (good(...p) && out.every(o => Math.hypot(o[0] - p[0], o[1] - p[1]) > gap)) out.push(p) }
    return out
  }
  const trees = treesNear(mx, mz, 30).sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz)), MANY = 3 * BIRDS.length
  const inTree = trees.flatMap(t => BRANCHES[t.model].map(([x, y, z]): Perch => { const c = Math.cos(t.turn), s = Math.sin(t.turn); const p: Perch = { x: t.x + (x * c + z * s) * t.size, y: ground(t.x, t.z) + y * t.size, z: t.z + (z * c - x * s) * t.size, on: t.model === 'great' ? 'in the great tree' : 'in a tree' }; treeOf.set(p, t); return p })).slice(0, 7)
  const low = some(MANY - inTree.length, 2, 16, 1.5, (x, z) => free(x, z)).map(([x, z]): Perch => ({ ...tall(x, z, 0), on: waterNear(x, z, 1) ? 'by the water' : onWhat(x, z), low: true }))
  while (low.length && low.length + inTree.length < MANY) low.push(low[low.length % 5]!)
  // Every third one is in a tree, as long as there are trees.
  const perches: Perch[] = []
  for (let i = 0; perches.length < MANY && (low.length || inTree.length); i++) perches.push((i % 3 === 2 && inTree.length) || !low.length ? inTree.shift()! : low.shift()!)
  let den: Pt = [mx, mz], door = den
  find: for (const wide of [0.3, 0]) for (const t of trees.filter(t => t.model !== 'pine' && Math.hypot(t.x - mx, t.z - mz) > 5)) for (let i = 0; i < 12; i++) {
    const a = i * 0.5236, at = (d: number): Pt => [t.x + Math.cos(a) * (t.trunk + d), t.z + Math.sin(a) * (t.trunk + d)]
    if (free(...at(0.75), 0.25 + wide) && connected([mx, mz], at(0.75))) { den = at(0.25); door = at(0.7); break find }
  }
  const near = (p: Pt) => Math.hypot(p[0] - door[0], p[1] - door[1]) < 22
  let water = { x: mx, z: mz, r: 0 }
  for (let j = -44; j <= 44; j += 2) for (let i = -44; i <= 44; i += 2) {
    const x = mx + i, z = mz + j
    if (Math.hypot(i, j) > 44 || ground(x, z) >= WATER) continue
    let r = 0.5
    while (r < 6 && [0, 1, 2, 3, 4, 5, 6, 7].every(k => { const a = k * 0.7854; return ground(x + Math.cos(a) * (r + 0.5), z + Math.sin(a) * (r + 0.5)) < WATER })) r += 0.5
    // Wide water is better, and also near water.
    if (r - Math.hypot(i, j) / 20 > water.r - (water.r ? Math.hypot(water.x - mx, water.z - mz) / 20 : 99)) water = { x, z, r }
  }
  let stand = findPath([mx, mz], [water.x, water.z]).at(-1)!
  for (let r = water.r; r < water.r + 8 && !waterNear(...stand, 1); r += 0.5) for (let i = 0; i < 24; i++) { const p: Pt = [water.x + Math.cos(i * 0.2618) * r, water.z + Math.sin(i * 0.2618) * r]; if (free(...p, 0.2) && waterNear(...p, 1)) { stand = p; break } }
  const drink = some(1, 1, 30, 1, (x, z) => free(x, z, 0.2) && !!waterNear(x, z, 0.8) && near([x, z])).map(at => ({ at, then: 'drink' as const }))
  const noTree = (x: number, z: number) => !treesNear(x, z, 5).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + 2)
  return {
    perches, den, door, water: { ...water, stand },
    rounds: [...drink, ...some(8, 1, 14, 2, (x, z) => free(x, z)).map((at, i) => ({ at, then: i % 4 === 3 ? 'look' as const : 'sniff' as const }))],
    flowers: [...some(9, 2, 16, 2, (x, z) => ground(x, z) > 0.05 && noTree(x, z)), ...some(BUTTERFLIES - 9, 10, 75, 3, (x, z) => { const k = land.kinds(x, z); return k['wild meadow'] + 0.6 * k['berry slope'] + 0.4 * k.garden + 0.2 * k['clay bank'] > 0.35 + 0.3 * rnd() && noTree(x, z) })],
  }
}
const onWhat = (x: number, z: number) => (/stone|clay/.test(areaAt(x, z)) ? 'on the ground' : 'on the grass')
/** So far from the middle birds sit near him, and not on their old spots. */
export const ROAM = 22
export const BIRDS = ['robin', 'blue tit', 'blackbird', 'robin', 'blue tit', 'sparrow', 'blackbird'] as const
const FAR = 45, WINGS = 6.5 // metres away, metres each second
const long = (i: number) => 62_000 + 7000 * i
export const stayOf = (i: number, now: number) => Math.floor(now / long(i))
export const stayStart = (i: number, n: number) => n * long(i)
/** Where bird i sits in stay n, or null when it is not near. Always the same answer for the same stay. */
export function seat(s: State, i: number, n: number): Perch | null {
  const t = stayStart(i, n), light = lightHours(t, s), h = hourOf(t), k = n * 8 + i
  if (h < light.from || h > light.to - 0.4 || rainAt(t, s) > 0.5 || (i > 3 && yearAt(t, s).snow > 0.4)) return null
  const fed = s.wild.fed.findLast(f => f.at < t && t - f.at < 10 * 60_000)
  if (fed && i < 4 && ground(fed.x, fed.z) > WATER) { const a = i * 1.6 + 0.5, x = fed.x + Math.cos(a) * 0.45, z = fed.z + Math.sin(a) * 0.45; return { ...tall(x, z, 0), on: 'on the grass', low: true } }
  if (chance(k, 21) < 0.35) return null
  const pool = atPool(s.play, i, n, t)
  if (pool) return { ...tall(pool.x, pool.z, 0), on: 'on the ground', low: true }
  const him = s.wild.roam?.findLast(r => r.at < t)
  if (him && him.far) {
    for (let j = 0; j < 4; j++) { // each bird has its own side of him
      const a = (i + 0.7 * chance(k + j * 977, 29)) * (6.283 / BIRDS.length), r = 3.5 + 7 * chance(k + j * 977, 30), x = him.x + Math.cos(a) * r, z = him.z + Math.sin(a) * r
      if (!blocked(x, z) && !blocked(x + 0.4, z) && !blocked(x, z + 0.4)) return { ...tall(x, z, 0), on: onWhat(x, z), low: true }
    }
    return null
  }
  return onHis(s, i, chance(k, 29)) ?? perchOf(i, chance(k, 22)) // each bird has its own spots, so two never sit on one
}
const perchOf = (i: number, luck: number): Perch | null => { const { perches } = animalSpots(), p = perches[i + BIRDS.length * Math.floor(luck * (perches.length / BIRDS.length))]; return !p || (treeOf.has(p) && felledAt(treeOf.get(p)!)) ? null : p } // no bird sits in the air where he cut the tree down
/** Some of them like what he built: one the ridge of the roof, one the mailbox, one the drawing board. */
function onHis(s: State, i: number, luck: number): Perch | null {
  if (i > 2 || luck > 0.3) return null
  if (i === 0) { const h = homesOf(s.built).find(h => h.kind === 'house' && roofed(h)); if (!h) return null; const [x, z] = outOf(h, 0, luck * 8 - 1.2); return { x, y: level(h) + TOP + 0.2, z, on: 'on the roof' } }
  const b = s.built.find(b => b.what === (i === 1 ? 'mailbox' : 'drawing board') && !b.held && b.left <= 0)
  return b ? { x: b.x, y: ground(b.x, b.z) + (i === 1 ? 1.16 : 1.42), z: b.z, on: `on the ${b.name}` } : null
}
/** When bird i comes down on the spot where it is in this stay, or null when it did not come from somewhere else. */
export function landing(s: State, i: number, now: number): number | null {
  const n = stayOf(i, now), to = seat(s, i, n), from = s.wild.flushed[i]?.[0] === n - 1 ? away(s, i, n - 1) : seat(s, i, n - 1) ?? away(s, i, n - 1)
  const d = to ? Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : 0
  return d > 0.05 ? stayStart(i, n) + (d / WINGS) * 1000 : null
}
export type BirdPose = { x: number; y: number; z: number; heading: number; pitch: number; open: number; flap: number; peck: number; perch: Perch | null; landed: number }
/** Out of sight, up in the air: round him when he is far away, else round the place where his life began. */
const away = (s: State, i: number, n: number) => {
  const a = chance(n * 8 + i, 23) * 6.283, t = stayStart(i, n), him = s.wild.roam?.findLast(r => r.at < t), [x, z] = him?.far ? [him.x, him.z] : openedLand().at
  return { x: x + Math.cos(a) * FAR, y: ground(x, z) + 16 + 8 * chance(n * 8 + i, 24), z: z + Math.sin(a) * FAR }
}
/** null when it is out of sight. */
export function birdAt(s: State, i: number, now: number): BirdPose | null {
  const n = stayOf(i, now), start = stayStart(i, n), here = seat(s, i, n), before = seat(s, i, n - 1), f = s.wild.flushed[i], fled = f?.[0] === n && now >= f[1]
  const to = fled ? away(s, i, n) : here ?? away(s, i, n), from = fled ? here : f?.[0] === n - 1 ? away(s, i, n - 1) : before ?? away(s, i, n - 1)
  if (!from || (!here && (fled || !before || f?.[0] === n - 1))) return null
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, d = Math.hypot(dx, dy, dz), k = ((now - (fled ? f[1] : start)) / 1000) * (WINGS / Math.max(d, 0.01)), t = now / 1000
  if (k < 1 && d > 0.05) {
    const lift = Math.min(1.6, d * 0.14), e = k + 0.12 * Math.sin(2 * Math.PI * k) / (2 * Math.PI) // up in an arc, and slower at the end
    const glide = Math.sin(t * 1.7 + i * 2) > 0.72 && k > 0.1 && k < 0.8
    return { x: from.x + dx * e, y: from.y + dy * e + lift * 4 * e * (1 - e), z: from.z + dz * e, heading: Math.atan2(dx, dz), pitch: Math.atan2(dy + lift * 4 * (1 - 2 * e), Math.hypot(dx, dz)) * 0.6, open: 1, flap: glide ? 0.15 : Math.sin(t * 42 + i), peck: 0, perch: null, landed: Infinity }
  }
  if (!here || fled) return null
  const landed = start + (d / WINGS) * 1000, sat = (now - landed) / 1000, hop = Math.floor(sat / 2.7), part = Math.min(1, (sat - hop * 2.7) / 0.24), q = n * 97 + i * 13
  const turn = (j: number) => chance(q + j, 25) * 6.283, off = (j: number) => (here.low && j > 0 ? [(chance(q + j, 26) - 0.5) * 0.7, (chance(q + j, 27) - 0.5) * 0.7] : [0, 0]) as Pt
  // It moves in small hops: on the ground from spot to spot, on a branch it only turns.
  const a = off(hop - 1), b = off(hop), x = here.x + a[0] + (b[0] - a[0]) * part, z = here.z + a[1] + (b[1] - a[1]) * part, moved = here.low && hop > 0
  const spin = turn(hop) - turn(hop - 1), heading = turn(hop - 1) + Math.atan2(Math.sin(spin), Math.cos(spin)) * part
  const peck = here.low && chance(q + hop, 28) < 0.6 ? Math.max(0, Math.sin((sat - hop * 2.7) * 7)) * (part === 1 ? 1 : 0) : 0
  return { x, y: (here.low ? height(x, z) : here.y) + (moved ? 0.09 * 4 * part * (1 - part) : 0), z, heading: moved && part < 1 ? Math.atan2(b[0] - a[0], b[1] - a[1]) : heading, pitch: 0, open: 0, flap: 0, peck, perch: here, landed }
}

// ---- butterflies by day. The fireflies of the evening are in the picture only.

export const BUTTERFLIES = 32
export const butterflies = (s: State, now: number) => { const y = yearAt(now, s), h = hourOf(now); return y.flowers > 0.3 && rainAt(now, s) < 0.05 && h > y.dawn + 1.5 && h < y.dusk - 1 }
export function butterflyAt(i: number, now: number) {
  const { flowers } = animalSpots(), [a, b] = flowers[i % Math.max(1, flowers.length)] ?? openedLand().at, t = now / 1000 % 1e6 * 0.32, p = i * 2.4
  const x = (t: number) => a + 1.1 * Math.sin(t + p) + 0.6 * Math.sin(t * 2.3 + p * 3), z = (t: number) => b + 0.9 * Math.cos(t * 0.8 + p) + 0.5 * Math.sin(t * 1.9 + p)
  const X = x(t), Z = z(t), sits = Math.sin(t * 0.55 + p) > 0.86
  return { x: X, y: Math.max(height(X, Z), WATER) + (sits ? 0.34 : 0.62 + 0.22 * Math.sin(t * 3.1 + p) + 0.06 * Math.sin(t * 13)), z: Z, heading: Math.atan2(x(t + 0.02) - X, z(t + 0.02) - Z), flap: sits ? 0.5 + 0.5 * Math.sin(now / 700) : Math.sin(now / 38 + i) }
}

// ---- the fish in the water near the place where his life began

export const FISH = 9
export const JUMP = 80_000
export const jumpOf = (n: number) => (chance(n, 31) < 0.4 ? { fish: Math.floor(chance(n, 32) * FISH), at: n * JUMP + chance(n, 33) * (JUMP - 2000) } : null)
export function fishAt(s: State, i: number, now: number) {
  const t = now / 1000 % 1e6, turns = i % 3 ? 1 : -1, home = animalSpots().water
  const swim = (t: number): Pt => {
    const a = turns * t * (0.055 + 0.006 * (i % 4)) + i * 2.1, r = 0.62 + 0.2 * Math.sin(t * 0.09 + i * 1.7) + 0.1 * Math.sin(t * 0.23 + i)
    return [home.x + Math.cos(a) * home.r * r, home.z + Math.sin(a) * home.r * 0.85 * r]
  }
  // Fruit in the water brings them all to one spot for a minute.
  const fed = s.wild.fed.findLast(f => now >= f.at && now - f.at < 60_000 && ground(f.x, f.z) < WATER && Math.hypot(f.x - home.x, f.z - home.z) < home.r + 3), k = (q: number) => (fed ? Math.min(1, Math.max(0, Math.min(q - fed.at / 1000 % 1e6, 60 - (q - fed.at / 1000 % 1e6)) / 9)) : 0)
  const at = (q: number): Pt => {
    const [x, z] = swim(q), e = k(q) ** 2 * (3 - 2 * k(q)), m = fed ? Math.hypot(fed.x - home.x, fed.z - home.z) || 1 : 1, near = Math.max(0, 1 - 0.75 / m), a = q * 0.9 * turns + i * 0.7, r = 0.22 + 0.07 * i
    return fed ? [x + (home.x + (fed.x - home.x) * near + Math.cos(a) * r - x) * e, z + (home.z + (fed.z - home.z) * near + Math.sin(a) * r - z) * e] : [x, z]
  }
  const [x, z] = at(t), [a, b] = at(t + 0.1), j = jumpOf(Math.floor(now / JUMP)), up = j?.fish === i ? (now - j.at) / 900 : -1
  return { x, z, heading: Math.atan2(a - x, b - z), up: up > 0 && up < 1 ? up : 0 }
}

// ---- the hedgehog

export const FRIEND = 'hedgehog'
export const hogName = (w: Wild) => w.hog.name ?? `the ${FRIEND}`
export const hogWalkEnd = (g: Hog) => g.start + (g.path.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - g.path[i]![0], b[1] - g.path[i]![1]), 0) / g.pace) * 1000
export function hogAt(g: Hog, now: number, built: State['built'] = []): { x: number; y: number; z: number; heading: number; walked: number; does: HogDoes } {
  // The way along a path is the same for him and for the hedgehog.
  const p = poseAt({ x: 0, z: 0, heading: 0, built, activity: { kind: 'walk', path: g.path, start: g.start, to: '', tempo: g.pace / SPEED } } as unknown as State, now)
  let heading = p.heading
  if (!p.moving) for (let i = g.path.length - 1; i > 0; i--) { const [a, b] = [g.path[i - 1]!, g.path[i]!]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) { heading = Math.atan2(b[0] - a[0], b[1] - a[1]); break } }
  return { x: p.x, y: Math.max(p.y, WATER - 0.07), z: p.z, heading, walked: p.walked, does: p.moving ? 'walk' : g.then }
}

export const freshWild = (now: number): Wild => ({
  hog: { path: [animalSpots().den, animalSpots().den], start: now, pace: 0.22, then: 'den', until: now, trust: 10, gained: 0, day: 0, name: null, met: false },
  flushed: {}, fed: [], next: now + 10 * HOUR, gone: [], mail: [], read: {}, answers: [], news: [], told: {}, noticed: [],
})
