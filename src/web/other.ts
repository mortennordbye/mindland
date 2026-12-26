/**
 * The other raccoon, her camp and her smoke. All of it follows from OtherShown and the time: src/shared/other.ts.
 * Her camp is made of the same things as his, so the code that draws his things draws hers too: see among().
 */
import * as THREE from 'three'
import { hourOf, HOUR } from '../shared/clock.ts'
import { ground, type Pt } from '../shared/land.ts'
import type { Built, Fire, Heap } from '../shared/made.ts'
import { campAt, otherAt, printsAt, SMOKE_FAR as SMOKE, SMOKE_HIGH as TALL, smokes, type Does, type OtherShown } from '../shared/other.ts'
import { mist, rainAt, snowfall } from '../shared/seasons.ts'
import { SPEED, type Activity, type State } from '../shared/state.ts'
import { air, NO_MIRROR } from './garden.ts'
import { NOISE } from './hearth.ts'
import { Parts, type Kind } from './parts.ts'
import type { Raccoon } from './raccoon.ts'
import { Floors, Trod, type Patch } from './trod.ts'

/** Metres from the camera in which her camp and she are drawn, on a computer and on a phone. */
export const NEAR = 120, PHONE = 80
/** How large she is beside him. */
export const SMALLER = 0.9
const LATER = 68_700 // his small acts and hers come at other times
const PUFFS = 28

type Where = { x: number; z: number; heading: number; does: Does }
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

// ---- her camp, as things of the same form as his

const SITE = 'her-shelter'
const mixOf = (of: string, n: number) => ({ of, n, need: 1, has: 1, fit: 1 })
/** Her camp as things, heaps and a fire. burns: how much of a flame there is, 0 to 1. */
export function campThings(o: OtherShown, now: number, burns: number): { built: Built[]; heaps: Heap[]; fires: Fire[] } {
  const built: Built[] = [], heaps: Heap[] = [], fires: Fire[] = []
  campAt(o, now).forEach((t, i) => {
    const one = (what: Built['what'], mix: Built['mix'], more: Partial<Built> = {}): Built => ({ id: `her-${what}-${i}`, what, name: what, x: t.x, z: t.z, turn: t.turn, craft: 0.72, at: o.came, mix, work: 1, left: 1 - t.done, wear: 0, ...more })
    if (t.what === 'fire ring') fires.push({ id: 'her-fire', x: t.x, z: t.z, until: burns > 0.01 ? now + 2.5 * HOUR * burns : now - HOUR })
    else if (t.what === 'bed of leaves') built.push(one(t.what, { soft: mixOf('fern', 6) }))
    else if (t.what === 'frame') built.push(one(t.what, { lean: mixOf('stick', 11) }, { site: SITE }))
    else if (t.what === 'cover') built.push(one(t.what, { cover: mixOf('reed', 16) }, { site: SITE }))
    else if (t.what === 'drying rack') built.push(one(t.what, { frame: mixOf('stick', 8), lace: mixOf('vine', 3) }))
    else heaps.push({ id: `her-heap-${i}`, x: t.x, z: t.z, has: { stick: { n: 7, old: 0, wet: 0 } } })
  })
  return { built, heaps, fires }
}

// ---- her body

