/** Many pieces of any kind in few draw calls. It imports three and src/shared only. */
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { AREA } from '../shared/ground.ts'
import { SHAPES, type ShapeBase } from '../shared/matter.ts'
import { CLEAR, groupOf, type Shape } from '../shared/shape.ts'

export type Piece = { shape: Shape; x: number; y: number; z: number; turn: number; scale?: number }
/**
 * How much the window may spend. most: pieces with their full form. px: a piece that is lower than this on the screen, in dots, is a simple body. detail: 0 all corners, 1 about half of them.
 * The page chooses it once, as it chooses its Quality: PHONE for a small screen.
 */
export type Level = { most: number; px: number; detail: 0 | 1 }
export const FINE: Level = { most: 1500, px: 14, detail: 0 }, PHONE: Level = { most: 400, px: 20, detail: 1 }
const STEP = 2 // metres that the camera goes before the near ones are chosen again
const SOFT = 1.5 // from this many times px down to px, a form turns slowly into its simple body
const TINY = 0.8 // dots: a piece that is smaller is not drawn

// ---- the forms. Each is 1 long, stands on y = 0, and has two bodies with the same corners: a round one, and "sharp", which is broken with edges. Each piece takes its own mix of the two.

type V3 = [number, number, number]
const TURN = Math.PI * 2
/** Always the same number from 0 to 1 for the same input: the forms may not change from one start to the next. */
const fixed = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const bumpy = (x: number, y: number, z: number, s: number) => (Math.sin(x * 2.1 + s) * Math.cos(z * 1.7 - s) + 0.6 * Math.sin(y * 3.1 + x * 1.3 + s * 2) + 0.4 * Math.sin(z * 4.3 - y * 2.2 + s)) / 2
/** A body from a grid: around (closed) and along. f gives the round and the sharp place, and how the material runs there: x goes along its fibres. */
function grid(n: number, m: number, f: (u: number, v: number) => { p: V3; q?: V3; g?: V3 }, closed = true): THREE.BufferGeometry {
  const p: number[] = [], q: number[] = [], g: number[] = [], index: number[] = [], wide = closed ? n : n + 1
  for (let j = 0; j <= m; j++) for (let i = 0; i < wide; i++) { const o = f(i / n, j / m); p.push(...o.p); q.push(...(o.q ?? o.p)); g.push(...(o.g ?? o.p)) }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * wide + i, b = j * wide + ((i + 1) % wide), c = a + wide, d = b + wide; index.push(a, c, b, b, c, d) }
  return body(p, q, g, index)
}
function body(p: number[], q: number[], g: number[], index: number[]) {
  const o = new THREE.BufferGeometry()
  o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('aSharp', new THREE.Float32BufferAttribute(q, 3)); o.setAttribute('aRun', new THREE.Float32BufferAttribute(g, 3)); o.setIndex(index)
  return o
}
/** A body from a ball of triangles, or from a small cube. */
function ball(detail: number | 'cube', f: (d: V3) => { p: V3; q?: V3 }) {
  let g: THREE.BufferGeometry = detail === 'cube' ? new THREE.BoxGeometry(1.3, 1.3, 1.3) : new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4)
  const a = g.attributes.position!, p: number[] = [], q: number[] = []
  for (let i = 0; i < a.count; i++) { const o = f([a.getX(i), a.getY(i), a.getZ(i)]); p.push(...o.p); q.push(...(o.q ?? o.p)) }
  return body(p, q, p, [...g.index!.array])
}
/** How far it is from the middle to the nearest of some cuts, in a direction: a stone that was broken on many sides. */
function broken(cuts: number, seed: number) {
  const sides = Array.from({ length: cuts }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / cuts, r = Math.sqrt(1 - y * y), a = i * 2.39996 + seed + 0.5 * fixed(seed + i); return [r * Math.cos(a), y, r * Math.sin(a), 0.72 + 0.3 * fixed(seed * 3 + i)] as const })
  return (d: V3) => Math.min(1.35, ...sides.map(([x, y, z, w]) => { const c = d[0] * x + d[1] * y + d[2] * z; return c > 0.01 ? w / c : 9 }))
}
/** A tube along a line, thin at its ends. */
function tube(n: number, m: number, line: (v: number) => V3, r: number, across = 0.7) {
  const a = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(), long = 40 * r
  return grid(n, m, (u, v) => {
    a.set(...line(v)); t.set(...line(Math.min(1, v + 0.01))).sub(up.set(...line(Math.max(0, v - 0.01)))).normalize(); s.crossVectors(t, up.set(0, 1, 0)).normalize(); up.crossVectors(s, t)
    const w = r * (v === 0 || v === 1 ? 0 : 1), c = Math.cos(u * TURN) * w, e = Math.sin(u * TURN) * w
    return { p: [a.x + s.x * c + up.x * e, a.y + s.y * c + up.y * e, a.z + s.z * c + up.z * e], g: [v * long, Math.cos(u * TURN + v * 60) * across, Math.sin(u * TURN + v * 60) * across] }
  })
}
const moved = (g: THREE.BufferGeometry, x: number, y: number, z: number) => { for (const k of ['position', 'aSharp']) g.attributes[k]!.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z)); return g }
/** speck: how much the material is made of small bits, for the colour. edge: how much of its sharpness the form can show: a jar is round, however hard it is. */
/** make: 0 with all corners, 1 with about half of them, 2 the simple body for far away: 16 to 42 triangles, and no underside. */
type Detail = 0 | 1 | 2
const FORMS: Record<ShapeBase, { speck: number; edge?: number; make: (k: Detail) => THREE.BufferGeometry }> = {
  lump: { speck: 0.35, make: k => { const cut = broken(15, 2.3); return ball(2 - k, d => { const fat = k === 2 ? 1.12 : 1, b = fat * (1 + 0.17 * bumpy(d[0] * 1.3, d[1] * 1.3, d[2] * 1.3, 1.7)), c = fat * cut(d), low = (y: number) => Math.max(y, -0.62); return { p: [d[0] * b, low(d[1] * b * 0.78), d[2] * b * 0.88], q: [d[0] * c * 1.08, low(d[1] * c * 0.86), d[2] * c * 0.84] } }) } },
  grain: { speck: 1, make: k => {
    const high = (r: number, a: number) => 0.36 * (1 - r * r) ** 1.3 + 0.035 * Math.sin(a * 3 + r * 5) * r * (1 - r) * 4, edge = (a: number) => 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5)
    const parts = [grid([14, 10, 7][k]!, [4, 3, 2][k]!, (u, v) => { const a = u * TURN, r = v * edge(a); return { p: [Math.cos(a) * r, high(v, a), -Math.sin(a) * r] } })]
    const bits = [22, 10, 0][k]!
    for (let i = 0; i < bits; i++) { // single bits on the heap and round it. The sharper the stuff, the larger they are
      const r = 0.12 + 1.06 * Math.sqrt((i + 0.5) / bits), a = i * 2.39996, y = high(Math.min(1, r), a), w = 0.6 + 0.8 * fixed(i), s = r > 0.9 ? 0.03 * w : 0.001, b = 0.14 * w
      const e = new THREE.Euler(fixed(i + 40) * 3, i, fixed(i + 80) * 3), lay = (d: V3): V3 => new THREE.Vector3(d[0], d[1] * 0.75, d[2] * (1 + 0.25 * d[0])).applyEuler(e).toArray()
      parts.push(moved(ball('cube', d => { const [x, y, z] = lay(d); return { p: [x * s, y * s, z * s], q: [x * b, y * b, z * b] } }), Math.cos(a) * r, y + 0.02, Math.sin(a) * r))
    }
    const g = mergeGeometries(parts)! // the bits at the edge lie in the ground, and the heap on it
    for (const k of ['position', 'aSharp']) { const a = g.attributes[k]!; for (let i = 0; i < a.count; i++) a.setY(i, Math.max(0, a.getY(i))) }
    return g
  } },
  rod: { speck: 0.15, make: k => { // the sharp one is a crystal with a point
    const m = [7, 5, 4][k]!
    return grid([7, 5, 4][k]!, m, (u, v) => {
      const j = Math.round(v * m), end = j === 0 || j === m, t = end ? v : (j - 1) / (m - 2), x = (t - 0.5) * 2, a = u * TURN, r = (end ? 0 : 1) * (0.08 - 0.02 * t) * (1 + 0.12 * Math.sin(t * 9 + a * 2)), w = end ? 0 : t > 0.99 ? 0.03 : 0.2 - 0.04 * Math.abs(x)
      const bend = 0.035 * Math.sin(t * 4.2) + 0.012 * Math.sin(t * 11)
      return { p: [x, Math.sin(a) * r, Math.cos(a) * r + bend], q: [j === m - 2 ? 0.66 : x, Math.sin(a) * w, Math.cos(a) * w * 0.9], g: [x * 0.9, Math.sin(a) * 0.7, Math.cos(a) * 0.7] }
    })
  } },
  sheet: { speck: 0.1, make: k => {
    const side = (up: number) => grid([9, 6, 3][k]!, [7, 4, 2][k]!, (u, v) => {
      const s = up > 0 ? u : 1 - u, a = s * 2 - 1, b = v * 2 - 1, x = a * (1 + 0.05 * Math.sin(b * 5)) , z = b * (0.72 + 0.05 * Math.sin(a * 4 + 1)), rim = Math.max(Math.abs(a), Math.abs(b)), thin = rim > 0.99 ? 0 : 0.011 * up
      return { p: [x, 0.09 + 0.055 * Math.sin(x * 3.1 + z * 1.4) + 0.045 * Math.sin(z * 5 - x * 1.7) + 0.12 * Math.max(0, x * z) * Math.abs(x) + thin, z], q: [a * (1 + 0.09 * fixed(Math.round(v * 7 + 0.01))), 0.04 + 0.03 * a * b + 1.6 * thin, b * (0.7 + 0.08 * fixed(Math.round(s * 9 + 0.01) + 20))], g: [x, thin * 9, z * 1.2] }
    }, false)
    return mergeGeometries([side(1), side(-1)])!
  } },
  block: { speck: 0.4, make: d => {
    let g: THREE.BufferGeometry = new THREE.BoxGeometry(2, 2, 2, [4, 2, 1][d], [3, 2, 1][d], [3, 2, 1][d]); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4)
    const a = g.attributes.position!, p: number[] = [], q: number[] = [], out = (v: number) => (Math.abs(v) > 0.99 ? v : Math.abs(v) > 0.3 ? v * (0.88 / Math.max(Math.abs(v), 0.33)) * (Math.abs(v) > 0.45 ? 1 : 0.42) : v)
    for (let i = 0; i < a.count; i++) {
      const x = out(a.getX(i)), y = out(a.getY(i)), z = out(a.getZ(i)), k = 1 / Math.max(1, (Math.abs(x) ** 9 + Math.abs(y) ** 9 + Math.abs(z) ** 9) ** (1 / 9)), b = 1 + 0.025 * bumpy(x, y, z, 4)
      p.push(x * k * b, y * k * b * 0.56, z * k * b * 0.62); q.push(x * (1 + 0.04 * y) + 0.05 * z, y * (0.56 + 0.05 * x), z * (0.62 - 0.05 * y))
    }
    return body(p, q, p, [...g.index!.array])
  } },
  vessel: { speck: 0.2, edge: 0.15, make: k => { // the last points are the inside
    const line = k === 2 ? [[0.5, 0], [0.98, 0.75], [0.8, 1.45], [0, 1.05]] as const : [[0, 0], [0.5, 0], [0.86, 0.34], [0.98, 0.78], [0.8, 1.2], [0.72, 1.32], [0.84, 1.45], [0.76, 1.45], [0.64, 1.3], [0.86, 0.8], [0.5, 0.12], [0, 0.1]] as const
    return grid([15, 9, 7][k]!, line.length - 1, (u, v) => { const [r, y] = line[Math.round(v * (line.length - 1))]!, a = u * TURN, w = 1 + 0.025 * Math.sin(a * 2 + y * 2); return { p: [Math.cos(a) * r * w, y, Math.sin(a) * r * w], g: [a * 0.2, y * 1.6, 0] } })
  } },
  thread: { speck: 0.05, edge: 0, make: k => k === 2 ? grid(3, 7, (u, v) => { const a = u * TURN + 0.5, b = v * TURN; return { p: [Math.cos(b) * (0.8 + Math.cos(a) * 0.15), 0.1 + Math.sin(a) * 0.09, -Math.sin(b) * (0.8 + Math.cos(a) * 0.15) * 0.86] } }) : tube(4 - k, k ? 32 : 58, v => { const a = v * TURN * 3.35, out = v > 0.93 ? (v - 0.93) * 5 : 0, r = 0.78 + 0.1 * Math.sin(v * 17) - 0.05 * Math.cos(a) + out; return [Math.cos(a) * r, out ? 0.075 : 0.075 + 0.1 * Math.sin(v * 3.3) ** 2 + 0.05 * Math.sin(a * 1.5) ** 2, Math.sin(a) * r * 0.86] }, 0.062) },
  drop: { speck: 0.05, make: k => {
    const pool = (n: number, r: number, h: number, s: number) => grid(k ? Math.ceil(n * 0.6) : n, k === 2 ? 2 : 3, (u, v) => { const a = u * TURN, w = r * (1 + 0.13 * Math.sin(a * 2 + s) + 0.09 * Math.sin(a * 3 - s) + 0.03 * Math.sin(a * 5)), t = (k === 2 ? [0, 0.8, 1] : [0, 0.6, 0.93, 1])[Math.round(v * (k === 2 ? 2 : 3))]!; return { p: [Math.cos(a) * w * t, h * Math.sqrt(1 - t ** 4) * (1 + 0.1 * Math.cos(a + s)), -Math.sin(a) * w * t] } })
    if (k === 2) return pool(12, 0.86, 0.2, 1)
    return mergeGeometries([pool(18, 0.86, 0.2, 1), moved(pool(9, 0.15, 0.11, 2), 1.12, 0, 0.34), moved(pool(8, 0.09, 0.07, 3), 0.98, 0, 0.66), moved(pool(8, 0.11, 0.08, 4), -0.95, 0, -0.62)])!
  } },
  ring: { speck: 0.15, edge: 0.5, make: k => grid([8, 6, 3][k]!, [18, 12, 7][k]!, (u, v) => { const a = u * TURN, b = v * TURN, r = 0.19 * (1 + 0.07 * Math.sin(b * 3 + 1)), s = 0.16 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return { p: [Math.cos(b) * (0.8 + Math.cos(a) * r), Math.sin(a) * r, -Math.sin(b) * (0.8 + Math.cos(a) * r)], q: [Math.cos(b) * (0.8 + Math.cos(a) * s), Math.sin(a) * s * 0.8, -Math.sin(b) * (0.8 + Math.cos(a) * s)], g: [b * 0.8, Math.sin(a) * 0.6, Math.cos(a) * 0.6] } }) },
  plate: { speck: 0.3, make: d => { // two thin layers, the upper one broken off a little earlier
    const line = d === 2 ? [[1, 0], [0.93, 0.18], [0, 0.2]] as const : [[0, 0], [0.96, 0], [1, 0.07], [0.97, 0.12], [0.9, 0.125], [0.86, 0.19], [0.5, 0.2], [0, 0.2]] as const, corners = [1.02, 0.9, 1.05, 0.84, 0.98, 1.08, 0.88]
    return grid(d ? 7 : 14, line.length - 1, (u, v) => {
      const [r, y] = line[Math.round(v * (line.length - 1))]!, a = u * TURN, c = u * 7, i = Math.floor(c + 1e-6) % 7, f = c - Math.floor(c + 1e-6), A = corners[i]!, B = corners[(i + 1) % 7]!, p = (k: number, w: number): V3 => [Math.cos((k / 7) * TURN) * w * r, y, Math.sin((k / 7) * TURN) * w * r * 0.78], [x, , z] = p(i, A), [X, , Z] = p(i + 1, B)
      const w = 1 + 0.05 * Math.sin(a * 2 + 1) + 0.03 * Math.sin(a * 5), soft = y * 0.92 + 0.012 * Math.sin(a * 3) * r
      return { p: [Math.cos(a) * r * w, soft, Math.sin(a) * r * w * 0.8], q: [x + (X - x) * f, y, z + (Z - z) * f], g: [Math.cos(a) * r, y * 3, Math.sin(a) * r * 0.8] }
    })
  } },
}
const made = new Map<string, THREE.BufferGeometry>()
/** The form of one base, made once for the whole window. Its aPlain and aPlainSharp say where each corner goes when the form turns into its simple body. */
export function formOf(base: ShapeBase, detail: Detail = 0): THREE.BufferGeometry {
  const has = made.get(base + detail)
  if (has) return has
  const g = FORMS[base].make(detail), whole = detail ? FORMS[base].make(0) : g // all details of a form have the size and the place of the whole one
  whole.computeBoundingBox()
  const { min, max } = whole.boundingBox!, k = 1 / Math.max(max.x - min.x, max.z - min.z, max.y - min.y), sharp = whole.attributes.aSharp!, x = -(min.x + max.x) / 2, z = -(min.z + max.z) / 2
  let low = Infinity
  for (let i = 0; i < sharp.count; i++) low = Math.min(low, sharp.getY(i))
  const to = (y: number) => new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(x, -y, z)), run = g.attributes.aRun!, at = new Float32Array(run.count * 4), was = min.y
  g.attributes.position!.applyMatrix4(to(was)); g.attributes.aSharp!.applyMatrix4(to(low))
  g.computeVertexNormals(); g.computeBoundingBox()
  for (let i = 0; i < run.count; i++) at.set([run.getX(i), run.getY(i), run.getZ(i), FORMS[base].speck], i * 4)
  g.setAttribute('aRun', new THREE.BufferAttribute(at, 4))
  if (detail < 2) onto(g, formOf(base, 2))
  made.set(base + detail, g)
  return g
}
/** For each corner the nearest point of the simple body, on its round and on its sharp one. */
function onto(g: THREE.BufferGeometry, simple: THREE.BufferGeometry) {
  const a = g.attributes.position as THREE.BufferAttribute, b = simple.attributes.position as THREE.BufferAttribute, c = simple.attributes.aSharp as THREE.BufferAttribute, light = simple.attributes.normal as THREE.BufferAttribute, index = simple.index!.array, round = new Float32Array(a.count * 3), sharp = new Float32Array(a.count * 3), normal = new Float32Array(a.count * 3)
  const p = new THREE.Vector3(), q = new THREE.Vector3(), w = new THREE.Vector3(), best = new THREE.Vector3(), t = new THREE.Triangle(), u = new THREE.Triangle()
  for (let i = 0; i < a.count; i++) {
    let least = Infinity; p.fromBufferAttribute(a, i)
    for (let f = 0; f < index.length; f += 3) {
      t.setFromAttributeAndIndices(b, index[f]!, index[f + 1]!, index[f + 2]!)
      if (t.getArea() < 1e-9) continue
      const d = t.closestPointToPoint(p, q).distanceToSquared(p)
      if (d >= least || !t.getBarycoord(q, w)) continue
      least = d; best.copy(q)
      for (const [from, to] of [[c, sharp], [light, normal]] as const) { u.setFromAttributeAndIndices(from, index[f]!, index[f + 1]!, index[f + 2]!); new THREE.Vector3().addScaledVector(u.a, w.x).addScaledVector(u.b, w.y).addScaledVector(u.c, w.z).toArray(to, i * 3) }
    }
    round.set([best.x, best.y, best.z], i * 3)
  }
  g.setAttribute('aPlain', new THREE.BufferAttribute(round, 3)); g.setAttribute('aPlainSharp', new THREE.BufferAttribute(sharp, 3)); g.setAttribute('aPlainNormal', new THREE.BufferAttribute(normal, 3))
}

