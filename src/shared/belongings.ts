import { plainOf, some, stuff } from './craft.ts'
import { stateOf } from './clothes.ts'
import { waterNear } from './land.ts'
import { WET } from './landmarks.ts'
import { homeAt, homesOf, roofed, vesselOf, type Built, type Goods, type Heap } from './made.ts'
import { poseAt, type State } from './state.ts'
import { dampOf, hangsOn, inOn, inside, roomIn } from './store.ts'

/** One thing or one heap for the list of a person who looks. at: where it lies, when he does not carry it. */
export type Owned = { id: string; name: string; note: string; at?: [number, number]; far?: number }
/** store: what he keeps in a place for it, or under his roof, one line for each kind in each place. */
export type Belongings = { on: Owned[]; store: Owned[]; lies: Owned[]; built: Owned[] }

const big = (t: string) => t[0]!.toUpperCase() + t.slice(1), near = 14, BESIDE = 5, WAY = 40, SHORE = 1.5 // metres: so near to a place it lies "at" it, so near to his home it is beside it, up to there it is some way off, and so near to water it lies at the water
const howOld = (g: Goods[string], k: string) => [stuff(k).food && g.old > 0.7 && 'going bad', ...(stateOf(k, g).length ? stateOf(k, g) : [g.wet > 0.5 && 'wet'])].filter(Boolean).join(', ')
/** How fresh it is, in words. Only food gets old. */
const fresh = (g: Goods[string], k: string, hung: boolean) => {
  const damp = dampOf(k, g, hung), old = stuff(k).food ? (g.old > 0.7 ? 'going bad' : g.old > 0.45 ? 'not so fresh any more' : damp ? '' : 'fresh') : ''
  return [...new Set([damp, old, ...(stuff(k).food ? [g.wet > 0.5 && !damp && 'wet'] : [howOld(g, k)])])].filter(Boolean).join(', ')
}
const share = (b: Built) => (b.work ? 1 - b.left / b.work : 1)
const state = (done: number, wear: number) => (done < 0.995 ? `${Math.max(1, Math.floor(done * 100))} % done` : wear > 0.5 ? 'worn' : 'done')

