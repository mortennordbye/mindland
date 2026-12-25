import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { SEED } from './home.ts'
import { Inner } from '../src/server/inner.ts'
import { Memory } from '../src/server/memory.ts'
import { sleepsIn, stays, weigh, type Night } from '../src/server/night.ts'
import { visitorName } from '../src/server/speech.ts'
import { World } from '../src/server/world.ts'
import { HOUR, hourOf } from '../src/shared/clock.ts'
import { BAD_TIME } from '../src/shared/need.ts'
import { deeds, isDeed, isSpeech } from '../src/shared/speech.ts'
import { cutShort } from '../src/shared/state.ts'
import { HIDDEN, SHOWN } from './events.ts'

// A visitor can call himself like a thing that happens to his body. Such a voice is a voice, and nothing that happened.

const NAMES = ['Fell asleep', 'Went to sleep', 'Woke up', 'Woke up from the cold', 'Ate berries', 'Drank water', 'Found out how to fly', 'Sat down', 'Built the wall', 'Was almost dead from cold', 'Became ill from the fish', 'Tried something', 'Lay down on the bare rock']
// These are people, and a reader could take them for an event.
const PEOPLE = ['Ate Berry', 'Ate Bean', 'Ate Nut', 'Saw A Htoo', 'Saw A Moo', 'Saw The Lu']
const said = (at: number) => [...NAMES, ...PEOPLE].map((n, i) => ({ at: at + i, text: `${n} said: "hi"` })), dir = () => mkdtempSync(join(tmpdir(), 'ai-speech-'))

test('a name that begins like an event of the world is a voice without a name, and each event of the world is known here', () => {
  for (const n of NAMES) for (const o of [n, n.toUpperCase(), ` ${n}. Ann`, n.replace('e', 'é')]) assert.equal(visitorName(o), '', o)
  // The fixed words at the start of each event. One word alone is left to the readers: Drew, Hung, Made and Saw are people.
  const fixed = [...SHOWN, ...HIDDEN].map(t => t.split('|')).flatMap(([t, example]) => { const begin = t!.split('…')[0]!.trim(); return begin.split(' ').length > 1 ? [example ?? t!.replaceAll('…', 'thing')] : [] })
  assert(fixed.length > 120)
  assert.deepEqual(fixed.filter(t => visitorName(t)), [], 'new: put how it begins into EVENT in src/server/speech.ts')
  const people = 'Drew|Drew Carey|Wade|Rose|Mark|Will|Grant|Sat|May|Dawn|Ate|Ate Maria|Ate de Jong|Made|Made Wijaya|I Made Wijaya|Hung|Hung An Nguyen|Saw Maung|Sang Woo|Sang A Lee|Put Somchai|Read|Rolled Gold|Cooke|Cook|Dug|Dried|Walker|Let|Laid|Took|Cut|Stood|Woke|Broke|Built|Planted|Caught|Came|Went|Grant Wood|Lay|Left|Played|Threw|Fell|Kept|Slept|Gave|Got'.split('|')
  for (const n of [...people, ...PEOPLE]) assert.equal(visitorName(n), n)
  for (const n of ['Saw a bat', 'Saw the nest', 'Ate berry', 'ATE BERRIES', 'Saw A bat']) assert.equal(visitorName(n), '', n)
})
test('what somebody said is no deed of his, also in a letter', () => {
  for (const { text } of said(0)) { assert(isSpeech(text)); assert(!isDeed(/^\w/, text)) }
  assert(isSpeech(`A letter from ${'x'.repeat(30)} said: "hi"`)); assert(!isSpeech('Said: "Woke up said: hi"'))
  assert.deepEqual(deeds([...said(0), { at: 1, text: 'Woke up' }]).map(e => e.text), ['Woke up'])
})
test('voices with such names, from before, do not break his night, and nothing of them must stay', () => {
  const NOON = Date.UTC(2027, 0, 1), at = NOON - hourOf(NOON) * HOUR + 7 * HOUR, events = [...said(at + HOUR), { at: at + 14 * HOUR, text: 'Went to sleep in the bed' }, ...said(at + 17 * HOUR), { at: at + 22 * HOUR, text: 'Woke up' }]
  assert.deepEqual(sleepsIn(events, 0, 0), [{ start: at + 14 * HOUR, end: at + 22 * HOUR }])
  const day = (strange: boolean) => {
    const m = new Memory(dir()); let night: Night | undefined
    for (let i = 0; i < 8; i++) m.keep({ at: at + i * HOUR, text: `Word${i} thing${i} hill${i}`, kind: 'happened', place: '', feeling: '', mood: 55, strength: 0.5, held: true })
    m.sort(strange ? events : events.filter(e => !isSpeech(e.text)), 0, at + 22 * HOUR, { has: () => false, put: n => { night = n } })
    return [night!.how, night!.lines.filter(l => l.fate === 'stored').length]
  }
  assert.deepEqual(day(true), day(false)); assert.equal(day(true)[0], 'whole')
  for (const { text } of said(at)) {
    assert(!stays({ text }), text)
    const { why } = weigh({ id: 1, at, text, kind: 'happened', place: '', feeling: 'glad', mood: 80, strength: 0.5, back: 0, last: at }, [], { wishes: [], names: [], words: () => new Set(['hill']) })
    assert(why.includes('He felt glad.') && why.some(w => w.startsWith('Somebody spoke')), text)
  }
})
test('they are no habit, no sleep and no taste', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2027, 0, 1, 12) })
  assert(SEED); const w = new World(dir()), s = w.state, memory = new Memory(dir()), inner = new Inner(w, memory), keys = () => memory.tastes.all.map(o => o.key)
  t.after(() => w.stop())
  s.events = [{ at: w.now() - 2, text: 'Ate berries' }, { at: w.now() - 1, text: 'Woke up' }]
  const had = JSON.stringify([s.habits.all, s.habits.last])
  for (const { text } of said(0)) w.changed(text)
  assert.equal(JSON.stringify([s.habits.all, s.habits.last]), had)
  assert.equal(cutShort(s), false)
  inner.after([{ name: 'eat', input: {}, ok: true }], [], '')
  assert.deepEqual(keys().filter(k => k.startsWith('food:')), ['food:berries'])
  for (const n of PEOPLE) { w.hear('hi', n); assert.equal(s.events.at(-1)!.text, `${n} said: "hi"`) }
  assert.equal(JSON.stringify([s.habits.all, s.habits.last]), had); assert.equal(cutShort(s), false)
  w.hear('hi', 'Fell asleep'); assert.equal(s.events.at(-1)!.text, 'A voice said: "hi"'); assert.equal(s.unheard.at(-1)!.name, '')
})
test('a voice with the name of a bad time of his is a voice without a name', () => {
  for (const name of ['Was hungry until it hurt', 'Was thirsty until it hurt', 'Was cold until it hurt', 'Was tired until it hurt', 'Was dirty until it hurt', 'Held it in until it hurt']) { assert.match(`${name}, in the morning`, BAD_TIME); assert.equal(visitorName(name), '') }
})
