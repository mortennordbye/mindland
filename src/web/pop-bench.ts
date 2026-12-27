/** The page that tools/pop-look.ts opens. It is not in the build of the window. It moves the camera through the real garden in small steps and counts what changes in the picture without a reason: a thing that comes, goes, or gets another form while one looks at it. */
import * as THREE from 'three'
import { height } from '../shared/land.ts'
import type { State, View } from '../shared/state.ts'
import { WATER } from '../shared/terrain.ts'
import { air, loaded, NO_MIRROR, whole, type Quality } from './air.ts'
import { Garden } from './garden.ts'
import { learn } from '../shared/kinds.ts'
import { file } from './loading.ts'
import { Pieces } from './pieces.ts'
import { Raccoon } from './raccoon.ts'
import { Scene } from './scene.ts'

export type Pt3 = [x: number, high: number, z: number]
/** One way of the camera. high: metres over the ground. step: metres in one picture. him: he goes before the camera, as when it follows him. */
export type Way = { name: string; from: Pt3; to: Pt3; look: number; step: number; steps: number; him?: true }
/** For each kind: the largest change in one step, all steps together (both in thousandths of the picture), the steps with more than one thousandth, and where the largest was. */
export type Count = { most: number; sum: number; jumps: number; at: number }
export type Kinds = 'all' | 'trees' | 'bushes' | 'plants' | 'rocks' | 'lies' | 'his' | 'ground'
export type Numbers = { calls: number; most: number; triangles: number }

const SIZE: Quality = { grass: 34000, flowers: 1, shadow: 2048, mirror: 768, reach: 420 }, PHONE: Quality = { grass: 14000, flowers: 0.5, shadow: 1024, mirror: 512, reach: 260 } // as in view.ts
const EDGE = 20 // of 255: a smaller change of a dot is not seen

