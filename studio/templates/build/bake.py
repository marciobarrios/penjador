# Reusable passes of one 3D shirt: `shade` (white, lit) and `uv` (which part each pixel is, and its place on the artwork).
import bpy
import sys
import math
import time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index("--") + 1 :]
blend, kind, mode, out, W, spp = a[0], a[1], a[2], a[3], int(a[4]), int(a[5])
S = 0.0008
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
ob = bpy.data.objects["shirt"]
me = ob.data
cs = [v.co for v in me.vertices]
mid = Vector([(min(c[i] for c in cs) + max(c[i] for c in cs)) / 2 for i in range(3)])
for v in me.vertices:
    v.co -= mid
nk = me.attributes["neck"].data
pts = {d.value: me.vertices[i].co.copy() for i, d in enumerate(nk) if d.value}
F0 = [pts[k] for k in sorted(k for k in pts if k < 200)]
B0 = [pts[k] for k in sorted(k for k in pts if k >= 200)]
tip = min(F0, key=lambda p: p.y)
ti = F0.index(tip)
vneck = kind in ("v", "polo", "long", "laces")


def res(P, n, sm=6):
    L = [0]
    for p, q in zip(P, P[1:]):
        L.append(L[-1] + (q - p).length)
    r = []
    for i in range(n):
        t = L[-1] * i / (n - 1)
        k = min(max(j for j in range(len(L)) if L[j] <= t + 1e-9), len(P) - 2)
        r.append(P[k].lerp(P[k + 1], (t - L[k]) / (L[k + 1] - L[k])))
    for _ in range(sm):
        r = [r[0]] + [(r[i - 1] + r[i] * 2 + r[i + 1]) / 4 for i in range(1, n - 1)] + [r[-1]]
    return r


B = res(B0, 61)
if vneck:
    FL, FR = res(F0[: ti + 1], 61), res(F0[ti:], 61)
else:
    f = res(F0, 121)
    FL, FR = f[:61], f[60:]
# flat artwork -> this shirt, near the neck
M = np.linalg.solve(
    np.array([[396, 32, 1], [580, 32, 1], [488, 205 if vneck else 126.5, 1]], float),
    np.array([F0[0][:2], F0[-1][:2], tip[:2]], float),
)


def at(x, y):
    if kind == "grandad":
        return tip.x + (x - 488) * S, tip.y - (y - 126.5) * S  # straight down, whatever the neck does
    q = np.array([x, y, 1.0]) @ M
    return q[0], q[1]


bvh = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
fr = [p.index for p in me.polygons if p.material_index != 3]
bvf = BVHTree.FromPolygons([v.co for v in me.vertices], [me.polygons[i].vertices for i in fr])


def top(x, y, tree=None):
    h = (tree or bvh).ray_cast(Vector((x, y, 0.3)), Vector((0, 0, -1)))
    return h[0].z if h[0] else None


objs = []


def mesh(name, V, Fa, UV, part, thick=0.0016, sub=1):
    m = bpy.data.meshes.new(name)
    m.from_pydata(V, [], Fa)
    l = m.uv_layers.new(name="UV")
    for p in m.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            l.data[li].uv = UV[m.loops[li].vertex_index]
    o = bpy.data.objects.new(name, m)
    sc.collection.objects.link(o)
    if thick:
        s = o.modifiers.new("s", "SOLIDIFY")
        s.thickness = thick
        s.offset = 0
    if sub:
        q = o.modifiers.new("q", "SUBSURF")
        q.levels = q.render_levels = sub
    objs.append((o, part))
    return o


