/** The clouds. How many there are is a function of the time and of the rain that the world really has, so every window shows the same sky. The shape comes from noise made here once. */
import * as THREE from 'three'
import { HOUR, MINUTE } from '../shared/clock.ts'
import { skyAt } from '../shared/hand.ts'
import { mist, rainAt, snowfall, type Since } from '../shared/seasons.ts'
import { chance } from '../shared/weather.ts'

const FAR = 90 * MINUTE // rain that is further away than this gives no more clouds
/** How much of the sky the clouds cover, 0 to 1. They gather before a shower and go after it, there are few under a clear sky that was sent, and in mist one sees none. */
export function cloudy(now: number, life: Since): number {
  const n = now / (3 * HOUR), i = Math.floor(n), k = n - i, e = k * k * (3 - 2 * k), fair = 0.26 + 0.34 * (chance(i, 71) * (1 - e) + chance(i + 1, 71) * e)
  // All of it goes slowly: the clouds close the sky just when the first drop falls, and go in the hour and a half after the last one.
  const falls = (t: number) => rainAt(t, life) > 0 || snowfall(t, life) > 0
  let near = falls(now) ? 0 : FAR // how long it is to the nearest rain
  for (const way of near ? [-1, 1] : []) for (let q = 5 * MINUTE; q <= near; q += 5 * MINUTE) if (falls(now + way * q)) {
    let dry = q - 5 * MINUTE, wet = q
    while (wet - dry > 500) { const k = (dry + wet) / 2; if (falls(now + way * k)) wet = k; else dry = k }
    near = Math.min(near, wet)
    break
  }
  const wet = Math.min(1, (FAR - near) / FAR)
  return Math.max(0, (fair + (0.95 - fair) * wet) * (1 - 0.8 * skyAt('sun', now, life.sky)) * Math.max(0, 1 - 2.2 * mist(now, life)))
}

/** Two kinds of noise that repeat: large soft heaps, and small ones for the edge. */
function heaps(): THREE.DataTexture {
  const W = 256, to = new Uint8Array(W * W * 4)
  const layer = (n: number, salt: number) => { const g = Array.from({ length: n * n }, (_, i) => chance(i, salt)); return (x: number, y: number) => { const u = (x / W) * n, v = (y / W) * n, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, s = p * p * (3 - 2 * p), t = q * q * (3 - 2 * q), at = (i: number, j: number) => g[(j % n) * n + (i % n)]!; return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t } }
  const sum = (sizes: number[], salt: number) => { const all = sizes.map((n, i) => layer(n, salt + i)); return (x: number, y: number) => { let s = 0, w = 0; all.forEach((f, i) => { const k = 0.55 ** i; s += k * f(x, y); w += k }); return s / w } }
  const big = sum([5, 11, 23, 47, 95], 80), small = sum([13, 29, 61, 127], 90)
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) to.set([255 * big(x, y), 255 * Math.min(1, 1.9 * Math.abs(2 * small(x, y) - 1)), 0, 255], (y * W + x) * 4)
  return Object.assign(new THREE.DataTexture(to, W, W), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true })
}

/** cloud: how much there is, how far they drifted, and how much light the ones in the night get. */
export const clouds = { uHeaps: { value: null as THREE.Texture | null }, uCloud: { value: new THREE.Vector4() }, uSunny: { value: new THREE.Color() }, uShady: { value: new THREE.Color() } }
export function openClouds() { clouds.uHeaps.value ??= heaps(); return clouds }

/** Puts the clouds over a sky colour c. d: where one looks, to: where the sun or the moon is. They leave the sun and the moon free. */
export const CLOUDS = `uniform sampler2D uHeaps;uniform vec4 uCloud;uniform vec3 uSunny,uShady;
float heap(vec2 p){return texture2D(uHeaps,p).r*.8+texture2D(uHeaps,p*3.+uCloud.zz).g*.2;}
vec3 clouded(vec3 c,vec3 d,vec3 to,vec3 moon,float fair){if(uCloud.x<.02||d.y<.015)return c;
  vec2 o_=d.xz/(d.y+.14)*.115,p=o_+uCloud.yz;float low=.66-.36*uCloud.x-.28*smoothstep(.8,.95,uCloud.x),a=heap(p),k=smoothstep(low,low+.17,a);
  float b=texture2D(uHeaps,p+to.xz*.035+.004).r*.8+.09,s=max(dot(d,to),0.),lit=clamp(.62+(a-b)*3.4,0.,1.),thick=smoothstep(low+.02,low+.26,a);
  float open=1.-fair*max(smoothstep(.985,.9985,s),smoothstep(.985,.998,dot(d,moon)));
  vec3 o=mix(uShady,uSunny,lit*(1.-.45*thick))+uSunny*pow(s,9.)*(1.-thick)*.55*fair;
  float thin=smoothstep(.52,.8,texture2D(uHeaps,vec2(o_.x*.55+o_.y*.2,o_.y*1.7)+uCloud.yy).r)*.3*fair; // the high thin ones
  c=mix(c,mix(c,uSunny,.7),thin*open*smoothstep(.05,.3,d.y));
  return mix(c,o,k*.9*open*smoothstep(.02,.16,d.y));}`
