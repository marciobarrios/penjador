r"""Gives the V of `3d-v` a clean point, and both sides of the shirt the same collar and sleeve.

    python mitre.py ../data/3d-v ../data/3d-crew ../data/3d-grandad ../data/3d-long \
        ../data/3d-polo ../data/3d-laces

Run it once, after `seams.py`. The rendered collar has one end lying over the other and sticking out, and its left side
is gathered at the shoulder and at the end of the sleeve. This lengthens the right end to the middle, closes the thin
gaps between collar and body, and puts the right side, seen in a mirror, on the left one. The other cuts of the same
simulation only need the sleeve.
"""

import sys
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree

MIDDLE = 750  # of the neck, in pixels of the template
ALONG = np.array([28, -35])  # up the right end of the collar
# Where the left end lies over the right one, down to the middle, and the cloth it covers or shades.
END = [(750, 291), (753, 286), (775, 316), (750, 346)]
COVERED = [(774, 312), (796, 312), (800, 350), (775, 362), (740, 362), (740, 346), (750, 345)]
# `3d-crew` takes this piece of the neck from `3d-grandad`, except where that one has its tab.
LAP, TAB = (738, 150, 880, 262), (786, 232)
# `3d-long`: a corner of the trim that comes through the collar, the end of the left trim that sticks out, and how to
# go up along the right one.
KNOB = (858, 170, 884, 194)
STUB = [(779, 316), (793, 300), (812, 318), (806, 340), (786, 338)]
CORNER = [(758, 302), (766, 302), (782, 322), (776, 326), (762, 318)]
LONG_MIDDLE, UP = 779, np.array([17, -24])
# `3d-polo` and `3d-laces`: a step at the left end of the edge where the back of the collar meets the inside.
STEP = [(638, 138), (672, 144), (672, 156), (664, 154), (657, 150), (650, 146), (642, 142)]
# `3d-grandad`: the placket, from its first row to where it ends now and where it has to end, and its shadow.
PLACKET, SHORT, SHADE = (721, 238, 780), 442, 800
# `3d-long`: how much narrower the cuffs are than the sleeve, over how many pixels it gathers, and their ribs.
NARROW, GATHER, RIB = 0.84, 70, 7.5
SHOULDER = 40  # pixels down from the top edge of the shoulders
AROUND, FADE = 12, 60  # pixels around collar and sleeve that come from the mirror, and that go from one to the other


def polygon(points, shape):
    zone = np.zeros(shape, np.uint8)
    cv2.fillPoly(zone, [np.array(points, np.int32)], 1)
    return zone > 0


def flat(plane, holes, known):
    """Goes on with the cloth into the holes: u and v grow evenly over a small piece of it."""
    near = known & (distance_transform_edt(~holes) < 25)
    y, x = np.nonzero(near)
    fit, *_ = np.linalg.lstsq(np.c_[x, y, np.ones(len(x))], plane[near], rcond=None)
    y, x = np.nonzero(holes)
    plane[holes] = np.c_[x, y, np.ones(len(x))] @ fit


def join_the_ends(p, right):
    """The V: a clean point."""
    part, shape = p["part"], p["part"].shape
    rows, columns = np.mgrid[: shape[0], : shape[1]]
    # Follow the right end of the collar down to the middle.
    end = polygon(END, shape) & right
    for name in p:
        p[name][end] = p[name][rows[end] + ALONG[1], columns[end] + ALONG[0]]
    covered = polygon(COVERED, shape) & ~end & (rows > 300)
    p["part"][covered] = 1
    p["alpha"][covered] = 255
    cloth = (part == 1) & (p["alpha"] > 250) & ~covered
    for name in ("u", "v"):
        flat(p[name], covered, cloth)
    lit = cv2.inpaint(p["shade"].astype(np.uint8), covered.astype(np.uint8), 9, cv2.INPAINT_TELEA).astype(np.float32)
    p["shade"] = np.where(covered, lit, p["shade"])