/** Her fur: warmer and lighter than his, a pale line from her brow to her nose, and a pale end of the tail. In place, before the card gets it. at: the points of the model. fur: 0 where the skin is bare. */
export function herFur(colour: { [i: number]: number }, at: ArrayLike<number>, fur: ArrayLike<number>) {
  for (let i = 0; i < fur.length; i++) {
    const k = i * 3, x = at[k]!, y = at[k + 1]!, z = at[k + 2]!, line = [0, 1, 2].map(j => (colour[k + j]! / 255) ** 2) // the shader makes a square of it
    if (!fur[i]) continue
    const light = 0.3 * line[0]! + 0.6 * line[1]! + 0.1 * line[2]!, face = soft(1.6, 1.7, y) * soft(0.12, 0.2, z), up = 1.2 + 2.1 * (1 - face), dark = 1 - soft(0.1, 0.5, light)
    const warm = [1.42, 0.97, 0.52].map(w => 1 + (w - 1) * (0.4 + 0.6 * dark))
    let to = line.map((v, j) => (1 - (1 - v) ** up) * warm[j]!)
    if (!face && z > -0.28 && y > 0.45 && y < 2) to = to.map((v, j) => v + [0.06, 0.036, 0.015][j]! * dark) // her back is brown too, her paws and the rings of her tail stay dark
    const pale = (much: number, c: number[]) => { if (much > 0) to = to.map((v, j) => v + (c[j]! - v) * much) }
    if (face && light < 0.05 && y > 1.74) to = to.map((v, j) => v + [0.05, 0.021, 0.008][j]!) // her mask is brown, not black
    pale(0.9 * face * (1 - soft(0.035, 0.075, Math.abs(x))) * soft(1.75, 1.8, y), [0.72, 0.58, 0.4]) // between her eyes and up over the brow
    pale(0.8 * face * soft(0.2, 0.235, Math.abs(x)) * (1 - soft(1.9, 1.98, y)), [0.62, 0.44, 0.26]) // her mask ends at her eyes, so her cheeks are pale
    const tail = x < -0.45 && z < -0.35 ? soft(0.74, 0.84, y) : 0
    pale(0.9 * tail, [0.66, 0.52, 0.34])
    for (let j = 0; j < 3; j++) colour[k + j] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, to[j]!))))
  }
}

/** Her fur is so light that its tips became white at her fire: the edge of moonlight that all fur has, and at dusk the fire itself, was too much for it. The shader of all fur, with less of that edge and a soft limit. uFire: how much the fire lights her, 0 to 1. At 0 nothing changes. */
export const calmer = (fur: string) => 'uniform float uFire;\n' + fur.replace('outgoingLight+=uRim*', 'outgoingLight+=(1.-.9*uFire)*uRim*').replace('#include <opaque_fragment>', `float most=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)),kept=most>.3?(.3+.6*(1.-exp((.3-most)/.6)))/most:1.;
        outgoingLight*=mix(vec3(1.),kept*vec3(.88,1.,.74),uFire);
        #include <opaque_fragment>`)

// ---- where she lies or sits

/** How wide each part of her is that can touch the ground, in metres. */
const WIDE: Record<string, number> = { hips: 0.2, spine: 0.21, chest: 0.2, head: 0.2, tail2: 0.09, tail4: 0.1, tail6: 0.09, 'thigh.L': 0.1, 'thigh.R': 0.1, 'foot.L': 0.07, 'foot.R': 0.07 }
/** The ground is dark close under her, as it is under each thing: the same sheet, for one place. at: the middle of each part, how high it is over the ground, and how wide it is. much: more than 1 at night, when that sheet is pale. */
export function under(at: readonly { x: number; z: number; high: number; wide: number }[], much = 1): Patch | null {
  const low = at.map(p => ({ ...p, k: 1 - soft(1.2, 2.6, p.high / p.wide) })).filter(p => p.k > 0.05)
  if (!low.length) return null
  const x = low.reduce((n, p) => n + p.x, 0) / low.length, z = low.reduce((n, p) => n + p.z, 0) / low.length
  return { x, z, turn: 0, key: much.toFixed(1) + ' ' + low.map(p => [p.x, p.z, p.k].map(v => Math.round(v * 25)).join()).join(' '), r: Math.max(...low.map(p => Math.hypot(p.x - x, p.z - z) + p.wide * 2)), over: () => false, trod: () => 0,
    near: (u, v) => low.reduce((n, p) => Math.max(n, much * p.k * (1 - soft(p.wide * 0.8, p.wide * 2, Math.hypot(x + u - p.x, z + v - p.z)))), 0) }
}

