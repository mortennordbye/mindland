import * as THREE from 'three'
import { caveTurn, height, inCave, rocksNear, treesNear } from '../shared/land.ts'
import { sunAt } from '../shared/seasons.ts'
import { terrain } from '../shared/terrain.ts'
import { homeAt, homesOf, local, standing, within } from '../shared/made.ts'
import { poseAt, type View } from '../shared/state.ts'
import type { Shot } from '../shared/story.ts'
import { hidden, openSide } from './fly.ts'
import { NO_MIRROR } from './air.ts'
import type { Garden } from './garden.ts'
import type { Pieces } from './pieces.ts'
import type { Scene } from './scene.ts'
import { behindBuilt, sideOf } from './sight.ts'

const REACH = 170, JUMP = 9 // metres of land that must be there before a shot begins, and a move that is a cut
const ease = (k: number) => { const x = Math.min(1, Math.max(0, k)); return 1 - (1 - x) ** 3 }
/** Plays moments of the past in the real land for Wrapped: the camera flies to him, goes slowly round him and stays with him. The scene of the window belongs to it while Wrapped is open. */
export function openStage(o: { renderer: THREE.WebGLRenderer; land: Scene; garden: Garden; pieces: Pieces; reach: number }) {
  const cam = new THREE.PerspectiveCamera(36, 1, 0.05, 900), him = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3()
  cam.layers.enable(NO_MIRROR)
  let side = 0, to = 0, far = 5, lift = 1.6, fresh = true, asked = 0, sky = 0, made = false, w = 0, h = 0, sharp = 0
  /** Is this spot in a trunk, in a rock or in a home that he is not in? */
  const solid = (v: View, x: number, z: number, mine: string | undefined) => treesNear(x, z, 5).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + 0.45) || rocksNear(x, z, 4).some(q => Math.hypot(q.x - x, q.z - z) < q.r + 0.4) || ![undefined, mine].includes(homeAt(v.state.built, x, z, 0.5)?.id)
  /** Chooses the side with the fewest trees, and in a home the open one. */
  const choose = (v: View, x: number, z: number, heading: number, wide: number) => {
    const home = homeAt(v.state.built, x, z), others = homesOf(v.state.built).filter(p => p !== home), r = wide < 1 ? 5.6 : 5, built = v.state.built, feet = standing(built, x, z)
    if (home) {
      // From the open front, as far away as the trees and his other home leave room.
      let best = { side: home.turn, far: 2.6 }, least = Infinity
      for (const off of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, ...(home.kind === 'shelter' ? [0.9, -0.9, 1.2, -1.2, 1.5, -1.5] : [])]) for (let r = 4.4; r >= 2.6; r -= 0.3) {
        const a = home.turn + off, at = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }, bad = 0.6 * Math.abs(off) + 0.5 * (4.4 - r) + (solid(v, at.x, at.z, home.id) ? 9 : 0) + (r < 3.2 ? 1 : 0) + Math.min(1, 0.4 * hidden(x, z, at)) + 4 * behindBuilt(built, x, z, { ...at, y: feet + 1 })
        if (bad < least) { least = bad; best = { side: a, far: r } }
      }
      const low = home.kind === 'house' && others.some(p => p.kind === 'shelter' && within(home, p.x, p.z, 4) && local(home, p.x, p.z)[1] > 0) // over the shelter that stands before his house
      return { ...best, lift: low ? 2.4 : home.kind === 'house' ? 1 : 0.9 }
    }
    if (inCave(x, z)) return { side: caveTurn(terrain().cavesNear(x, z, 5)[0] ?? { x, y: 0, z, out: [0, 1] }) + 0.12, far: r, lift: 1 }
    return { ...openSide({ x, z, turn: sideOf(built, x, z, heading, made) }, [r, 4, 3.2], others, 3, built, feet + 1.6), lift: 1.4 } // not through trees, and not from behind the wall of his house
  }
  let pull = 1, still = false
  return {
    /** Waits for the land and finds the place of the camera. v: the state at the end of the shot. */
    async aim(s: Shot, v: View, wide: number) {
      await o.pieces.ready(s.x, s.z, Math.min(REACH, o.reach))
      const p = poseAt(v.state, s.at)
      made = !!s.built
      ;({ side, far, lift } = choose(v, p.x, p.z, p.heading, wide))
      sky = 0
      if (s.sky) { const a = sunAt(s.at, v.state).azimuth * (Math.PI / 180); side = Math.atan2(-Math.sin(a), Math.cos(a)); far = 6.5; lift = 0.3; sky = 1.5 } // the sun is behind the camera
      still = !!homeAt(v.state.built, p.x, p.z); pull = 1; to = side; fresh = true; asked = 0
    },
    /** One picture. sec: since the shot began. still: no moves of the camera. big: he is larger, for a picture to keep. */
    draw(v: View, now: number, dt: number, sec: number, size: { w: number; h: number; sharp: number }, how: { still?: boolean; big?: boolean } = {}): HTMLCanvasElement {
      if (size.w !== w || size.h !== h || size.sharp !== sharp) { ({ w, h, sharp } = size); o.renderer.setPixelRatio(sharp); o.renderer.setSize(w, h, false); cam.aspect = w / h }
      cam.fov = sky ? 64 : cam.aspect < 1 ? 46 : 36; cam.updateProjectionMatrix() // a rainbow is wide
      const p = poseAt(v.state, now), jump = fresh || Math.hypot(p.x - him.x, p.z - him.z) > JUMP
      want.set(p.x, p.y + 0.45, p.z)
      if (jump) { if (!fresh) { const c = choose(v, p.x, p.z, p.heading, cam.aspect); side = to = c.side; far = c.far; lift = c.lift } him.copy(want) } else him.lerp(want, 1 - Math.exp(-dt * 6))
      if (sec - asked > 1.2 && !how.still && !sky) { asked = sec; if (!homeAt(v.state.built, p.x, p.z) && hidden(p.x, p.z, cam.position, v.state.built) > 0.9) { const c = choose(v, p.x, p.z, to, cam.aspect); to = c.side; lift = c.lift } }
      side += Math.atan2(Math.sin(to - side), Math.cos(to - side)) * (1 - Math.exp(-dt * 2))
      const k = how.still ? 1 : ease(sec / 1.9), a = side + (how.still || still ? 0 : (1 - k) * 0.5 + sec * 0.018), r = (how.big ? 0.82 : 1) * far * (1 + (1 - k) * 2.6 - (how.still ? 0 : 0.012 * sec)), up = lift + (1 - k) * 7
      // Never from inside a trunk or behind a wall: then it comes nearer.
      const mine = homeAt(v.state.built, p.x, p.z)?.id
      let free = 1
      while (!still && free > 0.4 && solid(v, him.x + Math.sin(a) * r * free, him.z + Math.cos(a) * r * free, mine)) free -= 0.06
      pull = fresh || free < pull ? free : pull + (free - pull) * (1 - Math.exp(-dt * 1.5))
      const x = him.x + Math.sin(a) * r * pull, z = him.z + Math.cos(a) * r * pull
      cam.position.set(x, Math.max(him.y + up - 0.4, height(x, z) + 0.5), z)
      // The words stand below, so he stands a little over the middle.
      look.copy(him).y -= (how.big ? 0.09 : 0.05) * r * pull * (cam.aspect < 1 ? 2.2 : 1) - sky
      cam.lookAt(look); cam.updateMatrixWorld()
      o.garden.made.page(v.page?.title ?? null)
      o.pieces.him = [p.x, p.z]
      o.land.ground.take(v.ground); o.land.next = v.next
      o.land.update(v.state, now, fresh ? 100 : dt, cam)
      o.renderer.shadowMap.needsUpdate ||= fresh
      fresh = false
      o.renderer.render(o.land.scene, cam)
      return o.renderer.domElement
    },
    /** The window sets its own size again after it. */
    end() { w = h = 0 },
  }
}
export type Stage = ReturnType<typeof openStage>
