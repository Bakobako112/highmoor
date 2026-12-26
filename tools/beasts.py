"""Sculpts Jessie's spirit beasts from simple shapes melted together, and gives them bones.

python3 tools/beasts.py <beasts.glb> [sparrow.glb] [pets.glb]      z is forward, y is up, sizes are in metres
"""
import json, struct, sys
import numpy as np

rng = np.random.default_rng(7)
V = lambda *a: np.array(a, np.float32)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# shapes: every one belongs to a bone

def limb(p, a, b, r1, r2, flat):
    """A tapered capsule, squashed sideways if flat is not 1."""
    q, a, b = p * flat, a * flat, b * flat; d = b - a; t = np.clip(((q - a) @ d) / max(d @ d, 1e-9), 0, 1)
    return np.linalg.norm(q - a - t[:, None] * d, axis=1) - (r1 + (r2 - r1) * t)

def melt(ds, k):
    m = np.min(ds, 0); return m - k * np.log(np.sum(np.exp(-(np.array(ds) - m) / k), 0))

class Beast:
    def __init__(self, name): self.name, self.bones, self.parts, self.extra = name, [], [], []
    def bone(self, name, at, parent=None): self.bones.append((name, V(*at), parent)); return self
    def index(self, name): return next(i for i, b in enumerate(self.bones) if b[0] == name)
    def limb(self, bone, a, b, r1, r2, group=0, flat=(1, 1, 1)): self.parts.append((self.index(bone), V(*a), V(*b), r1, r2, group, V(*flat))); return self
    def both(self, bone, a, b, *rest, **k):
        for s, side in ((1, "Left"), (-1, "Right")): self.limb(bone + side, (a[0] * s, a[1], a[2]), (b[0] * s, b[1], b[2]), *rest, **k)
        return self
    def field(self, p, melts):
        groups = {}
        for part in self.parts: groups.setdefault(part[5], []).append(limb(p, *part[1:5], part[6]))
        return melt([melt(g, melts[i]) for i, g in groups.items()], 0.02 * self.size)

    def sculpt(self, h, melts, size=1.0, rough=0.0, grain=(9, 9, 3)):
        self.size = size; ends = np.array([[p[1] - max(p[3], p[4]) - 0.12 * size, p[2] - max(p[3], p[4]) - 0.12 * size] for p in self.parts]).reshape(-1, 3); far = np.array([[p[1] + max(p[3], p[4]) + 0.12 * size, p[2] + max(p[3], p[4]) + 0.12 * size] for p in self.parts]).reshape(-1, 3)
        lo, hi = ends.min(0), far.max(0); n = np.ceil((hi - lo) / h).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
        f = lambda p: self.field(p, melts) - rough * np.sin(p[:, 0] * grain[0] * 5 + np.sin(p[:, 2] * 11) * 2) * np.sin(p[:, 1] * grain[1] * 5 + p[:, 2] * grain[2] * 4)
        D = np.concatenate([f(np.stack(np.meshgrid([x], ax[1], ax[2], indexing="ij"), -1).reshape(-1, 3).astype(np.float32)) for x in ax[0]]).reshape(n)
        # surface nets: one point in every cell the surface runs through
        inside = D < 0; corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; cut = lambda A, c: A[c[0]:n[0] - 1 + c[0], c[1]:n[1] - 1 + c[1], c[2]:n[2] - 1 + c[2]]
        total = sum(cut(inside, c).astype(int) for c in corner); cells = np.argwhere((total > 0) & (total < 8)); ids = -np.ones(n - 1, int); ids[tuple(cells.T)] = np.arange(len(cells))
        point, times = np.zeros((len(cells), 3)), np.zeros(len(cells))
        for a in corner:
            for i in range(3):
                if a[i]: continue
                b = tuple(1 if j == i else a[j] for j in range(3)); da, db = D[tuple((cells + a).T)], D[tuple((cells + b).T)]; hit = (da < 0) != (db < 0); t = da / np.where(hit, da - db, 1)
                q = cells + np.array(a, float); q[:, i] += t; point[hit] += q[hit]; times[hit] += 1
        p = lo + point / times[:, None] * h; quads = []
        for i in range(3):
            j, k = (i + 1) % 3, (i + 2) % 3; A, B = [slice(None)] * 3, [slice(None)] * 3; A[i], B[i] = slice(0, -1), slice(1, None); e = np.argwhere(inside[tuple(A)] != inside[tuple(B)]); e = e[(e[:, j] > 0) & (e[:, k] > 0) & (e[:, j] < n[j] - 1) & (e[:, k] < n[k] - 1)]
            step = np.eye(3, dtype=int); c = [ids[tuple((e - o).T)] for o in (step[j] + step[k], step[k], 0 * step[j], step[j])]; q = np.stack(c, 1); flip = ~inside[tuple(e.T)]; q[flip] = q[flip][:, ::-1]; quads.append(q)
        quads = np.concatenate(quads); p = p.astype(np.float32); e = h * 0.5
        for _ in range(2):
            g = np.stack([f(p + e * V(*(np.arange(3) == i))) - f(p - e * V(*(np.arange(3) == i))) for i in range(3)], 1) / (2 * e); p = p - (f(p) / np.maximum((g ** 2).sum(1), 0.2))[:, None] * g
        self.p, self.n = p, unit(g); self.f = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); self.w = self.weights(p, 0.035 * size); self.c = np.zeros(len(p))
        return self
    def weights(self, p, soft):
        d = np.full((len(p), len(self.bones)), 9.0)
        for part in self.parts: d[:, part[0]] = np.minimum(d[:, part[0]], limb(p, *part[1:5], part[6]))
        w = np.exp(-(d - d.min(1, keepdims=True)) / soft); return w / w.sum(1, keepdims=True)

    def join(self, p, n, f, w, glow):
        self.f = np.concatenate([self.f, np.asarray(f) + len(self.p)]); self.p, self.n, self.w = np.concatenate([self.p, p]), np.concatenate([self.n, n]), np.concatenate([self.w, w]); self.c = np.concatenate([self.c, np.broadcast_to(glow, len(p))]); return self
    def one(self, *names):
        w = np.zeros(len(self.bones))
        for name in names: w[self.index(name)] = 1 / len(names)
        return w
    def horn(self, bone, path, r, glow=0.5, sides=7, tip=0.03):
        """A curved cone: horns, claws, teeth, wing fingers."""
        path = np.array(path, float); m = len(path); t = unit(np.gradient(path, axis=0)); a = np.arange(sides) / sides * 2 * np.pi; p, n = [], []
        for i in range(m):
            s = unit(np.cross(t[i], [0.13, 0.97, 0.21])); u = np.cross(s, t[i]); ring = np.outer(np.cos(a), s) + np.outer(np.sin(a), u); p.append(path[i] + ring * r * (1 - (1 - tip) * (i / (m - 1)) ** 1.2)); n.append(ring)
        f = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides] for i in range(m - 1) for k in range(sides)] + [[i * sides + k, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(m - 1) for k in range(sides)]
        w = bone if isinstance(bone, np.ndarray) else self.one(bone); return self.join(np.concatenate(p), np.concatenate(n), f, np.tile(w, (m * sides, 1)) if w.ndim == 1 else np.repeat(w, sides, 0), glow)
    def ball(self, bone, at, r, glow=1.0, squash=(1, 1, 1)):
        a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 11), np.linspace(0, np.pi, 7)); n = np.stack([np.cos(a) * np.sin(b), np.cos(b), np.sin(a) * np.sin(b)], -1).reshape(-1, 3); f = [[i * 11 + k, i * 11 + k + 1, (i + 1) * 11 + k + 1] for i in range(6) for k in range(10)] + [[i * 11 + k, (i + 1) * 11 + k + 1, (i + 1) * 11 + k] for i in range(6) for k in range(10)]
        return self.join(np.array(at) + n * r * squash, n, f, np.tile(self.one(bone), (len(n), 1)), glow)
    def fur(self, count, length, where, flow, wide=0.16, lift=0.35, glow=0.12):
        """Pointed tufts that follow the body, longest where `where` is highest."""
        k = where(self.p); k = np.clip(k, 0, 1) * (self.c < 0.01); pick = rng.choice(len(self.p), count, p=k / k.sum()); p, n, f, w = [], [], [], []
        for i in pick:
            d = flow(self.p[i]); d = d - self.n[i] * (d @ self.n[i]); d = unit(unit(d) + self.n[i] * lift + rng.normal(0, 0.16, 3)); s = unit(np.cross(d, self.n[i])); l = length * (0.35 + 0.65 * k[i]) * rng.uniform(0.7, 1.2); at = self.p[i] - self.n[i] * 0.012; start = len(p)
            p += [at - s * l * wide, at + s * l * wide, at + d * l * 0.55 + s * l * wide * 0.8, at + d * l * 0.55 - s * l * wide * 0.8, at + d * l - self.n[i] * l * 0.12]; n += [self.n[i]] * 5; w += [self.w[i]] * 5; f += [[start, start + 1, start + 2], [start, start + 2, start + 3], [start + 3, start + 2, start + 4]]
        return self.join(np.array(p), np.array(n), f, np.array(w), glow)
    def web(self, rows, weights, glow=0.02):
        """A thin skin through a grid of points."""
        rows = np.array(rows, float); a, b, _ = rows.shape; p = rows.reshape(-1, 3); du, dv = np.gradient(rows, axis=0), np.gradient(rows, axis=1); n = unit(np.cross(du, dv)).reshape(-1, 3); bad = np.linalg.norm(n, axis=1) < 0.5; n[bad] = unit(n[~bad].mean(0)); n = np.where((n[:, 1] < 0)[:, None], -n, n); f = [[i * b + j, i * b + j + 1, (i + 1) * b + j + 1] for i in range(a - 1) for j in range(b - 1)] + [[i * b + j, (i + 1) * b + j + 1, (i + 1) * b + j] for i in range(a - 1) for j in range(b - 1)]
        return self.join(p, n, f, np.array(weights).reshape(len(p), -1), glow)

