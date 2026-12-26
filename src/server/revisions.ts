import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync } from 'node:fs'
import { copyFile, mkdir, open as openFile, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'
import { cutLog } from './journal.ts'
import { folderToDisk, load, put, save as saveFile, unsaved } from './keep.ts'
import { AHEAD, setBack, wentBack } from './pause.ts'
import type { State } from '../shared/state.ts'
import { putBack } from './past.ts'
import { aheadIn, aheadOf, CLOCK } from './time.ts'
import { cleanName } from './speech.ts'
import { BACK, commit, draft, drop, finish, fits, giveUp, LEAVING, leaving, parts, type Files } from './upgrade.ts'

/** All that he is at one moment: his world, his memories and what he made, in one file that can be put back. at: the real time, as in all names and rules here. His own can be ahead of it: see time.ts. */
export type Revision = { at: number; why: string; files: Record<string, string> }
type Entry = { name: string; at: number; why: string; n: number } // n: a count that only grows, because a clock can be wrong

const DEATH = 'died.json'
const HOUR = 3_600_000, DAY = 24 * HOUR
const EVERY = 2 * HOUR
// Folders with one file for each day, which grow and are never written again. Too large for a revision, so only the second copy has them too.
const DAILY = ['past', 'journal']
// The log of the last two weeks, before it is packed by the day. It is no part of him, so no revision has it. The second copy has it as it is.
const LOG = 'journal.jsonl'
const folder = (dir: string) => join(dir, 'revisions')
const stamp = (at: number) => new Date(at).toISOString().replaceAll(':', '-')

const byAge = (a: Entry, b: Entry) => a.n - b.n || (a.name < b.name ? -1 : 1)
const entries = (names: string[]): Entry[] => names.flatMap(name => {
  const m = /^(\d{4}-\d\d-\d\dT)(\d\d)-(\d\d)-(\d\d\.\d{3}Z)_([a-z-]+?)(?:_(\d+))?\.json\.gz$/.exec(name)
  return m ? [{ name, at: Date.parse(`${m[1]}${m[2]}:${m[3]}:${m[4]}`), why: m[5]!, n: Number(m[6] ?? 0) }] : []
}).sort(byAge)
/** All of them, the oldest first. */
export const list = (dir: string): Entry[] => (existsSync(folder(dir)) ? entries(readdirSync(folder(dir))) : [])
export const read = (dir: string, name: string): Revision => open(readFileSync(join(folder(dir), name)))
function open(file: Buffer): Revision {
  const r = JSON.parse(gunzipSync(file).toString('utf8')) as Revision
  for (const [file, text] of Object.entries(r.files)) if (file.endsWith('.json')) JSON.parse(text)
  if (!r.files['world.json']) throw new Error('There is no world in this revision')
  return r
}

const filesOf = (dir: string) => Object.fromEntries(parts(dir).map(f => [f, readFileSync(join(dir, f), 'utf8')]))
const BEFORE = 'before-upgrade', CAME = 'came-back'
/** The copy before a new version. A start that fails again and again does not make more of them. */
export function keepBefore(dir: string): string {
  const last = list(dir).findLast(e => e.why === BEFORE)
  if (last) try { if (isDeepStrictEqual(read(dir, last.name).files, filesOf(dir))) return last.name } catch { /* a broken one does not count */ }
  return keep(dir, BEFORE)
}

/** Keeps a revision. It reads it again before it counts, and never keeps a broken one. */
export function keep(dir: string, why: string, now = Date.now(), from = dir): string {
  ready(dir)
  const files = filesOf(dir), to = folder(dir)
  for (const [f, text] of Object.entries(files)) if (f.endsWith('.json')) try { JSON.parse(text) } catch { throw new Error(`${f} is broken`) }
  mkdirSync(to, { recursive: true })
  for (const f of readdirSync(to)) if (f.endsWith('.tmp')) rmSync(join(to, f), { force: true }) // half of a copy that was cut
  const { name, data } = pack(dir, why, now, files, from), path = join(to, name), size = Object.values(files).reduce((n, t) => n + Buffer.byteLength(t), 0)
  // His own files come first: he needs room to be saved, and a copy must never take the last of it.
  const disk = statfsSync(dir), free = disk.bavail * disk.bsize, room = data.length + 2 * size + ROOM
  if (free < room) throw new Error(`The disk has only ${mb(free)} MB free, and a copy needs ${mb(room)} MB, so that there is still room for his world`)
  try { put(path, data); read(dir, name) } catch (e) { for (const f of [path, path + '.tmp']) try { rmSync(f, { force: true }) } catch { /* the next copy takes it away */ } throw e }
  for (const e of old(list(dir), now)) rmSync(join(to, e.name), { force: true })
  return name
}
const ROOM = 5e6, mb = (n: number) => Math.ceil(n / 1e6)
/** All of him in one file, and its name. from: also the number of the copy comes after all that are there. Level 4 is 4 times faster and 15% larger. His world stands still while this runs. */
function pack(dir: string, why: string, now: number, files: Record<string, string>, from = dir) {
  const n = Math.max(0, ...[dir, from].map(d => list(d).at(-1)?.n ?? 0)) + 1
  return { name: `${stamp(now)}_${why}_${n}.json.gz`, data: gzipSync(JSON.stringify({ at: now, why, files } satisfies Revision), { level: 4 }) }
}

/** The last 12, whatever the clock says. Then one for each hour of the last 2 days, one for each day for 60 days, and one a week for ever. Those made by hand, before a new version, at his death, when he came back from it and after a restore by hand always stay. */
function old(all: Entry[], now: number): Entry[] {
  const seen = new Set<string>()
  return all.toReversed().filter((e, i) => {
    const age = Math.abs(now - e.at) // one from a clock that was ahead is thinned too
    const key = age < 2 * DAY ? `hour ${Math.floor(e.at / HOUR)}` : age < 60 * DAY ? `day ${Math.floor(e.at / DAY)}` : `week ${Math.floor(e.at / (7 * DAY))}`
    const again = seen.has(key) || !seen.add(key)
    return again && i >= 12 && !['by-hand', 'death', 'restored', CAME, BEFORE].includes(e.why)
  })
}

const daily = (f: string) => !f.endsWith('.tmp') && f !== 'index.json' && f !== 'days.jsonl' // the lists are made again from the days
// Without its disk, the folder of a disk is mostly an empty folder on the disk of the computer. So the place itself must say that it is the right one.
const PLACE = 'copies-of-him.txt'
const notPlace = (backup: string) => `The folder for the second copy (${backup}) has no file ${PLACE}. Perhaps its disk is not there. If this is the right place, say so once: npm run revisions prepare-backup.`
/** By hand, once: this folder is the place of the second copy. */
export const isPlace = (backup: string) => { try { return readdirSync(backup).includes(PLACE) } catch { return false } }
export const prepare = (backup: string) => { readdirSync(backup); put(join(backup, PLACE), 'The second copy of him lives in this folder. This file says that the disk is really there.\n') }
const worldOf = (r: Revision) => JSON.parse(r.files['world.json']!) as { born?: number; version?: number; land?: unknown; died?: unknown; body?: { at?: number }; woke?: number }
const born = (r: Revision) => worldOf(r).born
/**
 * The second copy: all revisions that are here and not there, on another disk or a share. Each one is read again there before it counts.
 * It never waits in his way (a share that hangs would stop a normal read or write), and it never makes the folder itself:
 * a missing one is a disk that is not there. It returns how many are new.
 */
export async function copy(dir: string, backup: string, now = Date.now()): Promise<number> {
  const names = await readdir(backup), to = folder(backup)
  if (!names.includes(PLACE)) throw new Error(notPlace(backup))
  if (!names.includes('revisions')) await mkdir(to)
  const inside = await readdir(to), there = entries(inside), here = list(dir)
  // Two lives in one folder would push each other out. A life that had not begun yet has nothing to lose, and its first moment can still change: see wake() in world.ts.
  let mine: number | undefined, sure = !here.length
  for (const e of here.toReversed()) try { mine = born(open(await readFile(join(folder(dir), e.name)))); sure = true; break } catch { /* a broken one */ }
  if (!sure) throw new Error('No copy here can be read')
  let good = !there.length, other = false
  for (const e of there.toReversed()) {
    let r: Revision
    try { r = open(await readFile(join(to, e.name))) } catch { continue }
    if (born(r) !== mine && worldOf(r).woke !== 0) throw new Error(ANOTHER)
    other = born(r) !== mine; good = true
    break
  }
  if (!good) throw new Error(`No copy in ${to} can be read, so nobody knows whose they are. Nothing was changed there. Look at the disk, or lay that folder "revisions" aside`)
  const two = apart(dir, there)
  if (two) throw new Error(other ? ANOTHER : two) // one that had not begun yet is still not him
  for (const f of inside) if (f.endsWith('.tmp')) await rm(join(to, f), { force: true }) // a copy that was cut
  const all = [...there, ...here.filter(e => !there.some(o => o.name === e.name))].sort(byAge), gone = new Set(old(all, now).map(e => e.name))
  let made = 0
  /** One file goes over, is read again there, and counts only when it is the same. */
  const take = async (a: string, b: string, check: (data: Buffer) => void = () => {}, grows = false) => {
    try {
      await copyFile(a, b + '.tmp')
      const [one, two] = await Promise.all([readFile(a), readFile(b + '.tmp')])
      if (!(grows ? one.subarray(0, two.length) : one).equals(two)) throw new Error(`The copy of ${a} is not the same`)
      check(two)
      const f = await openFile(b + '.tmp', 'r+')
      try { await f.sync() } finally { await f.close() }
      await rename(b + '.tmp', b)
    } catch (x) { await rm(b + '.tmp', { force: true }).catch(() => {}); throw x }
    made++
  }
  for (const e of all.toReversed()) {
    if (gone.has(e.name) || there.includes(e)) continue
    // A broken one here stays here, and must not stop the others.
    try { open(await readFile(join(folder(dir), e.name))) } catch (x) { if (isDisk(x)) throw x; continue }
    await take(join(folder(dir), e.name), join(to, e.name), open)
  }
  const f = await openFile(to, 'r')
  try { await f.sync() } catch { /* a share looks after its folders itself */ } finally { await f.close() }
  for (const e of there) if (gone.has(e.name)) await rm(join(to, e.name), { force: true }) // only after the new ones are there
  const last = entries(await readdir(to)).at(-1)
  if (last) know(dir, last.name)
  for (const name of DAILY) {
    const a = join(dir, name), b = join(backup, name)
    if (!existsSync(a)) continue
    await mkdir(b, { recursive: true })
    const have = new Set(await readdir(b)), size = async (f: string) => (await stat(f)).size
    for (const f of (await readdir(a)).filter(daily)) if (!have.has(f) || (await size(join(a, f)).catch(() => 0)) > (await size(join(b, f)))) {
      try { await take(join(a, f), join(b, f), undefined, true) } catch (x) { if (existsSync(join(a, f))) throw x } // the file of today can still grow, and it goes away when the day is packed
    }
    const now = new Set(await readdir(b))
    for (const f of have) if (now.has(f + '.gz') && existsSync(join(a, f + '.gz')) && !existsSync(join(a, f))) await rm(join(b, f), { force: true }) // the packed one has all of it
  }
  const log = join(dir, LOG), held = join(backup, LOG)
  if (existsSync(log)) {
    const [one, two] = await Promise.all([log, held].map(f => readFile(f).catch((x: NodeJS.ErrnoException) => { if (x.code !== 'ENOENT') throw x; return undefined })))
    if (one && !(two && one.equals(two))) await take(log, held, undefined, true)
  }
  return made
}

// The number of a copy tells which one is newer only on one way of his life. The ways part when his folder goes back to an older moment (a snapshot of the disk),
// or when he comes back from the second copy while his first folder is still somewhere. So this folder keeps the names of the newest copies that it has seen there.
const KNOWN = 'known.txt'
const knownIn = (dir: string) => { try { return readFileSync(join(folder(dir), KNOWN), 'utf8').split('\n').filter(Boolean) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return [] } }
function know(dir: string, name: string) { const all = knownIn(dir); if (all.includes(name)) return; mkdirSync(folder(dir), { recursive: true }); put(join(folder(dir), KNOWN), [...all, name].slice(-20).join('\n') + '\n') }
const ANOTHER = 'Another life has its copies in this folder'
/** Did he live on somewhere else? Then the newest copy there is not from this folder, and this folder has never seen it. */
function apart(dir: string, there: Entry[]): string | undefined {
  const last = there.at(-1), here = list(dir)
  if (!last || here.some(e => e.name === last.name) || knownIn(dir).includes(last.name)) return
  const mine = here.at(-1)
  return `There are two ways of his life. The newest second copy is ${last.name}, and this folder does not know it. The newest copy here is ${mine?.name ?? 'none'}. Nobody can know which way is his, so you must choose. Look at both: npm run revisions, and npm run revisions list from backup. Stop the world. To go on with the life in this folder: npm run revisions this-one. To take the other one: npm run revisions restore newest from backup.`
}
/** Before a start: throws when the second copy has another way of his life. A disk that does not answer says nothing here, and must not stop him. */
export async function sameWay(dir: string, backup: string, most = 20_000): Promise<void> {
  if (!existsSync(join(dir, 'world.json'))) return
  const look = async () => {
    if (!(await readdir(backup)).includes(PLACE)) return
    const there = entries(await readdir(folder(backup))), two = apart(dir, there)
    if (!two) return
    let other: number | undefined
    try { other = born(open(await readFile(join(folder(backup), there.at(-1)!.name)))) } catch { return two }
    return other === (JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')) as { born?: number }).born ? two : undefined // the copies of somebody else: copy() refuses that folder
  }
  let timer: NodeJS.Timeout | undefined
  const two = await Promise.race([look().catch(() => undefined), new Promise<undefined>(r => { timer = setTimeout(r, most, undefined) })])
  clearTimeout(timer)
  if (two) throw new Error(`${two} Nothing was started.`)
}
/** By hand: the life in this folder is his. Its next copy gets a number after all that are there. */
export async function thisOne(dir: string, backup: string, now = Date.now()): Promise<string> {
  if (!existsSync(join(dir, 'world.json'))) throw new Error(`There is no life in ${dir}. Nothing was changed.`)
  ready(dir)
  if (!isPlace(backup)) throw new Error(notPlace(backup))
  const last = list(backup).at(-1), files = filesOf(dir), name = keep(dir, DEATH in files || !!worldOf({ at: now, why: '', files }).died ? 'death' : 'restored', now, backup)
  if (last) know(dir, last.name)
  await copy(dir, backup, now)
  return name
}

/**
 * Puts an old revision back, also from the second copy, and also into a folder that is not there yet. What is there now is copied to "set-aside" first, so this can be undone.
 * All files change over together, in the same way as for a new version. A failure before that changes nothing, and a cut after it goes on at the next start.
 */
export function restore(dir: string, name: string, now = Date.now(), from = dir): string {
  let r: Revision
  try { r = read(from, name) } catch (e) { throw new Error(`The revision ${name} cannot be read: ${messageOf(e)}. Nothing was changed.`) }
  fits(worldOf(r), name)
  return putIn(dir, name, r, now, from, hasDied(r) ? 'death' : 'restored') // the names of the copies must tell the truth about his death
}
/** why: "restored" is by hand, and only that can end a death. heal() gives another one. */
function putIn(dir: string, name: string, r: Revision, now: number, from: string, why: string): string {
  if (existsSync(join(dir, LEAVING))) throw new Error(leaving(dir))
  const aside = join(dir, 'set-aside', stamp(now)), ahead = aheadIn(r.files[CLOCK])
  if (existsSync(dir)) try { ready(dir) } catch (e) { if (why.startsWith('healed')) throw e; giveUp(dir, aside) }
  mkdirSync(aside, { recursive: true })
  try {
    for (const f of [...parts(dir), LOG]) if (existsSync(join(dir, f))) cpSync(join(dir, f), join(aside, f))
    // Only what is not here. So a cut in between takes nothing away, and it is done again.
    if (from !== dir) for (const name of DAILY) if (existsSync(join(from, name))) for (const f of readdirSync(join(from, name)).filter(daily)) if (!existsSync(join(dir, name, f))) {
      mkdirSync(join(dir, name), { recursive: true }); put(join(dir, name, f), readFileSync(join(from, name, f)))
      if (name === 'journal') rmSync(join(dir, name, 'index.json'), { force: true }) // made again
    }
    if (from !== dir && !existsSync(join(dir, LOG)) && existsSync(join(from, LOG))) put(join(dir, LOG), readFileSync(join(from, LOG)))
    // The same files as a new copy. It is the newest one then, so that heal() does not bring back what was left behind.
    draft(dir, r.files, { copy: pack(dir, why, now, r.files, from), note: JSON.stringify({ at: now + Math.max(aheadOf(dir), ahead), to: r.at + ahead, aside, ...(from !== dir && { known: list(from).at(-1)?.name }) } satisfies Back) })
    commit(dir)
  } catch (e) {
    if (existsSync(join(dir, 'upgrade-ready'))) throw new Error(`${name} is coming back to ${dir}, but not all files are in their place: ${messageOf(e)}. The next start goes on with it.`)
    drop(dir)
    try { rmSync(aside, { recursive: true, force: true }) } catch { /* only a copy too much */ }
    throw new Error(`${name} did not come back: ${messageOf(e)}. Nothing was changed.`)
  }
  ready(dir)
  return aside
}
type Back = { at: number; to: number; aside: string; known?: string | undefined } // at, to: in his time, as the log and the record. known: the newest copy in the place that he came from
/** Ends a change-over that was cut, for a new version or for a copy that comes back. Then his files are of one moment: never half of an old life and half of a new one. */
export function ready(dir: string): boolean {
  if (existsSync(join(dir, LEAVING))) throw new Error(leaving(dir))
  const moved = finish(dir), file = join(dir, BACK)
  if (!existsSync(file)) return moved
  const b = JSON.parse(readFileSync(file, 'utf8')) as Back
  if (b.known) know(dir, b.known)
  // His nights look at the log of the day, so what came after this moment leaves the log too. After the copy, because the list of the times that were taken back only grows.
  // The log and the record are not a part of him: a fault in them does not stop him.
  try { cutLog(dir, b.to, b.aside) } catch (e) { console.error('The log did not go back to the moment of the copy:', messageOf(e)) }
  try { putBack(dir, b.at, b.to) } catch (e) { console.error('The record of the past did not get a note about the copy:', messageOf(e)) }
  rmSync(file); folderToDisk(dir)
  return true
}
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))
const day = (at: number) => { try { return new Date(at).toISOString().slice(0, 16).replace('T', ' ') } catch { return String(at) } }

