# the Little Wanderer: blouse, green pinafore, two skirts, stockings, buckled shoes and a hooded cloak

GREEN, CREAM, MOSS, BROWN = rgb(S["dress"]), rgb(S["linen"]), rgb(S["cloak"]), rgb(S["leather"])
LEAF, THREAD = rgb("#7c8f52"), rgb("#98a06c")
hands = weight_of("hand", "thumb", "index", "middle", "ring", "pinky")
bare_skin(lambda f: id(f) not in in_head and hands[[a for a, _ in f]].mean() > 0.3)

# her own measurements, everything hangs from these
HIP, WAIST, SHOULDER, NECK, KNEE, ANKLE = y_of("upperleg01.L"), y_of("spine04") + 0.28, y_of("upperarm01.L"), y_of("neck01"), y_of("lowerleg01.L"), y_of("foot.L"); CZ = 0.25
limbless = part_of(tw, "arm", "forearm", "hand"); body_i = np.flatnonzero((limbless < 0.35) & (np.abs(tp[:, 0]) < 1.45) & (tp[:, 1] > HIP - 1.2) & (tp[:, 1] < NECK - 0.05)); round_p = relax(tp, tf, 16, np.full(len(tp), 0.5))[body_i]
ba, by, br = side_angle(round_p, CZ), round_p[:, 1], np.hypot(round_p[:, 0], round_p[:, 2] - CZ)
def on_body(a, y):
    d = (((a[:, None] - ba[None] + np.pi) % tau - np.pi) * 1.0) ** 2 + (y[:, None] - by[None]) ** 2; k = np.argpartition(d, 10, axis=1)[:, :10]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.03) + 1e-9; w /= w.sum(1, keepdims=True); return (br[k] * w).sum(1), (tw[body_i][k] * w[..., None]).sum(1)
ring = lambda a, y, r: np.stack([np.sin(a) * r, y, CZ + np.cos(a) * r], -1)
body_w = lambda p, v: on_body(side_angle(p, CZ), np.clip(p[:, 1], HIP - 1, NECK - 0.2))[1]