curve = lambda pts, n: (lambda P, t: np.stack([np.interp(t, np.linspace(0, 1, len(P)), P[:, i]) for i in range(3)], 1))(np.array(pts, float), np.linspace(0, 1, n))
def bend(a, b, c, n=8): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * np.array(a, float) + 2 * t * (1 - t) * np.array(b, float) + t ** 2 * np.array(c, float)

def snout(b, head, jaw, at, s, long_=1.0, ears=1.0, slim=1.0, teeth=True):
    """A wolf's head with its mouth open. at = middle of the skull, s = size."""
    x, y, z = at; q = lambda a, u, v: (x + a * s, y + u * s, z + v * s); W = slim
    b.limb(head, q(0, 0, -0.03), q(0, 0.01, 0.06), 0.105 * s * W, 0.095 * s * W, 1).limb(head, q(0, -0.02, 0.1), q(0, -0.055, 0.1 + 0.2 * long_), 0.08 * s * W, 0.05 * s * W, 1).limb(head, q(0, 0.04, 0.05), q(0, -0.006, 0.09 + 0.18 * long_), 0.05 * s * W, 0.032 * s * W, 1)
    b.limb(head, q(0, -0.034, 0.12 + 0.2 * long_), q(0, -0.034, 0.125 + 0.2 * long_), 0.034 * s * W, 0.032 * s * W, 1)
    for m in (1, -1):
        b.limb(head, q(0.06 * m * W, -0.03, 0.03), q(0.105 * m * W, -0.04, -0.06), 0.068 * s, 0.05 * s, 1).limb(head, q(0.03 * m, 0.055, 0.09), q(0.075 * m * W, 0.075, 0.03), 0.026 * s, 0.022 * s, 1)
        b.limb(head, q(0.06 * m * W, 0.07, -0.04), q(0.108 * m * W, 0.075 + 0.16 * ears, -0.07), 0.06 * s, 0.006 * s, 2, (1, 1, 2.1))
    b.limb(jaw, q(0, -0.075, 0.03), q(0, -0.145, 0.07 + 0.19 * long_), 0.056 * s * W, 0.032 * s * W, 1)
    def later():
        for m in (1, -1):
            b.ball(head, q(0.066 * m * W, 0.046, 0.122), 0.021 * s, 1.0, (0.8, 0.62, 1.15))
            if not teeth: continue
            for i, (v, l) in enumerate(((0.27, 0.062), (0.23, 0.03), (0.19, 0.034), (0.15, 0.03), (0.11, 0.028))):
                k = 0.1 + v * long_ - 0.08; b.horn(head, bend(q(0.042 * m * W, -0.08, k), q(0.045 * m * W, -0.09, k), q(0.04 * m * W, -0.085 - l, k - 0.008)), 0.009 * s, 0.75, 5)
                b.horn(jaw, bend(q(0.034 * m * W, -0.118 - v * 0.07, k - 0.012), q(0.037 * m * W, -0.106 - v * 0.07, k - 0.012), q(0.034 * m * W, -0.112 - v * 0.07 + l * 0.85, k - 0.016)), 0.008 * s, 0.75, 5)
    return later

