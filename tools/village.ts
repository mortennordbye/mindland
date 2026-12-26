/** A made-up village, for the tests and for a look at the page: homes with all their parts, things in them and round them, own things, garden beds, heaps and fires. Only for work on this program: it puts them there, and he built nothing of it. */
import type { World } from '../src/server/world.ts'
import { HOUR } from '../src/shared/clock.ts'
import { fill, form, type Action, type FormName, type Have, type Side } from '../src/shared/craft.ts'
import { blocked, ground, type Pt } from '../src/shared/land.ts'
import { CROPS, design, distanceTo, HV, outOf, siteFor, within, homesOf, type Built, type Goods } from '../src/shared/made.ts'

/** What each thing is made of, some ways for each, so that no two homes look the same. */
const OF: Partial<Record<FormName, Have[]>> = {
  frame: [{ stick: 10, pole: 1 }, { pole: 6 }], cover: [{ fern: 12 }, { grass: 12 }, { reed: 12 }, { bark: 12 }],
  post: [{ log: 1 }], beams: [{ pole: 4, vine: 4 }], floor: [{ board: 8 }, { pole: 12 }, { clay: 12 }], wall: [{ stick: 14, clay: 5 }, { stick: 14 }, { log: 14 }, { board: 10 }], roof: [{ stick: 8, reed: 11 }, { stick: 8, board: 8 }, { stick: 8, grass: 11 }, { stick: 8, bark: 11 }], door: [{ board: 3, vine: 2 }, { stick: 8, vine: 2 }],
  bed: [{ pole: 5, fern: 5, vine: 2 }, { pole: 5, grass: 6, vine: 2 }], 'bed of leaves': [{ leaves: 6 }, { reed: 6 }, { grass: 6 }, { fern: 6 }], table: [{ board: 3, pole: 2, vine: 2 }], shelf: [{ board: 3, pole: 2, vine: 2 }], box: [{ board: 5, vine: 1 }, { bark: 8, vine: 1 }], bench: [{ log: 2, vine: 1 }], chair: [{ board: 1, pole: 2, vine: 1 }],
  'drying rack': [{ stick: 6, vine: 2 }], storehouse: [{ pole: 14, board: 8, stick: 6, reed: 8, vine: 3 }], fence: [{ stick: 6, vine: 1 }], workbench: [{ board: 3, pole: 2, vine: 2 }], 'stone basin': [{ stone: 5, clay: 2 }], lantern: [{ pole: 1, resin: 2, vine: 1 }], sign: [{ board: 1, pole: 1, vine: 1 }], 'garden bed': [{}],
}
const LOOSE = ['fence', 'garden bed', 'drying rack', 'bench', 'box', 'fence', 'storehouse', 'stone basin', 'fence', 'workbench', 'lantern', 'sign'] as const
const OWN: [how: Action, parts: Have][] = [['tie', { stick: 5, vine: 2 }], ['plant', { pole: 1, stick: 3, vine: 2, leaves: 2 }], ['lean', { stick: 6, vine: 1 }], ['tie', { log: 4, vine: 3 }], ['hang', { stick: 3, stone: 3, vine: 2 }], ['weave', { reed: 6, vine: 2 }], ['stack', { stone: 6 }], ['plant', { stick: 1, fern: 5, vine: 1 }]]
const GOODS: Have[] = [{ stick: 8 }, { log: 3 }, { fern: 9, stick: 2 }, { berries: 12 }, { stone: 5 }, { clay: 6 }, { basket: 1, roots: 6 }, { reed: 10 }, { board: 4 }, { basket: 1, nuts: 14 }]
export type Size = { near: number; all?: number; homes: number; houses: number; own: number; heaps: number; fires: number; seed?: number }
/** How his camp is in these days, and a village at the limit. near: built things within 40 m of him, and all: in the whole land. homes: near him, and houses: so many of them are large. */
export const TODAY: Size = { near: 20, homes: 1, houses: 0, own: 5, heaps: 8, fires: 2 }, VILLAGE: Size = { near: 300, homes: 30, houses: 12, own: 30, heaps: 36, fires: 6 }

