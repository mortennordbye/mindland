/**
 * The bodies of the animals: they are read from assets/animals when one of a kind comes near, and drawn here with hair, feathers or spines. How they move is in gait.ts, and where they are is said by who calls.
 * All animals of a kind are one drawing call, with all layers of their hair: each copy of the body knows which animal and which layer it is, and the bones of all animals lie in one picture that the graphics card reads.
 */
import * as THREE from 'three'
import { height } from '../shared/land.ts'
import { air, material, NO_MIRROR } from './air.ts'
import { Gait, type Bone, type Does, type V3 } from './gait.ts'
import { hairTexture } from './raccoon.ts'

/** The kinds that have a file. */
export const MODELS = ['dog', 'cat', 'hen', 'pig', 'cow', 'horse', 'fox', 'squirrel', 'mouse', 'hedgehog'] as const
export type Model = (typeof MODELS)[number]
/** One animal, as it is now. id: always the same for the same one. size: 1 is grown up. grey, thin: 0 to 1. him: what it looks at. pace: metres each second. */
export type Animal = { id: string; kind: Model; look?: number; size: number; grey?: number; thin?: number; cold?: boolean; x: number; y: number; z: number; heading: number; pitch?: number; walked: number; pace?: number; does: Does; him?: V3 }
/** The files are made in the size of their makers. So much larger or smaller they stand here, by BODY in shared/pets.ts. */
export const UNIT: Record<Model, number> = { dog: 0.98, cat: 0.8, hen: 0.98, pig: 0.87, cow: 0.82, horse: 0.92, fox: 0.88, squirrel: 1.23, mouse: 1.05, hedgehog: 1.14 }
/** So far away it is still drawn, in metres. */
const FAR: Record<Model, number> = { dog: 110, cat: 70, hen: 60, pig: 120, cow: 180, horse: 190, fox: 80, squirrel: 42, mouse: 22, hedgehog: 45 }
const LARGE = new Set<Model>(['cow', 'horse', 'pig', 'dog'])

type Head = { kind: Model; low: V3; span: number; most: number; looks: number; eye: [pupil: number, slit: number]; hair: number; thin?: 1; flat?: number; feather?: 1; spines?: 1; strands?: 1; skin?: number[]; bones: Bone[]; belly: number; wide: number; levels: [points: number, triangles: number][] }
type Level = { n: number; pos: Float32Array; nor: Int8Array; comb: Int8Array; fur: Uint8Array; bone: Uint8Array; much: Uint8Array; looks: Uint8Array[]; idx: Uint16Array | Uint32Array; uv?: Uint16Array; ball?: Float32Array }
/** The file as numbers. tools/animals/make.py writes it. */
export function readAnimal(file: ArrayBuffer): { head: Head; levels: Level[]; skins: Uint8Array<ArrayBuffer>[] } {
  const long = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Head, from = new Uint8Array(file); let at = 4 + long
  const bytes = <T extends Int8Array | Uint8Array>(to: T, n: number, columns: number, first = 0, step = columns) => { for (let c = 0; c < columns; c++) for (let i = 0, v = 0, o = first + c; i < n; i++, o += step) to[o] = v = (v + from[at++]!) & 255; return to }
  const words = (to: Uint16Array, n: number, columns: number) => { for (let c = 0; c < columns; c++, at += n * 2) for (let i = 0, v = 0, o = c; i < n; i++, o += columns) { const d = from[at + i]! | (from[at + n + i]! << 8); to[o] = v = (v + ((d >>> 1) ^ -(d & 1))) & 65535 } return to }
  const levels = head.levels.map(([n, tris], level): Level => {
    const raw = words(new Uint16Array(n * 3), n, 3), nor = bytes(new Int8Array(n * 3), n, 3), comb = bytes(new Int8Array(n * 3), n, 3), fur = bytes(new Uint8Array(n * 4), n, 4), bone = bytes(new Uint8Array(n * 4), n, 4), much = bytes(new Uint8Array(n * 4), n, 4), looks = Array.from({ length: head.looks }, () => bytes(new Uint8Array(n * 3), n, 3))
    return { n, pos: Float32Array.from(raw, (v, i) => head.low[i % 3]! + (v / 65535) * head.span), nor, comb, fur, bone, much, looks, idx: words(new Uint16Array(tris * 3), tris * 3, 1), ...(head.skin && !level && { uv: words(new Uint16Array(n * 2), n, 2) }) }
  })
  const skins = (head.skin ?? []).map(n => from.slice(at, (at += n))); if (at !== from.length) throw new Error(`it has ${from.length} bytes and not ${at}`) // else it would be a torn body
  return { head, levels, skins }
}

