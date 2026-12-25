import { appendFileSync, closeSync, fstatSync, fsyncSync, ftruncateSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** What was written before this moment is on the disk itself, and not only on its way there. A folder on a share can refuse this for itself, and then the share looks after it. */
export function toDisk(path: string) { const f = openSync(path, 'r'); try { fsyncSync(f) } finally { closeSync(f) } }
export function folderToDisk(dir: string) { try { toDisk(dir) } catch (e) { if (!['EINVAL', 'ENOTSUP', 'EPERM', 'EACCES', 'EISDIR', 'EBADF'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e } }
/** A whole file at once. After a cut there is the old one or the new one, never half of one. sure: also when the power goes. */
export function put(file: string, data: string | Buffer, sure = true) {
  ask()
  writeFileSync(file + '.tmp', data, { flush: sure })
  renameSync(file + '.tmp', file)
  if (sure) folderToDisk(dirname(file))
}
/** More at the end of an open file, or nothing of it: what a full disk took before it stopped goes away again. Else it would stand there twice after the next try. */
function add(f: number, size: number, text: string, sure = false) {
  try { appendFileSync(f, text); if (sure) fsyncSync(f) } catch (e) { try { ftruncateSync(f, size) } catch { /* the part stays */ } throw e }
}
/** One or more whole lines at the end of a file. The rest of a line that a crash cut stays alone on its own line. */
export function append(file: string, text: string) {
  ask()
  const f = openSync(file, 'a+')
  try {
    const { size } = fstatSync(f), last = Buffer.alloc(1)
    if (size) readSync(f, last, 0, 1, size - 1)
    add(f, size, (size && last[0] !== 10 ? '\n' : '') + text, !!life) // a share can say only now that it is full
  } finally { closeSync(f) }
}

// The real life, on a real computer. Without it (a test, a trial or a tool) a failure is an error at once, and nothing is forced to the disk.
let life: { mine: () => void } | undefined
/** mine: is asked before each write, and ends the program when the files belong to another world now. */
export const forLife = (o: typeof life) => { life = o }
/** Are the files still ours? Each way to write asks this first. */
export const ask = () => life?.mine()

// What is not on the disk yet: by itself (it can wait), or because the disk took nothing. The next write takes it along.
const waiting = new Map<string, () => unknown>(), lines = new Map<string, string>()
let failed: string | undefined
/** Why the last write did not work, or undefined when all is on the disk. */
export const unsaved = () => failed
/** Does this file still wait for the disk? */
export const waits = (file: string) => waiting.has(file)
/** It does not go to the disk by itself any more. Only for who writes it again at once. */
export const drop = (file: string) => { waiting.delete(file) }
const MOST = 5e6 // so much text can wait for a full disk

/** One file that does not work must not hold up the others. */
function flush(ours: (file: string) => boolean) {
  const bad: unknown[] = [], each = (file: string, write: () => void, done: Map<string, unknown>) => { if (ours(file)) try { write(); done.delete(file) } catch (e) { bad.push(e) } }
  for (const [file, data] of waiting) each(file, () => put(file, JSON.stringify(data()), !!life), waiting)
  for (const [file, text] of lines) each(file, () => append(file, text), lines)
  if (bad.length) throw bad[0]
}
/** In the real life a full disk must not end him. What could not be written waits, and each write tries all of it again, in every folder. */
function tried(dir: string) {
  if (!life) return flush(f => dirname(f) === dir)
  try {
    ask()
    flush(() => true)
    if (failed) { failed = undefined; console.error('The disk takes his files again.') }
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e)
    if (!failed) console.error('His files could not be written. It is tried again:', why)
    failed = why
  }
}

/** A small file with plain data. A crash never leaves half of it. */
export function load<T>(file: string, empty: T): T {
  waiting.delete(file) // who reads it goes on from what is there
  try { return JSON.parse(readFileSync(file, 'utf8')) as T } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return empty }
}
/** The small file of a part of his world. undefined: it is broken. That counts as empty, and never as a broken life: then the start would go back to an older one and take hours from him. */
export function loadPart<T extends object>(file: string): Partial<T> | undefined {
  try { const f = load<Partial<T> | null>(file, {}); return f && typeof f === 'object' && !Array.isArray(f) ? f : undefined } catch (e) { if (!(e instanceof SyntaxError)) throw e; return undefined }
}
export function save(file: string, data: unknown) { waiting.set(file, () => data); try { tried(dirname(file)) } finally { if (!life) waiting.delete(file) } }
/** For a change that may be lost in a crash. It goes to the disk with the next file of the same folder. */
export const saveLater = (file: string, data: unknown) => { waiting.set(file, () => data) }
/** One more line at the end of a file. A line that was cut stays alone. */
export function addLine(file: string, line: string) {
  const text = `${lines.get(file) ?? ''}${line}\n`
  lines.set(file, text.length > MOST ? `${line}\n` : text)
  try { tried(dirname(file)) } finally { if (!life) lines.delete(file) }
}
/** Lines that leave a small file for one that only grows. They are on the disk itself when this says true, and only then may they leave their old place. */
export function moved(file: string, text: string): boolean {
  try {
    life?.mine()
    const f = openSync(file, 'a')
    try { add(f, fstatSync(f).size, `\n${text}`, !!life) } finally { closeSync(f) } // the end of the file can be half a line
    if (life) folderToDisk(dirname(file))
    return true
  } catch (e) { if (!life) throw e; return false }
}
