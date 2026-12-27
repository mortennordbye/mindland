import * as THREE from 'three'
import { animalSpots, BIRDS, birdAt, BUTTERFLIES, butterflies, butterflyAt, FISH, fishAt, hogAt } from '../shared/animals.ts'
import { ground, height, water } from '../shared/land.ts'
import { type State } from '../shared/state.ts'
import { air, material, NO_MIRROR, tinted } from './air.ts'
import { bit, joined, thing, type V3 } from './things.ts'
import type { Animal, Animals } from './animals.ts'
import { Beasts, RIM, type Pie } from './beasts.ts'

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1)
// Fixed random numbers, so that each window shows the same animals.
let seed = 77
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a: number, b: number) => a + (b - a) * rnd()
const attribute = (g: THREE.BufferGeometry, name: string, size: number, at: (i: number) => number[]) => { const n = g.attributes.position!.count, a = new Float32Array(n * size); for (let i = 0; i < n; i++) a.set(at(i), i * size); g.setAttribute(name, new THREE.BufferAttribute(a, size)) }
const instanced = (g: THREE.BufferGeometry, name: string, size: number, n: number, at?: (i: number) => number[]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); if (at) for (let i = 0; i < n; i++) a.set(at(i), i * size); g.setAttribute(name, a); return a }
const ball = (x: number, y: number, z: number, w = 18, h = 12) => new THREE.SphereGeometry(1, w, h).scale(x, y, z)
const rgb = (c: number) => new THREE.Color(c).toArray() as number[]

