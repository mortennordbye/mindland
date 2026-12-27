/** The leaves of the trees, bushes and small plants that species.ts makes: one picture with all twigs, and one way to draw it. */
import * as THREE from 'three'
import { image, material } from './air.ts'

type More = NonNullable<Parameters<typeof material>[1]>
/** colour: how much of each colour, through: how much light comes through the leaf. Far away the picture stays sharp, or a crown gets thin and pale there. */
export const twigs = (colour: [number, number, number], through: number, { body = '', ...more }: More = {}) =>
  material({ map: image('twigs'), side: THREE.DoubleSide, alphaTest: 0.42, vertexColors: true, color: new THREE.Color(...colour) }, { dull: true, through, ...more, body: `diffuseColor=vec4(diffuse,opacity)*texture2D(map,vMapUv,-1.7);${body}` })
