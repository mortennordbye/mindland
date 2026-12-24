import * as THREE from 'three'
import { inPot, standing, hash, type Fire } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { HOUR } from '../shared/clock.ts'
import { air } from './garden.ts'
import { Parts, turned, type Kind } from './parts.ts'
import { tool } from './goods.ts'

const MOST = 6 // fires with a flame at one time
export const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}'
export const FACING = 'varying vec2 u;void main(){u=uv;vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.);c.x+=position.x*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*c;}'

/** The fires that he made: wood and flames while they burn, warm ash after that, and the pot with its three sticks. */
export class Hearth {
  root = new THREE.Group()
  #m: Record<Kind, THREE.Material>
  #woods: THREE.Group[] = []
  #flames: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]
  #light = new THREE.PointLight(0xff7a2a, 0, 11, 1.5)
  #ember = new THREE.MeshBasicMaterial({ color: 0xff5a1c })
  #pot = new THREE.Group()
  #food: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  #steam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  #spoon = new THREE.Group()
  #key = ''
  /** The shadows must be drawn again. */
  changed = 0

  constructor(materials: Record<Kind, THREE.Material>) {
    this.#m = materials
    const g = new THREE.PlaneGeometry(1, 0.95, 1, 6).translate(0, 0.47, 0), m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: air.time }, vertexShader: FACING,
      fragmentShader: `varying vec2 u;uniform float t;${NOISE}
        void main(){float s=mod(t,600.),x=u.x*2.-1.,y=u.y,w=n(vec2(x*4.,y*4.-s*3.2))*.5+n(vec2(x*9.,y*7.-s*5.))*.5;
        float d=abs(x+(w-.5)*.9*y+sin(s*2.3)*.05*y)/(.78*(1.-y*.8)*smoothstep(-.12,.2,y)+.001),a=smoothstep(1.,.15,d)*smoothstep(.95,.3,y+(w-.5)*1.3);
        gl_FragColor=vec4(mix(vec3(1.,.22,.03),vec3(1.,.78,.35),smoothstep(.35,.95,a))*a*1.25,1.);}`,
    })
    this.#flames = Array.from({ length: MOST }, () => { const f = new THREE.Mesh(g, m); f.frustumCulled = false; f.visible = false; this.root.add(f); return f })
    // Three sticks, and a pot of clay that hangs over the fire.
    const o = new Parts(4)
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; o.pole([Math.cos(a) * 0.66, -0.05, Math.sin(a) * 0.66], [Math.cos(a) * -0.05, 1.42, Math.sin(a) * -0.05], 0.026) }
    o.plain(new THREE.CylinderGeometry(0.007, 0.007, 0.42, 6), 0x8a7438, [0, 1.13, 0]); o.plain(new THREE.TorusGeometry(0.17, 0.008, 6, 24, Math.PI), 0x8a7438, [0, 0.82, 0])
    o.plain(new THREE.LatheGeometry([[0, 0], [0.12, 0.01], [0.185, 0.07], [0.2, 0.15], [0.17, 0.22], [0.185, 0.24], [0.17, 0.24], [0.155, 0.22], [0.18, 0.15], [0.1, 0.03]].map(([x, y]) => new THREE.Vector2(x!, y!)), 26), 0x5a3322, [0, 0.6, 0])
    o.into(this.#pot, materials)
    this.#food = new THREE.Mesh(new THREE.CircleGeometry(0.165, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.35 })); this.#food.position.y = 0.79
    this.#steam = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.8), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: air.time }, vertexShader: FACING,
      fragmentShader: `varying vec2 u;uniform float t;${NOISE}void main(){float s=mod(t,600.),x=u.x*2.-1.,w=n(vec2(x*2.5,u.y*3.-s*.7))*.6+n(vec2(x*6.,u.y*7.-s*1.3))*.4,a=smoothstep(.35,.85,w)*smoothstep(1.,.1,abs(x)/(.35+.6*u.y))*smoothstep(0.,.15,u.y)*smoothstep(1.,.35,u.y);gl_FragColor=vec4(vec3(.93),a*.42);}`,
    }))
    this.#steam.position.y = 1.2
    const s = new Parts(6); s.branch(0.014, 0.95, [0, 0, 0.02], [2.3, 1.85, 1.4], [Math.PI / 2, 0, 0]); s.plain(new THREE.SphereGeometry(0.045, 12, 8), 0x9a7048); s.into(this.#spoon, materials)
    this.#pot.add(this.#food, this.#steam); this.root.add(this.#pot, this.#spoon, this.#light)
  }

  /** The wood of one fire. big: how many pieces of wood it still has. */
  #wood(f: Fire, big: number, y: number, built: State['built']) {
    const on = new THREE.Group(), o = new Parts(1), low = (x: number, z: number) => standing(built, f.x + x, f.z + z) - y
    on.position.set(f.x, y, f.z)
    o.begin({ id: f.id, craft: 0.6 }, new THREE.Matrix4())
    // The ash lies on the ground and follows it.
    const ash = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), a = ash.attributes.position!
    for (let i = 0; i < a.count; i++) { const x = a.getX(i) * (0.9 + 0.05 * Math.sin(i * 1.26)), z = a.getZ(i) * (0.9 + 0.05 * Math.sin(i * 1.26)); a.setXYZ(i, x, low(x, z) + 0.025 + 0.03 * Math.max(0, 1 - Math.hypot(x, z) * 3), z) }
    ash.computeVertexNormals(); o.plain(ash, big ? 0x1d1815 : 0x4a433c)
    for (let i = 0; i < 9; i++) { const t = i * 2.4, r = 0.34 + 0.1 * (i % 3); o.leaves(1, () => ({ p: [Math.cos(t) * r, low(Math.cos(t) * r, Math.sin(t) * r) + 0.035, Math.sin(t) * r], r: [0, t, 0], s: 0.09 }), [0x6c675f, 0x857f75], false) }
    const n = big ? 3 + Math.min(4, big) : 3, black: [number, number, number] = [0.2, 0.17, 0.15]
    for (let i = 0; i < n; i++) {
      const t = i * (6.283 / n) + 0.3, l = big ? 0.52 : 0.26, r = big ? 0.045 + 0.004 * big : 0.035
      if (big) o.pole([Math.cos(t) * l * 0.72, 0.02, Math.sin(t) * l * 0.72], [Math.cos(t) * -0.07, 0.36, Math.sin(t) * -0.07], r, i % 3 ? [0.75, 0.52, 0.38] : black)
      else o.pole([Math.cos(t) * 0.12, 0.05, Math.sin(t) * 0.12], [Math.cos(t + 0.9) * (0.12 + l), 0.05, Math.sin(t + 0.9) * (0.12 + l)], r, black)
    }
    o.into(on, this.#m)
    if (big) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14).rotateX(-Math.PI / 2), this.#ember); e.position.y = 0.075; on.add(e) }
    return on
  }

  update(s: State, now: number, t: number, night: boolean, eye: THREE.Vector3, paw: THREE.Object3D) {
    const own = new Set(s.burns?.map(b => b.fire)) // a thing that burns has flames of its own: wonders.ts
    const want = s.fires.map(f => { const left = (f.until - now) / HOUR; return { f, left, big: left > 0 ? Math.ceil(Math.min(4, left / 1.5)) : 0, y: standing(s.built, f.x, f.z) } }), wood = want.filter(w => !own.has(w.f.id))
    const key = wood.map(w => `${w.f.id}${w.big},${w.f.x.toFixed(2)},${w.y.toFixed(2)}`).join()
    if (key !== this.#key) {
      this.#key = key; this.changed++
      for (const w of this.#woods) { w.removeFromParent(); w.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }
      this.#woods = wood.map(w => { const on = this.#wood(w.f, w.big, w.y, s.built); this.root.add(on); return on })
    }
    const far = (w: { f: Fire }) => Math.hypot(w.f.x - eye.x, w.f.z - eye.z), burns = want.filter(w => w.left > 0).sort((a, b) => far(a) - far(b))
    this.#flames.forEach((m, i) => {
      const w = burns[i]
      m.visible = !!w && !own.has(w.f.id)
      if (w) { m.position.set(w.f.x, w.y + 0.06, w.f.z); m.scale.setScalar((0.55 + 0.5 * Math.min(1, w.left / 4)) * Math.min(1, 0.25 + w.left * 2)) }
    })
    const near = burns[0] // one light is enough: the nearest fire has it
    this.#light.intensity = near ? ((night ? 20 : 6) + 3 * Math.sin(t * 9) * Math.sin(t * 5.3)) * Math.min(1, (own.has(near.f.id) ? 0.05 : 0.4) + near.left / 3) : 0
    if (near) this.#light.position.set(near.f.x, near.y + 0.75, near.f.z)

    const a = s.activity, cooks = a.kind === 'try' && a.then.dish ? a.then.dish : null, dish = cooks ?? inPot(s.pot, now)
    this.#pot.visible = !!dish && dish.x !== undefined
    this.#spoon.visible = !!cooks
    if (dish && dish.x !== undefined && dish.z !== undefined) {
      const y = standing(s.built, dish.x, dish.z)
      this.#pot.position.set(dish.x, y, dish.z)
      this.#food.material.color.setHSL(0.03 + (hash(dish.key) % 100) / 700, 0.55, 0.36)
      this.#steam.visible = !!cooks || burns.some(w => w.f.x === dish.x && w.f.z === dish.z)
      if (cooks) { this.#spoon.position.set(dish.x + Math.cos(t * 2.4) * 0.09, y + 0.77, dish.z + Math.sin(t * 2.4) * 0.09); this.#spoon.lookAt(paw.getWorldPosition(new THREE.Vector3())) }
    }
  }
}
/** What he holds while he works, as a thing for the paw. Its handle goes along z. */
export function inPaw(what: string, materials: Record<Kind, THREE.Material>) {
  const o = new Parts(3), g = new THREE.Group()
  if (what === 'pen') o.plain(new THREE.CylinderGeometry(0.009, 0.006, 0.12, 7), 0x1c1816, [0, 0.03, 0])
  else tool(o, what, turned([0, 0, what === 'stone axe' ? -0.12 : what === 'stone' ? 0 : -0.45], [Math.PI / 2, 0, 0]))
  o.into(g, materials); g.visible = false
  return g
}
