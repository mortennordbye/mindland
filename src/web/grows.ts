/**
 * The drawing of "bees" and "plant". All that stands still, the hives, the edge of the hole, a swarm, candles, shoots and fences, is one form for the graphics card, and it is made again only when something of it is different.
 * The bees that fly, the flames of the candles and the smoke are points of one other form, and the shader moves them. So all of it needs five draws and one for the shadow.
 */
import * as THREE from 'three'
import { beeTreesNear, flying, keyOf, putCandles, wild, MOST, BURN_MS, SMOKE, type BeesShown } from '../shared/bees.ts'
import { HOUR } from '../shared/clock.ts'
import { putPlanted, treesNear } from '../shared/land.ts'
import { standing } from '../shared/made.ts'
import { treeOf, type PlantsShown } from '../shared/planted.ts'
import { yearAt, yearDay } from '../shared/seasons.ts'
import type { State } from '../shared/state.ts'
import { terrain } from '../shared/terrain.ts'
import { air, material, NO_MIRROR } from './air.ts'
import { bee, bulge, deep, hive, hole, swarm, type Door } from './bees.ts'
import { Parts } from './parts.ts'
import { fence, isLarge, plant, treeFor } from './planted.ts'
import type { Bare } from './cover.ts'
import type { Garden } from './garden.ts'
import { timberSkin, Wood } from './timber.ts'
import type { Trees } from './trees.ts'

const DOORS = 4, EACH = 150, CANDLES = 8, PUFFS = 14, NEAR = 18, FAR = 60, SMALL = 45
const dots = (time: THREE.IUniform<number>, much: THREE.IUniform<number>, size: THREE.IUniform<number>) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: time, much, size, haze: air.haze },
  // sort 0: a bee at a door, 1: a bee of a swarm, 2: a flame, 3: the light round it, 4: smoke. way: where the door opens, or how much of a candle or of the smoke is left.
  vertexShader: `attribute vec4 way;attribute vec4 own;uniform float t,much,size;varying float vSort,vA,vR;varying vec3 vC;
    void main(){vec3 p=position;float sort=own.w,r=own.x,s=own.y,k=own.z,big=.02;vSort=sort;vA=1.;vR=r;vec2 o=way.xy;
      if(sort<.5){ // it comes out, turns before the hole and flies away to the flowers, or it comes home
        float q=fract(t*(.045+.05*s)+r*7.),back=step(.5,fract(r*31.)),g=back>.5?1.-q:q,far=pow(g,1.7)*(5.+13.*s),wide=(.10+.55*smoothstep(0.,.25,g)*(1.-.55*g))*(.5+k),a=t*(1.6+2.2*r)+r*40.;vec2 side=vec2(o.y,-o.x);
        float turn=(k-.5)*2.2*g;vec2 to=vec2(o.x*cos(turn)-o.y*sin(turn),o.x*sin(turn)+o.y*cos(turn));
        p.xz+=to*far+side*sin(a)*wide+o*abs(cos(a*.7))*wide*.7;p.y+=(r-.5)*.2+sin(a*1.3+s*6.)*wide*.55+far*(.10+.12*s);
        vA=(1.-smoothstep(.8,1.,g))*step(fract(r*17.+s),way.z*much);big=.028;}
      else if(sort<1.5){float a=t*(1.1+1.9*r)*(k>.5?1.:-1.)+r*40.,w=.2+.75*s*s;p+=vec3(sin(a)*w,sin(a*.63+s*9.)*(.2+.35*w),cos(a*.9)*w);vA=step(.12,much)*step(k,.35+.65*much);big=.028;}
      else if(sort<2.5){p.y+=.021;big=.062;}else if(sort<3.5){p.y+=.02;big=.62;}
      else{float q=fract(t*.16+r);p.xz+=o*.18*q+vec2(sin(t*.7+r*9.),cos(t*.6+s*9.))*.13*q+o*.12;p.y+=q*1.5-.42;big=.16+.5*q;vA=way.z*sin(3.1416*q)*.34;}
      vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float px=size*big/max(.05,-m.z);
      if(sort<1.5){vA*=min(1.,px/1.7)*smoothstep(.35,.8,-m.z)*(1.-smoothstep(30.,48.,-m.z));px=max(px,1.7);}
      if(vA<.004)gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=min(px,500.);vC=mix(vec3(.10,.055,.02),vec3(.42,.24,.07),s);}`,
  fragmentShader: `uniform float t;uniform vec3 haze;varying float vSort,vA,vR;varying vec3 vC;
    void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q),cover=0.;vec4 c=vec4(0.);
      if(vSort<1.5){float a=6.28*fract(vR*13.),l=.25+haze.g*1.1;q=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a))*1.75;float body=1.-smoothstep(.5,.68,length(q*vec2(.62,1.55))),wing=(1.-smoothstep(.4,.62,length((q+vec2(-.1,.62))*vec2(1.5,1.))))*.30;vec3 b=vC*mix(.4,1.25,smoothstep(-.3,.3,sin(q.x*8.)));c=vec4((b*body+vec3(.8)*wing*(1.-body))*l/max(.001,max(body,wing)),max(body,wing));cover=c.a;}
      else if(vSort<2.5){float s=sin(t*7.+vR*9.)*sin(t*3.1),x=q.x+.07*s*(1.-q.y)*.5,y=q.y*-1.;float w=.34*sqrt(max(0.,(y+.86)))*pow(max(0.,1.-(y+.86)/1.72),.75),f=1.-smoothstep(w*.55,w+.03,abs(x));f*=step(-.86,y);float h=smoothstep(-.9,-.2,y);c=vec4(mix(vec3(.25,.42,1.)*.5,mix(vec3(2.6,1.75,.75),vec3(2.3,1.05,.22),smoothstep(.1,.8,y)),h),.15*f);cover=f;}
      else if(vSort<3.5){float g=pow(max(0.,1.-d),2.6);c=vec4(vec3(1.,.5,.16),0.);cover=g*.30*vA*(1.-.8*smoothstep(.08,.4,haze.g));}
      else{float g=smoothstep(1.,.1,d+.18*sin(q.x*5.+vR*30.+t)*sin(q.y*4.+vR*11.));c=vec4(vec3(.42)*(.2+.8*haze),g*.6);cover=c.a;}
      if(vSort<1.5||vSort>3.5){c.a*=vA;cover*=vA;}if(cover<.004)discard;gl_FragColor=vec4(c.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*cover,c.a);
    }`,
})

