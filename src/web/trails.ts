/** The paths that his feet made: one thin sheet of bare earth and pressed grass over the ground, where no grass stands any more, and thin lines on the map. */
import * as THREE from 'three'
import { ground, WATER } from '../shared/land.ts'
import { sourcesNear } from '../shared/nature.ts'
import { terrain } from '../shared/terrain.ts'
import { MOST_WEAR, type TrailsShown } from '../shared/trails.ts'
import type { Bare } from './cover.ts'
import { air, image, material, NO_MIRROR, NOISE } from './air.ts'
import { changes } from './ground.ts'
import { GRAIN } from './pieces.ts'

type P3 = readonly [x: number, z: number, w: number]
/** Metres from the camera to where the last of a path is gone. */
const FAR = 120, FAR_PHONE = 80
/** So wide is a path from its middle to where the grass stands as before: a new one, and one that he went for months. The bare earth is a bit more than half of that.
 *  His body is 0.4 m wide between the shoulders, and so wide is the earth of a new one. */
const THIN = 0.37, WIDE = 0.68
const wideAt = (w: number) => THIN + (WIDE - THIN) * soft(w, 1, MOST_WEAR)
const PLANTS = new Set<string>(['herbs', 'mushrooms', 'fern', 'grass', 'reed'])
const RUNS_OUT = 2.2 // metres: at a loose end it gets faint and narrow
const STEP = 0.13, COARSE = 0.2, MUCH = 400 // metres between two points of the sheet, and between them when there are more than so many metres of path
const SLICE = 4 // ms of work on a new sheet in one picture, so that the window does not stand still
const MANY = 2 ** 21, word = (i: number, j: number) => (i + MANY / 2) * MANY + j + MANY / 2
const soft = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Not a clean line: the same at the same place each time. -1 to 1. */
const bend = (x: number, z: number, o: number) => 0.6 * Math.sin(x * 0.83 + o + 1.6 * Math.sin(z * 0.61 + o * 2)) + 0.4 * Math.sin(z * 1.47 - x * 0.52 + o * 3)
/** Here and there some grass stands on in the path, 0 to 1. */
const tuft = (x: number, z: number) => soft(Math.sin(x * 3.7 + 1.9 * Math.sin(z * 1.3)) * Math.sin(z * 4.3 + 1.7 * Math.sin(x * 1.1)), 0.45, 0.8)
/** From here on the earth is bare, for a path that is worn so much. e goes from 0 at the side to 1 in the middle. The shader has the same. */
const opens = (w: number) => 0.96 - 0.52 * soft(w, 0.28, 0.75)

