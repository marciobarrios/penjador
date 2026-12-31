"""Makes the high round neck that stands up, the cut `mock`, out of the round one.

    python mock.py ../data/photo-crew ../data/photo-mock
    python mock.py ../data/3d-crew ../data/3d-mock

Run it once, after everything else has been run on `crew`. Only the neck is new: a plain band, neither ribbed nor
gathered, that goes up from the seam to its free edge and shows the inside of its back. It covers all of the old collar.
"""

import os
import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter

BODY, COLLAR, INSIDE = 1, 3, 5
# In thousandths of the width of the picture. The seam: its middle, half its width, the height of its ends and of its
# lowest point. The mouth: half its width, the height of its corners, how much its back edge hangs, the lowest point of
# its front edge and how tall the back of the collar is inside. The slopes follow the shoulders.
NECKS = {
    "photo": dict(x=499, seam=(107, 134, 246), slope=0.0, mouth=(70, 100, 10, 180), lean=0.0, back=51),
    "3d": dict(x=500, seam=(97, 93, 171), slope=-0.075, mouth=(66, 62, 8, 122), lean=-0.03, back=45),
}
BOW = 0.1  # how much the sides of the band curve in on their way up
WALES = 74  # columns of the knit across the front
SHADOW = 0.14  # of the band on the shirt, just below the seam


def curve(x, half, top, bottom, power):
    """The lower half of a rounded oval, as the row at each column."""
    share = np.clip(np.abs(x) / half, 0, 1)
    return top + (bottom - top) * (1 - share**power) ** (1 / power)


def signed(mask):
    """Pixels from the edge, more than nothing inside."""
    return distance_transform_edt(mask) - distance_transform_edt(~mask)


def noise(shape, across, along, seed):
    grain = gaussian_filter(np.random.default_rng(seed).standard_normal(shape), (along, across))
    return grain / grain.std()


