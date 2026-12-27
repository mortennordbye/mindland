/**
 * The animals of "pets": several of a kind, each one a being of its own. This is what the page gets of them (View.next.pets), and where each one is.
 * As with all animals here no position is sent: a being has a way that it goes and what it does at the end of it, so every window, his own eyes and the look back in time show the same.
 * The mind of each one is on the server: src/server/pets.ts.
 *
 * For the page:
 * - `next.pets` is not there when the switch is off, and then nothing of this is drawn. Else draw each of `next.pets.all`, by its `id`: one that is gone from the list is gone from the land.
 * - `beingAt(b, now, state)` gives place, height, heading and pose for each frame. `walked` (metres) drives the legs, so that no foot slides.
 * - An old animal (hedgehog, squirrel, fox, mouse, magpie) is in this list only from the day when it has chosen him. `out()` and the hedgehog of `state.wild` do not show it then, so nobody is drawn twice.
 */
import { height, WATER, type Pt } from './land.ts'
import { poseAt, SPEED, type State } from './state.ts'

/** The new kinds. */
export const NEWCOMERS = ['dog', 'cat', 'hen', 'pig', 'cow', 'horse'] as const
/** The old ones, that can choose him too. */
export const OLD_ONES = ['hedgehog', 'squirrel', 'fox', 'mouse', 'magpie'] as const
export const KINDS = [...NEWCOMERS, ...OLD_ONES] as const
export type Kind = (typeof KINDS)[number]

/**
 * What it does when it stands at the end of its way.
 * stand: still, head up. look: still, its head turns to him or to a sound. eat: head at the ground, or a hen that pecks. sit: a dog or a cat on its haunches, a hen down on its feathers.
 * lie: down, head up, eyes open. sleep: down, curled up or flat, eyes closed. stroked: it holds still under his paw, eyes half closed, and leans to him. carried: it lies in his arms.
 */
export type Rests = 'stand' | 'look' | 'eat' | 'sit' | 'lie' | 'sleep' | 'stroked' | 'carried'
export type Does = 'walk' | 'run' | 'fly' | Rests

export type BeingShown = {
  id: string // stays the same for its whole life: "dog.1", "hen.3"
  kind: Kind
  look: number // which coat or plumage, a whole number from 0 to LOOKS[kind] - 1. It never changes
  size: number // 1 is grown up. A young one begins at about 0.45 and grows day by day
  grey: number // 0 until its last years, and then up to 1: pale hairs round the mouth, and slow
  thin: number // 0 is well fed. From about 0.5 its ribs show, 1 is the worst
  cold?: true // it shivers
  his?: true // it has chosen him
  name?: string // the name that he gave it
  path: Pt[]; start: number; pace: number // it goes this way from "start" on, so many metres each second. "start" can be a moment ahead: until then it stands at the first point
  up?: true // it goes through the air and not over the ground (only a magpie)
  then: Rests; turn?: number // what it does at the end of the way, and to which side it looks there. Without turn: the way it came
}
export type PetsShown = { all: BeingShown[] }

/** So many looks has each kind. */
export const LOOKS: Record<Kind, number> = { dog: 4, cat: 4, hen: 3, pig: 2, cow: 3, horse: 3, hedgehog: 1, squirrel: 1, fox: 1, mouse: 1, magpie: 1 }
/** The first look of each in plain words, for him and for whoever makes the models. */
export const COATS: Record<Kind, readonly string[]> = {
  dog: ['brown with a white chest', 'black with brown legs', 'grey and shaggy', 'yellow with one dark ear'], cat: ['grey with dark stripes', 'black with white paws', 'orange with darker stripes', 'white with dark spots'],
  hen: ['brown', 'white', 'black with a green shine'], pig: ['pink with some dark spots', 'dark brown with stiff hair'], cow: ['brown with a white face', 'black and white', 'pale grey'], horse: ['brown with a black mane', 'pale yellow with a white mane', 'dark grey'],
  hedgehog: ['brown'], squirrel: ['red-brown'], fox: ['red'], mouse: ['brown'], magpie: ['black and white'],
}
/** Metres from the ground to its back when it is grown up, and metres from its nose to the root of its tail. The eyes of Kåre are at 1.17. */
export const BODY: Record<Kind, readonly [high: number, long: number]> = {
  dog: [0.5, 0.8], cat: [0.26, 0.46], hen: [0.3, 0.32], pig: [0.6, 1.05], cow: [1.2, 2], horse: [1.35, 2.1], hedgehog: [0.13, 0.22], squirrel: [0.13, 0.21], fox: [0.36, 0.65], mouse: [0.04, 0.08], magpie: [0.18, 0.25],
}
/** Metres each second: from here on it runs. */
export const RUNS: Record<Kind, number> = { dog: 1.7, cat: 1.4, hen: 0.9, pig: 1.5, cow: 1.8, horse: 2.4, hedgehog: 0.45, squirrel: 1.6, fox: 1.6, mouse: 1.2, magpie: 9 }

