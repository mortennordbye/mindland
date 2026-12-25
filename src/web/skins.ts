/** The skins of what he makes: bark with furrows, cut ends with rings, boards, fibre and stone. The grain is made from noise, not from pictures. What is worn is grey and has moss on its upper side, and what stands in the rain is dark and smooth, but not under a roof. */
import * as THREE from 'three'
import { image, material } from './garden.ts'

/** How wet the land is now, 0 to 1. */
export const wet = { value: 0 }
/** Noise that begins again after `by` steps to the side, so that no line goes along a branch. */
const NOISE = `uniform float uWet;varying vec3 vAt;float dot2(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grain(vec2 p,float by){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 a=vec2(mod(i.x,by),i.y),b=vec2(mod(i.x+1.,by),i.y);return mix(mix(dot2(a),dot2(b),f.x),mix(dot2(a+vec2(0.,1.)),dot2(b+vec2(0.,1.)),f.x),f.y);}`
/** Low down there is no rain, as there is no snow in garden.ts: the small pictures of things are made down there, and they are the same in each weather. */
const WHERE = `vec3 wq=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;float up_=inverseTransformDirection(normalize(vNormal),viewMatrix).y,rain_=uWet>.02?uWet*(1.-under(wq,.1))*smoothstep(-.5,-.4,wq.y):0.,near_=smoothstep(.02,.003,length(fwidth(vAt)));`
const SOAKED = 'diffuseColor.rgb*=1.-.42*rain_;'
/** Light and dark of a height that is in the shader only. rise: metres. */
const BUMP = (rise: string) => `if(near_>0.){vec3 dx_=dFdx(vViewPosition),dy_=dFdy(vViewPosition),a_=cross(dy_,normal),b_=cross(normal,dx_);float d_=dot(dx_,a_);normal=normalize(abs(d_)*normal+sign(d_)*(dFdx(${rise})*a_+dFdy(${rise})*b_));}`
const AT = { vhead: 'varying vec3 vAt;', vbody: 'vAt=position;', uniforms: { uWet: wet } }
const pictures = (name: string) => ({ map: image(`${name}_d`), normalMap: image(`${name}_n`, false), vertexColors: true })

