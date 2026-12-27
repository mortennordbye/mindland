/** How his body works: where he stands, how he bends, what his paws reach, and what he holds. All of it follows from the state and the time, so the world and each window know the same. */
import { HOUR } from './clock.ts'
import { form, STUFF, stuff, type Action, type Mix } from './craft.ts'
import { findPath, ground, land, landWith, water, WATER, type Pt } from './land.ts'
import { aboard } from './aboard.ts'
import { boxes, cornerOf, design, distanceTo, done, HU, HV, level, local, outOf, standing, walkable, type Built } from './made.ts'
import type { State } from './state.ts'
import { rockOf } from './stone.ts'

export type V3 = [number, number, number]
/** Points are in metres in the world. */
export type Grip = { at: V3; k: number; close?: number; elbow?: V3; palm?: V3 } // k: how much the paw is there, 0 when it hangs free
export type Doing = {
  kind: 'build' | 'tie' | 'weave' | 'hit' | 'dig' | 'gather' | 'lay' | 'raise' | 'brace' | 'craft' | 'pour' | 'pull' // pull: a cart or a sled behind him, see src/web/cart.ts
  x: number; z: number; heading: number // where he stands, and to where he looks
  lean: number; yaw: number; crouch: number; look: number; sit?: true // lean: how far he bends forward, in radians. yaw: how the shoulders turn. crouch: metres. look: up or down, over what the back does
  L: Grip; R: Grip
  holds: {
    long?: { of: string; from: V3; to: V3; thick: number } // a stick, in his paws or on its way
    pile?: { of: string; n: number; at: V3; way: V3; long: number; thick: number }
    rope?: { knot: V3; thick: number; turns: number; pull: number; way?: V3 }
    lap?: { of: string; at: V3; turn: number; far: number; reed: number; more: V3 } // reed: how far the next reed has gone through, 0 to 1
    tool?: { what: 'stone axe' | 'stone' | 'digging stick' | 'spear'; at: V3; way: V3 } // at: the lower end of its handle. way: to its head
    peg?: { at: V3; tall: number }
    earth?: { at: V3; t: number; side: V3; water?: true } // t: seconds since it came out of the ground
    armful?: { of: string; n: number; at: V3; turn: number }
    lies?: Piece[]
    mine?: Piece // the thing that he carries lies there now
    heap?: { of: string; n: number; at: V3; turn: number } // what waits beside him
  }
}
/** One piece. Long ones go along `along`, and `up` is to where its upper side looks. Without them it lies on the ground, turned. */
export type Piece = { of: string; at: V3; turn: number; along?: V3; up?: V3 }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), soft = (v: number, a = 0, b = 1) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }, mix = (a: number, b: number, k: number) => a + (b - a) * k
type Key = Record<string, number>
/** The pose between the two moments that are nearest. A number that a moment does not name stays as it was. */
function between<K extends Key>(first: K, keys: [at: number, change: Partial<K>][], t: number): K {
  let a = first, from = 0
  for (const [at, change] of keys) { const b = { ...a, ...change }; if (t < at) { const k = soft(t, from, at); return Object.fromEntries(Object.keys(a).map(n => [n, mix(a[n]!, b[n]!, k)])) as K } a = b; from = at }
  return a
}
const long = (v: V3, l = 1): V3 => { const n = Math.hypot(...v) || 1; return [(v[0] / n) * l, (v[1] / n) * l, (v[2] / n) * l] }, along = (p: V3, d: V3, l: number): V3 => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]
/** From the directions of the place where he stands (x to his left, y up, z in front of him) to the world. */
function places(built: Built[], x: number, z: number, turn: number) {
  const y = standing(built, x, z), at = { x, z, turn }
  return {
    to: ([u, h, v]: V3): V3 => { const [a, b] = outOf(at, u, v); return [a, y + h, b] },
    way: ([u, h, v]: V3): V3 => { const c = Math.cos(turn), s = Math.sin(turn); return [u * c + v * s, h, v * c - u * s] },
    low: (u: number, v: number) => standing(built, ...outOf(at, u, v)) - y, // the ground there, from the ground under him
  }
}
/** Where he stands at a thing. turn: to where he looks. d: from its edge to its middle. */
type Spot = { x: number; z: number; turn: number; d?: number }
// ---- a frame of leaning sticks

export const FRAME = { posts: 5, low: -1.05, front: 0.43, top: 1.32 } // the first parts are the posts, the forks and the beam. Then the sticks, from the ground at the back up over the beam
/** How many sticks lean on it when it is whole. A pole does the work of two sticks, so fewer of them stand there. */
export const leaning = (b: Pick<Built, 'mix'>) => { const m = b.mix.lean; return m && m.n > 0 && m.has > 0 ? Math.max(2, Math.round((m.need * m.n) / m.has)) : 10 }
/** How many parts of it stand there. The posts and the beam come in the time of the first stick. Each stick stands there when its time is over, so half of the sticks is half of the work. */
export const frameParts = (b: Pick<Built, 'mix'>, far: number) => { const d = far * leaning(b); return Math.min(FRAME.posts, Math.ceil((d / 0.7) * FRAME.posts - 1e-6)) + Math.floor(d + 0.02) }
const TAKES = 15, SETS = 7, STICK = 1.98
const HERE = 0.26
const STANDS = { turn: 0, lean: 0.1, yaw: 0, crouch: 0, look: 0, L: 0, R: 0, x: 0.55, y: 0.08, z: 0.08, dx: 0, dy: 0, dz: 1, g: 0.85 }
const BENDS = { turn: 1.4, lean: 1.32, yaw: 0, crouch: 0.16, look: -0.35 }, AT_PILE = { ...STANDS, ...BENDS }
const HOLDS = { ...AT_PILE, L: 1, R: 1 }, LIFTS = { ...HOLDS, turn: 1.25, lean: 0.25, crouch: 0, look: 0, x: 0.36, y: 0.58, dy: 0.3 }, UPRIGHT = { ...LIFTS, turn: 0.1, yaw: -0.35, lean: 0.2, look: -0.15, x: -0.05, y: 0.74, z: 0.4, dy: 1, dz: 0.1, g: 0.62 }
const SWINGS = { ...LIFTS, turn: 0.75, lean: 0.12, x: 0.33, y: 0.68, z: 0.38, dy: 1.1, g: 0.75 }
/** Which stick comes next, how long until then in seconds, and beside which place of the row he stands. */
function stick(b: Built, a: Extract<State['activity'], { kind: 'work' }>, now: number) {
  const N = leaning(b), each = b.work / N, d = Math.max(0, (b.work - b.left + ((now - a.start) / HOUR) * a.rate) / each), n = Math.floor(d), T = ((each / a.rate) * HOUR) / 1000, since = (d - n) * T, until = T - since
  const fast = Math.min(1, T / (TAKES + SETS)), after = since / fast, before = until / fast, comes = n < N && now + until * 1000 <= a.until + 500, placed = n > 0 && after < SETS
  // When a stick lies there, he makes one step to the side, while his paws are free.
  const next = clamp(n - 1 + (n ? soft(after, 5.4, SETS) : 1), 0, N - 1)
  return { N, n, T, since, fast, after, before, comes, placed, u: -1 + (next * 2) / (N - 1) }
}
const BACK = -1.14 // so far behind the middle of the frame he stands
function frame(s: State, b: Built, now: number, me: Spot): Doing | null {
  const a = s.activity
  if (a.kind !== 'work') return null
  const { n, T, since, fast, after, before, comes, placed } = stick(b, a, now), stands = n > 0
  const { x, z } = me, o = places(s.built, x, z, b.turn), up = ground(b.x, b.z) - standing(s.built, x, z)
  const back = o.low(-HERE, 1.14 + FRAME.low), foot: V3 = [-HERE, back - 0.03, 1.14 + FRAME.low], tip: V3 = [-HERE, up + FRAME.top, 1.14 + FRAME.front], D = long([0, tip[1] - foot[1], tip[2] - foot[2]]), rise = clamp(-back, 0, 0.25) / D[1], on = (g0: number) => { const g = g0 + rise, p = along(foot, D, g); return { x: p[0], y: p[1], z: p[2], dx: D[0], dy: D[1], dz: D[2], g } }
  const SET = { ...HOLDS, turn: -0.12, yaw: -0.65, lean: 1.12, crouch: 0.1, look: -0.6, ...on(0.42) }, OVER = { ...SET, yaw: -0.65, lean: 0.55, crouch: 0.03, look: -0.4, ...on(0.62), y: 0.6 + Math.max(back, 0), z: foot[2] + 0.36, dy: 1, dz: 0.45 }
  const LOOKS = { ...SET, L: 0, R: 0, lean: 0, crouch: 0, look: -0.35 }
  let p: typeof STANDS, held = false
  if (comes && before < TAKES) {
    const t = TAKES - before
    p = between(AT_PILE_FROM, [[2.6, AT_PILE], [3.4, HOLDS], [5.4, LIFTS], [6.6, SWINGS], [8, UPRIGHT], [9.4, UPRIGHT], [11.4, OVER], [13.6, SET], [15, SET]], t); held = t > 3
  } else if (placed) p = between(SET, [[1.2, { lean: 1.2, crouch: 0.13 }], [2, { lean: 1.12, crouch: 0.1 }], [2.8, { lean: 1.2, crouch: 0.13 }], [4, { lean: 1.12, crouch: 0.1 }], [5.4, LOOKS], [SETS, LOOKS]], after)
  else { // until then he presses what stands there already, and looks along it
    // whole rounds, so that a round is over when he turns to the pile
    const begun = stands ? SETS : 0, free = T / fast - (comes ? TAKES : 0) - begun, one = free / Math.max(1, Math.round(free / 12)) || 12, t = (((after - begun) % one) / one) * 12
    p = stands ? between(LOOKS, [[1.6, { ...SET, ...on(0.46), x: -HERE - 0.154, turn: -0.5, yaw: -0.45 }], [2.6, { lean: 1.2 }], [3.4, { lean: 1.12 }], [4.4, { lean: 1.2 }], [5.2, { lean: 1.12 }], [6.2, { ...SET, x: -HERE - 0.154, turn: -0.5, yaw: -0.45 }], [8, LOOKS], [12, LOOKS]], t) : between(AT_PILE_FROM, [[2, AT_PILE], [2.8, HOLDS], [5, LIFTS], [7, LIFTS], [9, HOLDS], [9.8, AT_PILE], [12, AT_PILE_FROM]], t)
    held = !stands && t > 2.6 && t < 9.2
  }
  const d = long([p.dx, p.dy, p.dz]), g: V3 = [p.x, p.y, p.z], thick = b.mix.lean?.of === 'pole' ? 0.045 : 0.026, from = along(g, d, -p.g), left = b.mix.lean!.n - n - (held ? 1 : 0)
  const grip = (k: number, j: number): Grip => ({ at: o.to(along(g, d, j)), k, close: 0.8, elbow: [0.9, -0.5, -0.3], palm: [-0.8, -0.3, 0.3] })
  return {
    kind: 'build', x, z, heading: b.turn + p.turn, lean: p.lean, yaw: p.yaw, crouch: p.crouch, look: p.look, L: grip(p.L, -0.09), R: grip(p.R, 0.1),
    // The frame is drawn again a quarter of a second later: until then the new stick is still the one he holds.
    holds: { ...((held || (placed && since < 0.4)) && { long: { of: b.mix.lean!.of, from: o.to(from), to: o.to(along(g, d, STICK - p.g)), thick } }), ...(left > 0 && { pile: { of: b.mix.lean!.of, n: Math.min(6, left), at: o.to([0.55, o.low(0.55, 0.2) + 0.02, 0.22]), way: o.way([0, 0, 1]), long: STICK, thick } }) },
  }
}
const AT_PILE_FROM = { ...STANDS, turn: -0.12, lean: 0, look: -0.35 }

