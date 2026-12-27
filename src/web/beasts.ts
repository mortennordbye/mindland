/** The look of the animals in src/shared/beasts.ts. Where they are comes from there. Here are their shapes, how they move, and what belongs to them: the nest, the den, the holes for nuts. */
import * as THREE from 'three'
import { beastAt, birdHouse, batAt, ducksAt, DUCKLINGS, frogAt, greyOf, hatched, hogletsAt, lived, mudNest, swallowAt, titsAt, WALKERS, type Bird, type Pose, type Walker } from '../shared/beasts.ts'
import { ground, height, water, WATER } from '../shared/land.ts'
import { outOf } from '../shared/made.ts'
import type { State } from '../shared/state.ts'
import { material, NO_MIRROR } from './air.ts'
import type { Animal, Animals } from './animals.ts'
import { bit, joined, thing, type V3 } from './things.ts'
import { calm } from './aloft.ts'

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3()
let seed = 991 // fixed random numbers, so that each window shows the same animals
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a: number, b: number) => a + (b - a) * rnd()
const rgb = (c: number) => new THREE.Color(c), smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
const mixed = (a: number, b: number, k: number) => rgb(a).lerp(rgb(b), Math.min(1, Math.max(0, k)))
const ball = (x: number, y = x, z = x, w = 14, h = 10) => new THREE.SphereGeometry(1, w, h).scale(x, y, z)
const every = (g: THREE.BufferGeometry, name: string, size: number, at: (i: number) => ArrayLike<number>) => { const n = g.attributes.position!.count, a = new Float32Array(n * size); for (let i = 0; i < n; i++) a.set(at(i), i * size); g.setAttribute(name, new THREE.BufferAttribute(a, size)); return g }

type Ring = [z: number, y: number, wide: number, high: number]
type Paint = (x: number, y: number, z: number) => THREE.Color
/** A smooth round body along a line from the back to the front. */
function loft(rings: Ring[], paint: Paint, x0 = 0, around = 18, fine = 5): THREE.BufferGeometry {
  const at = (t: number): Ring => { const i = Math.min(rings.length - 2, Math.floor(t)), k = t - i, p = (j: number) => rings[Math.min(rings.length - 1, Math.max(0, j))]!; return [0, 1, 2, 3].map(c => { const [a, b, d, e] = [p(i - 1)[c]!, p(i)[c]!, p(i + 1)[c]!, p(i + 2)[c]!]; const v = b + 0.5 * k * (d - a + k * (2 * a - 5 * b + 4 * d - e + k * (3 * (b - d) + e - a))); return c > 1 ? Math.max(0.0008, v) : v }) as Ring }
  const n = (rings.length - 1) * fine, pos: number[] = [], col: number[] = [], idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const [z, y, w, h] = at(i / fine), [za, ya] = at(Math.max(0, i / fine - 0.1)), [zb, yb] = at(Math.min(rings.length - 1, i / fine + 0.1)), l = Math.hypot(zb - za, yb - ya) || 1, tz = (zb - za) / l, ty = (yb - ya) / l
    for (let j = 0; j < around; j++) { const a = (j / around) * 6.28319, u = Math.sin(a) * h, p = [x0 + Math.cos(a) * w, y + tz * u, z - ty * u] as const; pos.push(...p); col.push(...paint(...p).toArray()) }
    if (i) for (let j = 0; j < around; j++) { const a = (i - 1) * around + j, b = (i - 1) * around + ((j + 1) % around), c = a + around, d = b + around; idx.push(a, b, c, b, d, c) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g.toNonIndexed()
}
/** Short fur on a body, laid back, so that it does not look like plastic. */
function fur(g: THREE.BufferGeometry, many: number, long: number, wide: number, lay: V3, stand = 0.35): THREE.BufferGeometry {
  const p = g.attributes.position!, n = g.attributes.normal!, c = g.attributes.color!, tri = p.count / 3, pos: number[] = [], nor: number[] = [], col: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), N = new THREE.Vector3(), L = new THREE.Vector3(...lay), size: number[] = []
  let sum = 0
  for (let i = 0; i < tri; i++) { a.fromBufferAttribute(p, i * 3); b.fromBufferAttribute(p, i * 3 + 1).sub(a); d.fromBufferAttribute(p, i * 3 + 2).sub(a); sum += b.cross(d).length(); size.push(sum) }
  for (let i = 0; i < many; i++) {
    const want = ((i + rnd()) / many) * sum; let lo = 0, hi = tri - 1
    while (lo < hi) { const m = (lo + hi) >> 1; if (size[m]! < want) lo = m + 1; else hi = m }
    const u = rnd(), v = rnd() * (1 - u), o = lo * 3, at = new THREE.Vector3().fromBufferAttribute(p, o).multiplyScalar(1 - u - v).addScaledVector(a.fromBufferAttribute(p, o + 1), u).addScaledVector(b.fromBufferAttribute(p, o + 2), v)
    N.fromBufferAttribute(n, o).normalize()
    const out = L.clone().addScaledVector(N, -L.dot(N)).normalize().addScaledVector(N, stand).add(d.set(rr(-0.2, 0.2), rr(-0.2, 0.2), rr(-0.2, 0.2))).normalize(), side = N.clone().cross(out).normalize().multiplyScalar(wide), tip = at.clone().addScaledVector(out, long * rr(0.7, 1.25)), k = rr(0.78, 1.05)
    at.addScaledVector(N, -0.002)
    for (const q of [at.clone().add(side), at.clone().sub(side), tip]) { const t = q === tip ? k * 1.22 : k; pos.push(q.x, q.y, q.z); nor.push(N.x, N.y, N.z); col.push(c.getX(o) * t, c.getY(o) * t, c.getZ(o) * t) }
  }
  const f = new THREE.BufferGeometry()
  f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  return f
}

// ---- those with four legs

