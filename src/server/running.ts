import { randomUUID } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, readFileSync, readlinkSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

/**
 * Only one world may live from one folder, also when two containers have the same folder. The file "running" says who has it, and its owner writes a new number of the beat into it every few seconds.
 * No clock is compared, because clocks jump. Who wants the folder counts its own looks: when the beat does not change for many looks in a row, the owner is gone or stands still.
 * An owner that stood still (the computer slept) asks before its next write if the folder is still its own. If not, it ends without a word to the disk.
 */
export type Running = { id: string; pid: number; where: string; beat: number; url?: string; admin?: string }
export type Pace = { beat: number; look: number; looks: number }
const PACE: Pace = { beat: 5000, look: 1000, looks: 25 }

// Without .json in its name, so that it does not come into the copies of him.
const fileOf = (dir: string) => join(dir, 'running')
/** undefined: nobody. An error: the disk does not answer, so nobody knows. */
function note(dir: string): Running | undefined {
  let text: string
  try { text = readFileSync(fileOf(dir), 'utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return; throw e }
  try { return JSON.parse(text) as Running } catch { return { id: text, pid: 0, where: '', beat: 0 } } // a broken note: its owner writes a new one, if there is one
}
/** Where a number of a process means the same process. Two containers on one computer have different ones. */
const here = (() => { try { return `${readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim()} ${readlinkSync('/proc/self/ns/pid')}` } catch { return hostname() } })()
/** Is the number of the process good here? One from another container or computer means something else. */
export const isHere = (r: Running) => !r.where || r.where === here
const alive = (pid: number) => { try { return process.kill(pid, 0) } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' } } // EPERM: it is there, but another user has it
let mine = '' // the folder that this process holds. A note with our number and another id is from a process before us
/** Is its owner gone for sure? Then nobody has to wait after a crash. */
const gone = (r: Running) => (r.where ? r.where === here && (r.pid === process.pid ? r.id !== mine : !alive(r.pid)) : r.pid > 0 && !alive(r.pid)) // without "where": from a program before this one
const answers = (r: Running) => (r.url && (r.where === here || !r.where) ? fetch(`${r.url}/healthz`, { signal: AbortSignal.timeout(2000) }).then(a => a.ok, () => false) : Promise.resolve(false))

/** Looks until the owner has shown that it lives, or is gone or stands still. r: its note, as it was at the last look. */
async function watch(dir: string, pace: Pace): Promise<{ lives: boolean; r?: Running }> {
  const r = note(dir)
  if (!r || gone(r)) return { lives: false, r }
  if (await answers(r)) return { lives: true, r }
  for (let still = 0; still < pace.looks; still++) { // after a sleep of this computer both go on together, so the owner still has all looks that are left
    await sleep(pace.look)
    const now = note(dir)
    if (!now || gone(now)) return { lives: false, r: now }
    if (now.id !== r.id || now.beat !== r.beat) return { lives: true, r: now }
  }
  return { lives: false, r }
}
/** Where the world of this folder runs now, or null. */
export const running = async (dir: string, pace = PACE): Promise<Running | null> => { const { lives, r } = await watch(dir, pace); return lives ? r! : null }

export class Taken extends Error { constructor(r: Running | undefined) { super(`A world runs already with these files${r?.url ? `: ${r.url}` : '.'}`) } } // two would write over each other
export type Hold = { tell(at: { url: string; admin: string }): void; check(): void; end(): void }

/** Takes the folder, or throws Taken. lost: another one has it now. It must end the program at once and write nothing. */
export async function take(dir: string, lost: () => void, pace = PACE): Promise<Hold> {
  mkdirSync(dir, { recursive: true })
  const file = fileOf(dir), id = randomUUID(), temp = `${file}.${id}`, me: Running = { id, pid: process.pid, where: here, beat: 0 }
  const write = () => writeFileSync(temp, JSON.stringify(me))
  const { lives, r } = await watch(dir, pace)
  if (lives) throw new Taken(r)
  try {
    write()
    const last = note(dir) // somebody else can have been faster since the last look
    if (last && (last.id !== r?.id || last.beat !== r.beat) && !gone(last)) throw new Taken(last)
    if (existsSync(file)) { // the owner is gone. When two see this at once, the last one that writes has it, and both look again
      renameSync(temp, file)
      await sleep(pace.look * 2)
    } else try { linkSync(temp, file) } catch (e) { // a link is there only once
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Taken(note(dir))
      renameSync(temp, file); await sleep(pace.look * 2) // a share without links
    }
    const now = note(dir)
    if (now?.id !== id) throw new Taken(now)
  } finally { rmSync(temp, { force: true }) }
  mine = id
  let over = false, asked = [performance.now(), Date.now()]
  const ask = () => { if (over) return; if (note(dir)?.id !== id) { over = true; clearInterval(timer); lost() } else asked = [performance.now(), Date.now()] }
  const timer = setInterval(() => {
    try { ask(); if (over) return; me.beat++; write(); renameSync(temp, file) } catch (e) { console.error('The note of the running world could not be written:', e instanceof Error ? e.message : e) } // a full disk: the next beat tries again
  }, pace.beat)
  return {
    tell(at) { Object.assign(me, at); ask(); if (!over) { write(); renameSync(temp, file) } },
    /** Before a write. To ask each time would be slow, and nobody can take the folder from an owner that asked a moment ago. */
    check() { if (over || Math.abs(performance.now() - asked[0]!) > pace.look || Math.abs(Date.now() - asked[1]!) > pace.look) ask() },
    end() { clearInterval(timer); if (over) return; over = true; try { if (note(dir)?.id === id) rmSync(file, { force: true }) } catch { /* then the next start waits a little */ } },
  }
}
