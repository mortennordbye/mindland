/** The ground round what he made: dark where a thing stands close over it, and bare and pressed down where he stands to use it. One thin sheet over the ground, that only makes darker what is under it. */
import * as THREE from 'three'
import { ground } from '../shared/land.ts'
import { boxes, design, done, HV, local, type Built, type Fire, type Home } from '../shared/made.ts'
import { air, NO_MIRROR } from './garden.ts'

type At = { x: number; z: number; turn: number }
/** One place: near: how close something is over the ground at a point, 0 to 1. trod: how much he walked there. Both in the directions of the place. r: beyond this there is nothing. */
export type Patch = At & { r: number; near: (u: number, v: number) => number; trod: (u: number, v: number) => number }
const soft = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const box = (u: number, v: number, w: number, d: number) => Math.hypot(Math.max(0, Math.abs(u) - w / 2), Math.max(0, Math.abs(v) - d / 2))
const spot = (u: number, v: number, a: number, b: number, w: number, d: number) => 1 - soft(Math.hypot((u - a) / w, (v - b) / d), 0.45, 1)
/** Not a clean line: the same at the same place each time. */
const rough = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 3.1 + 1.7 * Math.sin(z * 2.3)) * Math.sin(z * 3.7 + 1.3 * Math.sin(x * 1.9)) + 0.22 * Math.sin(x * 9.7 + z * 4.1) * Math.sin(z * 11.3 - x * 3.3)

/** How dark the ground is under each thing: a stone lies on it, a table stands high over it. */
const OVER: Partial<Record<Built['what'], number>> = { table: 0.35, workbench: 0.4, bench: 0.5, chair: 0.5, shelf: 0.6, 'drying rack': 0.15, bed: 0.6, storehouse: 0.45, 'bed of leaves': 0.55, 'garden bed': 0.5, fence: 0.35, own: 0.5, 'drawing board': 0.25, sign: 0.3 }
/** Where he stands and walks: in front of what he uses, not round a sign. */
const USED = new Set<Built['what']>(['table', 'workbench', 'bench', 'chair', 'shelf', 'box', 'drying rack', 'storehouse', 'garden bed', 'drawing board', 'bed of leaves', 'stone basin', 'latrine'])
export function patches(homes: Home[], things: Built[], fires: Fire[], loose: { x: number; z: number }[]): Patch[] {
  return [
    ...homes.map(h => {
      const side = h.kind === 'house', walls = side ? h.parts.flatMap(p => (p.what === 'floor' ? [[0, 0, 3.7, 3.5]] : boxes(p))) : [[0, -0.85, 2.1, 0.5]]
      return { ...h, r: 3.7, near: (u: number, v: number) => walls.reduce((n, [a, c, w, d]) => Math.max(n, 0.7 * (1 - soft(box(u - a!, v - c!, w!, d!), 0, 0.42))), 0), trod: (u: number, v: number) => (side ? spot(u, v, -0.5, HV + 0.95, 1.15, 1.35) : spot(u, v, 0, 0.15, 1.5, 1.35)) }
    }),
    ...things.map(b => { const D = design(b.what), dark = OVER[b.what] ?? 0.7, used = USED.has(b.what) ? 0.45 + 0.55 * done(b) : 0, all = b.what === 'garden bed'; return { x: b.x, z: b.z, turn: b.turn, r: Math.hypot(D.w, D.d) / 2 + 0.95, near: (u: number, v: number) => dark * (1 - soft(box(u, v, D.w * 0.9, D.d * 0.9), 0, 0.22)), trod: (u: number, v: number) => (used ? used * (all ? 1 - soft(box(u, v, D.w, D.d), 0.12, 0.55) : spot(u, v, 0, D.d / 2 + 0.22, D.w / 2 + 0.5, 0.85)) : 0) } }),
    ...fires.map(f => ({ x: f.x, z: f.z, turn: 0, r: 1.75, near: (u: number, v: number) => { const r = Math.hypot(u, v); return 0.4 * soft(r, 0.42, 0.62) * (1 - soft(r, 0.6, 0.95)) }, trod: (u: number, v: number) => { const r = Math.hypot(u, v); return soft(r, 0.35, 0.6) * (1 - soft(r, 0.7, 1.7)) } })),
    ...loose.map(h => ({ x: h.x, z: h.z, turn: 0, r: 0.6, near: (u: number, v: number) => 0.8 * (1 - soft(Math.hypot(u, v), 0.14, 0.42)), trod: () => 0 })),
  ]
}
/** How dark and how trodden the ground is at a point. */
export function groundAt(all: readonly Patch[], x: number, z: number): { near: number; trod: number } {
  let near = 0, free = 1
  for (const p of all) { if (Math.abs(p.x - x) > p.r || Math.abs(p.z - z) > p.r) continue; const [u, v] = local(p, x, z); near = Math.max(near, p.near(u, v)); free *= 1 - p.trod(u, v) }
  return { near, trod: Math.max(0, Math.min(1, (1 - free) * 1.5 - 0.5 * rough(x, z) * (free > 0.02 ? 1 : 0.4))) }
}
/** No grass grows here. */
export const worn = (all: readonly Patch[], x: number, z: number) => groundAt(all, x, z).trod > 0.42