export class Grows {
  readonly root = new THREE.Group()
  /** The shadows must be drawn again. */
  changed = 0
  /** Where a candle burns: the one light for lamps goes there too. */
  lights: THREE.Vector3[] = []
  #trees: Trees
  #t = { value: 0 }; #much = { value: 0 }; #size = { value: 900 }
  #wood: THREE.Mesh | undefined; #rims: THREE.InstancedMesh[] = []; #solid: THREE.Mesh; #inside: THREE.Mesh; #dots: THREE.Points; #near: THREE.InstancedMesh
  doors: Door[] = []
  #had = ''; #flames = ''; #from: { x: number; z: number; land: object; trees: ReturnType<typeof beeTreesNear> } | undefined
  #barks = new Map<string, { bark: ReturnType<Trees['bark']>; skin: ReturnType<Trees['skin']> }>()
  #planted = ''
  constructor(garden: Garden) {
    const plain = garden.made.materials.plain; this.#trees = garden.trees; garden.small = b => this.#clear(b)
    const mesh = <T extends THREE.Object3D>(m: T) => { m.frustumCulled = false; m.visible = false; this.root.add(m); return m }
    this.#solid = mesh(new THREE.Mesh(new THREE.BufferGeometry(), plain)); this.#solid.castShadow = this.#solid.receiveShadow = true
    this.#inside = mesh(new THREE.Mesh(new THREE.BufferGeometry(), deep(this.#t, this.#much))); this.#inside.receiveShadow = true
    const g = new THREE.BufferGeometry(), n = DOORS * EACH + CANDLES * 2 + 2 * PUFFS; for (const [k, m] of [['position', 3], ['way', 4], ['own', 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * m), m))
    this.#dots = mesh(new THREE.Points(g, dots(this.#t, this.#much, this.#size))); this.#dots.renderOrder = 6; this.#dots.layers.set(NO_MIRROR)
    this.#near = mesh(new THREE.InstancedMesh(bee(), material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }, { snow: 0 }), NEAR)); this.#near.layers.set(NO_MIRROR)
  }

