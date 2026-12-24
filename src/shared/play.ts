/**
 * Things that answer him: what floats goes with the stream, what is round rolls down a slope, stones stand on each other or fall, a dam holds water back.
 * The world finds the way of a thing once, from a number and the land, and writes it down as points with the same time between two. After that all is a function of the time,
 * so his eyes, each window and the look back show the same.
 */
import { HOUR } from './clock.ts'
import { stuff, STUFF } from './craft.ts'
import { blocked, cellPt, ground, nearestFree, numbers, rocksNear, treesNear, WATER, type Pt } from './land.ts'
import { rainAt, wetness, yearAt, type Since } from './seasons.ts'
import { terrain } from './terrain.ts'
import { chance } from './weather.ts'

/** x and z, and the height when it is not on the water. */
export type Spot = [x: number, z: number, y?: number]
export type How = 'floats' | 'flies' | 'sinks' | 'rolls' | 'drifts'
/** One part of the way of a thing. at: when it begins. step: ms between two points. rings: points where it touches the water. on: after it comes another part. item: a thing that he found, by its id. has: what it is made of, when it is not one stuff. */
export type Going = { id: string; how: How; what: string; n: number; at: number; step: number; path: Spot[]; end: End; rings?: number[]; on?: true; item?: string; old?: number; has?: Record<string, number> }
export type End = 'bank' | 'stone' | 'dam' | 'still' | 'ground' | 'bed' | 'water' | 'tree'
/** Stones on each other, the lowest first. each: ms between two of them, from "from" on. fell: when it came down. */
export type Tower = { id: string; x: number; z: number; of: string[]; at: number; from: number; each: number; fell?: number; why?: 'paw' | 'wind' | 'animal' }
/** Across a stream. way: where the water goes. has: what lies in it. at: when it reached from side to side, or 0. broke: when the water took it. saw: he saw that. */
export type Dam = { id: string; x: number; z: number; way: [number, number]; wide: number; need: number; has: Record<string, number>; at: number; broke?: number; saw?: true }
/** Water comes into it from the ground. */
export type Hole = { id: string; x: number; z: number; at: number }
/** Where he went on soft ground. */
export type Trail = { at: number; in: 'mud' | 'snow'; path: Pt[] }
/** A thing that went away from him and lies somewhere. heap or item: which one. */
export type Lost = { what: string; how: How; heap?: string; item?: string; x: number; z: number; at: number }
/** All of it. best: his highest tower. last: what came of each kind of play the last time, and how often it was the same. */
export type Play = { going: Going[]; towers: Tower[]; dams: Dam[]; holes: Hole[]; trails: Trail[]; lost: Lost[]; best: number; last: Record<string, { how: string; times: number }> }
export const freshPlay = (): Play => ({ going: [], towers: [], dams: [], holes: [], trails: [], lost: [], best: 0, last: {} })

const far = (a: number, b: number) => Math.sqrt(a * a + b * b)
const round = (v: number) => Math.round(v * 1000) / 1000
const wet = (x: number, z: number) => ground(x, z) < WATER

// ---- the way of the water

/** Where the water goes here, and how fast in metres each second. null: the water stands, or there is none. */
export function flowAt(x: number, z: number): { way: Pt; off: number; fast: number } | null {
  const f = wet(x, z) || ground(x, z) < 0 ? terrain().flow(x, z) : null
  if (!f || Math.abs(f.off) > 2.6) return null
  const mx = x - f.way[1] * f.off, mz = z + f.way[0] * f.off // the middle
  const open = [1, -1].every(s => wet(mx + f.way[1] * 3.4 * s, mz - f.way[0] * 3.4 * s))
  return open ? null : { ...f, fast: 0.34 }
}
/** From one side of the stream to the other, and the middle of it, or null where it is no stream. */
export function across(x: number, z: number): { x: number; z: number; way: Pt; wide: number; deep: number } | null {
  const near = terrain().flow(x, z)
  if (!near) return null
  // off is about the metres to the middle. Twice, because it is only about.
  for (let i = 0, f: typeof near | null = near; i < 3 && f; i++) { x -= f.way[1] * f.off; z += f.way[0] * f.off; f = terrain().flow(x, z) }
  const f = flowAt(x, z)
  if (!f || !wet(x, z)) return null
  const side = (s: number) => { let d = 0; while (d < 5 && wet(x + f.way[1] * d * s, z - f.way[0] * d * s)) d += 0.1; return d }, a = side(1), b = side(-1), k = (a - b) / 2
  const mx = x + f.way[1] * k, mz = z - f.way[0] * k
  return { x: mx, z: mz, way: f.way, wide: a + b, deep: WATER - Math.min(ground(x, z), ground(mx, mz)) }
}

