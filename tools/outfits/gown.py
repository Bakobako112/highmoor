# Alina: starry gown, bodice, sheer cape, petal shoulders, tall boots and long loose hair

from PIL import ImageDraw
SILVER, NAVY, VIOLET, ICE = rgb("#c9d3ea"), rgb(S["gown"]), rgb(S["lining"]), rgb("#d9ecff")
ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
grid = lambda n: tuple(a[::1] for a in np.meshgrid((np.arange(n) + 0.5) / n, 1 - (np.arange(n) + 0.5) / n))
pick = lambda **k: (lambda v: v / v.sum())(np.array([k.get(KEEP[o], 0) for o in order], float))

def specks(size, count, seed, big=0.05, wide=1.0):
    """Tiny stars. A few are larger, with four rays."""
    r = np.random.default_rng(seed); i = Image.new("L", (size, size)); d = ImageDraw.Draw(i)
    for _ in range(count):
        x, y = r.random(2) * size; s = r.uniform(0.5, 1.5) * size / 1024; b = int(r.uniform(90, 255))
        d.ellipse([x - s * wide, y - s, x + s * wide, y + s], fill=b)
        if r.random() < big:
            l = r.uniform(6, 13) * size / 1024
            d.line([x - l * wide, y, x + l * wide, y], fill=150); d.line([x, y - l, x, y + l], fill=190); d.ellipse([x - 2 * wide, y - 2, x + 2 * wide, y + 2], fill=255)
    return np.asarray(i.filter(ImageFilter.GaussianBlur(0.6)), float) / 255 * 1.35

def constellations(size, groups_, seed):
    r = np.random.default_rng(seed); i = Image.new("L", (size, size)); d = ImageDraw.Draw(i)
    for _ in range(groups_):
        c = r.uniform(0.12, 0.88, 2) * size; pts = [c]
        for _ in range(r.integers(4, 7)): a = r.uniform(0, tau); pts.append(pts[-1] + np.array([np.cos(a), np.sin(a)]) * r.uniform(0.05, 0.1) * size)
        d.line([tuple(p) for p in pts], fill=120, width=max(1, size // 700))
        for p in pts: s = r.uniform(2.2, 4.4) * size / 1024; d.ellipse([p[0] - s, p[1] - s, p[0] + s, p[1] + s], fill=255)
    return np.asarray(i.filter(ImageFilter.GaussianBlur(0.7)), float) / 255

def surface(colour, height, strength, rough, metal=None, glow=None, alpha=None, quality=88, extra=None):
    c = np.clip(colour, 0, 255); img = Image.fromarray(c.astype("uint8"))
    if alpha is not None: img.putalpha(Image.fromarray((np.clip(alpha, 0, 1) * 255).astype("uint8")))
    m = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(img, quality), "metallicFactor": 0, "roughnessFactor": rough if np.ndim(rough) == 0 else 1}, **(extra or {})}
    if height is not None: m["normalTexture"] = {**image(normal_map(height, strength), 86), "scale": 1.0}
    if metal is not None:
        g = np.broadcast_to(np.asarray(rough, float), metal.shape)
        m["pbrMetallicRoughness"] |= {"metallicFactor": 1, "roughnessFactor": 1, "metallicRoughnessTexture": image(Image.fromarray((np.stack([g * 0, g, metal], -1) * 255).clip(0, 255).astype("uint8")).resize((512, 512), Image.LANCZOS), 88)}
    if glow is not None: m |= {"emissiveTexture": image(Image.fromarray(np.clip(glow, 0, 255).astype("uint8")), 84), "emissiveFactor": [1, 1, 1]}
    if alpha is not None: m |= {"alphaMode": "BLEND"}
    return m

def sheet(name, point, nu, nv, weights, material, flip=False, normals_from=None):
    """Cloth made from a formula: point(u, v) for u, v in 0..1, v = 1 at the top."""
    uu, vv = np.meshgrid(np.linspace(0, 1, nu), np.linspace(1, 0, nv)); p = point(uu.ravel(), vv.ravel())
    q = [[i * nu + k, i * nu + k + 1, (i + 1) * nu + k + 1, (i + 1) * nu + k] for i in range(nv - 1) for k in range(nu - 1)]
    if flip: q = [f[::-1] for f in q]
    add(name, to_mesh(p, np.stack([uu.ravel(), vv.ravel()], 1), [[(x, x) for x in f] for f in q], weights(p, vv.ravel())), material)
    return p

# skin that shows: shoulders, arms, hands and a little of the legs

source2 = source.resize((1024, 1024), Image.LANCZOS); base = np.asarray(source2, float)
grey = base.mean(-1, keepdims=True); base = (grey + (base - grey) * 1.12) * (rgb(S["tone"]) / np.array([214, 168, 141]))
in_head = {id(f) for f in head_faces}
armish = weight_of("arm", "forearm", "hand", "thumb", "index", "middle", "ring", "pinky")
def shows(f):
    if id(f) in in_head: return False
    v = [a for a, _ in f]; c = verts[v].mean(0)
    return armish[v].mean() > 0.5 or c[1] > 4.25 or -2.3 < c[1] < -0.2
