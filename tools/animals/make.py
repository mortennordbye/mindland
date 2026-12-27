"""The animals of the game from the models of their makers: tools/animals/make.sh SOURCES kind...   SOURCES is a folder with the downloads, see sources.json.
For each kind one file, assets/animals/<kind>.bin: a body for near and a light one for far, with the bones that move it, the hair at each point, and the colours of all its looks.
The form: a number (how long the head is), the head as JSON, then the lists. Each list is cut into its columns, each number is the difference to the one before it, and 16-bit numbers have all their low bytes first. src/web/animals.ts reads it."""
import bpy, json, os, struct, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
sys.dont_write_bytecode = True; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from shapes import SHAPES, solid, smooth, weld
from coats import RULES

g = lambda v: (float(v[0]), -float(v[2]), float(v[1])) # to the axes of Blender
def normals(P, I, w=None):
    w = weld(P)[0] if w is None else w; f = P[I]; n = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]); N = np.zeros((w.max() + 1, 3))
    for k in range(3): np.add.at(N, w[I[:, k]], n)
    return (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12))[w]
def near(P): t = KDTree(len(P)); [t.insert(p, i) for i, p in enumerate(P)]; t.balance(); return t
def lighter(P, I, tris, keep):
    """Fewer triangles. keep: 0 to 1, where the shape must stay fine."""
    bpy.ops.wm.read_factory_settings(use_empty=True); w, n = weld(P); W = np.zeros((n, 3)); W[w] = P; K = np.zeros(n); K[w] = keep; F = w[I]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    m = bpy.data.meshes.new('m'); m.from_pydata(W.tolist(), [], F.tolist()); o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o)
    v = o.vertex_groups.new(name='k'); [v.add([i], float(1 - .85 * k), 'REPLACE') for i, k in enumerate(K)]
    if len(F) > tris: q = o.modifiers.new('d', 'DECIMATE'); q.ratio = tris / len(F); q.vertex_group = 'k'; q.vertex_group_factor = 1
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); return np.array([v.co[:] for v in e.vertices]), np.array([t.vertices[:] for t in e.loop_triangles])

def bones(J):
    """name -> (parent, from, to). x > 0 is its left side, l; the right side, r, is the mirror."""
    B = {}; put = lambda n, up, a, b: B.__setitem__(n, (up, np.array(J[a], float), np.array(J[b], float)))
    for n, up, to in (('pelvis', None, 'spine'), ('spine', 'pelvis', 'chest'), ('chest', 'spine', 'neck'), ('neck', 'chest', 'neck2'), ('neck2', 'neck', 'head'), ('head', 'neck2', 'nose')): put(n, up, n, to)
    many = [k for k in range(5) if f't{k}' in J]; [put(f't{k}', f't{k - 1}' if k else 'pelvis', f't{k}', f't{k + 1}') for k in many[:-1]]
    for s, m in (('l', 1), ('r', -1)):
        def side(n, up, a, b): B[n + s] = (up, J[a] * np.array([m, 1, 1]), J[b] * np.array([m, 1, 1]))
        if 'ear' in J: side('ear', 'head', 'ear', 'eartip')
        for k, up in (('f', 'chest'), ('h', 'pelvis'), ('w', 'chest')):
            for i in range(3 if k == 'w' else 4):
                if f'{k}0' in J: side(f'{k}{i}', up if not i else f'{k}{i - 1}{s}', f'{k}{i}', f'{k}{i + 1}')
    return B

def weights(P, I, B, voxel, leg=0):
    """How much each bone moves each point: heat that goes out from the bones through a closed body."""
    Q, F = solid(P, I, voxel, 1); bpy.ops.wm.read_factory_settings(use_empty=True)
    m = bpy.data.meshes.new('m'); m.from_pydata([g(p) for p in Q * 10], [], F.tolist()); o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o) # ten times as large: heat does not like small bodies
    a = bpy.data.armatures.new('a'); A = bpy.data.objects.new('a', a); bpy.context.scene.collection.objects.link(A); bpy.context.view_layer.objects.active = A; bpy.ops.object.mode_set(mode='EDIT')
    for n, (up, p, q) in B.items(): e = a.edit_bones.new(n); e.head = g(p * 10); e.tail = g(q * 10); e.parent = a.edit_bones[up] if up else None
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); A.select_set(True); bpy.context.view_layer.objects.active = A; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = list(B); W = np.zeros((len(Q), len(names))); at = {v.index: names.index(v.name) for v in o.vertex_groups}
    for i, v in enumerate(o.data.vertices):
        for k in v.groups: W[i, at[k.group]] = k.weight
    bad = W.sum(1) < 1e-4
    if bad.any(): # no heat came there: from its nearest bone
        for i in np.where(bad)[0]: W[i, np.argmin([np.linalg.norm(Q[i] - (p + (q - p) * np.clip((Q[i] - p) @ (q - p) / max(1e-9, (q - p) @ (q - p)), 0, 1))) for _, p, q in B.values()])] = 1
    if leg: # a small body lies on its feet: the lower legs move only what is near them, not the belly
        for j, n in enumerate(names):
            if n[0] in 'fh' and n[1] in '123':
                _, p, q = B[n]; t = np.clip((Q - p) @ (q - p) / max(1e-9, (q - p) @ (q - p)), 0, 1); d = np.linalg.norm(Q - p - t[:, None] * (q - p), axis=1); k = smooth(leg * 1.9, leg, d); W[:, names.index(n[0] + '0' + n[-1])] += W[:, j] * (1 - k) * .35; W[:, names.index('chest' if n[0] == 'f' else 'pelvis')] += W[:, j] * (1 - k) * .65; W[:, j] *= k
    print('  weights', len(Q), 'points,', bad.sum(), 'without heat'); t = near(Q)
    def of(X): 
        out = np.zeros((len(X), W.shape[1]))
        for i, x in enumerate(X): h = t.find_n(x, 4); k = np.array([1 / (d + 1e-5) for _, _, d in h]); out[i] = (W[[j for _, j, _ in h]] * k[:, None]).sum(0) / k.sum()
        return out / np.maximum(out.sum(1, keepdims=True), 1e-9)
    return of

