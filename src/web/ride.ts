/** He sits on his horse: where he is on its back in each step, how he gets up and down, the rope round its head and the cloth under him. The horse is drawn first, and then he comes to it. The rules are in src/shared/ride.ts. */
import * as THREE from 'three'
import type { BeingShown } from '../shared/pets.ts'
import { MOVES, type RideShown } from '../shared/ride.ts'
import { standing } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { NO_MIRROR } from './air.ts'
import { UNIT } from './animals.ts'
import type { Gait } from './gait.ts'

/** How he is in this picture. at: the place under him, where he sits. ground: where he stood, or where he comes to. up: how much of his place is the back. turn: how his body is turned. sits, legs, arms: how much of each shows. bend: how far he lies forward. rolls: he falls to the side. */
export type Rider = {
  at: THREE.Vector3; turn: THREE.Quaternion; ground: { x: number; y: number; z: number; heading: number }; along: number; up: number; faces: number; sits: number; legs: number; arms: number; bend: number; rolls: number; lean: number; bob: number
  feet: [THREE.Vector3, THREE.Vector3]; hands: [THREE.Vector3, THREE.Vector3]; rope: boolean
}
/** The clock of a window can be a little behind the one of the world: then the movement has not begun, and he waits where it begins. */
const EARLY = 3000
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp
/** On the horse as it was made, before its size: where he sits, and there half of its body is so wide at these heights. */
const SEAT = V(0, 1.478, -0.03), HIGH = [1.45, 1.4, 1.35, 1.3, 1.25, 1.2, 1.1], WIDE: Record<number, readonly number[]> = { [-0.4]: [0.18, 0.228, 0.26, 0.274, 0.28, 0.289, 0.279], [-0.3]: [0.141, 0.223, 0.253, 0.281, 0.289, 0.294, 0.304], [-0.2]: [0.14, 0.217, 0.248, 0.274, 0.299, 0.304, 0.306], [-0.1]: [0.13, 0.219, 0.247, 0.273, 0.291, 0.297, 0.29], 0: [0.167, 0.219, 0.245, 0.261, 0.268, 0.275, 0.279], [0.1]: [0.182, 0.216, 0.234, 0.249, 0.26, 0.271, 0.278] }
const TOP: Record<number, number> = { [-0.4]: 1.49, [-0.3]: 1.475, [-0.2]: 1.471, [-0.1]: 1.474, 0: 1.489, [0.1]: 1.565 }
/** Over the back of the horse from side to side: u is -1 to 1, z along it. */
function onBack(u: number, z: number, out = 0.016): THREE.Vector3 {
  const row = (r: number) => { const w = WIDE[r]!, all: [number, number][] = [[0, TOP[r]!], [0.075, TOP[r]! - 0.012], ...HIGH.map((y, i): [number, number] => [w[i]!, y])], k = Math.min(0.999, Math.abs(u)) * (all.length - 1), i = Math.floor(k), f = k - i; return [mix(all[i]![0], all[i + 1]![0], f), mix(all[i]![1], all[i + 1]![1], f)] as const }
  const at = Math.round(Math.floor(z * 10 + 1e-6)) / 10, a = Math.max(-0.4, Math.min(0, at)), p = row(a === 0 ? 0 : a), q = row(Math.round((a + 0.1) * 10) / 10), f = THREE.MathUtils.clamp((z - a) / 0.1, 0, 1), x = mix(p[0], q[0], f), y = mix(p[1], q[1], f), s = Math.sign(u) || 1, off = smooth(Math.abs(u), 0, 0.5)
  return V(s * (x + out * off), y + out * (1.2 - off), z)
}

