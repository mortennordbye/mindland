import * as THREE from 'three'
import { CANON_KINDS } from '../shared/canon.ts'
import { depositsNear, lies, mostAt, offIt, RAWS, type Deposit, type Dug, type Lie, type RawName } from '../shared/deposits.ts'
import { ground, numbers } from '../shared/land.ts'
import { shapeOf, type Shape } from '../shared/shape.ts'
import { PIECE } from '../shared/terrain.ts'
import type { Bare } from './cover.ts'
import { image, material, NO_MIRROR } from './garden.ts'
import type { Loaded, Pieces } from './pieces.ts'
import { formOf } from './shapes.ts'

/**
 * How raw nature looks in the land: a patch that follows the ground and rises a little out of it, and loose pieces on it.
 * All that lies in one piece of the land is one mesh with one material, so it is one draw call, and one more for its shadow. A piece without any has no mesh.
 * Colour and size of what lies there come from shape.ts, as for every other kind, and the loose pieces have the forms of shapes.ts.
 */
const FAR = 130, LOOSE = 48, SHADE = 34 // metres from the camera: up to where a patch is drawn, its loose pieces, and its shadow
/** One number for each way to lie, for the shader. A loose piece has it plus 10. */
const LIES: Record<RawName, number> = { sand: 0, gravel: 1, shell: 2, salt: 3, chalk: 4, 'red ochre': 4, 'yellow ochre': 4, ash: 5, magnetite: 6, malachite: 7, bitumen: 8 }
const SHAPES = Object.fromEntries(RAWS.map(r => [r, shapeOf(CANON_KINDS.find(k => k.is === r)!)])) as Record<RawName, Shape>
/** How high it rises out of the ground in its middle, in metres. A person or an animal walks over it. */
const RISE: Record<Lie, number> = { bank: 0.07, scar: 0.16, vein: 0.3, crust: 0.03, bed: 0.1, seep: 0.05 }
/** In the ground a colour is duller than a clean piece of it in his paws: it is mixed with these. */
const EARTH: Partial<Record<RawName, number>> = { sand: 0xb9a37c, 'red ochre': 0x775039, 'yellow ochre': 0xb0803a, malachite: 0x1d6b4b, gravel: 0x85807a, chalk: 0xd6cbb2 }
const inLand = (what: RawName) => { const c = new THREE.Color().setHex(SHAPES[what].colour), e = EARTH[what]; return e === undefined ? c : c.lerp(new THREE.Color(e), 0.85) }
const ROCK = new THREE.Color(0x6f6a5d), C = new THREE.Color()

