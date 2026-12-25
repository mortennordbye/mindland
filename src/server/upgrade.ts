import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { State } from '../shared/state.ts'
import { folderToDisk, put } from './keep.ts'
import { knowsLand, type Homeland } from '../shared/terrain.ts'

/**
 * Brings a saved life to the form that this program knows. One number, "version" in world.json, counts for all his files.
 *
 * How to add a field, or change one:
 * 1. Change the type. Then "npm run check" asks for the field in FIELDS below, if it is a field of the state.
 * 2. Add a step at the end of STEPS. It gets all his files and changes them in place. The number of steps is the version, so nothing else is counted.
 *    Write plain values in it, and call nothing from the rest of the program: that code changes later, and an old step must still do the same.
 *    A step that is on the way to his computer is never changed again.
 * 3. "npm run saves" makes the example life of the new version and writes down its form. Commit both.
 *
 * A step never takes away or changes what was there. same() compares every value of every file. When a step must change one on purpose, it names the place:
 *    Object.assign((files: Files) => { ... }, { changes: ['memory.json/moments/*\/strength'] })
 *    A * is any one name or number, and all that is below the place is free too.
 * The log (journal), the record of the past and the raw requests are not touched: they are large and never written again, so the code that reads them must know the old lines.
 */
export type Files = Record<string, any> // the name of a file and what is in it: data for .json, the text for .jsonl
export type Step = ((files: Files) => void) & { changes?: readonly string[] }

export const STEPS: readonly Step[] = [
  // 0 to 1: the first number. A life from before it can be without the parts that came late.
  files => {
    const s = files['world.json'], now: number = s.body?.at ?? (s.woke || s.born), fill = (into: Files, from: Files) => { for (const [k, v] of Object.entries(from)) into[k] ??= v }
    const orNull = (k: string) => { s[k] ??= null }
    fill(s, {
      relieved: now, washed: now, drank: now, ate: now, fun: { at: now, level: 70 }, mood: { at: now, level: 62 }, known: {}, rows: [], drawings: [], heard: [], unheard: [], watched: false, name: '', slept: 0, time: 8,
      wall: [null, null, null, null, null], built: [], made: 0, recipes: [], skills: {}, news: [], carry: {}, heaps: [], fires: [], taken: {}, trees: {}, used: {}, ways: [], diary: [], events: [], items: [], body: {}, wild: {}, habits: {}, seen: {}, away: 0, brink: 0,
    })
    fill(s.body, { at: now, food: 78, water: 72, wet: 0, warm: 70, calm: 80, health: 90, company: 65, purpose: 60, sick: 0, chill: 0, hurt: 0, fade: 0, fear: 0 })
    fill(s.wild, { hog: { path: [[10.1, -9.9], [10.1, -9.9]], start: now, pace: 0.22, then: 'den', until: now, trust: 10, gained: 0, day: 0, name: null, met: false }, flushed: {}, fed: [], next: now + 12_000_000, gone: [], mail: [], read: {}, answers: [], news: [], told: {}, noticed: [] })
    fill(s.habits, { all: [], doing: null, facts: [], day: 0, today: 0, ran: 0 })
    for (const k of ['last', 'visit']) s.habits[k] ??= null
    fill(s.seen, { places: {}, things: {}, own: [], news: [] })
    // A window shows only what he wrote. Before he had his first page, all of it was only in his head.
    const first = Math.min(...(files['pages.json']?.pages ?? []).map((p: Files) => p.at))
    for (const e of s.diary) e.wrote ??= e.at >= first
    for (const k of ['holding', 'said', 'lastThought', 'board', 'pot', 'feeling', 'waits', 'drew', 'died']) orNull(k)
  },
  // 1 to 2: he can come back from death. The times when he did, and the warmth after it.
  files => { const s = files['world.json']; s.back ??= []; s.glow ??= 0 },
  // 2 to 3: his sleep stores the day. All that he remembers from before counts as stored, and the sleeps from before are over.
  files => { const s = files['world.json'], m = files['memory.json']; if (m) { m.slept ??= s.body?.at ?? 0; m.waited ??= s.away ?? 0 } },
  // 3 to 4: a wish can have a plan, and the log says when the model of the night thought by day. An old life has no plan, so there is nothing to fill in.
  () => {},
  // 4 to 5: he can have own things, made of ideas that no form fits, and inventions.json lists those ideas. The hand of the owner can leave things in his world. His play with water, stones and wind is kept too. The magpie, the fox, the squirrel and the mouse are made by the world when a life has none. Thread, cloth, blankets and cloaks are new, and what he wears. What he did at the places with a story (seen.old), an old knife and an axe head are new. An old life has none of it, so there is nothing to fill in. Where his life already was goes into land.clear when it is loaded.
  () => {},
  // 5 to 6: a try can wait for an answer of nature, and with the flags of "grow" there are files of kinds, laws, his drive and the ground that he changed. A step of a plan can be given up, and a wish keeps what he found out for it. Each begins empty by itself. What he took from the places with raw kinds (dug) is not there until he takes the first, and then it means that nothing is taken. So there is nothing to fill in.
  () => {},
  // 6 to 7: he can have a drying rack and a line, and food that hangs there can be half dry (air). An old life has none of it, so there is nothing to fill in.
  () => {},
  // 7 to 8: a basket or a pot can stand on the ground with things in it (into). An old life has none that does, so there is nothing to fill in.
  () => {},
  // 8 to 9: he can have a cold pit and a storehouse. An old life has none, so there is nothing to fill in.
  () => {},
]
/** The version of a life that this program writes. */
export const VERSION = STEPS.length

