/** The other raccoon, her camp and her smoke. */
import * as THREE from 'three'
import type { OtherShown } from '../shared/other.ts'
import type { State } from '../shared/state.ts'
import type { Raccoon } from './raccoon.ts'

export class OtherOne {
  readonly root: THREE.Object3D = new THREE.Group()
  /** raccoon: makes a second body of the same model. It takes some time, so only when she is near. */
  constructor(_materials: unknown, _raccoon: () => Raccoon) {}
  update(_o: OtherShown | undefined, _s: State, _now: number, _camera: THREE.Camera, _phone: boolean): void {}
}
/** Her camp on the map. It is asked only when he has seen it. */
export function drawOnMap(_c: CanvasRenderingContext2D, _o: OtherShown, _toPx: (x: number, z: number) => [number, number]): void {}
