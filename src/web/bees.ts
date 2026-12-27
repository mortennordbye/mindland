/** The bees as one sees them: the hole in the old oak with its combs, a hive, a swarm in a branch, and the bees that fly. What they do is in src/shared/bees.ts. The things go into one form for the graphics card with what he planted: see grows.ts. */
import * as THREE from 'three'
import { type BeeHome, type BeesShown, HOLE } from '../shared/bees.ts'
import { ground } from '../shared/land.ts'
import type { Tree } from '../shared/terrain.ts'
import { material } from './air.ts'
import type { Parts, V3 } from './parts.ts'
import { TAU, V, type P3, type Wood } from './timber.ts'
import type { Trees } from './trees.ts'

/** Half of the hole, in metres. */
const WIDE = 0.105, HIGH = 0.2
/** Where bees go in and out: the place, the side to which it opens, how large it is, and how many bees it has. seed: a number of its own. */
export type Door = { x: number; y: number; z: number; out: [number, number]; wide: number; high: number; many: number; seed: number; smoke?: number; swarm?: true }
export type BeeTree = { tree: Tree; home?: BeeHome; comb: number }

/** A form with a colour for each point. All of them need the same lists, so that they can be one. */
const paint = (o: Parts, g: THREE.BufferGeometry, own: (i: number) => V3, p?: V3, thin = 0) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2)); o.painted(g, own, p, undefined, undefined, thin) }

