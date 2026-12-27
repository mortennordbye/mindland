/** What the field gives, as it lies in a heap or a bowl or hangs to dry: heads of cabbage, onions, potatoes, bunches of grain, dough and bread. They have the leaves of crops.ts. Which kind it is comes from its name, and all else of a new kind is drawn by newkind.ts. */
import * as THREE from 'three'
import { stuff } from '../shared/craft.ts'
import { blend, mix, noise, smooth, TAU, tint, V, type P3 } from './timber.ts'
import { Plant, plant, rgb } from './crops.ts'
import type { Parts } from './parts.ts'

type Level = 0 | 1 | 2
const potato = (o: Plant, l: Level, s: number) => { const { rr } = o.r, q: P3 = [rr(0.036, 0.046), 0.029, rr(0.027, 0.032)]; o.ball(q, V(0, 0.027, 0), (y, a) => tint(blend(rgb(0xb98f58), rgb(0x96703f), noise(a * 9 + s, y * 4)), 0.72 + 0.28 * smooth(y, -0.8, 0.2) - (noise(a * 13 + s, y * 7 + s) > 0.86 ? 0.25 : 0)), [12, 8, 5][l]!, [8, 5, 3][l]!, y => 1 + 0.12 * Math.sin(y * 3 + s)) }
const onion = (o: Plant, l: Level, s: number) => { const { rr } = o.r, R = rr(0.032, 0.039); o.ball([R, R * 0.92, R], V(0, R * 0.9, 0), (y, a) => tint(blend(rgb(0xa9642a), rgb(0xd49a4c), noise(a * 16 + s, y * 1.3)), 0.7 + 0.3 * smooth(y, -0.8, 0.2)), [14, 8, 5][l]!, [8, 5, 3][l]!, y => 1 + 0.24 * smooth(y, 0.75, 1)); if (l < 2) for (let i = 0; i < 3; i++) o.stem([V(0, R * 1.75, 0), V(rr(-0.012, 0.012), R * 2.3, rr(-0.012, 0.012)), V(rr(-0.035, 0.035), R * 2.6, rr(-0.035, 0.035))], t => 0.0055 * (1 - 0.6 * t), 4 - l, rgb(0xc09a5c), 2) }
/** Stalks that go through one tie and lie along x, with the ears to +x. */
const ears = (dry: boolean) => (o: Plant, l: Level) => {
  const { rr } = o.r, n = [18, 11, 5][l]!, gold = rgb(dry ? 0xd6b872 : 0xcfa64e), straw = rgb(dry ? 0xc9ac68 : 0xa9a050)
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = Math.sqrt((i + 0.5) / n), c = tint(gold, rr(0.8, 1.12)), at = (t: number) => { const w = 0.014 + 0.085 * Math.max(0, t - 0.4) ** 1.2 + 0.03 * Math.max(0, 0.4 - t); return V((t - 0.42) * 0.5, 0.045 + Math.sin(a) * q * w * 0.75 - 0.03 * Math.max(0, t - 0.7), Math.cos(a) * q * w) }, end = rr(0.72, 0.86)
    o.stem([at(0), at(0.4), at(end)], 0.0024 * [1, 1.5, 3][l]!, l ? 2 : 3, t => tint(blend(straw, gold, t), 0.8 + 0.2 * t), 3)
    const from = o.p.length, top = at(end); o.leaf('ear', rr(0.14, 0.17), Math.PI / 2 - 0.5 * Math.cos(a) * q, V(), { lift: v => 0.35 * Math.sin(a) * q - 0.5 * v, out: () => 0.25, c: v => tint(c, 0.86 + 0.2 * v), nu: 1, nv: [4, 2, 1][l]!, even: true, twist: rr(-0.5, 0.5) }); for (let j = from; j < o.p.length; j += 3) { o.p[j]! += top.x - 0.02; o.p[j + 1]! += top.y; o.p[j + 2]! += top.z }
  }
  if (l < 2) o.stem(Array.from({ length: 13 }, (_, i) => V(-0.01 + 0.006 * Math.sin(i), 0.045 + 0.016 * Math.sin((i / 6) * TAU), 0.0165 * Math.cos((i / 6) * TAU))), 0.0036, 4, rgb(0x9a7a48), 12)
}
const dough = (o: Plant, l: Level, s: number) => o.ball([0.075, 0.042, 0.07], V(0, 0.034, 0), (y, a) => tint(rgb(0xd9c8a4), 0.8 + 0.2 * smooth(y, -0.6, 0.3) - 0.08 * noise(a * 8 + s, y * 5)), [18, 10, 6][l]!, [9, 6, 3][l]!, y => 1 + 0.05 * Math.sin(y * 6 + s))
/** Flat and round, brown where the hot stone was, with blisters. */
const bread = (o: Plant, l: Level, s: number) => { const wave = (x: number, z: number) => 0.009 * noise(x * 26 + s, z * 26 + 9) + 0.004 * Math.sin(x * 30 + s); o.ball([1, 1, 1], V(), () => [1, 1, 1], [28, 16, 8][l]!, [12, 8, 4][l]!)
  for (let i = 0; i < o.p.length; i += 3) { const y = o.p[i + 1]!, a = Math.atan2(o.p[i + 2]!, o.p[i]!), w = Math.sqrt(Math.max(0, 1 - Math.abs(y) ** 1.6)), R = 0.105 * (1 + 0.05 * Math.sin(a * 2 + s) + 0.03 * Math.sin(a * 5 + s * 2)) * w, x = Math.cos(a) * R, z = Math.sin(a) * R, burn = noise(x * 34 + s + 3, z * 34) ; o.p[i] = x; o.p[i + 2] = z; o.p[i + 1] = 0.012 + (y > 0 ? 0.01 + wave(x, z) : -0.01) * Math.min(1, Math.abs(y) * 3); const c = tint(blend(rgb(0xd8ac68), rgb(0x7a4a22), 0.75 * smooth(burn, 0.55, 0.8) + 0.25 * smooth(w, 0.8, 1) * Number(y < 0.2)), 0.92 + 0.14 * noise(x * 90, z * 90)); o.c.splice(i, 3, ...c) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setIndex(o.i); g.computeVertexNormals(); o.n = [...g.attributes.normal!.array] }
const beans = (o: Plant, l: Level) => { const { rr } = o.r; for (let i = 0; i < [26, 14, 5][l]!; i++) { const a = i * 2.4, q = 0.011 * Math.sqrt(i), c = tint(rgb([0x8a3a26, 0xa85a34, 0xc9b48c][i % 3]!), rr(0.8, 1.1)); o.ball([0.0095, 0.0062, 0.0065], V(Math.cos(a) * q, 0.006 + 0.016 * Math.max(0, 1 - i / 14), Math.sin(a) * q), y => tint(c, 0.75 + 0.25 * y), l ? 5 : 7, l ? 3 : 4) } }

type Look = { size: number; high: number; long?: true; make: (o: Plant, l: Level, s: number) => void }
const LOOKS: Record<string, Look> = {
  cabbage: { size: 0.24, high: 0.7, make: (o, l, s) => { const p = plant({ crop: 'cabbage', stage: 4, level: l, seed: s, dry: 0, cut: true }); for (const k of ['p', 'n', 'u', 'c', 't', 'i'] as const) o[k] = [...p[k]] } },
  onion: { size: 0.074, high: 0.75, make: onion }, potato: { size: 0.078, high: 0.62, make: potato },
  'grain ears': { size: 0.13, high: 0.3, long: true, make: ears(false) }, 'dry grain ears': { size: 0.13, high: 0.3, long: true, make: ears(true) },
  dough: { size: 0.15, high: 0.35, make: dough }, 'flat bread': { size: 0.2, high: 0.12, make: bread }, 'dry beans': { size: 0.07, high: 0.12, make: beans },
}
const BROWN: P3 = [0.92, 0.78, 0.5], looks = new Map<string, Plant>()
/** Has the world "farm" now? Without it a kind that has such a name by chance, like a dough that he made himself, keeps the look that it had. Made says it. */
export const farmed = { on: false }
/** What this kind looks like, if it comes from the field. */
export const harvestOf = (id: string): (Look & { name: string; cooked: boolean }) | undefined => { if (!farmed.on) return undefined; const one = stuff(id)?.one ?? '', raw = one.replace('cooked ', ''), name = raw.replace(/^(head|bunch|lump|handful) of /, ''), l = Object.hasOwn(LOOKS, name) ? LOOKS[name] : undefined; return l && { ...l, name, cooked: raw !== one } }
/** One piece of it, at 0 on the ground. */
export function harvest(o: Parts, id: string, i: number): boolean {
  const h = harvestOf(id)
  if (!h) return false
  const level = Math.min(2, o.fine + (i > 3 ? 1 : 0)) as Level, seed = i % 3, key = `${h.name} ${level} ${seed}`, p = looks.get(key) ?? (() => { const p = new Plant(seed * 17 + 5); h.make(p, level, seed * 3.7); p.t.fill(0); looks.set(key, p); return p })(), g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.u, 2)); g.setAttribute('aTile', new THREE.Float32BufferAttribute(p.t, 1)); g.setIndex(p.i)
  o.put('crop', g, h.cooked ? BROWN : [1, 1, 1], [0, 0, 0], [0, mix(-0.4, 0.4, o.rnd()) + (h.name.endsWith('ears') ? 0 : i * 2.1), 0], false, 0.16, j => [p.c[j * 3]!, p.c[j * 3 + 1]!, p.c[j * 3 + 2]!])
  return true
}
