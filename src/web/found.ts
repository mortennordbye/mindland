/**
 * What a visitor presses in the picture: a thing, a heap, a part of a home, a fire, an animal, him, or what grows and lies in the land. The Hand finds fewer things in pick.ts, and the measures are the same.
 * A house counts as it is drawn: a look goes in through the door and through its open front, and it ends at a wall or at the roof. Small things win over large ones, and the grass never counts.
 * Nothing here is asked before somebody presses.
 */
import { BIRDS, birdAt, hogAt } from '../shared/animals.ts'
import { batAt, ducksAt, frogAt, hogletsAt, out, sleepsIn, swallowAt, titsAt } from '../shared/beasts.ts'
import { broad, tall } from '../shared/felled.ts'
import { newBushesNear } from '../shared/grove.ts'
import { ground, rocksNear, treesNear, water } from '../shared/land.ts'
import { design, done, HIGH, homeAt, homesOf, HU, HV, level, local, outOf, standing, within, type Built, type Home } from '../shared/made.ts'
import { amountAt, sourceOf, sourcesNear } from '../shared/nature.ts'
import { otherAt } from '../shared/other.ts'
import { does, partsIn } from '../shared/own.ts'
import { isPegs, onPegs, PEG, pegAt, pegsOf } from '../shared/pegs.ts'
import { coverIn, isStack, STACK } from '../shared/stack.ts'
import { beingAt, BODY } from '../shared/pets.ts'
import { poseAt, type State, type View } from '../shared/state.ts'
import { STEP } from '../shared/terrain.ts'
import { stuff } from '../shared/craft.ts'
import { highOf, miss, type Look, type V3 } from './pick.ts'
import { meets, smallBushes, wallsOn, type Spot } from './sight.ts'

/** The joints that tell where his body is. teeth: the end of his nose. */
export const JOINTS = ['hips', 'chest', 'head', 'teeth', 'ear.L', 'ear.R', 'foot.L', 'foot.R', 'tail2', 'tail4', 'tail6'] as const
export type Body = Record<(typeof JOINTS)[number], V3>
/** What the window shows at this moment, also a moment of the past. him: where his body is, as he is drawn: he stands, sits, lies or is curled up. It is asked only at a press and while his own card is open. laid: what he laid into the ground at a point. */
export type Scene = { s: State; now: number; next?: View['next'] | undefined; name?: string; him?: (() => Body) | undefined; laid?: ((x: number, z: number) => string | undefined) | undefined }
/** of: its kind and its number, "built:b12". x, y, z: its middle, or for a part of a home the point that was pressed. r: about how large it is. */
export type Found = { of: string; x: number; y: number; z: number; r: number }

const FAR = 140, SEES = 34 // metres. SEES: so far the plants and stones on the ground are drawn
const BEHIND = 0.12, GRASS = 0.4 // so far behind a wall, and behind the ground, a thing can still be what was meant
/** How high a thing stands, where the form does not say it. */
const TALL: Partial<Record<Built['what'], number>> = { fence: 0.7, 'drawing board': 1.25, 'drying rack': 1.25, 'bird house': 1.75, lantern: 1.1, 'wind chime': 1.45, sign: 0.75, storehouse: 2, swing: 1.1, 'fish trap': 0.5, 'flower box': 0.5, 'stone basin': 0.45, box: 0.5 }
/** Its width, its depth and its height, as it is drawn. */
function sizeOf(b: Built): [w: number, d: number, high: number] {
  const { w, d } = design(b.what)
  if (b.what === 'figure') { const hard = Object.keys(partsIn(b)).some(k => stuff(k).hard || (stuff(k).sticky ?? 0) > 0.5), n = Math.min(7, Math.max(3, b.mix.body?.n ?? 3)); return b.mix.body?.need === 0 ? [w * 1.6, d * 1.6, 0.25] : hard ? [0.4, 0.4, 0.3 + 0.11 * n] : [w, d, 0.95] }
  if (b.what === 'latrine') return [w, d, b.mix.screen ? 1.3 : 0.3]
  if (b.what !== 'own') return [w, d, Math.max(highOf(b), TALL[b.what] ?? 0)]
  if (isStack(b)) return [STACK.w + 0.2, STACK.d + 0.2, coverIn(b.mix.body?.parts ?? {}) ? 0.85 : 0.7] // its cover reaches out over the wood
  if (isPegs(b)) return [PEG.apart * pegsOf(b), 0.34, 0.2]
  const o = does(b)
  if (b.haul) return [w * 1.5, d * 2, 0.6]
  if (o.over) return [0.9, 0.9, 1.3]
  if (b.how === 'plant' || b.how === 'dig') return [0.5, 0.5, 1.2]
  if (b.how === 'lean' || (b.how === 'hang' && o.far)) return [0.8, 0.8, 1]
  return b.how === 'stack' || !o.far ? [w, d, 0.35] : [1.1, 1.1, 0.25] // tied poles lie across each other
}

