/** Draws the ground that he changed: the squares of ground.ts, the stones and the wood in them, and the water behind a wall of earth. The usual ground has a hole there. */
import * as THREE from 'three'
import { PIECE, STEP } from '../shared/terrain.ts'
import { image, material, NO_MIRROR } from './garden.ts'
import { Changes, FINE, PER, SIDE, TILE, tileKey, type Bit, type Laid, type Pond, type Pt, type Tile } from './ground.ts'
import { GRAIN, type Loaded } from './pieces.ts'

const mod = (v: number, n: number) => ((v % n) + n) % n
/** Every so many points of a square are drawn, up to so many metres from the camera. Loose bits lie only in the first ones. */
const LEVELS = [{ every: 1, far: 13 }, { every: 2, far: 34 }, { every: 4, far: Infinity }]
/** The usual ground of this step (see LEVELS in pieces.ts) is so far away that it has no hole: only its height is changed. */
const NO_HOLE = 8

/**
 * Takes the triangles out of the usual ground where a square of ours lies, also those of its border that hang down there. step: points of the land from one point of this ground to the next.
 * index: two triangles for each of its squares, row after row, and then two for each step of the border: -z, +x, +z and -x, all the way round. See groundOf() in pieces.ts.
 */
export function cutOut(index: Uint16Array, step: number, hole: Uint8Array | null): void {
  if (!hole || step >= NO_HOLE) return
  const n = PIECE / STEP / step, per = SIDE / step, is = (a: number, b: number) => hole[Math.floor(b / per) * PER + Math.floor(a / per)]
  let q = 0
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++, q += 6) if (is(a, b)) index.fill(0, q, q + 6)
  for (let side = 0; side < 4; side++) for (let e = 0; e < n; e++, q += 6) if (side === 0 ? is(e, 0) : side === 1 ? is(n - 1, e) : side === 2 ? is(n - 1 - e, n - 1) : is(0, n - 1 - e)) index.fill(0, q, q + 6)
}

// ---- how it looks

/** gn: soft noise from 0 to 1, and how it goes up to x and z: so the small bumps are exact at each dot and not only at each second one. */
const NOISE = `float gh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 gn(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f),d=6.*f*(1.-f),e=vec2(1.,0.);float a=gh(i),b=gh(i+e),c=gh(i+e.yx),k=gh(i+e.xx),m=a-b-c+k;return vec3(a+(b-a)*u.x+(c-a)*u.y+m*u.x*u.y,d*(vec2(b-a,c-a)+m*u.yx));}
/* crumbs: round lumps beside each other, x: how high, yz: how it goes up */
vec3 gc(vec2 p){vec2 i=floor(p),f=p-i,to=vec2(0.);float n=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y)),r=o+.15+.7*vec2(gh(i+o),gh(i+o+57.))-f;float l=dot(r,r)*(.7+.9*gh(i+o+23.));if(l<n){n=l;to=r;}}return vec3(max(0.,1.-1.7*n),n<.588?3.4*to:vec2(0.));}
struct Soil{float mid,small,crumb,dust;vec2 up;};
Soil soilAt(vec2 q,float near){vec3 m=gn(q*5.3),s=gn(q*19.),c=near>0.?gc(q*13.+m.yz*.25):vec3(.4,0.,0.),d=near>0.?gn(q*67.):vec3(.5,0.,0.);return Soil(m.x,s.x,c.x,d.x,.050*c.yz+.17*s.yz+.13*d.yz+.05*m.yz);}
/* the marks of his claws: four lines beside each other, a little bent. x: how deep, yz: how it goes up */
vec3 claws(vec2 q){vec2 i=floor(q);vec3 all=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=i+vec2(float(x),float(y));float a=6.283*gh(o+3.);vec2 r=(q-o-.2-.6*vec2(gh(o+11.),gh(o+29.)))*.34,c=vec2(cos(a),sin(a));float u=dot(r,c),v=dot(r,vec2(-c.y,c.x))+u*u*1.6*(gh(o+41.)-.5);
  float k=smoothstep(.15,.06,abs(u+.02*sin(v*90.)))*smoothstep(.066,.056,abs(v)),s=v*6.283/.033;if(k>all.x)all=vec3(k*(.5+.5*cos(s+3.1416)),-k*sin(s+3.1416)*vec2(-c.y,c.x));}return all;}\n`