def shade(P, N, Q, F, far):
    """How much of the sky each point sees, 0 to 1."""
    t = BVHTree.FromPolygons(Q.tolist(), F.tolist()); r = np.random.RandomState(2); D = r.normal(size=(56, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); out = np.zeros(len(P))
    for i, (p, n) in enumerate(zip(P, N)):
        d = np.where((D @ n)[:, None] < 0, -D, D); k = np.maximum(.1, d @ n); hit = np.array([t.ray_cast(Vector(p + n * far * .02), Vector(q), far)[0] is not None for q in d]); out[i] = 1 - (k * hit).sum() / k.sum()
    return out

def order(P, I):
    """Triangles near each other come after each other, and points in the order in which they are used: it is faster to draw and smaller to send."""
    c = P[I].mean(1); c = ((c - c.min(0)) / (np.ptp(c, axis=0) + 1e-9) * 1023).astype(np.int64); key = np.zeros(len(I), np.int64)
    for b in range(10):
        for a in range(3): key |= ((c[:, a] >> b) & 1) << (3 * b + a)
    I = I[np.argsort(key)]; seen, first = np.unique(I.ravel(), return_index=True); o = seen[np.argsort(first)]; to = np.empty(len(P), int); to[o] = np.arange(len(o)); return o, to[I]

def ball(e, fine):
    """The front of an eye: points, normals, triangles and where each point is as seen from the front."""
    z = np.array(e['n'], float); z /= np.linalg.norm(z); x = np.cross([0, 1, 0], z); x /= np.linalg.norm(x); y = np.cross(z, x); L = [(0, 0, 1)]; T = []; rings, n = fine
    for i in range(1, rings + 1):
        a = i / rings * 1.75
        for j in range(n): b = j / n * 6.28319; L.append((np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)))
        for j in range(n):
            q = 1 + (i - 1) * n + j; r = 1 + (i - 1) * n + (j + 1) % n
            if i == 1: T.append((0, q, r))
            else: T += [(q - n, q, r), (q - n, r, r - n)]
    L = np.array(L); D = L[:, :1] * x + L[:, 1:2] * y + L[:, 2:] * z; return np.array(e['at']) + D * e['r'], D, np.array(T), L

def columns(a):
    a = a.reshape(len(a), -1); d = np.diff(a.astype(np.int64), axis=0, prepend=0)
    if a.dtype.itemsize == 1: return (d & 255).astype('u1').T.tobytes()
    d = ((d + 32768) % 65536) - 32768; z = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.int64); return b''.join((z[:, c] & 255).astype('u1').tobytes() + (z[:, c] >> 8).astype('u1').tobytes() for c in range(a.shape[1]))