def stitch_leaves(size, leaves, wide=1.0):
    """Embroidered leaves: (x, y, angle, length) in 0..1, y upwards. Gives the leaves and their veins."""
    a, b = Image.new("L", (size, size)), Image.new("L", (size, size)); da, db = ImageDraw.Draw(a), ImageDraw.Draw(b)
    for x, y, ang, l in leaves:
        way = np.array([np.cos(ang), np.sin(ang)]); side = np.array([-way[1], way[0]]); at = np.array([x, y]); to = lambda q: (q[0] * size, (1 - q[1]) * size); fit = lambda o: o * [1 / wide, 1]
        ts = np.linspace(0, 1, 14); shape = [at + fit(way * l * t + side * l * 0.27 * np.sin(np.pi * t ** 0.8)) for t in ts] + [at + fit(way * l * t - side * l * 0.27 * np.sin(np.pi * t ** 0.8)) for t in ts[::-1]]
        da.polygon([to(q) for q in shape], fill=255); db.line([to(q) for q in shape + shape[:1]], fill=255, width=max(1, size // 300)); db.line([to(at - fit(way * l * 0.22)), to(at + fit(way * l * 0.92))], fill=255, width=max(1, size // 260))
        for t in (0.3, 0.5, 0.7):
            for m in (1, -1): db.line([to(at + fit(way * l * t)), to(at + fit(way * l * (t + 0.16) + side * m * l * 0.17))], fill=200, width=max(1, size // 420))
    soft = lambda i: np.asarray(i.filter(ImageFilter.GaussianBlur(0.8)), float) / 255
    return soft(a), soft(b)
def vine(size, y0, high, count, wide):
    """A leafy vine along a hem."""
    leaves = [((i + 0.5) / count, y0 + high * 0.35 * np.sin(i * 1.9), (0.7 if i % 2 else -0.7) + 0.2 * np.sin(i), high * 0.62) for i in range(count)]; a, b = stitch_leaves(size, leaves, wide); u, v = grid(size); stem = np.exp(-((v - y0 - high * 0.25 * np.sin(u * count * np.pi)) / 0.0045) ** 2); return a, np.clip(b + stem, 0, 1)
linen = weave * 0.5 + fbm(512, 5, 3) * 0.5; wool = fbm(1024, 6, 71, 10)

# blouse: sleeves gathered at the wrist, and a soft collar

arm_t, _ = along_arm(tp); TOP, WRIST = -0.12, 1.9
sl = [f for f in tf if part_of(tw, "arm", "forearm", "hand")[f].mean() > 0.42 and 0.2 < arm_t[f].mean() < WRIST and abs(centre(f)[0]) > 0.95]
def cuff(q, w):
    side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]
    if t < 1: return q
    a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in ("forearm", "hand")); return q + (b - a) * (WRIST - 1 - (t - 1))
def puffed(p, w):
    t, a = along_arm(p); return 0.1 + 0.2 * np.exp(-((t - 1.42) / 0.34) ** 2) + 0.07 * ramp(t, 0.1, 0.8) - 0.07 * ramp(t, 1.68, 1.8) + 0.03 * np.sin(a * 7 + t * 3) * ramp(t, 0.9, 1.4)
u, v = grid(1024); t = TOP + (1 - v) * (WRIST - TOP); rows = [(x, 1 - (tt - TOP) / (WRIST - TOP), -np.pi / 2 + s * 0.35, 0.055) for i, tt in enumerate((1.3, 1.46)) for x, s in (((0.08 + 0.5 * (i % 2) * 0.17 + j * 0.17), (-1) ** j) for j in range(6))]
lf, vein = stitch_leaves(1024, rows, 1.5); band = ramp(t, 1.72, 1.75); folds = np.cos(u * tau * 9 + np.sin(t * 5)) * 0.5 + 0.5; grain2 = fbm(1024, 5, 3)
c = CREAM * (0.82 + grain2[..., None] * 0.2 + folds[..., None] * 0.08); c = c * (1 - lf[..., None] * 0.55) + LEAF * lf[..., None] * 0.55; c = c * (1 - vein[..., None] * 0.7) + rgb("#5c7336") * vein[..., None] * 0.7; c = c * (1 - band[..., None] * 0.14)
garment("sleeves", relax(tp, tf, 8, 0.45 * np.clip(limbless * 1.4 - part_of(tw, "hand") * 3, 0, 1)), tw, sl, puffed, surface(c, folds * 0.4 + grain2 * 0.3 + vein * 0.3 + band * 0.3, 1.5, 0.9), thickness=0.05, trim=cuff, uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - TOP) / (WRIST - TOP)))(*along_arm(p)))
plain = fabric(S["linen"], linen, 0.9, 0.16, 0.92)
garment("blouse", tp, tw, [f for f in tf if limbless[f].mean() < 0.62 and WAIST - 0.1 < centre(f)[1] < NECK - 0.02 and abs(centre(f)[0]) < 1.15 - 0.45 * max(0, centre(f)[1] - SHOULDER + 0.5)], 0.05, plain, 0.5, 0)
def soft_collar(u, v): a = 0.22 + (tau - 0.44) * u; r = 0.56 + 0.2 * (1 - v) + 0.05 * np.sin(v * np.pi); return np.stack([np.sin(a) * r, NECK - 0.02 + 0.36 * v - 0.12 * np.cos(a), 0.08 + np.cos(a) * r], -1)
sheet("collar", soft_collar, 60, 8, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.3), ("chest", 0.7))), plain)

# pinafore with an embroidered front

