import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { height, inCave } from '../shared/land.ts'
import { terrain } from '../shared/terrain.ts'
import { homeAt, homesOf, local as placeIn, within } from '../shared/made.ts'
import { clockTime, dayNumber, dayOf, hourOf, partOfDay, until } from '../shared/clock.ts'
import { sits } from '../shared/gestures.ts'
import { learn } from '../shared/kinds.ts'
import { live, LOW, needs, type Needs, type State, type View } from '../shared/state.ts'
import { shifted } from '../shared/beasts.ts'
import { isLight, lightHours, seasonOf } from '../shared/seasons.ts'
import type { Eye } from './hand.ts'
import { Fly, freeSide, goRound, hidden, openSide, photoFrom } from './fly.ts'
import { names } from './names.ts'
import { JOINTS } from './found.ts'
import { changes } from './ground.ts'
import { openPress } from './press.ts'
import { followed, riseOf, roomAt } from './sight.ts'
import { stream } from './stream.ts'
import { renewal } from './renew.ts'
import { lookBack } from './past.ts'
import { openThings } from './belongings.ts'
import { HisTime } from './his-time.ts'
import { openHowMade } from './howmade.ts'
import { openLearned } from './learned.ts'
import { openMap } from './map.ts'
import { earAt, openSound } from './sound.ts'
import { places } from './known.ts'
import { ageOf, howHeIs, sameWorld } from './life.ts'
import { doesFor, doing, eyesOf, lastOf, left, lightOf, mindWords, ofHim, progress } from './words.ts'
import { far, file, watchLoading } from './loading.ts'
import { talk } from './talk.ts'
import { openPage } from './page.ts'
import { isPhone, onSide, openPhone, writeDoes } from './phone.ts'
import type { Aim } from './progress.ts'
import { openMind } from './onmind.ts'
import { Raccoon } from './raccoon.ts'
import { letters } from './letters.ts'
import { typing } from './keys.ts'
import { touch } from './touch.ts'
import { keep, read } from './store.ts'
import { loaded, NO_MIRROR, whole, type Quality } from './air.ts'
import { Garden } from './garden.ts'
import { Pace } from './pace.ts'
import { Parts } from './parts.ts'
import { heap } from './goods.ts'
import { thing } from './things.ts'
import { Pieces } from './pieces.ts'
import { caveTurn } from './rocks.ts'
import { Scene } from './scene.ts'
import { openStage } from './stage.ts'
import { keepPlace, samePlace } from '../shared/work.ts'
import { wrappedButton } from './ready.ts'

watchLoading()
type Behind = { show(on: boolean): void; isOpen(): boolean; follow(at: number | undefined): void; hand: { show(on: boolean): void; isOn(): boolean; listed(): boolean; high(): number } }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const params = new URLSearchParams(location.search), eyes = params.has('eyes'), local = location.hostname === '127.0.0.1'
const phone = Math.min(innerWidth, innerHeight) < 600
const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('world'), antialias: true, preserveDrawingBuffer: eyes })
const quality: Quality = eyes ? { exact: true, grass: 9000, flowers: 0.6, shadow: 1024, mirror: 512, reach: 210 } : phone ? { grass: 14000, flowers: 0.5, shadow: 1024, mirror: 512, reach: 260 } : { grass: 34000, flowers: 1, shadow: 2048, mirror: 768, reach: 420 }
/** The land of this world. It comes with the first news. */
const pieces = new Pieces(quality.reach)
let began: View['state'] | undefined
/** False when this is another world than the one that the page began with. */
const openLand = (s: View['state']) => { if (began && !sameWorld(began, s)) return false; began ??= s; if (!pieces.isOpen) pieces.open(s.land, s.x, s.z); return true }
// The graphics card can forget everything, for example after a sleep. Some pictures are made only once, so the page begins again.
let forgot = false
renderer.domElement.addEventListener('webglcontextlost', () => { forgot = true })
renderer.domElement.addEventListener('webglcontextrestored', () => { if (!eyes) location.reload() })
// The news begin before the models are here, so the land is made in the same time.
let told: View['ground'] // the world says all of it when the contact begins, and then only when it is another one
let first: View | undefined, take: ((v: View) => void) | undefined, contact = (_: boolean) => {}
if (!eyes) stream('news?kinds', { message: d => { const v = JSON.parse(d) as View; learn(v.kinds); if (v.ground) told = v.ground; else if (told) v.ground = told; keepPlace(v.state.activity, v.place); if (!openLand(v.state)) return location.reload(); if (take) take(v); else first = v } }, ok => { if (ok) told = undefined; contact(ok) })
const [garden, body] = await Promise.all([Garden.load(quality, pieces), file('raccoon.bin', 0, 0)])
const bare = body.slice(0) // a body changes the numbers that it is made from
const raccoon = new Raccoon(body, eyes ? 2 : phone ? 14 : 22)
const land = new Scene(renderer, raccoon, garden, quality)
land.another = () => new Raccoon(bare.slice(0), eyes ? 2 : phone ? 8 : 14)
await loaded(); far(90)