// ---- how they look

/**
 * aTint: colour and size in metres. aLook: gloss, how much light goes through, roughness, edges. aMore: lines along it, metal, glow, and a number of its own (for a simple body: how high the corner is).
 * How large a piece is on the screen decides alone if its form or its simple body is drawn, so there is always one of them. It is worked out from the middle of the piece, in the same way for the picture, the shadow and the mirror.
 * uBase is a corner of the land near the camera in whole metres, and uLow is the camera from there: far from the start the numbers stay exact.
 */
const EYE = `uniform vec3 uBase,uLow;uniform float uScale;uniform vec2 uPx;attribute vec4 aTint,aLook,aMore;varying vec4 vTint,vRun,vLook,vMore;varying float vUp,vFade;
float dots(vec3 at){return aTint.w*uScale/max(length((modelMatrix[3].xyz-uBase)+(at-uLow)),.01);}\n`
const IN = `${EYE}attribute vec3 aSharp,aPlain,aPlainSharp,aPlainNormal;attribute vec4 aRun;\n`, IN_FAR = `${EYE}attribute vec3 aAt;\n`
const GIVE = 'vTint=aTint;vLook=aLook;vMore=aMore;'
const MOVE = `#include <begin_vertex>
  float px=dots(instanceMatrix[3].xyz),sharp=smoothstep(.12,.6,aLook.w);vFade=1.-smoothstep(uPx.x,uPx.x*${SOFT.toFixed(2)},px);
  transformed=px<=uPx.x?vec3(0.):mix(mix(position,aSharp,sharp),mix(aPlain,aPlainSharp,sharp),vFade);vRun=aRun;vUp=transformed.y;${GIVE}`
