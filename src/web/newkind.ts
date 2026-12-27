/** One piece of a new kind among the parts of a heap or a thing: its form comes from src/shared/shape.ts and shapes.ts, and here it is baked into the shape of the whole heap, so a heap stays a few meshes. */
import * as THREE from 'three'
import { stuff } from '../shared/craft.ts'
import { lookOf } from '../shared/kinds.ts'
import { CLEAR, type Shape } from '../shared/shape.ts'
import { material } from './air.ts'
import { block, isBlock } from './blocks.ts'
import { farmed, harvest, harvestOf } from './harvest.ts'
import type { Parts } from './parts.ts'
import { edgeOf, formOf, mixed, SOFT_NOISE } from './shapes.ts'

const C = new THREE.Color()
/** The form of a shape in metres, on y 0, with its look in each corner. */
function baked(s: Shape, size: number, own: number, detail: 0 | 1): THREE.BufferGeometry {
  const from = formOf(s.base, detail), a = from.attributes.position!, b = from.attributes.aSharp!, k = mixed(edgeOf(s)), n = a.count, at = new Float32Array(n * 3), look = new Float32Array(n * 4), more = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    for (const [j, g] of [a.getX(i) + (b.getX(i) - a.getX(i)) * k, a.getY(i) + (b.getY(i) - a.getY(i)) * k, a.getZ(i) + (b.getZ(i) - a.getZ(i)) * k].entries()) at[i * 3 + j] = g * size
    look.set([s.shine, s.clear, s.rough, edgeOf(s)], i * 4); more.set([s.streak - 2 * s.band, s.metal, s.glow, at[i * 3 + 1]! / size], i * 4)
  }
  const g = new THREE.BufferGeometry(), run = from.attributes.aRun!.clone(), off = own * 7
  for (let i = 0; i < n; i++) run.setXYZ(i, run.getX(i) + off, run.getY(i) + off * 2, run.getZ(i) - off)
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aRun', run); g.setAttribute('aLook', new THREE.BufferAttribute(look, 4)); g.setAttribute('aMore', new THREE.BufferAttribute(more, 4))
  g.setIndex(from.index!.clone()); g.computeVertexNormals()
  return g
}
/**
 * Grains that somebody let fall: a low cone, thin at its foot, and round it single crumbs that get fewer. size: how long one body of all of them would be.
 * The cone goes a little into the ground at its edge, so no rim is seen. aRun has the number 2 in its last place: that says to the skin that it is all grains. A 3 is powder, like flour: it gets thin slowly, and has no crumbs and no edge. The first number of aMore is then how near to the foot a point is, and there the skin leaves holes.
 */
