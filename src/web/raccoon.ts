import type { Rider } from './ride.ts'
import * as THREE from 'three'
import { NO_MIRROR } from './air.ts'
import { homeAt, local, outOf, standing, type Built } from '../shared/made.ts'
import { moves, reach, sits, type Moves, type Pose, type Seen } from '../shared/gestures.ts'
import { stuff } from '../shared/craft.ts'
import { steps as onto } from '../shared/boat.ts'
import { poseAt, type State } from '../shared/state.ts'
import { frailty, oldness } from '../shared/age.ts'
import { atWork, type Doing, type Grip } from '../shared/work.ts'
import { dozes, headBack, roomOver, SITS, stanceOf } from './stance.ts'
import { FACE, faceWeights, FINGERS, fingerWeights } from './face.ts'

type Head = { arrays: [string, 'f4' | 'u2' | 'u1', number][]; bones: { name: string; head: [number, number, number]; parent: string | null }[]; eyes: { at: [number, number, number]; r: number }[] }
const TYPES = { f4: Float32Array, u2: Uint16Array, u1: Uint8Array }
export const SCALE = 0.62
export const EYE_HEIGHT = 1.17
const OUT = 0.06 // his eyes sit on the sides of the head: a little out looks straight, exactly at one point looks cross-eyed
const LOOKS = [new THREE.Vector3(OUT, -0.02, 1), new THREE.Vector3(-OUT, -0.02, 1)].map(v => v.normalize())
const IRIS = [0xb9c26a, 0xc9aaa8]

let hairs: THREE.Data3DTexture | undefined // the same for each raccoon, so it is made once
/** Tiled noise for the hairs: R is the distance to the nearest hair, G and B are random numbers of that hair. */
export function hairTexture(): THREE.Data3DTexture {
  if (hairs) return hairs
  const cells = 10, res = 5, n = cells * res, data = new Uint8Array(n * n * n * 4)
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pts = Array.from({ length: cells ** 3 }, () => [rnd(), rnd(), rnd(), rnd(), rnd()])
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    let best = 9, hair = pts[0]!
    const px = (x + 0.5) / res, py = (y + 0.5) / res, pz = (z + 0.5) / res, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz)
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const w = (a: number) => (a + cells) % cells, p = pts[(w(cz + k) * cells + w(cy + j)) * cells + w(cx + i)]!
      const d = Math.hypot(cx + i + p[0]! - px, cy + j + p[1]! - py, cz + k + p[2]! - pz)
      if (d < best) { best = d; hair = p }
    }
    data[o] = Math.min(255, best * 200); data[o + 1] = hair[3]! * 255; data[o + 2] = hair[4]! * 255; data[o + 3] = 255
  }
  const t = new THREE.Data3DTexture(data, n, n, n)
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return (hairs = t)
}

const old = { value: 0 } // how grey his face is, for all layers of the fur
const soaked = { value: 0 } // how wet his fur is
const rim = { value: new THREE.Color(0) } // moonlight on the edge of his fur, so that one sees him on dark ground
const fireside = { value: 0 } // how much a fire lights him, 0 to 1: beside it the edge of moonlight would make the tips of his fur white
function furMaterial(h: number, hair: THREE.Data3DTexture): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: h ? 0.85 : 0.62, envMapIntensity: 0.8 })
  m.onBeforeCompile = s => {
    s.uniforms.uShell = { value: h }
    s.uniforms.uHair = { value: hair }
    s.uniforms.uOld = old; s.uniforms.uRim = rim; s.uniforms.uSoak = soaked; s.uniforms.uFire = fireside
    s.vertexShader = 'attribute float fur;uniform float uShell,uSoak;varying vec3 vAt;varying float vFur;\n' + s.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed=position;vAt=position;vFur=fur*.2;
        transformed+=(normalize(objectNormal)+vec3(0.,-.75-.7*uSoak,-.12)*uShell)*vFur*.95*uShell*(1.-.42*uSoak);`)
    s.fragmentShader = 'uniform float uShell,uOld,uSoak,uFire;uniform vec3 uRim;uniform mediump sampler3D uHair;varying vec3 vAt;varying float vFur;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `diffuseColor.rgb*=vColor.rgb*vColor.rgb;
        float face=uOld*(.25+.75*smoothstep(1.55,1.75,vAt.y)*smoothstep(-.1,.22,vAt.z))*step(.006,vFur);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.41,.39)*(.16+2.2*dot(diffuseColor.rgb,vec3(.33))),face*.75);
        if(uShell>0.){
          if(vFur<.006)discard;
          vec3 hair=texture(uHair,vAt*10.5).rgb;float tuft=texture(uHair,vAt*1.7).g;
          float top=(.45+.55*hair.g)*(.75+.25*tuft);
          if(uShell>top||hair.r*1.275>.62*(1.-.8*uShell/top))discard;
          diffuseColor.rgb*=mix(.55,1.95,uShell)*(.78+.44*hair.b)*(.9+.2*tuft);
        }else if(vFur>.006)diffuseColor.rgb*=.5;
        diffuseColor.rgb*=1.-uSoak*(.38+.25*texture(uHair,vAt*vec3(2.6,.9,2.6)).g);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.4,uSoak*(.4+.6*uShell));`)
      .replace('#include <opaque_fragment>', `float edge=1.-abs(dot(normalize(normal),normalize(vViewPosition)));
        outgoingLight+=(1.-.9*uFire)*uRim*(diffuseColor.rgb*2.+.03)*(.2+1.9*edge*edge*edge)*(.4+.6*smoothstep(-.4,.7,inverseTransformDirection(normal,viewMatrix).y));
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'fur'
  return m
}

/** How he works with his paws at this moment. */
type Way = 'low' | 'hit' | 'dig' | 'high' | 'stir' | ''
const HIGH = new Set(['roof', 'beams', 'cover', 'frame', 'wall', 'door', 'post'])
export function wayOf(s: State): Way {
  const a = s.activity
  if (a.kind === 'gather' || a.kind === 'water' || a.kind === 'apart') return 'low'
  if (a.kind !== 'try' && a.kind !== 'work') return ''
  if (a.kind === 'try' && a.then.dish) return 'stir'
  if (a.act === 'hit' || a.act === 'cut' || a.act === 'throw') return 'hit'
  if (a.act === 'blow') return ''
  if (a.act === 'dig') return 'dig'
  return a.act === 'hang' || (a.kind === 'work' && HIGH.has(s.built.find(b => b.id === a.id)?.what ?? '')) ? 'high' : 'low'
}
/** Head to the left (pillow), face up. From there he turns to his side. */
const ON_BACK = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)))
const UP = new THREE.Vector3(0, 1, 0), ALONG = new THREE.Vector3(1, 0, 0), FRONT = new THREE.Vector3(0, 0, 1), DOWN = 2.6 // seconds to lie down, and to get up again
const ASLEEP = ON_BACK.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, -1.9)), DEAD = ON_BACK.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2))
/** Asleep he is curled up like a raccoon: the nose at the belly, the paws folded in, the tail round him to his nose. For each joint x, y and z. */
const CURLED: Record<string, [number, number, number]> = {
  hips: [0, 0, 0], spine: [0.55, 0, 0], chest: [0.6, 0, 0], neck: [0.4, 0, -0.1], head: [0.5, 0.12, -0.32],
  'upperarm.L': [-0.91, -0.32, -1.64], 'forearm.L': [-1.22, -0.13, -1.06], 'hand.L': [0.3, 0, 0], 'upperarm.R': [-1.45, 0.34, 1.5], 'forearm.R': [-1.31, -0.02, 0.46], 'hand.R': [0.3, 0, 0],
  'thigh.L': [-0.72, -0.14, -0.44], 'shin.L': [1.01, 1.1, -1.17], 'foot.L': [0.2, 0, 0], 'thigh.R': [-0.68, -0.1, 0.05], 'shin.R': [-1.09, -0.69, -0.14], 'foot.R': [0, 1.2, 0.6],
  tail1: [-0.99, 0.19, 0.16], tail2: [-0.7, -0.33, 0.41], tail3: [-0.51, -0.59, 0.69], tail4: [-0.31, -0.32, 1.1], tail5: [-0.12, -0.21, 0.91], tail6: [-0.2, 0, 0],
}
/** Dead he lies on his other side, long and loose. That must never look like sleep. */
const LOOSE: typeof CURLED = {
  hips: [0, 0, 0], spine: [0.12, 0, 0], chest: [0.1, 0, 0], neck: [0, 0, 0], head: [0.12, 0, 0],
  'upperarm.L': [-0.75, -0.2, -1.25], 'forearm.L': [-0.35, -0.2, 0], 'hand.L': [0, 0, 0.15], 'upperarm.R': [-1.34, 0.15, 1.99], 'forearm.R': [-0.28, -0.25, 0.03], 'hand.R': [0, 0, -0.15],
  'thigh.L': [-0.45, 0, -0.1], 'shin.L': [0.4, 0, 0], 'foot.L': [0.6, 0, 0], 'thigh.R': [-0.55, -0.02, 0.58], 'shin.R': [-0.03, 0.03, -0.05], 'foot.R': [0.6, 0, 0],
  tail1: [-0.36, -0.6, 0.56], tail2: [-0.41, -0.31, 0.13], tail3: [-0.16, -0.32, 0.53], tail4: [-0.14, -0.31, 0.76], tail5: [-0.14, -0.19, 0.65], tail6: [0, 0, 0],
}
/** How thick he is round a joint. So he lies on the ground and not in it, also while he rolls over. */
const THICK: Record<string, number> = { hips: 0.24, spine: 0.25, chest: 0.24, head: 0.35, 'foot.L': 0.08, 'foot.R': 0.08, 'upperarm.L': 0.13, 'upperarm.R': 0.13 }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
type V3 = [number, number, number]
const mixed = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
/** An arm at one moment, from the middle of the chest, for the left side: where the wrist is, to which side the elbow goes, where the palm looks, and how much the fingers are closed. The right side is the same in the mirror. */
type Reach = { at: V3; elbow: V3; palm: V3; close: number }
const HANGS: Reach = { at: [0.41, -0.26, 0.09], elbow: [0.35, 0, -1], palm: [-1, 0, -0.15], close: 0.45 }
/** A thing in one paw lies on the open palm. */
const ONE: Reach = { at: [0.24, -0.1, 0.38], elbow: [0.6, -0.6, -0.5], palm: [-0.25, 1, 0.1], close: 0.6 }
/** A small thing in both paws before the belly, and a wide one on both arms. */
const SMALL: Reach = { at: [0.19, -0.1, 0.4], elbow: [0.8, -0.5, -0.3], palm: [-0.8, 0.6, 0], close: 0.55 }, WIDE: Reach = { at: [0.3, -0.13, 0.38], elbow: [0.6, -0.4, -0.7], palm: [-0.25, 1, 0], close: 0.35 }

