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
import { behindBuilt, roomAt, sideOf } from './sight.ts'

const EDGE = 0.92, BODY = 0.25 // of the free half of the picture: so far to the side may he and the animal reach. BODY: metres from his middle to his side
const REACH = 170, JUMP = 9 // metres of land that must be there before a shot begins, and a move that is a cut
const ease = (k: number) => { const x = Math.min(1, Math.max(0, k)); return 1 - (1 - x) ** 3 }
/** Plays moments of the past in the real land for Wrapped: the camera flies to him, goes slowly round him and stays with him. The scene of the window belongs to it while Wrapped is open. */
export function openStage(o: { renderer: THREE.WebGLRenderer; land: Scene; garden: Garden; pieces: Pieces; reach: number }) {
  const cam = new THREE.PerspectiveCamera(36, 1, 0.05, 900), him = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3()
  cam.layers.enable(NO_MIRROR)
  let side = 0, to = 0, far = 5, lift = 1.6, fresh = true, asked = 0, sky = 0, made = false, w = 0, h = 0, sharp = 0
  /** Is this spot in a trunk, in a rock or in a home that he is not in? */
  const solid = (v: View, x: number, z: number, mine: string | undefined) => treesNear(x, z, 5).some(t => Math.hypot(t.x - x, t.z - z) < t.trunk + 0.45) || rocksNear(x, z, 4).some(q => Math.hypot(q.x - x, q.z - z) < q.r + 0.4) || ![undefined, mine].includes(homeAt(v.state.built, x, z, 0.5)?.id)
  /** How much a rock hides a point from the camera, and how near the camera is to a thing that would fill the picture, such as the mailbox. */
  const rocky = (x: number, z: number, c: { x: number; z: number }) => { const dx = c.x - x, dz = c.z - z, far = Math.hypot(dx, dz) || 1; return rocksNear((x + c.x) / 2, (z + c.z) / 2, far / 2 + 3).reduce((n, q) => { const k = Math.min(1, Math.max(0, ((q.x - x) * dx + (q.z - z) * dz) / far ** 2)); return n + 4 * Math.max(0, 1.15 - Math.hypot(q.x - x - dx * k, q.z - z - dz * k) / (q.r + 0.1)) }, 0) }
  const crowded = (v: View, c: { x: number; z: number }) => v.state.built.reduce((n, b) => n + (b.site || b.held ? 0 : 4 * Math.max(0, 1.6 - Math.hypot(b.x - c.x, b.z - c.z))), 0)
  /** Chooses the side with the fewest trees, and in a home the open one. */
  const choose = (v: View, x: number, z: number, heading: number, wide: number) => {
    const home = roomAt(v.state.built, x, z), others = homesOf(v.state.built).filter(p => p !== home), r = wide < 1 ? 5.6 : 5, built = v.state.built, feet = standing(built, x, z)
    if (home) {
      // From the open front, as far away as the trees and his other home leave room.
      let best = { side: home.turn, far: 2.6 }, least = Infinity
      for (const off of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, ...(home.kind === 'shelter' ? [0.9, -0.9, 1.2, -1.2, 1.5, -1.5] : [])]) for (let r = 4.4; r >= 2.6; r -= 0.3) {
        const a = home.turn + off, at = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }, bad = 0.6 * Math.abs(off) + 0.5 * (4.4 - r) + (solid(v, at.x, at.z, home.id) ? 9 : 0) + crowded(v, at) + crowded(v, { x: at.x + (x - at.x) * 0.25, z: at.z + (z - at.z) * 0.25 }) + Math.min(3, rocky(x, z, at)) + (r < 3.2 ? 1 : 0) + Math.min(1, 0.4 * hidden(x, z, at)) + 4 * behindBuilt(built, x, z, { ...at, y: feet + 1 })
        if (bad < least) { least = bad; best = { side: a, far: r } }
      }
      const low = home.kind === 'house' && others.some(p => p.kind === 'shelter' && within(home, p.x, p.z, 4) && local(home, p.x, p.z)[1] > 0) // over the shelter that stands before his house
      return { ...best, lift: low ? 2.4 : home.kind === 'house' ? 1 : 0.9 }
    }
    if (inCave(x, z)) return { side: caveTurn(terrain().cavesNear(x, z, 5)[0] ?? { x, y: 0, z, out: [0, 1] }) + 0.12, far: r, lift: 1 }
    return { ...openSide({ x, z, turn: sideOf(built, x, z, heading, made) }, [r, 4, 3.2], others, 3, built, feet + 1.6), lift: 1.4 } // not through trees, and not from behind the wall of his house
  }
  let pull = 1, still = false, it: { x: number; y: number; z: number } | undefined // it: from him to the point between him and what the shot is about
  /** Where the camera sees both him and an animal or a thing: not through trees, not too far away, and with nothing at the edge. wide: of the free part of the picture. */
  const both = (v: View, x: number, z: number, heading: number, [sx, sz]: readonly [number, number], wide: number, size?: number, up?: number) => {
    const a = Math.atan2(sx - x, sz - z), part = up !== undefined, high = Math.tan(((wide < 1 ? 46 : 36) * Math.PI) / 360), half = high * wide * 0.64, built = v.state.built, y = standing(built, x, z) + 1.5
    let best = { side: a, far: 6, k: 0.5, shown: false }, least = Infinity, good: typeof best | undefined, cheap = Infinity, ground = height(sx, sz) + (up ?? 0)
    // An animal far from him stands in front, and he is small behind it. Else it would be a dot in the grass.
    const away = Math.hypot(sx - x, sz - z), spots = [...Array(20).keys()].flatMap(i => (part ? [4.6, 5.6, 6.8] : [3.8, 4.6, 5.6, 6.8]).map(r => [(i * Math.PI) / 10, r, 0.3 * (r - 3.8) + 0.4 * Math.max(0, away - 6)] as const)).concat(away > 6 ? [-0.24, -0.12, 0, 0.12, 0.24].flatMap(off => [3.9, 4.8].map(d => [off, away + d, 0.5] as const)) : size && size < 0.5 && away > 2 ? [-0.36, -0.24, -0.12, 0.12, 0.24, 0.36].flatMap(off => [2, 2.6, 3.4].map(d => [off, away + d, 0.4] as const)) : []) // a small animal is near the camera
    for (const [turn, r, costs] of spots) {
      const side = a + turn, c = { x: x + Math.sin(side) * r, z: z + Math.cos(side) * r, y }, near = Math.hypot(c.x - sx, c.z - sz)
      if (near < 1.8 && !part) continue
      const large = size === undefined ? 1 : size / (2 * near * high) // its part of the height of the picture
      // The camera goes a little nearer and round him, and stays out of trunks and homes there too.
      const hides = ([[0, 1], [0.05, 1], [0.09, 0.9], [0.3, 0.8]].some(([on, k]) => solid(v, x + Math.sin(side + on!) * r * k!, z + Math.cos(side + on!) * r * k!, undefined)) ? 9 : 0) + crowded(v, c) + rocky(x, z, c) + 0.7 * rocky(sx, sz, c) + hidden(x, z, c, built) + (part ? 0 : 0.7 * hidden(sx, sz, c, built)) + 20 * Math.max(0, 0.12 - large) + costs + 0.05 * Math.min(8, near) + 0.35 * (1 - Math.cos(side - heading))
      const clear = large >= 0.065 && hides < 9 && (part || (hidden(sx, sz, c, built) < 1.5 && hidden(x, z, c, built) < 1.5))
      if (hides < least || (clear && hides < cheap)) for (const k of [0.25, 0.4, 0.55]) {
        const to = Math.atan2(x + (sx - x) * k - c.x, z + (sz - z) * k - c.z), turned = (px: number, pz: number) => { const b = Math.atan2(px - c.x, pz - c.z) - to; return Math.atan2(Math.sin(b), Math.cos(b)) }, off = (px: number, pz: number) => { const by = Math.abs(turned(px, pz)); return by > 1.4 ? 9 : Math.tan(by) }
        const under = part ? 0 : ((y - 0.1 - ground) / near - 1.1 / r) / high, low = under > 0.3 && (wide < 1 || turned(sx, sz) > -0.2) // under: 0 the middle of the picture, 1 its lower edge. low: the words stand there
        const bad = hides + (low ? 3 : 0) + 3 * Math.max(0, under - 0.35) + 20 * Math.max(0, under - 0.8) + 8 * (Math.max(0, off(x, z) - half) + Math.max(0, off(sx, sz) - half)) + 0.4 * Math.max(off(x, z), off(sx, sz)) + (part ? 0 : (near < r && turned(sx, sz) > -0.06 ? 0.8 : 0) + 8 * Math.max(0, 0.24 - Math.abs(turned(sx, sz) - turned(x, z)))) // nobody stands behind him, and the words stand at the left, below: what is near stands at the right
        if (bad < least) { least = bad; best = { side, far: r, k, shown: false } }
        if (clear && bad < cheap && under < 0.95 && !(wide < 1 ? under > 0.8 : under > 0.55 && turned(sx, sz) > -0.12) && Math.max(off(x, z) + BODY / r, off(sx, sz) + (size ?? 0) / near) < EDGE * high * wide && (near < r || Math.abs(turned(sx, sz) - turned(x, z)) > (BODY + 0.15 + (size ?? 0) / 2) / r)) { cheap = bad; good = { side, far: r, k, shown: true } }
      }
    }
    return good ?? best
  }
  return {
    /** Waits for the land and finds the place of the camera. v: the state at the end of the shot. False: the animal that it is about cannot be shown. */
    async aim(s: Shot, v: View, wide: number): Promise<boolean> {
      await o.pieces.ready(s.x, s.z, Math.min(REACH, o.reach))
      const p = poseAt(v.state, s.at)
      made = !!s.built
      ;({ side, far, lift } = choose(v, p.x, p.z, p.heading, wide))
      sky = 0
      if (s.sky) { const a = sunAt(s.at, v.state).azimuth * (Math.PI / 180); side = Math.atan2(-Math.sin(a), Math.cos(a)); far = 6.5; lift = 0.3; sky = 1.5 } // the sun is behind the camera
      it = undefined
      let shown = true
      if (s.see && !sky) {
        const d = Math.hypot(s.see[0] - p.x, s.see[1] - p.z)
        // At home an animal beside him is in the picture from its open front too.
        if (s.up !== undefined || (d < 14 && d > (roomAt(v.state.built, p.x, p.z) ? 2 : 0.5))) {
          const b = both(v, p.x, p.z, p.heading, s.see, wide, s.size, s.up), k = b.k; shown = b.shown || s.size === undefined
          // What he says is always told: when the animal cannot be shown, one sees him alone.
          if (shown || !s.said) { side = b.side; far = b.far; lift = b.far > 8 ? 1.25 : 1.5; it = { x: (s.see[0] - p.x) * k, y: s.up === undefined ? 0 : (s.up - 0.45) * k, z: (s.see[1] - p.z) * k } } else shown = true
        }
      }
      still = !!roomAt(v.state.built, p.x, p.z); pull = 1; to = side; fresh = true; asked = 0
      return shown
    },
    /** One picture. sec: since the shot began. still: no moves of the camera. big: he is larger, for a picture to keep. soft: the shot goes on from the one before, so the camera does not fly in from far. right: so many pixels at the right side are covered, and he stands in the middle of the rest. free: he stands in the middle between these two heights, because a list is below. */
    draw(v: View, now: number, dt: number, sec: number, size: { w: number; h: number; sharp: number }, how: { still?: boolean; big?: boolean; soft?: boolean; right?: number; free?: [number, number] } = {}): HTMLCanvasElement {
      if (size.w !== w || size.h !== h || size.sharp !== sharp) { ({ w, h, sharp } = size); o.renderer.setPixelRatio(sharp); o.renderer.setSize(w, h, false); cam.aspect = w / h }
      cam.fov = sky ? 64 : cam.aspect < 1 ? 46 : 36 // a rainbow is wide
      if (how.right) cam.setViewOffset(w, h, how.right / 2, 0, w, h); else cam.clearViewOffset()
      cam.updateProjectionMatrix()
      const p = poseAt(v.state, now), jump = fresh || Math.hypot(p.x - him.x, p.z - him.z) > JUMP
      want.set(p.x, p.y + 0.45, p.z)
      if (jump) { if (!fresh) { it = undefined; const c = choose(v, p.x, p.z, p.heading, cam.aspect); side = to = c.side; far = c.far; lift = c.lift } him.copy(want) } else him.lerp(want, 1 - Math.exp(-dt * 6))
      if (sec - asked > 1.2 && !how.still && !sky && !it) { asked = sec; if (!roomAt(v.state.built, p.x, p.z) && hidden(p.x, p.z, cam.position, v.state.built) > 0.9) { const c = choose(v, p.x, p.z, to, cam.aspect); to = c.side; lift = c.lift } }
      side += Math.atan2(Math.sin(to - side), Math.cos(to - side)) * (1 - Math.exp(-dt * 2))
      const calm = Math.min(1, 7 / far), k = how.still ? 1 : 1 - (1 - ease(sec / 1.9)) * (how.soft ? 0.12 : 1) * calm, a = side + (how.still || still ? 0 : ((1 - k) * 0.5 + sec * 0.018) * calm), r = (how.big ? 0.82 : 1) * far * (1 + (1 - k) * 2.6 - (how.still ? 0 : 0.012 * Math.min(sec, 20))), up = lift + (1 - k) * 7
      // Never from inside a trunk or behind a wall: then it comes nearer.
      const mine = homeAt(v.state.built, p.x, p.z)?.id
      let free = 1
      while (!still && free > 0.4 && solid(v, him.x + Math.sin(a) * r * free, him.z + Math.cos(a) * r * free, mine)) free -= 0.06
      pull = fresh || free < pull ? free : pull + (free - pull) * (1 - Math.exp(-dt * 1.5))
      const x = him.x + Math.sin(a) * r * pull, z = him.z + Math.cos(a) * r * pull
      cam.position.set(x, Math.max(him.y + up - 0.4, height(x, z) + 0.5), z)
      // The words stand below, so he stands a little over the middle.
      look.copy(him).y -= (how.big ? 0.09 : 0.05) * r * pull * (cam.aspect < 1 ? 2.2 : 1) - sky
      if (it) { // as far down as to him, also when that point is nearer: else his head is out of the picture
        const tilt = (cam.position.y - look.y) / Math.max(1, Math.hypot(look.x - x, look.z - z)); look.x += it.x; look.z += it.z
        look.y = cam.position.y - tilt * Math.hypot(look.x - x, look.z - z) + it.y
      }
      cam.lookAt(look); cam.updateMatrixWorld()
      if (how.free) { cam.setViewOffset(w, h, (how.right ?? 0) / 2, ((1 - want.copy(him).project(cam).y) * h - how.free[0] - how.free[1]) / 2, w, h); cam.updateProjectionMatrix() }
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