const smooth = THREE.MathUtils.smoothstep, FEATHER = 250, SPINE = 244 /* and 238 is a strand of long hair */ // in the place of "how much it shines": 255 is an eye
/** Points spread evenly over the skin, each on a triangle. */
function* spread(l: Level, n: number, rnd: () => number) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), sums: number[] = []; let sum = 0
  for (let i = 0; i < l.idx.length; i += 3) { a.fromArray(l.pos, l.idx[i]! * 3); b.fromArray(l.pos, l.idx[i + 1]! * 3).sub(a); c.fromArray(l.pos, l.idx[i + 2]! * 3).sub(a); sum += b.cross(c).length(); sums.push(sum) }
  for (let k = 0; k < n; k++) {
    const want = ((k + rnd()) / n) * sum; let lo = 0, hi = sums.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m]! < want) lo = m + 1; else hi = m }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v } const [p, q, r] = [l.idx[lo * 3]!, l.idx[lo * 3 + 1]!, l.idx[lo * 3 + 2]!], w = [1 - u - v, u, v], mix = (from: ArrayLike<number>) => new THREE.Vector3(...[0, 1, 2].map(e => from[p * 3 + e]! * w[0]! + from[q * 3 + e]! * w[1]! + from[r * 3 + e]! * w[2]!) as [number, number, number])
    yield { i: w[0]! > w[1]! ? (w[0]! > w[2]! ? p : r) : w[1]! > w[2]! ? q : r, p: mix(l.pos), n: mix(l.nor).normalize(), c: mix(l.comb).normalize() }
  }
}
/** More points and triangles on a level: small cards that each hang on one point of the skin, with its bones and its colours. */
class Grown {
  pos: number[] = []; nor: number[] = []; comb: number[] = []; fur: number[] = []; from: number[] = []; tint: number[] = []; idx: number[] = []; ball: number[] = []
  readonly l: Level
  constructor(l: Level) { this.l = l }
  put(i: number, p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, what: number, tint: number, ball?: THREE.Vector3) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x * 127, n.y * 127, n.z * 127); this.comb.push(u * 127, v * 127, 0); this.fur.push(0, what, 0, 0); this.from.push(i); this.tint.push(tint); if (ball) this.ball.push(ball.x, ball.y, ball.z); return this.l.n + this.from.length - 1 }
  done(): Level {
    const l = this.l, more = this.from, n = l.n + more.length, join = <T extends Uint8Array | Int8Array>(a: T, b: number[]) => { const o = new (a.constructor as new (n: number) => T)(a.length + b.length); o.set(a); o.set(b, a.length); return o }, take = (a: Uint8Array) => join(a, more.flatMap(i => [...a.subarray(i * 4, i * 4 + 4)])), pos = new Float32Array(n * 3), idx = new Uint32Array(l.idx.length + this.idx.length)
    pos.set(l.pos); pos.set(this.pos, l.pos.length); idx.set(l.idx); idx.set(this.idx, l.idx.length)
    return { n, pos, nor: join(l.nor, this.nor), comb: join(l.comb, this.comb), fur: join(l.fur, this.fur), bone: take(l.bone), much: take(l.much), looks: l.looks.map(a => join(a, more.flatMap((i, k) => [0, 1, 2].map(e => Math.min(255, a[i * 3 + e]! * this.tint[k]!))))), idx, ...(l.ball && { ball: Float32Array.from([...l.ball, ...this.ball]) }) }
  }
}
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** The feathers of a hen lie over each other as tiles do: long and thin at the neck, broad on the wing, and long ones in the tail. big: few large ones do the work of many. They differ less from each other and the tail stays as long, so that from far it is the same hen. */
function feathers(l: Level, n: number, big: number): Level {
  const g = new Grown(l), rnd = dice(7), rr = (a: number, b: number) => a + (b - a) * rnd(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), W = new THREE.Vector3()
  for (const s of spread(l, n, rnd)) {
    if (l.fur[s.i * 4]! < 128) continue
    const { x, y, z } = s.p, neck = smooth(y, 0.235, 0.29) * smooth(z, -0.01, 0.05), tail = smooth(-z, 0.075, 0.11) * smooth(y, 0.185, 0.23), wing = smooth(Math.abs(x), 0.05, 0.066) * smooth(y, 0.14, 0.165) * smooth(-z, -0.09, -0.05) * (1 - neck) * (1 - tail), head = smooth(y, 0.34, 0.365)
    const long = big * (0.024 + 0.012 * wing + (0.03 * tail) / big ** 1.5 + 0.008 * neck * (1 - head) - 0.004 * smooth(0.15 - y, 0, 0.05)) * (1 - 0.55 * head) * rr(0.85, 1.15), wide = long * (0.72 - 0.36 * neck - 0.3 * tail + 0.08 * wing)
    Y.copy(s.c).addScaledVector(s.n, 0.1 + rr(0, 0.05) + 0.08 * tail).addScaledVector(W.set(rr(-1, 1), rr(-1, 1), rr(-1, 1)), 0.07).normalize(); X.crossVectors(Y, s.n).normalize(); Z.crossVectors(X, Y).multiplyScalar(Math.sign(Z.dot(s.n)) || 1); if (Z.dot(s.n) < 0) Z.negate()
    const tint = 1 + (rr(0.88, 1.1) * (rnd() < 0.12 + 0.2 * neck ? 0.72 : 1) - 1) / big ** 1.5, N = s.n.clone().multiplyScalar(0.75).add(Z.clone().multiplyScalar(0.4)).normalize(), o: number[] = []
    for (const v of [0, 0.5, 1]) for (const u of [-1, 0, 1]) o.push(g.put(s.i, s.p.clone().addScaledVector(X, u * wide * 0.5).addScaledVector(Y, v * long).addScaledVector(Z, 0.0012 + 0.09 * long * Math.sin(v * 2.4) - 0.1 * wide * u * u), W.copy(N).addScaledVector(X, u * 0.45).normalize(), u, v, FEATHER, tint * (v === 0 ? 0.62 : 1)))
    for (const r of [0, 3]) for (const q of [0, 1]) g.idx.push(o[r + q]!, o[r + q + 1]!, o[r + q + 4]!, o[r + q]!, o[r + q + 4]!, o[r + q + 3]!)
  }
  return g.done()
}
/** The spines of a hedgehog: in tufts that lie a little across each other. ball: where each one is when it has rolled up. */
function spines(l: Level, n: number, thick: number, eye: V3): Level {
  const C = new THREE.Vector3(0, 0.082, 0.07), R = 0.062, ball = new Float32Array(l.n * 3), P = new THREE.Vector3()
  // The skin goes onto the ball, and what is bare goes into its middle.
  for (let i = 0; i < l.n; i++) { P.fromArray(l.pos, i * 3).sub(C); const bare = l.pos[i * 3 + 2]! > eye[2] - 0.045 || l.pos[i * 3 + 1]! < 0.03; P.normalize().multiplyScalar(bare ? 0.01 : R).add(C).toArray(ball, i * 3) }
  const g = new Grown({ ...l, ball }), rnd = dice(5), rr = (a: number, b: number) => a + (b - a) * rnd(), Y = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(); let k = 0
  for (const s of spread(l, n, rnd)) {
    const { x, y, z } = s.p, edge = Math.min(smooth(eye[2] - 0.006 - z - 0.5 * Math.max(0, 0.125 - y), 0, 0.02), smooth(y + 0.012 * Math.sin(z * 60), 0.05, 0.072)), ear = Math.hypot(Math.abs(x) - 0.038, y - 0.122, z - 0.158) < 0.008
    if (s.n.y < -0.6 || rnd() > edge || ear) continue
    const t = Math.floor(x * 55) * 7.1 + Math.floor(y * 55) * 3.7 + Math.floor(z * 55) * 5.3, e = Math.min(smooth(eye[2] - z, 0.02, 0.085), smooth(y, 0.045, 0.095)), long = rr(0.018, 0.025) * (0.42 + 0.58 * e); W.set(Math.sin(t), 0.4 * Math.sin(t * 1.7), Math.cos(t * 1.3)).multiplyScalar(0.3)
    Y.copy(s.n).addScaledVector(s.c, 1.05 - 0.35 * e).add(W).add(U.set(rr(-1, 1), rr(-0.6, 1), rr(-1, 1)).multiplyScalar(0.2)).normalize(); const r = 0.00085 * thick * (0.7 + 0.3 * e), tint = rr(0.75, 1.15)
    const yb = 1 - 1.96 * ((k + 0.5) / (n * 0.62)) % 2, a = k++ * 2.39996, rb = Math.sqrt(Math.max(0, 1 - yb * yb)), B = new THREE.Vector3(Math.cos(a) * rb, yb, Math.sin(a) * rb), BY = B.clone().add(W.clone().multiplyScalar(1.6)).normalize()
    const cone = (at: THREE.Vector3, up: THREE.Vector3, q: number, v: number) => { U.set(0, 1, 0.3).cross(up).normalize(); V.crossVectors(up, U); return at.clone().addScaledVector(up, long * v).addScaledVector(U, Math.cos(q * 2.094) * r * (1 - v)).addScaledVector(V, Math.sin(q * 2.094) * r * (1 - v)) }, on = B.clone().multiplyScalar(R).add(C)
    const o = [0, 1, 2].map(q => { const b = cone(on, BY, q, 0), p = cone(s.p, Y, q, 0); return g.put(s.i, p, W.copy(p).sub(s.p).normalize().addScaledVector(s.n, 0.8).normalize(), 0, 0, SPINE, tint, b) }), tip = g.put(s.i, cone(s.p, Y, 0, 1), s.n, 0, 1, SPINE, tint, cone(on, BY, 0, 1))
    for (const q of [0, 1, 2]) g.idx.push(o[q]!, o[(q + 1) % 3]!, tip)
  }
  return g.done()
}