if (eyes) {
  // The server opens this page in its own hidden browser and asks it for a picture.
  renderer.setSize(560, 420, false)
  const camera = new THREE.PerspectiveCamera(68, 560 / 420, 0.05, 500)
  camera.layers.enable(NO_MIRROR)
  // The picture waits for all the land that he can see, so he never sees half of it.
  Object.assign(window, { see: async (v: View) => {
    learn(v.kinds)
    const well = () => { if (forgot || renderer.getContext().isContextLost()) throw new Error('the graphics card forgot the pictures') } // the server then opens a new browser
    well()
    if (!openLand(v.state)) throw new Error('this is another world')
    await pieces.ready(v.state.x, v.state.z, quality.reach)
    garden.made.page(v.page?.title ?? null)
    land.ground.take(v.ground); land.next = v.next
    await land.near(v.state, v.now, camera)
    await whole(() => land.eyes(v.state, v.now, camera))
    const picture = renderer.domElement.toDataURL('image/jpeg', 0.82)
    well()
    return picture
  } })
} else {
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 900)
  camera.layers.enable(NO_MIRROR)
  const orbit = new OrbitControls(camera, renderer.domElement), stand = local && params.get('cam')?.split(',').map(Number) // a fixed camera for pictures: x,y,z and what it looks at
  Object.assign(orbit, { enableDamping: true, screenSpacePanning: false, minDistance: 2.2, maxDistance: 45, minPolarAngle: 0.6, maxPolarAngle: 1.62 })
  // The number of pixels follows the speed of the computer: fewer when too many frames come late.
  const most = Math.min(devicePixelRatio, 1.5), pace = new Pace(most)
  let behind: Behind | undefined
  let flying = false
  const wide = () => (flying ? 62 : camera.aspect < 1 ? 48 : 34)
  let rise = 0, risen = 0, left = 0, lefts = 0 // on a narrow screen the boxes stand over and under him, and the picture goes up or down to the free part. On a phone on its side they stand to his left. risen, lefts: how far it is
  const room = () => {
    const seen = (all: string) => [...document.querySelectorAll(all)].map(e => e.getBoundingClientRect()).filter(r => r.height)
    left = onSide() && !fly.on && !document.body.classList.contains('details') ? Math.round(Math.max(0, ...seen('#needs, #mind, [data-shows~=time] #time').map(r => r.right)) / 2) : 0
    if (innerWidth > 700 || fly.on || onSide()) return void (rise = 0)
    const list = behind?.hand.listed() ? 16 + behind.hand.high() : 0
    rise = riseOf(innerHeight, Math.max(0, ...seen('#head > *').map(r => r.bottom)), Math.min(innerHeight - list, ...(document.body.classList.contains('details') && innerWidth <= 600 ? [$('panel').offsetTop] : seen('#foot > :not(#menu)').map(r => r.top))))
  }
  const resize = () => {
    renderer.setPixelRatio(pace.sharp)
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.fov = wide()
    shiftView()
  }
  const shiftView = () => {
    // With the overlay or the details open, he stands in the middle of the free part.
    const aside = innerHeight <= 500 || innerWidth <= 700 ? 0 : innerWidth <= 900 ? (innerWidth - 362) / 2 : 85, by = behind?.isOpen() || behind?.hand.listed() ? aside : document.body.classList.contains('details') && innerWidth > 600 ? 190 : 0, to = by - lefts
    if (to || risen) camera.setViewOffset(innerWidth, innerHeight, to, risen, innerWidth, innerHeight)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()

  const page = openPage(), his = new HisTime()
  let view: View | undefined, early: View | undefined, last = performance.now(), placed = false
  // For looking at another time of day on this computer only. It changes the picture, not the world.
  const hour = params.get('hour')
  const shift = !local ? 0 : hour ? until(Number(hour), Date.now()) : params.has('at') ? Date.parse(params.get('at')!) - Date.now() : 0
  contact = ok => document.body.classList.toggle('lost', !ok)
  take = async v => {
    his.take(v.now, v.speed)
    if (!view) { early = v; await pieces.ready(v.state.x, v.state.z, 45, share => far(90 + 8 * share)); if (early !== v) return }
    renew.build(v.build)
    view = v; past.news(view); refresh(); mail(view); words(view)
    if (!past.on) write(view)
  }
  const typed = (id: string) => !!$<HTMLInputElement>(id).value.trim()
  const renew = renewal(() => past.on || covered || typed('words') || typed('page') || document.body.classList.contains('lost'), () => location.reload(), document.documentElement.dataset.build)
  // Between two messages the window works out the weather, the warmth and the plants itself, with the same rules as the world.
  const refresh = () => { if (view && !document.hidden) { const now = his.now; view.state = live(view.state, now); if (!past.on) { bars(barsOf(view, now)); $('doing').textContent = doing(view.state, sits(view.state, now)); writeDoes($('does'), doesFor(view.state, now, sits(view.state, now), !!view.speed)); work(view.state, now); how({ ...view, now }) } } }
  $('open').addEventListener('click', () => { const v = past.now ?? view; if (v) sees(v) })
  const learned = openLearned()
  const write = (v: View) => { document.body.classList.toggle('gone', !!view?.state.died); panel(v, !past.on); learned(v.next?.wise); how(v); garden.made.page(v.page?.title ?? null); page(v.page ?? null) }
  // The window can show a moment of the past. The news from the world still come, and wait.
  const past = lookBack({ live: () => view && { view, now: his.now }, own: () => !!behind?.isOpen(), changed: whole => { const v = past.now ?? view; if (!v) return; if (whole) write(v); else how(v); bars(barsOf(v, v.now)); behind?.follow(past.at) } })
  // His life as a page. It takes pictures of old days with this same scene, so the scene itself waits while it is open.
  let covered = false, settle = false
  past.story.onclick = async () => {
    const path = '/progress.js', page = await (import(path) as Promise<{ default(o: object): void }>).catch(() => null)
    if (!page) return past.tell('His life could not be read.')
    page.default({ map, past, own: !!behind?.isOpen(), name: view?.name ?? '', state: view?.state, cover: (on: boolean) => { covered = on; sound.quiet(on); settle = true; last = performance.now(); if (!on) { resize(); const v = past.now ?? view; if (v) write(v) } }, picture, places })
  }
  /** One picture of a moment, from a side where no tree and no wall stands in the way. */
  const picture = async (c: HTMLCanvasElement, v: View, { at: [x, z], far, turn }: Aim) => {
    await pieces.ready(x, z, Math.min(240, quality.reach))
    if (!covered) return // the page was closed in the meantime
    const cam = new THREE.PerspectiveCamera(40, c.width / c.height, 0.05, 900), y = height(x, z), { x: px, z: pz, far: away } = photoFrom({ x, z, ...(turn !== undefined && { turn }) }, far, v.state.built)
    cam.layers.enable(NO_MIRROR)
    cam.position.set(px, Math.max(y, height(px, pz)) + 0.36 * away, pz); cam.lookAt(x, y + 0.09 * away, z); cam.updateMatrixWorld()
    renderer.setPixelRatio(1); renderer.setSize(c.width, c.height, false)
    garden.made.page(v.page?.title ?? null)
    land.ground.take(v.ground); land.next = v.next
    land.update(v.state, v.now, 100, cam, true)
    renderer.shadowMap.needsUpdate = true
    renderer.render(land.scene, cam)
    c.getContext('2d')!.drawImage(renderer.domElement, 0, 0, c.width, c.height)
    settle = true
  }
  const atNow = () => { const v = past.now ?? view; return v && { s: v.state, next: v.next, now: past.now ? v.now : his.now, way: past.way, been: past.been } }, flyTo = (x: number, z: number) => { if (!fly.on) { orbit.enabled = false; fly.start(); setFollow(false) } fly.to(x, z) }
  const map = openMap({ tile: (how, i, j) => pieces.tile(how, i, j), shown: atNow, wet: () => land.ground.wet, fly: flyTo, back: () => setFollow(true) })
  setInterval(openThings({ map, shown: atNow, fly: flyTo }), 500)
  setInterval(openHowMade({ shown: atNow, areas: () => (past.now ?? view)?.ground?.areas }), 2000)
  setInterval(refresh, 1000)
  setInterval(room, 250)
  setInterval(renew.look, 1000)
  document.addEventListener('visibilitychange', refresh)

  // You are a ghost: moving changes only this window. The camera follows the raccoon until you move.
  const ahead = new THREE.Vector3(), before = new THREE.Vector3()
  const setFollow = (on: boolean) => {
    if (on && fly.on) { // from where you are, the camera comes back to him
      camera.getWorldDirection(ahead)
      fly.stop(); orbit.enabled = true
      orbit.target.copy(camera.position).addScaledVector(ahead, 6.4)
      due = front !== null; moved = -1e9
    }
    follow = on; $('follow').hidden = on; flying = fly.on; document.body.classList.toggle('flies', flying)
  }
  const fly = new Fly(camera, renderer.domElement, () => { orbit.enabled = false; fly.start(); setFollow(false) })
  touch($('move'), fly)
  let follow = true
  addEventListener('keydown', e => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'KeyF') setFollow(true)
    // One press closes one thing: the letter (letters.ts), then the admin page, then the details.
    if (e.code === 'Escape' && !$('post').getClientRects().length) { if (behind?.isOpen()) $('admin').click(); else if (document.body.classList.contains('details')) $('open').click() }
    if (e.code === 'KeyB' && !e.repeat) showBars(!!$('needs').hidden)
  })
  // The button is there when this address has the page behind the scenes. It lies over the garden, so you see him while you read.
  const eye: Eye = { // for the hand of the owner, which is a part of that page
    canvas: renderer.domElement, world: () => (view && !past.on ? { s: view.state, now: his.now, kinds: view.kinds, grove: view.next?.grove } : undefined),
    ray: (x, y) => { const p = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera), c = camera.position; return { from: c.toArray(), way: p.sub(c).normalize().toArray() } },
    screen: p => { const v = new THREE.Vector3(...p).project(camera); return v.z > 1 ? null : [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight] },
    kit: () => ({
      three: { WebGLRenderer: THREE.WebGLRenderer, PMREMGenerator: THREE.PMREMGenerator, Scene: THREE.Scene, FogExp2: THREE.FogExp2, DirectionalLight: THREE.DirectionalLight, HemisphereLight: THREE.HemisphereLight, PerspectiveCamera: THREE.PerspectiveCamera, Box3: THREE.Box3, Sphere: THREE.Sphere, Vector3: THREE.Vector3, Color: THREE.Color, Mesh: THREE.Mesh, BoxGeometry: THREE.BoxGeometry, MeshBasicMaterial: THREE.MeshBasicMaterial },
      goods: what => { const o = new Parts(7), to = new THREE.Group(); heap(o, { [what]: { n: 1, old: 0, wet: 0 } }); o.into(to, garden.made.materials); return to }, find: thing,
    }),
    changed: () => { const on = !!behind?.hand.isOn(); $('hand').setAttribute('aria-pressed', String(on)); if (on && document.pointerLockElement) document.exitPointerLock(); resize() },
  }
  // With the Hand on, or the admin page open, a press is for the Hand.
  const handed = () => (!!behind?.isOpen() || !!behind?.hand.isOn()) && !past.on
  const press = openPress({ canvas: eye.canvas, ray: eye.ray, screen: eye.screen, off: () => covered || handed(), shown: () => { const v = atNow(); return v && { s: v.s, now: v.now, next: v.next, name: view!.name, him: () => raccoon.joints(JOINTS), laid: (x: number, z: number) => changes.laid(x, z) } } })
  fly.clicks = () => !!behind?.isOpen() || handed() || press.takes()
  const behindScenes = (has: boolean) => {
    const button = $('admin'), hand = $('hand'), path = '/admin.js'
    // Both buttons are in one file, and the first press on one of them brings it.
    const load = async () => { behind ??= await (await import(path) as { default: (eye: Eye) => Promise<Behind> }).default(eye); behind.follow(past.at); return behind }
    const once = (what: (it: Behind) => void) => async () => { for (const o of [button, hand]) o.setAttribute('disabled', ''); try { what(await load()) } finally { for (const o of [button, hand]) o.removeAttribute('disabled') } }
    if (!has) { if (params.has('admin')) $('moved').hidden = false; return }
    button.hidden = hand.hidden = false
    const mind = openMind(() => { const v = past.now ?? view; return v && { at: past.at, thought: v.state.lastThought, day: dayNumber(v.state.born, past.now ? v.now : his.now), dead: !!v.state.died } })
    setInterval(mind, 500); small.place()
    const details = () => { if (document.body.classList.contains('details')) $('open').click() }
    button.onclick = once(it => {
      const on = !it.isOpen()
      if (on) details()
      it.show(on); past.repaint()
      button.setAttribute('aria-expanded', String(on)); button.textContent = on ? 'Close admin' : 'Admin'
      $('open').hidden = on
      resize()
    })
    hand.onclick = once(it => { const on = !it.hand.isOn(); if (on) details(); it.hand.show(on) })
    $('open').addEventListener('click', () => { if (document.body.classList.contains('details') && behind?.hand.isOn()) behind.hand.show(false) }) // they stand in the same place
    if (params.has('admin')) button.click()
  }
  void fetch('/admin.js', { method: 'HEAD' }).then(r => r.ok, () => false).then(behindScenes)
  $('needs').onclick = () => showBars(false)
  $('more').onclick = e => { e.stopPropagation(); keep('all bars', read('all bars') === 'on' ? 'off' : 'on'); if (shown) bars(shown) }
  $('show').onclick = () => showBars(true)
  const used = names($<HTMLInputElement>('who'), $<HTMLInputElement>('from'))
  const words = talk(used)
  const mail = letters(used)
  $('follow').onclick = () => setFollow(true)
  const sound = openSound()
  // Wrapped plays moments of the past in this same scene, so the scene itself waits, as for the page of his life.
  const stage = openStage({ renderer, land, garden, pieces, reach: quality.reach })
  const wrap = wrappedButton({ now: () => view && { now: view.state.died?.at ?? his.now, time: his.now, life: view.state, dead: !!view.state.died }, failed: () => past.tell('Wrapped could not be read.'), given: () => ({
    own: !!behind?.isOpen(), stage, reel: past.reel, record: sound.record, hear: (v, now) => sound.frame(v.state, now, () => earAt(raccoon.root.position.x, raccoon.root.position.y, raccoon.root.position.z)),
    cover: (on: boolean) => { covered = on; settle = true; last = performance.now(); if (!on) { resize(); const v = past.now ?? view; if (v) write(v) } },
  }) })
  past.story.after(wrap.button, ...sound.nodes)
  const small = openPhone({ bars: on => { openBars(isPhone() ? on : read('bars') ? read('bars') !== 'off' : !phone); if (shown) bars(shown) } }) // a small tablet has them closed at first
  const showBars = (on: boolean) => { if (isPhone()) return small.toggle('bars'); openBars(on); keep('bars', on ? 'on' : 'off') }

  if (first) take(first)

  // What is not in view yet, such as the water, gets ready one thing after the other, so that no later frame waits for it.
  let warm = 400
  const pictures: THREE.Texture[] = [], ready = new Set<unknown>(), shaders = () => renderer.info.programs as unknown as { isReady(): boolean; getUniforms(): unknown }[]
  /** The graphics card begins with the shaders of all that is in the scene, many at the same time and beside the window. */
  const compile = () => {
    renderer.compile(land.scene, camera)
    const to = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) // the second time for the reflection
    renderer.setRenderTarget(to); renderer.compile(land.scene, camera); renderer.setRenderTarget(null); to.dispose()
  }
  /** He is shown only when the shaders are done: else the first picture waits for them one after the other, and the window stands still. After PATIENCE ms he is shown in any case. */
  const PATIENCE = 6000
  let drawn = false, begun = 0
  const shows = (t: number) => {
    if (!begun) { begun = t; compile() }
    if (t - begun < PATIENCE && !shaders().every(p => p.isReady())) return false
    drawn = true; far(100)
    document.body.classList.add('here'); land.animals.open()
    past.fromLink(); wrap.sign(); wrap.link(params)
    return true
  }
  const prepare = (n: number) => {
    if (n === 390) {
      compile() // what came since then
      land.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; for (const t of [m?.map, m?.normalMap]) if (t?.image && !pictures.includes(t)) pictures.push(t) })
    }
    if (n < 380 && n % 2) { const t = pictures.pop(); if (t) renderer.initTexture(t) }
    else if (n < 340) { const p = shaders().find(p => !ready.has(p) && p.isReady()); if (p) { p.getUniforms(); ready.add(p) } } // a shader is done only when its list of numbers is read
  }

  let front: number | null = null, turning = false, due = false, inside = '', open = { side: 0, far: 0 }, lift = 0.75 // when it is in its house or under its shelter, the camera turns to the open front. due: it has not done so yet
  let aside: number | null = null, looked = 0, went = -1e9, moved = -1e9, away: number | null = null, usual: number | null = null, chose = { x: 0, z: 0, n: 0 } // a tree or a wall came between: the camera turns to this side, and goes so far away. went: when it last did. chose: how many times from the spot where he is
  orbit.addEventListener('start', () => { turning = due = false; aside = away = usual = null; moved = Infinity })
  orbit.addEventListener('end', () => { moved = performance.now() })
  const goal = new THREE.Vector3(), step = new THREE.Vector3(), head = new THREE.Vector3()
  renderer.setAnimationLoop(beat => {
    if (!view || covered) { last = performance.now(); return }
    if (!pace.takes(beat)) return
    const t = performance.now(), dt = Math.min((t - last) / 1000, 0.1)
    last = t
    if (pace.changed) resize()
    const then = past.frame(dt), v = then?.view ?? view, now = then?.now ?? his.now, by = then ? 0 : shift, rate = then?.rate ?? view.speed ?? 1
    // Light uses the shifted time, the body the real one.
    pieces.him = [raccoon.root.position.x, raccoon.root.position.z]
    land.ground.take(v.ground); land.next = v.next
    land.update(by ? shiftState(v, by) : v.state, now + by, then?.fresh || settle ? 100 : dt * rate, camera)
    goal.copy(raccoon.root.position).y += 0.8
    const a = v.state.activity, walks = a.kind === 'walk'
    // In his house, under his shelter and in the cave the camera looks in from the front, where the house loses its wall. When he draws, it looks past him to the drawing.
    // Under his shelter he sits or lies a little beside his place in the world, so the place in the world counts. He can walk through it without a turn of the camera.
    const h = walks ? roomAt(v.state.built, goal.x, goal.z) : roomAt(v.state.built, v.state.x, v.state.z), at = h && `${h.id} ${h.kind}`
    if (!at) inside = ''
    else if (at !== inside && (h.kind === 'house' || !walks)) {
      const far = Math.hypot(camera.position.x - orbit.target.x, camera.position.z - orbit.target.z), most = placed ? Math.max(3.4, Math.min(8, usual ?? far)) : 6.5
      const others = homesOf(v.state.built).filter(o => o !== h), low = others.some(o => o.kind === 'shelter' && within(h, o.x, o.z, 4) && placeIn(h, o.x, o.z)[1] > 0)
      lift = h.kind === 'house' && low ? 2.1 : 0.75 // over the shelter that stands before his house
      const y = goal.y + lift
      inside = at; open = h.kind === 'house' ? openSide(h, [most], others, 0.35, v.state.built, y) : openSide(h, [Math.min(camera.aspect < 1 ? 5.6 : 4.6, most), Math.min(4, most), 3.4], others, 1.7, v.state.built, y) // his house can stand before the shelter, and then one looks in from its side
    }
    const into = inside ? open.side : inCave(goal.x, goal.z) ? caveTurn(terrain().cavesNear(goal.x, goal.z, 5)[0] ?? { out: [0, 1] }) + 0.12 : a.kind === 'draw' ? v.state.heading + 2.4 : null
    if (!inside) lift = 0.75
    if (into !== front) { front = into; turning = false; due = into !== null }
    if (!placed) { orbit.target.copy(goal); camera.position.copy(goal).add(step.set(0, 1.25, 0)); const r = inside ? open.far : innerWidth < innerHeight ? 7.6 : 6.5, c = front !== null ? { x: goal.x + Math.sin(front) * r, z: goal.z + Math.cos(front) * r } : freeSide(goal.x, goal.z, r, 0.2, v.state.built); camera.position.x = c.x; camera.position.z = c.z; placed = true }
    if (due && follow && t - moved > 20_000) { // who moved the camera has it so for a while, and who moves it now keeps it
      const far = Math.hypot(camera.position.x - orbit.target.x, camera.position.z - orbit.target.z) // to what it looks at: after a jump in time he is far away for a moment
      due = false; turning = far < 14
      if (turning && inside && far > open.far + 0.3) { usual ??= far; away = open.far }
    }
    if (follow && front === null && t - looked > 1200) {
      looked = t
      const c = camera.position, far = Math.hypot(c.x - goal.x, c.z - goal.z), a = Math.atan2(c.x - goal.x, c.z - goal.z), built = v.state.built
      if (Math.hypot(goal.x - chose.x, goal.z - chose.z) > 1) chose = { x: goal.x, z: goal.z, n: 0 }
      if (far < 14 && t - moved > 20_000 && !turning && away === null && chose.n < 3 && !(walks && t - went < 5000 && homeAt(built, c.x, c.z)?.kind !== 'house')) { // who moved the camera has it so for a while. While he walks past trees and walls it does not turn all the time, only out of his house. When three turns from one spot did not help, it stays until he goes on
        const to = goRound(goal.x, goal.z, c, built, [usual ?? far, 4.4, 3])
        if (to) { usual ??= far; away = to.far; aside = to.side; turning = true; went = t; chose.n++ }
        else if (usual !== null && away === null && far < usual - 0.3 && hidden(goal.x, goal.z, { x: goal.x + Math.sin(a) * usual, y: c.y, z: goal.z + Math.cos(a) * usual }, built) < 0.5) away = usual
      }
    }
    if (follow && away !== null) {
      const to = step.copy(camera.position).sub(orbit.target), far = Math.hypot(to.x, to.z), next = far + (away - far) * (1 - Math.exp(-dt * 1.5))
      camera.position.x += to.x * (next / far - 1); camera.position.z += to.z * (next / far - 1)
      camera.position.y += to.y * (next / far - 1) * 0.6
      if (Math.abs(away - next) < 0.1) { if (away === usual) usual = null; away = null }
    }
    if (follow && turning) {
      const to = camera.position.clone().sub(orbit.target), off = Math.atan2(to.x, to.z) - (front ?? aside ?? 0), turn = Math.atan2(Math.sin(off), Math.cos(off)), k = 1 - Math.exp(-dt * 1.5)
      camera.position.copy(orbit.target).add(to.applyAxisAngle(step.set(0, 1, 0), -turn * k))
      if (front !== null) camera.position.y += (orbit.target.y + lift - camera.position.y) * k
      if (Math.abs(turn) < 0.02 && (front === null || Math.abs(orbit.target.y + lift - camera.position.y) < 0.05)) { turning = false; aside = null }
    }
    settle = false
    if (Math.abs(camera.fov - wide()) > 0.05) { camera.fov += (wide() - camera.fov) * (1 - Math.exp(-dt * 6)); camera.updateProjectionMatrix() } // a wider view while you fly
    if (risen !== rise || lefts !== left) { const near = (is: number, to: number) => (settle || warm === 400 || Math.abs(to - is) < 0.5 ? to : is + (to - is) * (1 - Math.exp(-dt * 5))); risen = near(risen, rise); lefts = near(lefts, left); shiftView() }
    if (fly.on) fly.move(dt)
    else {
      if (follow) step.copy(goal).sub(orbit.target).multiplyScalar(followed(dt, rate))
      else step.set(0, (height(orbit.target.x, orbit.target.z) + 0.8 - orbit.target.y) * (1 - Math.exp(-dt * 4)), 0) // moved with two fingers: stay near the ground
      orbit.target.add(step)
      camera.position.add(step)
      before.copy(orbit.target)
      orbit.update()
      if (follow && before.distanceToSquared(orbit.target) > 1e-8) setFollow(false) // moved with the mouse or two fingers
      camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z) + 0.35)
    }
    if (stand) { camera.position.set(stand[0]!, stand[1]!, stand[2]!); camera.lookAt(stand[3]!, stand[4]!, stand[5]!); camera.updateMatrixWorld() }
    raccoon.detail(camera.position.distanceTo(raccoon.root.position))
    if (!drawn && !shows(t)) return
    renderer.render(land.scene, camera)
    if (warm-- > 0) prepare(warm)
    bubble(v, now, raccoon.top(head).project(camera), rate)
    dayBar(v.state, now + by)
    map.tick()
    press.tick()
    // Beside him you hear what he hears. When you fly, you hear what is where you are.
    sound.frame(v.state, now, () => (follow ? earAt(raccoon.root.position.x, raccoon.root.position.y, raccoon.root.position.z) : earAt(camera.position.x, camera.position.y, camera.position.z)))
  })
}