const EDGE = (at: number, soft: number, big = 0.5, small = 0.3) => `1.-smoothstep(${(at - soft).toFixed(3)},${(at + soft).toFixed(3)},e+(a-.5)*${big.toFixed(2)}+(b-.5)*${small.toFixed(2)}+f_*.12)`
const NOISE = `float r2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(r2(i),r2(i+vec2(1.,0.)),f.x),mix(r2(i+vec2(0.,1.)),r2(i+vec2(1.,1.)),f.x),f.y);}
float w2(vec2 p){return .55*n2(p)+.3*n2(p*2.1+7.)+.15*n2(p*4.3+3.);}
vec2 cells(vec2 p){vec2 i=floor(p),f=p-i;float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),o=vec2(r2(i+g),r2(i+g+57.)),d=g+.15+.7*o-f;float l=length(d);if(l<a){b=a;a=l;}else if(l<b)b=l;}return vec2(a,b-a);}`
/** aT: its colour, and how it lies. aQ: metres along it and down or across it, how near to its edge (1), and how much is left (1: all). */
function skin(): THREE.MeshStandardMaterial {
  const m = material({ transparent: true, roughness: 0.9 }, {
    uniforms: { uBed: { value: image('river_small_rocks_d') }, uRock: { value: image('grey_plaster_d') } },
    vhead: 'attribute vec4 aT,aQ;varying vec4 vT,vQ;varying vec3 vW;', vbody: 'vT=aT;vQ=aQ;vW=(modelMatrix*vec4(position,1.)).xyz;',
    // Far away the ground is drawn with fewer points, so the patch comes a little nearer to the eye, or hills of the ground would show through it.
    vend: `{float far_=length(mvPosition.xyz);vec4 near_=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.8,.015+.011*far_)/max(far_,.1)),1.);gl_Position.z=near_.z/near_.w*gl_Position.w;}`,
    head: `varying vec4 vT,vQ;varying vec3 vW;uniform sampler2D uBed,uRock;float rough_=.92,bump_=0.;${NOISE}`,
    body: `{float lie=floor(mod(vT.w,10.)),up=fract(vT.w),e=vQ.z,left=vQ.w;bool loose=vT.w>9.5;vec2 q=vQ.xy;vec3 c=vT.rgb,N=inverseTransformDirection(normalize(vNormal),viewMatrix);
      float px=length(fwidth(q)),fine=smoothstep(.09,.015,px),mid=smoothstep(.5,.1,px),a=w2(q*1.1),b=w2(q*3.7+11.),g=n2(q*38.)-.5,grain=r2(floor(q*110.))-.5;vec3 k=c,p=vW*.55;
      vec3 rock=abs(N.y)>.6?texture2D(uRock,p.xz).rgb:abs(N.x)>abs(N.z)?texture2D(uRock,p.zy).rgb:texture2D(uRock,p.xy).rgb;float tone=dot(rock,vec3(.333))*3.2;
      float f_=(n2(q*13.)-.5)*smoothstep(.2,.05,px),edge=${EDGE(0.84, 0.05)};
      if(lie<.5){ // sand: soft waves, and dark where it is wet
        float wave=sin((q.y+.25*sin(q.x*1.3+a*4.))*24.+b*5.)*mid*smoothstep(.2,.6,a);k=c*(.86+.22*a+.05*wave+.22*fine*g+.3*fine*grain);k*=mix(.52,1.,smoothstep(-.5,-.24,vW.y+.12*(a-.5)));bump_=.007*wave+.003*g*fine;edge=${EDGE(0.8, 0.13)};rough_=mix(.45,.95,smoothstep(-.5,-.24,vW.y));
      }else if(lie<1.5){ // gravel
        vec3 bed=texture2D(uBed,vW.xz*.55).rgb,small=texture2D(uBed,vW.zx*1.3+.3).rgb;float one=n2(q*21.),l=dot(mix(bed,small,.45),vec3(.33));
        k=mix(vec3(l)*vec3(1.04,1.,.95),mix(bed,small,.4),.45)*(.95+.5*one)*1.55;k*=mix(.5,1.,smoothstep(-.5,-.24,vW.y));bump_=.10*l*mid+.012*one*fine;edge=${EDGE(0.82, 0.06, 0.5, 0.5)};rough_=mix(.4,.92,smoothstep(-.5,-.24,vW.y));
        if(loose){k=c*tone*(.75+.5*n2(q*3.));bump_=0.;}
      }else if(lie<2.5){ // shells in pale mud and sand
        vec2 s=cells(q*13.);float bit=smoothstep(.36,.2,s.x+.25*n2(q*4.))*mid;k=mix(vec3(.30,.24,.16)*(.75+.5*a+.3*g*fine),c*(.75+.35*n2(q*30.)),clamp(bit*.9+.22*(1.-mid),0.,1.));k*=mix(.6,1.,smoothstep(-.5,-.24,vW.y));bump_=.02*bit;rough_=.6;
        if(loose){float r=length(q);k=mix(c*1.05,vec3(.30,.25,.19),.55*smoothstep(.2,.9,.5+.5*sin(r*95.))*smoothstep(0.,.06,r))*(.8+.3*b);bump_=0.;rough_=.35;}
      }else if(lie<3.5){ // salt: a white crust with cracks, and grey mud at its edge
        vec2 s=cells(q*1.9+.35*vec2(a,b));float crack=1.-smoothstep(.015,.09,s.y),rim=smoothstep(.22,.06,s.y)*(1.-crack);float white=smoothstep(.95,.35,e+(a-.5)*.9+(b-.5)*.5)*left;
        vec3 mud=vec3(.27,.225,.165)*(.8+.4*b);k=mix(mud,c*(.92+.14*b+.1*grain*fine),clamp(white*(1.-.45*crack*mid)+.2*rim*white,0.,1.));bump_=.003*b*mid+.003*g*fine;rough_=mix(.9,.62,white);edge=${EDGE(0.88, 0.1)};
        if(loose){k=c*(1.+.25*(b-.5));bump_=0.;rough_=.45;}
      }else if(lie<4.5){ // earth of one colour in a slope, in layers
        float h=vW.y*5.+1.6*(a-.5)+.35*sin(q.x*1.1),lay=n2(vec2(h*2.3,q.x*.22)),line=n2(vec2(h*7.,q.x*.6+4.));float pure=smoothstep(1.05,.45,e+(b-.5)*.7)*mix(.35,1.,left);
        vec3 host=vec3(.215,.15,.095)*(.6+.55*tone);edge=1.-smoothstep(.80,.88,e+(a-.5)*.45+(lay-.5)*.38+(line-.5)*.16+(b-.5)*.2+f_*.12);k=mix(host,c*(.62+.42*tone)*(.62+.5*lay+.26*line),clamp(pure*(.45+.75*smoothstep(.25,.5,lay)),0.,1.));k*=.9+.25*g*fine;bump_=.03*lay*mid+.01*line*mid+.004*g*fine;rough_=.97;
        float lip=smoothstep(.52,.75,up)*smoothstep(.55,.82,e+(a-.5)*.5+(b-.5)*.3);k=mix(k,vec3(.055,.038,.022)*(.7+.8*b),.85*lip); // under the edge of the grass it is dark
        if(loose){k=c*(.7+.4*tone)*(.82+.36*b);bump_=0.;}
      }else if(lie<5.5){ // ash of an old fire
        float d=smoothstep(.45,.85,e+(b-.5)*.7),coal=smoothstep(.70,.78,n2(q*19.+a*3.));k=c*1.25*(.8+.35*a+.2*g*fine);k=mix(k,vec3(.024,.02,.017)*(.7+b),clamp(d*.92+coal*.75*mid,0.,1.));bump_=.02*b;rough_=1.;edge=${EDGE(0.86, 0.09)};
        if(loose){vec2 s=cells(q*vec2(7.,16.));k=vec3(.026,.022,.019)*(.6+.9*smoothstep(.02,.16,s.y))+vec3(.05)*smoothstep(.72,.8,b);bump_=.02*smoothstep(0.,.15,s.y);rough_=.75;}
      }else if(lie<7.5){ // ore in the rock of a hill
        bool green=lie>6.5;vec3 at=vW*1.;vec2 v=vec2(q.x+.55*sin(q.y*1.7+a*3.),q.y+.4*sin(q.x*1.2))+at.y*.8;float t=abs(w2(v*vec2(.7,1.7)+3.)-.5),t2=abs(w2(v*vec2(1.7,3.6)+17.)-.5),w=green?.030:.055,vein=max(smoothstep(w,w*.45,t),.85*smoothstep(.022,.008,t2))*smoothstep(1.,.6,e);
        vec3 host=mix(vec3(.20,.19,.165),rock*.62,.75)*(.62+.7*b);float stain=smoothstep(w*3.4,w,t)*smoothstep(1.,.5,e)*(.35+.65*left);vein*=left;
        if(green){float ring=.5+.5*sin(t*420.+b*5.);host=mix(host,vec3(.13,.20,.14)*(.6+.8*b),stain*.55);k=mix(host,c*mix(.55,1.35,ring*.55+.45*n2(q*23.)),vein);rough_=mix(.95,.5,vein);}
        else{host=mix(host,vec3(.17,.092,.05)*(.6+.8*b),stain*.5);k=mix(host,vec3(.022,.023,.027)*(1.+2.*smoothstep(.25,.5,grain)*fine),vein);rough_=mix(.95,.36,vein);}
        bump_=.006*vein*mid+.03*b*mid+.004*tone*fine;edge=${EDGE(0.84, 0.05)};if(loose)bump_*=.3;
      }else{ // bitumen: it runs down, black and glossy, and it gets dull and wrinkled where it is old
        float run=e+(a-.5)*.75+.12*sin(q.y*6.+a*5.),old=smoothstep(.35,.75,n2(q*1.6+30.)),fold=sin(q.x*17.+4.*a+3.*sin(q.y*2.6));k=vec3(.013,.011,.010)*(1.+.8*old);float rim_=smoothstep(.70,.78,run+f_*.12);k=mix(k,vec3(.075,.05,.032)*(.6+.8*b),rim_);bump_=.006*fold*old*mid;rough_=mix(mix(.12,.45,old),.95,rim_);edge=1.-smoothstep(.84,.92,run+f_*.2);
      }
      diffuseColor=vec4(k,loose?1.:edge*(1.-smoothstep(${(FAR - 25).toFixed(1)},${(FAR - 4).toFixed(1)},vFogDepth)));if(diffuseColor.a<.02)discard;}`,
    normal: `{vec3 dx_=dFdx(vViewPosition),dy_=dFdy(vViewPosition),r1_=cross(dy_,normal),r2_=cross(normal,dx_);float det_=dot(dx_,r1_),lie_=mod(vT.w,10.);vec3 face_=normalize(cross(dx_,dy_));if(vT.w>9.5&&(lie_<2.||lie_>=3.))normal=normalize(mix(normal,face_,lie_<2.?.25:.8));else if(lie_>=6.&&lie_<8.)normal=normalize(mix(normal,face_,.45));normal=normalize(abs(det_)*normal+sign(det_)*(dFdx(bump_)*r1_+dFdy(bump_)*r2_));}`,
  })
  const first = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => { first(s, r); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough_;') }
  return m
}

/** Half of a mussel: a shallow cup with its point at one end. */
function cup(): THREE.BufferGeometry {
  const p: number[] = [], index: number[] = [], N = 9, M = 3
  for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, r = j / M, w = r * (0.5 + 0.06 * Math.cos(a)); p.push(Math.cos(a) * w - 0.12 * (1 - r), 0.17 * (1 - r * r), Math.sin(a) * w * 0.66) }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + ((i + 1) % N); index.push(a, b, a + N, b, b + N, a + N) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index)
  return g
}
/** What is left of a burnt tree: a low trunk, open and broken at the top. */
function stump(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.27, 0.4, 1, 20, 5), p = g.attributes.position!
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i) + 0.5, k = 1 + 0.13 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7), foot = 1 + 0.5 * (1 - y) ** 4 * (0.6 + 0.6 * Math.sin(a * 5)); p.setXYZ(i, p.getX(i) * k * foot, y * (Math.hypot(p.getX(i), p.getZ(i)) < 0.05 ? 0.42 : 0.58 + 0.14 * Math.sin(a + 0.6) + (y > 0.9 ? 0.05 * Math.sin(a * 5) + 0.05 * Math.sin(a * 8 + 1) : 0)), p.getZ(i) * k * foot) }
  g.deleteAttribute('uv'); g.deleteAttribute('normal')
  return g
}

