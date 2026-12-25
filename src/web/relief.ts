/** The ground and the water round the camera as a picture, so that a shader knows how deep the water is and where a drop lands. x: the height of the ground, y: the height of the water. */
import * as THREE from 'three'
import { ground, water } from '../shared/land.ts'
import { PIECE, terrain } from '../shared/terrain.ts'

const N = 128, EACH = 0.5, ROWS = 8 // dots, metres from one to the next, and rows that are looked at in one frame
/** How far from the camera it is known, in metres. */
export const KNOWN = (N / 2) * EACH - 2
export const relief = { uRelief: { value: null as THREE.Texture | null }, uRound: { value: new THREE.Vector2(1e6, 1e6) } }
export const RELIEF = `uniform sampler2D uRelief;uniform vec2 uRound;vec2 relief(vec2 p){return texture2D(uRelief,(p/${EACH.toFixed(1)}+.5)/${N}.).xy;}float known(vec2 p){vec2 q=abs(p-uRound);return 1.-smoothstep(${(KNOWN - 6).toFixed(1)},${KNOWN.toFixed(1)},max(q.x,q.y));}`

/** The picture repeats, so a dot is written again only when the camera has moved on. */
export class Relief {
  #to = new Uint16Array(N * N * 2)
  #is = new Float64Array(N * N).fill(NaN) // which spot of the land each dot shows
  #map = Object.assign(new THREE.DataTexture(this.#to, N, N, THREE.RGFormat, THREE.HalfFloatType), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true })
  #row = 0
  #as: unknown
  #whole = false // all of it is right for this spot
  #at = [NaN, NaN]
  constructor() { const deep = THREE.DataUtils.toHalfFloat(-3); for (let i = 0; i < this.#to.length; i += 2) this.#to[i] = deep; relief.uRelief.value = this.#map }

  /** as: changes when he changed the ground or the water behind a wall of earth. all: at once, for a picture of its own. */
  update(x: number, z: number, as: unknown, all = false) {
    if (as !== this.#as) { this.#as = as; this.#is.fill(NaN); this.#whole = false; this.#left = N }
    const i0 = Math.round(x / EACH) - N / 2, j0 = Math.round(z / EACH) - N / 2
    relief.uRound.value.set(x, z)
    if (i0 !== this.#at[0] || j0 !== this.#at[1]) { this.#at = [i0, j0]; this.#whole = false; this.#left = N }
    if (this.#whole) return
    const land = terrain(), half = THREE.DataUtils.toHalfFloat
    let new_ = false
    for (let r = all ? N : ROWS; r > 0; r--) {
      const j = j0 + this.#row, row = ((j % N) + N) % N, pj = Math.floor((j * EACH) / PIECE)
      this.#row = (this.#row + 1) % N
      let piece = NaN, here = false
      for (let i = i0; i < i0 + N; i++) {
        const dot = row * N + (((i % N) + N) % N), key = i * 1e6 + j
        if (this.#is[dot] === key) continue
        const pi = Math.floor((i * EACH) / PIECE)
        if (pi !== piece) { piece = pi; here = land.has(pi, pj) }
        if (!here) { this.#left = N; continue } // it comes later, with the land
        this.#is[dot] = key; new_ = true
        this.#to[2 * dot] = half(ground(i * EACH, j * EACH)); this.#to[2 * dot + 1] = half(water(i * EACH, j * EACH))
      }
      if (--this.#left <= 0) { this.#whole = true; break }
    }
    if (new_) this.#map.needsUpdate = true
  }
  #left = N
  /** For the test: what the picture says of a spot. */
  says(x: number, z: number): [number, number] { const d = 2 * ((((Math.round(z / EACH) % N) + N) % N) * N + (((Math.round(x / EACH) % N) + N) % N)), f = THREE.DataUtils.fromHalfFloat; return [f(this.#to[d]!), f(this.#to[d + 1]!)] }
}
