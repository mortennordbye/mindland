/** The question to the guardian angel on the admin page: his life is in danger, he is dead, or he sleeps. Words only, so a test can read them. */
import { clockTime, dayNumber, FAST, HOUR } from '../shared/clock.ts'
import { stepOf } from '../shared/age.ts'
import { ends, killer } from '../shared/body.ts'
import { roundAt, type State } from '../shared/state.ts'

/** died: when, if he is dead. sure: the words to ask once more. act: what the button does. calm: nothing is wrong. also: one more button, before the other. done: so much of the night is over, 0 to 1. */
export type Ask = { act: 'heal' | 'back' | 'wake' | 'normal' | 'fast'; calm?: true; also?: { act: 'fast'; button: string }; done?: number; title: string; bad: string; more: string; button: string; sure?: string; died?: number }

/** Time outside, about. */
function about(ms: number): string {
  const m = ms / 60_000, n = m < 90 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 60)
  return m < 90 ? `${n} minutes` : `${n} hours`
}
/** speed: only when the owner has made this night short. evening: only with that word: the owner can want it for each sleep until the morning, or wants it. */
export function asks(s: State, now: number, name = '', speed?: number, evening?: 'can' | 'asked'): Ask | undefined {
  const he = name || 'The raccoon', d = s.died, step = stepOf(s)
  if (d) {
    const of = d.why === 'old age' ? ' His body is old, so he comes back only for a short time.' : ''
    return {
      act: 'back', title: `${he} is dead`, bad: `He died on day ${dayNumber(s.born, d.at)} at ${clockTime(d.at)}, of ${d.why}.`, more: `He wakes where he died. He loses most of his last day.${of}`, button: 'Bring him back', died: d.at,
      sure: `Bring him back now? He loses most of his last day, and a fear stays with him.${of} A copy of him from before is kept.`,
    }
  }
  if (step !== 'danger' && step !== 'dying') {
    const a = s.activity
    if (evening && !s.waits && a.kind !== 'sleep') return evening === 'can'
      ? { act: 'fast', calm: true, title: `The night of ${name || 'the raccoon'}`, bad: 'He is awake now.', more: 'If you speed up the night, it goes fast each time he sleeps, until the morning. While he is awake, the clock goes at its normal speed.', button: 'Speed up the night' }
      : { act: 'normal', calm: true, title: `The night of ${name || 'the raccoon'}`, bad: 'He is awake now, so the clock goes at its normal speed. When he sleeps, the night goes fast.', more: 'It is so until the morning, or until you press the button.', button: 'Normal speed' }
    if (a.kind !== 'sleep' || (s.waits && s.waits.why !== 'off')) return undefined
    if (speed) {
      const left = (a.until - now) / FAST / 60_000, n = Math.round(left)
      return {
        act: 'normal', calm: true, title: `${he} sleeps`, bad: `The night goes fast. It is ${clockTime(now)}, and he sleeps until about ${clockTime(a.until)}.`, button: 'Normal speed', done: Math.min(1, Math.max(0, (now - a.start) / (a.until - a.start))),
        more: `${left < 0.75 ? 'Less than a minute' : `About ${n} minute${n > 1 ? 's' : ''}`} left. While he dreams, the clock goes at its normal speed.${evening ? ' If he wakes before the morning, the clock is normal until he sleeps again.' : ''}`,
      }
    }
    const before = s.woke ? '' : ' This is the night before his first morning. If you wake him, his life begins now, in the dark.'
    return { act: 'wake', calm: true, title: `${he} sleeps`, bad: `He sleeps until about ${clockTime(a.until)}.${before}`, more: `${before ? 'He' : 'If you wake him, he'} does not know why he is awake, and for some hours he cannot sleep again.${evening ? ' A fast night is for each sleep until the morning.' : ''}`, button: 'Wake him', also: { act: 'fast', button: 'Speed up the night' } }
  }
  const r = roundAt(s, now, s), why = killer(s.body, r), left = ends(s.body, r) * HOUR, old = why === 'old age'
  const how = `${he} is ${step === 'dying' ? 'dying' : 'in danger'}${why ? `${step === 'dying' ? ' of' : ' from'} ${why}` : ''}.`
  return {
    act: 'heal', title: 'His life is in danger', button: 'Heal him',
    bad: `${how} ${s.waits ? 'His body waits now, so it does not get worse.' : left < Infinity ? `If nothing changes, he dies in about ${about(left)}.` : 'It does not get worse now.'}`,
    more: `${old ? 'His body is old, so this helps only for a short time. ' : ''}He does not know that you are there.`,
  }
}
