"""Reads one downloaded model: its shape in metres with the feet at 0, looking to +z (y up, as in three.js), and its colours as a cloud of points.
Only data is read. No script of a downloaded file ever runs: start Blender with --disable-autoexec."""
import bpy, json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCES = json.load(open(HERE + '/sources.json'))

def pixels(image):
    a = np.empty(image.size[0] * image.size[1] * 4, 'f4'); image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)[:, :, :3]

def picture_of(material):
    """The picture that gives the colour of a material."""
    if not material or not material.node_tree: return None
    for n in material.node_tree.nodes:
        if n.type != 'BSDF_PRINCIPLED': continue
        l = n.inputs['Base Color'].links; x = l[0].from_node if l else None
        while x and x.type != 'TEX_IMAGE':
            y = [i.links[0].from_node for i in x.inputs if i.links]; x = y[0] if y else None
        if x and x.image: x.image.colorspace_settings.name = 'Non-Color'; return pixels(x.image)

def read(name, folder):
    """-> dict: pos, idx, part (which loose object), cloud and its colour on the screen, joints of the maker (when there are some)."""
    c = SOURCES[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f"{folder}/{c['file']}")
    arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']
    if c.get('rest'):
        for a in arm: a.data.pose_position = 'REST'
    keep = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Icosphere') and not any(s in o.name for s in c.get('skip', []))
            and ('keep' not in c or any(s.material and s.material.name in c['keep'] for s in o.material_slots))]
    for o in keep if c.get('finer') else []: # first the seams are closed: else each piece shrinks away from the next one, and the grass shows through
        q = o.modifiers.new('w', 'WELD'); q.merge_threshold = 1e-5 * max(o.dimensions) / max(1e-9, max(o.matrix_world.to_scale())); q = o.modifiers.new('s', 'SUBSURF'); q.levels = 1
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    P, I, part, CP, CC, off, r = [], [], [], [], [], 0, np.random.RandomState(4)
    for k, o in enumerate(keep):
        m = o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles()
        p = np.array([(o.matrix_world @ v.co)[:] for v in m.vertices]).reshape(-1, 3); t = np.array([t.vertices[:] for t in m.loop_triangles]); L = np.array([t.loops[:] for t in m.loop_triangles])
        picture = picture_of(o.material_slots[0].material) if o.material_slots else None
        if picture is not None and m.uv_layers and not c.get('no picture'):
            uv = np.empty(len(m.loops) * 2, 'f4'); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[L]; q = p[t]; h, w = picture.shape[:2]
            for _ in range(c.get('dots', 12)): # some points on each triangle, with the colour of the picture there
                b = r.dirichlet((1, 1, 1), len(t))[:, :, None]; at = (uv * b).sum(1); CP.append((q * b).sum(1)); CC.append(picture[np.clip((at[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((at[:, 0] % 1 * w).astype(int), 0, w - 1)])
        P.append(p); I.append(t + off); part.append(np.full(len(p), k)); off += len(p)
    P, I, part = np.concatenate(P), np.concatenate(I), np.concatenate(part)
    a = math.radians(c.get('yaw', 0)); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    if 'rot' in c: R = np.array(c['rot'], float)
    if c.get('flip'): R = R @ np.diag([1, -1, -1])
    J = {b.name: np.array((arm[0].matrix_world @ (b.bone.head_local if c.get('rest') else b.head))[:]) for b in arm[0].pose.bones} if arm else {}
    def turn(q): q = np.asarray(q) @ R.T; return np.stack([q[..., 0], q[..., 2], -q[..., 1]], -1)
    P = turn(P); lo, hi = P.min(0), P.max(0); s = c['size'] / (hi - lo)[c.get('by', 1)]; mid = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    fit = lambda q: (turn(q) - mid) * s
    return dict(pos=(P - mid) * s, idx=I, part=part, cloud=fit(np.concatenate(CP)) if CP else np.zeros((0, 3)), tint=np.concatenate(CC) if CC else np.zeros((0, 3)), joints={k: fit(v) for k, v in J.items()})
