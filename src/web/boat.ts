/** The wood on the water: a log, logs with their ropes, a raft, and a log that he hollows until it is a boat. How it moves on the waves, the lines in the water round it, and the ice that holds it in the winter. Only with "boat". See src/shared/boat.ts. */
import * as THREE from 'three'
import { woodAt } from '../shared/aboard.ts'
import { adrift, bobOf, FROZEN, HULLS, LOG, rocks, Sea, wavesOf, type BoatShown } from '../shared/boat.ts'
import { ground, WATER } from '../shared/land.ts'
import { hash } from '../shared/made.ts'
import { poseAt, type State } from '../shared/state.ts'
import { yearAt } from '../shared/seasons.ts'
import { air, HAZE, NO_MIRROR } from './air.ts'
import type { Bare } from './cover.ts'
import { heap } from './goods.ts'
import { BARK, LIGHT, lying, ONE, Parts, WOOD, type Kind, type V3 } from './parts.ts'
import { lake } from './water.ts'

type Shown = BoatShown['all'][number]
const MOST = 4, SEES = 60, D = 2 * LOG.r, ROPE = 0x9a7c48, OLD_ROPE = 0x75643f
const soft = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b)

/** A rope that goes along these points. */
const cord = (o: Parts, pts: V3[], r: number, colour: number, closed = false, n = pts.length * 3) => o.with(() => o.plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), n, r, 5, closed), colour))

/** The logs lie side by side along z. The middle of their top is the middle of the thing, so his feet stand on 0. */
function logs(o: Parts, b: Shown) {
  const { n, tied } = b, at = (i: number) => (i - (n - 1) / 2) * D, L = LOG.long, R = LOG.r, loose = (i: number) => i >= tied
  const top = (i: number) => (loose(i) ? -0.02 - 0.02 * Math.sin(i * 5) : 0), apart = (i: number) => (loose(i) ? 0.05 * (i - tied + 1) * Math.sign(at(i) || 1) : 0)
  for (let i = 0; i < n; i++) {
    const long = L * (1 + 0.09 * Math.sin(i * 3.7 + 1)), thick = R * (0.96 + 0.07 * Math.sin(i * 2.3)), dz = 0.05 * Math.sin(i * 5.1), dx = loose(i) && n > 1 ? 0.05 * Math.sin(i * 7 + 2) : 0, y = -R + top(i)
    const [a, c]: [V3, V3] = [[at(i) + apart(i) - dx, y, dz - long / 2], [at(i) + apart(i) + dx, y, dz + long / 2]]
    o.pole(...(i % 2 ? [c, a] : [a, c]) as [V3, V3], thick, [BARK[0] * (1.06 + 0.14 * Math.sin(i * 4.1)), BARK[1] * (1.06 + 0.12 * Math.sin(i * 4.1)), BARK[2] * 1.06])
  }
  const hue = b.loose ? OLD_ROPE : ROPE, r = 0.0105
  if (b.beams) for (const z of [-0.62, 0.62]) {
    const w = (n * D) / 2 + 0.09
    o.pole([-w, 0.034, z], [w, 0.034, z + 0.03], 0.04, [BARK[0] * 0.72, BARK[1] * 0.68, BARK[2] * 0.66])
    // Over the pole, down between the logs, under the log and up again.
    for (let i = 0; i < Math.min(n, tied); i++) {
      const x = at(i), s = i % 2 ? 0.05 : -0.05, slack = b.loose && i > n - 3 ? 0.035 : 0
      cord(o, [[x - R * 0.96, -0.02, z - s], [x - R * 0.5, 0.066 + slack, z - s * 0.5], [x, 0.089 + slack, z], [x + R * 0.5, 0.066 + slack, z + s * 0.6], [x + R * 0.98, -0.02, z + s], [x + R * 0.8, -R * 1.75, z + s], [x, -D - 0.012, z], [x - R * 0.8, -R * 1.75, z - s]], r, hue, true, 26)
    }
  } else for (const z of [-0.6, 0.6]) for (let i = 0; i + 1 < Math.min(n, tied); i++) for (const k of [0, 1]) { // two turns round each two logs
    const a = at(i), c = at(i + 1), h = r * 0.7, q = z + (i % 2 ? 0.045 : -0.045) + k * 0.028, slack = b.loose && i > n - 4 ? 0.03 : 0
    cord(o, [[a - R - h, -R, q], [a - R * 0.7, -R * 0.26 + h, q], [a, h, q], [(a + c) / 2, h + 0.004 + slack - 0.008, q + 0.008], [c, h, q], [c + R * 0.7, -R * 0.26 + h, q], [c + R + h, -R, q], [c, -D - h, q], [a, -D - h, q]], r, hue, true, 24)
  }
  if (tied >= n && n > 2) for (const [z, s] of [[-0.6, 1], [0.6, -1]] as const) { // the end of the rope, with a knot
    const x = at(n - 1) - 0.04, y = b.beams ? 0.09 : 0.012, h = b.loose ? 0.4 : 0.16
    o.with(() => o.plain(new THREE.SphereGeometry(0.026, 7, 6).scale(1.2, 0.8, 1), hue, [x, y, z]))
    cord(o, [[x, y, z], [x + 0.05, y - 0.005, z + 0.05 * s], [x + 0.09, 0.012, z + h * 0.7 * s], [x + 0.05, 0.008, z + h * s]], r * 0.9, hue)
  }
}

