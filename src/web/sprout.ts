/** Thick and dark green where the ground got more from him than elsewhere: tufts of grass, and between them some broad leaves. */
import * as THREE from 'three'
import { ground, height, numbers, treesNear } from '../shared/land.ts'
import { sourcesNear } from '../shared/nature.ts'
import type { SproutShown } from '../shared/sprout.ts'
import { terrain } from '../shared/terrain.ts'
import { BARE, type TrailsShown } from '../shared/trails.ts'
import { chance } from '../shared/weather.ts'
import { weights } from './cover.ts'
import { changes } from './ground.ts'
import { lean } from './ground-draw.ts'
import { air, material, NO_MIRROR } from './air.ts'

/** So many tufts at one spot when it is as thick as it gets, and in all: 60 spots of 8. */
export const TUFTS = 8, MOST = 480
/** The grass of the land ends at about this distance, and dark tufts alone would look like holes. */
const FAR = 44, FAR_PHONE = 30
const PATH = 0.5, WIDER = 0.1 // metres from the middle of a new bare path: nothing stands on it. One of months is broader, see wideAt in trails.ts

/** One tuft: many thin blades, narrow at the foot so that none ends in a straight cut on the ground, and four broad leaves that stand out of it. uv: a number of its own for each blade, and how high the point is. leaf: 1 for a broad leaf, which only some of the tufts have. */
export function tuft(): THREE.BufferGeometry {
  const { rnd, rr } = numbers(71), v: number[] = [], n: number[] = [], uv: number[] = [], leaf: number[] = []
  const add = (faces: [p: number[], t: number][], own: number, d: number, broad: number) => { for (const [p, t] of faces) { v.push(...p); n.push(Math.cos(d) * 0.35, 0.93, Math.sin(d) * 0.35); uv.push(own, t); leaf.push(broad) } }
  for (let i = 0; i < 60; i++) {
    const a = rnd() * 6.283, r = 0.27 * rnd() ** 0.7, h = rr(0.15, 0.31) * (1.1 - r), w = rr(0.007, 0.013), d = a + rr(-1.3, 1.3), l = h * rr(0.2, 0.55), x = r * Math.cos(a), z = r * Math.sin(a), sx = -Math.sin(d) * w, sz = Math.cos(d) * w, lx = Math.cos(d) * l, lz = Math.sin(d) * l
    const A = [x - sx * 0.3, 0, z - sz * 0.3], B = [x + sx * 0.3, 0, z + sz * 0.3], C = [x + lx * 0.32 + sx * 0.8, h * 0.62, z + lz * 0.32 + sz * 0.8], D = [x + lx * 0.32 - sx * 0.8, h * 0.62, z + lz * 0.32 - sz * 0.8], T = [x + lx, h * 0.98, z + lz]
    add([[A, 0], [B, 0], [C, 0.62], [A, 0], [C, 0.62], [D, 0.62], [D, 0.62], [C, 0.62], [T, 1]], rnd(), d, 0)
  }
  for (let i = 0; i < 4; i++) { // each half of a leaf leans up from its middle, so it has a light and a dark side
    const d = i * 1.7 + rr(-0.4, 0.4), h = rr(0.15, 0.25), l = rr(0.11, 0.18), w = rr(0.011, 0.018), own = rnd(), c = Math.cos(d), s = Math.sin(d), at = (t: number, side: number) => [c * l * t ** 1.4 - s * side, h * (1.5 * t - 0.62 * t * t) + Math.abs(side) * 0.35, s * l * t ** 1.4 + c * side]
    for (const e of [-1, 1]) add([[at(0, 0), 0], [at(0.42, 0), 0.4], [at(0.45, e * w * 0.8), 0.55], [at(0.42, 0), 0.4], [at(0.75, 0), 0.7], [at(0.45, e * w * 0.8), 0.55], [at(0.75, 0), 0.7], [at(0.74, e * w), 0.85], [at(0.45, e * w * 0.8), 0.55], [at(0.75, 0), 0.7], [at(1.08, 0), 1], [at(0.74, e * w), 0.85]], own, d + e * 0.9, 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('leaf', new THREE.Float32BufferAttribute(leaf, 1))
  return g
}
const skin = (far: number) => material({ side: THREE.DoubleSide }, {
  dull: true, snow: 0.3, through: 0.38, uniforms: { uEye: air.eye }, vhead: 'uniform vec3 uEye;attribute float leaf;varying vec3 vC;varying vec2 vT;',
  // Some tufts have no broad leaf. In the snow all lies down, and far away it goes into the ground as the grass of the land does.
  vbody: `vec2 vP=instanceMatrix[3].xz;float own=fract(sin(dot(vP,vec2(12.99,78.23)))*43758.5),t_=uv.y;if(leaf>.5&&own<.5)transformed*=0.;
    transformed.xz+=t_*t_*(.02+.09*uYear.z)*vec2(sin(uTime*1.3+6.*own+vP.x),cos(uTime*1.1+4.*own+vP.y));transformed.y*=1.-.72*uYear.y;transformed*=1.-smoothstep(${(far * 0.68).toFixed(1)},${far.toFixed(1)},distance(uEye.xz,vP));
    vec3 green=mix(vec3(.060,.126,.021),vec3(.102,.188,.031),uv.x);green=mix(green,vec3(.050,.112,.024),leaf);green*=.78+.44*own;green=mix(green,vec3(.30,.27,.09),uYear.x*(.25+.35*uv.x));vC=green;vT=vec2(t_,max(uYear.y,uYear.w*.7)*step(fract(uv.x*13.),.6));`,
  head: 'varying vec3 vC;varying vec2 vT;', body: 'diffuseColor.rgb=mix(vec3(.016,.036,.009),vC,.12+.9*smoothstep(.05,.95,vT.x));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.86),vT.y*smoothstep(.2,.8,vT.x)*.8);', normal: 'normal=normalize(vNormal);',
})

const off = (x: number, z: number, [ax, az]: readonly number[], [bx, bz]: readonly number[]) => { const dx = bx! - ax!, dz = bz! - az!, t = Math.max(0, Math.min(1, ((x - ax!) * dx + (z - az!) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax! + dx * t - x, az! + dz * t - z) }
/** Does a bare path go over this point? */
export function onPath(trails: TrailsShown | undefined, x: number, z: number): boolean {
  return !!trails?.lines.some(l => l.some((p, i) => i > 0 && Math.max(p[2], l[i - 1]![2]) >= BARE && off(x, z, l[i - 1]!, p) < PATH + WIDER * Math.max(0, Math.max(p[2], l[i - 1]![2]) - 1)))
}
type Tuft = { x: number; y: number; z: number; turn: number; slope: [number, number]; wide: number; high: number; warm: number; lean?: [number, number] } // slope: metres up for each metre to x and z. warm: how much of the yellow of the meadow it has
/** The tufts of one spot. They stand as they came up: in no ring, thick in the middle and thin at the edge. The same spot has the same ones, and more of them when it gets thicker. */
export function tufts([x, z, much]: SproutShown['lush'][number], trails?: TrailsShown): Tuft[] {
  const { rnd } = numbers(1 + Math.floor(chance(Math.round(x * 10) * 1009 + Math.round(z * 10), 73) * 2147483000)), out: Tuft[] = [], many = Math.max(2, Math.round(TUFTS * much ** 0.7)), dir = rnd() * 6.283, long = 0.75 + 0.5 * rnd(), { meadow } = weights(x, z), high = 1 + 1.15 * meadow
  const land = terrain(), trees = treesNear(x, z, 4), rocks = land.rocksNear(x, z, 4), caves = land.cavesNear(x, z, 6), things = sourcesNear([x, z], 2.2)
  for (let k = 0; k < 30 && out.length < many; k++) {
    const a = rnd() * 6.283, r = 0.98 * rnd() ** 0.72, turn = rnd() * 6.283, big = rnd(), u = Math.cos(a) * r * long, v = (Math.sin(a) * r) / long, px = x + u * Math.cos(dir) - v * Math.sin(dir), pz = z + u * Math.sin(dir) + v * Math.cos(dir), y = ground(px, pz)
    if (y < -0.36 || trees.some(t => Math.hypot(t.x - px, t.z - pz) < t.trunk + 0.06) || rocks.some(o => Math.hypot(o.x - px, o.z - pz) < o.r) || caves.some(o => Math.hypot(o.x - px, o.z - pz) < 3.4)) continue
    if (things.some(o => Math.hypot(o.at[0] - px, o.at[1] - pz) < 0.42) || onPath(trails, px, pz)) continue // what he can take stays easy to see
    const grown = changes.growth(px, pz, big)
    if (grown === null) continue
    const s = (0.62 + 0.75 * big) * (1.12 - 0.42 * r) * (0.72 + 0.4 * much) * high * (grown?.small ?? 1)
    out.push({ x: px, y: (grown?.y ?? y) - 0.03, z: pz, turn, slope: [(ground(px + 0.3, pz) - ground(px - 0.3, pz)) / 0.6, (ground(px, pz + 0.3) - ground(px, pz - 0.3)) / 0.6], wide: 1.15 * s ** 0.55, high: s, warm: meadow, ...(grown && { lean: grown.lean }) })
  }
  return out
}

export class Sprout {
  readonly root: THREE.Object3D = new THREE.Group()
  #mesh: THREE.InstancedMesh | undefined
  #has = ''
  constructor(_materials: unknown) {}
  /** trails: his paths. A bare one stays bare. */
  update(shown: SproutShown | undefined, camera: THREE.Camera, phone: boolean, trails?: TrailsShown): void {
    const c = camera.position, near = (shown?.lush ?? []).filter(([x, z]) => Math.hypot(x - c.x, z - c.z) < (phone ? FAR_PHONE : FAR) + 1), key = near.length ? `${near.map(([x, z, much]) => `${x},${z},${much},${height(x, z).toFixed(2)}`).join(' ')} ${trails?.key ?? ''}` : ''
    if (key === this.#has) return
    this.#has = key
    if (!this.#mesh) {
      const m = (this.#mesh = new THREE.InstancedMesh(tuft(), skin(phone ? FAR_PHONE : FAR), MOST))
      m.receiveShadow = true; m.layers.set(NO_MIRROR); m.frustumCulled = false; this.root.add(m)
    }
    const m = this.#mesh, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), tone = new THREE.Color()
    let n = 0
    for (const o of near) for (const t of tufts(o, trails)) {
      if (n >= MOST) break
      Q.setFromAxisAngle(UP, t.turn); if (t.lean) lean(Q, t.lean); m.setColorAt(n, tone.setRGB(1 + 0.3 * t.warm, 1 + 0.1 * t.warm, 1)); M.compose(P.set(t.x, t.y, t.z), Q, S.set(t.wide, t.high, t.wide))
      const e = M.elements; for (const k of [0, 8]) e[k + 1]! += t.slope[0] * e[k]! + t.slope[1] * e[k + 2]! // each blade stands on the ground, also on a slope
      m.setMatrixAt(n++, M)
    }
    m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
}
