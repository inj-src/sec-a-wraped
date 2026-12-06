# /// script
# requires-python = ">=3.11"
# dependencies = ["opencv-python-headless", "numpy"]
# ///
"""Intro slide background: the group artwork's two grainy spheres, redrawn without the "CSE" text.

Patching the letters out of the artwork smeared the sphere edges, so this redraws the scene: the
same two lit spheres and corner halos in colours sampled from the artwork, then grain matched to the
artwork's (measured from a flat patch of it: strength and colour spread).
"""
import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
art = cv2.imread(os.path.join(ROOT, "data", "media", "group_art.png")).astype(np.float32)
W, H = 720, 1284
art = cv2.resize(art, (W, H), interpolation=cv2.INTER_AREA)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def sample(x, y, r=14):  # mean BGR around a point of the artwork
    return art[int(y) - r:int(y) + r, int(x) - r:int(x) + r].reshape(-1, 3).mean(0)


def halo(cx, cy, sigma, color, k):
    d2 = (xx - cx) ** 2 + (yy - cy) ** 2
    return np.exp(-d2 / (2 * sigma ** 2))[..., None] * color * k


def sphere(cx, cy, r, light, color):
    dx, dy = (xx - cx) / r, (yy - cy) / r
    d = np.sqrt(dx ** 2 + dy ** 2)
    lit = np.clip((dx * light[0] + dy * light[1] + 0.55) / 1.4, 0, 1) ** 1.25
    shade = (0.04 + 0.96 * lit)[..., None] * color
    edge = np.clip((1 - d) * r / 1.5, 0, 1)[..., None]  # antialiased rim
    return shade, edge


green = sample(110, 330) * 1.3   # lit side of the green sphere
purple = sample(640, 990) * 1.3  # lit side of the purple sphere
img = np.zeros((H, W, 3), np.float32) + 4
img += halo(-30, 90, 170, green, 0.42) + halo(750, 1230, 190, purple, 0.5)
gs, ge = sphere(250, 525, 302, (-0.62, -0.78), green)
ps, pe = sphere(468, 772, 300, (0.62, 0.78), purple)
img = img * (1 - pe) + ps * pe      # purple behind,
img = img * (1 - ge) + gs * ge      # green in front (as in the artwork)

# grain: the artwork's high-frequency detail on a flat patch tells its strength and colour spread
hp = art - cv2.GaussianBlur(art, (0, 0), 2.5)
patch = hp[880:1040, 330:490].reshape(-1, 3)
lum_patch = cv2.cvtColor(np.clip(art[880:1040, 330:490], 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).mean()
rng = np.random.default_rng(23)
mono = rng.normal(0, 1, (H, W, 1)).astype(np.float32)
chroma = rng.normal(0, 1, (H, W, 3)).astype(np.float32)
noise = mono * patch.std() * 0.8 + chroma * patch.std(0) * 0.45
lum = cv2.cvtColor(np.clip(img, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)[..., None]
img = img + noise * np.clip(lum / lum_patch, 0.08, 1.3)

# WebP: about 40% lighter than the old q88 JPEG for the same grain
dst = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "site", "public", "intro-bg.webp")
cv2.imwrite(dst, np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
print(dst)
