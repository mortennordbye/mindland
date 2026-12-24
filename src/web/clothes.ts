import * as THREE from 'three'
import { covered, laidOver, OVER, type Worn } from '../shared/clothes.ts'
import type { State } from '../shared/state.ts'
import type { Parts } from './parts.ts'
import type { Raccoon } from './raccoon.ts'

const woven = (what: string) => !what.startsWith('cloth')
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp
/** How the stuff looks: straw in rows, or thread over and under thread. In A are the places that wear through first. */
function weave(straw: boolean): THREE.DataTexture {
  const n = 128, data = new Uint8Array(n * n * 4)
  let seed = straw ? 5 : 9
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const lines = Array.from({ length: n }, rnd), rows = Array.from({ length: n }, rnd), holes = Array.from({ length: 7 }, () => [rnd() * n, rnd() * n, 5 + rnd() * 8] as const)
  const tint = straw ? [[150, 134, 88], [130, 122, 76], [166, 148, 102], [116, 102, 64]] : [[176, 160, 130], [171, 155, 125], [181, 165, 135], [166, 150, 121]]
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const c = tint[Math.floor(lines[straw ? x >> 1 : x >> 2]! * 4)]!, r = tint[Math.floor(rows[y >> 2]! * 4)]!, over = ((x >> 1) + (y >> 1)) % 2
    // straw: a row of blades lies over the next one, dark where it goes under. cloth: small squares
    const k = straw ? (0.74 + 0.34 * ((y % 32) / 32) ** 0.6) * (x % 2 ? 1 : 0.84) * ((y + (lines[x]! * 5)) % 32 < 3 ? 0.78 : 1) : (over ? 1.03 : 0.86) * (0.95 + 0.1 * rnd())
    for (let i = 0; i < 3; i++) data[o + i] = Math.min(255, (straw ? c[i]! : over ? c[i]! : r[i]!) * k)
    const far = Math.min(...holes.map(([a, b, size]) => Math.hypot(Math.min(Math.abs(a - x), n - Math.abs(a - x)), Math.min(Math.abs(b - y), n - Math.abs(b - y))) / size))
    data[o + 3] = Math.min(255, 90 + 165 * Math.min(1, far * (0.8 + 0.4 * rnd())))
  }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true
  return t
}
const made = new Map<boolean, THREE.MeshStandardMaterial>()
/** One material for each kind, for what lies on the ground too. */
export function stuffOf(what: string): THREE.MeshStandardMaterial {
  const straw = woven(what)
  let m = made.get(straw)
  if (!m) { const map = weave(straw); made.set(straw, (m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: straw ? 2.2 : 0.8, roughness: 0.95, envMapIntensity: 0.6, side: THREE.DoubleSide }))) }
  return m
}