def hound(name, fat, leg, long_, ears, slim, tail_r, tail_l, fur_n, fur_l, h):
    b = Beast(name).bone("hips", (0, 0.78, -0.42)).bone("spine", (0, 0.82, -0.1), "hips").bone("chest", (0, 0.8, 0.22), "spine").bone("neck", (0, 0.9, 0.42), "chest").bone("head", (0, 1.07, 0.68), "neck").bone("jaw", (0, 1.0, 0.7), "head")
    b.bone("tail1", (0, 0.82, -0.56), "hips").bone("tail2", (0, 0.76, -0.56 - 0.24 * tail_l), "tail1").bone("tail3", (0, 0.72, -0.56 - 0.5 * tail_l), "tail2")
    for s, side in ((1, "Left"), (-1, "Right")):
        b.bone(f"arm{side}", (0.13 * s, 0.72, 0.3), "chest").bone(f"fore{side}", (0.15 * s, 0.47, 0.2), f"arm{side}").bone(f"paw{side}", (0.15 * s, 0.16, 0.27), f"fore{side}")
        b.bone(f"thigh{side}", (0.12 * s, 0.76, -0.42), "hips").bone(f"shin{side}", (0.15 * s, 0.5, -0.3), f"thigh{side}").bone(f"hock{side}", (0.15 * s, 0.27, -0.54), f"shin{side}").bone(f"toes{side}", (0.15 * s, 0.07, -0.5), f"hock{side}")
    F = fat; b.limb("chest", (0, 0.74, 0.28), (0, 0.77, 0.1), 0.215 * F, 0.2 * F, flat=(1.12, 1, 1)).limb("chest", (0, 0.66, 0.32), (0, 0.68, 0.12), 0.16 * F, 0.15 * F).limb("spine", (0, 0.79, 0.1), (0, 0.81, -0.2), 0.19 * F, 0.155 * F).limb("hips", (0, 0.8, -0.22), (0, 0.79, -0.46), 0.155 * F, 0.15 * F)
    b.limb("neck", (0, 0.86, 0.36), (0, 1.0, 0.58), 0.19 * F, 0.13 * F).limb("neck", (0, 0.76, 0.42), (0, 0.94, 0.62), 0.13 * F, 0.09 * F)
    L = leg; b.both("arm", (0.12, 0.76, 0.3), (0.15, 0.47, 0.2), 0.12 * L, 0.055 * L).both("fore", (0.15, 0.47, 0.2), (0.15, 0.17, 0.28), 0.052 * L, 0.029 * L).both("paw", (0.15, 0.17, 0.28), (0.15, 0.06, 0.31), 0.03 * L, 0.034 * L)
    b.both("thigh", (0.1, 0.78, -0.42), (0.15, 0.52, -0.3), 0.14 * L, 0.08 * L).both("shin", (0.15, 0.52, -0.3), (0.15, 0.28, -0.53), 0.07 * L, 0.029 * L).both("hock", (0.15, 0.28, -0.53), (0.15, 0.08, -0.49), 0.029 * L, 0.03 * L)
    for x in (-0.028, 0, 0.028): b.both("paw", (0.15 + x * L, 0.045, 0.31), (0.15 + x * 1.25 * L, 0.032, 0.385), 0.026 * L, 0.018 * L).both("toes", (0.15 + x * L, 0.045, -0.48), (0.15 + x * 1.25 * L, 0.032, -0.4), 0.026 * L, 0.018 * L)
    T, R_ = tail_l, tail_r; b.limb("tail1", (0, 0.82, -0.54), (0, 0.76, -0.56 - 0.24 * T), 0.055 * R_, 0.09 * R_).limb("tail2", (0, 0.76, -0.56 - 0.24 * T), (0, 0.72, -0.56 - 0.5 * T), 0.09 * R_, 0.085 * R_).limb("tail3", (0, 0.72, -0.56 - 0.5 * T), (0, 0.72, -0.56 - 0.8 * T), 0.085 * R_, 0.012)
    later = snout(b, "head", "jaw", (0, 1.07, 0.7), 1.0, long_, ears, slim); b.sculpt(h, {0: 0.028, 1: 0.012, 2: 0.008}, 1.0); 
    back = lambda p: unit(np.array([p[0] * 0.8, -0.32 + (0.5 if p[2] < -0.6 else 0), -1.0]))
    b.fur(fur_n, fur_l, lambda p: np.clip((p[:, 1] - 0.52) * 3, 0.05, 1) * np.where((p[:, 1] > 1.13) & (p[:, 2] > 0.5), 0, 1) * np.where(p[:, 2] > 0.66, 0.1, np.where(p[:, 2] > 0.1, 1.0, 0.62)) * np.where((p[:, 2] < -0.6), 1.4, 1), back); later()
    for s, side in ((1, "Left"), (-1, "Right")):
        for x in (-0.03, 0, 0.03):
            for bone, z in (("paw", 0.395), ("toes", -0.39)): b.horn(bone + side, bend((0.15 * s + x, 0.036, z), (0.15 * s + x, 0.04, z + 0.03), (0.15 * s + x, 0.008, z + 0.045), 5), 0.01, 0.6, 5)
    return b

