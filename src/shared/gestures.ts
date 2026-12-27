/**
 * What the body does between two thoughts: it turns to what it hears and sees, and it does small things without a reason.
 * All of it is a function of the state and the time, so every window shows the same and nothing is sent. He is not told about it.
 * Angles are for the bones of the model, in radians. The left arm is the pattern, the right one is its mirror.
 */
import { BIRDS, birdAt, fishAt, hogAt, JUMP, jumpOf, landing, stayOf, stayStart } from './animals.ts'
import { HOUR } from './clock.ts'
import { belongs, ground, height, type Pt } from './land.ts'
import { exposure } from './made.ts'
import { isLight, rainAt, snowfall, yearAt } from './seasons.ts'
import { fell } from './nature.ts'
import { LOW, needs, poseAt, type State } from './state.ts'
import { whereIs } from './play.ts'
import { chance } from './weather.ts'

export type V3 = readonly [number, number, number]
export type Bones = Record<string, V3>
export type Act = 'scratch' | 'yawn' | 'stretch' | 'shake' | 'warm' | 'shiver' | 'sniff' | 'flower' | 'around' | 'sky' | 'rain' | 'paws' | 'tail' | 'hum' | 'sigh' | 'eyes'
/** One small act at one moment. k: how much of it shows, and how much of it in the arms. to: angles of the bones. add: on top of what is there. hips: metres. */
export type Pose = { act: Act | null; key: number; k: number; arms: number; to: Bones; add: Bones; hips: V3; jaw: number; lids: number }
export type Moves = {
  pose: Pose
  look: { yaw: number; pitch: number; k: number } // to something that happens. yaw: from his heading, to the left
  window: number // how much he looks to the window that a voice came from
  gaze: { yaw: number; pitch: number } // where the eyes wander when nothing happens
  lean: number // which leg carries him, -1 to 1
  jolt: number // a sudden noise goes through him, 0 to 1
  ears: { L: Ear; R: Ear } // back: folded to the back. out: turned to the side
  talk: number // the mouth, while he speaks
  blink: number
}
type Ear = { back: number; out: number }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Comes and goes: 0 at both ends. */
const bump = (q: number, long: number, into: number, out: number) => step(0, into, q) * (1 - step(long - out, long, q))
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const mix = (a: number, b: number, k: number) => a + (b - a) * k

// ---- sitting down by itself

const seed = (t: number) => Math.floor(t / 1000) % 1e9
/** When the legs sit down by themselves in this time of standing, or Infinity. */
export function sitsAt(s: State, now: number): number {
  const a = s.activity
  if (a.kind !== 'idle' || a.start === undefined || s.built.some(b => b.held) || chance(seed(a.start), 41) > 0.8) return Infinity
  if (ground(s.x, s.z) < -0.3 || (!sheltered(s) && (rainAt(now, s) > 0.1 || yearAt(now, s).snow > 0.4))) return Infinity
  return a.start + (needs(s, a.start).sleep < LOW ? 25_000 : 45_000) + chance(seed(a.start), 42) * 45_000
}
export const sits = (s: State, now: number) => now >= sitsAt(s, now)
const sheltered = (s: State) => indoors(s, s.x, s.z) > 0.5
/** 1 under a whole roof that he made, 0 outside, and something between under half of one. */
const indoors = (s: State, x: number, z: number) => { const e = exposure(s.built, x, z); return e.home ? 1 - e.rain : 0 }

// ---- what he turns to

type Event = { at: number; hold: number; x: number; y: number; z: number; k: number; loud: number } // loud: metres from which he hears it, else he must see it
const near = (d: number, reach: number) => 1 - step(reach * 0.75, reach, d)

