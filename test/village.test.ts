/** Many homes and many things: he finds his way and his places as quickly as with a few, and each answer is the one that comes from asking every thing. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { World } from '../src/server/world.ts'
import { belongings } from '../src/shared/belongings.ts'
import { fill, form, type FormName } from '../src/shared/craft.ts'
import { growsIn, setGrow } from '../src/shared/grow.ts'
import { dig } from '../src/shared/ground.ts'
import { blocked, cellPt, findPath, land, landWith, nearestFree, type Grid, type Pt } from '../src/shared/land.ts'
import { boxes, builtBy, deckY, design, done, fits, homeAt, homesOf, HU, HV, level, local, onDeck, outOf, placesOf, standing, standOf, walkable, within, type Built } from '../src/shared/made.ts'
import { across } from '../src/shared/play.ts'
import { PIECE } from '../src/shared/terrain.ts'
import { LAND } from './home.ts'

const NOON = Date.UTC(2027, 3, 10, 9), BODY = 0.17
let seed = 1, id = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!
const put = (what: FormName, x: number, z: number, turn: number, more: Partial<Built> = {}): Built => { const f = form(what); return { id: `b${++id}`, what, name: what, x, z, turn, craft: 0.7, at: NOON, mix: fill(f, { stick: 14, pole: 9, vine: 9, log: 9, board: 9, fern: 12, clay: 5 }).mix, work: f.hours, left: 0, wear: 0.1, ...more } }
function world(t: TestContext) { t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON }); setGrow(growsIn('ground')); const w = new World(mkdtempSync(join(tmpdir(), 'ai-many-'))); t.after(() => { w.stop(); setGrow([]) }); return w }

/** Homes on free ground, with their walls, floors and doors, and things in them and round them. */
function village(homes: number, things: number) {
  const sites: { x: number; z: number; turn: number }[] = [], built: Built[] = [], open = (x: number, z: number) => { for (let a = -2; a <= 2; a += 0.5) for (let b = -2; b <= 2; b += 0.5) if (blocked(x + a, z + b)) return false; return true }
  for (let i = 0; sites.length < homes && i < 20_000; i++) { const x = LAND.at[0] + (rnd() - 0.5) * 240, z = LAND.at[1] + (rnd() - 0.5) * 240; if (!sites.some(o => Math.hypot(o.x - x, o.z - z) < 7) && open(x, z)) sites.push({ x, z, turn: rnd() * 6.28 }) }
  sites.forEach(({ x, z, turn }, i) => {
    const part = (what: FormName, side: Built['side'] = '') => built.push(put(what, x, z, turn, { site: `s${i}`, side, left: rnd() < 0.1 ? form(what).hours * pick([0.3, 0.95]) : 0 }))
    if (i % 4 === 0) { part('frame'); part('cover'); return }
    for (const c of ['front left', 'front right', 'back right', 'back left'] as const) part('post', c)
    part('floor'); part('beams'); for (const c of ['back', 'left', 'right', 'front'] as const) part('wall', c); part('roof', 'left'); part('roof', 'right'); part('door')
    for (const [what, u, v] of [['bed', -0.6, -1.05], ['table', 1.1, -1.2]] as const) built.push(put(what, ...outOf({ x, z, turn }, u, v), turn))
  })
  for (let i = 0, n = 0; i < 4000 && n < 2; i++) { const c = across(LAND.at[0] + (rnd() - 0.5) * 240, LAND.at[1] + (rnd() - 0.5) * 240); if (c && c.wide < 4) { built.push(put('bridge', c.x, c.z, Math.atan2(c.way[1], -c.way[0]))); sites.push({ x: c.x, z: c.z, turn: 0 }); n++ } }
  while (built.length < things) { const o = pick(sites), a = rnd() * 6.28, r = 2 + rnd() * 8; built.push(put(pick(['bench', 'box', 'shelf', 'chair', 'bed of leaves', 'garden bed', 'swing'] as const), o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, rnd() * 6.28)) }
  return { sites, built }
}

// ---- each thing is asked, one after the other