/** The hole: its edge that has grown over, and the dark inside with the combs. bark: see Trees.bark(). */
export function hole(o: Parts, { tree: t, home, comb }: BeeTree, bark: (turn: number, high: number, side: number) => number | undefined, skin: ReturnType<Trees['skin']>): { door: Door; inside: THREE.BufferGeometry; rim: THREE.InstancedMesh } | undefined {
  // The side of the trunk that is the most even: there the old branch was.
  let turn = t.turn, best = Infinity
  for (let i = 0; i < 12; i++) { const a = t.turn + i * 0.5236, all = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].map(([u, v]) => bark(a, HOLE + v! * HIGH * 1.2, u! * WIDE * 1.3)); if (all.some(d => d === undefined)) continue; const far = all as number[], uneven = Math.max(...far) - Math.min(...far) + 0.14 * Math.cos(a); if (uneven < best) { best = uneven; turn = a } }
  if (best === Infinity) return
  const out: [number, number] = [Math.sin(turn), Math.cos(turn)], low = ground(t.x, t.z)
  // The bark there without its cracks: a smooth bow. The hole and its edge lie on that.
  const U = [-1, -0.5, 0, 0.5, 1].map(k => k * WIDE * 1.4), V = [-1, -0.6, -0.2, 0.2, 0.6, 1].map(k => k * HIGH * 1.4), all = U.flatMap(u => V.map(v => [u, v, bark(turn, HOLE + v, u) ?? t.trunk] as const)), sum = (f: (u: number, v: number, d: number) => number) => all.reduce((n, a) => n + f(...a), 0), n = all.length
  const uu = sum(u => u * u), u4 = sum(u => u ** 4), D = sum((_u, _v, d) => d), bow = (n * sum((u, _v, d) => u * u * d) - uu * D) / (n * u4 - uu * uu), mid = (D - bow * uu) / n, tilt = sum((u, _v, d) => u * d) / uu, lean = sum((_u, v, d) => v * d) / sum((_u, v) => v * v)
  const to = (side: number, high: number, off: number): V3 => { const d = mid + tilt * side + lean * high + bow * side * side + 0.006 + off; return [t.x + out[0] * d + out[1] * side, low + HOLE + high, t.z + out[1] * d - out[0] * side] }
  // An egg that is not even: narrow above, and a little to one side.
  const edge = (a: number, k: number): [number, number] => { const s = Math.sin(a), c = Math.cos(a), w = 1 + 0.07 * Math.sin(2 * a + t.x) + 0.055 * Math.sin(3 * a + t.z) + 0.03 * Math.sin(5 * a + t.x * 3) + 0.018 * Math.sin(9 * a + t.z * 5); return [WIDE * k * c * w * (1 - 0.22 * s) + 0.02 * s * k, HIGH * k * s * w] }
  const inside = new THREE.BufferGeometry(), p: number[] = [], flat: number[] = [], side: number[] = [], index: number[] = [], R = 6, N = 28
  for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) { const [u, v] = edge((i / N) * 6.2832, r / R), q = to(u, v, 0.012 + 0.014 * (1 - (r / R) ** 4)); p.push(...q); flat.push(u, v, comb, home?.dead ? 1 : 0); side.push(out[0], out[1]) }
  for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + ((i + 1) % N), c = a + N, d = b + N; index.push(a, c, b, b, c, d) }
  inside.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); inside.setAttribute('normal', new THREE.Float32BufferAttribute(side.flatMap((_, i) => (i % 2 ? [] : [side[i]!, 0, side[i + 1]!])), 3))
  inside.setAttribute('aFlat', new THREE.Float32BufferAttribute(flat, 4)); inside.setAttribute('aOut', new THREE.Float32BufferAttribute(side, 2)); inside.setIndex(index)
  // The edge: the bark of this tree goes over a low, uneven bow and into the hole. Outside it lies on the trunk, with the same picture at the same place, so nobody sees where it begins.
  const M = 80, K = 14, v: number[] = [], c: number[] = [], uv: number[] = [], n0: number[] = [], tri: number[] = [], P = new THREE.Vector3(), mid_ = skin.on(turn, HOLE, 0)
  for (let i = 0; i < M; i++) {
    const a = (i / M) * 6.2832, wide = 1.95 + 0.3 * Math.sin(a * 2 + t.z) + 0.2 * Math.sin(a * 5 + t.x), thick = 0.024 + 0.009 * Math.sin(a * 2 + t.x) + 0.006 * Math.sin(a * 5 + t.z * 3) + 0.005 * Math.sin(a * 11 + t.x * 5)
    for (let k = 0; k < K; k++) {
      const s = k / (K - 1), [x, y] = edge(a, 0.9 + (wide - 0.9) * s ** 1.25), on = skin.on(turn, HOLE + y, x), q = on?.at ?? P.set(...to(x, y, 0)).clone(), bow = Math.sin(Math.PI * Math.min(1, s * 1.05 + 0.2)) ** 1.6 * thick * (1 - 0.75 * s), lies = 0.005 * (1 - s) - 0.006 * s ** 6
      // The first rows go in to the dark: there they stand on the smooth bow of the hole, in front of its form.
      if (s < 0.3) { const f = 1 - s / 0.3, w = to(x, y, 0.03 * (1 - 0.35 * f)); q.lerp(P.set(...w), f * f * (3 - 2 * f)) }
      q.x += out[0] * (bow + lies); q.z += out[1] * (bow + lies); q.applyMatrix4(skin.back); v.push(q.x, q.y, q.z)
      const u0 = mid_?.uv ?? [0, 0], u1 = on?.uv ?? u0; uv.push(u1[0] + Math.round(u0[0] - u1[0]), u1[1] + 0.02 * (1 - s) ** 4 * Math.sin(a * 7)); n0.push(...(on?.n ?? P.set(out[0], 0, out[1])).toArray())
      // Bare wood where bees and paws go over it, and dark where it turns in.
      const bare = Math.max(0, 1 - s / 0.34) * (0.75 + 0.25 * Math.sin(a * 9 + t.x)), dark = Math.max(0, 1 - s / 0.13), m = (from: number, to: number, k: number) => from + (to - from) * k
      const l = on?.tone ?? mid_?.tone ?? { x: 1, y: 1, z: 1 }; c.push(l.x * m(m(1, 1.3, bare), 0.3, dark), l.y * m(m(1, 0.98, bare), 0.19, dark), l.z * m(m(1, 0.72, bare), 0.12, dark))
    }
  }
  for (let i = 0; i < M; i++) for (let k = 0; k < K - 1; k++) { const a = i * K + k, b = ((i + 1) % M) * K + k; tri.push(a, a + 1, b, b, a + 1, b + 1) }
  const lip = new THREE.BufferGeometry(); lip.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); lip.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); lip.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); lip.setIndex(tri); lip.computeVertexNormals()
  // At its outer side the light falls on it as on the trunk.
  { const n = lip.attributes.normal!, N = new THREE.Vector3(); for (let j = 0; j < n.count; j++) { const s = (j % K) / (K - 1), k = Math.min(1, Math.max(0, (s - 0.35) / 0.5)); N.fromBufferAttribute(n, j).normalize().lerp(P.fromArray(n0, j * 3), k).normalize(); n.setXYZ(j, N.x, N.y, N.z) } }
  const rim = new THREE.InstancedMesh(lip, skin.material, 1); rim.setMatrixAt(0, skin.stands); rim.frustumCulled = false; rim.receiveShadow = true
  // Some wax and honey ran down over the lip long ago.
  if (comb > 0.5 && !home?.dead) for (const [u, l] of [[-0.021, 0.075], [0.024, 0.045]] as const) { const [, y] = edge(-1.57, 1.1); o.plain(new THREE.SphereGeometry(0.0075, 7, 10).scale(1, l / 0.015, 0.75), 0x8a4d10, to(u, y - l * 0.6, 0.022)) }
  if (home?.dead) dead(o, t.x + out[0] * (mid + 0.42), t.z + out[1] * (mid + 0.42), t.x)
  const at = to(0, 0, 0.05)
  return { inside, rim, door: { x: at[0], y: at[1], z: at[2], out, wide: WIDE, high: HIGH, many: home?.dead ? 0 : 1, seed: Math.abs(Math.sin(t.x * 12.9 + t.z * 78.2)) , ...(home?.smoke && { smoke: home.smoke }) } }
}
/** Dead bees on the ground. */
function dead(o: Parts, x: number, z: number, seed: number) {
  for (let i = 0; i < 46; i++) { const a = i * 2.4 + seed, r = 0.55 * Math.sqrt((i + 0.5) / 46), u = x + Math.sin(a) * r, w = z + Math.cos(a) * r, y = ground(u, w) + 0.012; o.plain(new THREE.SphereGeometry(0.0115, 6, 5).scale(1, 0.8, 1.9), i % 3 ? 0x3a220c : 0xa8701f, [u, y, w], [0.2 * Math.sin(i), a * 3, 0]) }
}
/** The colours of the plates are made in the shader: it looks a hand deep into the hole, and there the combs hang side by side. So the trunk stays whole, and it costs one flat form. */
export const deep = (time: THREE.IUniform<number>, much: THREE.IUniform<number>) => material({ side: THREE.DoubleSide, roughness: 0.75 }, {
  snow: 0, uniforms: { uBeat: time, uMuch: much },
  vhead: 'attribute vec4 aFlat;attribute vec2 aOut;varying vec4 vFlat;varying vec3 vIn;', vbody: 'vFlat=aFlat;vec3 d_=position-cameraPosition;vIn=vec3(d_.x*aOut.y-d_.z*aOut.x,d_.y,-(d_.x*aOut.x+d_.z*aOut.y));',
  head: `varying vec4 vFlat;varying vec3 vIn;uniform float uBeat,uMuch;
    float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float cell(vec2 p){p*=vec2(1.,1.1547);vec2 a=mod(p,vec2(1.,2.))-vec2(.5,1.),b=mod(p-vec2(.5,1.),vec2(1.,2.))-vec2(.5,1.);vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return max(g.x,dot(g,vec2(.5,.75)));}`,
  body: `vec3 ro=vec3(vFlat.xy,0.),rd=normalize(vIn);rd/=max(rd.z,.18);float hit=0.;vec3 q=ro;float at=0.;
    for(int i=0;i<44;i++){q=ro+rd*at;float k=floor(q.x/.043+.5),own=h1(vec2(k,3.)),mid=k*.043+.005*sin(q.y*19.+k*2.),front=.075+.06*own,len=min(1.,vFlat.z*1.25+.08)*(.25+.13*own)*(1.-.35*smoothstep(.12,.3,q.z));
      float low=.215-len+.03*smoothstep(.05,0.,q.z-front)*smoothstep(.05,0.,q.z-front),thin=.0155*sqrt(max(0.,min(1.,(q.z-front)/.012)))*sqrt(max(0.,min(1.,(q.y-low)/.014)))+.0012*sin(q.y*90.+k*3.)*sin(q.z*70.);
      if(q.z<.05&&length(q.xy/vec2(${WIDE},${HIGH}))>1.02+q.z*1.2){hit=-1.;break;}if(q.z>front&&q.y>low&&abs(q.x-mid)<thin){hit=1.+max(0.,1.-(q.z-front)/.014);break;}at+=.0062;}
    vec3 wood=mix(vec3(.085,.05,.027),vec3(.014,.008,.004),smoothstep(0.,.2,at));vec3 col=wood*(.6+.7*h1(floor(vec2(q.x*110.+3.*sin(q.y*30.),q.y*9.))));if(hit<-.5)col=mix(vec3(.21,.125,.062),vec3(.05,.028,.014),smoothstep(0.,.05,q.z))*(.8+.35*h1(floor(vec2(atan(q.y,q.x)*26.,q.z*60.))));
    if(hit>.5){float k=floor(q.x/.043+.5);vec2 c=vec2(hit>1.4?q.x*1.2+k:q.z,q.y)*165.;float w=cell(c),h=h1(floor(c*vec2(1.,.57))+k);
      vec3 gold=mix(vec3(.88,.38,.03),vec3(.98,.56,.09),h1(vec2(k,9.)));col=gold*(.42+.85*smoothstep(.33,.47,w));col=mix(col,vec3(.72,.25,.01),step(.62,h)*step(w,.38)*.75);
      col=mix(col,vec3(1.,.63,.15)*(.7+.3*w),clamp(hit-1.,0.,1.)*.45);col*=(1.-.82*smoothstep(.05,.22,at))*mix(.42,1.,smoothstep(.2,.0,q.y));if(vFlat.w>.5)col=mix(col,vec3(.11,.085,.06),.75);
      else{vec2 g=vec2(q.y*42.+k*7.3,(q.x*1.3+q.z)*46.),id=floor(g),f=fract(g)-.5;float r=h1(id+k);f+=.2*vec2(sin(uBeat*(.6+r)+r*40.),cos(uBeat*(.5+r)+r*20.));float an=r*6.28;f=vec2(f.x*cos(an)-f.y*sin(an),f.x*sin(an)+f.y*cos(an));float bee=step(r,.42)*smoothstep(.34,.26,length(f*vec2(1.,2.1)));col=mix(col,mix(vec3(.05,.028,.012),vec3(.42,.21,.05),step(.5,fract(f.x*5.+.2))),bee);}}
    float shade=smoothstep(1.02,.62,length(vFlat.xy/vec2(${WIDE},${HIGH})));col*=.3+.8*shade;diffuseColor.rgb=col;`,
})