type Four = {
  body: Ring[]; head: Ring[]; tail: Ring[]; front: Ring[]; back: Ring[] // the legs go from above to the ground: their z is a small step to the front
  hip: [y: number, z: number]; shoulder: [y: number, z: number]; neck: [y: number, z: number]; knee: number; wide: number // wide: from the middle to a leg
  coat: Paint; faces: Paint; legs: Paint; brush: Paint // the colours of the body, the head, the legs and the tail
  ear: { at: V3; size: V3; turn: V3; color: number; inner: number; tip?: number }; eye: { at: V3; r: number }; nose: { at: V3; r: number }
  hair: [many: number, long: number, wide: number]; brushy: [many: number, long: number]
  low: number // so high is its middle when it lies
  swing: number // the reach of a leg in a walk
}
/** A thin line of light on the edge of an animal, most when it stands before the sun. */
export const RIM = 'totalEmissiveRadiance+=uGlow*(diffuseColor.rgb*.9+.05)*pow(1.-min(1.,abs(dot(normal,normalize(vViewPosition)))),2.5)*(.2+.8*pow(max(dot(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),uTo),0.),2.));'
/** One mesh for the whole animal. The shader moves the legs, the head and the tail, and lets it sit and lie down. */
function four(o: Four) {
  const list: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, kind: number, pivot: [number, number], phase = 0) => list.push(every(g, 'aPart', 4, () => [kind, ...pivot, phase]))
  const [many, long, wide] = o.hair, body = loft(o.body, o.coat, 0, 22), head = loft(o.head, o.faces, 0, 20), tail = loft(o.tail, o.brush, 0, 14)
  put(body, 0, [0, 0]); put(fur(body, many, long, wide, [0, -0.25, -1]), 0, [0, 0])
  put(head, 2, o.neck); put(fur(head, many * 0.45, long * 0.6, wide * 0.8, [0, -0.2, -1], 0.25), 2, o.neck)
  put(tail, 3, [o.tail[0]![1], o.tail[0]![0]]); if (o.brushy[0]) put(fur(tail, o.brushy[0], o.brushy[1], wide, [0, o.tail.at(-1)![1] - o.tail[0]![1], o.tail.at(-1)![0] - o.tail[0]![0]], 0.55), 3, [o.tail[0]![1], o.tail[0]![0]])
  for (const k of [-1, 1]) {
    for (const [rings, [y, z], phase] of [[o.front, o.shoulder, k > 0 ? 0 : Math.PI], [o.back, o.hip, k > 0 ? Math.PI : 0]] as const) {
      const [za, ya] = rings.at(-1)!, leg = loft([...rings, [za, ya - 0.0004, 0.0008, 0.0008] as Ring].map(([a, b, c, d]) => [z + a, b, c, d]), o.legs, k * o.wide, 10, 4)
      put(leg, 1, [y, z], phase); put(fur(leg, many * 0.08, long * 0.45, wide * 0.8, [0, -1, 0], 0.2), 1, [y, z], phase)
    }
    const { at, size, turn, color, inner, tip } = o.ear, ear = new THREE.SphereGeometry(1, 12, 8), p = ear.attributes.position!
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) p.setXYZ(i, p.getX(i) * (1 - y * 0.55), y * 1.25, p.getZ(i) * (1 - y * 0.6)) }
    const outer = bit(color, ear, [k * at[0], at[1], at[2]], [turn[0], k * turn[1], -k * turn[2]], size), c = outer.attributes.color!, q = outer.attributes.position!, dark = tip === undefined ? undefined : rgb(tip)
    if (dark) for (let i = 0; i < c.count; i++) if (q.getY(i) > at[1] + size[1] * 0.45) c.setXYZ(i, dark.r, dark.g, dark.b)
    put(outer, 2, o.neck); put(bit(inner, ear, [k * at[0], at[1] - size[1] * 0.08, at[2] + size[2] * 0.62], [turn[0], k * turn[1], -k * turn[2]], [size[0] * 0.68, size[1] * 0.78, size[2] * 0.6]), 2, o.neck)
    const e = o.eye; put(bit(0x0c0807, ball(e.r, e.r * 1.05, e.r), [k * e.at[0], e.at[1], e.at[2]]), 2, o.neck); put(bit(0xffffff, ball(e.r * 0.28, e.r * 0.28, e.r * 0.28, 6, 5), [k * (e.at[0] + e.r * 0.55), e.at[1] + e.r * 0.5, e.at[2] + e.r * 0.65]), 2, o.neck)
  }
  put(bit(0x120d0c, ball(o.nose.r, o.nose.r * 0.85, o.nose.r), o.nose.at), 2, o.neck)
  const far = Math.hypot(o.tail.at(-1)![0] - o.tail[0]![0], o.tail.at(-1)![1] - o.tail[0]![1])
  const u = { uGait: { value: new THREE.Vector4() }, uBody: { value: new THREE.Vector4() }, uMore: { value: new THREE.Vector4() }, uShape: { value: new THREE.Vector4(o.hip[0], o.hip[1], o.knee, far) } }
  // uGait: step, reach, head down, head aside. uBody: sits up, lies, tail up, tail aside. uMore: runs, paws to the mouth, the head sinks, how grey.
  const m = material({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }, {
    uniforms: u, vhead: 'attribute vec4 aPart;uniform vec4 uGait,uBody,uMore,uShape;mat2 turnBy(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}',
    vbody: `{float kd=aPart.x,al=0.;vec2 pv=aPart.yz,q=transformed.yz-pv;
      if(kd>.5&&kd<1.5){float fr=step(0.,pv.y),ph=uGait.x+mix(aPart.w,(fr>.5?.5:3.5)+aPart.w*.14,uMore.x),fold=fr>.5?uBody.y:max(uBody.y,min(1.,uBody.x*1.5)),be=max(0.,-cos(ph))*uGait.y*1.3+fold*(fr>.5?0.:2.35);
        vec2 kn=vec2(uShape.z-pv.x,0.);float lo=smoothstep(.02,-.02,(q.x-kn.x)/max(.05,pv.x)*1.);q=mix(q,turnBy(be)*(q-kn)+kn,lo);
        al=sin(ph)*uGait.y-fold*(fr>.5?1.45:1.5)+(fr>.5?uBody.x-uMore.y:0.);q=turnBy(al)*q;al+=be*lo;}
      else if(kd>1.5&&kd<2.5){al=uGait.z+uBody.x*.85;q=turnBy(al)*q;vec2 h=vec2(transformed.x,q.y);h=mat2(cos(uGait.w),-sin(uGait.w),sin(uGait.w),cos(uGait.w))*h;transformed.x=h.x;q.y=h.y;q.x-=uMore.z;
        vColor.rgb=mix(vColor.rgb,vec3(.62,.6,.57),uMore.w*.8*smoothstep(.25,.9,(position.z-pv.y)/max(.02,uShape.w*.45)));}
      else if(kd>2.5){float t=clamp(length(q)/uShape.w,0.,1.2);al=uBody.z*(.35+.65*t);q=turnBy(al)*q;float w=uBody.w*t*t;vec2 h=vec2(transformed.x,q.y);h=mat2(cos(w),sin(w),-sin(w),cos(w))*h;transformed.x=h.x;q.y=h.y;}
      transformed.yz=q+pv;
      if(!(kd>.5&&kd<1.5&&pv.y<0.)){transformed.yz=turnBy(-uBody.x)*(transformed.yz-uShape.xy)+uShape.xy;al-=uBody.x;}
      vNormal=normalize(normalMatrix*vec3(objectNormal.x,turnBy(al)*objectNormal.yz));}`, normal: RIM,
  })
  const mesh = new THREE.Mesh(joined(list), m), root = new THREE.Group()
  mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh)
  return { o, u, root, mouth: new THREE.Vector3(0, o.nose.at[1] - o.nose.r * 1.6, o.nose.at[2] - o.nose.r) }
}
const RED = 0xb9531c, CREAM = 0xefe3d0, SOOT = 0x241813
const FOX: Four = {
  body: [[-0.255, 0.305, 0.012, 0.012], [-0.235, 0.3, 0.055, 0.062], [-0.17, 0.292, 0.078, 0.092], [-0.05, 0.297, 0.07, 0.08], [0.07, 0.297, 0.076, 0.093], [0.15, 0.305, 0.074, 0.098], [0.205, 0.335, 0.056, 0.078], [0.25, 0.375, 0.045, 0.055], [0.275, 0.39, 0.02, 0.025]],
  head: [[0.215, 0.385, 0.02, 0.02], [0.235, 0.402, 0.055, 0.052], [0.275, 0.415, 0.07, 0.06], [0.315, 0.408, 0.056, 0.049], [0.345, 0.392, 0.032, 0.031], [0.39, 0.382, 0.02, 0.02], [0.425, 0.379, 0.013, 0.014], [0.434, 0.379, 0.003, 0.003]],
  tail: [[-0.245, 0.31, 0.018, 0.018], [-0.3, 0.3, 0.032, 0.032], [-0.39, 0.272, 0.058, 0.056], [-0.49, 0.236, 0.064, 0.062], [-0.585, 0.205, 0.045, 0.044], [-0.645, 0.19, 0.004, 0.004]],
  front: [[0.0, 0.33, 0.012, 0.02], [0.005, 0.27, 0.032, 0.045], [0.0, 0.19, 0.022, 0.026], [-0.004, 0.13, 0.017, 0.019], [0.0, 0.05, 0.0145, 0.0155], [0.012, 0.018, 0.019, 0.028], [0.012, 0.002, 0.015, 0.024]],
  back: [[0.0, 0.34, 0.012, 0.02], [0.005, 0.28, 0.038, 0.062], [0.012, 0.2, 0.03, 0.045], [-0.012, 0.135, 0.018, 0.022], [-0.02, 0.06, 0.0145, 0.016], [0.0, 0.018, 0.019, 0.03], [0.002, 0.002, 0.015, 0.026]],
  hip: [0.29, -0.175], shoulder: [0.29, 0.15], neck: [0.385, 0.24], knee: 0.15, wide: 0.05,
  coat: (x, y, z) => mixed(RED, CREAM, z > 0.1 ? smooth(0.29, 0.25, y - (z - 0.16) * 0.55) : smooth(0.252, 0.225, y)).lerp(rgb(0x8e3c14), 0.35 * smooth(0.36, 0.385, y)),
  faces: (x, y, z) => mixed(RED, CREAM, Math.max(smooth(0.396, 0.382, y + Math.abs(x) * -0.18), smooth(0.05, 0.066, Math.abs(x)) * smooth(0.42, 0.4, y))), legs: (x, y) => mixed(SOOT, RED, smooth(0.15, 0.24, y)), brush: (x, y, z) => mixed(RED, 0xf4ece0, smooth(-0.545, -0.575, z)).lerp(rgb(0x4a2412), 0.35 * smooth(-0.4, -0.52, z) * smooth(-0.56, -0.53, z)),
  ear: { at: [0.045, 0.478, 0.262], size: [0.027, 0.045, 0.012], turn: [-0.12, 0.35, 0.28], color: RED, inner: 0xe9d7c0, tip: SOOT }, eye: { at: [0.0465, 0.42, 0.322], r: 0.0098 }, nose: { at: [0, 0.385, 0.434], r: 0.0115 },
  hair: [5200, 0.024, 0.0028], brushy: [3400, 0.05], low: 0.085, swing: 0.42,
}
const RUST = 0x9a4a20
const SQUIRREL: Four = {
  body: [[-0.105, 0.088, 0.006, 0.006], [-0.095, 0.085, 0.032, 0.036], [-0.06, 0.082, 0.045, 0.05], [-0.01, 0.084, 0.039, 0.043], [0.035, 0.09, 0.033, 0.038], [0.065, 0.102, 0.024, 0.029], [0.085, 0.112, 0.01, 0.012]],
  head: [[0.06, 0.112, 0.01, 0.01], [0.072, 0.121, 0.028, 0.028], [0.096, 0.126, 0.0325, 0.031], [0.122, 0.12, 0.024, 0.023], [0.14, 0.112, 0.013, 0.013], [0.149, 0.109, 0.002, 0.002]],
  tail: [[-0.095, 0.092, 0.01, 0.01], [-0.125, 0.105, 0.022, 0.022], [-0.155, 0.145, 0.036, 0.032], [-0.158, 0.2, 0.041, 0.034], [-0.15, 0.25, 0.037, 0.03], [-0.172, 0.29, 0.025, 0.022], [-0.196, 0.298, 0.003, 0.003]],
  front: [[0, 0.1, 0.005, 0.008], [0, 0.078, 0.013, 0.017], [0, 0.05, 0.0085, 0.0095], [0, 0.02, 0.0065, 0.007], [0.007, 0.007, 0.008, 0.013], [0.007, 0.001, 0.006, 0.011]],
  back: [[0, 0.108, 0.008, 0.012], [0.006, 0.08, 0.02, 0.034], [0.008, 0.048, 0.0135, 0.02], [-0.01, 0.022, 0.0075, 0.0085], [0.008, 0.008, 0.009, 0.021], [0.01, 0.001, 0.007, 0.018]],
  hip: [0.082, -0.06], shoulder: [0.082, 0.042], neck: [0.112, 0.072], knee: 0.044, wide: 0.027,
  coat: (x, y, z) => mixed(RUST, 0xf3ead9, smooth(0.066, 0.056, y - Math.max(0, z) * 0.3)), faces: (x, y, z) => mixed(RUST, 0xf3ead9, Math.max(smooth(0.114, 0.106, y), 0.7 * smooth(0.008, 0.004, Math.hypot((Math.abs(x) - 0.026) * 0.8, y - 0.131, z - 0.114) - 0.004))), legs: () => rgb(0x8a3f1a), brush: (x, y) => mixed(0x7d3614, 0xb7602c, smooth(0.08, 0.3, y)),
  ear: { at: [0.02, 0.162, 0.088], size: [0.0085, 0.021, 0.005], turn: [-0.1, 0.4, 0.2], color: 0x84401c, inner: 0xc89a78, tip: 0x5c2a12 }, eye: { at: [0.0245, 0.13, 0.116], r: 0.006 }, nose: { at: [0, 0.111, 0.15], r: 0.0042 },
  hair: [2400, 0.013, 0.0016], brushy: [2600, 0.042], low: 0.042, swing: 0.5,
}
const MOUSE: Four = {
  body: [[-0.05, 0.026, 0.003, 0.003], [-0.045, 0.027, 0.015, 0.016], [-0.025, 0.029, 0.021, 0.023], [0.0, 0.028, 0.019, 0.02], [0.022, 0.028, 0.014, 0.015], [0.034, 0.029, 0.005, 0.005]],
  head: [[0.02, 0.03, 0.006, 0.006], [0.027, 0.032, 0.0135, 0.0135], [0.04, 0.032, 0.0135, 0.0125], [0.054, 0.027, 0.0075, 0.0075], [0.062, 0.025, 0.001, 0.001]],
  tail: [[-0.047, 0.024, 0.0028, 0.0028], [-0.075, 0.017, 0.0024, 0.0024], [-0.11, 0.01, 0.0019, 0.0019], [-0.145, 0.008, 0.0006, 0.0006]],
  front: [[0, 0.03, 0.003, 0.004], [0, 0.02, 0.0045, 0.0055], [0, 0.008, 0.0026, 0.0028], [0.003, 0.002, 0.003, 0.005], [0.003, 0.0005, 0.002, 0.004]],
  back: [[0, 0.034, 0.004, 0.006], [0.002, 0.022, 0.007, 0.011], [0, 0.009, 0.0034, 0.004], [0.004, 0.002, 0.0032, 0.0075], [0.004, 0.0005, 0.002, 0.006]],
  hip: [0.025, -0.024], shoulder: [0.022, 0.018], neck: [0.03, 0.026], knee: 0.012, wide: 0.012,
  coat: (x, y) => mixed(0x7a5a3e, 0xe6dccb, smooth(0.019, 0.013, y)), faces: (x, y) => mixed(0x7a5a3e, 0xe6dccb, smooth(0.026, 0.021, y)), legs: () => rgb(0xc99a86), brush: () => rgb(0xb98a78),
  ear: { at: [0.0125, 0.046, 0.03], size: [0.0095, 0.0095, 0.0025], turn: [-0.1, 0.5, 0.35], color: 0x7a5a48, inner: 0xd9a493 }, eye: { at: [0.0102, 0.0355, 0.047], r: 0.0031 }, nose: { at: [0, 0.0255, 0.0625], r: 0.0018 },
  hair: [1300, 0.0065, 0.0009], brushy: [0, 0], low: 0.02, swing: 0.55,
}

