"""Paint the twigs that the trees and bushes of src/web/species.ts wear: assets/garden/twigs.webp, 4 x 4 cells.

    blender -b --python tools/build_twigs.py

All forms are made here, there are no scans. No berries: he cannot take them from a bush that is only a picture.
The cells, from the top left: spruce, spruce, pine, oak; oak, hazel, willow, juniper; blueberry, heather, bramble, wild rose; birch, birch, rowan, and the wild rose when it has no flowers.
"""

import math, pathlib, random, subprocess, tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector as V

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(tempfile.mkdtemp()) / "twigs.png"
SIZE = 2048
bpy.ops.wm.read_factory_settings(use_empty=True)
P, F, C = [], [], []
R = random.Random(4)


def rr(a, b):
    return R.uniform(a, b)


def face(vs, c):
    n = len(P)
    P.extend(vs)
    F.append(tuple(range(n, n + len(vs))))
    C.extend([c] * len(vs))


def tint(c, k=0.18):
    g = rr(1 - k, 1 + k)
    h = rr(-0.06, 0.06)
    return (max(0, c[0] * (g + h)), c[1] * g, max(0, c[2] * (g - h)))


def frame(d, roll=0):
    d = d.normalized()
    s = V((-d.y, d.x, 0))
    s = s.normalized() if s.length > 1e-3 else V((1, 0, 0))
    m = Matrix.Rotation(roll, 3, d)
    s = m @ s
    n = d.cross(s) * -1
    return d, s, (n if n.z >= 0 else n)


def stick(a, b, r0, r1, c):
    d = (b - a).normalized()
    s = V((-d.y, d.x, 0)).normalized()
    u = V((0, 0, 1))
    for e in (-1, 1):
        face([a + s * e * r0, b + s * e * r1, b + u * r1, a + u * r0], tuple(x * (1.15 if e < 0 else 0.75) for x in c))


def leaf(p, d, L, W, prof, c, fold=0.25, curl=0.25, roll=None):
    d, s, n = frame(d, rr(-0.7, 0.7) if roll is None else roll)
    c = tint(c)
    N = len(prof) - 1
    mid = [p + d * (L * i / N) - V((0, 0, 1)) * (curl * L * (i / N) ** 2) for i in range(N + 1)]
    for e in (-1, 1):
        cc = tuple(x * (1.1 if e < 0 else 0.9) for x in c)
        ed = [mid[i] + s * e * W * prof[i] + n * fold * W * prof[i] for i in range(N + 1)]
        for i in range(N):
            face([mid[i], mid[i + 1], ed[i + 1], ed[i]], cc)
    # the vein in the middle
    stick(p + V((0, 0, 0.001)), mid[-1] + V((0, 0, 0.0015)), L * 0.012, L * 0.003, tuple(min(1, x * 1.5) for x in c))


OV = [0, 0.55, 0.92, 1, 0.92, 0.72, 0.42, 0.14, 0]
BI = [0, 0.75, 1, 0.9, 0.68, 0.46, 0.27, 0.12, 0]
RO = [0, 0.75, 1.0, 1.08, 1.08, 0.98, 0.75, 0.35, 0]
LA = [0, 0.5, 0.85, 1, 0.95, 0.8, 0.55, 0.25, 0]


def oakp():
    o = []
    for i in range(33):
        t = i / 32
        b = math.sin(math.pi * min(1, t**0.75 * 1.0)) ** 0.7 * (0.35 + 0.75 * t) if 0 < t < 1 else 0
        o.append(max(0, b * (0.72 + 0.38 * math.sin(t * 4.5 * 2 * math.pi))))
    return o


OAK = oakp()


def needles(a, b, L, n, c, ang=(0.6, 1.15), w=0.0022):
    d = (b - a).normalized()
    s = V((-d.y, d.x, 0)).normalized()
    for i in range(n):
        t = (i + R.random()) / n
        p = a.lerp(b, t)
        e = 1 if i % 2 else -1
        z = rr(-0.6, 0.9)
        k = rr(*ang)
        q = (d * math.cos(k) + (s * e * (1 - abs(z) * 0.6) + V((0, 0, 1)) * z * 0.8).normalized() * math.sin(k)).normalized()
        l = L * rr(0.75, 1.15)
        o = V((-q.y, q.x, 0)).normalized() * w
        cc = tint(c, 0.28)
        face([p - o, p + o, p + q * l * 0.7 + o * 0.8, p + q * l, p + q * l * 0.7 - o * 0.8], cc)


