"""Makes assets/raccoon.bin, the light browser copy of the full raccoon. The full model is not in this repository, and it is only read.

  PYTHONDONTWRITEBYTECODE=1 uv run --no-project --with numpy,scipy,fast-simplification python tools/export_raccoon.py FOLDER_OF_THE_FULL_MODEL

File: uint32 header length, JSON header (padded to 4 bytes), then the arrays in the order of the header.
"""
import json
import os
import struct
import sys

SRC = os.path.abspath(sys.argv[1])
sys.path.insert(0, SRC)
import fast_simplification  # noqa: E402
import numpy as np  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

import coat13  # noqa: E402
import rigdata  # noqa: E402

D = dict(np.load(os.path.join(SRC, "out/v13/body.npz")))
V, F, part = D["verts"], D["faces"], D["part"]
# Parts of the body and the number of triangles each one keeps.
BUDGET = (((0,), 26000), ((1,), 5000), ((2,), 4000), ((3,), 3000), ((4, 5, 6), 2500))
out = {k: [] for k in ("pos", "idx", "col", "fur")}
offset = 0
for parts, target in BUDGET:
    keep = np.isin(part, parts)
    index = np.full(len(V), -1)
    index[keep] = np.arange(keep.sum())
    faces = index[F[keep[F].all(1)]]
    v, f = fast_simplification.simplify(V[keep].astype(np.float32), faces.astype(np.int32), target_reduction=1 - target / len(faces))
    near = cKDTree(V[keep]).query(v)[1]
    colour, length, bare = coat13.coat(D, v.astype(float), part[keep][near], D["claw"][keep][near])[:3]
    out["pos"].append(v)
    out["idx"].append(f + offset)
    out["col"].append(colour)
    out["fur"].append(length * (1 - bare))
    offset += len(v)
pos, idx, col, fur = (np.concatenate(out[k]) for k in ("pos", "idx", "col", "fur"))
bones = rigdata.bones(D)
W = rigdata.weights(pos, idx, bones, smooth=2)
top = np.argsort(-W, 0)[:4]
w = np.take_along_axis(W, top, 0)
w = np.round(w / w.sum(0) * 255).astype(int)
w[0] += 255 - w.sum(0)


def yup(p):
    """Blender is z-up and the raccoon looks to -y. Three.js is y-up and it looks to +z."""
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


assert len(pos) < 65536
arrays = [
    ("position", yup(pos).astype("<f4")),
    ("index", idx.astype("<u2")),
    ("color", np.round(np.sqrt(np.clip(col, 0, 1)) * 255).astype("u1")),  # square root: keeps detail in the dark fur
    ("fur", np.round(np.clip(fur / 0.2, 0, 1) * 255).astype("u1")),
    ("skinIndex", top.T.astype("u1")),
    ("skinWeight", w.T.astype("u1")),
]
head = {
    "arrays": [[n, a.dtype.str.lstrip("<|"), a.size] for n, a in arrays],
    "bones": [{"name": b[0], "head": yup(b[1]).tolist(), "parent": b[3]} for b in bones],
    "eyes": [{"at": yup(e).tolist(), "r": float(r)} for e, r in zip(D["eyes"], D["eye_rs"])],
}
raw = json.dumps(head).encode()
raw += b" " * (-len(raw) % 4)
with open(os.path.join(os.path.dirname(__file__), "../assets/raccoon.bin"), "wb") as fh:
    fh.write(struct.pack("<I", len(raw)) + raw)
    for _, a in arrays:
        b = a.tobytes()
        fh.write(b + b"\0" * (-len(b) % 4))
print(len(pos), "vertices", len(idx), "triangles")