const CELL = 0.17
export class Trod {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  #high = new Map<string, number>()
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      uniforms: { uYear: air.year, uHaze: air.haze }, vertexShader: 'attribute vec2 how;varying vec2 h;varying vec3 w;void main(){h=how;w=position;vec4 c=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*c;h*=1.-smoothstep(25.,70.,-c.z);}',
      fragmentShader: `uniform vec4 uYear;uniform vec3 uHaze;varying vec2 h;varying vec3 w;float a(vec2 p){p=fract(p*vec2(.1031,.1131));p+=dot(p,p.yx+33.3);return fract(p.x*p.y*91.7);}float n(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(a(i),a(i+vec2(1.,0.)),f.x),mix(a(i+vec2(0.,1.)),a(i+vec2(1.)),f.x),f.y);}
        void main(){float day=smoothstep(.03,.3,uHaze.g),g=n(w.xz*14.),k=n(w.xz*46.),t=smoothstep(.12,.7,h.y+.35*(g-.5))*(1.-.85*uYear.y)*(.25+.75*day);vec3 c=mix(vec3(1.),vec3(.86,.785,.745)*(.84+.22*k+.12*g),t);gl_FragColor=vec4(c*(1.-.62*h.x*(.6+.4*day)*(1.-.75*uYear.y)),1.);}`,
    }))
    this.mesh.layers.set(NO_MIRROR); this.mesh.renderOrder = -3; /* before water, smoke and flames: it must not make them dark */ this.mesh.visible = false; this.mesh.frustumCulled = false
  }
  /** The ground is another one. */
  again() { this.#high.clear() }
  lay(all: Patch[]) {
    const index = new Map<string, number>(), at: number[] = [], how: number[] = [], tri: number[] = [], seen = new Set<string>()
    const point = (i: number, j: number) => {
      const k = `${i},${j}`, had = index.get(k); if (had !== undefined) return had
      const x = i * CELL, z = j * CELL, { near, trod } = groundAt(all, x, z); let y = this.#high.get(k); if (y === undefined) this.#high.set(k, y = ground(x, z))
      at.push(x, y + 0.012, z); how.push(near, trod); index.set(k, at.length / 3 - 1); return at.length / 3 - 1
    }
    for (const p of all) for (let i = Math.floor((p.x - p.r) / CELL); i * CELL < p.x + p.r; i++) for (let j = Math.floor((p.z - p.r) / CELL); j * CELL < p.z + p.r; j++) {
      const k = `${i},${j}`; if (seen.has(k)) continue; seen.add(k)
      const q = [point(i, j), point(i + 1, j), point(i, j + 1), point(i + 1, j + 1)] as const
      if (q.some(n => how[2 * n]! + how[2 * n + 1]! > 0.02)) tri.push(q[0], q[2], q[1], q[1], q[2], q[3])
    }
    if (this.#high.size > 30000) this.#high.clear()
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('how', new THREE.Float32BufferAttribute(how, 2)); g.setIndex(tri)
    this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.visible = tri.length > 0
  }
}
