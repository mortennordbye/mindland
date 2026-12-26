import * as THREE from 'three'
import { stuff, type Have } from '../shared/craft.ts'
import { hash, type Built } from '../shared/made.ts'
import { does, partsIn } from '../shared/own.ts'
import { piece, tieColour } from './goods.ts'
import { turned, type Parts, type V3 } from './parts.ts'

const H = Math.PI / 2, MOST = 9 // of one kind that one can see
const TIES = new Set(['vine', 'rope']), WISPS = new Set(['grass', 'reed'])
const lengthOf = (k: string) => (k === 'pole' ? 1.7 : k === 'log' ? 1.1 : k === 'spear' ? 1.27 : k === 'digging stick' ? 0.9 : k === 'board' ? 0.95 : 0.75)
const isLong = (k: string) => ['stick', 'pole', 'log', 'board', 'spear', 'digging stick', 'stone axe'].includes(k)
/** How high the cover of an own thing with a roof is. */
export const topOf = (b: Built) => { const long = Object.entries(partsIn(b)).flatMap(([k, n]) => (isLong(k) ? Array.from({ length: Math.min(MOST, n) }, () => lengthOf(k)) : [])).sort((a, b) => b - a); return Math.min(1.35, 0.85 * (long[Math.min(Math.max(3, Math.min(4, long.length)), long.length) - 1] ?? lengthOf('stick')) + 0.1) }
const isBroad = (k: string) => !isLong(k) && (!!stuff(k).leafy || k === 'bark') && !stuff(k).food

/**
 * An own thing, put together from the pieces that he used. The act says how they lie: tied across each other, woven round, piled, leaned, on a pole or pressed into clay.
 * Its number chooses the rest, so that each one is different and always looks the same. It stands on y 0.
 */