type Kind = 'number' | 'text' | 'yes or no' | 'list' | 'group' | 'group or nothing' | 'text or nothing' | 'number or nothing'
/** Each field of the state that is always there. */
type Always = { [K in keyof State]-?: undefined extends State[K] ? never : K }[keyof State]
/** Each of these fields, and what is in it. A life is only taken over when all of them are there. A field that can be missing is not in the list. */
const FIELDS = {
  version: 'number', land: 'group', born: 'number', x: 'number', z: 'number', heading: 'number', activity: 'group', holding: 'text or nothing', items: 'list', said: 'group or nothing', diary: 'list', events: 'list', lastThought: 'number or nothing',
  woke: 'number', ate: 'number', relieved: 'number', washed: 'number', fun: 'group', known: 'group', drank: 'number', body: 'group', fires: 'list', rows: 'list', drawings: 'list', wall: 'list', board: 'group or nothing', built: 'list', made: 'number',
  carry: 'group', heaps: 'list', taken: 'group', trees: 'group', used: 'group', ways: 'list', drew: 'group or nothing', seen: 'group', pot: 'group or nothing', recipes: 'list', skills: 'group', news: 'list', heard: 'list', unheard: 'list', watched: 'yes or no',
  mood: 'group', feeling: 'group or nothing', name: 'text', slept: 'number', wild: 'group', waits: 'group or nothing', habits: 'group', time: 'number', began: 'text', away: 'number', died: 'group or nothing', brink: 'number', back: 'list', glow: 'number',
} as const satisfies Record<Always, Kind>

