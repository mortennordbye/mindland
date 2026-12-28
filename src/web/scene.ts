import * as THREE from 'three'
import { isCup } from '../shared/cup.ts'
import { inCup } from './cup.ts'
import { showBeds } from '../shared/outcrops.ts'
import { ground } from '../shared/land.ts'
import { frost, mist, moonAt, moonLight, moonPhase, rainAt, rainbow, snowfall, sunAt, wind, yearAt } from '../shared/seasons.ts'
import { isFruit } from '../shared/finds.ts'
import { design, standing } from '../shared/made.ts'
import { placeAt } from '../shared/store.ts'
import { doneNow } from './made.ts'
import { beingAt, BODY, KINDS, type BeingShown, type Kind } from '../shared/pets.ts'
import { type State, type View } from '../shared/state.ts'
import { air, NO_MIRROR, UNDER, underAir, type Quality } from './air.ts'
import type { Garden } from './garden.ts'
import { Animals, type Animal, type Model } from './animals.ts'
import { Wildlife } from './wildlife.ts'
import { Wonders } from './wonders.ts'
import { onBoard } from './things.ts'
import { Falling } from './falling.ts'
import { Aloft, beat, calm, type Beat } from './aloft.ts'
import { CLOUDS, clouds, cloudy, openClouds } from './sky.ts'
import { lake, shines } from './water.ts'
import { Relief } from './relief.ts'
import { Playthings } from './play.ts'
import { piece } from './goods.ts'
import { lying, Parts } from './parts.ts'
import { Grave } from './grave.ts'
import { HELD, HOLD, paws } from './paws.ts'
import { Clothes } from './clothes.ts'
import { WorkThings } from './workthings.ts'
import { FellingView } from './felling.ts'
import { GroundLive } from './ground-live.ts'
import { Grows } from './grows.ts'
import { OtherOne } from './other.ts'
import { Sprout } from './sprout.ts'
import { Field } from './field.ts'
import { Carts } from './cart.ts'
import { Riding } from './ride.ts'
import { Broken } from './stone.ts'
import { Boats } from './boat.ts'
import { Trails } from './trails.ts'
import { SCALE, EYE_HEIGHT, upright, type Raccoon } from './raccoon.ts'

type V3 = [number, number, number]
const std = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o })

// The look of the sky at a height of the sun, in degrees. Between two rows the values are mixed.
// Shadows are drawn only near the camera. They fade out at the edge of that square and do not stop at a line.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('return mix( 1.0, shadow, shadowIntensity );', 'vec2 edge=min(shadowCoord.xy,1.-shadowCoord.xy);return mix(1.,shadow,shadowIntensity*smoothstep(0.,.12,min(edge.x,edge.y))*(1.-smoothstep(29.,37.,1./gl_FragCoord.w-max(0.,cameraPosition.y-8.))));')
type Look = { low: number; mid: number; top: number; fog: number; light: number; power: number; sky: number; ground: number; fill: number; stars: number }
const LOOKS: [number, Look][] = [
  [-14, { low: 0x25304f, mid: 0x141c38, top: 0x070b1c, fog: 0x1c2540, light: 0x9db8ff, power: 1.9, sky: 0x6f86c8, ground: 0x1c2233, fill: 1.15, stars: 1 }],
  [-6, { low: 0x6a5a7c, mid: 0x34406e, top: 0x131c40, fog: 0x4a4a6c, light: 0xa9bcff, power: 1.6, sky: 0x8090cc, ground: 0x2b2a35, fill: 1.2, stars: 0.6 }],
  [0, { low: 0xf09058, mid: 0x9d8fa6, top: 0x4a6597, fog: 0xb07c6a, light: 0xff9a58, power: 3.2, sky: 0x9fb0e8, ground: 0x4a3a26, fill: 1.1, stars: 0 }],
  [7, { low: 0xf6c795, mid: 0x9db4cf, top: 0x4c7bb4, fog: 0xccb08e, light: 0xffc890, power: 3.8, sky: 0xb4c8ee, ground: 0x5a4a30, fill: 1, stars: 0 }],
  [30, { low: 0xd5e4ea, mid: 0x8dbbe0, top: 0x3f7fc4, fog: 0xc3d5da, light: 0xfff0d8, power: 3.6, sky: 0xbcd4f4, ground: 0x66603c, fill: 1, stars: 0 }],
]
/** Always a new one: the clouds change it, and a change in the table would stay for ever. */
export function lookAt(e: number): Look {
  let i = LOOKS.findIndex(([d]) => d > e)
  if (i === 0) return { ...LOOKS[0]![1] }
  if (i < 0) return { ...LOOKS.at(-1)![1] }
  const [a, A] = LOOKS[i - 1]!, [b, B] = LOOKS[i]!, k = (e - a) / (b - a)
  const c = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), k).getHex()
  const n = (x: number, y: number) => x + (y - x) * k
  return { low: c(A.low, B.low), mid: c(A.mid, B.mid), top: c(A.top, B.top), fog: c(A.fog, B.fog), light: c(A.light, B.light), power: n(A.power, B.power), sky: c(A.sky, B.sky), ground: c(A.ground, B.ground), fill: n(A.fill, B.fill), stars: n(A.stars, B.stars) }
}

