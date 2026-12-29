/** The clock of the real life. In a short night, which only the owner begins, it runs many times as fast, and nothing is left out: each timer goes off in its order, at its own time. After it his time stays ahead: see time.ts. */
import { join } from 'node:path'
import { dayOf, EVE, FAST, hourOf } from '../shared/clock.ts'
import { stepOf } from '../shared/age.ts'
import { grows } from '../shared/grow.ts'
import { lightHours } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { put, unsaved } from './keep.ts'
import type { Client } from './mind.ts'
import { aheadOf, CLOCK, LONGEST, morningIn, type Clock } from './time.ts'
import type { World } from './world.ts'

const SPARE = 30_000 // the file is so far in front while the night goes fast, so that not each write needs it again. After a crash he is at most so far on
const REST = 5 * 60_000 // after a request that failed: minutes outside, as the first wait for a new try in dreams.ts
/** at: in his time, while the clock is fast. ends: when it goes off by real time, while it is not. */
type Timer = { at: number; ends: number; what: () => void; stop?: () => void }
/** from: his time when it began, or at the last timer. stands: something happens just now, and that takes no time. */
type Run = { from: number; mono: number; stands: boolean; stop: () => void }
/** What a test gives in place of the computer. now can be put back or forward by somebody, mono only goes on. */
type Outside = { now: () => number; mono: () => number; fast: number }

export const inDanger = (s: State): boolean => ['danger', 'dying'].includes(stepOf(s) ?? '')
/** Can this night go fast? Not when his life is in danger: then the owner needs time to help him. */
const canBeShort = (s: State): boolean => s.activity.kind === 'sleep' && !s.died && !s.waits && !inDanger(s)

export class ShortNight implements Clock {
  #world: World | undefined
  #on = false // the owner wants it
  #morning: number | undefined // only with "evening": the day whose morning ends it. Until then each sleep goes fast, and while he is awake the clock is normal
  #open = 0 // requests to a model that have no answer yet. They take real time, so the clock is normal until then
  #rests: NodeJS.Timeout | undefined // after a request that failed
  #ahead: number
  #saved: number
  #kept: number | undefined // the morning in the file
  #saving = false
  #timers: Timer[] = [] // while it is fast: in their order
  #run: Run | undefined // while it is fast
  #dir: string
  #file: string
  #o: Outside

