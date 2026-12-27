/**
 * How the animals move. One skeleton for all with four legs and one for those with two, and no recorded clips: each pose is worked out from what the animal does.
 * A foot on the ground stays where it is while the body goes over it, because the step follows the metres that the animal went. All here is numbers: src/web/animals.ts draws it.
 * The axes: x to its left, y up, z to the front. A turn round x by a positive angle brings the head down and a leg back.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'

export type V3 = readonly [number, number, number]
/** name, the number of the bone that it hangs on, and where it begins and ends, in metres, in the body as it was made. */
export type Bone = readonly [name: string, up: number, x: number, y: number, z: number, tx: number, ty: number, tz: number]
export type Shape = { kind: string; bones: readonly Bone[]; belly: number; wide: number }
/** What it does. The words of shared/pets.ts and shared/beasts.ts and shared/animals.ts together. */
export type Does = 'stand' | 'look' | 'eat' | 'sit' | 'lie' | 'sleep' | 'stroked' | 'carried' | 'walk' | 'run' | 'fly' | 'dig' | 'climb' | 'drink' | 'sniff' | 'ball'
/** One moment of one animal. walked: metres of this way. him: where he is, for an animal that looks at him. slope: how the ground goes up to its front, and to its left. */
export type Moment = { does: Does; x: number; y: number; z: number; heading: number; pitch?: number; walked: number; size: number; pace?: number; him?: V3; slope?: readonly [number, number]; grey?: number; thin?: number; cold?: boolean; still?: boolean; grown?: number }

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), TAU = Math.PI * 2
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, part = (v: number) => v - Math.floor(v), round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const about = (yaw: number, pitch: number, roll = 0) => new Quaternion().setFromAxisAngle(Y, yaw).multiply(q1.setFromAxisAngle(X, pitch)).multiply(q2.setFromAxisAngle(Z, roll)), q1 = new Quaternion(), q2 = new Quaternion()
/** The angle round x that turns the way (y, z) of a bone to a wanted one. */
const angleTo = (y: number, z: number, ty: number, tz: number) => round(Math.atan2(tz, ty) - Math.atan2(z, y))

/** How each kind goes and holds itself. stride: how long its steps are. bend: how much the back works when it runs. hop: it jumps with both hind feet at once. neck, head: how it holds them, 0 is as the model stands. tail: up, and how much it swings. tucks: asleep it has its front paws so far under its chest, and its tail lies round it. */
type Way = { stride?: number; bend?: number; hop?: number; nod?: number; tail: readonly [up: number, swing: number, fast: number]; tailRuns?: number; tailSits?: number; tailSleeps?: number; neck?: number; lies: 'paws' | 'under'; sleeps: 'curl' | 'flat' | 'aside' | 'paws'; tucks?: number; upright?: number }
const WAYS: Record<string, Way> = {
  dog: { bend: 0.8, tail: [0, 0.16, 5], tailSits: 0.2, tailSleeps: -0.95, lies: 'paws', sleeps: 'paws' }, cat: { bend: 1, tail: [0.35, 0.22, 1.3], tailRuns: 0.35, tailSits: -0.2, lies: 'paws', sleeps: 'paws', tucks: 1 },
  fox: { bend: 0.9, tail: [0.62, 0.1, 1.4], tailRuns: 0.95, tailSits: 0.1, lies: 'paws', sleeps: 'paws' }, squirrel: { stride: 1.5, bend: 1.5, hop: 1, tail: [0, 0.1, 9], tailRuns: -0.42, tailSits: 0.35, lies: 'paws', sleeps: 'curl', upright: 0.92 },
  mouse: { stride: 1.2, bend: 0.5, tail: [0, 0.22, 1.7], tailSits: 0, lies: 'paws', sleeps: 'curl', upright: 0.72 }, hedgehog: { bend: 0.1, tail: [0, 0, 1], lies: 'paws', sleeps: 'curl' },
  pig: { bend: 0.25, nod: 0.5, tail: [0, 0.35, 6], lies: 'under', sleeps: 'flat' }, cow: { bend: 0.12, nod: 1, tail: [0, 0.2, 1.5], lies: 'under', sleeps: 'aside' }, horse: { bend: 0.2, nod: 1, tail: [0.12, 0.22, 1.9], tailRuns: 0.55, lies: 'under', sleeps: 'aside' },
  hen: { tail: [0, 0, 1], lies: 'under', sleeps: 'aside' },
}