/** One mesh for the whole animal: the shader moves the legs and the head, and rolls it up into a ball. */
function hedgehog() {
  const list: THREE.BufferGeometry[] = [], C = [0, 0.14, -0.01] as const
  // kind: 0 body, 1 leg, 2 head. Without a place in the ball, a part goes into the middle.
  const put = (g: THREE.BufferGeometry, kind: number, pivot: [number, number] = [0, 0], phase = 0, round?: (i: number) => number[]) => {
    attribute(g, 'aPart', 4, () => [kind, ...pivot, phase]); attribute(g, 'aBall', 3, round ?? (() => [...C])); list.push(g)
  }
  const A = [0.125, 0.118, 0.182] as const, skin = bit(0x4a3626, ball(1, 1, 1, 24, 16)), p = skin.attributes.position!
  const inBall = Array.from({ length: p.count }, (_, i) => [C[0] + p.getX(i) * 0.115, C[1] + p.getY(i) * 0.115, C[2] + p.getZ(i) * 0.115])
  skin.applyMatrix4(M.compose(P.set(0, 0.135, -0.01), Q.identity(), new THREE.Vector3(A[0], A[1], A[2])))
  put(skin, 0, undefined, 0, i => inBall[i]!)
  put(bit(0xb59a78, ball(0.118, 0.075, 0.17), [0, 0.098, 0.004]), 0)
  // The spines: thin three-sided needles, dark at the skin and pale at the tip, that lie back a little.
  const N = 1500, pos: number[] = [], nor: number[] = [], col: number[] = [], rounded: number[] = [], dark = rgb(0x36241a), mid = rgb(0x7a5836), pale = rgb(0xe2bf86)
  for (let i = 0; i < N; i++) {
    const y = -0.22 + (1.22 * (i + 0.5)) / N, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    const bare = d.z > (d.y > 0.22 ? 0.96 : 0.6) // the face. These spines show only in the ball
    const y2 = Math.min(1, ((y + 0.22) / 1.22) * 2 - 1), r2 = Math.sqrt(Math.max(0, 1 - y2 * y2)), e = new THREE.Vector3(Math.cos(a) * r2, y2, Math.sin(a) * r2)
    const long = rr(0.045, 0.064), base = new THREE.Vector3(d.x * A[0], 0.135 + d.y * A[1], d.z * A[2] - 0.01), out = new THREE.Vector3(d.x / A[0], d.y / A[1], d.z / A[2]).normalize().add(new THREE.Vector3(rr(-0.25, 0.25), rr(-0.1, 0.25), -0.75 + rr(-0.2, 0.2))).normalize()
    const base2 = e.clone().multiplyScalar(0.112).add(new THREE.Vector3(...C)), out2 = e.clone().add(new THREE.Vector3(rr(-0.3, 0.3), rr(-0.3, 0.3), rr(-0.3, 0.3))).normalize()
    const needle = (b: THREE.Vector3, o: THREE.Vector3, l: number) => { const u = new THREE.Vector3(0, 1, 0.3).cross(o).normalize().multiplyScalar(0.0046), v = o.clone().cross(u); const c = [0, 2.094, 4.189].map(q => b.clone().addScaledVector(u, Math.cos(q)).addScaledVector(v, Math.sin(q))), t = b.clone().addScaledVector(o, l); return [0, 1, 2].flatMap(k => [c[k]!, c[(k + 1) % 3]!, t]) }
    const n = out.clone().lerp(new THREE.Vector3(d.x, d.y + 0.4, d.z), 0.6).normalize(), tip = rnd() < 0.75 ? pale : mid
    needle(base, out, long * (d.z > 0.7 ? 0.8 : 1)).forEach((v, k) => { if (bare) v.set(0, 0.13, 0); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(...(k % 3 === 2 ? tip : dark)) })
    needle(base2, out2, long).forEach(v => rounded.push(v.x, v.y, v.z))
  }
  const spines = new THREE.BufferGeometry()
  spines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); spines.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); spines.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  put(spines, 0, undefined, 0, i => rounded.slice(i * 3, i * 3 + 3))
  const neck: [number, number] = [0.125, 0.12]
  // Short pale fur where the spines end and round the cheeks, so that the face does not look like plastic.
  const fur: number[] = [], furN: number[] = [], furC: number[] = [], straw = rgb(0xd9bd92), earth = rgb(0x9a7a56)
  for (let i = 0; i < 900; i++) {
    const y = 1 - (2 * (i + 0.5)) / 900, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    if (d.z > 0.78 || (d.z > 0.45 && Math.abs(d.x) > 0.3 && y > 0 && y < 0.5)) continue
    const b = new THREE.Vector3(d.x * 0.075, 0.118 + y * 0.069, 0.145 + d.z * 0.074), o = d.clone().add(new THREE.Vector3(rr(-0.2, 0.2), rr(-0.3, 0.1), -0.9)).normalize(), u = new THREE.Vector3(0, 1, 0.2).cross(o).normalize().multiplyScalar(0.0032), tip = b.clone().addScaledVector(o, rr(0.014, 0.026))
    for (const v of [b.clone().add(u), b.clone().sub(u), tip]) { fur.push(v.x, v.y, v.z); furN.push(d.x, d.y, d.z); furC.push(...(v === tip ? straw : earth)) }
  }
  const coat = new THREE.BufferGeometry()
  coat.setAttribute('position', new THREE.Float32BufferAttribute(fur, 3)); coat.setAttribute('normal', new THREE.Float32BufferAttribute(furN, 3)); coat.setAttribute('color', new THREE.Float32BufferAttribute(furC, 3))
  put(coat, 2, neck)
  const face = (c: number, g: THREE.BufferGeometry, at: V3, turn?: V3) => put(bit(c, g, at, turn), 2, neck)
  face(0xb99a74, ball(0.076, 0.07, 0.075), [0, 0.118, 0.145]); face(0xcdb390, ball(0.05, 0.043, 0.07), [0, 0.1, 0.198]); face(0xb99a74, ball(0.026, 0.024, 0.045), [0, 0.095, 0.25])
  face(0x120e0c, ball(0.0125, 0.0115, 0.0115), [0, 0.1, 0.294])
  for (const k of [-1, 1]) {
    face(0x0b0908, ball(0.0115, 0.0125, 0.0115), [k * 0.041, 0.133, 0.218]); face(0xffffff, ball(0.003, 0.003, 0.003, 6, 5), [k * 0.045, 0.1385, 0.2275])
    face(0x8a6a4c, ball(0.021, 0.022, 0.008), [k * 0.057, 0.176, 0.152], [-0.1, k * 0.5, 0]); face(0x5a4030, ball(0.0135, 0.0145, 0.0075), [k * 0.0585, 0.1755, 0.1565], [-0.1, k * 0.5, 0])
    for (const z of [0.09, -0.105]) {
      const phase = (k > 0) === (z > 0) ? 0 : Math.PI, leg = (c: number, g: THREE.BufferGeometry, at: V3) => put(bit(c, g, at), 1, [0.085, z], phase)
      leg(0x6e543c, new THREE.CapsuleGeometry(0.021, 0.045, 4, 10), [k * 0.073, 0.05, z]); leg(0x7e6248, ball(0.021, 0.0135, 0.032), [k * 0.075, 0.0135, z + 0.014])
      for (const t of [-1, 0, 1]) leg(0x2b2019, ball(0.004, 0.004, 0.009, 6, 5), [k * 0.075 + t * 0.011, 0.01, z + 0.045])
    }
  }
  const uniforms = { uGait: { value: new THREE.Vector4() }, uRoll: { value: 0 } }
  const m = material({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }, {
    uniforms, vhead: 'attribute vec4 aPart;attribute vec3 aBall;uniform vec4 uGait;uniform float uRoll;',
    vbody: `if(aPart.x>.5){vec2 q=transformed.yz-aPart.yz;float an=aPart.x<1.5?sin(uGait.x+aPart.w)*uGait.y*.75:uGait.z;q=mat2(cos(an),sin(an),-sin(an),cos(an))*q;transformed.yz=q+aPart.yz;
      if(aPart.x>1.5){vec2 h=transformed.xz-vec2(0.,aPart.z);transformed.xz=mat2(cos(uGait.w),-sin(uGait.w),sin(uGait.w),cos(uGait.w))*h+vec2(0.,aPart.z);}else transformed.y+=max(0.,cos(uGait.x+aPart.w))*uGait.y*.016;}
      transformed=mix(transformed,aBall,uRoll);`, normal: RIM,
  })
  return { mesh: new THREE.Mesh(joined(list), m), uniforms }
}