type Out = { p: number[]; t: number[]; q: number[]; index: number[] }
const wavy = (x: number, z: number, s: number) => 0.5 * Math.sin(x * 1.9 + s) * Math.cos(z * 2.3 - s) + 0.3 * Math.sin(x * 4.1 - z * 3.2 + s) + 0.2 * Math.sin(z * 7.3 + x * 5.1)
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q2 = new THREE.Quaternion()
const facing = (x: number, z: number, e = 0.5) => N.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize()

/** Where a point of the patch is. u along it and v across it, both from -1 to 1. */
function onIt(d: Deposit, u: number, v: number, to: THREE.Vector3): THREE.Vector3 {
  const a = (u * d.long) / 2, b = (v * d.wide) / 2, x = d.at[0] + a * d.way[0] - b * d.way[1], z = d.at[1] + a * d.way[1] + b * d.way[0], e = Math.sqrt(u * u + v * v), k = Math.max(0, 1 - e * e), rough = d.lie === 'vein' ? 0.75 : d.lie === 'scar' ? 0.6 : 0.3
  const up = RISE[d.lie] * (k ** 0.7) * (1 - rough + 2 * rough * (d.lie === 'vein' ? Math.round(3 * (0.5 + 0.5 * wavy(x * 1.5, z * 1.5, d.n * 9))) / 3 : 0.5 + 0.5 * wavy(x, z, d.n * 9))) + 0.004, n = facing(x, z)
  return to.set(x, ground(x, z), z).addScaledVector(n, up)
}
function patch(o: Out, d: Deposit, ox: number, oz: number, left: number) {
  const nu = Math.ceil(d.long * 4.4), nv = Math.ceil(d.wide * 4.4), first = o.p.length / 3
  C.copy(inLand(d.what))
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = ((i / nu) * 2 - 1) * 1.12, v = ((j / nv) * 2 - 1) * 1.12, w = onIt(d, u, v, V)
    o.p.push(w.x - ox, w.y, w.z - oz); o.t.push(C.r, C.g, C.b, LIES[d.what] + 0.05 + 0.9 * Math.min(1, Math.max(0, (v + 1.12) / 2.24))); o.q.push((u * d.long) / 2 + d.n * 40, (v * d.wide) / 2 + d.n * 23, Math.sqrt(u * u + v * v), left)
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1; o.index.push(a, c, b, b, c, c + 1) }
}
const own = new Map<string, THREE.BufferGeometry>(), form = (name: 'cup' | 'stump', make: () => THREE.BufferGeometry) => { let g = own.get(name); if (!g) own.set(name, g = make()); return g }
/** Puts one loose piece into the mesh. size: metres. sink: how much of it is in the ground. edge: 1 is broken, 0 is round. */
function put(o: Out, g: THREE.BufferGeometry, d: Deposit, ox: number, oz: number, at: THREE.Vector3, size: V3, turn: number, tilt: number, sink: number, colour: THREE.Color, edge: number, left: number) {
  const a = g.attributes.position as THREE.BufferAttribute, b = g.attributes.aSharp as THREE.BufferAttribute | undefined, first = o.p.length / 3
  Q.setFromUnitVectors(UP, facing(at.x, at.z)).multiply(Q2.setFromEuler(E.set(tilt * Math.sin(turn * 7), turn, tilt * Math.cos(turn * 5))))
  M4.compose(P.set(at.x - ox, at.y - sink * size[1], at.z - oz), Q, S.set(...size))
  for (let i = 0; i < a.count; i++) {
    V.fromBufferAttribute(a, i); if (b) V.lerp(N.fromBufferAttribute(b, i), edge)
    const u = V.x * size[0], v = V.z * size[2], h = V.y * size[1]
    V.applyMatrix4(M4); o.p.push(V.x, V.y, V.z); o.t.push(colour.r, colour.g, colour.b, LIES[d.what] + 10.5); o.q.push(u + (d.what === 'shell' ? 0.45 * size[0] : turn * 9), v + h * 0.8, 0.3, left)
  }
  for (const i of g.index!.array) o.index.push(first + i)
}
type V3 = [number, number, number]
/** The loose pieces. Fewer lie there when he took some. */
function loose(o: Out, d: Deposit, ox: number, oz: number, left: number) {
  const { rnd, rr } = numbers(1 + Math.floor(d.n * 2e9)), own = inLand(d.what), at = new THREE.Vector3(), c = new THREE.Color(), downhill = d.lie === 'scar' || d.lie === 'vein' ? Math.sign(d.down[0] * -d.way[1] + d.down[1] * d.way[0]) || 1 : 0
  const spot = (most: number, low = 0) => { const a = rnd() * 6.283, r = most * Math.sqrt(rnd()); return onIt(d, Math.cos(a) * r, downhill && low ? downhill * (low + (1.35 - low) * rnd()) : Math.sin(a) * r, at) }
  const some = (n: number) => Math.round(n * left), tone = (from: THREE.Color, k: number) => c.copy(from).multiplyScalar(1 - k + 2 * k * rnd()), lump = (k: 1 | 2) => formOf('lump', k)
  const stones = (n: number, small: number, large: number, colour: THREE.Color, low = 0, edge = 0.8, sink = 0.4, most = 0.95) => { for (let i = 0; i < n; i++) { const w = small + (large - small) * rnd() ** 3, p = spot(most, low), col = tone(colour, 0.22); put(o, lump(w > 0.13 ? 1 : 2), d, ox, oz, p, [w * rr(0.85, 1.25), w * rr(0.7, 1), w * rr(0.8, 1.1)], rnd() * 6.283, 0.35, sink, col, edge, left) } }
  if (d.what === 'sand') stones(9, 0.04, 0.12, ROCK, 0, 0.1, 0.45)
  else if (d.what === 'gravel') { const warm = new THREE.Color(0x75624a); stones(some(210), 0.04, 0.2, own, 0, 0.1, 0.4, 0.93); stones(some(110), 0.04, 0.15, warm, 0, 0.1, 0.4, 0.98) }
  else if (d.what === 'shell') for (let i = 0; i < some(85); i++) { const w = rr(0.055, 0.115), p = spot(0.95); put(o, form('cup', cup), d, ox, oz, p, [w, w * (rnd() < 0.3 ? -1 : 1), w], rnd() * 6.283, 0.55, rnd() < 0.3 ? 0.9 : 0.05, tone(own, 0.2), 0, left) }
  else if (d.what === 'salt') stones(some(34), 0.03, 0.13, own, 0, 1, 0.3, 0.7)
  else if (d.lie === 'scar') { stones(some(26), 0.05, 0.3, own, 0.55, 0.9, 0.35); stones(some(12), 0.05, 0.16, own, 0, 0.9, 0.4, 0.7) }
  else if (d.what === 'ash') {
    const wood = c.setHex(0x1c1815).clone(), k = rr(0.85, 1.15)
    put(o, form('stump', stump), d, ox, oz, onIt(d, 0.25, -0.2, at), [k, k, k], rnd() * 6, 0.12, 0.06, wood, 0, left)
    for (let i = 0; i < 9; i++) { const l = rr(0.35, 1.25); put(o, formOf('rod', 1), d, ox, oz, spot(1), [l, l * rr(0.5, 0.9), l * rr(0.5, 0.9)], rnd() * 6.283, 0.12, 0.25, wood, 0.25, left) }
    stones(16, 0.03, 0.09, wood, 0, 1, 0.3)
  } else if (d.lie === 'vein') { stones(5, 0.45, 0.85, ROCK, 0, 0.9, 0.5, 0.75); stones(8, 0.12, 0.35, ROCK, 0.5, 0.9, 0.35); stones(some(12), 0.06, 0.2, own, 0.4, 0.95, 0.3) }
  else if (d.what === 'bitumen') stones(some(9), 0.05, 0.2, own, 0, 0.1, 0.5, 0.7)
}

