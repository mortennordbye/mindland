import * as THREE from 'three'
import { CANON_KINDS } from '../shared/canon.ts'
import { HOUR } from '../shared/clock.ts'
import { depositsNear, lies, mostAt, offIt, RAWS, type Deposit, type Dug, type Lie, type RawName } from '../shared/deposits.ts'
import { ground, numbers } from '../shared/land.ts'
import { wetness, type Since } from '../shared/seasons.ts'
import { washesIn } from '../shared/washed.ts'
import { fineOf, lobe, RISE, upOf, wavy } from '../shared/outcrops.ts'
import { shapeOf, type Shape } from '../shared/shape.ts'
import { openedLand, PIECE, terrain } from '../shared/terrain.ts'
import type { Bare } from './cover.ts'
import { image, material, NO_MIRROR } from './air.ts'
import type { Loaded, Pieces } from './pieces.ts'
import { formOf } from './shapes.ts'

/**
 * How raw nature looks in the land: a patch that follows the ground and rises a little out of it, and loose pieces on it.
 * All that lies in one piece of the land is one mesh with one material, so it is one draw call, and one more for its shadow. A piece without any has no mesh.
 * Colour and size of what lies there come from shape.ts, as for every other kind, and the loose pieces have the forms of shapes.ts.
 */
const FAR = 130, LOOSE = 48, SHADE = 40 // metres from the camera: up to where a patch is drawn, its loose pieces, and its shadow
/** One number for each way to lie, for the shader. A loose piece has it plus 10. TURF: grass on the edge of a cut, and BLADE one blade of it. */
const TURF = 9.01, BLADE = 9.4
const LIES: Record<RawName, number> = { sand: 0, gravel: 1, shell: 2, salt: 3, chalk: 4, 'red ochre': 4, 'yellow ochre': 4, ash: 5, magnetite: 6, malachite: 7, bitumen: 8 }
const SHAPES = Object.fromEntries(RAWS.map(r => [r, shapeOf(CANON_KINDS.find(k => k.is === r)!)])) as Record<RawName, Shape>
/** In the ground a colour is duller than a clean piece of it in his paws: it is mixed with these. */
const EARTH: Partial<Record<RawName, number>> = { sand: 0xb9a37c, 'red ochre': 0x775039, 'yellow ochre': 0xb0803a, malachite: 0x1d6b4b, gravel: 0xa39d92, chalk: 0xd6cbb2 }
const inLand = (what: RawName, dull = 0.85) => { const c = new THREE.Color().setHex(SHAPES[what].colour), e = EARTH[what]; return e === undefined ? c : c.lerp(new THREE.Color(e), dull) }
const ROCK = new THREE.Color(0x6f6a5d), C = new THREE.Color()

