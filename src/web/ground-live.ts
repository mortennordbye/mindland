/** The ground that he changed, in the window and in his own eyes: it takes what the world says of it, and only the squares that are different are made again. */
import type * as THREE from 'three'
import type { AreaFile, Grounds } from '../shared/ground.ts'
import { asMade, ground, groundIsNew, putOver, WATER } from '../shared/land.ts'
import { standing, type Pond } from '../shared/pond.ts'
import type { State } from '../shared/state.ts'
import type { Garden } from './garden.ts'
import { changes, damp, PER } from './ground.ts'
import { ChangedGround } from './ground-draw.ts'

export class GroundLive {
  #garden: Garden; #drawn: ChangedGround | undefined
  #had = new Map<string, AreaFile>(); #today = 0; #pools = new Map<string, { of: string; pond: Pond | null }>(); #said: Grounds | undefined
  /** It counts up when the water behind the walls of earth is another one. */
  flowed = 0
  #water = (_x: number, _z: number) => 0
  constructor(garden: Garden) { this.#garden = garden }
  /** The points where a wall of earth makes the stream wider or higher, for the map. */
  get wet() { return [...this.#pools.values()].flatMap(o => o.pond?.wet.filter(p => asMade(() => ground(...p)) > WATER - 0.05) ?? []) }
  /** It counts up when the picture is another one, for the shadows. */
  get changed() { return this.#drawn?.changed ?? 0 }
  /** What the ground is like at the moment that is shown. undefined: as the land was made. It can also be a day long ago, so what is there can go away. */
  take(g: Grounds | undefined): void {
    if (g === this.#said || (!g && !this.#drawn)) return
    this.#said = g
    const now = new Map(Object.entries(g?.areas ?? {})), pools = g?.pools ?? [], today = g?.today ?? this.#today
    if (!this.#drawn) {
      if (!now.size && !pools.length) { this.#today = today; return }
      const { land, root } = this.#garden
      this.#drawn = new ChangedGround(changes, (land.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial, () => this.#garden.surface)
      root.add(this.#drawn.root)
      putOver({ high: (x, z) => changes.high(x, z), feet: (x, z) => changes.feet(x, z), water: (x, z) => this.#water(x, z), laid: (x, z) => changes.laid(x, z) })
    }
    const squares: [number, number][] = []
    for (const [k, a] of this.#had) if (!now.has(k) || today !== this.#today) squares.push(...changes.set(a, true)) // on another day the grass is another one
    changes.today = this.#today = today
    for (const a of now.values()) squares.push(...changes.set(a))
    this.#had = now
    if (squares.length) {
      for (const k of new Set(squares.map(([i, j]) => `${Math.floor(i / PER)},${Math.floor(j / PER)}`))) { const [i, j] = k.split(',').map(Number); this.#garden.land.again(i!, j!) }
      for (const [i, j] of squares) { const x = (i + 0.5) * 4, z = (j + 0.5) * 4; this.#garden.again(x, z, 2.9); groundIsNew(x, z, 2.9) }
      this.#drawn.again(squares)
      this.#garden.made.again(); this.#garden.sources.again()
    }
    const near = (p: { x: number; z: number }) => squares.some(([i, j]) => Math.hypot(i * 4 + 2 - p.x, j * 4 + 2 - p.z) < 18)
    let other = false
    for (const id of this.#pools.keys()) if (!pools.some(p => p.id === id)) { this.#drawn.pond(id, null); this.#pools.delete(id); other = true }
    for (const p of pools) {
      const of = JSON.stringify(p)
      if (this.#pools.get(p.id)?.of === of && !near(p)) continue
      const pond = changes.pond(p.x, p.z, p.up, p.rise)
      this.#drawn.pond(p.id, pond); this.#pools.set(p.id, { of, pond }); other = true
      groundIsNew(p.x, p.z, 15)
    }
    if (other) this.flowed++
    if (other) this.#water = standing([...this.#pools.values()].flatMap(o => o.pond ?? []))
  }
  update(s: State, now: number, camera: THREE.Camera, all: boolean): void {
    if (!this.#drawn) return
    this.#drawn.wet = damp(now, s)
    this.#drawn.update(camera, this.#garden.land, all)
  }
}