// ---- a rope round a leg of what he makes

function tie(s: State, { x, z, turn, d = 0.34 }: Spot, t: number, high: number, straight = false): Doing { // straight: a wall is before him, so he bends his knees and not his back
  const o = places(s.built, x, z, turn), knot: V3 = [0, high, d]
  // Round the leg two times, then he pulls both ends, and then he looks at it.
  const q = t % 9, round = clamp(q / 5, 0, 1) * 2, a = round * 2 * Math.PI, pull = soft(q, 5, 5.8) * (1 - soft(q, 7, 7.6)), rest = soft(q, 7.4, 8) * (1 - soft(q, 8.5, 9)), deep = 1 - soft(high, 0.15, 0.45)
  const R: V3 = [mix(-0.13 * Math.cos(a) - 0.02, -0.27, pull), high + mix(0.03 * Math.sin(a * 2), 0.03, pull), knot[2] + mix(-0.1 - 0.05 * Math.sin(a), -0.13, pull)], L: V3 = [mix(0.07, 0.27, pull), high + mix(-0.05, 0.02, pull), knot[2] - mix(0.07, 0.13, pull)]
  return {
    kind: 'tie', x, z, heading: turn, lean: straight ? 0.26 - 0.1 * pull : 0.62 + 0.45 * deep - 0.22 * pull, yaw: 0.1 * Math.sin(a) * (1 - pull), crouch: straight ? 0.16 : 0.12 + 0.05 * deep, look: -0.12 - 0.1 * rest,
    L: { at: o.to(L), k: 1, close: 0.9, elbow: [1, -0.3, -0.3], palm: [-0.7, -0.5, 0.3] }, R: { at: o.to(R), k: 1, close: 0.9, elbow: [1, -0.3, -0.3], palm: [-0.7, -0.5, 0.3] },
    holds: { rope: { knot: o.to(knot), thick: 0.036, turns: 1 + round, pull } },
  }
}

// ---- weaving, with the work in his lap

function weave(s: State, t: number, far: number, of: string): Doing {
  const o = places(s.built, s.x, s.z, s.heading), q = (t % 5) / 5, reed = soft(q, 0.12, 0.62), press = soft(q, 0.66, 0.74) * (1 - soft(q, 0.84, 0.92)), take = soft(q, 0.92, 1) + 1 - soft(q, 0, 0.12), lap: V3 = [0, 0.33, 0.37], edge = -0.03 + 0.07 * far // it lies a little to the front and slopes down there, so that who stands before him sees it
  const paw = reed * (1 - soft(q, 0.76, 0.98)), R: V3 = [mix(mix(-0.2, 0.07, paw), -0.13, press) - 0.06 * take, 0.37 - 0.2 * edge + 0.03 * Math.sin(paw * 4 * Math.PI) + 0.02 * take, lap[2] + edge], L: V3 = [mix(0.17, 0.12, press), 0.36, lap[2] + edge * mix(0.2, 1, press)]
  return {
    kind: 'weave', x: s.x, z: s.z, heading: s.heading, lean: 0.17, yaw: 0.06 * (reed - 0.5), crouch: 0, look: 0.12, sit: true,
    L: { at: o.to(L), k: 1, close: 0.6, elbow: [1, -0.3, -0.4], palm: [-0.4, -0.9, 0] }, R: { at: o.to(R), k: 1, close: 0.8, elbow: [1, -0.3, -0.4], palm: [-0.5, -0.8, 0] },
    holds: { lap: { of, at: o.to(lap), turn: s.heading, far, reed: press > 0 || q > 0.62 ? 1 : reed, more: o.to([-0.55, o.low(-0.55, 0.25) + 0.01, 0.25]) } },
  }
}

// ---- hitting and cutting

function hit(s: State, b: Built, { x, z, d = 0.3, turn }: Spot, t: number, tool: 'stone axe' | 'stone'): Doing {
  const D = design(b.what), far = tool === 'stone' ? 0 : 0.38, o = places(s.built, x, z, turn), top = (D.surface ?? D.seat ?? 0.45) + 0.02, tall = 0.1, bent = 1 - soft(top, 0.28, 0.6)
  const at: V3 = [-0.06, top + tall, tool === 'stone' ? 0.27 + Math.min(d, 0.15) : 0.3 + Math.min(d, 0.36)], q = t % 6.4, blow = q < 4.8 ? (q % 1.2) / 1.2 : 0, up = q < 4.8 ? soft(blow, 0.05, 0.6) * (1 - soft(blow, 0.66, 0.78)) : 0, look = q > 4.8 ? soft(q, 4.8, 5.2) * (1 - soft(q, 6, 6.4)) : 0
  const way = long([mix(0.12, -0.5, up), mix(-0.12, 1, up), mix(1, -0.12, up)]), down = along([at[0], at[1] + 0.05, at[2]], long([0.12, -0.12, 1]), -far), R: V3 = [mix(down[0], -0.31, up), mix(down[1], 0.92, up), mix(down[2], 0.22, up)]
  return {
    kind: 'hit', x, z, heading: turn, lean: mix(0.34 + 0.6 * bent, 0.1 + 0.3 * bent, up), yaw: mix(0.05, -0.3, up), crouch: 0.03 + 0.1 * bent, look: -0.1 - 0.15 * look,
    L: { at: o.to([0.13, top + 0.04, at[2] - 0.2]), k: 1, close: 0.3, elbow: [1, 0, -0.4], palm: [-0.2, -1, 0.1] }, R: { at: o.to(R), k: 1, close: 1, elbow: [0.9, -0.4, -0.4], palm: [-1, -0.1, 0] },
    holds: { tool: { what: tool, at: o.to(along(R, way, tool === 'stone' ? 0.03 : -0.14)), way: o.way(way) }, peg: { at: o.to([at[0], top, at[2]]), tall: tall * (1 - 0.5 * clamp(q / 4.8, 0, 1)) } },
  }
}

