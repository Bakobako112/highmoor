"""Paints the seamless ground and rock textures. python3 tools/textures.py public/textures"""
import sys, os
import numpy as np
from PIL import Image
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); N = 1024
yy, xx = np.mgrid[0:N, 0:N] / N

def fbm(start, octaves, seed, gain=0.52, ridged=False):
    r = np.random.default_rng(seed); out = 0; amp = 1; total = 0
    for o in range(octaves):
        n = start * 2 ** o
        if n > N: break
        a = r.random((n, n)); u, v = xx * n, yy * n; i, j = v.astype(int), u.astype(int); fu, fv = u - j, v - i
        fu, fv = fu ** 3 * (fu * (fu * 6 - 15) + 10), fv ** 3 * (fv * (fv * 6 - 15) + 10)
        k = lambda di, dj: a[(i + di) % n, (j + dj) % n]
        s = (k(0, 0) * (1 - fu) + k(0, 1) * fu) * (1 - fv) + (k(1, 0) * (1 - fu) + k(1, 1) * fu) * fv
        if ridged: s = 1 - np.abs(s * 2 - 1)
        out = out + s * amp; total += amp; amp *= gain
    return out / total

def cells(n, seed, wobble=0.0):
    """Distance to the nearest and second nearest pebble, and which pebble it is."""
    r = np.random.default_rng(seed); px, py, tone = r.random((n, n)), r.random((n, n)), r.random((n, n))
    u = xx * n + (fbm(6, 4, seed + 1) - 0.5) * wobble; v = yy * n + (fbm(6, 4, seed + 2) - 0.5) * wobble; i, j = np.floor(v).astype(int), np.floor(u).astype(int)
    a = np.full((N, N), 9.0); b = a.copy(); who = np.zeros((N, N))
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            ii, jj = (i + di) % n, (j + dj) % n; d = np.hypot(j + dj + px[ii, jj] - u, i + di + py[ii, jj] - v)
            near = d < a; b = np.where(near, a, np.minimum(b, d)); who = np.where(near, tone[ii, jj], who); a = np.where(near, d, a)
    return a, b, who

def save(name, colour, height, strength, quality=84):
    Image.fromarray(np.clip(colour, 0, 255).astype("uint8")).save(f"{OUT}/{name}.webp", quality=quality, method=6)
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(height)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype("uint8")).save(f"{OUT}/{name}_n.webp", quality=quality, method=6)
mix = lambda a, b, t: np.array(a, float) * (1 - t[..., None]) + np.array(b, float) * t[..., None]
step = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))

# weathered granite: broad stains, cracks, grit and lichen
a, b, who = cells(3, 3, 0.9); crack = (1 - step(0.0, 0.035, b - a)) * step(0.35, 0.6, fbm(5, 4, 77)); broad, grit = fbm(4, 7, 1), fbm(64, 4, 2, 0.8); ridge = fbm(5, 7, 5, 0.55, True)
pits = 1 - step(0.0, 0.3, cells(60, 8)[0]); h = broad * 0.7 + ridge * 0.85 + fbm(24, 5, 6, 0.6, True) * 0.3 + grit * 0.2 - crack * 0.12 - pits * 0.12
c = mix((104, 101, 104), (150, 144, 138), step(0.3, 0.7, broad)); c = c * (0.72 + 0.5 * ridge[..., None]) * (0.86 + 0.28 * grit[..., None])
lichen = step(0.6, 0.68, fbm(9, 6, 8)) * step(0.35, 0.6, fbm(40, 3, 9)); c = mix((0, 0, 0), (1, 1, 1), lichen) * [150, 152, 112] * 0.0 + c * (1 - lichen[..., None] * 0.55) + np.array([168, 166, 122]) * lichen[..., None] * 0.55
rust = step(0.6, 0.75, fbm(3, 5, 12)); c = c * (1 - rust[..., None] * 0.35) + np.array([128, 96, 70]) * rust[..., None] * 0.35
save("rock", c * (1 - crack[..., None] * 0.3) * (1 - pits[..., None] * 0.18), h, 7)

# trodden road: packed earth with pebbles pressed in
soil, fine = fbm(5, 8, 21), fbm(90, 3, 22, 0.8)
h = soil * 0.45 + fine * 0.1; c = mix((92, 72, 54), (146, 121, 93), step(0.3, 0.72, soil)) * (0.8 + 0.4 * fine[..., None])
for n, seed, size, chance in ((22, 31, 0.36, 0.3), (46, 32, 0.38, 0.4), (90, 33, 0.4, 0.35)):
    a, b, who = cells(n, seed, 0.6); r = size * (0.5 + who * 0.5); on = (who * 7.7 % 1 < chance) * step(0, 0.16, r - a); dome = np.sqrt(np.clip(1 - (a / r) ** 2, 0, 1)) * on
    c = c * (1 - on[..., None]) + mix((104, 98, 94), (172, 160, 142), who * 3.1 % 1) * (0.72 + 0.35 * dome[..., None] + 0.2 * (fine[..., None] - 0.5)) * on[..., None]; h = h + dome * 5.5 / n
save("road", c, h, 9)

# turf: matted grass, moss and dead stalks
h = np.zeros((N, N)); c = mix((38, 41, 22), (74, 80, 38), fbm(6, 7, 41)); r = np.random.default_rng(5)
for k in range(15000):
    x, y, ang, length = r.random() * N, r.random() * N, r.random() * 6.283, r.uniform(16, 52); t = np.linspace(0, 1, int(length * 1.3)); bend = r.uniform(-0.9, 0.9)
    px = (x + np.cos(ang + bend * t) * t * length).astype(int) % N; py = (y + np.sin(ang + bend * t) * t * length).astype(int) % N
    tone = np.array([(96, 108, 46), (122, 122, 62), (146, 130, 82), (72, 88, 38), (110, 96, 60)][int(r.random() ** 1.4 * 5)]) * r.uniform(0.55, 1.12); lift = k / 15000
    for ox in (0, 1): c[py, (px + ox) % N] = tone * (0.6 + 0.45 * t[:, None]) * (0.92 if ox else 1.05); h[py, (px + ox) % N] = lift * 0.7 + 0.3 * np.sin(t * np.pi)
save("turf", c * (0.86 + 0.28 * fbm(5, 5, 44)[..., None]), h * 0.7 + fbm(8, 6, 45) * 0.5, 1.7, 80)