/** What he has on him, what lies in the world and where, and what he has built, the nearest first. For a person who looks, never for him. places: spots with a name. */
export function belongings(s: State, now: number, places: readonly { name: string; at: readonly [number, number] }[] = []): Belongings {
  const me = poseAt(s, now), dist = (x: number, z: number) => Math.hypot(x - me.x, z - me.z)
  const by = (a: Owned, b: Owned) => a.far! - b.far!
  const named = places.filter(p => !/heap$|^(basket|pot|dry pot)$/.test(p.name)), land = named.filter(p => ![...s.built, ...(s.fires ?? [])].some(b => Math.hypot(p.at[0] - b.x, p.at[1] - b.z) < 0.5)) // land: not what he made
  const where = (x: number, z: number, of = named) => {
    const p = of.map(p => ({ name: p.name, d: Math.hypot(p.at[0] - x, p.at[1] - z) })).filter(p => p.d < near).sort((a, b) => a.d - b.d)[0]
    return p ? `at the ${p.name.replace(/^the /i, '')}` : ''
  }
  /** Where something stands that he built: by the land and by his home, never by another thing of his. The spot of a long stream can be far away, so water beside it counts too. */
  const stands = (x: number, z: number, home = true) => {
    const h = home ? homesOf(s.built).map(h => ({ h, d: Math.hypot(h.x - x, h.z - z) })).sort((a, b) => a.d - b.d)[0] : undefined, far = (p: (typeof land)[number]) => Math.hypot(p.at[0] - x, p.at[1] - z)
    const wet = where(x, z, land) || !waterNear(x, z, SHORE) ? '' : `at the ${land.filter(p => WET.has(p.name)).sort((a, b) => far(a) - far(b))[0]?.name ?? 'water'}`
    return note(where(x, z, land) || wet, !h ? '' : homeAt(s.built, x, z) ? `in his ${h.h.kind}` : h.d <= BESIDE ? 'beside his home' : `${h.d < WAY ? 'some way' : 'far'} from his home`)
  }
  const spot = (x: number, z: number) => ({ at: [x, z] as [number, number], far: dist(x, z) }), note = (...all: string[]) => all.filter(Boolean).join(', ')
  const holds = s.items.find(i => i.id === s.holding), lifted = s.built.filter(b => b.held)
  const on: Owned[] = [
    ...(holds ? [{ id: holds.id, name: big(holds.name), note: 'in his paw' }] : []), ...lifted.map(b => ({ id: b.id, name: big(b.name), note: 'in his arms' })),
    ...(s.wears ? [{ id: 'wears', name: big(stuff(s.wears.what).one), note: note('he wears it', ...stateOf(s.wears.what, s.wears)) }] : []),
    ...Object.entries(s.carry).filter(([, g]) => g.n > 0).map(([k, g]) => ({ id: `carry ${k}`, name: big(some(g.n, k)), note: howOld(g, k) })),
  ]
  /** The place for his things that a heap or a find is in, in words. Empty for what only lies somewhere. */
  const keeps = (h: Pick<Heap, 'x' | 'z' | 'in' | 'into'> & Partial<Heap>) => {
    const b = h.in ? s.built.find(b => b.id === h.in) : undefined, v = vesselOf(h), home = homeAt(s.built, h.x, h.z), under = home && roofed(home) ? home : undefined, room = under && (under.parts.find(p => p.home)?.home ?? `his ${under.kind}`)
    return b ? (roomIn(b) || b.what === 'fish trap' ? `${inOn(b, b.name)}${room ? ` in ${room}` : ''}` : '') : v ? `in the ${v}${room ? ` in ${room}` : ''}` : room ? `on the ground in ${room}` : ''
  }
  const onKeeper = (i: State['items'][number]) => { const b = i.on ? s.built.find(b => b.id === i.on) : undefined; return b && roomIn(b) ? keeps({ x: b.x, z: b.z, in: b.id }) : '' }
  const store: Owned[] = [
    ...s.heaps.flatMap(h => { const at = keeps(h), b = h.in ? s.built.find(b => b.id === h.in) : undefined; if (at && vesselOf(h) && !Object.values(inside(h)).some(g => g.n > 0)) return [{ id: h.id, name: `Empty ${vesselOf(h)}`, note: at.replace(/^in the (basket|pot|dry pot) ?/, ''), ...spot(h.x, h.z) }]; return at ? Object.entries(inside(h)).filter(([, g]) => g.n > 0).map(([k, g]) => ({ id: `${h.id} ${k}`, name: big(some(g.n, k)), note: note(at, fresh(g, k, !!b && hangsOn(b))), ...spot(h.x, h.z) })) : [] }),
    ...s.items.filter(i => i.id !== s.holding && onKeeper(i)).map(i => ({ id: i.id, name: big(i.name), note: onKeeper(i), ...spot(i.x, i.z) })),
  ].sort(by)
  const lies: Owned[] = [
    ...s.items.filter(i => i.id !== s.holding && !onKeeper(i)).map(i => { const b = i.on ? s.built.find(b => b.id === i.on) : undefined; return { id: i.id, name: big(i.name), note: note(b ? `on the ${b.name}` : where(i.x, i.z)), ...spot(b?.x ?? i.x, b?.z ?? i.z) } }),
    ...s.heaps.filter(h => !keeps(h) && Object.values(h.has).some(g => g.n > 0)).map(h => {
      const b = h.in ? s.built.find(b => b.id === h.in) : undefined, has = Object.entries(h.has).filter(([, g]) => g.n > 0), old = has.filter(([k, g]) => stuff(k).food && g.old > 0.7).map(([k]) => plainOf(k))
      return { id: h.id, name: big(has.map(([k, g]) => some(g.n, k)).join(', ')), note: note(b ? inOn(b, b.name) : where(h.x, h.z), old.length ? `${old.join(' and ')} going bad` : ''), ...spot(h.x, h.z) }
    }),
  ].sort(by)
  const built: Owned[] = [
    ...homesOf(s.built).map(h => { const parts = h.parts.filter(p => !p.held), whole = parts.filter(p => p.left <= 0).length
      const name = parts.find(p => p.home)?.home ?? (h.kind === 'shelter' ? 'Shelter' : 'House')
      return { id: h.id, name: big(name), note: note(`${whole} of ${parts.length} parts that he began ${whole === 1 ? 'is' : 'are'} done`, stands(h.x, h.z, false)), ...spot(h.x, h.z) } }),
    ...s.built.filter(b => !b.site && !b.held).map(b => ({ id: b.id, name: big(b.name), note: note(s.burns?.some(o => o.of === b.id) ? 'it burns' : state(share(b), b.wear), stands(b.x, b.z)), ...spot(b.x, b.z) })),
  ].sort(by)
  return { on, store, lies, built }
}
export const farIn = (m: number) => (m < 3 ? 'beside him' : m < 1000 ? `${Math.round(m)} m from him` : `${(m / 1000).toFixed(1)} km from him`)
