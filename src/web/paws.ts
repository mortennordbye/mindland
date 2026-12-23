/** His two paws, as he sees them himself when he holds something. Without them the thing hangs in the air, and he thinks that it lies there. */
import * as THREE from 'three'

type V3 = [number, number, number]
const FUR = new THREE.MeshStandardMaterial({ color: 0x4a4644, roughness: 1 }), SKIN = new THREE.MeshStandardMaterial({ color: 0x241f1e, roughness: 0.75 }), CLAW = new THREE.MeshStandardMaterial({ color: 0x8c8274, roughness: 0.45 })
/** A round piece from one point to another. */
function limb(g: THREE.Group, m: THREE.Material, a: V3, b: V3, from: number, to = from) {
  const A = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(to, from, way.length(), 14), m), end = new THREE.Mesh(new THREE.SphereGeometry(to, 14, 10), m)
  o.position.copy(A).addScaledVector(way, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()); end.position.set(...b)
  g.add(o, end)
}
/** One paw from below, with its five fingers round what lies at 0, 0, 0. side: -1 is the left one. */
function paw(side: 1 | -1): THREE.Group {
  const g = new THREE.Group(), at = (x: number, y: number, z: number): V3 => [side * x, y, z]
  limb(g, FUR, at(0.17, -0.2, 0.2), at(0.07, -0.045, 0.035), 0.05, 0.034)
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 18, 12), SKIN); palm.scale.set(0.85, 0.6, 1.1); palm.position.set(...at(0.052, -0.03, 0.01)); g.add(palm)
  for (let i = 0; i < 4; i++) { // round the far side
    const z = 0.022 - i * 0.02, long = [0.85, 1, 0.97, 0.8][i]!
    limb(g, SKIN, at(0.07, -0.022, z), at(0.062, 0.018 * long, z - 0.012), 0.0095, 0.0085); limb(g, SKIN, at(0.062, 0.018 * long, z - 0.012), at(0.03, 0.03 * long, z - 0.016), 0.0085, 0.0065); limb(g, CLAW, at(0.03, 0.03 * long, z - 0.016), at(0.016, 0.024 * long, z - 0.017), 0.004, 0.0015)
  }
  limb(g, SKIN, at(0.055, -0.015, 0.045), at(0.022, 0.012, 0.04), 0.0095, 0.007); limb(g, CLAW, at(0.022, 0.012, 0.04), at(0.01, 0.01, 0.036), 0.004, 0.0015) // the thumb
  return g
}
/** Where the paws are, seen from his eyes: low and in the middle. A held thing goes there too, a little smaller, so that it does not cover the land. */
export const HOLD: V3 = [0, -0.235, -0.5], HELD = 0.6
export function paws(): THREE.Group { const g = new THREE.Group(); g.add(paw(-1), paw(1)); g.visible = false; return g }