/** All birds are one drawing call. The colours belong to the bird, the zones to the shape. */
function birds() {
  const list: THREE.BufferGeometry[] = []
  const put = (zone: number, g: THREE.BufferGeometry, fold?: (i: number) => number[], side = 0) => { const p = g.attributes.position!; attribute(g, 'aFold', 3, fold ?? (i => [p.getX(i), p.getY(i), p.getZ(i)])); attribute(g, 'aZone', 2, () => [zone, side]); list.push(g) }
  const o = (g: THREE.BufferGeometry, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) => { const a = bit(0xffffff, g, at, turn); a.deleteAttribute('color'); return a }
  put(0, o(ball(0.034, 0.036, 0.064), [0, 0.075, 0])); put(1, o(ball(0.0305, 0.031, 0.047), [0, 0.0665, 0.0215])); put(4, o(ball(0.0275, 0.028, 0.045), [0, 0.063, -0.015]))
  put(5, o(ball(0.0265, 0.0255, 0.028), [0, 0.113, 0.05])); put(1, o(ball(0.019, 0.019, 0.02), [0, 0.103, 0.0605]))
  put(2, o(new THREE.ConeGeometry(0.0068, 0.026, 7), [0, 0.1115, 0.087], [Math.PI / 2, 0, 0]))
  for (const k of [-1, 1]) {
    put(3, o(ball(0.0046, 0.0046, 0.0046, 8, 6), [k * 0.0215, 0.1195, 0.0615]))
    const legs = o(new THREE.CylinderGeometry(0.0018, 0.0018, 0.045, 5), [k * 0.012, 0.022, 0.002]), foot = o(new THREE.BoxGeometry(0.012, 0.002, 0.026), [k * 0.012, 0.0012, 0.006])
    for (const g of [legs, foot]) put(6, g)
    // The wing is a small grid: s goes to the tip, c to the back edge. It has one shape in flight and one on the body.
    const spread: number[] = [], fold: number[] = [], S = 6, C = 2
    const at = (s: number, c: number) => { const chord = 0.074 * (1 - 0.55 * s * s); spread.push(k * (0.02 + s * 0.15), 0.092 + 0.006 * Math.sin(c * 3.1), 0.036 - c * chord - s * s * 0.034); fold.push(k * (0.035 - 0.02 * s * s + 0.002), 0.097 - c * 0.04 * (1 - 0.6 * s) - s * 0.022, 0.042 - s * 0.135 - c * 0.006) }
    for (let i = 0; i < S; i++) for (let j = 0; j < C; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) at((i + a) / S, (j + b) / C)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(spread, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(spread.map((_, i) => (i % 3 === 1 ? 0.8 : i % 3 === 0 ? k * 0.6 : 0)), 3))
    put(7, g, i => fold.slice(i * 3, i * 3 + 3), k)
  }
  const tail = new THREE.BoxGeometry(0.03, 0.004, 0.085)
  put(7, o(tail, [0, 0.082, -0.09], [-0.12, 0, 0]))
  const g = joined(list), n = BIRDS.length
  type Coat = { back: number; breast: number; belly: number; cap: number; wing: number; beak: number }
  const coats: Record<string, Coat> = {
    robin: { back: 0x6a5238, breast: 0xd9682a, belly: 0xe4dccb, cap: 0x6a5238, wing: 0x55402c, beak: 0x3a2f28 }, 'blue tit': { back: 0x7f9a58, breast: 0xefd04a, belly: 0xf0dc7a, cap: 0x3a78c0, wing: 0x3d6ea8, beak: 0x2c2a2a },
    blackbird: { back: 0x1d1a1b, breast: 0x221e1e, belly: 0x262222, cap: 0x1b1819, wing: 0x171516, beak: 0xf0a020 }, sparrow: { back: 0x8a6847, breast: 0xb9a78f, belly: 0xd8ccba, cap: 0x74563c, wing: 0x5e432d, beak: 0x4a3c30 },
  }
  for (const k of ['back', 'breast', 'belly', 'cap', 'wing', 'beak'] as const) instanced(g, `c_${k}`, 3, n, i => rgb(coats[BIRDS[i]!]![k]))
  const pose = instanced(g, 'aPose', 2, n)
  const m = material({ side: THREE.DoubleSide, roughness: 0.8 }, {
    vhead: 'attribute vec3 aFold,c_back,c_breast,c_belly,c_cap,c_wing,c_beak;attribute vec2 aZone,aPose;varying vec3 vCoat;',
    vbody: `float z=aZone.x;vCoat=z<.5?c_back:z<1.5?c_breast:z<2.5?c_beak:z<3.5?vec3(.01):z<4.5?c_belly:z<5.5?c_cap:z<6.5?vec3(.16,.1,.07):c_wing;
      if(aZone.y!=0.){float s=abs(position.x)-.02,a=aPose.y*(.75+2.2*s)*aZone.y;vec2 q=vec2(position.x-aZone.y*.02,position.y-.092);q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;transformed=mix(aFold,vec3(q.x+aZone.y*.02,q.y+.092,position.z),aPose.x);}
      if(z>5.5&&z<6.5)transformed=mix(transformed,vec3(transformed.x,.05,-.03),aPose.x);`,
    head: 'varying vec3 vCoat;', body: 'diffuseColor.rgb=vCoat;', normal: RIM,
  })
  const mesh = new THREE.InstancedMesh(g, m, n)
  return { mesh, pose }
}