// ---- those with wings

type Winged = {
  body: Ring[]; coat: Paint; beak: { at: V3; long: number; r: number; color: number; flat?: number; down?: number }; eye: { at: V3; r: number }
  wing: { at: V3; span: number; chord: number; point: number; many: number; paint: (s: number, c: number) => number; fold: number; thick: number } // point: 0 round, 1 a narrow tip. fold: how long the closed wing is
  tail?: { many: number; long: number; fork: number; wide: number; paint: (i: number, t: number) => number } // fork: over 0 the outer feathers are the long ones, under 0 the middle ones
  legs?: number; shine?: number; neck?: true; size: number; plume?: [many: number, big: number, head: number] // small feathers over the body, and from which z on they are those of the head
}
/** Small feathers that lie over each other from the head to the tail, as tiles do: each is round at its end, and bends with the body. big: metres at the back; those of the head are a third of it. */
function plumes(g: THREE.BufferGeometry, many: number, big: number, head: number, under: (x: number, y: number, z: number) => boolean = () => false): THREE.BufferGeometry {
  const p = g.attributes.position!, n = g.attributes.normal!, c = g.attributes.color!, tri = p.count / 3, v = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => new THREE.Vector3().fromBufferAttribute(a, i), size: number[] = [], pos: number[] = [], nor: number[] = [], col: number[] = []; let sum = 0
  for (let i = 0; i < tri; i++) { const a = v(p, i * 3), z = a.z; sum += v(p, i * 3 + 1).sub(a).cross(v(p, i * 3 + 2).sub(a)).length() * (z > head ? 3.5 : 1); size.push(sum) }
  for (let i = 0; i < many; i++) {
    const want = ((i + rnd()) / many) * sum; let lo = 0, hi = tri - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (size[m]! < want) lo = m + 1; else hi = m }
    const u = rnd(), w = rnd() * (1 - u), o = lo * 3, at = v(p, o).multiplyScalar(1 - u - w).addScaledVector(v(p, o + 1), u).addScaledVector(v(p, o + 2), w), N = v(n, o).normalize(); if (under(at.x, at.y, at.z)) continue
    const long = big * (at.z > head ? 0.5 : 1) * rr(0.8, 1.2), wide = long * 0.24
    const Y = new THREE.Vector3(rr(-0.14, 0.14), -0.12, -1); Y.addScaledVector(N, -Y.dot(N)).normalize().addScaledVector(N, 0.1).normalize(); const X = N.clone().cross(Y).normalize(), tint = rr(0.93, 1.06), rows = [[0, 0.6, 0.86], [0.5, 1, 0.97], [0.82, 0.7, 1.03], [1, 0.12, 1.08]] as const
    const put = (r: number, q: number) => { const [k, f, t] = rows[r]!, e = at.clone().addScaledVector(Y, (k - 0.2) * long).addScaledVector(X, q * f * wide).addScaledVector(N, 0.0012 + 0.05 * wide - (q ? 0.1 * wide * f : 0) + 0.015 * long * Math.sin(k * 3)), m = N.clone().addScaledVector(X, q * 0.16).addScaledVector(Y, 0.08 * k).normalize(); pos.push(e.x, e.y, e.z); nor.push(m.x, m.y, m.z); col.push(c.getX(o) * t * tint, c.getY(o) * t * tint, c.getZ(o) * t * tint) }
    for (let r = 0; r < 3; r++) for (const [a, q] of [[r, -1], [r + 1, 1], [r, 1], [r, -1], [r + 1, -1], [r + 1, 1]] as const) put(a, q)
  }
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return f
}
/** A bird on the ground can also have its legs under its body (tuck, 0 to 1), its head turned aside (head: to its left, up to over its back) and lean (roll). */
type Posed = Bird & { tuck?: number; head?: number; roll?: number }
/** A bird. Each wing is a row of feathers with one place in the open air and one on the body. All birds of a kind are one drawing call. */
function winged(o: Winged, n: number) {
  const list: THREE.BufferGeometry[] = [], same = (g: THREE.BufferGeometry) => { const p = g.attributes.position!; return (i: number) => [p.getX(i), p.getY(i), p.getZ(i)] }
  const put = (g: THREE.BufferGeometry, fold?: (i: number) => number[], zone: [number, number] = [0, 0]) => { every(g, 'aFold', 3, fold ?? same(g)); every(g, 'aZone', 2, () => zone); list.push(g) }
  const body = loft(o.body, o.coat, 0, 20), EYE: [number, number] = [1, 0]
  put(body); if (o.plume) put(plumes(body, o.plume[0], o.plume[1], o.plume[2], (x, y, z) => Math.abs(x) > o.wing.at[0] * 0.6 && y < o.wing.at[1] + 0.004 && y > o.wing.at[1] - o.wing.thick * 1.05 && z < o.wing.at[2] + 0.004 && z > o.wing.at[2] - o.wing.fold * 0.85)); // none where the closed wing lies
  else put(fur(body, 1500, 0.012 + o.body.length * 0.0004, 0.0022, [0, -0.1, -1], 0.12))
  const b = o.beak; put(bit(b.color, new THREE.ConeGeometry(b.r, b.long, 10).scale(b.flat ?? 0.8, 1, 1), b.at, [Math.PI / 2 + (b.down ?? 0.1), 0, 0]))
  const { at, span, chord, point, many, fold: closed, thick } = o.wing
  for (const k of [-1, 1]) {
    put(bit(0x0a0808, ball(o.eye.r, o.eye.r, o.eye.r, 8, 6), [k * o.eye.at[0], o.eye.at[1], o.eye.at[2]]), undefined, EYE); put(bit(0xffffff, ball(o.eye.r * 0.3, o.eye.r * 0.3, o.eye.r * 0.3, 5, 4), [k * (o.eye.at[0] + o.eye.r * 0.6), o.eye.at[1] + o.eye.r * 0.5, o.eye.at[2] + o.eye.r * 0.5]), undefined, EYE)
    if (o.legs && o.plume) { const [z, h, , r] = o.body[2]!, t = loft([[z + 0.012 - r * 0.32, h - r * 0.62, r * 0.05, r * 0.05], [z + 0.012 - r * 0.2, h - r * 0.72, r * 0.3, r * 0.3], [z + 0.012 + r * 0.25, h - r * 0.66, r * 0.34, r * 0.34], [z + 0.012 + r * 0.6, h - r * 0.5, r * 0.05, r * 0.05]], o.coat, k * 0.017, 10, 3); put(t); put(plumes(t, 60, o.plume[1] * 0.7, 9)) }
    if (o.legs) { const y = o.body[2]![1] - o.body[2]![3] * 0.4; put(bit(o.legs, new THREE.CylinderGeometry(0.0032, 0.0032, y, 5), [k * 0.017, y / 2, 0.012]), undefined, [6, 0]); for (const t of [-0.5, 0, 0.5, Math.PI]) put(bit(o.legs, new THREE.CylinderGeometry(0.0018, 0.0028, 0.03, 4), [k * 0.017 + Math.sin(t) * 0.014, 0.003, 0.012 + Math.cos(t) * 0.014], [Math.PI / 2, 0, -t]), undefined, [6, 0]) }
    const pos: number[] = [], shut: number[] = [], col: number[] = [], nor: number[] = []
    for (let i = 0; i < many; i++) {
      // One feather: from the arm (c 0) to its round tip (c 1). At the end of the wing the feathers turn outwards.
      const s = (i + 0.5) / many, half = (span / many) * 0.72, turn = point > 0.5 ? 0.9 * s ** 1.6 : 1.15 * s ** 3, long = chord * (point > 0.5 ? 1 - 0.45 * s + 0.75 * s ** 5 : 1 - 0.12 * s) * (1 - 0.18 * (i % 2) * (point < 0.5 && s > 0.6 ? 1 : 0)), arm: V3 = [at[0] + s * span * (point > 0.5 ? 0.86 : 0.82), at[1], at[2] - (point > 0.5 ? 0.5 : 0.22) * span * s * s + 0.12 * span * s], [dx, dz] = [Math.sin(turn), -Math.cos(turn)]
      const open = (c: number, w: number): V3 => [k * (arm[0] + dx * long * c + -dz * half * w), arm[1] + 0.004 * (i % 3) + 0.012 * Math.sin(c * 3), arm[2] + dz * long * c + dx * half * w * -1]
      const flat = (c: number, w: number): V3 => { const y = at[1] + 0.006 - s * thick - w * (thick / many) * 1.4 - c * thick * 0.15, z = at[2] + 0.012 - s * closed * 0.42 - c * closed * (0.45 + 0.2 * s), mid = at[1] - thick * 0.5; return [k * (at[0] * (1.02 - 0.55 * smooth(0.55, 1.1, (at[2] - z) / closed)) * Math.sqrt(Math.max(0.35, 1 - ((y - mid) / (thick * 1.15)) ** 2)) + (o.plume ? 0.0045 + o.plume[1] * 0.33 : 0.004) + 0.0012 * s * (i % 2)), y, z] }
      const CS = [0, 0.4, 0.75, 1], W = [0.8, 1, 0.95, 0.25]
      for (let j = 0; j < 3; j++) for (const [a, w] of [[j, -1], [j, 1], [j + 1, 1], [j, -1], [j + 1, 1], [j + 1, -1]] as const) { pos.push(...open(CS[a]!, w * W[a]!)); shut.push(...flat(CS[a]!, w * W[a]!)); const c = rgb(o.wing.paint(s, CS[a]!)).multiplyScalar(w > 0 ? 0.82 : 1.1); col.push(c.r, c.g, c.b); nor.push(k * 0.35, 0.93, 0) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    put(g, i => shut.slice(i * 3, i * 3 + 3), [7, k])
  }
  if (o.tail) {
    const t = o.tail, [z0, y0] = [o.body[0]![0], o.body[0]![1]], pos: number[] = [], shut: number[] = [], col: number[] = []
    for (let i = 0; i < t.many; i++) {
      const e = (i / (t.many - 1)) * 2 - 1, long = t.long * (t.fork > 0 ? 1 - t.fork * (1 - Math.abs(e)) : 1 + t.fork * Math.abs(e) ** 1.3)
      for (const [out, spread] of [[pos, 0.42], [shut, 0.1]] as const) { const a = e * spread, at = (c: number, w: number): V3 => [Math.sin(a) * long * c + w * t.wide, y0 + 0.004 - Math.abs(e) * 0.004 - c * long * 0.06, z0 + 0.02 - Math.cos(a) * long * c]; for (let j = 0; j < 4; j++) for (const [c, w] of [[j, -1], [j, 1], [j + 1, 1], [j, -1], [j + 1, 1], [j + 1, -1]] as const) out.push(...at(c / 4, w * (c === 4 ? 0.35 : 1))) }
      for (let j = 0; j < 4; j++) for (const [c, w] of [[j, -1], [j, 1], [j + 1, 1], [j, -1], [j + 1, 1], [j + 1, -1]] as const) { const v = rgb(t.paint(e, c / 4)).multiplyScalar(w > 0 ? 0.8 : 1.12); col.push(v.r, v.g, v.b) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); every(g, 'normal', 3, () => [0, 1, 0]); put(g, i => shut.slice(i * 3, i * 3 + 3), [7, 0])
  }
  const g = joined(list), pose = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aPose', pose)
  const m = material({ side: THREE.DoubleSide, vertexColors: true, roughness: o.shine ? 0.62 : 0.78 }, {
    vhead: 'attribute vec3 aFold;attribute vec2 aZone;attribute vec4 aPose;',
    vbody: `{float z=aZone.x;if(z>6.5){vec3 w=transformed;if(aZone.y!=0.){vec2 pv=vec2(aZone.y*${at[0].toFixed(4)},${at[1].toFixed(4)});float s=clamp((abs(w.x)-${at[0].toFixed(4)})/${span.toFixed(4)},0.,1.),a=aPose.y*(.6+.55*s)*aZone.y;w.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*(w.xy-pv)+pv;}transformed=mix(aFold,w,aPose.x);vec3 side=aZone.y!=0.?vec3(aZone.y*.94,.34,0.):vec3(sign(position.x+1e-5)*.8,.6,0.);vNormal=normalize(normalMatrix*(mat3(instanceMatrix)*mix(side,objectNormal,aPose.x)));}
      else if(z>5.5)transformed=mix(transformed,vec3(transformed.x,${(o.body[2]![1] - o.body[2]![3]).toFixed(4)}+transformed.y*.12,-.03-transformed.y*.5),max(aPose.x,aPose.z))+vec3(0.,.03*aPose.z,0.);${o.neck ? `
      else if(aPose.w!=0.){if(z>.5)transformed.x-=sign(transformed.x)*.009*smoothstep(1.3,2.,abs(aPose.w));float w=smoothstep(-.016,.02,.7*(transformed.z-.076)+.7*(transformed.y-.158)),a=aPose.w*w;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));vec2 h=r*vec2(transformed.x,transformed.z-.082);transformed=vec3(h.x,transformed.y-.012*w*smoothstep(1.3,2.4,abs(aPose.w)),h.y+.082);vec3 m=objectNormal;m.xz=r*m.xz;vNormal=normalize(normalMatrix*(mat3(instanceMatrix)*m));}` : ''}}`,
    normal: (o.shine ? `float gl=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),1.5)*step(max(diffuseColor.r,diffuseColor.g),.2);diffuseColor.rgb+=gl*${o.shine.toFixed(2)}*mix(vec3(.02,.16,.3),vec3(.03,.3,.16),.5+.5*sin(vViewPosition.x*3.+vViewPosition.y*9.));` : '') + RIM,
  })
  const mesh = new THREE.InstancedMesh(g, m, n)
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.visible = false
  return { mesh, pose, size: o.size, set(all: (Posed | null)[], sizes?: number[]) {
    mesh.count = all.findLastIndex(Boolean) + 1; mesh.visible = mesh.count > 0 // each one costs its triangles, also when it has no size
    if (!mesh.visible) return
    for (let i = 0; i < mesh.count; i++) {
      const b = all[i], k = b && !b.inside ? o.size * (sizes?.[i] ?? 1) : 0
      mesh.setMatrixAt(i, b ? M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.open > 0.5 ? -b.pitch : 0.9 * b.peck - b.pitch, b.heading, b.roll ?? 0)), S.set(k, k, k)) : M.makeScale(0, 0, 0))
      pose.setXYZW(i, b?.open ?? 0, b?.flap ?? 0, b?.tuck ?? 0, b?.head ?? 0)
    }
    mesh.instanceMatrix.needsUpdate = pose.needsUpdate = true
  } }
}
const PIE = 0x14161c, SNOW = 0xf4f3ee
const MAGPIE: Winged = {
  body: [[-0.095, 0.108, 0.012, 0.012], [-0.06, 0.112, 0.036, 0.034], [0.0, 0.118, 0.05, 0.05], [0.045, 0.132, 0.046, 0.05], [0.078, 0.162, 0.034, 0.036], [0.098, 0.186, 0.031, 0.031], [0.122, 0.19, 0.024, 0.024], [0.138, 0.187, 0.007, 0.008]],
  coat: (x, y, z) => mixed(PIE, SNOW, Math.max(smooth(0.118, 0.108, y - z * 0.1) * smooth(0.062, 0.045, z), smooth(0.034, 0.04, Math.abs(x)) * smooth(0.136, 0.141, y) * smooth(0.045, 0.035, z) * smooth(-0.02, -0.01, z))),
  beak: { at: [0, 0.183, 0.154], long: 0.045, r: 0.0105, color: 0x17171a }, eye: { at: [0.0235, 0.196, 0.12], r: 0.0052 },
  wing: { at: [0.04, 0.142, 0.052], span: 0.235, chord: 0.125, point: 0, many: 15, fold: 0.165, thick: 0.058, paint: (s, c) => (s > 0.62 && c > 0.3 && c < 0.9 ? SNOW : s < 0.62 ? 0x12305c : PIE) },
  tail: { many: 9, long: 0.27, fork: -0.55, wide: 0.0115, paint: (_, t) => (t > 0.85 ? 0x1c1838 : t > 0.45 ? 0x0c3b34 : 0x0e2f3a) }, legs: 0x1b1a1c, shine: 0.1, neck: true, size: 1.25, plume: [2600, 0.019, 0.085],
}
const TIT: Winged = {
  body: [[-0.05, 0.05, 0.006, 0.006], [-0.03, 0.052, 0.02, 0.019], [0.0, 0.056, 0.0275, 0.0275], [0.026, 0.066, 0.025, 0.027], [0.042, 0.083, 0.021, 0.02], [0.055, 0.09, 0.02, 0.019], [0.068, 0.089, 0.012, 0.012], [0.074, 0.087, 0.002, 0.002]],
  coat: (x, y, z) => (z > 0.036 && y > 0.076 ? (y > 0.0975 ? rgb(0x3a7cc8) : Math.abs(y - 0.0905) < 0.0028 && Math.abs(x) > 0.004 ? rgb(0x1c2740) : rgb(0xf3f3ee)) : mixed(0x7f9a58, 0xf0cf45, smooth(0.066, 0.058, y - z * 0.35))),
  beak: { at: [0, 0.087, 0.077], long: 0.011, r: 0.0036, color: 0x2c2a2a }, eye: { at: [0.0165, 0.0915, 0.063], r: 0.0031 },
  wing: { at: [0.021, 0.07, 0.03], span: 0.1, chord: 0.058, point: 0, many: 9, fold: 0.078, thick: 0.03, paint: (s, c) => (c > 0.28 && c < 0.45 ? 0xe8ecec : 0x3d70b0) }, tail: { many: 5, long: 0.055, fork: 0.06, wide: 0.0055, paint: () => 0x3d70b0 }, legs: 0x4a5a70, size: 1.15, plume: [1100, 0.0105, 0.04],
}
const SWALLOW: Winged = {
  body: [[-0.06, 0.04, 0.005, 0.005], [-0.035, 0.041, 0.016, 0.015], [0.0, 0.043, 0.0225, 0.0215], [0.032, 0.046, 0.0215, 0.021], [0.054, 0.05, 0.018, 0.0175], [0.068, 0.05, 0.011, 0.011], [0.075, 0.049, 0.002, 0.002]],
  coat: (x, y, z) => (z > 0.045 && y < 0.05 ? rgb(0x9c3a1e) : mixed(0x17264c, 0xf3e6d2, smooth(0.044, 0.038, y))), beak: { at: [0, 0.048, 0.077], long: 0.009, r: 0.0036, color: 0x151313, flat: 1.4 }, eye: { at: [0.0145, 0.052, 0.062], r: 0.0026 },
  wing: { at: [0.016, 0.052, 0.03], span: 0.165, chord: 0.05, point: 1, many: 11, fold: 0.13, thick: 0.024, paint: s => (s < 0.4 ? 0x1c2f5c : 0x1b1f2c) }, tail: { many: 6, long: 0.12, fork: 0.62, wide: 0.0055, paint: () => 0x161d30 }, shine: 0.2, size: 1.45,
}
const BAT: Winged = {
  body: [[-0.035, 0.03, 0.004, 0.004], [-0.02, 0.03, 0.013, 0.012], [0.008, 0.031, 0.016, 0.015], [0.026, 0.032, 0.0125, 0.012], [0.038, 0.032, 0.0125, 0.0115], [0.05, 0.03, 0.006, 0.006], [0.054, 0.029, 0.001, 0.001]],
  coat: () => rgb(0x4a3426), beak: { at: [0, 0.03, 0.053], long: 0.005, r: 0.0025, color: 0x241812 }, eye: { at: [0.007, 0.034, 0.046], r: 0.0015 },
  wing: { at: [0.011, 0.034, 0.026], span: 0.125, chord: 0.072, point: 0, many: 6, fold: 0.05, thick: 0.014, paint: (_, c) => (c < 0.1 ? 0x4a3426 : 0x2c1f1a) }, size: 1.5,
}
const DUCK: Winged = {
  body: [[-0.17, 0.085, 0.006, 0.006], [-0.14, 0.07, 0.035, 0.026], [-0.06, 0.045, 0.082, 0.062], [0.03, 0.042, 0.088, 0.068], [0.095, 0.062, 0.062, 0.058], [0.118, 0.115, 0.031, 0.034], [0.125, 0.165, 0.033, 0.035], [0.152, 0.183, 0.034, 0.033], [0.178, 0.174, 0.018, 0.018], [0.186, 0.17, 0.004, 0.004]],
  coat: (x, y, z) => mixed(0x7d5c3c, 0xb1926a, 0.5 + 0.5 * Math.sin(z * 150 + Math.sin(x * 120) * 2) * Math.sin(y * 170)).lerp(rgb(z > 0.1 && y > 0.187 ? 0x46301f : 0x9a7a55), z > 0.1 ? 0.7 : 0.15),
  beak: { at: [0, 0.165, 0.202], long: 0.052, r: 0.013, color: 0xc07a2e, flat: 1.35, down: 0.25 }, eye: { at: [0.029, 0.186, 0.16], r: 0.0046 },
  wing: { at: [0.082, 0.088, 0.06], span: 0.3, chord: 0.13, point: 0, many: 12, fold: 0.2, thick: 0.06, paint: (s, c) => (s < 0.45 && c > 0.55 && c < 0.9 ? 0x2f55a8 : c > 0.9 ? 0xe6dccb : s % 0.2 < 0.1 ? 0x6b4c32 : 0x84623f) }, tail: { many: 5, long: 0.07, fork: -0.3, wide: 0.012, paint: () => 0xa98c66 }, size: 1.2, plume: [2600, 0.028, 0.11],
}
const DUCKLING: Winged = {
  body: [[-0.05, 0.03, 0.004, 0.004], [-0.035, 0.025, 0.022, 0.018], [0.0, 0.022, 0.032, 0.026], [0.03, 0.03, 0.024, 0.024], [0.04, 0.052, 0.018, 0.019], [0.052, 0.066, 0.02, 0.0195], [0.066, 0.063, 0.011, 0.011], [0.07, 0.061, 0.002, 0.002]],
  coat: (x, y, z) => mixed(0xeccb52, 0x5a4326, z > 0.03 ? smooth(0.07, 0.076, y) : smooth(0.034, 0.041, y) * (Math.abs(x) > 0.012 && Math.abs(x) < 0.019 ? 0.2 : 1)), beak: { at: [0, 0.059, 0.077], long: 0.018, r: 0.0055, color: 0x6b5a4a, flat: 1.4 }, eye: { at: [0.0165, 0.069, 0.056], r: 0.0028 },
  wing: { at: [0.029, 0.034, 0.012], span: 0.02, chord: 0.02, point: 0, many: 4, fold: 0.026, thick: 0.012, paint: () => 0x6e5530 }, size: 1.25,
}