def werewolf():
    b = Beast("werewolf").bone("hips", (0, 1.0, -0.12)).bone("spine", (0, 1.22, -0.06), "hips").bone("chest", (0, 1.5, 0.08), "spine").bone("neck", (0, 1.76, 0.24), "chest").bone("head", (0, 1.92, 0.44), "neck").bone("jaw", (0, 1.83, 0.46), "head").bone("tail1", (0, 1.0, -0.26), "hips").bone("tail2", (0, 0.86, -0.48), "tail1").bone("tail3", (0, 0.76, -0.7), "tail2")
    for s, side in ((1, "Left"), (-1, "Right")):
        b.bone(f"arm{side}", (0.36 * s, 1.64, 0.1), "chest").bone(f"fore{side}", (0.6 * s, 1.26, 0.06), f"arm{side}").bone(f"paw{side}", (0.68 * s, 0.94, 0.34), f"fore{side}")
        b.bone(f"thigh{side}", (0.17 * s, 0.98, -0.12), "hips").bone(f"shin{side}", (0.27 * s, 0.6, 0.14), f"thigh{side}").bone(f"hock{side}", (0.27 * s, 0.34, -0.2), f"shin{side}").bone(f"toes{side}", (0.27 * s, 0.08, -0.08), f"hock{side}")
    b.limb("chest", (-0.15, 1.56, 0.12), (0.15, 1.56, 0.12), 0.27, 0.27).limb("chest", (0, 1.68, 0.02), (0, 1.4, 0.1), 0.24, 0.24).limb("spine", (0, 1.36, 0.06), (0, 1.12, -0.04), 0.21, 0.165).limb("hips", (-0.07, 1.0, -0.1), (0.07, 1.0, -0.1), 0.17, 0.17).limb("neck", (0, 1.7, 0.12), (0, 1.88, 0.36), 0.22, 0.14)
    b.both("arm", (0.34, 1.66, 0.1), (0.6, 1.28, 0.06), 0.175, 0.095).both("arm", (0.42, 1.52, 0.12), (0.52, 1.4, 0.1), 0.115, 0.1).both("fore", (0.6, 1.28, 0.06), (0.68, 0.96, 0.32), 0.1, 0.062).both("fore", (0.62, 1.2, 0.1), (0.66, 1.06, 0.22), 0.095, 0.07).both("paw", (0.68, 0.94, 0.34), (0.68, 0.86, 0.42), 0.075, 0.07)
    b.both("thigh", (0.15, 0.98, -0.1), (0.27, 0.62, 0.12), 0.18, 0.1).both("shin", (0.27, 0.62, 0.12), (0.27, 0.36, -0.18), 0.098, 0.052).both("hock", (0.27, 0.36, -0.18), (0.27, 0.1, -0.08), 0.05, 0.05)
    for x, z in ((-0.055, 0.0), (-0.018, 0.02), (0.02, 0.02), (0.055, 0.0)): b.both("paw", (0.68 + x, 0.86, 0.42 + z), (0.68 + x * 1.5, 0.76, 0.52 + z), 0.032, 0.024)
    for x in (-0.05, 0, 0.05): b.both("toes", (0.27 + x, 0.06, -0.06), (0.27 + x * 1.2, 0.04, 0.09), 0.045, 0.03)
    b.limb("tail1", (0, 1.0, -0.24), (0, 0.86, -0.48), 0.06, 0.1).limb("tail2", (0, 0.86, -0.48), (0, 0.76, -0.7), 0.1, 0.09).limb("tail3", (0, 0.76, -0.7), (0, 0.72, -0.96), 0.09, 0.012)
    later = snout(b, "head", "jaw", (0, 1.95, 0.46), 1.35, 1.0, 1.1, 1.0); b.sculpt(0.034, {0: 0.034, 1: 0.014, 2: 0.01}, 1.1)
    b.fur(1500, 0.2, lambda p: np.where(p[:, 1] > 1.1, 1.0, 0.45) * np.where((p[:, 1] > 2.02) & (p[:, 2] > 0.25), 0, 1) * np.where(p[:, 2] > 0.5, 0.1, 1) * np.where(np.abs(p[:, 0]) > 0.62, 0.55, 1), lambda p: unit(np.array([p[0] * 0.5, -0.9, -0.55]))); later()
    for s, side in ((1, "Left"), (-1, "Right")):
        for x, z in ((-0.055, 0.0), (-0.018, 0.02), (0.02, 0.02), (0.055, 0.0)): c = (0.68 + x * 1.5) * s; b.horn(f"paw{side}", bend((c, 0.76, 0.52 + z), (c, 0.72, 0.64 + z), (c * 0.98, 0.56, 0.68 + z)), 0.021, 0.85, 6)
        for x in (-0.06, 0, 0.06): b.horn(f"toes{side}", bend((0.27 * s + x, 0.045, 0.1), (0.27 * s + x, 0.05, 0.16), (0.27 * s + x, 0.0, 0.18), 5), 0.018, 0.7, 5)
    return b

def bird():
    b = Beast("bird").bone("body", (0, 0, 0)).bone("head", (0, 0.05, 0.2), "body").bone("tail", (0, 0.0, -0.2), "body")
    for s, side in ((1, "Left"), (-1, "Right")): b.bone(f"wing{side}", (0.05 * s, 0.04, 0.08), "body").bone(f"tip{side}", (0.36 * s, 0.07, 0.12), f"wing{side}")
    b.limb("body", (0, 0, 0.1), (0, 0, -0.16), 0.085, 0.045).limb("head", (0, 0.04, 0.16), (0, 0.075, 0.235), 0.055, 0.05).limb("head", (0, 0.075, 0.27), (0, 0.06, 0.335), 0.022, 0.004, 1).limb("tail", (0, 0, -0.16), (0, 0, -0.24), 0.04, 0.02)
    b.both("wing", (0.05, 0.04, 0.08), (0.36, 0.07, 0.12), 0.03, 0.02).both("tip", (0.36, 0.07, 0.12), (0.52, 0.07, 0.06), 0.02, 0.008); b.sculpt(0.016, {0: 0.012, 1: 0.004}, 0.4)
    def feather(at, way, l, w_, bone, glow=0.2):
        way = unit(np.array(way, float)); side = unit(np.cross(way, [0, 1, 0])); k = np.linspace(0, 1, 6); p = [np.array(at) + way * l * t + side * w_ * m * np.sin(np.pi * min(1, t * 0.9 + 0.12)) ** 0.6 * (t < 1) + np.array([0, -0.05 * l * t * t, 0]) for t in k for m in (-1, 1)]
        b.join(np.array(p), np.tile(V(0, 1, 0), (12, 1)), [[i * 2, i * 2 + 1, i * 2 + 3] for i in range(5)] + [[i * 2, i * 2 + 3, i * 2 + 2] for i in range(5)], np.tile(b.one(bone), (12, 1)), glow)
    for s, side in ((1, "Left"), (-1, "Right")):
        for i in range(9): t = i / 8; feather((s * (0.06 + 0.3 * t), 0.045 + 0.02 * t, 0.07 + 0.03 * t), (s * 0.12 * t, 0, -1), 0.27 + 0.05 * t, 0.026, f"wing{side}")
        for i in range(8): t = i / 7; feather((s * (0.37 + 0.14 * t), 0.066, 0.11 - 0.05 * t), (s * (0.18 + 1.5 * t), 0, -1 + 0.5 * t), 0.33 + 0.1 * np.sin(t * 2.4), 0.024, f"tip{side}", 0.28)
        b.ball("head", (0.036 * s, 0.092, 0.262), 0.01, 1.0)
    for i in range(7): t = i / 3 - 1; feather((0.012 * t, 0, -0.2), (0.4 * t, 0, -1), 0.26 - 0.04 * abs(t), 0.022, "tail")
    return b