function events(s: State, now: number, me: { x: number; z: number; heading: number }): Event[] {
  const out: Event[] = [], open = 1 - indoors(s, me.x, me.z), low = s.mood.level < 40
  if (open > 0) {
    for (let i = 0; i < BIRDS.length; i++) {
      const l = landing(s, i, now), f = s.wild.flushed[i]
      if (l && now > l - 1400 && now < l + 4500 && chance(seed(l), 43) < (low ? 0.4 : 0.7)) { const b = birdAt(s, i, now); if (b) out.push({ at: Math.max(l - 1300, stayStart(i, stayOf(i, now)) + 100), hold: 2.6 + 2 * chance(seed(l), 44), ...b, k: open, loud: 3.5 }) }
      if (f && now > f[1] && now < f[1] + 3000) { const b = birdAt(s, i, now); if (b) out.push({ at: f[1], hold: 1.7, x: b.x, y: b.y, z: b.z, k: open, loud: 5 }) }
    }
    for (const n of [0, 1]) {
      const j = jumpOf(Math.floor(now / JUMP) - n)
      if (!j || now <= j.at || now >= j.at + 5000) continue
      const p = fishAt(s, j.fish, j.at + 450); out.push({ at: j.at + 150, hold: 2.8, x: p.x, y: 0, z: p.z, k: open, loud: 9 })
    }
    const g = s.wild.hog
    if (now > g.start && now < g.start + 5000) { const p = hogAt(g, now, s.built); if (p.does !== 'den') out.push({ at: g.start + 200, hold: 3.2, x: p.x, y: p.y + 0.1, z: p.z, k: open, loud: 3 }) }
    for (const { at, x, z } of fell(s.taken, now)) if (now < at + 5000) out.push({ at, hold: 2.4, x, y: height(x, z), z, k: open, loud: 6 }) // a ripe fruit falls from a tree
  }
  for (const g of s.play?.going ?? []) { const q = whereIs(g, now), hold = Math.min(7, ((g.path.length - 1) * g.step) / 1000 + 1); if (q && now < g.at + hold * 1000) out.push({ at: g.at, hold, x: q.x, y: q.y, z: q.z, k: 1, loud: 5 }) } // what he threw or laid on the water
  const mail = s.wild.mail.at(-1), box = s.built.find(b => b.what === 'mailbox')
  if (box && mail && now > mail.at && now < mail.at + 5000) { const { x, z } = box; out.push({ at: mail.at + 150, hold: 2.2, x, y: height(x, z) + 1, z, k: 1, loud: 7 }) }
  return out
}

/** The nearer something behind him is to his back, the less he can turn to it. */
export const reach = (a: number, most: number) => clamp(a, -most, most) * (1 - step(2.6, Math.PI, Math.abs(a)))
const EYES = 1.15

// ---- small acts

type Arm = [upper: V3, fore: V3, hand: V3]
/** Found with a search over the model: the tip of the paw is at the right spot, and no part of the arm is in the body. */
const ARM = {
  cheek: [[-1.18, -0.45, -1.19], [-0.51, -1.99, 0.3], [-0.32, -0.19, -0.09]],
  ear: [[-0.92, -1.04, -0.34], [-0.62, -1.35, 0.62], [-0.22, -0.34, 0.05]],
  belly: [[-0.62, -0.67, -0.65], [0.3, -1.07, -0.6], [-0.43, 0, -0.6]],
  mouth: [[-1.55, 0.07, -1.6], [-0.31, 0.06, -0.56], [-0.3, -0.29, -0.06]],
  high: [[-1.17, -0.62, -0.15], [-0.49, -0.6, 0.6], [0.27, 0.24, -0.18]],
  fire: [[-0.75, -0.81, -1.09], [0.14, -0.76, 0.1], [0.52, 0.26, 0.6]],
  paws: [[-0.94, -0.18, -1.6], [0.04, -0.77, -0.27], [0, 0.31, 0.17]],
  hug: [[-0.94, -0.06, -1.38], [0.53, -1.47, -0.3], [-0.5, 0.27, -0.59]],
  eye: [[-1.51, 0, -1.57], [0.54, -1.27, 0.39], [-0.6, -0.12, 0.06]],
  rain: [[-0.73, 0.15, -1.6], [-0.08, -1.11, -0.13], [-0.6, -0.5, 0.59]],
  tailR: [[-1.04, -1.14, -1.46], [0.78, -0.28, 0.22], [0.15, 0.01, -0.31]], // the right paw holds the tail
  tailL: [[-1.22, -0.56, -1.6], [0.16, -0.39, -0.37], [-0.16, 0.01, -0.07]],
} satisfies Record<string, Arm>
type Side = 'L' | 'R'
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L')
/** Puts an arm into a pose. rub moves the elbow, the forearm and the hand a little. */
function arm(to: Bones, side: Side, [u, f, h]: Arm, rub: V3 = [0, 0, 0], lift: V3 = [0, 0, 0]) {
  const k = side === 'L' ? 1 : -1
  to[`upperarm.${side}`] = [u[0] + lift[0], k * (u[1] + lift[1]), k * (u[2] + lift[2])]
  to[`forearm.${side}`] = [f[0] + rub[0], k * (f[1] + rub[1]), k * f[2]]
  to[`hand.${side}`] = [h[0], k * h[1], k * (h[2] + rub[2])]
}

