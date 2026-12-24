/** The page that tools/bench.ts opens. It is not in the build of the window. It draws made-up pieces in a plain field, and measures. */
import * as THREE from 'three'
import type { Stuff } from '../shared/craft.ts'
import { AREA } from '../shared/ground.ts'
import { HUES, SHAPES, type Heat, type More, type ShapeBase } from '../shared/matter.ts'
import { shapeOf, type Shape } from '../shared/shape.ts'
import { Crowd, type Piece } from './shapes.ts'

type Like = Stuff & More & { shape: ShapeBase }
const k = (shape: ShapeBase, kg: number, o: Partial<Stuff & More>): Like => ({ one: '', many: '', shape, kg, ...o })
/** Kinds as they could come out of his tries. The names are only for who looks at the picture. */
export const SHOWN: [name: string, kind: Like][] = [
  ['glass', k('lump', 1.2, { hard: 0.8, brittle: 0.9, clear: 0.85, shine: 0.6, hue: 'green', melts: 4 })],
  ['sand', k('grain', 1.5, { grain: 0.9, hard: 0.4, hue: 'yellow' })],
  ['fired brick', k('block', 2.5, { hard: 0.7, brittle: 0.3, hue: 'red', holdsHeat: 0.8 })],
  ['copper', k('lump', 1.6, { hard: 0.6, shine: 0.8, conducts: 1, heavy: 1, hue: 'orange', melts: 4 })],
  ['blue dye', k('drop', 0.4, { wet: 0.9, dye: 1, hue: 'blue' })],
  ['flax thread', k('thread', 0.25, { spun: true, bend: 0.95, burns: 0.8, hue: 'yellow' })],
  ['slate', k('plate', 2.2, { hard: 0.7, flat: 1, brittle: 0.8, hue: 'grey' })],
  ['glazed jar', k('vessel', 1.8, { hard: 0.7, brittle: 0.3, shine: 0.7, hue: 'green' })],

  ['chalk', k('lump', 0.9, { hard: 0.2, brittle: 0.35, dye: 0.4, hue: 'white', soft: 0.1 })],
  ['gravel', k('grain', 3, { grain: 0.7, hard: 0.9, brittle: 0.5, hue: 'grey' })],
  ['green crystal', k('rod', 0.7, { hard: 0.9, brittle: 0.9, clear: 0.7, shine: 0.5, hue: 'green' })],
  ['hammered iron', k('plate', 1.8, { hard: 0.8, shine: 0.6, conducts: 0.9, pulls: 1, flat: 1, hue: 'black' })],
  ['pitch', k('drop', 0.7, { wet: 0.6, sticky: 1, burns: 1, hue: 'black' })],
  ['bark paper', k('sheet', 0.12, { flat: 0.9, bend: 0.7, soft: 0.5, burns: 0.9, leafy: 0.3, hue: 'white' })],
  ['copper ring', k('ring', 0.5, { hard: 0.5, shine: 0.9, conducts: 1, hue: 'orange', rings: 0.8 })],
  ['wood tar bowl', k('vessel', 1, { stiff: 0.8, long: 0.6, burns: 0.8, hue: 'brown' })],

  ['black glass', k('lump', 1.1, { hard: 0.9, brittle: 1, sharp: 0.9, shine: 0.85, hue: 'black' })],
  ['red earth', k('grain', 1.6, { grain: 0.6, soft: 0.4, dye: 0.8, hue: 'red' })],
  ['charred beam', k('rod', 1.6, { long: 1, stiff: 0.8, burns: 0.9, hue: 'black' })],
  ['salt block', k('block', 1.4, { hard: 0.35, brittle: 0.7, clear: 0.4, salt: 1, dissolves: 1, hue: 'white' })],
  ['violet cloth', k('sheet', 0.4, { cloth: true, bend: 0.8, soft: 0.8, burns: 0.8, hue: 'violet' })],
  ['oil', k('drop', 0.4, { wet: 1, clear: 0.55, burns: 0.9, hue: 'yellow' })],
  ['willow switch', k('rod', 0.25, { long: 0.7, stiff: 0.3, bend: 0.7, springy: 0.8, burns: 0.6, hue: 'green' })],
  ['glow stone', k('lump', 0.8, { hard: 0.5, clear: 0.2, glows: 0.8, hue: 'blue' })],
]
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
/** Any kind that the limits allow, also strange ones. */
export function anyKind(r: () => number): Like {
  const o: Record<string, unknown> = { one: '', many: '', shape: SHAPES[Math.floor(r() * SHAPES.length)], hue: HUES[Math.floor(r() * HUES.length)], kg: 0.05 + 4 * r() ** 3 }
  for (const p of ['hard', 'brittle', 'soft', 'shine', 'clear', 'dye', 'sticky', 'bend', 'burns', 'leafy', 'conducts', 'glows', 'long', 'stiff', 'heavy']) if (r() < (p === 'glows' ? 0.05 : 0.3)) o[p] = r()
  if (r() < 0.3) o.melts = Math.floor(r() * 6) as Heat
  return o as Like
}