type Ball = [x: number, y: number, z: number, r: number]
/** A body is no ball: o is all of it, for the ring and the card, and the balls are where it is. */
type Shaped = { o: Found; balls: Ball[] }
/** The animals that are there now. One with four legs is long: its head is far in front of its middle, and low when it lies or eats. */
function animals({ s, now, next }: Scene): Shaped[] {
  const all: Shaped[] = []
  const put = (of: string, p: { x: number; y?: number; z: number } | null | undefined, high: number, long: number, way?: { heading: number; does: string }) => {
    if (!p) return
    const y = p.y ?? ground(p.x, p.z), r = Math.max(high, long * 0.8) / 2, o = { of, x: p.x, y: y + high * 0.55, z: p.z, r }
    if (!way) return void all.push({ o, balls: [[o.x, o.y, o.z, r]] })
    const { heading, does } = way, down = does === 'lie' || does === 'sleep', at = (along: number, up: number, r: number): Ball => [p.x + Math.sin(heading) * along * long, y + up * high, p.z + Math.cos(heading) * along * long, r]
    all.push({ o, balls: [at(0, down ? 0.35 : 0.55, down ? long * 0.35 : r), at(-0.35, down || does === 'sit' ? 0.3 : 0.65, long * 0.25), at(0.48, does === 'sleep' || ['eat', 'drink', 'sniff', 'dig'].includes(does) ? 0.3 : does === 'lie' ? 0.62 : 1, long * 0.25)] })
  }
  const hog = hogAt(s.wild.hog, now, s.built)
  if (hog.does !== 'den' && !sleepsIn(s, now)) put('hog', hog, ...BODY.hedgehog)
  for (const o of out(s, now)) put(`beast:${o.kind}`, o.at, ...BODY[o.kind], o.kind === 'magpie' ? undefined : o.at)
  for (const b of next?.pets?.all ?? []) if (b.kind in BODY && b.path.length) { const [h, l] = BODY[b.kind], p = beingAt(b, now, s); put(`pet:${b.id}`, p, h * 1.15 * b.size, l * b.size, b.kind === 'magpie' ? undefined : p) }
  BIRDS.forEach((_, i) => put(`bird:${i}`, birdAt(s, i, now), 0.14, 0.16))
  titsAt(s, now).forEach((b, i) => { if (!b.inside) put(`tit:${i}`, b, 0.12, 0.14) })
  put('swallow:0', swallowAt(s, now), 0.14, 0.2); put('bat:0', batAt(s, now), 0.12, 0.2); put('frog:0', frogAt(s, now), 0.08, 0.1)
  ducksAt(s, now).forEach((d, i) => put(`duck:${i}`, { x: d.x, z: d.z, y: water(d.x, d.z) }, d.small ? 0.1 : 0.26, d.small ? 0.12 : 0.4))
  hogletsAt(s, now).forEach((h, i) => put(`hoglet:${i}`, h, 0.07, 0.12))
  if (next?.other) { const o = otherAt(next.other, now, s); put('other', { x: o.x, z: o.z, y: ground(o.x, o.z) + 0.35 }, 0.7, 0.5) }
  return all
}
const between = (a: V3, b: V3, k = 0.5): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
/** His body as it lies, sits or stands. Without a picture of him he stands up straight. All of him is so large that the card does not lie over his head. */
function himIn({ s, now, him }: Scene): Shaped {
  const p = poseAt(s, now), up = (y: number): V3 => [p.x, p.y + y, p.z], b: Body = him?.() ?? { hips: up(0.45), chest: up(0.75), head: up(1), teeth: up(1), 'ear.L': up(1.15), 'ear.R': up(1.15), 'foot.L': up(0.1), 'foot.R': up(0.1), tail2: up(0.4), tail4: up(0.4), tail6: up(0.4) }, { hips, chest, head, teeth } = b, mid = between(hips, chest), skull = between(head, teeth, 0.4), all = between(hips, skull)
  return { o: { of: 'him', x: all[0], y: all[1], z: all[2], r: 0.7 }, balls: [[...hips, 0.2], [...mid, 0.2], [...chest, 0.2], [...skull, 0.23], [...teeth, 0.13], [...b['ear.L'], 0.11], [...b['ear.R'], 0.11], ...[b['foot.L'], b['foot.R']].flatMap((f): Ball[] => [[...f, 0.1], [...between(hips, f), 0.13]]), ...[b.tail2, b.tail4, b.tail6].map((v): Ball => [...v, 0.1])] }
}
/** What he has and what he made, without the parts of homes. */
function things({ s, now }: Scene): Found[] {
  return [
    ...s.items.filter(i => i.id !== s.holding).map(i => { const on = i.on && s.built.find(b => b.id === i.on); return { of: `items:${i.id}`, x: i.x, y: standing(s.built, i.x, i.z) + 0.08 + ((on && design(on.what).surface) || 0), z: i.z, r: 0.16 } }),
    ...s.heaps.filter(h => !h.in && Object.values(h.has).some(g => g.n > 0)).map(h => ({ of: `heaps:${h.id}`, x: h.x, y: standing(s.built, h.x, h.z) + 0.12, z: h.z, r: 0.28 })),
    ...s.fires.map(f => ({ of: `fires:${f.id}`, x: f.x, y: standing(s.built, f.x, f.z) + (f.until > now ? 0.2 : 0.06), z: f.z, r: f.until > now ? 0.34 : 0.3 })),
  ]
}
/** How far down it hangs from its peg, and where it is thick: metres under the peg, and how wide. */
const DOWN: Record<string, [down: number, r: number][]> = { 'stone axe': [[0.14, 0.08], [0.32, 0.12]], spear: [0.1, 0.22, 0.34, 0.46, 0.58, 0.7].map(d => [d, 0.08]), 'digging stick': [0.1, 0.22, 0.34, 0.46, 0.58].map(d => [d, 0.08]), rope: [[0.11, 0.12]], vine: [[0.11, 0.12]], basket: [[0.1, 0.09], [0.25, 0.15]] }
/** Each thing on his pegs by itself: its heap, what it is and which one of them. */
function hanging({ s }: Scene): Shaped[] {
  return s.heaps.flatMap(h => {
    const b = h.in && s.built.find(b => b.id === h.in)
    if (!b || !isPegs(b)) return []
    const n = pegsOf(b), low = standing(s.built, b.x, b.z)
    return onPegs(b, h.has).map(({ what, i, at, to }) => {
      const a = pegAt(n, at), c = pegAt(n, to), [x, z] = outOf(b, (a.u + c.u) / 2, -0.04), y = low + (a.y + c.y) / 2, balls = (DOWN[what] ?? [[0.12, 0.13], [0.3, 0.13]]).map(([d, r]): Ball => [x, y - d, z, r]), deep = Math.max(...balls.map(o => y - o[1] + o[3]))
      return { o: { of: `hung:${h.id}:${what}:${i}`, x, y: y - deep / 2, z, r: Math.max(0.16, deep / 2) }, balls }
    })
  })
}
const key = (x: number, z: number) => `${x},${z}`
/** What grows and lies in the land round a point, except the trees. */
function land({ s, now }: Scene, x: number, z: number, r: number): Found[] {
  const near = Math.min(r, SEES), round = (of: string, x: number, z: number, wide: number, high: number): Found => ({ of, x, y: ground(x, z) + high * 0.5, z, r: Math.max(wide, high * 0.5) * 0.85 })
  return [
    ...sourcesNear([x, z], near).flatMap(o => (o.what === 'fish' ? [] : o.what === 'berries' ? [round(`plant:${o.id}`, ...o.at, 0.6, 0.95)] : amountAt(o, s.taken, now, s) > 0 ? [round(`plant:${o.id}`, ...o.at, 0.3, o.what === 'grass' || o.what === 'reed' ? 0.8 : 0.25)] : [])),
    ...newBushesNear(x, z, r).map(b => round(`bush:${key(b.x, b.z)}`, b.x, b.z, 0.55 * b.size, b.size)),
    ...smallBushes(x, z, near).map(b => round(`bush:${key(b.x, b.z)}`, b.x, b.z, b.r, b.high)),
    ...rocksNear(x, z, r).map(o => round(`rock:${key(o.x, o.z)}`, o.x, o.z, o.r, o.size * 0.6)),
  ]
}
/** The home that he is in. The window takes its open front away. */
const mine = (w: Scene, p: { x: number; z: number }): Home | undefined => homesOf(w.s.built).find(h => h.kind === 'house' && within(h, p.x, p.z))

