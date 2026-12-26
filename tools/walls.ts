/** node tools/walls.ts [names=yes]    what the workshop may read of a life, as wallsOf() in src/server/walls.ts gives it. It only reads, also while he lives.
 *  names=yes adds what he wanted to invent. A visitor can have told him such a name, so never give that list to an agent.
 *  DATA_DIR=<folder> chooses another life. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { inventionsIn } from '../src/server/inventions.ts'
import { load } from '../src/server/keep.ts'
import { LawBook } from '../src/server/lawbook.ts'
import { Matters } from '../src/server/matters.ts'
import { aheadOf } from '../src/server/time.ts'
import { wallsOf } from '../src/server/walls.ts'
import { dayNumber } from '../src/shared/clock.ts'
import type { State } from '../src/shared/state.ts'

const dir = process.env.DATA_DIR ?? join(import.meta.dirname, '../data'), args = process.argv.slice(2), stop = (why: string): never => { console.error(why); process.exit(1) }
if (args.some(a => a !== 'names=yes')) stop('I know only names=yes.')
if (!existsSync(join(dir, 'world.json'))) stop(`There is no life in ${dir}.`)
const s = load<Pick<State, 'born'> & Partial<Pick<State, 'died'>>>(join(dir, 'world.json'), { born: 0 }), { matter } = new Matters(dir)
console.log(JSON.stringify(wallsOf({ book: new LawBook(dir, matter), matter, inventions: inventionsIn(dir), day: dayNumber(s.born, s.died?.at ?? Date.now() + aheadOf(dir)), names: args.includes('names=yes') }), null, 1))
