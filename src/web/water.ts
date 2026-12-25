/** What makes the water look like water: it is clear where it is shallow, light moves on its bed, it glitters towards the sun or the moon, the rain draws rings on it, and a thin pale line goes along the bank. */
import * as THREE from 'three'
import { air } from './garden.ts'
import { relief, RELIEF } from './relief.ts'

/** The scene says it. uRings: seconds, how much it rains, how strongly it glitters: 0 for his own eyes, and then no light moves on the bed. uBright: the light on the bed. */
export const lake = { uRings: { value: new THREE.Vector3(0, 0, 1) }, uBright: { value: new THREE.Color() } }
/** How strongly the light in the sky can glitter on the water, 0 to 1. sun: its height in degrees. moon: how much of it is lit. A new moon gives no light. */
export const shines = (sun: number, moon: number) => (sun < -4 ? moon * Math.min(1, (-4 - sun) / 4) : 1)
const HEAD = `uniform vec3 uRings;uniform vec3 uBright,uTo,uGlow;${RELIEF}
float wh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// One drop in each square, each time at another spot, and its ring grows and goes.
vec2 rings(vec2 p,float much,float slow){vec2 c=floor(p),f=p-c;float h=wh(c),t=uRings.x*slow+h*9.,n=floor(t),k=t-n;if(wh(c+n*1.7+3.)>much)return vec2(0.);
  vec2 d=f-.32-.36*vec2(wh(c+n*2.3+7.),wh(c+n*3.1+11.));float l=length(d),w=(l-k*.3)*46.;return d/max(l,.02)*sin(w)*exp(-w*w*.12)*(1.-k)*(1.-k);}\n`

export function lively(m: THREE.ShaderMaterial): void {
  const swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error(`Water has changed: ${a}`); m.fragmentShader = m.fragmentShader.replace(a, b) }
  Object.assign(m.uniforms, lake, relief, { uTo: air.to, uGlow: air.glow })
  swap('vec4 noise = getNoise( worldPosition.xz * size );', `vec4 noise = getNoise( worldPosition.xz * size );
    vec2 wp=worldPosition.xz;float away=distance(eye,worldPosition.xyz),far_=smoothstep(20.,10.,away);
    vec2 r_=vec2(0.);if(far_>0.){if(uRings.y>.02)r_=rings(wp*2.9,min(1.,uRings.y*1.5),1.7);noise.xy+=r_*.42*far_;}`)
  swap('gl_FragColor = vec4( outgoingLight, alpha );', `float near_=known(wp),deep=mix(3.,near_>0.?max(worldPosition.y-relief(wp).x,0.):3.,near_),shallow=exp(-deep*4.2),thin=1.-smoothstep(.0,.9,reflectance*1.9);
    outgoingLight+=vec3(.012,.05,.04)*(uBright+.12*uHaze)*exp(-deep*1.3)*thin; // green over the bank
    outgoingLight+=(uHaze*.9+uBright*.1)*clamp((r_.x*.6+r_.y*.8)*.42,-.14,.42)*far_;float clear=shallow*(.35+.5*thin)*near_,a_=mix(alpha,.16,clear);
    if(shallow>.04&&uRings.z>0.&&uBright.g>.02){vec2 q=wp+noise.xy*.12;vec2 u1=texture2D(normalSampler,q*.31+time*vec2(.42,.27)).xy,u2=texture2D(normalSampler,mat2(.8,.6,-.6,.8)*q*.37-time*vec2(.33,.45)).xy;
      float web=pow(max(0.,1.-abs(u1.x+u1.y-u2.x-u2.y)*3.),3.);outgoingLight+=uBright*web*.1*smoothstep(0.,.06,deep)*smoothstep(.02,.35,shallow)*thin*far_;} // light on the bed
    float edge=deep-.014-.012*sin(uRings.x*.9+wp.x*1.7+sin(wp.y*1.3)*2.);outgoingLight=mix(outgoingLight,uHaze*.8+uBright*.12,.34*smoothstep(.03,.0,abs(edge))*near_*smoothstep(30.,12.,away));a_=max(a_,.3*smoothstep(.03,.0,abs(edge)));
    if(uRings.z>0.){vec2 g1=texture2D(normalSampler,wp*.19+time*vec2(.31,-.22)).xy+texture2D(normalSampler,mat2(.6,.8,-.8,.6)*wp*.43-time*vec2(.4,.18)).xy-1.;
      vec3 gn_=normalize(vec3(noise.x*.8+g1.x*.55,1.,noise.y*.8+g1.y*.55));float sp=max(dot(reflect(-eyeDirection,gn_),uTo),0.);
      vec3 gleam=uGlow*(pow(sp,520.)*7.+pow(sp,60.)*.22)*uRings.z*smoothstep(-.02,.05,uTo.y);outgoingLight+=gleam;a_=min(1.,a_+gleam.g);}
    gl_FragColor = vec4( outgoingLight, a_ );`)
  m.fragmentShader = HEAD + m.fragmentShader
}
