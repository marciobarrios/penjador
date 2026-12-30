"""Takes the short placket out of the light of `photo-long`: the shirts that use it have a plain V below the collar.

    python placket.py ../data/photo-long

Run it once, after `pack.py`. A narrow band along the opening stays; the rest becomes the cloth around it.
"""

import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt

TOP, LEFT, RIGHT, BOTTOM = 500, 900, 1130, 690  # around the placket, in pixels of the template
BAND = 17  # pixels
LEAVES = (950, 1119, 492, 0.6)  # where both leaves of the collar end inside, how high, and how their lower edges fall
CREASE = [(915, 522), (972, 616)]  # what is left of the stitches beside it
SEAMS = 16  # pixels around the placket that show its stitches


def main(folder):
    shade = cv2.imread(f"{folder}/shade.png", -1)
    part = cv2.imread(f"{folder}/part.png", -1)
    rows, columns = np.mgrid[: part.shape[0], : part.shape[1]]
    here = (rows > TOP) & (rows < BOTTOM) & (columns > LEFT) & (columns < RIGHT)
    left, right, high, slope = LEAVES
    here &= rows > high + 7 + slope * (np.maximum(left - columns, 0) + np.maximum(columns - right, 0))
    placket = (part == 3) & here
    around = here & (part != 5) & (distance_transform_edt(~placket) < SEAMS)
    gone = around & (distance_transform_edt(part != 5) > BAND)
    crease = cv2.line(np.zeros(part.shape, np.uint8), *CREASE, 1, 24) > 0
    gone |= crease & here & (part != 5) & (distance_transform_edt(part != 5) > BAND)
    known = (~gone & (part == 1)).astype(np.float32)
    light = shade.astype(np.float32)
    calm = cv2.GaussianBlur(light * known, (0, 0), 22) / np.maximum(cv2.GaussianBlur(known, (0, 0), 22), 1e-4)
    # The weave of a plain piece of the chest.
    grain = light - cv2.GaussianBlur(light, (0, 0), 3)
    grain = np.roll(grain, -150, axis=0)
    soft = cv2.GaussianBlur(gone.astype(np.float32), (0, 0), 2.5)
    soft = np.where(part == 5, 0, soft)
    out = light * (1 - soft) + (calm + grain) * soft
    cv2.imwrite(f"{folder}/shade.png", out.round().clip(0, np.iinfo(shade.dtype).max).astype(shade.dtype), [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    for folder in sys.argv[1:]:
        main(folder)
