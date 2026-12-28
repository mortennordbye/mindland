import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { isLetter, looksLike } from '../shared/finds.ts'

export type V3 = [number, number, number]
type Skin = 'dull' | 'metal' | 'glass'
type Bit = [skin: Skin, color: number, g: THREE.BufferGeometry, at?: V3, turn?: V3, size?: V3]
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler()

/** Moves a shape and gives it one colour, so that many shapes become one drawing call. */
export function bit(color: number, g: THREE.BufferGeometry, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) {
  const a = g.index ? g.toNonIndexed() : g.clone(), rgb = new THREE.Color(color).toArray()
  a.deleteAttribute('uv')
  a.applyMatrix4(M.compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...turn)), new THREE.Vector3(...size)))
  a.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: a.attributes.position!.count * 3 }, (_, i) => rgb[i % 3]!), 3))
  return a
}
export const joined = (list: THREE.BufferGeometry[]) => mergeGeometries(list)

const ball = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h), rod = (a: number, b: number, h: number, n = 16) => new THREE.CylinderGeometry(a, b, h, n)
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z), loop = (r: number, t: number, arc = 6.2832) => new THREE.TorusGeometry(r, t, 8, 26, arc)
const lathe = (p: [number, number][]) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 24)
const flat = (p: [number, number][], thick: number) => new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: thick, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 })
const H = Math.PI / 2
const bottle: [number, number][] = [[0, 0], [0.042, 0], [0.047, 0.012], [0.047, 0.13], [0.04, 0.155], [0.017, 0.175], [0.015, 0.215], [0.02, 0.22], [0.02, 0.23], [0, 0.23]]
const plume = (color: number): Bit[] => {
  const s = new THREE.Shape()
  s.moveTo(0, 0.05); s.quadraticCurveTo(0.055, 0.14, 0, 0.32); s.quadraticCurveTo(-0.045, 0.16, 0, 0.05)
  const g = new THREE.ShapeGeometry(s, 10), back = g.clone().rotateY(Math.PI) // a flat shape has one side, so a second one looks the other way
  return [['dull', color, g, [0.016, -0.002, -0.14], [1.35, 0, 0.1]], ['dull', color, back, [0.016, 0, -0.14], [1.35, 0, 0.1]], ['dull', 0xeee7d6, rod(0.002, 0.005, 0.32, 6), [0, 0.034, 0.015], [1.35, 0, 0.1]]]
}
const shard: [number, number][] = [[-0.05, -0.03], [0.01, -0.045], [0.055, -0.01], [0.03, 0.04], [-0.035, 0.035]]
const watch = (color: number, face: Bit[]): Bit[] => [['metal', color, rod(0.058, 0.058, 0.022, 30), [0, 0.012, 0]], ['dull', 0xf7f3e6, rod(0.049, 0.049, 0.002, 30), [0, 0.0245, 0]], ['metal', color, loop(0.052, 0.006), [0, 0.024, 0], [H, 0, 0]], ['metal', color, rod(0.008, 0.008, 0.02, 10), [0, 0.012, -0.066], [H, 0, 0]], ['metal', color, loop(0.016, 0.003), [0, 0.012, -0.088], [H, 0, 0]], ...face]
const wood = 0xa87b4d, brass = 0xcf9d3e, steel = 0xb9bdc0, rust = 0x7a4a34