/** One log that is hollow as far as he came. deep: 0 to 1. Its inside is a height over the plane, so each depth is a whole form. */
function hull(o: Parts, deep: number, black: boolean) {
  const NU = 34, NV = 18, L = HULLS.long / 2, W = HULLS.wide / 2, shape = soft(deep, 0.55, 1), cy = 0.07, ch = 0.2
  // Its ends are cut straight at first, and come to a round point in the end.
  const w = (u: number) => W * (0.92 + 0.08 * Math.cos(u * 1.4)) * (1 - shape * 0.88 * Math.abs(u) ** 3.4), up = (u: number) => shape * 0.075 * u * u * u * u
  const inner = 0.34 + 0.52 * deep, lip = 0.8, rim = cy + ch * 0.6, floor = rim * (1 - Math.min(1, deep * 1.05) ** 0.7)
  const top = (u: number, x: number) => cy + up(u) + ch * Math.sqrt(Math.max(0, 1 - x * x)), wob = (u: number, x: number) => 0.006 * Math.sin(u * 23 + x * 7) + 0.005 * Math.sin(u * 41 - x * 13)
  const carved = (u: number, x: number) => { const q = Math.max(Math.abs(x) / lip, Math.abs(u) / inner), k = 1 - soft(q, 0.8, 1); return deep > 0.02 ? Math.min(top(u, x), THREE.MathUtils.lerp(cy + up(u) + ch * 1.02, floor + wob(u, x) + 0.06 * x * x, k)) : top(u, x) }
  // More rows where the walls of the hollow stand.
  const us = [...new Set([...Array.from({ length: NU + 1 }, (_, i) => (i / NU) * 2 - 1), ...[0.8, 0.86, 0.92, 0.98, 1].flatMap(k => [k * inner, -k * inner])])].sort((a, b) => a - b), xs = [...new Set([...Array.from({ length: NV + 1 }, (_, i) => -Math.cos((i / NV) * Math.PI)), ...[0.8, 0.86, 0.92, 0.98, 1].flatMap(k => [k * lip, -k * lip])])].sort((a, b) => a - b)
  const grid = (rows: number, cols: number, at: (j: number, i: number) => V3, uv: (j: number, i: number) => [number, number]) => {
    const p: number[] = [], t: number[] = [], index: number[] = []
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { p.push(...at(j, i)); t.push(...uv(j, i)); if (j && i) { const c = j * cols + i; index.push(c - cols - 1, c - 1, c - cols, c - cols, c - 1, c) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(index); g.computeVertexNormals(); return g
  }
  const cols = xs.length, high = (j: number, i: number) => carved(us[j]!, xs[i]!), depth = (j: number, i: number) => Math.max(0, top(us[j]!, xs[i]!) - high(j, i))
  // The inside: pale where the stone scraped it, black where the coals lay, and bark where nobody cut yet.
  o.still(() => {
    o.put('wood', grid(us.length, cols, (j, i) => [xs[i]! * w(us[j]!), high(j, i), us[j]! * L], (j, i) => [xs[i]! * 0.35 + 0.3, us[j]! * L * 1.1]), [1, 1, 1], [0, 0, 0], [0, 0, 0], false, 0, v => {
      const j = Math.floor(v / cols), i = v % cols, d = depth(j, i), cut = soft(d, 0.004, 0.03), u = us[j]!, x = xs[i]!, burnt = Math.max(black ? 0.9 * soft(d, 0.02, 0.07) : 0, 0.42 * soft(0.5 + 0.5 * Math.sin(u * 9 + x * 4) * Math.sin(u * 21 - x * 8), 0.45, 0.95) * soft(d, 0.03, 0.1)), dark = (1 - burnt * 0.9) * (1 - 0.28 * soft(d, 0.05, 0.16))
      return [0, 1, 2].map(k => THREE.MathUtils.lerp(BARK[k]! * 1.05, LIGHT[k]! * 1.5, cut) * dark) as V3
    }, WOOD.plank)
    const N = 20
    o.put('wood', grid(us.length, N + 1, (j, i) => { const a = Math.PI + (i / N) * Math.PI, u = us[j]!, r = 1 + 0.018 * Math.sin(a * 7 + u * 5); return [-Math.cos(a) * w(u) * r, cy + up(u) + ch * Math.sin(a) * (1 - 0.35 * shape * u * u) * r, u * L] }, (j, i) => [(i / N) * 0.9, us[j]! * L * 0.9]), [BARK[0] * 1.12, BARK[1] * 1.08, BARK[2] * 1.05], [0, 0, 0], [0, 0, 0], false, 0, undefined, WOOD.bark)
    // Both ends are cut wood with rings.
    for (const e of [-1, 1]) { const g = new THREE.CircleGeometry(1, 22), a = g.attributes.position!; for (let k = 0; k < a.count; k++) { const y = a.getY(k); a.setXYZ(k, a.getX(k) * w(e) * e, cy + up(e) + y * ch * (y < 0 ? 1 - 0.35 * shape : 1), e * L) } g.computeVertexNormals(); o.put('wood', g, LIGHT, [0, 0, 0], [0, 0, 0], false, 0, undefined, WOOD.cut) }
  })
}

/** Circles that go out from the wood, and two lines behind it when it goes. One flat piece on the water. */
const WAKE = { uTime: { value: 0 }, uGoes: { value: 0 }, uHalf: { value: new THREE.Vector2(0.7, 0.9) }, uSun: lake.uBright, uTo: air.to, uGlow: air.glow }
const wake = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { ...WAKE, uHaze: air.haze, uEnd: { value: 400 } },
  vertexShader: 'varying vec2 vAt;varying vec3 vW;void main(){vAt=position.xz;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `varying vec2 vAt;varying vec3 vW;uniform float uTime,uGoes;uniform vec2 uHalf;uniform vec3 uSun,uTo,uGlow;${HAZE}
  float wn(vec2 p){return sin(p.x*3.1+sin(p.y*2.3))*sin(p.y*2.7+1.7*sin(p.x*1.9));}
  void main(){vec2 q=abs(vAt)-uHalf;float d=length(max(q,0.))+min(max(q.x,q.y),0.);if(d<-.12)discard;
    float n=wn(vAt*1.3+uTime*.2),still=sin(d*19.-uTime*2.1+n*.9)*exp(-d*2.2)*.62;
    // Behind it: two arms, the small waves in them, and turned water in the middle.
    float back=-vAt.y-uHalf.y+.25,arm=abs(vAt.x)-uHalf.x*.8-max(back,0.)*.34,far=exp(-max(back,0.)*.42)*smoothstep(-1.6,.4,back)*smoothstep(5.8,4.,back);
    float lines=(exp(-arm*arm*42.)*(.55+.45*sin(back*7.-arm*9.+n))+.5*exp(-pow(arm+.3,2.)*42.)*sin(back*9.+2.+n))*far;
    float churn=smoothstep(.1,-.25,arm)*far*step(0.,back)*(.25+.5*wn(vAt*vec2(4.2,2.6)+vec2(0.,uTime*1.1)))*.5;
    float h=still*(1.-.4*uGoes)+(lines+churn)*uGoes,edge=smoothstep(.05,.0,abs(d))*(.35+.3*n)*(.4+.6*uGoes);
    float a=clamp(abs(h)*.62+max(edge,0.)*.4,0.,.7)*smoothstep(4.4,3.2,length(vAt-vec2(0.,-.9*uGoes*2.)));
    vec3 light=uHaze*.85+uSun*.14,c=h+edge>0.?light*1.12:uHaze*.18;gl_FragColor=vec4(c,a*(h+edge>0.?1.:.55));
    gl_FragColor.a*=1.-haze(length(vW-cameraPosition),0.,.02);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
})

/** When he steps on it or off it, it is counted from another point, but it does not jump. */
function stays(o: { turn?: number; at: THREE.Vector3; side: number; ahead: number; his?: boolean }, his: boolean, x: number, z: number) {
  const dx = o.at.x - x, dz = o.at.z - z
  if (o.turn !== undefined && o.his === !his && Math.hypot(dx, dz) < 3) { const e = Math.cos(o.turn), f = Math.sin(o.turn); o.side = dx * e - dz * f; o.ahead = dx * f + dz * e }
  o.his = his
}
export class Boats {
  root = new THREE.Group()
  #m: Record<Kind, THREE.Material>
  #all = new Map<string, { key: string; on: THREE.Group; turn?: number; at: THREE.Vector3; side: number; ahead: number; his?: boolean }>()
  #wake?: THREE.Mesh
  #goes = 0
  #ice?: THREE.Mesh; #iced = ''
  #was = 0
  /** The shadows must be drawn again. */
  changed = 0
  constructor(materials: Record<Kind, THREE.Material>) { this.#m = materials }

  update(v: BoatShown | undefined, s: State, now: number, camera: THREE.Camera, all = false): void {
    const { x, z } = camera.position, far = (c: Shown) => Math.hypot(c.x - x, c.z - z), afloat = s.afloat && !s.afloat.land ? s.afloat : undefined
    const list = (v?.all ?? []).filter(c => afloat?.on === c.id || far(c) < SEES).sort((a, b) => far(a) - far(b)).slice(0, MOST), ids = new Set(list.map(c => c.id))
    const dt = all || !this.#was ? 9 : Math.min(9, Math.max(0, (now - this.#was) / 1000)), eased = 1 - Math.exp(-dt * 3.2); this.#was = now
    for (const [id, o] of this.#all) if (!ids.has(id)) { this.#drop(o.on); this.#all.delete(id); this.changed++ }
    let first: { c: Shown; on: THREE.Group; goes: boolean } | undefined
    for (const c of list) {
      const key = [c.kind, c.n, c.tied, c.up, c.beams, c.loose, c.hollow, c.char, c.moored && !(afloat?.on === c.id) ? 'rope' : '', JSON.stringify(c.has ?? '')].join()
      let o = this.#all.get(c.id)
      if (o?.key !== key) { const on = this.#make(c, key.includes('rope')); if (o) this.#drop(o.on); o = { ...(o ?? { at: new THREE.Vector3(), side: 0, ahead: 0 }), key, on }; this.root.add(on); this.#all.set(c.id, o); this.changed++ }
      const { on } = o
      if (c.up) { // on dry land it lies on its lower side
        const y = c.kind === 'boat' ? 0.125 : 2 * LOG.r; on.quaternion.copy(lying(s.built, c.x, c.z, c.turn, 0.6)); on.position.set(c.x, ground(c.x, c.z), c.z).add(new THREE.Vector3(0, y, 0).applyQuaternion(on.quaternion)); o.turn = undefined; continue
      }
      const his = afloat?.on === c.id, m = rocks(bobOf(c.id), now, wavesOf(now, s))
      let turn = c.turn
      if (his) {
        // It lies under his feet. How it lies there changes slowly: he goes to its edge, or it turns with him.
        const p = poseAt(s, now), w = woodAt(s, c.kind, c.n), k = o.turn === undefined ? 1 : eased; turn = p.heading + w.turn; stays(o, true, p.x, p.z)
        o.turn = o.turn === undefined ? turn : o.turn + Math.atan2(Math.sin(turn - o.turn), Math.cos(turn - o.turn)) * k
        o.side += (w.side - o.side) * k; o.ahead += (w.ahead - o.ahead) * k
        const [e, f] = [Math.cos(o.turn), Math.sin(o.turn)], log = s.activity.kind === 'walk' && s.activity.trip?.by === 'log'
        o.at.set(p.x + o.side * e + o.ahead * f, log ? WATER + 0.1 : p.y, p.z - o.side * f + o.ahead * e)
      } else { // when he stepped off, it comes softly to where it lies
        const [a, b] = adrift(c, now), k = o.turn === undefined ? 1 : eased; stays(o, false, a, b); o.side -= o.side * k; o.ahead -= o.ahead * k
        o.turn = o.turn === undefined ? turn : o.turn + Math.atan2(Math.sin(turn - o.turn), Math.cos(turn - o.turn)) * k
        const [e, f] = [Math.cos(o.turn), Math.sin(o.turn)]; o.at.set(a + o.side * e + o.ahead * f, WATER + c.sink + m.up, b - o.side * f + o.ahead * e)
      }
      on.position.copy(o.at); on.rotation.set(m.pitch, o.turn!, m.roll * (c.kind === 'logs' && c.n < 2 ? 3 : 1), 'YXZ')
      if (!first || his) first = { c, on, goes: his && s.activity.kind === 'walk' }
    }
    this.#up = list.filter(c => c.up); this.#lines(first, now, eased); this.#winter(first?.c ?? list[0], s, now)
  }
  #up: Shown[] = []; #bare?: { of: Bare; up: string; all: Bare }
  /** No grass grows through the wood on the shore. */
  clear(of: Bare): Bare {
    const up = this.#up, is = up.map(c => `${c.id},${c.x},${c.z},${c.turn}`).join()
    if (!is) return of
    if (this.#bare?.of === of && this.#bare.up === is) return this.#bare.all
    const under = (x: number, z: number) => up.some(c => { const a = x - c.x, b = z - c.z, e = Math.cos(c.turn), f = Math.sin(c.turn); return Math.abs(a * e - b * f) < (c.kind === 'boat' ? 0.34 : (c.n * D) / 2 + 0.05) && Math.abs(a * f + b * e) < 1.12 })
    const all: Bare = { ...of, key: `${of.key}|${is}`, where: `${of.where}|${is}`, at: (x, z) => of.at(x, z) || under(x, z), near: [...of.near, ...up.map(c => ({ x: c.x, z: c.z, r: 1.3 }))] }
    this.#bare = { of, up: is, all }
    return all
  }
  #drop(on: THREE.Group) { on.removeFromParent(); on.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }

  #make(c: Shown, rope: boolean): THREE.Group {
    const on = new THREE.Group(), o = new Parts(hash(c.id)), id = { id: c.id, craft: 1 }
    o.begin(id, new THREE.Matrix4(), 1)
    if (c.kind === 'boat') hull(o, c.hollow ?? 0, !!c.char); else logs(o, c)
    if (rope) this.#moor(o, c)
    if (c.has && Object.keys(c.has).length) {
      const { pole = 0, ...rest } = c.has, w = c.kind === 'boat' ? 0 : ((c.n - 1) * D) / 2 - 0.1
      for (let i = 0; i < pole; i++) o.pole([-w + 0.09 * i, 0.035, -0.85], [-w + 0.09 * i + 0.05, 0.035, 0.95], 0.022)
      if (Object.keys(rest).length) { o.begin({ id: `${c.id} load`, craft: 1 }, new THREE.Matrix4().makeTranslation(c.kind === 'boat' ? 0 : -w / 2, 0.005, c.kind === 'boat' ? -0.62 : 0.3), 1); heap(o, Object.fromEntries(Object.entries(rest).map(([k, n]) => [k, { n, old: 0, wet: 0 }])), c.kind === 'boat' ? 0.55 : 0.8) }
    }
    o.into(on, this.#m)
    return on
  }
  /** The rope to a root at the shore. */
  #moor(o: Parts, c: Shown) {
    let best: [number, number, number] | undefined
    for (let r = 1; r < 5 && !best; r += 0.3) for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = ground(x, z); if (h > WATER + 0.12) { best = [x, h, z]; break } }
    if (!best) return
    const m = new THREE.Matrix4().compose(new THREE.Vector3(c.x, WATER + c.sink, c.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.turn), ONE).invert(), to = new THREE.Vector3(...best).applyMatrix4(m), side = Math.sign(to.x) || 1, edge = c.kind === 'boat' ? 0.05 : ((c.n - 1) / 2) * D * 0.9, a: V3 = [side * edge, c.kind === 'boat' ? 0.14 : 0.02, Math.sign(to.z) * (c.kind === 'boat' ? 0.9 : 0.6)], b: V3 = [to.x, to.y + 0.05, to.z]
    cord(o, [a, [a[0] * 0.7 + b[0] * 0.3, Math.min(a[1], b[1]) - 0.0, a[2] * 0.7 + b[2] * 0.3], [a[0] * 0.3 + b[0] * 0.7, (a[1] + b[1]) / 2 - 0.02, a[2] * 0.3 + b[2] * 0.7], b, [b[0] + 0.06, b[1] - 0.06, b[2] + 0.05]], 0.0125, ROPE, false, 22)
    o.pole([b[0] - 0.22, b[1] - 0.16, b[2] + 0.04], [b[0] + 0.02, b[1] + 0.015, b[2]], 0.035); o.pole([b[0] + 0.0, b[1] + 0.015, b[2]], [b[0] + 0.27, b[1] - 0.17, b[2] - 0.05], 0.031)
  }

  #lines(f: { c: Shown; on: THREE.Group; goes: boolean } | undefined, now: number, eased: number) {
    this.#goes += ((f?.goes ? 1 : 0) - this.#goes) * eased
    if (!f) { if (this.#wake) this.#wake.visible = false; return }
    if (!this.#wake) { this.#wake = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), wake()); this.#wake.layers.set(NO_MIRROR); this.#wake.renderOrder = 2; this.root.add(this.#wake) }
    const w = this.#wake; w.visible = !this.#iced; w.position.set(f.on.position.x, WATER + 0.012, f.on.position.z); w.rotation.y = f.on.rotation.y
    WAKE.uTime.value = (now / 1000) % 10000; WAKE.uGoes.value = this.#goes; WAKE.uHalf.value.set(f.c.kind === 'boat' ? 0.24 : (f.c.n * D) / 2, f.c.kind === 'boat' ? 0.92 : LOG.long / 2)
  }

  /** Thin ice on the water in which it lies, up to the shore. */
  #winter(c: Shown | undefined, s: State, now: number) {
    const cold = yearAt(now, s).snow, key = c && cold > FROZEN ? `${Math.round(c.x / 8)},${Math.round(c.z / 8)}` : ''
    if (key !== this.#iced) {
      this.#iced = key
      if (this.#ice) { this.#ice.removeFromParent(); this.#ice.geometry.dispose(); this.#ice = undefined }
      if (key) {
        const p: number[] = [], cells = [...new Sea(c!.x, c!.z, 9000).all()], had = new Set<string>()
        for (const { at: [x, z] } of cells) for (const a of [-3, -2, -1, 0, 1, 2, 3]) for (const b of [-3, -2, -1, 0, 1, 2, 3]) had.add(`${x + a},${z + b}`)
        for (const k of had) { const [x, z] = k.split(',').map(Number) as [number, number], a = x - 0.5, b = x + 0.5, e = z - 0.5, f = z + 0.5; if ([[x, z], [a, e], [a, f], [b, e], [b, f]].some(([p, q]) => ground(p!, q!) < WATER + 0.1)) p.push(a, 0, e, a, 0, f, b, 0, f, a, 0, e, b, 0, f, b, 0, e) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
        const m = new THREE.MeshStandardMaterial({ color: 0xaab6bc, roughness: 0.32, transparent: true, opacity: 0.86, depthWrite: false })
        m.onBeforeCompile = o => {
          o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vIce;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIce=position.xz;')
          o.fragmentShader = o.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vIce;float ih(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float in_(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(ih(i),ih(i+vec2(1,0)),f.x),mix(ih(i+vec2(0,1)),ih(i+1.),f.x),f.y);}`)
            .replace('#include <color_fragment>', `#include <color_fragment>\nfloat big=in_(vIce*.35)+.5*in_(vIce*.9),snow=smoothstep(.75,1.15,big+.25*in_(vIce*5.)),l=abs(in_(vIce*.7+3.)-.5)+.12*in_(vIce*7.),line=smoothstep(.09,.055,l)*(1.-snow);diffuseColor.rgb=mix(diffuseColor.rgb*(.62+.3*in_(vIce*2.2)),vec3(.86,.9,.94),snow*.85)+line*.16;diffuseColor.a=mix(.78,.97,snow);`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,snow);')
        }
        this.#ice = new THREE.Mesh(g, m); this.#ice.position.y = WATER + 0.02; this.#ice.receiveShadow = true; this.#ice.renderOrder = 1; this.#ice.layers.set(NO_MIRROR); this.root.add(this.#ice)
      }
    }
  }
}

