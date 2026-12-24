import { ground, type Pt } from '../shared/land.ts'
import { HOUR } from '../shared/clock.ts'
import { form, stuff } from '../shared/craft.ts'
import { design, local, outOf, standing, type Built } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import type { V3 } from './parts.ts'

/** How his body works on a thing: where he stands, how he bends, what his paws reach, and what he holds. All of it follows from the state and the time, so each window shows the same. Points are in metres in the world. */
export type Grip = { at: V3; k: number; close?: number; elbow?: V3; palm?: V3 } // k: how much the paw is there, 0 when it hangs free
export type Doing = {
  kind: 'build' | 'tie' | 'weave' | 'hit' | 'dig' | 'gather'
  x: number; z: number; heading: number // where he stands, and to where he looks
  lean: number; yaw: number; crouch: number; look: number; sit?: true // lean: how far he bends forward, in radians. yaw: how the shoulders turn. crouch: metres. look: up or down, over what the back does
  L: Grip; R: Grip
  holds: {
    long?: { of: string; from: V3; to: V3; thick: number } // a stick, in his paws or on its way
    pile?: { of: string; n: number; at: V3; way: V3; long: number; thick: number }
    rope?: { knot: V3; thick: number; turns: number; pull: number }
    lap?: { of: string; at: V3; turn: number; far: number; reed: number; more: V3 } // reed: how far the next reed has gone through, 0 to 1
    tool?: { what: 'stone axe' | 'stone' | 'digging stick'; at: V3; way: V3 } // at: the lower end of its handle. way: to its head
    peg?: { at: V3; tall: number }
    earth?: { at: V3; t: number; side: V3 } // t: seconds since the stick came out of the ground
    armful?: { of: string; n: number; at: V3; turn: number }
    lies?: { of: string; at: V3; turn: number }[]
  }
}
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
/** In front of the side of a thing that is nearest to him. u: how far along that side, w: half of its length, d: from its edge to its middle. */
function beside(b: Built, s: State, gap: number, corner = false) {
  const D = design(b.what), [u, v] = local(b, s.x, s.z), end = Math.abs(u) - D.w / 2 > Math.abs(v) - D.d / 2, way = Math.sign(end ? u : v) || 1, w = (end ? D.d : D.w) / 2, d = (end ? D.w : D.d) / 2, on = end ? v : u
  const at = corner ? (on < 0 ? -1 : 1) * (w - 0.1) : clamp(on, 0.2 - w, w - 0.2), [x, z] = end ? outOf(b, way * (d + gap), at) : outOf(b, at, way * (d + gap))
  return { x, z, d, turn: b.turn + (end ? (way * Math.PI) / 2 : way > 0 ? 0 : Math.PI) + Math.PI }
}

// ---- a frame of leaning sticks

