import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'esbuild'
import * as THREE from 'three'
import type { State } from '../src/shared/state.ts'
import { SPEED } from '../src/shared/state.ts'
import { homesOf, outOf, standing, type Built } from '../src/shared/made.ts'
import { homeland, openLand, PIECE } from '../src/shared/terrain.ts'
import { ground } from '../src/shared/land.ts'
import { Fly, freeSide, goRound, hidden, openSide, photoFrom } from '../src/web/fly.ts'
import { behindBuilt, behindBushes, bushesFrom, followed, riseOf, roomAt, sideOf } from '../src/web/sight.ts'
import { Pace } from '../src/web/pace.ts'
import { open } from '../src/web/known.ts'
import { namesOn } from '../src/web/map.ts'
import { HOLD, paws } from '../src/web/paws.ts'
import { aimOf, planOf } from '../src/web/progress.ts'
import { sameWorld } from '../src/web/life.ts'
import { doesFor, doing, enough, eyesOf, heard, lastOf, mindWords, ofHim } from '../src/web/words.ts'
import { SHOWN } from './events.ts'

const g = globalThis as Record<string, unknown>

test('the page about his life brings no land of its own, because no land is open there', async () => {
  const out = await build({ entryPoints: ['src/web/progress.ts'], bundle: true, write: false, metafile: true, format: 'esm', logLevel: 'silent' })
  assert.deepEqual(Object.keys(out.metafile.inputs).filter(f => /known\.ts|seen\.ts|pieces\.ts/.test(f)), [])
})