const D = new THREE.Vector3(), V = new THREE.Vector3(), ZERO = new THREE.Vector3(), TURN = new THREE.Matrix4()
/** The light, the sky, the small things and the raccoon in the garden. */
/** The magpies have their shape in beasts.ts, and all others in animals.ts. */
const parted = (all: (Omit<Animal, 'kind'> & { kind: Kind })[]) => [all.filter(a => a.kind === 'magpie'), all.filter((a): a is Animal => a.kind !== 'magpie')] as const
export class Scene {
  scene = new THREE.Scene()
  raccoon: Raccoon
  #clothes: Clothes
  #grave = new Grave()
  #r: THREE.WebGLRenderer
  #sky: THREE.ShaderMaterial
  #skyOnly = new THREE.Scene()
  #pmrem: THREE.PMREMGenerator
  #env: THREE.WebGLRenderTarget | undefined
  #sun = new THREE.DirectionalLight()
  #hemi = new THREE.HemisphereLight()
  #fill = new THREE.DirectionalLight(0xffffff, 1)
  #aloft: Aloft
  #relief = new Relief()
  #sunUp = 0 // its height, in degrees
  #fair = 1
  #items = new Map<string, THREE.Object3D>()
  #lit = ''
  #wild: Wildlife
  /** The bodies of the animals. */
  readonly animals: Animals
  #falling: Falling
  #wonders: Wonders
  #play: Playthings
  #work: WorkThings
  #asHim = false // the picture is what he sees
  #paws: THREE.Group | undefined // his own ones, only in the picture for him
  #grey = 0
  #drops!: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>
  #night = false
  #moonlit = 0 // how much the night lights the edge of his fur
  #garden: Garden
  #meal = new THREE.Group()
  #food = ''
  #haze = 0.0072
  #dome: THREE.Mesh
  #center = new THREE.Vector3()
  #toSun = new THREE.Vector3(0, 1, 0)
  #felling: FellingView
  #shadow = { frame: 0, key: '' }

