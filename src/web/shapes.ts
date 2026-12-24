/** Many pieces of any kind in few draw calls. It imports three and src/shared only. */
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { AREA } from '../shared/ground.ts'
import { SHAPES, type ShapeBase } from '../shared/matter.ts'
import { CLEAR, groupOf, type Shape } from '../shared/shape.ts'

export type Piece = { shape: Shape; x: number; y: number; z: number; turn: number; scale?: number }
/** Metres within which a piece is drawn by itself, and how many of them at most: the nearest. A small piece must be nearer. All others are simple bodies in the one mesh of their area. */
export const FAR = 60, MOST_NEAR = 1500
const STEP = 2 // metres that the camera goes before the near ones are chosen again
// The size of a piece against its distance. Under SMALL it is less than a dot on the screen, and under PLAIN it is about eight dots, where nobody can tell a simple body from its real form.
const SMALL = 0.001, PLAIN = 0.008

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
/** A body from a ball of triangles, or with no detail from a small cube. */
function ball(detail: number, f: (d: V3) => { p: V3; q?: V3 }) {
  let g: THREE.BufferGeometry = detail ? new THREE.IcosahedronGeometry(1, detail) : new THREE.BoxGeometry(1.3, 1.3, 1.3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4)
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
const FORMS: Record<ShapeBase, { speck: number; edge?: number; make: () => THREE.BufferGeometry }> = {
  lump: { speck: 0.35, make: () => { const cut = broken(15, 2.3); return ball(2, d => { const k = 1 + 0.17 * bumpy(d[0] * 1.3, d[1] * 1.3, d[2] * 1.3, 1.7), c = cut(d), low = (y: number) => Math.max(y, -0.62); return { p: [d[0] * k, low(d[1] * k * 0.78), d[2] * k * 0.88], q: [d[0] * c * 1.08, low(d[1] * c * 0.86), d[2] * c * 0.84] } }) } },
  grain: { speck: 1, make: () => {
    const high = (r: number, a: number) => 0.36 * (1 - r * r) ** 1.3 + 0.035 * Math.sin(a * 3 + r * 5) * r * (1 - r) * 4, edge = (a: number) => 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5)
    const parts = [grid(14, 4, (u, v) => { const a = u * TURN, r = v * edge(a); return { p: [Math.cos(a) * r, high(v, a), -Math.sin(a) * r] } })]
    for (let i = 0; i < 22; i++) { // single bits on the heap and round it. The sharper the stuff, the larger they are
      const r = 0.12 + 1.06 * Math.sqrt((i + 0.5) / 22), a = i * 2.39996, y = high(Math.min(1, r), a), w = 0.6 + 0.8 * fixed(i), s = r > 0.9 ? 0.03 * w : 0.001, b = 0.14 * w
      const e = new THREE.Euler(fixed(i + 40) * 3, i, fixed(i + 80) * 3), lay = (d: V3): V3 => new THREE.Vector3(d[0], d[1] * 0.75, d[2] * (1 + 0.25 * d[0])).applyEuler(e).toArray()
      parts.push(moved(ball(0, d => { const [x, y, z] = lay(d); return { p: [x * s, y * s, z * s], q: [x * b, y * b, z * b] } }), Math.cos(a) * r, y + 0.02, Math.sin(a) * r))
    }
    return mergeGeometries(parts)!
  } },
  rod: { speck: 0.15, make: () => grid(7, 7, (u, v) => { // the sharp one is a crystal with a point
    const end = v === 0 || v === 1, t = end ? v : (v * 7 - 1) / 5, x = (t - 0.5) * 2, a = u * TURN, r = (end ? 0 : 1) * (0.08 - 0.02 * t) * (1 + 0.12 * Math.sin(t * 9 + a * 2)), k = v === 0 ? 0 : v === 1 ? 0 : t > 0.99 ? 0.03 : 0.2 - 0.04 * Math.abs(x)
    const bend = 0.035 * Math.sin(t * 4.2) + 0.012 * Math.sin(t * 11)
    return { p: [x, Math.sin(a) * r, Math.cos(a) * r + bend], q: [t > 0.79 && t < 0.99 ? 0.66 : x, Math.sin(a) * k, Math.cos(a) * k * 0.9], g: [x * 0.9, Math.sin(a) * 0.7, Math.cos(a) * 0.7] }
  }) },
  sheet: { speck: 0.1, make: () => {
    const side = (up: number) => grid(9, 7, (u, v) => {
      const s = up > 0 ? u : 1 - u, a = s * 2 - 1, b = v * 2 - 1, x = a * (1 + 0.05 * Math.sin(b * 5)) , z = b * (0.72 + 0.05 * Math.sin(a * 4 + 1)), rim = Math.max(Math.abs(a), Math.abs(b)), thin = rim > 0.99 ? 0 : 0.011 * up
      return { p: [x, 0.09 + 0.055 * Math.sin(x * 3.1 + z * 1.4) + 0.045 * Math.sin(z * 5 - x * 1.7) + 0.12 * Math.max(0, x * z) * Math.abs(x) + thin, z], q: [a * (1 + 0.09 * fixed(Math.round(v * 7))), 0.04 + 0.03 * a * b + 1.6 * thin, b * (0.7 + 0.08 * fixed(Math.round(s * 9) + 20))], g: [x, thin * 9, z * 1.2] }
    }, false)
    return mergeGeometries([side(1), side(-1)])!
  } },
  block: { speck: 0.4, make: () => {
    let g: THREE.BufferGeometry = new THREE.BoxGeometry(2, 2, 2, 4, 3, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4)
    const a = g.attributes.position!, p: number[] = [], q: number[] = [], out = (v: number) => (Math.abs(v) > 0.99 ? v : Math.abs(v) > 0.3 ? v * (0.88 / Math.max(Math.abs(v), 0.33)) * (Math.abs(v) > 0.45 ? 1 : 0.42) : v)
    for (let i = 0; i < a.count; i++) {
      const x = out(a.getX(i)), y = out(a.getY(i)), z = out(a.getZ(i)), k = 1 / Math.max(1, (Math.abs(x) ** 9 + Math.abs(y) ** 9 + Math.abs(z) ** 9) ** (1 / 9)), b = 1 + 0.025 * bumpy(x, y, z, 4)
      p.push(x * k * b, y * k * b * 0.56, z * k * b * 0.62); q.push(x * (1 + 0.04 * y) + 0.05 * z, y * (0.56 + 0.05 * x), z * (0.62 - 0.05 * y))
    }
    return body(p, q, p, [...g.index!.array])
  } },
  vessel: { speck: 0.2, edge: 0.15, make: () => { // the last points are the inside
    const line = [[0, 0], [0.5, 0], [0.86, 0.34], [0.98, 0.78], [0.8, 1.2], [0.72, 1.32], [0.84, 1.45], [0.76, 1.45], [0.64, 1.3], [0.86, 0.8], [0.5, 0.12], [0, 0.1]] as const
    return grid(15, line.length - 1, (u, v) => { const [r, y] = line[Math.round(v * (line.length - 1))]!, a = u * TURN, w = 1 + 0.025 * Math.sin(a * 2 + y * 2); return { p: [Math.cos(a) * r * w, y, Math.sin(a) * r * w], g: [a * 0.2, y * 1.6, 0] } })
  } },
  thread: { speck: 0.05, edge: 0, make: () => tube(4, 58, v => { const a = v * TURN * 3.35, out = v > 0.93 ? (v - 0.93) * 5 : 0, r = 0.78 + 0.1 * Math.sin(v * 17) - 0.05 * Math.cos(a) + out; return [Math.cos(a) * r, out ? 0.075 : 0.075 + 0.1 * Math.sin(v * 3.3) ** 2 + 0.05 * Math.sin(a * 1.5) ** 2, Math.sin(a) * r * 0.86] }, 0.062) },
  drop: { speck: 0.05, make: () => {
    const pool = (n: number, r: number, h: number, s: number) => grid(n, 3, (u, v) => { const a = u * TURN, w = r * (1 + 0.13 * Math.sin(a * 2 + s) + 0.09 * Math.sin(a * 3 - s) + 0.03 * Math.sin(a * 5)), t = [0, 0.6, 0.93, 1][Math.round(v * 3)]!; return { p: [Math.cos(a) * w * t, h * Math.sqrt(1 - t ** 4) * (1 + 0.1 * Math.cos(a + s)), -Math.sin(a) * w * t] } })
    return mergeGeometries([pool(18, 0.86, 0.2, 1), moved(pool(9, 0.15, 0.11, 2), 1.12, 0, 0.34), moved(pool(8, 0.09, 0.07, 3), 0.98, 0, 0.66), moved(pool(8, 0.11, 0.08, 4), -0.95, 0, -0.62)])!
  } },
  ring: { speck: 0.15, edge: 0.5, make: () => grid(8, 18, (u, v) => { const a = u * TURN, b = v * TURN, r = 0.19 * (1 + 0.07 * Math.sin(b * 3 + 1)), s = 0.16 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return { p: [Math.cos(b) * (0.8 + Math.cos(a) * r), Math.sin(a) * r, -Math.sin(b) * (0.8 + Math.cos(a) * r)], q: [Math.cos(b) * (0.8 + Math.cos(a) * s), Math.sin(a) * s * 0.8, -Math.sin(b) * (0.8 + Math.cos(a) * s)], g: [b * 0.8, Math.sin(a) * 0.6, Math.cos(a) * 0.6] } }) },
  plate: { speck: 0.3, make: () => { // two thin layers, the upper one broken off a little earlier
    const line = [[0, 0], [0.96, 0], [1, 0.07], [0.97, 0.12], [0.9, 0.125], [0.86, 0.19], [0.5, 0.2], [0, 0.2]] as const, corners = [1.02, 0.9, 1.05, 0.84, 0.98, 1.08, 0.88]
    return grid(14, line.length - 1, (u, v) => {
      const [r, y] = line[Math.round(v * (line.length - 1))]!, a = u * TURN, c = u * 7, i = Math.floor(c + 1e-6) % 7, f = c - Math.floor(c + 1e-6), A = corners[i]!, B = corners[(i + 1) % 7]!, p = (k: number, w: number): V3 => [Math.cos((k / 7) * TURN) * w * r, y, Math.sin((k / 7) * TURN) * w * r * 0.78], [x, , z] = p(i, A), [X, , Z] = p(i + 1, B)
      const w = 1 + 0.05 * Math.sin(a * 2 + 1) + 0.03 * Math.sin(a * 5), soft = y * 0.92 + 0.012 * Math.sin(a * 3) * r
      return { p: [Math.cos(a) * r * w, soft, Math.sin(a) * r * w * 0.8], q: [x + (X - x) * f, y, z + (Z - z) * f], g: [Math.cos(a) * r, y * 3, Math.sin(a) * r * 0.8] }
    })
  } },
}
const made = new Map<ShapeBase, THREE.BufferGeometry>()
/** The form of one base, made once for the whole window. */
export function formOf(base: ShapeBase): THREE.BufferGeometry {
  const has = made.get(base)
  if (has) return has
  const g = FORMS[base].make(); g.computeBoundingBox()
  const { min, max } = g.boundingBox!, k = 1 / Math.max(max.x - min.x, max.z - min.z, max.y - min.y), sharp = g.attributes.aSharp!, x = -(min.x + max.x) / 2, z = -(min.z + max.z) / 2
  let low = Infinity
  for (let i = 0; i < sharp.count; i++) low = Math.min(low, sharp.getY(i))
  g.attributes.position!.applyMatrix4(new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(x, -min.y, z)))
  sharp.applyMatrix4(new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(x, -low, z)))
  g.computeVertexNormals(); g.computeBoundingBox()
  const run = g.attributes.aRun!, at = new Float32Array(run.count * 4)
  for (let i = 0; i < run.count; i++) at.set([run.getX(i), run.getY(i), run.getZ(i), FORMS[base].speck], i * 4)
  g.setAttribute('aRun', new THREE.BufferAttribute(at, 4))
  made.set(base, g)
  return g
}
/** The simple body for far away: 8 corners, 12 sides, as wide and high as the form. top: how much narrower it is above. */
const TOP: Record<ShapeBase, number> = { lump: 0.72, grain: 0.25, rod: 1, sheet: 0.95, block: 0.95, vessel: 0.8, thread: 0.85, drop: 0.7, ring: 0.9, plate: 0.9 }
const SIDES = [0, 5, 4, 0, 1, 5, 1, 6, 5, 1, 2, 6, 2, 7, 6, 2, 3, 7, 3, 4, 7, 3, 0, 4, 4, 6, 7, 4, 5, 6, 0, 2, 1, 0, 3, 2] // looking from outside
const simple = new Map<ShapeBase, Float32Array>()
function simpleOf(base: ShapeBase): Float32Array {
  let a = simple.get(base)
  if (!a) {
    const s = formOf(base).boundingBox!.getSize(new THREE.Vector3()), t = TOP[base], w = s.x * 0.46, d = s.z * 0.46
    simple.set(base, (a = Float32Array.from([-w, 0, d, w, 0, d, w, 0, -d, -w, 0, -d, -w * t, s.y, d * t, w * t, s.y, d * t, w * t, s.y, -d * t, -w * t, s.y, -d * t])))
  }
  return a
}