const ROUND = 44, DOWN = 22, TOP = 1.5, HEM = 0.5
/** A cloak round his body as he stands with his arms out: open in front, and as wide as he is with his fur. It moves with the bones of his back. */
function cape(skin: THREE.SkinnedMesh): THREE.BufferGeometry {
  const g = skin.geometry, P = g.attributes.position!, F = g.attributes.fur!, I = g.attributes.skinIndex!, W = g.attributes.skinWeight!, names = skin.skeleton.bones.map(b => b.name), torso = ['hips', 'spine', 'chest', 'neck'].map(n => names.indexOf(n)), arms = ['L', 'R'].map(n => names.indexOf(`upperarm.${n}`))
  const wide = Array.from({ length: 14 }, () => new Float32Array(24)), bin = (a: number) => (((Math.round((a / 6.2832) * 24) % 24) + 24) % 24)
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i), row = Math.round((TOP - y) / 0.08), x = P.getX(i), z = P.getZ(i)
    if (row < 0 || row > 13) continue
    let most = 0; for (let j = 1; j < 4; j++) if (W.getComponent(i, j) > W.getComponent(i, most)) most = j
    const b = I.getComponent(i, most); if (!torso.includes(b) && !(arms.includes(b) && Math.abs(x) < 0.36)) continue
    const k = bin(Math.atan2(x, z)); wide[row]![k] = Math.max(wide[row]![k]!, Math.hypot(x, z) + F.getX(i) * 0.19)
  }
  // It hangs from where he is widest, so it never gets much narrower on its way down.
  for (let r = 0; r < 14; r++) for (let k = 0; k < 24; k++) wide[r]![k] = Math.max(wide[r]![k]!, 0.24, r ? wide[r - 1]![k]! * 0.985 : 0)
  const at = (y: number, a: number) => { const r = clamp((TOP - y) / 0.08, 0, 12.99), k = ((a / 6.2832) * 24 + 24) % 24, r0 = Math.floor(r), k0 = Math.floor(k); let sum = 0, all = 0; for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) { const w = Math.exp(-((r0 + i - r) ** 2 + (k0 + j - k) ** 2) * 0.7); sum += w * wide[clamp(r0 + i, 0, 13)]![(k0 + j + 24) % 24]!; all += w } return sum / all }
  const pos: number[] = [], uv: number[] = [], bone: number[] = [], weight: number[] = [], index: number[] = []
  for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ROUND; i++) {
    const v = j / DOWN, u = (i / ROUND) * 2 - 1, y = TOP - v * (TOP - HEM) + 0.05 * Math.abs(u) ** 3 * v + 0.07 * Math.sin(Math.PI * Math.min(1, v / 0.22)) * smooth(Math.abs(u), 0.3, 0.55) * (1 - smooth(Math.abs(u), 0.7, 0.95)), half = 3.08 - 0.5 * smooth(v, 0.03, 0.08) - 1.22 * smooth(v, 0.16, 0.4) + 0.1 * smooth(v, 0.6, 1), a = Math.PI + u * half, side = Math.abs(u), shoulder = 0.065 * Math.exp(-(((Math.abs(Math.abs(u * half) - 1.6)) / 0.55) ** 2)) * smooth(y, 0.85, 1.32) * (1 - smooth(y, 1.43, 1.51))
    const fold = (0.004 + 0.03 * v) * Math.sin(u * 17 + 2 * Math.sin(u * 5)) + 0.05 * v * v, r = (v < 0.05 ? 0.27 + 0.5 * v : at(y, a) + 0.035) + fold + shoulder
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r - 0.01); uv.push(u * half * 0.95, -v * 2)
    const hips = 1 - smooth(y, 0.7, 0.95), neck = smooth(y, 1.4, 1.56) * 0.6, chest = smooth(y, 1.0, 1.25) * (1 - neck), spine = Math.max(0, 1 - hips - neck - chest), arm = 0.45 * smooth(side, 0.72, 1) * smooth(y, 0.95, 1.3) * (1 - smooth(y, 1.42, 1.5))
    const w = [hips + spine * 0, spine, chest + 0, neck].map(o => o * (1 - arm)), least = w.indexOf(Math.min(...w)), b = [...torso]
    if (arm > 0) { w[least] = arm; b[least] = arms[a > Math.PI ? 1 : 0]! }
    const sum = w.reduce((p, q) => p + q); bone.push(...b); weight.push(...w.map(o => o / sum))
    if (i < ROUND && j < DOWN) { const k = j * (ROUND + 1) + i; index.push(k, k + 1, k + ROUND + 1, k + 1, k + ROUND + 2, k + ROUND + 1) }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4)); out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4)); out.setIndex(index); out.computeVertexNormals()
  return out
}