/** Puts a village round the place where he is. The same size gives the same village each time. */
export function settle(w: World, o: Size): void {
  const s = w.state, me: Pt = [s.x, s.z], now = w.now()
  let seed = o.seed ?? 5, built: Built[] = [] // a new list for each thing: what is asked of a list is kept with it
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!, far = (x: number, z: number) => Math.hypot(x - me[0], z - me[1])
  const put = (what: FormName, at: { x: number; z: number; turn: number }, more: Partial<Built> = {}) => { const f = form(what), b: Built = { id: `b${++s.made}`, what, name: what, x: at.x, z: at.z, turn: at.turn, craft: 0.5 + 0.45 * rnd(), at: now - Math.floor(rnd() * 200) * HOUR, mix: fill(f, pick(OF[what] ?? [{}])).mix, work: f.hours, left: 0, wear: 0.25 * rnd(), ...more }; built = [...built, b]; return b }
  const free = (what: FormName, x: number, z: number, turn: number) => {
    const D = design(what), b = { what, x, z, turn } as Built, pts = [-0.5, 0, 0.5].flatMap(u => [-0.5, 0, 0.5].map(v => outOf(b, u * D.w, v * D.d))), high = pts.map(p => ground(...p))
    return !pts.some((p, i) => blocked(...p) || high[i]! < -0.2) && Math.max(...high) - Math.min(...high) < 0.35 && !homesOf(built).some(h => within(h, x, z, 1)) && !built.some(o => !o.site && Math.abs(o.x - x) < 4 && Math.abs(o.z - z) < 4 && pts.some(p => distanceTo(o, ...p) < 0.25)) && far(x, z) > 1.2
  }
  /** A group of homes round a point, and so many things in and round them. */
  const group = (mid: Pt, wide: number, homes: number, houses: number, many: number, own: number) => {
    const from = built.length, sites: { x: number; z: number; turn: number }[] = []
    for (let i = 0; sites.length < homes && many - (built.length - from) >= 3 && i < 6000; i++) {
      const house = sites.length < houses && many - (built.length - from) >= 15, a = rnd() * 6.283, r = wide * Math.sqrt(rnd()), at = siteFor(house ? 'house' : 'shelter', built, { x: mid[0] + Math.cos(a) * r, z: mid[1] + Math.sin(a) * r, heading: rnd() * 6.283 }, [me])
      if (typeof at === 'string' || Math.hypot(at.x - mid[0], at.z - mid[1]) > wide || sites.some(o => Math.hypot(o.x - at.x, o.z - at.z) < 4.6) || far(at.x, at.z) < 4) continue
      sites.push(at); const site = `s${++s.made}`, part = (what: FormName, side: Side = '') => put(what, at, { site, side })
      if (!house) { part('frame'); part('cover'); if (built.length - from < many) put('bed of leaves', { ...at, x: outOf(at, 0, -0.12)[0], z: outOf(at, 0, -0.12)[1] }); continue }
      for (const c of ['front left', 'front right', 'back right', 'back left'] as const) part('post', c)
      part('floor'); part('beams')
      const wall = pick(OF.wall!), roof = pick(OF.roof!)
      for (const c of ['back', 'left', 'right', 'front'] as const) part('wall', c).mix = fill(form('wall'), wall).mix
      for (const c of ['left', 'right'] as const) part('roof', c).mix = fill(form('roof'), roof).mix
      part('door')
      const inside = (what: FormName, u: number, v: number) => { const [x, z] = outOf(at, u, v); put(what, { x, z, turn: at.turn }) }
      inside('bed', -0.6, -1.05); if (sites.length % 2) inside('table', 1.1, -1.2); else inside('shelf', 1.1, -1.35)
    }
    for (let i = 0, n = 0; built.length - from < many && i < 40_000; i++) {
      const o = sites.length ? pick(sites) : { x: mid[0], z: mid[1] }, a = rnd() * 6.283, r = 1.5 + rnd() * 7, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, turn = rnd() * 6.283, mine = n < own, what = mine ? 'own' as const : LOOSE[n % LOOSE.length]!
      if (Math.hypot(x - mid[0], z - mid[1]) > wide || !free(what, x, z, turn)) continue
      n++
      if (mine) { const [how, parts] = OWN[n % OWN.length]!, many = Object.values(parts).reduce((a, c) => a + c, 0); put('own', { x, z, turn }, { name: `thing ${n}`, how, mix: { body: { of: Object.keys(parts)[0]!, n: many, has: many, need: many, fit: 0.7, parts } } }) }
      else put(what, { x, z, turn }, what === 'sign' ? { words: pick(['The way to the pool', 'Hello', 'My second home']) } : {})
    }
    return sites
  }
  const homes = [...group(me, 38, o.homes, o.houses, o.near, o.own)]
  for (let i = 0; built.length < (o.all ?? 0) && i < 400; i++) { // small groups further away
    const a = rnd() * 6.283, r = 62 + rnd() * 90, mid: Pt = [me[0] + Math.cos(a) * r, me[1] + Math.sin(a) * r]
    if (!blocked(...mid) && ground(...mid) > 0) homes.push(...group(mid, 16, 6, 2, Math.min(60, o.all! - built.length), 3))
  }
  s.built = built
  const goods = (h: Have): Goods => Object.fromEntries(Object.entries(h).map(([k, n]) => [k, { n, old: 0.3 * rnd(), wet: 0 }])), heaps = [...s.heaps]
  for (const b of built) if (b.what === 'storehouse') heaps.push({ id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: goods({ nuts: 20, roots: 9 }) }); else if (b.what === 'drying rack') heaps.push({ id: `h${++s.made}`, x: b.x, z: b.z, in: b.id, has: { fish: { n: 4, old: 0, wet: 0, air: 0.5 } } })
  for (let i = 0, n = 0; n < o.heaps && i < 4000; i++) { const h = homes.length ? pick(homes) : { x: me[0], z: me[1] }, a = rnd() * 6.283, r = 2 + rnd() * 5, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (far(x, z) > 38 || !free('own', x, z, 0)) continue; const g = GOODS[n++ % GOODS.length]!; heaps.push({ id: `h${++s.made}`, x, z, ...(g.basket && { into: 'basket' }), has: goods(g) }) }
  s.heaps = heaps
  s.fires = homes.filter(h => far(h.x, h.z) < 40).sort((a, b) => far(a.x, a.z) - far(b.x, b.z)).slice(0, o.fires).map((h, i) => { const [x, z] = outOf(h, 0.4, HV + 1.6); return { id: `f${++s.made}`, x, z, until: now + (i % 3 === 2 ? -HOUR : (4 + i) * HOUR), coal: 2 } })
  for (let i = homes.length ? s.fires.length : 0; i < o.fires; i++) s.fires.push({ id: `f${++s.made}`, x: me[0] + 2 + i * 1.5, z: me[1] + 1.4, until: now + (i ? -1 : 5) * HOUR })
  s.rows = built.filter(b => b.what === 'garden bed').flatMap(() => [0, 1, 2].map(k => ({ planted: now, grown: 0.3 + 0.7 * rnd(), wet: 0.5, old: 0, what: CROPS[k]! })))
}
