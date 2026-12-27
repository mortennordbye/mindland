import * as THREE from 'three'
import { ground, numbers, steep, WATER, type Pt } from '../shared/land.ts'
import { amountAt, KINDS, MATERIALS, sourcesNear, type Material } from '../shared/nature.ts'
import { terrain, type Source } from '../shared/terrain.ts'
import type { State } from '../shared/state.ts'
import { clump, clumpSkin, lavender } from './cover.ts'
import { LAG, material, NO_MIRROR, tinted, type Lines, type Piece } from './air.ts'
import { Parts } from './parts.ts'

type V3 = [number, number, number]
type Skin = 'wood' | 'stone' | 'plain'
/** One piece of a material, and where piece i lies round the middle of its place: to the side, up, to the front, and how it is turned. */
type Shape = { skin: Skin; make: (o: Parts) => void; lie: (i: number, r: () => number) => { p: V3; r?: V3; s?: number }; cast?: true }
const BARK: V3 = [1.1, 0.82, 0.62], GREY: V3 = [1.25, 1.22, 1.12], H = Math.PI / 2
const ring = (i: number, r: number, turn = 2.4): [number, number] => [Math.cos(i * turn) * r, Math.sin(i * turn) * r]
/** A long thin leaf that stands up and bends over. */
const blade = (o: Parts, colour: number, l: number, w: number, a: number, lean: number, at: V3 = [0, 0, 0]) => {
  const g = new THREE.PlaneGeometry(w, l, 1, 4), p = g.attributes.position!
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / l + 0.5; p.setXYZ(i, p.getX(i) * (1 - t * 0.9), t * l * (1 - lean * 0.35 * t), t * t * l * lean) }
  g.computeVertexNormals(); o.plain(g, colour, at, [0, a, 0])
}
const leafy = (o: Parts, colour: number, size: number, p: V3, r: V3) => { const g = new THREE.CircleGeometry(size, 5), a = g.attributes.position!; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * 0.6, a.getY(i), Math.abs(a.getX(i)) * 0.35); g.computeVertexNormals(); o.plain(g, colour, p, r) }