/** At the foot of a tree: he swings the axe from the side, low into the trunk, and after some blows he looks up along it. */
function chop(s: State, { x, z, turn }: Spot, t: number, what: 'stone axe' | 'stone' = 'stone axe'): Doing {
  const o = places(s.built, x, z, turn), q = t % 7.8, blow = q < 5.6 ? (q % 1.4) / 1.4 : 0, up = q < 5.6 ? soft(blow, 0.06, 0.62) * (1 - soft(blow, 0.68, 0.79)) : 0, look = q > 5.6 ? soft(q, 5.6, 6.2) * (1 - soft(q, 7.2, 7.8)) : 0
  const R: V3 = [mix(-0.16, -0.36, up), mix(0.47, 0.8, up), mix(0.36, 0.12, up)], way = long([mix(0.42, -0.62, up), mix(-0.12, 0.75, up), mix(0.9, -0.05, up)]), L = along(R, way, -0.17)
  const grip = (p: V3): Grip => ({ at: o.to(p), k: 1, close: 1, elbow: [0.9, -0.4, -0.3], palm: [-1, -0.1, 0] })
  return { kind: 'hit', x, z, heading: turn, lean: mix(0.34, 0.08, up) - 0.1 * look, yaw: mix(0.24, -0.5, up), crouch: 0.05 * (1 - up), look: -0.1 + 0.6 * look, L: grip(L), R: grip(R), holds: { tool: { what, at: o.to(along(R, way, what === 'stone axe' ? -0.2 : 0.06)), way: o.way(way) } } }
}

// ---- digging

const SPEAR = 1.26 // so long is it. Its point goes down into the water
function dig(s: State, { x, z, turn }: Spot, t: number, tool: 'digging stick' | 'spear' = 'digging stick', soil = 0): Doing { // soil: how high the loose earth lies there
  const o = places(s.built, x, z, turn), q = t % 4.2, up = soft(q, 0, 0.9) * (1 - soft(q, 0.95, 1.3)), push = soft(q, 1.1, 1.5) * (1 - soft(q, 2.5, 3.1)), lift = soft(q, 1.7, 2.5) * (1 - soft(q, 3.2, 4.2)), fish = tool === 'spear', low = fish ? clamp(WATER - standing(s.built, x, z) - 0.06, -0.6, 0.1) : clamp(o.low(0, 0.5), -0.3, 0.3)
  const tip: V3 = [-0.05, low + 0.1 * up - 0.1 * push * (1 - lift) + 0.03 * lift, 0.55], to: V3 = [-0.25, 0.66 + 0.1 * up - 0.06 * push, mix(0.44, 0.38, lift)], way = fish ? long([to[0] - tip[0], to[1] - tip[1], to[2] - tip[2]]) : long([-0.3, 1, mix(-0.14, -0.24, lift)]), far = fish ? Math.hypot(to[0] - tip[0], to[1] - tip[1], to[2] - tip[2]) : 0.7 - Math.max(low, 0), R = along(tip, way, far), L = along(tip, way, far - 0.2), grip = (p: V3): Grip => ({ at: o.to(p), k: 1, close: 1, elbow: [1, -0.2, -0.3], palm: [-1, -0.1, 0] })
  return { kind: 'dig', x, z, heading: turn, lean: 0.62 - 0.32 * up - 0.3 * lift, yaw: -0.8, crouch: 0.05 + 0.05 * push * (1 - lift), look: 0, L: grip(L), R: grip(R), holds: { tool: fish ? { what: tool, at: o.to(along(tip, way, SPEAR)), way: o.way(along([0, 0, 0], way, -1)) } : { what: tool, at: o.to(tip), way: o.way(way) }, ...(fish ? { earth: { at: o.to([0, low + 0.06, 0.55]), t: q - 1.3, side: o.way([0.3, 0, 0.2]), water: true as const } } : { earth: { at: o.to([0, low + soil, 0.56]), t: q - 1.9, side: o.way([0.5, 0, 0.35]) } }) } }
}
/** Without a tool: one paw after the other goes into the earth and pulls it to him. */
function scratch(s: State, { x, z, turn }: Spot, t: number, wet = false): Doing {
  const o = places(s.built, x, z, turn), q = t % 7.2, rest = soft(q, 4.9, 5.7) * (1 - soft(q, 6.3, 7.2)), low = wet ? clamp(WATER - standing(s.built, x, z) - 0.04, -0.27, 0.1) : clamp(Math.min(o.low(0, 0.36), o.low(0, 0.46)), -0.1, 0.2), turnOf = (k: number) => (((q + k * 0.6) % 1.2) / 1.2)
  const paw = (k: 0 | 1): V3 => { const p = turnOf(k), up = Math.sin(clamp((p - 0.5) / 0.5, 0, 1) * Math.PI), pull = p < 0.5 ? soft(p, 0.05, 0.5) : 1 - soft(p, 0.5, 0.95), u = k ? -0.1 : 0.1, v = 0.49 - 0.1 * pull; return [u, low + mix(0.05 + 0.1 * up, 0.2, rest), v] }
  const grip = (p: V3): Grip => ({ at: o.to(p), k: 1, close: 0.55, elbow: [1, -0.2, -0.3], palm: [-0.4, -0.9, 0.1] })
  const deep = wet ? soft(-low, 0, 0.2) * (1 - rest) : 0
  return { kind: 'dig', x, z, heading: turn, lean: 1.15 - 0.15 * rest + 0.25 * deep, yaw: 0.08 * Math.sin((q / 1.2) * 2 * Math.PI) * (1 - rest), crouch: 0.2 + 0.14 * deep, look: -0.3, L: grip(paw(0)), R: grip(paw(1)), holds: rest > 0.5 ? {} : { earth: { at: o.to([0, wet ? low + 0.05 : clamp(o.low(0, 0.4), -0.25, 0.2), 0.4]), t: (q % 0.6) + 0.1, side: o.way([0.25, 0, -0.1]), ...(wet && { water: true as const }) } } }
}

// ---- one piece after the other: from the ground beside him to its place, and pressed there

