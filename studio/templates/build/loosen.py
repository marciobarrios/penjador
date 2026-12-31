"""Opens the ends of the short sleeves of a 3D template, which fall a little closed because the cloth turns away there.

    python loosen.py ../data/3d-polo ../data/3d-polo-loose

The top edge goes straight on from the middle of the sleeve instead of bending down, until it meets the line of the
hem, whose corners become sharp. The artwork goes on where it was, so what had turned away is seen now; only the light
is stretched. From the armhole to the middle of the sleeve nothing changes, and neither does the rest of the shirt. Run it last, after `calm.py`, `closed.py` and `mock.py`.
"""

import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage as nd
from scipy.interpolate import LinearNDInterpolator

SLEEVE = (2, 4)  # sleeve and cuff
KEPT = 0.42  # share of the top edge, from the shoulder, that stays as it is
TANGENT = 60  # pixels before that point that say which way the edge was going
HEM = 212  # pixels: how wide the end of the sleeve is, in every cut and on both sides
TRUST = (3, 24)  # pixels from the old outline, in the middle and at the end, whose artwork had started to turn away
CORNER = 14  # pixels around each corner of the hem that are already rounded
STATIONS, ACROSS = 400, 160
FINE = 8  # how many parts of a pixel the outline is drawn with


def along(line, count):
    steps = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
    at = np.linspace(0, steps[-1], count)
    return np.stack([np.interp(at, steps, line[:, i]) for i in (0, 1)], 1)


def meet(a, way, b, other):
    k, _ = np.linalg.solve(np.stack([way, -other], 1), b - a)
    return a + way * k