/** The thin parts of a home: they stop no look. */
function thin(h: Home, p: Built): { at: { x: number; z: number; turn: number }; y: number; from: Spot; to: Spot }[] {
  const at = (u: number, v: number, turn = 0) => { const [x, z] = outOf(h, u, v); return { x, z, turn: h.turn + turn } }, y = h.kind === 'house' ? level(h) : ground(h.x, h.z), box = (o: ReturnType<typeof at>, w: number, d: number, low: number, high: number) => [{ at: o, y, from: [-w / 2, low, -d / 2] as Spot, to: [w / 2, high, d / 2] as Spot }]
  switch (p.what) {
    case 'post': { const [v, u] = (p.side ?? '').split(' '); return box(at(u === 'left' ? -HU : HU, v === 'back' ? -HV : HV), 0.24, 0.24, 0, HIGH) }
    case 'beams': return [-1, 1].flatMap(s => [...box(at(s * HU, 0), 0.2, 2 * HV, HIGH - 0.1, HIGH + 0.1), ...box(at(0, s * HV), 2 * HU, 0.2, HIGH - 0.1, HIGH + 0.1)])
    case 'door': { const d = at(-0.95, HV + 0.05, -0.5), c = Math.cos(d.turn), n = Math.sin(d.turn); return box({ x: d.x + 0.44 * c, z: d.z - 0.44 * n, turn: d.turn }, 0.9, 0.1, 0, 1.6) } // it stands open
    case 'steps': return box(at(-0.5, HV + 0.45), 1, 0.7, -0.6, 0.1)
    case 'line': return box(p, h.kind === 'house' ? 3.5 : 2, 0.16, h.kind === 'house' ? 1.15 : 0.7, h.kind === 'house' ? 1.5 : 1)
    case 'frame': return h.parts.some(o => o.what === 'cover' && done(o) > 0.3) ? [] : box(at(0, -0.35), 2.2, 1.5, 0, 0.95)
    default: return []
  }
}
/** How far along the look this box is, or undefined. wide: so much is added to each side. */
function boxAt({ from: f, way }: Look, at: { x: number; z: number; turn: number }, y: number, from: Spot, to: Spot, wide = 0): number | undefined {
  const [u, v] = local(at, f[0], f[2]), [e, g] = local(at, f[0] + way[0] * FAR, f[2] + way[2] * FAR)
  const k = meets({ from: [from[0] - wide, from[1] - wide, from[2] - wide], to: [to[0] + wide, to[1] + wide, to[2] + wide] }, [u, f[1] - y, v], [e, f[1] + way[1] * FAR - y, g])
  return k ? k * FAR : undefined // 0: the eye is in it
}