/** How each point near a path is: near: 1 in its middle and 0 at its side. w: how worn. gx, gz: how the ground goes up to the side, because a path lies a little lower. */
export type Worn = { step: number; at: Map<number, { i: number; j: number; near: number; w: number; gx: number; gz: number }> }
/** A line with soft bends, a point each 30 cm. A way that somebody goes each day is never straight. */
function curve(l: readonly P3[]): P3[] {
  const out: P3[] = [], c = (a: number, b: number, d: number, e: number, t: number) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))
  for (let i = 0; i < l.length - 1; i++) {
    const a = l[i - 1] ?? l[i]!, b = l[i]!, d = l[i + 1]!, e = l[i + 2] ?? d, n = Math.max(1, Math.round(Math.hypot(d[0] - b[0], d[1] - b[1]) / 0.3))
    for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, x = c(a[0], b[0], d[0], e[0], t), z = c(a[1], b[1], d[1], e[1], t); out.push([x + 0.2 * bend(x, z, 0.4), z + 0.2 * bend(z, x, 2.1), b[2] + (d[2] - b[2]) * t]) }
  }
  return out
}
export function worn(lines: TrailsShown['lines']): Worn { const g = wears(lines); for (;;) { const o = g.next(); if (o.done) return o.value } }
function* wears(lines: TrailsShown['lines']): Generator<void, Worn> {
  const ends = new Map<string, number>(), name = (p: P3) => `${p[0]},${p[1]}`
  for (const l of lines) for (const p of [l[0]!, l.at(-1)!]) ends.set(name(p), (ends.get(name(p)) ?? 0) + 1)
  const curves = lines.map(l => {
    const pts = curve(l), far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
    const all = far.at(-1)!, a = ends.get(name(l[0]!)) === 1, b = ends.get(name(l.at(-1)!)) === 1, out = Math.min(RUNS_OUT, all * 0.45)
    return { all, pts: pts.map((p, i): readonly [number, number, number, number] => { const k = Math.min(a ? soft(far[i]!, -0.2, out) : 1, b ? soft(all - far[i]!, -0.2, out) : 1); return [p[0], p[1], p[2] * (0.45 + 0.55 * k), k] }) }
  })
  const step = curves.reduce((n, c) => n + c.all, 0) > MUCH ? COARSE : STEP, at: Worn['at'] = new Map()
  for (const { pts } of curves) for (let s = 1; s < pts.length; s++) {
    if (s % 8 === 0) yield
    const a = pts[s - 1]!, b = pts[s]!, dx = b[0] - a[0], dz = b[1] - a[1], d2 = dx * dx + dz * dz || 1e-9, r = wideAt(Math.max(a[2], b[2])) * 1.4
    for (let i = Math.floor((Math.min(a[0], b[0]) - r) / step); i * step <= Math.max(a[0], b[0]) + r; i++) for (let j = Math.floor((Math.min(a[1], b[1]) - r) / step); j * step <= Math.max(a[1], b[1]) + r; j++) {
      const x = i * step, z = j * step, t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / d2)), ox = x - a[0] - dx * t, oz = z - a[1] - dz * t, d = Math.hypot(ox, oz), w = a[2] + (b[2] - a[2]) * t, k = a[3] + (b[3] - a[3]) * t
      const wide = wideAt(w) * (1 + 0.4 * bend(x * 0.9, z * 0.9, 5)) * (0.35 + 0.65 * k), mid = 1 - d / wide, near = mid - 0.6 * tuft(x, z) * (1 - 0.5 * mid) * soft(mid, 0, 0.3)
      if (near <= 0) continue
      const key = word(i, j), had = at.get(key)
      if (had && had.near >= near) { had.w = Math.max(had.w, w * soft(near, 0, 0.5)); continue }
      const up = (0.34 * soft(w, 0.25, 0.8) * Math.sin(Math.min(1, near * 1.25) * Math.PI)) / (d || 1)
      at.set(key, { i, j, near, w: Math.max(w, (had?.w ?? 0) * soft(had?.near ?? 0, 0, 0.5)), gx: ox * up, gz: oz * up })
    }
  }
  return { step, at }
}

// ---- what the grass knows of it