u, v = grid(1024); a = np.abs(u - 0.5) * tau; lf, vein = stitch_leaves(1024, [(0.5 + s * 0.05, y, np.pi / 2 - s * 0.55, 0.13) for i, y in enumerate((0.08, 0.27, 0.46, 0.65)) for s in (1, -1)] + [(0.5, 0.82, np.pi / 2, 0.12)], 2.6)
front_ = 1 - ramp(a, 0.5, 0.52); cord = np.exp(-((a - 0.54) / 0.022) ** 2) + ramp(v, 0.955, 0.965); c = GREEN * (0.72 + wool[..., None] * 0.6); f_ = CREAM * (0.86 + wool[..., None] * 0.2); f_ = f_ * (1 - lf[..., None] * 0.6) + LEAF * lf[..., None] * 0.6; f_ = f_ * (1 - vein[..., None] * 0.7) + rgb("#55702f") * vein[..., None] * 0.7
c = c * (1 - front_[..., None]) + f_ * front_[..., None]; cord = np.clip(cord, 0, 1); c = c * (1 - cord[..., None]) + THREAD * 0.8 * cord[..., None]
def vest(u, v): a = (u - 0.5) * tau; top = SHOULDER - 0.12 - 0.42 * np.exp(-((np.abs(a) - 1.45) / 0.42) ** 2); y = WAIST - 0.05 + (top - WAIST + 0.05) * v; return ring(a, y, on_body(a, y)[0] + 0.13)
sheet("pinafore", vest, 120, 30, body_w, surface(c, wool * 0.4 + cord * 0.5 + vein * front_ * 0.4, 1.4, 0.85))

# skirts, gathered at the waist

def skirt(long_, flare_, lift, k, seed):
    def point(u, v):
        d = 1 - v; a = tau * u; y = WAIST + 0.02 - long_ * d + 0.09 * d ** 2 * np.cos(k * a + seed + 1); base_ = np.interp(y, [KNEE - 1, HIP - 0.8, HIP, WAIST], [1.5, 1.5, 1.42, 1.12]); folds = (0.03 + 0.15 * d) * (0.65 * np.cos(k * a + seed) + 0.35 * np.cos((k + 6) * a + 2)); r = base_ + lift + 0.12 * ramp(d, 0, 0.12) + flare_ * d ** 1.15 + folds; return np.stack([np.sin(a) * r, y, CZ - 0.02 + np.cos(a) * r * 0.84], -1)
    return point
def skirt_w(p, v):
    k = 0.5 * (1 - v) ** 0.8; left = ramp(p[:, 0], -0.8, 0.8); return np.outer(1 - k, pick(hips=0.8, spine=0.2)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1))
LONG = WAIST - KNEE - 0.25; u, v = grid(1024); d = 1 - v; lf, vein = vine(1024, 0.09, 0.075, 34, 3.4); edge = np.exp(-((v - 0.155) / 0.004) ** 2) + np.exp(-((v - 0.03) / 0.004) ** 2); pleats = np.cos(u * tau * 13 + 0.5) * 0.5 + 0.5; e = np.clip(lf * 0.5 + vein * 0.9 + edge * 0.8, 0, 1)
c = GREEN * (0.62 + wool[..., None] * 0.55 + pleats[..., None] * 0.18); c = c * (1 - e[..., None]) + THREAD * e[..., None]; sheet("skirt", skirt(LONG, 0.78, 0.1, 13, 0.5), 170, 26, skirt_w, surface(c, wool * 0.5 + e * 0.5, 1.4, 0.88))
c = CREAM * (0.7 + grain2[..., None] * 0.25 + pleats[..., None] * 0.1); sheet("petticoat", skirt(LONG + 0.4, 0.74, -0.08, 13, 0.5), 170, 24, skirt_w, surface(c, grain2 * 0.5, 1.0, 0.92))

# belt, pouch, stockings and shoes

