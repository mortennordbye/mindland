/** What the hand of the owner leaves, as one sees it: a thing that burns with its smoke, leaves over something, and a star that falls. The rules are in src/shared/hand.ts. */
import * as THREE from 'three'
import { HOUR } from '../shared/clock.ts'
import type { Hid } from '../shared/hand.ts'
import { design, hash, homesOf, standing, type Built } from '../shared/made.ts'
import { sunAt, wind } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { air } from './garden.ts'
import { LEAF } from './goods.ts'
import { FACING, NOISE } from './hearth.ts'
import { lying, Parts, type Kind } from './parts.ts'

const EACH = 4, MOST = 4 // flames of one thing, and things that burn at one time
type Look = { t: { value: number }; heat: { value: number }; day: { value: number }; wind: { value: number }; seed: { value: number } }
type Quad = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>

/** Points over a thing where flames stand: along its length, and higher up the more it burns. */
export function flames(b: Built | undefined, at: { x: number; z: number }, built: Built[]): [x: number, up: number, z: number][] {
  if (!b) return [[at.x, 0.04, at.z], [at.x + 0.16, 0.1, at.z + 0.08], [at.x - 0.15, 0.08, at.z - 0.1], [at.x + 0.02, 0.2, at.z - 0.04]]
  const D = design(b.what), home = b.site && homesOf(built).find(h => h.id === b.site), side = b.side === 'left' || b.side === 'right', long = home ? (b.what === 'post' ? 0.1 : home.kind === 'shelter' ? 1.5 : b.what === 'door' ? 0.6 : 2.4) : Math.max(D.w, D.d) * 0.7
  const along = b.turn + (home ? (side ? Math.PI / 2 : 0) : D.d > D.w ? Math.PI / 2 : 0), up = home ? (b.what === 'roof' ? [1.7, 1.9, 2.2, 1.8] : b.what === 'cover' ? [0.1, 0.35, 0.7, 0.9] : [0.05, 0.3, 0.7, 1.1]) : [0.02, (D.surface ?? D.seat ?? 0.3) * 0.5, D.surface ?? D.seat ?? 0.25, (D.surface ?? D.seat ?? 0.3) * 0.7]
  return [0, 0.38, -0.36, 0.12].map((k, i) => [at.x + Math.cos(along) * long * k, up[i]!, at.z - Math.sin(along) * long * k])
}

export class Wonders {
  #root = new THREE.Group()
  #flames: Quad[] = []
  #smoke: Quad[] = []
  #star: Quad
  #leaves = new Map<string, THREE.Group>()
  #m: Record<Kind, THREE.Material>
  /** The shadows must be drawn again. */
  changed = 0

