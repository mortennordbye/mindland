import * as THREE from 'three'
import { ground, numbers, treesNear } from '../shared/land.ts'
import { terrain, type Tree } from '../shared/terrain.ts'
import { snowfall, yearAt } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { material, NO_MIRROR, UNDER, underAir } from './air.ts'

let seed = 5
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const LYING = 1500, AIR = 70, UNDER_ONE = 120 // leaves under one tree at most
/** How far the leaves of a tree reach. */
const wide = (t: Tree) => (t.model === 'birch' || t.model === 'rowan' ? 0.3 * t.size : t.model === 'olive' ? 2.4 * t.size : t.model === 'great' ? 7.5 : 7 * t.size)

/** What comes down with the seasons: leaves in autumn, on the grass and in the air, and snow in winter. */
export class Falling {
  #leaves: THREE.InstancedMesh
  #flying: THREE.InstancedMesh
  #snow: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.05, 0.028, 0.008, 0, 0, 0, 0.05, 0, 0, -0.05, 0, 0, 0.05, -0.028, 0.008, 0], 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    const c = new THREE.Color(), colours = [0xd9a02c, 0xc9702a, 0xa8402a, 0xb8862f, 0x8a5a30]
    const many = (n: number, m: THREE.Material) => { const a = new THREE.InstancedMesh(g.clone(), m, n); a.frustumCulled = false; a.receiveShadow = true; a.layers.set(NO_MIRROR); scene.add(a); return a }
    this.#leaves = many(LYING, material({ side: THREE.DoubleSide, roughness: 0.9 }))
    for (let i = 0; i < LYING; i++) this.#leaves.setColorAt(i, c.set(colours[i % 5]!))
    // A leaf in the air turns and swings from its tree to the ground, and then the next one falls.
    this.#flying = many(AIR, material({ side: THREE.DoubleSide, roughness: 0.9 }, {
      vhead: 'attribute vec4 aFall;', through: 0.5,
      vbody: `float fk=fract(uTime*aFall.w+aFall.z),fa=fk*26.+aFall.z*9.;transformed=vec3(transformed.x*cos(fa)-transformed.z*sin(fa),transformed.y+transformed.x*sin(fa*1.3)*.9,transformed.x*sin(fa)+transformed.z*cos(fa));
        transformed+=vec3(sin(fk*19.+aFall.z*30.)*.35+fk*fk*1.6,(1.-fk)*aFall.y,cos(fk*15.+aFall.z*20.)*.35);`,
    }))
    const fall = new Float32Array(AIR * 4)
    for (let i = 0; i < AIR; i++) { const h = 3.2 + rnd() * 2; fall.set([0, h, rnd(), 0.75 / h * (0.7 + 0.6 * rnd())], i * 4); this.#flying.setColorAt(i, c.set(colours[i % 5]!)) }
    this.#flying.geometry.setAttribute('aFall', new THREE.InstancedBufferAttribute(fall, 4))

    const n = 3200, p = new Float32Array(n * 3)
    for (let i = 0; i < p.length; i++) p[i] = rnd() * 16
    const s = new THREE.BufferGeometry()
    s.setAttribute('position', new THREE.BufferAttribute(p, 3))
    this.#snow = new THREE.Points(s, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Vector3() }, z: { value: 1 }, ...underAir },
      vertexShader: `uniform float t,k,z;uniform vec3 c;${UNDER}varying float a;void main(){vec3 p=position;float some=step(fract(p.x*7.3+p.z*3.1),k);
        p.x+=sin(t*.7+p.y*2.)*.25+t*.18;p.z+=cos(t*.5+p.x)*.2;p.xz=mod(p.xz-c.xz+8.,16.)-8.+c.xz;p.y=mod(p.y-t*.85,10.)+c.y-4.;
        float under_=step(fract(p.x*3.1+p.y*5.7),under(p,.12)),d=distance(p,c);
        a=some*(1.-under_)*smoothstep(.5,1.5,d)*smoothstep(8.,6.,d);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=a>.01?z*.026/gl_Position.w:0.;}`,
      fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord-.5);if(a<.01||r>.5)discard;gl_FragColor=vec4(.93,.95,1.,a*.85*smoothstep(.5,.2,r));}',
    }))
    this.#snow.frustumCulled = false; this.#snow.layers.set(NO_MIRROR)
    scene.add(this.#snow)
  }

  /** Other trees stand here now. */
  again() { this.#at = [1e6, 0] }
  /** Leaves lie under the trees that are near, always at the same spots, and the ones in the air fall from these trees. */
  #move({ position: { x, z } }: THREE.Camera) {
    if (Math.hypot(x - this.#at[0]!, z - this.#at[1]!) < 6) return
    this.#at = [x, z]
    const far = (t: Tree) => Math.hypot(t.x - x, t.z - z), near = treesNear(x, z, 30).filter(t => t.model !== 'pine' && t.model !== 'dead').sort((a, b) => far(a) - far(b)).slice(0, 16), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()
    this.#flying.count = near.length ? AIR : 0
    for (let i = 0; i < this.#flying.count; i++) { const t = near[i % near.length]!, a = rnd() * 6.283, r = wide(t) * Math.sqrt(rnd()) + 0.4, p = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r] as const; this.#flying.setMatrixAt(i, M.makeTranslation(p[0], ground(...p) + 0.05, p[1])) }
    this.#flying.instanceMatrix.needsUpdate = true
    // One leaf of each tree after the other, so that fewer of them are fewer under each tree.
    const luck = near.map(t => numbers(1 + Math.floor(terrain().chance(Math.round(t.x * 100), Math.round(t.z * 100), 430) * 2e9)).rnd), most = Math.min(UNDER_ONE, Math.floor(LYING / Math.max(1, near.length)))
    let n = 0
    for (let k = 0; k < most; k++) near.forEach((t, i) => {
      const rnd = luck[i]!, a = rnd() * 6.283, r = wide(t) * Math.sqrt(rnd()) + 0.4, up = rnd(), turn = rnd() * 6.3, size = 0.9 + rnd() * 0.7, px = t.x + Math.cos(a) * r, pz = t.z + Math.sin(a) * r, y = ground(px, pz)
      if (y > -0.45) this.#leaves.setMatrixAt(n++, M.compose(P.set(px, y + 0.025 + 0.06 * up, pz), Q.setFromEuler(E.set(up - 0.5, turn, size - 1.25)), S.setScalar(size)))
    })
    this.#lying = n
    this.#leaves.instanceMatrix.needsUpdate = true
  }
  #lying = 0
  #at = [1e6, 0]

  update(s: State, now: number, camera: THREE.Camera, pixels: number) {
    const y = yearAt(now, s), snow = snowfall(now, s)
    this.#move(camera)
    this.#leaves.count = Math.round(this.#lying * Math.min(1, y.fall * 1.6 * (1.15 - y.leaves)) * (1 - 0.9 * y.snow))
    this.#leaves.visible = this.#leaves.count > 0
    this.#flying.visible = y.fall > 0.3 && y.leaves > 0.1 && y.leaves < 0.99
    this.#snow.visible = snow > 0.02
    const u = this.#snow.material.uniforms
    u.t!.value = (now / 1000) % 10000; u.k!.value = Math.min(1, snow * 1.3); u.c!.value.copy(camera.position); u.z!.value = pixels * camera.projectionMatrix.elements[5]!
  }
}