/** The shapes of the finds. Each fits its words in src/shared/finds.ts. Metres, on the ground. */
const SHAPES: Record<string, () => Bit[]> = {
  shell: () => [...Array.from({ length: 9 }, (_, i): Bit => { const a = (i - 4) * 0.25; return ['dull', i % 2 ? 0xf6efe2 : 0xe6d8c4, new THREE.CapsuleGeometry(0.0105, 0.075, 3, 8), [Math.sin(a) * 0.045, 0.014 + 0.012 * Math.cos(a * 1.4), Math.cos(a) * 0.045 - 0.03], [H - 0.12, 0, -a], [1, 1, 0.9]] }), ['dull', 0xe6d8c4, ball(0.02), [0, 0.012, -0.045], [0, 0, 0], [1.5, 0.6, 0.8]]],
  snail: () => [...Array.from({ length: 26 }, (_, i): Bit => { const a = i * 0.52, k = 1 - i / 30, r = 0.044 * k; return ['dull', i % 4 === 0 ? 0x7b5436 : 0xd9b98c, ball(0.03 * k, 12, 8), [Math.cos(a) * r, 0.045 + Math.sin(a) * r, i * 0.0008]] })],
  bottle: () => [['glass', 0x3a78c8, lathe(bottle), [0, 0.048, -0.1], [H, 0, 0]], ['dull', 0xb78a5c, rod(0.013, 0.011, 0.03, 12), [0, 0.048, 0.14], [H, 0, 0]]],
  message: () => [['glass', 0x3f8f4e, lathe(bottle), [0, 0.048, -0.1], [H, 0, 0]], ['dull', 0xf1e6c8, rod(0.018, 0.018, 0.11, 14), [0, 0.04, -0.03], [H, 0, 0]], ['dull', 0xb78a5c, rod(0.013, 0.011, 0.03, 12), [0, 0.048, 0.14], [H, 0, 0]]],
  pie: () => [...plume(0x181b26), ...plume(0xf2f1ec).slice(0, 2).map(([a, b, g], i): Bit => [a, b, g, [0.0105, i ? 0.0145 : 0.0085, -0.085], [1.35, 0, 0.1], [0.55, 0.62, 1]])], redfeather: () => plume(0xb8322a), goldfeather: () => plume(0xe3b13c),
  key: () => [['metal', 0x55504c, loop(0.032, 0.008), [0, 0.01, -0.075], [H, 0, 0]], ['metal', 0x55504c, rod(0.008, 0.008, 0.14, 10), [0, 0.01, 0.025], [H, 0, 0]], ['metal', 0x55504c, box(0.032, 0.01, 0.012), [0.018, 0.01, 0.085]], ['metal', 0x55504c, box(0.026, 0.01, 0.012), [0.015, 0.01, 0.06]]],
  goldkey: () => [...[-1, 0, 1].map((k): Bit => ['metal', 0xf0c050, loop(0.013, 0.004), [k * 0.015, 0.006, -0.04 - (k ? 0 : 0.014)], [H, 0, 0]]), ['metal', 0xf0c050, rod(0.0045, 0.0045, 0.075, 8), [0, 0.006, 0.005], [H, 0, 0]], ['metal', 0xf0c050, box(0.018, 0.006, 0.014), [0.01, 0.006, 0.035]]],
  blueglass: () => [['glass', 0x3f86d6, flat(shard, 0.012), [0, 0.018, 0], [-H, 0, 0.3]]], redglass: () => [['glass', 0xd43c34, flat(shard.map(([x, y]) => [y * 1.1, x] as [number, number]).reverse(), 0.012), [0, 0.018, 0], [-H, 0, 1.2]]],
  bell: () => [['metal', brass, lathe([[0.006, 0.085], [0.024, 0.08], [0.034, 0.06], [0.038, 0.03], [0.05, 0.005], [0.054, 0], [0.047, 0], [0.034, 0.028], [0.029, 0.058], [0, 0.075]])], ['metal', brass, loop(0.013, 0.0045), [0, 0.095, 0]], ['metal', 0x8a6a30, ball(0.012), [0, 0.012, 0]]],
  button: () => [['metal', brass, lathe([[0, 0.004], [0.034, 0.004], [0.037, 0], [0.045, 0.003], [0.046, 0.011], [0.041, 0.014], [0.034, 0.009], [0, 0.009]])], ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]): Bit => ['dull', 0x2a2016, rod(0.0055, 0.0055, 0.002, 10), [a! * 0.011, 0.0095, b! * 0.011]]), ['dull', 0x3c5a8c, rod(0.0015, 0.0015, 0.03, 6), [0, 0.011, 0], [H, 0, 0.78]]],
  coin: () => [['metal', 0x8c5f3a, rod(0.045, 0.045, 0.008, 30), [0, 0.005, 0]], ['metal', 0x9c6d44, loop(0.041, 0.003), [0, 0.009, 0], [H, 0, 0]], ['metal', 0x9c6d44, ball(0.019), [0, 0.008, -0.004], [0, 0, 0], [0.85, 0.2, 1.1]], ['metal', 0x9c6d44, ball(0.02), [0, 0.008, 0.022], [0, 0, 0], [1.1, 0.16, 0.6]]],
  cup: () => [['dull', 0xb1583a, lathe([[0, 0.006], [0.028, 0.004], [0.032, 0], [0.036, 0.006], [0.044, 0.05], [0.047, 0.09], [0.043, 0.09], [0.039, 0.05], [0.03, 0.014], [0, 0.012]])], ['dull', 0xf0e6d4, new THREE.CylinderGeometry(0.0465, 0.0445, 0.013, 24, 1, true), [0, 0.06, 0]], ['dull', 0xb1583a, loop(0.022, 0.0055, 3.6), [0.047, 0.05, 0], [0, 0, -1.8]], ['dull', 0x7a3520, box(0.016, 0.012, 0.012), [-0.03, 0.088, 0.034], [0, 0.8, 0]]],
  thimble: () => [['metal', steel, lathe([[0.024, 0], [0.026, 0.004], [0.022, 0.008], [0.018, 0.045], [0.012, 0.054], [0, 0.057]])], ...Array.from({ length: 30 }, (_, i): Bit => { const a = i * 1.257 + Math.floor(i / 5) * 0.5, y = 0.016 + Math.floor(i / 5) * 0.0055, r = 0.0215 - y * 0.07; return ['dull', 0x6b7074, ball(0.0016, 6, 4), [Math.cos(a) * r, y, Math.sin(a) * r]] })],
  spool: () => [['dull', wood, rod(0.036, 0.036, 0.013, 22), [0, 0.007, 0]], ['dull', wood, rod(0.036, 0.036, 0.013, 22), [0, 0.083, 0]], ['dull', 0xb52b2b, rod(0.026, 0.026, 0.064, 22), [0, 0.045, 0]], ...Array.from({ length: 8 }, (_, i): Bit => ['dull', 0xcb3a36, loop(0.026, 0.003), [0, 0.018 + i * 0.0077, 0], [H, 0, 0]])],
  compass: () => watch(brass, [['dull', 0xc0302a, flat([[-0.006, 0], [0.006, 0], [0, 0.036]], 0.001), [0, 0.027, 0], [-H, 0, 0.5]], ['dull', 0x39424a, flat([[0.006, 0], [-0.006, 0], [0, -0.036]], 0.001), [0, 0.027, 0], [-H, 0, 0.5]]]),
  watch: () => watch(0xd8dadb, [['dull', 0x22201e, box(0.0035, 0.002, 0.026), [-0.0105, 0.027, -0.0063], [0, 1.03, 0]], ['dull', 0x22201e, box(0.0028, 0.002, 0.038), [0.0155, 0.0275, -0.009], [0, -1.05, 0]], ...Array.from({ length: 12 }, (_, i): Bit => ['dull', 0x22201e, box(0.0025, 0.002, 0.007), [Math.sin(i * 0.5236) * 0.043, 0.026, Math.cos(i * 0.5236) * 0.043], [0, i * 0.5236, 0]])]),
  driftwood: () => [['dull', 0xa69c8d, new THREE.CapsuleGeometry(0.02, 0.15, 4, 10), [0, 0.06, 0], [H, 0, 0]], ...[[0.012, 0.06, 0.2], [-0.012, 0.055, -0.2], [0.012, -0.06, 0.2], [-0.012, -0.055, -0.2]].map(([x, z, r]): Bit => ['dull', 0x9c917f, rod(0.009, 0.006, 0.07, 8), [x! * 1.5, 0.03, z!], [0, 0, r!]]), ['dull', 0xa69c8d, rod(0.011, 0.015, 0.09, 9), [0, 0.105, 0.105], [0.5, 0, 0]], ['dull', 0xa69c8d, ball(0.017), [0, 0.148, 0.138], [0.3, 0, 0], [0.8, 0.8, 1.6]], ...[-1, 1].flatMap((k): Bit[] => [['dull', 0x9c917f, rod(0.003, 0.005, 0.07, 6), [k * 0.02, 0.185, 0.12], [-0.2, 0, -k * 0.5]], ['dull', 0x9c917f, rod(0.002, 0.004, 0.04, 6), [k * 0.034, 0.19, 0.135], [0.6, 0, -k * 0.6]]])],
  holestone: () => [['dull', 0xcfc8b8, new THREE.TorusGeometry(0.042, 0.024, 12, 26), [0, 0.024, 0], [H, 0, 0.4], [1.2, 0.95, 0.9]]],
  crystal: () => [['dull', 0x77746e, ball(0.055, 9, 6), [0, 0.012, 0], [0, 0.4, 0], [1.2, 0.5, 1]], ...[[0, 0, 0.11, 0, 0], [0.028, 0.008, 0.075, 0.1, -0.45], [-0.026, 0.01, 0.08, 0.1, 0.4], [0.005, 0.03, 0.06, 0.55, 0], [-0.006, -0.028, 0.065, -0.5, 0.1]].flatMap(([x, z, h, a, b]): Bit[] => { const up = new THREE.Vector3(0, h! / 2 + 0.015, 0).applyEuler(new THREE.Euler(a, 0, b)), tip = new THREE.Vector3(0, h! + 0.03, 0).applyEuler(new THREE.Euler(a, 0, b)); return [['glass', 0x8a4fc4, rod(0.0155, 0.014, h!, 6), [x! + up.x, 0.02 + up.y, z! + up.z], [a!, 0, b!]], ['glass', 0xa468dd, new THREE.ConeGeometry(0.0155, 0.03, 6), [x! + tip.x, 0.02 + tip.y, z! + tip.z], [a!, 0, b!]]] })],
  amber: () => [['glass', 0xe89a22, ball(0.045, 12, 8), [0, 0.032, 0], [0, 0.5, 0.1], [1.3, 0.75, 1]], ['dull', 0x1d1510, ball(0.007), [0.004, 0.036, 0], [0, 0.6, 0], [1.6, 0.8, 0.8]], ['dull', 0x4a3a28, ball(0.007), [0.002, 0.042, 0.004], [0, 0.6, 0.5], [1.4, 0.15, 0.7]]],
  horse: () => [['dull', wood, box(0.045, 0.045, 0.11), [0, 0.085, 0]], ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]): Bit => ['dull', wood, rod(0.0095, 0.008, 0.07, 8), [a! * 0.014, 0.034, b! * 0.042]]), ['dull', wood, box(0.03, 0.075, 0.034), [0, 0.13, 0.058], [0.45, 0, 0]], ['dull', wood, box(0.028, 0.028, 0.06), [0, 0.163, 0.09], [0.3, 0, 0]], ['dull', wood, new THREE.ConeGeometry(0.007, 0.022, 6), [0.009, 0.186, 0.07]], ['dull', 0x5a3a20, box(0.01, 0.075, 0.014), [0, 0.142, 0.036], [0.45, 0, 0]], ['dull', 0xa52a24, box(0.05, 0.012, 0.045), [0, 0.111, -0.008]], ['dull', 0x5a3a20, rod(0.006, 0.003, 0.06, 7), [0, 0.08, -0.065], [0.4, 0, 0]]],
  boat: () => { // both sides of each triangle, because paper is thin
    const paper = (t: V3[][]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap(([a, b, c]) => [a!, b!, c!, a!, c!, b!].flat()), 3)); g.computeVertexNormals(); return g }
    const side = (k: number): V3[][] => { const bow: V3 = [0, 0.062, 0.115], stern: V3 = [0, 0.062, -0.115], a: V3 = [k * 0.04, 0.045, 0.035], b: V3 = [k * 0.04, 0.045, -0.035], c: V3 = [0, 0.002, 0.05], d: V3 = [0, 0.002, -0.05]; return [[bow, a, c], [a, b, c], [b, d, c], [b, stern, d]] }
    return [['dull', 0xf8f6ee, paper(side(1))], ['dull', 0xe6e3d8, paper(side(-1))], ['dull', 0xf1eee2, paper([[[0, 0.125, 0], [0.012, 0.02, 0.05], [0.012, 0.02, -0.05]], [[0, 0.125, 0], [-0.012, 0.02, 0.05], [-0.012, 0.02, -0.05]]])]]
  },
  tin: () => [['metal', 0x35609c, box(0.12, 0.03, 0.08), [0, 0.016, 0]], ['metal', 0x4170b0, box(0.126, 0.012, 0.086), [0, 0.034, 0]], ['dull', 0xf0c63f, flat(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.01 : 0.026, a = i * 0.6283; return [Math.sin(a) * r, Math.cos(a) * r] as [number, number] }).reverse(), 0.001), [0, 0.042, 0], [-H, 0, 0]]],
  egg: () => [['dull', 0x9fcbd0, new THREE.SphereGeometry(0.036, 20, 10, 0, 6.2832, 1.45, 1.7), [0, 0.04, 0], [0.35, 0, 0.1], [1, 1.2, 1]], ['dull', 0xf2f0e8, new THREE.SphereGeometry(0.0335, 20, 10, 0, 6.2832, 1.45, 1.7).scale(-1, 1, 1), [0, 0.04, 0], [0.35, 0, 0.1], [1, 1.2, 1]], ...Array.from({ length: 12 }, (_, i): Bit => { const a = i * 2.4, y = -0.1 - (i % 5) * 0.14, r = Math.sqrt(1 - y * y) * 0.0365; return ['dull', 0x6d4c34, ball(0.0028, 6, 4), [Math.cos(a) * r, 0.04 + y * 0.043, Math.sin(a) * r]] })],
  ring: () => [['metal', 0xdfe3e6, loop(0.026, 0.0045), [0, 0.031, 0], [0.25, 0.4, 0]], ['metal', 0xdfe3e6, rod(0.009, 0.006, 0.007, 10), [0.0, 0.0595, 0.0065], [0.25, 0.4, 0]], ['glass', 0x2fa865, new THREE.OctahedronGeometry(0.011), [0, 0.068, 0.008], [0.25, 0.4, 0]]],
  lens: () => [['metal', brass, loop(0.048, 0.006), [0, 0.012, -0.035], [H, 0, 0]], ['glass', 0xcfe6ee, rod(0.046, 0.046, 0.007, 28), [0, 0.012, -0.035]], ['dull', 0x6b4226, new THREE.CapsuleGeometry(0.0105, 0.085, 4, 10), [0, 0.012, 0.075], [H, 0, 0]]],
  whistle: () => [['dull', 0xd9b98a, rod(0.015, 0.015, 0.13, 16), [0, 0.016, 0], [H, 0, 0]], ['dull', 0xc7a472, box(0.022, 0.012, 0.03), [0, 0.014, -0.075]], ...[0.01, 0.038, -0.035].map((z, i): Bit => ['dull', 0x22160c, i < 2 ? rod(0.0045, 0.0045, 0.002, 10) : box(0.012, 0.002, 0.008), [0, 0.031, z]])],
  horseshoe: () => [['metal', rust, new THREE.TorusGeometry(0.062, 0.011, 6, 24, 4.4), [0, 0.01, 0], [H, 0, -0.63], [1, 1.15, 0.8]], ...Array.from({ length: 7 }, (_, i): Bit => { const a = 0.35 + i * 0.617 - 0.63; return ['dull', 0x241812, box(0.005, 0.003, 0.009), [Math.cos(a) * 0.062, 0.0185, Math.sin(a) * 0.071]] })],
  top: () => [['dull', 0xd2a56b, lathe([[0, 0], [0.006, 0.008], [0.04, 0.05], [0.047, 0.062], [0.04, 0.074], [0.01, 0.084], [0, 0.084]]), [0, 0.012, 0], [0, 0, 0.95]], ...([[0.034, 0.043, 0xbd2f2a], [0.0435, 0.055, 0xf6f1e4], [0.0455, 0.067, 0x3c8a4a]] as const).map(([r, y, c]): Bit => ['dull', c, loop(r, 0.0045), [-Math.sin(0.95) * y, 0.012 + Math.cos(0.95) * y, 0], [H, 0.95, 0]]), ['dull', 0x8a5a34, rod(0.0045, 0.0055, 0.04, 8), [-Math.sin(0.95) * 0.1, 0.012 + Math.cos(0.95) * 0.1, 0], [0, 0, 0.95]]],
  gift: () => [['dull', 0x5f7f2c, ball(0.06, 14, 10), [0, 0.045, 0], [0, 0.4, 0], [1.2, 0.75, 1]], ...[0, 1, 2, 3].map((i): Bit => ['dull', [0x6d8c34, 0x587627, 0x7a9440, 0x4f6c22][i]!, new THREE.SphereGeometry(0.066, 12, 8, 0, 1.75), [0, 0.046, 0], [0.12 * i, i * 1.571 + 0.3, 0.1], [1.22, 0.8, 1.04]]),
    ['dull', 0xc4ae6a, loop(0.0655, 0.0042), [0, 0.046, 0], [0, 0.4, 0], [1.13, 0.77, 1]], ['dull', 0xc4ae6a, loop(0.0655, 0.0042), [0, 0.046, 0], [0, 1.97, 0], [1, 0.77, 1]], ['dull', 0xc4ae6a, loop(0.014, 0.0036), [0.016, 0.106, 0], [0.5, 0.4, 0.7]], ['dull', 0xc4ae6a, loop(0.014, 0.0036), [-0.016, 0.106, 0], [0.5, 0.4, -0.7]],
    ['dull', 0x7a9440, new THREE.ConeGeometry(0.03, 0.075, 8), [0.082, 0.05, 0.018], [0, 0.2, -1.3], [1, 1, 0.35]], ['dull', 0x587627, new THREE.ConeGeometry(0.028, 0.065, 8), [-0.08, 0.055, -0.016], [0, 0.3, 1.2], [1, 1, 0.35]]],
  branch: () => [['dull', 0x6b4a2c, rod(0.007, 0.012, 0.42, 8), [0, 0.035, 0], [H, 0, 0.08]], ['dull', 0x6b4a2c, rod(0.004, 0.006, 0.15, 7), [0.045, 0.05, 0.03], [H, 0, -0.75]], ['dull', 0x6b4a2c, rod(0.004, 0.006, 0.13, 7), [-0.04, 0.045, -0.02], [H, 0, 0.8]],
    ...[[0.085, 0.036, 0.09], [-0.072, 0.036, 0.03], [0.036, 0.036, -0.09]].flatMap(([x, y, z]): Bit[] => [['dull', 0xb8322a, ball(0.033, 14, 10), [x!, y!, z!], [0, 0, 0], [1, 0.95, 1]], ['dull', 0x4b3420, rod(0.0025, 0.0025, 0.02, 5), [x!, y! + 0.036, z!]]]),
    ...Array.from({ length: 9 }, (_, i): Bit => ['dull', i % 2 ? 0x5f7f2c : 0x7a9440, ball(0.034, 8, 5), [Math.sin(i * 2.4) * 0.06, 0.05 + 0.012 * (i % 3), -0.15 + i * 0.043], [0.3, i * 1.3, 0.35], [0.55, 0.09, 1.1]])],
  bits: () => [[0, 0, 0.9], [0.06, 0.02, 0.6], [-0.05, 0.045, 0.7], [0.02, -0.065, 0.55], [-0.06, -0.03, 0.4], [0.085, 0.07, 0.35]].map(([x, z, k], i): Bit => ['dull', [0xb99a76, 0xa88b69, 0xc4a884][i % 3]!, flat(shard, 0.008), [x!, 0.008 + 0.004 * (i % 2), z!], [-H + 0.12 * (i % 3 - 1), 0, i * 1.9], [k!, k!, 1]]),
  star: () => [...Array.from({ length: 5 }, (_, i): Bit => { const a = i * 1.2566; return ['dull', 0xd9793a, new THREE.ConeGeometry(0.022, 0.085, 8), [Math.sin(a) * 0.045, 0.012, Math.cos(a) * 0.045], [H, 0, -a], [1, 1, 0.55]] }), ['dull', 0xd9793a, ball(0.024), [0, 0.013, 0], [0, 0, 0], [1, 0.55, 1]], ...Array.from({ length: 15 }, (_, i): Bit => { const a = (i % 5) * 1.2566, r = 0.018 + Math.floor(i / 5) * 0.02; return ['dull', 0xf3c08a, ball(0.0035, 6, 4), [Math.sin(a) * r, 0.0255 - Math.floor(i / 5) * 0.003, Math.cos(a) * r]] })],
}
const letter = (): Bit[] => [['dull', 0xf3ead2, box(0.16, 0.008, 0.11), [0, 0.005, 0]], ['dull', 0xd9cba8, flat([[-0.076, 0.05], [0, -0.012], [0.076, 0.05]], 0.001), [0, 0.0095, 0], [-H, 0, 0]], ['dull', 0xa52a24, rod(0.011, 0.012, 0.004, 14), [0, 0.014, 0.008]]]

