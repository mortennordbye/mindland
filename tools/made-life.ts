/** node tools/made-life.ts <folder> <days>   A made-up busy life without Claude. It ends some hours ago, because its last act can go on for long and no life may be ahead of the clock. Only for work on the look back. */
import { existsSync } from 'node:fs'
import { mock } from 'node:test'
import { Journal } from '../src/server/journal.ts'
import { Memory } from '../src/server/memory.ts'
import { Past } from '../src/server/past.ts'
import { outside } from '../src/server/window.ts'
import { Sense } from '../src/server/wander.ts'
import { World } from '../src/server/world.ts'
import { DAY, dayOf, HOUR, MINUTE } from '../src/shared/clock.ts'
import { dayStart } from '../src/shared/past.ts'
import { feelingOf } from '../src/shared/state.ts'

const [dir = '', much = '60'] = process.argv.slice(2), days = Number(much)
if (!dir || existsSync(dir) || !(days > 0)) { console.error('Use: a new folder, and a number of days'); process.exit(1) }
const real = Date.now() - DAY / 2, start = dayStart(dayOf(real) - days + 1) + 8 * HOUR
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: start })
const w = new World(dir), journal = new Journal(dir), memory = new Memory(dir)
w.pauses = false
const past = new Past(dir, () => ({ name: w.state.name, state: w.state, page: null }), v => outside({ ...v, now: 0, cost: null }), w)
w.on('change', past.note)
w.on('event', (text: string) => journal.write({ at: Date.now(), kind: 'event', feeling: feelingOf(w.state, Date.now()).word, mood: Math.round(w.state.mood.level), place: '', text }))
w.startName('Test')

const pass = (ms: number) => { for (let k = 0; k < ms; k += 1000) mock.timers.tick(Math.min(1000, ms - k)) }
const settle = () => { while (w.state.activity.kind !== 'idle') { const a = w.state.activity; pass(Math.min(60_000, Math.max(1000, 'until' in a ? a.until - Date.now() : 2000))) } }
const thinks = ['The water is quiet today.', 'I want to see what is behind the hill.', 'The smooth stone is warm from the sun.', 'I like to sit here.', 'It smells of rain.']

const sense = new Sense(w, rnd)
/** His good sense keeps him alive and builds, and now and then he says or feels something. */
function act() {
  const d = rnd()
  if (d < 0.02) w.say(pick(thinks))
  else if (d < 0.05) w.feel(pick(['calm', 'curious', 'a little alone']), 'The day is long.')
  sense.step()
  settle()
}

const began = performance.now()
let day = dayOf(start), selves = 0, thought = 0
while (Date.now() < real) {
  w.describe()
  act()
  await null // the world tells what happened in a moment of its own, so let that come before the clock goes on
  if (rnd() < 0.004) w.hear(pick(['Hello, how are you?', 'It is a nice day.', 'What do you do?']), pick(['Anna', 'Bo', '']))
  const at = Date.now()
  if (at - thought > 2 * MINUTE) journal.write({ at: thought = at, kind: 'thought', feeling: feelingOf(w.state, at).word, mood: Math.round(w.state.mood.level), place: '', self: [pick(thinks)], usd: 0.002, first: rnd() < 0.05 })
  if (rnd() < 0.01) memory.keep({ at, text: `${pick(thinks)} It was day ${dayOf(at) - dayOf(start) + 1}.`, kind: 'happened', place: 'pool', feeling: 'calm', mood: 60, strength: rnd() })
  if (rnd() < 0.002) memory.wishes.add?.(pick(['See the hill', 'Make a warm bed', 'Find the hedgehog']), '', at, w.state.born)
  if (dayOf(at) !== day) {
    day = dayOf(at)
    memory.night(at - DAY / 3, at, `I walked on the water and it did not move. Dream ${day - dayOf(start)}.`, day % 7 === 0 ? `I am Test. I live by the pool. This is how I see myself for the ${++selves}. time.` : '')
    await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r))
  }
  pass(Math.min(Math.max(1000, real - Date.now()), 4000 + rnd() * 20_000)) // his body does the rest of the time
}
w.save(); w.stop()
for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r))
console.log(`${days} days in ${((performance.now() - began) / 1000).toFixed(0)} s`)
process.exit(0)