/** A wall of sticks or reeds has gaps. So near to it one looks through them, and what is behind is what was meant. */
const CLOSE = 1.5, woven = (b: Built) => b.what === 'wall' && ['stick', 'reed', 'pole'].includes(b.mix.body?.of ?? '')
/** The thing that somebody means with a press at this look. undefined: only ground or sky is there. */
export function found(w: Scene, look: Look): Found | undefined {
  const { s } = w, { from, way } = look, homes = homesOf(s.built), point = (t: number): V3 => [from[0] + way[0] * t, from[1] + way[1] * t, from[2] + way[2] * t]
  let soil = FAR
  for (let t = 0.3, step = 0.06; t < FAR; t += step, step = Math.min(0.3, 0.05 + t * 0.006)) { const [x, y, z] = point(t); if (y > 80) break; if (y <= standing(s.built, x, z)) { soil = t; break } }
  const him = himIn(w), open = mine(w, { x: him.balls[0]![0], z: him.balls[0]![2] }), walls = wallsOn(s.built, from, way, FAR, open?.id).filter(o => o.t > 0.15 /* else the eye is in it */).sort((a, b) => a.t - b.t), mesh = walls[0] && walls[0].t < CLOSE && woven(walls[0].of) ? walls.shift() : undefined, wall = walls[0], end = Math.min(soil + GRASS, (wall?.t ?? FAR) + BEHIND)
  let best: Found | undefined, least = Infinity
  // The nearest one wins, and its size counts as a way too: so a small thing wins over the large one on which it lies.
  const take = (t: number, size: number, o: Found) => { if (t <= end && t + size < least) { least = t + size; best = o } }
  const part = (b: Built, t: number): Found => { const [x, y, z] = point(t); return { of: `built:${b.id}`, x, y, z, r: 0.2 } }
  const near = (o: Found, [x, y, z, r]: Ball = [o.x, o.y, o.z, o.r]) => { const { t, d } = miss(look, x, y, z, r); if (t > 0.2 && d < 1) take(t - (r > 0.4 ? r * 0.6 : 0), r + d * d, o) } // d: of two small things side by side, the one that was pressed

  if (wall) take(wall.t, 0.5, part(wall.of, wall.t))
  const hangs = s.built.filter(b => b.what === 'line' && !b.site).flatMap(p => { const h = homeAt(s.built, p.x, p.z); return h ? [{ h, p }] : [] }) // a line hangs high in a home, and is no part of it
  for (const { h, p } of [...homes.flatMap(h => h.parts.map(p => ({ h, p }))), ...hangs]) if (!p.held && done(p) > 0.1 && !(h === open && p.what === 'door')) for (const o of thin(h, p)) { const t = boxAt(look, o.at, o.y, o.from, o.to, p.what === 'line' ? 0.04 : 0); if (t) take(t, 0.15, part(p, t)) }
  for (const b of s.built) if (!b.held && !b.site && done(b) > 0 && b.what !== 'line') {
    const d = Math.hypot(b.x - from[0], b.z - from[2]); if (d > FAR) continue
    const [wide, deep, high] = sizeOf(b), y = standing(s.built, b.x, b.z), up = isPegs(b) ? PEG.high - high / 2 : 0, t = boxAt(look, b, y + up, [-wide / 2, up ? 0 : -0.1, -deep / 2], [wide / 2, high, deep / 2], 0.02 + 0.006 * d)
    if (t) take(t, Math.hypot(wide, deep) / 2.2, { of: `built:${b.id}`, x: b.x, y: y + up + high / 2, z: b.z, r: Math.max(wide, deep, high) / 2 })
  }
  for (const o of things(w)) near(o)
  for (const { o, balls } of hanging(w)) for (const b of balls) near(o, b)
  for (const { o, balls } of animals(w)) for (const b of balls) near(o, b)
  for (const b of him.balls) { const { t, d } = miss(look, ...b); if (t > 0.2 && d < 1) take(t - b[3], 0.15 + 0.2 * d * d, him.o) } // from his fur, and not from his bones
  const reach = Math.min(end, 60), [mx, , mz] = point(reach / 2)
  for (const o of land(w, mx, mz, reach / 2 + 3)) if (Math.hypot(o.x - from[0], o.z - from[2]) < (o.of.startsWith('plant') ? SEES + 2 : 70)) near(o)
  const wood = Math.min(end, 90), [nx, , nz] = point(wood / 2), trees = treesNear(nx, nz, wood / 2 + 12), flat = way[0] ** 2 + way[2] ** 2
  const tree = (t: (typeof trees)[number], y: number): Found => ({ of: `tree:${key(t.x, t.z)}`, x: t.x, y, z: t.z, r: 0.3 })
  for (const o of trees) {
    const t = flat < 1e-4 ? -1 : ((o.x - from[0]) * way[0] + (o.z - from[2]) * way[2]) / flat, [x, y, z] = point(t), up = y - ground(o.x, o.z), high = tall(o)
    if (t > 0.3 && up > -0.2 && up < high * 0.5 && Math.hypot(x - o.x, z - o.z) < Math.max(0.12, o.trunk * 0.9) + 0.008 * t) take(Math.max(0.3, t - o.trunk), 0.5, tree(o, y))
  }
  // Leaves are never closed: a crown counts only when nothing else is there.
  if (!best) for (let t = 0.6; t < wood && !best; t += 0.3) {
    const [x, y, z] = point(t)
    for (const o of trees) { const up = y - ground(o.x, o.z), high = tall(o), d = Math.hypot(x - o.x, z - o.z); if (up > high * 0.2 && up < high * 0.97 && d < broad(o, up) * 0.85 && !(Math.hypot(from[0] - o.x, from[2] - o.z) < broad(o, high * 0.4) && from[1] - ground(o.x, o.z) < high)) { best = tree(o, y); break } }
  }
  if (!best && mesh) best = part(mesh.of, mesh.t)
  if (!best && soil < FAR) { const [x, , z] = point(soil), h = homes.find(h => h.kind === 'house' && within(h, x, z)), floor = h?.parts.find(p => p.what === 'floor' && done(p) > 0.1); if (floor) best = part(floor, soil); else if (!h) best = stoneAt(w, x, z) }
  return best
}