export function ownThing(o: Parts, b: Built) {
  const h = partsIn(b), d = does(b), kind = hash(`${b.id} form`) % 3, tie = tieColour(['vine', 'rope', 'resin'].find(k => h[k]) ?? ''), all: string[] = Object.entries(h).flatMap(([k, n]) => (TIES.has(k) ? [] : Array.from({ length: Math.min(MOST, n) }, () => k)))
  const long = all.filter(isLong).sort((a, b) => lengthOf(b) - lengthOf(a)), broad = all.filter(isBroad), rest = all.filter(k => !isLong(k) && !isBroad(k)), bends = Object.entries(h).reduce((n, [k, m]) => n + (TIES.has(k) ? m : 0), 0)
  let count = 0
  const put = (k: string, p: V3, r: V3 = [0, 0, 0], size = 1) => { const m = turned(p, r); if (size !== 1) m.multiply(new THREE.Matrix4().makeScale(size, size, size)); o.at(m, () => piece(o, k, count++)) }
  /** What goes round and holds: some turns side by side. at: the middle, r: how wide, turn: which way it goes round. */
  const band = (p: V3, r: number, turn: V3 = [H, 0, 0], n = 3) => { const way = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...turn)); o.lash(p, way.toArray() as V3, null, r, r, tie, n) }
  /** A thin line that something hangs on. */
  const line = (a: V3, l: number) => o.plain(new THREE.CylinderGeometry(0.0045, 0.0045, l, 5), tie, [a[0], a[1] - l / 2, a[2]])
  const hung = (what: string[], y: number, r: number) => what.forEach((k, i) => { const a = i * 2.4 + kind, l = 0.12 + 0.07 * (i % 3), at: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]; line(at, l); put(k, [at[0], y - l - 0.05, at[2]], [0, a, 0], 0.8) })

  if (d.over) { // legs, two bars, and what is broad lies over them
    const legs = Math.max(3, Math.min(4, long.length)), top = topOf(b), wide = 0.42
    const foot = (i: number): V3 => { const a = (i / legs) * 6.283 + 0.785; return [Math.cos(a) * wide, 0, Math.sin(a) * wide] }
    for (let i = 0; i < legs; i++) { const [x, , z] = foot(i), k = long[i] ?? 'stick'; o.pole([x * 1.25, -0.2, z * 1.25], [x * 0.95, top, z * 0.95], k === 'log' ? 0.06 : k === 'pole' ? 0.036 : 0.022); band([x * 0.97, top - 0.04, z * 0.97], 0.045) }
    for (let i = 0; i < legs; i++) { const p = foot(i), q = foot((i + 1) % legs); o.pole([p[0], top, p[2]], [q[0], top, q[2]], 0.018) }
    long.slice(legs, legs + 4).forEach((_, i) => o.pole([-0.5, top + 0.02, (i - 1) * 0.26], [0.5, top + 0.02, (i - 1) * 0.26], 0.016))
    const n = Math.max(12, broad.length * 2)
    for (let i = 0; i < n; i++) { const a = i * 2.4, q = 0.56 * Math.sqrt((i + 0.4) / n); put(broad[i % broad.length]!, [Math.cos(a) * q, top + 0.03 + 0.1 * (1 - q) + 0.004 * i, Math.sin(a) * q], [0.1 * Math.sin(a), -a, -0.32 * q], 1.1) }
    hung(rest.slice(0, 5), top, 0.22)
    return
  }
  switch (b.how) {
    case 'plant': case 'dig': { // a mast in the earth, with the rest round its upper end
      const mast = long.shift() ?? 'stick', l = lengthOf(mast) * 0.92, r = mast === 'log' ? 0.085 : mast === 'pole' ? 0.04 : 0.02
      o.pole([0, -0.25, 0], [o.rr(-0.04, 0.04), l, o.rr(-0.04, 0.04)], r)
      for (const [i, a] of [0, 2.1, 4.2, 5.4].entries()) put('stone', [Math.cos(a) * (r + 0.07), -0.035, Math.sin(a) * (r + 0.07)], [0, a, 0], 0.5 + 0.1 * (i % 2)) // the earth is pressed round it with small stones
      long.forEach((k, i) => { const y = l * (0.86 - 0.16 * i), a = kind * 0.6 + i * (kind === 1 ? 1.05 : 0.5); put(k, [0, y, 0], [0, a, kind === 2 ? 0.5 * (i % 2 ? -1 : 1) : o.rr(-0.1, 0.1)], Math.min(1, 1 / lengthOf(k))); band([0, y, 0], r + 0.024, [H + 0.5, a, 0], 2) })
      broad.forEach((k, i) => { const a = (i / broad.length) * 6.283 + kind; put(k, [Math.cos(a) * 0.17, l * 0.93 - 0.05 * (i % 3), Math.sin(a) * 0.17], [0, -a, kind === 0 ? 0.55 : -0.5]) })
      if (broad.length || bends) band([0, l * 0.9, 0], r + 0.02, [H, 0, 0], 4)
      hung(rest, long.length ? l * 0.84 : l * 0.72, long.length ? 0.24 : r + 0.045)
      return
    }
    case 'lean': { // round a middle, and their ends meet
      const l = lengthOf(long[0] ?? 'stick'), up = l * 0.86
      long.forEach((k, i) => { const a = (i / long.length) * 6.283 + kind, q = Math.sqrt(Math.max(0.04, 1 - 0.74)) * lengthOf(k) * 0.72; o.pole([Math.cos(a) * q, -0.05, Math.sin(a) * q], [-Math.cos(a) * 0.05, up * (0.92 + 0.08 * Math.sin(i * 2.7)) * (lengthOf(k) / l) + 0.02, -Math.sin(a) * 0.05], k === 'log' ? 0.075 : k === 'pole' ? 0.036 : 0.019) })
      if (bends || WISPS.has(broad[0] ?? '')) band([0, up * 0.87, 0], 0.07, [H, 0, 0], 4)
      broad.forEach((k, i) => { const a = (i / broad.length) * 6.283 + 0.4, y = up * (0.22 + 0.2 * (i % 3)), q = 0.33 * l * (1 - y / up); put(k, [Math.cos(a) * q, y, Math.sin(a) * q], [0, -a, -1.05]) })
      rest.forEach((k, i) => { const a = i * 2.4, q = 0.07 * Math.sqrt(i); put(k, [Math.cos(a) * q, 0.05 * Math.floor(i / 4), Math.sin(a) * q], [0, a, 0]) })
      return
    }
    case 'hang': if (long.length) { // two or three legs meet above, and all else hangs down from there
      const l = Math.min(1.35, lengthOf(long[0]!)), n = Math.max(2, Math.min(3, long.length)), thick = (k?: string) => (k === 'log' ? 0.07 : k === 'pole' ? 0.036 : 0.019), up = l * 0.9
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.5 * kind; o.pole([Math.cos(a) * l * 0.36, -0.12, Math.sin(a) * l * 0.36], [-Math.cos(a) * 0.05, up + 0.05, -Math.sin(a) * 0.05], thick(long[i] ?? long[0])) }
      band([0, up - 0.02, 0], 0.06, [H, 0, 0], 4)
      const low = [...rest, ...broad, ...long.slice(3)]
      low.forEach((k, i) => { const a = i * 2.4 + kind, r = low.length > 1 ? 0.13 : 0, l = up * (0.28 + 0.13 * (i % 3)), at: V3 = [Math.cos(a) * r, up - 0.02, Math.sin(a) * r]; o.pole([0, up, 0], [at[0], up - l, at[2]], 0.0045); put(k, [at[0], up - l - 0.07, at[2]], [0, a, 0], isLong(k) ? 0.3 / lengthOf(k) : 0.7) })
      return
    }
    // falls through: without a stick it is one knot with all in it
    default: { // tied: arms across a middle one, a fan, or one thick bundle. What is broad goes over the arms like wings
      const high = d.small ? 0.05 : 0.09
      if (!long.length) { // only soft and small things round one knot
        const n = broad.length
        broad.forEach((k, i) => { const a = kind === 2 ? (i / n) * 6.283 : (i / Math.max(1, n - 1) - 0.5) * (kind ? 1.4 : 2.6); put(k, [Math.sin(a) * 0.17, high + 0.01 * (i % 3), Math.cos(a) * 0.17], [0, a - H, 0.1]) })
        rest.forEach((k, i) => { const a = i * 2.4 + 0.5, q = 0.06 * Math.sqrt(i); put(k, [Math.cos(a) * q, high * 0.4, -0.02 + Math.sin(a) * q], [0, a, 0]) })
        band([0, high, 0], 0.055, [0.3, 0, 0], Math.min(6, 2 + bends)); band([0, high, 0], 0.06, [H, 0.2, 0], 2)
        return
      }
      if (long.length > 2 && !broad.length && ['log', 'board'].includes(long[0]!)) { // side by side, with two lines round them
        const w = long[0] === 'log' ? 0.185 : 0.16, y = long[0] === 'log' ? 0 : 0.03, wide = (long.length * w) / 2
        long.forEach((k, i) => put(k, [o.rr(-0.05, 0.05), y, (i + 0.5) * w - wide], [0, o.rr(-0.03, 0.03), 0]))
        const r = long[0] === 'log' ? 0.1 : 0.022, thick = o.fine === 2 ? 0.016 : 0.008
        for (const x of [-0.32, 0.32]) for (let j = 0; j < (o.fine === 2 ? 1 : 3); j++) { // over each one and down into the gaps, and under them on the way back
          const pts: THREE.Vector3[] = []; for (const way of [1, -1]) for (let i = 0; i <= long.length * 4; i++) { const z = way * ((i / 4) * w - wide), t = Math.abs(((i / 4) % 1) - 0.5) * 2; pts.push(new THREE.Vector3(x + j * 0.02 + 0.004 * Math.sin(i + j), y + (long[0] === 'log' ? 0.095 : 0.015) + way * (r + 0.006 - (long[0] === 'log' ? 0.045 : 0) * t ** 3), z)) }
          o.plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), o.fine ? pts.length : pts.length * 2, thick, o.fine ? 3 : 4, true), tie)
        }
      } else if (kind === 1 && long.length > 2 && !broad.length) { // a thick bundle
        long.forEach((k, i) => { const a = i * 2.4, q = (k === 'log' ? 0.1 : k === 'pole' ? 0.05 : 0.026) * Math.sqrt(i); put(k, [o.rr(-0.04, 0.04), 0.11 + Math.sin(a) * q, Math.cos(a) * q], [o.rr(0, 3), 0, 0]) })
        for (const x of [-0.2, 0.2]) band([x, 0.12, 0], 0.035 + 0.026 * Math.sqrt(long.length), [0, H, 0], 3)
      } else { // a body, and arms across it
        const body = long.shift()!, l = lengthOf(body), arms = long.length; put(body, [0, high, 0], [0, H, 0])
        long.forEach((k, i) => { const t = arms > 1 ? i / (arms - 1) - 0.5 : 0.14; put(k, [0, high + 0.045, -t * l * 0.72], [0, kind === 2 ? 0.5 * (i % 2 ? 1 : -1) : o.rr(-0.07, 0.07), 0.04]); band([0, high + 0.03, -t * l * 0.72], 0.052, [0.2, H * 0.5, 0], 2) })
        broad.forEach((k, i) => { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), rows = Math.ceil(broad.length / 2); put(k, [side * (0.2 + 0.02 * (row % 2)), high + 0.09, ((row + 0.5) / rows - 0.5) * Math.min(1.2, l * 0.8)], [0, side > 0 ? 0.25 : Math.PI - 0.25, 0.1], 1.12) })
      }
      rest.forEach((k, i) => { const t = (i + 0.5) / rest.length - 0.5; put(k, [o.rr(-0.02, 0.02), high + 0.05, t * 0.6], [0, i * 1.3, 0], 0.85); if (!stuff(k).sticky) band([0, high + 0.07, t * 0.6], 0.075, [0, i, 0], 1) })
      return
    }
    case 'stack': case 'spread': { // crossed layers of the long ones, then the rest, always a little smaller
      let y = 0
      for (let i = 0, layer = 0; i < long.length; layer++) { const k = long[i]!, here = long.slice(i, i + (layer % 2 && kind === 2 ? 3 : 2)), high = k === 'log' ? 0.17 : k === 'pole' ? 0.08 : k === 'board' ? 0.032 : 0.036; here.forEach((k, j) => { const off = (j - (here.length - 1) / 2) * Math.min(0.4, lengthOf(k) * 0.45); put(k, layer % 2 ? [off, y, 0] : [0, y, off], [0, layer % 2 ? H : o.rr(-0.05, 0.05), 0]) }); i += here.length; y += high }
      const solid = rest.sort((a, b) => stuff(b).kg - stuff(a).kg), one = solid.length < 6 && kind !== 1
      solid.forEach((k, i) => { const flat = k === 'flat stone', high = flat ? 0.065 : k === 'stone' ? 0.125 : 0.07; if (one) { put(k, [o.rr(-0.02, 0.02), y, o.rr(-0.02, 0.02)], [0, i * 1.9, 0], 1.15 - 0.07 * i); y += high * (1.15 - 0.07 * i) } else { const ring = i < 5 ? 0 : i < 9 ? 1 : 2, a = i * (ring ? 1.57 : 1.257) + ring, q = [0.17, 0.095, 0][ring]!; put(k, [Math.cos(a) * q, y + ring * 0.1, Math.sin(a) * q], [0, a, 0]) } })
      if (!one) y += solid.length > 9 ? 0.28 : solid.length > 5 ? 0.18 : 0.09
      broad.forEach((k, i) => { const a = i * 2.4, q = 0.05 * Math.sqrt(i) * (d.soft ? 1.9 : 1); put(k, [Math.cos(a) * q, Math.max(0, y - 0.07) + 0.012 * i, Math.sin(a) * q], [0, a * 1.3, 0]) })
      return
    }
    case 'weave': { // rings on ribs: a bowl, a round flat piece or a high narrow one
      const n = Math.max(5, Math.min(11, bends + broad.length + 2)), ribs = Math.max(6, Math.min(10, long.length * 2 || 7)), colours = [tie, broad.includes('reed') ? 0xa9985a : broad.includes('grass') ? 0xa3a04e : tie, broad.includes('bark') ? 0x6e5136 : tie], big = d.small ? 1 : 1.5
      const at = (t: number): [r: number, y: number] => (kind === 0 ? [big * (0.07 + 0.13 * Math.sqrt(t)), big * (0.02 + 0.15 * t * t)] : kind === 1 ? [big * (0.03 + 0.2 * t), big * 0.035] : [big * (0.09 + 0.05 * Math.sin(t * 3)), big * (0.02 + 0.27 * t)])
      for (let i = 0; i < n; i++) { const [r, y] = at(i / (n - 1)), g = new THREE.TorusGeometry(r, 0.0105 * big, o.fine ? 3 : 5, o.fine ? 12 : 26), p = g.attributes.position!; for (let j = 0; j < p.count; j++) p.setZ(j, p.getZ(j) + 0.007 * big * Math.sin(Math.atan2(p.getY(j), p.getX(j)) * ribs + i * Math.PI)); g.computeVertexNormals(); o.plain(g, colours[i % 3]!, [0, y, 0], [H, 0, 0]) }
      for (let i = 0; i < ribs; i++) { const a = (i / ribs) * 6.283; for (let j = 0; j < 4; j++) { const p = at(j / 4), q = at((j + 1) / 4); o.pole([Math.cos(a) * p[0], p[1], Math.sin(a) * p[0]], [Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]], (long.length ? 0.011 : 0.007) * big) } }
      const [, y] = at(kind === 1 ? 1 : 0)
      rest.slice(0, 7).forEach((k, i) => put(k, [Math.cos(i * 2.4) * 0.05 * Math.sqrt(i), y + 0.012, Math.sin(i * 2.4) * 0.05 * Math.sqrt(i)], [0, i, 0], 0.8))
      broad.filter(k => k === 'fern' || k === 'leaves').forEach((k, i, l) => { const a = (i / l.length) * 6.283, [r, h] = at(1); put(k, [Math.cos(a) * r, h, Math.sin(a) * r], [0, -a + H, 0.15], 0.75) })
      return
    }
    case 'press': { // a body of clay or resin, with the rest in it
      const clay = rest.filter(k => stuff(k).sticky), r = 0.075 + 0.012 * Math.min(8, clay.length), brown: V3 = clay[0] === 'resin' ? [1.3, 0.72, 0.25] : [1.15, 0.78, 0.52]
      o.stone(r, [0, r * 0.8, 0], 0.85, brown)
      if (kind) o.stone(r * 0.68, [0, r * 1.95, 0], 0.9, brown)
      if (kind === 2) for (const s of [-1, 1]) o.stone(r * 0.4, [s * r * 0.85, r * 0.45, r * 0.4], 0.8, brown)
      const others = [...long, ...broad, ...rest.filter(k => !stuff(k).sticky)], y = kind ? r * 2.2 : r * 1.2
      others.forEach((k, i) => { const a = (i / others.length) * 6.283 + 0.6, up = isLong(k) || isBroad(k); put(k, up ? [Math.cos(a) * r * 1.3, y + 0.06, Math.sin(a) * r * 1.3] : [Math.cos(a) * r * 0.75, y * 0.72, Math.sin(a) * r * 0.75], [0, -a, up ? 0.7 : -0.6], isLong(k) ? Math.min(0.55, 0.4 / lengthOf(k)) : 0.65) })
      return
    }
  }
}
