"""The light of a polo whose neck is buttoned up, from the open one.

    python closed.py ../data/photo-polo-open ../data/3d-polo ...

Writes closed.png beside shade.png: the same light without the folds and shadows of the opening, as if the cloth went on.
"""

import sys

import cv2
import numpy as np
from scipy.sparse import csr_matrix, identity
from scipy.sparse.linalg import spsolve

# Around the opening, below the points of the collar, on a canvas of 1000.
OPENING = {
    "photo-polo": [(436, 231), (458, 221), (561, 225), (590, 233), (592, 262), (566, 300), (530, 321), (480, 321), (455, 290)],
    "3d-polo": [(441, 168), (453, 161), (544, 158), (568, 167), (556, 216), (520, 248), (494, 246), (470, 215)],
}
OPENING["photo-polo-open"] = OPENING["photo-polo"]


def main(folder):
    shade = cv2.imread(f"{folder}/shade.png", -1).astype(np.float64)
    q = shade.shape[1] / 1000
    zone = np.zeros(shade.shape, np.uint8)
    cv2.fillPoly(zone, [(np.array(OPENING[folder.rstrip("/").split("/")[-1]]) * q).astype(np.int32)], 1)
    # Slowly from edge to edge, as a drum skin, on a smaller picture. The edge is read outside the shadow of the collar.
    scale = 4
    size = (shade.shape[1] // scale, shade.shape[0] // scale)
    small = cv2.resize(cv2.GaussianBlur(shade, (0, 0), 3), size, interpolation=cv2.INTER_AREA)
    hole = cv2.resize(zone, size, interpolation=cv2.INTER_NEAREST) > 0
    ys, xs = np.nonzero(hole)
    number = np.full(hole.shape, -1)
    number[ys, xs] = np.arange(len(ys))
    rows, columns, known = [], [], np.zeros(len(ys))
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        beside = number[ys + dy, xs + dx]
        rows += list(np.nonzero(beside >= 0)[0])
        columns += list(beside[beside >= 0])
        known += np.where(beside < 0, small[ys + dy, xs + dx], 0)
    links = csr_matrix((np.ones(len(rows)), (rows, columns)), (len(ys), len(ys)))
    small[ys, xs] = spsolve(4 * identity(len(ys), format="csr") - links, known)
    smooth = cv2.resize(small, shade.shape[::-1], interpolation=cv2.INTER_CUBIC)
    # The grain of the cloth, taken from the chest just below.
    grain = shade - cv2.GaussianBlur(shade, (0, 0), 4)
    grain = np.roll(grain, -int(130 * q), axis=0)
    weight = cv2.GaussianBlur(zone.astype(np.float64), (0, 0), 1.5)
    closed = shade * (1 - weight) + (smooth + grain) * weight
    cv2.imwrite(f"{folder}/closed.png", closed.round().clip(0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    for one in sys.argv[1:]:
        main(one)
