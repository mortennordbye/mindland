/** The field of "order" in the sleep, and the probe of it: what it reads from the log, and what it takes for an answer. Made-up evenings. */
import './tmp.ts'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { AT_HOME, GOES_TO, STAYS, withEvening } from '../src/server/then.ts'
import { setGrow } from '../src/shared/grow.ts'
import { DAY, until } from '../src/shared/clock.ts'
import { eveningsOf, faults, housed, LINE, pick, piecesIn, requestOf, withLine, type Kit, type Row } from '../tools/place-probe.ts'

afterEach(() => setGrow([]))
const SLEEP: Anthropic.Tool = { name: 'sleep', description: 'Lie down.', input_schema: { type: 'object', properties: {}, required: [] } }
const HOUSE = 'What you build (close): left half of the roof of pole and reed, worn by the weather; right half of the roof of pole and grass.'
const BORN = Date.UTC(2027, 3, 1) + until(7, Date.UTC(2027, 3, 1)), at = (day: number, h: number) => BORN + (day - 1) * DAY + ((h - 7) * DAY) / 24
const kit: Kit = { system: () => 'You.', tools: { 'as it was': withEvening([SLEEP]), 'with the field': withEvening([SLEEP], true) } }
/** One evening: he puts his axe away in a walk, and then he lies down. */
function log(raws: object[], steps: object[]) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-place-')); mkdirSync(join(dir, 'raw')); const put = (f: string, l: object[]) => writeFileSync(join(dir, f), l.map(o => JSON.stringify(o) + '\n').join(''))
  put('raw/2027-04-08.jsonl', raws); put('journal.jsonl', steps); put('world.json', [{ born: BORN }]); return eveningsOf(join(dir, 'raw'), dir)
}

test('the sleep has the field only for a house with a roof, and all else stays', () => {
  const [a] = withEvening([SLEEP]), [b] = withEvening([SLEEP], true), p = b!.input_schema.properties as Record<string, unknown>
  assert.deepEqual(a!.input_schema.required, ['before', 'tomorrow']); assert.deepEqual(b!.input_schema.required, ['before', 'tomorrow', AT_HOME, GOES_TO])
  delete p[AT_HOME]; delete p[GOES_TO]; assert.deepEqual(p, a!.input_schema.properties)
})
test('an evening comes back from the log with what came of each act, and only the field and the line are new', () => {
  setGrow(['rows', 'evening']); const sent = [{ result_of: 'a', text: 'There is no axe.' }, '[a picture of what he sees]', `Now:\nIt is evening.\n${HOUSE}`]
  const all = log([{ id: 1, sent: ['Now:\nIt is day.'], answer: [{ type: 'thinking', thinking: 'Hm.' }, { type: 'tool_use', id: 'a', name: 'walk_to', input: { target: 'house', then: [{ act: 'pick_up', what: 'axe' }] } }] }, { id: 2, sent, answer: [{ type: 'tool_use', id: 'b', name: 'sleep', input: {} }] }],
    [{ id: 1, at: at(21, 18), kind: 'thought', first: true, did: [{ name: 'walk_to', ok: false }, { name: 'pick_up', ok: true }] }, { id: 2, at: at(21, 19), kind: 'thought', did: [{ name: 'sleep', ok: true }] }])
  assert.deepEqual(all.map(m => [m.id, m.day, m.talk.length]), [[2, 21, 3]]); assert(JSON.stringify(all[0]!.talk).includes('"is_error":true') && !JSON.stringify(all).includes('thinking'))
  for (const line of [true, false]) assert.deepEqual(faults(all[0]!, kit, sent, line), [])
  assert.deepEqual(faults(all[0]!, kit, ['Something else.']), ['not what the log has']); assert(JSON.stringify(requestOf(all[0]!, 'with the field', kit)).includes(LINE))
  assert.equal(pick(all, 1).moments.length, 1); assert.equal(pick([{ ...all[0]!, at: at(21, 15) }], 1).moments.length, 0, 'not in the afternoon')
})
test('a roof that is half done is no house, and the last word about it counts', () => {
  const says = (...t: string[]) => t.map(text => ({ role: 'user' as const, content: [{ type: 'text' as const, text }] }))
  assert(housed(says(HOUSE))); assert(!housed(says(HOUSE.replace('pole and grass', 'pole, half done')))); assert(!housed(says(HOUSE, 'What you build (close): left half of the roof of pole.'))); assert(!housed(says('It rains.')))
})
test('never more than four from one evening, and the same ones each time', () => {
  const talk = [{ role: 'user' as const, content: [{ type: 'text' as const, text: HOUSE }] }], all = Array.from({ length: 24 }, (_, i) => ({ id: i, at: at(21 + (i % 3), 18 + i / 10), day: 21 + (i % 3), talk, tokens: 0 })), ids = pick(all, 1).moments.map(m => m.id)
  assert.equal(ids.length, 12); assert.deepEqual(ids, pick(all, 1).moments.map(m => m.id))
})
test('the line stands before what he wants, behind what lies outside', () => {
  const t = 'Who you are:\nMe.\n\nNow:\nYou are tired.\n\nIt is day 25.\n\nUnder the open sky lies a stick.\n\nWhat you want:\n3. Food.'
  assert.equal(withLine(t), t.replace('stick.\n\n', `stick.\n\n${LINE}\n\n`)); assert.equal(withLine('It rains.\nWhat you work on now is wish 3: Food.'), `It rains.\n${LINE}\nWhat you work on now is wish 3: Food.`); assert.equal(withLine('It rains.'), `It rains.\n${LINE}`)
})
test('only a thing with another place is a piece', () => {
  const row = (v: number, input: object, stop = 'tool_use') => ({ v, stop, content: [{ type: 'tool_use', id: 'x', name: 'sleep', input }] }) as unknown as Row
  assert.deepEqual(piecesIn(row(2, { at_home: 'sticks', goes_to: 'by the fire' })), [{ what: 'sticks', where: 'by the fire' }])
  for (const i of [{}, { at_home: '', goes_to: 'gone' }, { at_home: 'sticks', goes_to: STAYS }]) assert.deepEqual(piecesIn(row(2, i)), [])
  assert.deepEqual(piecesIn(row(2, { at_home: 'sticks', goes_to: 'gone' }, 'max_tokens')), []); assert.equal(piecesIn(row(1, { my_place: [{ what: 'sticks', where: 'gone' }, {}] })).length, 1)
})
