/** "What he has learned to do" on the page: the words for a grade, for what is missing, for his rules and for his skills. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { WiseShown } from '../src/shared/wise.ts'
import { learnedOf, OPEN } from '../src/web/learned.ts'

const wise = (more: Partial<WiseShown> = {}): WiseShown => ({ grade: 1, next: [], rules: [], skills: [], ...more })
const rule = (words: string, n: number, firm: boolean) => ({ words, for: n, firm })

test('nothing is shown when the part is off, or when the grade is one that the page does not know', () => {
  assert.equal(learnedOf(undefined), null); assert.equal(learnedOf(wise({ grade: 9 as never })), null)
})
test('his grade has a name and a step, and only what is still missing is told', () => {
  const l = learnedOf(wise({ next: [{ what: 'nights under his own cover', have: 8, need: 10 }, { what: 'Rains that he waited out dry or under a roof', have: 2, need: 2 }, { what: 'Food kept over a night', have: 0, need: 1 }] }))!
  assert.deepEqual([l.grade, l.step], ['Has come through', 2])
  assert.equal(l.next, 'Next: Knows his place. Nights under his own cover: 8 of 10. Food kept over a night: not yet.')
  assert.deepEqual([learnedOf(wise({ grade: 0 }))!.step, learnedOf(wise({ grade: 4 }))!.step], [1, 5]); assert.equal(learnedOf(wise({ grade: 4 }))!.next, 'This is the last step.')
})
test('firm rules come first, and only a few are open at once', () => {
  const given = [rule('a', 1, false), rule('b', 3, true), rule('c', 2, false), rule('d', 5, true), rule('e', 2, false)], l = learnedOf(wise({ rules: given }))!
  assert.deepEqual([...l.rules, ...l.more].map(r => r.words), ['d', 'b', 'c', 'e', 'a']); assert.equal(l.rules.length, OPEN)
  assert.equal(l.rules[0]!.says, 'It was so 5 times. Firm.'); assert.equal(l.more.at(-1)!.says, 'It was so one time. Not firm yet.')
  assert.deepEqual(given.map(r => r.words), ['a', 'b', 'c', 'd', 'e'], 'the view stays as it came')
})
test('his skills are words', () => {
  assert.equal(learnedOf(wise({ skills: [{ name: 'fire', word: 'not learned' }, { name: 'building', word: 'he begins to know it' }] }))!.skills, 'Fire: not learned. Building: he begins to know it.'); assert.equal(learnedOf(wise())!.skills, '')
})
test('what he wrote is set as text, never as HTML', () => {
  const words = '<img src=x onerror=alert(1)>', code = readFileSync(new URL('../src/web/learned.ts', import.meta.url), 'utf8')
  assert.equal(learnedOf(wise({ rules: [rule(words, 2, false)] }))!.rules[0]!.words, words); assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|outerHTML/)
})
