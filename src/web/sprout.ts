/** Thick and dark green where the land got more from him than elsewhere. */
import * as THREE from 'three'
import type { SproutShown } from '../shared/sprout.ts'

export class Sprout {
  readonly root: THREE.Object3D = new THREE.Group()
  constructor(_materials: unknown) {}
  update(_shown: SproutShown | undefined, _camera: THREE.Camera, _phone: boolean): void {}
}