// ---- the frog, and what the animals make

function frog() {
  const list: THREE.BufferGeometry[] = [], green = 0x5f8f2e, light = 0xd3d79a, dark = 0x3c5f20, put = (g: THREE.BufferGeometry, kind: number) => list.push(every(g, 'aPart', 1, () => [kind]))
  const spots: Paint = (x, y, z) => mixed(green, light, smooth(0.024, 0.016, y)).lerp(rgb(dark), y > 0.026 && Math.sin(x * 210 + 1) * Math.sin(z * 170) > 0.45 ? 0.75 : 0)
  put(loft([[-0.045, 0.014, 0.004, 0.004], [-0.035, 0.018, 0.021, 0.013], [-0.01, 0.027, 0.03, 0.02], [0.018, 0.035, 0.0285, 0.0185], [0.038, 0.036, 0.022, 0.0135], [0.05, 0.034, 0.009, 0.006], [0.053, 0.033, 0.002, 0.002]], spots, 0, 20), 0)
  put(bit(0xe2e0a8, ball(0.017, 0.012, 0.014), [0, 0.022, 0.034]), 2)
  for (const k of [-1, 1]) {
    put(bit(green, ball(0.0095, 0.0095, 0.0095), [k * 0.0165, 0.049, 0.027]), 0); put(bit(0xd8b030, ball(0.0072, 0.0072, 0.0072), [k * 0.02, 0.0505, 0.029]), 0); put(bit(0x0a0a08, ball(0.0052, 0.0034, 0.0052), [k * 0.0235, 0.051, 0.0305]), 0)
    put(bit(dark, ball(0.012, 0.011, 0.028), [k * 0.032, 0.015, -0.018], [0, -k * 0.5, 0]), 1); put(bit(green, ball(0.0065, 0.0055, 0.025), [k * 0.036, 0.006, -0.012], [0, k * 0.5, 0]), 1)
    put(bit(green, new THREE.CapsuleGeometry(0.0048, 0.022, 4, 8), [k * 0.024, 0.014, 0.03], [0.3, 0, k * 0.4]), 0)
    for (const t of [-0.6, 0, 0.6]) { put(bit(dark, ball(0.0024, 0.0016, 0.012, 6, 5), [k * 0.03 + Math.sin(t) * 0.009, 0.002, 0.038 + Math.cos(t) * 0.009], [0, t, 0]), 0); put(bit(dark, ball(0.0028, 0.0016, 0.015, 6, 5), [k * 0.044 + Math.sin(t) * 0.011, 0.002, 0.004 + Math.cos(t) * 0.012], [0, t, 0]), 1) }
  }
  const u = { uFrog: { value: new THREE.Vector2() } } // the throat, and how far the legs are stretched
  const mesh = new THREE.Mesh(joined(list), material({ vertexColors: true, roughness: 0.5 }, { uniforms: u, vhead: 'attribute float aPart;uniform vec2 uFrog;', vbody: 'if(aPart>1.5)transformed=(transformed-vec3(0.,.022,.034))*(1.+.35*uFrog.x)+vec3(0.,.022,.034);else if(aPart>.5)transformed.z-=uFrog.y*(.03+max(0.,.02-transformed.z)*1.6);' }))
  mesh.receiveShadow = true; mesh.visible = false
  return { mesh, u }
}
/** Sticks with a hollow in the middle and thin twigs over it, as magpies build. */
function nest() {
  const list: THREE.BufferGeometry[] = [bit(0x3b2a1b, ball(0.25, 0.1, 0.25, 16, 8), [0, -0.05, 0])], browns = [0x5b4632, 0x6e573e, 0x47362a, 0x7d6448]
  const stick = (a: V3, b: V3, r: number, c: number) => { const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), g = new THREE.CylinderGeometry(r * 0.6, r, u.length(), 4).translate(0, u.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u.normalize())); list.push(bit(c, g, a)) }
  for (let i = 0; i < 260; i++) { // the ring: sticks that lie along the edge and cross each other
    const a = rnd() * 6.283, y = rr(-0.13, 0.13), r = 0.29 - 0.55 * Math.max(0, -y) ** 1.4 * 1.6 + rr(-0.03, 0.03), l = rr(0.16, 0.34), t = a + Math.PI / 2 + rr(-0.35, 0.35), c: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]
    stick([c[0] - Math.cos(t) * l / 2, y + rr(-0.05, 0.05), c[2] - Math.sin(t) * l / 2], [c[0] + Math.cos(t) * l / 2, y + rr(-0.05, 0.05), c[2] + Math.sin(t) * l / 2], rr(0.004, 0.008), browns[i % 4]!)
  }
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, b = a + Math.PI + rr(-0.9, 0.9), h = rr(0.36, 0.46); let last: V3 = [Math.cos(a) * 0.29, 0.06, Math.sin(a) * 0.29]; for (let j = 1; j <= 4; j++) { const k = j / 5, next: V3 = [Math.cos(a) * 0.29 * (1 - k) + Math.cos(b) * 0.22 * k, 0.06 + h * Math.sin(k * 2.2) * 0.95, Math.sin(a) * 0.29 * (1 - k) + Math.sin(b) * 0.22 * k]; stick(last, next, 0.0036, browns[i % 4]!); last = next } }
  for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, r = rr(0.02, 0.2); stick([Math.cos(a) * r, 0.045 + rr(0, 0.012), Math.sin(a) * r], [Math.cos(a + 0.7) * r * 1.1, 0.045 + rr(0, 0.016), Math.sin(a + 0.7) * r * 1.1], 0.0022, 0xb09a66) }
  return joined(list)
}
/** Earth that something dug out, with a dark hole that looks to +z. */
function den() {
  const list: THREE.BufferGeometry[] = [], earth = [0x5a4330, 0x6b5039, 0x4c3828]
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.55, y = 0.3 * (1 - (r / 0.55) ** 2) - 0.02; if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.6 && r > 0.2) continue; const k = rr(0.09, 0.17); list.push(bit(earth[i % 3]!, new THREE.IcosahedronGeometry(1, 1), [Math.cos(a) * r, y - k * 0.35, Math.sin(a) * r - 0.05], [rnd() * 3, rnd() * 3, 0], [k * 1.2, k * 0.75, k])) }
  for (let i = 0; i < 26; i++) list.push(bit(earth[i % 3]!, new THREE.IcosahedronGeometry(1, 0), [rr(-0.4, 0.4), 0.004, 0.35 + rnd() * 0.45], [rnd() * 3, 0, 0], [0.02, 0.014, 0.022]))
  list.push(bit(0x060403, ball(0.17, 0.15, 0.13), [0, 0.1, 0.17]))
  return joined(list)
}
/** Small balls of wet earth, one on the other: half a cup at the wood under the roof. Its open side looks up, and its back is at the house. */
function mud() {
  const list: THREE.BufferGeometry[] = []
  for (let y = 0; y < 6; y++) for (let i = 0; i < 13; i++) { const a = (i / 12) * Math.PI + (y % 2) * 0.13, r = 0.036 + y * 0.0088; list.push(bit([0x7a6148, 0x8a7156, 0x6b543e][(i + y * 2) % 3]!, ball(0.0125, 0.0105, 0.0125, 7, 5), [Math.cos(a) * r, -0.075 + y * 0.0165, Math.sin(a) * r])) }
  for (let i = 0; i < 16; i++) list.push(bit(0xb8a06a, new THREE.CylinderGeometry(0.0009, 0.0009, rr(0.03, 0.07), 3), [rr(-0.06, 0.06), 0.014, rr(0.01, 0.07)], [rr(0.9, 2), rnd() * 6, 0]))
  return joined(list)
}
/** The heads of young birds. They look up and open their beaks. */
function chicks(feather: number) {
  const list: THREE.BufferGeometry[] = []
  for (const [x, z, i] of [[-0.034, 0.028, 0], [0, 0.036, 1], [0.034, 0.028, 2]] as const) for (const [c, g, at, t] of [[feather, ball(0.014, 0.014, 0.014), [x, 0.018, z], undefined], [0xe8a53a, new THREE.ConeGeometry(0.0105, 0.017, 8, 1, true).rotateX(Math.PI), [x, 0.036, z + 0.004], [0.35, 0, 0]], [0xd8482e, ball(0.0078, 0.003, 0.0078), [x, 0.038, z + 0.005], [0.35, 0, 0]], [0x0a0808, ball(0.0022, 0.0022, 0.0022, 6, 5), [x + 0.009, 0.022, z + 0.0095], undefined], [0x0a0808, ball(0.0022, 0.0022, 0.0022, 6, 5), [x - 0.009, 0.022, z + 0.0095], undefined]] as const) list.push(every(bit(c, g, [...at], t && [...t]), 'aWho', 1, () => [i]))
  const u = { uCall: { value: 0 } }
  return { u, mesh: new THREE.Mesh(joined(list), material({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }, { uniforms: u, vhead: 'attribute float aWho;uniform float uCall;', vbody: 'transformed.y+=uCall*(.012+.009*sin(uTime*11.+aWho*2.1));' })) }
}