type Aim = { at: V3; along?: V3; up?: V3; lean: number; crouch?: number; end?: true; side?: number } // along: the direction of a long piece. up: to where its upper side looks. end: he has it at its near end. side: how far he turns away from a wall while he puts it there
const HALF: Record<string, number> = { log: 0.095, pole: 0.045, stick: 0.02, stone: 0.055, clay: 0.045, 'soft clay': 0.045, 'flat stone': 0.03 }
const isLong = (of: string) => (stuff(of)?.long ?? 0) >= 0.6 || of === 'board' || of === 'reed'
const mixed = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
const PICK: V3 = [-0.46, 0.03, 0.12], ASIDE = -1.25 // what waits lies at his right, and he turns so far to it, so that his head does not go into a wall
/** Where a paw is that does nothing: in front of him, and over his knee when he bends down. */
const idle = (k: number, down: number, turn: number): V3 => { const x = k * mix(0.17, 0.3, down), z = mix(0.32, 0.44, down), c = Math.cos(turn), q = Math.sin(turn); return [x * c + z * q, mix(0.5, 0.27, down), z * c - x * q] }
/** back: he takes it off, and lays it on the ground. n: how many wait beside him. */
function lay(s: State, { x, z, turn }: Spot, t: number, of: string, n: number, aim: Aim, back = false): Doing {
  const E = 8.4, q = back ? E - (t % E) : t % E, o = places(s.built, x, z, turn), half = HALF[of] ?? 0.03, wide = isLong(of)
  const aside = ASIDE * soft(q, 0, 0.9) * (1 - soft(q, 2.6, 3.6)), down = soft(q, 0.5, 1.6) * (1 - soft(q, 2, 3.2)), there = soft(q, 3.3, 4.7) * (1 - soft(q, 7.1, 8.3)), press = 0.02 * (soft(q, 4.9, 5.2) * (1 - soft(q, 5.4, 5.8)) + soft(q, 5.9, 6.2) * (1 - soft(q, 6.4, 6.8))), has = q > 1.7 && q < 7, both = soft(q, 2.5, 3.4), off = soft(q, 6.9, 7.4)
  const ground_: V3 = [PICK[0], clamp(o.low(PICK[0], PICK[2]), -0.15, 0.1) + PICK[1] + half, PICK[2]], front: V3 = [-0.03, 0.62, 0.36], A = long(aim.along ?? [1, 0, 0]), U = long(aim.up ?? [0, 1, 0]), end = aim.end ? 0.4 : 0
  const go = mixed(front, aim.at, there), grips = mixed(ground_, go, soft(q, 1.9, 3)), axis = long(mixed([1, 0, 0], A, soft(q, 2.4, 4))), up = long(mixed([0, 1, 0], U, soft(q, 2.4, 4))), push = along(grips, up, -press)
  // Between two pieces both paws go away from it a little, along its upper side.
  const free = along(mixed(front, aim.at, there), up, 0.07 * off), g = q > 6.9 ? mixed(push, free, off) : push, w = both * (wide ? 0.13 : 0.1), side: V3 = [w * Math.max(0.55, Math.abs(axis[0])), 0, 0] // one paw on each side of the middle
  const on: V3 = along([0, 0, 0], up, wide ? half * 0.6 : 0.01), R0 = along(along(g, side, -1), on, 1), L0 = along(along(g, side, 1), on, 1), ends = 1 - soft(q, 7.2, 8.3)
  const L = mixed(idle(1, down, aside), L0, both * ends), R = mixed(idle(-1, 0, aside), R0, soft(q, 0.6, 1.65) * ends), bends = aim.lean, close = 0.35 + 0.4 * soft(q, 1.5, 1.8) * (1 - off)
  const c = along(push, axis, end), piece: Piece = { of, at: o.to(along(q > 6.9 ? along(aim.at, A, end) : c, up, -half)), turn, along: o.way(axis), up: o.way(up) }
  return {
    kind: 'lay', x, z, heading: turn + aside + (aim.side ?? 0) * there, lean: mix(mix(0.1, bends, there), 1.08, down), yaw: 0.15 * down, crouch: mix((aim.crouch ?? 0) * there, 0.19, down), look: -0.12 - 0.2 * down,
    L: { at: o.to(L), k: 1, close: 0.45, elbow: [1, -0.3, -0.4], palm: [-0.5, -0.6, 0.5] }, R: { at: o.to(R), k: 1, close, elbow: [1, -0.3, -0.4], palm: mixed([-0.5, -0.6, 0.5], [-0.3, -0.9, 0.1], down) },
    holds: { ...((has || q >= 7) && { lies: [piece] }), ...(n > 0 && { heap: { of, n, at: o.to([-0.62, clamp(o.low(-0.62, 0.06), -0.2, 0.2), 0.06]), turn } }) },
  }
}

// ---- up on the beams and the roof

/** A long piece stands on the ground, and he pushes it up with both paws until its upper end lies on the wood. */
function push(s: State, { x, z, turn }: Spot, t: number, of: string, tall: number): Doing {
  const o = places(s.built, x, z, turn), q = t % 7.5, up = soft(q, 0.6, 2.4) * (1 - soft(q, 5.2, 6.8)), shake = up > 0.98 ? 0.015 * Math.sin((q - 2.4) * 5) : 0, thick = of === 'log' ? 0.075 : of === 'pole' ? 0.045 : 0.026, foot: V3 = [-0.02, 0.03 + 0.26 * up + shake, 0.31], way = long([0, 1, 0.17]), at = (h: number) => along(foot, way, h)
  const grip = (p: V3): Grip => ({ at: o.to([p[0], p[1], p[2] - thick * 0.7]), k: 1, close: 0.75, elbow: [1, -0.5, -0.2], palm: [-0.75, 0.1, 0.5] })
  return { kind: 'raise', x, z, heading: turn, lean: 0.08, yaw: 0, crouch: 0.07 * (1 - up), look: 0.3 + 0.25 * up, L: grip(at(0.72)), R: grip(at(0.58)), holds: { long: { of, from: o.to(foot), to: o.to(at(tall)), thick } } }
}
/** A short piece: from the ground up over his head to the edge of the roof. */
function raise(s: State, { x, z, turn }: Spot, t: number, of: string, n: number, back = false): Doing {
  const E = 9, q = back ? E - (t % E) : t % E, o = places(s.built, x, z, turn), half = HALF[of] ?? 0.03, aside = ASIDE * soft(q, 0, 0.9) * (1 - soft(q, 2.6, 3.6)), down = soft(q, 0.5, 1.6) * (1 - soft(q, 2, 3.2)), high = soft(q, 3.6, 5.2) * (1 - soft(q, 7.2, 8.8)), has = q > 1.7 && q < 7.1, both = soft(q, 2.5, 3.4)
  const from: V3 = [PICK[0], clamp(o.low(PICK[0], PICK[2]), -0.15, 0.1) + PICK[1] + half, PICK[2]], front: V3 = [-0.02, 0.62, 0.36], top: V3 = [-0.01, 1.03 + 0.03 * Math.sin(clamp(q - 5.2, 0, 1.6) * 6), 0.29], go = mixed(front, top, high), g = mixed(from, go, soft(q, 1.9, 3)), axis = long(mixed([1, 0, 0], [0, 1, 0.35], soft(q, 2.4, 4.6))), reach = isLong(of) ? 0.3 * soft(q, 2.4, 4.6) : 0
  const ends = 1 - soft(q, 7.1, 8.3), paw = (k: number) => along(g, [0.075 * k * both, 0, 0], 1)
  return {
    kind: 'raise', x, z, heading: turn + aside, lean: mix(0.08, 1.08, down), yaw: 0.15 * down, crouch: 0.19 * down, look: -0.3 * down + 0.45 * high,
    L: { at: o.to(mixed(idle(1, down, aside), paw(1), both * ends)), k: 1, close: 0.5, elbow: [1, -0.4, -0.2], palm: [-0.7, 0.1, 0.5] }, R: { at: o.to(mixed(idle(-1, 0, aside), paw(-1), soft(q, 0.6, 1.65) * ends)), k: 1, close: 0.6, elbow: [1, -0.3, -0.4], palm: mixed(mixed([-0.5, -0.6, 0.5], [-0.7, 0.1, 0.5], high), [-0.3, -0.9, 0.1], down) },
    holds: { ...(has && { lies: [{ of, at: o.to(along(g, axis, reach)), turn, along: o.way(axis), up: o.way([0, mix(1, 0.3, soft(q, 2.4, 4.6)), mix(0, -1, soft(q, 2.4, 4.6))]) }] }), ...(n > 0 && { heap: { of, n, at: o.to([-0.62, clamp(o.low(-0.62, 0.06), -0.2, 0.2), 0.06]), turn } }) },
  }
}

/** He holds a post that stands in its hole, pushes it, and looks if it stands straight. */
function brace(s: State, { x, z, turn, d = 0.095 }: Spot, t: number): Doing {
  const o = places(s.built, x, z, turn), q = t % 8, push = soft(q, 0.5, 1.2) * (1 - soft(q, 1.6, 2.4)) + soft(q, 2.8, 3.5) * (1 - soft(q, 3.9, 4.7)), look = soft(q, 5, 5.8) * (1 - soft(q, 7, 7.8)), at = 0.57
  const grip = (k: number, h: number): Grip => ({ at: o.to([k * (d + 0.015), h, at - 0.035]), k: 1, close: 0.35, elbow: [1, -0.2, -0.3], palm: [-1, 0, 0.1] })
  return { kind: 'brace', x, z, heading: turn, lean: 0.16 + 0.07 * push, yaw: 0, crouch: 0.03 * push, look: 0.45 * look, L: grip(1, 0.82), R: grip(-1, 0.68), holds: {} }
}

// ---- small work in his lap

