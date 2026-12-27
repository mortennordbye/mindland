import * as THREE from 'three'
import { heap, piece, REED, tool } from './goods.ts'
import { BARK, LIGHT, Parts, turned, UP, type Kind, type V3 } from './parts.ts'
import type { Doing } from '../shared/work.ts'

const ROPE = 0xc2a472, H = Math.PI / 2
/** What he holds while he works, and what lies ready beside him. The poses are in work.ts. */
export class WorkThings {
  root = new THREE.Group()
  #m: Record<Kind, THREE.Material>
  #all = new Map<string, { key: string; on: THREE.Group }>()
  #seen = new Set<string>()
  #ropes: THREE.Mesh[]
  #crumbs: THREE.InstancedMesh
  constructor(materials: Record<Kind, THREE.Material>) {
    this.#m = materials
    const cord = new THREE.MeshStandardMaterial({ color: ROPE, roughness: 0.95 })
    this.#ropes = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), cord); m.castShadow = true; m.frustumCulled = false; this.root.add(m); return m })
    this.#crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 1 }), 12); this.#crumbs.castShadow = true; this.#crumbs.frustumCulled = false
    this.root.add(this.#crumbs)
  }
  /** A group that is made again only when its key is new. */
  #one(id: string, key: string, make: (o: Parts) => void): THREE.Group {
    this.#seen.add(id)
    let was = this.#all.get(id)
    if (was && was.key !== key) { this.#drop(was.on); was = undefined }
    if (!was) { const on = new THREE.Group(), o = new Parts(5); o.begin({ id: key, craft: 0.6 }, new THREE.Matrix4()); make(o); o.into(on, this.#m); this.root.add(on); this.#all.set(id, (was = { key, on })) }
    was.on.visible = true
    return was.on
  }
  #drop(on: THREE.Group) { on.removeFromParent(); on.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }) }

  /** palms: where his paws are now, for the rope. */
  update(d: Doing | null, palms: { L: THREE.Vector3; R: THREE.Vector3 }) {
    this.root.visible = !!d
    if (!d) return
    this.#seen.clear()
    const h = d.holds, v = (p: V3) => new THREE.Vector3(...p), along = (on: THREE.Object3D, way: V3) => on.quaternion.setFromUnitVectors(UP, v(way).normalize())
    if (h.long) {
      const { of, from, to, thick } = h.long, l = v(from).distanceTo(v(to)), on = this.#one('long', `${of}${thick}`, o => {
        o.branch(thick, 2, [0, 0, 0], of === 'paddle' ? LIGHT : BARK)
        if (of === 'paddle') o.with(() => o.board(0.15, 0.5, 0.02, [0, 0.25, 0], LIGHT)) // its blade is at the lower end
      })
      on.position.set(...from); along(on, [to[0] - from[0], to[1] - from[1], to[2] - from[2]]); on.scale.set(1, l / 2, 1)
    }
    if (h.pile) {
      const p = h.pile, on = this.#one('pile', `${p.of}${p.n}`, o => { for (let i = 0; i < p.n; i++) { const row = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0; o.pole([k * 0.09 + o.rr(-0.04, 0.04), p.thick + row * p.thick * 1.7, -p.long / 2 + o.rr(-0.08, 0.08)], [k * 0.09 + o.rr(-0.05, 0.05), p.thick + row * p.thick * 1.7, p.long / 2 + o.rr(-0.08, 0.08)], p.thick) } })
      on.position.set(...p.at); on.rotation.y = Math.atan2(p.way[0], p.way[2])
    }
    if (h.tool) { const { what, at, way } = h.tool, on = this.#one('tool', what, o => tool(o, what)); on.position.set(...at); along(on, way) }
    if (h.peg) { const p = h.peg, on = this.#one('peg', 'peg', o => o.branch(0.02, 0.16, [0, -0.16, 0], LIGHT, [0, 0, 0], 0)); on.position.set(p.at[0], p.at[1] + p.tall, p.at[2]) }
    if (h.lap) this.#lap(h.lap)
    if (h.armful) { const a = h.armful, on = this.#one('armful', `${a.of}${a.n}`, o => heap(o, { [a.of]: { n: a.n, old: 0, wet: 0 } }, 0.75, true)); on.position.set(...a.at); on.rotation.y = a.turn; on.scale.setScalar(0.85) }
    h.lies?.forEach((l, i) => { const on = this.#one(`lies ${i}`, l.of, o => piece(o, l.of, 0)); on.position.set(...l.at); if (l.along) lie(on, l.along, l.up ?? [0, 1, 0]); else on.rotation.set(0, l.turn, 0); on.scale.setScalar(0.85) })
    if (h.heap) { const p = h.heap, n = Math.min(7, p.n), on = this.#one('heap', `${p.of}${n}`, o => heap(o, { [p.of]: { n, old: 0, wet: 0 } }, 0.8)); on.position.set(...p.at); on.rotation.y = p.turn; on.scale.setScalar(0.85) }
    this.#rope(h.rope, palms)
    this.#earth(h.earth)
    for (const [id, o] of this.#all) if (!this.#seen.has(id)) o.on.visible = false
  }

  /** The weave: reeds side by side, and the others over and under them, row after row. */
  #lap(l: NonNullable<Doing['holds']['lap']>) {
    const rows = 15, n = Math.max(1, Math.round(l.far * rows)), W = 0.34, col = (i: number) => REED[i % 3]!
    const on = this.#one('lap', `${l.of}${n}`, o => {
      for (let i = 0; i < 12; i++) o.plain(new THREE.BoxGeometry(0.021, 0.005, 0.44 + 0.05 * Math.sin(i * 5)), col(i), [(i - 5.5) * (W / 12), 0, 0.06])
      for (let j = 0; j < n; j++) o.plain(over(W + 0.07 + 0.05 * Math.sin(j * 7), j), col(j + 1), [0.01 * Math.sin(j * 3), 0.001, -0.15 + j * 0.021])
    })
    on.position.set(...l.at); on.rotation.set(0.2, l.turn, 0, 'YXZ')
    if (l.reed < 1) { // the next one goes through from his right to his left
      const next = this.#one('reed', 'reed', o => o.plain(over(0.6, 1), 0xd8c27a)), go = new THREE.Vector3(-0.42 * (1 - l.reed), 0.006, -0.15 + n * 0.021)
      next.position.copy(go.applyEuler(on.rotation)).add(on.position); next.rotation.copy(on.rotation)
    }
    const more = this.#one('more', 'more', o => { for (let i = 0; i < 5; i++) o.at(turned([(i % 3 - 1) * 0.05, i > 2 ? 0.03 : 0, 0], [0, H + o.rr(-0.12, 0.12), 0]), () => piece(o, 'reed', i)) })
    more.position.set(...l.more); more.rotation.y = l.turn
  }

  /** Turns round the wood, and two ends that go to his paws and hang down from there. */
  #rope(r: Doing['holds']['rope'], palms: { L: THREE.Vector3; R: THREE.Vector3 }) {
    this.#ropes.forEach((m, i) => {
      m.visible = !!r
      if (!r) return
      const k = new THREE.Vector3(...r.knot), palm = i ? palms.R : palms.L, side = palm.clone().sub(k).setY(0).normalize().multiplyScalar(r.thick + 0.008), from = k.clone().add(side).setY(k.y + (i ? 0.012 * r.turns : -0.012)), mid = from.clone().lerp(palm, 0.5); mid.y -= 0.035 * (1 - r.pull)
      const end = palm.clone().add(new THREE.Vector3(side.x * 0.6, -0.17, side.z * 0.6)), bend = palm.clone().addScaledVector(side, 0.7); bend.y -= 0.03
      m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, palm, bend, end]), 20, 0.0095, 6)
    })
    if (!r) return
    const on = this.#one('knot', `${Math.ceil(r.turns * 2)}`, o => { for (let j = 0; j < Math.ceil(r.turns * 2); j++) o.plain(new THREE.TorusGeometry(r.thick + 0.006, 0.0095, 6, 16), ROPE, [0, (j - 2) * 0.017, 0], [H + 0.18 * (j % 2 ? 1 : -1), 0, 0]) })
    on.position.set(...r.knot); on.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...(r.way ?? [0, 1, 0])).normalize())
  }

  #earth(e: Doing['holds']['earth']) {
    this.#crumbs.visible = !!e && e.t > 0 && e.t < 1.6
    if (!e || !this.#crumbs.visible) return
    ;(this.#crumbs.material as THREE.MeshStandardMaterial).color.setHex(e.water ? 0x9ec4d8 : 0x4a3020)
    const m = new THREE.Matrix4()
    for (let i = 0; i < 12; i++) { const r = (j: number) => { const x = Math.sin(i * 12.9 + j * 78.2) * 43758.5; return x - Math.floor(x) }, t = e.t, far = (0.5 + 0.7 * r(1)) * t, size = 0.012 + 0.016 * r(2), y = Math.max(0.01, 0.04 + (1.1 + 0.9 * r(3)) * t - 3 * t * t); m.makeScale(size, size, size).setPosition(e.at[0] + e.side[0] * far + 0.1 * (r(4) - 0.5), e.at[1] + y, e.at[2] + e.side[2] * far + 0.1 * (r(5) - 0.5)); this.#crumbs.setMatrixAt(i, m) }
    this.#crumbs.instanceMatrix.needsUpdate = true
  }
}
/** Turns a piece: its long side goes along one way, and its upper side looks to the other. */
function lie(on: THREE.Object3D, along: V3, up: V3) {
  const x = new THREE.Vector3(...along).normalize(), y = new THREE.Vector3(...up); y.addScaledVector(x, -x.dot(y)).normalize()
  on.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
}
/** A flat reed that goes over and under the twelve others. */
function over(l: number, way: number) {
  const g = new THREE.BoxGeometry(l, 0.005, 0.019, 48, 1, 1), a = g.attributes.position!
  for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + 0.006 * (way % 2 ? 1 : -1) * Math.sin((a.getX(i) / (0.34 / 12)) * Math.PI))
  g.computeVertexNormals()
  return g
}