function shiftState(v: View, by: number): View['state'] {
  const a = v.state.activity
  return { ...v.state, activity: samePlace(a, a.kind === 'walk' ? { ...a, start: a.start + by } : a.kind === 'idle' ? { ...a, ...(a.start && { start: a.start + by }) } : 'until' in a ? { ...a, start: a.start + by, until: a.until + by } : a), burns: v.state.burns?.map(b => ({ ...b, at: b.at + by })), sky: v.state.sky?.map(o => ({ ...o, from: o.from + by, until: o.until + by })), woke: v.state.woke + by, ate: v.state.ate + by, fires: v.state.fires.map(f => ({ ...f, until: f.until + by })), wild: { ...v.state.wild, hog: { ...v.state.wild.hog, start: v.state.wild.hog.start + by, until: v.state.wild.hog.until + by }, beasts: shifted(v.state.wild, by) }, heard: v.state.heard.map(t => t + by) }
}

function openBars(on: boolean) { $('needs').hidden = !on; $('show').hidden = on }

// Mostly the body on the left, mostly the mind on the right.
const BARS: [keyof Needs, string][] = [['happy', 'Happy'], ['food', 'Food'], ['health', 'Health'], ['water', 'Water'], ['calm', 'Calm'], ['sleep', 'Sleep'], ['fun', 'Fun'], ['toilet', 'Toilet'], ['company', 'Company'], ['warm', 'Warm'], ['purpose', 'Purpose'], ['clean', 'Clean']]
/** These are always there. The others come with "More", or when they are low. */
const FIRST: (keyof Needs)[] = ['happy', 'food', 'health', 'sleep']
let shown: Needs | undefined
const colourOf = (v: number) => (v < LOW ? '#e0633f' : v < 55 ? '#e3b04b' : '#8fbf5a')
/** With "stirs" his mood is true: how his needs stand and what got to him. Then "Happy" shows it. */
const barsOf = (v: View, now: number): Needs => { const n = needs(v.state, now); return v.next?.stirs ? { ...n, happy: v.state.mood.level } : n }
/** A full bar is good. The mind does not get these numbers. */
function bars(n: Needs) {
  const el = $('bars'), all = isPhone() || read('all bars') === 'on', happy = $('happy').querySelector('b')!
  shown = n
  happy.style.width = `${Math.round(n.happy)}%`; happy.style.background = colourOf(n.happy)
  if ($('more').textContent !== (all ? 'Fewer' : 'More')) { $('more').textContent = all ? 'Fewer' : 'More'; $('more').setAttribute('aria-label', all ? 'Fewer bars' : 'More bars') }
  if (!el.children.length) for (const [, name] of BARS) {
    const dt = document.createElement('dt'), dd = document.createElement('dd')
    dt.textContent = name
    dd.setAttribute('role', 'meter')
    dd.setAttribute('aria-label', name)
    dd.append(document.createElement('i'))
    el.append(dt, dd)
  }
  BARS.forEach(([key], i) => {
    const v = Math.round(n[key]), dt = el.children[i * 2] as HTMLElement, dd = el.children[i * 2 + 1] as HTMLElement, fill = dd.firstElementChild as HTMLElement
    dt.classList.toggle('low', v < LOW)
    dt.hidden = dd.hidden = !all && v >= LOW && !FIRST.includes(key)
    dd.setAttribute('aria-valuenow', String(v))
    fill.style.width = `${v}%`
    fill.style.background = colourOf(v)
  })
}