type Craft = 'hit' | 'cut' | 'rub' | 'press' | 'tie'
function craft(s: State, t: number, how: Craft, of: string, tool: 'stone' | 'stone axe', mine = false): Doing { // mine: it is the thing itself that he carries
  const o = places(s.built, s.x, s.z, s.heading), half = mine ? 0.085 : HALF[of] ?? 0.03, y = 0.3, lap: V3 = [0, y, 0.36], top = y + 2 * half, base = { x: s.x, z: s.z, heading: s.heading, crouch: 0, sit: true as const }, piece: Piece = { of, at: o.to(lap), turn: s.heading, along: o.way([1, 0, 0.12]) }
  const grip = (p: V3, close = 0.7): Grip => ({ at: o.to(p), k: 1, close, elbow: [1, -0.3, -0.4], palm: [-0.4, -0.9, 0] })
  if (how === 'tie') { // a bundle, and a rope round its middle
    const q = t % 8, round = clamp(q / 4.6, 0, 1) * 2, a = round * 2 * Math.PI, pull = soft(q, 4.6, 5.4) * (1 - soft(q, 6.8, 7.6))
    return { ...base, kind: 'craft', lean: 0.1, yaw: 0, look: 0.05, L: grip([mix(0.15, 0.22, pull), top + 0.02, 0.35], 0.8), R: grip([mix(-0.1, -0.24, pull), top + 0.035 + 0.035 * Math.sin(a) * (1 - pull), 0.34 + 0.06 * Math.cos(a) * (1 - pull)], 0.9), holds: { ...(mine ? { mine: piece } : { lies: [piece] }), rope: { knot: o.to([0, y + half, 0.36]), thick: Math.max(0.03, half), turns: 1 + round, pull, way: o.way([1, 0, 0.12]) } } }
  }
  if (how === 'press') { // both paws, one after the other
    const k = Math.sin(t * 3.4)
    return { ...base, kind: 'craft', lean: 0.12 + 0.03 * Math.abs(k), yaw: 0.05 * k, look: 0.05, L: grip([0.07, top + 0.015 + 0.02 * k, 0.35], 0.3), R: grip([-0.07, top + 0.015 - 0.02 * k, 0.35], 0.3), holds: { lies: [piece] } }
  }
  const hold = grip([0.15, top + 0.01, 0.35])
  if (how === 'hit') { // three blows, and he looks at it
    const q = t % 5.2, blow = q < 3.6 ? (q % 1.2) / 1.2 : 0, up = q < 3.6 ? soft(blow, 0.05, 0.6) * (1 - soft(blow, 0.68, 0.8)) : 0, look = q > 3.6 ? soft(q, 3.6, 4) * (1 - soft(q, 4.8, 5.2)) : 0, r: V3 = [mix(-0.05, -0.14, up), top + 0.075 + 0.2 * up + 0.05 * look, 0.35 - 0.03 * up]
    return { ...base, kind: 'craft', lean: 0.1, yaw: -0.08 * up, look: 0.05 - 0.05 * look, L: hold, R: { at: o.to(r), k: 1, close: 0.95, elbow: [1, -0.2, -0.3], palm: [-0.6, -0.8, 0] }, holds: { lies: [piece], tool: { what: 'stone', at: o.to([r[0] + 0.01, r[1] - 0.05, r[2] + 0.005]), way: o.way([0, 1, 0]) } } }
  }
  // An edge goes along it, or one stick on the other.
  const go = how === 'rub' ? Math.sin(t * 9) : -Math.cos((clamp((t % 1.6) / 1.6, 0, 1)) * 2 * Math.PI), r: V3 = [-0.12 + 0.07 * go, top + (how === 'rub' ? 0.045 : 0.035), 0.35]
  return { ...base, kind: 'craft', lean: 0.12, yaw: 0.04 * go, look: 0.05, L: hold, R: grip(r, 0.9), holds: { lies: [piece, how === 'rub' ? { of: stuff(of)?.stiff ? 'stick' : of, at: o.to([r[0], r[1] - 0.03, r[2] + 0.02]), turn: s.heading, along: o.way([0.35, 0.25, 1]) } : { of: 'sharp stone', at: o.to([r[0], r[1] - 0.05, r[2]]), turn: s.heading, along: o.way([1, 0, 0]), up: o.way([0, 0, 1]) }] } }
}

// ---- water for his plants, out of a piece of bark

function pour(s: State, { x, z, turn }: Spot, t: number): Doing {
  const o = places(s.built, x, z, turn), q = t % 5, tip = soft(q, 0.8, 1.8) * (1 - soft(q, 3.8, 4.8)), side = 0.12 * Math.sin((t / 5) * 1.7), c: V3 = [side, 0.5 - 0.04 * tip, 0.42], way: V3 = long([0, -0.75 * tip, 1])
  const grip = (k: number): Grip => ({ at: o.to([c[0] + k * 0.12, c[1] - 0.01, c[2]]), k: 1, close: 0.6, elbow: [1, -0.4, -0.3], palm: [-0.6, 0.7, 0.2] })
  return { kind: 'pour', x, z, heading: turn, lean: 0.32 + 0.12 * tip, yaw: 0.3 * side, crouch: 0.03, look: -0.1, L: grip(1), R: grip(-1), holds: { lies: [{ of: 'bark', at: o.to(c), turn, along: o.way(way), up: o.way([0, way[2], -way[1]]) }], ...(tip > 0.5 && { earth: { at: o.to([c[0], 0.3, 0.66]), t: 0.1 + (q % 0.45), side: [0, 0, 0] as V3, water: true as const } }) } }
}

// ---- gathering from the ground into an arm

const SPOTS: Pt[] = [[-0.16, 0.42], [-0.34, 0.34], [0.02, 0.46], [-0.26, 0.46]]
function gather(s: State, t: number, far: number, of: string, many: number): Doing {
  const o = places(s.built, s.x, s.z, s.heading), E = 5.2, i = Math.floor(t / E), q = t % E, down = soft(q, 0.2, 1.4) * (1 - soft(q, 2, 3.2)), has = q > 1.6 && q < 3.9, big = (stuff(of)?.long ?? 0) > 0.5
  const spot = (j: number): V3 => { const [u, v] = SPOTS[((j % 4) + 4) % 4]!; return [u, o.low(u, v) + 0.04, v] }, S = spot(i), arm: V3 = [mix(0.12, 0.31, down), mix(0.62, 0.31, down), mix(0.27, 0.42, down)], put = soft(q, 2.9, 3.7) * (1 - soft(q, 4.1, 4.8)), out: V3 = [-0.22, 0.6, 0.31]
  const free: V3 = [mix(out[0], arm[0] - 0.13, put), mix(out[1], arm[1] + 0.09, put), mix(out[2], arm[2] + 0.02, put)], R: V3 = [mix(free[0], S[0], down), mix(free[1], S[1], down), mix(free[2], S[2], down)]
  const n = Math.min(6, 1 + Math.floor(far * Math.min(6, many))), lies = [0, 1, 2, 3].filter(j => j !== i % 4 || !has && q < 1.7).map(j => ({ of, at: o.to(spot(j)), turn: s.heading + j * 0.7 + 0.2 }))
  if (has) lies.push({ of, at: o.to([R[0], R[1] - 0.02, R[2]]), turn: s.heading + 0.15 * (1 - put) })
  return {
    kind: 'gather', x: s.x, z: s.z, heading: s.heading, lean: mix(0.08, 1.05, down), yaw: mix(0, 0.25, down) + 0.15 * put, crouch: 0.19 * down, look: mix(-0.05, -0.3, down) + 0.15 * put,
    L: { at: o.to([arm[0] + (big ? 0 : 0.02), arm[1] - 0.05, arm[2] + 0.02]), k: 1, close: 0.5, elbow: [0.7, -0.7, -0.5], palm: [-0.35, 1, 0] }, R: { at: o.to(R), k: 1, close: 0.35 + 0.55 * soft(q, 1.4, 1.8) * (1 - soft(q, 3.8, 4.3)), elbow: [1, -0.2, -0.3], palm: [-0.4, -0.9, 0.1] },
    holds: { armful: { of, n, at: o.to(arm), turn: s.heading + 0.75 * down }, lies },
  }
}

// ---- where he stands

