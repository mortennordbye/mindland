/** npm run name <new name>    gives him another name. Stop the world first. */
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { load, put } from '../src/server/keep.ts'
import { Memory } from '../src/server/memory.ts'
import { keep, ready } from '../src/server/revisions.ts'
import { take, type Hold } from '../src/server/running.ts'
import { mustBeReady, refuseNewer } from '../src/server/upgrade.ts'
import { aheadOf } from '../src/server/time.ts'
import { cleanName, LONGEST_NAME } from '../src/server/speech.ts'

const dir = process.env.DATA_DIR ?? join(import.meta.dirname, '../data'), name = cleanName(process.argv.slice(2).join(' ')).slice(0, LONGEST_NAME).trim()
const stop = (why: string) => { console.error(why); process.exit(1) }
if (!name) stop('Use: npm run name <new name>')
// A running world would write the old name back.
if (!existsSync(join(dir, 'world.json'))) stop('There is no world here.')
let hold: Hold
try { refuseNewer(dir); hold = await take(dir, () => stop('Another world runs now.')) } catch (e) { stop(`${(e as Error).message}\nStop the world first.`) }
process.on('exit', () => hold.end())
try { ready(dir); mustBeReady(dir) } catch (e) { stop((e as Error).message) } // this program writes only its own form
const file = join(dir, 'world.json'), world = load<{ name?: string } | null>(file, null)
if (!world) stop('There is no world here.')
const old = world!.name
if (old === name) stop(`His name is ${name} already.`)
console.log('Kept', keep(dir, 'by-hand'))
put(file, JSON.stringify({ ...world, name }))
rmSync(join(dir, 'talk.json'), { force: true }) // the conversation in his head starts again, with the new name
// He remembers it as it was: the name came from others, he did not take it himself.
if (old) new Memory(dir).keep({ at: Date.now() + aheadOf(dir), text: `Your name was ${old} before. Now you are called ${name}.`, kind: 'happened', place: '', feeling: 'neither good nor bad', mood: 55, strength: 0.8 })
console.log(`His name is ${name} now.`)
process.exit(0)