const SHAPES: Partial<Record<Material, Shape>> = {
  stick: { skin: 'wood', make: o => { o.branch(0.015, 0.62, [0, 0, -0.3], BARK, [H, 0, 0]); o.branch(0.008, 0.2, [0, 0, 0], BARK, [H - 0.3, 0.7, 0]) }, lie: (i, r) => ({ p: [(i - 2) * 0.11, 0.02 + 0.012 * i, 0.1 * r()], r: [0, 1.4 * (r() - 0.5), 0] }) },
  pole: { skin: 'wood', make: o => o.branch(0.045, 2.7, [0, 0, -1.35], [1.25, 0.95, 0.72], [H, 0, 0]), lie: (i, r) => ({ p: [i * 0.13 - 0.13, 0.05 + 0.03 * (i % 2), 0], r: [0, 0.16 * (r() - 0.5) + i * 0.05, 0] }), cast: true },
  log: { skin: 'wood', make: o => { o.branch(0.14, 1.35, [0, 0, -0.68], [1.05, 0.8, 0.62], [H, 0, 0]); for (const z of [-0.68, 0.67]) o.plain(new THREE.CircleGeometry(0.125, 14), 0xffffff, [0, 0, z], [0, z < 0 ? Math.PI : 0, 0], 'wood') }, lie: i => ({ p: [i * 0.32 - 0.1, 0.11, i * 0.12], r: [0, i * 0.12, 0] }), cast: true },
  leaves: { skin: 'plain', make: o => { for (let i = 0; i < 26; i++) { const [x, z] = ring(i, 0.03 * Math.sqrt(i) * 1.3); leafy(o, [0x8a5426, 0xa8702c, 0x6b3f1e, 0xb8862f, 0x7a3e1e][i % 5]!, 0.055, [x, 0.03 + 0.05 * Math.max(0, 1 - i / 22), z], [-H + 0.7 * Math.sin(i * 3), i, 0.6 * Math.cos(i * 5)]) } }, lie: (i, r) => { const [x, z] = ring(i, i ? 0.19 : 0); return { p: [x, i ? 0 : 0.06, z], r: [0, r() * 6, 0] } } },
  grass: { skin: 'plain', make: o => { for (let i = 0; i < 24; i++) { const [x, z] = ring(i, 0.018 * Math.sqrt(i)); blade(o, [0x7d8f3a, 0x95a045, 0x6c8434, 0xb0a452][i % 4]!, 0.75 + 0.3 * Math.sin(i * 7), 0.016, i * 2.1, 0.35 + 0.3 * Math.sin(i * 3), [x, -0.03, z]) } }, lie: i => { const [x, z] = ring(i, i ? 0.27 : 0); return { p: [x, 0, z], r: [0, i, 0] } } },
  reed: { skin: 'plain', make: o => { for (let i = 0; i < 5; i++) { const [x, z] = ring(i, 0.07), h = 1.35 + 0.3 * Math.sin(i * 5); o.plain(new THREE.CylinderGeometry(0.005, 0.009, h, 5), 0x7d8a45, [x, h / 2 - 0.05, z], [0.05 * Math.sin(i), 0, 0.05 * Math.cos(i)]); if (i % 2 === 0) o.plain(new THREE.CapsuleGeometry(0.02, 0.13, 3, 8), 0x5a3820, [x, h, z]) } for (let i = 0; i < 12; i++) blade(o, i % 2 ? 0x6f8a3c : 0x86994a, 1.15 + 0.25 * Math.sin(i * 3), 0.026, i * 1.7, 0.22 + 0.2 * Math.sin(i * 2), [...[ring(i, 0.08)[0]], -0.05, ring(i, 0.08)[1]] as V3) }, lie: i => { const [x, z] = ring(i, i ? 0.32 : 0); return { p: [x, 0, z], r: [0, i * 1.3, 0] } }, cast: true },
  bark: { skin: 'plain', make: o => { for (const [r, c] of [[0.13, 0x5e4630], [0.122, 0xa8815a]] as const) o.plain(new THREE.CylinderGeometry(r, r * 0.92, 0.42, 9, 3, true, 0, 2.1), c, [0, -0.045, 0], [H, 0, -1.05 + H]) }, lie: i => ({ p: [i * 0.22 - 0.1, 0.02, i * 0.1], r: [0, i * 0.9, 0] }) },
  vine: { skin: 'plain', make: o => { const c = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(Math.sin(i * 1.3) * 0.13, 0.03 + 0.05 * Math.abs(Math.sin(i * 2)), i * 0.15 - 0.6))); o.plain(new THREE.TubeGeometry(c, 40, 0.0095, 5), 0x6a5a34); for (let i = 0; i < 18; i++) { const p = c.getPoint(i / 17); leafy(o, i % 2 ? 0x4d7a2e : 0x64933a, 0.045, [p.x + (i % 2 ? 0.035 : -0.035), p.y + 0.02, p.z], [-H + 0.4, i * 1.9, 0]) } }, lie: i => ({ p: [i * 0.17 - 0.17, 0.01, 0], r: [0, i * 0.8, 0] }) },
  stone: { skin: 'stone', make: o => o.stone(0.1, [0, 0.045, 0], 0.7, GREY), lie: (i, r) => { const [x, z] = ring(i, i ? 0.2 : 0); return { p: [x, 0, z], r: [0, r() * 6, 0], s: 0.8 + 0.5 * r() } } },
  'flat stone': { skin: 'stone', make: o => o.stone(0.24, [0, 0.03, 0], 0.2, [1.15, 1.1, 1.0]), lie: i => ({ p: [i * 0.17 - 0.17, 0.045 * i, i * 0.1 - 0.1], r: [0.06 * i, i * 1.7, 0.05] }) },
  flint: { skin: 'plain', make: o => { const g = new THREE.IcosahedronGeometry(0.085, 0).scale(1.3, 0.55, 0.8); g.deleteAttribute('uv'); g.computeVertexNormals(); o.plain(g, 0x23272c, [0, 0.035, 0]); const e = new THREE.IcosahedronGeometry(0.05, 0).scale(1.2, 0.5, 0.7); e.deleteAttribute('uv'); o.plain(e, 0x9a9184, [0.09, 0.02, 0.05]) }, lie: i => ({ p: [i * 0.24 - 0.12, 0, i * 0.07], r: [0, i * 2, 0] }) },
  clay: { skin: 'plain', make: o => { for (let i = 0; i < 3; i++) { const g = new THREE.SphereGeometry(0.1 - 0.02 * i, 10, 7).scale(1.2, 0.6, 1); o.plain(g, i % 2 ? 0xb0623a : 0x9c5230, [ring(i, 0.08)[0], 0.02, ring(i, 0.08)[1]], [0, i, 0]) } }, lie: (i, r) => { const [x, z] = ring(i, i ? 0.24 : 0); return { p: [x, 0, z], r: [0, r() * 6, 0], s: 0.85 + 0.4 * r() } } },
  resin: { skin: 'plain', make: o => { o.plain(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8), 0x5d4631, [0, 0.03, 0], [H, 0, 0]); for (let i = 0; i < 6; i++) o.plain(new THREE.SphereGeometry(0.026 - 0.002 * i, 10, 8), i % 2 ? 0xe8961c : 0xf2b13a, [ring(i, 0.03)[0], 0.08 - 0.004 * i, i * 0.035 - 0.09]) }, lie: i => ({ p: [i * 0.2 - 0.1, 0, 0], r: [0, i * 1.1, 0] }) },
  berries: { skin: 'plain', make: o => { for (let i = 0; i < 13; i++) { const [x, z] = ring(i, 0.022 * Math.sqrt(i)); o.plain(new THREE.SphereGeometry(0.021, 8, 6), i % 4 === 0 ? 0x7a1030 : 0xa8142a, [x, 0.02 * Math.sin(i * 3), z]) } }, lie: (i, r) => { const a = i * 1.047 + 0.4 * r(), y = 0.35 + 0.4 * ((i * 0.37) % 1), k = 0.72 * Math.sqrt(1 - ((y - 0.45) / 0.62) ** 2) + 0.02; return { p: [Math.cos(a) * k, y, Math.sin(a) * k] } } },
  nuts: { skin: 'plain', make: o => { for (let i = 0; i < 2; i++) { o.plain(new THREE.SphereGeometry(0.024, 10, 8).scale(1, 1.2, 1), 0x9a6230, [i * 0.055, 0.022, 0.02 * i], [0.6, i, 0]); o.plain(new THREE.ConeGeometry(0.02, 0.022, 8), 0xc9a26a, [i * 0.055, 0.046, 0.02 * i], [0.6, i, 0]) } }, lie: i => { const [x, z] = ring(i, 0.09 * Math.sqrt(i + 0.5)); return { p: [x, 0, z], r: [0, i * 2, 0] } } },
  roots: { skin: 'plain', make: o => { for (let i = 0; i < 10; i++) blade(o, i % 2 ? 0x5f9038 : 0x78a548, 0.26 + 0.06 * Math.sin(i * 3), 0.045, i * 2.4, 0.6 + 0.3 * Math.sin(i), [0, 0.03, 0]); o.plain(new THREE.ConeGeometry(0.035, 0.09, 9).rotateX(Math.PI), 0xe6d3a6, [0, 0.015, 0]); o.plain(new THREE.CylinderGeometry(0.004, 0.005, 0.42, 5), 0x7d9a4a, [0, 0.21, 0]); for (let i = 0; i < 12; i++) o.plain(new THREE.SphereGeometry(0.014, 6, 4), 0xf6f3e6, [ring(i, 0.018 * Math.sqrt(i))[0], 0.42, ring(i, 0.018 * Math.sqrt(i))[1]]) }, lie: i => { const [x, z] = ring(i, i ? 0.25 : 0); return { p: [x, 0, z], r: [0, i, 0] } } },
  mushrooms: { skin: 'plain', make: o => { for (let i = 0; i < 2; i++) { const h = 0.07 + 0.05 * i, x = i * 0.08; o.plain(new THREE.CylinderGeometry(0.014, 0.019, h, 8), 0xe9dcc2, [x, h / 2, 0]); o.plain(new THREE.SphereGeometry(0.052, 14, 8, 0, 6.284, 0, 1.6).scale(1, 0.75, 1), i % 2 ? 0xb5612c : 0xc7793a, [x, h - 0.005, 0]) } }, lie: i => { const [x, z] = ring(i, i ? 0.15 : 0); return { p: [x, 0, z], r: [0, i * 1.8, 0] } } },
  seeds: { skin: 'plain', make: o => { for (let i = 0; i < 5; i++) { const [x, z] = ring(i, 0.06), h = 0.75 + 0.15 * Math.sin(i * 4); o.plain(new THREE.CylinderGeometry(0.003, 0.005, h, 4), 0xbfa45c, [x, h / 2, z]); o.plain(new THREE.CapsuleGeometry(0.017, 0.09, 3, 7), 0xcf9f48, [x + 0.012, h + 0.03, z], [0, 0, -0.35]); blade(o, 0xa59a50, 0.45, 0.014, i * 1.9, 0.5, [x, 0, z]) } }, lie: i => { const [x, z] = ring(i, i ? 0.26 : 0); return { p: [x, 0, z], r: [0, i * 1.2, 0] } } },
}
/** Direction from a place at the water to the water. */
const toWater = ([x, z]: Pt): Pt => { let best: Pt = [x, z], low = Infinity; for (let i = 0; i < 16; i++) { const p: Pt = [x + Math.cos(i * 0.393) * 1.5, z + Math.sin(i * 0.393) * 1.5], g = ground(...p); if (g < low) { low = g; best = p } } return best }