export const FRAME = { posts: 5, low: -1.05, front: 0.43, top: 1.32 } // the first parts are the posts, the forks and the beam. Then the sticks, from the ground at the back up over the beam
export const leaning = (b: Built) => (b.mix.lean?.of === 'pole' ? 8 : 14)
const TAKES = 15, SETS = 7, STICK = 1.98
const STANDS = { turn: 0, lean: 0.1, yaw: 0, crouch: 0, look: 0, L: 0, R: 0, x: 0.55, y: 0.08, z: 0.08, dx: 0, dy: 0, dz: 1, g: 0.85 }
const BENDS = { turn: 1.4, lean: 1.32, yaw: 0, crouch: 0.16, look: -0.35 }, AT_PILE = { ...STANDS, ...BENDS }
const HOLDS = { ...AT_PILE, L: 1, R: 1 }, LIFTS = { ...HOLDS, turn: 1.25, lean: 0.25, crouch: 0, look: 0, x: 0.36, y: 0.58, dy: 0.3 }, UPRIGHT = { ...LIFTS, turn: 0.1, yaw: -0.35, lean: 0.2, look: -0.15, x: -0.05, y: 0.74, z: 0.4, dy: 1, dz: 0.1, g: 0.62 }
const SWINGS = { ...LIFTS, turn: 0.75, lean: 0.12, x: 0.33, y: 0.68, z: 0.38, dy: 1.1, g: 0.75 }
function frame(s: State, b: Built, now: number): Doing | null {
  const a = s.activity
  if (a.kind !== 'work') return null
  // Each stick needs its time, and number n (from 0) shows as soon as its time begins. He takes the next one so that it lies in its place when it is a part of the frame.
  const all = FRAME.posts + leaning(b), each = b.work / all, part = (b.work - b.left + ((now - a.start) / HOUR) * a.rate) / each, n = Math.floor(part), T = ((each / a.rate) * HOUR) / 1000, since = (part - n) * T, until = T - since, comes = n + 1 < all && n + 1 >= FRAME.posts && now + until * 1000 <= a.until + 500
  const fast = Math.min(1, T / (TAKES + SETS)), after = since / fast, before = until / fast, stands = n >= FRAME.posts, placed = after < SETS && stands, next = clamp(n - FRAME.posts + (stands ? soft(after, 5.4, SETS) : 1), 0, leaning(b) - 1), u = -1 + (next * 2) / (leaning(b) - 1)
  // u: when a stick lies there, he makes one step to the side, while his paws are free.
  const HERE = 0.26, [x, z] = outOf(b, u + HERE, -1.14), o = places(s.built, x, z, b.turn), up = ground(b.x, b.z) - standing(s.built, x, z)
  const back = o.low(-HERE, 1.14 + FRAME.low), foot: V3 = [-HERE, back - 0.03, 1.14 + FRAME.low], tip: V3 = [-HERE, up + FRAME.top, 1.14 + FRAME.front], D = long([0, tip[1] - foot[1], tip[2] - foot[2]]), on = (g: number) => { const p = along(foot, D, g); return { x: p[0], y: p[1], z: p[2], dx: D[0], dy: D[1], dz: D[2], g } }
  const SET = { ...HOLDS, turn: -0.12, yaw: -0.65, lean: 1.12, crouch: 0.1, look: -0.6, ...on(0.42) }, OVER = { ...SET, yaw: -0.65, lean: 0.55, crouch: 0.03, look: -0.4, ...on(0.62), y: 0.6 + back, z: foot[2] + 0.36, dy: 1, dz: 0.45 }
  const LOOKS = { ...SET, L: 0, R: 0, lean: 0, crouch: 0, look: -0.35 }
  let p: typeof STANDS, held = false
  if (comes && before < TAKES) {
    const t = TAKES - before
    p = between(AT_PILE_FROM, [[2.6, AT_PILE], [3.4, HOLDS], [5.4, LIFTS], [6.6, SWINGS], [8, UPRIGHT], [9.4, UPRIGHT], [11.4, OVER], [13.6, SET], [15, SET]], t); held = t > 3
  } else if (placed) p = between(SET, [[1.2, { lean: 1.2, crouch: 0.13 }], [2, { lean: 1.12, crouch: 0.1 }], [2.8, { lean: 1.2, crouch: 0.13 }], [4, { lean: 1.12, crouch: 0.1 }], [5.4, LOOKS], [SETS, LOOKS]], after)
  else { // until then he presses what stands there already, and looks along it
    // whole rounds, so that a round is over when he turns to the pile
    const begun = stands ? SETS : 0, free = T / fast - (comes ? TAKES : 0) - begun, one = free / Math.max(1, Math.round(free / 12)) || 12, t = (((after - begun) % one) / one) * 12
    p = stands ? between(LOOKS, [[1.6, { ...SET, ...on(0.46), x: -HERE - 0.154 }], [2.6, { lean: 1.2 }], [3.4, { lean: 1.12 }], [4.4, { lean: 1.2 }], [5.2, { lean: 1.12 }], [6.2, { ...SET, x: -HERE - 0.154 }], [8, LOOKS], [12, LOOKS]], t) : between(AT_PILE_FROM, [[2, AT_PILE], [2.8, HOLDS], [5, LIFTS], [7, LIFTS], [9, HOLDS], [9.8, AT_PILE], [12, AT_PILE_FROM]], t)
    held = !stands && t > 2.6 && t < 9.2
  }
  const d = long([p.dx, p.dy, p.dz]), g: V3 = [p.x, p.y, p.z], thick = b.mix.lean?.of === 'pole' ? 0.045 : 0.026, from = along(g, d, -p.g), left = Math.max(1, Math.round((b.mix.lean!.has / b.mix.lean!.need) * leaning(b)) - Math.max(0, n + 1 - FRAME.posts)) - (held ? 1 : 0)
  const grip = (k: number, j: number): Grip => ({ at: o.to(along(g, d, j)), k, close: 0.8, elbow: [0.9, -0.5, -0.3], palm: [-0.8, -0.3, 0.3] })
  return {
    kind: 'build', x, z, heading: b.turn + p.turn, lean: p.lean, yaw: p.yaw, crouch: p.crouch, look: p.look, L: grip(p.L, -0.09), R: grip(p.R, 0.1),
    // The frame is drawn again a quarter of a second later: until then the new stick is still the one he holds.
    holds: { ...((held || (placed && since < 0.4)) && { long: { of: b.mix.lean!.of, from: o.to(from), to: o.to(along(g, d, STICK - p.g)), thick } }), ...(left > 0 && { pile: { of: b.mix.lean!.of, n: Math.min(6, left), at: o.to([0.55, o.low(0.55, 0.2) + 0.02, 0.22]), way: o.way([0, 0, 1]), long: STICK, thick } }) },
  }
}
const AT_PILE_FROM = { ...STANDS, turn: -0.12, lean: 0, look: -0.35 }