const ROUND = 5, ROPE = new THREE.Color(0x8d7547), DARK = new THREE.Color(0x5f4c2c)
/** One mesh for ropes that move: each is a line of points, and the tube round it is made again in each picture. */
class Ropes {
  readonly mesh: THREE.Mesh; #g = new THREE.BufferGeometry(); #p: THREE.BufferAttribute; #n: THREE.BufferAttribute; #c: THREE.BufferAttribute; #i: THREE.BufferAttribute
  constructor(most = 220) {
    const f = (n: number) => new THREE.BufferAttribute(new Float32Array(most * ROUND * n), n).setUsage(THREE.DynamicDrawUsage)
    this.#g.setAttribute('position', (this.#p = f(3))); this.#g.setAttribute('normal', (this.#n = f(3))); this.#g.setAttribute('color', (this.#c = f(3))); this.#g.setIndex((this.#i = new THREE.BufferAttribute(new Uint16Array(most * ROUND * 6), 1)))
    this.mesh = new THREE.Mesh(this.#g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  set(lines: THREE.Vector3[][], thick: number) {
    let v = 0, i = 0; const T = V(0, 0, 0), A = V(0, 0, 0), B = V(0, 0, 0), C = new THREE.Color()
    for (const l of lines) l.forEach((p, k) => {
      T.copy(l[Math.min(l.length - 1, k + 1)]!).sub(l[Math.max(0, k - 1)]!).normalize(); A.set(0.31, 0.9, 0.2).cross(T).normalize(); B.crossVectors(T, A)
      for (let r = 0; r < ROUND; r++) { const a = (r / ROUND) * 6.2832, x = Math.cos(a), y = Math.sin(a), n = A.clone().multiplyScalar(x).addScaledVector(B, y); this.#n.setXYZ(v, n.x, n.y, n.z); this.#p.setXYZ(v, p.x + n.x * thick, p.y + n.y * thick, p.z + n.z * thick); C.copy(ROPE).lerp(DARK, (r + k * 2) % 5 < 2 ? 0.65 : 0); this.#c.setXYZ(v, C.r, C.g, C.b); if (k < l.length - 1) { const o = v - r + ((r + 1) % ROUND); this.#i.set([v, o, v + ROUND, o, o + ROUND, v + ROUND], i); i += 6 } v++ }
    })
    for (const a of [this.#p, this.#n, this.#c, this.#i]) a.needsUpdate = true
    this.#g.setDrawRange(0, i); this.mesh.visible = i > 0
  }
}
/** A cloth on the back, in the axes of the horse as it was made. */
function cloth(): THREE.Mesh {
  const U = 22, W = 14, g = new THREE.BufferGeometry(), p: number[] = [], c: number[] = [], index: number[] = [], C = new THREE.Color()
  for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) {
    const u = (i / U) * 2 - 1, w = j / W, q = onBack(u * (0.8 + 0.012 * Math.sin(j * 1.7)), -0.37 + 0.42 * w + 0.008 * Math.sin(i * 1.3), 0.02 + 0.004 * Math.sin(i * 0.9 + j)); p.push(q.x, q.y, q.z)
    const stripe = Math.abs(w - 0.5) > 0.33 && Math.abs(w - 0.5) < 0.42, edge = i === 0 || i === U || j === 0 || j === W; C.set(edge ? 0x54422a : stripe ? 0x5e2c1c : 0x77684a).multiplyScalar(0.92 + 0.12 * ((i * 7 + j * 3) % 5) / 5); c.push(C.r, C.g, C.b)
    if (i < U && j < W) { const a = j * (U + 1) + i; index.push(a, a + U + 1, a + 1, a + 1, a + U + 1, a + U + 2) }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(index); g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false
  return m
}

export class Riding {
  readonly root = new THREE.Group()
  #ropes = new Ropes(); #cloth = cloth()
  constructor() { this.root.add(this.#ropes.mesh, this.#cloth); this.root.traverse(o => o.layers.set(NO_MIRROR)) } // as the horse
  /** Is the horse drawn before him in this picture? */
  static busy(n: RideShown | undefined, now: number): boolean { return !!n && (!!n.on || (!!n.move && now >= n.move.at - EARLY && now < n.move.at + MOVES[n.move.how])) }
  /** How he is on it now. undefined: he stands on the ground, or its body is not here yet. */
  rider(n: RideShown | undefined, s: State, now: number, gait: (id: string) => Gait | undefined): Rider | undefined {
    const move = n?.move, k = move && now >= move.at - EARLY ? Math.max(0, (now - move.at) / MOVES[move.how]) : 1, moves = !!move && k >= 0 && k < 1, id = moves ? move.id : n?.on, g = id === undefined ? undefined : gait(id)
    if (!n || !g || (!moves && !n.on)) return
    const rope = !!n.gear?.[id!]?.rope, wide = 1 / UNIT.horse!, trot = g.trot, bob = 0.03 * trot * Math.max(0, Math.sin(g.phase * 12.566)), at = g.on('spine', V(SEAT.x, SEAT.y + (n.gear?.[id!]?.cloth ? 0.02 : 0), SEAT.z), V(0, 0, 0)), turn = g.turned('spine', new THREE.Quaternion())
    // His legs are short and its back is broad: they lie on both sides of it and do not go through it.
    const side = (e: number, x: number, y: number, z: number, bone = 'spine') => g.on(bone, V(e * x, y, z), V(0, 0, 0)), far = 0.055 * wide / Math.max(0.6, g.size)
    const feet: Rider['feet'] = [side(1, 0.268 + far, 1.29, 0.04), side(-1, 0.268 + far, 1.29, 0.04)]
    const hands: Rider['hands'] = rope ? [1, -1].map(e => at.clone().add(V(e * 0.12, 0.31 + 0.5 * bob, 0.27).applyQuaternion(turn))) as Rider['hands'] : [side(1, 0.055, 1.735, 0.31, 'chest'), side(-1, 0.055, 1.73, 0.27, 'chest')]
    const full: Rider = { at, turn, ground: { x: s.x, y: standing(s.built, s.x, s.z), z: s.z, heading: s.heading }, along: 1, up: 1, faces: 1, sits: 1, legs: 1, arms: 1, bend: 0, rolls: 0, lean: rope ? 0.12 : 0.44, bob, feet, hands, rope }
    if (!moves) return full
    const { how, from: [x, z, h] } = move, up = how === 'up' || how === 'slip', ground = up ? { x, z, y: standing(s.built, x, z), heading: Math.atan2(at.x - x, at.z - z) || h } : full.ground, /* at the side of the horse he goes up, and only then over its back: his body does not go through it */ high = (q: number): Partial<Rider> => ({ ground, along: 0.4 * smooth(q, 0.08, 0.3) + 0.6 * smooth(q, 0.46, 0.8), up: smooth(q, 0.14, 0.6) + 0.07 * Math.sin(Math.PI * smooth(q, 0.4, 0.95)), faces: smooth(q, 0.58, 0.94), sits: smooth(q, 0.6, 1), legs: smooth(q, 0.62, 0.98), arms: smooth(q, 0, 0.16), bend: 0.95 * smooth(q, 0.36, 0.56) * (1 - smooth(q, 0.64, 0.96)) })
    if (how === 'up') return { ...full, ...high(k) }
    if (how === 'slip') return { ...full, ...high(k < 0.45 ? k * 1.27 : 0.57 * (1 - smooth(k, 0.5, 0.95))), faces: 0 } // he lies across it, and it is too smooth for him
    if (how === 'down') { const q = 1 - k; return { ...full, ...high(q), arms: smooth(q, 0, 0.3) } }
    const drop = Math.min(1, (k / 0.5) ** 2.5), rise = smooth(k, 0.6, 1) // he goes over the side, lies there for a moment, and gets up
    return { ...full, ground, along: 1 - smooth(k, -0.05, 0.32), up: 1 - drop - 0.2 * drop * (1 - rise), faces: 1 - 0.5 * smooth(k, 0, 0.5), sits: 1 - smooth(k, 0.55, 0.95), legs: 1 - smooth(k, 0.1, 0.3), arms: 1 - smooth(k, 0, 0.12), rolls: 1.25 * smooth(k, 0.08, 0.42) * (1 - rise) }
  }
  /** The rope and the cloth of the nearest horse that wears them. hold: where his paws hold the rope. */
  wears(n: RideShown | undefined, all: readonly BeingShown[], eye: THREE.Vector3, gait: (id: string) => Gait | undefined, hold?: [THREE.Vector3, THREE.Vector3]) {
    const near = all.filter(b => n?.gear?.[b.id]).map(b => ({ b, g: gait(b.id) })).filter(o => o.g).sort((a, c) => (n!.on === c.b.id ? 1 : 0) - (n!.on === a.b.id ? 1 : 0))[0], g = near?.g, gear = near && n!.gear![near.b.id]!
    const d = g ? g.on('spine', SEAT, V(0, 0, 0)).distanceTo(eye) : Infinity
    this.#cloth.visible = !!gear?.cloth && d < 90
    if (this.#cloth.visible) { g!.matrix('spine', this.#cloth.matrix); this.#cloth.matrixWorldNeedsUpdate = true }
    if (!gear?.rope || d > 45) { this.#ropes.mesh.visible = false; return }
    const on = (x: number, y: number, z: number) => g!.on('head', V(x, y, z), V(0, 0, 0)), ring = (from: readonly [number, number, number][]) => { const c = new THREE.CatmullRomCurve3(from.map(p => on(...p)), true); return c.getPoints(18) }
    const nose = ring(NOSE), brow = new THREE.CatmullRomCurve3(BEHIND.map(p => on(...p))).getPoints(14), lines = [nose, brow]
    for (const [e, to] of [[1, hold?.[0]], [-1, hold?.[1]]] as const) if (to) lines.push(new THREE.CatmullRomCurve3([on(e * 0.078, 1.53, 0.99), g!.on('neck2', V(e * 0.165, 1.6, 0.74), V(0, 0, 0)), g!.on('neck', V(e * 0.205, 1.58, 0.46), V(0, 0, 0)), to]).getPoints(16)) // on both sides of the neck
    if (hold) { const [l, r] = hold, low = l.clone().lerp(r, 0.5); low.y -= 0.12; lines.push(new THREE.QuadraticBezierCurve3(l, low, r).getPoints(8)) } else { const a = on(0, 1.42, 1.02), b = a.clone(); b.y -= 0.3; lines.push([a, a.clone().lerp(b, 0.5), b]) } // the end hangs down
    this.#ropes.set(lines, 0.0085)
  }
}
/** On the head of the horse: round the nose, and from there behind the ears. */
const NOSE: [number, number, number][] = [[0, 1.655, 1.07], [0.07, 1.6, 1.03], [0.08, 1.52, 0.98], [0, 1.45, 0.96], [-0.08, 1.52, 0.98], [-0.07, 1.6, 1.03]]
const BEHIND: [number, number, number][] = [[0.08, 1.55, 1.0], [0.1, 1.68, 0.86], [0.09, 1.82, 0.77], [0, 1.9, 0.75], [-0.09, 1.82, 0.77], [-0.1, 1.68, 0.86], [-0.08, 1.55, 1.0]]