const away = (b: Built, x: number, z: number) => { const [u, v] = local(b, x, z); return Math.min(Infinity, ...boxes(b).map(([a, c, w, d]) => Math.hypot(Math.max(0, Math.abs(u - a) - w / 2), Math.max(0, Math.abs(v - c) - d / 2)))) }
function slowly(built: Built[]): Grid {
  const list = built.filter(b => !b.held && (b.what === 'bridge' ? b.left <= 0 : boxes(b).length))
  if (!list.length) return land()
  return landWith((x, z) => {
    const close = list.filter(b => Math.abs(b.x - x) <= 3.2 && Math.abs(b.z - z) <= 3.2)
    return !close.some(b => b.what === 'bridge' && onDeck(b, x, z)) && (close.some(b => b.what !== 'bridge' && away(b, x, z) < BODY) || blocked(x, z))
  }, list.map(b => ({ x: b.x, z: b.z, r: (b.site ? 2.5 : Math.hypot(design(b.what).w, design(b.what).d) / 2) + 0.5 })))
}
function stands(built: Built[], x: number, z: number): number {
  const h = standing([], x, z)
  for (const b of built) {
    if (b.what === 'bridge' && onDeck(b, x, z)) return Math.max(h, deckY(b, local(b, x, z)[1]))
    if (b.what !== 'floor' || done(b) <= 0.5) continue
    const [u, v] = local(b, x, z)
    if (Math.abs(u) < HU + 0.1 && Math.abs(v) < HV + 0.1) return level(b)
    if (u > -1.15 && u < 0.15 && v >= HV + 0.1 && v < HV + 0.9) return level(b) + (h - level(b)) * ((v - HV - 0.1) / 0.8)
  }
  return h
}

test('in many made-up villages each way, each spot and each place is the one that comes from asking every thing, also while things change', t => {
  const w = world(t), s = w.state; let decks = 0, shut = 0, homes = 0, moved = 0
  for (let run = 0; run < 5; run++) {
    seed = 100 + run; const { sites, built } = village(3 + run * 2, 60 + run * 50); s.built = built
    const point = (): Pt => { const o = pick(sites); return [o.x + (rnd() - 0.5) * 20, o.z + (rnd() - 0.5) * 20] }
    for (let k = 0; k < 6; k++) {
      const b = pick(s.built.filter(b => !b.site)), set = (o: Built, more: Partial<Built>) => { s.built = s.built.map(p => (p === o ? { ...p, ...more } : p)) }
      if (k === 0) set(b, { x: b.x + rnd() - 0.5, turn: b.turn + 1 })
      else if (k === 1) set(b, { held: true })
      else if (k === 2) { const [x, z] = point(); w.grown.earth!.change(x, z, 1.5, w.now(), a => dig(a, x, z, 1, 0.8).area) }
      else if (k === 3) set(pick(s.built.filter(b => b.what === 'wall')), { left: 100 })
      else if (k === 4) s.built = s.built.filter(o => o !== b)
      else { const [x, z] = point(); s.built = [...s.built, put('own', x, z, 1, { how: 'tie', mix: { body: { of: 'stick', n: 10, has: 10, need: 10, fit: 0.7, parts: { stick: 8, vine: 2 } } } })] }
      const quick = walkable(s.built), slow = slowly(s.built), pts = [...Array.from({ length: 150 }, point), ...s.built.flatMap(b => [0, 1].map((): Pt => [b.x + (rnd() - 0.5) * 6, b.z + (rnd() - 0.5) * 6]))]
      for (const p of pts) {
        const is = quick.blocked(...p); assert.equal(is, slow.blocked(...p), `${p}`); if (is && !blocked(...p)) shut++; if (!is && blocked(...p)) decks++
        assert.equal(standing(s.built, ...p), stands(s.built, ...p))
        for (const d of [0, 0.6, -0.3, 2]) { const h = homeAt(s.built, ...p, d); assert.equal(h, homesOf(s.built).find(h => within(h, ...p, d))); if (h) homes++ }
      }
      for (const key of new Set(pts.map(p => p.map(v => Math.floor(v / PIECE)).join()))) { const [i, j] = key.split(',').map(Number) as Pt; assert.deepEqual(quick.nav(i, j), slow.nav(i, j), key); for (const down of [true, false]) assert.deepEqual(quick.doors(i, j, down), slow.doors(i, j, down)) }
      for (let i = 0; i < 4; i++) { const a = point(), b = point(), path = findPath(a, b, quick); assert.deepEqual(path, findPath(a, b, slow)); if (path.length > 2) moved++ }
      for (const b of s.built) {
        assert.equal(builtBy(s.built, b.id), b)
        if (b.site || ['bed of leaves', 'own', 'fish trap', 'bridge'].includes(b.what)) continue
        const v = design(b.what).d / 2 + 0.4, one = slowly([b]), front = outOf(b, 0, v), back = outOf(b, 0, -v); assert.deepEqual(standOf(b), one.blocked(...front) && !one.blocked(...back) ? back : front)
      }
    }
  }
  assert(decks > 5 && shut > 500 && homes > 500 && moved > 30, `${[decks, shut, homes, moved]}`)
})

