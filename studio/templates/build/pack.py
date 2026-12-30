"""Packs the working files of a template into the small pictures the studio reads.

    python pack.py photo v tpl-photo-v.npz OUT_DIR
    python pack.py 3d v tpl-3d-v OUT_DIR          (reads tpl-3d-v-uv.png and tpl-3d-v-sh.png)

OUT_DIR gets five grey pictures, one value per pixel. studio/template.ts reads them, so change both together:
    u, v    16 bits. Where the pixel is on the artwork: (u + 460) * 16 and (v + 300) * 16.
            On the collar v is the share of its height instead, 0 at one edge and 1 at the other, times 20000.
    part    1 body, 2 sleeve, 3 collar, 4 cuff, 5 inside, 6 laces, 7 placket, 8 eyelets
    shade   how lit the cloth is, times 220
    alpha   how much of the pixel the shirt covers
"""

import os
import sys

import cv2
import numpy as np

FOLDED = {"polo", "polo-open", "laces"}  # collars whose free edge lies on the chest, so the share grows towards the body
# The placket of the photographs, on a canvas of 1000: the photographs do not tell it from the collar.
PLACKET = {
    "laces": [(452, 212), (452, 235), (464, 420), (532, 420), (548, 235), (552, 212)],
    "polo": [(446, 222), (484, 316), (531, 318), (549, 222)],
}
# With open sleeves the front edge at the right shows its inside up to the fold of the collar.
PLACKET["polo-open"] = [(446, 222), (484, 316), (531, 318), (549, 224), (562, 224), (561, 196), (540, 222), (505, 270)]
PLACKET["polo-open"] += [(465, 219)]
# The long outer edges of the two leaves of a folded collar, down to their points, and where the short front edges end.
# A collar is knitted with its stripes along the outer edge, and the front edge cuts them.
LEAVES = {
    "polo": ([(376, 165), (393, 239)], [(632, 140), (625, 238)], [(562, 227), (442, 226)]),
    "polo-open": ([(380, 175), (391, 241)], [(631, 175), (625, 238)], [(562, 224), (459, 219)]),
}


def read_photo(path):
    t = dict(np.load(path))
    return t["u"], t["v"], t["part"].copy(), t["sh"], t["al"]


def read_3d(path):
    uv = cv2.imread(f"{path}-uv.png", -1).astype(np.float32) / 65535
    tone = cv2.imread(f"{path}-sh.png", -1).astype(np.float32) / 65535
    alpha = tone[..., 3]
    part = np.round(uv[..., 0] * 10).astype(np.uint8)
    u, v = uv[..., 2], uv[..., 1]
    on_artwork = np.isin(part, (1, 2, 4))
    u, v = np.where(on_artwork, u * 1875 - 450, u), np.where(on_artwork, v * 1000 - 100, v)
    return u, v, part, np.clip(tone[..., :3] / np.maximum(alpha, 1e-4)[..., None] / 0.93, 0, 1.1), alpha


def distance_to(mask):
    return cv2.distanceTransform((~mask).astype(np.uint8), cv2.DIST_L2, cv2.DIST_MASK_PRECISE)


def back_of_neck(part):
    """The part of the collar seen through the neck: it has the inside of the shirt below it and none above."""
    inside = part == 5
    above = np.maximum.accumulate(inside, axis=0)
    below = np.maximum.accumulate(inside[::-1], axis=0)[::-1]
    return below & ~above


def under_the_leaves(cut, shape, higher=0):
    """What is below the front edges of a folded collar, and its outer edges as if they went on down there."""
    left, right, front = [np.array(line, float) for line in LEAVES[cut]]
    ends = [line[1] + (line[1] - line[0]) / np.hypot(*(line[1] - line[0])) * 200 for line in (left, right)]
    below, lines = np.zeros(shape, np.uint8), np.zeros(shape, np.uint8)
    q = shape[1] / 1000
    front_edge = np.array([left[1], ends[0], ends[1], right[1], *front]) - (0, higher)
    cv2.fillPoly(below, [(front_edge * q).astype(np.int32)], 1)
    for line, end in zip((left, right), ends):
        cv2.line(lines, *[tuple((point * q).astype(int).tolist()) for point in (line[1], end)], 1, 1)
    return below > 0, lines > 0


def collar_share(part, visible, cut):
    seam = visible & np.isin(part, (1, 2))
    if cut in LEAVES:
        below, lines = under_the_leaves(cut, part.shape, higher=5)
        seam = (seam & ~below) | lines
    if cut not in FOLDED:  # over the shoulders the collar has the background beside it, not the body
        collar = part == 3
        between = np.maximum.accumulate(collar, axis=1) & np.maximum.accumulate(collar[:, ::-1], axis=1)[:, ::-1]
        seam |= ~visible & ~between & collar.any(axis=1, keepdims=True)
    to_body = distance_to(seam)
    to_neck = distance_to(visible & (part == 5))
    share = to_body / np.maximum(to_body + to_neck, 1e-6)
    # The trims are on the front: the back of the neck stays plain.
    return 1 - share if cut in FOLDED else np.where(back_of_neck(part), 0, share)


def main(technique, cut, source, out):
    u, v, part, shade, alpha = read_photo(source) if technique == "photo" else read_3d(source)
    visible = alpha > 0.004
    if technique == "photo":
        if cut in PLACKET:
            zone = np.zeros(part.shape, np.uint8)
            cv2.fillPoly(zone, [(np.array(PLACKET[cut]) * part.shape[1] / 1000).astype(np.int32)], 1)
            part[(zone > 0) & (part == 3)] = 7
        if cut in LEAVES:  # scraps of the drawn outline of the collar that are really the cloth below it
            part[under_the_leaves(cut, part.shape)[0] & (part == 3)] = 1
        v = np.where(part == 3, collar_share(part, visible, cut), v)
    else:
        # The cuffs of the mesh follow its faces and would zigzag: cut them by distance to the edge instead.
        (x1, y1), (x2, y2), width = ((-354, 180), (-342, 300), 36) if cut == "long" else ((30, 114), (66, 312), 25)
        x = np.where(u > 488, 975 - u, u)
        inside = ((x - x1) * (y2 - y1) - (v - y1) * (x2 - x1)) / np.hypot(x2 - x1, y2 - y1)
        sleeve = np.isin(part, (2, 4))
        part[sleeve] = np.where(inside < width, 4, 2)[sleeve]
    os.makedirs(out, exist_ok=True)
    on_collar = part == 3
    planes = {
        "u": np.where(visible & ~on_collar, (u + 460) * 16, 0).round().clip(0, 65535).astype(np.uint16),
        "v": np.where(visible, np.where(on_collar, v.clip(0, 1) * 20000, (v + 300) * 16), 0)
        .round()
        .clip(0, 65535)
        .astype(np.uint16),
        "part": np.where(visible, part, 0).astype(np.uint8),
        "shade": np.where(visible, shade.mean(axis=2) * 220, 0).round().clip(0, 255).astype(np.uint8),
        "alpha": (np.where(visible, alpha, 0) * 255).round().astype(np.uint8),
    }
    for name, plane in planes.items():
        cv2.imwrite(f"{out}/{name}.png", plane, [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    main(*sys.argv[1:5])