/** Is his last moment after now? Then the clock is wrong now, or it was wrong when he lived. Nobody can know which, so nothing goes on. */
function clockFits(world: { body?: { at?: number } }, now: number, ahead: number): void {
  const at = (world.body?.at ?? 0) - ahead
  if (at - now > AHEAD) throw new Error(`The clock of this computer says ${day(now)}, but he lived last at ${day(at)} (both UTC). One of the two is wrong. Nothing was changed, and he was not started. When the clock is wrong now, set it right and start again. When the clock is right now, and was wrong before: npm run revisions right-clock`)
}
/** The same for a file with one thing on each line. A line that was cut stays as it is. */
const lineBack = (text: string, now: number, by: number) => text.split('\n').map(l => { try { return l && JSON.stringify(setBack(JSON.parse(l), now, by)) } catch { return l } }).join('\n')
/** By hand: the clock of the computer was ahead, and is right again. His times come back to now, else he would not get hungry or sleep until that day. */
export function rightClock(dir: string, now = Date.now()): string | undefined {
  if (!existsSync(join(dir, 'world.json'))) return
  ready(dir)
  const files = filesOf(dir), his = now + aheadIn(files[CLOCK]), by = ((JSON.parse(files['world.json']!) as { body?: { at?: number } }).body?.at ?? 0) - his
  if (!(by > AHEAD)) return
  const name = keep(dir, 'by-hand', now), back = Object.fromEntries(Object.entries(files).map(([f, text]) => [f, f.endsWith('.json') ? JSON.stringify(f === 'world.json' ? wentBack(JSON.parse(text) as State, his, by) : setBack(JSON.parse(text), his, by)) : lineBack(text, his, by)]))
  draft(dir, back, { copy: pack(dir, 'clock', now, back) }); commit(dir)
  return `His times went back by ${Math.round(by / 60_000)} minutes. A copy from before is ${name}.`
}