function wings() {
  const list: THREE.BufferGeometry[] = []
  for (const k of [-1, 1]) for (const [x, z, a, b, r] of [[0.021, 0.011, 0.022, 0.016, 0.5], [0.0165, -0.013, 0.0165, 0.0135, -0.5]] as const) {
    const edge = bit(0x5a4a40, new THREE.CircleGeometry(1, 14).scale(a, b, 1).rotateX(-Math.PI / 2), [k * x, 0, z], [0, -k * r, 0]), inner = bit(0xffffff, new THREE.CircleGeometry(1, 14).scale(a * 0.86, b * 0.84, 1).rotateX(-Math.PI / 2), [k * x * 0.95, 0.0006, z], [0, -k * r, 0])
    for (const g of [edge, inner]) { attribute(g, 'aSide', 1, () => [k]); list.push(g) }
  }
  const body = bit(0x2a211c, ball(0.0022, 0.0022, 0.015, 8, 6)); attribute(body, 'aSide', 1, () => [0]); list.push(body)
  const g = joined(list), flap = instanced(g, 'aFlap', 1, BUTTERFLIES)
  const m = material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }, { through: 0.6, vhead: 'attribute float aSide,aFlap;', vbody: 'float fa=(.35+aFlap*.85)*1.05;transformed=vec3(position.x*cos(fa),position.y+abs(position.x)*sin(fa),position.z);' })
  const mesh = new THREE.InstancedMesh(g, m, BUTTERFLIES)
  for (let i = 0; i < BUTTERFLIES; i++) mesh.setColorAt(i, new THREE.Color([0xf6f3e6, 0xf2d23e, 0xe8842c, 0x5b8fdc, 0xf6f3e6][i % 5]!))
  return { mesh, flap }
}