const SKINS: Record<Skin, THREE.Material> = {
  dull: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.75 }),
  glass: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.66 }),
}
// On the shelf, flat things lean on the wall with their face to the room, and long ones lie along the board.
const LEANS = /^(shell|blueglass|redglass|button|coin|compass|watch|horseshoe|star|tin|letter\d+|holestone)$/, SIZE = 1.5
export function onBoard(o: THREE.Object3D, name: string, there: boolean) {
  const { id } = looksLike(name)
  const inner = o.children[0], leans = there && LEANS.test(id)
  if (!inner || !(id in SHAPES || isLetter(id))) return
  inner.rotation.set(leans ? 1.25 : 0, 0, 0)
  inner.position.set(0, leans ? (id === 'tin' ? 0.065 : id.startsWith('letter') || id === 'holestone' ? 0.075 : id === 'star' ? 0.1 : id === 'horseshoe' ? 0.115 : id === 'button' || id === 'coin' ? 0.063 : 0.08) : 0, leans ? -0.05 : 0)
  if (!leans && there && !/^(cup|bell|thimble|spool|crystal|egg|ring|amber|top)$/.test(id)) inner.rotation.y = Math.PI / 2 - 0.2
}
/** A find or a letter, or null when it is another thing. Real ones are small; here they are a little larger, so that one sees them. */
export function thing(id: string): THREE.Group | null {
  const like = looksLike(id), bits = isLetter(id) ? letter() : SHAPES[like.id.split('.')[0]!]?.()
  if (!bits) return null
  if (like.thread !== undefined) bits.push(['dull', like.thread, loop(0.03, 0.0035), [0, 0.03, 0], [0, 0.3, 0]], ['dull', like.thread, ball(0.007), [0, 0.06, 0]])
  const g = new THREE.Group(), inner = new THREE.Group()
  for (const skin of ['dull', 'metal', 'glass'] as const) {
    const list = bits.filter(b => b[0] === skin)
    if (!list.length) continue
    const m = new THREE.Mesh(joined(list.map(([, color, geo, ...rest]) => bit(color, geo, ...rest))), SKINS[skin])
    m.receiveShadow = true
    inner.add(m)
  }
  inner.scale.setScalar(isLetter(id) ? 1.1 : SIZE)
  g.add(inner)
  return g
}