const EDGE = (at: number, soft: number, big = 0.5, small = 0.3) => `1.-smoothstep(${(at - soft).toFixed(3)},${(at + soft).toFixed(3)},e+(a-.5)*${big.toFixed(2)}+(b-.5)*${small.toFixed(2)}+f_*.12)`
const NOISE = `float r2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(r2(i),r2(i+vec2(1.,0.)),f.x),mix(r2(i+vec2(0.,1.)),r2(i+vec2(1.,1.)),f.x),f.y);}
float w2(vec2 p){return .55*n2(p)+.3*n2(p*2.1+7.)+.15*n2(p*4.3+3.);}
vec2 cells(vec2 p){vec2 i=floor(p),f=p-i;float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),o=vec2(r2(i+g),r2(i+g+57.)),d=g+.15+.7*o-f;float l=length(d);if(l<a){b=a;a=l;}else if(l<b)b=l;}return vec2(a,b-a);}
float oct(vec2 p,float f,float px){return (n2(p*f+f)-.5)*smoothstep(.4,.14,px*f);}
float dome(float d,float r){return sqrt(max(0.,1.-d*d/(r*r)));}`
/** aT: its colour, and how it lies. aQ: metres along it and down or across it, how near to its edge (1), and how much is left (1: all). */
function skin(wet: THREE.IUniform<number>): THREE.MeshStandardMaterial {
  const m = material({ transparent: true, roughness: 0.9 }, {
    uniforms: { uWet: wet, uGrass: { value: image('leafy_grass_d') }, uBed: { value: image('river_small_rocks_d') }, uRock: { value: image('grey_plaster_d') } },
    vhead: 'attribute vec4 aT,aQ;varying vec4 vT,vQ;varying vec3 vW;', vbody: 'vT=aT;vQ=aQ;vW=(modelMatrix*vec4(position,1.)).xyz;',
    // Far away the ground is drawn with fewer points, so the patch comes a little nearer to the eye, or hills of the ground would show through it.
    vend: `{float far_=length(mvPosition.xyz);vec4 near_=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.8,.015+.011*far_)/max(far_,.1)),1.);gl_Position.z=near_.z/near_.w*gl_Position.w;}`,
    head: `varying vec4 vT,vQ;varying vec3 vW;uniform sampler2D uBed,uRock,uGrass;uniform float uWet;float rough_=.92,bump_=0.;${NOISE}`,
    body: `{float lie=floor(mod(vT.w,10.)),up=fract(vT.w),e=vQ.z,left=vQ.w;bool loose=vT.w>9.5;vec2 q=vQ.xy;vec3 c=vT.rgb,N=inverseTransformDirection(normalize(vNormal),viewMatrix);
      float px=length(fwidth(q)),fine=smoothstep(.09,.015,px),mid=smoothstep(.5,.1,px),a=w2(q*1.1),b=w2(q*3.7+11.),g=n2(q*38.)-.5,near=smoothstep(.005,.0018,px);
      // From near a picture has too few dots and a grain is a square: there the small detail is noise, and each part of it is only there when it is wider than some dots of the screen.
      float dust=oct(q,55.,px)+.7*oct(q,140.,px)+.5*oct(q,330.,px)+.35*oct(q,760.,px),grain=mix(r2(floor(q*110.))-.5,.8*dust,near);vec3 k=c,p=vW*.55;
      vec3 rock=abs(N.y)>.6?texture2D(uRock,p.xz).rgb:abs(N.x)>abs(N.z)?texture2D(uRock,p.zy).rgb:texture2D(uRock,p.xy).rgb;float tone=dot(rock,vec3(.333))*3.2,rise=tone*fine*(1.-near);
      float f_=(n2(q*13.)-.5)*smoothstep(.2,.05,px),edge=${EDGE(0.84, 0.05)};
      if(lie<.5){ // sand: soft waves, and dark where it is wet
        float wave=sin((q.y+.25*sin(q.x*1.3+a*4.))*24.+b*5.)*mid*smoothstep(.2,.6,a);k=c*(.86+.22*a+.05*wave+.22*fine*g+.3*fine*grain);k*=mix(.52,1.,smoothstep(-.5,-.24,vW.y+.12*(a-.5)));k*=1.+near*(.6*smoothstep(.05,.4,oct(q,420.,px)+.6*oct(q,800.,px))-.5*smoothstep(.08,.4,oct(q+3.,300.,px))-.08);bump_=.007*wave+.003*g*fine+.0012*dust*near;edge=${EDGE(0.8, 0.13)};rough_=mix(.45,.95,smoothstep(-.5,-.24,vW.y));
      }else if(lie<1.5){ // gravel
        vec3 bed=texture2D(uBed,vW.xz*.55).rgb,small=texture2D(uBed,vW.zx*1.3+.3).rgb;float one=n2(q*21.),l=dot(mix(bed,small,.45),vec3(.33));
        k=mix(vec3(l)*vec3(1.04,1.,.95),mix(bed,small,.4),.45)*(1.1+.6*one)*1.7;vec2 s=cells(q*24.+.3*vec2(b,a)),t=cells(q*61.);float close=smoothstep(.013,.004,px),pebble=max(dome(s.x,.62),.45*dome(t.x,.6));k=mix(k,(vec3(.30,.285,.26)+.5*k)*(.38+.75*pebble)*(.8+.5*n2(floor(q*24.)*3.1))*(1.+.5*dust),close*.85);k*=mix(.5,1.,smoothstep(-.5,-.24,vW.y));bump_=.10*l*mid*(1.-close)+.012*one*fine+close*(.011*pebble+.0008*dust);edge=${EDGE(0.82, 0.06, 0.5, 0.5)};rough_=mix(.4,.92,smoothstep(-.5,-.24,vW.y));
        if(loose){k=c*tone*(1.1+.5*n2(q*3.));bump_=0.;}
      }else if(lie<2.5){ // shells in pale mud and sand
        vec2 s=cells(q*13.);float bit=smoothstep(.36,.2,s.x+.25*n2(q*4.))*mid;k=mix(vec3(.30,.24,.16)*(.75+.5*a+.3*g*fine),c*(.75+.35*n2(q*30.)),clamp(bit*.9+.22*(1.-mid),0.,1.));k*=mix(.6,1.,smoothstep(-.5,-.24,vW.y));k*=1.+.3*near*dust;bump_=.02*bit*(1.-.6*near)+.0012*near*dust;rough_=mix(.6,.85,near*(1.-bit));
        if(loose){float r=length(q);k=mix(c*1.05,vec3(.30,.25,.19),.55*smoothstep(.2,.9,.5+.5*sin(r*95.))*smoothstep(0.,.06,r))*(.8+.3*b);bump_=0.;rough_=.35;}
      }else if(lie<3.5){ // salt: a white crust with cracks, and grey mud at its edge
        vec2 s=cells(q*1.9+.35*vec2(a,b));float crack=1.-smoothstep(.015,.09,s.y),rim=smoothstep(.22,.06,s.y)*(1.-crack);float white=smoothstep(.95,.35,e+(a-.5)*.9+(b-.5)*.5)*left;
        vec3 mud=vec3(.27,.225,.165)*(.8+.4*b);k=mix(mud,c*(.92+.14*b+.1*grain*fine),clamp(white*(1.-.45*crack*mid)+.2*rim*white,0.,1.));k*=1.+.16*near*dust;bump_=.003*b*mid+.003*g*fine+.0011*near*dust;rough_=mix(.9,.62,white)-.2*near*white*smoothstep(.15,.5,dust);edge=${EDGE(0.88, 0.1)};
        if(loose){k=c*(1.+.25*(b-.5)+.3*near*dust);bump_=.0008*near*dust;rough_=.5-.25*near*dust;}
      }else if(lie<4.5){ // a cut in a slope: layers that one sees from the side, and what fell down before it. up: 1 at the top of the wall, .4 at its foot, less in what fell down
        float wall=smoothstep(.36,.44,up),wx=length(fwidth(vW)),flat_=1.-smoothstep(.005,.0018,wx)*smoothstep(1.35,1.9,px/wx),h=vW.y+.10*(w2(vec2(q.x*.7,3.))-.5)+.02*(b-.5),lay=n2(vec2(h*9.,q.x*.15)),thin=n2(vec2(h*31.,q.x*.5+4.)),rill=n2(vec2(q.x*7.,h*1.2)),pit=smoothstep(.26,.14,cells(vec2(q.x*8.,h*12.)+.5*b).x)*smoothstep(.62,.78,n2(vec2(q.x*2.3,h*4.)));
        vec3 host=vec3(.17,.118,.075)*(.6+.55*tone),pure=c*(.62+.4*tone)*(.70+.55*lay)*(.84+.32*thin);
        vec3 side=mix(pure,host,.75*smoothstep(.62,.80,lay)*(.4+.6*thin)+.55*(1.-left));side*=(.80+.36*rill)*(1.-.3*pit);side=mix(side,vec3(.052,.036,.022)*(.7+.9*b),smoothstep(.84,.93,up+.10*(b-.5)));side*=mix(.62,1.,smoothstep(.38,.52,up));
        vec2 qq=q+.05*vec2(n2(q*9.),n2(q*9.+5.));float big_=cells(qq*9.).x,small_=cells(qq*19.).x,crumb=mix(.3,min(big_,1.25*small_),flat_);vec3 low=mix(pure,host,clamp(.30+.5*smoothstep(.30,.02,up)+.5*(a-.5),0.,1.))*(1.08-.38*smoothstep(.15,.6,crumb)*mid);
        k=mix(low,side,wall);k*=(.92+.2*g*fine)*(1.+.34*near*dust);bump_=mix(mix(.022*(1.-crumb),max(.020*dome(big_,.5+.2*b),.010*dome(small_,.55))*flat_,near)*mid,(.022*lay+.010*thin+.012*rill-.02*pit)*mid*(1.-.85*near),wall)+.003*g*fine+.0016*near*dust;rough_=.97;
        edge=mix(1.-smoothstep(-.05,.05,crumb-1.35*(1.-e)-.5*(a-.5)+.1),1.-smoothstep(.93,.99,e),wall);
        if(loose){k=mix(c*(.62+.4*tone),host,.35*step(.72,r2(floor(q*.7))))*(.8+.4*b)*(1.+.34*near*dust);bump_=.0012*near*dust;}
      }else if(lie<5.5){ // ash of an old fire
        float d=smoothstep(.45,.85,e+(b-.5)*.7),coal=smoothstep(.70,.78,n2(q*19.+a*3.));k=c*1.25*(.8+.35*a+.2*g*fine);k=mix(k,vec3(.024,.02,.017)*(.7+b),clamp(d*.92+coal*.75*mid,0.,1.));k*=1.+.4*near*dust;bump_=.02*b+.0012*near*dust;rough_=1.;edge=${EDGE(0.86, 0.09)};
        if(loose){vec2 s=cells(q*vec2(7.,16.));k=vec3(.026,.022,.019)*(.6+.9*smoothstep(.02,.16,s.y))+vec3(.05)*smoothstep(.72,.8,b);bump_=.02*smoothstep(0.,.15,s.y);rough_=.75;}
      }else if(lie<7.5){ // ore in the rock of a hill
        bool green=lie>6.5;vec3 at=vW*1.;vec2 v=vec2(q.x+.55*sin(q.y*1.7+a*3.),q.y+.4*sin(q.x*1.2))+at.y*.8;float s1=w2(v*vec2(.7,1.7)+3.)-.5,s2=w2(v*vec2(1.7,3.6)+17.)-.5,t=abs(s1),t2=abs(s2),w=green?.030:.055,ft=length(vec2(dFdx(s1),dFdy(s1))),ft2=length(vec2(dFdx(s2),dFdy(s2))),v1=smoothstep(w+ft,w*.45-ft,t),v2=.85*smoothstep(.022+ft2,.008-ft2,t2),out_=smoothstep(1.,.6,e),vein=max(v1,v2)*out_;
        // An edge that is thinner than some dots of the screen would be a row of bright dots, so it stands out only from near.
        float high=max(v1*smoothstep(.22,.06,ft/w),v2*smoothstep(.22,.06,ft2/.022))*out_*left;
        vec3 host=mix(vec3(.20,.19,.165),rock*.62,.75)*(.62+.7*b);float stain=smoothstep(w*3.4,w,t)*smoothstep(1.,.5,e)*(.35+.65*left);vein*=left;
        if(green){float ring=.5+.5*sin(t/w*15.+b*4.)*smoothstep(.16,.05,ft/w),thin=.5+.5*sin(t/w*47.+b*9.);ring=mix(ring,.7*ring+.3*thin,near);host=mix(host,vec3(.13,.20,.14)*(.6+.8*b),stain*.55);k=mix(host*(1.+.34*near*dust),c*mix(.45,1.5,ring*.75+.25*n2(q*23.))*(1.+.14*near*dust),vein);rough_=mix(.95,.5,vein);}
        else{host=mix(host,vec3(.17,.092,.05)*(.6+.8*b),stain*.5);k=mix(host*(1.+.34*near*dust),vec3(.022,.023,.027)*(1.+2.*smoothstep(.25,.5,grain)*fine),vein);rough_=mix(.95,.36,vein);}
        bump_=.006*high*mid+.03*b*mid*(1.-.5*near)+.004*rise+.0016*near*dust*(1.-.5*vein);edge=${EDGE(0.84, 0.05)};if(loose)bump_*=.3;
      }else if(lie>8.5){ // the grass on its edge, mixed as the ground is in garden.ts. c: forest, pines, stone. q: meadow, clay. up: how steep the ground is. left: dark where it hangs over
        vec2 w=vW.xz*.4167;float n=.5+.25*sin(vW.x*.5+sin(vW.z*.37)*2.)+.25*sin(vW.z*.61-vW.x*.23),m1=.5+.5*sin(vW.x*1.9+sin(vW.z*2.3)*1.4)*sin(vW.z*1.7-vW.x*.6),n3=w2(vW.xz*4.);bool blade=up>.3;
        if(blade){k=mix(vec3(.07,.10,.02),mix(vec3(.20,.33,.05),vec3(.42,.34,.11),max(uYear.x*.8,.35*(1.-left))),e)*(.7+.6*r2(floor(q*3.)));edge=1.;}
        else{vec3 t=mix(texture2D(uGrass,w).rgb,texture2D(uGrass,w.yx*.37+.3).rgb,.45),stone=texture2D(uRock,w*.6).rgb;float l=dot(t,vec3(.3,.6,.1)),f3=l*3.;
        t=mix(t,l*mix(mix(vec3(.62,1.25,.20),vec3(1.05,1.30,.28),n),mix(vec3(1.1,1.,.26),vec3(1.5,1.12,.4),n),uYear.x*.7),.82)*mix(.7,1.15,n);t=mix(t,vec3(.42,.47,.50)*(.7+.5*n),uYear.w*.3);
        t=mix(t,mix(vec3(.13,.075,.03),vec3(.09,.13,.025),m1*.7)*(.55+f3),c.r*.8);t=mix(t,mix(vec3(.21,.115,.05),vec3(.12,.12,.035),m1*.45)*(.55+f3),c.g*.85);
        t=mix(t,mix(stone*vec3(.5,.49,.45),t,.1+.45*m1),c.b*smoothstep(.15,.5,c.b+.25*m1));t=mix(t,vec3(.33,.30,.09)*(.5+f3),q.x*.4);t=mix(t,vec3(.31,.128,.06)*(.65+.7*f3),q.y*smoothstep(.35,.75,q.y*.75+.35*m1));
        k=mix(t,mix(vec3(.2,.13,.07),stone*.4,c.b)*(.6+f3),clamp(up*4.,0.,1.)*.85)*left;edge=1.-smoothstep(.45,.95,e+.35*(n3-.5));bump_=.03*l*mid;}rough_=.95;
      }else{ // bitumen: it runs down, black and glossy, and it gets dull and wrinkled where it is old
        float run=e+.05*(b-.5)+.03*f_,old=smoothstep(.45,.75,w2(q*1.7+30.)),fold=sin(e*30.+7.*a+4.*b),speck=smoothstep(.62,.78,w2(q*9.+8.)+.35*(a-.5))*(.35+.65*fine),soil=smoothstep(.93,.97,run);
        float sky=pow(1.-clamp(dot(N,normalize(cameraPosition-vW)),0.,1.),3.);k=mix(vec3(.016,.013,.011),vec3(.034,.028,.023),old)*(.8+.4*b)+uHaze*sky*.16*(1.-old*.6);k=mix(k,vec3(.15,.115,.08)*(.7+.6*b),speck*.55);k=mix(k,vec3(.10,.066,.042)*(.6+.8*b),soil);
        bump_=(.007*fold*(.35+.65*old)+.004*b)*mid+.0012*g*fine;k*=1.+.3*near*dust*max(speck,soil);bump_+=.0012*near*dust*max(speck,soil);rough_=mix(mix(.26,.46,old),.92,max(speck*.8,soil));edge=1.-smoothstep(.98,1.0,run+.05*(a-.5));if(loose){k=c*(.75+.5*b);rough_=.85;bump_=0.;}
      }
      if(lie<2.5||lie>3.5&&lie<7.5||lie>8.5){k*=1.-.42*uWet;rough_=mix(rough_,.42,uWet*.75);}else if(lie<3.5)k*=1.-.18*uWet; // earth and stone get dark in the rain
      diffuseColor=vec4(k,loose?1.-smoothstep(${LOOSE - 9}.,${LOOSE - 1}.,vFogDepth):edge*(1.-smoothstep(${(FAR - 25).toFixed(1)},${(FAR - 4).toFixed(1)},vFogDepth)));if(diffuseColor.a<.02)discard;}`,
    normal: `{vec3 dx_=dFdx(vViewPosition),dy_=dFdy(vViewPosition),r1_=cross(dy_,normal),r2_=cross(normal,dx_);float det_=dot(dx_,r1_),lie_=mod(vT.w,10.);vec3 face_=normalize(cross(dx_,dy_));if(vT.w>9.5&&(lie_<2.||lie_>=3.))normal=normalize(mix(normal,face_,lie_<2.?.25:.8));else if(vT.w>9.3&&vT.w<9.5)normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);else if(lie_>=4.&&lie_<5.)normal=normalize(mix(normal,face_,.35));else if(lie_>=6.&&lie_<8.)normal=normalize(mix(normal,face_,.45));normal=normalize(abs(det_)*normal+sign(det_)*(dFdx(bump_)*r1_+dFdy(bump_)*r2_));}`,
  })
  m.shadowSide = THREE.BackSide // else a steep wall lies in its own shadow, in stripes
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

type V3 = [number, number, number]
type Out = { p: number[]; t: number[]; q: number[]; index: number[] }
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q2 = new THREE.Quaternion()
const facing = (x: number, z: number, e = 0.5) => N.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize()

/** Where a point of the patch is. u along it and v across it, both from -1 to 1. */
function onIt(d: Deposit, u: number, v: number, to: THREE.Vector3): THREE.Vector3 {
  const a = (u * d.long) / 2, b = (v * d.wide) / 2, x = d.at[0] + a * d.way[0] - b * d.way[1], z = d.at[1] + a * d.way[1] + b * d.way[0], up = upOf(d, u, v, x, z) + 0.004, n = facing(x, z)
  return to.set(x, ground(x, z), z).addScaledVector(n, up)
}
function patch(o: Out, d: Deposit, ox: number, oz: number, left: number) {
  const [nu, nv] = fineOf(d), first = o.p.length / 3
  C.copy(inLand(d.what))
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = ((i / nu) * 2 - 1) * 1.12, v = ((j / nv) * 2 - 1) * 1.12, w = onIt(d, u, v, V)
    o.p.push(w.x - ox, w.y, w.z - oz); o.t.push(C.r, C.g, C.b, LIES[d.what] + 0.05 + 0.9 * Math.min(1, Math.max(0, (v + 1.12) / 2.24))); o.q.push((u * d.long) / 2 + d.n * 40, (v * d.wide) / 2 + d.n * 23, Math.sqrt(u * u + v * v) / (d.lie === 'seep' ? lobe(d, u, v) : 1), left)
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1; o.index.push(a, c, b, b, c, c + 1) }
}
/** What the ground is made of there, for the grass on the edge of a cut: forest, pines, stone, meadow, clay, and how steep it is, all from 0 to 1. */
function turfOf(x: number, z: number) {
  const k = terrain().kinds(x, z), s = Math.min(1, Math.max(0, (0.86 - facing(x, z).y) / 0.24))
  return { k: [k['old forest'], k['pine slope'], k['stone hill'], k['wild meadow'], k['clay bank']] as const, steep: s * s * (3 - 2 * s), green: (1 - k['clay bank'] * 0.85) * (1 - k['stone hill'] * 0.55) * (1 - k['pine slope'] * 0.6) }
}
/** Where the wall of a cut stands at u, from -1 to 1 along it: metres up the slope from the middle, and how high it is. In the middle it goes deeper into the hill, and pieces have broken out of it. */
function wallAt(d: Deposit, u: number): { s: number; high: number } {
  const a = (u * d.long) / 2, q = d.n * 31, rough = 0.5 * Math.sin(a * 2.1 + q) + 0.3 * Math.sin(a * 5.3 - q) + 0.2 * Math.sin(a * 11.7 + q * 2)
  return { s: 0.3 - 0.75 * u * u + 0.15 * rough, high: RISE.scar * (0.8 + 0.4 * d.n) * Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.75 * (0.88 + 0.2 * Math.sin(a * 1.7 - q) + 0.09 * rough) }
}
/** A cut in a slope. The ground itself keeps its height, so the edge of the grass stands out of the slope like a step, and under it is a wall with real height. */
function cutIn(o: Out, d: Deposit, ox: number, oz: number, left: number) {
  const nu = Math.ceil(d.long * 8), [wx, wz] = d.way, hx = -d.down[0], hz = -d.down[1], WALL = 11, TOP = 7, LOW = 7, back = d.wide / 2 + 0.25
  const spot = (a: number, s: number): Pt3 => { const x = d.at[0] + a * wx + s * hx, z = d.at[1] + a * wz + s * hz; return [x, ground(x, z), z] }
  C.copy(inLand(d.what))
  const strip = (rows: number, at: (i: number, r: number) => { p: Pt3; t: [number, number, number, number]; q: [number, number, number, number] }) => {
    const first = o.p.length / 3
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= nu; i++) { const { p, t, q } = at(i, r); o.p.push(p[0] - ox, p[1], p[2] - oz); o.t.push(...t); o.q.push(...q) }
    for (let r = 0; r < rows; r++) for (let i = 0; i < nu; i++) { const a = first + r * (nu + 1) + i, b = a + 1, c = a + nu + 1; o.index.push(a, b, c, b, c + 1, c) }
  }
  // The grass: from the slope to the edge, a little over it, and round it.
  strip(TOP + 3, (i, r) => {
    const u = (i / nu) * 2 - 1, a = (u * d.long) / 2, w = wallAt(d, u), t = Math.max(0, 1 - r / TOP), over = r - TOP, hang = Math.min(1, w.high * 4) * (0.09 + 0.06 * Math.sin(a * 6.1 + d.n * 50) + 0.04 * Math.sin(a * 15)), s = w.s + t * Math.max(0.4, back - w.s) - (over > 0 ? hang * [0, 0.75, 1, 0.55][over]! : 0), p = spot(a, s)
    const base = over > 0 ? spot(a, w.s)[1] + w.high : p[1] + w.high * (1 - t) ** 1.25
    p[1] = base + 0.02 * wavy(p[0] * 2, p[2] * 2, 5) * (1 - t) - (over > 0 ? Math.min(1, w.high * 5) * [0, 0.02, 0.075, 0.14][over]! : 0) + 0.004
    const { k, steep } = turfOf(p[0], p[2])
    return { p, t: [k[0], k[1], k[2], TURF + 0.24 * steep], q: [k[3], k[4], Math.max(t * 1.02, Math.abs(u) ** 3), [1, 0.8, 0.45, 0.25][Math.max(0, over)]!] }
  })
  // The wall, with layers that stand out, and what fell down at its foot.
  strip(WALL + LOW, (i, r) => {
    const u = (i / nu) * 2 - 1, a = (u * d.long) / 2, w = wallAt(d, u), top = spot(a, w.s)[1] + w.high, f = Math.min(1, r / WALL), q = Math.max(0, (r - WALL) / LOW), foot = 0.1 * Math.min(1, w.high * 3)
    const layer = (top - w.high * f + 0.05 * Math.sin(a * 0.9)) / 0.09, l0 = Math.floor(layer), out = (n: number) => terrain().chance(n, Math.round(d.n * 1e5), 8990), ledge = 0.075 * (out(l0) + (out(l0 + 1) - out(l0)) * (layer - l0) ** 3 - 0.3) * Math.min(1, w.high * 3)
    const s = w.s - 0.02 - 0.22 * f ** 1.4 * Math.min(1, w.high * 2) - ledge * (f < 1 ? 1 : 0) + 0.03 * Math.sin(a * 13 + f * 5) * (1 - q) - q * (0.85 + 0.25 * Math.sin(a * 2.7 + d.n * 20)), p = spot(a, s), low = p[1] + 0.01 + (foot + 0.07 * (0.5 + 0.5 * wavy(p[0] * 2.4, p[2] * 2.4, 2)) * Math.min(1, w.high * 3)) * (1 - q) ** 1.6
    p[1] = f < 1 ? Math.max(low, top - 0.05 + (low - top + 0.05) * f) : low
    return { p, t: [C.r, C.g, C.b, LIES[d.what] + (q > 0 ? 0.36 * (1 - q) : 0.4 + 0.55 * (1 - f)) + 0.01], q: [a + d.n * 40, q > 0 ? s : p[1], q > 0 ? Math.max(q, Math.abs(u) ** 4) : Math.abs(u) ** 6, left] }
  })
}
type Pt3 = [number, number, number]
/** Blades of grass on the edge, and roots and grass that hang over it. */
function blades(o: Out, d: Deposit, ox: number, oz: number, rnd: () => number) {
  const [wx, wz] = d.way, back = d.wide / 2
  for (let i = 0; i < d.long * 95; i++) {
    const u = rnd() * 1.9 - 0.95, a = (u * d.long) / 2, w = wallAt(d, u), rim = i % 5 < 3, s = w.s + (rim ? rnd() * 0.12 - 0.05 : rnd() * (back - w.s) * 0.8), t = Math.max(0, (s - w.s) / Math.max(0.4, back + 0.25 - w.s)), x = d.at[0] + a * wx - s * d.down[0], z = d.at[1] + a * wz - s * d.down[1], y = ground(x, z) + w.high * (1 - Math.min(1, t)) ** 1.25 - 0.01
    const l = 0.07 + 0.15 * rnd(), out = rim ? 0.5 + 0.8 * rnd() : 0.6 * rnd() - 0.3, side = (rnd() - 0.5) * 0.9, up = rim ? 0.75 - 1.5 * rnd() : 1, tip: Pt3 = [x + l * (d.down[0] * out + wx * side), y + l * up, z + l * (d.down[1] * out + wz * side)], k = 0.007 + 0.005 * rnd(), { green } = turfOf(x, z), first = o.p.length / 3
    for (const [px, py, pz, e] of [[x - wx * k, y, z - wz * k, 0], [x + wx * k, y, z + wz * k, 0], [...tip, 1]] as const) { o.p.push(px - ox, py, pz - oz); o.t.push(0, 0, 0, BLADE); o.q.push(i * 3.1, i * 1.7, e, green) }
    o.index.push(first, first + 1, first + 2, first, first + 2, first + 1)
  }
}
const own = new Map<string, THREE.BufferGeometry>(), form = (name: 'cup' | 'stump' | 'leaf', make: () => THREE.BufferGeometry) => { let g = own.get(name); if (!g) own.set(name, g = make()); return g }
/** Puts one loose piece into the mesh. size: metres. sink: how much of it is in the ground. edge: 1 is broken, 0 is round. */
function put(o: Out, g: THREE.BufferGeometry, d: Deposit, ox: number, oz: number, at: THREE.Vector3, size: V3, turn: number, tilt: number, sink: number, colour: THREE.Color, edge: number, left: number) {
  const a = g.attributes.position as THREE.BufferAttribute, b = g.attributes.aSharp as THREE.BufferAttribute | undefined, first = o.p.length / 3
  Q.setFromUnitVectors(UP, facing(at.x, at.z)).multiply(Q2.setFromEuler(E.set(tilt * Math.sin(turn * 7), turn, tilt * Math.cos(turn * 5))))
  M4.compose(P.set(at.x - ox, at.y - sink * size[1], at.z - oz), Q, S.set(...size))
  for (let i = 0; i < a.count; i++) {
    V.fromBufferAttribute(a, i); if (b) V.lerp(N.fromBufferAttribute(b, i), edge)
    const u = V.x * size[0], v = V.z * size[2], h = V.y * size[1]
    V.applyMatrix4(M4); o.p.push(V.x, V.y, V.z); o.t.push(colour.r, colour.g, colour.b, (d.lie === 'wash' ? LIES.gravel : LIES[d.what]) + 10.5); o.q.push(u + (d.what === 'shell' ? 0.45 * size[0] : turn * 9), v + h * 0.8, 0.3, left)
  }
  for (const i of g.index!.array) o.index.push(first + i)
}
/** The loose pieces. Fewer lie there when he took some. */
function loose(o: Out, d: Deposit, ox: number, oz: number, left: number) {
  const { rnd, rr } = numbers(1 + Math.floor(d.n * 2e9)), own = inLand(d.what), at = new THREE.Vector3(), c = new THREE.Color(), downhill = d.lie === 'scar' || d.lie === 'vein' ? Math.sign(d.down[0] * -d.way[1] + d.down[1] * d.way[0]) || 1 : 0
  const spot = (most: number, low = 0) => { const a = rnd() * 6.283, r = most * Math.sqrt(rnd()); return onIt(d, Math.cos(a) * r, downhill && low ? downhill * (low + (1.35 - low) * rnd()) : Math.sin(a) * r, at) }
  const some = (n: number) => Math.round(n * left), tone = (from: THREE.Color, k: number) => c.copy(from).multiplyScalar(1 - k + 2 * k * rnd()), lump = (k: 0 | 1 | 2) => formOf('lump', k)
  const stones = (n: number, small: number, large: number, colour: THREE.Color, low = 0, edge = 0.8, sink = 0.4, most = 0.95) => { for (let i = 0; i < n; i++) { const w = small + (large - small) * rnd() ** 3, p = spot(most, low), col = tone(colour, 0.22); put(o, lump(w > 0.13 ? 1 : 2), d, ox, oz, p, [w * rr(0.85, 1.25), w * rr(0.7, 1), w * rr(0.8, 1.1)], rnd() * 6.283, 0.35, sink, col, edge, left) } }
  if (d.lie === 'wash') { // as many as he can take, and the plain stones of the stream between them, which stay
    const n = mostAt(d), round = lump(0), clean = inLand(d.what, 0.5), grey = new THREE.Color(0x5d594f), brown = new THREE.Color(0x57493a)
    for (let i = 0; i < n + 14; i++) {
      const his = i < n, w = his ? rr(0.07, 0.1) : 0.035 + 0.085 * rnd() ** 2, p = spot(his ? 0.9 : 2), size: V3 = [w * rr(1, 1.35), w * rr(0.55, 0.8), w * rr(0.8, 1.05)], turn = rnd() * 6.283, col = tone(his ? clean : i % 3 ? grey : brown, 0.2)
      if (!his || i < some(n)) put(o, round, d, ox, oz, p, size, turn, 0.2, his ? 0.1 : 0.3, col, 0, left)
    }
  }
  else if (d.what === 'sand') stones(9, 0.04, 0.12, ROCK, 0, 0.1, 0.45)
  else if (d.what === 'gravel') { const warm = new THREE.Color(0x75624a); stones(some(210), 0.04, 0.2, own, 0, 0.1, 0.4, 0.93); stones(some(110), 0.04, 0.15, warm, 0, 0.1, 0.4, 0.98) }
  else if (d.what === 'shell') for (let i = 0; i < some(85); i++) { const w = rr(0.055, 0.115), p = spot(0.95); put(o, form('cup', cup), d, ox, oz, p, [w, w * (rnd() < 0.3 ? -1 : 1), w], rnd() * 6.283, 0.55, rnd() < 0.3 ? 0.9 : 0.05, tone(own, 0.2), 0, left) }
  else if (d.what === 'salt') stones(some(34), 0.03, 0.13, own, 0, 1, 0.3, 0.7)
  else if (d.lie === 'scar') {
    // Most of what fell lies at the foot of the wall, the large pieces roll further. Some pieces are earth with grass on it.
    const sod = new THREE.Color(0.17, 0.13, 0.06).lerp(new THREE.Color(0.1, 0.14, 0.03), turfOf(...d.at).green)
    for (let i = 0; i < 26 + some(110); i++) {
      const u = rr(-0.86, 0.86), w = wallAt(d, u), big = rnd() ** 5, size = 0.025 + 0.27 * big * (w.high / 0.6), way = w.s - 0.2 - (0.15 + 0.85 * big) * 0.25 - rnd() ** 1.8 * 1.05, a = (u * d.long) / 2, x = d.at[0] + a * d.way[0] - way * d.down[0], z = d.at[1] + a * d.way[1] - way * d.down[1]
      put(o, lump(size > 0.12 ? 1 : 2), d, ox, oz, at.set(x, ground(x, z) + 0.06 * Math.max(0, 1 - (w.s - way) / 0.9), z), [size * rr(0.9, 1.3), size * rr(0.6, 0.9), size], rnd() * 6.283, 0.5, 0.3, i % 23 === 7 ? c.copy(sod) : tone(own, 0.22), 0.95, left)
    }
    blades(o, d, ox, oz, rnd)
  }
  else if (d.what === 'ash') {
    const wood = c.setHex(0x1c1815).clone(), k = rr(0.85, 1.15)
    put(o, form('stump', stump), d, ox, oz, onIt(d, 0.25, -0.2, at), [k, k, k], rnd() * 6, 0.12, 0.06, wood, 0, left)
    for (let i = 0; i < 9; i++) { const l = rr(0.35, 1.25); put(o, formOf('rod', 1), d, ox, oz, spot(1), [l, l * rr(0.5, 0.9), l * rr(0.5, 0.9)], rnd() * 6.283, 0.12, 0.25, wood, 0.25, left) }
    stones(16, 0.03, 0.09, wood, 0, 1, 0.3)
  } else if (d.lie === 'vein') { stones(5, 0.45, 0.85, ROCK, 0, 0.9, 0.5, 0.75); stones(8, 0.12, 0.35, ROCK, 0.5, 0.9, 0.35); stones(some(12), 0.06, 0.2, own, 0.4, 0.95, 0.3) }
  else if (d.what === 'bitumen') {
    // Leaves and twigs that the wind brought stick in it.
    const brown = [0x7a4a22, 0x9a6a30, 0x5a3a20, 0x86602c].map(h => new THREE.Color(h)), leaf = form('leaf', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, 0.1, 0.26, 0.5, 0.02, 0, 0, 0.07, -0.26], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g })
    for (let i = 0; i < 46; i++) { const w = rr(0.05, 0.12), a = rnd() * 6.283, r = i % 2 ? rr(0.6, 0.95) : rr(0, 0.7), k = lobe(d, Math.cos(a), Math.sin(a)) * r; put(o, leaf, d, ox, oz, onIt(d, Math.cos(a) * k, Math.sin(a) * k, at), [w, w, w], rnd() * 6.283, 0.3, -0.03, brown[i % 4]!, 0, left) }
    for (let i = 0; i < 6; i++) { const l = rr(0.25, 0.7), a = rnd() * 6.283, k = rr(0.3, 0.8); put(o, formOf('rod', 1), d, ox, oz, onIt(d, Math.cos(a) * k, Math.sin(a) * k, at), [l, l * 0.6, l * 0.6], rnd() * 6.283, 0.1, 0.3, brown[2]!, 0.1, left) }
    stones(some(5), 0.08, 0.22, new THREE.Color(0x14110f), 0, 0.05, 0.55, 0.6)
  }
}

