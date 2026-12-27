/** The leaves of the trees, bushes and small plants that species.ts makes: one picture with all twigs, and one way to draw it. */
import * as THREE from 'three'
import { air, image, material } from './air.ts'
import { WOOD } from './species.ts'

/** The wind over the land: how strong it is at a point, 0 to 1. Fronts run over the meadow, and none is like the last one. */
export const GUST = 'float gustAt(vec2 p){float f=sin(dot(p,vec2(.21,.13))-uTime*1.1+1.7*sin(dot(p,vec2(-.07,.12))+uTime*.13)),s=sin(dot(p,vec2(.52,-.31))-uTime*1.9);return smoothstep(-.35,1.25,f+.35*s);}'
/** Light from above on both sides of a thin leaf: it shines through. */
export const SOFT = 'normal=normalize(vNormal);'
const OWN_WIND = 'vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;vec2 vP=instanceMatrix[3].xz;float own=fract(sin(dot(vP,vec2(12.99,78.23)))*43758.5),high=max(0.,wp.y-instanceMatrix[3].y),gust=gustAt(vP);', BLOWS = (much: string) => `transformed.xz+=high*(${much}+.055*uYear.z*gust)*vec2(sin(uTime*1.4+6.283*own+wp.x*2.),cos(uTime*1.1+9.*own+wp.z*2.));`
/** Where he goes, the twigs lie down, and else they move in the wind. */
export const LIVING = { normal: SOFT, uniforms: { uHim: air.him }, vhead: `uniform vec3 uHim;${GUST}`, vbody: `{${OWN_WIND}
  transformed.y*=mix(.22,1.,smoothstep(.3,.95,distance(wp.xz,uHim.xz)+4.*step(1.6,abs(wp.y-uHim.y))));${BLOWS('.012')}}` }
/** A large bush only moves in the wind. Its size is in the matrix, so the way is divided by it. */
export const SWAYS = { vhead: GUST, vbody: `{${OWN_WIND}high/=length(instanceMatrix[1].xyz);${BLOWS('.006')}}` }
/** Wood and leaves in one form, see whole(): the wood keeps its own colour when the leaves change theirs. keep: before that, back: after it. */
export const WOODEN = { keep: `vec3 wood_=diffuseColor.rgb;bool is_=distance(vMapUv,vec2(${WOOD.join()}))<.002;`, back: 'if(is_)diffuseColor.rgb=wood_*vColor.rgb;' }

type More = NonNullable<Parameters<typeof material>[1]>
/** colour: how much of each colour, through: how much light comes through the leaf. Far away the picture stays sharp, or a crown gets thin and pale there. */
export const twigs = (colour: [number, number, number], through: number, { body = '', ...more }: More = {}) =>
  material({ map: image('twigs'), side: THREE.DoubleSide, alphaTest: 0.42, vertexColors: true, color: new THREE.Color(...colour) }, { dull: true, through, ...more, body: `diffuseColor=vec4(diffuse,opacity)*texture2D(map,vMapUv,-1.7);${body}` })
