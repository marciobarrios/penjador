"""Photo templates: from a blank shirt to the place on the artwork of each pixel. Coordinates are in thousandths of the photo."""

from pathlib import Path
import numpy as np
import cv2
import sys
from scipy import ndimage as nd
from scipy.interpolate import CubicSpline, RBFInterpolator
import onnxruntime as ort

# S shoulder, A armpit, C1/C2 cuff corners, sm: middle of the armhole; cuff: seam of the cuff; body: sides and hem.
T = {
    "crew": dict(
        S=[(260, 179), (742, 179)],
        A=[(246, 424), (759, 420)],
        sm=[(287, 290), (716, 290)],
        C1=[(62, 340), (935, 340)],
        C2=[(143, 446), (855, 446)],
        cuff=[[(84, 313), (159, 440)], [(916, 313), (839, 440)]],
        body=(243, 759, 882),
        collar=[(395, 135), (412, 281), (588, 281), (606, 135), (606, 90), (395, 90)],
        curve=1,
        hole=[(428, 138), (440, 190), (475, 212), (530, 212), (562, 190), (575, 138)],
    ),
    "v": dict(
        S=[(232, 150), (766, 150)],
        A=[(228, 428), (770, 425)],
        sm=[(269, 285), (732, 285)],
        C1=[(33, 348), (965, 344)],
        C2=[(128, 458), (866, 455)],
        cuff=[[(47, 322), (162, 440)], [(950, 318), (834, 440)]],
        body=(224, 772, 918),
        collar=[
            (385, 99),
            (392, 140),
            (415, 185),
            (452, 225),
            (500, 263),
            (548, 221),
            (585, 175),
            (608, 135),
            (616, 96),
            (584, 70),
            (416, 70),
        ],
        hole=[(427, 118), (436, 150), (462, 190), (498, 224), (540, 188), (566, 150), (575, 116)],
    ),
    "polo": dict(
        S=[(245, 180), (762, 180)],
        A=[(228, 430), (772, 430)],
        sm=[(271, 300), (735, 300)],
        C1=[(42, 310), (957, 313)],
        C2=[(118, 440), (886, 442)],
        cuff=[[(68, 288), (146, 440)], [(938, 293), (857, 440)]],
        body=(222, 776, 890),
        collar=[
            (413, 96),
            (378, 134),
            (376, 165),
            (393, 239),
            (442, 226),
            (488, 309),
            (527, 311),
            (545, 240),
            (562, 227),
            (625, 238),
            (632, 140),
            (585, 95),
        ],
        hole=[(425, 146), (440, 190), (465, 218), (505, 274), (545, 222), (562, 195), (577, 146)],
    ),
    "laces": dict(
        S=[(235, 172), (776, 174)],
        A=[(222, 438), (778, 438)],
        sm=[(258, 300), (746, 300)],
        C1=[(31, 350), (970, 346)],
        C2=[(130, 468), (872, 466)],
        cuff=[[(47, 324), (163, 456)], [(952, 320), (841, 456)]],
        body=(214, 784, 915),
        collar=[
            (408, 80),
            (362, 142),
            (357, 266),
            (452, 208),
            (452, 235),
            (464, 420),
            (532, 420),
            (548, 235),
            (552, 208),
            (645, 265),
            (634, 132),
            (588, 79),
        ],
        hole=[(418, 138), (446, 204), (466, 236), (476, 360), (526, 360), (534, 236), (553, 204), (584, 138)],
        laces=[
            [(460, 237), (535, 270)],
            [(540, 237), (467, 271)],
            [(467, 271), (530, 305)],
            [(535, 270), (473, 305)],
            [(473, 305), (526, 341)],
            [(530, 305), (478, 341)],
            [(478, 341), (503, 372), (526, 341)],
            [(500, 372), (462, 366), (443, 380), (455, 393), (500, 376)],
            [(505, 372), (545, 366), (564, 382), (548, 396), (506, 378)],
            [(500, 378), (480, 420), (468, 460)],
            [(508, 378), (530, 415), (543, 453)],
        ],
    ),
    "grandad": dict(
        S=[(225, 162), (770, 160)],
        A=[(230, 440), (771, 428)],
        sm=[(257, 300), (744, 295)],
        C1=[(22, 296), (980, 292)],
        C2=[(88, 415), (912, 418)],
        cuff=[[(42, 278), (122, 414)], [(958, 268), (878, 414)]],
        body=(224, 778, 905),
        collar=[
            (426, 90),
            (386, 116),
            (398, 162),
            (428, 196),
            (480, 214),
            (482, 336),
            (525, 336),
            (522, 212),
            (566, 194),
            (598, 152),
            (610, 112),
            (570, 90),
        ],
        hole=[(430, 133), (446, 168), (480, 190), (499, 204), (518, 190), (550, 168), (569, 133)],
    ),
    "long": dict(
        S=[(268, 255), (735, 248)],
        A=[(300, 441), (706, 441)],
        sm=[(303, 350), (702, 350)],
        C1=[(128, 805), (873, 803)],
        C2=[(200, 825), (802, 822)],
        cuff=[[(131, 753), (226, 780)], [(869, 752), (776, 780)]],
        body=(290, 714, 838),
        collar=[
            (432, 132),
            (388, 176),
            (390, 284),
            (463, 242),
            (488, 321),
            (523, 321),
            (545, 241),
            (620, 279),
            (612, 172),
            (568, 132),
        ],
        hole=[(434, 175), (452, 215), (470, 245), (497, 284), (530, 250), (550, 215), (566, 175)],
    ),
}
# These were photographed again, with open sleeves: what moved since the points above were marked.
T["polo"] |= dict(
    S=[(244, 178), (761, 186)],
    A=[(230, 431), (771, 431)],
    sm=[(271, 300), (734, 300)],
    C1=[(41, 303), (961, 307)],
    C2=[(117, 444), (887, 446)],
    cuff=[[(62, 287), (144, 438)], [(941, 291), (861, 444)]],
    # Here the shadow beside the shirt confuses the cut-out: this is where its right side is.
    right=[
        *[(767.5, 448), (772, 470), (776, 500), (777, 530), (776, 560), (773.5, 595), (774.5, 620), (777, 650)],
        *[(777.5, 690), (776.5, 720), (773.5, 745), (776.5, 765), (779, 795), (778, 825), (776, 850), (777, 892)],
    ],
    # The seams at the ends of the sleeves are so dark that they look like a printed line, and cut the sleeve in two.
    seams=[
        [(62, 289), (79, 311), (97.5, 340), (116, 372.5), (129, 400), (139, 422), (145, 438)],
        [(940.7, 293), (925, 315), (906, 347.5), (891, 380), (880, 405), (867.5, 430), (861, 442.5)],
    ],
    # Where the sleeves end, from the shoulder to the armpit.
    ends=[
        [(84, 272), (41, 304), (65, 332.5), (85, 365), (100, 395), (110, 420), (116, 439), (119, 442), (145, 439.5)],
        [(905, 273), (959, 307.5), (942.5, 330), (923, 357.5), (909.5, 385), (897, 415), (890.5, 435)]
        + [(885.5, 446), (860, 442)],
    ],
)
T["v"] |= dict(
    S=[(232, 150), (765, 149)],
    A=[(230, 432), (767, 432)],
    sm=[(268, 300), (730, 300)],
    C1=[(28, 334), (970, 336)],
    C2=[(127, 457), (865, 458)],
    cuff=[[(48, 312), (146, 448)], [(952, 316), (842, 452)]],
    below=916,
    ends=[None, [(938, 311), (971, 336.5), (941, 367), (913, 397), (889, 427), (876.5, 443.5), (866.5, 457), (852, 454)]],
)
T["crew"] |= dict(
    S=[(246, 177), (748, 180)],
    A=[(231, 450), (767, 448)],
    sm=[(275, 300), (722, 300)],
    C1=[(37, 305), (959, 307)],
    C2=[(126, 467), (867, 469)],
    cuff=[[(60, 296), (148, 460)], [(938, 297), (845, 462)]],
    body=(229, 768, 893),
    collar=[(395, 140), (405, 277), (590, 277), (604, 140), (604, 90), (395, 90)],
    hole=[(427, 150), (437, 180), (465, 206), (500, 214), (535, 207), (562, 180), (573, 150), (500, 158)],
)
T["grandad"] |= dict(
    A=[(232, 422), (769, 418)],
    sm=[(258, 320), (742, 320)],
    C1=[(23, 299), (981, 292)],
    C2=[(132, 451), (887, 441)],
    cuff=[[(57, 273), (170, 434)], [(945, 268), (852, 430)]],
)
HERE = Path(__file__).parent
WORK = HERE / ".work"
WORK.mkdir(exist_ok=True)
sess = ort.InferenceSession(HERE.parents[2] / "models" / "isnet-general-use.int8.onnx")


