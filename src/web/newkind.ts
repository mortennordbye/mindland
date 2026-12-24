/** One piece of a new kind among the parts of a heap or a thing: its form comes from src/shared/shape.ts and shapes.ts, and here it is baked into the shape of the whole heap, so a heap stays a few meshes. */
import * as THREE from 'three'
import { lookOf } from '../shared/kinds.ts'
import { CLEAR, type Shape } from '../shared/shape.ts'
import { material } from './garden.ts'
import type { Parts } from './parts.ts'
import { edgeOf, formOf, mixed, SOFT_NOISE } from './shapes.ts'

const C = new THREE.Color()
/** The form of a shape in metres, on y 0, with its look in each corner. */
function baked(s: Shape, size: number, own: number, detail: 0 | 1, low = 1): THREE.BufferGeometry {
  const from = formOf(s.base, detail), a = from.attributes.position!, b = from.attributes.aSharp!, k = mixed(edgeOf(s)), n = a.count, at = new Float32Array(n * 3), look = new Float32Array(n * 4), more = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    for (const [j, g] of [a.getX(i) + (b.getX(i) - a.getX(i)) * k, a.getY(i) + (b.getY(i) - a.getY(i)) * k, a.getZ(i) + (b.getZ(i) - a.getZ(i)) * k].entries()) at[i * 3 + j] = g * size * (j === 1 ? low : 1)
    look.set([s.shine, s.clear, s.rough, edgeOf(s)], i * 4); more.set([s.streak, s.metal, s.glow, at[i * 3 + 1]! / size], i * 4)
  }
  const g = new THREE.BufferGeometry(), run = from.attributes.aRun!.clone(), off = own * 7
  for (let i = 0; i < n; i++) run.setXYZ(i, run.getX(i) + off, run.getY(i) + off * 2, run.getZ(i) - off)
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aRun', run); g.setAttribute('aLook', new THREE.BufferAttribute(look, 4)); g.setAttribute('aMore', new THREE.BufferAttribute(more, 4))
  g.setIndex(from.index!.clone()); g.computeVertexNormals()
  return g
}
const isLoose = (s: Shape) => s.base === 'grain' || s.base === 'drop'
/** How large one piece is, how high the next layer lies on it, and if many of them are one mound. */
export const sizeOf = (id: string) => { const s = lookOf(id); return { size: s.size, high: s.size * (isLoose(s) ? 0.2 : s.base === 'sheet' || s.base === 'plate' ? 0.12 : 0.34), loose: isLoose(s), long: s.base === 'rod' } }
/** many: so many pieces that run together are one larger mound. */
export function kindPiece(o: Parts, id: string, i: number, many = 1): void {
  const s = lookOf(id), mound = s.base === 'grain' && many > 1, own = o.rnd(), size = s.size * (isLoose(s) ? Math.cbrt(many) : 1) * (0.9 + 0.2 * own), tone = 0.94 + 0.12 * o.rnd()
  C.setHex(s.colour).multiplyScalar(tone)
  // What is loose runs out at its foot: a low mound with small ones at its edge, or it looks like one stone.
  if (mound) for (let k = 0; k < Math.min(9, 3 + many); k++) { const a = k * 2.4 + own * 6, r = size * (0.36 + 0.13 * o.rnd()), w = size * (0.26 + 0.3 * o.rnd()); o.put('kind', baked(s, w, own + k, 1, 0.55), [C.r, C.g, C.b], [Math.cos(a) * r, 0, Math.sin(a) * r], [0, a, 0], false, 0) }
  o.put(s.clear >= CLEAR ? 'clear' : 'kind', baked(s, size, own, i > 3 ? 1 : 0, mound ? 0.72 : 1), [C.r, C.g, C.b], [0, 0, 0], [0, own * 6.3, 0], false, 0)
}

const VARY = 'varying vec4 vRun,vLook,vMore;'
/** The skin of all new kinds in heaps, paws and things. It has the haze and the snow of the land, and the gloss, the grain and the facets of its own look. */
export function kindSkin(clear: boolean): THREE.MeshStandardMaterial {
  const m = material({ vertexColors: true, transparent: clear }, {
    vhead: `attribute vec4 aRun,aLook,aMore;${VARY}`, vbody: 'vRun=aRun;vLook=aLook;vMore=aMore;', head: VARY + SOFT_NOISE,
    body: `float wide=length(fwidth(vRun.xyz)),fine=smoothstep(.12,.02,wide),dull=(.35+.65*vLook.z)*(1.-.75*vLook.y),big=soft(vRun.xyz*2.6)-.5,small=(soft(vRun.xyz*17.)-.5)*fine,bit=(soft(vRun.xyz*42.)-.5)*smoothstep(.04,.008,wide),line=(soft(vRun.xyz*vec3(1.4,15.,15.))-.5)*smoothstep(.16,.04,wide);
      diffuseColor.rgb*=max(.25,1.+dull*(.5*big+mix(.3,.75,vRun.w)*small+vRun.w*1.1*bit)+.95*vMore.x*line);diffuseColor.rgb*=mix(.62,1.,smoothstep(0.,.17,vMore.w));`,
    normal: `roughnessFactor=clamp(vLook.z+.25*dull*small,.07,1.);metalnessFactor=vMore.y*.5;
      normal=normalize(mix(normal,normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),smoothstep(.25,.6,vLook.w)));`,
  })
  const was = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `vec3 way=normalize(vViewPosition),tint=diffuseColor.rgb/max(.08,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));float rim=pow(1.-saturate(dot(way,normal)),4.);
      #if NUM_HEMI_LIGHTS>0
      vec3 sky=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,smoothstep(-.35,.75,dot(reflect(-way,normal),hemisphereLights[0].direction)+.35*big))*RECIPROCAL_PI;
      #else
      vec3 sky=ambientLightColor*RECIPROCAL_PI;
      #endif
      outgoingLight+=sky*mix(vec3(1.),tint,vMore.y)*vLook.x*mix(mix(.07,.8,rim),1.25+rim,vMore.y)*(1.2-vLook.z)+tint*vMore.z*(.12+1.5*pow(saturate(dot(way,normal)),2.));
      ${clear ? 'float through=saturate((vLook.y-.2)*1.25)*(1.-.4*vLook.z);outgoingLight=outgoingLight*(1.-.35*through)+tint*sky*through*(.3+.6*rim);diffuseColor.a=mix(1.-.65*through,1.,rim);' : ''}
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `new kind ${clear}`
  return m
}