type Now = {
  at: number; seated: boolean; side: Side; one: boolean; both: boolean // the paws that are free
  low: boolean; glad: boolean; r: (salt: number) => number // a number from 0 to 1 that belongs to this act
}
const ACTS: Record<Act, { long: [number, number]; face?: true; run(q: number, long: number, c: Now, p: Pose): void }> = {
  scratch: { long: [2.6, 4.4], face: true, run(q, long, c, p) {
    const spot = c.r(1) < 0.4 ? 'cheek' : c.r(1) < 0.65 ? 'ear' : 'belly', k = c.side === 'L' ? 1 : -1, pause = 0.8 + 0.6 * c.r(2), w = q % (pause + 0.35)
    const on = bump(q, long, 0.6, 0.7) * step(0, 0.12, w) * (1 - step(pause - 0.12, pause, w)), rub = Math.sin(q * 6.283 * (4.6 + 1.2 * c.r(3))) * on
    p.k = bump(q, long, 0.55, 0.65)
    arm(p.to, c.side, ARM[spot], [0.07 * rub, 0.05 * rub, 0.2 * rub], [0.03 * rub, 0, 0])
    if (spot === 'belly') Object.assign(p.to, { chest: [0.03, 0, 0], neck: [0.06, 0, 0], head: [0.3, 0.1 * k, 0.03 * rub * k] })
    else Object.assign(p.to, spot === 'ear' ? { chest: [0, 0, 0.03 * k], neck: [0.05, 0, 0.12 * k], head: [0.12, 0.03 * rub, 0.3 * k + 0.025 * rub] } : { chest: [0, 0, 0], neck: [0, 0, 0.06 * k], head: [0.05, 0.02 * rub, 0.18 * k + 0.02 * rub] })
    if (spot !== 'belly') p.lids = 0.75 * bump(q, long, 0.8, 0.8)
  } },
  yawn: { long: [3.6, 4.8], face: true, run(q, long, c, p) {
    const open = step(0.5, 1.9, q) * (1 - step(long - 1.6, long - 0.8, q)), after = bump(q - long + 1.1, 1.1, 0.3, 0.5)
    p.k = bump(q, long, 0.8, 0.8)
    p.jaw = open; p.lids = step(0.25, 0.7, open)
    Object.assign(p.to, { spine: [-0.03, 0, 0], chest: [-0.06 - 0.08 * open, 0, 0], neck: [-0.02 - 0.08 * open, 0, 0], head: [0.06 - 0.3 * open, 0.12 * Math.sin(q * 11) * after, 0.06 * (c.r(1) - 0.5)] })
    if (c.one && c.r(2) < 0.65) arm(p.to, c.side, ARM.mouth)
  } },
  stretch: { long: [4.2, 5.4], face: true, run(q, long, c, p) {
    const up = step(0.4, 1.7, q) * (1 - step(long - 1.5, long - 0.5, q)), strain = 0.014 * Math.sin(q * 52) * step(0.8, 1, up), tilt = 0.12 * Math.sin((q - 1.2) * 1.7) * up
    p.k = bump(q, long, 1, 1.1)
    Object.assign(p.to, { spine: [-0.08 * up, 0, tilt], chest: [-0.16 * up, 0, tilt * 0.7 + strain], neck: [-0.05 * up, 0, 0], head: [-0.2 * up, 0, -tilt * 0.6 + strain] })
    for (const side of ['L', 'R'] as const) if (c.both || (c.one && side === c.side)) arm(p.to, side, ARM.high, [strain * 2, 0, strain * 3], [0.3 * (up - 1), 0, 0.12 * up])
    p.lids = up; p.jaw = 0.5 * step(0.6, 1, up)
  } },
  shake: { long: [1.8, 2.5], face: true, run(q, long, c, p) {
    // It begins at the head and runs down to the tail.
    const wave = (late: number) => Math.sin((q - late) * 6.283 * 5.2) * bump(q - late, long - 0.35, 0.3, 0.6)
    p.k = bump(q, long, 0.3, 0.45)
    p.lids = 1
    Object.assign(p.to, { spine: [0.2, 0.09 * wave(0.12), 0.05 * wave(0.16)], chest: [0.16, 0.14 * wave(0.06), 0.05 * wave(0.1)], neck: [0.05, 0.12 * wave(0.02), 0], head: [0.1, 0.2 * wave(0), 0.1 * wave(0.05)] })
    for (const [side, k] of [['L', 1], ['R', -1]] as const) if (c.both || side === 'L') { p.to[`upperarm.${side}`] = [-0.2, 0, -k * (0.95 + 0.1 * wave(0.12) * k)]; p.to[`forearm.${side}`] = [-0.3, -k * 0.35, k * 0.1 * wave(0.16)] }
    for (let i = 1; i <= 6; i++) p.add[`tail${i}`] = [0, 0.09 * wave(0.16 + 0.03 * i), 0]
  } },
  warm: { long: [6, 9], run(q, long, c, p) {
    const rub = c.both ? bump(q - long * 0.42, 2.4, 0.5, 0.5) : 0, turn = Math.sin(q * 1.3), circle = q * 6.283 * 1.9
    p.k = bump(q, long, 0.8, 0.8)
    Object.assign(p.to, { spine: [0.06, 0, 0], chest: [0.08, 0, 0], neck: [0.04, 0, 0], head: [0.12 + 0.1 * rub, 0.05 * turn, 0] })
    for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      if (side === 'R' && !c.both) continue
      const f = ARM.fire, m = ARM.paws
      arm(p.to, side, [0, 1, 2].map(j => f[j]!.map((v, i) => mix(v, m[j]![i]!, rub))) as unknown as Arm, [0.1 * turn * (1 - rub) + 0.07 * rub * Math.sin(circle) * k, 0.05 * rub * Math.cos(circle) * k, 0.12 * Math.sin(q * 2.1 + k) * (1 - rub)])
    }
  } },
  shiver: { long: [2.8, 4.6], run(q, long, c, p) {
    const w = bump(q, long, 0.5, 0.6), shake = Math.sin(q * 6.283 * 8.5) * (0.55 + 0.45 * Math.sin(q * 5.1)) * w
    p.k = bump(q, long, 0.7, 0.7)
    Object.assign(p.to, { spine: [0.1, 0.012 * shake, 0.01 * shake], chest: [0.12, -0.016 * shake, 0.014 * shake], neck: [0.1, 0, 0], head: [0.14, 0.026 * shake, 0.02 * shake] })
    arm(p.to, 'L', ARM.hug, [0.03 * shake, 0, 0])
    if (c.both) arm(p.to, 'R', ARM.hug, [-0.03 * shake, 0, 0], [0.16, 0, 0])
    p.jaw = 0.1 * w * (0.5 + 0.5 * Math.sin(q * 60)) // the teeth
  } },
  sniff: { long: [2.6, 4], run(q, long, c, p) {
    const w = bump(q, long, 0.5, 0.6), sniffs = step(-0.2, 0.6, Math.sin(q * 6.283 * 0.55 - 0.6)), nose = Math.sin(q * 6.283 * 3.1) * sniffs * w, way = (c.r(1) - 0.5) * 1.1
    p.k = w
    p.add.chest = [-0.05, 0, 0]; p.add.neck = [-0.1, way * 0.3, 0]
    p.add.head = [-0.2 + 0.035 * nose, way * 0.6 + 0.22 * Math.sin(q * 1.2) * w, 0]
  } },
  flower: { long: [4.4, 6], run(q, long, c, p) {
    const down = bump(q, long, 1.3, 1.2), nose = Math.sin(q * 6.283 * 2.8) * step(-0.1, 0.6, Math.sin(q * 3.4)) * step(0.8, 1, down)
    p.k = down
    Object.assign(p.to, { spine: [0.62, 0, 0], chest: [0.42, 0.06, 0], neck: [0.1, 0, 0], head: [-0.05 + 0.035 * nose, 0.12 * Math.sin(q * 1.1), 0.05] })
    for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      if (side === 'L' || c.both) { p.to[`upperarm.${side}`] = [-0.55, -k * 0.2, -k * 1.2]; p.to[`forearm.${side}`] = [-0.4, -k * 0.5, -k * 0.1] }
      if (!c.seated) { p.to[`thigh.${side}`] = [-0.85, 0, 0]; p.to[`shin.${side}`] = [1.1, 0, 0]; p.to[`foot.${side}`] = [-0.25, 0, 0] }
    }
    p.lids = 0.8 * step(0.7, 1, Math.sin(q * 1.6 - 1.6)) * down
  } },
  around: { long: [3.6, 6], run(q, long, c, p) {
    const k = c.r(1) < 0.5 ? 1 : -1, a = 0.75 + 0.45 * c.r(2), m = long * (0.42 + 0.1 * c.r(3)), yaw = k * a * (bump(q, m + 0.4, 0.7, 0.9) - 0.9 * bump(q - m + 0.3, long - m + 0.3, 0.9, 0.8))
    p.k = bump(q, long, 0.3, 0.3)
    p.add = { hips: [0, 0.06 * yaw, 0], spine: [0, 0.1 * yaw, 0], chest: [0, 0.16 * yaw, 0], neck: [0, 0.3 * yaw, 0], head: [0.02 * Math.sin(q * 2), 0.55 * yaw, 0.05 * yaw] }
  } },
  sky: { long: [4.5, 8], run(q, long, c, p) {
    const w = bump(q, long, 0.9, 1), way = (c.r(1) - 0.5) * 0.9 + 0.2 * Math.sin(q * 0.8)
    p.k = w
    Object.assign(p.to, { spine: [-0.03, 0, 0], chest: [-0.08, way * 0.12, 0], neck: [-0.16, way * 0.25, 0], head: [-0.42, way * 0.5, 0.07 * way] })
  } },
  rain: { long: [4.5, 6.5], run(q, long, c, p) {
    const w = bump(q, long, 0.8, 0.8), down = step(-0.2, 0.7, Math.sin(q * 1.5 - 2))
    p.k = w
    Object.assign(p.to, { chest: [-0.05, 0, 0], neck: [mix(-0.12, 0.06, down), 0, 0], head: [mix(-0.4, 0.14, down), (c.side === 'L' ? 0.22 : -0.22) * down, 0] })
    if (c.one) arm(p.to, c.side, ARM.rain, [0, 0.05 * Math.sin(q * 2.2), 0])
    p.lids = 0.45 * (1 - down) // drops in the eyes
  } },
  paws: { long: [3.2, 5.6], run(q, long, c, p) {
    const circle = q * 6.283 * (1.7 + 0.6 * c.r(1)), on = step(-0.5, 0, Math.sin(q * 1.9 + 1))
    p.k = bump(q, long, 0.7, 0.7)
    Object.assign(p.to, { spine: [0.05, 0, 0], chest: [0.08, 0, 0.01 * Math.sin(circle) * on], neck: [0.08, 0, 0], head: [0.3, 0.08 * Math.sin(q * 1.4), 0.05 * Math.sin(q * 0.9)] })
    for (const [side, k] of [['L', 1], ['R', -1]] as const) arm(p.to, side, ARM.paws, [0.12 * Math.sin(circle) * k * on, 0.07 * Math.cos(circle) * on, 0.12 * Math.cos(circle) * k * on])
  } },
  tail: { long: [5, 7.5], run(q, long, c, p) {
    const comb = q * 6.283 * 0.85, pull = (0.5 - 0.5 * Math.cos(comb)) * bump(q - 0.9, long - 1.8, 0.4, 0.4)
    p.k = bump(q, long, 1.2, 1.2)
    Object.assign(p.to, { spine: [0.12, -0.22, 0], chest: [0.14, -0.28, 0], neck: [0.14, -0.2, 0], head: [0.32, -0.4, 0.05 * Math.sin(comb)] })
    arm(p.to, 'R', ARM.tailR); arm(p.to, 'L', ARM.tailL, [-0.2 * pull, 0, 0.2 * pull], [0.16 * pull, 0, 0])
    for (const [i, a] of [0.9, 0.55, 0.3, 0.12, 0.03, 0].entries()) p.to[`tail${i + 1}`] = [i < 3 ? -0.12 : 0, a + 0.03 * Math.sin(q * 1.1 - i), 0]
  } },
  hum: { long: [5.5, 9], run(q, long, c, p) {
    const beat = q * 6.283 * (0.62 + 0.14 * c.r(1)), x = Math.sin(beat), w = bump(q, long, 0.9, 0.9)
    p.k = w
    p.add = { hips: [0, 0, 0.025 * x], spine: [0, 0.03 * x, 0.045 * x], chest: [0, 0.03 * x, 0.04 * x], neck: [0, 0, -0.03 * x], head: [-0.08 + 0.035 * Math.sin(beat * 2), 0.05 * x, -0.09 * x] }
    if (!c.seated) p.add['foot.R'] = [-0.22 * Math.max(0, Math.sin(beat * 2)), 0, 0]
    for (let i = 1; i <= 6; i++) p.add[`tail${i}`] = [0, 0.06 * Math.sin(beat - i * 0.5), 0]
  } },
  sigh: { long: [3.4, 4.4], run(q, long, c, p) {
    const breath = step(0.2, 1.5, q) * (1 - step(1.7, 2.6, q)), sunk = bump(q - 1.7, long - 1.7, 0.9, 0.9)
    p.k = bump(q, long, 0.3, 0.3)
    const knees = c.seated ? -0.17 * sunk : 0 // the paws stay on the knees
    p.add = { spine: [-0.03 * breath + 0.05 * sunk, 0, 0], chest: [-0.1 * breath + 0.07 * sunk, 0, 0], head: [-0.06 * breath + 0.14 * sunk, 0, 0], 'upperarm.L': [knees, 0, 0.1 * breath - 0.03 * sunk], 'upperarm.R': [knees, 0, -0.1 * breath + 0.03 * sunk] }
    p.lids = 0.7 * sunk
  } },
  eyes: { long: [2.4, 3.6], face: true, run(q, long, c, p) {
    const k = c.side === 'L' ? 1 : -1, w = bump(q, long, 0.8, 0.8), rub = Math.sin(q * 6.283 * 2.3) * bump(q - 0.5, long - 1, 0.3, 0.3)
    p.k = w
    Object.assign(p.to, { chest: [0.04, 0, 0], neck: [0.1, 0, 0], head: [0.25 + 0.03 * rub, 0, 0.06 * k + 0.03 * rub * k] })
    arm(p.to, c.side, ARM.eye, [0.06 * rub, 0, 0.16 * rub])
    p.lids = step(0.3, 0.8, w)
  } },
}

