/** Small pictures of things, for the list of the hand and its menu. They are made in the browser from the real models, so a new thing gets its picture by itself. A part of the admin page: a visitor never gets this file. */
import type * as THREE from 'three'
import { plainOf, STUFF, stuff } from '../shared/craft.ts'
import { FINDS, looksLike } from '../shared/finds.ts'

/** What the window gives for this: its own three.js and its own models, so they are not in this file a second time. */
export type Kit = { three: Pick<typeof THREE, 'WebGLRenderer' | 'PMREMGenerator' | 'Scene' | 'FogExp2' | 'DirectionalLight' | 'HemisphereLight' | 'PerspectiveCamera' | 'Box3' | 'Sphere' | 'Vector3' | 'Color' | 'Mesh' | 'BoxGeometry' | 'MeshBasicMaterial'>; goods(what: string): THREE.Object3D; find(id: string): THREE.Object3D | null }
export type Recipe = { goods: string } | { find: string }

/** What looks like another thing, and what else can lie in the world but is not in the list. */
const OTHER: Record<string, string> = { note: 'message', branch: 'branch', gift: 'gift', bits: 'bits', letter: 'letter', pie: 'pie' }
/** The model that stands in the picture of a thing. */
export const recipeOf = (id: string): Recipe | undefined => (OTHER[id] ? { find: OTHER[id] } : STUFF[id] ? { goods: id } : FINDS.some(f => f.id === id) ? { find: id } : undefined)
/** Which picture shows this thing of the world. Not each thing has one. */
export function pictureOf(id: string, name: string): string | undefined {
  const like = looksLike(id).id.split('.')[0]!.replace(/\d+$/, ''), t = name.toLowerCase()
  return OTHER[like] || FINDS.some(f => f.id === like) ? like : Object.keys(STUFF).find(k => t === stuff(k).one || t === `heap of ${plainOf(k)}`)
}

const SIZE = 192, AT_ONCE = 10 // pixels, and ms of work between two pictures of the land
const LONG = new Set(['stick', 'pole', 'log', 'board', 'reed', 'spear', 'digging stick']) // they lie a little across, or they are only a line
const DEEP = -5 // under this height nothing has snow, so the pictures are the same in each season

export function openPhotos(kit: () => Kit) {
  const made = new Map<string, string>(), waits = new Map<string, Set<HTMLImageElement>>()
  let todo: string[] = [], busy = false
  /** Puts the picture there, now or as soon as it is made. */
  const show = (img: HTMLImageElement, id: string | undefined) => {
    const src = id && made.get(id)
    img.alt = ''; img.hidden = !src
    if (src) img.src = src
    else if (id) { if (!waits.has(id)) waits.set(id, new Set()); waits.get(id)!.add(img); if (todo.includes(id)) todo = [id, ...todo.filter(k => k !== id)] }
    return img
  }
  const frame = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r)))
  /** Makes those that are not there yet, some at a time, so that the land goes on moving. The first call starts it, and a later one tries again what failed. */
  async function make(ids: string[]) {
    todo = [...ids, ...Object.keys(OTHER)].filter((k, i, all) => !made.has(k) && all.indexOf(k) === i)
    if (busy || !todo.length) return
    busy = true
    let r: THREE.WebGLRenderer | undefined
    try {
      const { three: T, goods, find } = kit(), scene = new T.Scene(), middle = new T.Vector3()
      // A second small one: the settings, the shadows and the size of the large one stay as they are. It ends with the last picture.
      r = new T.WebGLRenderer({ antialias: true, alpha: true })
      r.setSize(SIZE, SIZE, false); r.toneMapping = 4 /* ACES, as in the land */; r.toneMappingExposure = 1.25; r.setClearColor(0, 0)
      const soft = new T.PMREMGenerator(r), room = new T.Scene(), box = new T.BoxGeometry(), wall = (light: number, size: [number, number, number], at: [number, number, number] = [0, 0, 0], inside = false) => { const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: new T.Color(light, light, light), side: inside ? 1 : 0 })); m.scale.set(...size); m.position.set(...at); room.add(m) }
      wall(0.5, [20, 12, 20], [0, 0, 0], true); wall(10, [7, 0.2, 7], [0, 5.8, 0]); wall(6, [0.2, 4, 5], [-9.8, 1, 2]); wall(6, [5, 4, 0.2], [2, 1, 9.8])
      const env = soft.fromScene(room, 0.04), sun = new T.DirectionalLight(0xfff0d8, 2.6), seen = new Set<unknown>()
      for (const m of room.children as THREE.Mesh[]) (m.material as THREE.Material).dispose()
      box.dispose(); soft.dispose()
      sun.position.set(2, 4, 3); sun.target.position.set(0, 0, 0)
      scene.environment = env.texture; scene.environmentIntensity = 0.55; scene.fog = new T.FogExp2(0, 0) // the skin of the goods asks for a haze
      scene.add(sun, new T.HemisphereLight(0xffffff, 0x6a6a60, 0.9))
      for (let since = performance.now(), id; (id = todo.shift());) {
        const what = recipeOf(id), o = what && ('goods' in what ? goods(what.goods) : find(what.find))
        if (!o) continue
        o.position.y = DEEP; o.updateMatrixWorld(true); scene.add(o)
        const ball = new T.Box3().setFromObject(o).getBoundingSphere(new T.Sphere()), far = (ball.radius / Math.sin((13 * Math.PI) / 180)) * (LONG.has(id) ? 0.92 : 0.98), eye = new T.PerspectiveCamera(26, 1, 0.01, 60), skins: unknown[] = []
        eye.position.copy(middle.set(0.55, 0.62, 0.8).normalize().multiplyScalar(far)).add(ball.center); eye.lookAt(ball.center)
        if (LONG.has(id)) eye.rotateZ(-0.5)
        o.traverse(m => { const s = (m as THREE.Mesh).material; if (s) skins.push(s) })
        if (skins.some(s => !seen.has(s))) { await r.compileAsync(scene, eye); for (const s of skins) seen.add(s) } // a new skin gets ready beside the land
        r.render(scene, eye)
        const src = r.domElement.toDataURL('image/webp', 0.85)
        scene.remove(o); o.traverse(m => (m as THREE.Mesh).geometry?.dispose())
        if (r.getContext().isContextLost()) break
        made.set(id, src)
        for (const img of waits.get(id) ?? []) { img.src = src; img.hidden = false }
        waits.delete(id)
        if (performance.now() - since > AT_ONCE) { await frame(); since = performance.now() }
      }
      env.dispose()
    } catch { /* without pictures the names are still there */ } finally { r?.dispose(); r?.forceContextLoss(); busy = false }
  }
  return { show, make }
}