test('whether a thing fits does not depend on what is far away, and no thing stands in another one', t => {
  world(t); seed = 9; const { sites, built } = village(12, 260), said = [0, 0]
  for (let i = 0; i < 250; i++) {
    const o = pick(sites), b = put(pick(['bench', 'bed of leaves', 'table', 'box']), o.x + (rnd() - 0.5) * 16, o.z + (rnd() - 0.5) * 16, rnd() * 6), c = nearestFree(b.x + 1.5, b.z, walkable(built)), me = c ? cellPt(c) : LAND.at
    const all = fits(b, built, me, []); assert.equal(all, fits(b, built.filter(o => Math.hypot(o.x - b.x, o.z - b.z) < 80), me, [])); said[+all]!++
    if (all && b.what !== 'bed of leaves') for (let u = -1; u <= 1; u += 0.25) for (let v = -1; v <= 1; v += 0.25) { const p = outOf(b, (u * design(b.what).w) / 2, (v * design(b.what).d) / 2); for (const o of built) assert(o.what === 'bed of leaves' || away(o, ...p) > 0.02, `${b.what} in ${o.what}`) }
  }
  assert(said[0]! > 40 && said[1]! > 40, `${said}`)
})

test('one thing more changes only the pieces of the land that it stands in, and to list his places throws nothing away', t => {
  const s = world(t).state; seed = 4; const { built } = village(20, 500); s.built = built
  const g = walkable(built), all = [...new Set(built.map(b => `${Math.floor(b.x / PIECE)},${Math.floor(b.z / PIECE)}`))].map(k => k.split(',').map(Number) as Pt), was = all.map(p => g.nav(...p))
  placesOf(s); assert.equal(walkable([...built]), g, 'the way he knows is still there')
  const b = built.find(b => b.what === 'bench')!, next = walkable(built.map(o => (o === b ? { ...o, x: o.x + 0.3 } : { ...o }))), other = all.filter((p, i) => next.nav(...p) !== was[i])
  assert.notEqual(next, g); assert(other.length >= 1 && other.length <= 2 && all.length > 6, `${other.length} of ${all.length}`)
})

test('of two places at the same distance the first one is named, and his own place not for itself', t => {
  const s = world(t).state; s.x = LAND.at[0]; s.z = LAND.at[1]; const at = (dx: number, name: string) => ({ name, at: [s.x + dx, s.z] as const }), note = (places: ReturnType<typeof at>[]) => belongings({ ...s, built: [put('bench', s.x, s.z, 0)] }, NOON, places).built[0]!.note
  assert.match(note([at(5, 'the pool'), at(-5, 'tree')]), /at the pool/); assert.match(note([at(-5, 'tree'), at(5, 'pool')]), /at the tree/)
  assert.match(note([at(0.2, 'bench'), at(1, 'heap'), at(9, 'hill')]), /at the hill/); assert.doesNotMatch(note([at(14, 'hill')]), /at the/)
})