def close_the_gaps(p):
    """The thin lines of the inside between collar and body are the body, in the shade of the collar."""
    part = p["part"]
    rows, columns = np.mgrid[: part.shape[0], : part.shape[1]]
    _, pieces, sizes, _ = cv2.connectedComponentsWithStats((part == 5).astype(np.uint8), connectivity=8)
    opening = pieces == 1 + sizes[1:, cv2.CC_STAT_AREA].argmax()
    gaps = (part == 5) & ~opening & (p["alpha"] > 0) & (rows < part.shape[0] / 2)
    cloth = (part == 1) & (p["alpha"] > 250)
    for x in range(560, 940, 20):  # they are long: a piece at a time
        piece = gaps & (columns >= x) & (columns < x + 20)
        if piece.any():
            for name in ("u", "v"):
                flat(p[name], piece, cloth)
    near = distance_transform_edt(~cloth, return_indices=True)[1]
    # A soft shadow: the cloth right beside the gap is darker than the rest already.
    calm = cv2.GaussianBlur(p["shade"], (0, 0), 6)
    p["shade"] = np.where(gaps, np.maximum(p["shade"][near[0], near[1]] * 0.82, calm * 0.9), p["shade"])
    part[gaps] = 1
    return opening


def take_the_neck(p, other):
    """The crew neck: one end of the collar lies over the other. The grandad neck has the same collar without that."""
    rows, columns = np.mgrid[: p["part"].shape[0], : p["part"].shape[1]]
    zone = (columns >= LAP[0]) & (columns < LAP[2]) & (rows >= LAP[1]) & (rows < LAP[3])
    zone &= ~((columns < TAB[0]) & (rows >= TAB[1]))
    soft = cv2.GaussianBlur(zone.astype(np.float32), (0, 0), 2)
    # The shadow on the body fades from one to the other.
    below = (p["part"] == 1) & (rows >= TAB[1])
    soft = np.where(below, soft * np.clip((columns - TAB[0]) / 40, 0, 1), soft)
    for name in p:
        piece = cv2.imread(f"{other}/{name}.png", -1).astype(np.float32)
        p[name][:] = p[name] * (1 - soft) + piece * soft if name == "shade" else np.where(zone, piece, p[name])


def tidy_the_long_collar(p):
    """The long sleeves: the trim of the neck ends in a point, and nothing comes through the collar."""
    part, shape = p["part"], p["part"].shape
    rows, columns = np.mgrid[: shape[0], : shape[1]]
    trim = part == 7
    left, top, right, bottom = KNOB
    knob = trim & (columns >= left) & (columns < right) & (rows >= top) & (rows < bottom)
    near = distance_transform_edt(part != 3, return_indices=True)[1]
    for name in ("u", "v", "part"):
        p[name][knob] = p[name][near[0], near[1]][knob]
    end = trim & (columns >= LONG_MIDDLE) & (rows > 288) & (rows < 330)
    p["shade"][end] = p["shade"][rows[end] + UP[1], columns[end] + UP[0]]
    holes = (distance_transform_edt(~knob) < 5) | ((polygon(STUB, shape) | polygon(CORNER, shape)) & (part == 1))
    lit = cv2.inpaint(p["shade"].astype(np.uint8), holes.astype(np.uint8), 9, cv2.INPAINT_TELEA).astype(np.float32)
    p["shade"] = np.where(holes, lit, p["shade"])
    close_the_gaps(p)
    make_the_cuffs(p)


def level_the_back(p):
    """The polos: the lower edge of the back of the collar goes on up to the leaf."""
    step = polygon(STEP, p["part"].shape) & (p["part"] == 5)
    near = distance_transform_edt(p["part"] != 3, return_indices=True)[1]
    for name in ("u", "v", "part"):
        p[name][step] = p[name][near[0], near[1]][step]