const facing = (p: { x: number; z: number; heading: number }, [x, z]: Pt, far: number, wide = 0.6) => Math.hypot(x - p.x, z - p.z) < far && Math.abs(wrap(Math.atan2(x - p.x, z - p.z) - p.heading)) < wide

/** What fits to his body, the weather and the place, and how likely it is. */
function choices(s: State, now: number, c: Now): [Act, number][] {
  const n = needs(s, now), b = s.body, out = !sheltered(s), rain = out ? rainAt(now, s) : 0, warm = s.fires.some(f => f.until > now && facing(s, [f.x, f.z], 2.2)), dark = !isLight(now, s), tired = n.sleep < 45
  const flowers = !c.seated && ((yearAt(now, s).flowers > 0.3 && belongs('wild meadow', s.x, s.z) > 0.5) || (s.rows.some(r => r && !r.what && r.grown >= 1) && s.built.some(b => b.what === 'garden bed' && facing(s, [b.x, b.z], 1.6))))
  return [
    ['shake', b.wet > 0.3 && !c.seated ? (rain > 0.1 ? 1.5 : 7) : 0], ['shiver', c.one && n.warm < 38 && !warm ? 5 : 0], ['warm', warm && c.one ? 6 : 0],
    ['yawn', tired ? (n.sleep < LOW ? 5 : 2.5) : dark ? 0.7 : 0.12], ['eyes', c.one && n.sleep < LOW ? 2.5 : 0],
    ['scratch', c.one ? (n.clean < LOW ? 3 : 1) : 0], ['paws', c.both ? (n.clean < 45 ? 2.2 : now - s.ate < HOUR / 2 ? 2.5 : 0.8) : 0],
    ['tail', c.both && !(s.activity.kind === 'rest' && s.activity.on) ? (c.seated ? 1.1 : 0.5) : 0], ['flower', flowers ? 5 : 0], ['sniff', c.low ? 0.4 : 1.1],
    ['around', c.low ? 0.6 : 1.4], ['sky', !out ? 0 : snowfall(now, s) > 0.05 ? 4 : rain > 0.05 ? 0.8 : dark ? 1.8 : 0.7], ['rain', rain > 0.1 ? 3 : 0],
    ['hum', c.glad ? 2.4 : 0], ['sigh', c.low ? 3 : n.calm < LOW ? 1.5 : 0.1],
  ]
}