function cone(s: Shape, size: number, rnd: () => number, powder = false): THREE.BufferGeometry {
  const R = size * (powder ? 0.86 : 0.72), H = R * (powder ? 0.3 : 0.4), N = 40, M = 12, at: number[] = [], index: number[] = [], own = rnd() * 9
  const out = (a: number) => 1 + 0.09 * Math.sin(a * 2 + own) + 0.06 * Math.sin(a * 5 - own * 2) + 0.03 * Math.sin(a * 11 + own * 3), high = (r: number) => H * (Math.sqrt((1 - r) ** 2 + 0.012) - 0.11) * (1 - 0.25 * r) - 0.012 * size * r ** 6 + (powder ? 0.024 * r * r : 0) // the dark of the trodden ground lies 0.012 over the ground, and it must not cut the thin foot of powder
  at.push(0, high(0), 0)
  for (let j = 1; j <= M; j++) for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, t = j / M, r = t * R * (1 + (out(a) - 1) * t), x = Math.cos(a) * r, z = Math.sin(a) * r; at.push(x, high(t) + 0.03 * H * Math.sin(x * 37 / size + own) * Math.cos(z * 31 / size) * (1 - t), z) }
  for (let i = 0; i < N; i++) index.push(0, 1 + ((i + 1) % N), 1 + i)
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < N; i++) { const a = 1 + j * N + i, b = 1 + j * N + ((i + 1) % N); index.push(a, b, a + N, b, b + N, a + N) }
  const w = Math.min(0.022, 0.05 * size + 0.002) * (0.75 + 0.6 * s.edge), body = at.length / 3
  for (let k = 0; k < (powder ? 0 : 260); k++) { // crumbs: small bodies with four corners
    const a = rnd() * 6.2832, t = k < 70 ? Math.sqrt(rnd()) * 0.95 : 0.8 + 0.8 * rnd() ** 1.9, r = t * R * out(a), x = Math.cos(a) * r, z = Math.sin(a) * r, y = Math.max(0, t < 1 ? high(t) : 0), l = w * (0.25 + 0.75 * rnd() ** 2) * (t > 1 ? 1.25 - 0.4 * t : 0.8), b = rnd() * 6.2832, first = at.length / 3
    at.push(x + l * Math.cos(b), y - 0.1 * l, z + l * Math.sin(b), x + l * Math.cos(b + 2), y - 0.1 * l, z + l * Math.sin(b + 2), x + l * Math.cos(b + 4.2), y - 0.1 * l, z + l * Math.sin(b + 4.2), x, y + l * 0.95, z)
    index.push(first, first + 3, first + 1, first + 1, first + 3, first + 2, first + 2, first + 3, first)
  }
  const n = at.length / 3, run = new Float32Array(n * 4), look = new Float32Array(n * 4), more = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) { run.set([at[i * 3]! + own, at[i * 3 + 1]!, at[i * 3 + 2]! - own, powder ? 3 : 2], i * 4); look.set([s.shine, s.clear, s.rough, 0], i * 4); more.set([i < body && i > 0 ? Math.ceil(i / N) / M : 0, s.metal, s.glow, 1], i * 4) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aRun', new THREE.BufferAttribute(run, 4)); g.setAttribute('aLook', new THREE.BufferAttribute(look, 4)); g.setAttribute('aMore', new THREE.BufferAttribute(more, 4))
  g.setIndex(index); g.computeVertexNormals()
  return g
}
const isLoose = (s: Shape) => s.base === 'grain' || s.base === 'drop'
/** How large one piece is, how high the next layer lies on it, and if many of them are one mound. */
export const sizeOf = (id: string) => { const h = harvestOf(id); if (h) return { size: h.size, high: h.size * h.high, loose: false, long: h.long === true, pile: !h.long }; const s = lookOf(id); return { size: s.size, high: s.size * (isLoose(s) ? 0.2 : s.base === 'sheet' || s.base === 'plate' ? 0.12 : 0.34), loose: isLoose(s), long: s.base === 'rod' } }
/** many: so many pieces that run together are one larger mound. */
export function kindPiece(o: Parts, id: string, i: number, many = 1): void {
  if (isBlock(id)) return block(o, id)
  if (harvest(o, id, i)) return
  const s = lookOf(id), mound = s.base === 'grain' && many > 1, own = o.rnd(), size = s.size * (isLoose(s) ? Math.cbrt(many) : 1) * (0.9 + 0.2 * own), tone = 0.94 + 0.12 * o.rnd()
  C.setHex(s.colour).multiplyScalar(tone)
  if (mound) return o.put('kind', cone(s, size, () => o.rnd(), farmed.on && /\bflour$/.test(stuff(id).one)), [C.r, C.g, C.b], [0, 0, 0], [0, 0, 0], false, 0)
  o.put(s.clear >= CLEAR ? 'clear' : 'kind', baked(s, size, own, i > 3 ? 1 : 0), [C.r, C.g, C.b], [0, 0, 0], [0, own * 6.3, 0], false, 0)
}

/** What a new kind looks like when something is built of it: the stuff that everybody knows and that is most like it. Its own colour comes from dyeOf. */
export function likeOf(id: string): string {
  if (id[0] !== '~') return id
  const s = stuff(id), is = (n: number | undefined, least: number) => (n ?? 0) >= least
  if (is(s.hard, 0.6)) return s.flat ? 'flat stone' : 'stone'
  if (is(s.flat, 0.7)) return is(s.bend, 0.3) ? 'bark' : 'board'
  if (is(s.stiff, 0.2) && is(s.long, 0.4) && !is(s.leafy, 0.8)) return s.kg > 3 ? 'log' : s.kg > 0.8 ? 'pole' : 'stick'
  if (is(s.leafy, 0.3)) return is(s.bend, 0.5) ? (is(s.leafy, 0.8) ? 'reed' : 'grass') : 'leaves'
  return is(s.sticky, 0.3) ? 'clay' : is(s.bend, 0.5) || s.spun ? 'vine' : 'leaves'
}
/** Its colour over that of a middle brown wood, for Parts.dye. null: it is a stuff with a colour of its own already. */
export const dyeOf = (id: string | undefined): [number, number, number] | null => { if (id?.[0] !== '~') return null; C.setHex(lookOf(id).colour); const l = 0.3 * C.r + 0.6 * C.g + 0.1 * C.b; const k = 0.75 / Math.max(l, 0.12); return [C.r * k, C.g * k, C.b * k] }