let here: { worn: Worn; low: Map<string, number>; key: string; near: Bare['near'] } | undefined
const reads = (x: number, z: number) => { // between four points of the sheet
  const { step, at } = here!.worn, u = x / step, v = z / step, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
  let near = 0, w = 0
  for (const [p, q, k] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]] as const) { const o = at.get(word(i + p, j + q)); if (o) { near += k * o.near; w = Math.max(w, o.w) } }
  return { near, w }
}
/** How a plant stands here, 1 as always and 0 not at all: none on the bare earth, and small ones beside it. */
export function stands(x: number, z: number): number {
  if (!here?.low.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`)) return 1
  const { near, w } = reads(x, z); if (near <= 0) return 1
  const e = near + 0.07 * bend(x * 5, z * 5, 1), o = opens(w)
  return e > o - 0.03 ? 0 : 1 - 0.4 * soft(e, 0.08, o - 0.08)
}
let had: { of: Bare; here: typeof here; all: Bare } | undefined
/** The places where no grass grows, and the paths with them. his: where none grows for other reasons. For garden.ts, after the other ones that do this. */
export function clear(his: Bare): Bare {
  if (!here) return his
  if (had?.of === his && had.here === here) return had.all
  const all: Bare = { key: `${his.key}|${here.key}`, where: `${his.where}|${here.key}`, near: [...his.near, ...here.near], at: his.at, low: stands }
  had = { of: his, here, all }
  return all
}

// ---- how it looks

const PEBBLES = `/* small stones that lie apart, x: how high, yz: how it goes up, w: which one */
vec4 pebble(vec2 p,float many){vec2 i=floor(p);float o=gh(i+71.);if(o>many)return vec4(0.);vec2 c=.34+.32*vec2(gh(i+13.),gh(i+37.)),r=p-i-c;float a=6.283*gh(i+5.),l=.11+.20*gh(i+91.);r=vec2(r.x*cos(a)+r.y*sin(a),(r.y*cos(a)-r.x*sin(a))*1.45);float d=dot(r,r)/(l*l);if(d>1.)return vec4(0.);r=vec2(r.x*cos(a)-r.y*sin(a),r.y*cos(a)+r.x*sin(a));return vec4(1.-d,-1.5*r/l,.15+gh(i+53.));}\n`
const sheet = () => material({ transparent: true, depthWrite: false, roughness: 0.96 }, {
  uniforms: { uWet: air.wet, uGrass: { value: image('leafy_grass_d') }, uBed: { value: image('river_small_rocks_d') }, uFar: far },
  vhead: 'attribute vec4 aT;attribute float aG;varying vec4 vT;varying float vG;varying vec3 vW;', vbody: 'vT=aT;vG=aG;vW=position;',
  // Only its depth comes a little nearer to the eye: far ground has fewer points, and then it lies some centimetres higher than this sheet.
  vend: 'vec4 up_=projectionMatrix*vec4(mvPosition.xy,mvPosition.z+min(.012-.0045*mvPosition.z,-mvPosition.z*.5),1.);gl_Position.z=up_.z/up_.w*gl_Position.w;',
  head: `varying vec4 vT;varying float vG;varying vec3 vW;uniform float uWet,uFar;uniform sampler2D uGrass,uBed;float opedone=0.,wet_=0.,pool_=0.;vec2 rise_=vec2(0.);${NOISE}${PEBBLES}`,
  body: `vec2 q=vW.xz;float close_=1.-smoothstep(8.,26.,vFogDepth);vec3 n1=gn(q*1.3+3.),n2=gn(q*5.7),n3=close_>0.?gn(q*21.):vec3(.5,0.,0.),n4=close_>0.?gn(q*63.):vec3(.5,0.,0.);
    float e=vT.x+((n1.x-.5)*.30+(n2.x-.5)*.46+(n3.x-.5)*.36)*smoothstep(0.,.35,vT.x),o=.96-.52*smoothstep(.28,.75,vT.y);
    opedone=smoothstep(o-.07,o+.09,e);float flat_=smoothstep(.06,.5,e)*smoothstep(.15,.35,vT.y);
    // The earth: pressed hard and dusty in the middle, dark and loose at the side, where the roots of the grass are.
    float mid=smoothstep(o,o+.42,e);wet_=uWet*(1.-under(vW,0.));
    vec3 soil=mix(vec3(.098,.060,.031),vec3(.235,.163,.094),clamp(mid*.7+(n1.x-.5)*.7+(n2.x-.5)*.45+.08,0.,1.));
    soil*=.80+.26*n2.x+.32*(n3.x-.5)+.52*(n4.x-.5)*close_;soil=mix(soil,texture2D(uBed,q*1.1).rgb*vec3(.62,.52,.40),.22*smoothstep(.5,.8,n1.x));
    rise_=(.07*n3.yz+.05*n4.yz)*close_+.03*n2.yz;
    float some=smoothstep(.42,.72,n1.x*.55+n2.y*.02+n2.x*.45);vec4 s1=pebble(q*7.,.05+.12*some),s2=pebble(q*17.+4.,.05+.26*some);vec4 s=s1.x>0.?s1:s2; // small stones that his feet left there
    float stone=smoothstep(0.,.25,s.x)*(1.-smoothstep(14.,30.,vFogDepth));soil=mix(soil,mix(vec3(.17,.15,.13),vec3(.33,.28,.215),fract(s.w*3.7))*(.55+.5*s.x),stone*.85);rise_=mix(rise_,-.5*s.yz,stone);
    pool_=wet_*smoothstep(.56,.40,n1.x*.6+n2.x*.4)*mid*smoothstep(.35,.8,uWet)*(1.-stone)*(1.-uYear.y);
    soil*=1.-wet_*(.46+.12*n2.x);soil=mix(soil,soil*.55,pool_);
    // Grass that lies flat: dry blades over each other. Where little grass grows it is only pressed ground.
    float l=dot(texture2D(uGrass,q*${GRAIN}*1.9).rgb,vec3(.3,.6,.1));vec3 straw=mix(vec3(.165,.125,.075),mix(vec3(.27,.29,.085),vec3(.40,.335,.145),smoothstep(.3,.7,n2.x*.6+n1.x*.4)),vG)*(.35+2.3*l)*(1.-.34*wet_);
    straw=mix(straw,straw*vec3(1.25,.95,.75),uYear.x*.6);
    float torn=smoothstep(o-.24,o-.04,e)*(1.-opedone);straw=mix(straw,vec3(.060,.046,.020)*(.6+.8*n3.x),torn*.55);
    diffuseColor.rgb=mix(straw,soil,opedone);
    diffuseColor.a=max(opedone,flat_*mix(.45,.72,vG))*(1.-smoothstep(uFar*.55,uFar*.95,vFogDepth));
    diffuseColor.a=max(diffuseColor.a,smoothstep(.0,.6,vT.x+(n2.x-.5)*.3)*smoothstep(.55,.95,uYear.y)*.8*(1.-smoothstep(uFar*.4,uFar*.8,vFogDepth)));if(diffuseColor.a<.004)discard;`,
  normal: `{float white=smoothstep(.45,.9,uYear.y);vec2 g=vT.zw*mix(1.,.62,white)+rise_*mix(opedone*(1.-pool_),.55,white);normal=normalize(normal-(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);roughnessFactor=mix(mix(.97,.66,wet_),.24,pool_);}`,
})
const far = { value: FAR }

export class Trails {
  readonly root = new THREE.Mesh(new THREE.BufferGeometry(), undefined as unknown as THREE.MeshStandardMaterial)
  #key = ''
  #dug = 0
  #soon = 0
  #work: Generator<void, void> | undefined // the sheet that is being made. The old one stays until it is ready
  /** How many points the sheet has. */
  made = { points: 0 }
  constructor(_materials: unknown) {
    this.root.material = sheet(); this.root.receiveShadow = true
    this.root.layers.set(NO_MIRROR); this.root.renderOrder = -4 // under the dark ground round his things, the water and the smoke
    this.root.visible = false
  }
  update(shown: TrailsShown | undefined, camera: THREE.Camera, phone: boolean): void {
    far.value = phone ? FAR_PHONE : FAR
    const key = shown?.key ?? '', now = performance.now()
    if (this.#work) { /* first this one, also when the next is there already */ }
    else if (key !== this.#key) { this.#key = key; this.#dug = changes.version; this.#work = this.#lay(shown?.lines ?? [], key) }
    else if (key && this.#dug !== changes.version && now > this.#soon) { this.#dug = changes.version; this.#soon = now + 3000; this.#work = this.#lay(shown!.lines, `${key} ${changes.version}`) } // the ground is another one
    while (this.#work) { if (this.#work.next().done) this.#work = undefined; else if (this.made.points && performance.now() - now > SLICE) break } // the first one is there at once
    const ball = this.root.geometry.boundingSphere
    this.root.visible = !!ball && this.made.points > 0 && camera.position.distanceTo(ball.center) < ball.radius + far.value
  }
  *#lay(lines: TrailsShown['lines'], key: string): Generator<void, void> {
    const w = yield* wears(lines), { step, at } = w, heights = new Map<number, number>(), rich = new Map<string, number>()
    const high = (i: number, j: number) => { const k = word(i, j); let y = heights.get(k); if (y === undefined) heights.set(k, y = ground(i * step, j * step)); return y }
    const grassy = (x: number, z: number) => { const k = `${Math.round(x / 2)},${Math.round(z / 2)}`; let g = rich.get(k); if (g === undefined) { const o = terrain().kinds(x, z); rich.set(k, g = Math.min(1, (o.garden ?? 0) + (o['wild meadow'] ?? 0) + (o['berry slope'] ?? 0))) } return g }
    let done = 0
    for (const [k, o] of at) { // not in the water, and not on earth where he worked or on stones that he laid
      if (done++ % 100 === 0) yield
      const x = o.i * step, z = o.j * step
      o.near *= soft(high(o.i, o.j), WATER + 0.04, WATER + 0.3); if (o.near > 0 && changes.growth(x, z, 0.5) === null) o.near = 0
      if (o.near <= 0) at.delete(k)
    }
    const grow = new Map<string, readonly [number, number]>()
    for (const o of at.values()) if (o.near > 0.6 && done++ % 20 === 0) { for (const s of sourcesNear([o.i * step, o.j * step], 4)) if (PLANTS.has(s.what)) grow.set(s.id, s.at); yield }
    for (const [x, z] of grow.values()) for (let i = Math.floor((x - 0.6) / step); i * step < x + 0.6; i++) for (let j = Math.floor((z - 0.6) / step); j * step < z + 0.6; j++) { const o = at.get(word(i, j)); if (o) o.near *= 0.4 + 0.6 * soft(Math.hypot(i * step - x, j * step - z), 0.2, 0.6) } // he does not tread on what he can eat
    // Each square with a point of the path in it. Outside of them all is as before, so the sheet has no edge.
    const slots = new Map<number, number>(), p: number[] = [], t: number[] = [], n: number[] = [], g: number[] = [], tri: number[] = [], squares = new Set<number>()
    const point = (i: number, j: number) => {
      const k = word(i, j), was = slots.get(k); if (was !== undefined) return was
      const o = at.get(k), a = high(i - 1, j) - high(i + 1, j), b = high(i, j - 1) - high(i, j + 1), l = Math.hypot(a, 2 * step, b), s = slots.size
      slots.set(k, s); p.push(i * step, high(i, j) + 0.012, j * step); n.push(a / l, (2 * step) / l, b / l); t.push(o?.near ?? 0, o?.w ?? 0, o?.gx ?? 0, o?.gz ?? 0); g.push(grassy(i * step, j * step))
      return s
    }
    for (const o of at.values()) {
      if (done++ % 100 === 0) yield
      for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
        const i = o.i + a, j = o.j + b, k = word(i, j); if (squares.has(k)) continue
        squares.add(k); const q = point(i, j), r = point(i, j + 1), s = point(i + 1, j), u = point(i + 1, j + 1); tri.push(q, r, s, s, r, u)
      }
    }
    yield
    for (const [k, s] of slots) if (!at.has(k)) { let w = 0; const i = Math.round(p[3 * s]! / step), j = Math.round(p[3 * s + 2]! / step); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) w = Math.max(w, at.get(word(i + a, j + b))?.w ?? 0); t[4 * s + 1] = w } // the side of it is as worn as what is beside it
    yield
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(t, 4)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 1)); geo.setIndex(tri); geo.computeBoundingSphere()
    this.root.geometry.dispose(); this.root.geometry = geo
    yield
    // The grass is made again only where the path is another one than before.
    const low = new Map<string, number>(); for (const o of at.values()) { const k = `${Math.floor((o.i * step) / 2)},${Math.floor((o.j * step) / 2)}`; low.set(k, (low.get(k) ?? 0) + Math.round(40 * o.near * o.w)) }
    for (const k of [...low.keys()]) { const [i, j] = k.split(',').map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!low.has(`${i! + a!},${j! + b!}`)) low.set(`${i! + a!},${j! + b!}`, 0) }
    const was = here?.low ?? new Map<string, number>(), near = [...new Set([...low.keys(), ...was.keys()])].filter(k => (low.get(k) ?? 0) !== (was.get(k) ?? 0)).map(k => { const [i, j] = k.split(',').map(Number); return { x: i! * 2 + 1, z: j! * 2 + 1, r: 1.1 } })
    here = { worn: w, low, key, near }
    this.made = { points: slots.size }
  }
}

/** Thin warm brown lines, with a dark one under them so that they show on pale and on green land. */
export function drawOnMap(c: CanvasRenderingContext2D, shown: TrailsShown, toPx: (x: number, z: number) => [number, number]): void {
  const [a] = toPx(0, 0), [b] = toPx(1, 0), k = b - a, thin = Math.min(Math.max(1.2, c.canvas.width / 480, k * 0.5), 6)
  c.save(); c.lineCap = c.lineJoin = 'round'
  for (const [colour, more] of [['#2c1a0c90', Math.max(1.4, c.canvas.width / 500)], ['#b87c45', 0]] as const) for (const l of shown.lines) {
    const w = l.reduce((n, p) => n + p[2], 0) / l.length
    c.globalAlpha = 0.55 + 0.45 * Math.min(1, w); c.strokeStyle = colour; c.lineWidth = thin * (0.7 + 0.5 * Math.min(1, w)) + more
    c.beginPath(); const pts = l.map(p => toPx(p[0], p[1])); c.moveTo(...pts[0]!)
    for (let i = 1; i < pts.length - 1; i++) { const p = pts[i]!, q = pts[i + 1]!; c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) }
    c.lineTo(...pts.at(-1)!); c.stroke()
  }
  c.restore()
}