test('the picture of a day shows the largest new thing, or his home when nothing is new, and not from before it stood', () => {
  const thing = (id: string, what: string, x: number, at: number, more = {}) => ({ id, what, name: what, x, z: 0, turn: 0.5, at, left: 0, ...more }), trap = thing('a', 'fish trap', 30, 5), wall = thing('b', 'wall', 8, 3, { site: 's1' }), mat = thing('c', 'bed of leaves', 20, 9), home: [number, number] = [8, 0], him: [number, number] = [1, 1]
  assert.deepEqual([aimOf([trap, wall, mat], [trap, wall, mat], home, him).at, aimOf([trap, wall], [], home, him).since], [[8, 0], 3]); assert.deepEqual(aimOf([trap], [trap, wall], home, him).at, [30, 0])
  assert.deepEqual(aimOf([thing('d', 'fish trap', 40, 9), trap], [], home, him).at, [40, 0], 'of two as large the newest'); assert.deepEqual(aimOf([thing('e', 'wall', 50, 9, { site: 's2', left: 2 }), trap], [], home, him).at, [30, 0], 'one that is done comes first')
  const calm = aimOf([], [trap, wall], home, him); assert.deepEqual([calm.at, calm.since], [[8, 0], 0]); assert(calm.far > aimOf([trap], [], home, him).far, 'a small thing from nearer')
  assert.deepEqual(aimOf([], [trap], undefined, him).at, [30, 0]); assert.deepEqual(aimOf([], [], undefined, him).at, him)
})
test('the plan of a day grows until it holds all that stands, also when the page cuts it, and it has a limit', () => {
  const holds = (all: [number, number][], w: number, h: number) => { const p = planOf(all, [0, 0], w, h), fx = Math.min(1, w / h) / 2, fz = Math.min(1, h / w) / 2; return { ...p, all: all.every(([x, z]) => Math.abs(x - p.x) < p.across * fx && Math.abs(z - p.z) < p.across * fz) } }
  assert.deepEqual(planOf([[2, 3], [-4, 1]], [0, 0], 600, 600), { x: 0, z: 0, across: 30 }); assert.equal(planOf([], [5, 6], 600, 600).x, 5)
  for (const [w, h] of [[380, 237], [400, 600], [600, 600]] as const) { const p = holds([[0, 0], [45, 0], [10, -38]], w, h); assert(p.all && p.across > 30 && p.across <= 160, `${w} ${h} ${p.across}`) }
  assert.deepEqual(planOf([[0, 0], [900, 0]], [0, 0], 600, 600), { x: 0, z: 0, across: 160 }, 'one thing far away does not make the rest too small')
})
test('a press on a picture moves the slider of the days too', () => {
  assert.match(readFileSync(new URL('../src/web/progress.ts', import.meta.url), 'utf8'), /function choose\(d: Day\) \{\n    chosen = d; pick\.value = String\(days\.indexOf\(d\)\)/)
})
test('the picture of a home is from its front, and from another side when a tree or its leaves stand there', () => {
  const t = openLand(homeland(1)), h = { x: -103, z: -115 }
  let moved = 0
  for (let turn = 0; turn < 6.3; turn += 0.3) {
    const p = photoFrom({ ...h, turn }, 8, []), straight = { x: h.x + Math.sin(turn) * 8, z: h.z + Math.cos(turn) * 8 }
    assert(hidden(h.x, h.z, p) <= hidden(h.x, h.z, straight) + 0.01); if (Math.hypot(p.x - straight.x, p.z - straight.z) > 0.1) moved++
  }
  const tree = t.treesNear(h.x, h.z, 60).find(o => o.model !== 'pine')!, at = { x: tree.x, z: tree.z - 8 }, p = photoFrom({ ...at, turn: 0 }, 8, [])
  assert(Math.hypot(p.x - tree.x, p.z - tree.z) > 3, 'not in the crown'); assert(moved < 21, 'when the front is free it stays there')
})

test('a card about his new home has the home behind him', () => {
  const [x, z] = outOf(HOUSE, 0.4, 3.2), built = house(), side = sideOf(built, x, z, HOUSE.turn + Math.PI, true)
  assert(Math.cos(side - HOUSE.turn) > 0.9, 'he looks at it, and the camera stands on the other side of him'); assert.equal(sideOf(built, x, z, 1, false), 1); assert.equal(sideOf(built, x + 20, z, 1, true), 1); assert.equal(sideOf(built, HOUSE.x, HOUSE.z, 1, true), 1)
})

test('another life or another land is another world for an open page', () => {
  const a = { born: 5, land: homeland(1) }
  assert(sameWorld(a, structuredClone(a)))
  assert(!sameWorld(a, { ...a, born: 6 })); assert(!sameWorld(a, { ...a, land: homeland(2) }))
})

test('the map opens what he knows in its own part of the land, and makes at most one piece of land each time', () => {
  const land = openLand(homeland(1)), [x, z] = [30 * PIECE, 30 * PIECE], things: Record<string, number> = {}
  for (let i = 30; i < 36; i++) things[`${i},30:0`] = 1
  things['-40,-40:0'] = 1
  const s = { x, z, land: homeland(1), built: [], items: [], fires: [], heaps: [], rows: [], seen: { places: {}, things, own: [], news: [] } } as unknown as State, area = { x: x + 3 * PIECE, z, across: 8 * PIECE }
  const made = () => [30, 31, 32, 33, 34, 35].filter(i => land.has(i, 30)).length
  let now = made(), times = 0
  for (let more = true; more; times++) { more = open(s, {}, area).more; assert(made() - now <= 1, 'one at a time'); now = made(); assert(times < 10) }
  assert.equal(now, 6); assert(!land.has(-40, -40), 'far outside this part of the map')
  assert.equal(open(s, { '0,0': '1' }, area).open.length, open(s, {}, area).open.length, 'the first square is not on this map')
})

test('the large map names his home at each spot, also with the sharp dots of a phone, and no name lies over another', () => {
  for (const dot of [1, 1.7, 2]) for (let k = 0; k < 4000; k++) {
    const u = 20 + k * 0.1873, v = 20 + k * 0.1711, home = { name: 'shelter', u, v, w: 47.3 * dot, home: true }
    const out = namesOn([home, { name: 'great tree', u: u + 3, v: v + 2, w: 60 * dot }], 780, dot)
    assert.deepEqual(out.map(o => o.name), ['shelter'], `${dot} ${u}`)
  }
})

test('the camera finds a side where no tree hides him', () => {
  const t = openLand(homeland(1)), tree = t.treesNear(-103, -115, 60).find(o => o.model !== 'pine')!, at = { x: tree.x, z: tree.z - 4 }
  const behind = { x: tree.x, z: tree.z + 2.5 }, p = freeSide(at.x, at.z, 6.5, 0)
  assert(hidden(at.x, at.z, behind) > 1); assert(hidden(at.x, at.z, p) < hidden(at.x, at.z, behind))
})

test('the camera looks into the open side of a home, always from the same spot, and not through another home', () => {
  openLand(homeland(1))
  const h = { x: -103, z: -115, turn: 1 }, a = openSide(h, [4.6, 4, 3.4])
  assert(Math.abs(a.side - h.turn) <= 1.11 && [4.6, 4, 3.4].includes(a.far)); assert.deepEqual(openSide(h, [4.6, 4, 3.4]), a)
  const o = { x: h.x + 3 * Math.sin(a.side), z: h.z + 3 * Math.cos(a.side) }, b = openSide(h, [4.6, 4, 3.4], [o])
  assert(Math.abs(b.side - a.side) > 0.3, 'it goes round the other one'); assert(Math.abs(openSide(h, [6.5], [o], 0.35).side - h.turn) <= 0.36, 'in a house it stays before the open wall')
})

const HOUSE = { x: -103, z: -115, turn: 0.4 }
const part = (what: string, side = '', at = HOUSE, left = 0) => ({ id: `${what}${side}`, what, name: what, side, ...at, craft: 1, at: 0, mix: {}, work: 2, left, wear: 0, site: what === 'cover' || what === 'frame' ? 's2' : 's1' }) as unknown as Built
const house = () => [...['back', 'left', 'right', 'front'].map(s => part('wall', s)), part('roof', 'left'), part('roof', 'right')]
const from = (x: number, z: number, side: number, far = 6.5) => ({ x: x + Math.sin(side) * far, z: z + Math.cos(side) * far })
test('his own house hides him, and the camera goes to a side where it does not', () => {
  openLand(homeland(1))
  const built = house(), [x, z] = outOf(HOUSE, 0, -2.6), front = from(x, z, HOUSE.turn), back = from(x, z, HOUSE.turn + Math.PI)
  assert.equal(behindBuilt(built, x, z, front), 1); assert.equal(behindBuilt(built, x, z, back), 0)
  assert(hidden(x, z, front, built) > hidden(x, z, front) + 2); assert.equal(hidden(x, z, front, []), hidden(x, z, front))
  assert.equal(behindBuilt(built, x, z, freeSide(x, z, 6.5, HOUSE.turn, built)), 0)
  assert.equal(behindBuilt(['back left', 'front right'].map(s => part('post', s)), x, z, front), 0, 'one sees between the posts')
  assert.equal(behindBuilt([part('wall', 'back', HOUSE, 1.9)], x, z, front), 0, 'a wall that has only begun is low')
  assert.equal(behindBuilt(built, x, z, { ...front, y: standing(built, x, z) + 50 }), 0, 'from high up one looks over it')
})
test('in his house one looks in where the front is taken away, and a shelter before the house is seen from its side', () => {
  openLand(homeland(1))
  const built = house(), y = standing(built, HOUSE.x, HOUSE.z) + 1.55, low = (side: number) => ({ ...from(HOUSE.x, HOUSE.z, side), y })
  assert.equal(behindBuilt(built, HOUSE.x, HOUSE.z, low(HOUSE.turn)), 0); assert.equal(behindBuilt(built, HOUSE.x, HOUSE.z, low(HOUSE.turn + Math.PI)), 1)
  const [x, z] = outOf(HOUSE, 0, 3.2), at = { x, z, turn: HOUSE.turn + Math.PI }, both = [...built, part('frame', '', at), part('cover', '', at)], o = openSide(at, [4.6, 4, 3.4], homesOf(both).filter(h => h.kind === 'house'), 1.7, both)
  assert.equal(behindBuilt(both, x, z, from(x, z, at.turn, 4.6)), 1, 'its open front looks at the house'); assert.equal(behindBuilt(both, x, z, from(x, z, o.side, o.far)), 0)
})
test('the camera is calm: after it went round something it stays, and it never goes where he is seen no better', () => {
  openLand(homeland(1))
  const built = house()
  let went = 0
  for (let i = 0; i < 24; i++) for (let k = 0; k < 12; k++) {
    const [x, z] = outOf(HOUSE, 3.2 * Math.sin(i * 0.262), 3.2 * Math.cos(i * 0.262)), c = from(x, z, k * 0.524), cam = { ...c, y: standing(built, x, z) + 2 }, to = goRound(x, z, cam, built, [6.5, 4.4, 3])
    if (!to) continue
    went++
    const there = { ...from(x, z, to.side, to.far), y: cam.y }
    assert(hidden(x, z, there, built) < hidden(x, z, cam, built)); assert(hidden(x, z, there, built) > 0.8 || goRound(x, z, there, built, [to.far, 4.4, 3]) === null)
  }
  assert(went > 40, String(went)); assert.equal(goRound(HOUSE.x + 40, HOUSE.z, { x: HOUSE.x + 40.1, y: 60, z: HOUSE.z }, [], [6.5]), null)
})

test('in the look back the camera keeps step with him, also at 10 and 60 times', () => {
  const behind = (rate: number, dt = 1 / 60) => { let lag = 0; for (let i = 0; i < 20 / dt; i++) { lag += SPEED * rate * dt; lag -= lag * followed(dt, rate) } return lag }
  assert(behind(1) < 0.4); assert(behind(10) < 0.4, String(behind(10))); assert(behind(60) < 1.2, String(behind(60))); assert(behind(60, 0.05) < 2.2, 'on a slow computer')
  assert.equal(followed(0.016), followed(0.016, 0)); assert(followed(0.1, 60) < 1)
})
test('on a phone he stands in the middle of the free part, and a press on the picture still hits what is there', () => {
  assert.equal(riseOf(844, 0, 844), 0); assert.equal(riseOf(844, 512, 677), 422 - 594.5 + 0.5); assert.equal(riseOf(844, 400, 354), 68, 'no room at all: he stands at the edge')
  const c = new THREE.PerspectiveCamera(48, 390 / 844, 0.05, 900), him = new THREE.Vector3(3, 1, -2), y = (v: THREE.Vector3) => ((1 - v.clone().project(c).y) / 2) * 844
  c.position.set(3, 2, 5); c.lookAt(him); c.setViewOffset(390, 844, 0, riseOf(844, 512, 677), 390, 844); c.updateMatrixWorld()
  assert(Math.abs(y(him) - 594.5) < 1, String(y(him)))
  const way = new THREE.Vector3(0, 1 - (y(him) / 844) * 2, 0.5).unproject(c).sub(c.position).normalize()
  assert(new THREE.Ray(c.position, way).distanceToPoint(him) < 0.001)
})

test('a letter does not stay down when Cmd goes up', t => {
  const page = new EventTarget(), key = (type: string, code: string, k = code) => page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, key: k }))
  Object.assign(g, { addEventListener: page.addEventListener.bind(page), document: { querySelector: () => null, querySelectorAll: () => [] } })
  t.after(() => { delete g.addEventListener; delete g.document })
  openLand(homeland(1))
  const camera = new THREE.PerspectiveCamera(), fly: Fly = new Fly(camera, new EventTarget() as HTMLElement, () => { fly.start() })
  camera.position.set(-103, 20, -115)
  key('keydown', 'KeyW'); for (let i = 0; i < 20; i++) fly.move(0.05)
  assert(Math.abs(camera.position.z + 115) > 1, 'it flies')
  key('keydown', 'MetaLeft', 'Meta'); key('keyup', 'MetaLeft', 'Meta')
  for (let i = 0; i < 60; i++) fly.move(0.05)
  const z = camera.position.z; fly.move(0.05)
  assert(Math.abs(camera.position.z - z) < 0.01, 'and stops')
})

