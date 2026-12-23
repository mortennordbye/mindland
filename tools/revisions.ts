/** npm run revisions                 shows all revisions
 *  npm run revisions keep            keeps one now, for ever
 *  npm run revisions restore <name>  puts one back. Stop the world first.
 *  npm run revisions prepare-backup [folder]  says once that the folder, or BACKUP_DIR, is the right place for the second copy. Without it nothing is copied, because a disk that is not there looks like an empty folder
 *  npm run revisions copy            brings the second copy (BACKUP_DIR) up to date now
 *  npm run revisions right-clock     when a start says that he lived in a time after now, and the clock is right now: his times come back to now. Stop the world first
 *  npm run revisions this-one        when a start says that there are two ways of his life: the one in this folder is his. Stop the world first
 *  "from backup" at the end takes the second copy, and "from <folder>" takes the copy in that folder:
 *    npm run revisions list from backup
 *    npm run revisions restore newest from /Volumes/disk/kaare     also on a new computer, where the data folder is empty */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { copy, heal, keep, list, prepare, read, restore, rightClock, thisOne, type Revision } from '../src/server/revisions.ts'
import { take } from '../src/server/running.ts'
import { VERSION, versionOf } from '../src/server/upgrade.ts'

const dir = process.env.DATA_DIR ?? join(import.meta.dirname, '../data')
const args = process.argv.slice(2), at = args.indexOf('from'), stop = (why: string): never => { console.error(why); process.exit(1) }
const [what = 'list', name = ''] = at < 0 ? args : args.slice(0, at), backup = process.env.BACKUP_DIR, given = at < 0 ? dir : args[at + 1]
if (!given || args.length > at + 2 && at >= 0 || (at >= 0 && !['list', 'restore'].includes(what))) stop('Use: list from <folder>, or restore <name> from <folder>. "backup" is the folder in BACKUP_DIR.')
const from = given === 'backup' ? backup ?? stop('BACKUP_DIR is not set.') : given!
if (from !== dir && !existsSync(from)) stop(`There is no folder ${from}.`)
/** A running world would write its own state over the new one. */
const alone = async () => { const hold = await take(dir, () => stop('Another world runs now.')).catch((e: Error) => stop(`${e.message}\nStop it first.`)); process.on('exit', () => hold.end()) }
const tell = (f: () => string) => { try { console.log(f()) } catch (e) { stop((e as Error).message) } }
if (what === 'list') {
  const all = list(from)
  if (!all.length) console.log(`There are no revisions in ${from}.`)
  for (const e of all) {
    let r: Revision
    try { r = read(from, e.name) } catch { console.log(`${e.name}\n  This one is broken.`); continue }
    const w = JSON.parse(r.files['world.json']!) as { diary: unknown[]; version?: number }, m = JSON.parse(r.files['memory.json'] ?? '{}') as { moments?: unknown[]; selves?: { text: string }[] }
    console.log(`${e.name}\n  Version ${versionOf(w)}${versionOf(w) > VERSION ? ' (newer than this program)' : ''}, ${m.moments?.length ?? 0} memories, ${w.diary.length + (r.files['diary-old.jsonl'] ?? '').split('\n').filter(Boolean).length} diary pages. ${m.selves?.at(-1)?.text.slice(0, 120) ?? ''}`)
  }
} else if (what === 'keep') tell(() => `Kept ${keep(dir, 'by-hand')}`)
else if (what === 'copy') await copy(dir, backup ?? stop('BACKUP_DIR is not set.')).then(n => console.log(n ? `Copied ${n}. The second copy is up to date.` : 'The second copy is up to date.'), e => stop((e as Error).message))
else if (what === 'restore' && name) {
  await alone()
  const old = name === 'newest' ? list(from).at(-1)?.name ?? stop(`There are no revisions in ${from}.`) : name
  tell(() => `${old} is back in ${dir}. The files from before, if there were any, are in ${restore(dir, old, Date.now(), from)}`)
  process.exit(0)
} else if (what === 'prepare-backup') {
  const to = name || (backup ?? stop('Name the folder, or set BACKUP_DIR.'))
  try { prepare(to) } catch (e) { stop(`${to} cannot be used: ${(e as Error).message}`) }
  console.log(`${to} is the place of the second copy now.`)
} else if (what === 'this-one') {
  await alone()
  await thisOne(dir, backup ?? stop('BACKUP_DIR is not set.')).then(n => console.log(`The life in ${dir} goes on. Its newest copy is ${n}, also in the second copy.`), e => stop((e as Error).message))
  process.exit(0)
} else if (what === 'heal') { await alone(); tell(() => heal(dir, Date.now(), backup) ?? 'Nothing is broken.'); process.exit(0)
} else if (what === 'right-clock') { await alone(); tell(() => rightClock(dir) ?? 'His times are not after now. Nothing was changed.'); process.exit(0) }
else { console.error('Use: list, keep, restore <name>, copy, prepare-backup [folder], this-one, right-clock or heal'); process.exit(1) }