/** How wet the ground is, 0 to 1. The light of the day does the rest. */
const wet = { value: 0 }
/** Over the colour of the usual ground, which this material works out first and in the same way. So no line shows where the two meet. */
const EARTH = `#include <color_fragment>
  vec3 gUp=vec3(0.);float gBare=0.,gFar=1.-smoothstep(9.,26.,vFogDepth);
  {
    vec2 q=vW.xz;vec3 big=gn(q*1.3+7.),mid=gn(q*5.3),small=gn(q*19.);
    float edge=vE.x+(mid.x-.5)*.42+(small.x-.5)*.34;gBare=smoothstep(.42,.54,edge);
    if(gBare>0.){
      Soil o=soilAt(q,gFar);gUp=vec3(o.up.x,0.,o.up.y);
      float side_=smoothstep(.88,.66,abs(N.y)); // on a steep side the crumbs are seen from the side, or they are long stripes
      if(side_>0.){float x_=smoothstep(.4,.6,abs(N.x)/(abs(N.x)+abs(N.z)));Soil a=soilAt(vW.xy+31.,gFar),b=soilAt(vW.zy+77.,gFar);
        o=Soil(mix(o.mid,mix(a.mid,b.mid,x_),side_),mix(o.small,mix(a.small,b.small,x_),side_),mix(o.crumb,mix(a.crumb,b.crumb,x_),side_),mix(o.dust,mix(a.dust,b.dust,x_),side_),vec2(0.));gUp=mix(gUp,mix(vec3(a.up,0.),vec3(0.,b.up.yx),x_),side_);}
      float wet=1.-smoothstep(-.52,-.22,vW.y+(o.mid-.5)*.12),deep=clamp((.5-vE.w)*2.6,0.,1.),bed=1.-smoothstep(-.62,-.50,vW.y);
      vec3 stones=texture2D(uBed,w*1.6).rgb;
      // Fresh earth is dark and damp where he dug deep, and light and dry where it lies high.
      vec3 soil=mix(vec3(.172,.110,.062),vec3(.080,.049,.027),clamp(deep*.8+(big.x-.5)*.7+.15+wet,0.,1.));
      soil*=.78+.30*o.mid+.34*(o.small-.5)+.42*(o.crumb-.35)*gFar+.3*(o.dust-.5)*gFar;
      soil=mix(soil,vec3(.235,.178,.112)*(.6+.6*o.small),.4*smoothstep(.6,.85,o.mid)*(1.-wet)*(1.-deep));
      soil=mix(soil,stones*.75,.5*smoothstep(.76,.88,gn(q*8.+3.).x)*gFar); // small stones that were in it
      if(deep>0.&&gFar>0.){vec3 paw=claws(q/.34)*smoothstep(.05,.4,deep)*gFar*(1.-side_*.6);soil*=1.-.5*paw.x;gUp-=.42*vec3(paw.y,0.,paw.z);}
      vec3 tint=vT.rgb*vT.rgb;tint=mix(vec3(dot(tint,vec3(.3,.6,.1))),tint,.72);
      float grit=smoothstep(.35,.62,vE.y+(small.x-.5)*.4),fineE=smoothstep(.30,.62,vE.z+(mid.x-.5)*.45+(small.x-.5)*.2);
      if(grit>0.){vec3 g1=gc(q*24.),g2=gc(q*41.+9.);float g=max(g1.x,g2.x*.8);vec3 pebbles=texture2D(uBed,w*1.15+.37).rgb;float own=gh(floor(q*24.))*.5+gh(floor(q*41.+9.))*.5;
        soil=mix(soil,mix(tint*1.05,pebbles*1.15,.55)*(.30+1.05*g)*(.65+.7*own),grit*mix(.85,1.,gFar));vec2 g3=g1.x>g2.x*.8?.5*g1.yz:.45*g2.yz;gUp=mix(gUp,vec3(g3.x,0.,g3.y),grit);}
      soil=mix(soil,tint*1.12*(.84+.18*mid.x+.2*(o.dust-.5)*gFar+.16*(big.x-.5))*mix(1.,.55,wet),fineE);vec2 g4=.05*cos((q.x*.8+q.y)*19.+3.*mid.x)*vec2(.6,.8);gUp=mix(gUp,gUp*.5+vec3(g4.x,0.,g4.y),fineE);
      soil=mix(soil,soil*.35+tint*(.4+.5*small.x),vT.a*(1.-grit)*(1.-fineE)*smoothstep(.2,.7,vT.a+(small.x-.5)*.5)); // a colour that he put there
      soil=mix(soil,texture2D(uBed,w).rgb*.33*vec3(1.,.95,.8),bed*.7);
      float rain_=uWet*(1.-under(vW,0.));soil*=1.-.5*rain_*(1.-.35*smoothstep(.3,.7,big.x));
      soil*=1.-.62*vL.w; // in the gaps and dents
      soil*=1.-.5*vL.z*smoothstep(22.,45.,vFogDepth);
      diffuseColor.rgb=mix(diffuseColor.rgb,soil,gBare);
      bumps*=1.-gBare; // earth has no bumps of rock, and snow lies smooth on it
      // The torn edge of the grass, with its dark roots.
      float torn=smoothstep(.36,.47,edge)*(1.-smoothstep(.50,.66,edge));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.058,.040,.018)*(.7+.6*small.x),torn*.6);
    }
  }`
