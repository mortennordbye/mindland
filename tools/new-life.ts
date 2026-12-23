/** npm run new-life    After a death: lays the old life into the folder "archive", also in the second copy, so that the next start begins a new one.
 *  It refuses while he lives. Stop the world first. Only a person runs this: a new raccoon never comes by itself. When it was cut, run it again. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { layAway } from '../src/server/revisions.ts'
import { take } from '../src/server/running.ts'
import { LEAVING } from '../src/server/upgrade.ts'

const dir = process.env.DATA_DIR ?? join(import.meta.dirname, '../data'), stop = (why: string): never => { console.error(why); process.exit(1) }
if (!existsSync(join(dir, 'world.json')) && !existsSync(join(dir, LEAVING))) stop(`There is no life in ${dir}. The next start begins one.`)
const hold = await take(dir, () => stop('Another world runs now.')).catch((e: Error) => stop(`${e.message}\nStop it first.`))
process.on('exit', () => hold.end())
try { for (const place of layAway(dir, process.env.BACKUP_DIR || undefined)) console.log(`The old life is in ${place}`) } catch (e) { stop((e as Error).message) }
console.log('The next start begins a new life. It is somebody else, who knows nothing of the one before.')
process.exit(0)