hold = np.array(one(("hips", 0.55), ("spine", 0.45)))
sheet("belt", lambda u, v: (lambda a: ring(a, WAIST - 0.1 + 0.2 * v + 0.03 * np.sin(a * 2), on_body(a, np.full(len(a), WAIST))[0] + 0.2))((u - 0.5) * tau), 90, 6, lambda p, v: np.tile(hold, (len(p), 1)), fabric(S["leather"], grain, 1.0, 0.4, 0.75))
def pouch(u, v):
    a = u * tau; k = 1 - v; r = np.interp(k, [0, 0.1, 0.2, 0.3, 0.55, 0.85, 1], [0.27, 0.2, 0.13, 0.24, 0.4, 0.33, 0.02]) * (1 + 0.07 * np.cos(a * 5 + k * 3)); return np.stack([-1.12 + np.cos(a) * r, WAIST - 0.12 - k * 0.98, CZ + 1.12 + np.sin(a) * r * 0.8], -1)
sheet("pouch", pouch, 30, 18, lambda p, v: np.tile(one(("hips", 0.75), ("thighRight", 0.25)), (len(p), 1)), fabric("#8d6d4c", weave * 0.6 + fbm(512, 5, 7) * 0.6, 1.4, 0.35, 0.95)); knot = np.array([-1.12, WAIST - 0.31, CZ + 1.12])
tube([knot + [np.cos(q) * 0.15, 0.02 * np.sin(q * 2), np.sin(q) * 0.13] for q in np.linspace(0, tau, 21)], 0.028, 1, lambda q: one(("hips", 0.75), ("thighRight", 0.25)), fabric(S["leather"], grain, 0.8, 0.3, 0.7), "pouch string", 3, 6, 0)
legs = [f for f in tf if limbless[f].mean() < 0.2 and ANKLE - 0.3 < centre(f)[1] < WAIST and abs(centre(f)[0]) < 2]
garment("stockings", tp, tw, legs, 0.04, fabric(S["stockings"], stitch * 0.3 + weave * 0.3, 0.9, 0.14, 0.93), 0.9, 0)
top_ = ANKLE + 0.12; sf_ = [f for f in tf if limbless[f].mean() < 0.1 and centre(f)[1] < top_]
def shoe(p): q = relax(p, tf, 14, 0.5 * (p[:, 1] < ANKLE - 0.1)); k = np.clip((q[:, 2] - 0.3) / 1.0, 0, 1) * (q[:, 1] < ANKLE); q[:, 2] += 0.12 * k; return q
garment("shoes", shoe(tp), tw, sf_, lambda p, w: 0.1 + 0.05 * np.clip((ANKLE - p[:, 1]) / 0.4, 0, 1), fabric(S["shoes"], grain, 1.2, 0.4, 0.5, wear="#a8805c"), 0.9, 0.06, 0.02, lambda q, w: np.array([q[0], top_ + 0.06 * np.cos(np.arctan2(q[0] - np.sign(q[0]) * 1.25, q[2])), q[2]]) if q[1] > ANKLE - 0.2 else q)
gold = {"pbrMetallicRoughness": {"baseColorFactor": [0.7, 0.5, 0.22, 1], "metallicFactor": 1, "roughnessFactor": 0.35}}; dark_leather = fabric("#3a261a", grain, 1.0, 0.3, 0.6); foot_v = shoe(tp)
for s, side in ((1, "footLeft"), (-1, "footRight")):
    fx = heads[index["foot.L"]][0] * s; near_z = foot_v[(np.sign(foot_v[:, 0]) == s) & (np.abs(foot_v[:, 2] - 0.78) < 0.09) & (foot_v[:, 1] < ANKLE - 0.02)]; hi, wx = near_z[:, 1].max() + 0.06, np.abs(near_z[:, 0] - fx).max() + 0.13
    tube([[fx + np.sin(q) * wx, floor + 0.28 + (hi - floor - 0.28) * np.cos(q) ** 0.6, 0.76 - 0.04 * np.cos(q)] for q in np.linspace(-1.5, 1.5, 17)], 0.05, 2.0, lambda q, side=side: one((side, 1)), dark_leather, f"strap{s}", 2, 8, 0)
    tube([[fx + s * wx * 0.62 + np.cos(q) * 0.09, hi - 0.15 + np.sin(q) * 0.09, 0.84] for q in np.linspace(0, tau, 17)], 0.016, 1, lambda q, side=side: one((side, 1)), gold, f"buckle{s}", 1, 6, 0, (0, 0, 1))
    def sole(u, v, s=s, fx=fx):
        a = u * tau; pts = foot_v[(np.sign(foot_v[:, 0]) == s) & (foot_v[:, 1] < floor + 0.4)]; c0 = np.array([pts[:, 0].mean(), (pts[:, 2].min() + pts[:, 2].max()) / 2]); d_ = np.stack([np.sin(a), np.cos(a)], 1); r = ((pts[:, [0, 2]] - c0) @ d_.T).max(0) * 0.97 + 0.12; r = np.where(v < 0.02, 0.01, r); y = np.where(v < 0.02, floor - 0.06, np.where(v < 0.5, floor - 0.06, floor + 0.1)); return np.stack([c0[0] + d_[:, 0] * r, y, c0[1] + d_[:, 1] * r], -1)
    sheet(f"sole{s}", sole, 34, 4, lambda p, v, side=side: np.tile(one((side, 1)), (len(p), 1)), dark_leather)