skin_faces = [f for f in groups["body"] if shows(f)]
place2, covered2 = locate(skin_faces, uvs, 1024, 1024)
# keep only the fine detail of the old picture
soft2 = np.asarray(Image.fromarray(np.clip(base, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(7)), float); fine2 = np.clip(base / np.maximum(soft2, 1), 0.93, 1.05) ** 0.7
base = even * fine2
base *= 1 + ((noise3(place2, 46, 1.0) * 0.02 + noise3(place2, 2.4, 9.0) * 0.012) * covered2)[..., None]
base = np.where(covered2[..., None], base, np.asarray(Image.fromarray(np.clip(base, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(6)), float))
add("skin", to_mesh(verts, uvs, skin_faces, full, body_n), {"pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.clip(base, 0, 255).astype("uint8")), 90), "metallicFactor": 0, "roughnessFactor": 0.5}})

# bodice

side_angle = lambda p, cz=0.45: np.arctan2(p[..., 0], p[..., 2] - cz)
def neckline(a):
    """Height of the top edge: a soft heart shape in front, lower at the back."""
    a = np.abs(a); return np.interp(a, [0, 0.16, 0.5, 0.85, 1.25, 1.7, 2.4, np.pi], [4.62, 4.74, 5.02, 5.06, 4.86, 4.66, 4.6, 4.6])
def bottom(a): a = np.abs(a); return np.interp(a, [0, 0.35, 0.9, 1.6, np.pi], [0.62, 1.05, 1.5, 1.68, 1.55])
torso_only = part_of(tw, "arm", "forearm", "hand")
bod = [f for f in tf if torso_only[f].mean() < 0.42 and abs(centre(f)[0]) < 2.0 and bottom(side_angle(centre(f))) - 0.03 < centre(f)[1] < neckline(side_angle(centre(f))) + 0.03]
shape_p = relax(tp, tf, 14, np.full(len(tp), 0.45)); near_torso = np.flatnonzero((torso_only < 0.3) & (np.abs(tp[:, 0]) < 2.1) & (tp[:, 1] > 0) & (tp[:, 1] < 5.7))
ta, ty = side_angle(shape_p[near_torso]), shape_p[near_torso, 1]; tr = np.hypot(shape_p[near_torso, 0], shape_p[near_torso, 2] - 0.45)
def on_torso(a, y):
    """Distance from the middle of the body, and bone weights, at an angle and height."""
    d = (((a[:, None] - ta[None] + np.pi) % tau - np.pi) * 1.5) ** 2 + (y[:, None] - ty[None]) ** 2; k = np.argpartition(d, 10, axis=1)[:, :10]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.05) + 1e-9
    w /= w.sum(1, keepdims=True); return (tr[k] * w).sum(1), (tw[near_torso][k] * w[..., None]).sum(1)
bod = [f for f in tf if torso_only[f].mean() < 0.42 and abs(centre(f)[0]) < 2.0 and bottom(side_angle(centre(f))) < centre(f)[1] < neckline(side_angle(centre(f)))]
N = 1024; gu, gv = grid(N); LO, HI = 0.5, 5.2
ga = (gu - 0.5) * tau; gy = bottom(ga) + gv * (neckline(ga) - bottom(ga))
seam = np.zeros((N, N))
for at in (0.0, 0.3, 0.72, 1.25, 1.9, 2.6):
    curve = at * (0.72 + 0.3 * np.abs(gy - 3.0) / 2) if at else 0
    seam = np.maximum(seam, np.exp(-((np.abs(ga) - curve) / 0.022) ** 2))
edge = np.maximum(ramp(gy, neckline(ga) - 0.2, neckline(ga) - 0.15), ramp(-gy, -bottom(ga) - 0.17, -bottom(ga) - 0.12))
swirl = np.exp(-((np.sin(np.abs(ga) * 9 + np.sin(gy * 2.6) * 1.7 + gy * 1.3)) / 0.13) ** 2) * ramp(np.abs(ga), 0.2, 0.35) * ramp(-np.abs(ga), -1.7, -1.4) * 0.5
satin = fbm(N, 5, 51, 5)
trimmed = np.clip(edge + seam * 0.8, 0, 1)
c = NAVY * (0.85 + (satin - 0.5)[..., None] * 0.35 + ((gy - LO) / (HI - LO))[..., None] * 0.35)
c = c * (1 - swirl[..., None] * 0.5) + SILVER * 0.75 * swirl[..., None] * 0.5
c = c * (1 - trimmed[..., None]) + SILVER * trimmed[..., None]
tiny = specks(N, 420, 61, 0.03) * (1 - trimmed)
height = edge * 0.6 + seam * 0.7 + swirl * 0.25 + satin * 0.2
def bodice(depth):
    def point(u, v):
        a = (u - 0.5) * tau; lo, hi = bottom(a), neckline(a); y = lo + (hi - lo) * v; r = on_torso(a, y)[0] + 0.17 - depth; return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
    return point
def bodice_w(p, v): return on_torso(side_angle(p), p[:, 1])[1]
sheet("bodice", bodice(0), 150, 46, bodice_w, surface(c + tiny[..., None] * 160, height, 2.2, 0.42 - trimmed * 0.1, trimmed * 0.85 + swirl * 0.3, tiny[..., None] * rgb("#bcd0ff") * 0.8))
sheet("bodice inside", bodice(0.07), 150, 12, bodice_w, {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.02, 0.02, 0.09, 1], "metallicFactor": 0, "roughnessFactor": 0.8}}, flip=True)
rim_line = bodice(-0.015)(np.linspace(0, 1, 121), np.ones(121)); tube(rim_line, 0.045, 1, lambda q: on_torso(side_angle(q[None]), np.array([min(q[1], 5.0)]))[1][0], {"pbrMetallicRoughness": {"baseColorFactor": [*(SILVER / 255) ** 2.2, 1], "metallicFactor": 0.95, "roughnessFactor": 0.28}}, "bodice rim", 8, 8, 0)

plain_navy = fabric("#17163a", weave * 0.3 + fbm(512, 5, 7) * 0.5, 0.8, 0.2, 0.7)
garment("shorts", tp, tw, [f for f in tf if torso_only[f].mean() < 0.3 and -0.9 < centre(f)[1] < 1.9 and abs(centre(f)[0]) < 2.2], 0.05, plain_navy, 0.5, 0)

# high collar, joined to the bodice by two bands
def ring_uv(lo, hi, cz): return lambda p, w: (side_angle(p, cz) / tau + 0.5, (p[:, 1] - lo) / (hi - lo))
def banded(w_, h_, base_colour, edges=0.16):
    u, v = grid(256); e = np.clip(ramp(v, 1 - edges, 1 - edges * 0.7) + ramp(-v, -edges, -edges * 0.7), 0, 1)
    return surface(base_colour * (1 - e[..., None]) + SILVER * e[..., None], e * 0.6, 1.6, 0.4 - e * 0.1, e * 0.85)
col_lo, col_hi = 5.92, 6.62
near_neck = np.flatnonzero((np.abs(tp[:, 1] - 6.3) < 0.45) & (np.abs(tp[:, 0]) < 1.0)); na, ny = side_angle(tp[near_neck], 0.08), tp[near_neck, 1]; nr = np.hypot(tp[near_neck, 0], tp[near_neck, 2] - 0.08)
def collar(u, v):
    a = (u - 0.5) * tau; y = col_lo - 0.14 * np.cos(a) + (col_hi - col_lo + 0.1 * np.cos(a)) * v; d = (((a[:, None] - na[None] + np.pi) % tau - np.pi) * 1.2) ** 2 + ((np.maximum(y, 6.12)[:, None] - ny[None]) * 1.5) ** 2; w = np.exp(-d / 0.03) + 1e-12
    r = (w * nr).sum(1) / w.sum(1) + 0.08 + 0.1 * (1 - v) ** 2 + 0.04 * v ** 2; r = np.minimum(r, 0.86 + 0.16 * (1 - v)); return np.stack([np.sin(a) * r, y, 0.08 + np.cos(a) * r], -1)
sheet("collar", collar, 80, 10, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.3), ("chest", 0.7))), banded(1, 1, NAVY))