/** Its light goes over to that of the simple body too. */
const BEND = '#include <beginnormal_vertex>\nobjectNormal=normalize(mix(objectNormal,aPlainNormal,1.-smoothstep(uPx.x,uPx.x*' + SOFT.toFixed(2) + ',dots(instanceMatrix[3].xyz)))+vec3(0.,1e-4,0.));'
const MOVE_FAR = `#include <begin_vertex>
  float px=dots(aAt);if(px>uPx.x||px<uPx.y)transformed=aAt;vFade=1.;vRun=vec4(0.);vUp=aMore.w;${GIVE}`
/** soft(p): spots from 0 to 1 that go over into each other. */
export const SOFT_NOISE = `float dot1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float soft(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(dot1(i),dot1(i+e.yxx),f.x),mix(dot1(i+e.xyx),dot1(i+e.yyx),f.x),f.y),mix(mix(dot1(i+e.xxy),dot1(i+e.yxy),f.x),mix(dot1(i+e.xyy),dot1(i+e.yyy),f.x),f.y),f.z);}\n`
const NOISE = `varying vec4 vTint,vRun,vLook,vMore;varying float vUp,vFade;\n${SOFT_NOISE}`
type Uniforms = Record<'uBase' | 'uLow' | 'uScale' | 'uPx', THREE.IUniform>
function look(what: 'solid' | 'clear' | 'far', u: Uniforms): THREE.MeshStandardMaterial {
  const clear = what === 'clear', far = what === 'far', m = new THREE.MeshStandardMaterial({ transparent: clear, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }) // the offset: a thin sheet lies over the ground, also from far away
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = (far ? IN_FAR : IN) + s.vertexShader.replace('#include <begin_vertex>', far ? MOVE_FAR : MOVE).replace('#include <beginnormal_vertex>', far ? '#include <beginnormal_vertex>' : BEND)
    s.fragmentShader = NOISE + s.fragmentShader
      // Large spots, small bits, and lines along its fibres. What is glossy and clear has little of it. Of all this nothing is left when it is a simple body.
      .replace('#include <color_fragment>', `diffuseColor.rgb=vTint.rgb;float form=1.-vFade,wide=length(fwidth(vRun.xyz)),big=0.,small=0.,bit=0.,line=0.,dull=(.35+.65*vLook.z)*(1.-.75*vLook.y)*form;
        ${far ? '' : `vec3 at=vRun.xyz+vMore.w*vec3(17.,31.,53.);
        if(vFade<1.){float fine=smoothstep(.12,.02,wide);big=soft(at*2.6)-.5;small=(soft(at*17.)-.5)*fine;bit=(soft(at*42.)-.5)*smoothstep(.04,.008,wide);line=((soft(at*vec3(1.4,15.,15.))-.5)*smoothstep(.16,.04,wide)+.6*(soft(at*vec3(3.,38.,38.))-.5)*smoothstep(.05,.015,wide))*form;}
        float tone=dull*(.5*big+mix(.3,.75,vRun.w)*small+vRun.w*1.1*bit)+.95*vMore.x*line+.16*vLook.w*dull*sin(at.y*9.+big*5.);
        diffuseColor.rgb*=max(.25,1.+tone);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.13,1.,.82),clamp(big*1.6*dull,-.6,.6));`}
        big*=form;small*=form;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),.25*vLook.y*vFade);
        diffuseColor.rgb*=mix(.58,1.,smoothstep(0.,.17,vUp));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vLook.z+.25*dull*small,.07,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMore.y*.5;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);normal=normalize(mix(normal,normalize(cross(dx,dy)),smoothstep(.25,.6,vLook.w)));
        ${far ? '' : '#define BUMPS'}
        #ifdef BUMPS
        if(vFade<1.){float h=dull*(.018*small+.012*vRun.w*bit)+.02*vMore.x*line+.03*dull*big+.03*vMore.y*soft(at*6.)*form;vec2 dh=vec2(dFdx(h),dFdy(h))*length(dx)/max(wide,1e-5);
        vec3 r1=cross(-dy,normal),r2=cross(normal,-dx);float det=dot(-dx,r1);vec3 grad=sign(det)*(dh.x*r1+dh.y*r2);normal=normalize(abs(det)*normal-grad*1.4);}
        #endif`)
      // The sky and the ground in its gloss come from the lamp of the sky, so they go dark with the night.
      .replace('#include <opaque_fragment>', `vec3 tint=diffuseColor.rgb/max(.08,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))),way=normalize(vViewPosition),back=reflect(-way,normal);float rim=pow(1.-saturate(dot(way,normal)),4.);
        #if NUM_HEMI_LIGHTS>0
        vec3 sky=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,smoothstep(-.35,.75,dot(back,hemisphereLights[0].direction)+.35*big+.15*small))*RECIPROCAL_PI;
        #else
        vec3 sky=ambientLightColor*RECIPROCAL_PI;
        #endif
        outgoingLight+=sky*mix(vec3(1.),tint,vMore.y)*vLook.x*mix(mix(.07,.8,rim),1.25+rim,vMore.y)*(1.2-vLook.z);
        outgoingLight+=mix(tint,vec3(1.),.1)*vMore.z*(.12+1.5*pow(saturate(dot(way,normal)),2.)*(.75+.8*big+.4*small));
        ${clear ? `float through=saturate((vLook.y-.2)*1.25)*(1.-.4*vLook.z)*form;vec3 in1=refract(-way,normal,.67);float vein=smoothstep(.42,.75,soft(vRun.xyz*3.+in1*2.2+vMore.w*9.));
        outgoingLight*=1.-.45*through;outgoingLight+=mix(tint,vec3(1.),.25)*(sky+directLight.color*.08)*through*(.3*smoothstep(.4,0.,vUp)+.9*vein*vLook.w+.6*rim);diffuseColor.a=mix(1.-.72*through,1.,rim);` : ''}
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `kinds ${what}`
  return m
}
function shade(far: boolean, u: Uniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = (far ? IN_FAR : IN) + s.vertexShader.replace('#include <begin_vertex>', far ? MOVE_FAR : MOVE) }
  m.customProgramCacheKey = () => `kinds shade ${far}`
  return m
}

// ---- the crowd

type Group = { base: ShapeBase; clear: boolean; mesh: THREE.InstancedMesh; tint: THREE.InstancedBufferAttribute; look: THREE.InstancedBufferAttribute; more: THREE.InstancedBufferAttribute; n: number; room: number }
type Area = { list: Piece[]; mesh: THREE.Mesh; big: number }
type Near = { p: Piece; d: number; px: number }
const TALL: ReadonlySet<ShapeBase> = new Set(['lump', 'rod', 'block', 'vessel', 'ring'])
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), V = new THREE.Vector3(), W = new THREE.Vector3()
/** A number of its own for each place, always the same, so that two pieces of one kind are not twins. */
const own = (p: Piece) => fixed(Math.round(p.x * 100) * 0.0131 + Math.round(p.z * 100) * 0.0377)
const wide = (p: Piece) => p.shape.size * (p.scale ?? 1)
const alike = (a: Piece, b: Piece) => a.x === b.x && a.y === b.y && a.z === b.z && a.turn === b.turn && a.scale === b.scale && (Object.keys(a.shape) as (keyof Shape)[]).every(k => a.shape[k] === b.shape[k])
const good = (p: Piece) => Number.isFinite(p.x + p.y + p.z + p.turn + wide(p)) && wide(p) > 0 // one broken piece may not take the others away
export const mixed = (edge: number) => { const t = Math.min(1, Math.max(0, (edge - 0.12) / 0.48)); return t * t * (3 - 2 * t) } // as smoothstep in the shader
export const edgeOf = (s: Shape) => s.edge * (FORMS[s.base].edge ?? 1)
/** Where a piece lies, from a point near it, with the small differences of its own. The form and the simple body are both made with it. */
function lie(p: Piece, x: number, z: number): THREE.Matrix4 {
  const w = wide(p), o = own(p), a = 0.88 + 0.24 * o, b = 0.88 + 0.24 * fixed(o * 97)
  return M.compose(P.set(p.x - x, p.y, p.z - z), Q.setFromAxisAngle(UP, p.turn), S.set(w * a, w * b, w / Math.sqrt(a * b)))
}
const tintOf = (p: Piece) => C.setHex(p.shape.colour).multiplyScalar(0.94 + 0.12 * fixed(own(p) * 31))
/** Pieces in their squares of the land, as set() takes them. */
export function byArea(pieces: readonly Piece[]): { i: number; j: number; pieces: Piece[] }[] {
  const by = new Map<string, { i: number; j: number; pieces: Piece[] }>()
  for (const p of pieces) { const i = Math.floor(p.x / AREA), j = Math.floor(p.z / AREA), k = `${i},${j}`, l = by.get(k); if (l) l.pieces.push(p); else by.set(k, { i, j, pieces: [p] }) }
  return [...by.values()]
}

/**
 * Many pieces in few draw calls. The pieces that are large on the screen, at most level.most, are drawn with their form: one InstancedMesh for each group.
 * All others are simple bodies in one mesh for each area. That mesh holds every piece of its area, and the shader folds away those that show their form: so a walk makes no new mesh.
 * A form turns slowly into its simple body before the change, so nobody sees the change.
 */
export class Crowd {
  readonly root = new THREE.Group() // it stays at 0
  /** For the owner of the scene, for example for a haze. */
  readonly materials: Record<'solid' | 'clear' | 'far', THREE.MeshStandardMaterial>
  #uniforms = { uBase: { value: new THREE.Vector3() }, uLow: { value: new THREE.Vector3() }, uScale: { value: 1 }, uPx: { value: new THREE.Vector2(1, TINY) } }
  #shade = shade(false, this.#uniforms)
  #shadeFar = shade(true, this.#uniforms)
  #level: Level
  #layer: number
  #groups = new Map<string, Group>()
  #areas = new Map<string, Area>()
  #eye = new THREE.Vector3()
  #from = new THREE.Vector3()
  #scale = 0
  #new = true
  /** layer: every mesh is in this layer, and in no other. Children do not take the layers of their parent, so it is said here. NO_MIRROR of garden.ts keeps them out of the water. */
  constructor(scene: THREE.Scene, o: { level?: Level; layer?: number } = {}) {
    this.#level = o.level ?? FINE; this.#layer = o.layer ?? 0
    this.materials = { solid: look('solid', this.#uniforms), clear: look('clear', this.#uniforms), far: look('far', this.#uniforms) }
    scene.add(this.root)
  }
  /** All pieces of one area. An area that did not change needs no call, and costs nothing. None: the area goes away. The pieces are copied, so the caller may change its own ones. The picture is right after the next look(). */
  set(i: number, j: number, pieces: readonly Piece[]): void {
    const key = `${i},${j}`, a = this.#areas.get(key), list = pieces.filter(good)
    if (a && a.list.length === list.length && list.every((p, n) => alike(p, a.list[n]!))) return
    if (a) a.mesh.geometry.dispose()
    if (!list.length) { if (a) { this.root.remove(a.mesh); this.#areas.delete(key); this.#new = true } return }
    const own = list.map(p => ({ ...p, shape: { ...p.shape } })), g = this.#merged(own, i * AREA, j * AREA), big = own.reduce((m, p) => Math.max(m, wide(p)), 0)
    this.#new = true
    if (a) { a.mesh.geometry = g; a.list = own; a.big = big; return }
    const mesh = new THREE.Mesh(g, this.materials.far)
    mesh.position.set(i * AREA, 0, j * AREA); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = this.#shadeFar; mesh.layers.set(this.#layer)
    this.root.add(mesh); this.#areas.set(key, { list: own, mesh, big })
  }
  /** What the camera sees now. Call it before each picture. high: the height of the picture in dots, with the pixel ratio. The near ones are chosen again only after some steps. */
  look(camera: THREE.PerspectiveCamera, high: number): void {
    const eye = this.#eye.setFromMatrixPosition(camera.matrixWorld), scale = (camera.projectionMatrix.elements[5]! * high) / 2, u = this.#uniforms // scale: dots of something 1 m high, 1 m away
    if (!Number.isFinite(eye.x + eye.y + eye.z + scale)) return
    const base = u.uBase.value.set(Math.round(eye.x / AREA) * AREA, 0, Math.round(eye.z / AREA) * AREA)
    u.uLow.value.copy(eye).sub(base); u.uScale.value = scale
    if (this.#new || scale !== this.#scale || this.#from.distanceToSquared(eye) >= STEP * STEP) { this.#new = false; this.#scale = scale; this.#from.copy(eye); this.#choose(eye, base, scale) }
  }
  #choose(eye: THREE.Vector3, base: THREE.Vector3, scale: number) {
    const near: Near[] = [], { px, most } = this.#level, small = this.#uniforms.uPx.value
    // Until the next choice the camera goes less than STEP, so each size is worked out for the largest that it can become.
    for (const a of this.#areas.values()) {
      const s = a.mesh.geometry.boundingSphere!, d = Math.max(0.01, eye.distanceTo(P.copy(s.center).add(a.mesh.position)) - s.radius - STEP), large = (a.big * scale) / d
      a.mesh.visible = large > TINY
      if (large <= px) continue
      let plain = false
      for (const p of a.list) {
        const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), w = wide(p) * scale, q = w / Math.max(0.01, d - STEP)
        if (q > px) near.push({ p, d, px: q })
        if (w / (d + STEP) <= px && q > TINY) plain = true
      }
      a.mesh.visible = plain
    }
    small.x = px
    if (near.length > most) { near.sort((a, b) => b.px - a.px); small.x = near[most]!.px; near.length = most; for (const a of this.#areas.values()) a.mesh.visible ||= a.big * scale > TINY * Math.max(0.01, eye.distanceTo(P.copy(a.mesh.geometry.boundingSphere!.center).add(a.mesh.position)) - a.mesh.geometry.boundingSphere!.radius - STEP) }
    near.sort((a, b) => b.d - a.d) // the furthest first, because clear things are painted over each other

    const count = new Map<string, Near[]>()
    for (const q of near) { const k = groupOf(q.p.shape), l = count.get(k); if (l) l.push(q); else count.set(k, [q]) }
    for (const g of this.#groups.values()) g.n = 0
    for (const [k, l] of count) { const g = this.#room(k, l[0]!.p.shape, l.length); g.mesh.position.copy(base); for (const q of l) this.#put(g, q.p, base) }
    for (const g of this.#groups.values()) {
      g.mesh.count = g.n; g.mesh.visible = g.n > 0
      if (g.n) for (const x of [g.mesh.instanceMatrix, g.tint, g.look, g.more]) { x.clearUpdateRanges(); x.addUpdateRange(0, g.n * x.itemSize); x.needsUpdate = true }
    }
  }
  /** The most draw calls that one picture can cost now, with the shadows. What is behind the camera, or far from the shadows, costs less. */
  get calls(): number {
    let n = 0
    for (const o of this.root.children) if (o.visible) n += o.castShadow ? 2 : 1
    return n
  }
  dispose(): void {
    for (const g of this.#groups.values()) this.#drop(g)
    for (const a of this.#areas.values()) a.mesh.geometry.dispose()
    this.#groups.clear(); this.#areas.clear()
    for (const m of [...Object.values(this.materials), this.#shade, this.#shadeFar]) m.dispose()
    this.root.clear(); this.root.removeFromParent()
  }
  #drop(g: Group) { this.root.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.dispose() }
  /** Room for so many pieces in a group. It grows by doubling, and never gets smaller. */
  #room(key: string, like: Shape, count: number): Group {
    const has = this.#groups.get(key)
    if (has && has.room >= count) return has
    if (has) this.#drop(has)
    let room = 16; while (room < count) room *= 2
    const base = like.base, clear = like.clear >= CLEAR, g = formOf(base, this.#level.detail).clone() // its own corners: shared ones would go away for all groups when one group is made again
    const four = () => new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), tint = four(), look = four(), more = four()
    g.setAttribute('aTint', tint); g.setAttribute('aLook', look); g.setAttribute('aMore', more)
    const mesh = new THREE.InstancedMesh(g, clear ? this.materials.clear : this.materials.solid, room)
    for (const x of [mesh.instanceMatrix, tint, look, more]) x.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false; mesh.castShadow = !clear || TALL.has(base) // a flat clear thing has no shadow that one would miss, and that saves draw calls
    mesh.receiveShadow = !clear; mesh.customDepthMaterial = this.#shade; mesh.layers.set(this.#layer)
    this.root.add(mesh)
    const made = { base, clear, mesh, tint, look, more, n: 0, room }
    this.#groups.set(key, made)
    return made
  }
  #put(g: Group, p: Piece, base: THREE.Vector3) {
    const s = p.shape, i = g.n++
    g.mesh.setMatrixAt(i, lie(p, base.x, base.z)); tintOf(p); g.tint.setXYZW(i, C.r, C.g, C.b, wide(p))
    g.look.setXYZW(i, s.shine, s.clear, s.rough, edgeOf(s)); g.more.setXYZW(i, s.streak, s.metal, s.glow, own(p))
  }
  /** One mesh for all pieces of an area. x and z: where the area begins, so that its numbers stay small and exact. */
  #merged(list: readonly Piece[], x: number, z: number): THREE.BufferGeometry {
    let n = 0, t = 0
    for (const p of list) { const f = formOf(p.shape.base, 2); n += f.attributes.position!.count; t += f.index!.count }
    const at = new Float32Array(n * 3), place = new Float32Array(n * 3), normal = new Int8Array(n * 4), tint = new Float32Array(n * 4), look = new Uint8Array(n * 4), more = new Uint8Array(n * 4), index = n > 65535 ? new Uint32Array(t) : new Uint16Array(t)
    let k = 0, e = 0
    for (const p of list) {
      const s = p.shape, f = formOf(s.base, 2), a = f.attributes, sharp = mixed(edgeOf(s)), w = wide(p), m = lie(p, x, z), first = k
      tintOf(p)
      for (let v = 0; v < a.position!.count; v++, k++) {
        V.fromBufferAttribute(a.position as THREE.BufferAttribute, v).lerp(W.fromBufferAttribute(a.aSharp as THREE.BufferAttribute, v), sharp)
        more.set([255 * s.streak, 255 * s.metal, 255 * s.glow, 255 * Math.min(1, Math.max(0, V.y))], k * 4)
        V.applyMatrix4(m).toArray(place, k * 3); W.fromBufferAttribute(a.normal as THREE.BufferAttribute, v).applyQuaternion(Q)
        normal.set([127 * W.x, 127 * W.y, 127 * W.z], k * 4); tint.set([C.r, C.g, C.b, w], k * 4); look.set([255 * s.shine, 255 * s.clear, 255 * s.rough, 255 * edgeOf(s)], k * 4); at.set([p.x - x, p.y, p.z - z], k * 3)
      }
      for (const i of f.index!.array) index[e++] = first + i
    }
    const g = new THREE.BufferGeometry(), add = (name: string, a: THREE.TypedArray, size: number, part = false) => g.setAttribute(name, new THREE.BufferAttribute(a, size, part))
    add('position', place, 3); add('normal', normal, 4, true); add('aAt', at, 3); add('aTint', tint, 4); add('aLook', look, 4, true); add('aMore', more, 4, true); g.setIndex(new THREE.BufferAttribute(index, 1))
    g.computeBoundingSphere()
    return g
  }
}
/** All forms, for the test and the bench. */
export const forms = (detail: Detail = 0) => SHAPES.map(base => ({ base, form: formOf(base, detail) }))
