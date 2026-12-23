import * as THREE from 'three'
import { daysOf, graveOf } from '../shared/age.ts'
import { chance } from '../shared/weather.ts'
import { height } from '../shared/land.ts'
import type { State } from '../shared/state.ts'
import { freeSide } from './fly.ts'
import { material } from './garden.ts'

/** The place where he lies after his death: a small hill of earth, stones round it, and a board with his name and his days. Also when the window looks back to that time. */
export class Grave {
  root = new THREE.Group()
  #key = ''

  /** Gives back if the grave is there, so that he himself is not to be seen any more. */
  update(s: State, now: number): boolean {
    const at = graveOf(s, now)
    this.root.visible = !!at
    if (!at) return false
    const key = `${at} ${s.name} ${s.died!.at}`
    if (key !== this.#key) { this.#key = key; this.#build(s, at) }
    return true
  }

  #build(s: State, [x, z]: [number, number]) {
    for (const o of [...this.root.children]) { o.removeFromParent(); const m = o as THREE.Mesh, skin = m.material as THREE.MeshStandardMaterial; m.geometry.dispose(); skin.map?.dispose(); skin.dispose() }
    const add = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => { const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; this.root.add(o); return o }
    const bumpy = (g: THREE.BufferGeometry, much: number, salt: number) => {
      const p = g.attributes.position!, at = (i: number) => Math.round(p.getX(i) * 50) * 73 + Math.round(p.getY(i) * 50) * 179 + Math.round(p.getZ(i) * 50) * 283 // the same corner moves the same way in each face
      for (let i = 0; i < p.count; i++) { const k = 1 + much * (chance(at(i) & 0xffff, salt) - 0.5); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) }
      g.computeVertexNormals()
      return g
    }
    const earth = material({ color: 0x4a3421, roughness: 1 }), stone = material({ color: 0x77746c, roughness: 0.95, flatShading: true }), wood = material({ color: 0x7a5636, roughness: 0.9 })
    add(bumpy(new THREE.SphereGeometry(1, 28, 14), 0.07, 5), earth, 0, -0.03, 0).scale.set(0.36, 0.17, 0.58)
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * 6.283, r = 0.055 + 0.05 * chance(i, 7), o = add(bumpy(new THREE.IcosahedronGeometry(r, 1), 0.3, i), stone, Math.sin(a) * 0.44, 0.02, Math.cos(a) * 0.68)
      o.scale.y = 0.7; o.rotation.y = i * 2.1
    }
    const post = add(new THREE.BoxGeometry(0.055, 0.62, 0.04), wood, 0, 0.27, -0.72), board = add(new THREE.BoxGeometry(0.5, 0.27, 0.03), wood, 0, 0.47, -0.69)
    post.rotation.z = 0.03; board.rotation.z = -0.02
    const text = document.createElement('canvas'), c = ((text.width = 512), (text.height = 276), text.getContext('2d')!)
    c.fillStyle = '#8a6440'; c.fillRect(0, 0, 512, 276)
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(50,30,14,${0.05 + 0.1 * chance(i, 21)})`; c.fillRect(0, chance(i, 22) * 276, 512, 1 + 3 * chance(i, 23)) }
    c.fillStyle = '#23150a'; c.textAlign = 'center'; c.font = '700 104px "Bradley Hand","Segoe Print",Georgia,serif'; c.fillText(s.name || 'A raccoon', 256, 126, 470)
    c.font = '700 58px "Bradley Hand","Segoe Print",Georgia,serif'; c.fillText(`lived ${daysOf(s)}`, 256, 216, 470)
    const map = new THREE.CanvasTexture(text); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
    const face = add(new THREE.PlaneGeometry(0.49, 0.26), material({ map, roughness: 0.9 }), 0, 0.47, -0.673); face.rotation.z = -0.02
    this.root.position.set(x, height(x, z), z)
    const free = freeSide(x, z, 6)
    this.root.rotation.y = Math.atan2(free.x - x, free.z - z) // it looks to a side without trees, so that a visitor can read it from there
  }
}