def make(kind, folder, out):
    r = RULES[kind]; b = SHAPES[kind](folder); P, I = b.P, b.I; o, I = order(P, I); hair = getattr(b, 'hair', None); part = np.zeros(len(P), int)
    if hair: part[hair[0]:hair[0] + hair[1]] = 1
    P, part = P[o], part[o]; B = bones(b.J); names = list(B); size = np.ptp(P, axis=0).max(); high = max(size, 1e-6)
    W = weights(P, I, B, size / 190, r.get('leg', 0)); HN = normals(P, I); full = near(P); print(kind, len(I), 'triangles of the source')
    dots = near(b.cloud) if len(b.cloud) else None; Q, F = lighter(P, I, min(len(I), 9000), np.zeros(len(P))); lo, hi = P.min(0), P.max(0); keep = W(P)[:, [names.index(n) for n in ('head', 'earl', 'earr') if n in names]].sum(1); levels = []; blobs = []
    for level, tris in enumerate((r['near'], r['far'])):
        V, T = lighter(P, I, tris, keep * (1 if level == 0 else .35)); o, T = order(V, T); V = V[o]; hit = [full.find_n(v, 3) for v in V]; near_n = np.array([HN[[j for _, j, _ in h]].mean(0) for h in hit]); own = normals(V, T); N = own * .4 + near_n * .6; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); N = np.where(((N * own).sum(1) < .2)[:, None], own, N); b.part = np.array([part[h[0][1]] for h in hit])
        C = np.array([b.tint[[j for _, j, _ in dots.find_n(v, 10 if level == 0 else 40)]].mean(0) for v in V]) if dots else np.ones((len(V), 3)); k = r['rule'](V, N, C, b)
        c = k['comb'] - N * (k['comb'] * N).sum(1, keepdims=True) * .9; c /= np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-6); ao = shade(V, N, Q, F, high * .22); ao = np.maximum(ao, .66 * smooth(.1, -.4, N[:, 1])) if 'leg' in r else ao; looks = [np.clip(q, 0, 1) * (.42 + .58 * ao)[:, None] for q in k['looks']]
        w = W(V); top = np.argsort(-w, axis=1)[:, :4]; q = np.take_along_axis(w, top, 1); q = np.where(q < .03, 0, q); q /= q.sum(1, keepdims=True); q8 = np.floor(q * 255 + .5).astype(int); q8[:, 0] += 255 - q8.sum(1); top = np.where(q8 > 0, top, 0)
        flank = w[:, [names.index('spine'), names.index('chest'), names.index('pelvis')]] @ [1, .55, .45] * smooth(.15, .75, np.abs(N[:, 0])) * smooth(.9, .3, N[:, 1]); wet = np.clip(k['wet'], 0, .95); fur = np.clip(k['fur'], 0, None); old = np.clip(k['old'], 0, 1)
        S = [V, N, T, fur, wet, c, top, q8, flank, old, looks]
        if level == 0:
            for e in b.E:
                for s in (1, -1):
                    m = np.array([s, 1, 1]); ev, en, et, el = ball(dict(e, at=e['at'] * m, n=np.array(e['n']) * m), (4, 14) if high > .3 else (3, 11)); n = len(ev); iris = hexa_(e['iris']); h = names.index('head')
                    S[2] = np.vstack([S[2], et + len(S[0])]); S[0] = np.vstack([S[0], ev]); S[1] = np.vstack([S[1], en]); S[3] = np.r_[S[3], np.zeros(n)]; S[4] = np.r_[S[4], np.ones(n)]; S[5] = np.vstack([S[5], el]); S[6] = np.vstack([S[6], np.tile([h, 0, 0, 0], (n, 1))]); S[7] = np.vstack([S[7], np.tile([255, 0, 0, 0], (n, 1))]); S[8] = np.r_[S[8], np.zeros(n)]; S[9] = np.r_[S[9], np.zeros(n)]; S[10] = [np.vstack([q, np.tile(iris, (n, 1))]) for q in S[10]]
        levels.append(S)
    most = max(float(S[3].max()) for S in levels); low = np.min([S[0].min(0) for S in levels], 0); span = float(np.max([S[0].max(0) for S in levels] - low)); head = dict(kind=kind, low=low.round(6).tolist(), span=round(span, 6), most=round(most, 6), looks=len(levels[0][10]), eye=[b.E[0]['pupil'], b.E[0]['slit']],
        **{k: r[k] for k in ('hair', 'thin', 'flat', 'feather', 'spines') if k in r}, bones=[[n, names.index(up) if up else -1, *p.round(5).tolist(), *q.round(5).tolist()] for n, (up, p, q) in B.items()], belly=round(float(np.sort(P[(np.abs(P[:, 0]) < size * .03) & (np.abs(P[:, 2] - b.J['spine'][2]) < size * .12)][:, 1])[0]), 5), wide=round(float(np.ptp(P[np.abs(P[:, 2] - b.J['spine'][2]) < size * .1][:, 0])), 5), levels=[]); body = b''
    for V, N, T, fur, wet, c, top, q8, flank, old, looks in levels:
        head['levels'].append([len(V), len(T)]); body += columns(np.round((V - low) / span * 65535).astype('u2')) + columns(np.round(N * 127).astype('i1')) + columns(np.round(c * 127).astype('i1')) + columns(np.round(fur / most * 255).astype('u1')) + columns(np.round(wet * 255).astype('u1')) + columns(np.round(np.clip(flank, 0, 1) * 255).astype('u1')) + columns(np.round(old * 255).astype('u1')) + columns(top.astype('u1')) + columns(q8.astype('u1')) + b''.join(columns(np.round(np.sqrt(np.clip(q, 0, 1)) * 255).astype('u1')) for q in looks) + columns(T.ravel().astype('u2'))
    raw = json.dumps(head, separators=(',', ':')).encode(); f = f'{out}/{kind}.bin'; open(f, 'wb').write(struct.pack('<I', len(raw)) + raw + body); import gzip; print('MADE', kind, head['levels'], os.path.getsize(f) // 1024, 'kB,', len(gzip.compress(open(f, 'rb').read())) // 1024, 'kB on its way')
def hexa_(h): return np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)])

if __name__ == '__main__':
    folder, *kinds = sys.argv[sys.argv.index('--') + 1:]; out = os.environ.get('OUT', HERE + '/../../assets/animals'); os.makedirs(out, exist_ok=True)
    for k in kinds or list(SHAPES): make(k, folder, out)
