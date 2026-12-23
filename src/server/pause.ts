import { DAY, HOUR } from '../shared/clock.ts'
import { live, walkEnd, type State } from '../shared/state.ts'

/** Longer than this without a sign of life: the computer was asleep or off. */
export const GAP = HOUR

/** The clock was wrong: more than this ahead of the time now is no small correction. */
export const AHEAD = 2 * 60_000
const isTime = (n: number) => n > 1e12 && n < 1e14
/** Every time in it that comes after now moves back by so much. What was before stays: that was a good time. */
export function setBack<T>(v: T, now: number, by: number): T {
  if (typeof v === 'number') return (isTime(v) && v > now ? v - by : v) as T
  if (Array.isArray(v)) return v.map(e => setBack(e, now, by)) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, e]) => [k, setBack(e, now, by)])) as T
  return v
}

/** His whole world goes back with the clock. Between the two he got no older, so that time leaves "away" too. */
export function wentBack(s: State, now: number, by: number): State { return { ...setBack(s, now, by), ...(s.away !== undefined && { away: s.away - (s.born > now ? 0 : by) }) } } // one from before that field has none

/** So long a clock that went back can be wrong before he believes it. */
export const BELIEVED = 3 * HOUR
/**
 * The time of his life. When the clock of the computer goes back, nobody knows at first if it is wrong now or was wrong before. So his time goes on from where it was.
 * If the clock comes back by itself, nothing has happened to him. If it stays for BELIEVED, believe() says true, and then the world brings his times back to it.
 */
export function steady(clock: () => number): { now(): number; believe(): boolean } {
  let last = -Infinity, off = 0, since = 0
  return {
    now() {
      const t = clock()
      if (off && t >= last) off = 0 // it is right again
      if (t + off < last - AHEAD) { off = last - t; since = t }
      return (last = t + off)
    },
    believe() { if (!off || clock() - since < BELIEVED) return false; off = 0; last = clock(); return true },
  }
}

/**
 * Time went on, but nobody was there to act for him. The rule: he slept all that time.
 * So he is not tired, and the rest of his body is as it was before: not worse, and not better. A danger that he was in is still there. The weather, the fire and the garden went on. What he had stored is as he left it.
 */
export function sleptThrough(s: State, from: number, now: number): State {
  // held() has moved the times of his needs already for a part of it, or for all.
  const by = now - from, rest = Math.max(0, now - s.body.at), on = (t: number) => Math.min(t + rest, now), later = (t: number) => Math.min(t + by, now), a = s.activity
  const garden = live({ ...s, away: (s.away ?? 0) + rest, activity: { kind: 'sleep', start: from, until: now, bed: true } }, now)
  const move = Math.max(0, now - (a.kind === 'walk' ? walkEnd(a) : a.kind === 'idle' ? now : a.until)) // what he had begun ends now
  return {
    ...s, rows: garden.rows, fires: garden.fires, built: garden.built, woke: now, slept: now,
    ate: later(s.ate), drank: later(s.drank), relieved: on(s.relieved), washed: on(s.washed), fun: { ...s.fun, at: on(s.fun.at) }, mood: { ...s.mood, at: now },
    activity: a.kind === 'walk' ? { ...a, start: a.start + move } : a.kind === 'idle' ? a : { ...a, start: a.start + move, until: a.until + move },
    body: { ...s.body, at: now, sick: s.body.sick && s.body.sick + rest }, glow: s.glow > now - rest ? s.glow + rest : s.glow,
  }
}
export const howLong = (ms: number) => (ms > 1.5 * DAY ? 'for a very long time' : ms > 8 * HOUR ? 'for a long time' : 'for some time')