/** The files are half the old ones and half the new ones. Nobody may write here before the next start has put it right. */
export class Halfway extends Error {}
/**
 * The guardian angel brings him back: all files that change do it together, and the note of his death goes away with them. A copy from before stays, and one of the new files comes with them.
 * So at each cut he is dead or alive, and the names of the copies say the same as his files. how: gets his files and gives the new ones.
 */
export function endDeath(dir: string, how: (files: Files) => Files, now = Date.now()): void {
  ready(dir)
  keep(dir, 'by-hand', now)
  const old = filesOf(dir), data = (f: string, text: string) => (f.endsWith('.json') ? JSON.parse(text) as unknown : text), was = Object.fromEntries(Object.entries(old).map(([f, t]) => [f, data(f, t)])), is = how(was)
  const files = Object.fromEntries(Object.entries(is).map(([f, v]) => [f, typeof v === 'string' ? v : f in old && isDeepStrictEqual(v, was[f]) ? old[f]! : JSON.stringify(v)]))
  if (DEATH in files || worldOf({ at: now, why: CAME, files }).died) throw new Error('He would still be dead. Nothing was changed.')
  try { draft(dir, files, { copy: pack(dir, CAME, now, files) }); commit(dir) } catch (e) {
    if (existsSync(join(dir, 'upgrade-ready'))) throw new Halfway(`He is coming back, but not all files are in their place: ${messageOf(e)}. The next start goes on with it.`)
    drop(dir)
    throw new Error(`He did not come back: ${messageOf(e)}. Nothing was changed.`)
  }
}

