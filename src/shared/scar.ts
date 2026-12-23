/** What stays in him after he came back from death: a small fear near what killed him, without a reason that he knows. */
import { DAY } from './clock.ts'
import type { Body } from './body.ts'

/** at: when he came back. of: what he had died of. He is never told it, and no window gets it. */
export type Scar = { at: number; of: string }

const HALF = 10 * DAY, LEAST = 0.08 // his days until half of it is gone. Below the least it is over
/** How near his body is now to what killed him, 0 to 1. It begins before the real danger does. */
const NEAR: Record<string, (b: Body) => number> = {
  thirst: b => (35 - b.water) / 25, hunger: b => (35 - b.food) / 25, cold: b => (50 - b.warm) / 25,
  illness: b => (b.sick ? 1 : 2 * b.chill - 0.6), 'a wound': b => 4 * b.hurt,
}
/** The fear that comes up by itself, 0 to 1. */
export function dread(scars: readonly Scar[], b: Body, now: number): number {
  return Math.max(0, ...scars.map(({ at, of }) => {
    const left = 0.5 ** (Math.max(0, now - at) / HALF)
    return left < LEAST || !Object.hasOwn(NEAR, of) ? 0 : left * Math.min(1, Math.max(0, NEAR[of]!(b)))
  }))
}