const ROWS = 40, WIDE = 128, TELLS = 120, COPIES = 420, ACROSS = 1024
/** The bones of all animals, twelve numbers each. The last dots of a row say how that animal looks: which coat, how grey, how thin, how open its eyes are; and how far it is rolled up. */
const bones = new Float32Array(ROWS * WIDE * 4)
const SKIN = `uniform highp sampler2D uBones;uniform sampler2D uCoat;uniform float uMost,uRow;attribute vec4 aFur,aBone,aMuch;attribute vec3 aComb;attribute vec4 aOne;
  varying vec3 vAt,vCoat,vWay;varying vec4 vWhat;flat varying vec4 vOne,vTell;
  mat4 boneAt(float i){ivec2 p=ivec2(int(i*255.+.5)*3,int(aOne.x));vec4 a=texelFetch(uBones,p,0),b=texelFetch(uBones,p+ivec2(1,0),0),c=texelFetch(uBones,p+ivec2(2,0),0);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}
  mat4 skin(){mat4 m=boneAt(aBone.x)*aMuch.x;if(aMuch.y>0.)m+=boneAt(aBone.y)*aMuch.y;if(aMuch.z>0.)m+=boneAt(aBone.z)*aMuch.z;if(aMuch.w>0.)m+=boneAt(aBone.w)*aMuch.w;return m;}\n`
