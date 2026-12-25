/** Small things in the air that only the picture has: dust and pollen in the light, insects over the grass and the water, fireflies, drops that jump up from the ground, birds far up, and mist that lies low over the water.
 *  He is never told of them and his own eyes get only the fireflies. The graphics card moves them, and each kind is one drawing call. */
import * as THREE from 'three'
import { HOUR } from '../shared/clock.ts'
import { WATER } from '../shared/land.ts'
import { terrain } from '../shared/terrain.ts'
import { chance } from '../shared/weather.ts'
import { air, NO_MIRROR, UNDER, underAir } from './garden.ts'
import { relief, RELIEF } from './relief.ts'
import { clouds } from './sky.ts'

/** What the air is like now. sun: its height in degrees. grey: how much the clouds hide it. */
export type Weather = { sun: number; grey: number; rain: number; snow: number; mist: number; warm: number; wind: number }
/** The visitor wants few things that move. */
export const calm: { matches: boolean } = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
const between = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
/** How much there is of each kind, 0 to 1. All of it follows the weather, the season and the time that the world really has. */
export function aloft(w: Weather) {
  const dry = 1 - Math.min(1, w.rain * 6 + w.snow * 6), day = between(-1, 6, w.sun), clear = dry * (1 - w.grey)
  return {
    dust: clear * day * between(-3, 4, w.warm), midges: dry * between(-4, 3, w.sun) * between(0, 4, w.warm) * (1 - 0.8 * w.wind),
    fireflies: clear * between(3, -2, w.sun) * between(-4, 0, w.warm), splash: w.rain, mist: w.mist * dry,
    birds: dry * between(1, 8, w.sun) * between(-6, -1, w.warm) * (1 - w.mist),
  }
}
/** The seconds for all that blinks, moves fast or glitters. The past can run 60 times as fast: then these go on with the clock on the wall, and fast says so. now: the time that is shown, real: the clock on the wall, both in ms. all: a picture of its own, that shows its own time. */
export type Beat = { now: number; real: number; sec: number; fast: boolean }
export function beat(was: Beat | undefined, now: number, real: number, all = false): Beat {
  if (!was || all) return { now, real, sec: now / 1000, fast: false }
  const gone = Math.abs(now - was.now), gap = Math.max(0, real - was.real)
  return { now, real, sec: was.sec + Math.min(gone, gap) / 1000, fast: gone < 60_000 && gone > 5 * Math.max(4, gap) } // more than a minute at once is a jump
}
const FLOCK = 13, PASS = HOUR / 4 // birds in it, and the time from one flock to the next, if one comes
/** Where a flock is far up in the sky, seen from a spot: the way that it goes, metres beside the spot, and how far it is. Not one in each part of an hour. */
export function flockAt(now: number): { way: number; side: number; along: number; high: number } | null {
  const n = Math.floor(now / PASS), at = (now - n * PASS) / 1000, start = chance(n, 61) * (PASS / 1000 - 70)
  if (chance(n, 60) > 0.6 || at < start || at > start + 70) return null
  return { way: chance(n, 62) * 6.283, side: (chance(n, 63) - 0.5) * 240, along: (at - start - 35) * 8.5, high: 62 + 45 * chance(n, 64) }
}

const MOTE = `uniform float uT,uMuch,uSize;uniform vec3 uEye;varying float a;varying vec3 vC;`
type Points = THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
type Quads = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>

export class Aloft {
  #u = { uT: { value: 0 }, uSize: { value: 1 }, uEye: air.eye }
  #dust: Points; #midges: Points; #fly: Points; #splash: Points; #birds: Points; #mist: Quads
  #at = [1e6, 0]

