"""Tayra: a void buffalo. Fur on her head, cracked hide, stone plates and horns that end in crystal.

python3 tools/buffalo.py out.glb      z is forward, y is up, sizes are in metres
"""
import json, struct, sys
import numpy as np
from sculpt import Beast, bend, unit

rng = np.random.default_rng(11); tau = 2 * np.pi; A = lambda *a: np.array(a, float); rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1)); mix = lambda c, k, d: c * (1 - np.clip(k, 0, 1)[..., None]) + np.asarray(d) * np.clip(k, 0, 1)[..., None]
def noise(p, scale, seed):
    q = p * scale; i = np.floor(q); f = q - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): h = np.sin((i[:, 0] + dx) * 127.1 + (i[:, 1] + dy) * 311.7 + (i[:, 2] + dz) * 74.7 + seed) * 43758.5453; out = out + (h - np.floor(h)) * np.where(dx, f[:, 0], 1 - f[:, 0]) * np.where(dy, f[:, 1], 1 - f[:, 1]) * np.where(dz, f[:, 2], 1 - f[:, 2])
    return out

# bones

b = Beast("tayra").bone("hips", (0, 1.15, -0.85)).bone("spine", (0, 1.22, -0.35), "hips").bone("chest", (0, 1.25, 0.25), "spine").bone("neck", (0, 1.3, 0.72), "chest").bone("head", (0, 1.2, 1.12), "neck").bone("jaw", (0, 1.0, 1.25), "head")
b.bone("tail1", (0, 1.32, -1.2), "hips").bone("tail2", (0, 1.12, -1.42), "tail1").bone("tail3", (0, 0.82, -1.52), "tail2")
for s, side in ((1, "Left"), (-1, "Right")):
    b.bone(f"arm{side}", (0.36 * s, 1.15, 0.46), "chest").bone(f"fore{side}", (0.42 * s, 0.7, 0.42), f"arm{side}").bone(f"paw{side}", (0.42 * s, 0.27, 0.5), f"fore{side}")
    b.bone(f"thigh{side}", (0.28 * s, 1.15, -0.85), "hips").bone(f"shin{side}", (0.37 * s, 0.74, -0.7), f"thigh{side}").bone(f"hock{side}", (0.37 * s, 0.48, -1.0), f"shin{side}").bone(f"toes{side}", (0.37 * s, 0.15, -0.94), f"hock{side}").bone(f"ear{side}", (0.2 * s, 1.26, 1.1), "head")

# body. 0 = trunk and legs, 1 = head

