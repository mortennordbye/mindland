/** What a visitor may read of what he did: all that somebody beside him could see, and nothing of what is only his. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isHis, visible } from '../src/shared/visible.ts'
import { HIDDEN, NO_EVENT, SHOWN } from './events.ts'
import { eventTexts, stringsOf } from './texts.ts'

const text = (o: string) => o.split('|')[0]!, example = (o: string) => o.split('|')[1] ?? o.replaceAll('…', 'thing')

test('each text that can be an event is marked as shown or hidden', () => {
  const marked = [...SHOWN, ...HIDDEN, ...NO_EVENT].map(text), found = eventTexts()
  assert.equal(new Set(marked).size, marked.length, 'one mark for each')
  assert.deepEqual(found.filter(t => !marked.includes(t)), [], 'new: put these into a list in test/events.ts, and what a visitor may read into src/shared/visible.ts')
  assert.deepEqual(marked.filter(t => !found.includes(t)), [], 'the code does not say these any more')
  assert(found.length > 150)
})
test('the marks are what a visitor gets', () => {
  assert.deepEqual(SHOWN.map(example).filter(t => !visible(t)), []); assert.deepEqual(HIDDEN.map(example).filter(t => visible(t)), [])
})
test('his work in the ground is seen, and the names that he gave are not', () => {
  for (const t of ['Dug a hole', 'Laid the path of flat stones', 'Laid the ground with sticks', 'Closed a hole in the ground', 'Took flat stones up from the ground', 'Took off the woven cloak', 'A pot broke in the fire']) { assert.equal(visible(t), t); assert(isHis(t) || t.startsWith('A pot')) }
  for (const t of ['Changed Rex', 'Rex fell to pieces', 'Named the hedgehog Rusk', 'Named a place Stillwater', 'Took the name Bo', 'Laid the "secret" path', 'Took a rest from it all']) assert.equal(visible(t), null, t)
})
test('the texts are found in code of each form', () => {
  assert.deepEqual(stringsOf("const a = 'Dug a hole' // 'no'\n/* 'no' */ const r = /['\"`/]/.test(b) ? `Laid ${x ? 'one' : `two ${y}`} down` : \"it's\""), ['Dug a hole', 'one', 'two …', 'Laid … down', "it's"])
})