test('his two paws are round the thing that he holds, low in what he sees', () => {
  const p = paws(), c = new THREE.PerspectiveCamera(70, 4 / 3, 0.05, 50), skin: THREE.Vector3[] = []
  assert.equal(p.visible, false)
  p.position.set(...HOLD); p.updateMatrixWorld(true); c.updateMatrixWorld()
  p.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.computeBoundingSphere(); skin.push(o.localToWorld(o.geometry.boundingSphere!.center.clone())) } })
  const thing = new THREE.Vector3(...HOLD), near = skin.filter(v => v.distanceTo(thing) < 0.09)
  assert(near.some(v => v.x < -0.02) && near.some(v => v.x > 0.02), 'a paw on each side')
  for (const v of near) { const s = v.clone().project(c); assert(Math.abs(s.x) < 0.4 && s.y > -1 && s.y < -0.3, `in the picture and low: ${s.x} ${s.y}`) }
})

test('a visitor reads what is true: he sleeps, he has no mind, or it was enough for now', () => {
  const s = (kind: string) => ({ activity: { kind } }) as unknown as State
  assert.equal(heard(s('idle'), true), 'Your words go to him.'); assert.match(heard(s('idle'), true, true), /wait for him/) // he has not heard them yet, so it does not say so
  assert.match(heard(s('idle'), false), /^He heard you\. .*no mind/)
  for (const thinks of [true, false]) assert.match(heard(s('sleep'), thinks), /^He sleeps/)
  for (const [n, words] of [[20, 'a minute'], [533, 'some minutes'], [80_000, 'some hours']] as const) assert(enough(n).endsWith(`in ${words}.`))
  assert.doesNotMatch(enough(533), /\d|second/)
})