// ---- how they look

/** aLook: gloss, how much light goes through, roughness, edges. aMore: lines along it, metal, glow, and a number of its own. */
const IN = 'attribute vec3 aSharp;attribute vec4 aRun,aLook,aMore;varying vec4 vRun,vLook,vMore;varying float vUp;\n'
const MOVE = '#include <begin_vertex>\ntransformed=mix(position,aSharp,smoothstep(.12,.6,aLook.w));vRun=aRun;vLook=aLook;vMore=aMore;vUp=transformed.y;'
const NOISE = `varying vec4 vRun,vLook,vMore;varying float vUp;
float dot1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float soft(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(dot1(i),dot1(i+e.yxx),f.x),mix(dot1(i+e.xyx),dot1(i+e.yyx),f.x),f.y),mix(mix(dot1(i+e.xxy),dot1(i+e.yxy),f.x),mix(dot1(i+e.xyy),dot1(i+e.yyy),f.x),f.y),f.z);}\n`
function look(clear: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ transparent: clear, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }) // the offset: a thin sheet lies over the ground, also from far away
  m.onBeforeCompile = s => {
    s.vertexShader = IN + s.vertexShader.replace('#include <begin_vertex>', MOVE)
    s.fragmentShader = NOISE + s.fragmentShader
      // Large spots, small bits, and lines along its fibres. What is glossy and clear has little of it.
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 at=vRun.xyz+vMore.w*vec3(17.,31.,53.);float wide=length(fwidth(vRun.xyz)),fine=smoothstep(.12,.02,wide);
        float big=soft(at*2.6)-.5,small=(soft(at*17.)-.5)*fine,bit=(soft(at*42.)-.5)*smoothstep(.04,.008,wide),line=(soft(at*vec3(1.4,15.,15.))-.5)*smoothstep(.16,.04,wide)+.6*(soft(at*vec3(3.,38.,38.))-.5)*smoothstep(.05,.015,wide);
        float dull=(.35+.65*vLook.z)*(1.-.75*vLook.y);
        float tone=dull*(.5*big+mix(.3,.75,vRun.w)*small+vRun.w*1.1*bit)+.95*vMore.x*line+.16*vLook.w*dull*sin(at.y*9.+big*5.);
        diffuseColor.rgb*=max(.25,1.+tone);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.13,1.,.82),clamp(big*1.6*dull,-.6,.6));
        diffuseColor.rgb*=mix(.58,1.,smoothstep(0.,.17,vUp));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vLook.z+.25*dull*small,.07,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMore.y*.5;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);normal=normalize(mix(normal,normalize(cross(dx,dy)),smoothstep(.25,.6,vLook.w)));
        {float h=dull*(.018*small+.012*vRun.w*bit)+.02*vMore.x*line+.03*dull*big+.03*vMore.y*soft(at*6.);vec2 dh=vec2(dFdx(h),dFdy(h))*length(dx)/max(wide,1e-5);
        vec3 r1=cross(-dy,normal),r2=cross(normal,-dx);float det=dot(-dx,r1);vec3 grad=sign(det)*(dh.x*r1+dh.y*r2);normal=normalize(abs(det)*normal-grad*1.4);}`)
      // The sky and the ground in its gloss come from the lamp of the sky, so they go dark with the night.
      .replace('#include <opaque_fragment>', `vec3 tint=diffuseColor.rgb/max(.08,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))),way=normalize(vViewPosition),back=reflect(-way,normal);float rim=pow(1.-saturate(dot(way,normal)),4.);
        #if NUM_HEMI_LIGHTS>0
        vec3 sky=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,smoothstep(-.35,.75,dot(back,hemisphereLights[0].direction)+.35*big+.15*small))*RECIPROCAL_PI;
        #else
        vec3 sky=ambientLightColor*RECIPROCAL_PI;
        #endif
        outgoingLight+=sky*mix(vec3(1.),tint,vMore.y)*vLook.x*mix(mix(.07,.8,rim),1.25+rim,vMore.y)*(1.2-vLook.z);
        outgoingLight+=mix(tint,vec3(1.),.1)*vMore.z*(.12+1.5*pow(saturate(dot(way,normal)),2.)*(.75+.8*big+.4*small));
        ${clear ? `float through=saturate((vLook.y-.2)*1.25)*(1.-.4*vLook.z);vec3 in1=refract(-way,normal,.67);float vein=smoothstep(.42,.75,soft(vRun.xyz*3.+in1*2.2+vMore.w*9.));
        outgoingLight*=1.-.45*through;outgoingLight+=mix(tint,vec3(1.),.25)*(sky+directLight.color*.08)*through*(.3*smoothstep(.4,0.,vUp)+.9*vein*vLook.w+.6*rim);diffuseColor.a=mix(1.-.72*through,1.,rim);` : ''}
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `kinds ${clear}`
  return m
}
function shade(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  m.onBeforeCompile = s => { s.vertexShader = IN + s.vertexShader.replace('#include <begin_vertex>', MOVE) }
  m.customProgramCacheKey = () => 'kinds shade'
  return m
}

