import * as THREE from 'three'
import { ground, numbers, steep } from '../shared/land.ts'
import { terrain, type Cave } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { changes } from './ground.ts'
import { lean } from './ground-draw.ts'
import { air, material, NO_MIRROR, type Piece, type Quality } from './garden.ts'

/**
 * Grass, flowers, ferns and old leaves. They stand only round the camera: squares that are filled when the camera comes near.
 * A square always gets the same plants, so each window shows the same land. One out of view costs nothing, and one far away has fewer copies.
 */
const PATCH = 4 // what grows is the same inside a patch of 4 m
type Weights = { forest: number; stone: number; pine: number; berry: number; clay: number; meadow: number; middle: number }
/** What grows at a point, from the kinds of land there. */
export function weights(x: number, z: number): Weights { const k = terrain().kinds(x, z); return { forest: k['old forest'], stone: k['stone hill'], pine: k['pine slope'], berry: k['berry slope'], clay: k['clay bank'], meadow: k['wild meadow'], middle: k.garden } }
/** The kinds of land round the camera as a picture for the grass: one dot for each 4 m, and it repeats, so a dot is written again only when the camera has moved on. */
const DOTS = 32
class Round {
  #dots = new Uint8Array(DOTS * DOTS * 4)
  #has = new Array<string>(DOTS * DOTS).fill('')
  #map = new THREE.DataTexture(this.#dots, DOTS, DOTS)
  constructor() { Object.assign(this.#map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); air.kinds.value = this.#map }
  update(x: number, z: number) {
    const ci = Math.floor(x / PATCH), cj = Math.floor(z / PATCH), n = DOTS / 2 - 1
    let fresh = false
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const k = (((j % DOTS) + DOTS) % DOTS) * DOTS + (((i % DOTS) + DOTS) % DOTS), key = `${i},${j}`
      if (this.#has[k] === key) continue
      this.#has[k] = key; fresh = true
      const w = weights((i + 0.5) * PATCH, (j + 0.5) * PATCH)
      this.#dots.set([w.forest * 255, w.stone * 255, w.pine * 255, w.meadow * 255], k * 4)
    }
    if (fresh) this.#map.needsUpdate = true
  }
}
type Kind = {
  g: THREE.BufferGeometry; low?: THREE.BufferGeometry; m: THREE.Material; most: number // in one square; many() is for 8 m x 8 m
  many: (w: Weights) => number; size: (w: Weights, k: number) => number; far: number; what: 'grass' | 'flower' | 'leaf' | 'green'; clump?: number; flat?: true; side: number // of a square: small for the thick grass, large for the rest, which saves draw calls
  free: THREE.InstancedMesh[]; seed: number
}
/** Where nothing grows, because something of his is there. near: the circles in which that is. key: how his things look, where: only the places. */
export type Bare = { key: string; where: string; at: (x: number, z: number) => boolean; near: { x: number; z: number; r: number }[] }
type Square = { a: THREE.InstancedMesh; n: number; kind: Kind; x: number; z: number }

function tuft(blades: number, wide: number, seed: number) {
  const { rnd, rr } = numbers(seed), v: number[] = [], n: number[] = [], uv: number[] = []
  for (let i = 0; i < blades; i++) {
    const a = rnd() * 6.283, r = 0.2 * Math.sqrt(rnd()), h = rr(0.1, 0.27), w = rr(0.005, 0.009) * wide, d = rnd() * 6.283, l = h * rr(0.15, 0.65)
    const x = r * Math.cos(a), z = r * Math.sin(a), sx = -Math.sin(d) * w, sz = Math.cos(d) * w, lx = Math.cos(d) * l, lz = Math.sin(d) * l
    const A = [x - sx, 0, z - sz], B = [x + sx, 0, z + sz], C = [x + lx * 0.35 + sx * 0.75, h * 0.6, z + lz * 0.35 + sz * 0.75], D = [x + lx * 0.35 - sx * 0.75, h * 0.6, z + lz * 0.35 - sz * 0.75], T = [x + lx, h, z + lz]
    const faces: [number[], number][] = wide > 1 ? [[A, 0], [B, 0], [T, 1]] : [[A, 0], [B, 0], [C, 0.6], [A, 0], [C, 0.6], [D, 0.6], [D, 0.6], [C, 0.6], [T, 1]]
    for (const [p, t] of faces) { v.push(...p); n.push(Math.cos(d) * 0.3, 0.95, Math.sin(d) * 0.3); uv.push(0.5, t) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}
/** The same plant with fewer triangles, for further away: points that are closer than a 32nd of the plant become one. It has the same data as the whole one, and only another list of triangles. */
function simpler(g: THREE.BufferGeometry, long: number) {
  const p = g.attributes.position!, uv = g.attributes.uv!, from = g.index!, cell = long / 32, first = new Map<string, number>(), list: number[] = [], had = new Set<string>()
  const same = Array.from({ length: p.count }, (_, i) => { const key = [p.getX(i) / cell, p.getY(i) / cell, p.getZ(i) / cell, uv.getX(i) * 10, uv.getY(i) * 10].map(Math.round).join(), k = first.get(key) ?? i; first.set(key, k); return k })
  for (let i = 0; i < from.count; i += 3) { const t = [0, 1, 2].map(q => same[from.getX(i + q)]!), key = [...t].sort().join(); if (new Set(t).size === 3 && !had.has(key)) { had.add(key); list.push(...t) } }
  const out = new THREE.BufferGeometry()
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, a)
  out.setIndex(list)
  return out
}
const drift = (x: number, z: number, o: number) => Math.sin(x * 0.9 + o) * Math.cos(z * 0.8 - o * 2) + 0.5 * Math.sin(x * 2.1 - z * 1.7 + o)

export class Cover {
  root = new THREE.Group()
  #kinds: Kind[] = []
  #squares = new Map<string, Square>()
  #flowers = 1
  #leaves = 0
  #at = new THREE.Vector3(1e6, 0, 0)
  #bare: Bare = { key: '', where: '', at: () => false, near: [] }

  constructor(get: (n: string) => Piece[], scan: (n: string, bright?: number, leafy?: boolean) => THREE.Material, q: Quality) {
    const rich = q.grass / 34000, add = (k: Omit<Kind, 'free' | 'seed' | 'most' | 'side'> & { most?: number }) => this.#kinds.push({ most: 0, side: k.what === 'grass' ? 8 : 16, ...k, free: [], seed: this.#kinds.length + 1 })
    const blade = material({ side: THREE.DoubleSide, roughness: 0.92 }, {
      through: 0.75, uniforms: { uSmall: air.small, uKinds: air.kinds }, vhead: 'varying float vT;varying vec2 vP;varying vec4 vK;uniform vec4 uSmall;uniform sampler2D uKinds;',
      // Gusts run over the meadow. The grass lies down where the hedgehog is, and in the snow.
      vbody: `vT=uv.y;vP=instanceMatrix[3].xz;vK=texture2D(uKinds,vP/${(DOTS * PATCH).toFixed(1)});float gust=.5+.5*sin(vP.x*.35+vP.y*.22-uTime*1.4);transformed.xz+=uv.y*uv.y*(.05+.1*uYear.z*gust)*vec2(sin(uTime*1.3+vP.x*.7+vP.y*.4)+1.6*uYear.z*gust,cos(uTime*1.1+vP.y*.8));
        transformed.y*=(1.-.45*uYear.y)*mix(.25,1.,smoothstep(.08,.42,min(distance(vP,uSmall.xy),distance(vP,uSmall.zw))));`,
      head: 'varying float vT;varying vec2 vP;varying vec4 vK;', body: `float n=.5+.25*sin(vP.x*.5+sin(vP.y*.37)*2.)+.25*sin(vP.y*.61-vP.x*.23);vec3 low=vec3(.08,.13,.02),high=mix(vec3(.17,.36,.04),vec3(.36,.46,.08),n);
        high=mix(high,vec3(.10,.24,.05),vK.x*.6);high=mix(high,vec3(.27,.33,.13),vK.y*.6);high=mix(high,vec3(.5,.47,.15),vK.w*(.35+.4*n));diffuseColor.rgb=mix(low,high,vT);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.34,.11)*(.35+.65*vT),uYear.x*(.35+.4*n));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.68),max(uYear.y,uYear.w*.9)*smoothstep(.35,1.,vT)*.75);`,
    })
    add({ g: tuft(18, 1, 11), low: tuft(9, 2.3, 12), m: blade, what: 'grass', far: 34, many: w => rich * 1000 * (w.middle + 0.95 * w.meadow + 0.75 * w.berry + 0.38 * w.clay + 0.32 * w.stone + 0.3 * w.forest + 0.16 * w.pine), size: (w, k) => (0.6 + 0.65 * k) * (1 + 1.5 * w.meadow + 0.35 * w.clay) })
    const flowers = (name: string, small: number, large: number, bright: number, many: (w: Weights) => number, far = 24, what: Kind['what'] = 'flower') => {
      const list = get(name).slice(0, rich < 1 ? 2 : 3), m = scan(name, bright, true)
      list.forEach((p, i) => add({ g: p.g, ...(!q.exact && { low: simpler(p.g, p.long) }), m, what, far, clump: this.#kinds.length * 1.7, many: w => (many(w) * q.flowers) / list.length, size: (w, k) => (small + (large - small) * k) * (what === 'flower' ? 1 + 0.9 * w.meadow : 1) }))
    }
    flowers('flower_empodium', 1.4, 2.4, 2, w => 64 * w.middle + 110 * w.meadow + 20 * w.berry)
    flowers('flower_ursinia', 1.6, 2.6, 2.2, w => 20 * w.middle + 60 * w.meadow, 20)
    flowers('periwinkle_plant', 1, 1.7, 2, w => 16 * w.middle + 30 * w.berry + 5 * w.forest, 20)
    flowers('flower_gazania', 0.26, 0.46, 2.2, w => 20 * w.middle + 50 * w.meadow, 20)
    flowers('fern_02', 0.6, 1.3, 1.6, w => 7 * w.middle + 58 * w.forest + 10 * w.pine + 12 * w.berry, 22, 'green')
    // Old leaves lie under the trees of the forest all the year, and needles and small twigs under the pines.
    const leaf = new THREE.BufferGeometry()
    leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.05, 0.028, 0.008, 0, 0, 0, 0.05, 0, 0, -0.05, 0, 0, 0.05, -0.028, 0.008, 0], 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    const dry = material({ side: THREE.DoubleSide, roughness: 0.95 }, { vhead: 'varying vec2 vL;', vbody: 'vL=instanceMatrix[3].xz;', head: 'varying vec2 vL;', body: 'float lk=fract(sin(dot(vL,vec2(127.1,311.7)))*43758.5);diffuseColor.rgb=lk<.4?vec3(.34,.17,.055):lk<.7?vec3(.45,.24,.07):lk<.88?vec3(.24,.12,.045):vec3(.52,.3,.08);' })
    add({ g: leaf, m: dry, what: 'leaf', far: 26, flat: true, many: w => (0.4 + 0.6 * rich) * (900 * w.forest + 60 * w.pine + 40 * w.middle), size: (_, k) => 0.9 + 0.8 * k })
    const twigs = new THREE.CylinderGeometry(0.006, 0.01, 0.42, 4).rotateZ(Math.PI / 2)
    add({ g: twigs, m: material({ color: 0x5a4632, roughness: 1 }), what: 'green', far: 16, flat: true, many: w => 26 * w.forest + 70 * w.pine, size: (_, k) => 0.5 + 0.8 * k })
    for (const p of get('rock_moss_set_02').slice(0, 2)) add({ g: p.g, m: scan('rock_moss_set_02'), what: 'green', far: 24, many: w => 26 * w.stone ** 2 + 3 * w.clay, size: (_, k) => 0.07 + 0.3 * k ** 4 })
    for (const k of this.#kinds) k.most = Math.ceil(Math.max(...(['forest', 'stone', 'pine', 'berry', 'clay', 'meadow', 'middle'] as const).map(a => k.many({ forest: 0, stone: 0, pine: 0, berry: 0, clay: 0, meadow: 0, middle: 0, [a]: 1 }))) * 1.02 * (k.side / 8) ** 2)
  }

  season(flowers: number, fall: number) { this.#flowers = flowers; this.#leaves = 0.45 + 0.55 * fall }

  /** No grass grows through his floors, his fires and his things. When they go away, it is there again. */
  clear(bare: Bare) {
    if (bare.where === this.#bare.where) return
    const near = [...this.#bare.near, ...bare.near], hit = (x: number, z: number, side: number) => near.some(p => Math.abs(p.x - x) < p.r + side / 2 && Math.abs(p.z - z) < p.r + side / 2)
    this.#bare = bare
    for (const [key, s] of this.#squares) if (hit(s.x, s.z, s.kind.side)) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
    for (const [key, [x, z]] of this.#empty) if (hit(x, z, 16)) this.#empty.delete(key)
    this.#todo = true; this.#last = 0 // all at once, so that no hole is seen
  }

  /** The ground is different here now: what grows on it is made again, all at once. */
  again(x: number, z: number, r: number) {
    for (const [key, s] of this.#squares) if (Math.abs(s.x - x) < r + s.kind.side / 2 && Math.abs(s.z - z) < r + s.kind.side / 2) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
    for (const [key, [a, b]] of this.#empty) if (Math.abs(a - x) < r + 8 && Math.abs(b - z) < r + 8) this.#empty.delete(key)
    this.#todo = true; this.#last = 0
  }
  #fill(kind: Kind, i: number, j: number): Square | null {
    const a = kind.free.pop() ?? new THREE.InstancedMesh(kind.g, kind.m, kind.most), { rnd } = numbers(1 + Math.floor(chance(i * 1009 + j, kind.seed) * 2147483000)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), SIDE = kind.side, per = SIDE / PATCH, area = (SIDE / 8) ** 2
    let n = 0
    const caves: Cave[] = terrain().cavesNear((i + 0.5) * SIDE, (j + 0.5) * SIDE, SIDE + 4)
    const corner = Array.from({ length: per * per }, (_, k) => weights(i * SIDE + ((k % per) + 0.5) * PATCH, j * SIDE + (Math.floor(k / per) + 0.5) * PATCH)), many = corner.map(w => kind.many(w) * area)
    if (Math.max(...many) >= 0.5) for (let t = 0; t < kind.most && n < kind.most; t++) {
      const u = rnd(), v = rnd(), keep = rnd(), turn = rnd() * 6.283, big = rnd(), c = Math.floor(u * per) + per * Math.floor(v * per), x = (i + u) * SIDE, z = (j + v) * SIDE
      if (keep * kind.most > many[c]!) continue
      const y = ground(x, z)
      if (y < -0.36 || this.#bare.at(x, z) || (kind.clump !== undefined && drift(x, z, kind.clump) < -0.1)) continue
      if (caves.some(o => Math.hypot(x - o.x, z - o.z) < 3.4)) continue
      if (kind.what === 'grass' && steep(x, z) > 1.3) continue
      const grown = changes.growth(x, z, big)
      if (grown === null) continue
      const s = kind.size(corner[c]!, big) * (grown?.small ?? 1)
      if (kind.flat) Q.setFromEuler(E.set(rnd() * 0.7 - 0.35, turn, rnd() * 0.7 - 0.35)); else Q.setFromAxisAngle(UP, turn)
      if (grown) lean(Q, grown.lean)
      a.setMatrixAt(n++, M.compose(P.set(x, (grown?.y ?? y) + (kind.flat ? 0.02 + 0.03 * rnd() : -0.02), z), Q, S.setScalar(s)))
    }
    if (!n) { kind.free.push(a); return null }
    a.instanceMatrix.needsUpdate = true; a.instanceMatrix.clearUpdateRanges(); a.instanceMatrix.addUpdateRange(0, n * 16)
    a.receiveShadow = true; a.layers.set(NO_MIRROR); a.count = n
    a.boundingSphere ??= new THREE.Sphere()
    a.boundingSphere.set(new THREE.Vector3((i + 0.5) * SIDE, ground((i + 0.5) * SIDE, (j + 0.5) * SIDE), (j + 0.5) * SIDE), SIDE * 0.78 + 1)
    this.root.add(a)
    return { a, n, kind, x: (i + 0.5) * SIDE, z: (j + 0.5) * SIDE }
  }

  #round = new Round()
  update(camera: THREE.Camera, all = false) {
    const { x, y, z } = camera.position, moved = Math.hypot(x - this.#at.x, z - this.#at.z)
    if (moved > 1.5 || this.#todo) {
      const end = all || moved > 40 || performance.now() - this.#last > 500 ? Infinity : performance.now() + 2.5 // some in each frame. After a jump, and for a picture now and then, all at once
      this.#round.update(x, z)
      this.#at.copy(camera.position); this.#todo = false
      for (const [key, s] of this.#squares) if (Math.hypot(s.x - x, s.z - z) > s.kind.far + 2 * s.kind.side) { s.a.removeFromParent(); s.kind.free.push(s.a); this.#squares.delete(key) }
      for (const [key, d] of this.#empty) if (Math.hypot(d[0] - x, d[1] - z) > 60) this.#empty.delete(key)
      const wanted: [number, Kind, number, number, string][] = []
      for (const kind of this.#kinds) {
        const { side, far } = kind, near = Math.ceil(far / side) + 1, ci = Math.floor(x / side), cj = Math.floor(z / side)
        for (let i = ci - near; i <= ci + near; i++) for (let j = cj - near; j <= cj + near; j++) {
          const d = Math.hypot((i + 0.5) * side - x, (j + 0.5) * side - z), key = `${kind.seed},${i},${j}`
          if (d < far + side && !this.#squares.has(key) && !this.#empty.has(key)) wanted.push([d, kind, i, j, key])
        }
      }
      if (end !== Infinity) wanted.sort((a, b) => a[0] - b[0])
      for (const [, kind, i, j, key] of wanted) { if (performance.now() > end) { this.#todo = true; break } const s = this.#fill(kind, i, j); if (s) this.#squares.set(key, s); else this.#empty.set(key, [(i + 0.5) * kind.side, (j + 0.5) * kind.side]) }
    }
    this.#last = performance.now()
    for (const s of this.#squares.values()) {
      const d = Math.max(0, Math.hypot(s.x - x, s.a.boundingSphere!.center.y - y, s.z - z) - s.kind.side * 0.7), k = s.kind
      s.a.count = Math.ceil(s.n * Math.min(1, Math.max(0, 1.12 - d / k.far)) * (k.what === 'flower' ? this.#flowers : k.what === 'leaf' ? this.#leaves : 1))
      s.a.visible = s.a.count > 0
      if (k.low) s.a.geometry = d > 7 ? k.low : k.g
    }
  }
  #todo = false
  #last = 0
  #empty = new Map<string, [number, number]>()
}