def main(source, out):
    planes = {name: cv2.imread(f"{source}/{name}.png", -1) for name in ("u", "v", "part", "shade", "alpha")}
    neck = NECKS["3d" if "3d" in os.path.basename(source) else "photo"]
    height, width = planes["part"].shape
    q = width / 1000
    fine = 4  # times the pixels, so that the outline is smooth
    rows, columns = (np.mgrid[: int(300 * q) * fine, : width * fine] + 0.5) / fine / q
    x = columns - neck["x"]
    half, ends, low = neck["seam"]
    opening, corner, hang, front_low = neck["mouth"]
    seam = curve(x, half, ends, low, 2.15) + neck["slope"] * x
    front = curve(x, opening, corner, front_low, 2.3) + neck["lean"] * x
    top = corner + hang * (1 - (x / opening) ** 2) + neck["lean"] * x
    # The sides: from the ends of the seam up to the corners of the mouth.
    seam_end, corner_y = ends + neck["slope"] * x, corner + neck["lean"] * x
    up = np.clip((seam_end - rows) / (seam_end - corner_y), 0, 1)
    side = half + (opening + 1.5 - half) * (up + BOW * 4 * up * (1 - up))
    inner = (np.abs(x) < opening) & (rows > top) & (rows < front)
    whole = (np.abs(x) < side) & (rows < seam) & (rows > np.where(np.abs(x) < opening, top, corner_y))
    rim = cv2.GaussianBlur(whole.astype(np.float32), (0, 0), 3.6 * q * fine)  # rounds the corners
    whole = (whole & (rim > 0.4)) | (whole & (rows > corner_y + 12))

    def small(plane):
        return cv2.resize(plane.astype(np.float32), None, fx=1 / fine, fy=1 / fine, interpolation=cv2.INTER_AREA)

    cover = small(whole)
    full = np.zeros((height, width), np.float32)
    full[: cover.shape[0]] = cover
    new = full > 0.5
    pad = lambda plane: np.pad(small(plane), ((0, height - cover.shape[0]), (0, 0)))
    mouth = (pad(inner) > 0.5) & new
    y, col = np.mgrid[:height, :width]
    y, xs = (y + 0.5) / q, (col + 0.5) / q - neck["x"]
    front, top, seam = pad(front), pad(top), pad(seam)
    # The inside of the shirt is what the back of the collar does not reach; a line of it always follows the front edge.
    back = top + neck["back"] - 5 * (xs / opening) ** 2
    inside = mouth & ((y > back) | (y > front - 1.1))
    stand = mouth & ~inside
    band = new & ~mouth
    old = np.isin(planes["part"], (COLLAR, INSIDE))
    left = old & ~(full > 0.02)
    print(out, "pixels of the old neck still seen:", int(left.sum()))

    to_seam = distance_transform_edt(~((planes["part"] == BODY) & ~(full > 0.5) & (y > ends - 12))) / q
    to_edge = distance_transform_edt(~mouth) / q
    share = to_seam / np.maximum(to_seam + to_edge, 1e-6)
    across = xs / half
    grain = noise((height, width), 0.6 * q, 0.8 * q, 1) * 0.004 + noise((height, width), 9 * q, 12 * q, 2) * 0.008
    # The fine columns of the knit, closer together at the free edge than at the seam.
    wales = np.where(mouth, xs / opening, xs / (half * (1 - share) + opening * share))
    grain += 0.012 * np.sin(wales * WALES * np.pi)
    lit = 1.0 - 0.1 * np.abs(across) ** 3 - 0.03 * across + grain
    lit -= 0.16 * np.exp(-to_seam / 1.3) + 0.05 * np.exp(-to_seam / 6)  # it sinks into the seam
    lit += 0.035 * np.exp(-(((to_edge - 3) / 2.2) ** 2)) - 0.07 * np.exp(-to_edge / 0.9)  # the fold at its free edge
    outline = distance_transform_edt(new) / q
    lit -= 0.1 * np.exp(-outline / 1.6) * (np.abs(xs) > opening - 2)  # the sides turn away
    deep = np.clip((y - top) / np.maximum(front - top, 1), 0, 1)
    behind = 1.0 - 0.1 * deep - 0.09 * np.abs(xs / opening) ** 3 + grain - 0.06 * np.exp(-(y - top) / 1.0)
    behind -= 0.1 * np.exp(-np.maximum(back - y, 0) / 1.2)
    under = 0.88 - 0.1 * np.exp(-np.maximum(y - back, 0) / 2) - 0.14 * np.exp(-np.maximum(front - y, 0) / 1.6) + grain
    shade = planes["shade"].astype(np.float32)
    chest = (planes["part"] == BODY) & (np.abs(xs) < half) & (y > low + 10) & (y < low + 90)
    light = np.percentile(shade[chest], 75)
    cloth = (planes["part"] == BODY) & ~new
    from_seam = distance_transform_edt(~new) / q
    shade = np.where(cloth & (y > ends - 12), shade * (1 - SHADOW * np.exp(-from_seam / 3)), shade)
    for zone, value in ((band, lit), (stand, behind), (inside, under)):
        shade = np.where(zone, value * light, shade)

    # Where the band goes past the old outline its edge is new; elsewhere the shirt is behind it.
    alpha = np.maximum(planes["alpha"], (full * 255).round()).astype(np.uint8)
    fringe = (full > 0) & ~new & (planes["alpha"] < 128)
    near = distance_transform_edt(~new, return_indices=True)[1]
    part = np.where(band, COLLAR, np.where(stand, COLLAR, np.where(inside, INSIDE, planes["part"])))
    v = np.where(band, share * 20000, np.where(mouth, 0, planes["v"]))
    u = np.where(new, 0, planes["u"])
    result = {"u": u, "v": v, "part": part, "shade": shade}
    for name, plane in result.items():
        plane = np.where(fringe, plane[near[0], near[1]], plane)
        result[name] = plane.round().clip(0, 65535 if name in "uv" else 255).astype(planes[name].dtype)
    os.makedirs(out, exist_ok=True)
    for name, plane in (result | {"alpha": alpha}).items():
        cv2.imwrite(f"{out}/{name}.png", plane, [cv2.IMWRITE_PNG_COMPRESSION, 9])


if __name__ == "__main__":
    main(*sys.argv[1:3])