test('a visitor reads about him, not to him, and what was said stays as it was', () => {
  assert.equal(ofHim('A butterfly flies round you.'), 'A butterfly flies round him.')
  assert.equal(ofHim('A post stands near your home.'), 'A post stands near his home.')
  assert.equal(ofHim('Said: "I like you."'), 'Said: "I like you."')
})

const MIN = 60_000, T = 1e12
const rests = (events: [number, string][], o: object = {}) => ({ activity: { kind: 'rest' }, died: null, said: null, events: events.map(([m, text]) => ({ at: T - m * MIN, text })), ...o }) as unknown as State
const says = (m: number, text: string, song?: true) => ({ said: { at: T - m * MIN, text, ...(song && { song }) } })

test('while he rests, a visitor reads what he said or did last, and how long ago', () => {
  const s = rests([[90, 'Ate berries'], [12, 'Built the left wall'], [3, 'Sat down to rest'], [2, 'Kept a thought']])
  assert.equal(lastOf(s, T), '12 min ago, he built the left wall.')
  assert.equal(lastOf({ ...s, ...says(5, 'It is\nwarm.') } as State, T), '5 min ago, he said: "It is warm."')
  assert.equal(lastOf({ ...s, ...says(0.5, 'La la', true) } as State, T), 'Just now, he sang: "La la"')
  assert.equal(lastOf({ ...s, ...says(40, 'Old words') } as State, T), '12 min ago, he built the left wall.')
  assert(lastOf({ ...s, ...says(5, 'word '.repeat(120)) } as State, T).length < 180, 'long words are cut')
  for (const kind of ['idle', 'sleep']) assert(lastOf({ ...s, activity: { kind } } as State, T))
  for (const kind of ['walk', 'work', 'eat', 'toilet']) assert.equal(lastOf({ ...s, activity: { kind } } as State, T), '')
  assert.equal(lastOf({ ...s, died: { at: T, why: 'old age' } } as State, T), '')
})
test('in the past it counts from that moment, and nothing later is told', () => {
  const s = rests([[90, 'Ate berries'], [12, 'Built the left wall']], says(5, 'It is warm.'))
  assert.equal(lastOf(s, T - 20 * MIN, true), '1 h 10 min before, he ate berries.')
  assert.equal(lastOf(s, T - 90 * MIN, true), 'Just then, he ate berries.')
  assert.equal(lastOf(s, T - 100 * MIN, true), '')
})
test('a visitor never reads there what is only his: thoughts, feelings, his body, and what others said', () => {
  for (const text of ['Kept a thought', 'Took the name Bo', 'Named a place sad hill', 'Found out how to make fire: bark and sticks', 'Became ill', 'Was in danger from hunger', 'Was well again', 'Got a small wound', 'Fell asleep on the ground', 'Went to sleep in the bed', 'Woke up', 'Sat down to rest', 'Stood up again', 'Went behind a tree', 'Used the latrine', 'Relieved himself', 'Walked to another spot', 'A robin lands on the grass.', 'You are sad.', 'Something new that nobody put on the list',
    'Anna said: "I am ill."', 'A voice said: "Hello"', 'Walked to Bo said: "Hello"', 'Ate said: "a secret"', 'Said: "It is warm."', 'A letter from Anna: Dear Bo']) assert.equal(lastOf(rests([[5, text]]), T), '', text)
  assert.equal(lastOf(rests([[5, 'Drew a picture: I miss Anna']]), T), '5 min ago, he drew a picture.')
  assert.equal(lastOf(rests([[5, 'Hung a drawing on the wall: I miss Anna']]), T), '5 min ago, he hung a drawing on the wall.')
  const own = { feeling: { at: T, word: 'SECRET', why: 'SECRET' }, diary: [{ at: T, text: 'SECRET' }], unheard: [{ at: T, name: 'SECRET', text: 'SECRET' }], news: ['SECRET'] }
  assert.equal(lastOf(rests([[5, 'Made a basket']], own), T), '5 min ago, he made a basket.')
})

