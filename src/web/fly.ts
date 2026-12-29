import * as THREE from 'three'
import { height, treesNear } from '../shared/land.ts'
import type { Built } from '../shared/made.ts'
import { slides, typing } from './keys.ts'
import { behindBuilt, behindBushes } from './sight.ts'

const KEYS: Record<string, [side: number, up: number, on: number]> = {
  KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0],
  Space: [0, 1, 0], ShiftLeft: [0, -1, 0], ShiftRight: [0, -1, 0],
}
const HIGH = 60, TWICE = 300 // metres over the ground, ms between two presses
const HARD = 0.8 // when so much hides him, the camera goes round it

/** How much trees, bushes, hills and what he built hide him at a point from the camera at p. 0: nothing, and from 1 on it is hard to see. */
export function hidden(x: number, z: number, p: { x: number; y?: number; z: number }, built: Built[] = []): number {
  const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz) || 1
  let bad = 0.4 * Math.max(0, height(p.x, p.z) - height(x, z)) + (built.length ? 3 * behindBuilt(built, x, z, p) : 0) + 2.5 * behindBushes(x, z, p)
  for (const o of treesNear(x, z, far + 4)) {
    const k = Math.min(1, Math.max(0, ((o.x - x) * dx + (o.z - z) * dz) / far ** 2)), off = Math.hypot(o.x - x - dx * k, o.z - z - dz * k)
    if (k > 0) bad += 3 * Math.max(0, 1.3 - off / (o.model === 'pine' ? Math.min(2.4, 0.6 * o.size) : LATER.has(o.model) ? (o.model === 'dead' ? 0.5 : 0.4 + 0.12 * o.size) : o.model === 'great' ? 2.2 : 0.6 + (o.size < 0.8 ? 3.4 : 1.4) * k)) // a pine has branches down to the ground, and a small tree has them where the camera is
  }
  return bad
}
const LATER = new Set(['birch', 'rowan', 'dead']) // their size is their height, see grove.ts
/** A spot so far from a point from where no tree, no hill and nothing that he built hides it. first: the side to try first, 0 is +z. y: how high the camera is. */
export function freeSide(x: number, z: number, far: number, first = 0.2, built: Built[] = [], y?: number): { x: number; z: number } {
  let best = { x, z }, least = Infinity
  for (let i = 0; i < 12; i++) {
    const a = first + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5236, p = { x: x + Math.sin(a) * far, z: z + Math.cos(a) * far, ...(y !== undefined && { y }) }, bad = hidden(x, z, p, built) + 0.1 * i
    if (bad < least) { least = bad; best = p }
  }
  return best
}
/** Where the camera stands for a still picture of a thing or a home: before its front, and when a tree, its leaves or something that he built is in the way, at another side or nearer. far: metres. */
export function photoFrom(t: { x: number; z: number; turn?: number }, far: number, built: Built[]): { x: number; z: number; far: number } {
  let best = { x: t.x, z: t.z, far }, least = Infinity
  for (const [j, k] of [1, 0.8, 0.64].entries()) for (let i = 0; i < 12; i++) {
    const r = far * k, a = (t.turn ?? 0.2) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5236, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r
    const crown = treesNear(x, z, 6).reduce((n, o) => n + (o.model === 'pine' || o.model === 'dead' ? 0 : 2 * Math.max(0, 1 - Math.hypot(o.x - x, o.z - z) / (o.model === 'great' ? 5.2 : LATER.has(o.model) ? 0.26 * o.size : 1.5 + 2.5 * o.size))), 0) // the leaves round the camera itself
    const bad = hidden(t.x, t.z, { x, z, y: height(t.x, t.z) + 0.36 * r }, built) + crown + 0.1 * i + 0.4 * j
    if (bad < least) { least = bad; best = { x, z, far: r } }
  }
  return best
}
/** Where the camera goes when he is hard to see from where it is: to which side, and how far away. null: it stays, also when no other place is much better. Between thick trees no side is free from far away, so it also looks from nearer. fars: the distances, the best one first. */
export function goRound(x: number, z: number, cam: { x: number; y: number; z: number }, built: Built[], fars: number[]): { side: number; far: number } | null {
  const bad = hidden(x, z, cam, built)
  if (bad <= HARD) return null
  const a = Math.atan2(cam.x - x, cam.z - z), best = [...new Set(fars)].map((far, i) => { const p = { ...freeSide(x, z, far, a, built, cam.y), y: cam.y }; return { p, far, bad: hidden(x, z, p, built) + 0.35 * i } }).sort((a, b) => a.bad - b.bad)[0]!
  return best.bad < bad * 0.7 ? { side: Math.atan2(best.p.x - x, best.p.z - z), far: best.far } : null
}