// ---- what a thing is like

const SINKS = new Set(['roots', 'berries', 'tomatoes', 'berry colour', 'soft pot', 'dry pot', 'fish', 'grubs', 'carrots', 'beans', 'resin'])
const FLOATS = /^(feather|redfeather|goldfeather|cone\d*|snail|bottle|message|driftwood|spool|horse|boat|egg|whistle|top|letter.*|fruit.*)$/
/** Does the water carry it? item: the id of a thing that he found. */
export const floats = (what: string, item?: string): boolean => (item !== undefined ? FLOATS.test(item.split('~')[0]!) : what === 'boat' || (!!STUFF[what] && !SINKS.has(what.replace(/^(cooked|dried) /, '')) && !stuff(what).hard && !(stuff(what).sticky && stuff(what).sticky! < 1)))
/** So light that the wind takes it. */
export const light = (what: string, item?: string): boolean => (item !== undefined ? /feather|^letter|^egg/.test(item) : ['leaves', 'fern', 'grass', 'shavings', 'seeds', 'herbs'].includes(what))
export const rolls = (what: string, item?: string): boolean => (item !== undefined ? /^(marble|cone\d*|stone|fruit.*|spool|bottle|message|snail)/.test(item) : ['stone', 'log', 'nuts', 'fruit', 'pumpkins', 'tomatoes', 'flint', 'charcoal', 'pole'].includes(what.replace(/^(cooked|dried) /, '')))
/** Half of how high it is when it lies. */
export const RADIUS: Record<string, number> = { log: 0.095, stone: 0.07, 'flat stone': 0.035, flint: 0.04, fruit: 0.062, pumpkins: 0.085, pole: 0.045 }
const heavy = (what: string, item?: string) => (item !== undefined ? 0.2 : what === 'boat' ? 0.6 : stuff(what).kg)
/** Metres that the stream carries it before it stays at a bank. */
const goes = (what: string, item?: string) => (what === 'boat' ? 130 : item !== undefined ? 50 : ['stick', 'pole', 'log', 'board', 'bark'].includes(what) ? 60 : light(what) ? 26 : 38)

// ---- the ways. Each from a number, so that the same number gives the same way

/** The nearest spot at the edge of the water where he can reach what lies there. */
export function shore(x: number, z: number, most = 6): Pt | null {
  for (let r = 0; r <= most; r += 0.3) for (let i = 0, n = Math.max(1, Math.round(r * 9)); i < n; i++) {
    const a = (i / n) * 6.283, p: Pt = [x + Math.cos(a) * r, z + Math.sin(a) * r], h = ground(...p)
    if (h > WATER - 0.12 && h < WATER + 0.1 && canGet(...p)) return p
  }
  return null
}
export const canGet = (x: number, z: number, reach = 1): boolean => { if (!blocked(x, z)) return true; const c = nearestFree(x, z, undefined, undefined, 6); if (!c) return false; const [a, b] = cellPt(c); return far(a - x, b - z) < reach }