/** Writes only what is new. This runs in each picture, and else the browser lays out the whole page each time. */
const put = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text }

function dayBar(life: State, now: number) {
  const h = hourOf(now), bright = isLight(now, life), l = lightHours(now, life), band = lightOf(now, life), orb = $('orb'), at = `${Math.round((h / 24) * 1000) / 10}%`
  if ($('band').dataset.band !== band) { $('band').dataset.band = band; $('band').style.background = band }
  put($('clock'), clockTime(now))
  put($('day'), now < life.born ? 'Before his first morning' : `Day ${dayNumber(life.born, now)}, ${partOfDay(now)}`)
  put($('next').firstElementChild!, `${bright ? 'Dark' : 'Light'} in ${left(until(bright ? l.to : l.from, now))}`)
  if (orb.className !== (bright ? '' : 'moon')) orb.className = bright ? '' : 'moon'
  if (orb.style.left !== at) orb.style.left = at
}

function bubble(v: View, now: number, at: THREE.Vector3, rate = 1) {
  const s = v.state.said, el = $('bubble')
  const show = !!s && now - s.at < Math.max(20000, s.text.length * 120) * Math.min(rate, 12) && now >= s.at && at.z < 1
  if (el.hidden === show) el.hidden = !show
  if (!show) return
  const text = s.song ? `\u266a ${s.text} \u266a` : s.text
  if (el.textContent !== text) { el.textContent = text; el.style.fontStyle = s.song ? 'italic' : '' }
  // On a phone it stays off the box about him: under it, or beside it when the phone lies on its side.
  const w = el.offsetWidth, box = isPhone() ? $('time').getBoundingClientRect() : null, side = onSide()
  const y = Math.max(((1 - at.y) / 2) * innerHeight, el.offsetHeight + (box && !side ? Math.min(innerHeight / 3, box.bottom) + 22 : 60)), beside = box && side && y - el.offsetHeight - 14 < box.bottom ? box.right + 8 : 12
  const x = Math.min(Math.max(((at.x + 1) / 2) * innerWidth, w / 2 + beside), innerWidth - w / 2 - 12)
  el.style.transform = `translate(${x - w / 2}px, ${y - el.offsetHeight - 14}px)`
}