/** A life from the small fixed land has no other land to go to. No real life was ever saved there. */
export const noLand = (dir: string) => `The life in ${dir} is on the small fixed land from before. This version has land without an end, and it cannot go on with that life. ${NOTHING} Make a new world (just new), or start with an empty folder (DATA_DIR=/another/folder).`
const WORLD = 'world.json'
// DRAFT is only a try and can go away at any time. When it gets the name READY, the new life counts, and what is in it still has to move to its place.
const DRAFT = 'upgrade-draft', READY = 'upgrade-ready'
/** While this file is there, his files are in their place, but his log still has to go back to the same moment. */
export const BACK = 'restoring'
/** While this file is there, a dead life is on its way into the archive. */
export const LEAVING = 'new-life'
const NOTHING = 'Nothing was changed.'
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function versionOf(world: { version?: unknown }): number {
  const v = world.version ?? 0
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) throw new Error(`The version of this life is not a number: ${JSON.stringify(v)}. ${NOTHING}`)
  return v
}
/** Throws when a life is newer than this program, or is in a land that this program cannot make. */
export function fits(world: { version?: unknown; land?: unknown }, where: string, most = VERSION): void {
  const v = versionOf(world)
  if (v > most) throw new Error(`The life in ${where} has version ${v}, and this program knows only up to version ${most}. A newer program wrote it. ${NOTHING} Start the newer program again, or put back a copy from before (npm run revisions).`)
  const land = world.land as Homeland | undefined
  if (land && !knowsLand(land)) throw new Error(`The life in ${where} is in a land of version ${land.version}, and this program cannot make that land. He never moves to another land. ${NOTHING} Start the program that wrote this life.`)
}
const worldIn = (dir: string): { version?: unknown; land?: unknown } | undefined => { try { return JSON.parse(readFileSync(join(dir, WORLD), 'utf8')) as { version?: unknown } } catch { return undefined } } // none, or broken: heal() looks after that
/** Before anything is written at a start. */
export function refuseNewer(dir: string, most = VERSION): void { for (const d of [dir, join(dir, READY)]) { const w = worldIn(d); if (w) fits(w, dir, most) } }
/** The world opens only a life that is ready. Half of an old form in a new program would harm him. */
export function mustBeReady(dir: string): void {
  refuseNewer(dir)
  const w = worldIn(dir)
  if (existsSync(join(dir, LEAVING))) throw new Error(leaving(dir))
  if ([READY, BACK].some(f => existsSync(join(dir, f)))) throw new Error(`The life in ${dir} is in the middle of a change to other files. Start the program (npm start), and it goes on with it.`)
  if (w && versionOf(w) < VERSION) throw new Error(`The life in ${dir} has version ${versionOf(w)}, and this program needs version ${VERSION}. Start the program (npm start), and it brings him over.`)
}

export const leaving = (dir: string) => `The life in ${dir} has ended, and its way into the archive was cut. Nothing was started. Go on with it: npm run new-life`

const DEATH = 'died.json'
// The log only grows and is not a part of him. The count of the money must not go back with him.
// The conversation in his head comes and goes, and an old one does not fit, so its absence is no loss.
const NOT_HIM = new Set(['journal.jsonl', 'cost.json', 'talk.json', 'land.json'])
/** The names of the files that are him. A name with a dot in front is from the computer (a Mac makes "._world.json" on a share). */
export const parts = (dir: string) => readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile() && /^[^.].*\.jsonl?$/.test(f.name) && !NOT_HIM.has(f.name)).map(f => f.name)

// ---- one way to change over a set of files, for an update and for a copy that comes back

const CHANGE = 'change' // in the folder of the new files: what each file was, and what it will be
type Change = { was: Record<string, string>; is: Record<string, string>; copy?: string }
const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
const hashOf = (file: string) => { try { return hash(readFileSync(file)) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return undefined } }

/**
 * Writes all that he will be beside what he is. Nothing counts yet, and a cut or a failure leaves him as he was. files: all of his files, and one that is not in it goes away.
 * copy: a revision of the new files, which comes to its place together with them. note: the text for BACK, for what must be done after the files are in their place.
 */