  /** The ground that he changed. */
  readonly ground: GroundLive
  /** His paths, the other raccoon and the thick green of the moment that is shown. Each layer is made when it is there for the first time. */
  next: View['next']
  /** Makes a second body like his. */
  another: () => Raccoon = () => { throw new Error('this page makes no second raccoon') }
  #trails?: Trails; #sprout?: Sprout; #broken?: Broken; #carts?: Carts; #field?: Field; #riding?: Riding; #boats?: Boats; grows?: Grows; #other?: OtherOne; #phone: boolean
  constructor(renderer: THREE.WebGLRenderer, raccoon: Raccoon, garden: Garden, q: Quality) {
    this.#phone = !q.exact && q.reach < 400
    this.#garden = garden; this.ground = new GroundLive(garden)
    this.#meal.scale.setScalar(1 / SCALE)
    this.#meal.position.set(0, -0.06, 0.02)
    raccoon.paw.add(this.#meal, ...Object.values(garden.made.tools))
    for (const g of Object.values(garden.made.tools)) g.scale.setScalar(1 / SCALE)
    this.#r = renderer
    this.raccoon = raccoon
    this.#pmrem = new THREE.PMREMGenerator(renderer)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    this.#sky = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { low: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, top: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, to: { value: new THREE.Vector3() }, stars: { value: 0 }, haze: air.haze, near: air.glow, moon: { value: new THREE.Vector4() }, phase: { value: 0 }, bow: { value: 0 }, t: { value: 0 }, fair: { value: 1 }, ...openClouds() },
      vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}`, // z: behind all, and the mirror of the water must not cut it
      fragmentShader: `varying vec3 p;uniform vec3 low,mid,top,glow,to,haze,near;uniform vec4 moon;uniform float stars,phase,bow,t,fair;${CLOUDS}
        float h(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
        void main(){vec3 d=normalize(p);vec3 c=mix(low,mid,smoothstep(0.,.2,d.y));c=mix(c,top,smoothstep(.12,.65,d.y));float s=max(dot(d,to),0.);c=mix(haze+near*pow(s,5.)*.3,c,smoothstep(-.01,.13,d.y)); // the far land ends in the same haze
        c+=glow*(pow(s,14.)*.45+smoothstep(.9994,.9997,s)*2.);
        if(stars>0.){float band=exp(-pow(dot(d,normalize(vec3(.5,.45,-.74)))*3.6,2.)),away=smoothstep(.9,.8,dot(d,moon.xyz));
        for(int i=0;i<2;i++){vec3 g=d*(i==0?120.:230.),k=floor(g);float r=h(k+float(i)*17.);
        c+=stars*step(i==0?.9972:.9965-.006*band,r)*(i==0?1.1:.5)*(.75+.25*sin(t*2.+r*900.))*mix(vec3(1.,.86,.7),vec3(.75,.86,1.),h(k+3.))*smoothstep(.34,.05,length(fract(g)-.5))*smoothstep(.03,.3,d.y);}
        c+=stars*band*vec3(.05,.055,.085)*smoothstep(.05,.4,d.y);}
        if(moon.w>0.){float m=dot(d,moon.xyz);c+=moon.w*vec3(.5,.6,.85)*(pow(max(m,0.),260.)*.3+pow(max(m,0.),24.)*.07);
        vec3 r=normalize(cross(vec3(0.,1.,0.),moon.xyz)),u=cross(moon.xyz,r);vec2 q=vec2(dot(d,r),dot(d,u))/.036;float w=dot(q,q);
        if(m>0.&&w<1.){float z=sqrt(1.-w),a=phase*6.28318,lit=smoothstep(-.06,.12,q.x*sin(a)*-1.-z*cos(a)),sea=.82+.18*sin(q.x*5.+sin(q.y*4.)*1.7)*sin(q.y*6.+1.);
        c=mix(c,mix(vec3(.035,.045,.075),vec3(1.05,1.02,.93)*sea,lit),smoothstep(1.,.93,w));}}
        c=clouded(c,d,to,moon.w>0.?moon.xyz:vec3(0.,-1.,0.),fair);
        if(bow>0.){float a=degrees(acos(clamp(dot(d,-to),-1.,1.))),x=(a-40.2)/2.2;vec3 b=clamp(vec3(1.5-abs(x-1.)*2.4,1.2-abs(x-.55)*2.6,1.4-abs(x-.1)*2.6),0.,1.)*step(-.6,x)*step(x,1.7);
        float y=(a-52.)/3.;vec3 b2=clamp(vec3(1.4-abs(y)*2.4,1.1-abs(y-.45)*2.6,1.3-abs(y-.9)*2.6),0.,1.)*.25;c+=bow*(b+b2+step(x,0.)*.06)*.6*smoothstep(-.02,.12,d.y);}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    })
    const dome = (this.#dome = new THREE.Mesh(new THREE.SphereGeometry(q.reach * 1.2, 48, 24), this.#sky))
    dome.renderOrder = 2; dome.frustumCulled = false // painted last, where nothing stands before it, and always round the camera
    this.scene.add(dome)
    this.#skyOnly.add(dome.clone())
    this.scene.fog = new THREE.FogExp2(0, 0.0085)
    this.scene.environmentIntensity = 0.1 // the light of the sun and the sky lamp was chosen with almost none of this
    this.#sun.castShadow = true
    this.#sun.shadow.mapSize.set(q.shadow, q.shadow)
    this.#sun.shadow.bias = -0.0006
    this.#sun.shadow.normalBias = 0.03
    Object.assign(this.#sun.shadow.camera, { left: -28, right: 28, bottom: -24, top: 24, near: 1, far: 125 })
    this.scene.add(this.#sun, this.#sun.target, this.#hemi, this.#fill, this.#fill.target)
    this.scene.add(garden.root)
    this.#rain()
    this.animals = new Animals(this.scene, { phone: this.#phone, exact: !!q.exact })
    this.#wild = new Wildlife(this.scene, id => this.#item(id), this.animals)
    this.#falling = new Falling(this.scene)
    this.#wonders = new Wonders(this.scene, garden.made.materials)
    this.#felling = new FellingView(garden); this.scene.add(this.#felling.root)
    this.#work = new WorkThings(garden.made.materials); this.scene.add(this.#work.root)
    this.#play = new Playthings(this.scene, () => garden.made.materials, () => garden.surface)
    this.#aloft = new Aloft(this.scene, !q.exact && q.shadow >= 2048)
    this.scene.add(raccoon.root, this.#grave.root)
    this.#clothes = new Clothes(raccoon, this.scene)
  }

  #item(id: string): THREE.Object3D {
    const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) => {
      const a = new THREE.Mesh(geo, m); a.position.set(...p); a.rotation.set(...r); a.scale.set(...s); a.castShadow = a.receiveShadow = true; g.add(a)
    }
    const tin = std(0xc9ccce, { metalness: 0.8, roughness: 0.3 })
    if (id === 'cap') { add(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 21), std(0xb32a24, { roughness: 0.4, metalness: 0.3, flatShading: true }), [0, 0.018, 0]) }
    else if (id === 'spoon') { add(new THREE.SphereGeometry(0.05, 20, 12), tin, [0, 0.02, 0.13], [0, 0, 0], [1, 0.3, 1.4]); add(new THREE.CapsuleGeometry(0.012, 0.2, 4, 8), tin, [0, 0.025, -0.03], [Math.PI / 2, 0, 0]) }
    else if (id === 'stone') add(new THREE.SphereGeometry(0.09, 28, 18), std(0x7f8790, { roughness: 0.35 }), [0, 0.045, 0], [0, 0.4, 0], [1.25, 0.6, 1])
    else if (id === 'marble') { add(new THREE.SphereGeometry(0.065, 28, 18), new THREE.MeshPhysicalMaterial({ color: 0x7fd0c0, roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.72 }), [0, 0.065, 0]); add(new THREE.SphereGeometry(0.03, 16, 10), std(0xe0762e), [0, 0.065, 0], [0.5, 0, 0.6], [1.6, 0.5, 1]) }
    else if (id === 'feather') {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.06, 0.14, 0, 0.32); s.quadraticCurveTo(-0.05, 0.16, 0, 0)
      add(new THREE.ShapeGeometry(s, 10), std(0x3f78c2, { side: THREE.DoubleSide, roughness: 0.6 }), [0, 0.02, 0], [-1.1, 0.5, 0.2]); add(new THREE.CylinderGeometry(0.004, 0.006, 0.36, 6), std(0xe8e2d2), [0, 0.09, -0.12], [-1.1, 0.5, 0.2])
    } else for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(0.075 - Math.abs(i - 1.5) * 0.013, 0.05, 9), std(0x6b4a2c, { flatShading: true }), [0, 0.03 + i * 0.026, 0])
    this.scene.add(g)
    return g
  }

  /** Light and sky for a time. The dome is drawn again only when the sun has moved. */
  #light(now: number, life: State, dt: number) {
    const s = sunAt(now, life), wet = Math.max(rainAt(now, life), 0.7 * snowfall(now, life)), grey = Math.round(Math.min(1, wet * 1.6) * 12) / 12, fog = Math.round(mist(now, life) * 20) / 20, bow = Math.round(rainbow(now, life) * 20) / 20
    const y = yearAt(now, life), key = [Math.round(s.elevation * 2.5), grey, fog, bow, Math.round(y.snow * 10)].join()
    this.#sky.uniforms.t!.value = (now / 1000) % 1000
    this.#clouds(now, life, dt)
    if (key === this.#lit) return
    this.#lit = key
    this.#garden.season(y, wind(now, life), this.#r)
    this.#grey = grey
    const L = lookAt(s.elevation), dim = 0.12 + 0.88 * Math.min(1, Math.max(0, (s.elevation + 8) / 14))
    if (grey) { // clouds: less colour, less sun, more light from all sides
      const c = (h: number, to: number) => new THREE.Color(h).lerp(new THREE.Color(to).multiplyScalar(dim), 0.85 * grey).getHex()
      Object.assign(L, { low: c(L.low, 0x8f9a9e), mid: c(L.mid, 0x78848c), top: c(L.top, 0x5c6872), fog: c(L.fog, 0x87939a), light: new THREE.Color(L.light).lerp(new THREE.Color(0xc8d4dc), 0.8 * grey).getHex(), power: L.power * (1 - 0.7 * grey), fill: L.fill * (1 + 0.25 * grey), stars: L.stars * (1 - grey) })
    }
    if (fog) { const c = new THREE.Color(L.fog), pale = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; L.fog = c.lerp(new THREE.Color(pale * 1.12, pale * 1.2, pale * 1.3), 0.6 * Math.min(1, fog * 1.4)).getHex() } // mist is pale, also when the sun is low
    this.#haze = 0.0072 + 0.0115 * grey + 0.03 * fog
    const night = s.elevation < -4, u = this.#sky.uniforms
    const moon = moonAt(now, life), lit = moonLight(now, life), shows = Math.min(1, Math.max(0, (-1 - s.elevation) / 6)) * (1 - grey) // the light of the night comes from the moon
    const high = (night ? moon.elevation : Math.max(s.elevation, 9)) * (Math.PI / 180), az = (night ? moon.azimuth : s.azimuth) * (Math.PI / 180)
    // South is behind the great tree, so at midday the light comes through its leaves.
    const dir = (h: number) => new THREE.Vector3(-Math.sin(az) * Math.cos(h), Math.sin(h), Math.cos(az) * Math.cos(h))
    this.#toSun.copy(dir(high)); this.#center.y = Infinity // the light is placed again
    this.#sun.color.set(L.light); this.#sun.intensity = L.power * (night ? 0.7 + 0.45 * lit : 1)
    {
      const e = moon.elevation * (Math.PI / 180), a = moon.azimuth * (Math.PI / 180)
      u.moon!.value.set(-Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e), shows * (0.15 + 0.85 * lit)); u.phase!.value = moonPhase(now, life); u.bow!.value = bow
    }
    this.#hemi.color.set(L.sky); this.#hemi.groundColor.set(L.ground).lerp(new THREE.Color(L.sky), 0.45 * y.snow); this.#hemi.intensity = L.fill
    this.#fill.color.set(L.light).lerp(new THREE.Color(0xffffff), 0.4)
    this.#fill.intensity = night ? 0.5 : 0.9
    ;(this.scene.fog as THREE.FogExp2).color.set(L.fog)
    air.haze.value.set(L.fog)
    for (const k of ['low', 'mid', 'top'] as const) u[k]!.value.set(L[k])
    u.glow!.value.set(L.light).multiplyScalar(night ? 0 : 1)
    u.to!.value.copy(dir(night ? high : s.elevation * (Math.PI / 180)))
    u.stars!.value = L.stars * (1 - 0.35 * lit)
    this.#night = s.elevation < 0
    this.#moonlit = Math.min(1, Math.max(0, (-1 - s.elevation) / 6)) * (0.65 + 0.35 * lit * (1 - grey))
    air.to.value.copy(dir(night ? high : s.elevation * (Math.PI / 180)))
    air.glow.value.set(L.light).multiplyScalar(night ? 0.12 : 0.85 - 0.7 * grey)
    this.#sunUp = s.elevation; this.#fair = u.fair!.value = 1 - grey; this.#glitter = shines(s.elevation, lit)
    // The clouds are bright on the side of the sun and take the colour of its light. In the night only the moon gives them some.
    const day = Math.min(1, Math.max(0, (s.elevation + 7) / 12)), white = new THREE.Color(L.light).lerp(new THREE.Color(0xffffff), 0.55 * day), grown = new THREE.Color(L.low)
    clouds.uSunny.value.copy(grown).lerp(white, 0.7 * (1 - grey)).multiplyScalar(day * (1.12 - 0.12 * grey) + (1 - day) * (0.05 + 0.13 * lit)); clouds.uShady.value.set(L.mid).lerp(grown, 0.45).multiplyScalar((0.86 - 0.2 * grey) * (0.45 + 0.55 * day))
    lake.uBright.value.set(L.light).multiplyScalar((1 - 0.85 * grey) * (night ? 0.05 * lit : Math.min(1, Math.max(0, (s.elevation + 1) / 14))))
    this.#shadow.key = ''
    const old = this.#env
    this.#env = this.#pmrem.fromScene(this.#skyOnly)
    this.scene.environment = this.#env.texture
    old?.dispose()
  }