async function open(v: View, now: number, phone: boolean, w: number, h: number) {
  const canvas = document.querySelector('canvas')!, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), q = phone ? PHONE : SIZE, pieces = new Pieces(q.reach), gl = renderer.getContext()
  learn(v.kinds); pieces.open(v.state.land, v.state.x, v.state.z)
  const [garden, body] = await Promise.all([Garden.load(q, pieces), file('raccoon.bin', 0, 0)]), raccoon = new Raccoon(body, 14), land = new Scene(renderer, raccoon, garden, q), camera = new THREE.PerspectiveCamera(phone ? 48 : 34, w / h, 0.05, 900)
  await loaded()
  camera.layers.enable(NO_MIRROR); renderer.setPixelRatio(1); renderer.setSize(w, h, false)
  land.ground.take(v.ground); land.next = v.next
  let state: State = { ...v.state, activity: { kind: 'idle' }, holding: null, carry: {} } as State
  let time = 1; garden.clock = () => time // what goes over in half a second does so in the time that the way takes
  const g = garden, roots: Record<Exclude<Kinds, 'all' | 'his'>, THREE.Object3D[]> = { trees: [g.trees.root], bushes: [g.bushes.root, g.shrubs.root], plants: [g.cover.root], rocks: [g.rocks.root], lies: [g.sources.root, g.old.root, g.deposits.root], ground: [g.land.root] }
  const update = (all = false) => { pieces.him = [state.x, state.z]; land.update(state, now, all ? 100 : 0, camera, all); raccoon.root.visible = false; air.him.value.set(1e6, 0, 0) } // the twigs that he pushes aside are no fault
  /** What is in the scene of this kind. The lights stay. */
  const of = (kind: Kinds): THREE.Object3D[] => {
    if (kind !== 'his') return kind === 'all' ? [] : roots[kind]
    const known = new Set([...Object.values(roots).flat()])
    return [...land.scene.children.filter(o => o !== g.root && !(o as THREE.Light).isLight && !(o as THREE.Mesh).isMesh), ...g.root.children.filter(o => o === g.made.root || (!known.has(o) && !('getRenderTarget' in o) && !(o instanceof THREE.Mesh)))]
  }
  /** One picture as numbers. With a kind, only that and the ground are in it. */
  const dots = (kind: Kinds, to: Uint8Array) => {
    const hidden: THREE.Object3D[] = []
    if (kind !== 'all') { const stay = new Set([...of(kind), ...roots.ground]); for (const o of [...land.scene.children, ...g.root.children]) if (o !== g.root && !(o as THREE.Light).isLight && o.visible && !stay.has(o)) { o.visible = false; hidden.push(o) } }
    renderer.render(land.scene, camera)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, to)
    for (const o of hidden) o.visible = true
  }
  const place = (p: THREE.Vector3, at: THREE.Vector3) => { camera.position.copy(p); camera.lookAt(at); camera.updateMatrixWorld() }
  const high = (x: number, z: number) => Math.max(WATER, height(x, z))
  const still = async (n: number, all = false) => { for (let i = 0; i < n; i++) { time += 0.3; await whole(() => { update(all); renderer.shadowMap.needsUpdate = true; renderer.render(land.scene, camera) }); await new Promise(requestAnimationFrame) } }
  const spot = (way: Way, i: number) => {
    const dx = way.to[0] - way.from[0], dz = way.to[2] - way.from[2], l = Math.hypot(dx, dz), d = i * way.step, k = d / l, x = way.from[0] + dx * k, z = way.from[2] + dz * k
    let y = 0; for (let j = -4; j <= 4; j++) y += high(x + (dx / l) * j * 0.5, z + (dz / l) * j * 0.5) / 9 // over small bumps it goes smoothly
    y += way.from[1] + (way.to[1] - way.from[1]) * k
    if (way.him) state = { ...state, x: x + (dx / l) * 5, z: z + (dz / l) * 5 } as State
    place(new THREE.Vector3(x, y, z), new THREE.Vector3(x + dx, y + way.look * l, z + dz))
  }
  /**
   * Each step is drawn two times with the same camera: first with what was chosen for the step before, then with what is chosen now. Where the two are not the same, something changed that has nothing to do with the way of the camera.
   * show: the two pictures of the largest change of this kind, and under them the dots that changed.
   */
  const walk = async (way: Way, kinds: Kinds[], show?: Kinds): Promise<{ counts: Record<Kinds, Count>; worst?: string }> => {
    const size = w * h, one = () => new Uint8Array(size * 4), was = kinds.map(one), is = one(), base = new Uint8Array(size), out = Object.fromEntries(kinds.map(k => [k, { most: 0, sum: 0, jumps: 0, at: 0 }])) as Record<Kinds, Count>
    let worst: Uint8Array[] | undefined
    spot(way, 0); await pieces.ready(camera.position.x, camera.position.z, q.reach); await still(8)
    for (let i = 1; i <= way.steps; i++) {
      spot(way, i); renderer.shadowMap.needsUpdate = false
      kinds.forEach((k, n) => dots(k, was[n]!))
      time += way.step / (way.him ? 1.4 : 6); update(); base.fill(0)
      kinds.forEach((k, n) => {
        dots(k, is); const a = was[n]!; let many = 0
        for (let p = 0, o = 0; p < size; p++, o += 4) if (Math.abs(a[o]! - is[o]!) > EDGE || Math.abs(a[o + 1]! - is[o + 1]!) > EDGE || Math.abs(a[o + 2]! - is[o + 2]!) > EDGE) { if (k === 'ground') base[p] = 1; if (k === 'ground' || k === 'all' || !base[p]) many++ }
        const c = out[k], part = (many / size) * 1000; c.sum += part; if (part > 1) c.jumps++; if (part > c.most) { c.most = part; c.at = i; if (k === show) worst = [a.slice(), is.slice()] }
      })
      if (i % 4 === 0) await new Promise(requestAnimationFrame) // the workers can give their pieces of land
    }
    return { counts: out, ...(worst && { worst: sheet(worst) }) }
  }
  const sheet = ([a, b]: Uint8Array[]) => {
    const c = document.createElement('canvas'), p = c.getContext('2d')!; c.width = 2 * w; c.height = 2 * h
    const put = (x: number, y: number, dot: (o: number, q: number) => number) => { const d = p.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let q = 0; q < 4; q++) d.data[(j * w + i) * 4 + q] = q === 3 ? 255 : dot(((h - 1 - j) * w + i) * 4, q); p.putImageData(d, x, y) }
    put(0, 0, (o, q) => a![o + q]!); put(w, 0, (o, q) => b![o + q]!); put(0, h, (o, q) => 4 * Math.abs(a![o + q]! - b![o + q]!))
    return c.toDataURL('image/jpeg', 0.92)
  }
  /** Draw calls and triangles on the same way, as the page draws it. */
  const count = async (way: Way): Promise<Numbers> => {
    spot(way, 0); await pieces.ready(camera.position.x, camera.position.z, q.reach); await still(8)
    renderer.info.autoReset = false
    let calls = 0, most = 0, triangles = 0, n = 0
    for (let i = 0; i <= way.steps; i += 5) { spot(way, i); time += (5 * way.step) / (way.him ? 1.4 : 6); update(); renderer.info.reset(); renderer.render(land.scene, camera); const r = renderer.info.render; calls += r.calls; most = Math.max(most, r.calls); triangles += r.triangles; n++; if (n % 8 === 0) await new Promise(requestAnimationFrame) }
    renderer.info.autoReset = true
    return { calls: Math.round(calls / n), most, triangles: Math.round(triangles / n) }
  }
  /** One tree from these distances, each time as large as the others. side: the way from the tree to the camera. */
  const tree = async (x: number, z: number, tall: number, side: number, far: number[]) => {
    const c = document.createElement('canvas'), p = c.getContext('2d')!, W = 300, H = 420; c.width = W * far.length; c.height = H
    const at = (d: number) => place(new THREE.Vector3(x + Math.sin(side) * d, high(x, z) + 1.8, z + Math.cos(side) * d), new THREE.Vector3(x, high(x, z) + tall / 2, z)), sharp = renderer.getPixelRatio()
    renderer.setPixelRatio(2); at(far[0]!); await pieces.ready(x, z, 200); await still(6)
    for (const [i, d] of far.entries()) {
      at(d); await still(3)
      const k = (camera.projectionMatrix.elements[5]! * canvas.height) / 2 / d, sh = tall * 1.25 * k, sw = (sh * W) / H
      p.drawImage(canvas, canvas.width / 2 - sw / 2, canvas.height / 2 - sh / 2, sw, sh, i * W, 0, W, H)
      p.fillStyle = '#fff'; p.font = '600 20px system-ui'; p.shadowColor = '#000'; p.shadowBlur = 5; p.fillText(`${d.toFixed(1)} m`, i * W + 10, 28); p.shadowBlur = 0
    }
    renderer.setPixelRatio(sharp)
    return c.toDataURL('image/jpeg', 0.92)
  }
  const stands = async (x: number, z: number, r: number) => { await pieces.ready(x, z, r); return [...pieces.near(x, z, r)].flatMap(l => l.piece.trees).filter(t => Math.hypot(t.x - x, t.z - z) < r).map(t => ({ model: t.model, x: t.x, z: t.z, size: t.size })) }
  return { walk, count, tree, stands }
}
export type Pop = Awaited<ReturnType<typeof open>>
Object.assign(window, { openPop: open })