front_points = np.concatenate([tp[(tp[:, 2] > 0.1) & (np.abs(tp[:, 0]) < 2.2) & (tp[:, 1] > 0)]])
def front_z(x, y):
    d = ((front_points[:, :2] - [x, y]) ** 2).sum(1); k = np.argsort(d)[:6]; w = 1 / (d[k] + 0.003); return (front_points[k, 2] * w).sum() / w.sum()
for s in (-1, 1):
    line = [np.array([s * np.interp(t, [0, 1], [0.42, 1.08]), np.interp(t, [0, 1], [6.02, 4.92]), 0]) for t in np.linspace(0, 1, 16)]
    for q in line: q[2] = front_z(q[0], q[1]) + 0.05
    tube(line, 0.085, 0.45, lambda q: one(("chest", 1)), {"pbrMetallicRoughness": {"baseColorFactor": [*(SILVER / 255) ** 2.2, 1], "metallicFactor": 0.9, "roughnessFactor": 0.32}}, f"band{s}", 1, 8, 0)

# sleeves start below the shoulder

def along_arm(p):
    out = np.zeros(len(p)); ang = np.zeros(len(p))
    for s, side in ((1, "Left"), (-1, "Right")):
        a, b, c_ = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in ("arm", "forearm", "hand"))
        mine = p[:, 0] * s > 0; q = p[mine]
        u1, u2 = (b - a) / np.linalg.norm(b - a), (c_ - b) / np.linalg.norm(c_ - b)
        t1, t2 = (q - a) @ u1 / np.linalg.norm(b - a), (q - b) @ u2 / np.linalg.norm(c_ - b)
        fore = t1 > 1 - 0.12 * 0; t = np.where(t2 > 0, 1 + t2, np.minimum(t1, 1.0))
        axis = np.where((t2 > 0)[:, None], u2, u1); origin = np.where((t2 > 0)[:, None], b, a); r = q - origin
        e1 = np.cross(axis, [0, 0, 1.0]); e1 /= np.linalg.norm(e1, axis=1, keepdims=True); e2 = np.cross(e1, axis)
        out[mine] = t; ang[mine] = np.arctan2((r * e1).sum(1), (r * e2).sum(1))
    return out, ang