def strip(path, H, part=3, R=7, sm=40):
    P = [p for p, _, _ in path]
    nm = []
    V = []
    Fa = []
    UV = []
    dist = 0
    for _ in range(24):
        P = (
            [P[0]] + [(P[i - 1] + P[i] * 2 + P[i + 1]) / 4 for i in range(1, len(P) - 1)] + [P[-1]]
        )  # round the corners at the shoulders
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        nm.append(Vector((-t.y, t.x, 0)).normalized())
    for _ in range(sm):
        nm = [nm[0]] + [(nm[i - 1] + nm[i] * 2 + nm[i + 1]).normalized() for i in range(1, len(nm) - 1)] + [nm[-1]]
    for i, (p, h, z) in enumerate(path):
        if i:
            dist += (P[i] - P[i - 1]).length
        h = math.sin(min(h, 1) * math.pi / 2)
        for j in range(R + 1):
            g = j / R
            V.append(
                P[i]
                + nm[i] * (H * h * g - 0.0012)
                + Vector((0, 0, z + 0.0012 + 0.0026 * math.sin(g * math.pi) * max(h, 0.2)))
            )
            UV.append((dist, g))
        if i:
            for j in range(R):
                q = (i - 1) * (R + 1) + j
                Fa.append((q, q + 1, q + R + 2, q + R + 1))
    return mesh("strip", V, Fa, UV, part)


def curve(P, n):
    P = [np.array(p, float) for p in P]
    d = np.cumsum([0] + [np.linalg.norm(q - p) for p, q in zip(P, P[1:])])
    t = np.linspace(0, d[-1], n)
    X = np.stack([np.interp(t, d, [p[i] for p in P]) for i in (0, 1)], 1)
    for _ in range(3):
        X[1:-1] = (X[:-2] + 2 * X[1:-1] + X[2:]) / 4
    return X


def patch(I, O, part, lift, mirror=False, n=26, m=14, tree=None, z0=None, soft=6):
    I, O = curve(I, n), curve(O, n)
    Z = np.zeros((n, m))
    XY = np.zeros((n, m, 2))
    bad = np.zeros((n, m), bool)
    for i in range(n):
        for j in range(m):
            g = j / (m - 1)
            q = I[i] * (1 - g) + O[i] * g
            x, y = at(976 - q[0] if mirror else q[0], q[1])
            XY[i, j] = x, y
            h = top(x, y, tree)
            bad[i, j] = h is None
            Z[i, j] = h if h is not None else 0
    if bad.any():
        Z[bad] = np.median(Z[~bad]) if (~bad).any() else (z0 or 0)
    if z0 is not None:
        Z[:] = z0
    else:  # stay above the highest cloth nearby, so that nothing pokes through
        W = np.pad(Z, 2, mode="edge")
        Z = np.percentile(np.lib.stride_tricks.sliding_window_view(W, (5, 5)), 80, axis=(2, 3))
    # Drop lone spikes (a ray that hits a fold or the gap at the shoulder) before smoothing.
    for _ in range(2):
        W = np.pad(Z, 3, mode="edge")
        Z = np.median(np.lib.stride_tricks.sliding_window_view(W, (7, 7)), axis=(2, 3))
    for _ in range(soft):
        Z[1:-1] = (Z[:-2] + 2 * Z[1:-1] + Z[2:]) / 4
        Z[:, 1:-1] = (Z[:, :-2] + 2 * Z[:, 1:-1] + Z[:, 2:]) / 4
    V = []
    UV = []
    Fa = []
    for i in range(n):
        for j in range(m):
            g = j / (m - 1)
            V.append((XY[i, j, 0], XY[i, j, 1], Z[i, j] + lift(g, i / (n - 1))))
            UV.append((i / (n - 1) * 0.12, g))
            if i and j:
                q = [(i - 1) * m + j - 1, (i - 1) * m + j, i * m + j, i * m + j - 1]
                Fa.append(q[::-1] if mirror else q)
    return mesh("patch", V, Fa, UV, part)