const BUMP = `
  if(gBare>0.)normal=normalize(normal-(viewMatrix*vec4(gUp,0.)).xyz*gBare*gFar*(1.-.85*smoothstep(.45,.75,diffuseColor.b))); // under snow the crumbs do not show`

/** The ground material of the garden with bare earth on top. Its own shader runs first, so it always has the look of the ground beside it. */
export function earth(ground: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = ground.clone(), put = (text: string, at: string, more: string) => { if (!text.includes(at)) throw new Error(`the ground has changed: ${at}`); return text.replace(at, () => more) }
  m.map = ground.map; m.normalMap = ground.normalMap // the same pictures, and not copies of them
  m.onBeforeCompile = (s, r) => {
    ground.onBeforeCompile(s, r)
    s.uniforms.uWet = wet
    s.vertexShader = 'attribute vec4 aE,aT;varying vec4 vE,vT;\n' + put(s.vertexShader, 'vK=aK;vL=aL;', 'vK=aK;vL=aL;vE=aE;vT=aT;')
    s.fragmentShader = `uniform float uWet;varying vec4 vE,vT;\n${NOISE}` + put(put(put(s.fragmentShader, '#include <color_fragment>', EARTH), '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.97-.42*uWet*(1.-under(vW,0.)),gBare);'), '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,gBare*mix(.85,1.,min(1.,uYear.y*2.))));') // the bumps of the grass are not in the earth
    s.fragmentShader = put(s.fragmentShader, '#include <clearcoat_normal_fragment_begin>', `${BUMP}\n#include <clearcoat_normal_fragment_begin>`)
  }
  m.customProgramCacheKey = () => `changed ${ground.customProgramCacheKey()}`
  return m
}

// ---- forms