/** Where a foot stands, in the world. low: the ground there, from the ground under him. slip: what is left of that from the place before. k: how far it is on its way, 1 when it is down. */
type Foot = { x: number; z: number; yaw: number; k: number; low: number; slip: number; long: number; tip: number }
const ARMS = ['upperarm.L', 'forearm.L', 'hand.L', 'upperarm.R', 'forearm.R', 'hand.R']
const BACK = 0.27 // metres from the middle of him to his hips when he is on four paws
const RIM = 0.75, CLOSED = -0.14
const ANKLE = 0.09 * SCALE, TOE = 0.124, HEEL = -0.03 // metres: the height of an ankle, and how far the ends of the foot are from it
const STRIDE = 0.15, AIR = 0.35 // how far in front of him a foot comes down, and the seconds that it is in the air
const TURN = 2.6 // radians each second at the most
const SIDES = [['L', 1], ['R', -1]] as const

/** Where his eyes are when they make a picture for him. A shelter is too low to stand in, so under it he looks out from the opening, a little in front of where the world has him. */
export function upright(built: Built[], x: number, z: number): [number, number] {
  const h = homeAt(built, x, z, 0.4)
  if (h?.kind !== 'shelter') return [x, z]
  const [u, v] = local(h, x, z), k = THREE.MathUtils.smoothstep(1.4 - Math.abs(u), 0, 0.35) * THREE.MathUtils.smoothstep(v, -1.1, -0.75), free = 0.74 + 0.06 * Math.max(0, v + 1)
  return v > free ? [x, z] : outOf(h, u, mix(v, free, k))
}

/** How high the lowest point of his body is over his feet as he was made, how deep he sits in the fur of the horse, and how his tail lies then. */
const CROTCH = 0.42, SINKS = 0.03, TAIL: [number, number][] = [[-0.15, -0.35], [0.05, -0.3], [0.1, -0.35], [0.1, -0.35], [0.05, -0.35], [0, -0.3]]
export class Raccoon {
  root = new THREE.Group()
  paw = new THREE.Group()
  between = new THREE.Vector3() // the middle between his two palms: what he carries is there
  palms = { L: new THREE.Vector3(), R: new THREE.Vector3() }
  /** The animal near him that he looks at now. */
  sees: Seen[] = []
  /** An animal lies in his arms. */
  holds = false
  job: Doing | null = null // his work, while his paws are at it
  #job: Doing | null = null; #busy = 0 // the last work, and how much of its pose shows
  #tries = 4 // how often a paw looks for its place. From far away nobody sees it
  #wood?: { x: number; y?: number; z: number; on?: boolean } // the raft or the boat under him, or the one that he steps on or off. y: how high its top is. on: he stands on it
  /** What is under a point of him: the ground or a floor, and on the water the wood and not the ground of the lake. */
  #under(s: State, x: number, z: number) { const w = this.#wood, bed = standing(s.built, x, z); return !w ? bed : w.on ? w.y! : onto(bed, Math.hypot(x - w.x, z - w.z), w.y) }
  #slip = { x: 0, z: 0 }; #last?: { x: number; z: number } // he is seen so far from where the state has him, for a moment
  span = 0.1 // how far the thing that he carries goes to each side, in metres
  #balls: THREE.Group[] = []
  #rests: Record<string, THREE.Quaternion> = {} // turns the bone of an arm to the side, along x
  raised = 0 // how high the hammer is, 0 to 1
  #bones: Record<string, THREE.Bone> = {}
  #hips = new THREE.Vector3()
  #teeth = new THREE.Vector3()
  #lids: THREE.Mesh[] = []
  #off = { x: 0, z: 0 } // how far he is seen from where the world has him, because he sits or lies where there is room for him
  #arms: Record<string, THREE.Quaternion> = {} // how his arms were turned in the last picture
  #four = 0; #flat = 0; #hunch = 0; #full = 0 // on four paws, on his belly, how far his back is bent under a low roof, and how much his paws are full
  #feet: Record<'L' | 'R', Foot> | null = null; #was = { x: 0, z: 0, vx: 0, vz: 0 }; #spin = 0; #dip = 0; #soft: Record<string, number> = {}; #lean = 0; #seat = false; #pen = 0 // seat: he sits on a thing. pen: he writes and does not draw
  #walk = 0; #rest = 0; #sleep = 0; #eat = 0; #wash = 0; #work = 0; #draw = 0; #drink = 0; #shells: THREE.Mesh[] = []; #hold = 0; #hammer = 0; #stir = 0; #sing = 0; #carry = 0; #reach = 0; #dig = 0; #bed: { x: number; y: number | null; z: number; turn: number } | null = null; #heading: number | null = null; #lastHeading = 0; #curl = 0; #moves: Moves | null = null; #old: Pose | null = null; #fade = 0; #into = 1; #free = 1; #frail = 0; #see = { k: 0, yaw: 0, pitch: 0, window: 0, jolt: 0, L: { back: 0, out: 0 }, R: { back: 0, out: 0 } }

  constructor(file: ArrayBuffer, shells: number) {
    const n = new DataView(file).getUint32(0, true)
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Head
    const a: Record<string, Float32Array | Uint16Array | Uint8Array> = {}
    let at = 4 + n
    for (const [name, type, size] of head.arrays) {
      const T = TYPES[type]
      a[name] = new T(file, at, size)
      at += Math.ceil((size * T.BYTES_PER_ELEMENT) / 4) * 4
    }
    faceWeights(a.position as Float32Array, a.skinIndex as Uint8Array, a.skinWeight as Uint8Array, a.color as Uint8Array, head.bones.findIndex(b => b.name === 'head'), head.bones.length)
    fingerWeights(a.position as Float32Array, a.skinIndex as Uint8Array, a.skinWeight as Uint8Array, head.bones.length + FACE.length)
    head.bones.push(...FACE, ...FINGERS)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(a.position!, 3))
    g.setIndex(new THREE.BufferAttribute(a.index!, 1))
    g.setAttribute('color', new THREE.BufferAttribute(a.color!, 3, true))
    g.setAttribute('fur', new THREE.BufferAttribute(a.fur!, 1, true))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(a.skinIndex!, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(a.skinWeight!, 4, true))
    g.computeVertexNormals()