def bat():
    b = Beast("bat").bone("body", (0, 0, 0)); b.limb("body", (0, 0, 0.05), (0, 0, -0.09), 0.055, 0.03).limb("body", (0, 0.03, 0.1), (0, 0.025, 0.13), 0.045, 0.028)
    for s in (1, -1): b.limb("body", (0.025 * s, 0.06, 0.09), (0.045 * s, 0.135, 0.075), 0.018, 0.004, 1)
    b.sculpt(0.024, {0: 0.012, 1: 0.006}, 0.4); one = b.one("body")
    for s in (1, -1):
        wrist, fingers = np.array([0.26 * s, 0.05, 0.13]), [np.array(q) * [s, 1, 1] for q in ((0.62, 0.05, 0.06), (0.52, 0.03, -0.17), (0.32, 0.02, -0.21), (0.05, 0.0, -0.09))]
        b.horn("body", [(0.03 * s, 0.02, 0.05), wrist * 0.55 + [0, 0.03, 0.02], wrist], 0.012, 0.35, 4, 0.7)
        for q in fingers[:3]: b.horn("body", [wrist, (wrist + q) / 2 + [0, 0.012, 0.008], q], 0.008, 0.35, 4)
        for q, r in zip(fingers, fingers[1:]):
            rows = [[wrist * (1 - t) + (q * (1 - m) + r * m) * t + (wrist - (q + r) / 2) * 0.26 * np.sin(np.pi * m) * t ** 2 for m in np.linspace(0, 1, 5)] for t in np.linspace(0, 1, 4)]; b.web(rows, np.tile(one, (20, 1)), 0.1)
        b.web([[np.array([0.03 * s, 0.01, 0.05]) * (1 - t) + wrist * t, np.array([0.03 * s, 0.0, -0.08]) * (1 - t) + fingers[3] * t] for t in np.linspace(0, 1, 4)], np.tile(one, (8, 1)), 0.1); b.ball("body", (0.02 * s, 0.045, 0.148), 0.009, 1.0)
    return b