/** A flat grey stone in the one form of these things. */
function stone(o: Parts, r: number, p: V3, seed: number) {
  const g = new THREE.SphereGeometry(r, 9, 6), a = g.attributes.position!, hue: number[] = []
  for (let i = 0; i < a.count; i++) { const x = a.getX(i) / r, y = a.getY(i) / r, z = a.getZ(i) / r, k = 1 + 0.15 * Math.sin(x * 3 + seed) * Math.cos(z * 2.3 - seed) + 0.08 * Math.sin(y * 5 + x + seed); a.setXYZ(i, x * k * r, y * k * r * 0.5, z * k * r); hue.push(0.85 + 0.3 * Math.sin(x * 7 + seed) * Math.sin(z * 6 + y * 5)) }
  g.computeVertexNormals(); paint(o, g, i => [0.62 * hue[i]!, 0.6 * hue[i]!, 0.54 * hue[i]!], p)
}
/** A hive that he stood on the ground: a basket upside down, or a hollow log. wood: what wears the pictures of bark, cut wood and string. */
export function hive(o: Parts, wood: Wood, h: BeeHome): Door {
  const y = ground(h.x, h.z), out: [number, number] = [Math.sin(h.turn), Math.cos(h.turn)], put = new THREE.Matrix4().makeRotationY(h.turn).setPosition(h.x, y, h.z), log = h.of === 'log', R = log ? 0.19 : 0.25, H = log ? 0.6 : 0.4
  o.at(put, () => { for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.6; stone(o, 0.095, [Math.sin(a) * R * 0.85, 0.02, Math.cos(a) * R * 0.85], a) } }) // it stands on stones, dry
  wood.at(put)
  /** The way in: a dark, round-topped opening on a round side, and what goes round it. r: how far the side is from the middle, at a height. */
  const way = (r: (y: number) => number, low: number, wide: number, high: number, skin: 'wood' | 'rope', c: P3, thick: number) => {
    const on = (x: number, y: number, off: number) => { const d = r(y) + off; return V(x, y, Math.sqrt(Math.max(0, d * d - x * x))) }, arch = (w: number): [number, number] => [Math.cos(w * Math.PI) * wide * (1 + 0.07 * Math.sin(w * 9 + h.x)), low + Math.sin(w * Math.PI) ** 0.75 * high * (1 + 0.06 * Math.sin(w * 13 + h.z))]
    wood.of('wood').sheet(14, 3, (u, v) => { const [x, y] = arch(1 - u); return { p: on(x * v, low + (y - low) * v, 0.004), uv: [x, y], c: [0.016, 0.01, 0.006] } })
    wood.of(skin).tube(Array.from({ length: 13 }, (_, i) => { const [x, y] = arch(i / 12); return on(x * 1.06, y + 0.004, 0) }), (_t, w) => thick * (1 + 0.2 * Math.sin(w * 17 + h.x)), 5, c, { long: 6 })
  }
  if (log) {
    const F = 0.06, r = (k: number, a: number) => R * (1.06 - 0.09 * k + 0.05 * Math.sin(a * 2 + 1.3 + k) + 0.035 * Math.sin(a * 3 - 2 * k) + 0.028 * Math.sin(a * 7 + 4 * k) + 0.02 * Math.sin(a * 13 + 9 * k))
    // The bark, a little wider at the foot, and at the top the cut with its rings. In front it is even, for the way in.
    const side = (k: number, a: number) => { const front = Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.42) ** 2) - ((k - 0.12) / 0.2) ** 2); return r(k, a) * (1 - front) + R * 1.03 * front }, top = (a: number) => F + H + 0.018 * Math.sin(a + 0.5)
    wood.of('bark').sheet(36, 11, (u, v) => { const a = u * TAU, d = side(v, a); return { p: V(Math.sin(a) * d, F + (top(a) - F) * v, Math.cos(a) * d), uv: [u * 3, v * 1.15], c: v < 0.08 ? [0.62, 0.6, 0.58] : [1.15 + 0.12 * Math.sin(a * 3), 1.08, 1] } }, true)
    wood.of('end').sheet(36, 2, (u, v) => { const a = u * TAU, d = side(1, a) * (1 - v); return { p: V(Math.sin(a) * d, top(a) - 0.004 * v, Math.cos(a) * d), uv: [0.5 + 0.48 * (1 - v) * Math.sin(a), 0.5 + 0.48 * (1 - v) * Math.cos(a)], c: [1.1, 1.05, 0.95] } }, true)
    way(() => R * 1.03, F + 0.02, 0.055, 0.075, 'wood', [1.5, 1.2, 0.86], 0.0095)
    // The roof: a slab that was split from a log. Its bark is up, its pale side lies on the cut, and a stone holds it.
    wood.at(put.clone().multiply(new THREE.Matrix4().makeRotationX(0.1).setPosition(0.01, F + H + 0.012, 0.02)))
    const L = 0.3, W = 0.245, edgeOf = (x: number, e: number) => W * (1 + 0.05 * Math.sin(x * 14 + e * 2) + 0.03 * Math.sin(x * 37 + e)), slab = (x: number, w: number) => { const z = Math.cos(w * Math.PI), b = edgeOf(x, Math.sign(z)); return V(x + 0.012 * Math.sin(w * 9), 0.012 + 0.085 * Math.sin(w * Math.PI) ** 0.7 * (1 + 0.08 * Math.sin(x * 21 + w * 5)) + 0.01 * Math.sin(x * 5), z * b) }
    wood.of('bark').sheet(12, 12, (u, v) => ({ p: slab((v * 2 - 1) * L, 1 - u), uv: [u * 2, v * 1.2], c: [1.2, 1.12, 1.02] }))
    wood.of('wood').sheet(4, 8, (u, v) => { const x = (v * 2 - 1) * L, e = 1 - u * 2; return { p: V(x, 0.01 * Math.sin(x * 5), -e * edgeOf(x, -Math.sign(e))), uv: [u, v], c: [1.35, 1.12, 0.84] } })
    for (const e of [-1, 1]) wood.of('wood').sheet(12, 1, (u, v) => { const w = e > 0 ? u : 1 - u, q = slab(e * L, w); return { p: V(q.x, v ? q.y : 0.01 * Math.sin(e * L * 5), q.z), uv: [u, v * 0.2], c: [1.5, 1.25, 0.92] } })
    o.at(put, () => stone(o, 0.09, [0.03, F + H + 0.135, 0.02], h.x))
  } else {
    // Straw in one long roll that goes up and round, each turn bound to the one below. It is closed, and it stands upside down.
    const N = 13, S = 40, V_ = N * 4, r = (t: number) => R * Math.cos(Math.min(1, t) * 1.5) ** 0.78, high = (t: number) => 0.05 + H * Math.sin(Math.min(1, t) * 1.5) * 1.02
    wood.of('rope').sheet(S, V_, (u, v) => {
      const a = (u + 0.5) * TAU, turns = v * N + (v < 0.999 ? u : 0) * Math.min(1, v * N, (1 - v) * N), roll = Math.abs(Math.sin(turns * Math.PI)) ** 0.55, bound = Math.max(0, Math.cos((u * 20 + Math.floor(turns) * 0.5) * TAU)) ** 3, d = Math.max(0, r(v) + (0.017 * roll - 0.012 - 0.0025 * bound * roll) * Math.min(1, r(v) / 0.05)), dark = 0.28 + 0.72 * roll, k = dark * (0.9 + 0.14 * Math.sin(Math.floor(turns) * 2.4 + a) + 0.1 * Math.sin(a * 11 + turns * 3))
      return { p: V(Math.sin(a) * d, high(v) + 0.004 * roll, Math.cos(a) * d), uv: [v * N * 0.5, u * 9], c: bound > 0.4 ? [1.35 * k, 0.95 * k, 0.52 * k] : [2.15 * k, 1.6 * k, 0.82 * k] }
    }, true)
    way(y => r(Math.asin(Math.min(1, Math.max(0, (y - 0.05) / H / 1.02))) / 1.5) + 0.006, 0.055, 0.05, 0.055, 'rope', [1.7, 1.25, 0.65], 0.009)
  }
  if (h.dead) dead(o, h.x + out[0] * 0.5, h.z + out[1] * 0.5, h.x)
  const off = R + 0.03
  return { x: h.x + out[0] * off, y: y + (log ? 0.12 : 0.085), z: h.z + out[1] * off, out, wide: 0.05, high: 0.03, many: h.dead || h.empty ? 0 : 0.7, seed: Math.abs(Math.sin(h.x * 7.1 + h.z * 3.7)), ...(h.smoke && { smoke: h.smoke }) }
}