const lain = (l: Loaded) => depositsNear([l.x, l.z], PIECE * 0.71).filter(d => d.id.startsWith(`${l.key}:`)), carried = (l: Loaded) => { const clear = openedLand().clear ?? []; return washesIn(l.i, l.j).filter(d => !clear.some(c => offIt(d, c.x, c.z) < c.r)) }
type Shown = { mesh: THREE.Mesh; key: string; patches: number; all: Deposit[] }
export class Deposits {
  root = new THREE.Group()
  /** It counts up when a mesh comes or goes: the shadows are then drawn again. */
  changed = 0
  #wet = { value: 0 }
  #skin = skin(this.#wet)
  #sets = new Map<string, Shown>()
  #none = new Map<string, Loaded>()
  #at = new THREE.Vector3(1e6, 0, 0)
  #seen = -1
  #dug: Dug | undefined
  #then = 0
  #near: Deposit[] = []

  #make(l: Loaded, all: Deposit[], share: number[]): Shown {
    const o: Out = { p: [], t: [], q: [], index: [] }, ox = l.i * PIECE, oz = l.j * PIECE
    all.forEach((d, n) => { if (d.lie !== 'wash') (d.lie === 'scar' ? cutIn : patch)(o, d, ox, oz, share[n]!) })
    const patches = o.index.length
    all.forEach((d, n) => loose(o, d, ox, oz, share[n]!))
    const g = new THREE.BufferGeometry(), four = (a: number[]) => new THREE.Float32BufferAttribute(a, 4)
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('aT', four(o.t)); g.setAttribute('aQ', four(o.q)); g.setIndex(o.index); g.computeVertexNormals(); g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, this.#skin)
    mesh.position.set(ox, 0, oz); mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.layers.set(NO_MIRROR) // before the water, which is clear too
    return { mesh, key: share.join(), patches, all }
  }
  #drop(s: Shown) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); this.changed++ }
  /** life: for the rain, that makes earth and stone dark for some hours. all: everything at once, for a picture that must be right. */
  update(dug: Dug, now: number, life: Since, camera: THREE.Camera, land: Pieces, all = false) {
    const { x, y, z } = camera.position
    this.#wet.value = Math.max(0, ...[0, 0.5, 1, 2, 3].map(h => Math.min(1, wetness(now - h * HOUR, life) * 1.6) * (1 - h / 4)))
    if (!all && Math.hypot(x - this.#at.x, y - this.#at.y, z - this.#at.z) < 4 && land.changed === this.#seen && dug === this.#dug && now - this.#then < 60_000) return
    const want = new Set<string>()
    let made = 0, later = false, asked = 0
    // What a stream carried down is small, so it is looked for only where it can be seen, and has a mesh of its own.
    const asks: [string, Loaded, (l: Loaded) => Deposit[]][] = [...land.near(x, z, FAR).map(l => [l.key, l, lain] as [string, Loaded, typeof lain]), ...land.near(x, z, LOOSE).map(l => [`${l.key}w`, l, carried] as [string, Loaded, typeof lain])]
    for (const [key, l, find] of asks) {
      if (this.#none.get(key) === l) continue
      if (find === carried && !all && !this.#sets.has(key) && asked++) { later = true; continue } // it can ask for a slope in land that is not made yet, so one in each frame
      const list = this.#sets.get(key)?.all ?? find(l)
      if (!list.length) { this.#none.set(key, l); continue }
      want.add(key)
      const share = list.map(d => Math.round((lies(d, dug, now) / mostAt(d)) * 8) / 8), had = this.#sets.get(key)
      if (had?.key === share.join()) continue
      if (made && !all) { later = true; continue } // one in each frame
      if (had) this.#drop(had)
      const s = this.#make(l, list, share); this.#sets.set(key, s); this.root.add(s.mesh); this.changed++; made++
    }
    for (const [key, s] of this.#sets) {
      if (!want.has(key)) { this.#drop(s); this.#sets.delete(key); continue }
      const b = s.mesh.geometry.boundingSphere!, d = Math.max(0, Math.hypot(b.center.x + s.mesh.position.x - x, b.center.y - y, b.center.z + s.mesh.position.z - z) - b.radius)
      s.mesh.visible = d < FAR; s.mesh.castShadow = d < SHADE; s.mesh.geometry.setDrawRange(0, d < LOOSE ? Infinity : s.patches)
    }
    for (const [key, l] of this.#none) if (land.all.get(l.key) !== l) this.#none.delete(key)
    this.#near = [...this.#sets.values()].flatMap(s => s.all).filter(d => d.lie !== 'wash')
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
      at: (x, z) => his.at(x, z) || near.some(d => Math.abs(d.at[0] - x) < 5 && Math.abs(d.at[1] - z) < 5 && offIt(d, x, z) < (d.lie === 'scar' ? 0.3 : 0)+1e-9),
    }
    this.#bare = { of: his, ids, all }
    return all
  }
}
