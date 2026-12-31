"""Calms the edge of the sleeves of a 3D template, in place.

    python calm.py ../data/3d-v

Where the cloth turns away at the top of a sleeve, the rendering squeezes many rows of the artwork into a few pixels,
with noise. Lines along the shoulder and the sleeve, such as three stripes, came out ragged there. This evens the rows
of the artwork out along the edge and leaves how they get closer to each other as it is.
"""

import sys
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree

DEPTH, FADE = 30, 12  # pixels from the edge: how far it goes, and over how many it fades out
ARMHOLE = 25  # how near the body it leaves everything as it is, because the lines go on there
ALONG = 14  # how much it evens out along the edge


def go_on(line, turn=12, more=40):
    """The edge turns round the corner at the end of the sleeve: goes straight on instead."""
    way = line[-turn] - line[-turn - 25]
    return np.vstack([line[:-turn], line[-turn] + way / np.hypot(*way) * np.arange(more)[:, None]])


def calm(folder):
    folder = Path(folder)
    v, part, alpha = [cv2.imread(str(folder / f"{name}.png"), -1) for name in ("v", "part", "alpha")]
    out = v.astype(np.float32)
    cloth = np.isin(part, (2, 4)) & (alpha > 0)
    middle = v.shape[1] // 2
    for side in (np.s_[:, :middle], np.s_[:, middle:]):
        sleeve = cloth[side]
        field = out[side]
        ys, xs = np.nonzero(sleeve)
        # The edge at the top: the first pixel of each column, from the shoulder to the end of the sleeve.
        first = {x: ys[xs == x].min() for x in np.unique(xs)}
        columns = np.array(sorted(first))
        edge = np.stack([columns, [first[x] for x in columns]], 1).astype(np.float32)
        edge = nd.gaussian_filter1d(edge, 5, axis=0, mode="nearest")
        steps = np.r_[0, np.cumsum(np.hypot(*np.diff(edge, axis=0).T))]
        along = np.arange(0, steps[-1], 1.0)
        line = np.stack([np.interp(along, steps, edge[:, i]) for i in (0, 1)], 1)
        line = go_on(go_on(line)[::-1])[::-1]
        way = nd.gaussian_filter1d(np.gradient(line, axis=0), 6, axis=0, mode="nearest")
        normal = np.stack([-way[:, 1], way[:, 0]], 1) / np.maximum(np.hypot(*way.T), 1e-6)[:, None]
        depth = np.arange(-3, DEPTH + 3)
        grid = line[:, None] + normal[:, None] * depth[None, :, None]
        # Without the background, which has no rows of its own.
        weight = sleeve.astype(np.float32)
        sample = lambda z: nd.map_coordinates(z, [grid[..., 1], grid[..., 0]], order=1, mode="constant")
        known = sample(weight)
        rows = np.where(known > 0.99, sample(field * weight) / np.maximum(known, 1e-6), 0)
        known = (known > 0.99).astype(np.float32)
        # Lines go along the edge at a slant: take that slant out first, so that evening out does not bend them.
        trend = nd.gaussian_filter(rows * known, (3 * ALONG, 0)) / np.maximum(nd.gaussian_filter(known, (3 * ALONG, 0)), 1e-3)
        rest = nd.gaussian_filter((rows - trend) * known, (ALONG, 0.8)) / np.maximum(
            nd.gaussian_filter(known, (ALONG, 0.8)), 1e-3
        )
        even = trend + rest
        from_body = nd.distance_transform_edt(part[side] != 1)
        inside = nd.distance_transform_edt(sleeve)
        ys, xs = np.nonzero(sleeve & (inside < DEPTH + 2))
        distance, nearest = cKDTree(line).query(np.stack([xs, ys], 1))
        near = distance < DEPTH
        ys, xs, distance, nearest = ys[near], xs[near], distance[near], nearest[near]
        new = nd.map_coordinates(even, [nearest, distance + 3], order=1, mode="nearest")
        share = np.clip((DEPTH - distance) / FADE, 0, 1) * np.clip((from_body[ys, xs] - ARMHOLE) / ARMHOLE, 0, 1)
        field[ys, xs] = field[ys, xs] * (1 - share) + new * share
    cv2.imwrite(str(folder / "v.png"), np.clip(np.round(out), 0, 65535).astype(np.uint16), [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    for folder in sys.argv[1:]:
        calm(folder)