  /** rich: a strong computer gets more of each kind. */
  constructor(scene: THREE.Scene, rich: boolean) {
    let seed = 91
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const points = (n: number, vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}): Points => {
      const p = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < p.length; i++) p[i] = rnd()
      g.setAttribute('position', new THREE.BufferAttribute(p, 3))
      const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...more, vertexShader: MOTE + vertexShader, fragmentShader: `varying float a;varying vec3 vC;${fragmentShader}`, uniforms: { ...this.#u, uMuch: { value: 0 }, uTo: air.to, uGlow: air.glow, uHaze: air.haze, ...relief, ...underAir, uFlock: { value: new THREE.Vector4() } } }))
      o.frustumCulled = false; o.visible = false; o.layers.set(NO_MIRROR); o.renderOrder = 4; scene.add(o)
      return o
    }
    const add = { blending: THREE.AdditiveBlending }, round = 'float r=length(gl_PointCoord-.5)*2.;if(a<.004||r>1.)discard;'
    const ring = (from: string, wide: string) => `mod(${from}-uEye.xz+${wide}*.5,${wide})-${wide}*.5+uEye.xz` // the same ones again in the next square
    // Dust and pollen: one sees them where one looks towards the light.
    this.#dust = points(rich ? 420 : 170, `uniform vec3 uTo,uGlow;${UNDER}void main(){vec3 q=position*vec3(15.,6.,15.);float h=fract(position.x*91.+position.z*57.);q.xz+=vec2(uT*.11+sin(uT*.31+h*40.)*.5,cos(uT*.23+h*70.)*.5);q.xz=${ring('q.xz', '15.')};
      q.y=mod(q.y+uT*(.05-.09*h)+sin(uT*.4+h*30.)*.2-uEye.y+3.,6.)-3.+uEye.y;float d=distance(q,uEye),s=max(dot(normalize(q-uEye),uTo),0.);
      a=uMuch*step(h,.4+.6*uMuch)*(.07+.75*s*s*s)*smoothstep(.8,2.2,d)*smoothstep(7.5,4.5,d)*(.6+.4*sin(uT*1.3+h*90.))*(1.-under(q,.2));vC=mix(uGlow,vec3(dot(uGlow,vec3(.33))),.25)*1.5;
      gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);gl_PointSize=a>.004?clamp(uSize*(.007+.012*h*h)/gl_Position.w,1.5,9.):0.;}`, `void main(){${round}gl_FragColor=vec4(vC*a*(1.-r*r),1.);}`, add)
    // Small insects dance in clouds of their own, over the grass and over the water.
    this.#midges = points(rich ? 260 : 120, `uniform vec3 uTo,uGlow;${RELIEF}void main(){float n=floor(position.x*9.),h=fract(n*.618),h2=fract(n*.377+.2),k=position.y;vec2 c=vec2(h,h2)*34.+vec2(sin(uT*.05+n)*1.5,cos(uT*.04+n*2.)*1.5);c=${ring('c', '34.')};
      vec2 g=relief(c);vec3 q=vec3(c.x,max(g.x,g.y)+.9+.5*h2,c.y);float t=uT*(1.1+k)+position.z*40.;q+=vec3(sin(t*2.3+k*50.)*.34,sin(t*3.1+k*20.)*.3+.1*sin(t*7.),cos(t*1.9+k*31.)*.34);
      float d=distance(q,uEye),s=max(dot(normalize(q-uEye),uTo),0.);a=uMuch*known(c)*step(h2,.35+.65*uMuch)*smoothstep(1.2,2.5,d)*smoothstep(17.,11.,d);vC=mix(vec3(.05,.045,.04),uGlow*1.6+uGlow.ggg*.1,.18+.82*s*s);
      gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);gl_PointSize=a>.004?clamp(uSize*.011/gl_Position.w,1.3,4.):0.;}`, `void main(){${round}gl_FragColor=vec4(vC,a*.75*(1.-r*.6));}`)
    // Fireflies: a small warm point with a soft light round it. Each one shines and goes out in its own time.
    this.#fly = points(rich ? 130 : 80, `${RELIEF}void main(){float h=fract(position.x*37.+position.z*11.),k=h*6.283,t=uT;vec2 c=position.xz*24.;c+=vec2(sin(t*.2+k*9.),cos(t*.17+k*5.))*.9;c=${ring('c', '24.')};vec2 g=relief(c);
      vec3 q=vec3(c.x,mix(uEye.y-1.,max(g.x,g.y),known(c))+.35+1.1*position.y+.35*sin(t*.31+k*7.),c.y);float d=distance(q,uEye),b=max(0.,sin(t*(.6+.5*h)+k*3.));a=uMuch*step(h,.25+.75*uMuch)*b*b*smoothstep(1.,2.5,d)*smoothstep(12.,9.,d);vC=mix(vec3(1.,.78,.22),vec3(.72,1.,.3),h*.7);
      gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);gl_PointSize=a>.004?clamp(uSize*.17/gl_Position.w,5.,46.):0.;}`, `void main(){${round}float c=1.-r;gl_FragColor=vec4(vC*a*(pow(c,3.)*.42+smoothstep(.80,.93,c)*1.6),1.);}`, add)
    // A drop that hits the ground jumps up again.
    this.#splash = points(rich ? 700 : 300, `${RELIEF}${UNDER}void main(){float h=fract(position.x*71.+position.z*17.),t=uT*(2.6+h)+h*9.,n=floor(t),k=t-n;vec2 c=fract(position.xz+vec2(n*.37,n*.61)*fract(position.y*13.))*13.;c=${ring('c', '13.')};vec2 g=relief(c);
      vec3 q=vec3(c.x,max(g.x,g.y)+.012,c.y);float d=distance(q,uEye);a=known(c)*step(position.y,uMuch)*(1.-k)*smoothstep(.5,1.5,d)*smoothstep(6.8,4.5,d);if(a>.004)a*=1.-step(.5,under(q+vec3(0.,.3,0.),.12));vC=vec3(k,g.y>g.x?1.:0.,h);
      gl_Position=projectionMatrix*viewMatrix*vec4(q+vec3(0.,.03,0.),1.);gl_PointSize=a>.004?clamp(uSize*(.05+.05*k)/gl_Position.w,2.,26.):0.;}`, `uniform vec3 uHaze;void main(){if(a<.004)discard;vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;float k=vC.x,up=.0;for(int i=0;i<4;i++){float x=(float(i)-1.5)*.42*(.35+k),y=-.7+1.5*k*(1.-k)*(1.6+.5*sin(float(i)*4.+vC.z*20.));up+=smoothstep(.2,.05,length(p-vec2(x,y)));}
      gl_FragColor=vec4(uHaze*1.25+.12,min(1.,up)*a*.75);}`)
    // Birds far up, in a loose line. Two wings that beat, dark before the sky.
    this.#birds = points(FLOCK, `uniform vec4 uFlock;uniform vec3 uHaze;void main(){float i=floor(position.x*999.),h=position.y,r=position.z;vec2 w=vec2(sin(uFlock.x),cos(uFlock.x));float s=(h-.5)*2.;vec3 q=vec3(uEye.x+w.y*uFlock.y+w.x*uFlock.z,uFlock.w,uEye.z-w.x*uFlock.y+w.y*uFlock.z);
      q+=vec3(w.y,0.,-w.x)*s*20.-vec3(w.x,0.,w.y)*(abs(s)*17.+r*5.)+vec3(0.,sin(uT*.5+h*20.)*1.2+r*4.,0.);a=uMuch*smoothstep(290.,210.,distance(q.xz,uEye.xz));vC=vec3(sin(uT*(6.+2.*r)+h*30.)*(sin(uT*.6+r*20.)>.55?.15:1.),0.,0.);
      gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);gl_PointSize=a>.004?clamp(uSize*1.5/gl_Position.w,4.,26.):0.;}`, `uniform vec3 uHaze;void main(){vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;float x=abs(p.x),y=vC.x*.5*x-x*x*.25*(1.+vC.x)+.08,k=smoothstep(.16,.04,abs(p.y-y)*(1.+x))*smoothstep(1.,.85,x);k=max(k,smoothstep(.2,.12,length(p*vec2(1.,1.3)-vec2(0.,.04))));if(k*a<.02)discard;gl_FragColor=vec4(uHaze*.16,k*a*.85);
      #include <colorspace_fragment>
      }`)
    this.#mist = this.#quads(scene, rich ? 34 : 16, `attribute vec4 aAt;attribute vec2 aHow;varying vec2 u;varying float f;void main(){vec3 b=aAt.xyz;b.xz+=vec2(sin(uT*.05+aHow.y*40.),cos(uT*.04+aHow.y*60.))*1.6;vec2 w=normalize(uEye.xz-b.xz);b+=vec3(w.y,0.,-w.x)*(uv.x-.5)*aAt.w;b.y+=(uv.y-.12)*aHow.x;float d=distance(b,uEye);
      f=uMuch*smoothstep(3.,9.,d)*smoothstep(75.,45.,d);u=uv;u.x+=floor(aHow.y*9.);gl_Position=f>.004?projectionMatrix*viewMatrix*vec4(b,1.):vec4(2.,2.,2.,1.);}`, `uniform sampler2D uHeaps;uniform vec3 uHaze,uGlow;uniform float uT;varying vec2 u;varying float f;void main(){float x=fract(u.x),n=texture2D(uHeaps,vec2(u.x*.31+uT*.004,u.y*.12-uT*.002)).r;
      float a=smoothstep(.36,.68,n)*smoothstep(0.,.3,x)*smoothstep(1.,.7,x)*smoothstep(0.,.16,u.y)*smoothstep(1.,.2,u.y);gl_FragColor=vec4(uHaze*1.16+uGlow*.05,a*f*.62);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`)
  }

  #quads(scene: THREE.Scene, n: number, vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}): Quads {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2])
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); g.instanceCount = 0
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...more, vertexShader: `uniform float uT,uMuch;uniform vec3 uEye;${vertexShader}`, fragmentShader, uniforms: { ...this.#u, uMuch: { value: 0 }, uTo: air.to, uGlow: air.glow, uHaze: air.haze, uHeaps: clouds.uHeaps } }))
    o.frustumCulled = false; o.visible = false; o.layers.set(NO_MIRROR); o.renderOrder = 3; o.userData.most = n; scene.add(o)
    return o
  }
  #fill(o: Quads, all: [x: number, y: number, z: number, wide: number, long: number, own: number][]) {
    const a = o.geometry.attributes.aAt!, b = o.geometry.attributes.aHow!, n = Math.min(all.length, o.userData.most as number)
    for (let i = 0; i < n; i++) { const [x, y, z, w, l, s] = all[i]!; a.setXYZW(i, x, y, z, w); b.setXY(i, l, s) }
    a.needsUpdate = b.needsUpdate = true; o.geometry.instanceCount = n
  }
  /** The mist lies on the water, always at the same spots. */
  #move(x: number, z: number, wet: () => Iterable<readonly [number, number]>) {
    if (Math.hypot(x - this.#at[0]!, z - this.#at[1]!) < 5) return
    this.#at = [x, z]
    const T = terrain(), own = (a: number, b: number, salt: number) => T.chance(Math.round(a * 100), Math.round(b * 100), salt)
    const lies: [number, number, number, number, number, number][] = []
    for (const [a, b] of wet()) if (own(a, b, 530) < 0.16) lies.push([a, WATER, b, 8 + 7 * own(a, b, 531), 1.1 + 1.3 * own(a, b, 532), own(a, b, 533)])
    this.#fill(this.#mist, lies.sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z)))
  }

  /** sec: seconds that really go by, so that nothing blinks when the past runs fast. wet: spots of water near the camera. pixels: half the height of the picture. his: the picture is for his own eyes, and has only the fireflies. */
  update(w: Weather, now: number, sec: number, camera: THREE.Camera, pixels: number, wet: () => Iterable<readonly [number, number]>, his: boolean) {
    const k = aloft(w), still = his || calm.matches, show = (o: Points | Quads, much: number, moves = true) => { o.visible = much > 0.03 && !(moves ? still : his); o.material.uniforms.uMuch!.value = much }
    this.#u.uT.value = calm.matches ? 0 : sec % 5000; this.#u.uSize.value = pixels * camera.projectionMatrix.elements[5]!
    show(this.#dust, k.dust); show(this.#midges, k.midges); this.#fly.visible = k.fireflies > 0.03; this.#fly.material.uniforms.uMuch!.value = k.fireflies; show(this.#splash, k.splash > 0.02 ? k.splash : 0); show(this.#mist, k.mist, false)
    if (this.#mist.visible) this.#move(camera.position.x, camera.position.z, wet)
    const f = k.birds > 0.03 && !still ? flockAt(now) : null
    show(this.#birds, f ? k.birds : 0)
    if (f) this.#birds.material.uniforms.uFlock!.value.set(f.way, f.side, f.along, f.high)
  }
}