b.limb("chest", (0, 1.18, 0.5), (0, 1.24, 0.05), 0.5, 0.5, flat=(1.0, 0.92, 1)).limb("chest", (0, 1.58, 0.36), (0, 1.48, -0.12), 0.3, 0.27).limb("chest", (0, 0.92, 0.62), (0, 0.9, 0.2), 0.27, 0.3).limb("spine", (0, 1.1, 0.02), (0, 1.13, -0.55), 0.46, 0.4).limb("hips", (0, 1.18, -0.6), (0, 1.14, -0.95), 0.38, 0.34)
b.limb("neck", (0, 1.4, 0.62), (0, 1.27, 1.0), 0.38, 0.29).limb("neck", (0, 1.06, 0.72), (0, 1.06, 1.05), 0.28, 0.22)
b.both("arm", (0.33, 1.22, 0.42), (0.42, 0.74, 0.42), 0.25, 0.17).both("fore", (0.42, 0.72, 0.42), (0.42, 0.3, 0.49), 0.15, 0.105).both("paw", (0.42, 0.3, 0.49), (0.42, 0.15, 0.51), 0.11, 0.115)
b.both("thigh", (0.24, 1.14, -0.84), (0.36, 0.78, -0.7), 0.28, 0.17).both("shin", (0.37, 0.75, -0.7), (0.37, 0.5, -0.98), 0.15, 0.1).both("hock", (0.37, 0.5, -0.99), (0.37, 0.17, -0.94), 0.098, 0.1)
b.limb("tail1", (0, 1.3, -1.12), (0, 1.12, -1.42), 0.06, 0.042).limb("tail2", (0, 1.12, -1.42), (0, 0.84, -1.52), 0.04, 0.032).limb("tail3", (0, 0.84, -1.52), (0, 0.66, -1.53), 0.05, 0.075).limb("tail3", (0, 0.66, -1.53), (0, 0.4, -1.5), 0.075, 0.012)
hd = lambda bone, a, c, r1, r2: b.limb(bone, a, c, r1, r2, 1)
hd("head", (0, 1.25, 1.1), (0, 1.14, 1.36), 0.215, 0.185); hd("head", (0, 1.05, 1.4), (0, 0.93, 1.66), 0.155, 0.118); hd("head", (-0.058, 0.905, 1.69), (0.058, 0.905, 1.69), 0.096, 0.096); hd("jaw", (0, 0.98, 1.28), (0, 0.8, 1.61), 0.13, 0.08)
for s in (1, -1): hd("head", (0.1 * s, 1.24, 1.38), (0.185 * s, 1.2, 1.28), 0.062, 0.07); hd("head", (0.12 * s, 1.03, 1.3), (0.09 * s, 0.98, 1.5), 0.115, 0.08); hd("head", (0.16 * s, 1.34, 1.12), (0.24 * s, 1.35, 1.1), 0.13, 0.12)
for x, z, l in ((0, 1.6, 0.34), (0.055, 1.54, 0.27), (-0.055, 1.54, 0.27), (0.03, 1.66, 0.22), (-0.035, 1.47, 0.24), (0.09, 1.42, 0.2), (-0.09, 1.42, 0.2)): hd("jaw", (x, 0.77, z), (x * 1.4, 0.77 - l, z - 0.04), 0.062, 0.008)
b.sculpt(0.026, {0: 0.045, 1: 0.016}, 1.0)
P, N = b.p.astype(float), b.n.astype(float); x, y, z = P.T; ax = np.abs(x)
eye = A(0.15, 1.125, 1.45); near_eye = np.linalg.norm(np.stack([ax, y, z], 1) - eye, axis=1)
muzzle = ramp(z + 0.5 * (0.93 - y), 1.67, 1.72) * (y > 0.79); face = ramp(z - 0.35 * (y - 1.1), 1.02, 1.14)
mane = ramp(z + 0.3 * (y - 1.3), 0.8, 0.98) * (y > 0.62)            # neck and head
beard = (y < 0.8) * (z > 1.3); tuft = (y < 0.9) * (z < -1.4); sock = np.maximum((y < 0.36) * (z > 0), (y < 0.36) * (z < 0) * (z > -1.3)) * ramp(-y, -0.38, -0.3)
long_ = mane * (0.08 + 0.05 * ramp(y, 1.35, 1.6) + 0.06 * ramp(-y, -1.05, -0.8)); long_ = np.where(face > 0.5, 0.03 + 0.07 * ramp(ax, 0.1, 0.2) + 0.12 * ramp(y, 1.38, 1.46), long_); long_ = np.where(beard, 0.13, long_) * (1 - muzzle); long_ = np.maximum(long_, tuft * 0.16); long_ = np.maximum(long_, sock * 0.11 * ramp(y, 0.12, 0.2)); long_ *= ramp(near_eye, 0.045, 0.1)
grain = noise(P, 9, 2) * 0.6 + noise(P, 24, 5) * 0.4
fur_c = mix(np.tile(rgb("#5a4032"), (len(P), 1)), ramp(grain, 0.3, 0.7), rgb("#2a1d1b")); fur_c = mix(fur_c, ramp(z, 1.35, 1.6) * (ax < 0.12) * 0.6, rgb("#6d5850")); fur_c = mix(fur_c, ramp(-near_eye, -0.14, -0.05), rgb("#150f16")); fur_c = mix(fur_c, (tuft | (sock > 0.3)) * 0.35, rgb("#1e1418"))
hide_c = mix(np.tile(rgb("#4a3f66"), (len(P), 1)), ramp(grain, 0.3, 0.8), rgb("#2a2244")); hide_c = mix(hide_c, ramp(-y, -0.95, -0.7) * 0.35, rgb("#15101f")); hide_c = mix(hide_c, muzzle, mix(np.tile(rgb("#4b4254"), (len(P), 1)), ramp(grain, 0.3, 0.7), rgb("#2c2535")))
flow = np.stack([x * 0.5, np.full_like(x, -0.55), -0.8 * np.ones_like(x)], 1); flow[beard | tuft] = (0, -1, 0); flow[sock > 0.3] = (0, -1, 0.1); flow[(y > 1.38) & (z > 1.0)] = (0, 0.75, -0.6)
furry = long_ > 0.012; tri = b.f; hairy = furry[tri].any(1)