/** With the water: it goes to one side and to the other, hangs at a stone or at a dam, and comes to a bank in the end. */
export function floating(what: string, from: Pt, seed: number, dams: readonly Dam[], now: number, item?: string): { path: Spot[]; step: number; end: End } {
  const { rr, rnd } = numbers(1 + (seed % 2147483645)), step = 3000, dt = step / 1000, path: Spot[] = [from], most = goes(what, item) * rr(0.6, 1.25), lane = rr(-0.3, 0.3), beat = rr(0, 6)
  let [x, z] = from, gone = 0, end: End = 'bank', stuck = 0
  const rocks = new Set<string>()
  while (gone < most && path.length < 170) {
    const f = flowAt(x, z)
    if (!f) { end = 'still'; break }
    const pull = Math.max(-0.5, Math.min(0.5, (lane + 0.25 * Math.sin(beat + gone * 0.4) - f.off) * 0.7)), v = f.fast * (0.8 + 0.3 * Math.sin(beat * 2 + gone * 0.17)) * dt
    let dx = f.way[0] + f.way[1] * pull, dz = f.way[1] - f.way[0] * pull
    const l = far(dx, dz); dx *= v / l; dz *= v / l
    let nx = x + dx, nz = z + dz
    const dam = dams.find(d => d.at && !d.broke && d.at <= now && far(d.x - nx, d.z - nz) < 0.5 + d.wide / 2 && (nx - d.x) * d.way[0] + (nz - d.z) * d.way[1] > -0.45 && (x - d.x) * d.way[0] + (z - d.z) * d.way[1] < 0)
    if (dam) { end = 'dam'; break }
    const laid = dams.find(d => !d.at && far(d.x - nx, d.z - nz) < 0.6)
    if (laid && !rocks.has(laid.id)) { rocks.add(laid.id); if (rnd() < 0.6) { end = 'stone'; break } } // the stones that he laid into the stream
    if (gone > 7 && what !== 'boat' && rnd() < 0.014) break // reeds and roots at the bank hold it
    const rock = rocksNear(nx, nz, 3).find(r => far(r.x - nx, r.z - nz) < r.r + 0.12)
    if (rock) {
      const key = `${rock.x},${rock.z}`
      if (!rocks.has(key) && rnd() < (what === 'boat' ? 0.25 : 0.55)) { end = 'stone'; break }
      rocks.add(key)
      const a = nx - rock.x, b = nz - rock.z, k = (rock.r + 0.16) / Math.max(0.01, far(a, b)); nx = rock.x + a * k; nz = rock.z + b * k // it goes round
    }
    if (!wet(nx, nz)) { if (++stuck > 3) { end = 'stone'; break } const m = f.off * 0.5; nx = x - f.way[1] * m; nz = z + f.way[0] * m; if (!wet(nx, nz)) break } else stuck = 0
    gone += far(nx - x, nz - z); x = nx; z = nz
    path.push([round(x), round(z)])
  }
  // Slowly to the side. In a wide water that stands this takes longer.
  const to = shore(x, z, end === 'still' ? 14 : 6)
  if (to) { const d = far(to[0] - x, to[1] - z), n = Math.ceil(d / (end === 'still' ? 0.3 : 0.45)); for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k), px = x + (to[0] - x) * e, pz = z + (to[1] - z) * e; path.push([round(px), round(pz)]) } }
  if (path.length < 2) path.push(from)
  return { path, step, end }
}

/** Down to the bed. */
export function sinking(from: Pt): { path: Spot[]; step: number; end: End } {
  const low = ground(...from), path: Spot[] = []
  for (let i = 0; i <= 5; i++) path.push([from[0], from[1], round(WATER + (low - WATER) * (i / 5))])
  return { path, step: 180, end: 'bed' }
}

const G = 9.8
/** Through the air from a paw. up: metres over the ground there. It falls down in front of a tree. */
export function flying(from: Spot, to: Pt, goal?: number): { path: Spot[]; step: number; end: End } {
  const step = 80, d = far(to[0] - from[0], to[1] - from[1]), t = 0.45 + 0.09 * d, y0 = from[2] ?? 0, y1 = goal ?? Math.max(WATER, ground(...to)), v = (y1 - y0) / t + (G * t) / 2, n = Math.ceil((t * 1000) / step), path: Spot[] = []
  for (let i = 0; i <= n; i++) {
    const q = (i / n) * t, k = i / n, x = from[0] + (to[0] - from[0]) * k, z = from[1] + (to[1] - from[1]) * k, y = y0 + v * q - (G * q * q) / 2, low = Math.max(WATER, ground(x, z))
    if (i > 1 && i < n && goal === undefined && treesNear(x, z, 1.5).some(o => far(o.x - x, o.z - z) < o.trunk)) return drop(path, 'tree')
    if (i > 1 && y < low && goal === undefined) { path.push([round(x), round(z), round(low)]); return { path, step, end: wet(x, z) ? 'water' : 'ground' } }
    path.push([round(x), round(z), round(y)])
  }
  return { path, step, end: goal !== undefined ? 'tree' : wet(...to) ? 'water' : 'ground' }
}
/** It stops in the air and comes straight down. */
export function drop(path: Spot[], end: End, step = 80): { path: Spot[]; step: number; end: End } {
  const [x, z, y] = path.at(-1)!, low = Math.max(WATER, ground(x, z)), n = Math.max(1, Math.ceil(Math.sqrt((2 * Math.max(0, y! - low)) / G) * (1000 / step)))
  return { path: [...path, ...Array.from({ length: n }, (_, i): Spot => [x, z, round(y! + (low - y!) * ((i + 1) / n) ** 2)])], step, end: wet(x, z) ? 'water' : end }
}