const N = 34, PULL = 1.4 // the squares of a blanket to each side, and the seconds until he has pulled it up
/** What he wears, and what lies over him while he sleeps. */
export class Clothes {
  #him: Raccoon
  #cape: THREE.SkinnedMesh | null = null
  #over: THREE.Mesh
  #lies = ''; #pulled = 0; #rows: Float32Array = new Float32Array(0)
  constructor(him: Raccoon, scene: THREE.Object3D) {
    this.#him = him
    this.#over = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, N, N), new THREE.MeshStandardMaterial()); this.#over.castShadow = this.#over.receiveShadow = true; this.#over.visible = false; this.#over.frustumCulled = false
    scene.add(this.#over)
  }
  /** Wet, it is darker. Very worn, there are holes in it. */
  #look(m: THREE.Mesh, w: Worn) {
    const of = stuffOf(w.what), own = m.material as THREE.MeshStandardMaterial
    if (own.map !== of.map) m.material = of.clone()
    const o = m.material as THREE.MeshStandardMaterial, torn = w.old > 0.5 ? 0.45 + 0.35 * w.old : 0
    o.color.setScalar(1 - 0.45 * Math.min(1, w.wet)); o.roughness = 0.95 - 0.3 * Math.min(1, w.wet)
    if (o.alphaTest !== torn) { if (!o.alphaTest !== !torn) o.needsUpdate = true; o.alphaTest = torn }
  }
  /** Gives back the state without the blanket that lies on him, so that it is not drawn two times. */
  update(s: State, dt: number, seen: boolean): State {
    const at = { x: s.x, z: s.z }, { blanket } = covered(s, at), sleeps = s.activity.kind === 'sleep', worn = s.wears ?? (sleeps ? undefined : blanket)
    if (worn && !this.#cape) { const m = (this.#cape = new THREE.SkinnedMesh(cape(this.#him.skin), new THREE.MeshStandardMaterial())); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.8); m.bind(this.#him.skin.skeleton, new THREE.Matrix4()); this.#him.root.add(m) }
    // A cloak lies on him like a blanket while he sleeps: from bones that are curled up it would stand out stiff.
    const lies = sleeps && this.#him.lying >= 1 ? (blanket ?? worn) : undefined
    if (this.#cape) { this.#cape.visible = !!worn && !lies; if (worn) this.#look(this.#cape, worn) }
    this.#over.visible = !!lies && seen && this.#him.root.visible
    if (!lies) { this.#lies = ''; this.#pulled = 0 } else {
      const key = `${lies.what} ${s.activity.start} ${s.x} ${s.z}`
      if (key !== this.#lies) { this.#lies = key; this.#pulled = dt > 0.5 || lies === worn ? 1 : 0; this.#drape() }
      if (this.#pulled < 1 || !this.#over.userData.done) { this.#pulled = Math.min(1, this.#pulled + dt / PULL); this.#pull(smooth(this.#pulled, 0, 1)) }
      this.#look(this.#over, lies)
    }
    return blanket ? laidOver(s, at) : s
  }
  /** Lays the cloth on him as he lies now: it touches him where he is high, hangs between that, and ends on the ground. His head stays free. */
  #drape() {
    const skin = this.#him.skin, I = skin.geometry.attributes.skinIndex!, W = skin.geometry.attributes.skinWeight!, names = skin.skeleton.bones.map(b => b.name), v = new THREE.Vector3(), body: number[] = [], face: number[] = []
    this.#him.root.updateMatrixWorld(true)
    for (let i = 0; i < I.count; i += 3) {
      let most = 0; for (let j = 1; j < 4; j++) if (W.getComponent(i, j) > W.getComponent(i, most)) most = j
      const name = names[I.getComponent(i, most)]!
      skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld)
      ;(/^(hips|spine|chest|neck|upperarm|forearm|hand|thigh|shin|foot|tail|finger|tip)/.test(name) ? body : face).push(v.x, v.y, v.z)
    }
    const mid = (p: number[], k: number) => { let n = 0; for (let i = k; i < p.length; i += 3) n += p[i]!; return n / (p.length / 3) }
    const cx = mid(body, 0), cz = mid(body, 2), dx = mid(face, 0) - cx, dz = mid(face, 2) - cz, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l
    let low = Infinity, back = 0, left = 0, right = 0, chin = Infinity
    for (let i = 0; i < body.length; i += 3) { const x = body[i]! - cx, z = body[i + 2]! - cz, a = x * ux + z * uz, b = x * uz - z * ux; low = Math.min(low, body[i + 1]!); back = Math.min(back, a); left = Math.min(left, b); right = Math.max(right, b) }
    for (let i = 0; i < face.length; i += 3) chin = Math.min(chin, (face[i]! - cx) * ux + (face[i + 2]! - cz) * uz)
    const from = back - 0.16, to = chin + 0.05, side = left - 0.17, over = right + 0.17, M = N + 1, h = new Float32Array(M * M).fill(low + 0.012), cell = (to - from) / N, across = (over - side) / N
    for (let i = 0; i < body.length; i += 3) {
      const x = body[i]! - cx, z = body[i + 2]! - cz, a = (x * ux + z * uz - from) / cell, b = (x * uz - z * ux - side) / across, y = body[i + 1]! + 0.042
      for (let r = Math.floor(a) - 1; r <= a + 2; r++) for (let c = Math.floor(b) - 1; c <= b + 2; c++) if (r >= 0 && c >= 0 && r < M && c < M) h[r * M + c] = Math.max(h[r * M + c]!, y - 0.012 * Math.hypot(r - a, c - b))
    }
    const under = h.slice()
    for (let t = 0; t < 160; t++) for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) {
      if (!r || !c || c === N) continue
      const k = r * M + c, next = r === N ? (h[k - M]! + h[k - 1]! + h[k + 1]!) / 3 : (h[k - 1]! + h[k + 1]! + h[k - M]! + h[k + M]!) / 4
      h[k] = Math.max(under[k]!, next - 0.0022)
    }
    const out = (this.#rows = new Float32Array(M * M * 3))
    for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) {
      const edge = Math.min(r, c, N - c) / N, wave = 0.018 * smooth(0.16 - edge, 0, 0.16), a = from + r * cell + wave * Math.sin(c * 0.9 + 1), b = side + c * across + wave * Math.sin(r * 0.8), k = r * M + c, y = h[k]! + (edge < 0.2 ? 0.006 * (1 + Math.sin(r * 1.1 + c * 1.3)) : 0)
      out.set([cx + a * ux + b * uz, y, cz + a * uz - b * ux], k * 3)
    }
    const g = this.#over.geometry as THREE.BufferGeometry, uv = g.attributes.uv!
    for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) uv.setXY(r * M + c, (c * across) / 0.42, (r * cell) / 0.42)
    uv.needsUpdate = true; this.#over.userData.done = false
  }
  /** k: how far he has pulled it up, from his feet to his neck. The rest lies in a fold at its upper end. */
  #pull(k: number) {
    const M = N + 1, a = this.#over.geometry.attributes.position!, last = k * N, r0 = Math.min(N - 1, Math.floor(last)), q = last - r0
    for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) {
      const i = (r * M + c) * 3, o = this.#rows
      if (r <= last) a.setXYZ(r * M + c, o[i]!, o[i + 1]!, o[i + 2]!)
      else { const p = (r0 * M + c) * 3, n = p + M * 3, on = (j: number) => o[p + j]! + (o[n + j]! - o[p + j]!) * q; a.setXYZ(r * M + c, on(0), on(1) + 0.02 * Math.sin((r - last) * 1.3), on(2)) }
    }
    a.needsUpdate = true; this.#over.geometry.computeVertexNormals(); this.#over.userData.done = k >= 1
  }
}