parts = []  # name, points, normals, triangles, weights, colour, fur
W = np.zeros((len(P), len(b.bones))); W[:, :b.w.shape[1]] = b.w
def take(f): ids, back = np.unique(f, return_inverse=True); return ids, back.reshape(f.shape)
for name, f, c in (("fur", tri[hairy], fur_c), ("hide", tri[~hairy], hide_c)): ids, g = take(f); al = unit(flow[ids]); al = al - N[ids] * (al * N[ids]).sum(1, keepdims=True); parts.append((name, P[ids], N[ids], g, W[ids], np.where(name == "fur", mix(hide_c, ramp(long_, 0.0, 0.03), c), c)[ids] if name == "fur" else c[ids], np.concatenate([al * 0.98, np.clip(long_[ids] / 0.1 / 2.2, 0, 1)[:, None]], 1) if name == "fur" else None))
one = lambda *names: (lambda v: v / v.sum())(np.array([names.count(q[0]) for q in b.bones], float))
def rigid(name, chunks, colour):
    """Many small pieces with sharp edges, each stuck to its bones."""
    p, w = np.concatenate([c[0][c[1]].reshape(-1, 3) for c in chunks]), np.concatenate([np.tile(c[2], (len(c[1]) * 3, 1)) for c in chunks]); t = p.reshape(-1, 3, 3); n = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); col = np.concatenate([np.tile(rgb(colour) * c[3], (len(c[1]) * 3, 1)) for c in chunks]); parts.append((name, p, np.repeat(n, 3, 0), np.arange(len(p)).reshape(-1, 3), w, np.clip(col, 0, 1), None))

# stone. a shard is a flat, broken wedge

def shard(at, way, out, wide, long_, thick, bones, tip=0.0, seed=0):
    r = np.random.default_rng(seed); way, out = unit(A(*way)), A(*out); out = unit(out - way * (out @ way)); side = np.cross(way, out); k = 7; an = np.arange(k) / k * tau + r.uniform(-0.18, 0.18, k); rings = []
    for t, w, h, lift in ((-0.12, 0.62, 0.6, 0.0), (0.18, 1.0, 1.0, 0.1), (0.55, 0.82, 0.9, 0.2), (0.82, 0.42, 0.55, 0.35)): j = r.uniform(0.86, 1.14, k); rings.append(A(*at) + way * long_ * t + out * thick * lift * (1 + tip) + (np.outer(np.cos(an) * j * wide / 2 * w, side) + np.outer(np.sin(an) * j * thick / 2 * h, out)))
    p = np.concatenate(rings + [[A(*at) + way * long_ * 1.04 + out * (tip * long_ * 0.3 + thick * 0.2)], [A(*at) - way * long_ * 0.12]]); f = [[i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k] for i in range(3) for j in range(k)] + [[i * k + j, (i + 1) * k + (j + 1) % k, (i + 1) * k + j] for i in range(3) for j in range(k)] + [[3 * k + j, 3 * k + (j + 1) % k, 4 * k] for j in range(k)] + [[(j + 1) % k, j, 4 * k + 1] for j in range(k)]
    f = np.array(f); c = p.mean(0); t = p[f]; bad = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * (t.mean(1) - c)).sum(1) < 0; f[bad] = f[bad][:, ::-1]; return p, f, bones, r.uniform(0.82, 1.12)