function rows(el: HTMLElement, list: { at: number; text: string }[]) {
  el.replaceChildren(...list.map(e => {
    const li = document.createElement('li'), t = document.createElement('time')
    t.textContent = clockTime(e.at)
    li.append(t, e.text)
    return li
  }))
}

/** How far his work is: the full part is done, the striped part comes in this stretch. When it ends the last words stay in the box while it closes. */
function work(s: State, now: number) {
  const p = progress(s, now), el = $('far-on')
  el.classList.toggle('on', !!p)
  if (!p) return
  const bar = $('part'), [done, comes] = bar.children as unknown as [HTMLElement, HTMLElement], at = Math.round(p.now * 1000) / 10
  done.style.width = `${at}%`; comes.style.left = `${at}%`; comes.style.width = p.whole ? `${Math.max(0, p.then * 100 - at)}%` : '0'
  bar.setAttribute('aria-valuenow', String(Math.round(at))); bar.setAttribute('aria-label', p.whole ? 'How much of the whole is done' : 'How much of the time is over')
  $('ends').firstElementChild!.textContent = p.until; $('after').classList.toggle('on', !!p.facts)
  if (p.facts) $('after').firstElementChild!.textContent = p.facts
}

/** Is he in danger, or dead? A dead one is not spoken to, and gets no letters. And while he rests: what he did last. */
function how(v: View) {
  document.body.classList.toggle('fast', !!v.speed) // in a short night no time of ours is true
  const last = lastOf(v.state, v.now, document.body.classList.contains('past'))
  if ($('last').textContent !== last) $('last').textContent = last
  $('last').hidden = !last
  const text = howHeIs(v.state, v.now, v.state.name)
  if ($('how').textContent !== text) $('how').textContent = text
  $('how').hidden = !text
  document.body.classList.toggle('dead', !!v.state.died)
}