function field(w: number, h: number, sharp: number) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, w / h, 0.05, 900)
  renderer.setPixelRatio(sharp); renderer.setSize(w, h); document.body.append(renderer.domElement)
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15 // as in scene.ts
  scene.background = new THREE.Color(0xa9bcc4); scene.fog = new THREE.FogExp2(0xa9bcc4, 0.004)
  const sun = new THREE.DirectionalLight(0xffe8c4, 2.8), hemi = new THREE.HemisphereLight(0xbcd3e6, 0x7a6a4c, 1.6)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x776c4e, roughness: 1 })); ground.receiveShadow = true
  scene.add(sun, sun.target, hemi, ground)
  return { renderer, scene, cam, sun, ground }
}

/** Kinds side by side: three pieces of each, on earth. */
function show(w: number, h: number, sharp: number, cols: number, zoom?: [number, number]) {
  const { renderer, scene, cam, sun, ground } = field(w, h, sharp), crowd = new Crowd(scene), rows = Math.ceil(SHOWN.length / cols), DX = 1.18, DZ = 1.32, pieces: Piece[] = []
  const c = document.createElement('canvas'); c.width = c.height = 512
  const q = c.getContext('2d')!, r = chance(7); q.fillStyle = '#9a8f76'; q.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 26000; i++) { const l = 60 + 100 * r(); q.fillStyle = `rgba(${l * 1.1},${l},${l * 0.78},.28)`; const s = 1 + 3 * r() ** 4; q.fillRect(r() * 512, r() * 512, s, s) }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1600, 1600); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace
  const m = ground.material as THREE.MeshStandardMaterial; m.map = t; m.color.set(0xe6dcc6)
  SHOWN.forEach(([, kind], i) => {
    const shape = shapeOf(kind), x = ((i % cols) - (cols - 1) / 2) * DX, z = (Math.floor(i / cols) - (rows - 1) / 2) * DZ, s = 0.5 / shape.size // all as large as each other here, so that the look can be compared
    pieces.push({ shape, x: x - 0.08, y: 0, z: z - 0.12, turn: 0.5 + i, scale: s * 1.12 }, { shape, x: x + 0.34, y: 0, z: z + 0.16, turn: 2.2 + i * 1.7, scale: s * 0.62 }, { shape, x: x - 0.33, y: 0, z: z + 0.25, turn: 4 + i * 0.6, scale: s * 0.42 })
  })
  crowd.set(pieces)
  const S = sun.shadow.camera; S.left = S.bottom = -6; S.right = S.top = 6; S.far = 30; sun.position.set(-6, 8, 4)
  cam.fov = 20.8; cam.position.set(0, 11, 9.2); cam.lookAt(0, 0, 0.12)
  if (zoom) { const [i, n] = zoom, x = ((i % cols) - (cols - 1) / 2) * DX, z = (Math.floor(i / cols) - (rows - 1) / 2) * DZ; cam.position.set(x, 4.6 / n, z + 4.9 / n); cam.lookAt(x, 0, z) }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  crowd.look(cam.position); renderer.render(scene, cam)
  if (!zoom) SHOWN.forEach(([name], i) => {
    const p = new THREE.Vector3(((i % cols) - (cols - 1) / 2) * DX, 0, (Math.floor(i / cols) - (rows - 1) / 2) * DZ + 0.56).project(cam), d = document.createElement('div')
    d.textContent = name; d.style.cssText = `position:absolute;left:${((p.x + 1) / 2) * w}px;top:${((1 - p.y) / 2) * h}px;transform:translate(-50%,-50%);font:600 14px system-ui;color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000`
    document.body.append(d)
  })
  return crowd.calls
}

export type Row = { pieces: number; kinds: number; near: number; fps: number; slow: number; script: number; whole: number; calls: number; most: number; triangles: number; set: number; look: number; first: number; bound: number }
/**
 * n pieces of so many kinds in 40 areas. village: most of them stand round one place, as his do. close: all within 60 m, the worst case.
 * The camera walks through it and turns once round. Each second one piece is added, as when he lays something down.
 */