const PLACE = (ball: boolean) => `mat4 sk=skin();${ball ? 'attribute_ball' : ''}`.replace('attribute_ball', 'float roll=texelFetch(uBones,ivec2(TELLS+1,int(aOne.x)),0).x;')
/** The pictures of the skin, one for each look, as one stack on the graphics card. */
async function stack(skins: Uint8Array<ArrayBuffer>[], most: number) {
  const all = await Promise.all(skins.map(b => createImageBitmap(new Blob([b], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))), W = Math.min(most, all[0]!.width), c = new OffscreenCanvas(W, W).getContext('2d', { willReadFrequently: true })!, dots = new Uint8Array(W * W * 4 * all.length)
  all.forEach((b, i) => { c.drawImage(b, 0, 0, W, W); dots.set(c.getImageData(0, 0, W, W).data, i * W * W * 4); b.close() })
  return Object.assign(new THREE.DataArrayTexture(dots, W, W, all.length), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })
}
/** The coat. aOne: which animal, which layer (1 is the tips of the hair, 0 the skin, -1 all in one), how large the pattern of the hair is, how much of the hairs is left. */
function coat(h: Head, map: THREE.Texture, rows: number, bone: THREE.IUniform, cards: boolean, painted?: THREE.Texture) {
  const ball = !!h.spines, f = (v = 0) => v.toFixed(5)
  const skin = SKIN + (ball ? 'attribute vec3 aBall;' : '') + (painted ? 'attribute vec2 aSkin;varying vec2 vSkin;' : ''), place = PLACE(ball).replaceAll('TELLS', String(TELLS))
  const uniforms = { uHair: { value: hairTexture() }, uBones: bone, uCoat: { value: map }, uMost: { value: h.most }, uRow: { value: rows }, ...(painted && { uSkin: { value: painted } }) }
  const m = material({ roughness: 0.85, side: cards ? THREE.DoubleSide : THREE.FrontSide }, {
    snow: 0, // they shake it off
    uniforms, vhead: skin,
    vbody: `{${place}vOne=aOne;ivec2 tp=ivec2(${TELLS},int(aOne.x));vTell=texelFetch(uBones,tp,0);vWhat=vec4(aFur.x*uMost,aFur.yzw);vAt=position;vWay=aComb;${painted ? 'vSkin=aSkin;' : ''}
      int id=gl_VertexID;vCoat=texelFetch(uCoat,ivec2(id&${ACROSS - 1},(id>>10)+int(vTell.x)*int(uRow)),0).rgb;vCoat*=vCoat;
      float l=aOne.y<0.?.5:aOne.y;vec3 n=normal;transformed+=(aOne.y<0.?n:normalize(n+aComb*(.35+1.25*l)))*vWhat.x*l*step(aFur.y,.97);
      transformed-=n*vTell.z*aFur.z*${f(h.wide * 0.1)}*(1.+.4*sin(position.z*${f(TAU_RIBS / h.wide)}));
      mat4 ma=sk;vec3 w=(ma*vec4(transformed,1.)).xyz,wn=mat3(ma)*n;${ball ? `if(roll>.001){mat4 mb=boneAt(0.);vec3 bn=normalize(aBall-vec3(0.,.082,.07));w=mix(w,(mb*vec4(aBall+vec3(0.,.012,0.)*roll,1.)).xyz,roll);wn=mix(wn,mat3(mb)*bn,roll);if(aFur.y>.99)w=mix(w,(mb*vec4(0.,.08,.07,1.)).xyz,roll);}` : ''}
      transformed=w;vNormal=normalize(normalMatrix*wn);}`,
    head: `uniform mediump sampler3D uHair;varying vec3 vAt,vCoat,vWay;varying vec4 vWhat;flat varying vec4 vOne,vTell;${painted ? 'uniform mediump sampler2DArray uSkin;varying vec2 vSkin;' : ''}`,
    body: `float shine=0.;vec3 coat_=vCoat;${painted ? 'vec3 dot_=texture(uSkin,vec3(vSkin,vTell.x)).rgb;if(vWhat.y<.92)coat_=dot_*dot_;' : ''}float old_=vTell.y*vWhat.w*vWhat.w*(1.-smoothstep(.2,.5,vWhat.y));if(old_>0.)coat_=mix(coat_,vec3(dot(coat_,vec3(.3,.6,.1))*.5+.3),old_*(.3+.6*smoothstep(.25,.75,texture(uHair,vAt*${f(0.03 / h.hair)}).g)));diffuseColor.rgb*=coat_; // pale hairs between the others, and none on its nose

      if(vWhat.y>.99){vec2 e=vWay.xy*1.16;float r=length(e),lid=mix(-1.05,.72,vTell.w);if(vOne.y>0.)discard;
        vec3 iris=vCoat*(1.3-.75*smoothstep(.15,.8,r))*(.85+.3*texture(uHair,vec3(atan(e.y,e.x)*2.,r*.4,.3)).g);float pu=length(e*vec2(${h.eye[1] ? '1.9,.75' : '1.,1.'}))/${f(h.eye[0] * 0.8)};
        vec3 c=mix(vec3(.004,.003,.003),iris,smoothstep(.9,1.08,pu));c=mix(c,vec3(.006,.004,.004),smoothstep(.74,.84,r));c+=vec3(.75,.8,.85)*smoothstep(.13,.05,length(e-vec2(-.24,.34)));
        float shut=smoothstep(lid-.05,lid+.03,e.y+.12*e.x*e.x);diffuseColor.rgb=mix(c,mix(vec3(.006,.005,.004),vec3(.026,.019,.015),smoothstep(.0,.16,e.y+.42-.3*e.x*e.x)),shut);shine=1.-shut;}
      else if(vWhat.y>.97){if(vOne.y>0.)discard;float u=vWay.x,v=vWay.y,w=.98*pow(max(0.,1.-v),.42)*smoothstep(-.25,.18,v);if(abs(u)>w)discard;float barb=sin((v*1.1-abs(u)*.55)*70.);
        diffuseColor.rgb*=(.74+.34*smoothstep(.0,.5,v)-.3*smoothstep(.72,1.,abs(u)/max(w,.01)))*(1.+.09*barb*vOne.w)+.12*smoothstep(.07,.02,abs(u))*(1.-v)*vCoat;}
      else if(vWhat.y>.94){if(vOne.y>0.)discard;float v=vWay.y*6.;diffuseColor.rgb=vTintOf(v)*(.55+.45*smoothstep(0.,.25,vWay.y));}
      else if(vWhat.y>.92){if(vOne.y>0.)discard;float u=vWay.x,v=vWay.y,hair=texture(uHair,vec3(u*.42+vWay.z*3.,v*.1+vWay.z,vWay.z*5.)).g,fine=texture(uHair,vec3(u*1.5,v*.12,vWay.z*7.)).g;
        if(hair*.6+fine*.4<smoothstep(.45,1.05,abs(u))*.6+smoothstep(.62,1.02,v)*.6-.1)discard;diffuseColor.rgb*=(.55+.6*fine+.35*hair)*mix(.75,1.1,smoothstep(0.,.3,v));shine=.32;}
      else{shine=vWhat.y*.9;
        if(vOne.y>0.){if(vWhat.x<${f(h.most * 0.03)})discard;vec3 hair=texture(uHair,vAt*${f(0.1 / h.hair)}/vOne.z).rgb;float tuft=texture(uHair,vAt*${f(0.016 / h.hair)}).g,top=(.45+.55*hair.g)*(.72+.28*tuft);
          if(vOne.y>top||hair.r*1.275>${h.thin ? '.34' : '.7'}*(1.-.74*vOne.y/top)*(1.+vOne.w))discard;diffuseColor.rgb*=mix(mix(${h.thin ? '1.,1.25' : '.52,1.38'},vOne.y)*(.82+.36*hair.b)*(.88+.24*tuft),1.,${f(h.flat)});}
        else if(vWhat.x>${f(h.most * 0.03)}&&vWhat.y<.5){float tuft=texture(uHair,vAt*${f(0.016 / h.hair)}).g;diffuseColor.rgb*=vOne.y<0.?.82+.3*tuft:${h.feather || h.thin ? '1.' : f(0.56 + 0.34 * (h.flat ?? 0))};}
        diffuseColor.rgb*=1.-vTell.z*vWhat.z*.5*(.5+.5*sin(vAt.z*${f(TAU_RIBS / h.wide)}));}`,
    normal: 'roughnessFactor=mix(vOne.y>0.?.8:.7,.1,shine);',
  })
  const plain = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => { plain.call(m, s, r); s.fragmentShader = `vec3 vTintOf(float v){vec3 a=vec3(.39,.28,.16),b=vec3(.79,.65,.43),d=vec3(.045,.024,.014);return v<1.6?mix(a,b,smoothstep(0.,1.2,v)):v<4.4?mix(b,d,smoothstep(2.1,2.8,v)*smoothstep(4.4,3.9,v)):mix(b,vec3(1.,.87,.62),smoothstep(4.6,6.,v));}\n${s.fragmentShader}` }
  const deep = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  deep.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = `${skin}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{${place}transformed=(sk*vec4(transformed+normal*aFur.x*uMost*.45*step(aFur.y,.94),1.)).xyz;${ball ? 'transformed=mix(transformed,(boneAt(0.)*vec4(aBall+vec3(0.,.012,0.),1.)).xyz,roll);' : ''}}`) }
  deep.customProgramCacheKey = () => `animal ${ball}`
  return { m, deep }
}
const TAU_RIBS = 34