export function draft(dir: string, files: Record<string, string>, o: { copy?: { name: string; data: Buffer }; note?: string } = {}): string {
  const to = join(dir, DRAFT), c: Change = { was: {}, is: {}, ...(o.copy && { copy: o.copy.name }) }
  rmSync(to, { recursive: true, force: true })
  try {
    mkdirSync(to, { recursive: true })
    const write = (f: string, data: string | Buffer) => { put(join(to, f), data); if (hashOf(join(to, f)) !== hash(data)) throw new Error(`${f} is not the same on the disk`) }
    for (const f of parts(dir)) c.was[f] = hashOf(join(dir, f))!
    for (const [f, text] of Object.entries(files)) { c.is[f] = hash(text); if (c.is[f] !== c.was[f]) write(f, text) }
    if (o.copy) write(o.copy.name, o.copy.data)
    if (o.note) write(BACK, o.note)
    write(CHANGE, JSON.stringify(c))
  } catch (e) { drop(dir); throw e }
  return to
}
export function drop(dir: string): void { try { rmSync(join(dir, DRAFT), { recursive: true, force: true }) } catch { /* the next start takes it away */ } }
/** From here on the new files count. */
export function commit(dir: string): void {
  renameSync(join(dir, DRAFT), join(dir, READY))
  folderToDisk(dir)
  finish(dir)
}
/** Goes on with a change-over that was cut. All files are ready then, and each one only has to move, so it can be cut again at any point. Call it before his files are read. */
export function finish(dir: string): boolean {
  drop(dir)
  const ready = join(dir, READY)
  if (!existsSync(ready)) return false
  const unsure = (why: string) => new Error(`A change of the files in ${dir} was cut, and it cannot go on: ${why}. So nobody knows which files are right. ${NOTHING} He was not started. Choose a copy: npm run revisions, and then npm run revisions restore <name>. The files of now go to set-aside.`)
  let c: Change
  try { c = JSON.parse(readFileSync(join(ready, CHANGE), 'utf8')) as Change } catch (e) { throw unsure(`the list of the change cannot be read (${messageOf(e)})`) }
  const all = [...new Set([...parts(dir), ...Object.keys(c.was), ...Object.keys(c.is)])]
  // Each file must be the one from before or the new one. Else he has lived on in between, and that time must not get lost.
  for (const f of all) {
    const now = hashOf(join(dir, f))
    if (now === c.is[f]) continue
    if (now !== c.was[f]) throw unsure(`${f} was changed after it`)
    if (c.is[f] && hashOf(join(ready, f)) !== c.is[f]) throw unsure(`the new ${f} is missing or broken`)
  }
  const move = (f: string, to: string) => { if (existsSync(join(ready, f))) renameSync(join(ready, f), to) }
  move(BACK, join(dir, BACK)) // first: the last steps of a copy that comes back are not forgotten
  if (c.copy) { const to = join(dir, 'revisions'); mkdirSync(to, { recursive: true }); move(c.copy, join(to, c.copy)); folderToDisk(to) }
  for (const f of all) if (c.is[f]) move(f, join(dir, f)); else rmSync(join(dir, f), { force: true })
  folderToDisk(dir)
  renameSync(ready, join(dir, DRAFT)) // done, at one moment
  folderToDisk(dir)
  drop(dir)
  return true
}
/** By hand only: the user chooses a copy, and a change that cannot go on must not stand in the way. */
export function giveUp(dir: string, to: string): void {
  for (const f of [READY, BACK]) if (existsSync(join(dir, f))) { mkdirSync(to, { recursive: true }); renameSync(join(dir, f), join(to, f)) }
}

function open(dir: string): Files {
  const files: Files = {}
  for (const f of parts(dir)) { const text = readFileSync(join(dir, f), 'utf8'); files[f] = f.endsWith('.json') ? JSON.parse(text) : text }
  return files
}
const isKind = (v: unknown, kind: Kind) => kind.split(' or ').some(k => (k === 'nothing' ? v === null : k === 'list' ? Array.isArray(v) : k === 'group' ? typeof v === 'object' && v !== null && !Array.isArray(v) : k === 'text' ? typeof v === 'string' : k === 'number' ? typeof v === 'number' : typeof v === 'boolean'))