test('his mind: none yet, on, off now, and in the past nobody says that it is off', () => {
  const s = (lastThought: number | null, kind = 'idle') => ({ lastThought, activity: { kind }, died: null }) as unknown as State
  assert.match(mindWords(s(null), false), /^No mind yet\. He moves/); assert.equal(mindWords(s(null, 'sleep'), false), 'No mind yet.')
  assert.equal(mindWords(s(null), true), 'No thought yet.')
  assert.match(mindWords(s(1e12), false), /off now/); assert.doesNotMatch(mindWords(s(1e12), true) + mindWords(s(1e12)), /off/)
})

test('rain at midday does not change the light of the days after it', async () => {
  const { lookAt } = await import('../src/web/scene.ts')
  for (const e of [-40, -14, -10, 0, 20, 30, 55]) {
    const L = lookAt(e), was = { ...L }
    for (let i = 0; i < 40; i++) { const o = lookAt(e); Object.assign(o, { fill: o.fill * 1.25, power: o.power * 0.3, low: 0 }) }
    assert.deepEqual(lookAt(e), was, `the sun at ${e}`)
  }
})

/** Draws for some seconds on a screen with so many pictures a second. cost: how many ms a picture takes with this many pixels. */
function draws(pace: Pace, hertz: number, seconds: number, cost: (sharp: number) => number, from = 1000) {
  const gaps: number[] = [], beat = 1000 / hertz
  let last = from, busy = 0
  for (let t = from; t < from + seconds * 1000; t += beat) { if (t < busy - 0.01) continue; if (pace.takes(t)) { gaps.push(t - last); last = t; busy = t + cost(pace.sharp) } }
  return gaps.slice(1)
}
test('on a fast screen the window draws a steady 60, and on others each picture', () => {
  for (const [hertz, gap] of [[60, 16.67], [120, 16.67], [75, 13.33], [144, 13.89], [50, 20]] as const) for (const g of draws(new Pace(1.5), hertz, 5, () => 5)) assert.ok(Math.abs(g - gap) < 0.1, `${hertz}: ${g}`)
})
test('a slow computer gets fewer pixels and stays there, and one slow moment changes nothing', () => {
  const quick = new Pace(1.5)
  draws(quick, 60, 20, () => 5)
  assert.equal(quick.sharp, 1.5)
  let n = 0
  draws(quick, 60, 20, () => (++n % 300 ? 5 : 200), 21_000)
  assert.equal(quick.sharp, 1.5)
  const slow = new Pace(1.5)
  draws(slow, 60, 60, s => 13 * s * s)
  const found = slow.sharp
  assert.ok(found > 0.9 && found < 1.13, String(found))
  draws(slow, 60, 60, s => 13 * s * s, 61_000)
  assert.equal(slow.sharp, found)
})
test('when fewer pixels do not help, they come back', () => {
  const saves = new Pace(1.5)
  draws(saves, 30, 60, () => 5)
  assert.equal(saves.sharp, 1.25)
})

