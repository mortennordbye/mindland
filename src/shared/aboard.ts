/** How his body moves on the water: he stands and pushes with the pole, sits and pulls the paddle, pulls with his paws, holds a log in the water, or sits still and fishes. It follows from the state and the time, like all of work.ts. */
import { WATER } from './land.ts'
import { outOf } from './made.ts'
import { poseAt, type State } from './state.ts'
import type { Doing, V3 } from './work.ts'

const soft = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }, mix = (a: number, b: number, k: number) => a + (b - a) * k
const fishes = (s: State) => { const a = s.activity; return a.kind === 'try' && a.then.skill === 'fishing' }
export const POLE = 1.95, PADDLE_LONG = 1.15
/** Where the middle of the wood is, seen from him: metres to his left and in front of him. turn: how it lies to the way that he looks. */
export function woodAt(s: State, kind: 'logs' | 'boat', n: number): { side: number; ahead: number; turn: number } {
  const a = s.activity, by = a.kind === 'walk' ? a.trip?.by : undefined
  if (by === 'log') return { side: 0, ahead: 0.36, turn: Math.PI / 2 }
  if (kind === 'boat') return { side: 0, ahead: fishes(s) ? 0.1 : 0.2, turn: 0 }
  if (n < 3) return { side: 0, ahead: 0, turn: 0 }
  if (by === 'paws' || fishes(s)) return { side: 0, ahead: -0.62, turn: 0 }
  return { side: -(n * 0.21) / 2 + 0.3, ahead: 0.42, turn: 0 }
}
export function aboard(s: State, now: number): Doing | null {
  const a = s.activity, { x, y, z, heading: turn } = poseAt(s, now), t = Math.max(0, now - ('start' in a && a.start ? a.start : 0)) / 1000, c = Math.cos(turn), d = Math.sin(turn), water = WATER - y
  const to = ([u, h, v]: V3): V3 => { const [p, q] = outOf({ x, z, turn }, u, v); return [p, y + h, q] }, way = ([u, h, v]: V3): V3 => [u * c + v * d, h, v * c - u * d]
  const body = (kind: Doing['kind'], more: Partial<Doing>, L: V3 | undefined, R: V3 | undefined, holds: Doing['holds'] = {}): Doing => ({ kind, x, z, heading: turn, lean: 0, yaw: 0, crouch: 0, look: 0, ...more, L: { at: to(L ?? [0.2, 0.3, 0.1]), k: L ? 1 : 0, close: 0.9, elbow: [1, -0.4, -0.3], palm: [-0.8, -0.2, 0.3] }, R: { at: to(R ?? [-0.2, 0.3, 0.1]), k: R ? 1 : 0, close: 0.9, elbow: [0.8, -0.4, -0.3], palm: [-0.8, -0.2, 0.3] }, holds })
  const by = a.kind === 'walk' ? a.trip?.by : undefined
  if (by === 'pole' || (a.kind === 'idle' && s.carry.pole)) {
    // The foot of the pole stays where it stands on the ground of the lake, and he goes on past it. Then he lifts it out and sets it in front of him again.
    const q = by ? (t % 5.2) / 5.2 : 0.12, push = soft(q, 0.12, 0.66), lift = soft(q, 0.68, 0.8) * (1 - soft(q, 0.9, 1)), fore = q > 0.68 ? 1 - soft(q, 0.74, 0.98) : push
    const foot: V3 = [mix(0.4, 0.46, fore), water - 0.72 + 0.62 * lift, mix(0.42, -0.5, fore)], hand: V3 = [0.27, 0.64 - 0.05 * fore + 0.12 * lift, mix(0.34, 0.12, fore)], l = Math.hypot(hand[0] - foot[0], hand[1] - foot[1], hand[2] - foot[2]), u = foot.map((v, i) => (hand[i]! - v) / l) as V3, at = (k: number): V3 => foot.map((v, i) => v + u[i]! * k) as V3
    return body('brace', { lean: by ? 0.1 + 0.28 * push * (1 - lift) : 0.03, yaw: 0.35, crouch: by ? 0.02 + 0.05 * push * (1 - lift) : 0, look: -0.05 }, at(l + 0.12), at(l - 0.13), { long: { of: 'pole', from: to(foot), to: to(at(POLE)), thick: 0.022 } })
  }
  if (by === 'paddle') {
    const E = 2.6, i = Math.floor(t / E), q = (t % E) / E, both = !s.afloat?.wide, side = !both || i % 4 < 2 ? 1 : -1, over = both && i % 2 && q > 0.8 ? soft(q, 0.8, 1) : 0, now_ = mix(side, -side, over), pull = soft(q, 0.12, 0.6), out = soft(q, 0.6, 0.72) * (1 - soft(q, 0.94, 1.06)), z0 = q > 0.6 ? mix(-0.12, 0.62, soft(q, 0.66, 0.98)) : mix(0.62, -0.12, pull)
    const tip: V3 = [0.47 * now_, water - 0.24 + 0.34 * Math.max(out, 1 - soft(q, 0, 0.12)) + 0.2 * over, z0], high: V3 = [0.02 * now_, 0.62 + 0.06 * out, 0.34 + 0.06 * (z0 - 0.2)], l = Math.hypot(...high.map((v, i) => v - tip[i]!)), u = tip.map((v, i) => (high[i]! - v) / l) as V3, at = (k: number): V3 => tip.map((v, i) => v + u[i]! * k) as V3, top = at(PADDLE_LONG * 0.93), low = at(PADDLE_LONG * 0.55)
    return body('brace', { sit: true, lean: 0.24 + 0.22 * (1 - pull) * (1 - out), yaw: 0.3 * now_ * (0.5 - pull), look: -0.1 }, now_ > 0 ? low : top, now_ > 0 ? top : low, { long: { of: 'paddle', from: to(tip), to: to(at(PADDLE_LONG)), thick: 0.016 } })
  }
  if (by === 'paws') {
    const paw = (off: number): V3 => { const q = (t / 2.4 + off) % 1, pull = soft(q, 0.1, 0.6), lift = soft(q, 0.6, 0.75) * (1 - soft(q, 0.95, 1.1)); return [(off ? -1 : 1) * (0.17 + 0.1 * pull), water - 0.02 + 0.2 * lift, q > 0.6 ? mix(0.28, 0.52, soft(q, 0.65, 1)) : mix(0.52, 0.28, pull)] }
    return body('gather', { sit: true, lean: 0.95, look: -0.55 }, paw(0), paw(0.5))
  }
  if (by === 'log') return body('gather', { lean: 0.5, crouch: 0.02 + 0.02 * Math.sin(t * 5), look: -0.45, yaw: 0.05 * Math.sin(t * 2.5) }, [0.24, water + 0.08, 0.42], [-0.24, water + 0.08, 0.42])
  if (fishes(s)) {
    const q = t % 11, strike = soft(q, 8.2, 8.4) * (1 - soft(q, 8.8, 9.8)), spear = !!s.carry.spear
    if (!spear) return body('gather', { sit: true, lean: 0.55 + 0.35 * strike, look: 0.1 }, [0.14, mix(0.12, water - 0.06, strike), mix(0.34, 0.46, strike)], [-0.12, mix(0.16, water - 0.04, strike), mix(0.32, 0.48, strike)])
    const u: V3 = [-0.1, -0.72, 0.68], hand: V3 = [-0.2, 0.46 - 0.16 * strike, 0.3 + 0.16 * strike], l = Math.hypot(...u), at = (k: number): V3 => hand.map((v, i) => v + u[i]! * (k / l)) as V3
    return body('gather', { sit: true, lean: 0.36 + 0.2 * strike, look: 0.16, yaw: -0.12 }, at(0.22), hand, { tool: { what: 'spear', at: to(at(-0.42)), way: way(u) } })
  }
  return null
}