  constructor(dir: string, o: Partial<Outside> = {}) { this.#dir = dir; this.#file = join(dir, CLOCK); this.#ahead = this.#saved = aheadOf(dir); this.#o = { now: () => Date.now(), mono: () => performance.now(), fast: FAST, ...o } }

  /** It never goes past the next timer, also when the computer was busy. So no beat of his world is late. */
  now = (): number => {
    const t = this.#o.now() + this.#ahead, r = this.#run
    return r ? Math.max(t, r.stands ? r.from : Math.min(this.#far(r), this.#timers[0]?.at ?? Infinity)) : t
  }
  /** From here on each change in his world can end the short night, and the pages hear of each new speed. Before the pages listen, so that they get the right one. */
  watch(world: World) {
    this.#world = world; world.on('change', this.look)
    this.#kept = morningIn(this.#dir)
    if (grows('evening') && this.#kept !== undefined && !this.#over(this.#kept)) { this.#morning = this.#kept; this.#on = true } // the program stopped in between
  }
  /** The hour of the first light, when he wakes from a whole night. In winter that is late. */
  #light(): number { return lightHours(this.now(), this.#world!.state).from - 0.25 }
  /** It is that morning, and he is awake. */
  #over(morning: number): boolean { const now = this.now(), d = dayOf(now); return d > morning || (d === morning && hourOf(now) >= this.#light() && this.#world?.state.activity.kind !== 'sleep') }
  /** From the beginning of his evening until the light one wish of the owner is for the whole night. can: he can ask for it now, also while he is awake. asked: he did, and each sleep goes fast. */
  get evening(): 'can' | 'asked' | undefined {
    const s = this.#world?.state, h = hourOf(this.now())
    if (!s || !grows('evening') || !s.woke || s.died || (s.waits && s.waits.why !== 'off') || inDanger(s)) return
    return this.#morning !== undefined && !this.#over(this.#morning) ? 'asked' : h >= EVE || h < this.#light() ? 'can' : undefined
  }
  /** The owner wants it, also when the clock is normal just now. */
  get wanted(): boolean { return this.#on }
  #changed() { setImmediate(() => this.#world?.emit('change')) }
  #far(r: Run) { return Math.floor(r.from + (this.#o.mono() - r.mono) * this.#o.fast) }
  get ahead(): number { return this.#run ? Math.max(this.#ahead, this.now() - this.#o.now()) : this.#ahead }
  /** Only in a short night: how fast it goes now. It is 1 while he dreams. */
  get speed(): number | undefined { return this.#on && this.#can() ? (this.#run ? this.#o.fast : 1) : undefined }
  #can(): boolean { return this.#morning === undefined || !this.#world || canBeShort(this.#world.state) }

  after(ms: number, what: () => void): () => void {
    const t: Timer = { at: 0, ends: 0, what }
    this.#set(t, ms)
    return () => this.#drop(t)
  }
  wait(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise(done => {
      if (signal?.aborted) return done()
      const over = () => { signal?.removeEventListener('abort', over); off(); done() }, off = this.after(ms, over)
      signal?.addEventListener('abort', over)
    })
  }
  #drop(t: Timer) { t.stop?.(); const i = this.#timers.indexOf(t); if (i >= 0) this.#timers.splice(i, 1); if (i === 0) this.#next() }
  #set(t: Timer, ms: number) {
    ms = Math.min(ms > 1 ? ms : 1, LONGEST)
    if (!this.#run) {
      t.ends = this.#o.mono() + ms
      this.#timers.push(t)
      const go = setTimeout(() => { this.#drop(t); t.what() }, ms)
      t.stop = () => clearTimeout(go)
      return
    }
    delete t.stop
    t.at = Math.ceil(this.now() + ms)
    const i = this.#timers.findIndex(o => o.at > t.at)
    this.#timers.splice(i < 0 ? this.#timers.length : i, 0, t)
    if (i === 0 || this.#timers.length === 1) this.#next()
  }
  /** Sets the one real timer for the first of his. */
  #next() {
    const r = this.#run, t = this.#timers[0]
    if (!r || r.stands) return
    r.stop()
    if (!t) return
    const go = setTimeout(() => this.#off(r), Math.max(1, (t.at - this.#far(r)) / this.#o.fast))
    r.stop = () => clearTimeout(go)
  }
  #off(r: Run) {
    const t = this.#timers[0]
    if (this.#run !== r || !t) return
    if (this.#far(r) < t.at) return this.#next()
    r.from = Math.max(t.at, this.#o.now() + this.#ahead) // the second one is more when the computer itself was asleep
    r.stands = true
    this.#keep(r.from)
    this.#timers.shift()
    // What waits for this timer comes before the next one, and visitors get their turn.
    const on = setImmediate(() => { r.stands = false; r.mono = this.#o.mono(); this.#next() })
    r.stop = () => clearImmediate(on)
    try { t.what() } finally { this.look() }
  }
  /** So far ahead is he for good, when it is this time for him. */
  #keep(t: number) { this.#ahead = Math.max(this.#ahead, t - this.#o.now()) }

  /** The owner makes this one night short. With "evening" that is each sleep until the morning. */
  begin() {
    const now = this.now(), h = hourOf(now)
    this.#on = true; this.#morning = grows('evening') && this.#world && (h >= EVE || h < this.#light()) ? dayOf(now) + (h < EVE ? 0 : 1) : undefined
    if (this.#morning !== undefined) try { this.#write(this.ahead) } catch (e) { this.end(); throw e }
    clearTimeout(this.#rests); this.#rests = undefined; this.#turn(true)
  }
  /** Normal speed, until the owner asks again. */
  end() {
    if (!this.#on) return
    this.#on = false; this.#morning = undefined
    this.#turn(true)
    try { this.#write(this.#ahead) } catch { /* the file is a little in front, and that is good too */ }
  }
  /** The program stops. The clock is normal again, and the wish for this night stays in the file: the next start goes on with it. */
  close() {
    if (!this.#on) return
    this.#on = false; this.#turn(true)
    try { this.#write(this.#ahead) } catch { /* as in end() */ }
  }
  look = () => {
    const s = this.#world?.state, m = this.#morning
    if (!this.#on || !s) return
    if (unsaved() || (m === undefined ? !canBeShort(s) : s.died || inDanger(s) || this.#over(m))) this.end()
    else if (m !== undefined) this.#turn()
  }
  /** tell: also when the speed is the same. */
  #turn(tell = false) {
    const fast = this.#on && !this.#open && !this.#rests && this.#can()
    if (fast === !!this.#run) return tell ? this.#changed() : undefined
    const now = this.now(), mono = this.#o.mono(), all = this.#timers.splice(0).map(t => { t.stop?.(); return { t, ms: this.#run ? t.at - now : t.ends - mono } })
    this.#run?.stop()
    this.#keep(now)
    const r: Run | undefined = this.#run = fast ? { from: now, mono, stands: !!fast, stop: () => {} } : undefined // it stands until all are set, so that none moves
    for (const { t, ms } of all) this.#set(t, ms)
    if (r) { r.stands = false; r.mono = this.#o.mono(); this.#next() }
    this.#changed()
  }

  /** The same client, but while a request is open the clock is normal: an answer takes real time, and he must not sleep past it. */
  held(client: Client): Client {
    return { messages: { create: async body => {
      this.#open++; this.#turn()
      try { return await client.messages.create(body) } catch (e) {
        if (this.#on) { clearTimeout(this.#rests); this.#rests = setTimeout(() => { this.#rests = undefined; this.#turn() }, REST).unref() }
        throw e
      } finally { this.#open--; this.#turn() }
    } } }
  }

  /** Comes before each write of his files. The file of the clock may never be behind them: after a crash his world would stand in the future, and he would not start. */
  first = () => { if (!this.#saving && this.ahead > this.#saved) this.#write(this.ahead + SPARE) }
  #write(ahead: number) {
    const morning = this.#morning
    if (ahead === this.#saved && morning === this.#kept) return
    this.#saving = true
    try { put(this.#file, JSON.stringify({ ahead, ...(morning !== undefined && { morning }) })); this.#saved = ahead; this.#kept = morning } finally { this.#saving = false }
  }
}