/** The water shows mostly the sky, so the fish lie as flat shapes just under its skin. */
function fish() {
  const n = 26, p: number[] = [], wide = (t: number) => (t < 0.72 ? 0.036 * Math.sin(Math.PI * Math.min(1, 0.06 + t * 1.18)) ** 0.75 + 0.006 : 0.008 + (t - 0.72) * 0.17)
  const fin = (k: number) => p.push(k * 0.03, 0, 0.06, k * 0.085, 0, 0.005, k * 0.032, 0, 0.02)
  fin(-1) // seen from above it lies under the body, so it is painted first. All of a fish is painted in one turn
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, z = (t: number) => 0.15 - t * 0.36, w = [wide(a), wide(b)] as const; p.push(-w[0], 0, z(a), w[0], 0, z(a), w[1], 0, z(b), -w[0], 0, z(a), w[1], 0, z(b), -w[1], 0, z(b)) }
  fin(1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  const kind = instanced(g, 'aFish', 2, FISH, i => [i * 1.7, i % 3]), up = instanced(g, 'aUp', 1, FISH)
  const m = material({ side: THREE.DoubleSide, roughness: 0.35, transparent: true, forceSinglePass: true, depthWrite: false }, {
    vhead: 'attribute vec2 aFish;attribute float aUp;varying vec3 vF;varying float vUp;',
    vbody: 'vF=vec3(position.xz,aFish.x+aFish.y*10.);vUp=aUp;transformed.x+=sin(uTime*5.+aFish.x*3.+position.z*16.)*.022*smoothstep(.1,-.2,position.z);',
    head: 'varying vec3 vF;varying float vUp;',
    body: `float kd=floor(vF.z/10.+.001),q=vF.z-kd*10.,pt=smoothstep(.1,.2,sin(vF.y*31.+q*5.)*sin(vF.x*38.+vF.y*13.+q*3.));vec3 fc=kd<.5?mix(vec3(.95,.92,.86),vec3(.85,.14,.03),pt):kd<1.5?vec3(.93,.42,.05):mix(vec3(.88,.22,.04),vec3(.96,.93,.88),pt*.8);
      diffuseColor=vec4(mix(fc*mix(1.,.45,smoothstep(.008,.036,abs(vF.x))*.6),vec3(.03,.13,.11),.18*(1.-vUp)),mix(.72,1.,vUp)*(vF.y<-.13?.65:1.));`,
  })
  const mesh = new THREE.InstancedMesh(g, m, FISH)
  mesh.renderOrder = 1
  return { mesh, up, kind }
}

/** A box with its wood grain along the longest side. */
function plank(w: number, h: number, d: number, at: V3, turn: V3 = [0, 0, 0]) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position!, n = g.attributes.normal!, uv = g.attributes.uv!, size = [w, h, d], long = size.indexOf(Math.max(...size)), o = rnd() * 3
  for (let i = 0; i < p.count; i++) { const N = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), face = N.indexOf(Math.max(...N)), v = [p.getX(i), p.getY(i), p.getZ(i)], [a, c] = [0, 1, 2].filter(k => k !== face) as [number, number]; uv.setXY(i, v[a === long ? c : a]! / 1.4 + o, v[a === long ? a : c]! / 1.4 + o) }
  return g.applyMatrix4(M.compose(new THREE.Vector3(...at), Q.setFromEuler(new THREE.Euler(...turn)), ONE))
}