# the cloak: a short cape over the shoulders, the hood behind the neck, and the long back

u, v = grid(1024); d = 1 - v; lf, vein = vine(1024, 0.075, 0.06, 30, 2.6); m_ = np.minimum(u, 1 - u); lines = np.exp(-((v - 0.02) / 0.004) ** 2) + np.exp(-((v - 0.135) / 0.003) ** 2) + np.exp(-((m_ - 0.012) / 0.004) ** 2); e = np.clip(lf * 0.45 + vein * 0.85 + lines * 0.8, 0, 1)
c = MOSS * (0.6 + wool[..., None] * 0.75); c = c * (1 - e[..., None]) + THREAD * 0.95 * e[..., None]; cloth_ = surface(c, wool * 0.7 + e * 0.4, 1.5, 0.9); lining_ = surface(rgb("#5d5a38") * (0.65 + wool[..., None] * 0.6), None, 0, 0.95)
def cape(lift):
    def point(u, v):
        d = 1 - v; gap_ = 0.03 + 0.34 * d ** 1.2; a = gap_ + (tau - 2 * gap_) * u; side_ = np.abs(np.sin(a)); low = SHOULDER - 0.62 - 0.45 * side_ - 0.1 * np.cos(a); y = NECK + 0.02 - 0.1 * np.cos(a) + (low - NECK) * d ** 1.25; over = np.sin(np.clip(d * 1.15, 0, 1) * np.pi / 2)
        rx, rz = 0.6 + 1.36 * over, 0.56 + (0.72 + 0.1 * (np.cos(a) < 0)) * over; f_ = 0.05 * d * np.cos(a * 11 + 0.6); return np.stack([np.sin(a) * (rx + f_ + lift), y, 0.12 + np.cos(a) * (rz + f_ + lift)], -1)
    return point
def cape_w(p, v):
    k = np.clip((np.abs(p[:, 0]) - 0.7) / 0.9, 0, 1) * (1 - v) ** 0.5; left = (p[:, 0] > 0) * 1.0; return np.outer(1 - k, pick(chest=0.85, neck=0.15)) + np.outer(k * left, pick(shoulderLeft=0.55, armLeft=0.45)) + np.outer(k * (1 - left), pick(shoulderRight=0.55, armRight=0.45))
sheet("capelet", cape(0.1), 130, 20, cape_w, cloth_); sheet("capelet inside", cape(0.05), 130, 14, cape_w, lining_, flip=True)
def back(lift):
    def point(u, v):
        d = 1 - v; half = 1.45 - 0.12 * np.sin(d * np.pi); a = np.pi + (u * 2 - 1) * half; y = SHOULDER + 0.1 - (SHOULDER - KNEE + 1.35 + 0.35 * np.cos((u * 2 - 1) * 1.5)) * d; f_ = (0.02 + 0.2 * d) * np.cos((u * 2 - 1) * 9.5 + 0.5); rx, rz = 1.5 + 0.95 * d ** 1.2, 0.72 + 1.25 * d ** 1.3; return np.stack([np.sin(a) * (rx + f_ + lift), y, 0.12 + np.cos(a) * (rz + f_ + lift)], -1)
    return point