/** The land of a square: points, light and colours. sides: for +x, -x, +z and -z, how many fine points there are between two points of what lies beside it. A coarser neighbour has a straight line there, so ours is straight too. */
function squareForm(t: Tile, l: Loaded, every: number, sides: number[]): THREE.BufferGeometry {
  const n = FINE / every + 1, R = FINE + 1, p = new Float32Array(n * n * 3), normal = new Int8Array(n * n * 4), uv = new Float32Array(n * n * 2), k = new Uint8Array(n * n * 4), c = new Uint8Array(n * n * 4), e = new Uint8Array(n * n * 4), tint = new Uint8Array(n * n * 4), land = new Float64Array(7), x0 = mod(t.i, PER) * TILE, z0 = mod(t.j, PER) * TILE, d = TILE / FINE
  for (let b = 0, o = 0; b < n; b++) for (let a = 0; a < n; a++, o++) {
    const u = a * every, v = b * every, q = v * R + u
    let y = t.high[q]!, nx = t.normal[3 * q]!, ny = t.normal[3 * q + 1]!, nz = t.normal[3 * q + 2]!
    const line = (s: number, along: number, step: number) => { // step: from one point to the next along this side
      const off = along % s
      if (!off) return
      const A = q - off * step, B = A + s * step, f = off / s, mix = (o: Float32Array | Int8Array, i: number, j: number) => o[i]! * (1 - f) + o[j]! * f
      y = mix(t.high, A, B); nx = mix(t.normal, 3 * A, 3 * B); ny = mix(t.normal, 3 * A + 1, 3 * B + 1); nz = mix(t.normal, 3 * A + 2, 3 * B + 2)
    }
    if (u === FINE) line(sides[0]!, v, R); else if (u === 0) line(sides[1]!, v, R)
    if (v === FINE) line(sides[2]!, u, 1); else if (v === 0) line(sides[3]!, u, 1)
    p[3 * o] = x0 + u * d; p[3 * o + 1] = y; p[3 * o + 2] = z0 + v * d
    normal[4 * o] = nx; normal[4 * o + 1] = ny; normal[4 * o + 2] = nz
    uv[2 * o] = p[3 * o]! * GRAIN; uv[2 * o + 1] = p[3 * o + 2]! * GRAIN
    Changes.land(l, t, u, v, land)
    k[4 * o] = land[0]!; k[4 * o + 1] = land[1]!; k[4 * o + 2] = land[2]!; k[4 * o + 3] = land[3]!; c[4 * o] = land[4]!; c[4 * o + 1] = land[5]!; c[4 * o + 2] = land[6]!; c[4 * o + 3] = t.shut[q]!
    e[4 * o] = t.wild[q]!; e[4 * o + 1] = t.grit[q]!; e[4 * o + 2] = t.fine[q]!; e[4 * o + 3] = t.deep[q]!
    tint.set(t.tint.subarray(4 * q, 4 * q + 4), 4 * o)
  }
  const index = new Uint16Array((n - 1) * (n - 1) * 6), Y = (o: number) => p[3 * o + 1]!
  for (let b = 0, q = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++, q += 6) { const o = b * n + a; index.set(Math.abs(Y(o + 1) - Y(o + n)) > Math.abs(Y(o) - Y(o + n + 1)) ? [o, o + n, o + n + 1, o + n + 1, o + 1, o] : [o, o + n, o + 1, o + 1, o + n, o + n + 1], q) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('aK', new THREE.BufferAttribute(k, 4, true)); g.setAttribute('aL', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aE', new THREE.BufferAttribute(e, 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(tint, 4, true))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

type Rows = { p: number[]; n: number[]; c: number[]; uv: number[]; index: number[]; sinks: number[] } // sinks: how far a clod is under the snow, by its point
const DIRT = [0.085, 0.055, 0.03], GREEN = [0.07, 0.095, 0.026], STEP_EARTH = [0.07, 0.044, 0.024]
/** Where the top of it looks to. */
function level(o: Laid): [number, number, number] {
  let x = 0, y = 0, z = 0
  for (let i = 0; i < o.line.length; i++) { const j = (i + 1) % o.line.length, a = o.line[i]!, b = o.line[j]!, p = o.rim[i]!, q = o.rim[j]!; x += (p - q) * (a[1] + b[1]); y += (a[1] - b[1]) * (a[0] + b[0]); z += (a[0] - b[0]) * (p + q) }
  const l = Math.hypot(x, y, z) * (y < 0 ? -1 : 1) || 1
  return [x / l, y / l, z / l]
}
/** A stone or a piece of wood in the ground: its side, a worn edge and its top. */
function bedded(o: Laid, every: number, x0: number, z0: number, to: Rows) {
  const from = to.p.length / 3, m = o.line.length, own = o.seed, wood = o.how === 'wood', shade = wood ? 0.95 + 0.6 * own : 0.55 + 0.6 * own, warm = ((own * 7.3) % 1) - 0.3, old = 0.3 * o.colour[0] + 0.6 * o.colour[1] + 0.1 * o.colour[2], pale = wood ? 0.62 : 0 // wood on the ground gets grey
  const tone = [o.colour[0] * (1 + 0.3 * warm), o.colour[1] * (1 + 0.08 * warm), o.colour[2] * (1 - 0.24 * warm)].map(c => shade * (c + (old - c) * pale))
  const [ax, az] = o.along ?? [Math.cos(own * 40), Math.sin(own * 40)], up = level(o), mean = o.rim.reduce((a, b) => a + b, 0) / m
  // How much of the outline is left, metres over the edge, how much earth is on it, and how much it looks to the side. A foot has NaN metres.
  const flat = every === 1 ? [[1, NaN, 1, 1], [1, -0.016, 0.6, 0.9], [0.965, -0.004, 0.25, 0.55], [0.9, 0.001, 0.05, 0.16], [0.5, 0.003, 0, 0.03]] : every === 2 ? [[1, NaN, 1, 1], [0.975, -0.005, 0.3, 0.6], [0.86, 0.002, 0, 0.1]] : [[1, -0.006, 0.3, 0.2]]
  const round = every === 1 ? [[1, NaN, 1, 1], [0.97, 0, 0.5, 0.93], [0.84, 0.5, 0.15, 0.75], [0.6, 0.84, 0, 0.5], [0.3, 0.98, 0, 0.22]] : every === 2 ? [[1, NaN, 1, 1], [0.9, 0.4, 0.2, 0.8], [0.55, 0.9, 0, 0.45]] : [[1, 0, 0.4, 0.9], [0.6, 0.85, 0, 0.45]]
  // A board is thin. Under it, where the bank goes down, is the earth of the step.
  const wooden = every === 1 ? [[0.8, NaN, 1, 1], [0.8, -0.05, 1, 1], [0.985, -0.05, 0.5, 0.9], [1, -0.04, 0.3, 0.95], [1, -0.007, 0.05, 0.75], [0.985, 0.002, 0, 0.2], [0.6, 0.003, 0, 0.05]] : [[0.8, NaN, 1, 1], [0.8, -0.05, 1, 1], [1, -0.045, 0.4, 0.9], [1, 0, 0, 0.25]]
  const moss = wood ? 0 : Math.min(1, Math.max(0, ((own * 31.7) % 1) * 1.8 - 0.7))
  const rings = wood ? wooden : o.how === 'round' ? round : flat, tall = o.top - mean
  for (const [k, high, dirt, out] of rings) for (let i = 0; i < m; i++) {
    const [lx, lz] = o.line[i]!, x = o.x + (lx - o.x) * k!, z = o.z + (lz - o.z) * k!, side = Number.isNaN(high!)
    // Wood is round over its whole length, and a stone has a face that is not quite flat.
    const over = wood ? high! : o.how === 'round' ? high! * tall : high! + (k! < 0.9 ? 0.004 * Math.sin(x * 13 + own * 9) * Math.cos(z * 11 + own * 5) : 0)
    const y = side ? o.foot[i]! : (o.how === 'round' ? o.rim[i]! * k! + mean * (1 - k!) : mean + (o.rim[i]! - mean) * k!) + (side ? 0 : over)
    to.p.push(x - x0, y, z - z0)
    const L = Math.hypot(lx - o.x, lz - o.z) || 1, wob = 0.1 * (((own * 91 + i * 0.37) % 1) - 0.5), c = Math.sqrt(1 - Math.min(1, out! * out!)); to.n.push(up[0] * c + ((lx - o.x) / L) * out! + wob, up[1] * c + 0.05, up[2] * c + ((lz - o.z) / L) * out! - wob)
    const s = 1 + (k! > 0.95 ? 0.12 * Math.sin(i * 2.1 + own * 20) : 0), l = (q: number) => tone[q]! * s * (1 - dirt!) + (wood ? STEP_EARTH[q]! : DIRT[q]! + (GREEN[q]! - DIRT[q]!) * moss) * dirt!
    to.c.push(l(0), l(1), l(2))
    const u = (x - o.x) * ax + (z - o.z) * az, v = -(x - o.x) * az + (z - o.z) * ax
    if (wood) to.uv.push(v * 1.7 * (dirt! > 0.9 ? 0.1 : 1) + own * 5, u * 0.7 * (dirt! > 0.9 ? 0.1 : 1) + own * 3); else to.uv.push(u * 1.3 + own * 5, v * 1.3 + own * 3 + (side ? 0.1 : 0)) // the lines of the wood go from end to end
  }
  to.p.push(o.x - x0, o.how === 'round' ? o.top : mean + 0.003, o.z - z0); to.n.push(...up); to.c.push(tone[0]!, tone[1]!, tone[2]!); to.uv.push(own * 5, own * 3)
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < m; i++) { const a = from + r * m + i, b = from + r * m + ((i + 1) % m); to.index.push(a, a + m, b, b, a + m, b + m) }
  const last = from + (rings.length - 1) * m, mid = last + m
  for (let i = 0; i < m; i++) to.index.push(last + i, mid, last + ((i + 1) % m))
}
const BALL = (() => { const g = new THREE.IcosahedronGeometry(1, 0).attributes.position!, all: number[][] = [], index: number[] = []; for (let i = 0; i < g.count; i++) { const v = [g.getX(i), g.getY(i), g.getZ(i)]; let k = all.findIndex(o => Math.hypot(o[0]! - v[0]!, o[1]! - v[1]!, o[2]! - v[2]!) < 1e-3); if (k < 0) k = all.push(v) - 1; index.push(k) } return { all, index } })()
/** A clod or a pebble: a small round thing with dents, and none like the other. */
function loose(o: Bit, x0: number, z0: number, to: Rows) {
  const from = to.p.length / 3, s = o.size; to.sinks.length = from
  const a = o.seed * 6.283, c = Math.cos(a), d = Math.sin(a), long = 0.85 + 0.5 * ((o.seed * 13.7) % 1)
  BALL.all.forEach(([x, y, z], i) => {
    const k = 0.78 + 0.44 * ((o.seed * (17.3 + i * 11.7)) % 1), u = x! * k * long, v = z! * k / long, l = y! > 0 ? 1.12 : 0.6
    to.p.push(o.x - x0 + (u * c - v * d) * s, o.y + y! * k * 0.68 * s, o.z - z0 + (u * d + v * c) * s); to.n.push(x! * c - z! * d, y! + 0.2, x! * d + z! * c); to.c.push(o.colour[0] * l, o.colour[1] * l, o.colour[2] * l); to.uv.push(o.seed * 9 + u * s * 2, v * s * 2); to.sinks[from + i] = s * 1.8
  })
  for (const i of BALL.index) to.index.push(from + i)
}
function formOf(r: Rows): THREE.BufferGeometry | null {
  if (!r.index.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(r.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(r.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(r.uv, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(r.index), 1))
  g.setAttribute('aSinks', new THREE.BufferAttribute(Float32Array.from({ length: r.p.length / 3 }, (_, i) => r.sinks[i] ?? 0), 1))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(r.n, 3)); g.normalizeNormals()
  return g
}

/** Forms of different sizes in one draw call. A form that goes leaves its room, and when the room ends all of them move together. */
class Batch {
  mesh: THREE.BatchedMesh
  #room: { n: number; p: number; i: number }
  #used = { p: 0, i: 0 }
  #live = new Map<number, { n: number; i: number }>()
  constructor(n: number, points: number, index: number, m: THREE.Material) {
    this.#room = { n, p: points, i: index }
    this.mesh = new THREE.BatchedMesh(n, points, index, m)
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true
  }
  add(g: THREE.BufferGeometry, x: number, z: number): number {
    const p = g.attributes.position!.count, i = g.index!.count, r = this.#room
    if (this.#used.p + p > r.p || this.#used.i + i > r.i) {
      this.mesh.optimize()
      this.#used = [...this.#live.values()].reduce((s, o) => ({ p: s.p + o.n, i: s.i + o.i }), { p: 0, i: 0 })
      if (this.#used.p + p > r.p * 0.8 || this.#used.i + i > r.i * 0.8) { r.p = Math.ceil((r.p + p) * 1.7); r.i = Math.ceil((r.i + i) * 1.7); this.mesh.setGeometrySize(r.p, r.i) }
    }
    if (this.#live.size >= r.n) this.mesh.setInstanceCount(r.n *= 2)
    const form = this.mesh.addGeometry(g), id = this.mesh.addInstance(form)
    this.mesh.setMatrixAt(id, M.makeTranslation(x, 0, z))
    this.#used.p += p; this.#used.i += i; this.#live.set(form, { n: p, i })
    return form
  }
  drop(form: number) { this.mesh.deleteGeometry(form); this.#live.delete(form) }
}
const M = new THREE.Matrix4()

type Shown = { how: string; form: number; stones: number; wood: number }
export class ChangedGround {
  root = new THREE.Group()
  /** It counts up when something looks different, for the shadows. */
  changed = 0
  #changes: Changes
  #ground: Batch
  #stones: Batch
  #wood: Batch
  #shown = new Map<string, Shown>()
  #dirty = new Set<string>()
  #ponds = new Map<string, THREE.Mesh>()
  #at = [1e6, 0, 0]
  #land = -1
  #surface: () => THREE.Material

  /** ground: the material of the usual ground. surface: the water of the garden for a surface that stands higher. */
  constructor(changes: Changes, ground: THREE.MeshStandardMaterial, surface: () => THREE.Material) {
    this.#changes = changes; this.#surface = surface
    // A wet stone is darker and has a shine. Not under a roof.
    const rainy = { uniforms: { uWet: wet }, head: 'uniform float uWet;', normal: '{float k_=uWet*(1.-under(cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz,0.));diffuseColor.rgb*=1.-.42*k_;roughnessFactor*=1.-.55*k_;}' }
    const n = (FINE + 1) ** 2, stone = material({ map: image('grey_plaster_d'), normalMap: image('grey_plaster_n', false), vertexColors: true, roughness: 0.92 }, { ...rainy, vhead: 'attribute float aSinks;', vbody: 'transformed.y-=aSinks*smoothstep(.2,.8,uYear.y);' }), wood = material({ map: image('rough_wood_d'), normalMap: image('rough_wood_n', false), vertexColors: true, roughness: 0.9 }, rainy)
    stone.color.setRGB(3.4, 3.7, 4.9); wood.color.setRGB(5.6, 6.6, 8.3) // the pictures give only light and dark: the kind gives the colour
    this.#ground = new Batch(64, 24 * n, 24 * FINE * FINE * 6, earth(ground)); this.#stones = new Batch(64, 30_000, 120_000, stone); this.#wood = new Batch(32, 6000, 24_000, wood)
    this.#ground.mesh.renderOrder = 1 // as the usual ground
    this.#ground.mesh.castShadow = this.#stones.mesh.castShadow = this.#wood.mesh.castShadow = true
    this.root.add(this.#ground.mesh, this.#stones.mesh, this.#wood.mesh)
  }

  /** How wet the open ground is, 0 to 1: see damp() in ground.ts. */
  set wet(k: number) { wet.value = k }
  /** These squares look different now: they are drawn again in the next picture, all at once. */
  again(squares: readonly [number, number][]) { for (const [i, j] of squares) this.#dirty.add(tileKey(i, j)); this.#at[0] = 1e6 }

  /** land: the pieces of the land that are in the picture. moved: counts up when one comes, goes or gets another level. */
  update(camera: THREE.Camera, land: { all: Map<string, Loaded>; changed: number }, all = false) {
    const { x, y, z } = camera.position
    if (!this.#dirty.size && !this.#todo && land.changed === this.#land && Math.hypot(x - this.#at[0]!, y - this.#at[1]!, z - this.#at[2]!) < 1) return
    this.#at = [x, y, z]; this.#land = land.changed; this.#todo = false
    const wanted = new Map<string, { i: number; j: number; l: Loaded; every: number; d: number }>(), end = performance.now() + (all ? Infinity : 2.5)
    for (const l of land.all.values()) {
      const step = 1 << l.level, hole = step < NO_HOLE ? this.#changes.hole(l.i, l.j) : null
      if (!hole) continue
      for (let b = 0, q = 0; b < PER; b++) for (let a = 0; a < PER; a++, q++) if (hole[q]) {
        const i = l.i * PER + a, j = l.j * PER + b, d = Math.hypot((i + 0.5) * TILE - x, y - l.piece.heights[0]! / 1000, (j + 0.5) * TILE - z)
        wanted.set(tileKey(i, j), { i, j, l, every: LEVELS.find(o => d < o.far)!.every, d })
      }
    }
    for (const [k, s] of this.#shown) if (!wanted.has(k)) { this.#drop(s); this.#shown.delete(k); this.changed++ }
    /** How coarse the ground beside a square is, in fine points. */
    const beside = (i: number, j: number) => { const o = wanted.get(tileKey(i, j)); if (o) return o.every; const l = land.all.get(`${Math.floor(i / PER)},${Math.floor(j / PER)}`); return FINE / SIDE * (l ? 1 << l.level : 1) }
    for (const [k, o] of [...wanted].sort((a, b) => a[1].d - b[1].d)) {
      const { i, j, every } = o, sides = [beside(i + 1, j), beside(i - 1, j), beside(i, j + 1), beside(i, j - 1)].map(s => Math.max(s, every)), how = `${every},${sides}`, old = this.#shown.get(k), fresh = this.#dirty.has(k)
      if (old?.how === how && !fresh) continue
      if (old && !fresh && performance.now() > end) { this.#todo = true; continue } // it is there, only finer or coarser than it should be
      if (old) this.#drop(old)
      this.#shown.set(k, this.#make(this.#changes.tile(i, j), o.l, every, sides, how)); this.changed++
    }
    this.#dirty.clear()
  }
  #todo = false
  /** How many squares are in the picture. */
  get count() { return this.#shown.size }
  #make(t: Tile, l: Loaded, every: number, sides: number[], how: string): Shown {
    const x0 = t.i * TILE, z0 = t.j * TILE, stones: Rows = { p: [], n: [], c: [], uv: [], index: [], sinks: [] }, wood: Rows = { p: [], n: [], c: [], uv: [], index: [], sinks: [] }
    for (const o of t.laid) bedded(o, every, x0, z0, o.how === 'wood' ? wood : stones)
    if (every === 1) for (const o of t.bits) loose(o, x0, z0, stones); else if (every === 2) for (const o of t.bits) if (o.size > 0.025) loose(o, x0, z0, stones)
    const a = formOf(stones), b = formOf(wood)
    return { how, form: this.#ground.add(squareForm(t, l, every, sides), l.i * PIECE, l.j * PIECE), stones: a ? this.#stones.add(a, x0, z0) : -1, wood: b ? this.#wood.add(b, x0, z0) : -1 }
  }
  #drop(s: Shown) { this.#ground.drop(s.form); if (s.stones >= 0) this.#stones.drop(s.stones); if (s.wood >= 0) this.#wood.drop(s.wood) }

  /** The pool of one wall of earth. null takes it away. */
  pond(id: string, p: Pond | null) {
    const old = this.#ponds.get(id)
    if (old) { old.removeFromParent(); old.geometry.dispose(); this.#ponds.delete(id) }
    if (!p) return
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.position, 3)); g.setIndex(p.index); g.computeVertexNormals()
    const m = new THREE.Mesh(g, this.#surface()); m.layers.set(NO_MIRROR); m.renderOrder = 3 // after the water below it
    this.root.add(m); this.#ponds.set(id, m)
  }
}
/** A blade of grass leans to where the ground is open. */
export function lean(q: THREE.Quaternion, [x, z]: Pt) { const a = Math.hypot(x, z); if (a > 0.01) q.premultiply(Q.setFromAxisAngle(A.set(z / a, 0, -x / a), a)) }
const Q = new THREE.Quaternion(), A = new THREE.Vector3()