def skin_at(guess): k = np.argmin(((P - A(*guess)) ** 2).sum(1)); return P[k], N[k]
stone = []; n_ = 0
def scale(guess, way, wide, long_, thick, bones, tip=0.12, lift=0.0):
    global n_
    p, n = skin_at(guess); n_ += 1; stone.append(shard(p + n * (thick * 0.25 + lift), way, n, wide, long_, thick, bones, tip, n_))
CH, SP, HI = one("chest"), one("chest", "spine"), one("hips", "spine")
# the crest on her back
for z0, h, w, bn in ((0.72, 0.3, 0.2, one("neck", "chest")), (0.52, 0.42, 0.26, CH), (0.28, 0.52, 0.3, CH), (0.02, 0.5, 0.3, CH), (-0.24, 0.4, 0.27, SP), (-0.48, 0.32, 0.24, one("spine")), (-0.7, 0.26, 0.21, HI), (-0.92, 0.2, 0.18, one("hips"))):
    p, n = skin_at((0, 2.2, z0)); n_ += 1; stone.append(shard(p - [0, 0.07, 0], (0, 1, -0.5), (0, 0.4, 1), w, h, w * 0.62, bn, 0.05, n_))
for s, side in ((1, "Left"), (-1, "Right")):
    ar, fo, th, sh, hk = one(f"arm{side}", "chest", "chest"), one(f"fore{side}"), one(f"thigh{side}", "hips"), one(f"shin{side}"), one(f"hock{side}")
    # next to the crest, leaning outwards
    for z0, h, w, bn in ((0.44, 0.3, 0.24, CH), (0.16, 0.36, 0.27, CH), (-0.12, 0.3, 0.25, CH), (-0.38, 0.23, 0.21, SP), (-0.62, 0.2, 0.2, HI)):
        p, n = skin_at((0.34 * s, 1.95, z0)); n_ += 1; stone.append(shard(p - n * 0.05, (0.62 * s, 0.85, -0.5), (0.5 * s, 0.3, 0.8), w, h, w * 0.6, bn, 0.05, n_))
    # shoulder: three rows, the upper ones over the lower ones
    for z0, y0, w, l, t in ((0.62, 0.98, 0.27, 0.32, 0.1), (0.36, 0.94, 0.3, 0.36, 0.11), (0.1, 0.99, 0.27, 0.32, 0.1), (0.66, 1.18, 0.3, 0.36, 0.12), (0.38, 1.18, 0.35, 0.42, 0.14), (0.08, 1.2, 0.3, 0.38, 0.12), (0.54, 1.42, 0.33, 0.4, 0.14), (0.22, 1.45, 0.36, 0.44, 0.15), (-0.08, 1.42, 0.28, 0.36, 0.12)): scale((0.8 * s, y0 + 0.14, z0), (0.1 * s, -1, -0.12), w, l, t, ar, 0.16)
    p, n = skin_at((0.6 * s, 1.72, 0.3)); n_ += 2; stone.append(shard(p - n * 0.06, (0.72 * s, 1, -0.12), (0.3 * s, 0, 1), 0.27, 0.62, 0.2, ar, 0.0, n_)); stone.append(shard(skin_at((0.6 * s, 1.6, 0.02))[0] - n * 0.05, (0.85 * s, 0.8, -0.45), (0.3 * s, 0, 1), 0.22, 0.44, 0.16, ar, 0.0, n_ + 40))
    # front legs
    for y0, z0, w, l, t, x0 in ((0.86, 0.62, 0.27, 0.34, 0.12, 0.44), (0.82, 0.42, 0.26, 0.36, 0.12, 0.68), (0.62, 0.62, 0.24, 0.32, 0.11, 0.44), (0.58, 0.46, 0.23, 0.32, 0.11, 0.64), (0.44, 0.64, 0.21, 0.2, 0.1, 0.44), (0.42, 0.5, 0.2, 0.2, 0.09, 0.6)): scale((x0 * s, y0, z0), (0.05 * s, -1, 0.04), w, l, t, fo if y0 < 0.75 else one(f"arm{side}", f"fore{side}"), 0.14)
    p, n = skin_at((0.7 * s, 0.76, 0.36)); n_ += 1; stone.append(shard(p - n * 0.04, (0.8 * s, 0.75, -0.35), (0, 0.2, 1), 0.17, 0.36, 0.12, one(f"arm{side}", f"fore{side}"), 0.0, n_))
    # back legs
    for y0, z0, w, l, t, x0 in ((1.22, -0.78, 0.32, 0.4, 0.13, 0.62), (0.98, -0.66, 0.3, 0.38, 0.13, 0.6), (0.98, -0.94, 0.27, 0.34, 0.11, 0.6), (0.78, -0.66, 0.25, 0.32, 0.11, 0.56)): scale((x0 * s, y0, z0), (0.02 * s, -1, 0.05), w, l, t, th, 0.15)
    for y0, z0, w, l in ((0.62, -0.72, 0.2, 0.26), (0.5, -0.9, 0.18, 0.24)): scale((0.56 * s, y0, z0), (0, -1, -0.35), w, l, 0.09, sh, 0.12)
    p, n = skin_at((0.6 * s, 1.25, -0.86)); n_ += 1; stone.append(shard(p - n * 0.05, (0.75 * s, 0.9, -0.4), (0, 0.2, 1), 0.19, 0.38, 0.14, one("hips", f"thigh{side}"), 0.0, n_))
    # ribs
    for z0, y0 in ((-0.26, 1.28), (-0.46, 1.16), (-0.2, 1.02)): scale((0.7 * s, y0, z0), (0.05 * s, -1, -0.25), 0.22, 0.27, 0.07, one("spine"), 0.08)