def poly(p, H, W, close=True):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [(np.array(p, float) * W / 1000).astype(np.int32)], 1, cv2.LINE_AA)
    return m > 0


def smooth(p, n=12):  # rounded corners
    p = np.array(p, float)
    for _ in range(2):
        p = np.vstack([np.stack([0.85 * a + 0.15 * b, 0.15 * a + 0.85 * b]) for a, b in zip(p, np.roll(p, -1, 0))])
    return p


def soften(im, seam, q):
    """Leaves only a third of the darkness of a seam."""
    near = np.zeros(im.shape[:2], np.uint8)
    cv2.polylines(near, [(np.array(seam) * q).astype(np.int32)], False, 1, int(9 * q), cv2.LINE_AA)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(9 * q) | 1,) * 2)
    grey = (im.mean(2) * 255).astype(np.uint8)
    dark = (cv2.morphologyEx(grey, cv2.MORPH_BLACKHAT, kernel) > 7) & (near > 0)
    dark = cv2.dilate(dark.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
    clean = cv2.inpaint((im * 255).astype(np.uint8), dark, 5, cv2.INPAINT_TELEA).astype(np.float32) / 255
    weight = cv2.GaussianBlur(dark.astype(np.float32), (0, 0), 1)[..., None] * 0.7
    return im * (1 - weight) + clean * weight


for k in sys.argv[1:] or T:
    t = T[k]
    im = cv2.imread(str(HERE / "sources" / f"{k}.jpg")).astype(np.float32) / 255
    H, W = im.shape[:2]
    q = W / 1000
    for seam in t.get("seams", []):
        im = soften(im, seam, q)
    lum = im.mean(2)
    x = cv2.resize(im[..., ::-1], (1024, 1024), interpolation=cv2.INTER_AREA) - 0.5
    o = sess.run(None, {sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0].squeeze()
    m0 = cv2.resize(o, (W, H), interpolation=cv2.INTER_CUBIC)
    g = np.where(m0 > 0.5, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    g[nd.binary_erosion(m0 > 0.9, iterations=14)] = cv2.GC_FGD
    g[~nd.binary_dilation(m0 > 0.2, iterations=14)] = cv2.GC_BGD
    a, b = np.zeros((1, 65)), np.zeros((1, 65))
    gs = g[::2, ::2].copy()
    cv2.grabCut((im[::2, ::2] * 255).astype(np.uint8), gs, None, a, b, 3, cv2.GC_INIT_WITH_MASK)
    m = (gs == 1) | (gs == 3)
    m = nd.binary_opening(nd.binary_fill_holes(m), iterations=3)
    l, n = nd.label(m)
    m = l == 1 + np.argmax(nd.sum(m, l, range(1, n + 1)))
    al = cv2.resize(cv2.GaussianBlur(m.astype(np.float32), (0, 0), 2), (W, H), interpolation=cv2.INTER_CUBIC)
    al = np.clip((al - 0.55) / 0.35, 0, 1)
    near = ~nd.binary_erosion(m, iterations=16)
    dk = cv2.resize((near & (cv2.GaussianBlur(lum, (0, 0), 2)[::2, ::2] < 0.52)).astype(np.float32), (W, H))
    dk[nd.binary_dilation(poly(t["collar"], H, W)[::4, ::4], iterations=8).repeat(4, 0).repeat(4, 1)[:H, :W]] = 0
    dk[int((t["body"][2] - 30) * q) :] *= k != "laces"
    al *= 1 - np.clip(cv2.GaussianBlur(dk, (0, 0), 1.5) * 1.6, 0, 1)
    xl, xr, hem = t["body"]
    s = (xr - xl) / 566
    sy = (t["S"][0][1] + t["S"][1][1]) / 2
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    X = xx / q
    Y = yy / q
    if "right" in t:
        side = np.array(t["right"])
        edge = np.interp(Y, side[:, 1], side[:, 0])
        al = np.where(
            (Y > side[0, 1]) & (Y < side[-1, 1] - 4) & (X > 600), np.clip((edge - X) * q - 1, 0, 1), al
        ).astype(np.float32)
    al = np.where(Y > t.get("below", 1000), 0, al).astype(np.float32)
    for i, end in enumerate(t.get("ends", [])):
        if end is None:
            continue
        first, last = np.array(end[0]), np.array(end[-1])
        inwards = np.array([14.0, 0]) if i == 0 else np.array([-14.0, 0])
        shape = np.zeros((H, W), np.uint8)
        edge = np.array(end[1:-1], float)
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(edge, axis=0).T))]
        curve = CubicSpline(along, edge)(np.linspace(0, along[-1], 60))
        outline = np.array([first, *curve, last, last + inwards, first + inwards])
        cv2.fillPoly(shape, [(outline * q * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
        # Only from a line between both corners outwards, so that the join with the rest of the cut-out is inside.
        d = last - first
        beyond = ((X - first[0]) * d[1] - (Y - first[1]) * d[0]) * (1 if i else -1) > 0
        al = np.where(beyond & (Y > first[1]) & (Y < 480), cv2.GaussianBlur(shape, (0, 0), 1.2) / 255.0, al).astype(
            np.float32
        )
    fx = lambda x: 210 + (x - xl) / s

    def fy(y):
        Yf = 80 + (y - sy) / s
        end = sy + (480 - 80) * s
        return np.where(y > end, 480 + (y - end) / (hem - end) * (770 - 480), Yf)

    if k == "long":  # one smooth curve from the armpit to the hem, so that slanted lines do not break
        y1 = sy + 250 * s
        a1 = (hem - y1) / s
        fy = lambda y: np.where(
            y < y1, 80 + (y - sy) / s, 330 + a1 * (z := np.clip((y - y1) / (hem - y1), 0, 1.1)) + (440 - a1) * z * z
        )
    U = fx(X)
    Vv = fy(Y).astype(np.float32)
    part = np.full((H, W), 1, np.uint8)
    for i in (0, 1):
        S, A, M, C1, C2 = [t[n][i] for n in ("S", "A", "sm", "C1", "C2")]
        mir = (lambda p: p) if i == 0 else (lambda p: (975 - p[0], p[1]))
        lng = k == "long"
        c1, c2 = ((-354, 180), (-342, 300)) if lng else ((30, 114), (66, 312))
        flat = lambda p: (float(fx(p[0])), float(fy(np.float32(p[1]))))
        P = [S, M, A, C1, C2, ((C1[0] + C2[0]) / 2, (C1[1] + C2[1]) / 2), ((S[0] + C1[0]) / 2, (S[1] + C1[1]) / 2)]
        fa = flat(A)
        far = mir(fa) if i else fa
        mid = ((c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2)
        fs = flat(S)
        fsl = mir(fs) if i else fs
        Q = [flat(S), flat(M), flat(A), mir(c1), mir(c2), mir(mid), mir(((fsl[0] + c1[0]) / 2, (fsl[1] + c1[1]) / 2))]
        f = RBFInterpolator(np.array(P, float), np.array(Q, float), kernel="thin_plate_spline", smoothing=0)
        gy, gx = np.mgrid[0:33, 0:33] * (1000 / 32)
        r = f(np.c_[gx.ravel(), gy.ravel()]).reshape(33, 33, 2)
        mp = [
            nd.map_coordinates(
                r[..., j], [(Y / 1000 * 32)[::4, ::4], (X / 1000 * 32)[::4, ::4]], order=3, mode="nearest"
            )
            for j in (0, 1)
        ]
        mp = [cv2.resize(z.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR) for z in mp]
        out = -40 if i == 0 else 1040
        curve = np.array(
            [
                S,
                ((S[0] * 0.45 + M[0] * 0.55) + (M[0] - S[0]) * 0.22, (S[1] + M[1]) / 2),
                M,
                ((M[0] + A[0]) / 2 + (M[0] - A[0]) * 0.2, (M[1] + A[1]) / 2),
                A,
            ],
            float,
        )
        ts = np.linspace(0, 1, 40)
        from numpy import interp

        cx = nd.gaussian_filter1d(np.interp(ts, np.linspace(0, 1, 5), curve[:, 0]), 2, mode="nearest")
        cy = np.interp(ts, np.linspace(0, 1, 5), curve[:, 1])
        line = [(S[0], -40)] + list(zip(cx, cy))
        if lng:
            e = xl if i == 0 else xr
            line += [((A[0] + e) / 2, 560), (e, 650), (e, 1040)]
        else:
            line += [(A[0], A[1] + 30)]
        sl = poly(line + [(out, line[-1][1]), (out, -40)], H, W)
        U = np.where(sl, mp[0], U)
        Vv = np.where(sl, mp[1], Vv)
        part[sl] = 2
        c = t["cuff"][i]
        d = np.array(c[1], float) - c[0]
        nrm = np.array((-d[1], d[0]))
        sg = np.sign(nrm @ (np.array(C1, float) - c[0]))
        L = np.hypot(*d)
        tt = ((X - c[0][0]) * d[0] + (Y - c[0][1]) * d[1]) / L**2
        bul = {"laces": 13, "grandad": 0, "long": 2}.get(k, 7) * 4 * tt * (1 - tt)
        part[
            sl & ((((X - c[0][0]) * nrm[0] + (Y - c[0][1]) * nrm[1]) * sg / L) > -bul) & (Y > min(C1[1], c[0][1]) - 40)
        ] = 4
    b = cv2.GaussianBlur(lum, (0, 0), 22)
    U = U - cv2.GaussianBlur(cv2.Sobel(b, cv2.CV_32F, 1, 0, ksize=3), (0, 0), 18) * 60
    Vv = Vv - cv2.GaussianBlur(cv2.Sobel(b, cv2.CV_32F, 0, 1, ksize=3), (0, 0), 18) * 60
    col = t["collar"]
    if t.get("curve"):
        p0, p1, p2, p3 = [np.array(z, float) for z in col[:4]]
        tt = np.linspace(0, 1, 40)[:, None]
        col = (
            list(
                map(tuple, (1 - tt) ** 3 * p0 + 3 * (1 - tt) ** 2 * tt * p1 + 3 * (1 - tt) * tt * tt * p2 + tt**3 * p3)
            )
            + col[4:]
        )
    part[poly(col, H, W)] = 3
    part[poly(smooth(t["hole"]), H, W)] = 5
    for p in t.get("laces", []):
        z = np.zeros((H, W), np.uint8)
        cv2.polylines(z, [(np.array(p) * q).astype(np.int32)], False, 1, 20, cv2.LINE_AA)
        part[z > 0] = 6
    ref = np.percentile(im[nd.binary_erosion(al > 0.9, iterations=30)], 80, axis=0)
    sh = np.clip(im / ref, 0, 1.06)
    np.savez(
        WORK / f"photo-{k}.npz",
        u=U.astype(np.float32),
        v=Vv.astype(np.float32),
        part=part,
        sh=sh.astype(np.float32),
        al=al.astype(np.float32),
    )
    pal = (
        np.array(
            [
                (0, 0, 0),
                (255, 255, 255),
                (120, 200, 255),
                (120, 255, 120),
                (80, 80, 255),
                (255, 120, 255),
                (0, 255, 255),
            ],
            np.float32,
        )
        / 255
    )
    dbg = im * pal[part] * al[..., None] + (1 - al[..., None]) * 0.3
    cv2.imwrite(str(WORK / f"check-{k}.png"), cv2.resize(dbg * 255, (700, 700), interpolation=cv2.INTER_AREA))
