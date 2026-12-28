import * as THREE from 'three'
import type { CupShown } from '../shared/cup.ts'
import { air } from './air.ts'
import { FACING, NOISE } from './hearth.ts'

/** What is in the cup: water up to its level, ice, and the steam over hot water. It is a part of the cup, so it goes with it into his paw. The measures are those of the cup in things.ts. */
const LARGER = 1.5, LOW = 0.014, DEEP = 0.064, WIDE = 0.12
let skins: { water: THREE.Material; ice: THREE.Material; steam: THREE.ShaderMaterial } | undefined
const skin = () => skins ??= {
  water: new THREE.MeshPhysicalMaterial({ color: 0x5b7f86, roughness: 0.04, metalness: 0.1, clearcoat: 1, emissive: 0x0c2226 }), ice: new THREE.MeshPhysicalMaterial({ color: 0xdbe8ef, roughness: 0.35, clearcoat: 0.6 }),
  steam: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: air.time }, vertexShader: FACING,
    fragmentShader: `varying vec2 u;uniform float t;${NOISE}void main(){float s=mod(t,600.),x=u.x*2.-1.,w=n(vec2(x*2.5,u.y*3.-s*.7))*.6+n(vec2(x*6.,u.y*7.-s*1.3))*.4,a=smoothstep(.3,.8,w)*smoothstep(1.,.1,abs(x)/(.35+.6*u.y))*smoothstep(0.,.15,u.y)*smoothstep(1.,.35,u.y);gl_FragColor=vec4(vec3(.93),a*.6);}` }),
}
type Inside = { water: THREE.Mesh; steam: THREE.Mesh }
export function inCup(cup: THREE.Object3D, c: CupShown[string] | undefined): void {
  let v = cup.userData.inside as Inside | undefined
  if (!v) {
    if (!c) return
    v = { water: new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), skin().water), steam: new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 2, 0.42).translate(0, 0.2, 0), skin().steam) }
    v.steam.renderOrder = 9; cup.userData.inside = v
  }
  // It joins the cup only after the scene has measured the cup itself.
  if (!c) { v.water.removeFromParent(); v.steam.removeFromParent(); return }
  const up = LOW + DEEP * c.water, wide = (0.03 + 0.014 * Math.min(1, up / 0.09)) * LARGER
  if (v.water.parent !== cup) cup.add(v.water, v.steam)
  v.water.position.y = up * LARGER; v.water.scale.set(wide, 1, wide); v.water.material = c.ice ? skin().ice : skin().water
  v.steam.position.y = up * LARGER; v.steam.visible = !!c.steams
}