const ONE_LEG = new Set<string>(['sign', 'fence'])
/** How far its legs stand from its edge. */
const legIn = (b: Built) => (b.what === 'shelf' ? 0.05 : b.what === 'chair' ? 0.06 : Math.min(0.1, design(b.what).d / 2))
/** The places from which he can work on a thing, in its own directions. Which one he takes depends on where he is. */
function round(s: State, a: Activity, b: Built, way: Way): Spot[] {
  const out: Spot[] = [], put = (u: number, v: number, turn: number, d?: number) => { const [x, z] = outOf(b, u, v); out.push({ x, z, turn: b.turn + turn, ...(d !== undefined && { d }) }) }
  const line = (u0: number, u1: number, v: number, inside = false) => { for (let u = u0; u <= u1 + 1e-6; u += 0.3) put(u, v, (v > 0) !== inside ? Math.PI : 0) }, rows = (u: number, v0: number, v1: number, inside = false) => { for (let v = v0; v <= v1 + 1e-6; v += 0.3) put(u, v, (u > 0) !== inside ? -Math.PI / 2 : Math.PI / 2) }
  const g = 0.6 // from his middle to the middle of a wall
  switch (b.what) {
    case 'post': { const [u, v] = cornerOf(b.side), far = 0.57; for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI, x = u - Math.sin(a) * far, y = v - Math.cos(a) * far; if (Math.abs(x) > HU - 0.01 && Math.abs(y) > HV - 0.01) put(x, y, a) } break }
    case 'wall': for (const inside of [false, true]) { const k = inside ? -g : g; if (b.side === 'back') line(-1.4, 1.4, -HV - k, inside); else if (b.side === 'front') { line(-1.35, -1.3, HV + k, inside); line(0.4, 1.45, HV + k, inside) } else rows((b.side === 'left' ? -1 : 1) * (HU + k), -1.3, 1.3, inside) } break
    case 'beams': line(-1.2, 1.3, -HV - 0.62); rows(-HU - 0.62, -1.1, 1.2); rows(HU + 0.62, -1.1, 1.2); break
    case 'roof': rows((b.side === 'left' ? -1 : 1) * (HU + 0.62), -1.4, 1.4); break
    case 'floor': // when there are walls, he does it from the inside
      if (s.built.some(o => o.site === b.site && o.what === 'wall')) for (let u = -1.2; u < 1.3; u += 0.4) { put(u, 0.5, Math.PI); put(u, -0.5, 0) } else { line(-1.2, 1.3, HV + 0.42); line(-1.2, 1.3, -HV - 0.42) }
      break
    case 'door': put(-1.36, HV + 0.47, 2.37, 0.58); break // the door stands open, and he is beside it at the hinge
    case 'steps': put(-0.3, HV + 1.27, Math.PI); break
    case 'frame': case 'cover': line(-0.75, 0.75, -1.34); break
    case 'garden bed': { // the loose earth is there from the back to the front, and he digs where it is. To put seeds in, he goes to the end of the row
      const n = Math.ceil(done(b) * 34), far = design(b.what).d / 2 + 0.2, wide = design(b.what).w / 2 + 0.2, row = a.kind === 'try' ? [Number(a.then.key ?? 0) % 3] : [0, 1, 2]
      if (a.kind !== 'try') for (let u = -0.65; u < 0.7; u += 0.26) { if (n >= 18 || u < -0.65 + 0.28 * Math.min(5, n - 1) + 0.01) put(u, -far, 0); if (n >= 18) put(u, far, Math.PI) }
      if (a.kind === 'try' || n >= 18) for (const k of row) { put(-wide, (k - 1) * 0.38, Math.PI / 2); put(wide, (k - 1) * 0.38, -Math.PI / 2) }
      break
    }
    default: {
      const D = design(b.what), gap = way === 'tie' ? 0.34 - legIn(b) : way === 'hit' ? 0.27 : boxes(b).length ? 0.2 : 0.05, W = D.w / 2, V = D.d / 2
      for (const [end, way_] of [[false, 1], [false, -1], [true, 1], [true, -1]] as const) { const w = end ? V : W, d = end ? W : V, turn = (end ? (way_ * Math.PI) / 2 : way_ > 0 ? 0 : Math.PI) + Math.PI, at = way === 'tie' ? (ONE_LEG.has(b.what) ? [0] : [legIn(b) - w, w - legIn(b)]) : w > 0.3 ? [0.2 - w, 0, w - 0.2] : [0]; for (const u of at) if (end) put(way_ * (d + gap), u, turn, d); else put(u, way_ * (d + gap), turn, d) }
    }
  }
  return out
}
type Way = 'frame' | 'lay' | 'raise' | 'brace' | 'tie' | 'hit' | 'dig' | 'pour' | 'weave' | 'lap'
/** Which movement goes with this work. */
function wayOf(b: Built, act: Action | undefined, mend: boolean, far: number): Way { // far: how much of it was done when he began
  switch (b.what) {
    case 'frame': return mend || !b.mix.lean?.has ? 'lay' : 'frame'
    case 'post': return mend || far >= 0.5 ? 'brace' : 'dig'
    case 'beams': case 'roof': return 'raise'
    case 'door': return 'tie'
    case 'fish trap': return 'weave'
    case 'line': case 'swing': case 'bird house': case 'lantern': case 'wind chime': return 'lap'
    case 'cover': case 'floor': case 'steps': case 'wall': return 'lay'
  }
  if (!act || mend) return b.what === 'garden bed' || b.what === 'latrine' ? 'dig' : 'lay'
  if (b.what === 'own' || b.what === 'figure') return act === 'dig' ? 'dig' : 'lay' // nobody knows before how it stands
  return act === 'dig' ? 'dig' : act === 'hit' || act === 'cut' ? (b.what !== 'shelf' && far >= 0.4 ? 'hit' : 'tie') : // before its top is there he binds the legs
     act === 'tie' || act === 'hang' ? 'tie' : act === 'weave' && !design(b.what).fixed ? 'weave' : 'lay'
}
/** Where he works, and the way there from where he stood when he began. way: its last point is the place. row: he goes along a frame, but not further than this. */
export type Place = { way: Pt[]; turn: number; d?: number; row?: [from: number, to: number] }
type Activity = State['activity']
type Works = Extract<Activity, { kind: 'work' } | { kind: 'apart' } | { kind: 'try' }> | { kind: 'water'; start: number; until: number }
const PACE = 0.6, HOT = 0.95, APART = 12 // metres in a second. Metres from the middle of a fire. Fires that are further away are not in his way
const lengthOf = (way: Pt[]) => way.reduce((n, p, i) => n + (i ? Math.hypot(p[0] - way[i - 1]![0], p[1] - way[i - 1]![1]) : 0), 0)
const kept = new WeakMap<Activity, Place | null>()
/** Where he works, or null: then he stays where he stands. It is chosen one time and kept beside the activity, never in it, so it is not saved. The world chooses when he begins, and again after a restart, and tells it to the windows. For the past there is nobody to ask, so a window works it out. */
export function placeOf(s: State): Place | null {
  const a = s.activity
  if (a.kind !== 'work' && a.kind !== 'apart' && a.kind !== 'water' && a.kind !== 'try') return null
  if (s.afloat && !s.afloat.land) return null // on the water he goes nowhere for it
  let p = kept.get(a)
  if (p === undefined) kept.set(a, p = find(s, a as Works) ?? null)
  return p
}
/** The place that the world has chosen. */
export const keepPlace = (a: Activity, p: Place | null | undefined) => { if (p !== undefined) kept.set(a, p) }
/** The same work with other words in it: the place stays. */
export const samePlace = <A extends Activity>(was: Activity, a: A): A => { keepPlace(a, kept.get(was)); return a }
/** Does he reach into the water: for a fish, or because he thinks that there is one? */
const fishes = (a: Extract<Activity, { kind: 'try' }>) => a.then.skill === 'fishing' || (['hit', 'press', 'cut'].includes(a.act) && /^Tried to \w+( with)? the (spear|fish|water)\b/.test(a.then.event))
/** At the edge of the water, with the water before his paws. */
const LOW = 0.2 // so high over the water a bank is low
function shore(s: State): Spot[] {
  const out: Spot[] = [], wet = (x: number, z: number, turn: number, far: number, deep: number) => ground(x + Math.sin(turn) * far, z + Math.cos(turn) * far) < water(x + Math.sin(turn) * far, z + Math.cos(turn) * far) - deep
  for (let r = 0; r <= 5; r += 0.2) for (let i = 0; i < (r ? 20 : 1); i++) { // a few steps further only for a low bank
    const x = s.x + Math.sin(i * 0.314) * r, z = s.z + Math.cos(i * 0.314) * r
    let turn: number | undefined, less = Infinity
    if (ground(x, z) > water(x, z) - 0.08 && ground(x, z) < WATER + (r > 2.2 ? LOW : 0.6)) for (let k = 0; k < 24; k++) { const t = k * 0.2618, off = Math.abs(Math.atan2(Math.sin(t - s.heading), Math.cos(t - s.heading))); if (off < less && [-0.4, 0, 0.4].every(o => wet(x, z, t + o, 0.5, 0.03)) && wet(x, z, t, 0.36, 0) && wet(x, z, t, 0.6, 0.08)) { turn = t; less = off } }
    if (turn !== undefined) out.push({ x, z, turn })
  }
  return out
}
/** Round a piece of work in the ground. He looks to its middle. */
const rim = (d: { x: number; z: number; edge: number }): Spot[] => Array.from({ length: 40 }, (_, i) => { const a = (i % 20) * 0.314, r = d.edge + (i < 20 ? 0 : 0.45); return { x: d.x - Math.sin(a) * r, z: d.z - Math.cos(a) * r, turn: a } })
function find(s: State, a: Works): Place | undefined {
  const beds = s.built.filter(b => b.what === 'garden bed'), b = a.kind === 'work' || a.kind === 'apart' ? s.built.find(b => b.id === a.id) : a.kind === 'water' ? beds.filter(b => !b.held && b.left <= 0).sort((p, q) => distanceTo(p, s.x, s.z) - distanceTo(q, s.x, s.z))[0] : a.act === 'plant' && a.then.row !== undefined ? beds[Math.floor(Number(a.then.key ?? 0) / 3)] : undefined
  const fish = a.kind === 'try' && fishes(a)
  const tree = a.kind === 'try' ? a.then.tree ?? rockOf(a.then.key) : undefined, dug = tree ? { ...tree, how: 'dig' as const } : a.kind === 'try' ? a.then.earth : undefined
  if (!fish && !dug && (!b || b.held || b.what === 'mailbox')) return
  const way = a.kind === 'water' ? 'pour' : a.kind === 'try' ? (dug?.how === 'lay' ? 'lay' : 'dig') : wayOf(b!, a.kind === 'work' ? a.act : undefined, a.kind === 'apart' || !!a.mend, done(b!))
  if (way === 'weave' || way === 'lap') return // small work, or what hangs: he sits down where he is and has the pieces in his lap
  const mid = dug ?? (fish ? s : b!), others = s.built.filter(o => o !== b && !o.held && Math.hypot(o.x - mid.x, o.z - mid.z) < 7), grid = walkable(others), bare = land()
  // On free ground: no tree, no stone, no water, no other thing, and no fire that burns or that is hot still. The things that lie beside him now are beside him there too.
  const hot = s.fires.filter(f => f.until > a.start - HOUR && Math.hypot(f.x - mid.x, f.z - mid.z) < APART), cool = (x: number, z: number, far = HOT) => hot.every(f => Math.hypot(f.x - x, f.z - z) >= far)
  const beside = s.heaps.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < 3), free = (p: Pick<Spot, 'x' | 'z'>) => !bare.blocked(p.x, p.z) && !grid.blocked(p.x, p.z) && cool(p.x, p.z) && beside.every(h => Math.hypot(h.x - p.x, h.z - p.z) < 3)
  let spots = dug ? rim(dug) : fish ? shore(s) : round(s, a, b!, way), row: Place['row']
  if (way === 'frame' && a.kind === 'work') { // he goes along it, as far as each place on the way is free
    const { u } = stick(b!, a, a.start), rows: [number, number][] = [], on = (u: number) => { const [x, z] = outOf(b!, u + HERE, BACK); return { x, z } }
    let open = false
    for (let i = -20; i <= 20; i++) { const u = i / 20; if (!free(on(u))) open = false; else if (open) rows.at(-1)![1] = u; else { rows.push([u, u]); open = true } }
    const off = ([p, q]: [number, number]) => Math.max(p - u, u - q, 0)
    row = rows.sort((p, q) => off(p) - off(q) || q[1] - q[0] - p[1] + p[0])[0]
    spots = row ? [{ ...on(clamp(u, ...row)), turn: b!.turn }] : []
  }
  spots.sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))
  // Where he turns to his right and bends down is no wall and no fire. From a high bank his paws do not come to the water.
  const bends = (p: Spot) => (fish ? ground(p.x, p.z) < WATER + LOW : way !== 'lay' && way !== 'raise') || [0.4, 0.75].every(d => { const x = p.x + Math.sin(p.turn + ASIDE) * d, z = p.z + Math.cos(p.turn + ASIDE) * d; return !grid.blocked(x, z) && cool(x, z, 0.6) }), open = spots.filter(free), best = open.filter(bends)
  if (!open.length) return
  const all = walkable(s.built), paths = hot.length ? landWith((x, z) => all.blocked(x, z) || !cool(x, z), hot.map(f => ({ x: f.x, z: f.z, r: HOT + 0.3 })), all) : all, short = (n: number) => Math.round(n * 1000) / 1000
  // When he begins beside a fire, each step takes him away from it.
  const safe = (path: Pt[]) => hot.every(f => { let near = Math.min(HOT, Math.hypot(f.x - s.x, f.z - s.z)); return path.every(([x, z], i) => { const [px, pz] = path[Math.max(0, i - 1)]!, n = Math.ceil(Math.hypot(x - px, z - pz) / 0.05) || 1; for (let k = 1; k <= n; k++) { const d = Math.hypot(px + ((x - px) * k) / n - f.x, pz + ((z - pz) * k) / n - f.z); if (d < near - 0.02) return false; near = Math.max(near, Math.min(HOT, d)) } return true }) })
  for (const at of (best.length ? best : open).slice(0, 8)) {
    const goal: Pt = [short(at.x), short(at.z)], more = { turn: short(at.turn), ...(at.d !== undefined && { d: short(at.d) }), ...(row && { row }) }
    if (Math.hypot(at.x - s.x, at.z - s.z) < 0.03) return { way: [[s.x, s.z]], ...more }
    const path = findPath([s.x, s.z], goal, paths), end = path.at(-1)!
    if (Math.hypot(end[0] - at.x, end[1] - at.z) > 0.5) continue
    const way: Pt[] = [[s.x, s.z], ...path.slice(1).map(([x, z]): Pt => [short(x), short(z)]), goal]
    if (lengthOf(way) < 9 && safe(way)) return { way, ...more }
  }
}
/** Where he is while he works: first on the way to it, and then beside it. null: he stands where the state says. */
export function workPlace(s: State, now: number): { x: number; y: number; z: number; heading: number; walked: number; moving: boolean } | null {
  const a = s.activity, p = placeOf(s)
  if (!p || !('start' in a) || a.start === undefined) return null
  const gone = Math.max(0, ((now - a.start) / 1000) * PACE), all = lengthOf(p.way)
  let left = gone, [x, z] = p.way.at(-1)!, heading = p.turn, moving = false
  if (left < all) for (let i = 1; i < p.way.length; i++) {
    const [ax, az] = p.way[i - 1]!, [bx, bz] = p.way[i]!, d = Math.hypot(bx - ax, bz - az)
    if (left <= d && d > 1e-6) { const k = left / d; x = ax + (bx - ax) * k; z = az + (bz - az) * k; if (all - gone > 0.25) heading = Math.atan2(bx - ax, bz - az); moving = gone > 0; break }
    left -= d
  } else if (p.row && a.kind === 'work') { const b = s.built.find(b => b.id === a.id); if (b) [x, z] = outOf(b, clamp(stick(b, a, now).u, ...p.row) + HERE, BACK) }
  return { x, y: standing(s.built, x, z), z, heading, walked: Math.min(gone, all), moving }
}