const BLOCK = 12_500
const still = (key = 0): Pose => ({ act: null, key, k: 0, arms: 0, to: {}, add: {}, hips: [0, 0, 0], jaw: 0, lids: 0 })

/** How the window shows him: he sits under a low roof, or he lies on his belly. Then he does only what there is room for, and on his belly his paws stay where they are. */
export type Low = 'sits' | 'lies'
const TALL = new Set<Act>(['stretch', 'shake', 'flower']), LYING = new Set<Act>(['yawn', 'sniff', 'around', 'sigh', 'hum'])
/** The small act of this moment, if there is one. */
function small(s: State, now: number, lowly?: Low): { pose: Pose; face: boolean } {
  const a = s.activity, none = { pose: still(), face: false }
  if (a.kind !== 'idle' && a.kind !== 'rest') return none
  const from = a.start ?? now - 60_000, sit = sitsAt(s, now), paws = !s.built.some(b => b.held), both = paws && !s.holding
  const run = (act: Act, at: number, id: number, c: Now) => {
    const { long: [min, max], face, run } = ACTS[act], pace = c.low ? 1.3 : c.glad ? 0.9 : 1, long = min + (max - min) * chance(id, 53), q = (now - at) / 1000 / pace
    if (q < 0 || q > long) return none
    const pose = still(id * 64 + 2 * Object.keys(ACTS).indexOf(act) + (lowly === 'lies' ? 2 : 1)) // when he lies down in the middle of one, another one begins, and the old one goes away softly
    pose.act = act
    run(q, long, c, pose)
    pose.arms = face ? step(0.4, 1, pose.k) : pose.k // the head first, so that no paw goes through it
    return { pose, face: !!face }
  }
  const now_ = (at: number, id: number): Now => ({ at, seated: !!lowly || a.kind === 'rest' || at > sit, side: !both || chance(id, 54) < 0.5 ? 'L' : 'R', one: paws && lowly !== 'lies', both: both && lowly !== 'lies', low: s.mood.level < 42, glad: s.mood.level > 74, r: salt => chance(id, 60 + salt) })
  // The first thing after a sleep.
  const woke = s.woke + 3200
  if (a.kind === 'idle' && s.woke > s.born && Math.abs(from - s.woke) < 2000 && now < woke + 9000 && !lowly) return run('stretch', woke, seed(s.woke), now_(woke, seed(s.woke)))
  const n = Math.floor(now / BLOCK), id = n % 1e8, low = s.mood.level < 42
  if (chance(id, 51) > (low ? 0.5 : s.mood.level > 74 ? 0.75 : 0.64)) return none
  const c = now_(n * BLOCK, id), list = choices(s, now, c).map(([act, k]): [Act, number] => [act, (lowly && TALL.has(act)) || (lowly === 'lies' && !LYING.has(act)) ? 0 : k])
  /** The same act does not come twice in a row. */
  const pick = (id: number, not?: Act) => {
    const some = list.filter(l => l[0] !== not), all = some.reduce((x, l) => x + l[1], 0)
    let k = chance(id, 52) * all
    return some.find(l => (k -= l[1]) < 0)?.[0] ?? 'around'
  }
  const act = pick(id, pick(id - 1)), long = ACTS[act].long[1] * (c.low ? 1.3 : 1) * 1000, at = n * BLOCK + 200 + chance(id, 55) * Math.max(0, BLOCK - long - 400)
  if (at < from + (a.kind === 'rest' ? 3000 : 1600) || (at < sit + 2600 && at + long > sit - 300) || (a.kind === 'rest' && at + long > a.until - 1200)) return none
  c.at = at; c.seated = !!lowly || a.kind === 'rest' || at > sit
  return run(act, at, id, c)
}