/** Throws when anything that was there is gone or is another one. What he did not have before may be new. free: the places that a step changes on purpose. */
export function same(before: Files, after: Files, free: readonly string[] = []): void {
  const places = [`${WORLD}/version`, ...free].map(p => p.split('/')), isFree = (at: string[]) => places.some(p => p.length <= at.length && p.every((k, i) => k === '*' || k === at[i]))
  const look = (was: unknown, is: unknown, at: string[]): void => {
    if (was === null || was === undefined || isFree(at)) return // there was nothing
    const ok = typeof was === 'object' ? typeof is === 'object' && is !== null && Array.isArray(was) === Array.isArray(is) && (!Array.isArray(was) || was.length <= (is as unknown[]).length) : was === is
    if (!ok) throw new Error(`${at.join('/')} would not be the same`)
    if (typeof was === 'object') for (const [k, v] of Object.entries(was)) look(v, (is as Files)[k], [...at, k])
  }
  const data = (f: string, v: unknown) => (f.endsWith('.jsonl') ? (v as string).split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) as unknown } catch { return l } }) : v)
  for (const [f, v] of Object.entries(before)) { if (!(f in after)) throw new Error(`the file ${f} is gone`); look(data(f, v), data(f, after[f]), [f]) }
  if ((DEATH in after && !(DEATH in before)) || (after[WORLD].died && !before[WORLD].died && !(DEATH in before))) throw new Error('an update must not end his life')
}
function whole(files: Files, version: number): void {
  const s = files[WORLD]
  if (s.version !== version) throw new Error(`the number of the version is ${s.version}, not ${version}`)
  for (const [k, kind] of Object.entries(FIELDS)) if (!isKind(s[k], kind)) throw new Error(`the field "${k}" should be a ${kind}, and is ${JSON.stringify(s[k])?.slice(0, 60) ?? 'missing'}`)
}

/**
 * At a start, after heal() and before anything reads his files. keep: makes a full copy of him and gives its name back.
 * The new files are written beside the old ones and are read again and checked. Then one change of a name makes them count. A cut before it leaves the old life, and a cut after it leads to the new one.
 * On a failure the old files are as they were, and it throws: then nobody may start a life here.
 */
export function upgrade(dir: string, keep: (dir: string) => string, steps: readonly Step[] = STEPS): string | undefined {
  refuseNewer(dir, steps.length)
  finish(dir)
  const world = worldIn(dir), to = steps.length
  if (!world) return // nobody has lived here yet
  const from = versionOf(world)
  if (from === to) return
  if (!world.land) throw new Error(noLand(dir))
  let copy: string
  try { copy = keep(dir) } catch (e) { throw new Error(`The life in ${dir} was not brought from version ${from} to version ${to}, because no full copy could be made first: ${messageOf(e)}. ${NOTHING} He was not started.`) }
  try {
    const was = open(dir), is = structuredClone(was)
    for (let v = from; v < to; v++) { try { steps[v]!(is) } catch (e) { throw new Error(`the step from ${v} to ${v + 1} failed: ${messageOf(e)}`) } is[WORLD].version = v + 1 }
    const text = (f: string) => (typeof is[f] === 'string' ? is[f] as string : isDeepStrictEqual(is[f], was[f]) ? readFileSync(join(dir, f), 'utf8') : JSON.stringify(is[f]))
    const written = open(draft(dir, Object.fromEntries(Object.keys(is).map(f => [f, text(f)])))), now = Object.fromEntries(Object.keys(is).map(f => [f, written[f] ?? was[f]])) // as it is on the disk, not as it is in the memory of this program
    whole(now, to); same(was, now, steps.slice(from).flatMap(s => s.changes ?? []))
  } catch (e) {
    drop(dir)
    throw new Error(`The life in ${dir} was not brought from version ${from} to version ${to}: ${messageOf(e)}. ${NOTHING} He was not started. `
      + `To go on with him now, start the program from before this update: it knows version ${from}. A full copy of him is in revisions/${copy}. To put it back: npm run revisions restore ${copy}`)
  }
  try { commit(dir) } catch (e) { throw new Error(!existsSync(join(dir, READY)) ? `The life in ${dir} was not brought to version ${to}: ${messageOf(e)}. ${NOTHING} He was not started.` : `The life in ${dir} is ready in version ${to}, but not all files are in their place: ${messageOf(e)}. The next start goes on with it. Do not start an older program now. A full copy from before is in revisions/${copy}`) }
  return `His life was brought from version ${from} to version ${to}. The full copy from before is ${copy}.`
}