// ---- the crowd

type Group = { base: ShapeBase; clear: boolean; mesh: THREE.InstancedMesh; look: THREE.InstancedBufferAttribute; more: THREE.InstancedBufferAttribute; n: number; room: number }
type Area = { key: string; list: Piece[]; mesh: THREE.Mesh; big: number; near: number }
const TALL: ReadonlySet<ShapeBase> = new Set(['lump', 'rod', 'block', 'vessel', 'ring'])
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color()
/** A number of its own for each place, always the same, so that two pieces of one kind are not twins. */
const own = (p: Piece) => fixed(Math.round(p.x * 100) * 0.0131 + Math.round(p.z * 100) * 0.0377)
const wide = (p: Piece) => p.shape.size * (p.scale ?? 1)
const alike = (a: Piece, b: Piece) => a === b || (a.x === b.x && a.y === b.y && a.z === b.z && a.turn === b.turn && a.scale === b.scale && (a.shape === b.shape || (Object.keys(a.shape) as (keyof Shape)[]).every(k => a.shape[k] === b.shape[k])))

/**
 * Many pieces in few draw calls. The nearest pieces that are not tiny there, at most "most" and not over FAR, are drawn by themselves: one InstancedMesh for each group.
 * All others are simple bodies in one mesh for each area. That mesh holds every piece of its area, and the shader folds away those that are near now: so a walk makes no new mesh.
 */