// ---- what he does

/** What most of it is made of. far: how much of it is done, because the first stuff is under the last. */
function mainOf(b: Pick<Built, 'mix' | 'what'>, far: number): string {
  const m = b.mix, has = (k: string) => (m[k]?.has && m[k]!.of ? m[k]!.of : '')
  if (b.what === 'roof') return (far < 0.12 ? has('rafters') : '') || has('cover') || has('rafters') || 'stick'
  if (b.what === 'wall') return (far > 0.7 ? has('fill') : '') || has('body') || 'stick'
  return Object.entries(m).filter(([k, r]) => k !== 'lace' && r.of).sort((x, y) => y[1].n - x[1].n)[0]?.[1].of || 'stick'
}
const amount = (b: Pick<Built, 'mix'>, of: string) => Object.values(b.mix).reduce((n, m) => n + (m.of === of ? m.n : 0), 0)
/** Where a piece of this thing goes, seen from where he stands. */
function aimAt(s: State, b: Built, me: Spot, of: string, far: number, i: number): Aim {
  const y = standing(s.built, me.x, me.z), side = 0.09 * [0, 1, -1, 0.5][i % 4]!
  switch (b.what) {
    case 'wall': {
      const up = level(b) - y, flat = of === 'board' || of === 'bark'
      return flat ? { at: [side, clamp(up + 0.62, 0.55, 0.85), 0.47], along: [0, 1, 0], up: [0, 0, -1], lean: 0.2, side: 0.3 } : { at: [side, clamp(up + 0.12 + 1.5 * far, 0.46, 0.95), 0.465], along: [1, 0, 0], up: [0, 0, -1], lean: mix(0.36, 0.2, soft(far, 0.1, 0.5)), side: mix(0.55, 0.3, soft(far, 0.1, 0.5)), crouch: mix(0.15, 0.02, soft(far, 0.1, 0.5)) }
    }
    case 'cover': case 'frame': return { at: [side, 0.24 + (ground(b.x, b.z) - y) * 0.5 + 0.18 * far, 0.45], along: isLong(of) || of === 'fern' || of === 'bark' ? [0, 1.24, 1.38] : [1, 0, 0], up: [0, 1.38, -1.24], lean: 0.85, crouch: 0.08 }
    case 'floor': return { at: [side, clamp(level(b) - y + 0.03, 0.08, 0.5), 0.4], along: [0, 0, 1], end: true, lean: 1.1, crouch: 0.17 }
    case 'steps': return { at: [side, 0.1, 0.42], along: [1, 0, 0], lean: 1.05, crouch: 0.15 }
    default: { const D = design(b.what), high = clamp(((D.surface ?? D.seat ?? 0.26) + ground(b.x, b.z) - y) * (b.left > 0 ? 0.5 + 0.5 * far : 1) + 0.03, 0.06, 0.8), deep = clamp(0.24 + (me.d ?? 0.2) * 0.6, 0.34, 0.44); return b.what === 'bed of leaves' ? { at: [side * 0.6, 0.11, 0.42], lean: 1.1, crouch: 0.17 } : { at: [side, high, deep], along: [1, 0, 0], lean: mix(1.02, 0.3, soft(high, 0.1, 0.65)), crouch: mix(0.14, 0, soft(high, 0.1, 0.5)) } }
  }
}
const CARRIED = (s: State) => Object.entries(s.carry).find(([k, g]) => g.n > 0 && !stuff(k)?.tool && k !== 'basket')?.[0]
const USUAL: Partial<Record<Action, string>> = { tie: 'stick', weave: 'reed', press: 'clay', spread: 'leaves', stack: 'stone', lean: 'stick', hang: 'vine', dry: 'leaves', hit: 'stone', cut: 'stick', rub: 'stick', burn: 'stick' }
const best = new Map<string, string>()
/** What a thing for his paws is made of, when the state does not say it: the stuff that goes best. */
function madeFrom(good: string, act: Action): string {
  const key = `${good} ${act}`, old = best.get(key)
  if (old) return old
  const roles = (() => { try { return Object.values(form(good as Parameters<typeof form>[0])?.roles ?? {}) } catch { return [] } })(), role = roles.find(r => !r.stays), like = [USUAL[act] ?? 'stick', 'stick', 'reed', 'stone', 'vine', 'clay', 'log', 'board', 'grass', 'leaves', 'berries', 'thread', 'cloth']
  const of = (role && like.filter(k => stuff(k) && role.is(stuff(k)) > 0).sort((x, y) => role.is(stuff(y)) - role.is(stuff(x)))[0]) || (stuff(good)?.food ? good : like[0]!)
  best.set(key, of)
  return of
}
const mostOf = (m: Mix) => Object.values(m).filter(r => r.of).sort((x, y) => y.n - x.n)[0]?.of
/** A try: small work with what he has there. Play, a fire that he blows on and a pot have their own movement. */
function tries(s: State, a: Extract<State['activity'], { kind: 'try' }>, t: number, far: number): Doing | null {
  const { act, then } = a, here: Spot = { x: s.x, z: s.z, turn: s.heading }
  if (then.dish || act === 'cook' || act === 'throw' || act === 'float' || act === 'roll' || act === 'blow' || then.event.startsWith('Tried out ')) return null
  if (fishes(a) && (then.skill || placeOf(s))) return s.carry.spear ? dig(s, here, t, 'spear') : scratch(s, here, t, true)
  if (then.tree) return chop(s, here, t)
  if (rockOf(then.key)) return chop(s, here, t, s.carry['stone axe'] ? 'stone axe' : 'stone')
  if (then.earth?.how === 'lay') { const of = then.earth.of ?? 'stone', wait = Math.max(0, Math.ceil(then.earth.n * (1 - far)) - 1); return lay(s, here, t, of, wait, { at: [0, 0.03 + (HALF[of] ?? 0.03), 0.42], along: [1, 0, 0.1], lean: 1.1, crouch: 0.17 }) }
  if (act === 'dig' || then.earth) return s.carry['digging stick'] ? dig(s, here, t) : scratch(s, here, t)
  const undo = /^Took the (.+) apart/.exec(then.event)?.[1]
  if (undo) { const k = Object.keys(STUFF).find(k => stuff(k).one === undo) ?? 'stick'; return craft(s, 8 - (t % 8), 'tie', k, 'stone') } // the rope comes off it
  if (act === 'plant') return scratch(s, here, t)
  const good = then.good && Object.keys(then.good)[0], of = (then.own && mostOf(then.own.mix)) || (good ? madeFrom(good, act) : CARRIED(s) ?? USUAL[act] ?? 'stick'), low: Aim = { at: [0, 0.07 + (HALF[of] ?? 0.03), 0.42], along: [1, 0, 0.1], lean: 1.1, crouch: 0.17 }
  if (act === 'weave' || (good === 'rope' && act !== 'press') || good === 'thread') return weave(s, t, far, stuff(of)?.bend ? of : 'reed')
  if (act === 'burn' && (then.fire || s.fires.some(f => Math.hypot(f.x - s.x, f.z - s.z) < 1.6))) return craft(s, t, 'rub', 'stick', 'stone')
  if (act === 'hit' || act === 'cut' || act === 'rub' || act === 'press' || act === 'tie') return craft(s, t, act, of, 'stone')
  return act === 'hang' ? raise(s, here, t, of, 0) : lay(s, here, t, of, 0, low)
}
/** What his body does with his work at this moment. null: he has no work in his paws, or he is on the way to it, or it has a movement of its own. */
export function atWork(s: State, now: number): Doing | null {
  const a = s.activity
  if (s.afloat && !s.afloat.land && !s.died) return aboard(s, now)
  if (s.died || (a.kind !== 'work' && a.kind !== 'gather' && a.kind !== 'try' && a.kind !== 'apart' && a.kind !== 'water')) return null
  const far = clamp((now - a.start) / Math.max(1, a.until - a.start), 0, 1), place = placeOf(s), p = place && workPlace(s, now), t = Math.max(0, now - a.start) / 1000 - (place ? lengthOf(place.way) / PACE : 0)
  if (a.kind === 'gather') return gather(s, t, far, a.what, a.many)
  if (t < 0) return null
  if (a.kind === 'try') return tries(p ? { ...s, x: p.x, z: p.z, heading: place!.turn } : s, a, t, far)
  const b = a.kind === 'work' || a.kind === 'apart' ? s.built.find(b => b.id === a.id) : undefined
  // Without a free place beside it he stays where he is, and turns to it.
  const me: Spot = p ? { turn: place!.turn, x: p.x, z: p.z, ...(place!.d !== undefined && { d: place!.d }) } : { x: s.x, z: s.z, turn: b && !b.held ? Math.atan2(b.x - s.x, b.z - s.z) : s.heading }
  if (a.kind === 'water') return pour(s, me, t)
  if (!b || b.what === 'mailbox') return null
  const apart = a.kind === 'apart', mend = a.kind === 'work' && !!a.mend, d = apart || mend || !b.work ? 1 : clamp(1 - (b.left - ((Math.min(now, a.until) - a.start) / HOUR) * (a as { rate: number }).rate) / b.work, 0, 1)
  const of = mainOf(b, d), left = Math.max(0, Math.round(amount(b, of) * (apart ? far : 1 - d)))
  const way = b.held ? 'lap' : wayOf(b, a.kind === 'work' ? a.act : undefined, apart || mend, b.what === 'post' ? d : done(b)), y = standing(s.built, me.x, me.z)
  if (way === 'lap') return craft({ ...s, heading: me.turn }, t, 'tie', of, 'stone', !!b.held)
  if (way === 'frame' && p) return frame(s, b, now, me)
  if (way === 'weave') return weave({ ...s, heading: me.turn }, t, d, stuff(mostOf(b.mix) ?? 'reed')?.bend ? mostOf(b.mix)! : 'reed')
  if (way === 'brace') return p ? brace(s, { ...me, d: 0.095 }, t) : scratch(s, me, t)
  if (way === 'dig') return s.carry['digging stick'] ? dig(s, me, t, 'digging stick', b.what === 'garden bed' ? 0.09 : 0) : scratch(s, me, t)
  if (way === 'raise') { const poles = b.what === 'beams' ? of : d < 0.12 ? of : ''; return poles && !apart ? push(s, me, t, poles, b.what === 'beams' ? 1.95 : 1.75) : raise(s, me, t, isLong(of) || b.what === 'roof' ? of : 'stick', left, apart) }
  if (way === 'tie' && b.what === 'door') return tie(s, me, t, clamp(level(b) - y + 0.34, 0.45, 0.65), true)
  if (way === 'tie') return tie(s, { ...me, d: 0.34 }, t, clamp((design(b.what).surface ?? (design(b.what).seat ? 0.42 : 0.55)) - 0.09, 0.25, 0.6) * mix(0.5, 1, soft(d, 0.1, 0.5)))
  if (way === 'hit') return hit(s, b, me, t, s.carry['stone axe'] ? 'stone axe' : 'stone')
  return lay(s, me, t, of, left, aimAt(s, b, me, of, d, Math.floor(Math.max(0, t) / 8.4)), apart)
}
