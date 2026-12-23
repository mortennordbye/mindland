import { clockTime, DAY, dayNumber } from '../shared/clock.ts'
import { daysOf, graveOf, GREY, GROWN, stepOf, yearsOf } from '../shared/age.ts'
import { course, spent } from '../shared/body.ts'
import { roundAt, whyNow, type State } from '../shared/state.ts'

const OF = { thirst: 'He has had no water for a long time.', hunger: 'He has had no food for a long time.', cold: 'He is much too cold.', illness: 'He is ill.', wound: 'He has a bad wound.', 'no sleep': 'He has not slept enough.', dirt: 'His fur is full of dirt.', age: 'He is very old, and his body has no more strength.' } as Record<string, string>

/** Is this still the world that the page began with? After a new life, or in another land, the page must begin again. */
export const sameWorld = (a: Pick<State, 'land' | 'born'>, b: Pick<State, 'land' | 'born'>) => a.born === b.born && a.land.seed === b.land.seed && a.land.version === b.land.version && String(a.land.from) === String(b.land.from)

/** How near he is to death, for the person who looks. Words, no advice. Empty when he is well. */
export function howHeIs(s: State, now: number, name = ''): string {
  const step = stepOf(s), d = s.died, why = whyNow(s, now), r = roundAt(s, now, s), goes = course(s.body, r), up = goes === 'better', of = goes === 'age' ? 'He is very old, and his body gets weaker each day.' : OF[why.find(o => o.perHour < 0)?.why ?? ''] ?? '', he = name || 'He'
  if (d) return `${he} died on day ${dayNumber(s.born, d.at)} at ${clockTime(d.at)}, of ${d.why}. He lived ${daysOf(s)}.${graveOf(s, now) ? ' This is his grave. His diary and all his days are still here.' : ''}`
  const back = s.back.at(-1)?.at, came = back !== undefined && now - back < 3 * DAY ? `He died, and he came back on day ${dayNumber(s.born, back)} at ${clockTime(back)}. ` : ''
  return came + aliveNow()
  function aliveNow() {
  if (s.waits && step !== 'well') return 'He is weak, and his body waits. No harm comes to him now.'
  if (step === 'dying') return up ? 'He was almost dead, and he comes back slowly.' : `He is dying. ${of}${spent(r) ? '' : ' He can still come back.'}`
  if (step === 'danger') return up ? 'He is very weak, but he gets better.' : `He is in danger. ${of}`
  if (step === 'weak') return up ? 'He is weak, and he gets better.' : `He is weak. ${of}`
  return s.body.fear >= 38 ? 'He is afraid.' : ''
  }
}
export const ageOf = (s: State, now: number) => { const y = yearsOf(s, now); return s.died ? '' : y < GROWN ? 'He is young.' : y < GREY ? 'He is grown up.' : 'He is old.' }