back_w = lambda p, v: np.outer(v, pick(chest=1)) + np.outer(1 - v, pick(chest=0.4, spine=0.3, hips=0.3))
sheet("cloak", back(0.06), 90, 40, back_w, cloth_); sheet("cloak inside", back(0.0), 90, 30, back_w, lining_, flip=True)
def hood(u, v): a = np.pi + (u * 2 - 1) * 2.15; q = v * tau; k = np.cos((u * 2 - 1) * 1.45) ** 0.7; r = 0.12 + 0.26 * k; R_ = 0.72 + 0.16 * k; return np.stack([np.sin(a) * (R_ + np.cos(q) * r * 0.8), NECK + 0.08 - 0.12 * k + np.sin(q) * r * 0.75 - 0.18 * (np.cos(q) > 0) * np.cos(q) * k, 0.1 + np.cos(a) * (R_ + np.cos(q) * r)], -1)
sheet("hood", hood, 50, 18, lambda p, v: np.tile(one(("chest", 0.7), ("neck", 0.3)), (len(p), 1)), fabric(S["cloak"], fbm(512, 6, 7, 10), 1.3, 0.35, 0.92), flip=True)

# leaf clasp, necklace, hair with two braids

def leaf(name, at, length, wide, tilt, material, weight):
    p, q = [], []
    for i in range(9):
        t = i / 8; w_ = wide * np.sin(np.pi * t ** 0.85) + 0.004
        for m, z in ((-1, 0), (-0.5, 0.05), (0, 0.02 + 0.06 * np.sin(np.pi * t)), (0.5, 0.05), (1, 0)): x, y = (t - 0.5) * length, m * w_; p.append(np.array(at) + [x * np.cos(tilt) - y * np.sin(tilt), x * np.sin(tilt) + y * np.cos(tilt), z])
    for i in range(8):
        for j in range(4): q.append([(i * 5 + j, 0), ((i + 1) * 5 + j, 0), ((i + 1) * 5 + j + 1, 0), (i * 5 + j + 1, 0)])
    add(name, to_mesh(np.array(p), np.zeros((1, 2)), q, np.tile(weight, (len(p), 1))), {"doubleSided": True, **material})
enamel = {"pbrMetallicRoughness": {"baseColorFactor": [0.2, 0.42, 0.06, 1], "metallicFactor": 0.35, "roughnessFactor": 0.25}, "emissiveFactor": [0.04, 0.1, 0.01]}; gem = {"pbrMetallicRoughness": {"baseColorFactor": [0.12, 0.5, 0.16, 1], "metallicFactor": 0.1, "roughnessFactor": 0.06}, "emissiveFactor": [0.05, 0.2, 0.05]}
ch = one(("chest", 1)); cz_ = 0.12 + 0.56 + 0.3; leaf("clasp", [0, NECK - 0.27, cz_], 0.62, 0.17, 0.12, enamel, ch); leaf("clasp 2", [0.2, NECK - 0.32, cz_ - 0.02], 0.36, 0.1, -0.7, enamel, ch)
low_y = SHOULDER - 0.95; face_ = lambda x, y: ring(np.array([np.arcsin(np.clip(x / 1.0, -1, 1))]), np.array([y]), on_body(np.array([np.arcsin(np.clip(x / 1.0, -1, 1))]), np.array([y]))[0] + 0.19)[0]
for s in (-1, 1): tube([face_(s * 0.34 * (1 - t) ** 0.8, NECK - 0.5 + (low_y - NECK + 0.62) * t) for t in np.linspace(0, 1, 14)], 0.016, 1, lambda q: ch, dark_leather, f"cord{s}", 2, 6, 0)
star_gem("pendant", [(face_(0, low_y) + [0, 0, 0.02], (0, 0, 1), 0.17, 6, 0.09, ch)], gem); tube([face_(0, low_y) + [np.cos(q) * 0.15, np.sin(q) * 0.19, 0.0] for q in np.linspace(0, tau, 21)], 0.03, 1, lambda q: ch, gold, "pendant frame", 1, 8, 0, (0, 0, 1))