arm_t, _ = along_arm(tp); TOP, WRIST = 0.42, 1.95
sl = [f for f in tf if part_of(tw, "arm", "forearm", "hand")[f].mean() > 0.6 and abs(centre(f)[0]) > 1.9 and TOP < arm_t[f].mean() < WRIST]
def sleeve_trim(q, w):
    side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]
    a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in (("arm", "forearm") if t < 1 else ("forearm", "hand")))
    return q + (b - a) * ((TOP if t < 1 else WRIST - 1) - (t if t < 1 else t - 1))
u, v = grid(512); t = TOP + (1 - v) * (WRIST - TOP)
cuff = np.clip(ramp(-t, -TOP - 0.1, -TOP - 0.07) + ramp(t, WRIST - 0.12, WRIST - 0.09), 0, 1)
lace = np.exp(-((np.sin(u * tau * 3 + np.sin(t * 9) * 1.2)) / 0.12) ** 2) * ramp(t, 1.45, 1.8) * 0.8
s_ = np.clip(cuff + lace, 0, 1); tiny = specks(512, 130, 9, 0) * (1 - s_)
garment("sleeves", tp, tw, sl, 0.055, surface((NAVY * (0.9 + (fbm(512, 5, 3) - 0.5)[..., None] * 0.4)) * (1 - s_[..., None]) + SILVER * s_[..., None] + tiny[..., None] * 150, s_ * 0.5 + fbm(512, 5, 13, 6) * 0.5, 1.6, 0.5 - s_ * 0.15, s_ * 0.85, tiny[..., None] * rgb("#bcd0ff") * 0.7),
        thickness=0.05, folds=0.02, trim=sleeve_trim, uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - TOP) / (WRIST - TOP)))(*along_arm(p)))

# tall boots with a heel

leg_x = lambda y: np.interp(y, [-8.2, -7.48, -3.27, 0.66], [1.69, 1.69, 1.4, 0.97]); leg_z = lambda y: np.interp(y, [-8.2, -7.48, -3.27, 0.66], [0.4, 0.25, 0.49, 0.17])
leg_angle = lambda p: np.arctan2((p[..., 0] - np.sign(p[..., 0]) * leg_x(p[..., 1])) * np.sign(p[..., 0]), p[..., 2] - leg_z(p[..., 1]))
boot_top = lambda a: -1.75 + 0.5 * np.maximum(0, np.cos(a)) ** 3
bt = [f for f in tf if torso_only[f].mean() < 0.1 and centre(f)[1] < boot_top(leg_angle(centre(f)))]
def boot_shape(p, w): return 0.085 + 0.05 * ramp(p[:, 1], -2.6, -1.7)
def boot_trim(q, w): return np.array([q[0], boot_top(leg_angle(q)), q[2]]) if q[1] > -3 else q
u, v = grid(512); a = (u - 0.5) * tau; y = -8.3 + v * 7.2
top_edge = ramp(y, boot_top(a) - 0.24, boot_top(a) - 0.18); bands = np.exp(-((np.sin((y * 1.15 + np.abs(a) * 0.8) * 2.2)) / 0.07) ** 2) * ramp(np.cos(a), -0.2, 0.3)
sole = ramp(-y, 8.02, 8.1); e = np.clip(top_edge + bands * 0.85, 0, 1); hide = fbm(512, 6, 17, 20)
c = rgb(S["boots"]) * (0.86 + (hide - 0.5)[..., None] * 0.22 + ramp(np.cos(a), -1, 1)[..., None] * 0.16); c = c * (1 - e[..., None]) + rgb("#eef4ff") * e[..., None]; c = c * (1 - sole[..., None] * 0.7)
def pointed(p):
    k = np.clip((p[:, 2] - 1.0) / 1.2, 0, 1) * (p[:, 1] < -7.0); q = p.copy(); fx = np.sign(p[:, 0]) * 1.86
    q[:, 0] = fx + (p[:, 0] - fx) * (1 - 0.42 * k); q[:, 2] += 0.3 * k ** 2; return q
