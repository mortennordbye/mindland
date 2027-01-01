/** For the tests: his world with his switches, on a clock of its own, and his acts as his mind does them. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TestContext } from 'node:test'
import { LAND } from './home.ts'
import { HIS } from './ways.ts'
import { World } from '../src/server/world.ts'
import { Acts } from '../src/server/acts.ts'
import { DAY, HOUR, MINUTE } from '../src/shared/clock.ts'
import type { Have } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { rainAt } from '../src/shared/seasons.ts'
import { allSeen } from '../src/shared/seen.ts'
import type { State } from '../src/shared/state.ts'
import { Virtual } from '../tools/virtual.ts'

/** A morning with no rain for hours, and an hour with much of it. */
export const DRY = (() => { let t = Date.UTC(2027, 3, 1) + 9 * HOUR; while ([0, 1, 2, 3, 4, 5].some(h => rainAt(t + h * HOUR, { born: t }))) t += DAY; return t })()
export const WET = (() => { let t = DRY; while ([0, 1, 2].some(h => rainAt(t + (h * HOUR) / 2, { born: DRY }) < 0.4)) t += HOUR / 2; return t })()

/** His world with his switches, on a clock of its own, and his acts as his mind does them. */
export function his(t: TestContext, now = DRY, also = '') {
  setGrow(growsIn(also ? `${HIS},${also}` : HIS))
  const dir = mkdtempSync(join(tmpdir(), 'ai-silent-')), clock = new Virtual(now), w = new World(dir, clock.now, clock)
  const s = new Proxy({} as State, { get: (_, k) => w.state[k as keyof State], set: (_, k, v) => { Object.assign(w.state, { [k]: v }); return true } }) // a walk makes a new state
  t.after(() => { w.stop(); setGrow([]); rmSync(dir, { recursive: true, force: true }) })
  w.mortal = false
  const well = () => { Object.assign(s, { woke: w.now(), relieved: w.now() }); s.body = { ...s.body, at: w.now(), food: 60, water: 80, warm: 75, health: 90, wet: 0, fear: 0, sick: 0 } }
  const stand = ([x, z]: readonly [number, number]) => { Object.assign(s, { x, z, activity: { kind: 'idle' } }); well() }
  const acts = new Acts({ world: w, memory: {} } as never, { here: () => ({}), told() {}, kept() {}, lived: () => undefined, planned() {}, means() {}, marks() {}, trouble(at: string, e: unknown) { assert.fail(`${at} ${e}`) } } as never)
  /** Does it, and waits until his body has ended it. */
  const act = async (name: string, input: Record<string, unknown>) => {
    let out: [string, boolean, boolean] | undefined
    const from = clock.now(), all = acts.near(name, { in_your_head: '', ...input }, () => {}).then(o => { out = o })
    await clock.run(clock.now() + HOUR, () => !!out); await all; await clock.run(clock.now() + 12 * HOUR, () => s.activity.kind === 'idle')
    return { says: out![0], minutes: ((clock.now() - from) / MINUTE) }
  }
  Object.assign(s, { born: DRY, seen: allSeen() }); stand([LAND.at[0], LAND.at[1]])
  return { w, s, dir, stand, act, acts, clock, well, holds: (has: Have) => { s.carry = Object.fromEntries(Object.entries(has).map(([k, n]) => [k, { n, old: 0, wet: 0 }])) } }
}
