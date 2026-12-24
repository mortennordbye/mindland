/** The page that tools/ground-look.ts opens. It is not in the build of the window. It is the real garden, land, water, light and raccoon, with made-up changes of the ground, for pictures and for numbers. */
import * as THREE from 'three'
import type { AreaFile } from '../shared/ground.ts'
import { height } from '../shared/land.ts'
import type { State } from '../shared/state.ts'
import { WATER } from '../shared/terrain.ts'
import { Garden, loaded, NO_MIRROR, type Quality } from './garden.ts'
import { changes, damp, PER, type Pt } from './ground.ts'
import { ChangedGround } from './ground-draw.ts'
import { file } from './loading.ts'
import { Pieces } from './pieces.ts'
import { Raccoon } from './raccoon.ts'
import { Scene } from './scene.ts'

/** What the tool adds to the files of the window while it bundles them: see WIRES there. */
type Wired = { again(i: number, j: number): void }
/** cam and at: metres, and the height is over the ground there. pond: a wall of earth that holds water, and the way against the stream. */
export type Shot = { state: State; now: number; areas: AreaFile[]; ponds?: { x: number; z: number; up: Pt }[]; cam: [number, number, number]; at: [number, number, number]; fov?: number }
export type Numbers = { fps: number; slow: number; script: number; whole: number; calls: number; most: number; triangles: number; squares: number; again: number[]; first: number }

const SIZE = { exact: undefined, grass: 34000, flowers: 1, shadow: 2048, mirror: 768, reach: 420 }, PHONE = { grass: 14000, flowers: 0.5, shadow: 1024, mirror: 512, reach: 260 } // as in view.ts

async function open(first: State, phone: boolean) {
  const canvas = document.querySelector('canvas')!, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), q: Quality = phone ? PHONE : SIZE, pieces = new Pieces(q.reach)
  pieces.open(first.land, first.x, first.z)
  const [garden, body] = await Promise.all([Garden.load(q, pieces), file('raccoon.bin', 0, 0)]), raccoon = new Raccoon(body, phone ? 14 : 22), land = new Scene(renderer, raccoon, garden, q)
  const usual = (pieces.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial, drawn = new ChangedGround(changes, usual, () => garden.surface)
  garden.root.add(drawn.root)
  await loaded()
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 900); camera.layers.enable(NO_MIRROR)
  const cover = garden.cover as unknown as Wired & { again(x: number, z: number, r: number): void }, ground = pieces as unknown as Wired
  let had = new Map<string, AreaFile>()
  /** One state of the areas. Only what changed is made again. */
  const set = (areas: readonly AreaFile[]) => {
    const now = new Map(areas.map(a => [`${a.i},${a.j}`, a])), squares: [number, number][] = []
    for (const [k, a] of had) if (!now.has(k)) squares.push(...changes.set(a, true))
    for (const a of now.values()) squares.push(...changes.set(a))
    had = now
    for (const k of new Set(squares.map(([i, j]) => `${Math.floor(i / PER)},${Math.floor(j / PER)}`))) { const [i, j] = k.split(',').map(Number); ground.again(i!, j!) }
    for (const [i, j] of squares) cover.again((i + 0.5) * 4, (j + 0.5) * 4, 2.9)
    drawn.again(squares)
    renderer.shadowMap.needsUpdate = true
    return squares.length
  }
  const size = (w: number, h: number, sharp: number, fov: number) => { renderer.setPixelRatio(sharp); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = fov; camera.updateProjectionMatrix() }
  const place = (c: [number, number, number], at: [number, number, number]) => { camera.position.set(c[0], Math.max(WATER, height(c[0], c[2])) + c[1], c[2]); camera.lookAt(at[0], height(at[0], at[2]) + at[1], at[2]); camera.updateMatrixWorld() }
  let ids: string[] = []
  const picture = (s: Shot, all: boolean) => { pieces.him = [s.state.x, s.state.z]; land.update(s.state, s.now, all ? 100 : 1 / 60, camera, all); drawn.wet = damp(s.now, s.state); drawn.update(camera, pieces, all); renderer.render(land.scene, camera) }
  const show = async (s: Shot, w: number, h: number, sharp: number) => {
    await pieces.ready(s.state.x, s.state.z, Math.min(300, q.reach))
    set(s.areas)
    for (const id of ids) drawn.pond(id, null)
    ids = (s.ponds ?? []).map((p, i) => { drawn.pond(`${i}`, changes.pond(p.x, p.z, p.up)); return `${i}` })
    size(w, h, sharp, s.fov ?? 34); place(s.cam, s.at)
    for (let i = 0; i < 4; i++) { renderer.shadowMap.needsUpdate = true; picture(s, true); await new Promise(requestAnimationFrame) }
    return canvas.toDataURL('image/jpeg', 0.93)
  }
  /** The camera goes round him, and once each second he digs one time more. digs: the state of one area after each dig. */
  const measure = async (s: Shot, w: number, h: number, sharp: number, sec: number, digs: AreaFile[]): Promise<Numbers> => {
    await pieces.ready(s.state.x, s.state.z, q.reach)
    size(w, h, sharp, w < 600 ? 48 : 34)
    const b = performance.now(); set(s.areas); const x = s.state.x, z = s.state.z, gl = renderer.getContext(), dot = new Uint8Array(4)
    const round = (t: number) => place([x + 6.5 * Math.sin(t * 6.283), 2, z + 6.5 * Math.cos(t * 6.283)], [x, 0.7, z])
    round(0); picture(s, true); const first = performance.now() - b
    renderer.info.autoReset = false
    const gaps: number[] = [], script: number[] = [], again: number[] = []
    let last = await new Promise<number>(requestAnimationFrame), calls = 0, most = 0, triangles = 0, n = 0
    for (let i = 0; i < 90; i++) { round(i / 90); picture(s, false); last = await new Promise<number>(requestAnimationFrame) } // all shaders are there after this
    const start = last
    for (let dug = 0; last - start < sec * 1000;) {
      const t = (last - start) / 1000, c = performance.now(), next = digs[dug]
      renderer.info.reset()
      if (next && t > dug + 1) { set([...had.values()].map(a => (a.i === next.i && a.j === next.j ? next : a))); drawn.update(camera, pieces); again.push(performance.now() - c); dug++ }
      round(t / sec); picture(s, false); script.push(performance.now() - c)
      const r = renderer.info.render; calls += r.calls; most = Math.max(most, r.calls); triangles += r.triangles; n++
      const now = await new Promise<number>(requestAnimationFrame); gaps.push(now - last); last = now
    }
    const c = performance.now(); for (let i = 0; i < 40; i++) { round(i / 40); picture(s, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot) }
    const whole = (performance.now() - c) / 40, mean = (a: number[]) => a.reduce((p, v) => p + v, 0) / Math.max(1, a.length); gaps.sort((a, b) => a - b)
    return { fps: 1000 / mean(gaps), slow: gaps[Math.floor(gaps.length * 0.99)]!, script: mean(script), whole, calls: calls / n, most, triangles: Math.round(triangles / n), squares: drawn.count, again, first }
  }
  return { show, measure }
}
export type Look = Awaited<ReturnType<typeof open>>
Object.assign(window, { openLook: open })
