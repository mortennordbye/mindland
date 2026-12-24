/** The land for a new life: the one that waits in its folder (just new), the number in SEED, or a number by chance. A number without a fair start is refused. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homeland, type Homeland } from '../shared/terrain.ts'

export const LAND_FILE = 'land.json'
const found = new Map<number, Homeland>() // the search for a fair start takes a second or two
/** Throws when the number has no fair start. */
export function landOf(seed: number): Homeland {
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) throw new Error(`The number of a world is a whole number from 0 to 2147483647, and not "${seed}".`)
  let h = found.get(seed)
  if (!h) { h = homeland(seed); found.set(seed, h = { ...h, from: [h.from[0] + 0, h.from[1] + 0], clear: [] }) } // no -0: it would not stay the same in a file
  return structuredClone(h)
}
export const anyNumber = () => 1 + Math.floor(Math.random() * 999_999)
export function newLand(dir: string, seed = process.env.SEED): Homeland {
  try { return JSON.parse(readFileSync(join(dir, LAND_FILE), 'utf8')) as Homeland } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e }
  if (seed) return landOf(Number(seed))
  for (let i = 0; ; i++) try { return landOf(anyNumber()) } catch (e) { if (i > 30) throw e }
}