    const heads = new Map(head.bones.map(b => [b.name, new THREE.Vector3(...b.head)]))
    const list = head.bones.map(b => {
      const o = new THREE.Bone()
      o.name = b.name
      o.position.copy(heads.get(b.name)!)
      if (b.parent) { o.position.sub(heads.get(b.parent)!); this.#bones[b.parent]!.add(o) } else this.root.add(o)
      return (this.#bones[b.name] = o)
    })
    this.#hips.copy(this.#bones.hips!.position); this.#teeth.copy(this.#bones.teeth!.position)
    for (const [side, k] of [['L', 1], ['R', -1]] as const) for (const [n, next] of [['upperarm', 'forearm'], ['forearm', 'hand']] as const) this.#rests[`${n}.${side}`] = new THREE.Quaternion().setFromUnitVectors(this.#bones[`${next}.${side}`]!.position.clone().normalize(), new THREE.Vector3(k, 0, 0))
    this.root.updateMatrixWorld(true)
    const skeleton = new THREE.Skeleton(list), hair = hairTexture()
    for (let k = 0; k < shells; k++) {
      const m = new THREE.SkinnedMesh(g, furMaterial(k / (shells - 1), hair))
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.8) // round him in each pose. Three.js would measure each hair of him
      m.renderOrder = -0.1 - (0.8 * k) / shells // the outer hairs first: what they hide is not painted
      m.castShadow = k === 0
      m.receiveShadow = true
      m.bind(skeleton, new THREE.Matrix4())
      if (k % 4) m.layers.set(NO_MIRROR)
      this.#shells.push(m)
      this.root.add(m)
    }

    const skull = heads.get('head')!
    head.eyes.forEach((e, i) => {
      const eye = new THREE.Group(), r = e.r * 0.98
      eye.position.set(...e.at).sub(skull)
      const cap = (color: number, angle: number, k: number) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r * k, 32, 24, 0, Math.PI * 2, 0, angle), new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 }))
        m.geometry.rotateX(Math.PI / 2)
        return m
      }
      const ball = new THREE.Group()
      ball.add(cap(0xe9e2d6, Math.PI, 1), cap(0x2a2418, 0.68, 1.004), cap(IRIS[i]!, 0.64, 1.008), cap(0x040404, 0.42, 1.013))
      ball.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), LOOKS[i]!)
      const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.9, side: THREE.DoubleSide }))
      this.#lids.push(lid); this.#balls.push(ball)
      eye.add(ball, lid)
      this.#bones.head!.add(eye)
    })
    this.paw.position.set(-0.13, -0.05, 0.035)
    this.#bones['hand.R']!.add(this.paw)
    this.root.scale.setScalar(SCALE)
  }

  /** Brings a paw to a point: the elbow bends as an elbow does, and the wrist stays straight. q: how much of it shows. */
  #arm(side: 'L' | 'R', q: number, { at, elbow, palm, close }: Reach, walks = false) { // walks: the paw is on the ground. Then its wrist does not flip from one side to the other when the arm turns under him
    if (q < 0.001) return
    const k = side === 'L' ? 1 : -1, upper = this.#bones[`upperarm.${side}`]!, fore = this.#bones[`forearm.${side}`]!, hand = this.#bones[`hand.${side}`]!, A = fore.position.length(), B = hand.position.length(), vec = ([x, y, z]: V3) => new THREE.Vector3(k * x, y, z)
    const way = vec(at).sub(upper.position), far = THREE.MathUtils.clamp(way.length(), 0.2, (A + B) * 0.985), along = (A * A - B * B + far * far) / (2 * far)
    way.normalize()
    const out = vec(elbow).addScaledVector(way, -vec(elbow).dot(way)).normalize(), bend = way.clone().multiplyScalar(along).addScaledVector(out, Math.sqrt(Math.max(0, A * A - along * along))), first = bend.clone().normalize(), second = way.clone().multiplyScalar(far).sub(bend).normalize()
    const hinge = first.clone().cross(out).multiplyScalar(k).normalize(), turned = (to: THREE.Vector3) => { const x = to.clone().multiplyScalar(k); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, hinge, x.clone().cross(hinge))) }
    const U = turned(first), F = turned(second), look = vec(palm).applyQuaternion(F.clone().invert()), half = Math.atan2(-look.z, -look.y), twist = walks ? half * (1 - THREE.MathUtils.smoothstep(Math.abs(half), 2.1, 3.1)) : half, about = (a: number) => new THREE.Quaternion().setFromAxisAngle(ALONG, a)
    const u = U.multiply(this.#rests[`upperarm.${side}`]!), f = F.multiply(about(0.6 * twist)).multiply(this.#rests[`forearm.${side}`]!)
    upper.quaternion.slerp(u, q); fore.quaternion.slerp(u.clone().invert().multiply(f), q); hand.quaternion.slerp(about(0.4 * twist), q)
    for (const [n, much] of [['fingers', 0.9], ['tips', 1.1]] as const) { const o = this.#bones[`${n}.${side}`]!.rotation; o.z = mix(o.z, -k * much * close, q) }
  }

  /** Brings the middle of a palm to a point in the world. The wrist is not there, so it is tried, measured and tried again. */
  #grip(side: 'L' | 'R', q: number, { at, close = 0.7, elbow = [0.9, -0.4, -0.4], palm = [-0.6, -0.6, 0.3] }: Grip, walks = false) {
    const k = side === 'L' ? 1 : -1, bones = ['upperarm', 'forearm', 'hand', 'fingers', 'tips'].map(n => this.#bones[`${n}.${side}`]!), was = bones.map(b => b.quaternion.clone()), chest = this.#bones.chest!, goal = new THREE.Vector3(...at), aim = goal.clone(), v = new THREE.Vector3(), back = () => bones.forEach((b, i) => b.quaternion.copy(was[i]!))
    const reach = (much: number) => { chest.worldToLocal(v.copy(aim)); this.#arm(side, much, { at: [k * v.x, v.y, v.z], elbow, palm, close }, walks); chest.updateMatrixWorld(true) }
    for (let i = 0; i < this.#tries; i++) { back(); reach(1); aim.add(goal).sub(this.#palm(side, v)) }
    back(); reach(q)
  }
  /** Where an animal lies that he carries, and how it is turned: on his paws, wherever they are, and in his lap when he sits. Across his arms, and it looks to his left. */
  lies(): { x: number; y: number; z: number; heading: number } {
    const { x, y, z } = this.between, heading = this.root.rotation.y + Math.PI / 2, lap = THREE.MathUtils.clamp(((this.#hips.y - this.#bones.hips!.position.y) * SCALE) / 0.14, 0, 1)
    return { x, y: y - 0.03 + 0.1 * lap, z, heading }
  }
  #palm(side: 'L' | 'R', out: THREE.Vector3) { return this.#bones[`hand.${side}`]!.localToWorld(out.set((side === 'L' ? 1 : -1) * 0.11, -0.05, 0.03)) }

  /** Each foot stays where it stands until the body has gone or turned too far from it. Then it makes a step, one foot after the other. */
  #step(p: { x: number; z: number; walked: number; moving: boolean }, dt: number) {
    if (this.#feet && dt > 0 && dt <= 0.5 && Math.hypot(p.x - this.#was.x, p.z - this.#was.z) > 0.5) { // no step is so long: he was set to another place, and his feet come with him
      for (const f of Object.values(this.#feet)) { f.x += p.x - this.#was.x; f.z += p.z - this.#was.z; f.slip = NaN }
      this.#was = { x: p.x, z: p.z, vx: 0, vz: 0 }
    }
    const turn = this.#heading!, gone = Math.hypot(p.x - this.#was.x, p.z - this.#was.z), fresh = !this.#feet || dt > 0.5 || (dt <= 0 && gone > 0.001), soft = 1 - Math.exp(-dt * 12), each = Math.max(dt, 1e-3), vx = fresh ? 0 : mix(this.#was.vx, (p.x - this.#was.x) / each, soft), vz = fresh ? 0 : mix(this.#was.vz, (p.z - this.#was.z) / each, soft), fast = Math.hypot(vx, vz), a = STRIDE * THREE.MathUtils.clamp(fast / 0.5, 0.4, 1.3)
    this.#was = { x: p.x, z: p.z, vx, vz }
    const home = (k: number, later = 0, on = 0) => { const h = turn + this.#spin * later, c = Math.cos(h), s = Math.sin(h), u = k * 0.25 * SCALE, v = -0.07 * SCALE + on; return { x: p.x + vx * later + u * c + v * s, z: p.z + vz * later - u * s + v * c, yaw: h } }
    if (fresh) { // no way led here: he stands, or he is in the middle of a step
      const at = Math.sin((p.walked / 0.26) * Math.PI)
      this.#feet = Object.fromEntries(SIDES.map(([side, k]) => { const o = home(k, 0, p.moving ? k * at * STRIDE : 0); return [side, { ...o, k: 1, low: 0, slip: 0, long: AIR, tip: 0 }] })) as Record<'L' | 'R', Foot>
    }
    const feet = this.#feet!, dir = fast > 0.05 ? [vx / fast, vz / fast] : [Math.sin(turn), Math.cos(turn)]
    const off = SIDES.map(([side, k]) => { const f = feet[side], h = home(k), dx = f.x - h.x, dz = f.z - h.z; return { on: dx * dir[0]! + dz * dir[1]!, far: Math.hypot(dx, dz), yaw: Math.abs(Math.atan2(Math.sin(f.yaw - h.yaw), Math.cos(f.yaw - h.yaw))) } })
    if (!fresh && feet.L.k >= 1 && feet.R.k >= 1) {
      const quiet = fast < 0.05 && Math.abs(this.#spin) < 0.25, wants = off.map((o, i) => {
        const other = off[1 - i]!
        if (fast >= 0.05) return o.on < -a || (o.on <= other.on && other.on < 0.35 * a) || o.yaw > 0.6 ? 1 - o.on + o.yaw : 0
        return o.far > (quiet ? 0.03 : 0.06) || o.yaw > (quiet ? 0.12 : 0.3) ? o.far * 5 + o.yaw : 0
      }), i = wants[0]! >= wants[1]! ? 0 : 1
      if (wants[i]!) { const f = feet[SIDES[i]![0]]; f.k = 0; f.long = fast < 0.05 ? 0.27 : AIR * Math.min(1, 0.6 / fast) }
    }
    SIDES.forEach(([side, k], i) => {
      const f = feet[side]
      if (f.k < 1) {
        const was = THREE.MathUtils.smoothstep(f.k, 0, 1)
        f.k = Math.min(1, f.k + dt / f.long)
        const left = (1 - f.k) * f.long, to = home(k, left), q = (THREE.MathUtils.smoothstep(f.k, 0, 1) - was) / Math.max(1e-6, 1 - was), yaw = to.yaw + 0.12 * this.#spin
        const on = STRIDE * Math.min(1.3, fast / 0.5) / Math.max(0.01, fast); to.x += vx * on; to.z += vz * on
        // where he goes can change while the foot is in the air. Then it goes there, but it does not jump
        const go = Math.min(q, (Math.max(2.4, 4 * fast) * dt) / Math.max(1e-6, Math.hypot(to.x - f.x, to.z - f.z)))
        f.x = mix(f.x, to.x, go); f.z = mix(f.z, to.z, go); f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * q
      }
      const back = -off[i]!.on, tip = f.k < 1 ? mix(0.5, -0.25, THREE.MathUtils.smoothstep(f.k, 0.1, 0.9)) * Math.min(1, fast / 0.4) : 0.6 * THREE.MathUtils.smoothstep(back, 0.04, 0.18) * Math.min(1, fast / 0.4)
      f.tip = fresh ? 0 : mix(f.tip, tip, 1 - Math.exp(-dt * 16))
    })
    const lift = (f: Foot) => (f.k < 1 ? Math.sin(Math.PI * f.k) : 0)
    return { forward: THREE.MathUtils.clamp((off[0]!.on - off[1]!.on) / (2 * a), -1, 1) * THREE.MathUtils.smoothstep(fast, 0.05, 0.2), lift: lift(feet.L) - lift(feet.R) }
  }
  /** Bends hip and knee so that the ankle is at a point in the world. knee: to where the knee looks. foot: how the foot is turned. q: how much of it shows. */
  #leg(side: 'L' | 'R', to: THREE.Vector3, knee: THREE.Vector3, foot: THREE.Quaternion, q: number) {
    const thigh = this.#bones[`thigh.${side}`]!, shin = this.#bones[`shin.${side}`]!, end = this.#bones[`foot.${side}`]!, a = shin.position, b = end.position, A = a.length() * SCALE, B = b.length() * SCALE
    const way = to.clone().sub(thigh.getWorldPosition(new THREE.Vector3())), far = THREE.MathUtils.clamp(way.length(), 0.12, (A + B) * 0.995), along = (A * A - B * B + far * far) / (2 * far)
    way.normalize()
    const bend = knee.clone().addScaledVector(way, -knee.dot(way)).normalize(), across = bend.clone().cross(way), first = way.clone().multiplyScalar(along).addScaledVector(bend, Math.sqrt(Math.max(0, A * A - along * along))), second = way.clone().multiplyScalar(far).sub(first).normalize()
    const basis = (x: THREE.Vector3, along: THREE.Vector3) => { const u = x.clone().addScaledVector(along, -x.dot(along)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, along, u.clone().cross(along))) }
    const turned = (rest: THREE.Vector3, now: THREE.Vector3) => basis(across, now).multiply(basis(ALONG, rest.clone().normalize()).invert())
    const T = turned(a, first.normalize()), S = turned(b, second), hips = thigh.parent!.getWorldQuaternion(new THREE.Quaternion())
    thigh.quaternion.slerp(hips.invert().multiply(T), q); end.quaternion.slerp(S.clone().invert().multiply(foot), q); shin.quaternion.slerp(T.invert().multiply(S), q)
  }

  /** Where a hind foot is when he is on four paws, or on his belly with his legs folded beside him. */
  #hind(goal: { at: THREE.Vector3; turn: THREE.Quaternion }, k: 1 | -1, p: { x: number; z: number }, down: number, flat: number, s: State) {
    const h = this.#heading!, c = Math.cos(h), q = Math.sin(h), x = mix(goal.at.x - 0.24 * q, p.x - 0.2 * q + k * 0.2 * c, flat), z = mix(goal.at.z - 0.24 * c, p.z - 0.2 * c - k * 0.2 * q, flat)
    goal.at.lerp(new THREE.Vector3(x, mix(goal.at.y, this.#under(s, x, z) + ANKLE, flat), z), down)
    goal.turn.slerp(new THREE.Quaternion().setFromAxisAngle(UP, h + 0.25 * k), flat * down)
  }

  /** On the back of a horse, and on his way up and down: see ride.ts. It goes over all that update() made, so his face, his ears and his breath stay. */
  sit(r: Rider, t: number) {
    const bone = this.#bones, v = new THREE.Vector3(), to = (n: string, k: number, x: number, y: number, z: number) => { const o = bone[n]!.rotation; o.set(mix(o.x, x, k), mix(o.y, y, k), mix(o.z, z, k)) }, { sits, ground: g } = r, sway = 0.03 * Math.sin(t * 0.8), hips = bone.hips!.position
    const lift = hips.y - this.#hips.y; hips.lerp(this.#hips, 1 - (1 - sits) * 0.999); hips.y = this.#hips.y + lift * (1 - sits)
    to('hips', Math.max(sits, r.bend), 0, 0, 0); to('spine', sits, r.lean + 0.03, 0, sway); to('chest', sits, r.lean, 0, -sway); to('neck', sits, -0.5 * r.lean, bone.neck!.rotation.y, 0)
    bone.head!.rotation.x -= sits * r.lean * 1.25 + 0.6 * r.bend
    // His tail lies behind him along its back.
    for (const [i, [x, y]] of TAIL.entries()) to(`tail${i + 1}`, Math.max(sits, r.rolls ? 0 : r.along), x - (i ? 0 : 1.1 * r.bend), y + 0.05 * Math.sin(t * 0.9 - i * 0.6), 0)
    const stood = new THREE.Vector3(g.x, g.y + (CROTCH + (this.#hips.y - 0.5)) * SCALE, g.z), at = new THREE.Vector3(mix(stood.x, r.at.x, r.along), mix(stood.y, r.at.y - SINKS, r.up) + r.bob * sits, mix(stood.z, r.at.z, r.along))
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, g.heading).slerp(r.turn, r.faces).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r.bend, 0, r.rolls)))
    this.root.quaternion.copy(turn); this.root.position.copy(at).sub(v.set(0, CROTCH, -0.03).multiplyScalar(SCALE).applyQuaternion(turn)); this.root.updateMatrixWorld(true)
    SIDES.forEach(([side, k], i) => {
      const out = new THREE.Vector3(k * 0.75, 0.35, 0.8).applyQuaternion(r.turn), foot = r.turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, k * 0.15, 0)))
      if (r.legs > 0.001) this.#leg(side, r.feet[i]!, out, foot, r.legs)
    })
    this.root.updateMatrixWorld(true)
    const paws = r.hands.map(h => [h.x, h.y, h.z] as V3)
    if (r.arms > 0.001) SIDES.forEach(([side, k], i) => this.#grip(side, r.arms, { k: 1, at: paws[i]!, elbow: [0.7, -0.75, -0.35], palm: r.rope ? [-0.9, -0.2, 0.2] : [-0.5, -0.8, 0.2], close: 0.95 }))
    this.root.updateMatrixWorld(true)
    for (const side of ['L', 'R'] as const) this.#palm(side, this.palms[side])
    this.between.copy(this.palms.L).add(this.palms.R).multiplyScalar(0.5)
  }
  /** Where both paws are now. */
  get palms_(): [THREE.Vector3, THREE.Vector3] { return [this.palms.L, this.palms.R] }

  get skin() { return this.#shells[0] as THREE.SkinnedMesh }
  /** How far he has lain down, 0 to 1. */
  get lying() { return this.#sleep }
  /** Where these joints are in the world. */
  joints<K extends string>(names: readonly K[]) { return Object.fromEntries(names.map(n => [n, this.#bones[n]!.getWorldPosition(new THREE.Vector3()).toArray()])) as Record<K, V3> }
  /** Point over the head, for the speech bubble. */
  top(out: THREE.Vector3) { return out.copy(this.root.position).setY(this.root.position.y + mix(1.42, 0.95, Math.max(this.#rest, this.#sleep, this.#four, this.#flat))) }

  /** The light of the night on his fur, only for who looks in: 0 by day, 1 under a full moon. Beside a fire that burns there is less of it. */
  moonlit(k: number, fires: State['fires'] = [], now = 0) {
    rim.value.setRGB(0.55, 0.72, 1).multiplyScalar(RIM * k)
    const { x, z } = this.root.position
    fireside.value = 0.8 * fires.reduce((most, f) => Math.max(most, THREE.MathUtils.clamp((f.until - now) / 1_800_000, 0, 1) * (1 - THREE.MathUtils.smoothstep(Math.hypot(f.x - x, f.z - z), 2, 7))), 0)
  }

  /** Without water near him, the mirror of the water does not need him. */
  mirrored(on: boolean) { this.#shells.forEach((m, i) => { if (i % 4 === 0) m.layers.set(on ? 0 : NO_MIRROR) }) }

  /** From far away, fewer layers of fur look the same. */
  detail(distance: number) { this.#tries = distance < 8 ? 4 : distance < 25 ? 1 : 0; const step = distance > 9 ? 4 : distance > 4.5 ? 2 : 1; this.#shells.forEach((m, i) => { m.visible = i % step === 0 && !(step === 2 && distance > 5.8 && i % 8 === 6) }) }

  /** What he pulls behind him, and where his paws hold it. It goes over all other work. */
  pull: Doing | null = null
  update(s: State, now: number, dt: number, eye: THREE.Vector3) {
    const where = poseAt(s, now), p = { ...where }, dead = !!s.died, doing = s.activity.kind, t = dead ? 0 : now / 1000 % 100000 // a dead one does not breathe
    const ease = (v: number, to: number, speed: number) => mix(v, to, 1 - Math.exp(-dt * speed))
    /** How much of a pose shows. It begins softly and ends softly. */
    const comes = (name: string, v: number, to: number, speed: number) => mix(v, (this.#soft[name] = ease(this.#soft[name] ?? to, to, 2.4 * speed)), 1 - Math.exp(-dt * 2.4 * speed))
    const st = stanceOf(s, now, p), fit = st.at, wrong = fit ? fit.turn - (this.#heading ?? fit.turn) : 0, turns = dt <= 0.5 && st.low && st.how !== 'curled' && Math.cos(wrong) < 0.76, how = turns ? 'four' : st.how // under a low roof he turns round on his paws, and then he sits down
    if (fit) p.heading = st.how !== 'curled' && this.#sleep < 0.38 ? fit.turn : st.low ? this.#heading ?? p.heading : p.heading // he does not turn while he rolls over
    this.#four = comes('four', this.#four, how === 'four' ? 1 : 0, 2)
    this.#flat = comes('flat', this.#flat, how === 'flat' || (how === 'curled' && st.low && !dead) ? 1 : 0, 1.35)
    this.#rest = comes('rest', this.#rest, how === 'four' || how === 'flat' ? 0 : this.pull ? 0 : (how === 'sit' && st.low) || s.activity.kind === 'rest' || s.activity.kind === 'toilet' || sits(s, now) || atWork(s, now)?.sit || (s.activity.kind === 'idle' && frailty(s.body) > 0.72) ? 1 : 0, p.moving ? 6 : s.activity.kind === 'walk' ? 3.5 : 1.6)
    this.#sleep = THREE.MathUtils.clamp(this.#sleep + (doing === 'sleep' ? dt : -dt) / DOWN, 0, 1) // first he curls up, and then he rolls over
    // Out of the shelter to stand up, and back in to sit, on his own feet. Into his bed he goes from where he stood.
    if (doing === 'sleep') { p.x = s.x; p.z = s.z }
    // His work, and when the world sets him to another place in it, he goes there on his own feet and does not jump.
    const job = this.pull ?? atWork(fit && st.how === 'sit' && st.low ? { ...s, x: fit.x, z: fit.z, heading: fit.turn } : s, now), last = this.#last, jump = last ? Math.hypot(p.x - last.x, p.z - last.z) : 0, slip = this.#slip
    const sea = s.afloat && !s.afloat.land
    this.#last = { x: p.x, z: p.z }
    if (dt > 0.5 || !last) slip.x = slip.z = 0
    else {
      if (jump > 0.1 && jump < 4 && ((!p.moving && (job || this.#busy > 0.01)) || (this.#wood && !sea))) { slip.x += last.x - p.x; slip.z += last.z - p.z }
      const off = Math.hypot(slip.x, slip.z), k = off > 1e-4 ? Math.max(0, 1 - (dt * 0.8) / off) : 0
      slip.x *= k; slip.z *= k
    }
    const slid = Math.hypot(slip.x, slip.z)
    const a = s.activity, wood = a.kind === 'walk' && a.trip && a.trip.by !== 'log' ? a.path.at(-1) : undefined
    this.#wood = sea ? { x: where.x, y: where.y, z: where.z, on: slid < 0.02 } : wood ? { x: wood[0], z: wood[1] } : slid && this.#wood ? { ...this.#wood, on: false } : undefined // off it he steps over its edge
    if (slid) { p.x += slip.x; p.z += slip.z; p.y = this.#under(s, p.x, p.z) }
    // Softly from the place of the world to the place where he fits, on his own feet, and back.
    const aside = this.#off, back = how === 'four' ? headBack(s.built, p, this.#heading ?? p.heading) : 0, goes = how === 'four' ? { x: -back * Math.sin(this.#heading ?? p.heading), z: -back * Math.cos(this.#heading ?? p.heading) } : fit ? { x: fit.x - s.x, z: fit.z - s.z } : { x: 0, z: 0 }, ox = goes.x - aside.x, oz = goes.z - aside.z, left = Math.hypot(ox, oz), go = dt > 0.5 ? left : Math.min(left, dt * Math.min(0.6, 0.05 + 4 * left))
    if (left > 1e-5) { aside.x += (ox * go) / left; aside.z += (oz * go) / left }
    if (job) { this.#job = job; p.heading = job.heading }
    this.#busy = comes('busy', this.#busy, job && slid < 0.1 ? 1 : 0, 3)
    this.job = job && this.#busy > 0.5 ? job : null
    const step = Math.max(go, slid > 0.02 ? dt * 0.8 : 0)
    p.x += aside.x; p.z += aside.z
    if (Math.hypot(aside.x, aside.z) > 0.001 || doing === 'sleep') p.y = this.#under(s, p.x, p.z)
    this.#walk = comes('walk', this.#walk, p.moving || (dt > 0 && step / dt > 0.12) ? 1 : 0, 7)
    this.#frail = ease(this.#frail, dead ? 0 : frailty(s.body), 1)
    old.value = oldness(s, now); soaked.value = Math.round(Math.min(1, (s.body?.wet ?? 0) * 1.3) * 20) / 20
    this.#eat = comes('eat', this.#eat, s.activity.kind === 'eat' || (s.activity.kind === 'try' && s.activity.act === 'blow') ? 1 : 0, 4)
    const way = job ? '' : wayOf(s)
    this.#wash = comes('wash', this.#wash, doing === 'wash' || doing === 'drink' ? 1 : 0, 3)
    this.#drink = comes('drink', this.#drink, doing === 'drink' ? 1 : 0, 3)
    this.#work = comes('work', this.#work, way === 'low' ? 1 : 0, 3)
    this.#draw = comes('draw', this.#draw, doing === 'draw' || doing === 'write' ? 1 : 0, 3)
    this.#pen = comes('pen', this.#pen, doing === 'write' ? 1 : doing === 'draw' ? 0 : this.#draw > 0.02 ? this.#pen : 0, 3)
    this.#hammer = comes('hammer', this.#hammer, way === 'hit' ? 1 : 0, 4)
    this.#stir = comes('stir', this.#stir, way === 'stir' ? 1 : 0, 3)
    this.#reach = comes('reach', this.#reach, way === 'high' ? 1 : 0, 3)
    this.#dig = comes('dig', this.#dig, way === 'dig' ? 1 : 0, 3)
    this.#sing = comes('sing', this.#sing, doing === 'sing' ? 1 : 0, 3)
    this.#carry = comes('carry', this.#carry, (this.holds || s.built.some(b => b.held) || Object.keys(s.carry).some(k => !stuff(k)?.tool || k === 'basket')) && (doing === 'idle' || doing === 'walk' || doing === 'sing' || (this.holds && (doing === 'rest' || doing === 'eat' || doing === 'drink'))) ? 1 : 0, 5)
    this.#hold = comes('hold', this.#hold, s.holding ? 1 : 0, 5)
    this.#heading ??= p.heading
    const off = Math.atan2(Math.sin(p.heading - this.#heading), Math.cos(p.heading - this.#heading))
    // He begins to turn softly, and not faster than his feet can follow.
    if (dt > 0.5) { this.#heading += off; this.#spin = 0 }
    else if (dt > 0) { this.#spin = ease(this.#spin, THREE.MathUtils.clamp(off * 6, -TURN, TURN), 14); this.#heading += THREE.MathUtils.clamp(this.#spin * dt, -Math.abs(off), Math.abs(off)) }
    if (dt > 0) this.#curl = ease(this.#curl, THREE.MathUtils.clamp((this.#heading - this.#lastHeading) / dt, -2, 2), 4)
    this.#lastHeading = this.#heading
    // What the body does by itself. When something else begins in the middle of a small act, the old one goes away softly.
    const m = moves(s, now, { ...p, heading: this.#heading, ...((st.low || how === 'flat') && { low: how === 'flat' || how === 'four' ? 'lies' : 'sits' }), sees: this.sees }), was = this.#moves?.pose
    if (was && was.key !== m.pose.key) { if (was.k * this.#into > 0.02) { this.#old = { ...was, k: was.k * this.#into, arms: was.arms * this.#into }; this.#fade = 1 } this.#into = m.pose.k > 0.05 ? 0 : 1 }
    this.#moves = m
    this.#fade = Math.max(0, this.#fade - dt / 0.4)
    this.#into = Math.min(1, this.#into + dt / 0.4)

    const w = this.#walk, r = this.#rest, h = this.#hold
    // The feet make the steps, and the rest of the body swings with them.
    const steps = this.#step(p, dt), sw = steps.forward * w, co = steps.lift * w
    const breath = mix(Math.sin(t * 1.7), Math.sin(t * 0.9), Math.max(r, this.#flat)), free = (1 - w * 0.75) * (doing === 'idle' || doing === 'rest' || doing === 'walk' ? 1 : 0), look = this.#free = comes('free', this.#free, free, 4)
    const set = (n: string, x: number, y: number, z: number) => this.#bones[n]!.rotation.set(x, y, z)
    set('hips', 0.04 * w - 0.12 * r, 0.09 * sw, 0.05 * co)
    set('spine', 0.05 * w + 0.22 * r + 0.012 * breath, -0.08 * sw, -0.05 * co)
    set('chest', 0.04 * w + 0.25 * r + 0.015 * breath, -0.07 * sw, -0.03 * co)
    set('neck', 0.18 * r, look * m.gaze.yaw * 0.3, 0)
    set('head', -0.05 * w + mix(0.4 * r, 0.22 * r, look) + m.gaze.pitch * look, look * m.gaze.yaw * 0.75 + 0.02 * sw, 0.05 * Math.sin(t * 0.23) * (1 - r) + 0.12 * r * (1 - look))
    for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      const q = side === 'R' ? h : 0, swing = -k * sw, [x, y, z] = HANGS.at
      for (const n of ['upperarm', 'forearm', 'hand', 'fingers', 'tips']) set(`${n}.${side}`, 0, 0, 0)
      this.#arm(side, 1, { ...HANGS, at: [x, y + 0.05 * Math.abs(swing) + 0.004 * breath, z + 0.2 * swing] })
      this.#arm(side, q, ONE)
      set(`thigh.${side}`, -1.35 * r, 0, k * 0.18 * r)
      set(`shin.${side}`, 0.5 * r, 0, 0)
      set(`foot.${side}`, 0.45 * r, 0, 0)
    }
    for (let i = 1; i <= 6; i++) set(`tail${i}`, 0.03 * Math.sin(t * 0.7 - i * 0.5) + 0.05 * w - 0.05 * r, (0.05 + 0.045 * i * 0.5) * mix(Math.sin(t * 0.9 - i * 0.55), Math.sin(t * 0.4 - i * 0.55), r) + 0.08 * sw - 0.09 * this.#curl + 0.2 * r, 0)

    // The mood is in the back, the head and the tail.
    const low = THREE.MathUtils.clamp((50 - s.mood.level) / 35, 0, 1) * (1 - r) + (1.3 * this.#frail + 0.5 * old.value) * (1 - 0.35 * r), glad = THREE.MathUtils.clamp((s.mood.level - 75) / 20, 0, 1) * (1 - r)
    this.#bones.spine!.rotation.x += 0.14 * low; this.#bones.chest!.rotation.x += 0.16 * low - 0.04 * glad
    this.#bones.head!.rotation.x += 0.24 * low - 0.06 * glad
    for (let i = 1; i <= 4; i++) { this.#bones[`tail${i}`]!.rotation.x -= 0.12 * low; this.#bones[`tail${i}`]!.rotation.y += 0.1 * glad * Math.sin(t * 3.2 - i * 0.6) }
    if (this.#frail > 0.4) { // a very weak body shakes
      const k = 0.016 * (this.#frail - 0.4), q = t * 41
      this.#bones.spine!.rotation.z += k * Math.sin(q); this.#bones.head!.rotation.z += k * Math.sin(q * 1.13 + 1)
      for (const side of ['L', 'R']) this.#bones[`forearm.${side}`]!.rotation.x += 2 * k * Math.sin(q * 0.93 + (side === 'L' ? 0 : 2))
    }
    let sneeze = 0
    // On one leg, then on the other: the hips move and the feet stay.
    const lean = (this.#lean = ease(this.#lean, m.lean, 3)) * (1 - w) * (1 - r) * (1 - Math.max(this.#four, this.#flat)) * look, shift = 0.05 * lean
    this.#bones.hips!.rotation.z += 0.045 * lean; this.#bones.spine!.rotation.z -= 0.075 * lean; this.#bones.chest!.rotation.z += 0.02 * lean
    const e = this.#eat, z = THREE.MathUtils.smoothstep(this.#sleep, 0, 0.62), over = THREE.MathUtils.smoothstep(this.#sleep, 0.38, 1), chew = Math.sin(t * 7) * (Math.sin(t * 0.9) > -0.3 ? 1 : 0)
    const to = (n: string, k: number, x: number, y: number, c: number) => { const b = this.#bones[n]!, o = b.rotation; if (/arm|hand/.test(n)) b.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, c)), k); else o.set(mix(o.x, x, k), mix(o.y, y, k), mix(o.z, c, k)) }
    if (r > 0.01) for (const [side, k] of [['L', 1], ['R', -1]] as const) { // its paws lie on its knees
      const q = r * (side === 'R' ? 1 - h : 1)
      to(`upperarm.${side}`, q, -0.49, -k * 0.47, -k * 0.92); to(`forearm.${side}`, q, 0.6, -k * 0.66, -k * 0.23); to(`hand.${side}`, q, 0.29, 0, k * 0.25)
    }
    const both = (k: number, make: (side: 1 | -1) => Reach) => { if (k > 0.01) { this.#arm('L', k, make(1)); this.#arm('R', k, make(-1)) } }
    const small = this.#old && this.#fade > 0 ? [{ pose: this.#old, k: this.#fade * this.#fade * (3 - 2 * this.#fade) }] : []
    if (m.pose.act) small.push({ pose: m.pose, k: this.#into * this.#into * (3 - 2 * this.#into) })
    let jaw = 0, lids = 0, tap = 0
    for (const { pose, k } of small) {
      for (const [n, [x, y, c]] of Object.entries(pose.to)) to(n, (/arm|hand/.test(n) ? pose.arms : pose.k) * k, x, y, c)
      for (const [n, [x, y, c]] of Object.entries(pose.add)) { const o = this.#bones[n]!.rotation, q = pose.k * k; o.set(o.x + x * q, o.y + y * q, o.z + c * q) }
      tap += (pose.add['foot.R']?.[0] ?? 0) * pose.k * k
      jaw = Math.max(jaw, pose.jaw * k); lids = Math.max(lids, pose.lids * k)
    }
    if (e > 0.01) { to('upperarm.R', e, -0.91, 0.31, 1.9); to('forearm.R', e, -1.45 + 0.05 * chew, 0.14, 1.85); to('head', e, 0.12 + 0.05 * chew, -0.08, 0) }
    const b = this.#wash
    if (b > 0.01) { // it bends over the water and rubs its paws and its face
      const rub = Math.sin(t * 9) * (1 - this.#drink), face = THREE.MathUtils.smoothstep(mix(Math.sin(t * 1.1), Math.sin(t * 1.9), this.#drink), -0.1, 0.5)
      to('spine', b, mix(0.5, 0.15, face), 0, 0); to('chest', b, mix(0.42, 0.12, face), 0, 0); to('head', b, mix(0.15, 0.4, face), 0, 0.04 * rub)
      for (const [side, k] of [['L', 1], ['R', -1]] as const) {
        to(`thigh.${side}`, b, -0.75, 0, 0); to(`shin.${side}`, b, 1.05, 0, 0); to(`foot.${side}`, b, -0.3, 0, 0)
      }
    }
    both(b, k => { const rub = 0.035 * k * Math.sin(t * 9) * (1 - this.#drink), face = THREE.MathUtils.smoothstep(mix(Math.sin(t * 1.1), Math.sin(t * 1.9), this.#drink), -0.1, 0.5), sip = THREE.MathUtils.smoothstep(this.#drink, 0.1, 0.9), up = mixed([0.17, 0.42, 0.42], [0.13, 0.36, 0.44], sip) // the water in the hollow of both paws, or the paws on the face
      const [x, y, z] = mixed([0.13, -0.04, 0.48], up, face); return { at: [x, y + rub, z + rub], elbow: [0.8, -0.6, -0.2], palm: mixed(mixed([-1, 0.2, 0], [-0.6, 0, -1], face), [-0.5, 0.9, -0.1], sip), close: 0.5 } })
    const c = this.#work, d = this.#draw
    if (c > 0.01) { // it kneels and works with both paws near the ground
      const quick = s.activity.kind === 'try' && (s.activity.act === 'rub' || s.activity.act === 'burn') ? 12 : 5
      to('spine', c, 0.5, 0, 0); to('chest', c, 0.4, 0, 0); to('head', c, -0.1, 0.12 * Math.sin(t * 1.3), 0)
      for (const [side, k] of [['L', 1], ['R', -1]] as const) {
        to(`thigh.${side}`, c, -1.1, 0, 0); to(`shin.${side}`, c, 1.5, 0, 0); to(`foot.${side}`, c, -0.4, 0, 0)
      }
      both(c, k => { const move = Math.sin(t * quick + k * (quick > 8 ? 1.5 : 1)); return { at: [0.16, -0.05 + 0.05 * move, 0.48 + 0.02 * move], elbow: [0.9, 0.1, -0.5], palm: [-0.7, -0.6, 0.2], close: 0.6 + 0.15 * move } })
    }
    if (d > 0.01) { // the right paw moves over the paper
      const small = mix(1, 0.45, this.#pen), x = small * (Math.sin(t * 2.3) + 0.5 * Math.sin(t * 5.1)), y = small * Math.sin(t * 1.7 + 1)
      this.#arm('R', d, { at: [0.14 - 0.06 * x, 0 + 0.02 * y, 0.45 + 0.03 * y], elbow: [0.8, -0.5, -0.3], palm: [-0.6, -0.8, 0], close: 0.8 }); to('head', d, 0.05 + 0.05 * y, -0.12 + 0.08 * x, 0)
    }
    const pen = Math.min(d, this.#pen)
    if (pen > 0.01) { to('spine', pen, 0.28, 0, 0); to('chest', pen, 0.26, 0, 0); this.#arm('L', pen, { at: [0.2, -0.06, 0.44], elbow: [0.8, -0.5, -0.3], palm: [-0.3, -1, 0], close: 0.3 }); to('head', pen, 0.32, -0.08 + 0.05 * Math.sin(t * 1.1), 0) }
    const f = this.#hammer, g = this.#stir, o = this.#sing, l = this.#carry
    if (f > 0.01) { // up slowly, down fast, and now and then it looks at the work
      const a = s.activity, since = a.kind === 'try' && a.act === 'throw' ? (now - a.start) / 1000 : -1 // a throw is one swing: it leaves his paw in the middle of the way down
      const q = since < 0 ? (t * 1.35) % 1 : since < 1.15 ? since * 0.61 : Math.min(0.99, 0.7 + (since - 1.15) * 0.8), up = q < 0.62 ? THREE.MathUtils.smoothstep(q, 0, 0.62) : 1 - THREE.MathUtils.smoothstep(q, 0.62, 0.78), look = THREE.MathUtils.smoothstep(Math.sin(t * 0.7), 0.75, 0.95), k = this.raised = up * (1 - look)
      to('spine', f, 0.3 - 0.1 * k, 0, 0); to('chest', f, 0.26 - 0.12 * k, 0.1 * k, 0); to('head', f, 0.22 + 0.15 * look, 0, 0.12 * look)
      this.#arm('R', f, { at: mixed([0.14, 0, 0.47], [0.3, 0.45, 0.26], k), elbow: [0.9, -0.3, -0.5], palm: [-1, -0.1, 0], close: 1 })
      this.#arm('L', f, { at: [0.13, -0.08, 0.46], elbow: [0.9, 0, -0.4], palm: [-0.5, -1, 0], close: 0.6 })
    }
    const up = this.#reach, dg = this.#dig
    if (up > 0.01) { // he works at something in front of him and over him: one paw holds, the other one pushes and pulls
      const x = Math.sin(t * 2.1), y = Math.sin(t * 0.55)
      to('spine', up, -0.02 - 0.05 * y, 0.08 * x, 0); to('chest', up, -0.06, 0.06 * x, 0); to('head', up, -0.18 - 0.12 * y, 0.1 * x, 0)
      both(up, k => { const q = Math.sin(t * 2.1 + (k > 0 ? 0 : 1.9)); return { at: [0.2, 0.42 + 0.1 * y, 0.36 + 0.05 * q], elbow: [0.9, -0.5, 0], palm: [-0.4, 0.2, 1], close: 0.35 } })
    }
    if (dg > 0.01) { // both paws on the stick: up, and down into the earth
      const q = (t * 0.9) % 1, y = this.raised = q < 0.55 ? THREE.MathUtils.smoothstep(q, 0, 0.55) : 1 - THREE.MathUtils.smoothstep(q, 0.55, 0.72)
      to('spine', dg, 0.42 - 0.2 * y, 0, 0); to('chest', dg, 0.34 - 0.18 * y, 0, 0); to('head', dg, 0.1, 0, 0)
      for (const [side, k] of [['L', 1], ['R', -1]] as const) { to(`thigh.${side}`, dg, -0.35, 0, 0); to(`shin.${side}`, dg, 0.55, 0, 0); to(`foot.${side}`, dg, -0.2, 0, 0) }
      both(dg, k => ({ at: [k < 0 ? 0.1 : 0.12, (k < 0 ? 0.12 : -0.06) + 0.2 * y, 0.47], elbow: [1, -0.2, -0.3], palm: [-1, 0, 0], close: 1 }))
    }
    const n = this.#busy, j = this.#job
    if (n > 0.01 && j) { // at his work: the back bends, and the paws go to it when the feet stand (below)
      const down = j.sit ? 0.5 : 0
      to('spine', n, (j.sit ? 0.5 : 0.3) * j.lean + down * 0.45, 0.45 * j.yaw, 0); to('chest', n, (j.sit ? 0.5 : 0.3) * j.lean + down * 0.5, 0.55 * j.yaw, 0); to('head', n, j.look + (j.sit ? 0.42 : 0.12), 0.08 * Math.sin(t * 0.8) - (j.sit ? 0 : 0.7 * j.yaw), 0.03 * Math.sin(t * 0.5))
    }
    if (g > 0.01) { // the spoon goes round in the pot
      const x = Math.cos(t * 2.4), y = Math.sin(t * 2.4)
      to('spine', g, 0.2, 0, 0); to('chest', g, 0.16 + 0.03 * y, 0.05 * x, 0); to('head', g, 0.2, 0.06 * x, 0.05)
      this.#arm('R', g, { at: [0.12 - 0.05 * x, 0, 0.45 + 0.04 * y], elbow: [0.9, -0.2, -0.3], palm: [-0.8, -0.5, 0], close: 1 }); this.#arm('L', g, { at: [0.26, -0.08, 0.4], elbow: [0.9, -0.2, -0.4], palm: [-1, 0, 0], close: 0.5 })
    }
    if (o > 0.01) { // the head goes up and the arms open with the song
      const x = Math.sin(t * 1.6), y = Math.sin(t * 3.2 + 1)
      to('spine', o, -0.06, 0.06 * x, 0.06 * x); to('chest', o, -0.1 + 0.03 * y, 0, 0.05 * x); to('head', o, -0.22 + 0.06 * y, 0.14 * x, 0.08 * x)
      both(o, k => ({ at: [0.52, -0.02 + 0.05 * x * k + 0.02 * y, 0.26], elbow: [0.3, -1, -0.4], palm: [-0.2, 1, 0.4], close: 0.15 }))
    }
    both(l, () => { const wide = this.span / SCALE, k = THREE.MathUtils.smoothstep(wide, 0.16, 0.3); return { at: [Math.max(0.1 + 0.7 * Math.min(wide, 0.16), 0.3 * k), mix(SMALL.at[1], WIDE.at[1], k), mix(SMALL.at[2], WIDE.at[2], k)], elbow: mixed(SMALL.elbow, WIDE.elbow, k), palm: mixed(SMALL.palm, WIDE.palm, k), close: mix(SMALL.close, WIDE.close, k) } })
    // It looks to what happens near it, or to the window that a voice came from.
    const see = (k: number, yaw: number, pitch: number, tilt: number) => { if (k > 0.001) { to('neck', k, pitch * 0.3, yaw * 0.4, 0); to('head', k, pitch * 0.7 - Math.min(0.7, this.#bones.chest!.rotation.x + this.#bones.spine!.rotation.x), yaw * 0.6, tilt) } }
    // When the world changes in the middle of it (he falls asleep, a bird is gone), this goes there quickly, but it does not jump.
    const at = this.#see, next = { ...m.look, window: m.window }
    at.jolt = ease(at.jolt, m.jolt, 24)
    for (const side of ['L', 'R'] as const) for (const way of ['back', 'out'] as const) at[side][way] = ease(at[side][way], m.ears[side][way], 24)
    for (const key of ['k', 'yaw', 'pitch', 'window'] as const) at[key] = ease(at[key], next[key], key === 'yaw' && at.k < 0.02 ? 99 : 18)
    const paws = doing === 'idle' || doing === 'rest' ? 1 : 0.7 // with work in its paws it only turns a little
    see(at.k * paws * (1 - z), at.yaw, at.pitch, 0.06 * THREE.MathUtils.clamp(at.yaw, -1, 1))
    const yaw = Math.atan2(eye.x - p.x, eye.z - p.z) - this.#heading
    see(at.window * paws * (1 - z), reach(Math.atan2(Math.sin(yaw), Math.cos(yaw)), 1.5), -0.08, 0.12)
    if (m.talk > 0) this.#bones.head!.rotation.x += 0.05 * m.talk
    if (at.jolt > 0.001) { // a start: the head goes back, the shoulders and the arms go up
      const j = at.jolt * (1 - z), arms = j * paws * (1 - w)
      this.#bones.spine!.rotation.x -= 0.06 * j; this.#bones.chest!.rotation.x -= 0.1 * j; this.#bones.head!.rotation.x -= 0.16 * j
      for (const [side, k] of [['L', 1], ['R', -1]] as const) { this.#bones[`upperarm.${side}`]!.rotation.x -= 0.4 * arms; this.#bones[`upperarm.${side}`]!.rotation.z += 0.25 * k * arms; this.#bones[`forearm.${side}`]!.rotation.y -= 0.5 * k * arms }
      this.#bones.tail1!.rotation.x += 0.25 * j; this.#bones.tail3!.rotation.x += 0.2 * j
    }
    if (s.body.sick && doing !== 'sleep') { // a sneeze: first back, then forward
      const q = t % 37, back = THREE.MathUtils.smoothstep(q, 0, 0.8) * (1 - THREE.MathUtils.smoothstep(q, 0.8, 0.95)), out = THREE.MathUtils.smoothstep(q, 0.8, 0.95) * (1 - THREE.MathUtils.smoothstep(q, 1.1, 1.9))
      this.#bones.head!.rotation.x += 0.5 * out - 0.35 * back; this.#bones.chest!.rotation.x += 0.35 * out - 0.12 * back
      sneeze = q < 1.5 ? 1 : 0
    }
    if (z > 0.01) {
      const slow = dead ? 0 : Math.sin(t * 1.25) // his side goes up and down
      for (const [n, [x, y, c]] of Object.entries(dead ? LOOSE : CURLED)) to(n, z, x, y, c)
      this.#bones.spine!.rotation.x -= 0.035 * slow * z; this.#bones.chest!.rotation.x += 0.02 * slow * z
    }
    // Under a low roof his back is bent when he sits, and on four paws or on his belly it lies along the ground. His head looks forward all the same.
    const four = this.#four * (1 - z), flat = this.#flat * (1 - z), down = Math.min(1, four + flat), full = (this.#full = ease(this.#full, this.#carry > 0.5 || s.holding || job ? 1 : 0, 5)), doze = flat * dozes(now) * (1 - Math.max(at.k, at.window))
    const [hx, hz] = [p.x + 0.3 * Math.sin(this.#heading), p.z + 0.3 * Math.cos(this.#heading)], tight = st.low ? THREE.MathUtils.clamp((SITS - Math.min(roomOver(s.built, hx, hz), roomOver(s.built, p.x, p.z) + 0.2)) / 0.2, 0, 1.2) : 0
    const hunch = (this.#hunch = ease(this.#hunch, tight && tight * (job?.sit ? 0.4 : 1) + 0.6 * Math.max(at.k, at.window, job && !job.sit ? 1 : 0), 3)) * r * (1 - z)
    if (hunch > 0.01) { for (const n of ['spine', 'chest']) { const o = this.#bones[n]!.rotation; o.x = mix(o.x, Math.max(o.x, 0.22), Math.min(1, 3 * hunch)) + 0.3 * hunch } // also when he sings
      this.#bones.neck!.rotation.x -= 0.2 * hunch; this.#bones.head!.rotation.x -= 0.34 * hunch * (1 - 0.7 * Math.max(at.k, at.window)) }
    const pitch = (mix(1.28, 0.95, full) * four + 1.36 * flat) / Math.max(1, four + flat)
    if (down > 0.001) {
      this.#bones.hips!.rotation.x += pitch; this.#bones.tail1!.rotation.x -= 0.95 * pitch
      this.#bones.spine!.rotation.x += 0.08 * four - 0.12 * flat; this.#bones.chest!.rotation.x -= 0.18 * flat
      this.#bones.neck!.rotation.x -= 0.42 * pitch - 0.3 * doze; this.#bones.head!.rotation.x -= 0.5 * pitch - 0.42 * doze
    }
    for (const [side, k] of [['L', 1], ['R', -1]] as const) set(`ear.${side}`, -0.75 * at[side].back, k * 0.9 * at[side].out, -k * 0.5 * at[side].back)
    const chews = e * (s.activity.kind === 'eat' ? 0.3 * Math.max(0, chew) : 0), sings = o * (0.3 + 0.25 * Math.sin(t * 6.4) * Math.sin(t * 2.3))
    // Closed, his mouth is a line. The teeth come out from behind the lip when it opens.
    const open = Math.max(jaw, chews, sings, 0.7 * m.talk) * (1 - z), show = THREE.MathUtils.smoothstep(open, 0.02, 0.3)
    set('jaw', mix(CLOSED, 0.52, open), 0, 0)
    this.#bones.teeth!.position.copy(this.#teeth).add(new THREE.Vector3(0, 0.03, -0.07).multiplyScalar(1 - show))
    const blink = sneeze || m.blink || t % 4.7 < 0.13 || t % 11.3 < 0.13 ? 1 : 0, shut = Math.max(blink, lids, 0.3 * this.#frail, 0.95 * doze, THREE.MathUtils.smoothstep(z, 0.6, 1))
    for (const lid of this.#lids) { lid.visible = shut > 0.01; lid.rotation.x = mix(-0.5, Math.PI / 2 + 0.05, shut) }

    // Put the lowest foot on the ground. At rest it sits, so the hips decide.
    const stands = (1 - r) * (1 - z) * (1 - down), seat = (this.#seat = s.activity.kind === 'rest' ? !!s.activity.on : this.#seat && r > 0.02), hips = this.#bones.hips!.position.copy(this.#hips)
    hips.x += shift
    this.root.position.set(p.x, p.y, p.z)
    this.root.rotation.set(0, this.#heading, 0)
    this.root.updateMatrixWorld(true)
    const v = new THREE.Vector3(), feet = this.#feet!, soles = SIDES.map(([k]) => this.root.worldToLocal(this.#bones[`foot.${k}`]!.getWorldPosition(v)).clone())
    hips.y += mix(mix(0.09 - Math.min(soles[0]!.y, soles[1]!.y), -0.27, r), 0, z)
    hips.z -= stands * ((soles[0]!.z + soles[1]!.z) / 2 + 0.07) // when he bends his knees, the body goes back over the feet
    if (down > 0.001) { // his hips are over his hind feet, and the middle of him stays where he is
      const c = Math.cos(this.#heading), q = Math.sin(this.#heading), tall = (mix(0.3, 0.27, full) * four + 0.165 * flat) / Math.max(1e-6, four + flat), rises = this.#under(s, p.x - BACK * q, p.z - BACK * c) - p.y, front = this.#under(s, p.x + BACK * q, p.z + BACK * c) - p.y
      hips.y = mix(hips.y, (tall + rises) / SCALE, down); hips.z = mix(hips.z, -BACK / SCALE, down)
      this.#bones.hips!.rotation.x -= down * Math.atan2(front - rises, 2 * BACK)
    }
    if (this.#job && !this.#job.sit) { const n = this.#busy * (1 - r); hips.y -= (n * this.#job.crouch) / SCALE; hips.z -= n * 0.1 * Math.min(1, this.#job.lean); this.#bones.hips!.rotation.x += n * 0.4 * this.#job.lean }
    // Each foot is on the ground under it. When a leg is too short for that, the body goes down a little.
    const goals = SIDES.map(([side]) => {
      const f = feet[side], up = f.k < 1 ? Math.sin(Math.PI * f.k) * (0.018 + 0.03 * w) : 0, tip = f.tip + (side === 'R' ? tap : 0), end = tip > 0 ? TOE : HEEL, c = Math.cos(tip), q = Math.sin(tip)
      const low = this.#under(s, f.x, f.z) - p.y
      f.slip = Number.isNaN(f.slip) ? f.low - low : f.slip * Math.exp(-dt * 8); f.low = low // the new place slopes in another way: the legs find it softly
      const y = p.y + low + f.slip + ANKLE * c + end * q + up, on = end - (end * c) + ANKLE * q
      const goal = { at: new THREE.Vector3(f.x + Math.sin(f.yaw) * on, y, f.z + Math.cos(f.yaw) * on), turn: new THREE.Quaternion().setFromAxisAngle(UP, f.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(ALONG, tip)), yaw: f.yaw, up, foot: f }
      if (down > 0.001) this.#hind(goal, side === 'L' ? 1 : -1, p, down, flat / Math.max(1e-6, four + flat), s)
      return goal
    })
    this.root.updateMatrixWorld(true)
    const deep = Math.min(0, ...SIDES.map(([side], i) => { const g = goals[i]!, h = this.#bones[`thigh.${side}`]!.getWorldPosition(v), d = Math.hypot(h.x - g.at.x, h.z - g.at.z); return g.at.y + Math.sqrt(Math.max(0.01, 0.107 - d * d)) - h.y }))
    this.#dip = dt > 0.5 || dt <= 0 ? deep : ease(this.#dip, deep, 18)
    hips.y += (Math.max(-0.2, this.#dip) / SCALE) * stands
    this.root.updateMatrixWorld(true)
    if (z < 1 && !(seat && r > 0.99)) SIDES.forEach(([side], i) => {
      const g = goals[i]!, foot = this.#bones[`foot.${side}`]!, sat = foot.getWorldPosition(v).clone(), half = this.#heading! + Math.atan2(Math.sin(g.yaw - this.#heading!), Math.cos(g.yaw - this.#heading!)) / 2, k = SIDES[i]![1] * flat, knee = new THREE.Vector3(Math.sin(half) * (1 - r) + 0.5 * k * Math.cos(half), r + 0.7 * flat, Math.cos(half) * (1 - r) - 0.5 * k * Math.sin(half))
      if (r > 0.01 && !seat) { // his heels are on the ground in front of him, also where it goes down. Over a steep edge the legs hang down
        const steep = 0.6 * THREE.MathUtils.smoothstep(p.y - this.#under(s, sat.x, sat.z), 0.08, 0.4)
        sat.x = mix(sat.x, p.x, steep); sat.z = mix(sat.z, p.z, steep); sat.y += THREE.MathUtils.clamp(this.#under(s, sat.x, sat.z) - p.y, -0.4, 0.15)
        if (this.#wood?.on && !s.afloat?.wide) { // a boat is narrow: his feet lie together in the middle of it
          const e = Math.cos(this.#heading!), q = Math.sin(this.#heading!), u = (sat.x - p.x) * e - (sat.z - p.z) * q, less = (THREE.MathUtils.clamp(u, -0.075, 0.075) - u) * r
          sat.x += less * e; sat.z -= less * q
        }
      }
      const at = g.at.lerp(sat, r), turn = g.turn.slerp(foot.getWorldQuaternion(new THREE.Quaternion()), r)
      at.y += 0.05 * Math.sin(Math.PI * r)
      this.#leg(side, at, knee, turn, 1 - z)
    })
    if (over > 0) { // it lies on its side, in the bed or where it stood
      const a = s.activity
      if (a.kind === 'sleep') { const bed = a.on ? s.built.find(b => b.id === a.on) : undefined, fits = fit ?? { x: where.x, z: where.z, turn: bed?.turn ?? p.heading } // where there is room for all of him, see stance.ts
        const [x, c] = outOf(fits, dead ? (bed ? 0.55 : 0.45) : 0.43, dead ? 0 : -0.23); this.#bed = { x, y: bed?.what === 'bed' ? where.y - 0.05 : null, z: c, turn: fits.turn } }
      const b = this.#bed ?? { x: p.x, y: null, z: p.z, turn: this.#heading }
      this.root.position.lerp(v.set(b.x, b.y ?? p.y, b.z), over)
      this.root.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(UP, b.turn).multiply(dead ? DEAD : ASLEEP), over)
      this.root.updateMatrixWorld(true)
      const up = Math.max(...Object.entries(THICK).map(([n, r]) => { this.#bones[n]!.getWorldPosition(v); const y = this.#under(s, v.x, v.z); return mix(y, b.y ?? y, over) + r * SCALE - v.y })) // on a slope too, no part of him is in the ground
      this.root.position.y += up * Math.min(1, over * 6)
    }
    this.root.updateMatrixWorld(true)
    // His forepaws carry him too: each one goes with the hind foot of the other side. On his belly they lie in front of him.
    const fore = down * mix(1 - full, 1, flat / Math.max(1e-6, four + flat))
    if (fore > 0.01) SIDES.forEach(([side, k], i) => {
      const from = this.#bones.chest!.getWorldQuaternion(new THREE.Quaternion()).invert(), way = (x: number, y: number, z: number): V3 => { v.set(k * x, y, z).applyAxisAngle(UP, this.#heading!).applyQuaternion(from); return [k * v.x, v.y, v.z] } // the elbow goes back and the palm down, however far his chest is on its way
      const g = goals[1 - i]!, h = this.#heading!, c = Math.cos(h), q = Math.sin(h), b = flat / Math.max(1e-6, four + flat), on = mix(0.5, 0, b), x = mix(g.foot.x + on * q, p.x + 0.4 * q, b) + k * mix(0.235, 0.085, b) * c, z = mix(g.foot.z + on * c, p.z + 0.4 * c, b) - k * mix(0.235, 0.085, b) * q
      this.#grip(side, fore, { k: 1, at: [x, this.#under(s, x, z) + 0.035 + 1.2 * g.up * (1 - b), z], elbow: way(0.35 + 0.3 * b, 0.1, -1), palm: way(0, -1, 0.2), close: 0.12 }, true)
    })
    if (this.#busy > 0.01 && this.#job) for (const side of ['L', 'R'] as const) this.#grip(side, this.#busy * this.#job[side].k * (1 - z), this.#job[side])
    // Between the ground and his work an arm can have two ways to turn. It takes its time for the change and does not flip.
    for (const n of ARMS) { const q = this.#bones[n]!.quaternion, had = this.#arms[n]; if (had && down > 0.001 && dt <= 0.5) q.copy(had.rotateTowards(q, 30 * dt)); if (had) had.copy(q); else this.#arms[n] = q.clone() }
    this.#bones.chest!.updateMatrixWorld(true)
    for (const side of ['L', 'R'] as const) this.#palm(side, this.palms[side])
    this.between.set(0, 0, 0)
    for (const [side, k] of [['L', 1], ['R', -1]] as const) this.between.addScaledVector(this.#bones[`hand.${side}`]!.localToWorld(v.set(k * 0.11, -0.05, 0.03)), 0.5)
    // When he looks at the window, both eyes look at it, as far as eyes can turn.
    const you = at.window * (1 - z)
    this.#balls.forEach((ball, i) => {
      const front = LOOKS[i]!, way = ball.parent!.worldToLocal(v.copy(eye)).normalize(), wide = way.angleTo(front)
      way.x += (i ? -1 : 1) * 2 * OUT; way.normalize()
      if (you > 0.01 && wide < 1.2) way.lerp(front, wide > 0.5 ? 1 - 0.5 / wide : 0).normalize().lerp(front, 1 - you).normalize(); else way.copy(front)
      ball.quaternion.setFromUnitVectors(FRONT, way)
    })
  }
}