/** A round bush: small branches and many leaves. */
function bush() {
  const o = new Parts(61), { rnd, rr } = numbers(62)
  for (let i = 0; i < 7; i++) { const a = i * 0.9; o.plain(new THREE.CylinderGeometry(0.008, 0.018, 0.75, 5).translate(0, 0.37, 0), 0x5d4a34, [0, -0.03, 0], [0.55 * Math.cos(a), 0, 0.55 * Math.sin(a)]) }
  for (let i = 0; i < 330; i++) { const y = rr(-0.75, 1), a = rnd() * 6.283, k = Math.sqrt(1 - y * y), r = rr(0.62, 1.02); leafy(o, [0x3f6a28, 0x4f7d30, 0x5c8c38, 0x365c24][i % 4]!, rr(0.05, 0.085), [Math.cos(a) * k * 0.72 * r, 0.5 + y * 0.46 * r, Math.sin(a) * k * 0.72 * r], [rr(-1.2, 0), rnd() * 6.283, rr(-0.5, 0.5)]) }
  return o.merged('plain')!
}

const FAR = 34, BUSHES = 60, STEP = 2 // metres from the camera up to where they are drawn, and how far it goes before the lists are made again
/** What lies on the ground gets thinner dot by dot, and at this line it is gone. */
export const LIES: Lines = [0, FAR]
/** A number from the name of a source, for how its pieces lie. */
const luck = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 131 + id.charCodeAt(i)) % 2147483000; return h + 1 }
/** More room for copies, when there are more than ever before. */
const roomy = (old: THREE.InstancedMesh, n: number) => { if (n <= old.instanceMatrix.count) return old; const a = new THREE.InstancedMesh(old.geometry, old.material, Math.ceil(n * 1.5)); Object.assign(a, { castShadow: old.castShadow, receiveShadow: true, frustumCulled: false, renderOrder: old.renderOrder }); a.layers.mask = old.layers.mask; old.parent?.add(a); old.removeFromParent(); old.dispose(); return a }
/** What lies and grows in the land, piece for piece as much as is there. */
export class Sources {
  root = new THREE.Group()
  #kinds: { what: Material; mesh: THREE.InstancedMesh; lie: Shape['lie']; key: string }[] = []
  #bushes: { mesh: THREE.InstancedMesh; key: string }
  #far = new THREE.Vector3(1e6, 0, 0)
  #last = 0
  #seen: State['taken'] | null = null
  /** He changed the ground: all of it is put on it again. */
  again() { this.#seen = null; this.#bushes.key = '?'; for (const k of this.#kinds) k.key = '?' }
  /** The shadows must be drawn again. */
  changed = 0

  constructor(fruit: [THREE.BufferGeometry, THREE.Material]) {
    const wood = tinted('rough_wood', 1, 1, 1, undefined, { fade: LIES }), stone = tinted('grey_plaster', 1, 1, 1, undefined, { fade: LIES }), leaves = (fade: Lines) => material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65 }, { through: 0.25, fade }), plain = leaves(LIES)
    wood.vertexColors = stone.vertexColors = true
    const skin = { wood, stone, plain }, wet = material({ vertexColors: true, roughness: 0.16 }, { fade: LIES }) // the dark smooth stones shine
    for (const what of MATERIALS) {
      const shape = SHAPES[what]
      let g: THREE.BufferGeometry, m: THREE.Material, lie: Shape['lie'], cast = !!shape?.cast
      if (what === 'fruit') { [g, m] = fruit; lie = i => { const [x, z] = ring(i, 0.13 + 0.05 * i); return { p: [x, 0.02, z], r: [0, i * 2, 0], s: 1.7 } }; cast = true }
      else if (what === 'fern') { g = clump(); m = clumpSkin(LIES); cast = true; lie = (i, r) => ({ p: [0, 0, 0], r: [0, i * 0.419, 0], s: 0.92 + 0.12 * r() }) } // each one that he takes makes it thinner
      else if (what === 'herbs') { g = lavender(); m = clumpSkin(LIES); cast = true; lie = (i, r) => { const [x, z] = ring(i, i ? 0.06 : 0); return { p: [x, 0, z], r: [0, r() * 6.3, 0], s: 0.9 + 0.25 * r() } } }
      else if (what === 'fish') {
        const p: number[] = [], wide = (t: number) => (t < 0.72 ? 0.036 * Math.sin(Math.PI * Math.min(1, 0.06 + t * 1.18)) ** 0.75 + 0.006 : 0.008 + (t - 0.72) * 0.17)
        for (let i = 0; i < 20; i++) { const z = (t: number) => 0.15 - t * 0.36, a = i / 20, b = (i + 1) / 20, w = wide(a), v = wide(b); p.push(-w, 0, z(a), w, 0, z(a), v, 0, z(b), -w, 0, z(a), v, 0, z(b), -v, 0, z(b)) }
        g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
        m = material({ color: 0x55604a, side: THREE.DoubleSide, roughness: 0.3, transparent: true, forceSinglePass: true, opacity: 0.75, depthWrite: false }, { fade: LIES, vbody: 'float fq=instanceMatrix[3].x*3.;transformed.x+=sin(uTime*4.+fq+position.z*16.)*.022*smoothstep(.1,-.2,position.z);transformed.xz+=vec2(sin(uTime*.21+fq),cos(uTime*.17+fq*2.))*.16;' })
        lie = i => ({ p: [i * 0.3 - 0.15, 0, 0.1 * i], r: [0, i * 0.9, 0], s: 1.5 })
      } else { const o = new Parts(71); shape!.make(o); g = o.merged(shape!.skin)!; m = what === 'flint' ? wet : skin[shape!.skin]; lie = shape!.lie }
      const mesh = new THREE.InstancedMesh(g, m, 8 * KINDS[what].most)
      mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.layers.set(NO_MIRROR)
      if (what === 'fish') mesh.renderOrder = 1
      this.root.add(mesh); this.#kinds.push({ what, mesh, lie, key: '' })
    }
    const mesh = new THREE.InstancedMesh(bush(), leaves([0, BUSHES]), 90)
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.root.add(mesh); this.#bushes = { mesh, key: '' }
  }
  /** A bush stands at each place with berries, also when it has none. On the berry slopes there are others that never have any. */
  #allBushes(x: number, z: number, near: Source[]) {
    const at = near.filter(s => s.what === 'berries').map(s => ({ x: s.at[0], z: s.at[1], s: 1 })), t = terrain(), side = 6, r = BUSHES + STEP + LAG
    for (let j = Math.floor((z - r) / side); j <= (z + r) / side; j++) for (let i = Math.floor((x - r) / side); i <= (x + r) / side; i++) {
      const c = (k: number) => t.chance(i, j, 420 + k)
      if (c(0) > 0.42) continue
      const px = (i + 0.15 + 0.7 * c(1)) * side, pz = (j + 0.15 + 0.7 * c(2)) * side
      if (Math.hypot(px - x, pz - z) > r || t.kinds(px, pz)['berry slope'] < 0.6 || ground(px, pz) < 0.2 || steep(px, pz) > 0.5 || near.some(s => Math.hypot(s.at[0] - px, s.at[1] - pz) < 1.9) || t.treesNear(px, pz, 2).length) continue
      at.push({ x: px, z: pz, s: 0.6 + 0.65 * c(3) })
    }
    return at
  }

  update(s: State, now: number, camera: THREE.Camera) {
    const { x, z } = camera.position
    if (Math.hypot(x - this.#far.x, z - this.#far.z) < STEP && s.taken === this.#seen && Math.abs(now - this.#last) < 20_000) return
    this.#far.copy(camera.position); this.#seen = s.taken; this.#last = now
    const all = sourcesNear([x, z], BUSHES + STEP + LAG), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), base = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3()
    for (const k of this.#kinds) {
      const list = all.flatMap(o => { const n = o.what === k.what && Math.hypot(o.at[0] - x, o.at[1] - z) < FAR + STEP + LAG ? amountAt(o, s.taken, now, s) : 0; return n ? [{ o, n }] : [] }), key = list.map(({ o, n }) => `${o.id}:${n}`).join()
      if (key === k.key) continue
      k.key = key; this.changed++
      k.mesh = roomy(k.mesh, list.reduce((s, o) => s + o.n, 0))
      let i = 0
      for (const { o, n } of list) {
        const { rnd } = numbers(luck(o.id)), water = k.what === 'fish', [px, pz] = water ? toWater(o.at) : o.at, h = (a: number, b: number) => ground(px + a, pz + b)
        // On a slope the pieces lie with the ground.
        if (!water && k.what !== 'berries' && k.what !== 'reed' && k.what !== 'fern') N.set(h(-0.3, 0) - h(0.3, 0), 0.6, h(0, -0.3) - h(0, 0.3)).normalize(); else N.copy(UP)
        base.makeRotationFromQuaternion(Q.setFromUnitVectors(UP, N)).setPosition(px, water ? WATER + 0.01 : h(0, 0), pz).multiply(M.makeRotationY(rnd() * 6.283))
        for (let j = 0; j < n; j++) { const l = k.lie(j, rnd), e = l.s ?? 1; k.mesh.setMatrixAt(i++, M.compose(new THREE.Vector3(...l.p), Q.setFromEuler(E.set(...(l.r ?? [0, 0, 0]))), new THREE.Vector3(e, e, e)).premultiply(base)) }
      }
      k.mesh.count = i; k.mesh.visible = i > 0; k.mesh.instanceMatrix.needsUpdate = true
    }
    const list = this.#allBushes(x, z, all), key = list.map(b => b.x).join()
    if (key !== this.#bushes.key) {
      this.#bushes.key = key; this.changed++; this.#bushes.mesh = roomy(this.#bushes.mesh, list.length)
      list.forEach((b, i) => this.#bushes.mesh.setMatrixAt(i, M.compose(new THREE.Vector3(b.x, ground(b.x, b.z) - 0.03, b.z), Q.setFromAxisAngle(UP, b.x * 5), new THREE.Vector3(b.s, b.s, b.s))))
      this.#bushes.mesh.count = list.length; this.#bushes.mesh.visible = list.length > 0; this.#bushes.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
