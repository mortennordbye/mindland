/** What he did lately, and what stands of what he builds: the box "On his mind" says only what the events and the world say. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { building, lately } from '../src/server/lately.ts'
import { DAY, MINUTE } from '../src/shared/clock.ts'
import type { Built } from '../src/shared/made.ts'

const NOW = Date.UTC(2027, 0, 9), of = (...all: string[]) => all.map((text, i) => ({ at: NOW - (all.length - i) * 5 * MINUTE, text })), rows = (...all: string[]) => lately(of(...all), NOW).map(d => d.text)

test('walking, sitting, standing up, looking and what is only his are left out', () => {
  assert.deepEqual(rows('Walked to the lake', 'Sat down to rest', 'Stood up again', 'Saw the dog near the pool', 'A blue tit lands on the grass.', 'Kept a thought', 'Went behind a tree', 'Woke up', 'Said: "Hello, dog."', 'The hat fell to pieces', 'Washed'), ['Washed'])
  assert.deepEqual(rows(), [])
})
test('at most four, the newest first, and none from more than a day ago', () => {
  const list = of('Washed', 'Drank water', 'Ate roots', 'Watered the plants', 'Read a letter')
  assert.deepEqual(lately(list, NOW).map(d => d.text), ['Read a letter', 'Watered the plants', 'Ate roots', 'Drank water']); assert.equal(lately(list, NOW)[0]!.at, list[4]!.at)
  assert.deepEqual(lately([{ at: NOW - DAY - 1, text: 'Washed' }, { at: NOW + 1, text: 'Drank water' }], NOW), [])
})
test('what belongs together is one line, with the time of its end', () => {
  const list = of('Gathered 3 poles', 'Walked to the post', 'Laid down 3 poles')
  assert.deepEqual(lately(list, NOW), [{ at: list[2]!.at, text: 'Carried 3 poles to the post' }])
  assert.deepEqual(rows('Cooked fish over the fire', 'Ate cooked fish'), ['Cooked and ate fish'])
  assert.deepEqual(rows('Gathered 3 roots', 'Walked to the basket', 'Put roots in the basket'), ['Gathered 3 roots and put them in the basket'])
  assert.deepEqual(rows('Gathered 1 bunch of herbs', 'Hung herbs on the drying rack'), ['Gathered 1 bunch of herbs and hung it on the drying rack'])
  assert.deepEqual(rows('Tried to make a fire', 'Made a fire'), ['Made a fire']); assert.deepEqual(rows('Worked on the post', 'Worked on the post', 'Built the post'), ['Built the post'])
  assert.deepEqual(rows('Ate roots', 'Walked to the lake', 'Ate roots'), ['Ate roots'])
})
test('what does not belong together stays as the events say it', () => {
  assert.deepEqual(rows('Gathered 3 poles', 'Laid down 3 poles'), ['Laid down 3 poles', 'Gathered 3 poles'], 'nobody says where to'); assert.deepEqual(rows('Gathered 3 poles', 'Put roots in the basket'), ['Put roots in the basket', 'Gathered 3 poles'])
  assert.deepEqual(rows('Cooked fish over the fire', 'Ate berries'), ['Ate berries', 'Cooked fish over the fire']); assert.deepEqual(rows('Tried to dig for roots. It did not work'), ['Tried to dig for roots. It did not work'])
  const far = [{ at: NOW - DAY / 2, text: 'Gathered 3 roots' }, { at: NOW, text: 'Put roots in the basket' }]; assert.equal(lately(far, NOW).length, 2)
})
test('he talked with somebody only when he answered', () => {
  assert.deepEqual(rows('Morten said: "Hello"', 'Said: "Hello, Morten."', 'Morten said: "Washed"', 'Said: "Yes."'), ['Talked with Morten']); assert.deepEqual(rows('Morten said: "Hello"', 'Washed'), ['Washed'])
  assert.deepEqual(rows('A voice said: "Hello"', 'Kari said: "Hi"', 'Said: "Hello."'), ['Talked with somebody and Kari'])
  assert.deepEqual(lately([{ at: NOW - 60 * MINUTE, text: 'Morten said: "Hello"' }, { at: NOW, text: 'Said: "Hello, dog."' }], NOW), [])
})

const part = (what: string, side: string, left = 0, site = 's1', at = 1) => ({ id: what + side + site, what, name: what, side, x: 0, z: 0, turn: 0, craft: 1, at, mix: {}, work: 2, left, wear: 0, site }) as unknown as Built
const CORNERS = ['back left', 'back right', 'front left', 'front right'], posts = CORNERS.map(c => part('post', c)), walls = ['back', 'left', 'right', 'front'].map(c => part('wall', c))
test('of a building it counts only what stands', () => {
  const b = building({ built: [posts[0]!, part('post', 'back right', 1.9)] })!
  assert.deepEqual([b.what, b.stands, b.then, b.parts.map(p => `${p.has}/${p.of}`)], ['a house', '1 of 4 posts stands', 'Then beams, roof, walls, door', ['1/4', '0/1', '0/2', '0/4', '0/1']])
  const line = (...built: Built[]) => { const b = building({ built }); return b && [b.stands, b.then] }
  assert.deepEqual(line(...posts), ['All 4 posts stand', 'Then beams, roof, walls, door']); assert.deepEqual(line(...posts.slice(1)), ['3 of 4 posts stand', 'Then beams, roof, walls, door'])
  assert.deepEqual(line(...posts, part('beams', ''), part('roof', 'left')), ['One half of the roof is on', 'Then walls, door']); assert.deepEqual(line(...posts, part('beams', ''), part('roof', 'left'), part('roof', 'right'), ...walls), ['All 4 walls stand', 'Then door'])
})
test('no building, a whole one and a few begun posts show nothing', () => {
  const house = [...posts, part('beams', ''), part('roof', 'left'), part('roof', 'right'), ...walls, part('door', 'front')], shelter = [part('frame', '', 0, 's2'), part('cover', '', 0, 's2')]
  for (const built of [[], house, shelter, [part('post', 'back left', 1)]]) assert.equal(building({ built }), null)
  const b = building({ built: [...house, shelter[0]!] })!; assert.deepEqual([b.what, b.stands, b.then], ['a shelter', 'The leaning sticks stand', 'Then the cover'])
})