/** His last picture stands in the details, so it is loaded only while they are open. */
function sees({ state: { lastThought }, cost }: View) {
  const img = $<HTMLImageElement>('eyes'), src = eyesOf(lastThought, !!cost, document.body.classList.contains('details'))
  // Only a picture that came is shown: after a new start there is none until he looks again.
  if (src === null) { $('sees').hidden = true; img.removeAttribute('src') }
  else if (src && img.getAttribute('src') !== src) { img.onload = () => { $('sees').hidden = false }; img.onerror = () => { $('sees').hidden = true }; img.src = src }
}

function panel(v: View, now: boolean) {
  const s = v.state, today = dayOf(v.now)
  document.title = `${$('name').textContent = $('whose').textContent = v.name} · Mindland`
  $('doing').textContent = doing(s, sits(s, v.now)); writeDoes($('does'), doesFor(s, v.now, sits(s, v.now), !!v.speed))
  work(s, v.now)
  $('is').hidden = !s.lastThought
  $('season').textContent = `It is ${seasonOf(Math.max(v.now, s.born), s)}. ${ageOf(s, v.now)}`
  $('thought').textContent = mindWords(s, now ? !!v.cost : undefined)
  sees(v)
  const d = s.diary.at(-1)
  $('diary').textContent = d?.text ?? 'Nothing yet.'
  rows($('today'), s.events.filter(e => dayOf(e.at) === today).slice(-12).reverse().map(e => ({ ...e, text: ofHim(e.text) })))
  $('cost').hidden = !v.cost
  if (v.cost) $('spent').textContent = `$${v.cost.today.toFixed(3)} of $${v.cost.limit.toFixed(2)}`
}

$('open').onclick = () => { const on = document.body.classList.toggle('details'); $('open').setAttribute('aria-expanded', String(on)); $('open').textContent = on ? 'Close' : 'Details'; dispatchEvent(new Event('resize')) }
document.body.classList.add('ready')