/** A flat stone over the water: each jump is shorter. most: how many the throw is good for. */
export function skipping(from: Spot, way: number, most: number): { path: Spot[]; step: number; end: End; rings: number[]; times: number } {
  const step = 80, first = flying(from, [from[0] + Math.sin(way) * 2.6, from[1] + Math.cos(way) * 2.6]), path = [...first.path], rings: number[] = []
  if (first.end !== 'water') return { ...first, rings, times: 0 }
  rings.push(path.length - 1)
  let times = 0, long = 2.3
  while (times < most) {
    const [x, z] = path.at(-1)!, to: Pt = [x + Math.sin(way) * long, z + Math.cos(way) * long], hop = flying([x, z, WATER], to), n = Math.max(3, Math.round((long / 5.2) * (1000 / step))), high = 0.1 * long
    times++
    if (hop.end !== 'water') { path.push(...hop.path.slice(1)); return { path, step, end: hop.end, rings, times } }
    for (let i = 1; i <= n; i++) { const k = i / n; path.push([round(x + (to[0] - x) * k), round(z + (to[1] - z) * k), round(WATER + 4 * high * k * (1 - k))]) }
    rings.push(path.length - 1)
    long *= 0.8
  }
  return { path, step, end: 'water', rings, times }
}
/** Metres of open water from a point in one direction. */
export function openWater(x: number, z: number, way: number, most = 16): number { let d = 0; while (d < 2.6 && !wet(x + Math.sin(way) * d, z + Math.cos(way) * d)) d += 0.2; const a = d; while (d < most && wet(x + Math.sin(way) * d, z + Math.cos(way) * d)) d += 0.3; return d - a }

/** Down the slope: it takes speed, jumps where the ground falls away, and stops at a tree, at a stone, in the water or where it is flat. solid: what stands there of his. */
export function rolling(what: string, from: Pt, way: number, push: number, solid: (x: number, z: number) => boolean = () => false): { path: Spot[]; step: number; end: End } {
  const dt = 0.03, each = 4, r = RADIUS[what] ?? 0.035, slow = what === 'log' || what === 'pole' ? 0.75 : what === 'nuts' ? 1.15 : 1
  let [x, z] = from, y = ground(x, z) + r, vx = Math.sin(way) * push, vz = Math.cos(way) * push, vy = 0, end: End = 'ground'
  const path: Spot[] = [[round(x), round(z), round(y)]], free: number[] = [0]
  for (let i = 1; i < 1400; i++) {
    const gx = (ground(x + 0.15, z) - ground(x - 0.15, z)) / 0.3, gz = (ground(x, z + 0.15) - ground(x, z - 0.15)) / 0.3, low = ground(x, z) + r, down = y <= low + 0.01
    if (down) {
      const k = 1 + gx * gx + gz * gz, v = far(vx, vz)
      vx -= ((G * 0.71 * gx) / k) * dt; vz -= ((G * 0.71 * gz) / k) * dt
      const w = far(vx, vz), stay = Math.max(0, w - slow * (0.9 + 0.12 * v) * dt); if (w > 0) { vx *= stay / w; vz *= stay / w }
      if (stay < 0.05 && far(gx, gz) < 0.35) break
    }
    vy -= G * dt
    const nx = x + vx * dt, nz = z + vz * dt
    if (treesNear(nx, nz, 1.5).some(o => far(o.x - nx, o.z - nz) < o.trunk + r)) { end = 'tree'; break }
    if (solid(nx, nz) || rocksNear(nx, nz, 3).some(o => far(o.x - nx, o.z - nz) < o.r + r)) { end = 'stone'; break }
    x = nx; z = nz; y += vy * dt
    const floor = ground(x, z) + r
    if (y <= floor) { const up = vx * gx + vz * gz, hit = up - vy; y = floor; vy = up + (hit > 0.9 ? 0.32 * hit : 0) }
    if (i % each === 0) { path.push([round(x), round(z), round(y)]); if (!blocked(x, z) || canGet(x, z, 0.8)) free.push(path.length - 1) }
    if (ground(x, z) < WATER && y < WATER + r) { path.push([round(x), round(z), round(WATER)]); return { path, step: dt * each * 1000, end: 'water' } }
  }
  const last = free.at(-1)! // where he can get it again
  return { path: path.slice(0, Math.max(2, last + 1)), step: dt * each * 1000, end }
}