test('no picture of the garden is there two times', () => {
  const seen = new Map<string, string>()
  for (const f of readdirSync('assets/garden')) { const k = createHash('sha256').update(readFileSync(`assets/garden/${f}`)).digest('hex'); assert(!seen.has(k), `${f} is the same picture as ${seen.get(k)}`); seen.set(k, f) }
})

test('while he rests or sleeps the line says how long that still takes, and only when that is known and true', () => {
  const T = Date.UTC(2027, 0, 5), s = (activity: State['activity'], more = {}) => ({ activity, built: [], ...more }) as unknown as State, rest = s({ kind: 'rest', start: T, until: T + 10 * 60_000 })
  assert.match(doesFor(rest, T), /^Resting until \d\d:\d\d, 10 min your time$/); assert.match(doesFor(s({ kind: 'sleep', start: T, until: T + 65 * 60_000, bed: false }), T), /^Asleep until about \d\d:\d\d, 1 h 5 min your time$/)
  assert.doesNotMatch(doesFor(rest, T, false, true), /your time/, 'a short night goes faster than our time'); assert.doesNotMatch(doesFor(rest, T + 11 * 60_000), /your time/)
  assert.equal(doesFor(s({ kind: 'idle' }), T), 'Standing still'); assert.equal(doesFor({ ...rest, died: { at: T, why: 'cold' } } as State, T), 'Dead, of cold')
})