/** All of one kind: a mesh for near, one for far and one that only makes the shadow. */
class Kind {
  readonly head: Head; readonly near: Drawn; readonly far: Drawn; readonly shade: Drawn
  constructor({ head, levels }: ReturnType<typeof readAnimal>, bone: THREE.IUniform, fine: boolean, painted?: THREE.Texture) {
    const [a, b] = levels as [Level, Level], eye: V3 = [0, 0, 0.2]; this.head = head
    const near = head.feather ? feathers(a, fine ? 3400 : 1500, fine ? 1 : 1.4) : head.spines ? spines(a, fine ? 5200 : 2400, fine ? 1 : 1.4, eye) : a, far = head.feather ? feathers(b, 560, 2.05) : head.spines ? spines(b, 900, 2.2, eye) : b
    this.near = new Drawn(near, head, bone, false, painted); this.far = new Drawn(far, head, bone); this.shade = new Drawn(b, head, bone, true)
  }
  get all() { return [this.near, this.far, this.shade] }
}
/** One level of a kind on the graphics card, as many times as it is asked for in this picture. */
class Drawn {
  readonly mesh: THREE.Mesh; readonly tris: number; #ones: THREE.InstancedBufferAttribute; #n = 0; readonly #g = new THREE.InstancedBufferGeometry()
  constructor(l: Level, h: Head, bone: THREE.IUniform, shade = false, painted?: THREE.Texture) {
    const g = this.#g, put = (name: string, a: THREE.TypedArray, size: number, norm = true) => g.setAttribute(name, new THREE.BufferAttribute(a, size, norm))
    put('position', l.pos, 3, false); put('normal', l.nor, 3); put('aComb', l.comb, 3); put('aFur', l.fur, 4); put('aBone', l.bone, 4); put('aMuch', l.much, 4); if (l.uv && painted) put('aSkin', l.uv, 2); if (l.ball) put('aBall', l.ball, 3, false); else if (h.spines) put('aBall', l.pos, 3, false)
    g.setIndex(new THREE.BufferAttribute(l.idx, 1)); g.setAttribute('aOne', (this.#ones = new THREE.InstancedBufferAttribute(new Float32Array(COPIES * 4), 4).setUsage(THREE.DynamicDrawUsage))); g.instanceCount = 0; this.tris = l.idx.length / 3
    const rows = Math.ceil(l.n / ACROSS), dots = new Uint8Array(ACROSS * rows * l.looks.length * 4); l.looks.forEach((c, k) => { for (let i = 0; i < l.n; i++) dots.set([c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!, 255], (k * rows * ACROSS + i) * 4) })
    const map = new THREE.DataTexture(dots, ACROSS, rows * l.looks.length); map.needsUpdate = true
    const { m, deep } = coat(h, map, rows, bone, !!h.feather || !!h.strands, painted)
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false
    if (shade) { // it draws nothing in the picture itself, only in the one of the sun
      this.mesh.castShadow = true; this.mesh.customDepthMaterial = deep; this.mesh.onBeforeRender = () => { g.instanceCount = 0 }; this.mesh.onBeforeShadow = () => { g.instanceCount = this.#n }
    } else { this.mesh.receiveShadow = true; this.mesh.layers.set(NO_MIRROR) }
  }
  clear() { this.#n = 0 }
  add(row: number, layer: number, large: number, left: number) { if (this.#n < COPIES) (this.#ones.array as Float32Array).set([row, layer, large, left], this.#n++ * 4) }
  done() { this.#g.instanceCount = this.#n; this.mesh.visible = this.#n > 0; if (this.#n) { this.#ones.clearUpdateRanges(); this.#ones.addUpdateRange(0, this.#n * 4); this.#ones.needsUpdate = true } return this.#n * this.tris }
}

type One = { gait: Gait; row: number; seen: number; kind: Model }
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), SPOTS = 160
/** ms: so long a file may take, for the window and for his own eyes, which wait for it. After a fault it is asked for again, first after AGAIN and then each time later, up to LATEST. */
const PATIENCE = 120_000, EYES = 10_000, AGAIN = 15_000, LATEST = 600_000
const fetched = async (f: string, ms: number) => { const r = await fetch(f, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer() }
/** All animals with a body from a file. fetched: how a file is read; a test gives its own. */
export class Animals {
  #scene: THREE.Scene; #phone: boolean; #exact: boolean; #bones: THREE.DataTexture; #uBones: THREE.IUniform; #kinds: Partial<Record<Model, Kind | 'comes' | 'lost'>> = {}; #coming: Partial<Record<Model, Promise<void>>> = {}; #faults: Partial<Record<Model, { n: number; until: number }>> = {}; #ones = new Map<string, One>(); #free = Array.from({ length: ROWS }, (_, i) => i); #spots: THREE.InstancedMesh; #last = 0; #open = false; #n = 0; #trod: number[] = Array(8).fill(-1)
  /** Changes when a shadow of an animal must be drawn again. */
  shadow = ''
  /** How many triangles the last picture had of them. */
  triangles = 0
  constructor(scene: THREE.Scene, o: { phone?: boolean; exact?: boolean } = {}) {
    this.#scene = scene; this.#phone = !!o.phone; this.#exact = !!o.exact
    this.#bones = new THREE.DataTexture(bones, WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); this.#uBones = { value: this.#bones }
    const c = typeof document === 'undefined' ? undefined : document.createElement('canvas'); let map: THREE.Texture | null = null
    if (c) { c.width = c.height = 64; const x = c.getContext('2d')!, r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(0.45, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); map = new THREE.CanvasTexture(c) }
    this.#spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), SPOTS)
    this.#spots.frustumCulled = false; this.#spots.renderOrder = -2; this.#spots.layers.set(NO_MIRROR); this.#spots.count = 0; this.#spots.visible = false; scene.add(this.#spots)
  }
  /** The first picture is there: from now on it may load. */
  open() { this.#open = true }
  /** True when this kind can be drawn. When not, its file is on its way if one of them is near. */
  has(kind: Model, near = true): boolean {
    const k = this.#kinds[kind]; if (k instanceof Kind) return true
    if (near && this.#open && (!k || (k === 'lost' && performance.now() > this.#faults[kind]!.until))) void this.load(kind)
    return false
  }
  async load(kind: Model, read = (f: string) => fetched(f, this.#exact ? EYES : PATIENCE)) {
    return this.#coming[kind] ??= (async () => {
      this.#kinds[kind] = 'comes'
      try {
        const got = readAnimal(await read(`animals/${kind}.bin`)); new Gait(got.head).update({ does: 'stand', x: 0, y: 0, z: 0, heading: 0, walked: 0, size: 1 }, 0, 0, new Float32Array(WIDE * 4)) // a body that cannot stand is found here, and not in each picture
        const k = new Kind(got, this.#uBones, !this.#phone && !this.#exact, got.skins.length ? await stack(got.skins, this.#phone ? 384 : 768) : undefined); this.#kinds[kind] = k; for (const d of k.all) { d.mesh.visible = false; this.#scene.add(d.mesh) }
      } catch (e) { // then its old look stays, and one that has no old look is not seen until the file comes
        const n = this.#faults[kind]?.n ?? 0; console.warn(`No body for the ${kind}:`, e); this.#kinds[kind] = 'lost'; delete this.#coming[kind]; this.#faults[kind] = { n: n + 1, until: performance.now() + Math.min(LATEST, AGAIN * 2 ** n) }
      }
    })()
  }
  /** All files that were asked for are here. For his own eyes, which make only one picture. */
  async settled() { await Promise.all(Object.values(this.#coming)) }
  /** Where the end of its nose is, and how its head is turned: for what it carries. */
  mouth(id: string, out: THREE.Vector3, down = 0) { return this.#ones.get(id)?.gait.mouth(out, down) }

  /** How it moves now: for who sits on it. Not there as long as its body is not. */
  gait(id: string) { const o = this.#ones.get(id); return o?.seen === this.#n ? o.gait : undefined }

  /** Where it holds something between its paws. */
  held(id: string, out: THREE.Vector3) { return this.#ones.get(id)?.gait.held(out) }

  update(list: readonly Animal[], now: number, camera: THREE.Camera, sizeOf = 900) {
    const dt = Math.min(0.2, Math.max(0, (now - this.#last) / 1000)), jump = now - this.#last > 5000 || now < this.#last, t = (now / 1000) % 100000, eye = camera.position; this.#last = now; this.#n++
    for (const k of Object.values(this.#kinds)) if (k instanceof Kind) for (const d of k.all) d.clear()
    M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const view = new THREE.Frustum().setFromProjectionMatrix(M), ball = new THREE.Sphere(), draw: { a: Animal; k: Kind; o: One; tall: number; layers: number; d: number }[] = []; let spot = 0; const shadows: string[] = []
    const dark = (p: THREE.Vector3, wide: number, long: number, turn: number, [up, side]: readonly number[]) => { if (spot < SPOTS) { this.#spots.setMatrixAt(spot++, M.compose(p, Q.setFromEuler(TILT.set(-up!, turn, side!)), S.set(wide, 1, long))) } } // flat on the ground, also on a slope
    for (const a of list) {
      const size = a.size * UNIT[a.kind], d = Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z); if (d > FAR[a.kind] || !this.has(a.kind, d < FAR[a.kind])) continue
      const k = this.#kinds[a.kind] as Kind; let o = this.#ones.get(a.id)
      if (!o || o.kind !== a.kind) { const row = o?.row ?? this.#free.pop(); if (row === undefined) continue; this.#ones.set(a.id, (o = { gait: new Gait(k.head, seedOf(a.id)), row, seen: 0, kind: a.kind })) }
      const fresh = jump || o.seen !== this.#n - 1; o.seen = this.#n
      // How the ground lies under it.
      const L = k.head.span * size * 0.24, sn = Math.sin(a.heading), cs = Math.cos(a.heading), lies = a.does === 'carried' || a.does === 'climb' || a.does === 'fly' ? undefined : [Math.atan2(height(a.x + sn * L, a.z + cs * L) - height(a.x - sn * L, a.z - cs * L), 2 * L), Math.atan2(height(a.x + cs * L * 0.5, a.z - sn * L * 0.5) - height(a.x - cs * L * 0.5, a.z + sn * L * 0.5), L)] as const
      o.gait.update({ ...a, size, grown: a.size, ...(lies && { slope: lies }) }, fresh ? 0 : dt, t, bones, o.row * WIDE * 4)
      bones.set([Math.min(k.head.looks - 1, a.look ?? 0), a.grey ?? 0, a.thin ?? 0, o.gait.eye, o.gait.ball, 0, 0, 0], (o.row * WIDE + TELLS) * 4)
      const high = k.head.span * size; ball.center.set(a.x, a.y + high * 0.3, a.z); ball.radius = high * 0.75
      const still = a.does !== 'walk' && a.does !== 'run', large = LARGE.has(a.kind)
      if (d < 45 && (high > 0.5 || k.head.feather) && (still || large)) { k.shade.add(o.row, 0, 1, 1); shadows.push(`${a.id}${a.does}${a.x.toFixed(1)},${a.z.toFixed(1)}${still ? '' : Math.floor(o.gait.phase * 8)}`) }
      if (!view.intersectsSphere(ball)) continue
      const tall = (high * sizeOf) / Math.max(0.3, d), hair = (k.head.most * 0.55 * size * sizeOf) / Math.max(0.3, d)
      draw.push({ a, k, o, tall, d, layers: k.head.feather ? 1 : Math.round(Math.min(this.#phone ? 8 : 12, 4 + hair)) })
      if (d < 60 && lies) {
        const down = a.does === 'lie' || a.does === 'sleep' || a.does === 'sit', y = (x: number, z: number) => height(x, z) + Math.min(0.012, high * 0.01); dark(P.set(a.x, y(a.x, a.z), a.z), k.head.wide * size * (down ? 2 : 1.6), k.head.span * size * (down ? 0.62 : 0.7), a.heading, lies)
        if (d < 22 && !down) for (const f of o.gait.feet) { const up = f.y - height(f.x, f.z); if (up < high * 0.12) { const r = high * (k.head.feather ? 0.13 : 0.085) * (1 - (up / high) * 5); dark(P.set(f.x, y(f.x, f.z) + Math.min(0.006, high * 0.01), f.z), r, r * 1.25, a.heading, lies) } }
      }
    }
    // The grass lies down under those that are nearest, a little more each moment.
    const near8 = draw.filter(o => o.d < 18).sort((p, q) => p.d - q.d).slice(0, 8), k8 = jump ? 1 : 1 - Math.exp(-dt * 6)
    air.trod.value.forEach((v, i) => { const o = near8.find(q => q.o.row === this.#trod[i]) ?? near8.find(q => !this.#trod.includes(q.o.row)); if (!o) { this.#trod[i] = -1; v.z += (0.05 - v.z) * k8; if (v.z < 0.06) v.x = 1e6; return } const wide = o.k.head.span * o.a.size * UNIT[o.a.kind] * 0.4; if (this.#trod[i] !== o.o.row) { this.#trod[i] = o.o.row; v.z = jump ? wide : 0.05 } v.set(o.a.x, o.a.z, v.z + (wide - v.z) * k8) })
    air.trods.value = air.trod.value.reduce((n, v, i) => (v.x < 1e6 ? i + 1 : n), 0)
    // Not more triangles than the picture has room for: first the near ones get fewer layers of hair, and then they get the light body.
    const room = this.#phone ? 95e3 : this.#exact ? 200e3 : 280e3; let want = 0; draw.sort((p, q) => q.tall - p.tall)
    const light = (o: (typeof draw)[number]) => o.tall < (this.#phone ? 70 : 90); for (const o of draw) want += light(o) ? 3 * o.k.far.tris : o.layers * o.k.near.tris
    const less = Math.min(1, room / Math.max(1, want)); let used = 0
    for (const o of draw) {
      const n = Math.max(o.k.head.feather ? 1 : 4, Math.round(o.layers * less)), near = !light(o) && used + n * o.k.near.tris <= room * 1.1, to = near ? o.k.near : o.k.far, many = near ? n : o.k.head.feather || o.tall < 40 || used > room * 0.9 ? 1 : 4
      const large = Math.max(1, Math.min(3.5, 260 / Math.max(1, o.tall))), left = Math.min(0.35, 0.03 * Math.max(0, 14 - many))
      if (many === 1) to.add(o.o.row, -1, large, near ? 1 : 0); else for (let i = 0; i < many; i++) to.add(o.o.row, 1 - i / (many - 1), large, left)
      used += many * to.tris
    }
    for (const k of Object.values(this.#kinds)) if (k instanceof Kind) for (const d of k.all) d.done()
    for (const [id, o] of this.#ones) if (this.#n - o.seen > 600) { this.#ones.delete(id); this.#free.push(o.row) } // long gone
    this.triangles = used; this.shadow = shadows.join(); this.#bones.needsUpdate = this.#ones.size > 0
    this.#spots.count = spot; this.#spots.visible = spot > 0; if (spot) this.#spots.instanceMatrix.needsUpdate = true
  }
}
const TILT = new THREE.Euler(0, 0, 0, 'YXZ'), seedOf = (id: string) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 97 }
