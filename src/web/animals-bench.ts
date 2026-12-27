/** The page that tools/animals-look.ts opens. It is not in the build of the window. It is the real garden with animals that are made up, for pictures and for numbers. */
import * as THREE from 'three'
import { height } from '../shared/land.ts'
import type { BeingShown } from '../shared/pets.ts'
import type { RideShown } from '../shared/ride.ts'
import type { State, View } from '../shared/state.ts'
import { WATER } from '../shared/terrain.ts'
import { loaded, NO_MIRROR, type Quality } from './air.ts'
import { MODELS } from './animals.ts'
import { Garden } from './garden.ts'
import { file } from './loading.ts'
import { Pieces } from './pieces.ts'
import { Raccoon } from './raccoon.ts'
import { Scene } from './scene.ts'

/** cam and at: metres, and the height is over the ground there. before: so many milliseconds the animals live before the picture, so that a pose is whole. */
export type Shot = { next?: View['next']; state: State; now: number; all: BeingShown[]; ride?: RideShown; cam: [number, number, number]; at: [number, number, number]; fov?: number; before?: number }
export type Numbers = { whole: number; script: number; calls: number; triangles: number; animals: number }
const SIZE = { exact: undefined, grass: 34000, flowers: 1, shadow: 2048, mirror: 768, reach: 420 }, PHONE = { grass: 14000, flowers: 0.5, shadow: 1024, mirror: 512, reach: 260 } // as in view.ts

/** old: without the bodies from files, as it was before them. */
async function open(first: State, phone: boolean, old = false) {
  const canvas = document.querySelector('canvas')!, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }), q: Quality = phone ? PHONE : SIZE, pieces = new Pieces(q.reach)
  pieces.open(first.land, first.x, first.z)
  const [garden, body] = await Promise.all([Garden.load(q, pieces), file('raccoon.bin', 0, 0)]), land = new Scene(renderer, new Raccoon(body, phone ? 14 : 22), garden, q)
  await loaded(); if (!old) land.animals.open(); if (!old) await Promise.all(MODELS.map(k => land.animals.load(k)))
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 900), gl = renderer.getContext(), dot = new Uint8Array(4); camera.layers.enable(NO_MIRROR)
  const set = (s: Shot, w: number, h: number, sharp: number) => { renderer.setPixelRatio(sharp); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = s.fov ?? 34; camera.updateProjectionMatrix(); camera.position.set(s.cam[0], Math.max(WATER, height(s.cam[0], s.cam[2])) + s.cam[1], s.cam[2]); camera.lookAt(s.at[0], height(s.at[0], s.at[2]) + s.at[1], s.at[2]); camera.updateMatrixWorld() }
  const picture = (s: Shot, now: number, all: boolean) => { pieces.him = [s.state.x, s.state.z]; land.next = { pets: { all: s.all }, ...s.next, ...(s.ride && { ride: s.ride }) }; land.update(s.state, now, all ? 100 : 1 / 60, camera, all); renderer.render(land.scene, camera) }
  const show = async (s: Shot, w: number, h: number, sharp: number) => {
    await pieces.ready(s.state.x, s.state.z, Math.min(300, q.reach)); set(s, w, h, sharp)
    for (let i = 0; i < 3; i++) { picture(s, s.now - (s.before ?? 0), true); await new Promise(requestAnimationFrame) }
    for (let t = s.before ?? 0; t > 0; t -= 50) { land.next = { pets: { all: s.all }, ...s.next, ...(s.ride && { ride: s.ride }) }; land.update(s.state, s.now - t, 0.05, camera) }
    for (let i = 0; i < 2; i++) { renderer.shadowMap.needsUpdate = true; picture(s, s.now, false); await new Promise(requestAnimationFrame) }
    return canvas.toDataURL('image/jpeg', 0.93)
  }
  /** Many moments side by side, all at the same place, without the grass. */
  const strip = async (all: Shot[], w: number, h: number) => {
    const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = w * all.length; c.height = h; garden.cover.root.visible = false
    for (const [i, s] of all.entries()) { await show(s, w, h, 1); x.drawImage(canvas, i * w, 0) }
    garden.cover.root.visible = true; return c.toDataURL('image/jpeg', 0.93)
  }
  /** One picture, the middle of many, each with the wait for the graphics card: the animals walk on in it. */
  const measure = async (s: Shot, w: number, h: number, sharp: number, times = 90): Promise<Numbers> => {
    await pieces.ready(s.state.x, s.state.z, Math.min(300, q.reach)); set(s, w, h, sharp); renderer.info.autoReset = false; const whole: number[] = [], script: number[] = []; let calls = 0, triangles = 0, n = 0
    for (let i = 0; i < times + 30; i++) {
      renderer.info.reset(); const b = performance.now(); picture(s, s.now + i * 16.7, false); const c = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
      if (i >= 30) { whole.push(performance.now() - b); script.push(c - b); calls += renderer.info.render.calls; triangles += renderer.info.render.triangles; n++ }
      if (i % 10 === 0) await new Promise(requestAnimationFrame)
    }
    renderer.info.autoReset = true; const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!
    return { whole: middle(whole), script: middle(script), calls: calls / n, triangles: Math.round(triangles / n), animals: land.animals.triangles }
  }
  return { show, strip, measure, doors: () => land.grows?.doors ?? [] }
}
export type Look = Awaited<ReturnType<typeof open>>
Object.assign(window, { openLook: open })