const V = new THREE.Vector3()
/** The same body as his with her fur. What all raccoons have in common, how grey and how wet the fur is, is his after each step of hers. */
class Her {
  readonly root = new THREE.Group() // it makes her smaller, round the point where she stands
  readonly body: Raccoon
  readonly fire = { value: 0 }
  #shells: THREE.SkinnedMesh[] = []
  #eyes: THREE.Object3D[] = []
  #common: { value: number }[] = []; #own = [{ value: 0 }, { value: 0 }]
  #was = NaN
  #wet = 0
  /** The dark ground under her. */
  readonly dark = { root: new THREE.Group(), trod: new Trod() }
  #parts: [THREE.Object3D, number][] = []; #lay = ''
  constructor(body: Raccoon) {
    this.body = body
    body.root.traverse(o => { if (o instanceof THREE.SkinnedMesh) this.#shells.push(o); else if (o instanceof THREE.Mesh && o.parent?.parent && !this.#eyes.includes(o.parent)) this.#eyes.push(o.parent) })
    const g = body.skin.geometry, c = g.attributes.color!
    herFur(c.array as Uint8Array, g.attributes.position!.array, g.attributes.fur!.array); c.needsUpdate = true
    const asked = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: '' }, make = (body.skin.material as THREE.Material).onBeforeCompile
    make.call(body.skin.material, asked as never, undefined as never)
    this.#common = [asked.uniforms.uOld, asked.uniforms.uSoak].filter(u => !!u)
    for (const m of this.#shells) {
      const mine = m.material as THREE.Material, was = mine.onBeforeCompile, [age, soaked] = this.#own, fire = this.fire
      mine.onBeforeCompile = function (s, r) { was.call(this, s, r); s.uniforms.uOld = age!; s.uniforms.uSoak = soaked!; s.uniforms.uFire = fire; s.fragmentShader = calmer(s.fragmentShader) }
      mine.customProgramCacheKey = () => 'her fur'
    }
    this.dark.root.add(this.dark.trod.root)
    this.#parts = body.skin.skeleton.bones.flatMap(b => (WIDE[b.name] ? [[b, WIDE[b.name]!] as [THREE.Object3D, number]] : []))
    this.root.add(body.root)
  }
  /** far: metres from the camera. From far away she has less fur, no eyes, and moves in fewer steps. */
  update(s: State, now: number, eye: THREE.Vector3, far: number, frame: number, still: boolean) {
    const gone = (now - this.#was) / 1000, every = far < 22 ? 1 : far < 50 ? 2 : 4
    if (!still && gone >= 0 && gone < 0.4 && frame % every) return false
    this.#was = now
    const n = far < 7 ? this.#shells.length : far < 14 ? 7 : far < 28 ? 4 : far < 60 ? 2 : 1, step = Math.max(1, this.#shells.length / n)
    const common = this.#common.map(u => u.value), jump = still || !(gone >= 0 && gone < 1.5)
    this.#wet = jump ? s.body.wet : this.#wet + (s.body.wet - this.#wet) * (1 - Math.exp(-gone / 40))
    this.root.position.set(0, 0, 0); this.root.scale.setScalar(1); this.root.updateMatrixWorld(true)
    this.body.detail(far)
    this.body.update({ ...s, body: { ...s.body, wet: this.#wet } }, now, jump ? 100 : gone, eye)
    this.#common.forEach((u, i) => { this.#own[i]!.value = u.value; u.value = common[i]! })
    this.#shells.forEach((m, i) => { m.visible = Math.floor(i / step) !== Math.floor((i - 1) / step) })
    const light = n >= this.#shells.length ? 1 : n > 4 ? 1.12 : n > 2 ? 1.3 : 1.7 // between fewer hairs one sees more of the dark under them
    for (const m of this.#shells) (m.material as THREE.MeshStandardMaterial).color.setScalar(light)
    for (const e of this.#eyes) e.visible = far < 28
    const p = this.body.root.position, y = ground(p.x, p.z)
    this.root.position.set(p.x, y, p.z).multiplyScalar(1 - SMALLER); this.root.scale.setScalar(SMALLER)
    this.#lies(s.activity.kind === 'sleep' || s.activity.kind === 'rest')
    return true
  }
  #lies(down: boolean) {
    this.root.updateMatrixWorld(true)
    const p = down ? under(this.#parts.map(([b, wide]) => { const at = b.getWorldPosition(V); return { x: at.x, z: at.z, high: at.y - ground(at.x, at.z), wide } }), 1.7 - 0.7 * soft(0.03, 0.3, air.haze.value.g)) : null, key = p?.key ?? ''
    if (key === this.#lay) return
    this.#lay = key; this.dark.trod.again(); this.dark.trod.lay(new Floors(p ? [p] : []))
  }
}

const REST = { kind: 'rest', start: 0, until: Infinity } as const
/** What her body does, in the form of his. The body takes its poses from it, so now is the time that the body gets. bed: the thing that she sleeps in. */
export function actOf(p: Where, now: number, bed?: string): Activity {
  const start = Math.floor(now / HOUR) * HOUR - HOUR, until = start + 4 * HOUR, some = (now / 1000) % 41
  switch (p.does) {
    case 'sleep': return { kind: 'sleep', start, until, bed: true, ...(bed && { on: bed }) }
    case 'sit': return { ...REST, start: now - 40_000, until } // she sat down a moment ago: who rests for longer lies down, and at her fire she would lie in the stones
    case 'tend': return some < 27 ? { kind: 'gather', what: 'stick', many: 3, start, until } : { ...REST, start, until }
    case 'forage': return some < 30 ? { kind: 'gather', what: 'berries', many: 3, start, until } : { kind: 'idle' }
    case 'drink': return some < 25 ? { kind: 'drink', start, until } : { kind: 'wash', start, until }
    // The way goes through the point where she is now, so that she is there and her legs walk.
    case 'walk': { const x = Math.sin(p.heading), z = Math.cos(p.heading); return { kind: 'walk', path: [[p.x - x, p.z - z], [p.x + x, p.z + z]], start: now - 1000 / SPEED, to: '' } }
    case 'watch': return { kind: 'idle' }
  }
}
/** A state for her body: the same sky, land and animals as his, and her own place, things and work. */
export function stateOf(s: State, p: Where, mine: Pick<State, 'built' | 'heaps' | 'fires'>, now: number): State {
  const bed = p.does === 'sleep' ? mine.built.find(b => b.what === 'bed of leaves' && Math.hypot(b.x - p.x, b.z - p.z) < 1.5)?.id : undefined
  const roof = mine.built.some(b => b.what === 'cover' && b.left <= 0 && Math.hypot(b.x - p.x, b.z - p.z) < 1.6), h = hourOf(now), wet = roof ? 0 : 0.75 * Math.min(1, 1.4 * rainAt(now, s))
  return { ...s, ...mine, x: p.x, z: p.z, heading: p.heading, activity: actOf(p, now, bed), holding: null, items: [], said: null, heard: [], carry: {}, wears: undefined, died: null, play: undefined, rows: [], pot: null, born: now - 26 * 48 * 24 * HOUR, away: 0,
    woke: now - ((h - 5 + 24) % 24) * HOUR, ate: now - 3 * HOUR, relieved: now, washed: now, drank: now, mood: { at: now, level: h > 17 && h < 22 ? 78 : 64 }, body: { ...s.body, health: 100, fade: 0, sick: 0, wet } as State['body'] }
}

// ---- her smoke

/** One tall thin veil that turns to who looks. It begins in the flames, leans with the wind and comes apart high over the trees. */
function smokeSheet() {
  const g = new THREE.PlaneGeometry(2, 1, 2, PUFFS).translate(0, 0.5, 0)
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { t: air.time, haze: air.haze, glow: air.glow, to: air.to, year: air.year, k: { value: 0 }, thick: { value: 0 } },
    vertexShader: `uniform float t;uniform vec4 year;varying vec2 u;varying float high,far,down;
      vec3 way(float h){float s=mod(t,600.);vec3 p=vec3(0.,.45+h,0.);
        p.xz+=vec2(1.,.35)*(year.z*(.2*h+.03*h*h)+.0035*h*h); // the same way as the smoke of his own fire
        float a=min(1.,h*.12);p.x+=a*(.5*sin(h*.33-s*.42)+.16*h*.12*sin(h*.8-s*.9+1.));p.z+=a*.55*sin(h*.29-s*.37+2.1);return p;}
      void main(){u=vec2(position.x,uv.y);float h=high=uv.y*uv.y*.75*${TALL}.+uv.y*.25*${TALL}.;
        vec3 p=(modelMatrix*vec4(way(h),1.)).xyz,q=(modelMatrix*vec4(way(h+.3),1.)).xyz,see=p-cameraPosition;far=length(see);down=smoothstep(.02,.4,-see.y/far);
        vec3 side=cross(normalize(q-p),see/far);float l=length(side);side=l>.05?side/l:vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        p+=side*position.x*(.16+.05*h+.0028*far);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 u;varying float high,far,down;uniform float t,k,thick;uniform vec3 haze,glow,to;${NOISE}
      void main(){float s=mod(t,600.),h=high,x=u.x,up=h/${TALL}.;
        float a=n(vec2(x*1.3+sin(h*.5-s*.4)*.4,h*.55-s*.95)),b=n(vec2(x*2.9+4.,h*1.5-s*1.9+a*1.6)),w=a*.62+b*.38;
        float edge=(1.-smoothstep(.2,1.,abs(x+(a-.5)*.75)+(b-.5)*.5))*(1.-smoothstep(.35,.95,abs(x))),away=smoothstep(30.,200.,far),d=edge*smoothstep(.12+.3*up-.2*away,.62+.25*up-.25*away,w+.22*(1.-up));
        d*=smoothstep(0.,.9,h)*exp(-(1.5-.8*away)*up)*(1.-smoothstep(.45,1.,up+(w-.5)*.35))*(1.-smoothstep(k*1.25-.25,k*1.25,up*.999));
        float veil=1.-exp(-pow(far*(.0015+.03*thick),2.)),alpha=d*mix(.34,.7,away)*(.45+.55*smoothstep(6.,24.,far))*smoothstep(1.2,4.5,far)*(1.-.85*thick)*k;
        // Thin smoke is darker than a bright sky and lighter than the dark land under it.
        vec3 c=mix(vec3(.4,.43,.5),vec3(.62,.63,.66),.3+.4*a*up)*(.03+.62*haze+.12*glow*(.7+.3*x*sign(to.x+.001)))*mix(1.,1.75,down);
        gl_FragColor=vec4(mix(c,haze,.55*veil),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.layers.set(NO_MIRROR)
  return mesh
}

// ---- what no thing of his has the form of: her ring of stones, and her prints

function ring(x: number, z: number, m: Record<Kind, THREE.Material>) {
  const o = new Parts(1), on = new THREE.Group(), y = ground(x, z)
  o.begin({ id: 'her-ring', craft: 0.8 }, new THREE.Matrix4())
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + o.rr(-0.1, 0.1), r = o.rr(0.66, 0.74), s = o.rr(0.095, 0.15), k = o.rr(0.7, 1.15), px = Math.cos(a) * r, pz = Math.sin(a) * r; o.stone(s, [px, ground(x + px, z + pz) - y + s * 0.28, pz], o.rr(0.6, 0.85), [0.95 * k, 0.9 * k, 0.84 * k]) }
  o.into(on, m); on.position.set(x, y, z)
  return on
}
const MUD = new THREE.MeshStandardMaterial({ color: 0x1d150e, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
/** A row of prints at the water: each has a pad and five long toes, as his own. */
export function prints(at: readonly Pt[]) {
  const v: number[] = [], disc = (x: number, z: number, rx: number, rz: number, turn: number) => {
    const c = Math.cos(turn), s = Math.sin(turn), p = (a: number): number[] => { const u = Math.cos(a) * rx, w = Math.sin(a) * rz, X = x + u * c + w * s, Z = z - u * s + w * c; return [X, ground(X, Z) + 0.008, Z] }, mid = [x, ground(x, z) + 0.006, z]
    for (let i = 0; i < 8; i++) v.push(...mid, ...p((i / 8) * -6.283), ...p(((i + 1) / 8) * -6.283))
  }
  at.forEach(([x, z], n) => {
    const e = 0.4, dx = ground(x + e, z) - ground(x - e, z), dz = ground(x, z + e) - ground(x, z - e), down = Math.atan2(-dx, -dz) + 0.5 - n * 0.9 // she came down to the water
    for (let i = -4; i < 5; i++) {
      const side = i % 2 ? 1 : -1, turn = down + 0.09 * side, c = Math.cos(turn), s = Math.sin(turn), along = i * 0.15, X = x + Math.sin(down) * along + Math.cos(down) * 0.075 * side, Z = z + Math.cos(down) * along - Math.sin(down) * 0.075 * side
      disc(X, Z, 0.024, 0.027, turn)
      for (let j = -2; j < 3; j++) { const u = j * 0.0145, w = 0.047 - 0.0035 * j * j; disc(X + u * c + w * s, Z - u * s + w * c, 0.0058, 0.017, turn + j * 0.2) }
    }
  })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals()
  const m = new THREE.Mesh(g, MUD); m.receiveShadow = true
  return m
}

// ---- all of it

export class OtherOne {
  readonly root: THREE.Object3D = new THREE.Group()
  /** It counts up when her shadow or her camp is another one. */
  changed = 0
  #m: Record<Kind, THREE.Material>
  #make: () => Raccoon
  #her: Her | null = null
  #smoke = smokeSheet()
  #ring: THREE.Group | null = null; #prints: THREE.Mesh | null = null
  #had = { ring: '', prints: '', camp: '' }
  #camp: Pick<State, 'built' | 'heaps' | 'fires'> = { built: [], heaps: [], fires: [] }
  #with: { built: State['built']; heaps: State['heaps']; camp: string; all: Pick<State, 'built' | 'heaps'> } | null = null
  #burn = { at: NaN, k: 0, life: '' }
  #near = false
  #frame = 0; #last = NaN; #waits = 0
  #seen = new THREE.Vector3()

  /** raccoon: makes a second body of the same model. It takes some time, so only when she is near. */
  constructor(materials: unknown, raccoon: () => Raccoon) { this.#m = materials as Record<Kind, THREE.Material>; this.#make = raccoon; this.root.add(this.#smoke) }

  /** How much her fire burns, 0 to 1. It comes and goes in some minutes, and it is the same for each window. */
  #burning(o: OtherShown, now: number, life: State) {
    const at = Math.floor(now / 1000), of = `${life.sky?.length ?? 0}`
    if (at !== this.#burn.at || of !== this.#burn.life) { let n = 0; for (let i = 0; i < 6; i++) n += Number(smokes(o, now - i * 24_000, life)); this.#burn = { at, k: n / 6, life: of } }
    return this.#burn.k
  }
  #isNear(o: OtherShown, camera: THREE.Camera, phone: boolean) {
    const c = camera.position, d = Math.hypot(o.camp[0] - c.x, ground(...o.camp) - c.y, o.camp[1] - c.z), most = phone ? PHONE : NEAR
    return (this.#near = d < most + (this.#near ? 8 : 0))
  }
  #things(o: OtherShown, now: number, life: State) {
    const k = this.#burning(o, now, life), camp = campThings(o, now, k), key = JSON.stringify([camp.built.map(b => [b.id, b.x, b.z, b.turn, Math.round(b.left * 40)]), camp.heaps])
    if (key !== this.#had.camp) { this.#had.camp = key; this.#camp = camp; this.changed++ } else this.#camp = { ...this.#camp, fires: camp.fires }
    return this.#camp
  }

  /** His state with her camp in it, for the code that draws what is built, what lies there and what burns. The same state when nobody is near her camp. Only for drawing. */
  among(o: OtherShown | undefined, s: State, now: number, camera: THREE.Camera, phone: boolean): State {
    if (!o || !this.#isNear(o, camera, phone)) return s
    const mine = this.#things(o, now, s), was = this.#with
    if (!was || was.built !== s.built || was.heaps !== s.heaps || was.camp !== this.#had.camp) this.#with = { built: s.built, heaps: s.heaps, camp: this.#had.camp, all: { built: [...s.built, ...mine.built], heaps: [...s.heaps, ...mine.heaps] } }
    return { ...s, ...this.#with!.all, fires: [...s.fires, ...mine.fires] }
  }

  update(o: OtherShown | undefined, s: State, now: number, camera: THREE.Camera, phone: boolean): void {
    this.root.visible = !!o
    if (!o) return
    this.#frame++
    const c = camera.position, [x, z] = o.camp, far = Math.hypot(x - c.x, z - c.z), near = this.#isNear(o, camera, phone), mine = near ? this.#things(o, now, s) : this.#camp, fire = near ? mine.fires[0] : undefined
    this.#smokes(o, s, now, far)
    // The stones of her ring.
    const at = fire ? `${fire.x.toFixed(2)},${fire.z.toFixed(2)}` : ''
    if (at && at !== this.#had.ring) { this.#had.ring = at; this.#drop(this.#ring); this.root.add(this.#ring = ring(fire!.x, fire!.z, this.#m)); this.changed++ }
    if (this.#ring) this.#ring.visible = near
    this.#mud(o, now, c)
    this.#body(o, s, now, camera, phone, mine)
  }
  #drop(g: THREE.Object3D | null) { g?.removeFromParent(); g?.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose() }) }

  #smokes(o: OtherShown, s: State, now: number, far: number) {
    const m = this.#smoke, k = far < SMOKE ? this.#burning(o, now, s) * (1 - soft(0.02, 0.3, rainAt(now, s))) * (1 - 0.6 * snowfall(now, s)) * (1 - soft(SMOKE - 50, SMOKE, far)) : 0
    m.visible = k > 0.01
    if (!m.visible) return
    const ring = campAt(o, now).find(t => t.what === 'fire ring'), x = ring?.x ?? o.camp[0], z = ring?.z ?? o.camp[1]
    m.position.set(x, ground(x, z), z)
    m.material.uniforms.k!.value = k; m.material.uniforms.thick!.value = mist(now, s)
  }
  #mud(o: OtherShown, now: number, c: THREE.Vector3) {
    const all = printsAt(o, now), near = all.filter(([x, z]) => Math.hypot(x - c.x, z - c.z) < 35), key = near.length ? all.map(p => p.map(v => v.toFixed(2)).join()).join(' ') : ''
    if (key && key !== this.#had.prints) { this.#had.prints = key; this.#drop(this.#prints); this.root.add(this.#prints = prints(all)) }
    if (this.#prints) this.#prints.visible = !!key
  }
  #body(o: OtherShown, s: State, now: number, camera: THREE.Camera, phone: boolean, mine: Pick<State, 'built' | 'heaps' | 'fires'>) {
    const p = otherAt(o, now, s), far = Math.hypot(p.x - camera.position.x, ground(p.x, p.z) - camera.position.y, p.z - camera.position.z), seen = far < (phone ? PHONE : NEAR)
    const live = now > this.#last && now - this.#last < 400; this.#last = now
    if (seen && !this.#her && live && this.#waits++ < 12) return // first her camp and then she, so that no single picture takes long. A picture that stands alone has all
    if (seen && !this.#her) { this.#her = new Her(this.#make()); this.root.add(this.#her.root, this.#her.dark.root) }
    const her = this.#her
    if (!her) return
    if (her.root.visible !== seen) { her.root.visible = her.dark.root.visible = seen; this.changed++ }
    if (!seen) return
    const f = mine.fires[0], day = soft(0.03, 0.3, air.haze.value.g)
    her.fire.value = f ? this.#burning(o, now, s) * (1 - soft(2, 7, Math.hypot(f.x - p.x, f.z - p.z))) * (1 - 0.4 * day) : 0
    if (her.update(stateOf(s, p, mine, now + LATER), now + LATER, camera.position, far, this.#frame, this.#frame < 2)) {
      her.body.mirrored(p.does === 'drink' && far < 25)
      if (this.#seen.distanceToSquared(her.body.root.position) > 0.0004 && far < 40) { this.#seen.copy(her.body.root.position); this.changed++ }
    }
  }
}

/** Her camp on the map: a small shelter with a thread of smoke. It is asked only when he has seen it. */
export function drawOnMap(c: CanvasRenderingContext2D, o: OtherShown, toPx: (x: number, z: number) => [number, number]): void {
  const [x, y] = toPx(...o.camp), r = Math.max(5, c.canvas.width / 90)
  if (x < -r || y < -r || x > c.canvas.width + r || y > c.canvas.height + r) return
  c.save()
  c.lineJoin = c.lineCap = 'round'
  c.beginPath(); c.moveTo(x - r, y + r * 0.6); c.lineTo(x, y - r * 0.7); c.lineTo(x + r, y + r * 0.6); c.closePath()
  c.fillStyle = '#c9a56a'; c.fill(); c.strokeStyle = '#3a2a1a'; c.lineWidth = r * 0.22; c.stroke()
  c.beginPath(); c.moveTo(x, y - r * 1.05); c.bezierCurveTo(x + r * 0.5, y - r * 1.5, x - r * 0.4, y - r * 1.8, x + r * 0.2, y - r * 2.4)
  c.strokeStyle = '#3a2a1a90'; c.lineWidth = r * 0.42; c.stroke(); c.strokeStyle = '#f1ece2'; c.lineWidth = r * 0.24; c.stroke()
  c.restore()
}