def dragon():
    b = Beast("dragon").bone("hips", (0, 0, -0.8)).bone("chest", (0, 0.06, 0.3), "hips").bone("neck1", (0, 0.2, 0.85), "chest").bone("neck2", (0, 0.5, 1.25), "neck1").bone("neck3", (0, 0.8, 1.6), "neck2").bone("head", (0, 0.95, 2.0), "neck3").bone("jaw", (0, 0.84, 2.05), "head")
    tail = [(0, 0.0, -1.3), (0, 0.0, -1.95), (0, 0.03, -2.6), (0, 0.08, -3.25), (0, 0.14, -3.9)]
    for i, t in enumerate(tail[:4]): b.bone(f"tail{i + 1}", t, f"tail{i}" if i else "hips")
    for s, side in ((1, "Left"), (-1, "Right")):
        b.bone(f"arm{side}", (0.3 * s, -0.1, 0.55), "chest").bone(f"fore{side}", (0.46 * s, -0.5, 0.4), f"arm{side}").bone(f"paw{side}", (0.46 * s, -0.78, 0.68), f"fore{side}")
        b.bone(f"thigh{side}", (0.28 * s, -0.08, -0.8), "hips").bone(f"shin{side}", (0.48 * s, -0.46, -0.52), f"thigh{side}").bone(f"hock{side}", (0.46 * s, -0.78, -0.95), f"shin{side}")
        b.bone(f"wing{side}", (0.3 * s, 0.3, 0.55), "chest").bone(f"elbow{side}", (1.25 * s, 0.62, 0.25), f"wing{side}").bone(f"wrist{side}", (2.2 * s, 0.8, 0.85), f"elbow{side}")
    b.limb("chest", (0, 0.06, 0.6), (0, 0.04, 0.05), 0.4, 0.37).limb("chest", (0, -0.1, 0.55), (0, -0.08, 0.1), 0.3, 0.29).limb("hips", (0, 0.04, 0.0), (0, 0.0, -0.95), 0.35, 0.27)
    b.limb("neck1", (0, 0.12, 0.75), (0, 0.5, 1.25), 0.33, 0.2).limb("neck2", (0, 0.5, 1.25), (0, 0.8, 1.6), 0.2, 0.165).limb("neck3", (0, 0.8, 1.6), (0, 0.97, 1.95), 0.165, 0.15)
    r = (0.25, 0.185, 0.135, 0.09, 0.025); prev, pr = (0, 0.0, -0.9), 0.27
    for i, t in enumerate(tail): b.limb(f"tail{max(1, i)}" if i else "hips", prev, t, pr, r[i]); prev, pr = t, r[i]
    b.both("arm", (0.26, -0.06, 0.55), (0.46, -0.5, 0.4), 0.18, 0.095).both("fore", (0.46, -0.5, 0.4), (0.46, -0.78, 0.68), 0.095, 0.06).both("thigh", (0.22, -0.06, -0.78), (0.48, -0.46, -0.52), 0.25, 0.14).both("shin", (0.48, -0.46, -0.52), (0.46, -0.78, -0.95), 0.135, 0.07).both("hock", (0.46, -0.78, -0.95), (0.46, -0.98, -0.78), 0.07, 0.065)
    for x in (-0.075, 0, 0.075): b.both("paw", (0.46 + x * 0.5, -0.78, 0.68), (0.46 + x * 1.5, -0.9, 0.84), 0.05, 0.03).both("hock", (0.46 + x * 0.5, -0.98, -0.78), (0.46 + x * 1.6, -1.06, -0.6), 0.05, 0.032)
    b.both("wing", (0.2, 0.22, 0.55), (0.55, 0.42, 0.45), 0.16, 0.1)
    # head: long skull, heavy brows, open jaws
    b.limb("head", (0, 1.0, 1.95), (0, 1.0, 2.2), 0.19, 0.17, 1).limb("head", (0, 0.98, 2.2), (0, 0.9, 2.74), 0.135, 0.088, 1).limb("head", (0, 1.06, 2.2), (0, 0.95, 2.7), 0.075, 0.05, 1).limb("jaw", (0, 0.82, 2.08), (0, 0.62, 2.62), 0.105, 0.058, 1)
    for s in (1, -1): b.limb("head", (0.09 * s, 1.1, 2.25), (0.17 * s, 1.15, 2.05), 0.05, 0.06, 1).limb("head", (0.12 * s, 0.93, 2.1), (0.17 * s, 0.9, 1.95), 0.1, 0.08, 1).limb("head", (0.05 * s, 0.985, 2.74), (0.055 * s, 0.97, 2.78), 0.036, 0.03, 1)
    b.sculpt(0.05, {0: 0.06, 1: 0.022}, 2.4, 0.006, (4, 4, 4))
    for s, side in ((1, "Left"), (-1, "Right")):
        b.ball("head", (0.125 * s, 1.055, 2.29), 0.034, 1.0, (0.7, 0.7, 1.2))
        b.horn("head", bend((0.12 * s, 1.14, 2.0), (0.24 * s, 1.42, 1.78), (0.3 * s, 1.72, 1.86), 12), 0.062, 0.55, 8).horn("head", bend((0.17 * s, 1.05, 1.95), (0.36 * s, 1.16, 1.7), (0.46 * s, 1.34, 1.58), 9), 0.042, 0.5, 7).horn("head", bend((0.2 * s, 0.92, 1.95), (0.38 * s, 0.9, 1.78), (0.5 * s, 0.96, 1.62), 8), 0.036, 0.45, 6).horn("head", bend((0.17 * s, 0.82, 2.0), (0.3 * s, 0.74, 1.88), (0.38 * s, 0.72, 1.74), 7), 0.028, 0.45, 6)
        for i, z in enumerate((2.72, 2.62, 2.53, 2.44, 2.36, 2.28)): l = 0.13 if i == 0 else 0.075; x = 0.075 + (2.72 - z) * 0.07; y = 0.835 + (2.72 - z) * 0.12; b.horn("head", bend((x * s, y, z), (x * s * 1.05, y - l * 0.6, z + 0.01), (x * s, y - l, z - 0.015), 5), 0.02, 0.8, 5); y2 = 0.66 + (2.62 - z) * 0.34; b.horn("jaw", bend((x * s * 0.8, y2, z - 0.08), (x * s * 0.84, y2 + l * 0.5, z - 0.08), (x * s * 0.8, y2 + l * 0.95, z - 0.1), 5), 0.018, 0.8, 5)
        for x in (-0.075, 0, 0.075):
            c = 0.46 + x * 1.5; b.horn(f"paw{side}", bend((c * s, -0.9, 0.84), (c * s, -0.93, 0.98), (c * s, -1.08, 1.0), 6), 0.032, 0.7, 6); c = 0.46 + x * 1.6; b.horn(f"hock{side}", bend((c * s, -1.06, -0.6), (c * s, -1.1, -0.45), (c * s, -1.25, -0.44), 6), 0.034, 0.7, 6)
        # wings: arm, long fingers, and skin between them
        sh, el, wr = np.array([0.45 * s, 0.38, 0.5]), np.array([1.25 * s, 0.62, 0.25]), np.array([2.2 * s, 0.8, 0.85]); W1, W2, W3, CH, HP = (b.one(q) for q in (f"wing{side}", f"elbow{side}", f"wrist{side}", "chest", "hips"))
        b.horn(f"wing{side}", bend(sh, (sh + el) / 2 + [0, 0.08, 0], el, 8), 0.095, 0.25, 9, 0.62).horn(f"elbow{side}", bend(el, (el + wr) / 2 + [0, 0.06, 0.02], wr, 8), 0.066, 0.25, 9, 0.7).horn(f"wrist{side}", bend(wr, wr + [0.02 * s, 0.14, 0.14], wr + [0.1 * s, 0.1, 0.34], 6), 0.04, 0.6, 6)
        tips = [np.array(q) * [s, 1, 1] for q in ((4.35, 0.62, 0.55), (4.0, 0.42, -0.75), (3.15, 0.3, -1.55), (2.05, 0.2, -1.75), (1.05, 0.1, -1.6))]
        for i, q in enumerate(tips[:4]): b.horn(np.array([W3] * 9), bend(wr, (wr + q) / 2 + np.array([0.12 * s, 0.14, 0.16 - 0.05 * i]), q, 9), 0.042 - 0.005 * i, 0.3, 6, 0.12)
        spoke = lambda i, t: bend(wr, (wr + tips[i]) / 2 + np.array([0.12 * s, 0.14, 0.16 - 0.05 * i]), tips[i], 9)[int(round(t * 8))]
        for i in range(3): rows = [[spoke(i, t) * (1 - m) + spoke(i + 1, t) * m + (wr - (tips[i] + tips[i + 1]) / 2) * 0.17 * np.sin(np.pi * m) * t ** 2 - np.array([0, 0.07, 0]) * np.sin(np.pi * m) * t for m in np.linspace(0, 1, 9)] for t in np.linspace(0, 1, 9)]; b.web(rows, np.tile(W3, (81, 1)))
        # from the arm back to the body
        lead = np.concatenate([bend(sh, (sh + el) / 2 + [0, 0.08, 0], el, 7), bend(el, (el + wr) / 2 + [0, 0.06, 0.02], wr, 7)[1:]]); trail = np.concatenate([bend([0.24 * s, 0.08, -0.95], (np.array([0.24 * s, 0.08, -0.95]) + tips[4]) / 2 + [0, 0, 0.22], tips[4], 7), bend(tips[4], (tips[4] + tips[3]) / 2 + [0, 0, 0.26], tips[3], 7)[1:]])
        rows, ws = [], []
        for i in range(13):
            k = i / 12
            for j in range(9): m = j / 8; rows.append(lead[i] * (1 - m) + trail[i] * m - np.array([0, 0.1, 0]) * np.sin(np.pi * m) * np.sin(np.pi * min(1, k + 0.15))); arm = W1 * max(0, 1 - k * 2) + W2 * (1 - abs(k * 2 - 1)) + W3 * max(0, k * 2 - 1); body_ = HP if m > 0.5 else CH; f_ = max(0, 1 - k * 3) * (0.3 + 0.7 * m); ws.append(arm * (1 - f_) + body_ * f_)
        b.web(np.array(rows).reshape(13, 9, 3), ws)
        b.horn(f"elbow{side}", bend(el, el + [0, 0.02, -0.12], el + [0.02 * s, -0.04, -0.3], 5), 0.035, 0.55, 6)
    # spikes from head to tail
    spine = [("neck3", 0, 1.1, 1.85), ("neck3", 0, 0.99, 1.66), ("neck2", 0, 0.83, 1.46), ("neck2", 0, 0.68, 1.27), ("neck1", 0, 0.58, 1.05), ("neck1", 0, 0.5, 0.82), ("chest", 0, 0.47, 0.55), ("chest", 0, 0.44, 0.25), ("chest", 0, 0.4, -0.05), ("hips", 0, 0.36, -0.35), ("hips", 0, 0.31, -0.65), ("hips", 0, 0.27, -0.95), ("tail1", 0, 0.24, -1.25), ("tail1", 0, 0.21, -1.55), ("tail2", 0, 0.18, -1.9), ("tail2", 0, 0.16, -2.2), ("tail3", 0, 0.16, -2.55), ("tail3", 0, 0.14, -2.85), ("tail4", 0, 0.16, -3.2), ("tail4", 0, 0.17, -3.5)]
    for i, (bone, x, y, z) in enumerate(spine): l = 0.16 + 0.2 * np.sin(np.pi * min(1, (i + 2) / 13)); b.horn(bone, bend((x, y - 0.05, z), (x, y + l * 0.6, z - 0.03), (x, y + l, z - l * 0.85), 6), 0.05 * (0.6 + l), 0.45, 6)
    for s in (1, -1): b.horn("tail4", bend((0, 0.13, -3.75), (0.14 * s, 0.13, -3.92), (0.2 * s, 0.16, -4.2), 6), 0.045, 0.5, 6)
    b.horn("tail4", bend((0, 0.14, -3.85), (0, 0.16, -4.1), (0, 0.2, -4.4), 6), 0.04, 0.5, 6)
    return b