  constructor(scene: THREE.Scene, materials: Record<Kind, THREE.Material>) {
    this.#m = materials
    scene.add(this.#root)
    const own = (): Look => ({ t: air.time, heat: { value: 0 }, day: { value: 1 }, wind: { value: 0 }, seed: { value: 0 } }), quad = (g: THREE.BufferGeometry, m: Omit<THREE.ShaderMaterialParameters, 'uniforms'>): Quad => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: own(), ...m })); o.frustumCulled = false; o.visible = false; o.renderOrder = 5; this.#root.add(o); return o }
    const flame = new THREE.PlaneGeometry(1, 1.15, 1, 6).translate(0, 0.55, 0), smoke = new THREE.PlaneGeometry(2.6, 5.2, 1, 10).translate(0, 2.5, 0)
    for (let i = 0; i < EACH * MOST; i++) this.#flames.push(quad(flame, {
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: FACING, // light over the dark, and by day it still covers what is behind it
      fragmentShader: `varying vec2 u;uniform float t,seed,heat;${NOISE}
        void main(){float s=mod(t,600.)*1.15+seed*17.,y=u.y,x=(u.x*2.-1.)*1.25+(n(vec2(y*2.2-s*1.3,seed*31.))-.5)*.9*y;
        float w=n(vec2(x*3.2+seed*9.,y*2.6-s*2.4))*.6+n(vec2(x*7.5,y*6.-s*4.4))*.4,tongue=.62+.38*cos(x*8.5+seed*20.+sin(s*1.7)*.8);
        float body=1.-abs(x)*(1.25+1.5*(1.-smoothstep(0.,.3,y))+1.1*y)-y*(1.5-.6*tongue)+(w-.5)*1.3*smoothstep(0.,.35,y),a=smoothstep(.04,.45,body)*smoothstep(1.,.75,abs(u.x*2.-1.))*smoothstep(-.02,.16,y-.45*x*x-.05*w)*smoothstep(1.,.8,y);
        vec3 c=mix(vec3(.78,.1,.012),vec3(1.,.4,.05),smoothstep(.08,.5,body));c=mix(c,vec3(1.,.8,.36),smoothstep(.5,1.,body)*(1.-.5*y));
        gl_FragColor=vec4(c*a*(.85+.25*heat),a*.62);}`,
    }))
    // Thick and grey at the thing, thin and pale above, and the wind bends it.
    for (let i = 0; i < MOST; i++) this.#smoke.push(quad(smoke, {
      vertexShader: 'varying vec2 u;uniform float wind;void main(){u=uv;vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.);c.x+=position.x*length(modelMatrix[0].xyz)+wind*2.6*uv.y*uv.y;gl_Position=projectionMatrix*c;}',
      fragmentShader: `varying vec2 u;uniform float t,heat,day,seed;${NOISE}
        void main(){float s=mod(t,600.)+seed*11.,y=u.y,x=(u.x*2.-1.)+sin(y*4.-s*.6)*.12*y,w=n(vec2(x*2.2+seed*5.,y*4.2-s*.62))*.55+n(vec2(x*5.,y*9.-s*1.1))*.3+n(vec2(x*11.,y*17.-s*1.7))*.15;
        float a=smoothstep(.24,.66,w)*smoothstep(1.,.05,abs(x)/(.16+.66*y))*smoothstep(0.,.07,y)*smoothstep(1.,.3,y);
        vec3 c=mix(vec3(.2,.19,.185),vec3(.6,.61,.62),smoothstep(0.,.6,y)+.25*(w-.5))*day+vec3(.5,.2,.06)*heat*smoothstep(.22,0.,y);
        gl_FragColor=vec4(c,a*(.55+.35*min(1.,heat*2.)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([1, 0, 1, 1, 0, 0, 0, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2])
    this.#star = quad(g, { blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float heat;void main(){float a=pow(u.x,2.2)*smoothstep(1.,.985,u.x)*smoothstep(1.,0.,abs(u.y*2.-1.)/(.25+.75*u.x)/sqrt(max(.001,min(1.,(1.-u.x)*28.))));gl_FragColor=vec4(mix(vec3(.55,.7,1.),vec3(1.,.97,.9),u.x)*a*heat*1.6,1.);}' })
  }

  /** Leaves in a low heap, with a shape that belongs to this place. */
  #pile(h: Hid, built: Built[]) {
    const on = new THREE.Group(), o = new Parts(1)
    o.begin({ id: `${h.id}${h.x.toFixed(1)}`, craft: 1 }, new THREE.Matrix4())
    o.leaves(70, i => { const a = i * 2.4, r = 0.46 * Math.sqrt((i + 0.5) / 70), y = 0.2 * (1 - (r / 0.5) ** 2); return { p: [Math.cos(a) * r, y + o.rr(0, 0.05), Math.sin(a) * r], r: [o.rr(-0.6, 0.6), o.rr(0, 6.2), o.rr(-0.6, 0.6)], s: o.rr(0.13, 0.2) } }, LEAF, false)
    o.into(on, this.#m)
    on.position.set(h.x, standing(built, h.x, h.z), h.z); on.quaternion.copy(lying(built, h.x, h.z, 0, 0.3))
    return on
  }

  update(s: State, now: number, camera: THREE.Camera) {
    const all = s.burns ?? [], e = all.length ? sunAt(now, s).elevation : 0, day = Math.min(1, Math.max(0.07, (e + 5) / 16)), blows = all.length ? wind(now, s) : 0
    for (let i = 0; i < MOST; i++) {
      const b = all[i], f = b && s.fires.find(f => f.id === b.fire), on = !!f && f.until > now, smoke = this.#smoke[i]!
      smoke.visible = on
      const what = on && b!.list === 'built' ? s.built.find(o => o.id === b!.of) : undefined, spots = on ? flames(what, f!, s.built) : [], y = on ? standing(s.built, f!.x, f!.z) : 0
      // Between two news the fire grows on by itself.
      const heat = on ? Math.min(1, b!.heat + ((now - b!.at) / HOUR) * 1.5) * Math.min(1, ((f!.until - now) / HOUR) * 10) : 0
      if (on) { smoke.position.set(f!.x, y + 0.15 + (what?.what === 'roof' ? 1.7 : 0), f!.z); smoke.scale.setScalar(0.55 + 0.6 * heat); Object.assign(smoke.material.uniforms.heat!, { value: heat }); smoke.material.uniforms.day!.value = day; smoke.material.uniforms.wind!.value = blows; smoke.material.uniforms.seed!.value = (hash(b!.fire) % 97) / 97 }
      for (let k = 0; k < EACH; k++) {
        const m = this.#flames[i * EACH + k]!, p = spots[k], size = heat * 1.5 - k * 0.3
        m.visible = !!p && size > 0
        if (!m.visible) continue
        m.position.set(p![0], y + p![1], p![2]); m.scale.setScalar(Math.min(1.15, 0.2 + 0.85 * size)); m.material.uniforms.seed!.value = k * 0.37 + i * 0.21; m.material.uniforms.heat!.value = heat
      }
    }
    const star = s.sky?.find(o => o.kind === 'star' && now > o.from && now < o.until)
    this.#star.visible = !!star
    if (star) this.#falls(star.from, (now - star.from) / (star.until - star.from), camera)
    const hid = s.hid ?? [], key = (h: Hid) => `${h.id} ${h.x.toFixed(2)},${h.z.toFixed(2)}`
    if (hid.length || this.#leaves.size) {
      for (const h of hid) if (!this.#leaves.has(key(h))) { const g = this.#pile(h, s.built); this.#leaves.set(key(h), g); this.#root.add(g); this.changed++ }
      for (const [k, g] of this.#leaves) if (!hid.some(h => key(h) === k)) { g.removeFromParent(); g.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }); this.#leaves.delete(k); this.changed++ }
    }
  }
  #falls(from: number, k: number, camera: THREE.Camera) {
    const a = (Math.floor(from / 1000) % 628) / 100, way = Math.floor(from / 1000) % 2 ? 1 : -1, c = camera.position
    const at = (k: number) => { const az = a + way * 0.65 * k, el = 0.62 - 0.36 * k; return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(300).add(c) }
    const head = at(k), tail = at(Math.max(0, k - 0.24)), side = head.clone().sub(tail).cross(head.clone().sub(c)).normalize().multiplyScalar(0.75), p = this.#star.geometry.attributes.position!
    for (const [i, v] of [head.clone().add(side), head.clone().sub(side), tail.clone().add(side), tail.clone().sub(side)].entries()) p.setXYZ(i, v.x, v.y, v.z)
    p.needsUpdate = true
    this.#star.material.uniforms.heat!.value = Math.min(1, k * 8, (1 - k) * 3)
  }
}
