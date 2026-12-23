"""Make the garden small enough for the web: assets/garden.bin, the plant textures and src/shared/ground.ts.

    blender -b --python tools/build_garden.py

It reads assets/garden-src (not in git): the ground and light trees of the Garden of Eden scene
(realistic-3d) and scans from Poly Haven (CC0).
"""
import base64, json, pathlib, subprocess, sys
import bpy
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "assets/garden-src", ROOT / "assets/garden"
# model: (keep only pieces up to this many triangles, reduce each piece to this many, texture size)
MODELS = {
    "life_tree": (None, None, 0), "olive": (None, None, 0), "tree_far": (None, None, 0),
    "rock_moss_set_01": (None, 1400, 1024), "rock_moss_set_02": (None, 1400, 1024), "food_pomegranate_01": (None, 400, 512),
    "flower_empodium": (900, None, 512), "flower_ursinia": (2300, None, 512), "periwinkle_plant": (4200, None, 512),
    "flower_gazania": (2200, None, 512), "fern_02": (900, None, 512),
}
meshes, blob = [], bytearray()


def put(a):
    at = len(blob)
    blob.extend(a.tobytes())
    blob.extend(b"\0" * (-len(blob) % 4))
    return at


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def arrays(o):
    """Corner positions, normals and UVs with Y up."""
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loops)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("loops", tri)
    vi = np.empty(n, np.int32); me.loops.foreach_get("vertex_index", vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co)
    no = np.empty(n * 3, np.float32); me.corner_normals.foreach_get("vector", no)
    uv = np.empty(n * 2, np.float32); me.uv_layers[0].data.foreach_get("uv", uv)
    m = np.array(o.matrix_world, np.float32)
    p = (co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])[vi]
    r = no.reshape(-1, 3) @ np.linalg.inv(m[:3, :3])
    r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-9)
    flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    uv = uv.reshape(-1, 2).copy(); uv[:, 1] = 1 - uv[:, 1]     # glTF and the browser count from the top
    return tri, flip(p), flip(r), uv


for name, (most, target, size) in MODELS.items():
    path = SRC / f"{name}.glb"
    scan = not path.exists()
    images = {}
    for o in sorted(load(SRC / name / f"{name}.gltf" if scan else path), key=lambda o: o.name):
        t = len(o.data.polygons)
        if most and t > most:
            continue
        if target and t > target:
            bpy.context.view_layer.objects.active = o
            o.modifiers.new("d", "DECIMATE").ratio = target / t
            bpy.ops.object.modifier_apply(modifier="d")
        mat = o.data.materials[0]
        tri, p, n, uv = arrays(o)
        if scan:                                               # each piece stands on its own origin
            p -= [(p[:, 0].min() + p[:, 0].max()) / 2, p[:, 1].min(), (p[:, 2].min() + p[:, 2].max()) / 2]
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE":
                    kind = "d" if node.image.colorspace_settings.name == "sRGB" else "n" if "nor" in node.image.name else None
                    if kind:
                        images[kind] = node.image
        lo, span = p.min(0), np.maximum(p.max(0) - p.min(0), 1e-6)
        uo, us = uv.min(0), np.maximum(uv.max(0) - uv.min(0), 1e-6)
        q = np.concatenate([np.round((p - lo) / span * 65535), np.round((uv - uo) / us * 65535), np.round(n * 127) + 127], 1).astype(np.uint16)
        used, index = np.unique(q[tri], axis=0, return_inverse=True)
        # Vertices in the order of use make the file smaller.
        order = np.full(len(used), -1); first = np.unique(index, return_index=True)[1]; order[np.argsort(first)] = np.arange(len(used))
        used = used[np.argsort(first)]; index = order[index.ravel()]
        if mat.name == "leaves":                               # whole leaves in random order, so that a tree can draw only some
            t3, label = index.reshape(-1, 3), np.arange(len(used))
            while True:
                low = label[t3].min(1); new = label.copy()
                for k in range(3):
                    np.minimum.at(new, t3[:, k], low)
                if (new == label).all():
                    break
                label = new
            leaf = label[t3[:, 0]]
            print("LEAVES", name, len(np.unique(leaf)))
            index = t3[np.argsort(np.random.default_rng(1).random(len(used))[leaf], kind="stable")].ravel()
        small = len(used) < 65536
        meshes.append({
            "model": name, "part": mat.name, "count": len(used), "indices": len(index), "small": small,
            "lo": lo.tolist(), "span": span.tolist(), "uo": uo.tolist(), "us": us.tolist(),
            "p": put(used[:, :3].astype(np.uint16)), "uv": put(used[:, 3:5].astype(np.uint16)),
            "n": put((used[:, 5:].astype(np.int16) - 127).astype(np.int8)), "i": put(index.astype(np.uint16 if small else np.uint32)),
        })
        print("MESH", name, mat.name, t, "->", len(index) // 3, "tris", len(used), "verts")
    for kind, image in images.items():
        file = bpy.path.abspath(image.filepath)
        subprocess.run(["cwebp", "-quiet", "-q", "80", "-alpha_q", "80", "-resize", str(size), str(size), file, "-o", str(OUT / f"{name}_{kind}.webp")], check=True)

head = json.dumps(meshes, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
(ROOT / "assets/garden.bin").write_bytes(len(head).to_bytes(4, "little") + head + blob)

# The ground: a grid with small squares in the middle and large ones far away. See land.ts.
N, S = 260, 75.0
_, p, _, _ = arrays(load(SRC / "eden_ground.glb")[0])
back = lambda x: np.sign(x) * (-0.28 + np.sqrt(0.0784 + 2.88 * np.minimum(np.abs(x) / S, 1))) / 1.44
grid = np.full((N + 1, N + 1), 32767, np.int16)
grid[np.round((back(p[:, 2]) + 1) * N / 2).astype(int), np.round((back(p[:, 0]) + 1) * N / 2).astype(int)] = np.round(p[:, 1] * 1000)
assert (grid != 32767).all(), "holes in the ground"
rows = np.diff(grid.astype(np.int32), axis=1, prepend=0).astype(np.int16)   # differences compress better
(ROOT / "src/shared/ground.ts").write_text(
    "// Made by tools/build_garden.py. Heights in mm, each the difference to the one before it in the row.\n"
    f"export const GROUND = '{base64.b64encode(rows.astype('<i2').tobytes()).decode()}'\n")
print("DONE", len(head) + len(blob), "bytes")
