"""Puts right what the mesh of a 3D template leaves: a wavy seam between body and sleeve, artwork that does not meet at
it, lines that shiver, and a broken strip of the back below the hem. It also makes the outermost pixels show what is
just inside: rendered half on the background, they point anywhere.

    python seams.py ../data/3d-crew ../data/3d-polo

Run it once, after `pack.py`.
"""

import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt

SMOOTH = 7  # pixels
REACH = 9  # pixels: farther than this from the seam nothing changes
EDGE = 3  # pixels
RIPPLE = 6  # pixels: the faces of the mesh make straight lines shiver, more finely than any fold of the cloth
RIDGE = 16  # pixels: along the top of the shoulders the mesh folds over, and the artwork shakes
MEET = 130  # pixels of the sleeve over which its artwork is moved to meet the one of the body
SAME = 48 * 16  # farther apart than this on the artwork, body and sleeve only lie side by side
HEM = 5  # pixels
HEM_SHADE = 14  # pixels: the light of the last ones comes from the cloth above them


def meet(planes, part):
    """What crosses the seam goes on in the same place: the pattern of the sleeve is a little longer than the armhole."""
    beside = cv2.dilate((part == 1).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    y, x = distance_transform_edt(part != 1, return_indices=True)[1]
    apart = np.stack([planes[name][y, x] - planes[name] for name in ("u", "v")], axis=-1)
    seam = beside & (part == 2) & (np.linalg.norm(apart, axis=-1) < SAME)
    middle = part.shape[1] // 2
    columns = np.mgrid[: part.shape[0], : part.shape[1]][1]
    for side in (columns < middle, columns >= middle):
        mine = seam & side
        if not mine.any():
            continue
        # One value for each row, smooth from one to the next.
        count = mine.sum(axis=1).astype(np.float32)
        weight = cv2.GaussianBlur(count[:, None], (1, 0), sigmaX=0.1, sigmaY=10)
        rows = np.stack([(apart[..., k] * mine).sum(axis=1).astype(np.float32) for k in (0, 1)], axis=-1)
        rows = cv2.GaussianBlur(rows, (1, 0), sigmaX=0.1, sigmaY=10) / np.maximum(weight, 1e-4)
        far, (near, _) = distance_transform_edt(~mine, return_indices=True)
        fade = np.clip(1 - far / MEET, 0, 1)
        fade = fade * fade * (3 - 2 * fade) * ((part == 2) & side)
        for k, name in enumerate(("u", "v")):
            planes[name] += rows[near, k] * fade


def take_the_ripples_out(planes, part):
    """Straight lines of the artwork stay straight: the folds of the cloth are left, the shiver of the mesh is not."""
    rows, columns = np.mgrid[: part.shape[0], : part.shape[1]].astype(np.float32)
    middle = part.shape[1] // 2
    for kind in (1, 2):
        for side in (columns < middle, columns >= middle) if kind == 2 else (columns >= 0,):
            mine = (part == kind) & side
            share = cv2.GaussianBlur(mine.astype(np.float32), (0, 0), RIPPLE)
            across = np.stack([columns, rows, np.ones_like(rows)], axis=-1)
            for plane in planes.values():
                # Without its slope first, or the edges would be pulled inwards.
                fit, *_ = np.linalg.lstsq(across[mine][::7], plane[mine][::7], rcond=None)
                slope = across @ fit
                rest = cv2.GaussianBlur(np.where(mine, plane - slope, 0).astype(np.float32), (0, 0), RIPPLE)
                plane[mine] = (slope + rest / np.maximum(share, 1e-4))[mine]


def calm_the_ridge(planes, part, alpha):
    """Along the top edge of shoulders and sleeves the artwork follows the edge smoothly."""
    height, width = part.shape
    top = (alpha > 0).argmax(axis=0)
    deep = np.arange(RIDGE * 2)
    at = (np.minimum(top + deep[:, None], height - 1), np.arange(width)[None])
    kinds = part[at]
    weight = np.clip((RIDGE - deep[:, None]) / (RIDGE / 2), 0, 1)
    for kind in (1, 2):
        # Only where all of them are of this part.
        mine = (kinds == kind) & (kinds == kind).all(axis=0) & (top < height * 0.4)
        share = cv2.GaussianBlur(mine.astype(np.float32), (0, 1), sigmaX=9, sigmaY=0.1)
        for plane in planes.values():
            values = plane[at]
            # From what is below the fold, going on in a straight line.
            step = (values[RIDGE * 2 - 1] - values[RIDGE]) / (RIDGE - 1)
            straight = values[RIDGE] + (deep[:, None] - RIDGE) * step
            mixed = np.where(deep[:, None] < RIDGE, 0.5 * (values + straight), values)
            smooth = cv2.GaussianBlur((mixed * mine).astype(np.float32), (0, 1), sigmaX=9, sigmaY=0.1) / np.maximum(share, 1e-4)
            plane[at] = np.where(mine, values * (1 - weight) + smooth * weight, values)


def main(folder):
    kinds = {name: cv2.imread(f"{folder}/{name}.png", -1) for name in ("u", "v", "part", "shade", "alpha")}
    seen = kinds["alpha"] > 0
    y, x = distance_transform_edt(distance_transform_edt(kinds["alpha"] > 250) < EDGE, return_indices=True)[1]
    for name in ("u", "v", "part", "shade"):
        kinds[name] = np.where(seen, kinds[name][y, x], 0).astype(kinds[name].dtype)
    part = kinds["part"]
    # Below the hem a broken line of the back of the shirt shows: leave it out, and make the edge smooth again.
    rows = np.mgrid[: part.shape[0], : part.shape[1]][0]
    # Long sleeves hang as low as the hem: they are not part of it.
    of_the_body = distance_transform_edt(part != 1) < distance_transform_edt(~np.isin(part, (2, 4)))
    low = (rows > part.shape[0] * 0.75) & of_the_body
    covered = ((kinds["alpha"] > 128) & ~((part == 5) & low)).astype(np.float32)
    edge = np.clip((cv2.GaussianBlur(covered, (0, 0), HEM) - 0.5) * HEM * 1.25 + 0.5, 0, 1)
    share = np.clip((rows / part.shape[0] - 0.75) * 40, 0, 1) * of_the_body
    kinds["alpha"] = (kinds["alpha"] * (1 - share) + edge * 255 * share).round().astype(np.uint8)
    y, x = distance_transform_edt((part != 1), return_indices=True)[1]
    new = low & (kinds["alpha"] > 0) & (part != 1)
    for name in ("u", "v", "part", "shade"):
        kinds[name] = np.where(new, kinds[name][y, x], np.where(kinds["alpha"] > 0, kinds[name], 0)).astype(kinds[name].dtype)
    seen = kinds["alpha"] > 0
    bottom = part.shape[0] - 1 - seen[::-1].argmax(axis=0)
    depth = np.where(seen & low, bottom - rows, HEM_SHADE)
    above = np.clip(rows - np.where(depth < HEM_SHADE, 2 * (HEM_SHADE - depth), 0), 0, None)
    kinds["shade"] = np.where(seen, kinds["shade"][above, np.mgrid[: part.shape[0], : part.shape[1]][1]], 0).astype(kinds["shade"].dtype)
    part = kinds["part"].copy()
    body, sleeve = part == 1, part == 2
    both = body | sleeve
    inside = cv2.GaussianBlur(both.astype(np.float32), (0, 0), SMOOTH)
    share = cv2.GaussianBlur(sleeve.astype(np.float32), (0, 0), SMOOTH) / np.maximum(inside, 1e-3)
    near = (distance_transform_edt(~body) < REACH) & (distance_transform_edt(~sleeve) < REACH) & both
    planes = {name: kinds[name].astype(np.float32) for name in ("u", "v")}
    rows, columns = np.mgrid[: part.shape[0], : part.shape[1]]
    for kind, mine, wanted in ((1, body, share <= 0.5), (2, sleeve, share > 0.5)):
        gone = near & wanted & ~mine
        # The artwork goes on in a straight line: as far beyond the old seam as the same step on this side of it.
        y, x = distance_transform_edt(~mine, return_indices=True)[1]
        back = np.clip(2 * y - rows, 0, part.shape[0] - 1), np.clip(2 * x - columns, 0, part.shape[1] - 1)
        for name, plane in planes.items():
            source = kinds[name].astype(np.float32)
            straight = np.where(mine[back], 2 * source[y, x] - source[back], source[y, x])
            plane[gone] = straight[gone]
        part[gone] = kind
    take_the_ripples_out(planes, part)
    meet(planes, part)
    calm_the_ridge(planes, part, kinds["alpha"])
    if folder.rstrip("/").endswith("long"):
        # Long sleeves hang: their outer edge is a fold too.
        for turn in (np.transpose, lambda plane: plane[:, ::-1].T):
            calm_the_ridge({name: turn(plane) for name, plane in planes.items()}, turn(part), turn(kinds["alpha"]))
    for name, plane in (*planes.items(), ("part", part), ("shade", kinds["shade"]), ("alpha", kinds["alpha"])):
        cv2.imwrite(f"{folder}/{name}.png", plane.round().astype(kinds[name].dtype), [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    for folder in sys.argv[1:]:
        main(folder)
