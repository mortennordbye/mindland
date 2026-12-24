import * as THREE from 'three'
import { chance } from '../shared/weather.ts'
import { ground, height, water, WATER, type Pt } from '../shared/land.ts'
import { hash } from '../shared/made.ts'
import { endOf, FILLS, filledBy, HOLDS, HOLE, holeWater, POOL, RADIUS, rise, runsOver, smallFish, smallFishAt, softGround, TALL, trailLeft, upstream, whereIs, type Dam, type Going, type Hole, type Tower } from '../shared/play.ts'
import { poseAt, type State } from '../shared/state.ts'
import { material, NO_MIRROR } from './garden.ts'
import { piece } from './goods.ts'
import { lying, Parts, turned, UP, type Kind, type V3 } from './parts.ts'

const SEEN = 60 // metres from the camera: farther away such small things are not drawn
const STONES = 110, RINGS = 14, DROPS = 7, PRINTS = 260, FISH = 12, FALLS = 1100 // ms until all stones of a tower lie
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Vector3(), C = new THREE.Color()
const KIND = ['stone', 'flat stone', 'flint'] as const
const soft = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b)
type Materials = Record<Kind, THREE.Material>
type Moving = { group: THREE.Group; inside: THREE.Group }
type Pool = { key: string; level: number; over: boolean; group: THREE.Group; water: THREE.Mesh<THREE.BufferGeometry> }

/** What answers him, to see: things on the water, in the air and on a slope, towers, dams with their pools, holes, and the marks of his feet. Where all of it is comes from src/shared/play.ts. */
export class Playthings {
  #scene: THREE.Scene
  #materials: () => Materials
  #surface: () => THREE.Material
  #moving = new Map<string, Moving>()
  #pools = new Map<string, Pool>()
  #holes = new Map<string, { group: THREE.Group; water: THREE.Mesh }>()
  #stones: THREE.InstancedMesh[] = []
  #rings: THREE.InstancedMesh
  #drops: THREE.InstancedMesh
  #prints: THREE.InstancedMesh
  #fish: THREE.InstancedMesh
  #long = new Map<string, number[]>()
  #walk: { start: number; prints: Print[] } | null = null
  #key = ''
  /** Goes up when something that throws a shadow changed. */
  changed = 0