type Shown = { mesh: THREE.Mesh; key: string; patches: number; all: Deposit[] }
export class Deposits {
  root = new THREE.Group()
  /** It counts up when a mesh comes or goes: the shadows are then drawn again. */
  changed = 0
  #skin = skin()
  #sets = new Map<string, Shown>()
  #none = new Map<string, Loaded>()
  #at = new THREE.Vector3(1e6, 0, 0)
  #seen = -1
  #dug: Dug | undefined
  #then = 0
  #near: Deposit[] = []

  #make(l: Loaded, all: Deposit[], share: number[]): Shown {
    const o: Out = { p: [], t: [], q: [], index: [] }, ox = l.i * PIECE, oz = l.j * PIECE
    all.forEach((d, n) => patch(o, d, ox, oz, share[n]!))
    const patches = o.index.length
    all.forEach((d, n) => loose(o, d, ox, oz, share[n]!))
    const g = new THREE.BufferGeometry(), four = (a: number[]) => new THREE.Float32BufferAttribute(a, 4)
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('aT', four(o.t)); g.setAttribute('aQ', four(o.q)); g.setIndex(o.index); g.computeVertexNormals(); g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, this.#skin)
    mesh.position.set(ox, 0, oz); mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.layers.set(NO_MIRROR) // before the water, which is clear too
    return { mesh, key: share.join(), patches, all }
  }
  #drop(s: Shown) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); this.changed++ }
  /** all: everything at once, for a picture that must be right. */
  update(dug: Dug, now: number, camera: THREE.Camera, land: Pieces, all = false) {
    const { x, y, z } = camera.position
    if (!all && Math.hypot(x - this.#at.x, y - this.#at.y, z - this.#at.z) < 4 && land.changed === this.#seen && dug === this.#dug && now - this.#then < 60_000) return
    const want = new Set<string>()
    let made = 0, later = false
    for (const l of land.near(x, z, FAR)) {
      if (this.#none.get(l.key) === l) continue
      const list = this.#sets.get(l.key)?.all ?? depositsNear([l.x, l.z], PIECE * 0.71).filter(d => d.id.startsWith(`${l.key}:`))
      if (!list.length) { this.#none.set(l.key, l); continue }
      want.add(l.key)
      const share = list.map(d => Math.round((lies(d, dug, now) / mostAt(d)) * 8) / 8), had = this.#sets.get(l.key)
      if (had?.key === share.join()) continue
      if (made && !all) { later = true; continue } // one in each frame
      if (had) this.#drop(had)
      const s = this.#make(l, list, share); this.#sets.set(l.key, s); this.root.add(s.mesh); this.changed++; made++
    }
    for (const [key, s] of this.#sets) {
      if (!want.has(key)) { this.#drop(s); this.#sets.delete(key); continue }
      const b = s.mesh.geometry.boundingSphere!, d = Math.max(0, Math.hypot(b.center.x + s.mesh.position.x - x, b.center.y - y, b.center.z + s.mesh.position.z - z) - b.radius)
      s.mesh.visible = d < FAR; s.mesh.castShadow = d < SHADE; s.mesh.geometry.setDrawRange(0, d < LOOSE ? Infinity : s.patches)
    }
    for (const [key, l] of this.#none) if (land.all.get(key) !== l) this.#none.delete(key)
    this.#near = [...this.#sets.values()].flatMap(s => s.all)
    if (later) return
    this.#at.copy(camera.position); this.#seen = land.changed; this.#dug = dug; this.#then = now
  }
  #bare: { of: Bare; ids: string; all: Bare } | null = null
  /** No grass grows on them. his: where none grows for other reasons. */
  clear(his: Bare): Bare {
    const { x, z } = this.#at, near = this.#near.filter(d => Math.hypot(d.at[0] - x, d.at[1] - z) < 75), ids = near.map(d => d.id).sort().join()
    if (this.#bare?.of === his && this.#bare.ids === ids) return this.#bare.all
    const all: Bare = {
      key: `${his.key}|${ids}`, where: `${his.where}|${ids}`, near: [...his.near, ...near.map(d => ({ x: d.at[0], z: d.at[1], r: d.long / 2 }))],
      at: (x, z) => his.at(x, z) || near.some(d => Math.abs(d.at[0] - x) < 5 && Math.abs(d.at[1] - z) < 5 && offIt(d, x, z) === 0 && (d.lie !== 'scar' || Math.sin(x * 23.1 + z * 41.7) < 0.985)), // a few blades stand in a slope
    }
    this.#bare = { of: his, ids, all }
    return all
  }
}
