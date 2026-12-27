/**
 * The large bushes of grove.ts: hazel, wild rose and willow, as high as he is or higher. They are real, and he walks round them. The small bushes round them are only for the eye, see bushes.ts.
 * Near the camera each has its fine form, further away one with half of the twigs, and far away none. It goes from one to the next in half a second. The wild rose has its flowers for some days in the early summer.
 */
import * as THREE from 'three'
import { BUSHES, growing, groveNow, roseOpen, type Bush, type Grove } from '../shared/grove.ts'
import { ground } from '../shared/land.ts'
import type { Year } from '../shared/seasons.ts'
import { PIECE } from '../shared/terrain.ts'
import { LAG, NO_MIRROR, turns, type Quality } from './air.ts'
import { CAST, shades, within } from './bushes.ts'
import { bunches, shrub, TWIG } from './species.ts'
import { SOFT, SWAYS, twigs, WOODEN } from './twigs.ts'

const FORM: Record<Bush['kind'], (coarse: boolean, open: boolean) => THREE.BufferGeometry> = {
  hazel: c => shrub(31, c, [TWIG.hazel], { high: 2.4, wide: 1.3, bow: 0.4, twig: 0.46 }),
  rose: (c, open) => shrub(38, c, open ? [TWIG.rose, TWIG.rose, TWIG.roseGreen] : [TWIG.roseGreen], { high: 1.7, wide: 1.15, bow: 1.1, twig: 0.36 }),
  willow: c => shrub(33, c, [TWIG.willow], { high: 2, wide: 1.2, bow: 0.2, twig: 0.5, stems: 18 }),
}
const MOST = 260, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3()
type Form = { mesh: THREE.InstancedMesh; kind: Bush['kind']; coarse: boolean; geometry: THREE.BufferGeometry[] } // geometry: without and with flowers

export class Shrubs {
  root = new THREE.Group()
  #forms: Form[] = []
  #materials: THREE.Material[]
  #far: number; #near: number
  #turn = -1; #grove: Grove | undefined; #open = false; #leaves = 1
  constructor(q: Quality) {
    const rich = q.grass > 20000
    this.#far = q.exact ? 45 : rich ? 80 : 42; this.#near = rich ? 15 : 7
    this.#materials = ([[0, this.#near], [this.#near, this.#far]] as const).map(fade => twigs([1.08, 1.12, 0.95], 0.85, { ...SWAYS, leafy: 1, body: WOODEN.keep, normal: WOODEN.back + SOFT, fade }))
  }
  /** Only when the first of them is in the land: a life without them has nothing more to load. */
  #make() {
    for (const kind of BUSHES) for (const coarse of [false, true]) {
      const geometry = (kind === 'rose' ? [false, true] : [false]).map(open => FORM[kind](coarse, open)), mesh = new THREE.InstancedMesh(geometry[0]!, this.#materials[coarse ? 1 : 0], MOST)
      Object.assign(mesh, { frustumCulled: false, castShadow: coarse, receiveShadow: true, count: 0, visible: false })
      if (coarse) shades(mesh)
      if (!coarse || kind !== 'willow') mesh.layers.set(NO_MIRROR)
      this.root.add(mesh); this.#forms.push({ mesh, kind, coarse, geometry })
    }
    this.#season()
  }
  season(y: Year) { this.#open = roseOpen(y); this.#leaves = bunches(y.leaves); this.#season() }
  #season() {
    for (const { mesh, geometry: [plain, open] } of this.#forms) {
      const g = mesh.geometry = (this.#open && open) || plain!, wood = g.userData.wood as number
      g.setDrawRange(0, wood + Math.floor(((g.index!.count - wood) * this.#leaves) / 3) * 3)
    }
  }
  update(camera: THREE.Camera) {
    const { x, z } = camera.position, g = groveNow()
    if (g === this.#grove && turns === this.#turn) return
    this.#grove = g; this.#turn = turns
    if (g && !this.#forms.length) this.#make()
    const far = (o: Bush) => Math.hypot(o.x - x, o.z - z), all: Bush[] = [], r = this.#far + LAG, seen = within(this.#far), close = within(this.#near)
    for (let j = Math.floor((z - r) / PIECE); j <= Math.floor((z + r) / PIECE); j++) for (let i = Math.floor((x - r) / PIECE); i <= Math.floor((x + r) / PIECE); i++) for (const o of growing(i, j).bushes) if (seen(o)) all.push(o)
    all.sort((a, b) => far(a) - far(b))
    for (const { mesh, kind, coarse } of this.#forms) {
      const list = all.filter(o => o.kind === kind && (coarse || close(o))).slice(0, MOST)
      mesh.count = list.length; mesh.userData.cast = list.filter(o => far(o) < CAST).length; mesh.visible = list.length > 0
      list.forEach((o, i) => { const e = 0.3 * o.size, low = Math.min(ground(o.x + e, o.z), ground(o.x - e, o.z), ground(o.x, o.z + e), ground(o.x, o.z - e)); mesh.setMatrixAt(i, M.compose(P.set(o.x, (low + ground(o.x, o.z)) / 2 - 0.03, o.z), Q.setFromAxisAngle(UP, o.turn), S.setScalar(o.size))) })
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16); mesh.instanceMatrix.needsUpdate = true
    }
  }
}