  #cover = -1
  #beat?: Beat
  #glitter = 1
  /** They drift with the time, so each window has them at the same places. */
  #clouds(now: number, life: State, dt: number) {
    const c = clouds.uCloud.value, t = calm.matches ? 0 : now / 1000, to = cloudy(now, life)
    this.#cover = this.#cover < 0 || dt > 50 ? to : this.#cover + (to - this.#cover) * (1 - Math.exp(-dt / 25)) // a shower that was sent comes without a sign before it
    c.set(this.#cover, (t * 0.0011) % 1, (t * 0.0004) % 1, 0)
  }

  /** The sky, the shadows and the small lights are where the camera is. The picture of the shadows moves in whole dots of itself, so no shadow swims, and in small steps, so none comes at once at its border. */
  #follow(camera: THREE.Camera) {
    this.#dome.position.copy(camera.position)
    ;(this.scene.fog as THREE.FogExp2).density = this.#haze / (1 + Math.max(0, camera.position.y - Math.max(0, ground(camera.position.x, camera.position.z)) - 6) / 16) // the haze lies low, so from above it is thin
    const him = this.raccoon.root.position, c = camera.position, look = camera.getWorldDirection(D).setY(0).normalize().multiplyScalar(7).add(c).lerp(him, 1 - THREE.MathUtils.smoothstep(Math.hypot(him.x - c.x, him.z - c.z), 12, 45)) // round him, and slowly round the camera when it goes away from him
    if (Math.hypot(look.x - this.#center.x, look.z - this.#center.z) < 0.5 && this.#center.y !== Infinity) return
    this.#center.set(look.x, Math.max(0, ground(look.x, look.z)), look.z)
    const S = this.#sun.shadow, { left, right, top, bottom } = S.camera, to = V.copy(this.#toSun)
    TURN.lookAt(to, ZERO, S.camera.up).invert(); to.copy(this.#center).applyMatrix4(TURN)
    const u = (right - left) / S.mapSize.x, v = (top - bottom) / S.mapSize.y
    to.x = Math.round(to.x / u) * u; to.y = Math.round(to.y / v) * v; to.z = Math.round(to.z)
    this.#sun.target.position.copy(to.applyMatrix4(TURN.invert())); this.#sun.position.copy(this.#toSun).multiplyScalar(60).add(to); this.#sun.target.updateMatrixWorld()
    this.#shadow.key = ''
  }

  #add<T extends { root: THREE.Object3D }>(o: T) { this.scene.add(o.root); return o }
  /** Which animal has his eyes: the one that he strokes or carries or that looks at him, and else now and then the nearest one before him. Any window shows the same. */
  #sees(s: State, now: number) {
    const him = this.raccoon.root.position, all = this.#pets(s, now).map((b, i) => {
      const d = Math.hypot(b.x - him.x, b.z - him.z), way = Math.atan2(b.x - him.x, b.z - him.z) - s.heading, side = Math.abs(Math.atan2(Math.sin(way), Math.cos(way))), close = b.does === 'stroked' || b.does === 'carried' || b.does === 'look', k = (b.does === 'carried' ? 0.45 : close ? 1 : THREE.MathUtils.smoothstep(Math.sin(now / 6300 + i * 2.4), 0.1, 0.45)) * (1 - THREE.MathUtils.smoothstep(d, 3, 4.5)) * (1 - THREE.MathUtils.smoothstep(side, 1.5, 2.3))
      return { x: b.x + Math.sin(b.heading) * BODY[b.kind][1] * 0.45 * b.size, y: b.y + BODY[b.kind][0] * 1.1 * b.size, z: b.z + Math.cos(b.heading) * BODY[b.kind][1] * 0.45 * b.size, k, far: d + side }
    }).filter(b => b.k > 0.01).sort((p, q) => q.k - p.k || p.far - q.far)
    return all.slice(0, 1)
  }
  #arms = new Map<string, { held: boolean; x: number; y: number; z: number; from?: readonly [number, number, number]; t: number }>()
  /** Those of "pets" that this page can draw. A newer server can know more kinds than this page. */
  #known(): BeingShown[] { return (this.next?.pets?.all ?? []).filter(b => KINDS.includes(b.kind) && b.path.length > 0) }
  /** Each of them where it is now. It looks at his face. Up into his arms and down from them it takes half a second. */
  #pets(s: State, now: number): (Omit<Animal, 'kind'> & { kind: Kind })[] {
    const him = this.raccoon.root.position, face = [him.x, him.y + EYE_HEIGHT * 0.75, him.z] as const
    const known = this.#known(), at = (p: ReturnType<typeof beingAt>) => (p.does === 'carried' && this.raccoon.between.lengthSq() ? { ...p, ...this.raccoon.lies() } : p) // before his first picture he has no paws yet
    for (const id of this.#arms.keys()) if (!known.some(b => b.id === id)) this.#arms.delete(id)
    return known.map(b => {
      const p = at(beingAt(b, now, s)), held = p.does === 'carried'; let a = this.#arms.get(b.id)
      if (a && a.held !== held && now - a.t < 1000 && now >= a.t) this.#arms.set(b.id, (a = { ...a, held, from: [a.x, a.y, a.z], t: now })); else if (!a || a.held !== held) this.#arms.set(b.id, (a = { held, x: p.x, y: p.y, z: p.z, t: now }))
      const k = a.from ? (now - a.t) / 500 : 1
      if (k >= 0 && k < 1) { const e = THREE.MathUtils.smoothstep(k, 0, 1), [x, y, z] = a.from!; p.x = x + (p.x - x) * e; p.y = y + (p.y - y) * e + 0.08 * Math.sin(Math.PI * k); p.z = z + (p.z - z) * e } else { delete a.from; a.t = now }
      Object.assign(a, { x: p.x, y: p.y, z: p.z })
      return { ...p, id: b.id, kind: b.kind, look: b.look, size: b.size, grey: b.grey, thin: b.thin, ...(b.cold && { cold: true }), pace: b.pace, him: face }
    })
  }
  #nexts(s: State, now: number, camera: THREE.Camera, all = false) {
    const n = this.next
    if (n?.trails) this.#trails ??= this.#add(new Trails(this.#garden.made.materials))
    if (n?.sprout) this.#sprout ??= this.#add(new Sprout(this.#garden.made.materials))
    if (n?.bees || n?.plant) this.grows ??= this.#add(new Grows(this.#garden))
    this.grows?.update(n?.bees, n?.plant, s, now, (now / 1000) % 100000, camera, this.#r.domElement.height / 2, this.#phone); this.#garden.made.candles = this.grows?.lights ?? []
    if (n?.stone) this.#broken ??= this.#add(new Broken(this.#garden.rocks, this.#garden.made.materials))
    if (n?.farm) this.#field ??= this.#add(new Field())
    this.#field?.update(n?.farm, s.built, camera, this.#phone, all, this.ground.changed, b => doneNow(b, s.activity, now))
    this.#broken?.update(n?.stone, camera, this.#phone)
    if (n?.boat && !this.#boats) { const b = (this.#boats = this.#add(new Boats(this.#garden.made.materials))); this.#garden.lies = bare => b.clear(bare) }
    this.#boats?.update(n?.boat, s, now, camera, all)
    this.#trails?.update(n?.trails, camera, this.#phone); this.#sprout?.update(n?.sprout, camera, this.#phone, n?.trails); this.#other?.update(n?.other, s, now, camera, this.#phone)
  }

  /** all: a picture of another place or for his eyes. Nothing in it may come later. */
  update(s: State, now: number, dt: number, camera: THREE.Camera, all = false) {
    showBeds(!!s.dug)
    this.#light(now, s, all ? 100 : dt)
    const t = (now / 1000) % 100000
    const a = s.activity, eating = a.kind === 'eat'
    if (this.#felling.update(s, now, this.next?.grove)) this.#falling.again()
    this.#garden.update(t, camera, all)
    this.ground.update(s, now, camera, all)
    this.#relief.update(camera.position.x, camera.position.z, `${this.ground.changed} ${this.ground.flowed}`, all)
    this.#beat = beat(this.#beat, now, performance.now(), all)
    this.#meal.visible = a.kind === 'eat' && !a.dish
    if (a.kind === 'eat' && !a.dish && a.what !== this.#food) {
      this.#food = a.what
      for (const m of [...this.#meal.children]) { m.removeFromParent(); (m as THREE.Mesh).geometry.dispose() }
      const o = new Parts(3); piece(o, a.what, 0); o.into(this.#meal, this.#garden.made.materials)
    }
    this.#garden.made.slices = this.next?.cart?.wheel; this.#garden.made.field = this.next?.farm
    this.#garden.made.drawings(s, now)
    if (s.built.some(b => b.haul) || this.next?.cart) this.#carts ??= this.#add(new Carts(this.#garden.made.materials))
    this.raccoon.pull = this.#carts?.update(s, this.next?.cart, now, dt, camera.position, this.next?.pets?.all) ?? null
    this.raccoon.sees = this.#sees(s, now); this.raccoon.holds = this.#known().some(b => b.then === 'carried')
    const beasts = () => { const [pies, rest] = parted(this.#pets(s, now)); this.animals.update([...rest, ...this.#wild.update(s, now, camera, pies)], now, camera, this.#r.domElement.height / this.#r.getPixelRatio() * camera.projectionMatrix.elements[5]! / 2) }, rides = Riding.busy(this.next?.ride, now) && !s.died
    if (rides) beasts() // the horse comes first, and then he sits where its back is
    this.raccoon.update(s, now, dt, camera.position); if (rides || this.next?.ride?.gear) this.#riding ??= this.#add(new Riding())
    const rider = rides ? this.#riding!.rider(this.next!.ride, s, now, id => this.animals.gait(id)) : undefined; if (rider) this.raccoon.sit(rider, now / 1000)
    air.him.value.copy(this.raccoon.root.position)
    this.raccoon.moonlit(this.#asHim ? 0 : this.#moonlit, s.fires, now)
    this.raccoon.root.visible = !this.#grave.update(s, now)
    this.#follow(camera)
    this.raccoon.mirrored(!rider && (all || this.#garden.reflects(this.raccoon.root.position.x, this.raccoon.root.position.z, camera))) // the animals are not in the mirror of the water, so he is not there alone on nothing
    this.#garden.sources.update(s, now, camera)
    if ((this.#garden.deposits.root.visible = !!s.dug)) this.#garden.deposits.update(s.dug!, now, s, camera, this.#garden.land, all) // the message says how much is gone of them only when they are in his world
    this.#garden.old.slices = !!this.next?.cart
    this.#garden.old.update(s, now, camera, all)
    if (this.#paws) this.#paws.visible = false
    const worn = this.#clothes.update(s, dt, !this.#asHim), n = this.next?.other
    if (n) this.#other ??= this.#add(new OtherOne(this.#garden.made.materials, () => this.another()))
    const dots = (camera.projectionMatrix.elements[5]! * this.#r.domElement.height) / 2, seen = this.#garden.made.view
    seen.sharp = all && Number.isFinite(seen.sharp) ? Math.max(dots, seen.sharp) : dots; seen.all = all // a small picture between two others does not change the forms
    this.#garden.made.full = this.raccoon.holds
    this.#garden.made.update(this.#other?.among(n, worn, now, camera, this.#phone) ?? worn, now, t, this.#night, camera.position, this.raccoon.root, this.raccoon.paw, this.raccoon.raised, this.raccoon.between, !this.#asHim)
    this.raccoon.span = this.raccoon.holds ? 0.13 : this.#garden.made.span
    this.#work.update(this.raccoon.job, this.raccoon.palms); if (this.#asHim) this.#work.root.visible = false
    const wet = rainAt(now, s)
    this.#drops.visible = wet > 0.02
    air.year.value.z = wind(now, s); air.year.value.w = frost(now, s)
    if (!rides) beasts()
    this.#wild.after(); this.#riding?.wears(this.next?.ride, this.next?.pets?.all ?? [], camera.position, id => this.animals.gait(id), rider?.rope && rider.sits > 0.9 && rider.arms > 0.9 ? this.raccoon.palms_ : undefined)
    this.#wonders.update(s, now, camera)
    this.#nexts(s, now, camera, all)
    this.#falling.update(s, now, camera, this.#r.domElement.height / 2)
    const y = yearAt(now, s), snow = snowfall(now, s), fog = mist(now, s), warm = y.warm + (y.swing - 6), blows = air.year.value.z
    this.#aloft.update({ sun: this.#sunUp, grey: this.#grey, rain: wet, snow, mist: fog, warm, wind: blows }, now, this.#beat.sec, camera, this.#r.domElement.height / 2, () => this.#garden.land.water(camera.position.x, camera.position.z, 62), this.#asHim)
    lake.uRings.value.set(calm.matches ? 0 : this.#beat.sec % 1000, calm.matches ? 0 : wet, this.#asHim || this.#beat.fast || calm.matches ? 0 : this.#fair * this.#glitter * (1 - 0.65 * fog))
    this.#play.update(s, now, camera.position, this.raccoon.paw)
    const drops = this.#drops.material.uniforms
    drops.t!.value = t % 1000; drops.c!.value.copy(camera.position); drops.k!.value = wet
    this.#fill.position.copy(camera.position)
    this.#fill.target.position.copy(this.raccoon.root.position)
    if (this.#asHim) this.#fill.target.position.copy(camera.position).y -= EYE_HEIGHT // the light goes with his eyes, wherever his body is seen
    s.items.forEach(it => {
      let o = this.#items.get(it.id)
      if (!o) this.#items.set(it.id, o = isFruit(it.id) ? this.#garden.fruit() : this.#garden.old.thing(it.id) ?? this.#wild.thing(it.id) ?? this.#item(it.id))
      if (this.#play.carries(s, it.id, o, now, this.raccoon.paw)) return
      const held = s.holding === it.id, parent = held ? this.raccoon.paw : this.scene
      if (o.parent !== parent) parent.add(o)
      if (held) { // it stands upright on his palm
        if (!o.userData.foot) { o.removeFromParent(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); const box = new THREE.Box3().setFromObject(o), foot = box.getCenter(new THREE.Vector3()); foot.y = box.min.y; o.userData.foot = foot; parent.add(o) }
        parent.getWorldQuaternion(o.quaternion).invert().multiply(this.raccoon.root.quaternion)
        o.scale.setScalar(1 / SCALE); o.position.copy(o.userData.foot).multiplyScalar(-1 / SCALE).applyQuaternion(o.quaternion)
      }
      else { o.scale.setScalar(isFruit(it.id) ? 1.7 : 1); const table = s.built.find(b => b.id === it.on), shelf = table?.what === 'shelf'; o.position.set(it.x, standing(s.built, it.x, it.z) + ((table && design(table.what).surface) ?? (it.on ? 0.1 : 0)), it.z); if (table) o.rotation.set(0, shelf ? table.turn : 0, 0); else o.quaternion.copy(lying(s.built, it.x, it.z, 0, 0.12)); onBoard(o, it.id, shelf) }
      if (isCup(it.id)) inCup(o, this.next?.cup?.[it.id])
      o.visible = !(held && (!['idle', 'walk', 'rest', 'sing'].includes(a.kind))) && !(it.on && !held && placeAt(s.built, { x: it.x, z: it.z, in: it.on }).closed >= 1) // in a box one does not see it
    })
    for (const [id, o] of this.#items) if (!s.items.some(i => i.id === id)) { o.removeFromParent(); this.#items.delete(id); if (!isFruit(id)) o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose() }) }
    // Trees stand still: a new shadow map only when the sun or the body moves, and then not in each frame.
    const p = this.raccoon.root.position, key = `${this.raccoon.job ? Math.floor(t * 8) : ''}${p.x.toFixed(2)},${p.z.toFixed(2)},${a.kind},${s.holding},${this.#garden.made.changed},${this.#garden.made.hearth.changed},${this.#wonders.changed},${this.#play.changed},${this.#broken?.changed ?? 0},${this.#carts?.changed ?? 0},${this.#field?.changed ?? 0},${this.#boats?.changed ?? 0},${this.grows?.changed ?? 0},${this.#garden.sources.changed},${this.#garden.old.changed},${this.#garden.deposits.changed},${this.#garden.land.all.size},${this.ground.changed},${this.#felling.changed},${this.animals.shadow}${this.#other ? `,${this.#other.changed}` : ''}`
    this.#garden.shadows = key !== this.#shadow.key && this.#shadow.frame <= 0
    if (this.#garden.shadows) { this.#shadow = { key, frame: 5 }; this.#r.shadowMap.needsUpdate = true }
    this.#shadow.frame--
  }

  /** Rain in a box around the camera. None falls inside the house. */
  #rain() {
    const n = 5000, p = new Float32Array(n * 6), e = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { const a = [Math.random() * 16, Math.random() * 10, Math.random() * 16]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1 }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1))
    this.#drops = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Vector3() }, ...underAir },
      vertexShader: `attribute float e;uniform float t,k;uniform vec3 c;${UNDER}varying float a;void main(){vec3 p=position;float some=step(fract(p.x*7.3+p.z*3.1),k);
        p.xz=mod(p.xz-c.xz+8.,16.)-8.+c.xz;p.y=mod(p.y-t*8.5,10.)+c.y-4.;
        float roof=some>0.?step(fract(position.x*3.1+position.z*5.7),under(p,.12)*.999):0.;
        a=some*(1.-roof)*(1.-e*.7)*smoothstep(.6,2.5,distance(p,c));p.y+=e*.24;p.x+=e*.025;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: 'varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(.86,.91,.95,a*.42);}',
    }))
    this.#drops.frustumCulled = false
    this.#drops.layers.set(NO_MIRROR)
    this.scene.add(this.#drops)
  }

  /** For his own eyes: the bodies of all animals near him are here. It makes one picture only, and does not wait for a next one. */
  async near(s: State, now: number, camera: THREE.Camera) {
    this.animals.open(); camera.position.set(s.x, EYE_HEIGHT, s.z); const [pies, rest] = parted(this.#pets(s, now)); this.#wild.update(s, now, camera, pies)
    for (const a of rest) if (a.does === 'carried' || Math.hypot(a.x - s.x, a.z - s.z) < 120) this.animals.has(a.kind)
    await this.animals.settled()
  }
  /** The view from the raccoon's own head. The land must be there: see Pieces.ready. */
  eyes(s: State, now: number, camera: THREE.PerspectiveCamera) {
    const [x, z] = upright(s.built, s.x, s.z)
    const horse = this.next?.ride?.on && this.next.pets?.all.find(b => b.id === this.next!.ride!.on)
    camera.position.set(x, standing(s.built, x, z) + EYE_HEIGHT + (horse ? 1.02 * horse.size : 0), z) // from the back of a horse he sees further
    camera.lookAt(x + Math.sin(s.heading) * 4, camera.position.y - 0.85, z + Math.cos(s.heading) * 4)
    camera.updateMatrixWorld()
    this.#asHim = true
    this.update(s, now, 0, camera, true)
    this.#asHim = false
    const held = this.#items.get(s.holding ?? '')
    if (held) { this.scene.add(held); held.visible = true; held.scale.setScalar(HELD); held.position.set(...HOLD).applyMatrix4(camera.matrixWorld); held.quaternion.copy(camera.quaternion) }
    if (held && !this.#paws) this.scene.add(this.#paws = paws())
    if (this.#paws) { this.#paws.visible = !!held; this.#paws.position.set(...HOLD).applyMatrix4(camera.matrixWorld); this.#paws.quaternion.copy(camera.quaternion) }
    this.raccoon.root.visible = false
    this.#r.shadowMap.needsUpdate = true
    this.#r.render(this.scene, camera)
  }
}