/** What he laid into the ground, such as the stones of a path. They lie each half a metre, and not just on that point. */
function stoneAt(w: Scene, x: number, z: number): Found | undefined {
  const all = [0, -STEP, STEP].flatMap(a => [0, -STEP, STEP].map(b => { const gx = Math.round(x / STEP) * STEP + a, gz = Math.round(z / STEP) * STEP + b; return { x: gx, z: gz, d: Math.hypot(gx - x, gz - z) } })).filter(p => p.d < 0.4 && w.laid?.(p.x, p.z)).sort((a, b) => a.d - b.d), p = all[0]
  return p && { of: `laid:${key(p.x, p.z)}`, x: p.x, y: ground(p.x, p.z) + 0.03, z: p.z, r: 0.25 }
}

/** Where it is now. undefined: it is not there any more. A part of a home stays where it was pressed, and so does a line, which hangs high in it. */
export function stillAt(w: Scene, at: Found): Found | undefined {
  const [kind, id] = [at.of.split(':')[0]!, at.of.slice(at.of.indexOf(':') + 1)], [x = 0, z = 0] = id.split(',').map(Number), same = (o: { x: number; z: number }) => o.x === x && o.z === z
  switch (kind) {
    case 'him': return himIn(w).o
    case 'built': { const b = w.s.built.find(b => b.id === id); if (!b || b.held) return; if (b.site || b.what === 'line') return at; const [wide, deep, high] = sizeOf(b); return { of: at.of, x: b.x, y: standing(w.s.built, b.x, b.z) + (isPegs(b) ? PEG.high : high / 2), z: b.z, r: Math.max(wide, deep, high) / 2 } }
    case 'hung': return hanging(w).find(({ o }) => o.of === at.of)?.o
    case 'items': case 'heaps': case 'fires': return things(w).find(o => o.of === at.of)
    case 'plant': { const o = sourceOf(id); return o && (o.what === 'berries' || amountAt(o, w.s.taken, w.now, w.s) > 0) ? at : undefined }
    case 'laid': return w.laid?.(x, z) ? at : undefined
    case 'tree': return treesNear(x, z, 0.5).some(same) ? at : undefined
    case 'rock': return rocksNear(x, z, 0.5).some(same) ? at : undefined
    case 'bush': return [...newBushesNear(x, z, 0.5), ...smallBushes(x, z, 0.5)].some(same) ? at : undefined
    default: return animals(w).find(({ o }) => o.of === at.of)?.o
  }
}
/** Does it move by itself? All else is looked up only now and then. */
export const moves = (of: string) => !/^(built|hung|items|heaps|fires|plant|laid|tree|rock|bush):/.test(of)