// ---- a rope round a leg of what he makes

function tie(s: State, b: Built, t: number): Doing {
  const D = design(b.what), { x, z, turn } = beside(b, s, 0.24, true), o = places(s.built, x, z, turn), high = clamp((D.surface ?? 0.55) - 0.09, 0.25, 0.6), knot: V3 = [0, high, 0.34]
  // Round the leg two times, then he pulls both ends, and then he looks at it.
  const q = t % 9, round = clamp(q / 5, 0, 1) * 2, a = round * 2 * Math.PI, pull = soft(q, 5, 5.8) * (1 - soft(q, 7, 7.6)), rest = soft(q, 7.4, 8) * (1 - soft(q, 8.5, 9))
  const R: V3 = [mix(-0.13 * Math.cos(a) - 0.02, -0.27, pull), high + mix(0.03 * Math.sin(a * 2), 0.03, pull), knot[2] + mix(-0.1 - 0.05 * Math.sin(a), -0.13, pull)], L: V3 = [mix(0.07, 0.27, pull), high + mix(-0.05, 0.02, pull), knot[2] - mix(0.07, 0.13, pull)]
  return {
    kind: 'tie', x, z, heading: turn, lean: 0.62 - 0.22 * pull, yaw: 0.1 * Math.sin(a) * (1 - pull), crouch: 0.12, look: -0.12 - 0.1 * rest,
    L: { at: o.to(L), k: 1, close: 0.9, elbow: [1, -0.3, -0.3], palm: [-0.7, -0.5, 0.3] }, R: { at: o.to(R), k: 1, close: 0.9, elbow: [1, -0.3, -0.3], palm: [-0.7, -0.5, 0.3] },
    holds: { rope: { knot: o.to(knot), thick: 0.036, turns: 1 + round, pull } },
  }
}

// ---- weaving, with the work in his lap

function weave(s: State, t: number, far: number, of: string): Doing {
  const o = places(s.built, s.x, s.z, s.heading), q = (t % 5) / 5, reed = soft(q, 0.12, 0.62), press = soft(q, 0.66, 0.74) * (1 - soft(q, 0.84, 0.92)), take = soft(q, 0.92, 1) + 1 - soft(q, 0, 0.12), lap: V3 = [0, 0.32, 0.34], edge = 0.02 + 0.1 * far
  const paw = reed * (1 - soft(q, 0.76, 0.98)), R: V3 = [mix(mix(-0.2, 0.07, paw), -0.13, press) - 0.06 * take, 0.36 + 0.03 * Math.sin(paw * 4 * Math.PI) + 0.02 * take, lap[2] + edge], L: V3 = [mix(0.17, 0.12, press), 0.35, lap[2] + edge * mix(0.2, 1, press)]
  return {
    kind: 'weave', x: s.x, z: s.z, heading: s.heading, lean: 0.1, yaw: 0.06 * (reed - 0.5), crouch: 0, look: 0.05, sit: true,
    L: { at: o.to(L), k: 1, close: 0.6, elbow: [1, -0.3, -0.4], palm: [-0.4, -0.9, 0] }, R: { at: o.to(R), k: 1, close: 0.8, elbow: [1, -0.3, -0.4], palm: [-0.5, -0.8, 0] },
    holds: { lap: { of, at: o.to(lap), turn: s.heading, far, reed: press > 0 || q > 0.62 ? 1 : reed, more: o.to([-0.55, o.low(-0.55, 0.25) + 0.01, 0.25]) } },
  }
}

// ---- hitting and cutting