# a crown of stone over her eyes
hw = one("head")
for x0, y0, z0, w, l, up in ((0, 1.1, 1.55, 0.13, 0.3, 1.0), (0.075, 1.17, 1.5, 0.13, 0.24, 1.0), (-0.075, 1.17, 1.5, 0.13, 0.24, 1.0), (0.16, 1.24, 1.38, 0.15, 0.2, 0.9), (-0.16, 1.24, 1.38, 0.15, 0.2, 0.9), (0, 1.3, 1.42, 0.19, 0.2, 0.8), (0.11, 1.34, 1.34, 0.17, 0.18, 0.7), (-0.11, 1.34, 1.34, 0.17, 0.18, 0.7), (0.05, 1.42, 1.22, 0.18, 0.18, 0.5), (-0.05, 1.42, 1.22, 0.18, 0.18, 0.5)): scale((x0, y0, z0), (x0 * 1.6, up, -0.75), w, l, 0.07, hw, 0.12, 0.004)
# and a brow that comes down hard on her eyes
for s in (1, -1): n_ += 1; stone.append(shard((0.055 * s, 1.135, 1.565), (1.0 * s, 0.55, -0.62), (0.1 * s, 0.6, 1), 0.08, 0.23, 0.085, hw, 0.05, n_)); scale((0.25 * s, 1.06, 1.36), (0.5 * s, -0.6, -0.1), 0.11, 0.14, 0.045, hw, 0.05)
# her neck is armoured too, all the way up to the crown
for z0, x0, w, l in ((0.98, 0, 0.27, 0.3), (0.94, 0.17, 0.26, 0.3), (0.94, -0.17, 0.26, 0.3), (0.84, 0.31, 0.27, 0.32), (0.84, -0.31, 0.27, 0.32), (0.82, 0, 0.32, 0.34), (0.76, 0.2, 0.3, 0.34), (0.76, -0.2, 0.3, 0.34)): scale((x0 * 1.3, 1.9 - abs(x0), z0), (x0 * 1.2, 0.55, -1), w, l, 0.11, one("neck"), 0.22, 0.01)
rigid("stone", stone, "#7a7fa8")

# horns: old and ringed near the head, crystal at the end