/** The fourth number of the colour says what a face is: see WOOD in parts.ts. */
export const woodSkin = () => material(pictures('rough_wood'), {
  ...AT, head: NOISE, body: `${WHERE}float face_=floor(vColor.a+.02),old_=clamp((vColor.a-face_)/.9,0.,1.),rise_=0.,spot_=grain(vAt.xz*5.+vAt.y*3.,4096.);
    if(face_>1.5){vec2 c_=(vMapUv-.5)*2.;float r_=length(c_),w_=grain(c_*2.+vAt.xz,4096.),ring_=.5+.5*sin(r_*24.+w_*5.),split_=smoothstep(.93,1.,sin(atan(c_.y,c_.x)*3.+w_*3.))*smoothstep(.15,.5,r_);
      diffuseColor.rgb=vec3(.215,.165,.115)*(1.-.32*ring_*near_)*(1.-.55*split_)*mix(1.,.3,smoothstep(.84,.95,r_))*(.85+.3*w_);}
    else if(face_>.5){float h_=.62*grain(vec2(vMapUv.x*20.,vMapUv.y*7.),7.);if(near_>0.)h_+=.38*mix(.5,grain(vec2(vMapUv.x*40.,vMapUv.y*21.),14.),near_);else h_+=.19;h_=mix(.5,h_,.35+.65*near_);float ridge_=smoothstep(.28,.68,h_),mono_=dot(diffuseColor.rgb,vec3(.33));rise_=.0045*ridge_;
      diffuseColor.rgb=mix(vec3(mono_)*vec3(1.08,.95,.84),diffuseColor.rgb,.3)*mix(.38,1.38,ridge_);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.15,.11),.45*smoothstep(.62,.8,spot_)*ridge_);}
    float char_=1.-smoothstep(.012,.05,dot(vColor.rgb,vec3(.33))*.25);if(char_>0.)diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.022,.018,.015),vec3(.2,.185,.165),.55*smoothstep(.5,.85,grain(vAt.xz*31.+vAt.y*vec2(9.,13.),4096.))),char_);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.06,1.08,1.05),.6*old_);`,
  normal: `float moss_=smoothstep(.35,.75,old_)*smoothstep(.75-.4*old_,.9-.4*old_,spot_)*smoothstep(-.1,.5,up_);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.105,.022)*(.7+.6*grain(vAt.xz*60.+vAt.y*40.,4096.)),.85*moss_);
    ${SOAKED}roughnessFactor=mix(mix(.88,1.,max(old_,char_)),.38,rain_*(1.-moss_)*(.45+.55*smoothstep(0.,.8,up_)));${BUMP('rise_')}`,
})
/** The sky does not shine in it when one looks along it. */
const DULL = 'material.specularColor*=.2;material.specularColorBlended*=.2;material.specularF90=.12;'
/** Fibre, leaves, food and pots. The fourth number of the colour: over 0 light comes through against the sun, and under 0 it is greasy or wet of its own. */
export const plainSkin = () => {
  const m = material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }, {
    ...AT, head: NOISE, body: `${WHERE}float fine_=near_>0.?(grain(vAt.xz*170.+vAt.y*vec2(90.,130.),4096.)-.5)*near_:0.,wide_=grain(vAt.xz*22.+vAt.y*17.,4096.)-.5;diffuseColor.rgb*=1.+.34*fine_+.22*wide_;`,
    normal: `${SOAKED}roughnessFactor=mix(vColor.a<0.?mix(.8,.24,-vColor.a):.8+.4*fine_,.36,rain_*.8);`,
  }), was = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nif(vColor.a>.5){${DULL}}`).replace('#include <opaque_fragment>', `if(vColor.a>0.){float sun_=max(dot(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),uTo),0.);outgoingLight+=diffuseColor.rgb*mix(uGlow,vec3(1.,.95,.5)*dot(uGlow,vec3(.33)),.5)*vColor.a*(.09+.75*sun_*sun_*sun_);}
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'plain things'
  return m
}
export const stoneSkin = () => material(pictures('grey_plaster'), {
  ...AT, head: NOISE, body: `${WHERE}float grit_=near_>0.?grain(vAt.xz*70.+vAt.y*vec2(50.,60.),4096.):.5,large_=grain(vAt.xz*9.+vAt.y*7.,4096.),rise_=.0022*grit_+.004*large_;diffuseColor.rgb*=.74+.3*large_+.26*grit_*near_;`,
  normal: `${SOAKED}roughnessFactor=mix(.92,.3,rain_*(.5+.5*smoothstep(0.,.8,up_)));${BUMP('rise_')}`,
})
/** Ash: powder with small coals in it. Nothing on it shines, and the grains break up the light. */
export const ashSkin = () => {
  const m = material({ vertexColors: true, roughness: 1 }, {
    ...AT, head: NOISE, body: `${WHERE}float fine_=grain(vAt.xz*150.,4096.),lump_=grain(vAt.xz*38.,4096.),wide_=grain(vAt.xz*11.+7.,4096.),coal_=smoothstep(.7,.8,grain(vAt.xz*64.+31.,4096.))*smoothstep(.35,.6,wide_),rise_=.004*lump_+.0022*fine_+.006*wide_;
      diffuseColor.rgb*=(.62+.34*wide_+.24*lump_+.3*(fine_-.3)*near_)*vec3(1.18,1.,.74);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.017,.015),.85*coal_);`,
    normal: `${SOAKED}roughnessFactor=1.;${BUMP('rise_')}`,
  }), was = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${DULL}`) }
  m.customProgramCacheKey = () => 'ash'
  return m
}