def plain_the_placket(p):
    """The buttoned round neck: plain cloth instead of ribs, and a shorter placket."""
    shade, part = p["shade"], p["part"]
    rows, columns = np.mgrid[: part.shape[0], : part.shape[1]]
    left, top, right = PLACKET
    placket = np.isin(part, (3, 6, 7, 8)) & (columns >= left) & (columns < right) & (rows >= top + 8)
    bottom = np.nonzero(placket.any(axis=1))[0].max()
    collar = (part == 3) & (rows < top + 8)
    plain = shade.astype(np.float32)
    for _ in range(3):
        plain = cv2.bilateralFilter(plain, 21, 30, 8)
    p["shade"] = shade = np.where(collar & (distance_transform_edt(part != 1) > 1), plain, shade)
    # Each column of the placket has one light, but for the buttons and their shadows.
    cloth = np.where((part == 3) & placket, shade, np.nan)[top + 12 : bottom - 8, left:right]
    light = np.nan_to_num(np.nanmedian(cloth, axis=0), nan=float(np.nanmedian(cloth)))
    own = shade[top + 4 : bottom - 6, left:right]
    ribs = np.clip(own - light, -24, None)
    flat_light = light + (own - light - ribs)
    here = ((part == 3) & placket)[top + 4 : bottom - 6, left:right]
    shade[top + 4 : bottom - 6, left:right] = np.where(here, flat_light, own)
    # Its lower end, with its shadow, goes up; below it the chest goes on.
    lift, wide = bottom - SHORT, slice(left - 20, SHADE)
    end = {name: p[name][bottom - 10 : bottom + 16, wide].copy() for name in ("shade", "part")}
    gone = (rows >= SHORT - 10) & (rows < bottom + 16) & (columns >= left - 20) & (columns < SHADE)
    chest = (part == 1) & (p["alpha"] > 250) & ~gone
    for name in ("u", "v"):
        flat(p[name], gone & ~((rows < SHORT) & placket), chest)
    known = chest.astype(np.float32)
    calm = cv2.GaussianBlur(shade * known, (0, 0), 20) / np.maximum(cv2.GaussianBlur(known, (0, 0), 20), 1e-4)
    grain = np.roll(shade - cv2.GaussianBlur(shade, (0, 0), 3), 160, axis=1)
    below = gone & (rows >= SHORT + 1)
    shade[below] = (calm + grain)[below]
    part[below] = 1
    new = slice(SHORT - 10, SHORT + 16), wide
    inside = end["part"] == 3
    shade[new] = np.where(inside | (end["shade"] < calm[new] - 6), end["shade"], shade[new])
    assert lift > 0
    lay_the_placket_down(p)