GROWN, SMALL = [-3.27, 0.78, 1.51, 3.06, 5.29, 6.17, 7.33, 8.78], [KNEE, y_of("root"), y_of("spine04"), y_of("spine02"), SHOULDER, NECK, y_of("head"), verts[[c[0] for f in groups["body"] for c in f]][:, 1].max()]
def to_child(p):
    y = p[:, 1]; k = np.interp(y, [1.5, 5.3, 6.2, 7.4], [0.72, 0.72, 0.76, 0.86]); q = p.copy(); q[:, 1] = np.interp(y, GROWN, SMALL); q[:, 0] = p[:, 0] * k; behind = ramp(5.9 - y, 0, 1.2) * 0.42; q[:, 2] = 0.15 + (p[:, 2] - 0.31) * k - behind * np.clip(-(p[:, 2] - 0.2) / 1.2, 0, 1); q[:, 0] += np.sign(p[:, 0]) * behind * 0.3 * np.clip(np.abs(p[:, 0]) - 0.8, 0, 1); return q
long_hair((), (1, 1), 0, 0, 3, parted=True)
long_hair(((22, 0.05), (20, 0.18), (16, 0.32)), (5.6, 7.6), 0.34, 0.55, 9, (0.32, 0.48), False, (1.6, 2.6), 0.3, 0.12, to_child, (0, 7.95, 0.36))
strand = {"pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.clip(rgb(S["hair"]) * (0.62 + 0.5 * np.clip(np.sin(np.linspace(0, tau * 9, 64))[None, :, None] * 0.5 + 0.5 + (fbm(64, 4, 3) - 0.5)[..., None], 0, 1)), 0, 255).astype("uint8")), 88), "metallicFactor": 0, "roughnessFactor": 0.55}}
for s in (-1, 1):
    top_y, end_y = y_of("head") + 0.18, SHOULDER - 0.55; path = lambda t, s=s: np.array([s * np.interp(t, [0, 0.25, 0.55, 1], [0.72, 0.76, 0.76, 0.62]), top_y + (end_y - top_y) * t, np.interp(t, [0, 0.25, 0.55, 1], [0.42, 0.58, 1.12, 1.56])]); on_head = lambda q: (lambda k: one(("head", 1 - k + 1e-6), ("chest", k + 1e-6)))(float(ramp(NECK + 0.25 - q[1], 0, 0.7)))
    for j in range(3):
        ph = j / 3 * tau; pts = [path(t) + np.array([np.sin(t * 21 + ph) * 0.1, 0, np.sin(2 * (t * 21 + ph)) * 0.06]) for t in np.linspace(0, 1, 74)]; tube(pts, 0.108 * np.interp(np.linspace(0, 1, 74), [0, 0.1, 0.85, 1], [0.5, 1, 0.95, 0.7]), 1.0, on_head, strand, f"braid{s}{j}", 14, 8, 0)
    end = path(1.0); tube([end + [0, 0.03 - 0.5 * t, 0.03 * np.sin(t * 5)] for t in np.linspace(0, 1, 10)], 0.13 * np.interp(np.linspace(0, 1, 10), [0, 0.15, 0.5, 1], [0.5, 0.8, 1, 0.08]), 1, lambda q: one(("chest", 1)), strand, f"tassel{s}", 4, 10, 0.5); tube([end + [np.cos(q) * 0.09, 0.02, np.sin(q) * 0.09] for q in np.linspace(0, tau, 15)], 0.03, 1, lambda q: one(("chest", 1)), dark_leather, f"tie{s}", 1, 6, 0)
