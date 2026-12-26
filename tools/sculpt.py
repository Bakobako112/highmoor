"""Sculpting: simple shapes melted together, with bones, fur and claws. z is forward, y is up."""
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