/** A magpie of "pets": it has no body from a file, so it is drawn here. The others go to src/web/animals.ts. */
export type Pie = Omit<Animal, 'kind'>
const PETS = 6
const BIG: Record<Walker, number> = { magpie: 1, fox: 1.05, squirrel: 1.15, mouse: 1.5 }, V0 = new THREE.Vector3(), FAR: Record<Walker, number> = { magpie: 60, fox: 60, squirrel: 38, mouse: 20 }
type Moves = { lean: number; sit: number; lie: number; down: number; aside: number; tail: number; curl: number; reach: number; run: number; paws: number; heading: number; sink: number }

/** Its own moment in what all of a kind do. */
const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7)
/** Its shapes go from the graphics card. One that others use too comes back by itself. */
const free = (o: THREE.Object3D) => o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose() })
/** All of them in the scene. hoglet: makes one more small hedgehog. item: the shape of a thing that has no shape of its own. */
export class Beasts {
  #scene: THREE.Scene
  #item: (id: string) => THREE.Object3D
  #four: Partial<Record<Walker, ReturnType<typeof four>>> = {}
  #how: Partial<Record<Walker, Moves>> = {}
  #pie = winged(MAGPIE, 1); #pets = winged(MAGPIE, PETS); #tits = winged(TIT, 2); #swallow = winged(SWALLOW, 1); #bat = winged(BAT, 1); #duck = winged(DUCK, 1); #small = winged(DUCKLING, DUCKLINGS)
  #frog = frog()
  #shade: Record<string, THREE.Mesh> = {}
  #shadeOf: THREE.MeshBasicMaterial
  #wood = material({ vertexColors: true, roughness: 0.95 })
  #nests: THREE.Mesh[] = []; #nestOf = nest(); #in = new Map<string, THREE.Object3D>()
  #den = new THREE.Mesh(den(), this.#wood); #mud = new THREE.Mesh(mud(), this.#wood); #under = chicks(0x2c3550); #hole = chicks(0x6d7d62)
  #dug = new THREE.InstancedMesh(joined([bit(0x3e2d1f, ball(0.085, 0.012, 0.085)), ...Array.from({ length: 9 }, (_, i) => bit([0x5a4330, 0x6b5039][i % 2]!, new THREE.IcosahedronGeometry(1, 0), [Math.cos(i * 0.7) * 0.085, 0.006, Math.sin(i * 0.7) * 0.085], [i, i, 0], [0.022, 0.014, 0.02]))]), this.#wood, 9)
  #load = new Map<string, THREE.Object3D>()
  #hoglets: { root: THREE.Group; heading: number }[] = []; #makes: () => THREE.Mesh; #gait: { value: THREE.Vector4 } | undefined
  #last = 0
  /** The bodies from files, and those that have one in this picture. While a file is on its way, the old shapes here are drawn. */
  #animals: Animals; #new: Animal[] = []; #jaws: Partial<Record<Walker, THREE.Group>> = {}; #bites = new Map<Walker, { what: string | undefined; size: number; held: boolean }>()

