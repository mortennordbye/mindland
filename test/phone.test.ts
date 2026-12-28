/** The window on a phone: what is open there, what one press does, and what the browser keeps of it. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isAway, signOf } from '../src/web/ready.ts'
import { inLine, keptOf, PHONE, press, seenOf, type Part } from '../src/web/phone.ts'

const after = (...all: Part[]) => all.reduce<Part[]>(press, [])

test('it begins calm, and one press opens a thing and the next one closes it', () => {
  assert.deepEqual(seenOf(keptOf(null)), [])
  for (const p of ['time', 'bars', 'map', 'fly', 'alone', 'talk', 'menu'] as const) { assert.deepEqual(seenOf(after(p)), [p]); assert.deepEqual(after(p, p), []) }
})
test('over the lowest line stands one box at a time, and what was open comes back', () => {
  assert.deepEqual(seenOf(after('time', 'bars', 'map', 'menu')), ['menu']); assert.deepEqual(seenOf(after('time', 'bars', 'map', 'menu', 'menu')), ['time', 'bars', 'map'])
  assert.deepEqual(seenOf(after('bars', 'talk')), ['talk']); assert.deepEqual(seenOf(after('bars', 'talk', 'talk')), ['bars']); assert.deepEqual(seenOf(after('bars', 'talk', 'bars')), ['bars'])
  assert.deepEqual(seenOf(after('talk', 'time')), ['talk', 'time'], 'the line on top does not close the field'); assert.deepEqual(seenOf(after('talk', 'menu', 'map')), ['map'])
  assert.deepEqual(seenOf(after('time', 'menu', 'time')), ['time'], 'the menu hid the box, so a press on the line shows it')
})
test('hide all hides all, and the rest comes back as it was', () => {
  const on = after('time', 'fly', 'menu', 'alone')
  assert.deepEqual(seenOf(on), ['alone']); assert.deepEqual(seenOf(press(on, 'alone')), ['time', 'fly'])
})
test('the browser keeps what was chosen, but no open menu and no open field, and what it cannot read is nothing', () => {
  assert.deepEqual(keptOf(after('bars', 'map', 'talk').join(' ')), ['bars', 'map']); assert.deepEqual(keptOf('menu alone'), ['alone'])
  for (const t of ['', '{"map":1}', 'null', 'maps  timebars']) assert.deepEqual(keptOf(t), [])
})
test('the line is short while he sleeps, and no other words are cut', () => {
  const line = (t: string) => inLine(t).filter(([, stays]) => stays).map(([w]) => w).join(''), whole = (t: string) => inLine(t).map(([w]) => w).join('')
  for (const t of ['Asleep until about 22:56', 'Asleep in the shelter until about 22:56']) { assert.equal(line(t), 'Asleep until 22:56'); assert.equal(whole(t), t) }
  assert.equal(line('Resting until 10:00, 10 min your time'), 'Resting until 10:00'); assert.equal(line('Asleep until about 22:56, 1 h 5 min your time'), 'Asleep until 22:56'); assert.equal(whole('Asleep in the shelter until about 22:56, 1 h 5 min your time'), 'Asleep in the shelter until about 22:56, 1 h 5 min your time')
  for (const t of ['Walking about', 'Walking to the pool', 'Asleep']) assert.equal(line(t), t)
})
test('the page has each button of a phone one time, and a computer shows none of them', () => {
  const html = readFileSync(new URL('../src/web/index.html', import.meta.url), 'utf8')
  for (const id of ['line', 'happy', 'to-talk', 'to-menu', 'show-map', 'show-fly', 'hide-all', 'dots']) assert.equal(html.split(`<button id="${id}"`).length, 2, id)
  assert.match(html, /#line, #tabs, #menu, #dots \{ display: none \}/); assert.match(PHONE, /max-width: 700px.*max-height: 500px.*coarse/)
})
test('after days away one button on the first screen opens what he did, and it is never over another one', () => {
  const html = readFileSync(new URL('../src/web/index.html', import.meta.url), 'utf8'), near = /<div id="near">.*<\/div>/.exec(html)?.[0] ?? ''
  assert.match(near, /<button id="away" hidden>While you were away<\/button>/, 'it stands in the row of "Back to him", and that row makes room'); assert(near.indexOf('id="away"') > near.indexOf('id="follow"'))
  assert.match(html, /#away \{ display: none/, 'a computer has the sign on its own button'); assert.match(html, /\.phone:not\(\.past\) #away \{ display: block/, 'not in the past, where the bar stands')
  const left = 1.8e12, long = { from: left, to: left + 5 * 8 * 3_600_000 }
  assert.equal(isAway(signOf(long, 'spring', true)), true); for (const s of [signOf(undefined, 'spring', true), signOf(undefined, undefined, true), signOf(undefined, undefined, false), signOf({ from: left, to: left + 3_700_000 }, undefined, true)]) assert.equal(isAway(s), false, s)
})