# write them all into one file

buffers, views, accessors, meshes, skins, nodes, roots = bytearray(), [], [], [], [], [], []
def accessor(a, kind, comp, target=None, bounds=False):
    while len(buffers) % 4: buffers.append(0)
    views.append({"buffer": 0, "byteOffset": len(buffers), "byteLength": a.nbytes, **({"target": target} if target else {})}); buffers.extend(a.tobytes()); accessors.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(a), "type": kind, **({"min": a.min(0).tolist(), "max": a.max(0).tolist()} if bounds else {})}); return len(accessors) - 1
def write(b, colour=None):
    top = np.argsort(-b.w, 1)[:, :4]; w = np.take_along_axis(b.w, top, 1) if b.w.shape[1] >= 4 else np.pad(b.w, ((0, 0), (0, 4 - b.w.shape[1]))); top = top if b.w.shape[1] >= 4 else np.zeros((len(b.w), 4), int); w = w / w.sum(1, keepdims=True); glow = np.stack([b.c] * 3, 1) if colour is None else colour(b)
    attributes = {"POSITION": accessor(b.p.astype("<f4"), "VEC3", 5126, 34962, True), "NORMAL": accessor(unit(b.n).astype("<f4"), "VEC3", 5126, 34962), "COLOR_0": accessor(glow.astype("<f4"), "VEC3", 5126, 34962)}
    still = len(b.bones) < 2
    if not still: attributes |= {"JOINTS_0": accessor(top.astype("u1"), "VEC4", 5121, 34962), "WEIGHTS_0": accessor(w.astype("<f4"), "VEC4", 5126, 34962)}
    meshes.append({"name": b.name, "primitives": [{"attributes": attributes, "indices": accessor(b.f.astype("<u4").reshape(-1), "SCALAR", 5125, 34963), "material": 0}]}); group = len(nodes); nodes.append({"name": b.name, "children": [group + 1]}); nodes.append({"name": f"{b.name} mesh", "mesh": len(meshes) - 1}); roots.append(group)
    if not still:
        first = len(nodes); at = {q[0]: q[1] for q in b.bones}
        for name, p, parent in b.bones: nodes.append({"name": name, "translation": (p - (at[parent] if parent else 0)).astype(float).tolist()})
        for i, (name, _, parent) in enumerate(b.bones):
            if parent: nodes[first + b.index(parent)].setdefault("children", []).append(first + i)
        nodes[group]["children"].append(first); inv = np.tile(np.eye(4), (len(b.bones), 1, 1)); inv[:, :3, 3] = -np.array([q[1] for q in b.bones]); skins.append({"joints": [first + i for i in range(len(b.bones))], "inverseBindMatrices": accessor(inv.transpose(0, 2, 1).astype("<f4").reshape(-1, 16), "MAT4", 5126)}); nodes[group + 1]["skin"] = len(skins) - 1
    print(b.name, len(b.p), "points", len(b.f), "triangles")

for b in (hound("wolf", 1.0, 1.0, 0.86, 1.0, 1.06, 1.15, 1.0, 1500, 0.15, 0.027), hound("fox", 0.7, 0.78, 0.86, 1.5, 0.8, 1.75, 1.35, 950, 0.11, 0.025), werewolf(), bird(), bat(), dragon()): write(b)
def save(path):
    while len(buffers) % 4: buffers.append(0)
    g = {"asset": {"version": "2.0", "generator": "highmoor beasts.py"}, "scene": 0, "scenes": [{"nodes": roots}], "nodes": nodes, "meshes": meshes, "skins": skins, "materials": [{"name": "spirit", "doubleSided": True}], "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(buffers)}]}
    head = json.dumps(g, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4)
    open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(buffers)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(buffers), b"BIN\0") + buffers)
    for l in (buffers, views, accessors, meshes, skins, nodes, roots): l.clear()

def feathers(b):
    """Brown back, pale belly, dark stripes on the wings."""
    p, n = b.p, b.n; back, belly, dark = np.array([0.27, 0.16, 0.09]), np.array([0.72, 0.62, 0.5]), np.array([0.07, 0.045, 0.035]); up = np.clip(p[:, 1] * 14 + 0.45 + n[:, 1] * 0.25, 0, 1)[:, None]; c = belly * (1 - up) + back * up
    wing = (b.c > 0.15) & (b.c < 0.5); stripe = (0.5 + 0.5 * np.sin(np.abs(p[:, 0]) * 95))[:, None]; c = np.where(wing[:, None], back * (0.55 + 0.75 * stripe), c); c = np.where((p[:, 2] > 0.285)[:, None], dark, c); return np.where((b.c > 0.9)[:, None], 0.004, c)
save(sys.argv[1])
if len(sys.argv) > 2:
    b = bird(); b.name = "sparrow"; write(b, feathers); save(sys.argv[2])

# Mimi's dream animals. colour is a map: red = pale fur, green = eyes and nose, blue = pink skin