/** From one direction to the next, with a rest at each. */
function gazeAt(s: State, now: number) {
  const LONG = 4300, n = Math.floor(now / LONG), low = s.mood.level < 42, wide = low ? 0.35 : s.mood.level > 74 ? 0.85 : 0.65
  const to = (n: number): [number, number] => { let i = n % 1e8; for (let j = 0; j < 3 && chance(i, 71) < 0.35; j++) i--; const y = chance(i, 72) * 2 - 1; return [wide * y * Math.abs(y) ** 0.4, (chance(i, 73) - 0.55) * 0.3 + (low ? 0.14 : 0)] }
  const [a, b] = to(n - 1), [c, d] = to(n), at = 300 + chance(n % 1e8, 74) * 2600, q = now - n * LONG - at, k = step(0, 260 + 260 * Math.abs(c - a), q)
  return { yaw: mix(a, c, k), pitch: mix(b, d, k), blink: Math.abs(c - a) > 0.45 && q > 40 && q < 170 ? 1 : 0 }
}

/** Where the weight is: on one leg, then on the other. */
function leanAt(now: number) {
  const LONG = 17_000, n = Math.floor(now / LONG), to = (n: number) => { const c = chance(n % 1e8, 76); return c < 0.35 ? -0.6 - c : c > 0.65 ? c : 0 }
  return mix(to(n - 1), to(n), step(0, 1300, now - n * LONG - chance(n % 1e8, 77) * 12_000))
}