def horn(s):
    ctrl = np.array([(0.13, 1.33, 1.12), (0.36, 1.37, 1.1), (0.6, 1.3, 1.13), (0.8, 1.23, 1.22), (0.94, 1.31, 1.34), (0.97, 1.52, 1.42), (0.9, 1.78, 1.46), (0.8, 2.02, 1.46)]) * [s, 1, 1]; m = len(ctrl); t = np.linspace(0, m - 1.001, 64); i = t.astype(int); f = (t - i)[:, None]; g = lambda k: ctrl[np.clip(i + k, 0, m - 1)]
    path = 0.5 * (2 * g(0) + (g(1) - g(-1)) * f + (2 * g(-1) - 5 * g(0) + 4 * g(1) - g(2)) * f ** 2 + (3 * g(0) - g(-1) - 3 * g(1) + g(2)) * f ** 3); return path, np.interp(np.linspace(0, 1, 64), [0, 0.15, 0.45, 0.7, 0.9, 1], [0.135, 0.13, 0.112, 0.085, 0.04, 0.004])
def along(path, r, sides, twist=0.0, ring=0.0):
    t = unit(np.gradient(path, axis=0)); s_ = unit(np.cross(t, [0.05, 0.1, 1.0])); u_ = np.cross(s_, t); a = np.arange(sides) / sides * tau; k = len(path); rr = r * (1 + ring * np.maximum(0, np.sin(np.arange(k) * 1.55)) ** 2); q = np.concatenate([path[i] + (np.outer(np.cos(a + twist * i), s_[i]) + np.outer(np.sin(a + twist * i), u_[i])) * rr[i] for i in range(k)]); nn = np.concatenate([np.outer(np.cos(a + twist * i), s_[i]) + np.outer(np.sin(a + twist * i), u_[i]) for i in range(k)])
    f = np.array([[i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides] for i in range(k - 1) for j in range(sides)] + [[i * sides + j, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j] for i in range(k - 1) for j in range(sides)]); c = q[f]; ok = (np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]) * nn[f[:, 0]]).sum(1).mean() > 0; return q, nn, f if ok else f[:, ::-1]
crystal, hp, hn, hf, hc = [], [], [], [], []
for s in (1, -1):
    path, r = horn(s); q, nn, f = along(path[:46], r[:46] * np.interp(np.arange(46), [0, 38, 45], [1, 1, 0.8]), 16, 0, 0.11); hf.append(f + sum(len(x) for x in hp)); hp.append(q); hn.append(nn); T = np.repeat(np.linspace(0, 1, 46), 16); g = noise(q, 26, 3) * 0.5 + noise(q * [1, 3, 1], 40, 8) * 0.5; hc.append(mix(mix(np.tile(rgb("#5d564e"), (len(q), 1)), ramp(g, 0.3, 0.7), rgb("#2b2628")), ramp(T, 0.55, 1), rgb("#2a1d33")))
    q, nn, f = along(path[38:], r[38:] * np.interp(np.arange(26), [0, 1, 5, 25], [0.6, 1.06, 1.2, 1.1]), 6, 0.02); crystal.append((q, f, hw, 1.0))
hp, hn, hf, hc = np.concatenate(hp), np.concatenate(hn), np.concatenate(hf), np.concatenate(hc); parts.append(("horn", hp, hn, hf, np.tile(hw, (len(hp), 1)), hc, None)); rigid("crystal", crystal, "#b46cff")

# hooves, eyes, nostrils and ears

def lump(at, r, squash=(1, 1, 1), m=20):
    a, t = np.meshgrid(np.linspace(0, tau, m * 2 + 1), np.linspace(0, np.pi, m + 1)); d = np.stack([np.cos(a) * np.sin(t), np.cos(t), np.sin(a) * np.sin(t)], -1).reshape(-1, 3); k = m * 2 + 1; f = np.array([[i * k + j, i * k + j + 1, (i + 1) * k + j + 1] for i in range(m) for j in range(k - 1)] + [[i * k + j, (i + 1) * k + j + 1, (i + 1) * k + j] for i in range(m) for j in range(k - 1)]); return A(*at) + d * r * A(*squash), unit(d / A(*squash)), f
def group(name, lumps, colour):
    p, n, f, w = [], [], [], []
    for (q, m, g), bones in lumps: f.append(g + sum(len(x) for x in p)); p.append(q); n.append(m); w.append(np.tile(bones, (len(q), 1)))
    p = np.concatenate(p); parts.append((name, p, np.concatenate(n), np.concatenate(f), np.concatenate(w), np.tile(rgb(colour), (len(p), 1)), None))