/** Where the wind goes. It turns slowly, and mostly it goes to the same side. */
export function windWay(now: number): number { const n = now / (3 * HOUR), i = Math.floor(n), k = n - i, e = k * k * (3 - 2 * k); return Math.PI / 2 + 1.5 * ((chance(i, 51) - 0.5) * (1 - e) + (chance(i + 1, 51) - 0.5) * e) }
/** A leaf or a feather in the wind: up, round, and down again. */
export function drifting(from: Spot, blows: number, way: number, seed: number): { path: Spot[]; step: number; end: End } {
  const { rr } = numbers(1 + (seed % 2147483645)), step = 200, long = blows < 0.12 ? rr(0.2, 0.6) : 2 + 22 * blows * rr(0.7, 1.2), n = Math.ceil((blows < 0.12 ? 2.4 : 2.5 + long * 0.42) * (1000 / step)), high = blows < 0.12 ? 0 : 2.4 * blows, a = rr(0, 6), path: Spot[] = [], y0 = from[2] ?? 0
  for (let i = 0; i <= n; i++) {
    const k = i / n, swing = 0.3 * (1 - k) * Math.sin(a + i * 0.55), d = long * k, x = from[0] + Math.sin(way) * d + Math.cos(way) * swing, z = from[1] + Math.cos(way) * d - Math.sin(way) * swing, low = Math.max(WATER, ground(x, z)) + 0.02
    if (k > 0.1 && treesNear(x, z, 1.5).some(o => far(o.x - x, o.z - z) < o.trunk)) return drop(path, 'tree', step)
    const base = y0 * (1 - k) + low * k, y = base + 4 * high * k * (1 - k) + 0.12 * (1 - k) * Math.sin(a + i * 0.9)
    if (k > 0.3 && y <= low) { path.push([round(x), round(z), round(low)]); break }
    path.push([round(x), round(z), round(Math.max(low, y))])
  }
  const [x, z] = path.at(-1)!
  return { path, step, end: wet(x, z) ? 'water' : 'ground' }
}

// ---- where a thing is now

export const endOf = (g: Going) => g.at + (g.path.length - 1) * g.step
/** null before it begins, and when it goes on in another part. way: where it goes. */
export function whereIs(g: Going, now: number): { x: number; y: number; z: number; way: number; gone: number; moves: boolean } | null {
  const q = (now - g.at) / g.step, last = g.path.length - 1
  if (q < 0 || (g.on && q > last)) return null
  const i = Math.min(last - 1, Math.floor(q)), k = Math.min(1, q - i), at = (j: number) => g.path[Math.min(last, Math.max(0, j))]!, high = (p: Spot) => p[2] ?? Math.max(WATER, ground(p[0], p[1])), [a, b] = [at(i), at(i + 1)]
  let x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k
  if (g.how === 'floats') { // round corners
    const p = at(i - 1), n = at(i + 2), c = (j: 0 | 1) => 0.5 * (2 * a[j] + (b[j] - p[j]) * k + (2 * p[j] - 5 * a[j] + 4 * b[j] - n[j]) * k * k + (3 * a[j] - p[j] - 3 * b[j] + n[j]) * k * k * k)
    x = c(0); z = c(1)
  }
  return { x, z, y: high(a) + (high(b) - high(a)) * k, way: Math.atan2(b[0] - a[0], b[1] - a[1]), gone: Math.min(q, last) * g.step / 1000, moves: q < last }
}

/** What makes a noise after "from" and not later than "to": a splash, a knock on wood or stone, and stones that fall down. */
export function noises(p: Play | undefined, from: number, to: number): { what: 'splash' | 'knock' | 'clatter'; x: number; z: number }[] {
  const out: ReturnType<typeof noises> = [], now = (t: number) => t > from && t <= to
  for (const g of p?.going ?? []) {
    for (const i of g.rings ?? []) if (now(g.at + i * g.step)) out.push({ what: 'splash', x: g.path[i]![0], z: g.path[i]![1] })
    const [x, z] = g.path.at(-1)!
    if (g.how !== 'floats' && g.how !== 'sinks' && g.how !== 'drifts' && g.end !== 'water' && now(endOf(g))) out.push({ what: 'knock', x, z })
  }
  for (const t of p?.towers ?? []) if (t.fell && now(t.fell + 250)) out.push({ what: 'clatter', x: t.x, z: t.z })
  return out
}

