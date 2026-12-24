/** Minds without a model, for the lab. They cost nothing. */
import type { Client } from '../src/server/mind.ts'
import type { World } from '../src/server/world.ts'
/** One use of a tool, as the model would give it. */
export type Move = { name: string; input: Record<string, unknown> }
/** A mind without a model. It gets the world to read, never to change, and gives the moves of one thought. */
export type Policy = (w: World, chance: () => number, n: number) => Move[]
export const POLICIES: Record<'walker' | 'homebody' | 'tinkerer' | 'replay', (o?: { from?: string }) => Policy> = { walker: () => { throw new Error('not built yet') }, homebody: () => { throw new Error('not built yet') }, tinkerer: () => { throw new Error('not built yet') }, replay: () => { throw new Error('not built yet') } }
/** A Client for Mind: each request gets the moves of the policy as tool_use blocks, with a usage of 0 tokens. */
export function scripted(world: () => World, policy: Policy, chance: () => number): Client { throw new Error('not built yet') }
