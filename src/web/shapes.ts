/** Many pieces of any kind in few draw calls. It imports three and src/shared only. */
import type * as THREE from 'three'
import type { Shape } from '../shared/shape.ts'

export type Piece = { shape: Shape; x: number; y: number; z: number; turn: number; scale?: number }
export const FAR = 60
/** Many pieces in few draw calls: one InstancedMesh for each group. Far pieces (over FAR = 60 m) are left out above MOST_NEAR, and each area gets one merged piece. */
export class Crowd {
  constructor(scene: THREE.Scene, most?: number) { throw new Error('not built yet') }
  set(pieces: readonly Piece[]): void { throw new Error('not built yet') }
  look(from: THREE.Vector3): void { throw new Error('not built yet') }
  get calls(): number { throw new Error('not built yet') }
  dispose(): void { throw new Error('not built yet') }
}