// ---- stones on each other

/** How high one of them is in a tower. */
export const TALL: Record<string, number> = { stone: 0.12, 'flat stone': 0.066, flint: 0.075 }
export const highOf = (of: readonly string[]) => of.reduce((h, k) => h + (TALL[k] ?? 0.1), 0)
/** How badly a stone lies on what is under it, 0 to 1. Flat ones lie well, round ones do not, and high up each fault counts more. */
export function shaky(of: readonly string[], skill: number): number {
  const n = of.length, top = of[n - 1]!, under = of[n - 2]
  if (n < 2) return 0
  const loose = (k: string) => (k === 'flat stone' ? 0.25 : k === 'stone' ? 1 : 1.5)
  return Math.min(0.95, Math.max(0, n - 2) * 0.055 * ((loose(top) + loose(under!)) / 2) * (1.25 - 0.8 * skill) + (loose(top) + loose(under!) > 1.9 ? 0.05 : 0))
}
/** How probable it is that this wind takes it in one hour. */
export const blownDown = (of: readonly string[], wind: number) => (wind < 0.5 || of.length < 3 ? 0 : Math.min(0.9, (wind - 0.5) * 1.6 * highOf(of) * (of.filter(k => k !== 'flat stone').length / of.length + 0.35)))

// ---- the dam

/** How much of the way across one piece fills. */
export const FILLS: Record<string, number> = { stone: 1, 'flat stone': 1, flint: 0.4, log: 3, pole: 1, stick: 0.4, board: 1, clay: 0.8, bark: 0.3, grass: 0.2, leaves: 0.2, fern: 0.2, reed: 0.2 }
export const TIGHT = ['clay', 'grass', 'leaves', 'fern', 'reed', 'bark']
export const WIDEST = 3.9, HOLDS = 0.36, POOL = 11 // metres: the widest stream, how much higher the water gets at most, and how far the pool goes up the stream
export const filledBy = (has: Record<string, number>) => Object.entries(has).reduce((n, [k, m]) => n + (FILLS[k] ?? 0) * m, 0)
/** Clay, grass and leaves close the holes between the stones. */
export const tight = (d: Dam) => 0.4 + 0.6 * Math.min(1, TIGHT.reduce((n, k) => n + (FILLS[k]! * (d.has[k] ?? 0)), 0) / (0.25 * d.need))
/** How many metres the water stands higher behind it. */
export function rise(d: Dam, now: number): number {
  if (!d.at || now <= d.at) return 0
  const up = HOLDS * tight(d) * (1 - Math.exp(-(Math.min(now, d.broke ?? now) - d.at) / (2.5 * HOUR)))
  return d.broke && now > d.broke ? up * Math.exp(-(now - d.broke) / 25_000) : up
}
/** In rain more water comes than it holds, and it goes over the top. */
export const runsOver = (d: Dam, now: number, life: Since) => !d.broke && rise(d, now) > 0.12 && rainAt(now, life) > 0.35
/** So probable is it that this rain takes it in one hour. Stones and logs hold better than sticks. */
export function breaks(d: Dam, now: number, life: Since): number {
  const rain = rainAt(now, life), strong = ['stone', 'flat stone', 'log'].reduce((n, k) => n + (FILLS[k]! * (d.has[k] ?? 0)), 0) / Math.max(1, filledBy(d.has))
  return !d.at || d.broke || rain < 0.6 || rise(d, now) < 0.1 ? 0 : (rain - 0.5) * (0.75 - 0.55 * strong)
}
/** The middle of the stream, so many metres up from the dam. */
const middles = new Map<string, { x: number; z: number; way: Pt }[]>()
export function upstream(d: Pick<Dam, 'x' | 'z' | 'way'>): { x: number; z: number; way: Pt }[] {
  const key = `${terrain().seed},${d.x},${d.z}`, had = middles.get(key)
  if (had) return had
  const out = [{ x: d.x, z: d.z, way: d.way }]
  for (let i = 0, x = d.x, z = d.z, way = d.way; i < POOL * 2; i++) {
    x -= way[0] * 0.5; z -= way[1] * 0.5
    const f = terrain().flow(x, z)
    if (!f) break
    x -= f.way[1] * f.off * 0.6; z += f.way[0] * f.off * 0.6; way = f.way
    out.push({ x, z, way })
  }
  if (middles.size > 30) middles.clear()
  middles.set(key, out)
  return out
}
const SLOT = HOUR / 3
/** Small fish that came into the still water behind it. They stay for some time and go again. */
export function smallFish(d: Dam, now: number): number { return !d.at || d.broke || now - d.at < 6 * HOUR || rise(d, now) < 0.12 || chance(Math.floor(now / (3 * SLOT)), 52 + (d.at % 7)) > 0.55 ? 0 : 2 + Math.floor(3 * chance(Math.floor(now / (3 * SLOT)), 60)) }
export function smallFishAt(d: Dam, i: number, now: number): { x: number; z: number; way: number } {
  const all = upstream(d), t = now / 1000 % 1e6, at = (t: number): Pt => { const k = 2.2 + 1.4 * Math.sin(t * 0.16 + i * 1.9) + 0.4 * Math.sin(t * 0.7 + i), m = all[Math.min(all.length - 1, Math.floor(k * 2))]!, f = k * 2 - Math.floor(k * 2), s = 0.22 * d.wide * Math.sin(t * 0.31 + i * 2.6); return [m.x - m.way[0] * 0.5 * f + m.way[1] * s, m.z - m.way[1] * 0.5 * f - m.way[0] * s] }
  const [x, z] = at(t), [a, b] = at(t + 0.2)
  return { x, z, way: Math.atan2(a - x, b - z) }
}
/** Now and then a bird comes down to drink at the pool. n: which stay of the bird. */
export function atPool(p: Play | undefined, i: number, n: number, now: number): { x: number; z: number } | null {
  if (i > 3) return null
  for (const d of p?.dams ?? []) if (d.at && !d.broke && now - d.at > 3 * HOUR && chance(n * 8 + i, 53) < 0.3) {
    const m = upstream(d)[2 + 2 * i]
    if (m) for (const s of i % 2 ? [1, -1] : [-1, 1]) for (let w = d.wide / 2; w < d.wide / 2 + 1.6; w += 0.15) { const x = m.x + m.way[1] * w * s, z = m.z - m.way[0] * w * s; if (ground(x, z) > WATER + rise(d, now) + 0.02 && !blocked(x, z)) return { x, z } }
  }
  return null
}