  update(b: BeesShown | undefined, l: PlantsShown | undefined, s: State, now: number, t: number, camera: THREE.Camera, high: number, phone: boolean) {
    const { x, z } = camera.position, land = terrain(), day = yearDay(now, s), y = yearAt(now, s)
    putCandles(b?.candles); this.#t.value = t % 1000; this.#much.value = b ? flying(now, s) : 0; this.#size.value = high * camera.projectionMatrix.elements[5]!
    this.#own(l)
    if (!this.#from || this.#from.land !== land || Math.hypot(this.#from.x - x, this.#from.z - z) > 6) { this.#from = { x, z, land, trees: beeTreesNear(x, z, FAR + 6) } }
    const near = (o: { x: number; z: number }, r: number) => Math.hypot(o.x - x, o.z - z) < r, step = (c: number) => Math.round((c / MOST) * 5) / 5
    const trees = b ? this.#from.trees.filter(t => near(t, FAR)).slice(0, DOORS) : [], homes = b ? b.homes.filter(h => h.of !== 'tree' && near(h, FAR)) : [], hang = b?.swarm && near(b.swarm, FAR) ? b.swarm : undefined, candles = (b?.candles ?? []).filter(c => c.until > now && near(c, SMALL)).slice(0, CANDLES)
    const tall = (l?.all ?? []).filter(p => isLarge(p) && near(p, SMALL)), small = (l?.all ?? []).filter(p => !isLarge(p) && near(p, phone ? SMALL * 0.6 : SMALL)), left = (c: { until: number }) => Math.min(1, (c.until - now) / BURN_MS), smoke = (h?: { smoke?: number }) => (h?.smoke && now - h.smoke < SMOKE * HOUR && now >= h.smoke ? h.smoke : undefined)
    const own = trees.map(t => ({ tree: t, home: b!.homes.find(h => h.of === 'tree' && keyOf(h) === keyOf(t)), comb: 0 })).map(o => ({ ...o, comb: o.home ? (o.home.dead ? Math.min(0.3, o.home.comb) : o.home.comb) : step(wild(day)) }))
    const season = `${Math.round(y.leaves * 5)},${Math.round(y.fall * 5)}`
    const key = [own.map(o => `${keyOf(o.tree)}${o.comb}${o.home?.dead ?? ''}${smoke(o.home) ?? ''}`), homes.map(h => `${h.x},${h.z}${h.of}${h.dead ?? ''}${h.empty ?? ''}${smoke(h) ?? ''}`), hang && `${hang.x},${hang.z}`, candles.map(c => `${c.x},${c.z},${Math.ceil(left(c) * 6)}`), small.length && [season, small.map(p => JSON.stringify(p))], tall.map(p => p.id + (p.fence ? 'f' : ''))].join('|')
    if (key !== this.#had) {
      this.#had = key; this.changed++
      const o = new Parts(11), insides: THREE.BufferGeometry[] = []; this.doors = []; this.lights = []
      for (const r of this.#rims) { this.root.remove(r); r.geometry.dispose(); r.dispose() } this.#rims = []
      o.begin({ id: 'grows', craft: 1 }, new THREE.Matrix4())
      for (const e of own) { const k = keyOf(e.tree); let bark = this.#barks.get(k); if (!bark) { if (this.#barks.size > 12) this.#barks.clear(); this.#barks.set(k, (bark = { bark: this.#trees.bark(e.tree), skin: this.#trees.skin(e.tree) })) } const h = hole(o, e, bark.bark, bark.skin); if (h) { insides.push(h.inside); this.#rims.push(h.rim); this.root.add(h.rim); this.doors.push({ ...h.door, smoke: smoke(e.home) ? 1 : 0 }) } }
      const wood = new Wood(7)
      for (const h of homes) this.doors.push({ ...hive(o, wood, h), smoke: smoke(h) ? 1 : 0 })
      if (hang) this.doors.push(swarm(o, hang, treesNear(hang.x, hang.z, 7).sort((a, b) => Math.hypot(a.x - hang.x, a.z - hang.z) - Math.hypot(b.x - hang.x, b.z - hang.z))[0]))
      for (const c of candles) {
        const h = 0.035 + 0.11 * left(c), y = standing(s.built, c.x, c.z), g = new THREE.CylinderGeometry(0.0165, 0.019, h, 14, 4), q = g.attributes.position!; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getX(i), q.getZ(i)), k = 1 + 0.07 * Math.sin(a * 3 + c.x) * Math.sin(q.getY(i) * 60); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k) }
        g.computeVertexNormals(); o.painted(g, i => { const v = Math.max(0, q.getY(i) / h + 0.5), k = 1.6 + 3 * v ** 3; return [1.05 * k, 0.5 * k, 0.09 * k] }, [c.x, y + h / 2, c.z], undefined, undefined, 0.6); /* the flame shines through its top */ o.plain(new THREE.CylinderGeometry(0.03, 0.036, 0.012, 14), 0xc8953a, [c.x, y + 0.006, c.z]); o.plain(new THREE.CylinderGeometry(0.0018, 0.0022, 0.016, 5), 0x15100c, [c.x, y + h + 0.006, c.z]) // the wax that ran down makes its foot
        for (let i = 0; i < 3; i++) { const a = i * 2.3 + c.z; o.plain(new THREE.SphereGeometry(0.0055, 6, 5).scale(1, 2.6, 1), 0xe0ae50, [c.x + Math.sin(a) * 0.0175, y + h - 0.014 - 0.012 * i, c.z + Math.cos(a) * 0.0175]) }
        this.lights.push(new THREE.Vector3(c.x, y + h + 0.05, c.z))
      }
      for (const p of tall) if (p.fence) fence(o, p)
      for (const p of small) plant(o, p, y.leaves, y.fall, Math.max(0.15, Math.min(1, 4 / small.length)))
      this.#spots = [...homes.map(h => ({ x: h.x, z: h.z, r: 0.36 })), ...candles.map(c => ({ x: c.x, z: c.z, r: 0.3 })), ...small.map(p => ({ x: p.x, z: p.z, r: p.fence ? 0.4 : 0.24 })), ...tall.map(p => ({ x: p.x, z: p.z, r: 0.45 })), ...own.flatMap((e, i) => (e.home?.dead && this.doors[i] ? [{ x: this.doors[i].x + this.doors[i].out[0] * 0.45, z: this.doors[i].z + this.doors[i].out[1] * 0.45, r: 0.5 }] : []))]
      this.#where = `|${this.#spots.map(o => `${o.x.toFixed(1)},${o.z.toFixed(1)},${o.r}`).join()}`
      // The pictures of bark and string come with the first hive.
      if (homes.length && !this.#wood) { this.#wood = new THREE.Mesh(new THREE.BufferGeometry(), timberSkin()); this.#wood.frustumCulled = false; this.#wood.castShadow = this.#wood.receiveShadow = true; this.root.add(this.#wood) }
      if (this.#wood) this.#form(this.#wood, homes.length ? wood.geo() : null)
      this.#form(this.#solid, o.merged('plain')); this.#form(this.#inside, insides.length ? joined(insides) : null)
      this.doors.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); this.#points()
    }
    this.#dots.visible = this.lights.length > 0 || this.doors.some(d => d.smoke || (d.many && (d.swarm || this.#much.value > 0)))
    this.#crawl(t, camera.position)
  }
  /** Round these the grass is short, and no bush stands there: he goes there, and one sees them. */
  #spots: { x: number; z: number; r: number }[] = []; #where = ''; #bare: { of: Bare; where: string; all: Bare } | undefined
  #clear(his: Bare): Bare {
    if (!this.#spots.length) return his
    if (this.#bare?.of === his && this.#bare.where === this.#where) return this.#bare.all
    const all = this.#spots, off = (x: number, z: number) => all.reduce((n, o) => Math.min(n, Math.hypot(o.x - x, o.z - z) / o.r), 9)
    this.#bare = { of: his, where: this.#where, all: { key: his.key + this.#where, where: his.where + this.#where, near: [...his.near, ...all.map(o => ({ ...o, r: o.r * 2.2 }))], at: (x, z) => his.at(x, z) || off(x, z) < 1, low: (x, z) => (his.low?.(x, z) ?? 1) * Math.min(1, 0.35 + 0.65 * Math.max(0, (off(x, z) - 1) / 1.2)) } }
    return this.#bare.all
  }
  /** The larger ones are trees of the land in this window too: for his way, his axe and the shade. */
  #own(l: PlantsShown | undefined) {
    const key = l?.key ?? ''
    if (key === this.#planted) return
    this.#planted = key; this.changed++
    putPlanted((l?.all ?? []).flatMap(p => (p.dead ? [] : treeOf(p) ?? []))); this.#trees.planted((l?.all ?? []).filter(isLarge).map(treeFor))
  }
  #form(m: THREE.Mesh, g: THREE.BufferGeometry | null) { m.geometry.dispose(); m.visible = !!g; m.geometry = g ?? new THREE.BufferGeometry() }
  #points() {
    const g = this.#dots.geometry, [p, w, o] = ['position', 'way', 'own'].map(k => g.attributes[k]!) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute]; let i = 0
    const own = (k: number, n: number) => { const v = Math.sin(k * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v) }, add = (d: { x: number; y: number; z: number }, way: number[], sort: number) => { p.setXYZ(i, d.x, d.y, d.z); w.setXYZW(i, way[0]!, way[1]!, way[2]!, 0); o.setXYZW(i, own(i, 1), own(i, 2), own(i, 3), sort); i++ }
    for (const d of this.doors.slice(0, DOORS)) if (d.many) for (let k = 0; k < EACH; k++) add(d, [...d.out, d.many], d.swarm ? 1 : 0)
    for (const d of this.doors.filter(d => d.smoke).slice(0, 2)) for (let k = 0; k < PUFFS; k++) add(d, [...d.out, 1], 4)
    for (const l of this.lights) for (const sort of [3, 2]) add({ x: l.x, y: l.y - 0.035, z: l.z }, [0, 1, 1], sort)
    g.setDrawRange(0, i); for (const a of [p, w, o]) a.needsUpdate = true
  }
  /** The few that sit and walk at the nearest door, and turn before it. */
  #crawl(t: number, eye: THREE.Vector3) {
    const d = this.doors[0], on = !!d && d.many > 0 && Math.hypot(d.x - eye.x, d.y - eye.y, d.z - eye.z) < 7 && (this.#much.value > 0.05 || !!d.swarm)
    this.#near.visible = on
    if (!on) return
    const side = [d.out[1], -d.out[0]], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), face = Math.atan2(...d.out), quiet = d.smoke ? 0.15 : 1
    for (let i = 0; i < NEAR; i++) {
      const r = (i * 0.618034 + d.seed) % 1, a = i * 2.4 + quiet * 0.5 * Math.sin(t * (0.21 + 0.2 * r) + i * 3), sits = d.swarm ? i < 14 : i < 12
      if (d.swarm && sits) { const v = 0.15 + 0.7 * r, w = 0.15 * bulge(v) * 1.07; P.set(d.x + Math.sin(a) * w, d.y + 0.21 - v * 0.46, d.z + Math.cos(a) * w); Q.setFromEuler(E.set(1.45, a, r * 6, 'YXZ')) }
      else if (sits) { const k = 1.2 + 0.38 * r, u = Math.cos(a) * d.wide * k, v = Math.sin(a) * d.high * k; P.set(d.x + side[0]! * u - d.out[0] * 0.012, d.y + v, d.z + side[1]! * u - d.out[1] * 0.012); Q.setFromEuler(E.set(-1.5708, face, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.9 + Math.sin(t * 0.7 * quiet + i) * 0.8)) }
      else { const q = t * (0.7 + 0.5 * r) + i * 5, off = 0.22 + 0.3 * r + 0.12 * Math.sin(q * 0.7), u = Math.sin(q) * 0.3, v = 0.16 * Math.sin(q * 1.7 + i); P.set(d.x + d.out[0] * off + side[0]! * u, d.y + v, d.z + d.out[1] * off + side[1]! * u); Q.setFromEuler(E.set(0, Math.atan2(side[0]! * Math.cos(q), side[1]! * Math.cos(q)), 0)) }
      this.#near.setMatrixAt(i, M.compose(P, Q, S.setScalar(sits || this.#much.value > r * 0.8 ? 0.026 : 0)))
    }
    this.#near.instanceMatrix.needsUpdate = true
  }
}
function joined(all: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), index: number[] = []; let n = 0
  for (const k of ['position', 'normal', 'aFlat', 'aOut']) g.setAttribute(k, new THREE.Float32BufferAttribute(all.flatMap(o => [...o.attributes[k]!.array]), all[0]!.attributes[k]!.itemSize))
  for (const o of all) { index.push(...[...o.index!.array].map(i => i + n)); n += o.attributes.position!.count }
  g.setIndex(index); return g
}