garment("boots", pointed(relax(tp, tf, 6, 0.4 * (tp[:, 1] < -7.2))), tw, bt, boot_shape, surface(c, e * 0.7 + hide * 0.12, 1.7, 0.36 - e * 0.1, 0.25 + e * 0.6), thickness=0.06, trim=boot_trim, uv=lambda p, w: (leg_angle(p) / tau + 0.5, (p[:, 1] + 8.3) / 7.2))
hp, hf = [], []
for s in (-1, 1):
    start = len(hp); foot = heads[index["foot.L"]] * [s, 1, 1]
    for yy_, r in ((-7.75, 0.42), (-8.1, 0.36), (-8.45, 0.2), (-8.95, 0.12), (-9.05, 0.13)):
        for k in range(12): hp.append([foot[0] + r * np.sin(k / 12 * tau), yy_, foot[2] - 0.42 + r * np.cos(k / 12 * tau) * 0.9 + (yy_ + 8) * -0.05])
    hf += [[(start + i * 12 + k, 0), (start + (i + 1) * 12 + k, 0), (start + (i + 1) * 12 + (k + 1) % 12, 0), (start + i * 12 + (k + 1) % 12, 0)] for i in range(4) for k in range(12)]
add("heels", to_mesh(np.array(hp), np.zeros((1, 2)), hf, np.array([one(("footLeft" if q[0] > 0 else "footRight", 1)) for q in hp])), {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [*(SILVER / 255) ** 2.2, 1], "metallicFactor": 0.9, "roughnessFactor": 0.3}})

# skirt: short and open in front, long behind

def skirt(u, v, lift=0.0):
    d = 1 - v; gap_ = 0.01 + 1.05 * ramp(d, 0.3, 1.02); a = gap_ + (tau - 2 * gap_) * u; c = np.cos(a)
    y = 1.62 + (-5.9 + 1.85 * c - 1.62) * d
    rx = np.interp(y, [-8, -1, 0.5, 1.62], [2.0, 1.98, 1.95, 1.7]) + 0.12; rz = np.interp(y, [-8, 0.5, 1.62], [1.3, 1.3, 1.16]) + 0.12; cz = np.interp(y, [-8, 0.5, 1.62], [0.25, 0.2, 0.32])
    fold = (0.02 + 0.42 * d ** 1.35) * (0.62 * np.cos(11 * a + 0.6) + 0.38 * np.cos(17 * a + 2.1)) ; flare_ = 0.12 * d + 2.35 * d ** 1.75 * (1.12 - 0.12 * c)
    y = y + 0.3 * d ** 3 * np.cos(11 * a + 1.9); r = flare_ + fold + lift
    return np.stack([np.sin(a) * (rx + r), y, cz + np.cos(a) * (rz + r)], -1)
def skirt_w(p, v):
    k = 0.42 * (1 - v) ** 0.8; left = ramp(p[:, 0], -1.2, 1.2); return np.outer(1 - k, pick(hips=0.8, spine=0.2)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1))
u, v = grid(N); d = 1 - v
rim = np.clip(ramp(d, 0.968, 0.976) + ramp(-u, -0.013, -0.009) + ramp(u, 0.987, 0.991), 0, 1); second = np.exp(-((d - 0.945) / 0.0035) ** 2)
silk = fbm(N, 6, 71, 4); star = specks(N, 1900, 81, 0.05, 0.42) * (0.35 + 0.65 * ramp(d, 0.1, 0.8)) * (1 - rim)
c = NAVY * (1 - ramp(d, 0.35, 1.05)[..., None]) + VIOLET * 0.62 * ramp(d, 0.35, 1.05)[..., None]; c = c * (0.86 + (silk - 0.5)[..., None] * 0.55)
r_ = np.clip(rim + second * 0.8, 0, 1)[..., None]; c = c * (1 - r_) + SILVER * r_
sheet("skirt", lambda u, v: skirt(u, v, 0.05), 190, 40, skirt_w, surface(c + star[..., None] * 190, silk * 0.6 + r_[..., 0] * 0.4, 1.5, 0.46 - r_[..., 0] * 0.15, r_[..., 0] * 0.85, star[..., None] * rgb("#c6d6ff")))
cloud = ramp(fbm(N, 6, 91, 3), 0.38, 0.68)[..., None]; pinkish = ramp(fbm(N, 6, 92, 3), 0.45, 0.7)[..., None]
inner_c = VIOLET * (0.45 + cloud * 0.6) * (1 - pinkish * 0.4) + rgb("#b9509f") * pinkish * 0.4; star2 = specks(N, 1500, 82, 0.06, 0.42)
sheet("lining", lambda u, v: skirt(u, v, -0.03), 190, 40, skirt_w, surface(inner_c + star2[..., None] * 200, None, 0, 0.55, None, star2[..., None] * rgb("#e2d2ff") * 0.9 + inner_c * 0.05), flip=True)

# petals on the shoulders and hips, thin like glass