hoof = []
for s, side in ((1, "Left"), (-1, "Right")):
    for bone, x0, z0 in ((f"paw{side}", 0.42, 0.52), (f"toes{side}", 0.37, -0.92)):
        for d in (0.058, -0.058):
            k = 14; an = np.arange(k) / k * tau; rings = [A(x0 * s + d * o, y1, z0 + dz) + np.stack([np.cos(an) * rx * (0.82 if d * np.cos(0) else 1), 0 * an, np.sin(an) * rz], 1) for y1, rx, rz, dz, o in ((0.2, 0.05, 0.08, -0.005, 0.95), (0.13, 0.068, 0.108, 0.015, 1.02), (0.05, 0.074, 0.13, 0.04, 1.08), (0.0, 0.07, 0.125, 0.05, 1.1))]
            q = np.concatenate(rings + [[A(x0 * s + d * 1.1, 0, z0 + 0.05)], [A(x0 * s + d * 0.95, 0.2, z0)]]); f = [[i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k] for i in range(3) for j in range(k)] + [[i * k + j, (i + 1) * k + (j + 1) % k, (i + 1) * k + j] for i in range(3) for j in range(k)] + [[3 * k + j, 3 * k + (j + 1) % k, 4 * k] for j in range(k)] + [[j, 4 * k + 1, (j + 1) % k] for j in range(k)]; f = np.array(f); t = q[f]; bad = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * (t.mean(1) - q.mean(0))).sum(1) < 0; f[bad] = f[bad][:, ::-1]; hoof.append((q, f, one(bone), 1.0))
rigid("hoof", hoof, "#2b2326")
balls = [lump((0.148 * s, 1.118, 1.462), 0.047, (0.85, 0.7, 0.9)) for s in (1, -1)]; group("eyes", [(q, hw) for q in balls], "#ffffff"); ahead = np.concatenate([q[1] @ unit(A(0.5 * s, -0.05, 1)) for q, s in zip(balls, (1, -1))]); parts[-1] = parts[-1][:5] + (mix(mix(np.tile(rgb("#3a0a55"), (len(ahead), 1)), ramp(ahead, 0.35, 0.72), rgb("#e02cff")), ramp(ahead, 0.86, 0.97), rgb("#ffe6ff")), None)
nose_at = [(0.058 * s, 0.915, 1.784) for s in (1, -1)]; nose_n = [unit(A(0.42 * s, 0.1, 1)) for s in (1, -1)]
def disc(at, n, r, depth):
    q, m, f = lump((0, 0, 0), 1); u = unit(np.cross([0, 1, 0], n)); v = np.cross(n, u); R = np.stack([u * r * 0.82, v * r, n * depth]); return A(*at) + q @ R, unit(q @ np.stack([u / r / 0.82, v / r, n / depth])), f
group("nostril", [(disc(p, n, 0.031, 0.012), hw) for p, n in zip(nose_at, nose_n)] + [(lump((0, 0.812, 1.715), 0.05, (1.5, 0.13, 0.75)), one("jaw", "head"))], "#050306")
rims = []
for (p, n) in zip(nose_at, nose_n):
    u = unit(np.cross([0, 1, 0], n)); v = np.cross(n, u); an = np.linspace(0, tau, 21); q, nn, f = along(np.stack([A(*p) + u * np.cos(t) * 0.031 + v * np.sin(t) * 0.036 - n * 0.004 for t in an]), np.full(21, 0.0135), 8); rims.append(((q, nn, f), hw))
