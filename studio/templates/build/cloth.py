import bpy
import bmesh
import math
import sys
import time
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

t0 = time.time()
A_ = sys.argv[sys.argv.index("--") + 1 :]
out = A_[0]
BEND = float(A_[1])
SHR = float(A_[2])
PR = float(A_[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


# Shirt outline, in the same units as the flat artwork (975 x 800), sampled from its curves.
def bez(p, n):
    a, b, c, d = map(Vector, p)
    return [
        ((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d)
        for t in [i / n for i in range(1, n + 1)]
    ]


def line(a, b, s=14):
    a, b = Vector(a), Vector(b)
    n = max(1, round((b - a).length / s))
    return [a.lerp(b, i / n) for i in range(1, n + 1)]


KIND = A_[4]
LONG = KIND == "long"
SH, AR = Vector((764, 80)), Vector((784, 330))
C1, C2 = (Vector((1078, 826)), Vector((905, 880))) if LONG else (Vector((972, 252)), Vector((886, 372)))
half = [Vector((580, 32))]
half += bez(((580, 32), (640, 48), (705, 63), (764, 80)), 14)
NS = len(half) - 1
if LONG:
    half += bez((SH, (860, 130), (1010, 520), C1), 62) + line(C1, C2) + bez((C2, (850, 700), (800, 470), AR), 42)
else:
    half += bez((SH, (820, 96), (910, 180), C1), 18) + line(C1, C2) + bez((C2, (850, 350), (815, 338), AR), 9)
NA = len(half) - 1
half += bez((AR, (776, 350), (776, 370), (776, 400)), 5) + line((776, 400), (776, 770)) + line((776, 770), (488, 778))
other = [Vector((976 - p.x, p.y)) for p in reversed(half[:-1])]


def neck(back):
    if back:
        return bez(((396, 32), (436, 58), (540, 58), (580, 32)), 16)[:-1]
    if KIND in ("crew", "grandad"):
        return bez(((396, 32), (420, 158), (556, 158), (580, 32)), 16)[:-1]
    d = {"v": 196, "polo": 205, "long": 205, "laces": 205}[KIND]
    return (
        bez(((396, 32), (404, 90), (452, 150), (488, d)), 8) + bez(((488, d), (524, 150), (572, 90), (580, 32)), 8)[:-1]
    )


SEAM = bez((SH, (762, 150), (766, 250), AR), 20)[:-1]
S = 0.0008  # to metres


def panel(depth, z, back):
    loop = half + other + neck(depth)
    n = len(loop)
    xs = [p.x for p in loop]
    ys = [p.y for p in loop]
    pts = [Vector((p.x, p.y)) for p in loop]
    import random

    random.seed(3)
    step = 9.5
    y = min(ys)
    r = 0

    def inside(q):
        c = False
        j = n - 1
        for i in range(n):
            a, b = loop[i], loop[j]
            if (a.y > q.y) != (b.y > q.y) and q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x:
                c = not c
            j = i
        return c

    def far(q):
        return all((q - p).length > step * 0.62 for p in loop)

    while y < max(ys):
        x = min(xs) + (step / 2 if r % 2 else 0)
        while x < max(xs):
            q = Vector((x + random.uniform(-1, 1), y + random.uniform(-1, 1)))
            if inside(q) and far(q):
                pts.append(q)
            x += step
        y += step * 0.87
        r += 1
    cons = []
    seams = [[p if sd == 0 else Vector((976 - p.x, p.y)) for p in SEAM] for sd in (0, 1)]
    # Filter once, before any index is taken: removing points later would shift the first seam.
    pts = pts[:n] + [p for p in pts[n:] if all((p - q).length > step * 0.55 for sp in seams for q in sp)]
    for sd, sp in enumerate(seams):
        i0 = len(pts)
        pts += sp
        aa = [NS, NA] if sd == 0 else [2 * len(half) - 2 - NS, 2 * len(half) - 2 - NA]
        ids = [aa[0]] + list(range(i0, i0 + len(sp))) + [aa[1]]
        cons += list(zip(ids, ids[1:]))
    v, e, f, *_ = delaunay_2d_cdt(pts, cons, [list(range(n))], 1, 1e-4)
    return v, f, n


bm = bmesh.new()
lay = bm.verts.layers.int.new("neck")
fv, ff, n = panel(False, 0, False)
bv, bf, _ = panel(True, 0, True)


def add(vs, fs, z):
    a = [bm.verts.new(((p.x - 488) * S, (400 - p.y) * S, z)) for p in vs]
    for f in fs:
        try:
            bm.faces.new([a[i] for i in f])
        except ValueError:
            pass
    return a


A = add(fv, ff, 0.012)
nf = len(bm.faces)
B = add(bv, bf, -0.012)
bm.faces.ensure_lookup_table()
for i, f in enumerate(bm.faces):
    f.material_index = 0 if i < nf else 1
NF = len(half + other)
NB = len(half + other)
fn = [v for v in A[NF : len(half) + len(other) + 15]]
bn = [v for v in B[NB : NB + 15]]
for k, v in enumerate([A[NF - 1]] + fn + [A[0]]):
    v[lay] = 100 + k
for k, v in enumerate([B[NB - 1]] + bn + [B[0]]):
    v[lay] = 200 + k
bm.verts.ensure_lookup_table()
# Sew: shoulders + sleeve tops, underarm + sides. Cuffs, hem and neck stay open.
m = len(half) + len(other)
sew = 0
for i in range(m):
    p = (half + other)[i]
    x = abs(p.x - 488)
    j = i if i < len(half) else 2 * len(half) - 2 - i
    n1 = NS + (62 if LONG else 18)
    n2 = n1 + max(1, round((C2 - C1).length / 14))
    cuff = n1 < j < n2
    hem = p.y > 769 and x < 287
    if cuff or hem:
        continue
    bm.edges.new((A[i], B[i]))
    sew += 1
me = bpy.data.meshes.new("shirt")
me.materials.append(bpy.data.materials.new("a"))
[me.materials.append(bpy.data.materials.new(q)) for q in "bcd"]
bm.to_mesh(me)
bm.free()
l = me.uv_layers.new(name="UV")
import numpy as np

D1, D2 = ((1329, 180), (1317, 300)) if LONG else ((945, 114), (909, 312))
src = np.array([[SH.x, SH.y, 1], [AR.x, AR.y, 1], [C1.x, C1.y, 1], [C2.x, C2.y, 1]])
dst = np.array([(764, 80), (784, 330), D1, D2], float)


# a bilinear square is enough: up/down the arm, across the arm
def arm(x, y):
    P = np.array((x, y))
    a, b, c_, d = [np.array(q, float) for q in (SH, AR, C1, C2)]
    s_, t_ = 0.5, 0.5
    for _ in range(12):
        F = (1 - s_) * ((1 - t_) * a + t_ * b) + s_ * ((1 - t_) * c_ + t_ * d) - P
        Js = (1 - t_) * (c_ - a) + t_ * (d - b)
        Jt = (1 - s_) * (b - a) + s_ * (d - c_)
        ds = np.linalg.lstsq(np.stack([Js, Jt], 1), -F, rcond=None)[0]
        s_ += ds[0]
        t_ += ds[1]
    a, b, c_, d = dst
    q = (1 - s_) * ((1 - t_) * a + t_ * b) + s_ * ((1 - t_) * c_ + t_ * d)
    return q, s_


seamx = lambda y: np.interp(y, [q.y for q in [SH] + SEAM + [AR]], [q.x for q in [SH] + SEAM + [AR]])
for p in me.polygons:
    cx = sum(me.vertices[v].co.x for v in p.vertices) / len(p.vertices) / S + 488
    cy = 400 - sum(me.vertices[v].co.y for v in p.vertices) / len(p.vertices) / S
    m = abs(cx - 488) + 488
    sleeve = m > seamx(cy) if cy < 330 else m > 784 + (cy - 330) * 0.0 and m > 778
    back = p.material_index == 1
    smax = 0
    for li in p.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co
        x, y = co.x / S + 488, 400 - co.y / S
        if sleeve:
            q, s_ = arm(abs(x - 488) + 488, y)
            smax += s_ / len(p.loop_indices)
            x = q[0] if cx > 488 else 976 - q[0]
            y = q[1]
        l.data[li].uv = ((x + 450) / 1875, (y + 100) / 1000)
    if not back:
        p.material_index = 2 if sleeve and smax > (0.945 if LONG else 0.87) else (1 if sleeve else 0)
    else:
        p.material_index = 3
ob = bpy.data.objects.new("shirt", me)
sc.collection.objects.link(ob)
for p in me.polygons:
    p.use_smooth = True
if "--uvonly" in sys.argv:
    sys.exit()
c = ob.modifiers.new("cloth", "CLOTH")
s = c.settings
s.quality = 6
s.mass = 0.18
s.tension_stiffness = 18
s.compression_stiffness = 18
s.shear_stiffness = 6
s.bending_stiffness = BEND
s.use_sewing_springs = True
s.sewing_force_max = 6
s.use_pressure = True
s.uniform_pressure_force = 0.9
s.shrink_min = SHR
s.pressure_factor = 1
s.air_damping = 2
c.collision_settings.use_self_collision = True
c.collision_settings.self_distance_min = 0.0025
c.collision_settings.distance_min = 0.003
c.collision_settings.collision_quality = 3
s.uniform_pressure_force = PR
s.keyframe_insert("uniform_pressure_force", frame=1)
s.keyframe_insert("uniform_pressure_force", frame=int(A_[6]))
s.uniform_pressure_force = 0
s.keyframe_insert("uniform_pressure_force", frame=int(A_[6]) + 12)
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, -0.05))
fl = bpy.context.object
fl.modifiers.new("col", "COLLISION")
fl.collision.cloth_friction = float(A_[5])
F = 75
c.point_cache.frame_end = F
sc.frame_end = F
for f in range(1, F + 1):
    sc.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get()
m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
ob.modifiers.clear()
ob.data = m2
# Drop loose sewing edges.
bm = bmesh.new()
bm.from_mesh(m2)
bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context="EDGES")
bm.to_mesh(m2)
bm.free()
print(
    "verts",
    len(m2.vertices),
    "sew",
    sew,
    "sim",
    round(time.time() - t0, 1),
    "dims",
    tuple(round(x, 3) for x in ob.dimensions),
)
bpy.data.objects.remove(fl)
bpy.ops.wm.save_as_mainfile(filepath=out)