def tube(P, r, part, flat=0.55):
    c = bpy.data.curves.new("t", "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 3
    s = c.splines.new("NURBS")
    s.points.add(len(P) - 1)
    s.order_u = 3
    s.use_endpoint_u = True
    for p, q in zip(s.points, P):
        p.co = (*q, 1)
    o = bpy.data.objects.new("t", c)
    sc.collection.objects.link(o)
    objs.append((o, part))


H = 0.0185
full = lambda P: [(p, 1, 0) for p in P]
if kind == "crew":
    f = FL + FR[1:]
    path = []
    c = 60
    o = 20
    for i in range(c - o, 121):
        path.append((f[i], min(1, (i - c + o) / (o * 1.5)), 0.0006))
    path += full(B[::-1][1:-1])
    for i in range(0, c + o + 1):
        path.append((f[i], min(1, (c + o - i) / (o * 1.5)), 0.0034))
    strip(path, H, sm=60)
elif kind == "grandad":
    strip(full(FR + B[::-1][1:-1] + FL), H * 1.05, sm=30)
    y0 = 122
    patch(
        [(466, y0), (466, 300)],
        [(510, y0), (510, 300)],
        3,
        lambda g, t: 0.0028 + 0.0006 * math.sin(g * math.pi),
        n=30,
        m=8,
        tree=bvf,
    )
    for y in (150, 200, 250):
        x, yy = at(488, y)
        z = (top(x, yy, bvf) or 0) + 0.0052
        bpy.ops.mesh.primitive_cylinder_add(radius=0.0062, depth=0.0022, location=(x, yy, z), vertices=40)
        o = bpy.context.object
        b = o.modifiers.new("b", "BEVEL")
        b.width = 0.0008
        b.segments = 3
        objs.append((o, 6))
        for dx, dy in ((-1, -1), (1, 1), (-1, 1), (1, -1)):
            bpy.ops.mesh.primitive_cylinder_add(
                radius=0.0007, depth=0.0012, location=(x + dx * 0.0016, yy + dy * 0.0016, z + 0.0008)
            )
            objs.append((bpy.context.object, 8))
elif kind == "v":
    n = len(FL)
    strip(
        [(p, 1, 0.0004) for p in FR]
        + full(B[::-1][1:-1])
        + [(p, 1, 0.0004 + 0.003 * max(0, (i - n + 22) / 22)) for i, p in enumerate(FL)],
        H * 1.05,
        sm=30,
    )
else:
    pk = 7
    n = len(FL)
    strip([(p, 1, 0.0004) for p in FR[:44]], 0.012, pk, sm=6)
    strip(
        [(p, 1, 0.0004 + 0.0025 * max(0, (i - n + 18) / 18)) for i, p in enumerate(FL) if i > 16], 0.012, pk, sm=6
    )  # the ends stay under the wings
    tipy = (385, 142) if kind == "polo" else (356, 172)
    I = [(405, -6), (414, 40), (429, 88), (441, 118)]
    O = [(369, 32), (364, 65), ((364 + tipy[0]) / 2 + 2, 108), tipy]
    lift = lambda g, t: 0.0032 + 0.0085 * (1 - g) ** 2 * (1 - 0.35 * t) + 0.0012 * math.sin(g * math.pi)
    zb = np.median([p.z for p in B0])
    patch(
        [(405, -6), (440, -1), (488, 1), (536, -1), (571, -6)],
        [(400, 40), (440, 58), (488, 63), (536, 58), (576, 40)],
        3,
        lambda g, t: 0.0045 * (1 - g) ** 1.5 + 0.001,
        n=30,
        m=10,
        z0=float(zb) + 0.002,
    )
    patch(I, O, 3, lift, tree=bvf)
    patch(I, O, 3, lift, True, tree=bvf)
    if kind == "laces":
        zt = float(np.median([p.z for p in F0[ti - 3 : ti + 4]]))
        patch(
            [(436, 84), (452, 140), (486, 212)],
            [(540, 84), (524, 140), (490, 212)],
            7,
            lambda g, t: -0.004,
            n=20,
            m=10,
            z0=zt,
        )

        def xy(x, y, dz=0.0045):
            X, Y = at(x, y)
            h = top(X, Y, bvf)
            return (X, Y, (max(h, zt) if h is not None else zt) + dz)

        ys = [122, 146, 170, 194]
        ed = lambda y: 14 + (205 - y) * 0.27
        for i in range(3):
            for s in (-1, 1):
                tube(
                    [
                        xy(488 + s * ed(ys[i]), ys[i], 0.0035),
                        xy(488, (ys[i] + ys[i + 1]) / 2, 0.0055 + 0.0012 * (s > 0)),
                        xy(488 - s * ed(ys[i + 1]), ys[i + 1], 0.0035),
                    ],
                    0.0019,
                    6,
                )
        for y in ys:
            for s in (-1, 1):
                X, Y, Z = xy(488 + s * ed(y), y, 0.003)
                bpy.ops.mesh.primitive_torus_add(major_radius=0.0027, minor_radius=0.0008, location=(X, Y, Z))
                objs.append((bpy.context.object, 8))
        for s in (-1, 1):
            tube(
                [
                    xy(488 + s * 15, 194),
                    xy(488, 216, 0.005),
                    xy(488 + s * 20, 204, 0.008),
                    xy(488 + s * 50, 206, 0.009),
                    xy(488 + s * 62, 222, 0.008),
                    xy(488 + s * 46, 234, 0.006),
                    xy(488 + s * 18, 226, 0.006),
                    xy(488, 218, 0.0065),
                ],
                0.0019,
                6,
            )
            tube(
                [
                    xy(488, 217, 0.006),
                    xy(488 + s * 9, 240, 0.005),
                    xy(488 + s * 20, 262, 0.0045),
                    xy(488 + s * (26 if s < 0 else 34), 292, 0.004),
                ],
                0.0019,
                6,
            )
        tube([xy(480, 214, 0.008), xy(488, 219, 0.0095), xy(496, 215, 0.008)], 0.0026, 6)
sm = ob.modifiers.new("sm", "SMOOTH")
sm.factor = 0.5
sm.iterations = 3
ss = ob.modifiers.new("ss", "SUBSURF")
ss.levels = 1
ss.render_levels = 2
so = ob.modifiers.new("so", "SOLIDIFY")
so.thickness = 0.0011


def knit(name, sort):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    k = m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.58 if sort != "hard" else 0.3
    b.inputs["Sheen Weight"].default_value = 0.2 if sort != "hard" else 0
    b.inputs["Specular IOR Level"].default_value = 0.32
    b.inputs["Base Color"].default_value = (0.86, 0.86, 0.86, 1)
    if sort == "hard":
        return m
    u = n.new("ShaderNodeUVMap")
    bp = n.new("ShaderNodeBump")
    mp = n.new("ShaderNodeMapping")
    k.new(u.outputs[0], mp.inputs[0])
    if sort in ("rib", "cuff"):
        w = n.new("ShaderNodeTexWave")
        w.bands_direction = "X" if sort == "rib" else "Y"
        w.inputs["Scale"].default_value = 62 if sort == "rib" else 38
        k.new(u.outputs[0], w.inputs["Vector"])
        k.new(w.outputs["Fac"], bp.inputs["Height"])
        bp.inputs["Strength"].default_value = 0.5 if sort == "rib" else 0.4
        bp.inputs["Distance"].default_value = 0.0008
    else:
        mp.inputs["Scale"].default_value = (1.875, 1, 1)
        w = n.new("ShaderNodeTexWave")
        w.bands_direction = "X"
        w.inputs["Scale"].default_value = 170
        w2 = n.new("ShaderNodeTexWave")
        w2.bands_direction = "Y"
        w2.inputs["Scale"].default_value = 150
        x = n.new("ShaderNodeMath")
        x.operation = "ADD"
        k.new(mp.outputs[0], w.inputs["Vector"])
        k.new(mp.outputs[0], w2.inputs["Vector"])
        k.new(w.outputs["Fac"], x.inputs[0])
        k.new(w2.outputs["Fac"], x.inputs[1])
        i = n.new("ShaderNodeTexImage")
        i.image = bpy.data.images.load(a[6])
        i.image.colorspace_settings.name = "Non-Color"
        k.new(u.outputs[0], i.inputs[0])
        y = n.new("ShaderNodeMath")
        y.operation = "MULTIPLY_ADD"
        k.new(i.outputs[0], y.inputs[0])
        y.inputs[1].default_value = 14
        k.new(x.outputs[0], y.inputs[2])
        k.new(y.outputs[0], bp.inputs["Height"])
        bp.inputs["Strength"].default_value = 0.13
        bp.inputs["Distance"].default_value = 0.0006
    k.new(bp.outputs[0], b.inputs["Normal"])
    return m


def flat(part):
    m = bpy.data.materials.new("p%d" % part)
    m.use_nodes = True
    n = m.node_tree.nodes
    k = m.node_tree.links
    e = n.new("ShaderNodeEmission")
    k.new(e.outputs[0], n["Material Output"].inputs["Surface"])
    u = n.new("ShaderNodeUVMap")
    s = n.new("ShaderNodeSeparateXYZ")
    c = n.new("ShaderNodeCombineXYZ")
    k.new(u.outputs[0], s.inputs[0])
    k.new(s.outputs[0], c.inputs[0])
    k.new(s.outputs[1], c.inputs[1])
    c.inputs[2].default_value = part / 10
    k.new(c.outputs[0], e.inputs[0])
    return m


uvm = mode == "uv"
mats = lambda p: (
    flat(p)
    if uvm
    else knit(
        "m%d" % p,
        {3: "rib" if kind in ("crew", "v", "grandad") else "cloth", 4: "cuff", 6: "hard", 8: "hard"}.get(p, "cloth"),
    )
)
for i, p in enumerate((1, 2, 4, 5)):
    me.materials[i] = mats(p) if not (p == 4 and kind in ("grandad", "laces", "polo")) or uvm else knit("c", "cloth")
for o, p in objs:
    o.data.materials.clear()
    o.data.materials.append(mats(p))
long = kind == "long"
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.location = (0, 0.006 if not long else 0, 2.6)
cam.data.lens = 108 if not long else 92
if len(a) > 7:  # a view from the side: degrees around the shirt, degrees from above
    g, h = math.radians(float(a[7])), math.radians(float(a[8]))
    cam.location = Vector((math.sin(g) * math.cos(h), -math.sin(h), math.cos(g) * math.cos(h))) * 2.6
    cam.rotation_euler = (-cam.location).to_track_quat("-Z", "Y").to_euler()


def light(loc, e, size):
    d = bpy.data.lights.new("l", "AREA")
    d.energy = e
    d.size = size
    q = bpy.data.objects.new("l", d)
    sc.collection.objects.link(q)
    q.location = loc
    q.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()


sc.render.engine = "CYCLES"
sc.cycles.samples = spp
sc.render.threads_mode = "FIXED"
sc.render.threads = 5
sc.render.resolution_x = W
sc.render.resolution_y = round(W * 0.84)
sc.render.film_transparent = True
im = sc.render.image_settings
im.color_mode = "RGBA"
im.color_depth = "16"
if uvm:
    sc.view_settings.view_transform = "Raw"
    sc.cycles.use_denoising = False
    sc.cycles.pixel_filter_type = "BOX"
    sc.cycles.filter_width = 0.01
else:
    light((-1.5, 1.3, 0.8), 36, 0.5)
    light((1.6, 0.2, 1.6), 9, 1.6)
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.93, 0.96, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.42
    sc.view_settings.view_transform = "Standard"
    sc.cycles.use_denoising = True
sc.render.filepath = out
t = time.time()
bpy.ops.render.render(write_still=True)
print("render", kind, mode, round(time.time() - t, 1))