export class Crowd {
  /** For the owner of the scene: layers, or a haze on the materials. */
  readonly root = new THREE.Group()
  readonly materials = { solid: look(false), clear: look(true), far: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }) }
  #shade = shade()
  #most: number
  #groups = new Map<string, Group>()
  #areas = new Map<string, Area>()
  #uniforms = { uFrom: { value: new THREE.Vector3() }, uNear: { value: 0 }, uSmall: { value: SMALL }, uPlain: { value: PLAIN } }
  #from = new THREE.Vector3(Infinity, 0, 0)
  constructor(scene: THREE.Scene, most = MOST_NEAR) {
    this.#most = Math.max(0, most)
    const m = this.materials.far
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.#uniforms)
      s.vertexShader = 'uniform vec3 uFrom;uniform float uNear,uSmall,uPlain;attribute vec4 aAt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float far=distance((modelMatrix*vec4(aAt.xyz,1.)).xyz,uFrom);if((far<uNear&&aAt.w>=far*uPlain)||aAt.w<far*uSmall)transformed=aAt.xyz;`)
    }
    m.customProgramCacheKey = () => 'kinds far'
    scene.add(this.root)
  }
  /** All pieces there are now. Only the areas where something changed are made again. */
  set(pieces: readonly Piece[]): void {
    const by = new Map<string, Piece[]>()
    for (const p of pieces) {
      if (![p.x, p.y, p.z, p.turn, wide(p)].every(Number.isFinite) || wide(p) <= 0) continue // one broken piece may not take the others away
      const key = `${Math.floor(p.x / AREA)},${Math.floor(p.z / AREA)}`, l = by.get(key)
      if (l) l.push(p); else by.set(key, [p])
    }
    for (const [key, a] of this.#areas) if (!by.has(key)) { this.root.remove(a.mesh); a.mesh.geometry.dispose(); this.#areas.delete(key) }
    for (const [key, list] of by) {
      const a = this.#areas.get(key)
      if (a && a.list.length === list.length && list.every((p, i) => alike(p, a.list[i]!))) continue
      const big = list.reduce((m, p) => Math.max(m, wide(p)), 0), [i, j] = key.split(',').map(Number) as [number, number], g = this.#merged(list, i * AREA, j * AREA)
      if (a) { a.mesh.geometry.dispose(); a.mesh.geometry = g; a.list = list; a.big = big; continue }
      const mesh = new THREE.Mesh(g, this.materials.far); mesh.position.set(i * AREA, 0, j * AREA); mesh.receiveShadow = true; mesh.updateMatrixWorld()
      this.root.add(mesh); this.#areas.set(key, { key, list, mesh, big, near: 0 })
    }
    const at = this.#from.x === Infinity ? undefined : this.#from.clone()
    this.#from.x = Infinity
    if (at) this.look(at)
  }
  /** The camera is here. Call it in each frame: it does something only after some steps. */
  look(from: THREE.Vector3): void {
    if (this.#from.distanceToSquared(from) < STEP * STEP) return
    this.#from.copy(from)
    const near: { p: Piece; d: number; a: Area }[] = [], R = FAR + 1
    for (const a of this.#areas.values()) {
      a.near = 0
      if (from.x < a.mesh.position.x - R || from.x > a.mesh.position.x + AREA + R || from.z < a.mesh.position.z - R || from.z > a.mesh.position.z + AREA + R) continue
      for (const p of a.list) { const d = Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z); if (d < R && wide(p) >= d * PLAIN) near.push({ p, d, a }) }
    }
    near.sort((a, b) => a.d - b.d)
    // The edge between near and far lies in a gap between two distances, so that the shader and this list always agree about each piece.
    let n = near.findIndex(q => q.d >= FAR); if (n < 0) n = near.length
    n = Math.min(n, this.#most)
    const edge = (k: number) => [k ? near[k - 1]!.d : 0, k < near.length ? near[k]!.d : R] as const
    while (n && edge(n)[1] - edge(n)[0] < 0.002) n--
    const [a, b] = edge(n)
    this.#uniforms.uFrom.value.copy(from); this.#uniforms.uNear.value = n ? (a + b) / 2 : 0
    near.length = n

    const count = new Map<string, number>()
    for (const q of near) { q.a.near++; const k = groupOf(q.p.shape); count.set(k, (count.get(k) ?? 0) + 1) }
    for (const g of this.#groups.values()) g.n = 0
    for (const [k, c] of count) this.#room(k, near, c)
    for (let i = n - 1; i >= 0; i--) this.#put(near[i]!.p) // the furthest first, because clear things are painted over each other
    for (const g of this.#groups.values()) {
      g.mesh.count = g.n; g.mesh.visible = g.n > 0
      if (g.n) for (const x of [g.mesh.instanceMatrix, g.mesh.instanceColor!, g.look, g.more]) { x.clearUpdateRanges(); x.addUpdateRange(0, g.n * x.itemSize); x.needsUpdate = true }
    }
    for (const q of this.#areas.values()) { const s = q.mesh.geometry.boundingSphere!; q.mesh.visible = q.near < q.list.length && q.big > SMALL * Math.max(0, from.distanceTo(P.copy(s.center).add(q.mesh.position)) - s.radius) }
  }
  /** The most draw calls that one picture can cost now, with the shadows. What is behind the camera costs less. */
  get calls(): number {
    let n = 0
    for (const g of this.#groups.values()) if (g.mesh.visible) n += g.mesh.castShadow ? 2 : 1
    for (const a of this.#areas.values()) if (a.mesh.visible) n++
    return n
  }
  dispose(): void {
    for (const g of this.#groups.values()) this.#drop(g)
    for (const a of this.#areas.values()) a.mesh.geometry.dispose()
    this.#groups.clear(); this.#areas.clear()
    for (const m of [...Object.values(this.materials), this.#shade]) m.dispose()
    this.root.clear(); this.root.removeFromParent()
  }
  #drop(g: Group) { this.root.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.dispose() }
  /** Room for so many pieces in a group. It grows by doubling, and never gets smaller. */
  #room(key: string, near: { p: Piece }[], count: number) {
    const has = this.#groups.get(key)
    if (has && has.room >= count) return
    const s = has ? { base: has.base, clear: has.clear } : (() => { const { base, clear } = near.find(q => groupOf(q.p.shape) === key)!.p.shape; return { base, clear: clear >= CLEAR } })()
    if (has) this.#drop(has)
    let room = 16; while (room < count) room *= 2
    const g = formOf(s.base).clone() // its own corners: shared ones would go away for all groups when one group is made again
    const look = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), more = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4)
    g.setAttribute('aLook', look); g.setAttribute('aMore', more)
    const mesh = new THREE.InstancedMesh(g, s.clear ? this.materials.clear : this.materials.solid, room)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
    for (const x of [mesh.instanceMatrix, mesh.instanceColor, look, more]) x.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false; mesh.castShadow = !s.clear || TALL.has(s.base); // a flat clear thing has no shadow that one would miss, and that saves draw calls
    mesh.receiveShadow = !s.clear; mesh.customDepthMaterial = this.#shade; mesh.matrixAutoUpdate = false
    this.root.add(mesh)
    this.#groups.set(key, { ...s, mesh, look, more, n: 0, room })
  }
  #put(p: Piece) {
    const g = this.#groups.get(groupOf(p.shape))!, s = p.shape, i = g.n++, w = wide(p), o = own(p), a = 0.88 + 0.24 * o, b = 0.88 + 0.24 * fixed(o * 97)
    g.mesh.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.turn), S.set(w * a, w * b, w / Math.sqrt(a * b))))
    const k = 0.94 + 0.12 * fixed(o * 31); C.setHex(s.colour); g.mesh.instanceColor!.setXYZ(i, C.r * k, C.g * k, C.b * k)
    g.look.setXYZW(i, s.shine, s.clear, s.rough, s.edge * (FORMS[s.base].edge ?? 1)); g.more.setXYZW(i, s.streak, s.metal, s.glow, o)
  }
  /** One mesh for all pieces of an area. x and z: where the area begins, so that its numbers stay small and exact. */
  #merged(list: readonly Piece[], x: number, z: number): THREE.BufferGeometry {
    const n = list.length, p = new Float32Array(n * 24), at = new Float32Array(n * 32), c = new Uint8Array(n * 24), index = n * 8 > 65535 ? new Uint32Array(n * 36) : new Uint16Array(n * 36)
    list.forEach((q, i) => {
      const s = q.shape, w = wide(q), form = simpleOf(s.base), cos = Math.cos(q.turn) * w, sin = Math.sin(q.turn) * w, X = q.x - x, Z = q.z - z
      C.setHex(s.colour).multiplyScalar(0.86).lerp(WHITE, 0.25 * s.clear)
      for (let v = 0; v < 8; v++) {
        const a = form[v * 3]!, y = form[v * 3 + 1]! * w, b = form[v * 3 + 2]!, k = i * 8 + v
        p[k * 3] = X + a * cos + b * sin; p[k * 3 + 1] = q.y + y; p[k * 3 + 2] = Z - a * sin + b * cos
        at[k * 4] = X; at[k * 4 + 1] = q.y; at[k * 4 + 2] = Z; at[k * 4 + 3] = w
        c[k * 3] = C.r * 255; c[k * 3 + 1] = C.g * 255; c[k * 3 + 2] = C.b * 255
      }
      for (let e = 0; e < 36; e++) index[i * 36 + e] = i * 8 + SIDES[e]!
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aAt', new THREE.BufferAttribute(at, 4)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(new THREE.BufferAttribute(index, 1))
    g.computeBoundingSphere()
    return g
  }
}
const WHITE = new THREE.Color(1, 1, 1)
/** All forms, for the test and the bench. */
export const forms = () => SHAPES.map(base => ({ base, form: formOf(base) }))
