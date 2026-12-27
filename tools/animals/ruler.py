"""Pictures of the shapes with a ruler and their joints, to find the places of the joints: blender --background --disable-autoexec --python tools/animals/ruler.py -- SOURCES OUT kind..."""
import bpy, math, os, sys
import numpy as np
from mathutils import Vector
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import SHAPES

folder, out, *kinds = sys.argv[sys.argv.index('--') + 1:]
g = lambda v: Vector((v[0], -v[2], v[1]))
for kind in kinds:
    b = SHAPES[kind](folder); used = np.unique(b.I); P = b.P; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    m = bpy.data.meshes.new('m'); m.from_pydata([g(p)[:] for p in P], [], b.I.tolist()); m.polygons.foreach_set('use_smooth', [True] * len(m.polygons)); o = bpy.data.objects.new('o', m); sc.collection.objects.link(o)
    lo, hi = P[used].min(0), P[used].max(0); R = max(hi - lo); st = next(s for s in (.005, .01, .02, .05, .1, .2, .25) if R / s <= 16); mid = (lo + hi) / 2
    print('SIZE', kind, lo.round(3), hi.round(3), len(b.I))
    sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.color_type = 'OBJECT'; o.color = (.6, .6, .6, 1)
    w = bpy.data.worlds.new('w'); sc.world = w; w.color = (.9, .9, .9); sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = 1100; sc.render.resolution_y = 900; sc.render.image_settings.file_format = 'JPEG'
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'; c.data.ortho_scale = R * 1.25; c.data.clip_start = .0001; made = []
    def line(a, z, col, wide=.0006):
        u = bpy.data.curves.new('l', 'CURVE'); u.dimensions = '3D'; u.bevel_depth = R * wide; q = u.splines.new('POLY'); q.points.add(1); q.points[0].co = (*g(a), 1); q.points[1].co = (*g(z), 1); x = bpy.data.objects.new('l', u); x.color = col; sc.collection.objects.link(x); made.append(x)
    def text(t, at, v): f = bpy.data.curves.new('t', 'FONT'); f.body = t; f.size = R * .028; y = bpy.data.objects.new('t', f); y.location = g(at); y.rotation_euler = (-g(v)).to_track_quat('-Z', 'Y').to_euler(); y.color = (0, 0, 0, 1); sc.collection.objects.link(y); made.append(y)
    J = b.J; chains = [['pelvis', 'spine', 'chest', 'neck', 'neck2', 'head', 'nose'], ['ear', 'eartip'], *[[f'{k}{i}' for i in range(5)] for k in 'fhtw']]
    for name, v, ax, ay in (('side', (1, 0, 0), 2, 1), ('front', (0, 0, 1), 0, 1), ('top', (0, 1, .0001), 2, 0)):
        for q in made: bpy.data.objects.remove(q)
        made.clear(); f = np.array(v) * R * 1.2
        for k, o_ in ((ax, ay), (ay, ax)):
            for i in range(math.floor(lo[k] / st), math.ceil(hi[k] / st) + 1):
                a = mid.copy(); z = mid.copy(); a[k] = z[k] = i * st; a[o_] = mid[o_] - R * .58; z[o_] = mid[o_] + R * .58; a = a + f; z = z + f; line(a, z, (1, 0, 0, 1) if i == 0 else (.1, .3, .8, 1) if i % 2 == 0 else (.6, .7, .9, 1), .0004); text(f"{i * st:.3g}", a + np.array(v) * .01 * R, v)
        on = lambda p: np.where(np.abs(np.array(v)) > .5, mid + f * 1.02, p)
        for ch in chains:
            ch = [q for q in ch if q in J]
            for a, z in zip(ch, ch[1:]): line(on(np.array(J[a])), on(np.array(J[z])), (1, .45, 0, 1), .0022)
        for e in b.E: p = on(np.array(e['at'])); u = np.zeros(3); u[ay] = e['r']; line(p - u, p + u, (.9, 0, .7, 1), .004)
        V = g(v).normalized(); c.location = g(mid) + V * R * 3; c.rotation_euler = (-V).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f"{out}/{kind}-{name}.jpg"; bpy.ops.render.render(write_still=True)
