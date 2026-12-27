/** What he gets where no form of craft.ts is at work: from a tree, from a fire, and out of the air. The numbers stand here one time, for his work in the world and for the page that tells a visitor how things are made. */
import type { Have } from './craft.ts'

/** Small sharp ones, each as good as the other. */
export const EDGES = ['sharp stone', 'old knife', 'axe head']
type Got = { hours: number; good: Have }
/** Thin dead branches that his bare paws break off. */
export const DEAD: Got = { hours: 0.5, good: { stick: 3 } }
/** The bark of a birch comes off in thin sheets, also without an edge. */
export const PEEL: Got = { hours: 0.5, good: { bark: 2 } }
/** One go at the low branches of a tree, or at its bark: with a stone axe, and with a small edge. */
export const BRANCHES: Record<'axe' | 'edge', Got> = { axe: { hours: 1.5, good: { pole: 3, log: 1 } }, edge: { hours: 1.8, good: { pole: 1, stick: 4 } } }
export const BARK: Record<'axe' | 'edge', Got> = { axe: { hours: 0.7, good: { bark: 5 } }, edge: { hours: 0.7, good: { bark: 4 } } }
/** Hours over the fire and for each piece, and for a pot of food. */
export const COOKS = { one: 0.3, each: 0.05, pot: 0.7 }
/** The same for food that dries, in the smoke of a fire and in the sun. */
export const AIR = { smoke: 0.5, sun: 0.9, each: 0.04 }
/** A pot of clay: its hours in the air and in the fire, and how often it comes out of the fire whole. */
export const CLAY = { dries: 1, burns: 1.2, luck: { 'soft pot': 0.45, 'dry pot': 0.9 } }
/** Hours to light a fire, and for a try that did not work. */
export const LIGHT = { lit: 0.3, tried: 0.4 }
/** A fire that got wood for more hours than this leaves so many pieces of charcoal, and never more than the most. */
export const COAL = { from: 0.8, each: 2, most: 6 }
/** Metres: a hole that is not so deep takes no lid, so it is no cold pit. */
export const DEEP = 0.28
/** How often it goes well, 0 to 1. fit: how good the material is. small: he has only a small edge for it. Only what splits can go wrong. */
export const sure = (what: string, fit: number, small: boolean, skill: number) => (what === 'sharp stone' || what === 'board' ? 0.2 + 0.6 * fit * (small ? 0.6 : 1) + 0.3 * skill : 1)