  constructor(scene: THREE.Scene, materials: () => Materials, surface: () => THREE.Material) {
    this.#scene = scene; this.#materials = materials; this.#surface = surface
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const a = new THREE.InstancedMesh(g, m, n); a.count = 0; a.visible = false; a.frustumCulled = false; a.layers.set(NO_MIRROR); scene.add(a); return a }
    this.#rings = many(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }), RINGS * 2)
    this.#drops = many(new THREE.SphereGeometry(0.014, 6, 5), material({ color: 0xcfe0e4, roughness: 0.15 }), RINGS * DROPS)
    this.#prints = many(foot(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), PRINTS)
    this.#fish = many(new THREE.SphereGeometry(1, 9, 6).scale(0.012, 0.012, 0.05), material({ color: 0x39453c, roughness: 0.4 }), FISH)
    this.#prints.receiveShadow = true
    this.#rings.renderOrder = 1 // after the water, or it covers them
  }

  update(s: State, now: number, camera: THREE.Vector3, paw: THREE.Object3D) {
    const p = s.play, near = (x: number, z: number) => Math.hypot(x - camera.x, z - camera.z) < SEEN
    this.#walked(s, now, near)
    if (!p && !this.#key) return
    const going = (p?.going ?? []).filter(g => near(g.path[0]![0], g.path[0]![1]) || near(g.path.at(-1)![0], g.path.at(-1)![1]) || near(...middle(g))), towers = (p?.towers ?? []).filter(t => t.of.length && near(t.x, t.z)), dams = (p?.dams ?? []).filter(d => near(d.x, d.z)), holes = (p?.holes ?? []).filter(h => near(h.x, h.z))
    // ---- what moves
    for (const g of going) if (!g.item) {
      let o = this.#moving.get(g.id)
      if (!o) this.#moving.set(g.id, o = this.#thing(g))
      this.#place(o.group, g, now, paw, o.inside)
    }
    for (const [id, o] of this.#moving) if (!going.some(g => g.id === id)) { o.group.removeFromParent(); gone(o.group); this.#moving.delete(id); this.#long.delete(id) }
    this.#splash(going, now)
    // ---- what stands
    this.#towers(towers, now)
    this.#fishes(dams, now)
    for (const d of dams) this.#dam(d, now, s)
    for (const [id, o] of this.#pools) if (!dams.some(d => d.id === id)) { this.#scene.remove(o.group); gone(o.group); this.#pools.delete(id) }
    for (const h of holes) this.#hole(h, now, s)
    for (const [id, o] of this.#holes) if (!holes.some(h => h.id === id)) { this.#scene.remove(o.group); gone(o.group); this.#holes.delete(id) }
    const swift = going.some(g => (g.how === 'flies' || g.how === 'rolls') && now >= g.at && now < endOf(g)), key = `${towers.map(t => `${t.id}${shown(t, now)}${t.fell ? Math.min(12, Math.floor((now - t.fell) / 100)) : ''}`)}|${dams.map(d => this.#pools.get(d.id)?.key)}|${holes.map(h => h.id)}|${this.#moving.size}|${swift ? Math.floor(now / 100) : ''}`
    if (key !== this.#key) { this.#key = p ? key : ''; this.changed++ }
  }

  /** An item that he found and that is on its way now. false: it lies where the state has it. */
  carries(s: State, id: string, o: THREE.Object3D, now: number, paw: THREE.Object3D): boolean {
    const all = s.play?.going.filter(g => g.item === id)
    if (!all?.length || now >= endOf(all.at(-1)!)) return false
    const g = all.find(g => now < endOf(g)) ?? all[0]!
    if (o.userData.half === undefined) { const box = new THREE.Box3().setFromObject(o); o.userData.half = Math.max(0.015, (box.max.y - box.min.y) / 2 || 0.03) }
    this.#place(o, g, now, paw)
    return true
  }

  #thing(g: Going): Moving {
    const o = new Parts(hash(g.id)), group = new THREE.Group(), inside = new THREE.Group()
    if (g.has) boat(o, g.has)
    else for (let i = 0, n = Math.min(4, g.n); i < n; i++) o.at(turned([Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), 0, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i)], [0, i * 0.7, 0]), () => piece(o, g.what, i))
    o.into(inside, this.#materials()); group.add(inside)
    group.traverse(a => a.layers.set(NO_MIRROR))
    return { group, inside }
  }
  /** Metres that it rolled until each point of its way. */
  #rolled(g: Going) { let l = this.#long.get(g.id); if (!l) { let n = 0; l = g.path.map((p, i) => (n += i ? Math.hypot(p[0] - g.path[i - 1]![0], p[1] - g.path[i - 1]![1]) : 0)); if (this.#long.size > 60) this.#long.clear(); this.#long.set(g.id, l) } return l }
  #place(o: THREE.Object3D, g: Going, now: number, paw: THREE.Object3D, inside?: THREE.Group) {
    const first = !g.id.includes('.') ? false : g.id.endsWith('.0'), q = whereIs(g, now), r = inside ? RADIUS[g.what] ?? 0.03 : (o.userData.half as number), seed = hash(g.id) % 628 / 100
    o.visible = !!q || (first && now < g.at)
    if (!q) { // it is still in his paw
      if (!o.visible) return
      if (o.parent !== paw) paw.add(o)
      paw.getWorldScale(S); o.scale.setScalar(1 / S.x); o.position.set(0, 0, 0); inside?.position.set(0, -r, 0)
      paw.getWorldQuaternion(o.quaternion).invert()
      return
    }
    if (o.parent !== this.#scene) this.#scene.add(o)
    o.scale.setScalar(/^fruit/.test(g.item ?? '') ? 1.7 : 1)
    const t = q.gone, turns = g.how === 'rolls' || g.how === 'flies' || g.how === 'drifts'
    inside?.position.set(0, turns ? -r : 0, 0)
    if (g.how === 'rolls') {
      const l = this.#rolled(g), i = Math.min(l.length - 1, Math.floor((t * 1000) / g.step)), k = (t * 1000) / g.step - i, d = l[i]! + ((l[i + 1] ?? l[i]!) - l[i]!) * k, way = q.way
      o.position.set(q.x, q.y, q.z)
      o.quaternion.setFromAxisAngle(A.set(Math.cos(way), 0, -Math.sin(way)), d / r).multiply(Q.setFromAxisAngle(UP, way)) // a log lies across its way
      return
    }
    if (g.how === 'flies') { const flat = g.what === 'flat stone' || g.item === 'stone'; o.position.set(q.x, q.y + r, q.z); o.quaternion.setFromEuler(flat ? E.set(0.16, t * 19, 0.08, 'YXZ') : E.set(t * 7, seed, t * 2.5)); return }
    if (g.how === 'drifts') { o.position.set(q.x, q.y + r, q.z); const k = q.moves ? 1 : 0; o.quaternion.setFromEuler(E.set(k * 0.7 * Math.sin(t * 2.3 + seed), seed + t * 1.6 * k, k * 0.6 * Math.sin(t * 3.1 + seed))); return }
    if (g.how === 'sinks') { o.position.set(q.x + 0.05 * Math.sin(t * 9), q.y, q.z); o.quaternion.setFromEuler(E.set(0.3 * Math.sin(t * 6), seed, 0.2)); return }
    // On the water: half of it is under, it rises and falls a little, and it turns slowly.
    const live = q.moves ? 1 : 0.35, ashore = Math.max(0, ground(q.x, q.z) - water(q.x, q.z))
    o.position.set(q.x, water(q.x, q.z) + ashore - (g.has ? 0.005 : Math.min(0.045, r * 0.7)) * (ashore ? 0 : 1) + 0.008 * live * Math.sin(now / 520 + seed), q.z)
    o.quaternion.setFromEuler(E.set(0.05 * live * Math.sin(now / 610 + seed), g.has ? q.way + 0.35 * Math.sin(t * 0.21 + seed) : seed + t * 0.16 + 0.7 * Math.sin(t * 0.11 + seed), 0.06 * live * Math.sin(now / 470 + seed), 'YXZ'))
  }

  /** Rings go out where something touched the water, and some drops jump up. */
  #splash(going: Going[], now: number) {
    let n = 0, d = 0
    for (const g of going) for (const [i, at] of [...(g.rings ?? []).map(i => [i, g.at + i * g.step] as const), ...(g.how === 'floats' || g.how === 'sinks' ? [[0, g.at] as const] : [])]) {
      const age = (now - at) / 1000, [x, z] = g.path[i]!
      if (age < 0 || age > 2.4 || n >= RINGS * 2 - 1) continue
      const hard = g.how === 'floats' ? 0.55 : 1
      for (const late of [0, 0.35]) { const a = age - late; if (a <= 0 || a > 2) continue; const r = hard * (0.08 + 0.55 * a); this.#rings.setMatrixAt(n, M.makeScale(r, 1, r).setPosition(x, water(x, z) + 0.012, z)); this.#rings.setColorAt(n++, C.setScalar(1 - a / 2)) }
      if (age < 0.6 && hard === 1 && d + DROPS <= RINGS * DROPS) for (let j = 0; j < DROPS; j++) { const a = j * 0.9 + x * 7, v = 1.4 + 1.1 * chance(j, 71); this.#drops.setMatrixAt(d++, M.makeScale(1, 1, 1).setPosition(x + Math.cos(a) * age * 0.55, water(x, z) + v * age - 4.9 * age * age, z + Math.sin(a) * age * 0.55)) }
    }
    show(this.#rings, n); show(this.#drops, d)
  }

  #towers(towers: Tower[], now: number) {
    if (!towers.length) { for (const m of this.#stones) show(m, 0); return }
    if (!this.#stones.length) this.#stones = KIND.map((what, i) => { const o = new Parts(31 + i); piece(o, what, 0); const g = o.merged('stone')!; g.computeBoundingBox(); g.translate(0, -g.boundingBox!.min.y, 0); const m = new THREE.InstancedMesh(g, this.#materials().stone, STONES); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.layers.set(NO_MIRROR); this.#scene.add(m); return m })
    const n = [0, 0, 0]
    for (const t of towers) {
      let y = height(t.x, t.z); const low = y, seed = hash(t.id), some = shown(t, now)
      t.of.forEach((what, i) => {
        const k = Math.max(0, KIND.indexOf(what as (typeof KIND)[number])), r = (j: number) => chance(seed % 9973 + i * 7 + j, 72) - 0.5, tall = TALL[what] ?? 0.1
        if (i >= some || n[k]! >= STONES) return
        const lean = 0.05 * Math.min(1, i / 3)
        P.set(t.x + r(1) * lean, y, t.z + r(2) * lean); Q.setFromEuler(E.set(r(3) * 0.12, r(4) * 6, r(5) * 0.12))
        if (i === some - 1 && i >= t.from) P.y += 0.05 * (1 - soft(0, 180, now - t.at - (i - t.from) * t.each)) // from his paw
        if (t.fell && now > t.fell) { // from the top down, to one side
          const q = Math.min(1, (now - t.fell) / FALLS), side = (seed % 628) / 100 + r(6) * 1.6, up = y - low, out = Math.min(1, q * 1.15) * (0.08 + up * 0.55 + 0.1 * (r(7) + 0.5)), fall = Math.max(0, up - 4.9 * (q * FALLS / 1000) ** 2 * (0.6 + 0.4 * (i / t.of.length)))
          P.set(t.x + r(1) * lean + Math.sin(side) * out, 0, t.z + r(2) * lean + Math.cos(side) * out); P.y = height(P.x, P.z) + fall
          Q.multiply(T.setFromAxisAngle(A.set(Math.cos(side), 0, -Math.sin(side)), Math.min(1, q * 1.3) * (i ? 2 + up * 3 : 0)))
        }
        this.#stones[k]!.setMatrixAt(n[k]!++, M.compose(P, Q, S.setScalar(1)))
        y += tall
      })
    }
    this.#stones.forEach((m, i) => show(m, n[i]!))
  }

  #dam(d: Dam, now: number, s: State) {
    const key = `${d.id}${Math.round(20 * filledBy(d.has))}${d.broke && now > d.broke ? 'b' : ''}`, level = rise(d, now), over = runsOver(d, now, s)
    let o = this.#pools.get(d.id)
    if (!o || o.key !== key) {
      if (o) { this.#scene.remove(o.group); gone(o.group) }
      const p = new Parts(hash(d.id)), group = new THREE.Group(), water = new THREE.Mesh(new THREE.BufferGeometry(), this.#surface())
      wall(p, d, !!d.broke && now > d.broke); p.into(group, this.#materials())
      group.add(water); group.traverse(a => a.layers.set(NO_MIRROR)); this.#scene.add(group)
      this.#pools.set(d.id, o = { key, level: -1, over: false, group, water })
    }
    o.water.visible = level > 0.015
    if (Math.abs(o.level - level) > 0.002 || o.over !== over) { o.level = level; o.over = over; surface(o.water.geometry, d, level) }
  }
  #fishes(dams: Dam[], now: number) {
    let n = 0
    for (const d of dams) for (let i = 0, k = smallFish(d, now); i < k && n < FISH; i++) { const f = smallFishAt(d, i, now); this.#fish.setMatrixAt(n++, M.compose(P.set(f.x, WATER + rise(d, now) + 0.004, f.z), Q.setFromAxisAngle(UP, f.way + 0.25 * Math.sin(now / 90 + i)), S.setScalar(1))) }
    show(this.#fish, n)
  }

  #hole(h: Hole, now: number, s: State) {
    let o = this.#holes.get(h.id)
    if (!o) {
      const p = new Parts(hash(h.id)), group = new THREE.Group(), y = height(h.x, h.z), lie = lying(s.built, h.x, h.z, 0, HOLE)
      for (let i = 0; i < 46; i++) { const a = i * 2.4, far = p.rnd() ** 1.6, r = HOLE + 0.01 + 0.2 * far; p.stone(p.rr(0.018, 0.058) * (1.1 - 0.5 * far), [Math.cos(a) * r, 0.006, Math.sin(a) * r], p.rr(0.4, 0.75), [p.rr(0.36, 0.5), p.rr(0.27, 0.34), 0.21], false) } // the wet earth that he threw out
      p.plain(new THREE.CircleGeometry(HOLE + 0.02, 22).rotateX(-Math.PI / 2), 0x1d140d, [0, 0.014, 0])
      p.into(group, this.#materials())
      const water = new THREE.Mesh(new THREE.CircleGeometry(HOLE, 22).rotateX(-Math.PI / 2), material({ color: 0x2c2114, roughness: 0.22 }))
      group.add(water); group.position.set(h.x, y, h.z); group.quaternion.copy(lie)
      group.traverse(a => a.layers.set(NO_MIRROR)); this.#scene.add(group)
      this.#holes.set(h.id, o = { group, water })
    }
    const k = holeWater(h, now)
    o.water.visible = k > 0.02; o.water.position.y = 0.018 + 0.014 * k; o.water.scale.setScalar(0.35 + 0.65 * Math.sqrt(k))
  }

  /** The marks of his feet: of the last ways on soft ground, and of the way that he goes now. */
  #walked(s: State, now: number, near: (x: number, z: number) => boolean) {
    const a = s.activity, trails = s.play?.trails ?? []
    let n = 0
    const put = (list: Print[], left: number) => { for (const p of list) { if (n >= PRINTS || !near(p.x, p.z)) continue; this.#prints.setMatrixAt(n, M.compose(P.set(p.x, p.y + 0.014, p.z), p.q, S.setScalar(0.55 + 0.45 * Math.min(1, left * 2)))); this.#prints.setColorAt(n++, C.set(p.snow ? 0x8fa0b8 : 0x20160d)) } }
    for (const t of trails) { const left = trailLeft(t, now, s); if (left > 0.05 && now >= t.at && near(...t.path.at(-1)!)) put(prints(t.path, (x, z) => (t.in === 'snow' ? 'snow' : softGround(x, z, t.at, s) && 'mud')), left) }
    if (a.kind === 'walk') {
      if (this.#walk?.start !== a.start) this.#walk = { start: a.start, prints: prints(a.path, (x, z) => softGround(x, z, a.start, s)) }
      if (this.#walk.prints.length) { const me = poseAt(s, now); let at = -1, best = 0.35; this.#walk.prints.forEach((p, i) => { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < best) { best = d; at = i } }); if (at >= 0) this.#behind = [a.start, at]; put(this.#walk.prints.slice(0, this.#behind[0] === a.start ? this.#behind[1] : 0), 1) }
    } else this.#walk = null
    show(this.#prints, n)
  }
  #behind: [number, number] = [0, 0]
}

const middle = (g: Going): Pt => { const [x, z] = g.path[g.path.length >> 1]!; return [x, z] }
const show = (m: THREE.InstancedMesh, n: number) => { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true } }
const gone = (o: THREE.Object3D) => o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose() })
/** So many stones stand there now: he lays one after the other. */
const shown = (t: Tower, now: number) => Math.min(t.of.length, t.from + Math.max(0, Math.floor((now - t.at) / t.each) + 1))

/** Bark for the body, a stick that stands up, and a leaf for the wind. */
function boat(o: Parts, has: Record<string, number>) {
  o.at(turned([0, 0.05, 0], [Math.PI, 0, 0]), () => o.bark(0.2, 0.46, [0, 0.012, 0], [-Math.PI / 2, 0, 0], [0.95, 0.68, 0.5], false))
  o.branch(0.007, 0.3, [0, 0.015, 0.02])
  if (has.leaves || has.fern || has.grass || has.reed) o.leaves(3, i => ({ p: [0.012 * (i - 1), 0.2 + 0.035 * i, 0.035], r: [1.35, 0.25 * (i - 1), 0.2 * (i - 1)] as V3, s: 0.2 }), [0x7c8a34, 0x8f9a3c, 0x6f7a2c], false)
  if (has.clay || has.resin) o.stone(0.03, [0, 0.02, 0.02], 0.6, [1.15, 0.78, 0.52], false)
}
/** Stones from one bank to the other, sticks and logs across them, and clay between. Broken: only its two ends are there. */
function wall(o: Parts, d: Dam, broke: boolean) {
  const across: Pt = [d.way[1], -d.way[0]], part = Math.min(1.25, filledBy(d.has) / d.need), wide = d.wide + 0.5, hard = Object.entries(d.has).filter(([k]) => ['stone', 'flat stone', 'flint', 'log', 'pole', 'board'].includes(k)), wood = (d.has.stick ?? 0) + (d.has.pole ?? 0) * 2 + (d.has.log ?? 0) * 3, soil = Math.min(1, ((d.has.clay ?? 0) + (d.has.grass ?? 0) + (d.has.leaves ?? 0)) / 5), stones = hard.some(([k]) => /stone|flint/.test(k)), top = WATER + HOLDS + 0.03, turn = Math.atan2(-across[1], across[0])
  const at = (a: number, b: number): Pt => [d.x + across[0] * a + d.way[0] * b, d.z + across[1] * a + d.way[1] * b], open = (k: number) => (broke ? Math.abs(k - 0.5) < 0.3 : k > part)
  const n = Math.round(wide / 0.21)
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n
    if (open(k)) { o.rr(0, 1); continue }
    const a = (k - 0.5) * wide, full = broke ? 0.75 : 1
    for (let row = 0; row < 6; row++) {
      const b = (row % 2 ? 1 : -1) * (0.05 + 0.09 * (5 - row) / 2) + o.rr(-0.04, 0.04), [x, z] = at(a + o.rr(-0.06, 0.06), b), low = ground(x, z), y = top - 0.12 - (5 - row) * 0.17 - (1 - full) * 0.3
      if (y < low - 0.1) continue
      if (stones || row < 3) o.stone(o.rr(0.125, 0.175), [x, y, z], o.rr(0.55, 0.8), row > 2 ? [1.12, 1.08, 0.98] : [0.66, 0.66, 0.6])
      if (soil && o.rnd() < 0.7 * soil) { const [cx, cz] = at(a, b - 0.12); o.stone(0.12, [cx, y + 0.04, cz], 0.6, [0.8, 0.55, 0.38], false) }
    }
  }
  for (let i = 0, m = Math.min(16, Math.round(wood)); i < m; i++) { const k = o.rr(0.12, 0.88); if (open(k)) continue; const a = (k - 0.5) * wide, [x, z] = at(a, o.rr(-0.14, 0.16)); o.at(turned([x, top - 0.06 + 0.03 * (i % 3), z], [0, turn + o.rr(-0.5, 0.5), o.rr(-0.12, 0.12)]), () => o.branch(d.has.log && i % 3 === 0 ? 0.07 : 0.022, d.has.log && i % 3 === 0 ? 1.1 : 0.9, [-0.45, 0, 0], undefined, [0, 0, -Math.PI / 2])) }
}
/** The water behind it: higher than the stream, and up the stream it comes down to it again. */
function surface(g: THREE.BufferGeometry, d: Dam, level: number) {
  const v: number[] = [], index: number[] = [], rows: { x: number; z: number; way: Pt; y: number }[] = upstream(d).map((m, i) => ({ ...m, y: WATER + 0.004 + level * (1 - soft(POOL * 0.45, POOL, i * 0.5)) }))
  for (const r of rows) for (const s of [1, -1]) { let w = 0.3; while (w < d.wide / 2 + 1.8 && ground(r.x + r.way[1] * w * s, r.z - r.way[0] * w * s) < r.y) w += 0.12; w += 0.05; v.push(r.x + r.way[1] * w * s, r.y, r.z - r.way[0] * w * s) }
  for (let i = 0; i + 1 < rows.length; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2)
  // The pattern of the waves lies in the directions of the big water: that one is a flat thing that was turned up.
  g.dispose() // the old buffers go from the graphics card
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.setIndex(index)
  g.computeVertexNormals(); g.computeBoundingSphere()
  const up = g.attributes.normal!.getY(0) > 0
  if (!up) { g.setIndex(index.flatMap((_, i) => (i % 3 ? [] : [index[i]!, index[i + 2]!, index[i + 1]!]))); g.computeVertexNormals() }
}

type Print = { x: number; y: number; z: number; q: THREE.Quaternion; snow: boolean }
const kept = new WeakMap<readonly Pt[], Print[]>()
/** One mark for each step, left and right. */
function prints(path: readonly Pt[], on: (x: number, z: number) => 'mud' | 'snow' | null | false): Print[] {
  const had = kept.get(path)
  if (had) return had
  const out: Print[] = []
  let left = 0.1, side = 1
  for (let i = 1; i < path.length && out.length < PRINTS; i++) {
    const [a, b] = [path[i - 1]!, path[i]!], d = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / (d || 1), dz = (b[1] - a[1]) / (d || 1)
    for (; left < d; left += 0.17) { side = -side; const x = a[0] + dx * left + dz * 0.055 * side, z = a[1] + dz * left - dx * 0.055 * side, what = on(x, z); if (what && ground(x, z) > WATER + 0.01) out.push({ x, y: ground(x, z), z, q: lying([], x, z, Math.atan2(dx, dz), 0.06).clone(), snow: what === 'snow' }) }
    left -= d
  }
  kept.set(path, out)
  return out
}
/** The sole and five toes. The toes point along z. */
function foot(): THREE.BufferGeometry {
  const v: number[] = [], oval = (x: number, z: number, a: number, b: number, n = 9) => { for (let i = 0; i < n; i++) for (const k of [null, i, i + 1]) v.push(x + (k === null ? 0 : Math.sin((k / n) * 6.283) * a), 0, z + (k === null ? 0 : Math.cos((k / n) * 6.283) * b)) }
  oval(0, -0.016, 0.026, 0.044)
  for (let i = -2; i <= 2; i++) oval(i * 0.0135, 0.05 - 0.004 * i * i, 0.0062, 0.017, 6)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return g
}