export type Death = { at: number; why: string }
/** Has he died? The file is a part of him, so each later revision has it too, and only a revision put back by hand is without it. */
export function deathOf(dir: string): Death | null {
  let text: string
  try { text = readFileSync(join(dir, DEATH), 'utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e } // a disk that does not answer says nothing about him
  try { return JSON.parse(text) as Death | null } catch { return { at: 0, why: 'not known' } } // a broken file still means that he died
}
/** The end of his life. Call it once, before anything else is written about it. Then keep a revision with the reason "death". When the disk is full, the note waits for it, and is still written before his world. */
export const setDeath = (dir: string, d: Death) => saveFile(join(dir, DEATH), d)
/** Did he die, by the names of the copies? The names tell it also when the copies are broken. Only what is done by hand after it means that he lives. */
const endedIn = (all: Entry[]) => (all.findLast(e => ['death', 'restored', CAME].includes(e.why))?.why ?? '') === 'death'
const hasDied = (r: Revision) => DEATH in r.files || !!worldOf(r).died

type Found = { e: Entry; r: Revision; before?: Entry } // before: the newest one, when it was broken and this is the one before it
const HELP = 'Look at the copies with "npm run revisions", and choose one with "npm run revisions restore <name>".'
/** The copy that may come back by itself: the newest one, or the one before it when the newest is broken. Never an older one, because that would take days from him without a word. */
function newest(all: Entry[], get: (e: Entry) => Revision): Found | undefined {
  let before: Entry | undefined
  for (const e of all.toReversed().slice(0, 2)) {
    // He was put back by hand there. The copy before it is the life that was left behind.
    if (before?.why === 'restored' || before?.why === CAME) throw new Error(`The newest copy ${before.name} is broken, and the one before it is from before ${before.why === CAME ? 'he came back from death' : 'a restore by hand'}. Nothing was changed. ${HELP}`)
    try { return { e, r: get(e), ...(before && { before }) } } catch (x) {
      if (isDisk(x)) throw new Error(`The copy ${e.name} cannot be read from the disk (${(x as NodeJS.ErrnoException).code}). Nothing was changed. Look at the disk and at the rights of the folder.`)
      before ??= e
    }
  }
  return undefined
}
/** The disk or the rights are the fault, and not what is in the file. */
const isDisk = (e: unknown) => /^E[A-Z]+$/.test((e as NodeJS.ErrnoException)?.code ?? '')

/** Before the start: when a part of him is lost or broken, the newest good revision comes back. When it is not sure what is right, it changes nothing and throws. */
export function heal(dir: string, now = Date.now(), backup?: string): string | undefined {
  const said = existsSync(dir) && ready(dir) ? 'A change of his files was cut. It is done now.' : undefined // a new version, or a copy that came back
  const none = !existsSync(dir) || !(list(dir).length || parts(dir).length || existsSync(join(dir, LOG)))
  if (none) return backup ? comeBack(dir, now, backup) : undefined
  let broken: string | undefined, world: World | undefined
  for (const f of parts(dir).filter(f => f.endsWith('.json'))) {
    let text: string
    try { text = readFileSync(join(dir, f), 'utf8') } catch (e) { throw new Error(`${f} is there, but it cannot be read (${(e as NodeJS.ErrnoException).code}). Nothing was changed. Look at the disk and at the rights of the folder ${dir}.`) }
    try { const v = JSON.parse(text) as unknown; if (typeof v !== 'object' || !v) broken ??= f; else if (f === 'world.json') world = v } catch { broken ??= f }
  }
  const all = list(dir), noted = existsSync(join(dir, DEATH)), ended = endedIn(all)
  let found: Found | undefined, no: unknown
  try { found = newest(all, e => { try { return read(dir, e.name) } catch (x) { if (backup && !isDisk(x) && isPlace(backup)) try { return read(backup, e.name) } catch { /* not there, or broken too */ } throw x } }) } catch (e) { no = e }
  // The one before the newest can have a file that he rightly has no more, but his death is only taken back by hand.
  const lost = !noted && ended ? DEATH : found && Object.keys(found.r.files).find(f => !existsSync(join(dir, f)))
  if (!broken && !lost && world) { if (!noted && !world.died) clockFits(world, now, aheadOf(dir)); return said } // time is nothing to a dead one
  const what = broken ? `${broken} is broken` : `${lost ?? 'world.json'} is lost`, dead = noted || ended || !!world?.died
  if (no) throw new Error(`${what}. ${messageOf(no)}`)
  if (found) try { return `${broken ? `${broken} was broken` : `${lost ?? 'world.json'} was lost`}. ${bring(dir, now, dir, found, dead)}` } catch (e) { throw new Error(`${what}. ${messageOf(e)}`) }
  if (backup && !all.length) { const back = comeBack(dir, now, backup, dead); if (back) return `${what}. ${back}` }
  throw new Error(`${what} and there is no good revision${all.length ? ' among the newest two' : ''}. Nothing was changed. ${HELP}`) // never a new life over an old one
}
type World = { body?: { at?: number }; died?: unknown }

/** Puts back what newest() found, and says all of it. After it has begun, a failure never leads to another copy. */
function bring(dir: string, now: number, from: string, { e, r, before }: Found, dead: boolean): string {
  if (dead && !hasDied(r)) throw new Error(`He has died, and the copy ${e.name} is from before his death. No copy brings him back by itself. Nothing was changed. The files of his last moment stay as they are. To lay the old life aside: npm run new-life. To take a copy in which he lives, only if you decide it: npm run revisions restore <name>`)
  fits(worldOf(r), e.name) // a newer one is good, but not for this program. An older one instead would take time from him
  if (!e.n && e.at - now > AHEAD) throw new Error(`The copy ${e.name} is from a time that has not come yet, so nobody knows if it is the newest one. Nothing was changed. ${HELP}`)
  if (!hasDied(r)) clockFits(worldOf(r), now, aheadIn(r.files[CLOCK]))
  putIn(dir, e.name, r, now, from, before ? 'healed-older' : 'healed')
  return `The revision ${e.name} is back.${before ? ` The newest one, ${before.name}, is broken, so this is one step older, and he has lost the time between them.` : ''} The old files, if there were any, are in set-aside.`
}

/** Nothing of him is here. When he has a second copy he comes back from it, and only an empty copy means that he never lived. */
function comeBack(dir: string, now: number, backup: string, dead = false): string | undefined {
  let all: Entry[]
  try { readdirSync(backup); all = list(backup) } catch { throw new Error(`There is no life in ${dir}, and the folder of the second copy (${backup}) cannot be read. So nobody knows if he lived before. Nothing was started.`) }
  if (!isPlace(backup)) throw new Error(`There is no life in ${dir}. ${notPlace(backup)} So nobody knows if he lived before. Nothing was started.`)
  if (!all.length) return
  const [one, two] = all.slice(-2)
  if (one && two && one.n && one.n === two.n) throw new Error(`There is no life in ${dir}, and the newest two copies in ${backup} are from two ways of his life: ${one.name} and ${two.name}. Nobody can know which one is his. Nothing was started. ${HELP.replace('<name>', '<name> from backup')}`)
  const found = newest(all, e => read(backup, e.name))
  if (!found) throw new Error(`There is no life in ${dir}, and no copy in ${backup} is good among the newest two. Nothing was started. ${HELP.replace('<name>', '<name> from backup')}`)
  return `He was lost here, and his second copy is back. ${bring(dir, now, backup, found, dead || endedIn(all))}`
}

/**
 * By hand, after his death: the whole old life goes into the folder "archive", also in the second copy, and the next start begins a new one.
 * The file LEAVING is there from the first move to the last. Until it is gone no program starts here, and the same command goes on after a cut. So never does a half of him live again.
 */
export function layAway(dir: string, backup?: string): string[] {
  const mark = join(dir, LEAVING), places: string[] = []
  const begun = existsSync(mark), death = begun ? null : (ready(dir), deathOf(dir))
  if (!begun && !death) throw new Error('He lives. Nothing was changed.')
  if (backup && !isPlace(backup)) throw new Error(`${notPlace(backup)} Without it the old life would come back from it later. Nothing was changed.`)
  if (death) {
    let name = ''
    try { name = load<{ name?: string }>(join(dir, 'world.json'), {}).name ?? '' } catch { /* the world is broken, and it is kept as it is */ }
    const to = `${stamp(death.at || Date.now()).slice(0, 16)}_${cleanName(name).replace(/[^\p{L}\p{N}]+/gu, '-') || 'without-name'}`
    for (const d of [dir, backup]) if (d && existsSync(join(d, 'archive', to))) throw new Error(`${join(d, 'archive', to)} is there already. Nothing was changed.`)
    try { keep(dir, 'death') } catch (e) { console.error('No last revision was kept:', messageOf(e)) }
    put(mark, JSON.stringify({ to, backup: !!backup }))
  }
  const plan = JSON.parse(readFileSync(mark, 'utf8')) as { to: string; backup: boolean }
  if (plan.backup && !backup) throw new Error('This began with a second copy, and BACKUP_DIR is not set now. Set it and do this again.')
  const away = (from: string, mine: (f: string) => boolean) => {
    const place = join(from, 'archive', plan.to), all = readdirSync(from).filter(mine)
    if (!all.length) return
    mkdirSync(place, { recursive: true })
    // The money of today is not his, so it stays. The number of the land stays too, in a world from "just new".
    for (const f of all) if (f === 'cost.json' || f === 'land.json') put(join(place, f), readFileSync(join(from, f))); else renameSync(join(from, f), join(place, f))
    folderToDisk(place); folderToDisk(join(from, 'archive')); folderToDisk(from)
    places.push(place)
  }
  if (backup) away(backup, f => ['revisions', ...DAILY, LOG].includes(f))
  away(dir, f => f !== 'archive' && f !== LEAVING && f !== 'lost+found' && !/^(\.|running(\.|$))/.test(f)) // the last two are from the computer: nobody but it may move them
  rmSync(mark); folderToDisk(dir)
  return places
}

/** How safe he is, for the metrics. Times, or 0 when there was none yet. */
export type Safe = { kept: number; backup: boolean; copied: number; copyWorks: boolean; keep(why: string): void; second(): void; healed?: { at: number; older: boolean } | undefined } // keep: one more, now. second: only the second copy, when another one was made
/** A revision at the start and then every 2 hours, and its second copy. A failure must not stop his life. */
export function watchOver(dir: string, save: () => void, backup?: string): Safe {
  const safe: Safe = { kept: list(dir).at(-1)?.at ?? 0, backup: !!backup, copied: 0, copyWorks: false, keep: why => go(why), second: () => { safe.kept = list(dir).at(-1)?.at ?? safe.kept; if (busy) more = true; else second() } }, say = (what: string, e: unknown) => console.error(what, e instanceof Error ? e.message : e)
  const back = list(dir).findLast(e => e.why.startsWith('healed'))
  if (back) safe.healed = { at: back.at, older: back.why === 'healed-older' }
  let busy = false, more = false
  // A program that fails and starts again all the time must not fill the disk.
  const fresh = () => { const ago = Date.now() - safe.kept; return ago >= 0 && ago < 10 * 60_000 && list(dir).at(-1)?.why !== BEFORE } // the one before an update is of the old form
  const go = (why: string) => {
    try {
      save()
      if (unsaved()) throw new Error(unsaved())
      if (why !== 'death' && deathOf(dir) && !endedIn(list(dir))) why = 'death' // that copy could not be made then
      if (why !== 'start' || !fresh()) { keep(dir, why); safe.kept = Date.now() }
    } catch (e) { return say('No revision was kept:', e) }
    second()
  }
  const second = () => {
    if (!backup) return
    if (busy) { safe.copyWorks = false; return say('No second copy was made:', 'the one before is not ready') } // a share that hangs holds one copy, not more
    busy = true
    void copy(dir, backup).then(() => { safe.copied = Date.now(); safe.copyWorks = true }, e => { safe.copyWorks = false; say('No second copy was made:', e) }).finally(() => { busy = false; if (more) { more = false; second() } })
  }
  go('start')
  setInterval(() => go('hours'), EVERY).unref()
  return safe
}