u, v = grid(512); mid = np.abs(u - 0.5) * 2; ribs = np.exp(-((np.sin((mid * 3.2 + v * 4.6) * np.pi)) / 0.16) ** 2) * (mid > 0.05); spine_ = np.exp(-((u - 0.5) / 0.012) ** 2); rim2 = ramp(mid, 0.86, 0.95)
line_ = np.clip(ribs * 0.45 + spine_ + rim2, 0, 1); shift = fbm(512, 4, 5)[..., None]
c = (rgb("#a9c4ff") * shift + rgb("#d8c2ff") * (1 - shift)) * (1 - line_[..., None]) + rgb("#ffffff") * line_[..., None]
glass_leaf = surface(c, line_ * 0.5, 1.2, 0.16, None, c * (0.1 + 0.3 * line_[..., None]), 0.34 + line_ * 0.5, extra={})
def leaves(name, list_):
    p, t_, q, w = [], [], [], []
    for at, way, up, length, width, curl, weight in list_:
        way, up = np.array(way, float), np.array(up, float); way /= np.linalg.norm(way); side = np.cross(way, up); side /= np.linalg.norm(side); up = np.cross(side, way); start = len(p)
        for i in range(17):
            k = i / 16; wide = width * (np.sin(np.pi * min(1, k * 0.94 + 0.06) ** 0.72) ** 0.85 if i < 16 else 0.0)
            for j in range(9):
                s = j / 4 - 1; p.append(np.array(at) + way * length * k + up * (curl * np.sin(k * np.pi * 0.62) - 0.22 * width * s * s) + side * wide * s); t_.append([(s + 1) / 2, k]); w.append(weight)
        q += [[(start + i * 9 + j + x, start + i * 9 + j + x) for x in (0, 1, 10, 9)] for i in range(16) for j in range(8)]
    add(name, to_mesh(np.array(p), np.array(t_), q, np.array(w)), glass_leaf)
sh = []
for s, side in ((1, "Left"), (-1, "Right")):
    on = one((f"arm{side}", 0.45), (f"shoulder{side}", 0.55)); at = [s * 1.5, 5.62, 0.2]
    sh += [(at, (s * 0.72, 0.8, -0.1), (-s * 0.25, 0.35, 1), 1.7, 0.5, 0.2, on), ([s * 1.6, 5.55, 0.5], (s * 1.0, 0.3, 0.08), (0, 0.45, 1), 2.1, 0.62, 0.28, on), ([s * 1.5, 5.4, 0.8], (s * 0.95, -0.3, 0.12), (0, 0.4, 1), 1.75, 0.55, 0.24, on), ([s * 1.6, 5.5, -0.1], (s * 0.9, 0.1, -0.5), (0, 0.8, -0.6), 1.7, 0.5, 0.24, on)]
leaves("petals", sh)
hipset = []
for a, l in ((0.5, 2.3), (1.05, 2.7), (1.75, 2.4), (-0.5, 2.3), (-1.05, 2.7), (-1.75, 2.4)):
    out = np.array([np.sin(a), 0, np.cos(a)]); at = np.array([np.sin(a) * 1.85, 1.6 - 0.18 * np.cos(a), 0.32 + np.cos(a) * 1.32]); hipset.append((at, out * 0.36 + np.array([0, -1, 0]), out, l, 0.5, 0.18, one(("hips", 1))))
leaves("hip petals", hipset)

# sheer cape, a piece of the night sky

def cape(u, v):
    s = u * 2 - 1; d = 1 - v
    x = s * (1.62 + 2.3 * d ** 1.15); y = 5.6 - 0.28 * s * s - 11.4 * d * (1 - 0.07 * s * s); z = -0.72 + 0.42 * s * s * (1 - d) - 0.2 * ramp(d, 0, 0.12) - 2.9 * d ** 1.35 + (0.03 + 0.42 * d) * np.cos(s * 9.5 + 0.7) * ramp(d, 0.02, 0.4)
    return np.stack([x, y, z], -1)
u, v = grid(N); d = 1 - v; f1, f2, f3 = (fbm(N, 6, k, 3) for k in (101, 102, 103)); deep, rose, teal = ramp(f1, 0.35, 0.7)[..., None], ramp(f2, 0.5, 0.72)[..., None], ramp(f3, 0.52, 0.74)[..., None]
c = rgb("#2a2470") * (0.6 + deep * 0.7); c = c * (1 - rose * 0.6) + rgb("#a84cc0") * rose * 0.6; c = c * (1 - teal * 0.4) + rgb("#4a86d8") * teal * 0.4
sky_lines = constellations(N, 11, 5); star3 = specks(N, 1300, 83, 0.05, 1.7); hemline = np.clip(ramp(d, 0.975, 0.985) + ramp(-u, -0.012, -0.007) + ramp(u, 0.988, 0.993), 0, 1)
bright = np.clip(star3 + sky_lines * 0.9, 0, 1.3)[..., None]
sheet("cape", cape, 64, 48, lambda p, v: np.outer(v, pick(chest=1)) + np.outer(1 - v, pick(chest=0.35, spine=0.35, hips=0.3)),
      surface(c * (1 - hemline[..., None]) + ICE * hemline[..., None] + bright * 200, None, 0, 0.4, None, bright * rgb("#d5e2ff") + c * 0.22 + hemline[..., None] * 70, 0.42 + (deep * 0.2 + rose * 0.14)[..., 0] + np.clip(star3 + sky_lines, 0, 1) * 0.4 + hemline * 0.5 - ramp(-d, -0.05, 0) * 0.2))