def pet(name, fat, leg, tail, tail_r, head, fur_l):
    b = Beast(name).bone("hips", (0, 0.78, -0.42)).bone("spine", (0, 0.82, -0.1), "hips").bone("chest", (0, 0.8, 0.22), "spine").bone("neck", (0, 0.9, 0.42), "chest").bone("head", (0, 1.05, 0.6), "neck").bone("jaw", (0, 1.0, 0.64), "head")
    for i in range(3): b.bone(f"tail{i + 1}", tail[i], f"tail{i}" if i else "hips")
    for s, side in ((1, "Left"), (-1, "Right")):
        b.bone(f"arm{side}", (0.12 * s, 0.72, 0.3), "chest").bone(f"fore{side}", (0.13 * s, 0.47, 0.22), f"arm{side}").bone(f"paw{side}", (0.13 * s, 0.16, 0.27), f"fore{side}")
        b.bone(f"thigh{side}", (0.11 * s, 0.76, -0.42), "hips").bone(f"shin{side}", (0.14 * s, 0.5, -0.3), f"thigh{side}").bone(f"hock{side}", (0.14 * s, 0.27, -0.52), f"shin{side}").bone(f"toes{side}", (0.14 * s, 0.07, -0.48), f"hock{side}")
    F, L = fat, leg; b.limb("chest", (0, 0.76, 0.27), (0, 0.78, 0.08), 0.19 * F, 0.185 * F).limb("spine", (0, 0.79, 0.1), (0, 0.81, -0.2), 0.18 * F, 0.16 * F).limb("hips", (0, 0.8, -0.2), (0, 0.79, -0.43), 0.165 * F, 0.165 * F)
    b.limb("neck", (0, 0.84, 0.32), (0, 1.0, 0.54), 0.155 * F, 0.115 * F)
    b.both("arm", (0.1, 0.74, 0.29), (0.13, 0.47, 0.22), 0.1 * L, 0.055 * L).both("fore", (0.13, 0.47, 0.22), (0.13, 0.16, 0.27), 0.052 * L, 0.038 * L).both("paw", (0.13, 0.13, 0.27), (0.13, 0.055, 0.31), 0.04 * L, 0.052 * L)
    b.both("thigh", (0.09, 0.78, -0.42), (0.14, 0.52, -0.31), 0.135 * L, 0.08 * L).both("shin", (0.14, 0.52, -0.31), (0.14, 0.28, -0.51), 0.07 * L, 0.037 * L).both("hock", (0.14, 0.28, -0.51), (0.14, 0.08, -0.47), 0.037 * L, 0.036 * L).both("toes", (0.14, 0.055, -0.47), (0.14, 0.05, -0.4), 0.045 * L, 0.05 * L)
    for i in range(3): b.limb(f"tail{i + 1}", tail[i], tail[i + 1], tail_r[i], tail_r[i + 1])
    later = head(b); b.sculpt(0.022, {0: 0.03, 1: 0.016, 2: 0.008}, 1.0)
    b.fur(900, fur_l, lambda p: np.clip((p[:, 1] - 0.45) * 2.4, 0.06, 1) * np.where(p[:, 2] > 0.6, 0.12, 1), lambda p: unit(np.array([p[0] * 0.8, -0.3 + (0.6 if p[2] < -0.58 else 0), -1.0])), 0.2, 0.22); later()
    return b
at_head = lambda a, u, v: (a, 1.09 + u, 0.66 + v)
def cat_face(b):
    q = at_head; b.limb("head", q(0, 0.01, -0.03), q(0, 0.0, 0.03), 0.14, 0.135, 1).limb("jaw", q(0, -0.095, 0.06), q(0, -0.09, 0.1), 0.045, 0.036, 1)
    for m in (1, -1): b.limb("head", q(0.055 * m, -0.045, 0.06), q(0.06 * m, -0.04, 0.05), 0.07, 0.07, 1).limb("head", q(0.024 * m, -0.055, 0.13), q(0.022 * m, -0.057, 0.14), 0.036, 0.034, 1).limb("head", q(0.075 * m, 0.09, -0.02), q(0.115 * m, 0.25, -0.035), 0.066, 0.006, 2, (1, 1, 2.3))
    def later():
        b.ball("head", q(0, -0.028, 0.172), 0.017, 0.8, (1.2, 0.75, 0.7))
        for m in (1, -1):
            b.ball("head", q(0.064 * m, 0.024, 0.136), 0.038, 1.0, (0.92, 1.05, 0.7)).ball("head", q(0.069 * m, 0.024, 0.155), 0.021, 0.9, (0.5, 1.2, 0.5))
            for i in range(3): b.horn("head", bend(q(0.045 * m, -0.05, 0.145), q(0.12 * m, -0.045 + i * 0.012, 0.15), q(0.2 * m, -0.075 + i * 0.035, 0.11), 5), 0.0035, 0.3, 4)
    return later
def dog_face(b):
    q = at_head; b.limb("head", q(0, 0.02, -0.04), q(0, 0.015, 0.02), 0.138, 0.13, 1).limb("head", q(0, -0.03, 0.06), q(0, -0.045, 0.2), 0.082, 0.054, 1).limb("jaw", q(0, -0.115, 0.06), q(0, -0.14, 0.175), 0.046, 0.033, 1)
    for m in (1, -1): b.limb("head", q(0.05 * m, -0.05, 0.03), q(0.06 * m, -0.05, 0.0), 0.075, 0.07, 1).limb("head", q(0.09 * m, 0.1, -0.03), q(0.165 * m, 0.09, -0.01), 0.055, 0.052, 2, (1, 1, 1.5)).limb("head", q(0.165 * m, 0.09, -0.01), q(0.185 * m, -0.06, 0.02), 0.052, 0.042, 2, (1.6, 1, 1))
    def later():
        b.ball("head", q(0, -0.012, 0.25), 0.029, 0.9, (1.15, 0.8, 0.8)).ball("jaw", q(0, -0.112, 0.17), 0.05, 0.8, (0.62, 0.22, 1.5))
        for m in (1, -1): b.ball("head", q(0.062 * m, 0.048, 0.122), 0.03, 1.0, (0.9, 1.05, 0.7)).ball("head", q(0.066 * m, 0.048, 0.137), 0.021, 0.9, (0.85, 1.0, 0.5))
    return later
def coat(b):
    p, n = b.p, b.n; blot = np.sin(p[:, 2] * 9 + 1) * np.cos(p[:, 1] * 7 + p[:, 2] * 4) + 0.5 * np.sin(p[:, 0] * 17 + p[:, 2] * 5); y = p[:, 1]
    pale = np.clip((0.7 - y) * 5 - n[:, 1] * 0.8, 0, 1) * (np.abs(p[:, 2]) < 0.55) + np.clip((0.2 - y) * 14, 0, 1) + np.clip((p[:, 2] - 0.7) * 9, 0, 1) * np.clip((1.13 - y) * 13, 0, 1) + np.clip((p[:, 2] - 0.4) * 5, 0, 1) * (y < 0.86) + np.clip((blot - 0.75) * 4, 0, 1) * 0.8
    eye, pupil, pink, whisker = (abs(b.c - v) < 0.01 for v in (1.0, 0.9, 0.8, 0.3)); c = np.stack([np.clip(pale, 0, 1), pale * 0, pale * 0], 1); c[eye] = [0, 0.5, 0]; c[pupil] = [0, 1, 0]; c[pink] = [0, 0, 1]; c[whisker] = [1, 0, 0]
    inner = (y > 1.17) & (n[:, 2] > 0.55) & (np.abs(p[:, 0]) > 0.05) & (b.c < 0.01) & (b.name == "cat"); c[inner] = [0.2, 0, 0.75]; return c
if len(sys.argv) > 3:
    write(pet("cat", 0.84, 0.9, ((0, 0.86, -0.56), (0, 1.02, -0.72), (0, 1.26, -0.74), (0, 1.44, -0.62)), (0.05, 0.045, 0.042, 0.03), cat_face, 0.055), coat)
    write(pet("dog", 1.0, 1.05, ((0, 0.87, -0.55), (0, 1.0, -0.68), (0, 1.16, -0.7), (0, 1.27, -0.6)), (0.06, 0.07, 0.066, 0.03), dog_face, 0.075), coat); save(sys.argv[3])