test('his picture is loaded only while the details are open', () => {
  assert.deepEqual([eyesOf(7, true, false), eyesOf(7, true, true), eyesOf(null, true, true), eyesOf(7, false, true)], ['', 'eyes.jpg?7', null, null])
  assert.doesNotMatch(readFileSync(new URL('../src/web/view.ts', import.meta.url), 'utf8'), /eyes\.jpg/, 'the window asks for it in this one way only')
})

test('what he does has its thing, and never tells the end before it comes', () => {
  const says = (act: string, event: string, more = {}) => doing({ activity: { kind: 'try', act, then: { event, ...more }, start: 0, until: 9 } } as unknown as State)
  const fire = { fire: { x: 0, z: 0, hours: 2 } }
  assert.deepEqual([says('hit', 'Made a fire', fire), says('hit', 'Tried to make a fire'), says('hang', 'Hung herbs on the drying rack'), says('cook', 'Cooked fish over the fire'), says('burn', 'Put wood on the fire', fire), says('hit', 'Broke dry twigs off a rowan')],
    ['Trying to make a fire', 'Trying to make a fire', 'Hanging herbs on the drying rack', 'Cooking fish over the fire', 'Putting wood on the fire', 'Breaking dry twigs off a rowan'])
  // Good or bad, the words are the same.
  const FAILED = 'Tried something. It did not work'
  for (const [act, ...ends] of [['tie', 'Made a rope', FAILED, 'Tried to tie the axe and the grass. It did not work', 'Made a thing: bar', 'Changed the bar'], ['hit', 'Caught a fish', 'Caught no fish'], ['burn', 'Burned a pot of clay hard', 'A pot broke in the fire'], ['stack', 'Put stones on each other', 'Put stones on each other, and they fell', 'Built a high tower of stones'], ['throw', 'Threw a stone into the water', 'Threw a stone, and it jumped over the water twice', 'Threw a stone at a tree', 'Threw a stone, and a nut fell down'], ['hit', 'Worked on a stone block', 'Broke a stone block'], ['hit', 'Drove a wedge into a rock', 'Split a rock into two halves']] as const)
    assert.equal(new Set(ends.map(e => says(act, e))).size, 1, ends.map(e => says(act, e)).join(' / '))
  // No act stands there alone where a thing is missing, and what is only his is not told.
  for (const act of ['tie', 'stack', 'lean', 'hit', 'cut', 'weave', 'spread', 'press', 'rub', 'hang', 'dry', 'throw', 'roll']) assert.match(says(act, FAILED), / /)
  assert.equal(says('weave', 'Changed Rex'), 'Weaving something'); assert.equal(says('press', 'Tasted mushrooms'), 'Tasting something')
  for (const o of SHOWN) assert.doesNotMatch(says('hit', o.split('|')[1] ?? o.replaceAll('…', 'thing')), /did not|, and|\b(fell|broke|caught|made|rang|found)\b/i, o)
})