function earAt(s: State, now: number, side: Side, e: { back: number; out: number; busy: number; yaw: number }): Ear {
  const LONG = side === 'L' ? 3700 : 4600, n = Math.floor(now / LONG), id = (n % 1e8) * 2 + (side === 'L' ? 1 : 0), often = rainAt(now, s) > 0.1 ? 0.6 : 0.28
  const q = now - n * LONG - 200 - chance(id, 82) * (LONG - 900), flick = chance(id, 81) < often ? bump(q, 190, 70, 110) + 0.7 * bump(q - 230, 190, 70, 110) * (chance(id, 83) < 0.4 ? 1 : 0) : 0
  const to = side === 'L' ? e.yaw : -e.yaw // the ear on that side turns out, the other one forward
  return { back: e.back + 0.42 * flick * (1 - e.busy), out: e.out + e.busy * clamp(to * 0.55, -0.25, 0.7) }
}

const TALKED = 6 * 60_000
/** An animal near him that he looks at: where its head is, and how much it holds his eyes, 0 to 1. */
export type Seen = { x: number; y: number; z: number; k: number }
/** Everything the body does by itself at this moment. */
export function moves(s: State, now: number, me: { x: number; y: number; z: number; heading: number; low?: Low; sees?: readonly Seen[] } = poseAt(s, now)): Moves {
  const a = s.activity, asleep = a.kind === 'sleep', away = asleep || a.kind === 'toilet', low = clamp((50 - s.mood.level) / 35)
  const said = s.said, heard = s.heard.at(-1) ?? -Infinity, before = s.heard.at(-2) ?? -Infinity
  // A voice: he looks to the window. When he speaks he looks at the one he speaks to.
  const speaks = said && !said.song && !away ? clamp(said.text.length * 65, 1500, 9000) : 0, q = said ? now - said.at : Infinity
  const voice = away ? 0 : bump((now - heard - 180) / 1000, 9, 0.4, 1.1), to = said && said.at - heard < TALKED && said.at >= heard
  const speech = speaks ? bump(q / 1000 + 0.2, speaks / 1000 + 1.2, 0.5, 0.8) : 0
  let window = to ? Math.max(voice, speech) : voice
  // All things that happen now, and one direction made of them.
  let sum = 0, yaw = 0, pitch = 0, most = 0, jolt = 0
  const turn = (e: Pick<Event, 'x' | 'y' | 'z'>, k: number) => {
    const d = Math.hypot(e.x - me.x, e.z - me.z), side = wrap(Math.atan2(e.x - me.x, e.z - me.z) - me.heading)
    sum += k; most = Math.max(most, k)
    yaw += k * reach(side, 1.55); pitch += k * clamp(Math.atan2(me.y + EYES - e.y, Math.max(0.4, d)), -0.65, 0.6)
  }
  if (!away) {
    for (const e of events(s, now, me)) {
      const d = Math.hypot(e.x - me.x, e.z - me.z), side = Math.abs(wrap(Math.atan2(e.x - me.x, e.z - me.z) - me.heading))
      const k = e.k * step(0.4, 1.4, d) * Math.max(near(d, e.loud), near(d, 8) * (1 - step(1.7, 2.2, side))) * bump((now - e.at) / 1000, e.hold + 1, 0.5, 0.8)
      if (k > 0.001) turn(e, k)
    }
    for (const e of me.sees ?? []) turn(e, e.k * (1 - speech))
    if (speech && !to) { const g = hogAt(s.wild.hog, now, s.built), d = Math.hypot(g.x - me.x, g.z - me.z); if (g.does !== 'den' && d < 4) turn(g, speech * near(d, 4)) }
    // What comes suddenly out of the quiet goes through the whole body.
    const shock = (at: number, much: number) => { const q = (now - at) / 1000; if (q > 0 && q < 1.5) jolt = Math.max(jolt, much * step(0, 0.13, q) * (1 - step(0.2, 1.4, q))) }
    const nerves = s.body.calm < 45 ? 1.4 : 1
    if (heard - before > 5 * 60_000) shock(heard + 90, 0.5 * nerves)
    for (const f of fell(s.taken, now)) { const d = Math.hypot(f.x - me.x, f.z - me.z); if (d < 4) shock(f.at, (1 - d / 6) * 0.9 * nerves * (1 - indoors(s, me.x, me.z))) }
    for (const f of Object.values(s.wild.flushed)) if (now > f[1] && now < f[1] + 1500 && a.kind !== 'walk') shock(f[1], 0.4)
    jolt = Math.min(1, jolt)
  }
  const over = Math.max(1, sum), look = { yaw: yaw / over, pitch: pitch / over, k: Math.min(1, most) * (1 - window) }
  if (sum > 0 && sum < 1) { look.yaw = yaw / sum; look.pitch = pitch / sum }
  const { pose, face } = small(s, now, me.low), busy = Math.max(look.k, window)
  if (face) { pose.k *= 1 - busy; pose.arms *= 1 - busy; pose.jaw *= 1 - busy; pose.lids *= 1 - busy } // he stops and looks
  const { blink, ...gaze } = gazeAt(s, now), calm = 1 - 0.8 * (pose.add.head ? pose.k : 0) // the eyes do not wander while the head has something to do
  gaze.yaw *= calm; gaze.pitch *= calm
  const ear = { back: 0.28 * low + 0.75 * jolt + (rainAt(now, s) > 0.1 ? 0.15 : 0), out: 0.15 * low, busy: asleep ? 0 : busy, yaw: look.k > window ? look.yaw : 0 }
  if (asleep && now - heard < 1500) ear.back += 0.4 * bump((now - heard - 200) / 1000, 0.7, 0.1, 0.4) // it hears in its sleep
  return {
    pose, look, window, gaze, lean: a.kind === 'idle' ? leanAt(now) : 0, jolt, ears: { L: earAt(s, now, 'L', ear), R: earAt(s, now, 'R', ear) }, blink,
    talk: speaks && q > 0 && q < speaks ? bump(q, speaks, 150, 250) * (0.5 + 0.5 * Math.sin(q / 52)) * (0.35 + 0.65 * step(-0.6, 0.4, Math.sin(q / 190) + 0.6 * Math.sin(q / 83))) : 0,
  }
}
