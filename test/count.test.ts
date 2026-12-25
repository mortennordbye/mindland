/** How many he takes is what he says, in whatever words. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupIn, parse, some, STUFF } from '../src/shared/craft.ts'

const SAID: [string, number][] = [
  ['the two sticks', 2], ['my 2 sticks', 2], ['a couple of sticks', 2], ['a pair of sticks', 2], ['both sticks', 2], ['fifteen sticks', 15], ['twenty-one sticks', 21], ['thirty sticks', 30], ['a dozen sticks', 12], ['half a dozen sticks', 6],
  ['a few sticks', 3], ['a few more sticks', 3], ['another stick', 1], ['one more stick', 1], ['one of my sticks', 1], ['a stick', 1], ['an old stick', 1], ['about 5 sticks', 5], ['all 4 sticks', 4], ['my last 2 sticks', 2], ['no more than two sticks', 2],
  ['2x sticks', 2], ['sticks (3)', 3], ['sticks x3', 3], ['3-4 sticks', 3], ['2.5 sticks', 3], ['100 sticks', 60], ['a bundle of 5 sticks', 5], ['half a stick', 1], ['1/2 stick', 1],
  ['another two sticks', 2], ['another 3 sticks', 3], ['two more sticks', 2], ['a whole dozen sticks', 12], ['a good few sticks', 3], ['the last few sticks', 3], ['bundle of 3 sticks', 3], ['five hundred sticks', 60], ['5 or 6 sticks', 5],
  // no number: he means what is there
  ['both arms full of sticks', 0], ['my two paws full of sticks', 0], ['two armfuls of sticks', 0], ['the two-pronged stick', 0], ['the three foot long stick', 0], ['the two metre long sticks', 0], ['a three foot long stick', 1], ['a two-pronged stick', 1],
  ['sticks', 0], ['the sticks', 0], ['some sticks', 0], ['all my sticks', 0], ['a big pile of sticks', 0], ['a lot of sticks', 0], ['all but two sticks', 0], ['a constructor stick', 1], ['__proto__ stick', 0],
]
test('the number in his words is the number that he means', () => {
  for (const [said, n] of SAID) assert.deepEqual(parse(said), { what: 'stick', n }, said)
  assert.deepEqual(['the 3 bunches of long grass', 'a bunch of long grass', 'five lumps of clay', 'two balls of thread', 'a piece of bark', 'two armfuls of leaves', 'my two paws full of berries'].map(t => parse(t)!.n), [3, 1, 5, 2, 1, 2, 0])
  assert.deepEqual([groupIn('the two pieces of firewood', () => true)!.n, groupIn('wood', () => true)!.n], [2, 0])
})
test('what the world tells him with a number he can say again', () => {
  for (const what of Object.keys(STUFF)) for (const n of [1, 2, 7, 30]) assert.deepEqual(parse(some(n, what)), { what, n })
})