def bend(a, ang, L, cur, n=8):
    pts = [a]
    x = ang
    for i in range(n):
        pts.append(pts[-1] + V((math.cos(x), math.sin(x), 0)) * (L / n))
        x += cur / n
    return pts


def ang(d):
    return math.atan2(d.y, d.x)


def along(pts, t):
    k = min(len(pts) - 1.001, t * (len(pts) - 1))
    i = int(k)
    return pts[i].lerp(pts[i + 1], k - i), (pts[i + 1] - pts[i]).normalized()


def line(pts, r0, r1, c):
    n = len(pts) - 1
    for i in range(n):
        stick(pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, c)


UPW = math.pi / 2


def base(ix):
    return V((ix % 4 + 0.5, 3 - ix // 4 + 0.015, 0))


BR = (0.16, 0.10, 0.06)


def spruce(ix, n=11):
    G = (0.050, 0.115, 0.035)
    T = (0.12, 0.20, 0.05)
    m = bend(base(ix), UPW + rr(-0.05, 0.05), 0.95, rr(-0.12, 0.12))
    line(m, 0.011, 0.003, BR)
    needles(m[0], m[-1], 0.035, 120, G)
    for i in range(n):
        for e in (-1, 1):
            t = 0.05 + 0.88 * i / n + rr(0, 0.04)
            p, d = along(m, t)
            L = 0.42 * (1 - t) ** 0.75 * (0.55 + 0.9 * min(1, t * 3.5)) * rr(0.8, 1.15) + 0.03
            b = bend(p, ang(d) + e * rr(0.75, 1.0), L, -e * rr(0.2, 0.5), 5)
            line(b, 0.005, 0.002, BR)
            for j in range(5):
                needles(b[j], b[j + 1], 0.034, int(210 * L / 5) + 3, G if j < 4 else T)
            for q in range(int(L / 0.055)):
                for f in (-1, 1):
                    u = 0.15 + 0.8 * q / max(1, L / 0.055)
                    pp, dd = along(b, min(0.98, u))
                    l = L * 0.38 * (1 - u * 0.7) * rr(0.7, 1.2)
                    if l < 0.02:
                        continue
                    c = bend(pp, ang(dd) + f * rr(0.6, 0.9), l, -f * 0.3, 2)
                    line(c, 0.003, 0.0015, BR)
                    needles(c[0], c[1], 0.032, int(110 * l) + 3, G)
                    needles(c[1], c[2], 0.032, int(110 * l) + 3, T if R.random() < 0.6 else G)


def pinecard(ix):
    G = (0.085, 0.15, 0.075)
    m = bend(base(ix), UPW, 0.62, 0.1)
    line(m, 0.012, 0.006, (0.2, 0.11, 0.06))
    tips = [(m[-1], along(m, 1)[1], 0.26)]
    for i in range(7):
        for e in (-1, 1):
            t = 0.25 + 0.7 * i / 7
            p, d = along(m, t)
            b = bend(p, ang(d) + e * rr(0.55, 0.95), 0.36 * (1 - t * 0.45) * rr(0.8, 1.2), -e * 0.6, 5)
            line(b, 0.007, 0.004, (0.2, 0.11, 0.06))
            tips.append((b[3], (b[5] - b[3]), (b[5] - b[3]).length + 0.03))
            if R.random() < 0.95:
                pp, dd = along(b, 0.55)
                c = bend(pp, ang(dd) - e * 0.7, 0.13, e * 0.3, 3)
                line(c, 0.005, 0.003, (0.2, 0.11, 0.06))
                tips.append((c[1], c[3] - c[1], 0.1))
    for p, d, l in tips:
        needles(p, p + d.normalized() * l, 0.115, int(330 * l) + 30, G, (0.35, 0.95), 0.0021)


def leafy(ix, c, prof, L, W, main=0.9, side=6, sl=0.42, sa=(0.5, 0.8), step=0.05, droop=0, cur=0, wood=BR, pet=0.35):
    m = bend(base(ix), UPW + rr(-0.08, 0.08), main, cur)
    line(m, 0.009, 0.002, wood)
    tw = [(m, 0.25)]
    for i in range(side):
        e = 1 if i % 2 else -1
        t = 0.12 + 0.72 * i / side
        p, d = along(m, t)
        b = bend(p, ang(d) + e * rr(*sa), sl * (1.1 - t) * rr(0.8, 1.15) + 0.08, -e * rr(0.2, 0.6), 6)
        line(b, 0.0045, 0.0015, wood)
        tw.append((b, 0.12))
    for b, t0 in tw:
        ln = sum((b[i + 1] - b[i]).length for i in range(len(b) - 1))
        n = max(3, int(ln * (1 - t0) / step))
        for i in range(n + 1):
            t = t0 + (1 - t0) * i / n
            p, d = along(b, min(0.995, t))
            e = 1 if i % 2 else -1
            if i == n:
                e = 0.1
            a = ang(d) + e * rr(0.6, 1.15)
            q = V((math.cos(a), math.sin(a), rr(-0.25, 0.35)))
            p2 = p + q * L * pet * 0.5
            stick(p, p2, 0.0018, 0.0014, (0.15, 0.2, 0.05))
            l = L * rr(0.7, 1.15)
            leaf(p2, q, l, W * l / L, prof, c)
    return tw


def pinnate(p, d, L, c, n=6, lw=0.32):
    a = ang(d)
    b = bend(p, a, L, rr(-0.4, 0.4), 6)
    line(b, 0.0025, 0.0012, (0.17, 0.2, 0.06))
    for i in range(n + 1):
        t = 0.22 + 0.78 * i / n
        q, dd = along(b, min(0.995, t))
        for e in ((-1, 1) if i < n else (0,)):
            k = ang(dd) + e * 1.05
            l = L * 0.36 * (1 - 0.35 * abs(t - 0.55))
            leaf(q, V((math.cos(k), math.sin(k), rr(-0.2, 0.2))), l, l * lw * 0.75, OV, c, roll=rr(-0.35, 0.35))


def dot(p, r, c):
    n = 10
    pts = [p + V((math.cos(6.283 * i / n) * r, math.sin(6.283 * i / n) * r, 0)) for i in range(n)]
    top = p + V((-0.2 * r, 0.2 * r, r))
    for i in range(n):
        face([pts[i], pts[(i + 1) % n], top], tuple(x * (1.3 if 2 < i < 6 else 0.85) for x in c))


def flower(p, r, c):
    for i in range(5):
        a = i * 1.2566 + 0.3
        leaf(p, V((math.cos(a), math.sin(a), 0.2)), r, r * 0.55, RO, c, fold=0.1, curl=0, roll=0)
    dot(p + V((0, 0, 0.004)), r * 0.28, (0.75, 0.55, 0.08))


spruce(0)
spruce(1, 9)
pinecard(2)
for cell, side in ((3, 6), (4, 8)):
    leafy(cell, (0.085, 0.165, 0.035), OAK, 0.17, 0.062, 0.72, side, 0.36, (0.5, 0.9), 0.052, pet=0.1)
leafy(5, (0.105, 0.20, 0.045), RO, 0.13, 0.058, 0.80, 6, 0.40, (0.5, 0.9), 0.065)
leafy(6, (0.12, 0.19, 0.075), LA, 0.13, 0.015, 0.88, 9, 0.46, (0.35, 0.6), 0.030)
# juniper
G = (0.085, 0.15, 0.085)
m = bend(base(7), UPW, 0.93, 0.1)
line(m, 0.009, 0.003, BR)
for i in range(16):
    e = 1 if i % 2 else -1
    t = 0.03 + 0.85 * i / 16
    p, d = along(m, t)
    b = bend(p, ang(d) + e * rr(0.35, 0.6), 0.40 * (1 - t * 0.6) * rr(0.8, 1.1), -e * 0.35, 4)
    line(b, 0.005, 0.002, BR)
    needles(b[0], b[4], 0.036, 130, G, (0.6, 1.1))
    for q in range(4):
        pp, dd = along(b, 0.2 + 0.18 * q)
        c = bend(pp, ang(dd) + rr(-0.7, 0.7), 0.11, 0, 2)
        needles(c[0], c[2], 0.032, 36, G, (0.6, 1.1))
needles(m[0], m[-1], 0.036, 150, G)
leafy(8, (0.13, 0.235, 0.05), OV, 0.062, 0.021, 0.85, 10, 0.42, (0.45, 0.8), 0.034, wood=(0.11, 0.16, 0.05))
# heather
for i in range(15):
    a = UPW + rr(-0.42, 0.42)
    b = bend(base(9) + V((rr(-0.05, 0.05), 0, rr(0, 0.05))), a, rr(0.6, 0.95), rr(-0.2, 0.2), 8)
    line(b, 0.005, 0.002, (0.15, 0.09, 0.05))
    needles(b[0], b[5], 0.022, 170, (0.09, 0.13, 0.045))
    for j in range(52):
        t = rr(0.48, 1)
        p, d = along(b, min(0.99, t))
        s = rr(-0.02, 0.02)
        dot(p + V((s, 0, 0.01)), rr(0.007, 0.011), tint((0.26, 0.095, 0.20), 0.3))
# bramble
m = bend(base(10), UPW + 0.25, 0.86, -0.6)
line(m, 0.008, 0.004, (0.22, 0.07, 0.05))
for i in range(12):
    e = 1 if i % 2 else -1
    p, d = along(m, 0.05 + 0.94 * i / 12)
    a = ang(d) + e * rr(0.7, 1.1)
    q = V((math.cos(a), math.sin(a), 0))
    p2 = p + q * 0.1
    stick(p, p2, 0.003, 0.002, (0.2, 0.12, 0.06))
    for k in (-1, 0, 1):
        aa = a + k * 1.0
        leaf(
            p2,
            V((math.cos(aa), math.sin(aa), rr(-0.1, 0.2))),
            0.13 if k == 0 else 0.105,
            0.036,
            OV,
            (0.075, 0.15, 0.04),
            roll=rr(-0.3, 0.3),
        )


def rose(ix, blooms):
    m = bend(base(ix), UPW - 0.1, 0.75, 0.3)
    line(m, 0.008, 0.004, (0.14, 0.13, 0.05))
    for i in range(12):
        e = 1 if i % 2 else -1
        p, d = along(m, 0.08 + 0.9 * i / 12)
        a = ang(d) + e * rr(0.6, 1.0)
        pinnate(p, V((math.cos(a), math.sin(a), 0)), rr(0.24, 0.34), (0.10, 0.19, 0.055), 3, 0.5)
    for x, y in ((-0.2, 0.55), (0.13, 0.72), (0.25, 0.42), (0.05, 0.35)) if blooms else ():
        flower(base(ix) + V((x, y, 0.12)), 0.062, (0.72, 0.32, 0.42))


def birch(ix, n):
    """A spray of long thin twigs that hang from one point, with small leaves far apart: the light goes through between them."""
    for i in range(n):
        k = (i / (n - 1) - 0.5) * 2
        b = bend(base(ix) + V((0.02 * k, 0, 0)), UPW - k * rr(0.55, 0.72), rr(0.7, 0.95) * (1 - 0.1 * abs(k)), k * rr(0.45, 0.75), 12)
        line(b, 0.0042, 0.0015, (0.10, 0.055, 0.04))
        m = rr(20, 24)
        for j in range(int(m)):
            t = 0.14 + 0.86 * (j + rr(-0.2, 0.2)) / m
            p, d = along(b, min(0.995, max(0, t)))
            a = ang(d) + (1 if j % 2 else -1) * rr(0.4, 1.0)
            q = V((math.cos(a), math.sin(a), rr(-0.3, 0.3)))
            stick(p, p + q * 0.026, 0.0016, 0.0012, (0.15, 0.2, 0.05))
            l = rr(0.045, 0.066) * (1.1 - 0.2 * t)
            leaf(p + q * 0.026, q, l, l * 0.37, BI, (0.13, 0.225, 0.045), curl=0.1)


def rowan(ix):
    """Long leaves of many small ones in two rows, that spread from the end of a twig."""
    m = bend(base(ix), UPW, 0.5, 0.15)
    line(m, 0.009, 0.004, (0.13, 0.10, 0.075))
    for i in range(6):
        e = 1 if i % 2 else -1
        t = 0.25 + 0.75 * i / 6
        p, d = along(m, min(0.99, t))
        a = ang(d) + (e * rr(0.6, 1.0) if i < 5 else 0.05)
        pinnate(p, V((math.cos(a), math.sin(a), 0)), rr(0.36, 0.42), (0.085, 0.17, 0.045), 7, 0.27)


was = R.getstate()
rose(11, True)
# The last row is younger than the others. The numbers of the first rows stay as they are, so that no old cell changes.
birch(12, 8)
birch(13, 6)
rowan(14)
R.setstate(was)
rose(15, False)


me = bpy.data.meshes.new("a")
me.from_pydata([tuple(p) for p in P], [], F)
ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
ca.data.foreach_set("color", np.array([(*c, 1) for c in C], dtype=np.float32).ravel())
o = bpy.data.objects.new("a", me)
sc = bpy.context.scene
sc.collection.objects.link(o)
mt = bpy.data.materials.new("m")
mt.use_nodes = True
nt = mt.node_tree
b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
b.inputs["Roughness"].default_value = 1
a = nt.nodes.new("ShaderNodeVertexColor")
a.layer_name = "Col"
nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
me.materials.append(mt)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (1, 1, 1, 1)
bg.inputs[1].default_value = 0.8
s = bpy.data.lights.new("s", "SUN")
s.energy = 1.1
s.angle = 0.5
so = bpy.data.objects.new("s", s)
so.rotation_euler = (0.5, -0.4, 0)
sc.collection.objects.link(so)
c = bpy.data.cameras.new("c")
c.type = "ORTHO"
c.ortho_scale = 4
co = bpy.data.objects.new("c", c)
co.location = (2, 2, 5)
sc.collection.objects.link(co)
sc.camera = co
r = sc.render
r.engine = "CYCLES"
sc.cycles.samples = 24
sc.cycles.use_denoising = False
r.film_transparent = True
r.resolution_x = r.resolution_y = SIZE
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"
r.filepath = str(OUT)
r.threads_mode = "FIXED"
r.threads = 6
bpy.ops.render.render(write_still=True)
# colour of the leaves goes out under the clear pixels, so that no dark edge comes
im = bpy.data.images.load(str(OUT))
n = SIZE
px = np.empty(n * n * 4, dtype=np.float32)
im.pixels.foreach_get(px)
px = px.reshape(n, n, 4)
al = px[..., 3:]
out = np.where(al > 0.6, px[..., :3], 0)
known = (al > 0.6).astype(np.float32)
cur = out * known
for k in range(24):
    s = sum(np.roll(cur, d, ax) for ax in (0, 1) for d in (-1, 1))
    w = sum(np.roll(known, d, ax) for ax in (0, 1) for d in (-1, 1))
    new = (known < 0.5) & (w > 0)
    cur = np.where(new, s / np.maximum(w, 1), cur)
    known = np.where(new, 1, known)
mean = (px[..., :3] * al).reshape(4, n // 4, 4, n // 4, 3).sum((1, 3)) / np.maximum(
    al.reshape(4, n // 4, 4, n // 4, 1).sum((1, 3)), 1e-6
)
full = np.repeat(np.repeat(mean, n // 4, 0), n // 4, 1)
cur = np.where(known > 0.5, cur, full)
px[..., :3] = cur
im.pixels.foreach_set(px.ravel())
im.filepath_raw = str(OUT)
im.save()
subprocess.run(
    ["cwebp", "-quiet", "-q", "72", "-alpha_q", "70", "-exact", str(OUT), "-o", str(ROOT / "assets/garden/twigs.webp")],
    check=True,
)
print("DONE", len(F), "faces")