type Knobs = { moves: number; sit: number; lie: number; curl: number; flat: number; aside: number; eat: number; yaw: number; look: number; stroke: number; held: number; dig: number; climb: number; paws: number; ball: number; rest: number; turn: number; eye: number; ear: number; speed: number; lean: number; run: number; trot: number }
/** One animal: it remembers how it stood a moment ago, so that one pose goes over into the next. */
export class Gait {
  readonly #at = new Map<string, number>(); readonly #p: Vector3[]; readonly #r: Quaternion[]; readonly #j: Vector3[]; readonly #end: Vector3[]
  readonly #k: Knobs = { moves: 0, sit: 0, lie: 0, curl: 0, flat: 0, aside: 0, eat: 0, yaw: 0, look: 0, stroke: 0, held: 0, dig: 0, climb: 0, paws: 0, ball: 0, rest: 0, turn: 0, eye: 1, ear: 0, speed: 0, lean: 0, run: 0, trot: 0 }
  readonly #way: Way; readonly #leg: number; readonly #four: boolean; #phase: number; #walked = 0; #last: V3 | undefined; #heading = 0; readonly #bow = new Map<number, readonly [number, number]>()
  readonly #root = new Matrix4(); #t = 0; #wag = 0; readonly #skull: boolean[]; #big = 1 // all that hangs on the head, and how large it is: a young one has a larger head for its body
  /** Where its feet are, in the world: for the dark spots under them. */
  readonly feet: Vector3[]; readonly shape: Shape; readonly seed: number
  constructor(shape: Shape, seed = 0) {
    this.shape = shape; this.seed = seed
    shape.bones.forEach((b, i) => this.#at.set(b[0], i)); this.#j = shape.bones.map(b => new Vector3(b[2], b[3], b[4])); this.#end = shape.bones.map(b => new Vector3(b[5], b[6], b[7]))
    this.#p = this.#j.map(p => p.clone()); this.#r = this.#j.map(() => new Quaternion()); this.#four = this.#at.has('f0l'); this.#way = WAYS[shape.kind] ?? WAYS.dog!; this.#leg = this.#rest('h0l').y; this.#phase = part(seed * 0.618)
    const top = this.#at.get('head')!, on = (i: number): boolean => i === top || (i >= 0 && on(shape.bones[i]![1])); this.#skull = shape.bones.map((_, i) => on(i))
    this.feet = (this.#four ? ['f3l', 'f3r', 'h3l', 'h3r'] : ['h3l', 'h3r']).map(() => new Vector3())
  }
  #rest(n: string) { return this.#j[this.#at.get(n)!]! }
  get eye() { return this.#k.eye }
  get ball() { return this.#k.ball }
  /** Where it is in its step, 0 to 1. */
  get phase() { return this.#phase }
  /** A bone goes to a place, or hangs on the one before it, and turns. All in the body, not in the world. */
  #set(n: string, r: Quaternion, p?: Vector3) {
    const i = this.#at.get(n); if (i === undefined) return
    const up = this.shape.bones[i]![1]; this.#r[i]!.copy(r)
    if (p) this.#p[i]!.copy(p); else if (up >= 0) this.#p[i]!.copy(this.#j[i]!).sub(this.#j[up]!).applyQuaternion(this.#r[up]!).add(this.#p[up]!)
  }
  /** Where a point of the body as it was made is now. */
  #now(n: string, v: Vector3) { const i = this.#at.get(n)!; return v.clone().sub(this.#j[i]!).applyQuaternion(this.#r[i]!).add(this.#p[i]!) }
  /** Two bones reach from where the leg begins to its wrist or its hock, and the knee goes to one side. low: how the part under it is turned, toe: the foot. */
  #reach(leg: string, to: Vector3, yaw: number, low: number, toe: number, knee: Vector3) {
    const s = leg.at(-1)!, k = leg[0]!, n = (i: number) => `${k}${i}${s}`, a = this.#rest(n(0)), b = this.#rest(n(1)), c = this.#rest(n(2)), up = this.shape.bones[this.#at.get(n(0))!]![1], from = this.#j[this.#at.get(n(0))!]!.clone().sub(this.#j[up]!).applyQuaternion(this.#r[up]!).add(this.#p[up]!)
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), u = to.clone().sub(from), d = clamp(u.length(), Math.abs(l1 - l2) * 1.02 + 1e-4, (l1 + l2) * 0.997); u.normalize()
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), side = knee.clone().addScaledVector(u, -knee.dot(u)).normalize(), at = from.clone().addScaledVector(u, x).addScaledVector(side, h), end = from.clone().addScaledVector(u, d)
    this.#set(n(0), new Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), at.clone().sub(from).normalize()), from)
    this.#set(n(1), new Quaternion().setFromUnitVectors(c.clone().sub(b).normalize(), end.clone().sub(at).normalize()), at)
    this.#set(n(2), about(yaw, low), end); this.#set(n(3), about(yaw, toe))
  }

  /** Its next moment. dt: seconds since the last one; 0 means that it is simply there, without a way from the pose before. Each bone gets 12 numbers in "to": the upper three rows of its matrix in the world. */
  update(m: Moment, dt: number, t: number, to: Float32Array, at = 0) {
    const k = this.#k, w = this.#way, fresh = dt <= 0 || !this.#last || Math.hypot(m.x - this.#last[0], m.z - this.#last[2]) > 3 * m.size + 6 * dt, ease = (fast: number) => (fresh ? 1 : 1 - Math.exp(-dt * fast)), go = (n: keyof Knobs, v: number, fast = 5) => { k[n] += (v - k[n]) * ease(fast) }, L = this.#leg, tt = t + this.seed * 13.7
    this.#t = tt; this.#big = 1 + (this.shape.kind === 'horse' || this.shape.kind === 'cow' ? 0.3 : 0.6) * clamp(1 - (m.grown ?? 1), 0, 0.6)
    const goes = m.does === 'walk' || m.does === 'run' || m.does === 'climb' || m.does === 'fly', gone = fresh ? 0 : m.walked >= this.#walked && m.walked - this.#walked < 2 ? m.walked - this.#walked : Math.hypot(m.x - this.#last![0], m.z - this.#last![2])
    // How fast, seen from an animal of its own size.
    const speed = fresh || dt <= 0 ? (goes ? (m.pace ?? 0.9) : 0) : goes ? (m.pace ?? gone / dt) : 0; go('speed', speed / m.size, 9)
    const fr = Math.sqrt((k.speed * k.speed) / (9.8 * L)), fast = Math.max(m.does === 'run' ? smooth(0.5, 1.1, fr + 0.25) : 0, w.hop ?? 0, smooth(1.1, 1.6, fr)) * (this.#four ? 1 : 0)
    go('run', fast, k.moves < 0.1 ? 60 : goes ? 7 : 2.5); go('trot', this.#four ? smooth(0.48, 0.72, fr) * (1 - fast) : 0, k.moves < 0.1 ? 60 : goes ? 7 : 2.5) // each leg has its own moment in a run: from one way of going to the other they need some steps
    const { run, trot } = k
    const stride = L * (w.stride ?? 1) * (1.15 + 1.45 * Math.min(fr, 1.9)), on = clamp(mix(0.68 - 0.22 * fr, 0.34, run), 0.3, 0.68), travel = Math.min(stride * on, L * 1.25)
    this.#phase = fresh ? part(m.walked / m.size / stride + this.seed * 0.618) : part(this.#phase + gone / m.size / stride)
    this.#wag = fresh ? tt * w.tail[2] : this.#wag + dt * w.tail[2] * (1 - k.moves) * (1 + (this.shape.kind === 'dog' ? 1.6 * k.stroke : 0)) + (gone / m.size / stride) * TAU * 2 * k.moves
    this.#walked = m.walked; this.#last = [m.x, m.y, m.z]
    const turns = fresh ? 0 : round(m.heading - this.#heading); if (fresh) this.#heading = m.heading; else this.#heading += turns * ease(run > 0.5 ? 9 : 6); go('turn', goes ? clamp(turns, -0.7, 0.7) : 0, 5)

    const down = m.does === 'sleep' || m.does === 'lie', small = w.upright !== undefined, sits = m.does === 'sit' || (small && (m.does === 'eat' || m.does === 'look'))
    go('moves', goes ? 1 : 0, goes ? 10 : 6); go('sit', sits && this.#four && (small || w.lies === 'paws') ? 1 : 0, 3.2); go('lie', down || m.does === 'carried' || (m.does === 'sit' && (!this.#four || w.lies === 'under')) ? 1 : 0, 2.4)
    const deep = m.does === 'sleep'; go('curl', (deep && w.sleeps === 'curl') || m.does === 'ball' ? 1 : 0, 1.8); go('flat', deep && w.sleeps === 'flat' ? 1 : 0, 1.8); go('aside', deep && w.sleeps === 'aside' ? 1 : 0, 1.6); go('rest', deep && w.sleeps === 'paws' ? 1 : 0, 1.8)
    go('eat', (m.does === 'eat' && !small) || m.does === 'drink' || m.does === 'sniff' || m.does === 'dig' ? (m.does === 'sniff' ? 0.75 : 1) : 0, 3.2); go('stroke', m.does === 'stroked' ? 1 : 0, 3); go('held', m.does === 'carried' ? 1 : 0, 4); go('dig', m.does === 'dig' ? 1 : 0, 6); go('climb', m.does === 'climb' ? 1 : 0, 6); go('paws', small && m.does === 'eat' ? 1 : 0, 6); go('ball', m.does === 'ball' ? 1 : 0, 5)
    // It looks at him, or round it.
    const roam = 0.5 * Math.sin(tt * 0.31) + 0.35 * Math.sin(tt * 0.83 + 1), held = Math.round(roam * 2.4) / 2.4; let yaw = goes ? 0 : held * 0.75, high = 0
    if (m.him && (m.does === 'look' || m.does === 'stroked' || m.does === 'sit' || m.does === 'carried')) { const dx = m.him[0] - m.x, dz = m.him[2] - m.z, d = Math.hypot(dx, dz); yaw = clamp(round(Math.atan2(dx, dz) - this.#heading), -1.25, 1.25); high = clamp(Math.atan2(m.him[1] - m.y - this.#rest('head').y * m.size, Math.max(0.3, d)), -0.6, 0.7) }
    if (down || k.eat > 0.5) yaw *= m.does === 'lie' ? 0.8 : 0.12
    go('yaw', yaw, 3.2); go('look', high, 3)
    const blink = part(tt * 0.23 + 0.13 * Math.sin(tt * 0.11)) < 0.035 ? 0.05 : 1; go('eye', deep || m.does === 'ball' ? 0 : m.does === 'stroked' ? 0.38 : m.does === 'lie' ? 0.8 * blink : blink, blink < 1 ? 40 : 12); go('ear', Math.max(0, Math.sin(tt * 0.9 + 2)) ** 24 * Math.sin(tt * 26), 30); go('lean', m.does === 'stroked' ? Math.sign(k.yaw || 1) * 0.07 : 0, 3)

    if (this.#four) this.#quad(m, run, trot, stride, on, travel); else this.#bird(m, stride, on, travel)
    // From the body to the world.
    const breath = m.still ? 1 : 1 + (0.006 + 0.008 * k.lie) * Math.sin(tt * (deep ? 1.4 : run > 0.5 ? 9 : 2.3)), shake = m.cold && !m.still ? 0.006 * L * Math.sin(t * 71) : 0, flat = k.flat * 1.42, slope = m.slope ?? [0, 0], keep = 1 - Math.max(k.climb, k.held)
    const turn = about(this.#heading, -slope[0] * keep - (m.pitch ?? 0), 0).multiply(new Quaternion().setFromAxisAngle(Z, slope[1] * keep + flat)), lift = new Vector3(shake, flat ? (Math.sin(flat) * this.shape.wide * 0.47 - this.#rest('pelvis').y * (1 - Math.cos(flat)) * 0 ) : 0, 0)
    this.#root.compose(new Vector3(m.x, m.y, m.z).addScaledVector(lift, m.size), turn, new Vector3(m.size * breath, m.size * breath, m.size))
    const M = new Matrix4(), one = new Vector3(1, 1, 1), e = M.elements, b = this.#big, large = new Vector3(b, b, b), neck = this.#p[this.#at.get('head')!]!
    this.#p.forEach((p, i) => {
      const q = this.#r[i]!, up = b !== 1 && this.#skull[i]; M.compose((up ? p.clone().sub(neck).multiplyScalar(b).add(neck) : p.clone()).sub(this.#j[i]!.clone().multiplyScalar(up ? b : 1).applyQuaternion(q)), q, up ? large : one).premultiply(this.#root)
      const o = at + i * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) to[o + r * 4 + c] = e[c * 4 + r]!
    })
    ;(this.#four ? ['f3l', 'f3r', 'h3l', 'h3r'] : ['h3l', 'h3r']).forEach((n, i) => this.feet[i]!.copy(this.#p[this.#at.get(n)!]!).applyMatrix4(this.#root))
  }
  /** Where a point of the head is in the world, for what it carries: from the end of its nose, in the axes of the head. */
  mouth(out: Vector3, down = 0) { const i = this.#at.get('head')!; return out.copy(this.#end[i]!).add(V.set(0, -down, 0)).sub(this.#j[i]!).multiplyScalar(this.#big).applyQuaternion(this.#r[i]!).add(this.#p[i]!).applyMatrix4(this.#root) }

  /** For who sits on it. A point of the body as it was made, where it is in the world now, and how that bone is turned there. */
  on(bone: string, v: Vector3, out: Vector3) { return out.copy(this.#now(bone, v)).applyMatrix4(this.#root) }
  turned(bone: string, out: Quaternion) { return out.setFromRotationMatrix(new Matrix4().extractRotation(this.#root)).multiply(this.#r[this.#at.get(bone)!]!) }
  matrix(bone: string, out: Matrix4) { const i = this.#at.get(bone)!; return out.compose(this.#p[i]!.clone().sub(this.#j[i]!.clone().applyQuaternion(this.#r[i]!)), this.#r[i]!, new Vector3(1, 1, 1)).premultiply(this.#root) }
  get size() { return new Vector3().setFromMatrixScale(this.#root).z }
  get trot() { return this.#k.trot * this.#k.moves }

  /** Where the thing is that it holds between its front paws. */
  held(out: Vector3) { const a = this.#at.get('f3l')!, b = this.#at.get('f3r')!; return out.copy(this.#p[a]!).add(this.#p[b]!).multiplyScalar(0.5).add(V.set(0, 0.07 * this.#leg, 0.1 * this.#leg)).applyMatrix4(this.#root) }

  /** The neck and the head: how far they go down (added to how the model holds them), and to the side. chest: how the chest is turned. */
  #neck(chest: number, yaw0: number, down: number, nose: number, yaw: number, roll = 0) {
    this.#set('neck', about(yaw0 + yaw * 0.28, chest * 0.62 + down * 0.8)); this.#set('neck2', about(yaw0 + yaw * 0.62, chest * 0.28 + down, roll * 0.5)); this.#set('head', about(yaw0 + yaw, chest * 0.06 + down * 0.94 + nose, roll))
    for (const [s, q] of [['l', 1], ['r', -1]] as const) if (this.#at.has(`ear${s}`)) this.#set(`ear${s}`, this.#r[this.#at.get('head')!]!.clone().multiply(about(q * (0.22 * this.#k.ear + 0.3 * this.#k.stroke), -0.45 * this.#k.stroke, -q * 0.12 * this.#k.ear)))
  }
  /** How far the neck goes down, and how far the front of the body, until the nose is at a height: the ground, or for one that lies, the ground under it. Worked out one time for each. */
  #down(lies = 0): readonly [number, number] {
    const key = lies + 100 * Math.round(this.#big * 20), had = this.#bow.get(key); if (had) return had
    const ground = lies + 0.012 * this.#leg + 0.004, nose = () => this.#now('head', this.#end[this.#at.get('head')!]!.clone().sub(this.#rest('head')).multiplyScalar(this.#big).add(this.#rest('head'))).y; let got: readonly [number, number] = [1.5, lies ? 0 : 0.5]
    out: for (let bow = 0; bow <= (lies ? 0 : 0.5); bow += 0.04) {
      const c = this.#trunk(new Vector3(), bow, bow, 0, 0, 0)
      for (let a = 0; a < 2.3; a += 0.03) { this.#neck(c, 0, a, -0.465 * Math.min(1, a), 0); if (nose() < ground) { got = [a, bow]; break out } }
    }
    this.#bow.set(key, got); return got
  }
  /** Pelvis, back and chest. pitch: the hind part, front: the chest. */
  #trunk(move: Vector3, pitch: number, front: number, yaw: number, bend: number, roll: number) {
    const p = this.#rest('pelvis').clone().add(move)
    this.#set('pelvis', about(yaw - bend, pitch, roll), p); this.#set('spine', about(yaw, (pitch + front) / 2, roll)); this.#set('chest', about(yaw + bend, front, roll)); return front
  }
  #tail(pitch: number, up: number, yaw: number, wag: number, curl: number, base: number, floor?: number) { // floor: it lies on the ground and not in it
    let r = about(base, pitch).multiply(about(yaw, 0))
    for (let i = 0; i < 4; i++) { r = r.clone().multiply(about(wag * Math.sin(this.#wag - i * 0.75) * (0.6 + 0.4 * i) - curl * (i ? 0.62 : 0.25), i ? up * 0.14 : up)); this.#set(`t${i}`, r)
      const at = this.#at.get(`t${i}`)!, from = this.#p[at]!, way = this.#now(`t${i}`, this.#end[at]!).sub(from), y = floor === undefined ? 0 : floor - from.y
      if (floor !== undefined && way.y < y) { const long = way.length(), wide = Math.hypot(way.x, way.z), high = Math.min(long, Math.max(-long, y)), k = Math.sqrt(long * long - high * high) / Math.max(1e-6, wide); r = new Quaternion().setFromUnitVectors(way.clone().normalize(), V.set(way.x * k, high, way.z * k).normalize()).multiply(r); this.#set(`t${i}`, r) }
    }
  }

  #quad(m: Moment, run: number, trot: number, stride: number, on: number, travel: number) {
    const k = this.#k, w = this.#way, L = this.#leg, t = this.#t, ph = this.#phase, S = this.#rest('f0l'), H = this.#rest('h0l'), P = this.#rest('pelvis'), hop = w.hop ?? 0, bound = Math.max(run, 0), M = k.moves, bends = w.bend ?? 0.5, alive = m.still ? 0 : 1, stands = (1 - M) * (1 - k.lie) * (1 - k.sit) * alive
    // The two bends of the body: the back in a run, and a curve to the side in a turn.
    const flex = 0.24 * bends * bound * M * Math.sin(TAU * (ph + 0.06)), rock = (0.05 + 0.05 * bends) * bound * M * Math.sin(TAU * (ph - 0.12)), jump = bound * M * L * (hop ? 0.34 : 0.1) * Math.max(-0.4, Math.sin(TAU * (ph + 0.55))), bob = M * (1 - bound) * L * (-0.028 + 0.014 * Math.cos(TAU * 2 * (ph + 0.12))) + trot * M * L * 0.02 * Math.cos(TAU * 2 * ph)
    const side = M * (1 - bound) * Math.sin(TAU * (ph + 0.1)), sway = stands * Math.sin(t * 0.37) * 0.022 * L + side * 0.018 * L, [neckDown, bow] = this.#down(), deep = Math.max(k.curl, k.aside, k.rest) * k.lie
    // How high the body is, and how it leans: standing, sitting, lying.
    const S0 = Math.atan2(S.y - P.y, S.z - P.z), T = Math.hypot(S.y - P.y, S.z - P.z), sitY = (w.upright ? 0.46 : 0.42) * P.y, rise = w.upright ?? Math.asin(clamp((S.y * 1.03 - sitY) / T, -0.9, 0.95)) - S0, sitZ = S.z - T * Math.cos(rise + S0) - (w.upright ? 0.1 * L : 0), drop = this.shape.belly * (k.held ? 0.98 : 0.94 + 0.12 * k.curl + 0.2 * (w.tucks ?? 0) * k.rest), low = w.upright || k.held > 0.01 ? 0 : (w.lies === 'paws' ? 0.17 * (1 - (w.tucks ?? 0) * k.rest) : 0.08) * k.lie * (1 - k.flat), sinks = -low * L, tips = low * (1 - 0.85 * k.curl)
    const y = mix(mix(bob + jump, sitY - P.y, k.sit), -drop + sinks, k.lie), z = k.sit * (sitZ - P.z) * (w.upright ? 0.35 : 1), dig = k.dig * Math.sin(t * 17), bowing = bow * k.eat * (1 - k.lie), pitch = -rise * k.sit - tips + flex + rock + bowing, front = -rise * k.sit * (w.upright ? 0.92 : 1) - tips - flex + rock + bowing - (w.upright ? 0 : 0.05 * k.sit), curl = k.curl * 0.82 + k.held * 0.12, turn = k.turn * 0.5
    const arch = k.stroke * (this.shape.kind === 'cat' ? 0.12 : 0) // a cat puts up its back under his paw
    const rest = deep > 0.01 ? this.#down(this.shape.belly * (w.sleeps === 'curl' ? 1 : 0.9) + (w.upright ? 0 : w.sleeps === 'curl' ? 0.15 * L : w.sleeps === 'paws' ? 0.1 * L * (1 - (w.tucks ?? 0)) : 0))[0] : 0 // before the body is put: it tries out poses
    this.#trunk(new Vector3(sway - k.lean * L * 0.4, y, z), pitch + arch, front - arch, 0, curl + turn * 0.35, 0.02 * side * (1 - bound) + k.lean + stands * 0.012 * Math.sin(t * 0.37))
    if (k.curl > 0.01) { const i = this.#at.get('spine')!, dx = (this.#rest('spine').x - this.#p[i]!.x) * k.curl, dz = (this.#rest('spine').z - this.#p[i]!.z) * k.curl; for (const n of ['pelvis', 'spine', 'chest']) this.#p[this.#at.get(n)!]!.add(V.set(dx, 0, dz)) } // it rolls up round its middle
    const cy = curl + turn * 0.35, py = -cy
    // The head.
    const nod = (w.nod ?? 0.25) * M * (1 - bound) * 0.055 * Math.sin(TAU * 2 * (ph + 0.18)), chew = k.eat * (1 - k.dig) * alive * (0.035 * Math.sin(t * 5.2) + 0.03 * Math.sin(t * 1.1)), nibble = k.paws * 0.05 * Math.sin(t * 21) * alive
    this.#neck(front - arch, cy, neckDown * k.eat * (1 - 0.3 * k.dig) + chew + nod + (w.neck ?? 0) + bound * M * 0.12 * (1 - hop) + rest * deep + k.lie * (1 - deep) * (w.lies === 'under' ? 0.18 : 0.02) + k.flat * 0.1 + k.sit * (w.upright ? 0.1 : -0.02) - k.look * 0.45 * (1 - k.eat),
      -0.465 * Math.min(1, neckDown) * k.eat * 0.65 - 0.465 * Math.min(1, rest) * deep - k.look * 0.5 - rock * 0.5 + nibble + k.sit * (w.upright ? 0.12 : 0) + (k.eat ? 0.1 * dig : 0) + k.stroke * -0.12, k.yaw + turn * 0.6 + k.curl * 0.95 + k.aside * 1.1 + k.rest * 0.16 + chew * 0.8, k.curl * 0.25 + k.stroke * 0.12 * Math.sign(k.yaw || 1))
    // The tail.
    const happy = k.stroke * (this.shape.kind === 'dog' ? 1 : 0), up = mix(mix(mix(w.tail[0], w.tailRuns ?? w.tail[0], M * bound), w.tailSits ?? w.tail[0], k.sit), mix(0.12, w.tailSleeps ?? 0.12, Math.max(k.curl, k.rest)), k.lie) - arch * -4, wag = (w.tail[1] * (0.6 + 0.4 * M) + 0.42 * happy) * alive * (1 - 0.8 * k.lie)
    this.#tail(pitch * (1 - 0.8 * k.sit) * (1 - 0.7 * bound * M), up, k.sit * (w.upright ? 0 : -0.35) * (1 - happy), wag, k.curl * 1.5 + (k.sit * (w.upright ? 0 : 0.8) + k.lie * (1 - k.curl) * (0.35 + 1.1 * (w.tucks ?? 0) * k.rest)) * (1 - happy), py, k.lie + k.sit > 0.01 && !w.upright ? 0.07 * L : undefined)
    // The legs.
    const offs = { hl: 0, hr: mix(mix(0.5, 0.5, trot), hop ? 0.03 : 0.1, bound), fl: mix(mix(0.25, 0.5, trot), hop ? 0.42 : 0.52, bound), fr: mix(mix(0.75, 1, trot), hop ? 0.46 : 0.64, bound) }
    for (const s of ['l', 'r'] as const) for (const g of ['h', 'f'] as const) {
      const fore = g === 'f', c = this.#rest(`${g}2${s}`), f = this.#rest(`${g}3${s}`), q = s === 'l' ? 1 : -1, p = part(ph + offs[`${g}${s}`]), stance = p < on, u = stance ? p / on : (p - on) / (1 - on), e = u * u * (3 - 2 * u), long = travel * M, air = stance ? 0 : Math.sin(Math.PI * Math.min(1, u * 1.05))
      const gd = fore ? 'chest' : 'pelvis'
      // walking or standing: the ball of the foot has its place on the ground
      const foot = new Vector3(f.x, f.y + air * M * L * (fore ? 0.13 : 0.12) * (1 + 0.5 * bound), f.z + long * (stance ? 0.5 - u : e - 0.5))
      let low = -((foot.z - f.z) / L) * (fore ? 0.55 : 0.75) + (stance ? 0.35 * M * Math.max(0, u - 0.72) * 3 : (fore ? 1.15 : 0.85) * M * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (u < 0.8 ? 1 : 0)), toe = stance ? 0 : 0.7 * M * Math.sin(Math.PI * Math.min(1, u * 1.2)) * (u < 0.84 ? 1 : 0)
      if (fore && k.dig > 0.01) { const a = Math.sin(t * 17 + (s === 'l' ? 0 : Math.PI)); foot.z += k.dig * L * 0.22 * a; foot.y += k.dig * L * 0.16 * Math.max(0, Math.cos(t * 17 + (s === 'l' ? 0 : Math.PI))); low += 0.5 * k.dig * a }
      const to = foot.clone().sub(new Vector3(f.x - c.x, f.y - c.y, f.z - c.z).applyQuaternion(about(0, low)))
      const flat = angleTo(f.y - c.y, f.z - c.z, -0.06, 1), under = angleTo(f.y - c.y, f.z - c.z, -0.1, -1), len = Math.hypot(f.y - c.y, f.z - c.z), pad = Math.min(f.y, 0.22 * len) + 0.05 * len
      const hip = this.#now(gd, this.#rest(`${g}0${s}`)), yg = fore ? cy : py, at = (dx: number, hy: number, dz: number) => { const v = new Vector3(q * dx, 0, dz).applyAxisAngle(Y, yg); return new Vector3(hip.x + v.x, hy, hip.z + v.z) }
      const put = (weight: number, where: Vector3, a: number, b: number) => { if (weight < 0.001) return; to.lerp(where, weight); low = mix(low, a, weight); toe = mix(toe, b, weight) }
      if (!fore) put(k.sit * (1 - k.lie), new Vector3(c.x * 1.25, pad, mix(hip.z, S.z, w.upright ? 0.05 : 0.34) - len * (w.upright ? 0.55 : 0.3)), flat, 0)
      else if (w.upright && k.sit > 0) { const nose = this.#now('head', this.#end[this.#at.get('head')!]!), chest = this.#now('chest', S); put(k.sit * (1 - k.lie), new Vector3(q * Math.abs(c.x) * mix(0.75, 0.42, k.paws), mix(chest.y - 0.1 * L, nose.y - 0.46 * L, k.paws), mix(chest.z + 0.42 * L, nose.z - 0.16 * L, k.paws)), mix(-0.2, -0.45, k.paws), mix(0.9, 0.35, k.paws)) }
      const tuck = Math.max(k.curl, k.held, (w.tucks ?? 0) * k.rest)
      if (w.lies === 'paws') put(k.lie, fore ? at(0, pad, mix(0.66, -0.2 + 0.35 * (w.tucks ?? 0) * k.rest, tuck) * (S.y - c.y)) : at(Math.abs(c.x) * 0.35, pad, -0.12 * L - len * 0.3 + 0.1 * L * tuck), flat, 0)
      else put(k.lie * (1 - k.flat), fore ? at(0.02 * L, pad * 0.9, 0.24 * L) : at(0.1 * L, pad, -0.02 * L), fore ? under : flat, fore ? under * 0.9 : 0)
      if (k.flat > 0.001) put(k.flat, new Vector3(c.x + (s === 'l' ? -0.05 : 0) * L, c.y - drop * 0.86, c.z + (fore ? 0.12 : 0.05) * L), fore ? 0.25 : -0.1, 0.2)
      this.#reach(`${g}${s}`, to, yg * Math.max(k.curl, k.held), low, toe, fore ? KNEE_BACK : KNEE_FRONT)
    }
  }

  #bird(m: Moment, stride: number, on: number, travel: number) {
    const k = this.#k, L = this.#leg, t = this.#t, ph = this.#phase, M = k.moves, alive = m.still ? 0 : 1, two = part(ph * 2)
    // A hen pecks: down, two or three knocks, and up again to look.
    const c = part(t * 0.42), peck = k.eat * (alive ? smooth(0, 0.1, c) * (1 - smooth(0.62, 0.74, c)) * (0.86 + 0.14 * Math.sin(c * 95)) : 1), drop = this.#rest('h0l').y * 0.42 * k.lie, tip = 0.85 * peck - 0.06 * k.lie + 0.05 * M * Math.sin(TAU * ph * 2), pelvis = this.#rest('pelvis')
    this.#set('pelvis', about(-0.04 * M * Math.sin(TAU * ph), tip, 0.05 * M * Math.sin(TAU * ph)), pelvis.clone().add(new Vector3(0.05 * L * M * Math.sin(TAU * ph), -drop - 0.03 * L * M * Math.cos(TAU * ph * 2) - 0.1 * L * peck, -0.05 * L * peck)))
    this.#set('spine', this.#r[this.#at.get('pelvis')!]!); this.#set('chest', this.#r[this.#at.get('pelvis')!]!)
    // The head stays where it is while the body goes on, and then it is quickly there again.
    const hold = M * 0.32 * (two < 0.62 ? 0.5 - two / 0.62 : smooth(0.62, 1, two) - 0.5), yaw = k.yaw * (1 - peck), sleep = k.aside
    this.#set('neck', about(yaw * 0.3, tip * 0.9 + hold + 0.75 * peck + 0.25 * k.lie + 0.5 * sleep)); this.#set('neck2', about(yaw * 0.6 + 1.2 * sleep, tip * 0.6 + hold * 0.6 + 0.95 * peck - 0.2 * k.lie + 0.7 * sleep)); this.#set('head', about(yaw + 2.4 * sleep, tip * 0.25 - hold * 0.5 + 0.95 * peck + 0.4 * sleep - k.look * 0.6))
    const r = this.#r[this.#at.get('pelvis')!]!, flap = k.speed > 1.2 ? 0.25 * Math.max(0, Math.sin(t * 22)) * M : 0; this.#set('t0', r.clone().multiply(about(0.1 * M * Math.sin(TAU * ph), -0.15 * k.lie)))
    for (const [s, q] of [['l', 1], ['r', -1]] as const) {
      this.#set(`w0${s}`, r.clone().multiply(about(0, 0, q * (flap + 0.02 * k.lie)))); this.#set(`w1${s}`, this.#r[this.#at.get(`w0${s}`)!]!); this.#set(`w2${s}`, this.#r[this.#at.get(`w0${s}`)!]!)
      const a = this.#rest(`h2${s}`), f = this.#rest(`h3${s}`), p = part(ph + (q > 0 ? 0 : 0.5)), stance = p < on, u = stance ? p / on : (p - on) / (1 - on), e = u * u * (3 - 2 * u), air = stance ? 0 : Math.sin(Math.PI * u), foot = new Vector3(f.x * 0.9, f.y + air * M * L * 0.22, f.z + travel * M * (stance ? 0.5 - u : e - 0.5))
      let low = -((foot.z - f.z) / L) * 0.7 + air * M * 0.55, toe = stance ? 0 : 1.0 * M * air; const to = foot.clone().sub(f.clone().sub(a).applyQuaternion(about(0, low))), flat = angleTo(f.y - a.y, f.z - a.z, -0.02, 1)
      if (k.lie > 0.001) { to.lerp(new Vector3(a.x, 0.014, a.z - 0.015), k.lie); low = mix(low, flat, k.lie); toe = mix(toe, 0, k.lie) }
      this.#reach(`h${s}`, to, 0, low, toe, KNEE_FRONT)
    }
  }
}
const KNEE_BACK = new Vector3(0, -0.55, -1).normalize(), KNEE_FRONT = new Vector3(0, 0.6, 1).normalize(), V = new Vector3()