const VARY = 'varying vec4 vRun,vLook,vMore;'
/** The skin of all new kinds in heaps, paws and things. It has the haze and the snow of the land, and the gloss, the grain and the facets of its own look. */
export function kindSkin(clear: boolean): THREE.MeshStandardMaterial {
  const m = material({ vertexColors: true, transparent: clear }, {
    vhead: `attribute vec4 aRun,aLook,aMore;${VARY}`, vbody: 'vRun=aRun;vLook=aLook;vMore=aMore;', head: VARY + SOFT_NOISE,
    // Grains: vRun is in metres there. A band is a negative streak.
    body: `bool grains=vRun.w>1.5;float wide=length(fwidth(vRun.xyz)),band=grains?0.:max(0.,-.5*vMore.x),run_=max(0.,vMore.x),fine=smoothstep(.12,.02,wide),dull=(.35+.65*vLook.z)*(1.-.75*vLook.y),big=soft(vRun.xyz*2.6)-.5,small=(soft(vRun.xyz*17.)-.5)*fine,bit=(soft(vRun.xyz*42.)-.5)*smoothstep(.04,.008,wide),line=(soft(vRun.xyz*vec3(1.4,15.,15.))-.5)*smoothstep(.16,.04,wide);
      float g1=0.,g2=0.,rise_=0.;
      if(grains){bool powder=vRun.w>2.5;float foot=smoothstep(powder?.6:.62,powder?.97:1.,vMore.x),hole=.55*soft(vRun.xyz*(powder?620.:95.))+.45*soft(vRun.xyz*(powder?1500.:260.));if(foot>0.&&(powder?(hole-.5)*1.9+.5:hole)<foot*(powder?1.05:.85))discard;g1=(soft(vRun.xyz*170.)-.5)*smoothstep(.6,.2,wide*170.);g2=(soft(vRun.xyz*420.)-.5)*smoothstep(.7,.25,wide*420.);diffuseColor.rgb*=max(.25,.95+.4*(soft(vRun.xyz*22.)-.5)+1.1*g1+1.3*g2);rise_=.003*g1+.0013*g2;}
      else diffuseColor.rgb*=max(.25,1.+dull*(.5*big+mix(.3,.75,vRun.w)*small+vRun.w*1.1*bit)+.95*run_*line);
      if(band>0.){float t=vRun.y*1.3+.8*soft(vRun.xyz*1.9)+.25*soft(vRun.xyz*5.),r1=.5+.5*sin(t*30.),r2=.5+.5*sin(t*83.+3.);diffuseColor.rgb*=mix(1.,mix(.42,1.6,.65*r1+.35*r2*smoothstep(.05,.015,wide)),min(1.,band*1.2)*smoothstep(.2,.05,wide));}
      if(!(vRun.w>2.5))diffuseColor.rgb*=mix(.62,1.,smoothstep(0.,.17,vMore.w));`,
    normal: `roughnessFactor=clamp(vLook.z+.25*dull*small-(grains?.5*(vLook.x+vLook.y)*smoothstep(.12,.4,g2):0.),.07,1.);metalnessFactor=vMore.y*.5;
      normal=normalize(mix(normal,normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),smoothstep(.25,.6,vLook.w)));
      if(grains){vec3 dx_=dFdx(vViewPosition),dy_=dFdy(vViewPosition),a_=cross(dy_,normal),b_=cross(normal,dx_);float d_=dot(dx_,a_);normal=normalize(abs(d_)*normal+sign(d_)*(dFdx(rise_)*a_+dFdy(rise_)*b_));}`,
  })
  const was = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `vec3 way=normalize(vViewPosition),tint=diffuseColor.rgb/max(.08,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));if(grains)tint=mix(tint,vec3(1.),.5*vLook.y);float rim=pow(1.-saturate(dot(way,normal)),4.);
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