// ---- a hole that fills, and the marks of his feet

export const HOLE = 0.27 // metres from its middle to its edge
/** 0 dry, 1 as high as the water in the stream. */
export const holeWater = (h: Hole, now: number) => 1 - Math.exp(-Math.max(0, now - h.at) / 150_000)
export const HOLE_STAYS = 48 * HOUR, TRAIL_STAYS = 7 * HOUR
/** Is the ground here so soft that his feet leave marks? */
export function softGround(x: number, z: number, now: number, life: Since): Trail['in'] | null {
  if (yearAt(now, life).snow > 0.35) return 'snow'
  const h = ground(x, z)
  if (h < WATER + 0.02) return null
  const k = terrain().kinds(x, z)['clay bank'], rain = Math.max(wetness(now, life), wetness(now - HOUR, life), wetness(now - 2 * HOUR, life))
  return h < WATER + 0.5 || k > 0.5 || (k > 0.2 && rain > 0.4) ? 'mud' : null
}
/** 1 when it is new. Rain and time take it away. */
export const trailLeft = (t: Trail, now: number, life: Since) => Math.max(0, 1 - (now - t.at) / TRAIL_STAYS) * (t.in === 'mud' ? 1 - 0.8 * rainAt(now, life) : 1)

// ---- the rock that answers

/** Is there a face of rock near enough, and far enough, that a loud voice comes back from it? */
export function echoes(x: number, z: number): boolean {
  const t = terrain()
  if (t.cavesNear(x, z, 22).some(c => far(c.x - x, c.z - z) > 5)) return true
  for (let i = 0; i < 16; i++) for (const r of [9, 13, 17, 21]) { const a = x + Math.sin(i * 0.3927) * r, b = z + Math.cos(i * 0.3927) * r, l = r - 2; if (ground(a, b) - ground(x + Math.sin(i * 0.3927) * l, z + Math.cos(i * 0.3927) * l) > 1.9 && t.kinds(a, b)['stone hill'] > 0.5) return true }
  return false
}
export { heavy as weighs }
