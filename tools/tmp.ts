/** A folder of our own for all that a program lays in the temporary folder, and the way to take it away again. For tools/test.ts and for test/tmp.ts. */
import { chmodSync, lstatSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** From now on tmpdir() gives a new folder, here and in each program that this one starts. Gives what takes it away. */
export function ownTmp(name: string): () => void {
  const was = process.env.TMPDIR, dir = mkdtempSync(join(realpathSync(tmpdir()), name)) // a test hands folders to git and node, and these know only the real path
  process.env.TMPDIR = dir
  return () => { if (was === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = was; clear(dir) }
}
const open = (dir: string) => { chmodSync(dir, 0o700); for (const f of readdirSync(dir)) if (lstatSync(join(dir, f)).isDirectory()) open(join(dir, f)) }
function clear(dir: string) {
  const rm = () => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) // a program that is just ending may still write
  try { rm() } catch { try { open(dir); rm() } catch (e) { console.error(`This folder stays: ${dir}. ${(e as Error).message}`) } } // a test took away the right to write, and failed before it gave it back
}