function hit(s: State, b: Built, t: number, tool: 'stone axe' | 'stone'): Doing {
  const D = design(b.what), far = tool === 'stone' ? 0 : 0.38, { x, z, d, turn } = beside(b, s, tool === 'stone' ? 0.14 : 0.26), o = places(s.built, x, z, turn), top = (D.surface ?? D.seat ?? 0.45) + 0.02, tall = 0.1
  const at: V3 = [-0.06, top + tall, 0.3 + Math.min(d, 0.36)], q = t % 6.4, blow = q < 4.8 ? (q % 1.2) / 1.2 : 0, up = q < 4.8 ? soft(blow, 0.05, 0.6) * (1 - soft(blow, 0.66, 0.78)) : 0, look = q > 4.8 ? soft(q, 4.8, 5.2) * (1 - soft(q, 6, 6.4)) : 0
  const way = long([mix(0.12, -0.5, up), mix(-0.12, 1, up), mix(1, -0.12, up)]), down = along([at[0], at[1] + 0.05, at[2]], long([0.12, -0.12, 1]), -far), R: V3 = [mix(down[0], -0.31, up), mix(down[1], 0.92, up), mix(down[2], 0.22, up)]
  return {
    kind: 'hit', x, z, heading: turn, lean: mix(0.34, 0.1, up), yaw: mix(0.05, -0.3, up), crouch: 0.03, look: -0.1 - 0.15 * look,
    L: { at: o.to([0.13, top + 0.04, at[2] - 0.2]), k: 1, close: 0.3, elbow: [1, 0, -0.4], palm: [-0.2, -1, 0.1] }, R: { at: o.to(R), k: 1, close: 1, elbow: [0.9, -0.4, -0.4], palm: [-1, -0.1, 0] },
    holds: { tool: { what: tool, at: o.to(along(R, way, tool === 'stone' ? 0.03 : -0.14)), way: o.way(way) }, peg: { at: o.to([at[0], top, at[2]]), tall: tall * (1 - 0.5 * clamp(q / 4.8, 0, 1)) } },
  }
}

// ---- digging

function dig(s: State, b: Built, t: number): Doing {
  const { x, z, turn } = beside(b, s, 0.06), o = places(s.built, x, z, turn), q = t % 4.2, up = soft(q, 0, 0.9) * (1 - soft(q, 0.95, 1.3)), push = soft(q, 1.1, 1.5), lift = soft(q, 1.7, 2.5) * (1 - soft(q, 3.2, 4.2)), low = o.low(0, 0.46)
  const tip: V3 = [-0.05, low + 0.13 * up - 0.1 * push * (1 - lift) + 0.03 * lift, 0.53], way = long([-0.23, 1, mix(-0.12, -0.27, lift)]), R = along(tip, way, 0.72), L = along(tip, way, 0.52), grip = (p: V3): Grip => ({ at: o.to(p), k: 1, close: 1, elbow: [1, -0.2, -0.3], palm: [-1, -0.1, 0] })
  return { kind: 'dig', x, z, heading: turn, lean: 0.62 - 0.32 * up - 0.3 * lift, yaw: -0.8, crouch: 0.05 + 0.05 * push * (1 - lift), look: 0, L: grip(L), R: grip(R), holds: { tool: { what: 'digging stick', at: o.to(tip), way: o.way(way) }, earth: { at: o.to([0, low, 0.54]), t: q - 1.9, side: o.way([0.5, 0, 0.35]) } } }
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

/** What his body does with his work at this moment. null: it is another kind of work, and the paws move as before. */
export function atWork(s: State, now: number): Doing | null {
  const a = s.activity
  if (s.died || (a.kind !== 'work' && a.kind !== 'gather' && a.kind !== 'try')) return null
  const t = Math.max(0, now - a.start) / 1000, far = clamp((now - a.start) / Math.max(1, a.until - a.start), 0, 1)
  if (a.kind === 'gather') return gather(s, t, far, a.what, a.many)
  if (a.kind === 'try') return a.act === 'weave' ? weave(s, t, far, 'reed') : null
  const b = s.built.find(b => b.id === a.id)
  if (!b || a.mend || b.held) return null
  if (b.what === 'frame') return b.mix.lean?.has ? frame(s, b, now) : null
  if (b.site || b.what === 'own' || !b.work) return null
  if (a.act === 'dig') return s.carry['digging stick'] ? dig(s, b, t) : null
  if (a.act === 'hit' || a.act === 'cut') return hit(s, b, t, s.carry['stone axe'] ? 'stone axe' : 'stone')
  if (a.act === 'tie') return tie(s, b, t)
  return a.act === 'weave' && !form(b.what === 'mailbox' ? 'bench' : b.what).fixed ? weave(s, t, 1 - (b.left - ((now - a.start) / HOUR) * a.rate) / b.work, Object.values(b.mix)[0]?.of || 'reed') : null
}