/** A swarm: hundreds of bees that hold each other under a branch, and the branch, from the nearest tree. */
export function swarm(o: Parts, w: NonNullable<BeesShown['swarm']>, tree: Tree | undefined): Door {
  const y = ground(w.x, w.z) + w.y, L = 0.46, W = 0.15
  if (tree) {
    const a: V3 = [tree.x, y + 0.5, tree.z], d = Math.hypot(w.x - tree.x, w.z - tree.z) || 1, e = [(w.x - tree.x) / d, (w.z - tree.z) / d] as const, b: V3 = [w.x + e[0] * 0.55, y + 0.07, w.z + e[1] * 0.55]
    const line = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3((a[0] + w.x) / 2, y + 0.38, (a[2] + w.z) / 2), new THREE.Vector3(w.x, y + 0.13, w.z), new THREE.Vector3(...b)]), g = new THREE.TubeGeometry(line, 18, 0.03, 7), p = g.attributes.position!, P = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 8) / 18, m = line.getPoint(t); P.fromBufferAttribute(p, i).sub(m).multiplyScalar(1.7 - 1.45 * t).add(m); p.setXYZ(i, P.x, P.y, P.z) }
    g.computeVertexNormals(); o.plain(g, 0x4a3927)
    for (let i = 0; i < 60; i++) { const t = 0.5 + 0.5 * (i / 60), m = line.getPoint(t), s = i * 2.4, r = 0.1 + 0.05 * o.rnd(); leaf(o, [m.x, m.y, m.z], [m.x + Math.sin(s) * r, m.y + 0.13 * (o.rnd() - 0.4), m.z + Math.cos(s) * r], 0.062, i % 3 ? [0.17, 0.3, 0.06] : [0.22, 0.36, 0.08], 0.03) }
  }
  const g = new THREE.SphereGeometry(1, 48, 50), p = g.attributes.position!, dark: number[] = []
  for (let i = 0; i < p.count; i++) {
    const v = 0.5 - p.getY(i) / 2, a = Math.atan2(p.getX(i), p.getZ(i)), r = W * bulge(v) * (1 + 0.1 * Math.sin(a * 2 + v * 7) + 0.05 * Math.sin(a * 5 - v * 13)), bee = Math.sin(a * 15 + 3 * Math.sin(v * 31)) * Math.sin(v * 66 + 2 * Math.sin(a * 6)), k = 1 + 0.07 * bee
    p.setXYZ(i, Math.sin(a) * r * k, 0.09 - v * L, Math.cos(a) * r * k); dark.push(bee)
  }
  g.computeVertexNormals(); paint(o, g, i => { const b = dark[i]!, k = 0.55 + 0.45 * b; return b > 0.25 ? [0.62 * k, 0.34 * k, 0.085 * k] : [0.13 + 0.14 * k, 0.07 + 0.07 * k, 0.022 + 0.018 * k] }, [w.x, y, w.z])
  return { x: w.x, y: y - 0.12, z: w.z, out: [0, 1], wide: 0.17, high: 0.2, many: 1, seed: Math.abs(Math.sin(w.x * 5.3)), swarm: true }
}
/** How wide a swarm is from its top, 0, to its end, 1: round above, and it gets thin below. */
export const bulge = (v: number) => Math.sqrt(Math.max(0, 1 - (1 - 2 * v ** 0.72) ** 2)) * (1.12 - 0.42 * v)
/** One leaf with a fold in the middle, that one sees from both sides. */
export function leaf(o: Parts, a: V3, b: V3, wide: number, colour: V3, drop = 0, roll = 0, plain = false) {
  // plain: two faces, for the many leaves of a tree.
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), along = B.clone().sub(A), side = new THREE.Vector3(-along.z, 0, along.x).normalize().multiplyScalar(wide / 2).applyAxisAngle(along.clone().normalize(), roll), up = side.clone().cross(along).normalize().multiplyScalar(-wide * 0.18), v: number[] = [], c: V3[] = []
  const at = (t: number, s: number) => A.clone().addScaledVector(along, t).addScaledVector(side, s * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.8 * 1.25).addScaledVector(up, Math.abs(s)).add(new THREE.Vector3(0, -drop * t * t, 0)), T = [0, 0.3, 0.65, 1]
  if (plain) for (const s of [-1, 1]) { const q = [at(0, 0), at(0.45, s), at(1, 0)]; for (const j of s > 0 ? [0, 2, 1] : [0, 1, 2]) { v.push(q[j]!.x, q[j]!.y, q[j]!.z); const l = j === 1 ? 0.95 : 1.15; c.push([colour[0] * l, colour[1] * l, colour[2] * l]) } }
  else for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const q = [at(T[i]!, 0), at(T[i + 1]!, 0), at(T[i + 1]!, s), at(T[i]!, s)], f = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (let k = 0; k < 6; k++) { const j = f[k]!, m = q[j]!; v.push(m.x, m.y, m.z); const l = (j === 0 || j === 1 ? 1.25 : 0.9); c.push([colour[0] * l, colour[1] * l, colour[2] * l]) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals()
  // Light goes round in a crown and through a leaf: the side that looks down is not black.
  const n = g.attributes.normal!; for (let i = 0; i < n.count; i++) { const [x, y, z] = [n.getX(i) * 0.6, Math.abs(n.getY(i)) * 0.5 + 0.5, n.getZ(i) * 0.6], l = Math.hypot(x, y, z); n.setXYZ(i, x / l, y / l, z / l) }
  paint(o, g, i => c[i]!, undefined, 0.8) // thin: the sun shines through, and it does not mirror the sky
}
/** One bee near by: wings, a striped body and fur on its back. 1 is its length. */
export function bee(): THREE.BufferGeometry {
  const all: { g: THREE.BufferGeometry; c: (x: number, y: number, z: number) => V3 }[] = [
    { g: new THREE.SphereGeometry(0.17, 8, 6).scale(1, 0.95, 1.05).translate(0, 0.02, 0.12), c: () => [0.30, 0.19, 0.07] },
    { g: new THREE.SphereGeometry(0.17, 10, 10).rotateX(Math.PI / 2).scale(1, 0.92, 1.75).translate(0, -0.02, -0.24), c: (_x, _y, z) => (Math.sin(z * 42) > 0.1 ? [0.55, 0.32, 0.07] : [0.05, 0.03, 0.015]) },
    { g: new THREE.SphereGeometry(0.105, 7, 5).translate(0, 0, 0.34), c: () => [0.06, 0.04, 0.02] },
    ...[-1, 1].map(s => ({ g: new THREE.CircleGeometry(0.22, 8).scale(0.42, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.2).rotateY(s * 0.62).translate(s * 0.05, 0.17, 0.12), c: (): V3 => [0.62, 0.6, 0.54] })),
  ]
  const p: number[] = [], n: number[] = [], c: number[] = []
  for (const { g, c: hue } of all) { const f = g.toNonIndexed(), q = f.attributes.position!; p.push(...q.array); n.push(...f.attributes.normal!.array); for (let i = 0; i < q.count; i++) c.push(...hue(q.getX(i), q.getY(i), q.getZ(i))) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g
}