const long = (p: readonly Pt[]) => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1]), 0)
/** When it is at the end of its way. */
export const arrives = (b: Pick<BeingShown, 'path' | 'start' | 'pace'>) => b.start + (long(b.path) / b.pace) * 1000
/** So low its feet can be. In shallow water it stands on the bed, and the water goes round its legs. Where it is deeper, its body is over the water. */
export const lowest = (kind: Kind, size = 1): number => WATER - Math.max(0.07, 0.45 * BODY[kind][0] * size)
/** y: the ground under its feet, or the height in the air. pitch: only in the air. walked: metres since the start of this way. */
export type BeingPose = { x: number; y: number; z: number; heading: number; pitch: number; walked: number; does: Does }
export function beingAt(b: Pick<BeingShown, 'kind' | 'path' | 'start' | 'pace' | 'up' | 'then' | 'turn'> & { size?: number }, now: number, s: State): BeingPose {
  if (b.then === 'carried') { // in his arms, before his chest, and it looks to his left
    const p = poseAt(s, now)
    return { x: p.x + Math.sin(p.heading) * 0.3, y: p.y + 0.68, z: p.z + Math.cos(p.heading) * 0.3, heading: p.heading + Math.PI / 2, pitch: 0, walked: 0, does: 'carried' }
  }
  const last = b.path.at(-1)!, first = b.path[0]!, end = arrives(b)
  if (b.up && now >= b.start && now < end) {
    const k = (now - b.start) / Math.max(1, end - b.start), dx = last[0] - first[0], dz = last[1] - first[1], d = Math.hypot(dx, dz) || 1, lift = Math.min(2.4, d * 0.15), from = height(...first), dy = height(...last) - from, x = first[0] + dx * k, z = first[1] + dz * k
    return { x, y: Math.max(from + dy * k + lift * 4 * k * (1 - k), height(x, z)), z, heading: Math.atan2(dx, dz), pitch: Math.atan2(dy + lift * 4 * (1 - 2 * k), d) * 0.6, walked: 0, does: 'fly' }
  }
  // The way along a path is the same for him and for them.
  const p = poseAt({ x: 0, z: 0, heading: 0, built: s.built, activity: { kind: 'walk', path: b.path, start: b.start, to: '', tempo: b.pace / SPEED } } as unknown as State, now)
  let heading = p.heading
  if (now < b.start || now >= end) {
    if (now >= end && b.turn !== undefined) heading = b.turn
    else for (let i = b.path.length - 1; i > 0; i--) { const [c, d] = [b.path[i - 1]!, b.path[i]!]; if (Math.hypot(d[0] - c[0], d[1] - c[1]) > 1e-6) { heading = Math.atan2(d[0] - c[0], d[1] - c[1]); break } }
  }
  return { x: p.x, y: Math.max(p.y, lowest(b.kind, b.size)), z: p.z, heading, pitch: 0, walked: p.walked, does: now < b.start ? 'look' : p.moving ? (b.pace > RUNS[b.kind] ? 'run' : 'walk') : b.then }
}