# loose waves over the back and shoulders

hair_n = 512; u, v = np.meshgrid((np.arange(hair_n) + 0.5) / hair_n, 1 - (np.arange(1024) + 0.5) / 1024); r = np.random.default_rng(8)
lanes = np.zeros(hair_n); reach = np.zeros(hair_n)
for w_, a_ in ((40, 0.5), (90, 0.35), (170, 0.25)): lanes += np.interp(np.arange(hair_n) / hair_n * w_, np.arange(w_ + 1), r.random(w_ + 1)) * a_
for w_, a_ in ((26, 0.6), (80, 0.4)): reach += np.interp(np.arange(hair_n) / hair_n * w_, np.arange(w_ + 1), r.random(w_ + 1)) * a_
lanes = (lanes - lanes.min()) / np.ptp(lanes); across = np.abs(u - 0.5) * 2
tone = 0.6 + lanes[None] * 0.48; k_ = np.clip((v - 0.72) / 0.28, 0, 1); tone = tone * (1 - k_) + 0.96 * k_; tone = tone * (0.94 + 0.1 * np.sin(v * 9 + lanes[None] * 3))
solid = np.clip((1.02 - across + (reach[None] - 0.5) * 0.4) * 5, 0, 1) * np.clip((v - 0.24 * (1 - reach[None]) - 0.1 * across) * 9, 0, 1) * np.clip((1 - v - 0.3 * reach[None] ** 1.5) * 20, 0, 1)
lock_tex = {"alphaMode": "MASK", "alphaCutoff": 0.4, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.concatenate([np.clip(rgb(S["hair"]) * tone[..., None] * 1.05, 0, 255), solid[..., None] * 255], -1).astype("uint8"), "RGBA"), 88), "metallicFactor": 0, "roughnessFactor": 0.55}}
hp, ht, hq, hw, hn, hc = [], [], [], [], [], []
skull = heads[index["head"]] + [0, 0.62, -0.05]; r = np.random.default_rng(12)
for layer, (count, push) in enumerate(((17, 0.0), (15, 0.14), (12, 0.27))):
    for i in range(count):
        th = np.interp(i + r.uniform(-0.25, 0.25), [0, count - 1], [-1.72, 1.72]) * (1 - 0.1 * layer)  # 0 = straight back
        long_ = r.uniform(6.2, 8.2) * (1 - 0.16 * abs(th) / 2); wide = r.uniform(0.3, 0.46); phase = r.uniform(0, tau); turns = r.uniform(1.5, 2.1); start = len(hp); out = np.array([np.sin(th), 0, -np.cos(th)]); side = np.array([np.cos(th), 0, np.sin(th)])
        path = []
        for k in np.linspace(0, 1, 30):
            drop = long_ * k; y = skull[1] + 0.5 - 0.25 * layer * 0.4 - drop
            # over the skull, in at the neck, out over the shoulders, then free
            rad = np.interp(y, [-1.5, 1.5, 3.5, 5.0, 5.9, 6.8, 7.6, 8.4], [2.7, 2.2, 1.95, 1.66, 1.14, 0.82, 0.6, 0.3]) + push * ramp(k, 0.16, 0.4)
            wave = ramp(k, 0.25, 0.75); curl_ = 0.5 * wave * np.sin(k * turns * tau + phase); lift = 0.32 * wave * np.cos(k * turns * tau + phase)
            p = np.array([skull[0], 0, skull[2] - 0.12 * k]) + out * (rad + lift) * [1.05, 1, 0.92] + side * (curl_ + np.sin(th) * 0.55 * k ** 1.5) + np.array([np.sin(th) * (0.95 + 0.25 * layer) * ramp(k, 0.2, 0.75), 0, 0])
            p[1] = y + 0.35 * ramp(k, 0.82, 1) ** 2; path.append(p)
        path = np.array(path)
        for k in range(30):
            ahead = path[min(29, k + 1)] - path[max(0, k - 1)]; ahead /= np.linalg.norm(ahead); outk = path[k] - [skull[0], path[k][1], skull[2]]; outk /= np.linalg.norm(outk); sd = np.cross(ahead, outk); sd /= np.linalg.norm(sd); up_ = np.cross(sd, ahead); kk = k / 29
            half = wide * (0.26 + 0.9 * np.sin(np.pi * min(1, kk * 1.02 + 0.03)) - 0.25 * kk)
            for j in range(5):
                s = j / 2 - 1; hp.append(path[k] + sd * half * s - up_ * 0.16 * half * 2 * s * s); ht.append([(s + 1) / 2 * 0.98 + 0.01, 1 - kk]); n_ = up_ * (1 if up_ @ outk > 0 else -1) + sd * s * 0.55; hn.append(n_ / np.linalg.norm(n_))
                free = ramp(6.9 - hp[-1][1], 0, 2.6); hw.append(one(("head", 1 - free), ("chest", free * 0.8 + 1e-6), ("spine", free * 0.2 + 1e-6)))
        hq += [[(start + k * 5 + j + x, start + k * 5 + j + x) for x in (0, 1, 6, 5)] for k in range(29) for j in range(4)]