/** The animals, and the few things that belong to them and to the finds: the heap of leaves, the shelf and the mailbox. */
export class Wildlife {
  #hog = hedgehog()
  #body = new THREE.Group()
  #shade: THREE.Mesh
  #birds = birds()
  #wings = wings()
  #fish = fish()
  #home = this.#heap()
  #flag = new THREE.Group()
  #post = new THREE.Group()
  #roll = 0; #last = 0; #heading = 0

  #beasts: Beasts; #animals: Animals

  /** item: the shape of a thing that thing() does not know. */
  constructor(scene: THREE.Scene, item: (id: string) => THREE.Object3D, animals: Animals) {
    this.#animals = animals
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d')!, r = x.createRadialGradient(32, 32, 4, 32, 32, 32)
    r.addColorStop(0, '#000b'); r.addColorStop(0.5, '#0007'); r.addColorStop(1, '#0000'); x.fillStyle = r; x.fillRect(0, 0, 64, 64)
    this.#shade = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
    this.#shade.position.y = 0.02
    this.#hog.mesh.frustumCulled = false; this.#hog.mesh.receiveShadow = true
    this.#body.add(this.#hog.mesh, this.#shade)
    for (const m of [this.#birds.mesh, this.#wings.mesh, this.#fish.mesh]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage) }
    this.#birds.mesh.receiveShadow = this.#wings.mesh.receiveShadow = true
    scene.add(this.#body, this.#birds.mesh, this.#wings.mesh, this.#fish.mesh, this.#home)
    this.#mailbox(scene)
    this.#beasts = new Beasts(scene, this.#shade.material as THREE.MeshBasicMaterial, () => { const { mesh, uniforms } = hedgehog(); mesh.frustumCulled = false; mesh.receiveShadow = true; return { mesh, gait: uniforms.uGait } }, item, animals)
    for (const o of [this.#hog.mesh, this.#shade, this.#birds.mesh, this.#wings.mesh, this.#fish.mesh]) o.layers.set(NO_MIRROR)
  }

  /** When the bodies stand. */
  after() { this.#beasts.after() }
  thing(id: string) { return thing(id) }

  /** The bed of the hedgehog: old leaves and sticks, with a dark way in. */
  #heap() {
    const list: THREE.BufferGeometry[] = [bit(0x3a2a1a, ball(0.42, 0.3, 0.42, 16, 10), [0, 0, 0])], browns = [0x7a5230, 0x94632f, 0x5d3d24, 0xa8773c, 0x6e4a2c], face = 0 // the way in is to +z
    for (let i = 0; i < 420; i++) {
      const a = rnd() * 6.283, y = rnd() ** 0.8, k = Math.sqrt(1 - y * y), d = Math.abs(Math.atan2(Math.sin(a - face), Math.cos(a - face)))
      if (d < 0.36 && y < 0.62) continue
      const leaf = new THREE.PlaneGeometry(rr(0.05, 0.085), rr(0.08, 0.13)), p = leaf.attributes.position!
      p.setXYZ(0, p.getX(0) * 0.3, p.getY(0), 0.014); p.setXYZ(1, p.getX(1) * 0.3, p.getY(1), 0.014)
      list.push(bit(browns[i % 5]!, leaf, [Math.sin(a) * k * rr(0.42, 0.5), y * 0.33 + 0.01, Math.cos(a) * k * rr(0.42, 0.5)], [-1.57 + rr(-0.6, 0.6) + k * 0.5 * Math.cos(a), rnd() * 6, k * 0.5 * Math.sin(a) + rr(-0.5, 0.5)]))
    }
    list.push(bit(0x0a0705, ball(0.15, 0.15, 0.1, 14, 10), [Math.sin(face) * 0.4, 0.09, Math.cos(face) * 0.4], [0, face, 0]))
    for (let i = 0; i < 9; i++) list.push(bit(0x5b4632, new THREE.CylinderGeometry(0.009, 0.013, rr(0.4, 0.75), 6), [rr(-0.25, 0.25), rr(0.2, 0.33), rr(-0.25, 0.25)], [1.57 + rr(-0.4, 0.4), 0, rnd() * 6]))
    const m = new THREE.Mesh(joined(list), material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }))
    m.receiveShadow = m.castShadow = true; m.visible = false
    return m
  }

  #mailbox(scene: THREE.Scene) {
    const at = this.#post, green = 0x3e6550
    const post = new THREE.Mesh(joined([plank(0.085, 1.05, 0.085, [0, 0.4, 0]), plank(0.05, 0.05, 0.3, [0, 0.72, 0.1], [0.75, 0, 0])]), tinted('rough_wood', 1.7, 1.25, 0.95))
    // The box: a round top like an old mailbox, with a door to the house.
    const arch = new THREE.Shape(); arch.moveTo(-0.11, 0); arch.lineTo(-0.11, 0.12); arch.absarc(0, 0.12, 0.11, Math.PI, 0, true); arch.lineTo(0.11, 0); arch.closePath()
    const door = new THREE.Shape(); door.moveTo(-0.095, 0.012); door.lineTo(-0.095, 0.12); door.absarc(0, 0.12, 0.095, Math.PI, 0, true); door.lineTo(0.095, 0.012); door.closePath()
    const box = new THREE.Mesh(joined([bit(green, new THREE.ExtrudeGeometry(arch, { depth: 0.4, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }), [0, 0.925, -0.2]), bit(0x4d7a62, new THREE.ExtrudeGeometry(door, { depth: 0.008, bevelEnabled: false, curveSegments: 14 }), [0, 0.925, 0.205]), bit(0xc9a24a, ball(0.013, 0.013, 0.013, 10, 8), [0, 1.11, 0.222])]), material({ vertexColors: true, roughness: 0.45, metalness: 0.15 }))
    const flag = new THREE.Mesh(joined([bit(0xb8322a, new THREE.BoxGeometry(0.008, 0.19, 0.016), [0, 0.095, 0]), bit(0xb8322a, new THREE.BoxGeometry(0.008, 0.062, 0.095), [0, 0.158, -0.04]), bit(0x8d8d8a, new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12).rotateZ(Math.PI / 2))]), box.material)
    this.#flag.position.set(0.123, 1.01, 0.06); this.#flag.add(flag)
    for (const o of [post, box, flag]) o.castShadow = o.receiveShadow = true
    at.add(post, box, this.#flag); at.visible = false
    scene.add(at)
  }

  /** Moves them, and gives those that get a body from a file. */
  update(s: State, now: number, camera: THREE.Camera, pies: readonly Pie[] = []): Animal[] {
    const t = (now / 1000) % 100000, dt = Math.min(0.2, Math.max(0, (now - this.#last) / 1000)), first = now - this.#last > 5000 || now < this.#last, ease = (k: number) => (first ? 1 : 1 - Math.exp(-dt * k))
    this.#last = now
    const beings = this.#beasts.update(s, now, camera, pies)
    // The hedgehog
    const { den, door } = animalSpots() // its bed, and where it comes out
    this.#home.position.set(den[0], ground(...den), den[1]); this.#home.rotation.y = Math.atan2(door[0] - den[0], door[1] - den[1])
    const h = hogAt(s.wild.hog, now, s.built), walks = h.does === 'walk', u = this.#hog.uniforms, near = Math.hypot(h.x - camera.position.x, h.z - camera.position.z) < 30
    const out = h.does !== 'den' && near, made = out && this.#animals.has('hedgehog'); this.#body.visible = out && !made
    if (made) beings.push({ id: 'hedgehog', kind: 'hedgehog', x: h.x, y: h.y, z: h.z, heading: h.heading, walked: h.walked, does: h.does === 'den' ? 'stand' : h.does, pace: s.wild.hog.pace, size: 1 })
    this.#roll += ((h.does === 'ball' ? 1 : 0) - this.#roll) * ease(7)
    const off = Math.atan2(Math.sin(h.heading - this.#heading), Math.cos(h.heading - this.#heading))
    this.#heading += off * ease(5)
    const step = h.walked * 34, slope = Math.atan2(height(h.x + Math.sin(h.heading) * 0.15, h.z + Math.cos(h.heading) * 0.15) - height(h.x - Math.sin(h.heading) * 0.15, h.z - Math.cos(h.heading) * 0.15), 0.3)
    this.#body.position.set(h.x, h.y + (walks ? 0.006 * Math.abs(Math.sin(step)) : 0) - (h.does === 'sit' ? 0.02 : 0), h.z)
    this.#body.rotation.set(-slope, this.#heading, walks ? 0.045 * Math.sin(step) : 0, 'YXZ')
    const breath = 1 + 0.012 * Math.sin(t * 3)
    this.#hog.mesh.scale.set(breath, breath, 1)
    const down = h.does === 'eat' || h.does === 'drink' ? 0.42 + 0.1 * Math.sin(t * 9) : h.does === 'sniff' ? 0.3 + 0.1 * Math.sin(t * 6) * Math.max(0, Math.sin(t * 0.8)) : h.does === 'look' ? -0.22 : walks ? 0.12 + 0.05 * Math.sin(step * 2) : 0.05
    u.uGait.value.set(step, walks ? 1 : 0, down, h.does === 'sniff' ? 0.4 * Math.sin(t * 0.9) : h.does === 'look' || h.does === 'sit' ? 0.25 * Math.sin(t * 0.5) : 0)
    u.uRoll.value = this.#roll
    const ground_ = s.items.filter(i => !i.on && i.id !== s.holding && Math.hypot(i.x - camera.position.x, i.z - camera.position.z) < 14).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]
    air.small.value.set(out ? h.x : 1e6, h.z, ground_?.x ?? 1e6, ground_?.z ?? 0)
    const post = s.built.find(b => b.what === 'mailbox')
    this.#post.visible = !!post
    if (post) { this.#post.position.set(post.x, ground(post.x, post.z), post.z); this.#post.rotation.y = post.turn + Math.PI }
    this.#flag.rotation.x = s.wild.mail.length ? 0 : -Math.PI / 2

    let n = 0
    for (let i = 0; i < BIRDS.length; i++) {
      const b = birdAt(s, i, now)
      if (b) M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.open ? -b.pitch : -0.3 + 1.15 * b.peck, b.heading, 0)), ONE).scale(new THREE.Vector3(1.6, 1.6, 1.6))
      else { M.makeScale(0, 0, 0); n++ }
      this.#birds.mesh.setMatrixAt(i, M)
      this.#birds.pose.setXY(i, b?.open ?? 0, b?.flap ?? 0)
    }
    this.#birds.mesh.visible = n < BIRDS.length
    this.#birds.mesh.instanceMatrix.needsUpdate = this.#birds.pose.needsUpdate = true

    this.#wings.mesh.visible = butterflies(s, now)
    if (this.#wings.mesh.visible) {
      for (let i = 0; i < BUTTERFLIES; i++) { const b = butterflyAt(i, now); this.#wings.mesh.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(-0.25, b.heading, 0)), ONE).scale(new THREE.Vector3(1.5, 1.5, 1.5))); this.#wings.flap.setX(i, b.flap) }
      this.#wings.mesh.instanceMatrix.needsUpdate = this.#wings.flap.needsUpdate = true
    }
    for (let i = 0; i < FISH; i++) {
      const f = fishAt(s, i, now), k = f.up, size = 1.5 + 0.35 * Math.sin(i * 5)
      this.#fish.mesh.setMatrixAt(i, M.compose(P.set(f.x, water(f.x, f.z) + 0.008 + 0.001 * i + 0.5 * 4 * k * (1 - k), f.z), Q.setFromEuler(E.set(k ? -(1 - 2 * k) * 1.1 : 0, f.heading, k ? 1.2 : 0)), ONE).scale(new THREE.Vector3(size, size, size)))
      this.#fish.up.setX(i, k ? 1 : 0)
    }
    this.#fish.mesh.instanceMatrix.needsUpdate = this.#fish.up.needsUpdate = true
    return beings
  }
}