/** The open side of a home, a little to one side: from there one sees who is in it. The side and the distance with the fewest branches between, and no other home.
 *  It looks at some hundred spots, so ask it once and not in each picture. fars: the distances, the best one first. most: how far to the side of the front, in radians. y: how high the camera is. */
export function openSide(h: { x: number; z: number; turn: number }, fars: number[], others: { x: number; z: number }[] = [], most = 1.1, built: Built[] = [], y?: number): { side: number; far: number } {
  let best = { side: h.turn, far: fars[0]! }, least = Infinity
  for (let side = -most; side <= most; side += 0.1) for (const d of fars) {
    const dx = Math.sin(h.turn + side) * d, dz = Math.cos(h.turn + side) * d, bad = hidden(h.x, h.z, { x: h.x + dx, z: h.z + dz, ...(y !== undefined && { y }) }, built) + 0.3 * Math.abs(Math.abs(side) - Math.min(0.5, most)) + 0.8 * Math.abs(1 - d / fars[0]!)
      + others.reduce((n, o) => n + [0.4, 0.7, 1].reduce((m, k) => m + 3 * Math.max(0, 3.4 - Math.hypot(h.x + dx * k - o.x, h.z + dz * k - o.z)), 0), 0)
    if (bad < least) { least = bad; best = { side: h.turn + side, far: d } }
  }
  return best
}

/** You are a ghost and fly as in Minecraft: W A S D, Space up, Shift down, W twice is fast, the wheel sets the speed. Only this window moves. */
export class Fly {
  on = false
  /** A click is for something else now, so it does not take the mouse. */
  clicks = () => false
  #camera: THREE.PerspectiveCamera
  #at: HTMLElement
  #keys = new Set<string>()
  #speed = 4
  #fast = false
  #pressed = 0
  #begin: () => void
  #yaw = 0
  #pitch = 0
  #way = new THREE.Vector3()
  #want = new THREE.Vector3()
  #goal: { from: THREE.Vector3; look: THREE.Vector3 } | null = null // where the map sends you

