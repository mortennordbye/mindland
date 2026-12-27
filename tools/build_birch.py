"""Paint the bark of a birch: assets/garden/bark_birch_d.webp (colour) and bark_birch_n.webp (bumps). White, with thin dark lines round the trunk and rough black scars.

    blender -b --python tools/build_birch.py

All of it is made here, there are no scans. It repeats on all sides.
"""

import pathlib, subprocess, tempfile

import bpy
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
N = 512
R = np.random.default_rng(7)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)


def soft(nx, ny):
    """Noise that repeats, with nx x ny points, 0 to 1."""
    g = R.random((ny, nx)).astype(np.float32)
    x, y = X / N * nx, Y / N * ny
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    f, h = x - i, y - j
    f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
    a = lambda p, q: g[(j + q) % ny, (i + p) % nx]
    return (a(0, 0) * (1 - f) + a(1, 0) * f) * (1 - h) + (a(0, 1) * (1 - f) + a(1, 1) * f) * h


def gap(a, b):
    d = np.abs(a - b)
    return np.minimum(d, N - d)


tone = 0.45 * soft(3, 24) + 0.3 * soft(6, 90) + 0.25 * soft(12, 12)
col = np.stack([0.84 + 0.12 * tone, 0.81 + 0.13 * tone, 0.75 + 0.15 * tone], -1)
warm = np.clip((soft(4, 40) - 0.62) * 3, 0, 1)[..., None]
col = col * (1 - 0.45 * warm) + np.array([0.80, 0.63, 0.50]) * 0.45 * warm
high = 0.6 * tone
# the thin dark lines round the trunk
rough = soft(60, 120)
for _ in range(150):
    x, y, w, h = R.random() * N, R.random() * N, R.uniform(8, 52), R.uniform(0.8, 2.3)
    d = (gap(X, x) / w) ** 2 + (gap(Y + 1.6 * np.sin(X * 0.09 + x), y) / h) ** 2
    m = np.clip(1.35 - d, 0, 1)[..., None] * R.uniform(0.45, 0.85)
    col = col * (1 - m) + np.array([0.20, 0.155, 0.13]) * m
    high -= 0.25 * m[..., 0]
# the black scars, where a branch was: an arch over a dark eye
for _ in range(8):
    x, y, w = R.random() * N, R.random() * N, R.uniform(26, 48)
    dx, dy = (X - x + N / 2) % N - N / 2, (Y - y + N / 2) % N - N / 2
    arch = np.abs(dy + 0.012 * dx * dx * 40 / w - 0.1 * w + 9 * (rough - 0.5)) / (0.20 * w * np.clip(1 - np.abs(dx) / w, 0.02, 1))
    eye = np.sqrt((dx / (0.42 * w)) ** 2 + ((dy - 0.28 * w) / (0.24 * w)) ** 2) + 1.1 * (rough - 0.5)
    m = np.maximum(np.clip(1.5 - arch, 0, 1) * (np.abs(dx) < w), np.clip((1.05 - eye) * 3, 0, 1))[..., None] * 0.93
    col = col * (1 - m) + (np.array([0.10, 0.082, 0.07]) * (0.7 + 0.9 * rough[..., None])) * m
    high = high * (1 - m[..., 0]) + (0.75 + 0.6 * (rough - 0.5)) * m[..., 0]
gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * 2.2
gy = (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * 2.2
n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
for what, px, q in (("d", col, 78), ("n", n * 0.5 + 0.5, 70)):
    out = pathlib.Path(tempfile.mkdtemp()) / f"{what}.png"
    im = bpy.data.images.new(what, N, N, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(np.dstack([np.clip(px, 0, 1), np.ones((N, N))])[::-1].astype(np.float32).ravel())
    im.filepath_raw, im.file_format = str(out), "PNG"
    im.save()
    subprocess.run(["cwebp", "-quiet", "-q", str(q), str(out), "-o", str(ROOT / f"assets/garden/bark_birch_{what}.webp")], check=True)
print("DONE")