async function run(o: { n: number; kinds: number; close?: boolean; most?: number; w: number; h: number; sharp: number; sec: number }): Promise<Row> {
  document.body.replaceChildren()
  const { renderer, scene, cam, sun, ground } = field(o.w, o.h, o.sharp), r = chance(420), shapes: Shape[] = Array.from({ length: o.kinds }, () => shapeOf(anyKind(r))), pieces: Piece[] = []
  const spot = (i: number): [number, number] => {
    if (o.close || i % 5 < 3) { const a = r() * 6.2832, d = (o.close ? 58 : 75) * Math.sqrt(r()); return [Math.cos(a) * d, Math.sin(a) * d] }
    const a = i % 40; return [((a % 8) - 4 + r()) * AREA, (Math.floor(a / 8) - 2.5 + r()) * AREA] // 40 areas, 8 by 5
  }
  for (let i = 0; i < o.n; i++) { const [x, z] = spot(i); pieces.push({ shape: shapes[i % o.kinds]!, x, y: 0, z, turn: r() * 6.2832, scale: 1 + 2 * r() }) }
  const crowd = new Crowd(scene, o.most), S = sun.shadow.camera
  Object.assign(S, { left: -28, right: 28, bottom: -24, top: 24, near: 1, far: 125 }); S.updateProjectionMatrix()
  const place = (t: number) => { const a = t * 0.06; cam.position.set(Math.cos(a) * 24, 2.2, Math.sin(a) * 24); const b = (t / o.sec) * 6.2832; cam.lookAt(cam.position.x + Math.cos(b) * 10, 1.2, cam.position.z + Math.sin(b) * 10); cam.updateMatrixWorld(); sun.position.set(cam.position.x - 30, 50, cam.position.z + 20); sun.target.position.copy(cam.position).setY(0) }
  const gl = renderer.getContext(), dot = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
  renderer.info.autoReset = false
  const draw = () => { renderer.info.reset(); renderer.render(scene, cam) }
  const frame = () => new Promise<number>(done => requestAnimationFrame(done))
  place(0); draw(); finish()
  const empty = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
  let b = performance.now()
  crowd.set(pieces); crowd.look(cam.position); draw(); finish()
  const first = performance.now() - b
  const gaps: number[] = [], script: number[] = []
  let start = 0, last = 0, most = 0, bound = 0, triangles = 0, calls = 0, set = 0, look = 0, added = 0, warm = true
  for (;;) {
    const now = await frame()
    if (!start) { start = last = now; continue }
    const t = (now - start) / 1000
    if (warm && t > 1.5) { warm = false; start = last = now; continue }
    if (!warm && t > o.sec) break
    if (!warm) gaps.push(now - last)
    last = now; b = performance.now()
    if (!warm && Math.floor(t) > added) { added = Math.floor(t); const c = performance.now(); pieces.push({ shape: shapes[added % shapes.length]!, x: 3 + added, y: 0, z: 3, turn: 0 }); crowd.set(pieces); set = Math.max(set, performance.now() - c) }
    place(warm ? 0 : t); const c = performance.now(); crowd.look(cam.position); if (!warm) look = Math.max(look, performance.now() - c)
    draw()
    if (warm) continue
    script.push(performance.now() - b)
    calls += renderer.info.render.calls - empty.calls; most = Math.max(most, renderer.info.render.calls - empty.calls); bound = Math.max(bound, crowd.calls); triangles = Math.max(triangles, renderer.info.render.triangles - empty.triangles)
  }
  // The whole picture, with the wait for the graphics chip: one after the other, without a wait for the screen.
  b = performance.now(); const TIMES = 40
  for (let i = 0; i < TIMES; i++) { place((i / TIMES) * o.sec); crowd.look(cam.position); draw(); finish() }
  const whole = (performance.now() - b) / TIMES, late = [...gaps].sort((x, y) => x - y)
  const near = crowd.root.children.reduce((m, c) => m + (c instanceof THREE.InstancedMesh && c.visible ? c.count : 0), 0)
  crowd.dispose(); ground.geometry.dispose(); renderer.dispose(); renderer.forceContextLoss()
  return { pieces: o.n, kinds: o.kinds, near, fps: 1000 / (gaps.reduce((x, y) => x + y, 0) / gaps.length), slow: late[Math.floor(late.length * 0.99)]!, script: script.reduce((x, y) => x + y, 0) / script.length, whole, calls: calls / script.length, most: Math.max(most, 0), triangles, set, look, first, bound }
}
function gpu(): string {
  const gl = document.createElement('canvas').getContext('webgl2')!, i = gl.getExtension('WEBGL_debug_renderer_info')
  return i ? String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL)) : 'unknown'
}
export type Bench = { run: typeof run; show: typeof show; gpu: typeof gpu }
if (typeof window !== 'undefined') Object.assign(window, { bench: { run, show, gpu } satisfies Bench })