group("nose", rims, "#564b60")
for s, side in ((1, "Left"), (-1, "Right")):
    way, out = unit(A(1.0 * s, -0.42, -0.05)), unit(A(0.15 * s, -0.1, 1.0)); out = unit(out - way * (out @ way)); wide = np.cross(way, out); gu, gv = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, 1, 16)); a, k = gu.ravel(), gv.ravel(); w_ = 0.115 * np.sin(np.pi * np.clip(k * 0.93 + 0.07, 0, 1) ** 0.75); base = A(0.2 * s, 1.17, 1.2)
    p = base + np.outer(k * 0.42, way) + np.outer(a * w_, wide) + np.outer(0.05 * a ** 2 - 0.05 * np.sin(k * np.pi), out); f = np.array([[i * 15 + j + c for c in t] for i in range(15) for j in range(14) for t in ((0, 1, 16), (0, 16, 15))])
    for flip in (1, -1): q = p + out * 0.008 * flip; n = np.tile(out * flip, (len(p), 1)); t = q[f]; good = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) @ out).mean() * flip > 0; parts.append((f"fur ear{side}{flip}", q, n, f if good else f[:, ::-1], np.tile(one(f"ear{side}"), (len(p), 1)), np.tile(rgb("#5a4032") if flip < 0 else rgb("#3b1f25"), (len(p), 1)), np.concatenate([np.tile(unit(way + A(0, -0.3, 0)), (len(p), 1)) * 0.98, np.full((len(p), 1), 0.24 if flip < 0 else 0.05) + 0.12 * ramp(np.abs(a), 0.75, 1)[:, None]], 1)))

# write it out

buffers, views, accessors, meshes, materials, nodes = bytearray(), [], [], [], [], []
def accessor(a, kind, comp, target=None, bounds=False):
    while len(buffers) % 4: buffers.append(0)
    views.append({"buffer": 0, "byteOffset": len(buffers), "byteLength": a.nbytes, **({"target": target} if target else {})}); buffers.extend(a.tobytes()); accessors.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(a), "type": kind, **({"min": a.min(0).tolist(), "max": a.max(0).tolist()} if bounds else {})}); return len(accessors) - 1
for name, p, n, f, w, c, fur in parts:
    # every material a little different, or shrink.mjs takes them for one and the same
    top = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, top, 1); q = q / q.sum(1, keepdims=True); materials.append({"name": name, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.8 + 0.01 * len(materials)}})
    meshes.append({"name": name, "primitives": [{"material": len(materials) - 1, "indices": accessor(np.asarray(f).astype("<u4").reshape(-1), "SCALAR", 5125, 34963), "attributes": {"POSITION": accessor(p.astype("<f4"), "VEC3", 5126, 34962, True), "NORMAL": accessor(unit(n).astype("<f4"), "VEC3", 5126, 34962), "COLOR_0": accessor((np.clip(c, 0, 1) ** 2.2).astype("<f4"), "VEC3", 5126, 34962), "JOINTS_0": accessor(top.astype("<u2"), "VEC4", 5123, 34962), "WEIGHTS_0": accessor(q.astype("<f4"), "VEC4", 5126, 34962), **({"_FUR": accessor(np.clip(fur, -1, 1).astype("<f4"), "VEC4", 5126, 34962)} if fur is not None else {})}}]}); nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": 0})
first = len(nodes); at = {q[0]: q[1] for q in b.bones}
for name, p, parent in b.bones: nodes.append({"name": name, "translation": (p - (at[parent] if parent else 0)).astype(float).tolist()})
for i, (name, _, parent) in enumerate(b.bones):
    if parent: nodes[first + b.index(parent)].setdefault("children", []).append(first + i)
inv = np.tile(np.eye(4), (len(b.bones), 1, 1)); inv[:, :3, 3] = -np.array([q[1] for q in b.bones]); skins = [{"joints": [first + i for i in range(len(b.bones))], "inverseBindMatrices": accessor(inv.transpose(0, 2, 1).astype("<f4").reshape(-1, 16), "MAT4", 5126), "skeleton": first}]
while len(buffers) % 4: buffers.append(0)
g = {"asset": {"version": "2.0", "generator": "highmoor buffalo.py"}, "scene": 0, "scenes": [{"nodes": list(range(first + 1))}], "nodes": nodes, "meshes": meshes, "skins": skins, "materials": materials, "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(buffers)}]}
head = json.dumps(g, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4)
open(sys.argv[1], "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(buffers)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(buffers), b"BIN\0") + buffers)
print("tayra", {n: len(f) for n, _, _, f, *_ in parts}, f"{P[:, 1].max():.2f} m high")