test('a small bush, and the drying rack with what hangs from it, hide him', t => {
  t.after(() => bushesFrom(() => []))
  openLand(homeland(1))
  const { x, z } = HOUSE, open = freeSide(x, z, 5), S = Math.atan2(open.x - x, open.z - z), at = (side: number, far: number) => ({ x: x + Math.sin(side) * far, z: z + Math.cos(side) * far, y: ground(x, z) + 2 }), cam = at(S, 5), stands = (side: number, far: number, high: number) => bushesFrom(() => [{ ...at(side, far), r: 0.7, high }])
  assert.equal(behindBushes(x, z, cam), 0); assert.equal(goRound(x, z, cam, [], [5]), null)
  stands(S, 1.6, 1.2)
  assert(behindBushes(x, z, cam) > 0.5); const to = goRound(x, z, cam, [], [5])
  assert(to && behindBushes(x, z, at(to.side, to.far)) < 0.1, 'it goes to a side where it does not stand')
  stands(S, 1.6, 0.35); assert(behindBushes(x, z, cam) < 0.35, 'one looks over a low one')
  stands(S + Math.PI, 1.6, 1.2); assert.equal(behindBushes(x, z, cam), 0, 'behind him it hides nothing')
  stands(S, 1.6, 1.2); assert.equal(behindBushes(x, z, { ...cam, y: cam.y + 30 }), 0, 'nor from high up')
  bushesFrom(() => [])
  const rack = { id: 'r', what: 'drying rack', name: 'drying rack', x: x + Math.sin(S) * 0.8, z: z + Math.cos(S) * 0.8, turn: S, craft: 0.7, at: 0, wear: 0, work: 2, left: 0, mix: {} } as unknown as Built
  assert(behindBuilt([rack], x, z, cam) > 0.3); const free = goRound(x, z, cam, [rack], [5])
  assert(free && behindBuilt([rack], x, z, at(free.side, free.far)) === 0)
})

test('between the posts and beams of a house that has only begun the camera is as in the open land', () => {
  const frame = ['back left', 'front right'].map(s => part('post', s)), [x, z] = [HOUSE.x, HOUSE.z]
  assert.equal(roomAt([...frame, part('beams')], x, z), undefined); assert.equal(roomAt([...frame, part('wall', 'back')], x, z)?.kind, 'house')
  assert.equal(roomAt([part('frame'), part('cover')], x, z)?.kind, 'shelter')
})
