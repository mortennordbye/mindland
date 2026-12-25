/** The paths that his feet made, as bare earth in the grass and as thin lines on the map. */
import * as THREE from 'three'
import type { TrailsShown } from '../shared/trails.ts'

export class Trails {
  readonly root: THREE.Object3D = new THREE.Group()
  constructor(_materials: unknown) {}
  update(_shown: TrailsShown | undefined, _camera: THREE.Camera, _phone: boolean): void {}
}
export function drawOnMap(_c: CanvasRenderingContext2D, _shown: TrailsShown, _toPx: (x: number, z: number) => [number, number]): void {}