def lay_the_placket_down(p):
    """Flush with the chest: its light, one fine edge on each side and a row of stitches, not a thick strip."""
    shade, part = p["shade"], p["part"]
    rows, columns = np.mgrid[: part.shape[0], : part.shape[1]]
    left, top, right = PLACKET
    reach = (rows >= top + 6) & (rows < SHORT + 22) & (columns >= left - 14) & (columns < SHADE + 12)
    strip = reach & (part != 1) & (columns >= left - 2) & (columns < right + 2)
    chest = (part == 1) & (p["alpha"] > 250) & ~reach
    known = chest.astype(np.float32)
    calm = cv2.GaussianBlur(shade * known, (0, 0), 20) / np.maximum(cv2.GaussianBlur(known, (0, 0), 20), 1e-4)
    grain = np.roll(shade - cv2.GaussianBlur(shade, (0, 0), 3), 160, axis=1)
    buttons = cv2.dilate((np.isin(part, (6, 7, 8)) & strip).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    own = cv2.GaussianBlur(np.where(strip, shade, calm).astype(np.float32), (0, 0), 0.6)
    middle = float(np.median(shade[strip & (part == 3)]))
    laid = np.where(buttons & strip, calm + (own - middle), calm + grain)
    # The edges: the left one is the open one, so it is the darker.
    end = np.nonzero(strip.any(axis=1))[0].max()
    here = strip.any(axis=1)[:, None] & (rows <= end)
    for edge, dark in ((np.argmax(strip[SHORT - 40]) - 0.5, 34), (left + right - np.argmax(strip[SHORT - 40]) + 0.5, 14)):
        laid = laid - np.where(here, dark * np.exp(-(((columns - edge) / 1.1) ** 2)), 0)
    across = (columns >= left) & (columns < right)
    stitch = across & (columns % 5 < 3)
    laid = laid - np.where(across, 12 * np.exp(-(((rows - end) / 1.0) ** 2)), 0)
    laid = laid - np.where(stitch, 18 * np.exp(-(((rows - end + 6) / 0.9) ** 2)), 0)
    # Up at the collar, it comes in little by little.
    share = np.clip((rows - top - 6) / 10, 0, 1)
    shade[reach] = (shade + (laid - shade) * share)[reach]


def make_the_cuffs(p):
    """The long sleeves: a ribbed cuff, narrower than the sleeve and with its seam."""
    part, shape = p["part"], p["part"].shape
    rows, columns = np.mgrid[: shape[0], : shape[1]].astype(np.float32)
    # Specks of the inside at the edge of the sleeves.
    _, pieces, sizes, _ = cv2.connectedComponentsWithStats((part == 5).astype(np.uint8), connectivity=8)
    specks = (part == 5) & (sizes[pieces, cv2.CC_STAT_AREA] < 60) & (rows > 400)
    near = distance_transform_edt(part != 2, return_indices=True)[1]
    for name in ("u", "v", "part", "shade"):
        p[name][specks] = p[name][near[0], near[1]][specks]
    for side in (columns < shape[1] / 2, columns >= shape[1] / 2):
        sleeve, cuff = (part == 2) & side, (part == 4) & side
        y, x = np.nonzero(cuff & (cv2.dilate(sleeve.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0))
        middle = np.array([x.min() + x.max(), y[x.argmin()] + y[x.argmax()]]) / 2
        across = np.array([x.max() - x.min(), y[x.argmax()] - y[x.argmin()]], float)
        across /= np.linalg.norm(across)
        down = np.array([-across[1], across[0]])
        s = (columns - middle[0]) * down[0] + (rows - middle[1]) * down[1]
        t = (columns - middle[0]) * across[0] + (rows - middle[1]) * across[1]
        share = np.clip(s / GATHER + 1, 0, 1)
        narrow = 1 - (1 - NARROW) * share * share * (3 - 2 * share)
        fromx = (middle[0] + s * down[0] + t / narrow * across[0]).astype(np.float32)
        fromy = (middle[1] + s * down[1] + t / narrow * across[1]).astype(np.float32)
        arm = side & np.isin(part, (2, 4, 5)) & (rows > 400) & (p["alpha"] > 0)
        zone = side & (s > -GATHER) & (s < 140) & (np.abs(t) < 170) & (arm | (p["alpha"] == 0))
        moved = {}
        for name in p:
            source = np.where(arm, p[name], 0).astype(np.float32)
            moved[name] = cv2.remap(source, fromx, fromy, cv2.INTER_NEAREST if name == "part" else cv2.INTER_LINEAR)
            if name in ("u", "v"):  # at an edge a mean of two places on the artwork is nowhere
                edge = distance_transform_edt(p["part"] == 2) < 3
                edge = cv2.remap(edge.astype(np.uint8), fromx, fromy, cv2.INTER_NEAREST) > 0
                moved[name] = np.where(edge, cv2.remap(source, fromx, fromy, cv2.INTER_NEAREST), moved[name])
        moved["shade"] = moved["shade"] / np.maximum(cv2.remap(arm.astype(np.float32), fromx, fromy, 1), 0.3)
        for name in p:
            p[name][zone] = moved[name][zone]
        band = zone & (p["part"] == 4)
        ribs = 0.94 + 0.06 * np.sin(2 * np.pi * t / RIB)
        folds = 1 + 0.05 * np.sin(2 * np.pi * t / 26 + 1) * np.clip(1 + s / 45, 0, 1)
        p["shade"] = np.where(band, p["shade"] * ribs, p["shade"])
        p["shade"] = np.where(zone & (p["part"] == 2), p["shade"] * folds, p["shade"])
        seam = np.exp(-((s / 1.6) ** 2)) * (zone & np.isin(p["part"], (2, 4)))
        p["shade"] = p["shade"] * (1 - 0.28 * seam)


def clear_the_chest(p):
    """The collar throws a dark band with an edge of its own on the chest: leave a soft and narrow shadow."""
    shade, part = p["shade"], p["part"]
    rows = np.mgrid[: part.shape[0], : part.shape[1]][0]
    away = distance_transform_edt(part != 3)
    chest = (part == 1) & (p["alpha"] > 250)
    known = (chest & (away > 30)).astype(np.float32)
    calm = cv2.GaussianBlur(shade * known, (0, 0), 14) / np.maximum(cv2.GaussianBlur(known, (0, 0), 14), 1e-4)
    grain = np.roll(shade - cv2.GaussianBlur(shade, (0, 0), 3), -240, axis=0)  # of the plain cloth lower down
    new = calm * (1 - 0.13 * np.exp(-away / 6)) + grain
    top = np.nonzero(part == 3)[0].min()
    share = np.clip((38 - away) / 10, 0, 1) * np.clip((rows - top - 25) / 30, 0, 1) * chest
    p["shade"] = shade * (1 - share) + new * share
    # Beside the point of the V a thin line of the chest lost its place on the artwork.
    columns = np.mgrid[: part.shape[0], : part.shape[1]][1]
    for beside in (columns < MIDDLE, columns >= MIDDLE):
        lost = chest & beside & (away <= 9) & (rows > 296) & (abs(columns - MIDDLE) < 50)
        for name in ("u", "v"):
            flat(p[name], lost, chest & beside & (away > 9))


def write(folder, planes, kinds):
    for name, plane in planes.items():
        plane = plane.round().clip(0, np.iinfo(kinds[name].dtype).max).astype(kinds[name].dtype)
        cv2.imwrite(f"{folder}/{name}.png", plane, [cv2.IMWRITE_PNG_COMPRESSION, 9])


def main(folder):
    names = ("u", "v", "part", "shade", "alpha")
    kinds = {name: cv2.imread(f"{folder}/{name}.png", -1) for name in names}
    p = {name: plane.astype(np.float32) for name, plane in kinds.items()}
    only = {"3d-long": tidy_the_long_collar, "3d-polo": level_the_back, "3d-laces": level_the_back}.get(Path(folder).name)
    if only is not None:
        only(p)
        write(folder, p, kinds)
        return
    part, shape = p["part"], p["part"].shape
    rows, columns = np.mgrid[: shape[0], : shape[1]]
    right = columns >= MIDDLE
    is_v = Path(folder).name == "3d-v"
    if is_v:
        join_the_ends(p, right)
    if Path(folder).name == "3d-crew":
        take_the_neck(p, Path(folder).with_name("3d-grandad"))
    opening = close_the_gaps(p)
    cloth = (part == 1) & (p["alpha"] > 250)

    if Path(folder).name == "3d-grandad":
        plain_the_placket(p)

    # Which point of the right side is the mirror of each one of the left side: the artwork tells.
    u, v = p["u"] / 16 - 460, p["v"] / 16 - 300
    left = np.argwhere(cloth & (u > 330) & (u < 440) & (v > 150) & (v < 420))[::7]
    other = np.argwhere(cloth & (u > 520) & (u < 660) & (v > 140) & (v < 430))
    tree = cKDTree(np.c_[u[tuple(other.T)], v[tuple(other.T)]])
    far, found = tree.query(np.c_[975 - u[tuple(left.T)], v[tuple(left.T)]])
    close = far < 1
    fit, *_ = np.linalg.lstsq(np.c_[left[close][:, ::-1], np.ones(close.sum())], other[found[close]][:, ::-1], rcond=None)
    # The middle of the neck stays where it is, so that both ends meet.
    x = columns * fit[0, 0] + rows * fit[1, 0] + fit[2, 0]
    y = columns * fit[0, 1] + rows * fit[1, 1] + fit[2, 1]
    slip = np.clip(1 - (MIDDLE - columns) / 60, 0, 1) * (rows < 420)
    x = x + slip * (MIDDLE - 0.5 + (MIDDLE - 0.5 - columns) - x)
    y = y + slip * (rows - y)
    if not is_v:
        # Where the mirror fades on the shoulder its top edge has to be the same as the one it fades into.
        own, other_side = (p["alpha"] > 128), cv2.remap(p["alpha"], x.astype(np.float32), y.astype(np.float32), 1) > 128
        higher = other_side.argmax(axis=0).astype(float) - own.argmax(axis=0)
        armhole = max(np.nonzero(part[300, :MIDDLE] == 2)[0])
        higher[: armhole - 120] = 0
        higher[MIDDLE - 150 :] = 0
        higher = cv2.GaussianBlur(higher[None].astype(np.float32), (0, 0), 6)
        along = np.clip((columns - (armhole - 100)) / 100, 0, 1)
        deep = np.clip(1 - (rows - own.argmax(axis=0)) / 150, 0, 1)
        y = y + higher * along * deep
    seen = {}
    for name in names:
        how = cv2.INTER_NEAREST if name == "part" else cv2.INTER_LINEAR
        seen[name] = cv2.remap(p[name], x.astype(np.float32), y.astype(np.float32), how)
    # Between two parts, or at the edge, a mean of their places on the artwork is nowhere: take the nearest.
    exact = {name: cv2.remap(p[name], x.astype(np.float32), y.astype(np.float32), cv2.INTER_NEAREST) for name in ("u", "v")}
    kinds_near = cv2.morphologyEx(seen["part"], cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
    for name in ("u", "v"):
        seen[name] = np.where(kinds_near, exact[name], seen[name])
    seen["u"] = np.where(np.isin(seen["part"], (1, 2, 4)), (975 - (seen["u"] / 16 - 460) + 460) * 16, seen["u"])

    alike = (2, 3, 4, 5) if is_v else (2, 4)
    mine = (np.isin(part, alike) & (part != 5)) | (opening & is_v) | np.isin(seen["part"], alike)
    if is_v:
        mine |= (rows < 330) & (distance_transform_edt(p["alpha"] > 0) < SHOULDER)
    weight = np.clip(1 - (distance_transform_edt(~mine) - AROUND) / FADE, 0, 1)
    weight = np.where(right, 0, weight)
    alone = (part != seen["part"]) | (p["alpha"] < 1) | (seen["alpha"] < 1)
    out = {}
    for name in names:
        mean = p[name] * (1 - weight) + seen[name] * weight
        out[name] = mean if name in ("shade", "alpha") else np.where(alone, np.where(weight > 0.5, seen[name], p[name]), mean)
    out["part"] = np.where(weight > 0.5, seen["part"], part)
    # The ends of the sleeves are hems: take out the ribs of a knitted cuff.
    ends = cv2.GaussianBlur((out["part"] == 4).astype(np.float32), (0, 0), 7)
    solid = (out["alpha"] > 250).astype(np.float32)
    smooth = cv2.GaussianBlur(out["shade"] * solid, (0, 0), 8) / np.maximum(cv2.GaussianBlur(solid, (0, 0), 8), 1e-3)
    share = np.clip(ends * 2, 0, 1) * solid
    out["shade"] = out["shade"] * (1 - share) + smooth * share
    if is_v:
        clear_the_chest(out)
    write(folder, out, kinds)


if __name__ == "__main__":
    for folder in sys.argv[1:]:
        main(folder)