def edges(sleeve):
    """The top and the bottom edge of a sleeve that points left, from the body to the hem, and the straight hem."""
    contour = max(cv2.findContours(sleeve.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)
    ring = contour[:, 0].astype(float)
    tip = int(np.argmin(ring[:, 0]))
    low = int(np.argmin(ring[:, 0] - 2 * ring[:, 1]))
    top = int(np.argmin(-ring[:, 0] * 2 + ring[:, 1]))
    armpit = int(np.argmax(ring[:, 0] + ring[:, 1] * 0.6))
    # The contour goes from the shoulder down the outside: shoulder, tip, low corner, armpit.
    ring = np.roll(ring, -top, axis=0)
    tip, low, armpit = [(one - top) % len(ring) for one in (tip, low, armpit)]
    if not 0 < tip < low < armpit:
        raise ValueError(f"The sleeve has another shape: {tip}, {low}, {armpit}")
    smooth = lambda line: nd.gaussian_filter1d(line, 4, axis=0, mode="nearest")
    hem = ring[tip + CORNER : low - CORNER]
    x, y, _, _ = cv2.fitLine(hem.astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()[[2, 3, 0, 1]]
    way = cv2.fitLine(hem.astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()[:2]
    return smooth(ring[: tip - CORNER // 2]), smooth(ring[low + CORNER // 2 : armpit + 1])[::-1], np.array([x, y]), way


def straight_on(line, hem, way, reach):
    ahead = line[-1] - line[-1 - reach]
    end = meet(line[-1], ahead, hem, way)
    return end


def loosen(planes):
    """All the planes of the left half, in place."""
    part, alpha = planes["part"], planes["alpha"]
    sleeve = np.isin(part, SLEEVE) & (alpha > 0)
    sleeve = nd.binary_opening(sleeve, iterations=2)
    label, _ = nd.label(sleeve)
    sleeve = label == np.argmax(np.bincount(label[label > 0]))
    top, bottom, hem, way = edges(sleeve)
    # What there is now, up to the corners it would have if they were sharp.
    old_top = np.vstack([top, straight_on(top, hem, way, 12)])
    old_bottom = np.vstack([bottom, straight_on(bottom, hem, way, 25)])
    kept = int(len(top) * KEPT)
    up = old_top[-1] - old_bottom[-1]
    corner = old_bottom[-1] + up / np.hypot(*up) * HEM
    # A curve that leaves as the edge was going and ends at the corner.
    start, going = top[kept - 1], top[kept - 1] - top[kept - 1 - TANGENT]
    length = np.hypot(*(corner - start))
    bend = start + going / np.hypot(*going) * length / 2
    t = np.linspace(0, 1, 60)[:, None]
    curve = (1 - t) ** 2 * start + 2 * t * (1 - t) * bend + t**2 * corner
    count = int(STATIONS * KEPT)
    now = np.vstack([along(old_top[:kept], count), along(old_top[kept - 1 :], STATIONS - count + 1)[1:]])
    new = np.vstack([along(old_top[:kept], count), along(curve, STATIONS - count + 1)[1:]])
    below = along(old_bottom, STATIONS)
    share = np.linspace(0, 1, ACROSS)[None, :, None]
    source = below[:, None] + (now - below)[:, None] * share
    target = below[:, None] + (new - below)[:, None] * share
    print(f"  hem {np.hypot(*(now[-1] - below[-1])):.0f} -> {np.hypot(*(new[-1] - below[-1])):.0f} px")

    height, width = part.shape
    # Only from where the top edge changes: before that everything stays as it is.
    first = count - 1
    outline = np.vstack([new[first:], below[first:][::-1]])
    mask = np.zeros((height * FINE, width * FINE), np.uint8)
    cv2.fillPoly(mask, [np.round((outline + 0.5) * FINE).astype(np.int32)], 255)
    cover = cv2.resize(mask, (width, height), interpolation=cv2.INTER_AREA)

    ys, xs = np.nonzero(cover)
    points = target[max(first - 5, 0) :].reshape(-1, 2)
    values = source[max(first - 5, 0) :].reshape(-1, 2)
    where = LinearNDInterpolator(points, values)(np.stack([xs, ys], 1))
    rest = np.isnan(where[:, 0])
    if rest.any():
        nearest = nd.distance_transform_edt
        full = np.full((height, width, 2), np.nan)
        full[ys, xs] = where
        _, (iy, ix) = nearest(np.isnan(full[..., 0]), return_indices=True)
        where[rest] = full[iy[ys[rest], xs[rest]], ix[ys[rest], xs[rest]]]
    # The outline and the rounded corners have no artwork of their own: they take it from the cloth beside them.
    solid = nd.binary_erosion(sleeve & (alpha > 250), iterations=2)
    _, (iy, ix) = nd.distance_transform_edt(~solid, return_indices=True)
    # What belonged to the end of the sleeve, with its soft outline, and is no longer there.
    one, two = new[first], below[first]
    rows, columns = np.mgrid[:height, :width]
    outer = (two[0] - one[0]) * (rows - one[1]) - (two[1] - one[1]) * (columns - one[0]) > 0
    gone = nd.binary_dilation(sleeve, iterations=5) & outer & (cover == 0) & ~np.isin(part, (1, 3, 5))
    grid = [where[:, 1], where[:, 0]]
    stretched = lambda plane, order: nd.map_coordinates(plane[iy, ix].astype(np.float64), grid, order=order, mode="nearest")
    for name in planes.keys() & {"shade", "closed"}:
        planes[name][gone] = 0
        planes[name][ys, xs] = np.round(stretched(planes[name], 1))
    # The cuff is a band along the hem.
    normal = np.array([-way[1], way[0]])
    normal = normal if normal[0] > 0 else -normal
    from_hem = lambda y, x: (np.stack([x, y], -1) - old_top[-1]) @ normal
    cuff_y, cuff_x = np.nonzero((part == 4) & solid)
    deep = np.percentile(from_hem(cuff_y, cuff_x), 97)
    # The artwork, as it was where it had not started to turn away, and going on from there.
    away = np.full((height, width), 255, np.uint8)
    cv2.polylines(away, [np.round(now[first:]).astype(np.int32)], False, 0)
    away = cv2.distanceTransform(away, cv2.DIST_L2, 5)
    station = np.clip((from_hem(rows, columns) - deep) / max(from_hem(*one[::-1]) - deep, 1), 0, 1)
    trusted = solid & (away > TRUST[0] * station + TRUST[1] * (1 - station)) & (from_hem(rows, columns) > 6)
    far, (ty, tx) = nd.distance_transform_edt(~trusted, return_indices=True)
    region = trusted & (nd.binary_dilation(outer, iterations=60))
    ry, rx = np.nonzero(region)
    terms = lambda y, x: np.stack([np.ones_like(x), x, y, x * y, x * x, y * y], -1)
    unit = lambda y, x: terms((y - one[1]) / 200.0, (x - one[0]) / 200.0)
    for name in ("u", "v"):
        plane = planes[name].astype(np.float64)
        fit, *_ = np.linalg.lstsq(unit(ry, rx), plane[ry, rx], rcond=None)
        rest = np.where(trusted, plane, 0)
        rest[trusted] -= unit(*np.nonzero(trusted)) @ fit
        spread = rest[ty, tx]
        soft = nd.gaussian_filter(spread, 7)
        blend = np.clip(far / 10, 0, 1)
        value = unit(ys, xs) @ fit + (spread * (1 - blend) + soft * blend)[ys, xs]
        planes[name][gone] = 0
        planes[name][ys, xs] = np.clip(np.round(value), 0, 65535)
    part[gone] = 0
    part[ys, xs] = np.where(from_hem(ys, xs) < deep, 4, 2)
    alpha[gone] = 0
    joined = ~outer | nd.binary_dilation(~outer, iterations=2)
    soft = cover.copy()
    soft[joined] = np.maximum(alpha, cover)[joined]
    alpha[ys, xs] = soft[ys, xs]


def main(source, out):
    source, out = Path(source), Path(out)
    shutil.copytree(source, out, dirs_exist_ok=True)
    files = sorted(source.glob("*.png"))
    planes = {file.stem: cv2.imread(str(file), -1) for file in files}
    middle = planes["part"].shape[1] // 2
    print(source.name)
    for flip in (False, True):
        half = {name: (plane[:, ::-1] if flip else plane)[:, :middle].copy() for name, plane in planes.items()}
        loosen(half)
        for name, plane in planes.items():
            (plane[:, ::-1] if flip else plane)[:, :middle] = half[name]
    for name, plane in planes.items():
        cv2.imwrite(str(out / f"{name}.png"), plane, [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    main(*sys.argv[1:3])
