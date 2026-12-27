"""The body of each animal in the game, from the models that were read: its triangles, its joints and its eyes.
Four of them (dog, squirrel, hedgehog and the fox) get another shape here than the maker gave them. Joints and eyes go through the same bends as the skin, so they stay in place.
Metres, y up, it looks to +z. Joints with x > 0 are of its left side; the right side is the mirror of it."""
import math
import bpy, bmesh
import numpy as np
from read import read

def smooth(a, b, v): k = np.clip((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

def weld(P):
    q, inv = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_inverse=True); return inv.ravel(), len(q)

def pieces(P, I):
    """For each point: which loose piece it belongs to, the largest is 0."""
    w, n = weld(P); r = np.arange(n); e = np.concatenate([w[I[:, [0, 1]]], w[I[:, [1, 2]]]])
    while True:
        m = np.minimum(r[e[:, 0]], r[e[:, 1]]); o = r.copy(); np.minimum.at(r, e[:, 0], m); np.minimum.at(r, e[:, 1], m); r = r[r]
        if (o == r).all(): break
    u, l, c = np.unique(r[w], return_inverse=True, return_counts=True); rank = np.empty(len(u), int); rank[np.argsort(-c)] = np.arange(len(u)); return rank[l.ravel()]

def solid(P, I, voxel, rounds, balls=(), fine=2, fill=True):
    """One closed skin round a shape and some balls: (place, (rx, ry, rz)) each."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    w, n = weld(P); W = np.zeros((n, 3)); W[w] = P; F = w[I]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    m = bpy.data.meshes.new('m'); m.from_pydata(W.tolist(), [], F.tolist()); o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o)
    b = bmesh.new(); b.from_mesh(m)
    if fill: bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0)
    for at, r in balls:
        for v in bmesh.ops.create_icosphere(b, subdivisions=fine, radius=1)['verts']: v.co = [v.co[j] * r[j] + at[j] for j in range(3)]
    b.to_mesh(m); b.free()
    q = o.modifiers.new('r', 'REMESH'); q.mode = 'VOXEL'; q.voxel_size = voxel
    q = o.modifiers.new('s', 'SMOOTH'); q.factor = .5; q.iterations = rounds
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    return np.array([v.co[:] for v in e.vertices]), np.array([t.vertices[:] for t in e.loop_triangles])

def turn(P, pivot, a, w=1.):
    """Round the x axis at pivot (y, z). w: how much of the angle each point gets."""
    y, z = P[:, 1] - pivot[0], P[:, 2] - pivot[1]; a = a * w; Q = P.copy()
    Q[:, 1] = pivot[0] + np.cos(a) * y + np.sin(a) * z; Q[:, 2] = pivot[1] - np.sin(a) * y + np.cos(a) * z; return Q

def tube(pts, rad, n=7):
    """Balls along a line, that become a tail."""
    out = []; pts = np.array(pts, float)
    for i in range(len(pts) - 1):
        for t in np.linspace(0, 1, n)[:-1]: r = rad[i] * (1 - t) + rad[i + 1] * t; out.append(((pts[i] * (1 - t) + pts[i + 1] * t).tolist(), (r, r, r)))
    return out

class Body:
    """What a shape is made of. go(f) sends skin, colours, joints and eyes through the same bend."""
    def __init__(s, d, joints=None, eyes=(), part=None):
        ok = np.isin(d['part'][d['idx'][:, 0]], part) if part else np.ones(len(d['idx']), bool)
        s.P, s.I, s.cloud, s.tint = d['pos'].copy(), d['idx'][ok], d['cloud'].copy(), d['tint']
        s.J = {k: np.array(v, float) for k, v in (joints or {}).items()}; s.E = [dict(e, at=np.array(e['at'], float)) for e in eyes]
    def go(s, f):
        n = [len(s.P), len(s.cloud), len(s.J), len(s.E)]; c = np.cumsum(n)
        Q = f(np.vstack([s.P, s.cloud.reshape(-1, 3), np.array(list(s.J.values())).reshape(-1, 3), np.array([e['at'] for e in s.E]).reshape(-1, 3)]))
        s.P, s.cloud = Q[:c[0]], Q[c[0]:c[1]]; s.J = dict(zip(s.J, Q[c[1]:c[2]])); s.E = [dict(e, at=q) for e, q in zip(s.E, Q[c[2]:])]; return s
    def solid(s, *a, **k): s.P, s.I = solid(s.P, s.I, *a, **k); return s
    def down(s): y = np.sort(s.P[np.unique(s.I)][:, 1])[4]; return s.go(lambda P: P - [0, y, 0])

def four(pelvis, spine, chest, neck, neck2, head, nose, ear, tip, front, back, tail):
    """Names for the joints of one with four legs. front: shoulder, elbow, wrist, ball of the foot, toe. back: hip, knee, hock, ball of the foot, toe."""
    J = dict(pelvis=pelvis, spine=spine, chest=chest, neck=neck, neck2=neck2, head=head, nose=nose, ear=ear, eartip=tip)
    J.update({f'f{i}': p for i, p in enumerate(front)}); J.update({f'h{i}': p for i, p in enumerate(back)}); J.update({f't{i}': p for i, p in enumerate(tail)}); return J

def eye(at, out, r, iris, pupil=.5, slit=0): return [dict(at=at, n=out, r=r, iris=iris, pupil=pupil, slit=slit)]

# ---- the animals

def cow(folder):
    J = four((0, 1.12, -.82), (0, 1.12, -.25), (0, 1.12, .3), (0, 1.12, .66), (0, 1.17, .88), (0, 1.24, 1.08), (0, 1.03, 1.53), (.12, 1.4, 1.09), (.34, 1.42, 1.04),
             [(.2, .92, .6), (.21, .68, .34), (.215, .37, .45), (.215, .13, .47), (.215, .02, .55)], [(.2, 1.06, -.86), (.22, .77, -.76), (.215, .52, -1.08), (.215, .14, -1.06), (.215, .02, -1.0)],
             [(0, 1.3, -1.07), (0, 1.13, -1.14), (0, .9, -1.26), (0, .72, -1.4), (0, .58, -1.55)])
    b = Body(read('cow', folder), J, eye([.1235, 1.262, 1.232], [.92, .05, .42], .034, '24140c', .7))
    # the tail of the model flies out behind: here it hangs
    def hang(P): w = smooth(-1.06, -1.13, P[:, 2]) * (np.abs(P[:, 0]) < .09); return turn(P, (1.22, -1.08), math.radians(33), w)
    return b.go(hang)

def horse(folder):
    J = four((0, 1.3, -.72), (0, 1.27, -.2), (0, 1.24, .26), (0, 1.36, .48), (0, 1.6, .62), (0, 1.76, .78), (0, 1.45, 1.17), (.075, 1.9, .85), (.09, 2.0, .9),
             [(.17, 1.08, .46), (.19, .88, .29), (.2, .5, .32), (.2, .17, .27), (.2, .03, .42)], [(.18, 1.2, -.84), (.18, .93, -.76), (.18, .57, -1.08), (.18, .19, -1.12), (.18, .03, -1.02)],
             [(0, 1.4, -1.04), (0, 1.25, -1.13), (0, 1.0, -1.19), (0, .75, -1.21), (0, .5, -1.2)])
    d = read('horse', folder); b = Body(d, J, eye([.105, 1.765, .973], [.93, .05, .35], .03, '1d110a', .75))
    tail = tube([J['t0'], J['t1'], J['t2'], J['t3'], J['t4']], [.03, .045, .055, .045, .012], 9)
    P, I = solid(np.array([[0, 1.5, .5], [0, 1.501, .5], [.001, 1.5, .5]]), np.array([[0, 1, 2]]), .014, 4, tail, fine=1, fill=False)
    b.strands = mane(b, [np.array(J[f't{i}'], float) for i in range(5)]); n = len(b.P); b.I = np.vstack([b.I, I + n]); b.P = np.vstack([b.P, P]); b.hair = (n, len(P)); return b

def mane(b, tail):
    """The long hair of a horse, in strands: the points of each, to its side, out of the body, how wide, a number of its own and how light. The mane falls over the right side of the neck, the forelock between the eyes, and the tail round its own line."""
    from mathutils.bvhtree import BVHTree
    skin = BVHTree.FromPolygons(b.P.tolist(), b.I.tolist()); r = np.random.RandomState(3); out = []; up = np.array([0, 1., 0])
    crest = np.array([(1.965, .86), (1.95, .74), (1.90, .58), (1.80, .42), (1.68, .26), (1.55, .13)])
    def onto(y, z, s, lift): # the side of the neck at this height
        h = skin.ray_cast((s * .6, y, z), (-s, 0, 0)); return (np.array(h[0]) + [s * lift, 0, 0], np.array(h[1])) if h[0] is not None and h[0][0] * s > -.01 else (None, None)
    def add(Q, N, wide):
        Q, N = np.array(Q), np.array(N); d = np.gradient(Q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = N - d * (N * d).sum(1, keepdims=True); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); out.append((Q, np.cross(d, N), N, wide, r.uniform(-1, 1), r.uniform(.75, 1.3)))
    for side, many, long in ((-1, 100, .42), (-1, 80, .3), (1, 70, .24)):
        for k in np.linspace(0, 1, many):
            k = np.clip(k + r.uniform(-.02, .02), 0, 1) * 5; i = min(4, int(k)); y, z = crest[i] * (1 - k + i) + crest[i + 1] * (k - i); L = long * np.sin(np.pi * min(1, .3 + .55 * k / 5)) * r.uniform(.75, 1.12); drift, wave, phase = r.uniform(-.03, .07), r.uniform(.0, .012), r.uniform(0, 6)
            Q, N = [np.array([r.uniform(-.008, .008), y + .012, z])], [np.array([side * .5, 1, 0])]; last = .01
            for h in np.linspace(.12, 1, 6):
                zz = z + drift * h ** 1.5 + wave * np.sin(phase + 5 * h); p, n = onto(y + .01 - L * h, zz, side, .012 + (.02 if long > .3 else .008) * np.sin(np.pi * min(1, h * .8)))
                if p is None: p, n = np.array([side * last, y + .01 - L * h, zz]), np.array([side, .2, 0])
                last = max(last, abs(p[0])); p[0] = side * max(abs(p[0]), last * .9); Q.append(p); N.append(n * .5 + [side * .5, .15, 0])
            add(Q, N, r.uniform(.034, .056))
    for _ in range(16): # between its ears and down over the forehead
        x = r.uniform(-.03, .03); Q, N = [], []; L = r.uniform(.07, .14)
        for h in np.linspace(0, 1, 6):
            y = 1.965 - L * h; hit = skin.ray_cast((x * (1 + h), y, 1.6), (0, 0, -1)); Q.append(np.array([x * (1 + .8 * h), y, (hit[0][2] if hit[0] is not None and hit[0][2] > .8 else .87) + .012 + .01 * np.sin(np.pi * h)])); N.append([x * 4, .4, 1])
        add(Q, N, r.uniform(.018, .03))
    ts = np.linspace(0, 1, 5)
    for j in range(76):
        a = j * 2.4; begin = r.uniform(0, .3) ** 1.5; end = r.uniform(.8, 1.12); Q, N = [], []
        for h in np.linspace(0, 1, 8):
            t = begin + (end - begin) * h; c = np.array([np.interp(min(t, 1), ts, [q[k] for q in tail]) for k in range(3)]) - up * max(0, t - 1) * .9; R = np.interp(t, [0, .25, .6, 1, 1.2], [.03, .058, .072, .05, .02]) * r.uniform(.9, 1.1); o = np.array([np.cos(a), 0, np.sin(a)]); Q.append(c + o * R); N.append(o + up * .1)
        add(Q, N, r.uniform(.026, .045))
    return out

def pig(folder):
    d = read('pig', folder); j = d['joints']; g = lambda n: j[n]
    J = four((0, .55, -.36), (0, .56, -.16), (0, .56, .04), (0, .57, .2), (0, .59, .28), (0, .62, .35), (0, .55, .59), g('earbase.L_06'), g('earbase.L.001_00') + [.02, .06, .025],
             [(.11, .47, .17), (.105, .35, .06), (.1, .19, .105), (.099, .075, .1), (.099, .01, .14)], [(.108, .53, -.34), (.105, .4, -.25), (.1, .24, -.44), (.097, .08, -.44), (.097, .01, -.4)],
             [(0, .51, -.45), (0, .51, -.5), (0, .53, -.55), (0, .57, -.59), (0, .58, -.55)])
    return Body(d, J, eye(((g('eye.L_010') + [.004, 0, .004])).tolist(), [.75, .1, .65], .0165, '3a2a1c', .55))

def cat(folder):
    d = read('cat', folder)
    X = np.array([-.18761614, .90131684, -.39042047]); c = np.array([-.0036777, .2625976, .09407782]) # the plane that parts its two sides, found by looking for the best mirror
    X /= np.linalg.norm(X); Z = np.array([.03, .33, .37]) - np.array([.1, .08, -.36]); Z -= X * (Z @ X); Z /= np.linalg.norm(Z); R = np.stack([X, np.cross(Z, X), Z])
    b = Body(d, part=[1]); b.go(lambda P: turn((P - c) @ R.T, (0, 0), math.radians(25))); b.I = b.I[:, ::-1]; b.down() # that way of turning makes a mirror, so its outside would be its inside
    b.J = {k: np.array(v, float) for k, v in four((0, .32, -.19), (0, .315, -.05), (0, .3, .06), (0, .325, .14), (0, .345, .185), (0, .355, .22), (0, .34, .3), (.042, .4, .235), (.062, .447, .243),
        [(.05, .27, .12), (.05, .185, .075), (.038, .06, .075), (.035, .02, .1), (.034, .01, .122)], [(.045, .3, -.2), (.055, .2, -.17), (.035, .15, -.305), (.03, .045, -.29), (.028, .035, -.255)],
        [(0, .34, -.29), (0, .3, -.4), (0, .245, -.46), (0, .205, -.52), (0, .18, -.58)]).items()}
    b.E = [dict(e, at=np.array(e['at'])) for e in eye([.0268, .3655, .272], [.28, .02, .95], .0098, '8f9a3c', .42, 1)]
    return b.go(lambda P: turn(P, (.05, 0), math.radians(4.9))).down() # and now its four feet stand on the ground

def hen(folder):
    d = read('hen', folder); g = d['joints']; m = lambda n: g[n] * [1, 1, 1]
    J = dict(pelvis=(0, .215, -.06), spine=(0, .235, .0), chest=(0, .25, .06), neck=(0, .275, .095), neck2=(0, .32, .1), head=(0, .385, .095), nose=(0, .39, .16), t0=(0, .235, -.11), t1=(0, .3, -.15))
    J.update(h0=m('Thigh.L_031'), h1=m('Shin.L_032'), h2=m('Foot.L_033'), h3=m('ToeM.L_034'), h4=(.05, .008, .05), w0=(.055, .275, .055), w1=(.076, .235, .0), w2=(.08, .195, -.06), w3=(.07, .165, -.1))
    return Body(d, J, eye([.0165, .4015, .121], [.96, .1, .25], .0048, 'b5521c', .45))

FOX = four((0, .375, -.17), (0, .40, -.03), (0, .39, .09), (0, .42, .19), (0, .475, .27), (0, .505, .335), (0, .48, .5), (.045, .555, .345), (.06, .62, .35),
           [(.06, .36, .17), (.075, .26, .145), (.088, .1, .165), (.095, .025, .22), (.1, .005, .26)], [(.05, .36, -.18), (.06, .26, -.13), (.06, .13, -.275), (.055, .025, -.235), (.055, .005, -.20)],
           [(0, .385, -.25), (0, .33, -.33), (0, .22, -.38), (0, .12, -.42), (0, .03, -.49)])

def fox(folder): return Body(read('fox', folder), FOX, eye([.0262, .5075, .4035], [.62, .05, .78], .0125, 'b0721f', .4, 1))

MOUSE = four((0, .034, .012), (0, .037, .032), (0, .036, .05), (0, .039, .062), (0, .041, .068), (0, .043, .074), (0, .046, .0995), (.009, .046, .063), (.0145, .058, .06),
             [(.013, .028, .051), (.0145, .0175, .045), (.0135, .008, .057), (.0135, .0022, .066), (.0135, .0008, .074)], [(.013, .024, .014), (.0155, .015, .024), (.0135, .0075, .0085), (.0135, .002, .025), (.0135, .0008, .033)],
             [(0, .012, -.012), (0, .008, -.032), (0, .014, -.052), (0, .025, -.072), (0, .014, -.1)])
def mouse(folder): return Body(read('mouse', folder), MOUSE, eye([.0105, .0467, .0835], [.93, .2, .3], .0031, '0a0605', .9))


def dog(folder):
    """A spitz, as a Norwegian buhund: the fox with a shorter and deeper muzzle, a heavier body, thicker legs and a curled tail."""
    b = Body(read('fox', folder), {k: v for k, v in FOX.items() if k[0] != 't'}, eye([.0262, .5075, .4035], [.6, .06, .8], .0155, '3a1d0c', .62))
    b.I = b.I[~(b.P[:, 2] < -.258 - .14 * (.38 - b.P[:, 1]))[b.I].any(1)]
    def bend(P):
        P = P.copy(); y, z = P[:, 1].copy(), P[:, 2].copy(); head = smooth(.27, .35, z) * smooth(.36, .44, y); muzzle = smooth(.40, .46, z) * smooth(.40, .44, y)
        P[:, 2] = np.where(z > .405, .405 + (z - .405) * (1 - .32 * smooth(.405, .45, z)), z); P[:, 0] *= 1 + .2 * head + .42 * muzzle; P[:, 1] -= .025 * smooth(.505, .45, y) * muzzle
        ear = (y > .54) & (z > .2); P[ear, 1] = .54 + (y[ear] - .54) * .82; P[ear, 0] *= 1.08
        body = smooth(.18, .3, y) * (1 - head); P[:, 0] *= 1 + .2 * body + .16 * body * smooth(-.02, .14, z); P[:, 1] -= .05 * body * smooth(.38, .24, y) * smooth(-.14, .06, z); P[:, 2] += .02 * body * smooth(.14, .2, z) * smooth(.42, .3, y)
        leg = smooth(.24, .16, y); P[:, 0] = np.where(leg > 0, np.sign(P[:, 0]) * (np.abs(P[:, 0]) + (np.abs(P[:, 0]) - .055) * .28 * leg), P[:, 0])
        P[:, 2] = np.where(z < .1, .1 + (P[:, 2] - .1) * .9, P[:, 2]); return P * 1.13
    b.go(bend); T = [(0, .43, -.215), (0, .485, -.285), (.012, .575, -.315), (.035, .62, -.25), (.05, .55, -.17)]
    b.J.update({f't{i}': np.array(p) for i, p in enumerate(T)}); toes = [((s * (f[0] + d), .014, f[2] + .024 - .3 * abs(d)), (.0115, .0135, .021)) for f in (b.J['f3'], b.J['h3']) for s in (1, -1) for d in (-.018, 0, .018)]
    b.solid(.0048, 4, tube([(0, .43, -.215), (0, .465, -.27), (.005, .535, -.315), (.02, .6, -.30), (.035, .625, -.235), (.045, .59, -.18), (.05, .54, -.165)], [.055, .036, .034, .037, .036, .03, .014]) + toes); return b.down()

def small(folder, long_tail=False):
    """The body of the mouse without its tail and its large ears, for the squirrel and the hedgehog."""
    d = read('mouse', folder); b = Body(d, {k: v for k, v in MOUSE.items() if long_tail or k[0] != 't'}); b.I = b.I[(pieces(b.P, b.I)[b.I] == 0).all(1)]; b.I = b.I[(b.P[b.I][:, :, 2] > -.012).all(1)]
    P = b.P; b.I = b.I[~((P[:, 2] < .0775) & (P[:, 2] > .05) & (np.abs(P[:, 0]) > .0085) & (P[:, 1] > .047))[b.I].any(1)]
    return b

def squirrel(folder):
    """On its four feet, so that all it does comes from the joints. A short round head, long hind feet, ears with tufts and a tail as long as the body."""
    b = small(folder); s = 2.05
    def bend(P):
        P = P.copy(); y, z = P[:, 1].copy(), P[:, 2].copy(); P[:, 2] = np.where(z > .084, .084 + (z - .084) * .74, z)
        head = smooth(.066, .078, z); P[:, 0] *= 1 + .1 * head - .1 * smooth(.02, .05, z) * (1 - head) * smooth(.012, .025, y); P[:, 1] += .0035 * head # a neck that is thin behind a broad head
        return P * s
    b.E = [dict(e, at=np.array(e['at'])) for e in eye([.0110, .0478, .0822], [.95, .12, .28], .0036, '1a0d06', .85)]; b.go(bend)
    b.E[0]['r'] = .0057
    e = b.E[0]['at']; ears = []
    for q in (1, -1):
        for t in np.linspace(0, 1, 9): ears.append(((q * (.0135 + .0065 * t), e[1] + .008 + .025 * t, e[2] - .023 - .005 * t), (.0082 * (1 - .82 * t ** 1.5), .004, .0036 * (1 - .5 * t))))
    b.J.update(ear=np.array([.0135, e[1] + .008, e[2] - .023]), eartip=np.array([.02, e[1] + .033, e[2] - .028]))
    T = [(0, .03, -.022), (0, .031, -.056), (0, .05, -.095), (0, .098, -.116), (0, .148, -.104), (0, .19, -.112), (0, .212, -.142)] # an S: back, up, in to the body, and out at the end
    b.J.update({f't{i}': np.array(T[k]) for i, k in enumerate((0, 2, 3, 4, 6))}); paws = []; P = b.P; gone = np.zeros(len(P), bool)
    for g, wide, long in (('f', .0042, .013), ('h', .005, .015)): # its own paws, with toes: those of the mouse are too thin for this size
        at = b.J[g + '3']; p = np.abs(P[:, 0]) - at[0]; gone |= (np.abs(p) < .013) & (P[:, 2] > at[2] - .001) & (P[:, 2] < at[2] + .035) & (P[:, 1] < (.012 if g == 'f' else .009)); b.J[g + '4'] = at + [0, -.0015, long + .002]
        for q in (1, -1):
            paws += tube([(q * at[0], b.J[g + '2'][1] * .9, b.J[g + '2'][2] + .002), (q * at[0], .0052, at[2])], [.0042, .0044], 8) + [((q * at[0], .0042, at[2] + .002), (wide * 1.25, .0036, .0062))]
            for d in (-1.35, -.45, .45, 1.35): paws += tube([(q * at[0] + d * wide * .62, .0042, at[2] + .004), (q * at[0] + d * wide * 1.0, .0046, at[2] + long * .62), (q * at[0] + d * wide * 1.12, .0021, at[2] + long * (1.06 - .1 * abs(d)))], [.0021, .0021, .0014], 6)
    b.I = b.I[~gone[b.I].any(1)]; b.solid(.0014, 2, ears + tube(T, [.0075, .008, .012, .017, .018, .015, .006]) + paws); return b.down()

def hedgehog(folder):
    b = small(folder)
    def bend(P):
        P = P * 2.35; w = smooth(.19, .12, P[:, 2]) * smooth(.02, .05, P[:, 1]); P[:, 0] *= 1 + .5 * w; P[:, 1] *= 1 + .1 * w
        n = smooth(.2, .236, P[:, 2]); P[:, 2] += .008 * n; P[:, 1] -= .005 * n; return turn(P, (.09, .15), math.radians(-8), smooth(.13, .18, P[:, 2]))
    b.E = [dict(e, at=np.array(e['at'])) for e in eye([.0098, .0467, .0868], [.8, .2, .55], .0068, '0e0805', .9)]; b.go(bend)
    b.J.update({f't{i}': np.array([0, .045 - .004 * i, -.02 - .008 * i]) for i in range(5)})
    claws = [((q * (f[0] + d * .008), .004, f[2] + .012), (.0022, .0022, .0075)) for f in (b.J['f3'], b.J['h3']) for q in (1, -1) for d in (-1, 0, 1)]
    b.J.update(ear=np.array([.034, .116, .158]), eartip=np.array([.041, .128, .157]))
    ears = [((q * (.034 + .006 * t), .116 + .012 * t, .158 - .001 * t), (.0085 * (1 - .3 * t), .006, .0045)) for q in (1, -1) for t in np.linspace(0, 1, 5)]
    b.solid(.0024, 2, ears + [((0, .075, .05), (.066, .055, .085)), ((0, .05, -.022), (.03, .03, .02))] + claws); return b.down()

SHAPES = dict(cow=cow, horse=horse, pig=pig, cat=cat, dog=dog, hen=hen, fox=fox, mouse=mouse, squirrel=squirrel, hedgehog=hedgehog)
