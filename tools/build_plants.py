"""Put the small plants of the floor into assets/garden.bin as the models "wild_*", and their pictures as one into assets/garden/wild.webp. The rest of garden.bin stays as it is.

    blender -b --python tools/build_plants.py [-- folder with the scans]

The scans are from Poly Haven (CC0), as glTF with pictures of 1024 dots, each in a folder with its name, and the picture "Alpha" beside the others. The usual folder is assets/garden-src (not in git).
"""
import json, pathlib, subprocess, sys, tempfile

import bmesh, bpy
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else ROOT / "assets/garden-src"
FILE, CELL = ROOT / "assets/garden.bin", 512
# scan: its cell in the picture, its piece, its model here, and how many triangles it keeps: near, and further away
PICK = {
    "fern_02": (0, "fern_02_b", "wild_fern", (1000, 260)),
    "grass_medium_01": (1, "tall_a", "wild_grass", (290, 110)),
    "grass_medium_02": (2, "_e", "wild_tuft", (420, 140)),
    "celandine_01": (3, "_a_", "wild_herb", (420, 140)),
}
old = FILE.read_bytes()
n = int.from_bytes(old[:4], "little")
meshes, was, blob = [], old[4 + n:], bytearray()


def put(b):
    at = len(blob)
    blob.extend(b)
    blob.extend(b"\0" * (-len(blob) % 4))
    return at


for m in json.loads(old[4:4 + n]):
    if not m["model"].startswith("wild_"):
        c, size = m["count"], {"p": 6, "uv": 4, "n": 3}
        meshes.append({**m, **{k: put(was[m[k]:m[k] + c * s]) for k, s in size.items()}, "i": put(was[m["i"]:m["i"] + m["indices"] * (2 if m["small"] else 4)])})

bpy.ops.wm.read_factory_settings(use_empty=True)
sheet = np.zeros((2 * CELL, 2 * CELL, 4), np.float32)


def picture(path):
    im = bpy.data.images.load(str(path))
    im.scale(CELL, CELL)
    a = np.empty(CELL * CELL * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(CELL, CELL, 4)


for scan, (cell, name, model, sizes) in PICK.items():
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(SRC / scan / f"{scan}.gltf"))
    new = [o for o in bpy.data.objects if o not in had and o.type == "MESH"]
    d = picture(next((SRC / scan / "textures").glob("*_diff_*")))
    d[..., 3] = picture(SRC / scan / "textures/Alpha.png")[..., 0]
    x, y = cell % 2, cell // 2  # Blender counts the rows from below, the browser from the top
    sheet[(1 - y) * CELL:(2 - y) * CELL, x * CELL:(x + 1) * CELL] = d
    o = next(o for o in new if name in o.name)
    o.data.transform(o.matrix_world)
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(o.data); b.free()
    for most in sizes:
        me = o.data
        o.modifiers.clear()
        if len(me.polygons) > most:
            o.modifiers.new("d", "DECIMATE").ratio = most / len(me.polygons)
            me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        me.calc_loop_triangles()
        tri = np.array([t.loops for t in me.loop_triangles]).ravel()
        at = np.array([me.vertices[l.vertex_index].co for l in me.loops])
        p = np.stack([at[:, 0], at[:, 2], -at[:, 1]], 1)
        p -= [(p[:, 0].min() + p[:, 0].max()) / 2, p[:, 1].min(), (p[:, 2].min() + p[:, 2].max()) / 2]
        uv = np.array([u.uv for u in me.uv_layers[0].data])
        uv = np.stack([(x + np.clip(uv[:, 0], 0.002, 0.998)) / 2, (y + 1 - np.clip(uv[:, 1], 0.002, 0.998)) / 2], 1)
        # The light falls on a plant as on a low round thing, from above.
        normal = p / max(np.abs(p).max(), 1e-6) * [0.8, 0.3, 0.8] + [0, 0.8, 0]
        normal /= np.linalg.norm(normal, axis=1, keepdims=True)
        lo, span, uo, us = p.min(0), np.maximum(np.ptp(p, 0), 1e-6), uv.min(0), np.maximum(np.ptp(uv, 0), 1e-6)
        q = np.concatenate([np.round((p - lo) / span * 65535), np.round((uv - uo) / us * 65535), np.round(normal * 127) + 127], 1).astype(np.uint16)
        used, index = np.unique(q[tri], axis=0, return_inverse=True)
        meshes.append({
            "model": model, "part": "leaves", "count": len(used), "indices": len(tri), "small": True, "lo": lo.tolist(), "span": span.tolist(), "uo": uo.tolist(), "us": us.tolist(),
            "p": put(used[:, :3].astype(np.uint16).tobytes()), "uv": put(used[:, 3:5].astype(np.uint16).tobytes()),
            "n": put((used[:, 5:].astype(np.int16) - 127).astype(np.int8).tobytes()), "i": put(index.ravel().astype(np.uint16).tobytes()),
        })
        print("MESH", model, len(tri) // 3, "tris", len(used), "verts", span.round(2))

# The colour of the leaves goes on over their edge, so that no dark or white border comes.
full = sheet[..., 3] > 0.6
colour = np.where(full[..., None], sheet[..., :3], 0)
for _ in range(24):
    near = [np.roll(a, d, ax) for a in (colour * full[..., None], full[..., None].astype(np.float32)) for ax in (0, 1) for d in (-1, 1)]
    many = sum(near[4:])
    fresh = ~full & (many[..., 0] > 0)
    colour[fresh] = (sum(near[:4]) / np.maximum(many, 1))[fresh]
    full |= fresh
for y in range(2):
    for x in range(2):
        s = np.s_[y * CELL:(y + 1) * CELL, x * CELL:(x + 1) * CELL]
        colour[s][~full[s]] = colour[s][full[s]].mean(0)
sheet[..., :3] = colour
im = bpy.data.images.new("wild", 2 * CELL, 2 * CELL, alpha=True)
im.pixels.foreach_set(sheet.ravel())
im.filepath_raw = str(pathlib.Path(tempfile.mkdtemp()) / "wild.png")
im.file_format = "PNG"
im.save()
subprocess.run(["cwebp", "-quiet", "-q", "76", "-alpha_q", "70", "-exact", im.filepath_raw, "-o", str(ROOT / "assets/garden/wild.webp")], check=True)

head = json.dumps(meshes, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
FILE.write_bytes(len(head).to_bytes(4, "little") + head + blob)
print("DONE", 4 + len(head) + len(blob), "bytes")