  /** begin: the first key takes the camera from him. */
  constructor(camera: THREE.PerspectiveCamera, at: HTMLElement, begin: () => void) {
    this.#camera = camera; this.#at = at; this.#begin = begin
    addEventListener('keydown', e => {
      const on = e.composedPath()[0]
      if (!KEYS[e.code] || e.metaKey || e.ctrlKey || e.altKey || typing(e) || slides(e) || document.querySelector('dialog[open]')) return
      if (e.code === 'Space' && on instanceof HTMLButtonElement) return // with the keyboard, Space presses a button
      if (e.code.startsWith('Shift') && !this.on) return // Shift alone begins nothing
      e.preventDefault()
      if (!e.repeat && e.code === 'KeyW') { this.#fast = e.timeStamp - this.#pressed < TWICE; this.#pressed = e.timeStamp }
      this.#keys.add(e.code); this.#show()
      if (!this.on) begin()
    })
    addEventListener('keyup', e => { if (e.key === 'Meta') this.#keys.clear(); /* a Mac does not say that a letter goes up while Cmd is down */ this.#keys.delete(e.code); if (e.code === 'KeyW') this.#fast = false; this.#show() })
    addEventListener('blur', () => { this.#keys.clear(); this.#show() })
    // A button that was pressed with the mouse does not keep Space for itself.
    addEventListener('click', e => { if (e.detail && e.target instanceof HTMLElement) e.target.closest('button')?.blur() })

    let drag: { id: number; x: number; y: number; far: number } | null = null
    at.addEventListener('pointerdown', e => { if (this.on && !drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 } })
    addEventListener('pointermove', e => {
      if (!this.on) return
      if (document.pointerLockElement === at) return this.#look(e.movementX, e.movementY)
      if (drag?.id !== e.pointerId) return
      const x = e.clientX - drag.x, y = e.clientY - drag.y
      Object.assign(drag, { x: e.clientX, y: e.clientY, far: drag.far + Math.hypot(x, y) })
      this.#look(x, y)
    })
    addEventListener('pointerup', e => {
      if (drag?.id !== e.pointerId) return
      if (this.on && !this.clicks() && drag.far < 4 && e.pointerType === 'mouse' && document.pointerLockElement !== at) void Promise.resolve(at.requestPointerLock()).catch(() => undefined) // the browser may say no. Dragging still works
      drag = null
    })
    addEventListener('pointercancel', () => { drag = null })
    at.addEventListener('wheel', e => { if (this.on) { e.preventDefault(); this.#speed = Math.min(20, Math.max(1, this.#speed * Math.exp(-Math.sign(e.deltaY) * 0.12))) } }, { passive: false })
  }

  #look(x: number, y: number) { if (x || y) this.#goal = null; this.#yaw -= x * 0.0028; this.#pitch = Math.min(1.5, Math.max(-1.5, this.#pitch - y * 0.0028)) }
  /** The keys on the screen light up while they are down. */
  #show() { for (const k of document.querySelectorAll<HTMLElement>('#keys kbd')) k.classList.toggle('down', k.dataset.key!.split(' ').some(c => this.#keys.has(c))) }

  /** A button on a touch screen, held or let go. It does the same as this key. */
  hold(code: string, down: boolean) {
    if (!down) return void this.#keys.delete(code)
    this.#keys.add(code)
    if (!this.on) this.#begin()
  }
  start() {
    const d = this.#camera.getWorldDirection(this.#want)
    this.#yaw = Math.atan2(-d.x, -d.z); this.#pitch = Math.asin(Math.min(1, Math.max(-1, d.y)))
    this.#way.set(0, 0, 0); this.#goal = null; this.on = true
  }
  /** Goes to a place on the map and looks at it, until a key or the mouse says something else. */
  to(x: number, z: number) {
    const y = height(x, z), p = freeSide(x, z, 7, this.#yaw)
    this.#goal = { from: new THREE.Vector3(p.x, Math.max(y, height(p.x, p.z)) + 2.6, p.z), look: new THREE.Vector3(x, y + 0.6, z) }
  }
  stop() { this.on = false; if (document.pointerLockElement === this.#at) document.exitPointerLock() }

  move(dt: number) {
    let side = 0, up = 0, on = 0
    for (const k of this.#keys) { const [a, b, c] = KEYS[k]!; side += a; up += b; on += c }
    const p = this.#camera.position, g = this.#goal
    if (side || up || on) this.#goal = null
    else if (g) {
      const k = 1 - Math.exp(-dt * 2.6)
      p.lerp(g.from, k)
      const d = this.#want.copy(g.look).sub(p).normalize(), yaw = Math.atan2(-d.x, -d.z) - this.#yaw
      this.#yaw += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * k; this.#pitch += (Math.asin(d.y) - this.#pitch) * k
      if (p.distanceTo(g.from) < 0.02) this.#goal = null
    }
    const s = Math.sin(this.#yaw), c = Math.cos(this.#yaw)
    this.#want.set(side * c - on * s, up, -side * s - on * c)
    if (this.#want.lengthSq() > 1) this.#want.normalize()
    this.#way.lerp(this.#want.multiplyScalar(this.#speed * (this.#fast ? 2.5 : 1)), 1 - Math.exp(-dt * 9))
    p.addScaledVector(this.#way, dt)
    const ground = height(p.x, p.z)
    p.y = Math.min(ground + HIGH, Math.max(ground + 0.35, p.y))
    this.#camera.rotation.set(this.#pitch, this.#yaw, 0, 'YXZ')
    this.#camera.updateMatrixWorld()
  }
}
