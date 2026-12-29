/** What a natural sentence means, by what stands beside him: no later change may turn the roof into a wall, or the floor of the house into stones in the ground. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { shelter, thing } from './home.ts'
import { DRY, his } from './his.ts'
import { distanceTo, siteFor, type Built } from '../src/shared/made.ts'
import type { Have } from '../src/shared/craft.ts'

const CORNERS = ['front left', 'front right', 'back right', 'back left'] as const
type Place = { x: number; z: number; turn: number }
type Stands = 'nothing' | 'shelter' | 'posts' | 'beams' | 'shelter, posts' | 'shelter, beams'
/** A shelter, and the site of a house close beside it. */
function bench(t: TestContext, also = 'home') {
  const h = his(t, DRY, also), { w, s } = h, first = shelter(w), old: Place = { x: first.x, z: first.z, turn: first.turn }
  let site: Place | undefined, near = 9
  for (let r = 3; r < 7; r += 0.4) for (let a = 0; a < 6.28; a += 0.4) for (let k = 0; k < 6.3; k += 0.8) {
    const o = siteFor('house', s.built, { x: old.x + Math.cos(a) * r, z: old.z + Math.sin(a) * r, heading: k }, [])
    if (typeof o === 'string') continue
    const d = distanceTo({ ...o, what: 'floor' } as Built, old.x, old.z)
    if (d < near) [site, near] = [{ x: o.x, z: o.z, turn: o.turn }, d]
  }
  const at = site!
  const scene = (stands: Stands, has: Have, by: 'shelter' | 'house' = stands === 'shelter' ? 'shelter' : 'house') => {
    Object.assign(s, { built: [], heaps: [], fires: [], items: [], taken: {}, holding: null, did: [] })
    if (stands.includes('shelter')) { thing(w, 'frame', old, { site: 's1', side: '' }); thing(w, 'cover', old, { site: 's1', side: '', wear: 0.5 }) }
    if (/posts|beams/.test(stands)) for (const side of CORNERS) thing(w, 'post', at, { site: 's2', side })
    if (stands.includes('beams')) thing(w, 'beams', at, { site: 's2', side: '' })
    const [o, q] = by === 'house' ? [at, old] : [old, at], d = Math.hypot(q.x - o.x, q.z - o.z)
    h.stand([o.x + ((q.x - o.x) / d) * 1.2, o.z + ((q.z - o.z) / d) * 1.2]); h.holds(has); w.changed()
  }
  /** Does it, and says what came of it. */
  const comes = async (input: Record<string, unknown>) => {
    const was = new Map(s.built.map(b => [b.id, b.wear])), { says } = await h.act('try', input)
    const made = s.built.find(b => !was.has(b.id)), mended = s.built.find(b => (was.get(b.id) ?? 0) > b.wear + 1e-6)
    return { says, is: made ? made.what as string : mended ? `mends ${mended.what}` : /The beams on the posts are whole/.test(says) ? 'whole' : '-' }
  }
  return { ...h, scene, comes, old, at }
}
const STUFF = { wood: [{ stick: 10, pole: 1 }, ['10 sticks', '1 pole'], 'lean'], poles: [{ pole: 4, rope: 2 }, ['4 poles', '2 ropes'], 'tie'], sticks: [{ stick: 8 }, ['8 sticks'], 'lay'], grass: [{ grass: 6 }, ['6 bunches of long grass'], 'spread'], stones: [{ 'flat stone': 6 }, ['6 flat stones'], 'lay'], boards: [{ board: 8 }, ['8 boards'], 'lay'] } as const
type Row = [stands: Stands, stuff: keyof typeof STUFF, idea: string, gives: string, on?: string, by?: 'shelter' | 'house']
const many = (stands: Stands[], stuff: keyof typeof STUFF, gives: string, ideas: string[], on?: string, by?: 'shelter' | 'house'): Row[] => stands.flatMap(o => ideas.map((idea): Row => [o, stuff, idea, gives, on, by]))

const ROOF = ['rafters for the roof of the house', 'rafters for the roof', 'rafters', 'poles across the beams for the roof', 'poles that carry the roof of the house', 'the left half of the roof', 'a roof on the house', 'a row of poles over the beams, so that long grass can lie on it']
const WALL = ['the back wall', 'a wall of the house', 'a wall between the posts', 'walls against the wind', 'the wall below the roof']
const MEND = ['mend the cover of my shelter', 'the holes in the cover of the shelter closed', 'long grass over the holes in my shelter', 'a thicker roof on my shelter', 'close the gaps in the shelter']
const ROWS: Row[] = [
  ...many(['beams', 'shelter, beams'], 'poles', 'roof', ROOF),
  ...many(['beams', 'shelter, beams'], 'sticks', 'roof', ['rafters for the roof of the house', 'poles across the beams for the roof', 'the left half of the roof']),
  ...many(['beams', 'shelter, beams'], 'poles', 'roof', [''], 'the beams'),
  ...many(['beams', 'shelter, beams'], 'poles', 'wall', WALL),
  ...many(['beams', 'shelter, beams'], 'sticks', 'wall', WALL),
  ...many(['posts', 'shelter, posts'], 'poles', 'beams', ['beams across the posts', 'a beam from post to post', 'rafters for the roof of the house', 'a roof on the house']),
  ...many(['beams', 'shelter, beams'], 'poles', 'whole', ['beams across the posts', 'a beam from post to post']),
  ...many(['posts', 'beams', 'shelter, posts', 'shelter, beams'], 'stones', 'floor', ['the floor', 'a floor', 'the floor of the house', 'a dry floor to stand on', 'the floor between the posts']),
  ...many(['posts', 'shelter, beams'], 'boards', 'floor', ['the floor', 'the floor between the posts']),
  ...many(['posts', 'beams', 'shelter, beams'], 'stones', '-', ['a path to the stream', 'a yard in front of the house']), // it lies in the ground
  ...many(['shelter', 'shelter, posts', 'shelter, beams'], 'grass', 'mends cover', MEND, undefined, 'shelter'),
  ...many(['shelter, posts', 'shelter, beams'], 'grass', 'mends cover', MEND, undefined, 'house'),
  ...many(['shelter', 'shelter, posts', 'shelter, beams'], 'grass', 'mends cover', ['', 'a cover that keeps the rain off'], 'shelter', 'shelter'),
  ...many(['nothing'], 'wood', 'frame', ['a shelter', 'a row of leaning sticks for a shelter']),
]
test('what he says is what he builds, with his old shelter beside the house or without it', async t => {
  const h = bench(t), bad: string[] = []
  for (const [stands, stuff, idea, gives, on, by] of ROWS) {
    const [has, things, action] = STUFF[stuff]
    h.scene(stands, { ...has }, by)
    const o = await h.comes({ action, things: [...things], ...(on && { on }), ...(idea && { idea }) })
    if (o.is !== gives) bad.push(`${stands} | ${stuff} | ${on ?? ''} | ${idea}: ${o.is}, not ${gives}. ${o.says.slice(0, 120)}`)
  }
  assert.deepEqual(bad, [])
})
