/** Water in a cup that he found: how much is in it, how warm it is, and what a while beside a fire, in the rain or in the frost makes of it. Only with "cup". The server and the tests use the same steps. */
import { looksLike } from './finds.ts'

/** water: 0 to 1, up to the chip in its rim. heat: degrees of it, and below zero it is ice. */
export type Filled = { water: number; heat: number }
/** What a window gets: how much is in each cup, if it steams and if it is ice. */
export type CupShown = Record<string, { water: number; steams?: true; ice?: true }>
/** What is round it. fire: 0 to 1, how near it stands to one that burns. rain: 0 to 1, what falls into it. frost: ice lies on the lakes. */
export type Air = { fire: number; rain: number; air: number; frost: boolean }

export const STEAMS = 75, HOT = 55, WARM = 32, NONE = 0.03
const HOTTEST = 100, GLOW = 135, HEATS = 1.7, COOLS = 1.6 // degrees, the heat of the fire at its place, and how fast in one hour
const BOILS = 0.62, DRIES = 0.006, POURS = 0.9, STEP = 1 / 12 // of a full cup in one hour: over the fire, in the air, and in the rain as in a stone basin

export const isCup = (id: string): boolean => looksLike(id).id === 'cup'
/** The same cup after so many hours. */
export function after(c: Filled, a: Air, hours: number): Filled {
  let { water, heat } = c
  for (let left = hours; left > 1e-9; left -= STEP) {
    const h = Math.min(STEP, left), to = a.fire > 0 ? a.air + (GLOW - a.air) * a.fire : a.frost ? Math.min(-4, a.air) : Math.max(1, a.air)
    heat = Math.min(HOTTEST, heat + (to - heat) * (1 - Math.exp(-(a.fire > 0 ? HEATS : COOLS) * h)))
    if (heat >= 0) water += h * (POURS * a.rain - (water > 0 ? DRIES + (heat > STEAMS ? BOILS * Math.min(1, (heat - STEAMS) / 20) : 0) : 0))
    water = Math.min(1, Math.max(0, water))
  }
  return { water, heat }
}

export type Much = 'none' | 'little' | 'half' | 'full'
export const much = (w: number): Much => (w < NONE ? 'none' : w < 0.3 ? 'little' : w < 0.75 ? 'half' : 'full')
export type Feel = 'ice' | 'cold' | 'warm' | 'steam'
export const feel = (c: Filled): Feel => (c.heat < 0 ? 'ice' : c.heat < WARM ? 'cold' : c.heat < STEAMS ? 'warm' : 'steam')