  constructor(scene: THREE.Scene, shade: THREE.MeshBasicMaterial, hoglet: () => { mesh: THREE.Mesh; gait: { value: THREE.Vector4 } }, item: (id: string) => THREE.Object3D, animals: Animals) {
    this.#animals = animals; this.#scene = scene; this.#item = item; this.#shadeOf = shade
    this.#makes = () => { const h = hoglet(); this.#gait = h.gait; return h.mesh }
    for (const o of [this.#pie, this.#pets, this.#tits, this.#swallow, this.#bat, this.#duck, this.#small]) this.#add(o.mesh)
    for (const o of [this.#duck, this.#small]) o.mesh.layers.set(0) // the water shows them
    for (const o of [this.#frog.mesh, this.#den, this.#mud, this.#under.mesh, this.#hole.mesh, this.#dug]) { o.visible = false; this.#add(o) }
    this.#dug.frustumCulled = false
    this.#den.castShadow = this.#den.receiveShadow = this.#mud.receiveShadow = this.#dug.receiveShadow = true
  }
  #add(o: THREE.Object3D) { o.traverse(m => m.layers.set(NO_MIRROR)); this.#scene.add(o) }
  /** The soft dark spot under an animal. */
  #dark(id: string, x: number, z: number, w: number, l: number, turn: number, up: number) {
    let o = this.#shade[id]
    if (!o) { this.#shade[id] = o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.#shadeOf.clone()); this.#add(o) }
    const k = Math.max(0, 1 - up / 2.5), y = height(x, z); o.visible = k > 0.05 && y > WATER - 0.02
    o.position.set(x, y + 0.022, z); o.scale.set(w * (1 + up * 0.5), 1, l * (1 + up * 0.5)); o.rotation.y = turn; (o.material as THREE.MeshBasicMaterial).opacity = k
  }
  /** What it has in its mouth or its beak. */
  #carry(kind: Walker, what: string | undefined, parent: THREE.Object3D, at: THREE.Vector3, size: number) {
    const key = what ? `${kind} ${what}` : ''
    for (const [k, o] of this.#load) if (k.startsWith(`${kind} `) && k !== key) { o.removeFromParent(); free(o); this.#load.delete(k) }
    if (!what) return
    let o = this.#load.get(key)
    if (!o) {
      if (kind === 'magpie') o = thing(what) ?? this.#item(what)
      else { const fish = /fish|grubs/.test(what); o = new THREE.Mesh(joined(fish ? [bit(0x9aa9ae, ball(0.105, 0.026, 0.034)), bit(0x74858c, new THREE.ConeGeometry(0.036, 0.055, 4), [-0.12, 0, 0], [0, 0, -Math.PI / 2], [1, 1, 0.3]), bit(0x101010, ball(0.005), [0.078, 0.008, 0.024])] : [bit(0x7a4a24, ball(0.0125, 0.011, 0.0125)), bit(0xb08a5a, ball(0.0095, 0.004, 0.0095), [0, 0.009, 0])]), this.#wood) }
      this.#load.set(key, o); parent.add(o); o.traverse(m => m.layers.set(NO_MIRROR))
    }
    if (o.parent !== parent) parent.add(o)
    o.position.copy(at); o.scale.setScalar(size)
  }

  /** pies: the magpies that belong to "pets". The one of the woods is one of them then, so it is not drawn here too. */
  update(s: State, now: number, camera: THREE.Camera, pies: readonly Pie[] = []) {
    const t = (now / 1000) % 100000, dt = Math.min(0.2, Math.max(0, (now - this.#last) / 1000)), first = now - this.#last > 5000 || now < this.#last, ease = (k: number) => (first ? 1 : 1 - Math.exp(-dt * k)), all = s.wild.beasts, c = camera.position, off = (p: { x: number; z: number }) => Math.hypot(p.x - c.x, p.z - c.z)
    this.#last = now; this.#new = []; this.#bites.clear()
    for (const k in this.#shade) this.#shade[k]!.visible = false
    for (const kind of WALKERS) {
      const b = all?.all[kind], p = b && beastAt(b, now, s.built), seen = !!p && p.does !== 'away' && off(p) < FAR[kind], size = b ? BIG[kind] * (0.78 + 0.22 * Math.min(1, (lived(s, now) - b.born) / b.span / 0.25)) : 1
      if (kind === 'magpie') { this.#chosen(pies, t, dt, first, off); this.#magpie(seen && !pies.length ? p : undefined, b?.mouth, t, size, ease, off); continue }
      if (seen && this.#animals.has(kind)) {
        if (this.#four[kind]) this.#four[kind]!.root.visible = false
        const small = kind !== 'fox'; this.#new.push({ id: `wild ${kind}`, kind, x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, walked: p.walked, does: p.does === 'peck' ? 'eat' : p.does as Animal['does'], size: size / BIG[kind], grey: greyOf(b!, s, now) })
        this.#bites.set(kind, { what: b!.mouth ?? (small && p.does === 'eat' ? 'nuts' : undefined), size: kind === 'mouse' ? 0.5 : 0.8, held: small && !b!.mouth }); continue
      }
      if (this.#jaws[kind]) this.#jaws[kind]!.visible = false
      const f = this.#four[kind] ??= seen ? this.#made(kind) : undefined
      if (!f) continue
      f.root.visible = seen
      if (seen) this.#walker(kind, f, p, b!.mouth, greyOf(b!, s, now), t, size, ease)
    }
    const d = this.#den, fox = all?.all.fox
    d.visible = !!fox && off({ x: fox.den[0], z: fox.den[1] }) < 60
    if (d.visible) { d.position.set(fox!.den[0], ground(...fox!.den), fox!.den[1]); d.rotation.y = Math.atan2(all!.at[0] - fox!.den[0], all!.at[1] - fox!.den[1]) }
    this.#nest(s, off)
    const dug = all?.dug ?? []; this.#dug.visible = dug.some(o => off(o) < 25)
    if (this.#dug.visible) { for (let i = 0; i < 9; i++) { const o = dug[i]; this.#dug.setMatrixAt(i, o ? M.makeTranslation(o.x, height(o.x, o.z) + 0.004, o.z) : M.makeScale(0, 0, 0)) } this.#dug.instanceMatrix.needsUpdate = true }

    // Those that live by what he built, and by the water.
    const box = birdHouse(s, now), tits = box && off(box) < 45 ? titsAt(s, now) : [null, null]
    this.#tits.set(tits); tits.forEach((b, i) => { if (b && !b.inside && b.y - height(b.x, b.z) < 2) this.#dark(`tit${i}`, b.x, b.z, 0.12, 0.17, b.heading, b.y - height(b.x, b.z)) })
    const calls = !!box && hatched(s, now) && off(box) < 20 && tits.some(b => b && !b.inside && Math.hypot(b.x - box.x, b.z - box.z) < 3)
    this.#hole.mesh.visible = calls
    if (calls) { const [x, z] = outOf(box, 0, 0.1); this.#hole.mesh.position.set(x, ground(box.x, box.z) + 1.402, z); this.#hole.mesh.rotation.set(0.9, box.turn, 0, 'YXZ'); this.#hole.mesh.scale.setScalar(0.5); this.#hole.u.uCall.value = 1 }
    const mudAt = mudNest(s, now), by = mudAt && off(mudAt) < 30, sw = mudAt && off(mudAt) < 60 ? swallowAt(s, now) : null
    this.#mud.visible = !!by; this.#under.mesh.visible = !!by && mudAt.young
    if (by) for (const o of [this.#mud, this.#under.mesh]) { o.position.set(mudAt.x, mudAt.y, mudAt.z); o.rotation.y = mudAt.turn; o.scale.setScalar(1.5) }
    this.#under.u.uCall.value = sw && !sw.open ? 1 : 0.1
    this.#swallow.set([sw]); this.#bat.set([batAt(s, now)])
    const ducks = ducksAt(s, now), float = (o: (typeof ducks)[number] | undefined): Bird | null => (o && off(o) < 70 ? { x: o.x, y: water(o.x, o.z) - (o.small ? 0.012 : 0.025) + 0.004 * Math.sin(t * 2 + o.x * 3) - 0.03 * o.dips, z: o.z, heading: o.heading, pitch: -1.45 * o.dips, open: 0, flap: 0, peck: 0 } : null)
    this.#duck.set([float(ducks[0])]); this.#small.set(Array.from({ length: DUCKLINGS }, (_, i) => float(ducks[i + 1])))
    const g = frogAt(s, now), m = this.#frog.mesh
    m.visible = !!g && off(g) < 25
    if (g) { const jump = g.hop ? Math.sin(g.hop * Math.PI) : 0; m.position.set(g.x - Math.sin(g.heading) * 0.25 * (g.hop ? 1 - g.hop : 0), g.y + 0.12 * jump, g.z - Math.cos(g.heading) * 0.25 * (g.hop ? 1 - g.hop : 0)); m.rotation.set(-0.5 * jump, g.heading, 0, 'YXZ'); m.scale.setScalar(1.55); this.#frog.u.uFrog.value.set(g.throat, jump); if (m.visible && g.at === 'water') this.#dark('frog', g.x, g.z, 0.17, 0.2, g.heading, 0) }
    // The young of the hedgehog
    const young = hogletsAt(s, now), walks = young[0] && off(young[0]) < 25
    if (walks && !this.#hoglets.length) { const one = this.#makes(); this.#hoglets = [0, 1, 2].map(i => { const root = new THREE.Group(); root.add(i ? one.clone() : one); this.#add(root); return { root, heading: 0 } }) }
    const has = !!walks && this.#animals.has('hedgehog')
    this.#hoglets.forEach((o, i) => {
      o.root.visible = !!walks && !has; const y = young[i]; if (!y || !walks) return
      const new_ = first || Math.hypot(o.root.position.x - y.x, o.root.position.z - y.z) > 2, k = new_ ? 1 : ease(3.5), x = o.root.position.x + (y.x - o.root.position.x) * k, z = o.root.position.z + (y.z - o.root.position.z) * k, gone = Math.hypot(x - o.root.position.x, z - o.root.position.z)
      const want = gone > 0.0015 && !new_ ? Math.atan2(x - o.root.position.x, z - o.root.position.z) : y.heading; o.heading += Math.atan2(Math.sin(want - o.heading), Math.cos(want - o.heading)) * ease(5)
      o.root.position.set(x, height(x, z), z); o.root.rotation.y = o.heading; o.root.scale.setScalar(0.46)
      if (!i && this.#gait) { const g = this.#gait.value; g.x = (g.x + gone * 75) % 6283; g.y += ((gone > 0.001 && !new_ ? 1 : 0) - g.y) * ease(8); g.z = 0.2 + 0.1 * Math.sin(t * 6); g.w = 0.25 * Math.sin(t * 0.8) }
      if (has) { this.#new.push({ id: `hoglet ${i}`, kind: 'hedgehog', x, y: height(x, z), z, heading: o.heading, walked: (this.#gone[i] = (this.#gone[i] ?? 0) + gone), does: gone > 0.001 && !new_ ? 'walk' : 'stand', pace: dt > 0 ? gone / dt : 0, size: 0.5 }); return }
      this.#dark(`hoglet${i}`, x, z, 0.21, 0.27, o.heading, 0)
    })
    return this.#new
  }
  #gone: number[] = []
  /** When their bodies stand: what they have in their mouths or between their paws goes there. */
  after() {
    for (const [kind, b] of this.#bites) {
      let g = this.#jaws[kind]; if (!g) { if (!b.what) continue; this.#jaws[kind] = g = new THREE.Group(); this.#add(g) }
      const p = b.held ? this.#animals.held(`wild ${kind}`, g.position) : this.#animals.mouth(`wild ${kind}`, g.position); g.visible = !!p && !!b.what; g.rotation.y = this.#new.find(a => a.kind === kind)?.heading ?? 0
      this.#carry(kind, b.what, g, V0, b.size)
    }
  }
  #made(kind: Exclude<Walker, 'magpie'>) { const f = four({ fox: FOX, squirrel: SQUIRREL, mouse: MOUSE }[kind]); this.#add(f.root); return f }

  #walker(kind: Exclude<Walker, 'magpie'>, f: ReturnType<typeof four>, p: Pose, mouth: string | undefined, grey: number, t: number, size: number, ease: (k: number) => number) {
    t += kind.length * 7.3 // each kind in its own time
    const h = this.#how[kind] ??= { sit: 0, lie: 0, down: 0, aside: 0, tail: 0, curl: 0, reach: 0, run: 0, paws: 0, heading: p.heading, sink: 0, lean: 0 }, o = f.o, moves = p.does === 'walk' || p.does === 'run' || p.does === 'climb', runs = p.does === 'run' || p.does === 'climb', fox = kind === 'fox', small = !fox, to = (k: keyof Moves, v: number, fast = 6) => { h[k] += (v - h[k]) * ease(fast) }
    const sits = p.does === 'sit' || (small && (p.does === 'eat' || p.does === 'look')), look = 0.45 * Math.sin(t * 0.6) + 0.25 * Math.sin(t * 0.23 + 2)
    to('sit', sits ? (fox ? 0.62 : kind === 'mouse' ? 0.75 : 0.95) : 0, 4); to('lie', p.does === 'sleep' ? 1 : 0, 3); to('reach', moves ? o.swing * (runs ? 1.75 : 1) : 0, 10); to('run', runs ? 1 : 0, 8); to('paws', small && p.does === 'eat' ? 1.75 : small && sits ? 0.7 : 0, 6)
    to('down', p.does === 'eat' && fox ? 1.05 + 0.08 * Math.sin(t * 8) : p.does === 'dig' ? 0.75 + 0.12 * Math.sin(t * 15) : small && p.does === 'eat' ? 0.35 + 0.07 * Math.sin(t * 22) : p.does === 'sleep' ? 0.35 : p.does === 'look' || p.does === 'stand' ? -0.08 : runs ? -0.1 : 0.12, 5)
    to('sink', p.does === 'eat' && fox ? 0.17 : 0, 5); to('aside', moves || p.does === 'eat' || p.does === 'dig' ? 0 : p.does === 'sleep' ? 0.5 : look, 3)
    to('tail', fox ? (h.sit > 0.3 ? 0.12 : runs ? 0.32 : p.does === 'sleep' ? 0.22 : -0.12) : kind === 'mouse' ? 0.05 : moves ? -0.95 + 0.25 * Math.sin(p.walked * 9) : 0.1 + 0.12 * Math.max(0, Math.sin(t * 1.7)) * Math.sin(t * 14), 6); to('curl', p.does === 'sleep' ? 2.1 : sits && fox ? 1.3 : 0.18 * Math.sin(t * 1.3), 3)
    const turns = Math.atan2(Math.sin(p.heading - h.heading), Math.cos(p.heading - h.heading)); h.heading += turns * ease(runs ? 9 : 5)
    to('lean', moves && !calm.matches ? Math.max(-0.5, Math.min(0.5, turns)) : 0, 4) // into the turn, and the tail comes a little later
    // A step is as long as the leg reaches, so the paws do not slide.
    const leg = o.hip[0] * size, step = (p.walked * Math.PI) / (2 * leg * Math.sin(o.swing * (runs ? 1.75 : 1)) * (runs ? 1.9 : 1)), bob = h.reach > 0.05 ? (runs ? 0.14 * Math.sin(step + 0.6) : 0.022 * Math.sin(step * 2)) * leg : 0, l = 0.18 * size, sh = Math.sin(h.heading), ch = Math.cos(h.heading)
    const slope = p.does === 'climb' ? 0 : Math.atan2(height(p.x + sh * l, p.z + ch * l) - height(p.x - sh * l, p.z - ch * l), 2 * l), rise = (o.shoulder[1] - o.hip[1]) * Math.sin(h.sit), low = Math.max(0, h.sit < 0.02 ? 0 : fox ? rise : Math.min(rise, o.hip[0] - o.low)) * (1 - h.lie) + h.lie * (o.hip[0] - o.low)
    // Its weight goes from one side to the other with each step, and when it stands it breathes.
    const sway = runs || calm.matches ? 0 : (h.reach / o.swing) * Math.sin(step + 0.4), breath = moves || calm.matches ? 1 : 1 + 0.011 * Math.sin(t * (p.does === 'sleep' ? 1.3 : 2.6))
    f.root.position.set(p.x + ch * sway * 0.045 * leg, p.y + bob - low * size, p.z - sh * sway * 0.045 * leg); f.root.scale.set(size * breath, size * breath, size)
    f.root.rotation.set(-slope - p.pitch + (runs ? 0.13 * Math.sin(step + 2.2) : 0), h.heading, 0.035 * sway - 0.3 * h.lean, 'YXZ')
    f.u.uGait.value.set(p.does === 'dig' ? t * 15 : step, p.does === 'dig' ? 0.35 : h.reach, h.down + 0.03 * Math.abs(sway), h.aside + 0.6 * h.lean); f.u.uBody.value.set(h.sit, h.lie, h.tail + h.sit * (fox ? 0.75 : 0.95), h.curl - 0.16 * sway - 1.1 * h.lean); f.u.uMore.value.set(h.run, h.paws, h.sink, grey)
    // The mouth goes with the head.
    const a = h.down - h.sit * 0.15, [ny, nz] = o.neck, y = f.mouth.y - ny, z = f.mouth.z - nz, cy = Math.cos(a) * y - Math.sin(a) * z - h.sink, cz = Math.sin(a) * y + Math.cos(a) * z, by = ny - o.hip[0], bz = nz - o.hip[1], cs = Math.cos(-h.sit), ss = Math.sin(-h.sit), at = P.set(cz * Math.sin(h.aside), o.hip[0] + cs * by - ss * bz + cy, o.hip[1] + ss * by + cs * bz + cz * Math.cos(h.aside))
    this.#carry(kind, mouth ?? (small && p.does === 'eat' ? 'nuts' : undefined), f.root, at.clone(), fox ? 1 : kind === 'mouse' ? 0.7 : 1)
    if (p.does !== 'climb') this.#dark(kind, p.x, p.z, (fox ? 0.36 : kind === 'mouse' ? 0.09 : 0.2) * size, (fox ? 0.85 : kind === 'mouse' ? 0.17 : 0.34) * size, h.heading, Math.max(0, bob * 2))
  }

  #turn = 0; #peck = 0; #beak = new THREE.Group()
  #magpie(p: Pose | undefined, mouth: string | undefined, t: number, size: number, ease: (k: number) => number, off: (p: { x: number; z: number }) => number) {
    if (!p) { this.#pie.mesh.visible = false; this.#beak.visible = false; return }
    const flies = p.does === 'fly', land = flies ? smooth(0, 0.05, p.k) * (1 - smooth(0.96, 1, p.k)) : 0, hops = p.does === 'walk' || p.does === 'run', hop = hops ? Math.abs(Math.sin(p.walked * 9)) : 0
    this.#turn += Math.atan2(Math.sin(p.heading - this.#turn), Math.cos(p.heading - this.#turn)) * ease(6)
    this.#peck += ((p.does === 'peck' ? Math.max(0, Math.sin(t * 2.6)) * (Math.sin(t * 0.7) > -0.3 ? 1 : 0) : 0) - this.#peck) * ease(14)
    const looks = p.does === 'look' || p.does === 'sit' || p.does === 'stand' ? 0.35 * Math.sign(Math.sin(t * 0.9)) * Math.min(1, Math.abs(Math.sin(t * 0.9)) * 6) : 0, y = p.y + 0.055 * hop - (p.does === 'sleep' ? 0.03 : 0), pitch = flies ? p.pitch : 0.28 - (p.does === 'sleep' ? 0.1 : 0), b: Bird = { x: p.x, y, z: p.z, heading: this.#turn + looks * 0.5, pitch, open: land, flap: 0.15 + 0.85 * Math.sin(t * 26) * (Math.sin(t * 2.1) > -0.6 ? 1 : 0.15), peck: this.#peck }
    this.#pie.set([b], [size])
    if (!flies) this.#dark('magpie', p.x, p.z, 0.2, 0.42, this.#turn, Math.max(0, y - height(p.x, p.z)))
    if (!this.#beak.parent) this.#add(this.#beak)
    const k = MAGPIE.size * size; this.#beak.visible = off(p) < 40
    this.#beak.position.set(p.x, y, p.z); this.#beak.rotation.set(flies ? -b.pitch : 0.9 * b.peck - b.pitch, b.heading, 0, 'YXZ'); this.#beak.scale.setScalar(k)
    this.#carry('magpie', mouth, this.#beak, P.set(0, 0.162, 0.17).clone(), 0.45)
  }
  #how2 = new Map<string, { heading: number; open: number; tuck: number; head: number; roll: number; peck: number; low: number; pitch: number }>()
  /** The magpies that chose him, or that he feeds: the same shape, and all that "pets" lets one do. Each thing goes over into the next. */
  #chosen(pies: readonly Pie[], t: number, dt: number, first: boolean, off: (p: { x: number; z: number }) => number) {
    const all = pies.filter(p => off(p) < FAR.magpie).sort((a, b) => off(a) - off(b)).slice(0, PETS), size: number[] = []
    this.#pets.set(Array.from({ length: PETS }, (_, i): Posed | null => {
      const p = all[i]; if (!p) return null
      let h = this.#how2.get(p.id); const new_ = first || !h; if (!h) this.#how2.set(p.id, (h = { heading: p.heading, open: 0, tuck: 0, head: 0, roll: 0, peck: 0, low: 0, pitch: 0 }))
      const go = (k: keyof typeof h, v: number, fast: number) => { h[k] += (v - h[k]) * (new_ ? 1 : 1 - Math.exp(-dt * fast)) }, round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), own = t + seedOf(p.id), does = p.does, flies = does === 'fly', sleeps = does === 'sleep', down = sleeps || does === 'sit' || does === 'lie', held = does === 'carried', hops = does === 'walk' || does === 'run', still = calm.matches
      h.heading += round(p.heading - h.heading) * (new_ ? 1 : 1 - Math.exp(-dt * 6))
      const looks = p.him && (does === 'look' || does === 'stroked' || does === 'sit' || held) ? Math.max(-1.3, Math.min(1.3, round(Math.atan2(p.him[0] - p.x, p.him[2] - p.z) - h.heading))) : 0.7 * Math.sign(Math.sin(own * 0.9)) * Math.min(1, Math.abs(Math.sin(own * 0.9)) * 6)
      go('open', flies ? 1 : 0, 9); go('tuck', down || held ? 1 : 0, 5); go('low', down ? 0.066 : 0, 4); go('head', sleeps ? 2.55 : flies || hops || does === 'eat' ? 0 : looks, sleeps || h.head > 1.5 ? 2.5 : 8); go('roll', does === 'stroked' ? 0.07 * Math.sign(looks || 1) : 0, 3)
      go('peck', does === 'eat' ? Math.max(0, Math.sin(own * 2.6)) * (Math.sin(own * 0.7) > -0.3 ? 1 : 0) : 0, 14); go('pitch', flies ? (p.pitch ?? 0) : sleeps ? 0.04 : down || held ? 0.12 : 0.28, 6)
      const k = MAGPIE.size * p.size, hop = hops && !still ? 0.055 * p.size * Math.abs(Math.sin((p.walked / p.size) * 9)) : 0, y = p.y + hop - (h.low + (held ? 0.03 : 0)) * k + (still ? 0 : 0.0012 * k * Math.sin(own * (sleeps ? 1.4 : 2.6)) * h.tuck); size[i] = p.size
      if (!flies && !held) this.#dark(`pie${i}`, p.x, p.z, 0.2 * p.size, 0.42 * p.size, h.heading, Math.max(0, p.y + hop - height(p.x, p.z)))
      return { x: p.x + (p.cold && !still ? 0.002 * Math.sin(t * 71) : 0), y, z: p.z, heading: h.heading, pitch: h.pitch, open: h.open, flap: still ? 0.1 : 0.15 + 0.85 * Math.sin(own * 26) * (Math.sin(own * 2.1) > -0.6 ? 1 : 0.15), peck: h.peck, tuck: h.tuck, head: h.head, roll: h.roll }
    }), size)
    for (const id of this.#how2.keys()) if (!pies.some(p => p.id === id)) this.#how2.delete(id)
  }
  /** The nests, and what lies in them. */
  #nest(s: State, off: (p: { x: number; z: number }) => number) {
    const all = s.wild.beasts?.nests ?? [], here = new Set<string>()
    all.forEach((n, i) => {
      let m = this.#nests[i]
      if (!m) { this.#nests[i] = m = new THREE.Mesh(this.#nestOf, this.#wood); m.castShadow = m.receiveShadow = true; this.#add(m) }
      m.visible = off(n) < 80; m.position.set(n.x, n.y + 0.12, n.z); m.rotation.y = i * 2 + n.x
      if (off(n) < 22) n.has.forEach((o, j) => {
        here.add(o.id); let v = this.#in.get(o.id)
        if (!v) { this.#in.set(o.id, v = thing(o.id) ?? this.#item(o.id)); this.#add(v) }
        const a = j * 2.4 + 0.4, r = 0.06 + 0.12 * Math.sqrt((j + 0.4) / 7); v.position.set(n.x + Math.cos(a) * r, n.y + 0.17 + 0.004 * j, n.z + Math.sin(a) * r); v.rotation.set(0.35 * Math.sin(j * 3), a, 0.3); v.scale.setScalar(0.72)
      })
    })
    for (let i = all.length; i < this.#nests.length; i++) this.#nests[i]!.visible = false
    for (const [id, o] of this.#in) if (!here.has(id)) { o.removeFromParent(); free(o); this.#in.delete(id) }
  }
}