hp, hn = np.array(hp), np.array(hn); m = to_mesh(hp, np.array(ht), hq, np.array(hw), hn); m["c"] = fade_hair(m["p"][:, 1]); add("locks", m, lock_tex)

# jewels

GOLD = {"pbrMetallicRoughness": {"baseColorFactor": [0.95, 0.62, 0.22, 1], "metallicFactor": 1, "roughnessFactor": 0.22}, "emissiveFactor": [0.32, 0.19, 0.05]}
CRYSTAL = {"pbrMetallicRoughness": {"baseColorFactor": [0.8, 0.88, 1, 1], "metallicFactor": 0.7, "roughnessFactor": 0.12}, "emissiveFactor": [0.3, 0.36, 0.5]}
def star_gem(name, list_, material):
    p, q, w = [], [], []
    for at, out, size, points, thick, weight in list_:
        out = np.array(out, float); out /= np.linalg.norm(out); up = np.array([0, 1.0, 0]) - out * out[1]; up /= np.linalg.norm(up); side = np.cross(up, out); tip = np.array(at) + out * thick
        rimp = []
        for k in range(points * 2):
            a = k / points / 2 * tau; long_ = (1.35 if points == 4 and k % 4 == 0 else 1) if k % 2 == 0 else (0.3 if points == 4 else 0.45); rimp.append(np.array(at) + (up * np.cos(a) + side * np.sin(a)) * size * long_)
        for k in range(points * 2): start = len(p); p += [tip, rimp[k], rimp[(k + 1) % (points * 2)]]; q.append([(start, 0), (start + 2, 0), (start + 1, 0)]); w += [weight] * 3
    add(name, to_mesh(np.array(p), np.zeros((1, 2)), q, np.array(w)), {"doubleSided": True, **material})
ch, hd, hi_ = one(("chest", 1)), one(("head", 1)), one(("hips", 0.7), ("spine", 0.3))
brow_y = eyes_at[1] + 0.62; face_pts = verts[sorted({a for f in head_faces for a, _ in f})]
def face_z(x, y): d = ((face_pts[:, :2] - [x, y]) ** 2).sum(1) + (face_pts[:, 2] < 0.4) * 9; k = np.argsort(d)[:4]; return face_pts[k, 2].mean()
star_gem("gold stars", [([0, 5.98, front_z(0, 5.9) + 0.14], (0, 0.25, 1), 0.25, 8, 0.09, ch), ([0, brow_y, face_z(0, brow_y) + 0.03], (0, 0.15, 1), 0.085, 4, 0.03, hd)], GOLD)
star_gem("crystal stars", [([0, 4.42, front_z(0, 4.42) + 0.24], (0, 0.05, 1), 0.34, 4, 0.12, ch)] + [([s * 1.12, 1.52, front_z(s * 1.12, 1.52) + 0.3], (s * 0.65, 0.05, 1), 0.27, 4, 0.1, hi_) for s in (-1, 1)], CRYSTAL)
ears = []
for s in (-1, 1):
    lobe = face_pts[np.argmin(((face_pts - [s * 0.78, eyes_at[1] - 0.42, 0.25]) ** 2).sum(1))]; arc = [[lobe[0] + s * 0.05, lobe[1] - 0.17 + 0.11 * np.cos(a), lobe[2] + 0.11 * np.sin(a)] for a in np.linspace(0.5, 4.6, 16)]
    tube(arc, 0.03 * np.sin(np.linspace(0.12, np.pi - 0.12, 16)) + 0.004, 1, lambda q: hd, {"pbrMetallicRoughness": {"baseColorFactor": [*(SILVER / 255) ** 2.2, 1], "metallicFactor": 1, "roughnessFactor": 0.2}}, f"moon{s}", 1, 8, 0)
chain = [[x, brow_y + 0.02 + 0.32 * abs(x) ** 1.6, face_z(x, brow_y + 0.32 * abs(x) ** 1.6) + 0.03] for x in np.linspace(-0.62, 0.62, 25)]
tube(chain, 0.012, 1, lambda q: hd, GOLD, "circlet", 1, 6, 0)