const LINEN = [0xc4b18b, 0xbfab86, 0xc9b791, 0xb9a580], STRAWS = [0xb3a05a, 0x8f8a44, 0xc4ae6a, 0x9c9148], H = Math.PI / 2
/** A sheet that is rolled up, in bands along its length. One sees the turns at its ends. */
function rolled(o: Parts, long: number, thick: number, turns: number, colours: number[]) {
  const bands = Math.round(long / 0.03)
  for (let j = 0; j < bands; j++) {
    const g = new THREE.PlaneGeometry(1, 1, Math.round(turns * 14), 1), a = g.attributes.position!, slip = o.rr(-0.001, 0.001)
    for (let i = 0; i < a.count; i++) { const t = a.getX(i) + 0.5, w = t * turns * 6.283, r = 0.008 + (thick - 0.008) * t + slip, x = (j + 0.5 + a.getY(i)) / bands - 0.5; a.setXYZ(i, x * long, thick + Math.cos(w) * r * 0.94, Math.sin(w) * r * 1.05) }
    g.computeVertexNormals(); o.plain(g, colours[j % colours.length]!)
  }
}
/** A piece of cloth that he laid down: it is loose, with folds in it. */
function loose(o: Parts, w: number, d: number) {
  const bands = 9, s = o.rr(0, 6), up = (x: number, z: number) => 0.012 + 0.011 * (1 + Math.sin(x * 34 + 5 * z + s)) + 0.012 * (1 + Math.sin(z * 27 - 11 * x + s)) * Math.max(0, 1 - 9 * (x * x + z * z))
  for (let j = 0; j < bands; j++) {
    const g = new THREE.PlaneGeometry(w, d / bands, 18, 2).rotateX(-H).translate(0, 0, ((j + 0.5) / bands - 0.5) * d), a = g.attributes.position!
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setXYZ(i, x + 0.012 * Math.sin(z * 30 + s), up(x, z), z + 0.012 * Math.sin(x * 24 + s)) }
    g.computeVertexNormals(); o.plain(g, LINEN[j % 4]!)
  }
}
/** Thread, cloth and what is made of them, on the ground or in his paws. false: it is something else. */
export function clothPiece(o: Parts, what: string): boolean {
  if (what === 'thread') { o.plain(new THREE.SphereGeometry(0.036, 12, 9), 0xb8a57c, [0, 0.042, 0]); for (let i = 0; i < 13; i++) o.plain(new THREE.TorusGeometry(0.037 + 0.002 * (i % 3), 0.0035, 5, 20), LINEN[i % 4]!, [0, 0.042, 0], [i * 1.13, i * 0.77, i]); return true }
  if (what === 'cloth') { loose(o, 0.3, 0.25); return true }
  if (what === 'pillow') { const g = new THREE.SphereGeometry(1, 28, 16), a = g.attributes.position!, round = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k; for (let i = 0; i < a.count; i++) { const x = round(a.getX(i), 0.55), z = round(a.getZ(i), 0.55); a.setXYZ(i, x * 0.17, 0.05 + a.getY(i) * 0.05 * (1 + 0.12 * Math.sin(x * 5 + z * 3)), z * 0.11) } g.computeVertexNormals(); o.plain(g, LINEN[0]!); return true }
  if (!OVER[what]) return false
  const cloak = OVER[what].kind === 'cloak', long = cloak ? 0.32 : 0.5, thick = cloak ? 0.045 : 0.062
  rolled(o, long, thick, cloak ? 2.6 : 3.4, woven(what) ? STRAWS : LINEN)
  for (const x of cloak ? [0] : [-0.13, 0.13]) o.plain(new THREE.TorusGeometry(thick + 0.004, 0.005, 5, 18), 0x7d6a38, [x, thick, 0], [0, H, 0])
  return true
}
