"""Takes the small steps out of the outline of a photo template: at the hem, and where the cuffs meet the sleeves.

    python tidy.py ../data/photo-polo ../data/photo-polo-open ../data/photo-v ../data/photo-v-open

Run it once, after `pack.py` and before `closed.py`. The neck keeps its own outline.
It also gives to the body the scraps of sleeve that are left along its sides, below the armpits.
"""

import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt

ROUND = 8  # pixels: steps smaller than this go, and corners get about this radius
NECK = (660, 1360, 540)  # left, right and bottom
BELOW_ARMPITS = (462, 1590, 888)  # left, right and top of what can only be the body
ARMPITS = (780, 960)  # rows where a gap narrower than CLOSED is a fold, not the background
CLOSED = 27
HEM_LINE = (1440, 1585, 1835, 1890)  # of the V photos: a white line of the cut-out, over the corner of the hem


def tidy(folder):
    planes = {name: cv2.imread(f"{folder}/{name}.png", -1) for name in ("u", "v", "part", "shade", "alpha")}
    alpha = planes["alpha"].astype(np.float32) / 255
    rows, columns = np.mgrid[: alpha.shape[0], : alpha.shape[1]]
    covered = (alpha > 0.5).astype(np.uint8)
    round_brush = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (CLOSED, CLOSED))
    folds = cv2.morphologyEx(covered, cv2.MORPH_CLOSE, round_brush)
    covered = np.where((rows > ARMPITS[0]) & (rows < ARMPITS[1]), folds, covered)
    soft = cv2.GaussianBlur(covered.astype(np.float32), (0, 0), ROUND)
    # A blurred edge is about ROUND * 2.5 pixels wide: make it one of two pixels again.
    edge = np.clip((soft - 0.5) * ROUND * 2.5 / 2 + 0.5, 0, 1)
    left, right, bottom = NECK
    away = np.maximum(np.maximum(left - columns, columns - right), rows - bottom)
    share = np.clip(away / 40, 0, 1)
    out = alpha * (1 - share) + edge * share
    near = distance_transform_edt(alpha < 0.9, return_indices=True)[1]
    new = (out > 0.004) & (alpha < 0.9) & (share > 0)
    for name in ("u", "v", "part", "shade"):
        planes[name] = np.where(new, planes[name][near[0], near[1]], planes[name])
    if "photo-v" in folder:
        left, right, top, bottom = HEM_LINE
        inner = distance_transform_edt(alpha < 0.99, return_indices=True)[1]
        light = planes["shade"][inner[0], inner[1]].astype(np.uint8)  # goes on past the edge, so that it does not count
        line = (light > cv2.medianBlur(light, 41).astype(np.float32) + 5) & (rows > top) & (rows < bottom)
        line = cv2.dilate((line & (columns > left) & (columns < right)).astype(np.uint8), np.ones((5, 5), np.uint8))
        planes["shade"] = cv2.inpaint(light, line, 7, cv2.INPAINT_TELEA)
    left, right, top = BELOW_ARMPITS
    scraps = (planes["part"] == 2) & (rows > top) & (columns > left) & (columns < right)
    near = distance_transform_edt((planes["part"] != 1) | (alpha < 0.9), return_indices=True)[1]
    for name in ("u", "v", "part"):
        planes[name] = np.where(scraps, planes[name][near[0], near[1]], planes[name])
    for name in ("u", "v", "part", "shade"):
        plane = np.where(out > 0.004, planes[name], 0)
        cv2.imwrite(f"{folder}/{name}.png", plane, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    cv2.imwrite(f"{folder}/alpha.png", (out * 255).round().astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    for folder in sys.argv[1:]:
        tidy(folder)
