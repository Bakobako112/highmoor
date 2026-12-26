# Tiffany: a ball gown in three layers, gold scrollwork, pointed shoulders, crystal heels and hair for a front page

PURPLE, SATIN, ROSE, GILT = rgb(S["gown"]), rgb(S["satin"]), rgb(S["lining"]), rgb("#e2b565"); N = 1024
GILDED = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.86, 0.56, 0.2, 1], "metallicFactor": 1, "roughnessFactor": 0.26}}; GEM = {"pbrMetallicRoughness": {"baseColorFactor": [0.72, 0.76, 1, 1], "metallicFactor": 0.5, "roughnessFactor": 0.06}, "emissiveFactor": [0.26, 0.24, 0.42]}
mix = lambda c, k, d: c * (1 - np.clip(k, 0, 1)[..., None]) + d * np.clip(k, 0, 1)[..., None]
line = lambda x, w: np.exp(-(x / w) ** 2); wrap = lambda a: (a + np.pi) % tau - np.pi

def scrolls(size, y0, y1, cells, thick=1.0, turns=1.5):
    """A band of gold curls with small leaves, like on old picture frames. y runs from the top."""
    big = size * 2; i = Image.new("L", (big, big)); d = ImageDraw.Draw(i); mid = (y0 + y1) / 2 * big; step = big / cells; r = min((y1 - y0) / 2 * big, step * 0.62); w = max(2, int(5 * thick * size / 1024))
    for k in range(-1, cells + 1):
        s = 1 if k % 2 else -1; cx = (k + 0.5) * step; t = np.linspace(0, 1, 46); ang = s * t * turns * tau + (np.pi if s > 0 else 0); rad = r * (1 - 0.86 * t)
        pts = [(cx + np.cos(a) * q, mid + s * r * 0.12 + np.sin(a) * q * 0.95) for a, q in zip(ang, rad)]; d.line(pts, fill=255, width=w, joint="curve")
        d.line([pts[0], (cx - step * 0.5, mid + s * r * 0.55), (cx - step * 0.8, mid - s * r * 0.2)], fill=230, width=w, joint="curve")
        for j in (4, 11, 18):
            x, y = pts[j]; a = ang[j]; l = r * 0.34
            d.polygon([(x, y), (x + np.cos(a + 0.5) * l * 0.6, y + np.sin(a + 0.5) * l * 0.6), (x + np.cos(a) * l * 1.3, y + np.sin(a) * l * 1.3), (x + np.cos(a - 0.5) * l * 0.6, y + np.sin(a - 0.5) * l * 0.6)], fill=255)
    return np.asarray(i.filter(ImageFilter.GaussianBlur(1.2)).resize((size, size), Image.LANCZOS), float) / 255

def foil(name, list_, material):
    """Pointed metal leaves: where they start, which way they face and point, length and width."""
    p, q, w = [], [], []
    for at, out, way, long_, wide, weight in list_:
        out, way = np.array(out, float), np.array(way, float); out /= np.linalg.norm(out); way -= out * (way @ out); way /= np.linalg.norm(way); side = np.cross(way, out); at = np.array(at, float); b = len(p)
        p += [at, at + way * long_ * 0.42 + side * wide, at + way * long_ + out * 0.03, at + way * long_ * 0.42 - side * wide, at + way * long_ * 0.4 + out * wide * 0.7]; q += [[(b + i, 0), (b + j, 0), (b + 4, 0)] for i, j in ((1, 0), (2, 1), (3, 2), (0, 3))]; w += [weight] * 5
    add(name, to_mesh(np.array(p), np.zeros((1, 2)), q, np.array(w)), {"doubleSided": True, **material})
def fan(at, out, weight, size, count=9, spread=tau, turn=0.0):
    return [(at, out, (np.sin(turn + (i / count - 0.5 * (spread < 6)) * spread), np.cos(turn + (i / count - 0.5 * (spread < 6)) * spread), 0), size * (1 if i % 2 else 0.68), size * 0.17, weight) for i in range(count)]

def cloth(base, gold, folds=None, rough=0.42, seed=5, shine=0.0, glow=None):
    n_ = gold.shape[0]; silk = fbm(n_, 5, seed, 4); fine = fbm(n_, 6, seed + 9, 30); k = np.clip(gold, 0, 1); c = base * (0.84 + (silk - 0.5)[..., None] * 0.5 + (fine - 0.5)[..., None] * 0.12)
    return surface(mix(c, k, GILT), k * 0.8 + silk * 0.25 + fine * 0.06, 1.7, rough - k * 0.14, np.maximum(k * 0.9, shine), glow)

# skin: neck, shoulders, legs and the top of her feet

def shows(f):
    if id(f) in in_head: return False
    v = [a for a, _ in f]; c = verts[v].mean(0)
    return armish[v].mean() > 0.5 or c[1] > 4.2 or -7.62 < c[1] < 1.0 or (c[1] <= -7.62 and 0.15 < c[2] < 1.5 and c[1] > -8.15)
bare_skin(shows)

# bodice

def neckline(a): a = np.abs(a); return np.interp(a, [0, 0.14, 0.45, 0.8, 1.2, 1.7, 2.4, np.pi], [4.3, 4.42, 4.86, 4.98, 4.78, 4.5, 4.3, 4.25])
def bottom(a): a = np.abs(a); return np.interp(a, [0, 0.3, 0.9, 1.6, np.pi], [0.95, 1.4, 1.62, 1.68, 1.6])
u, v = grid(N); a = (u - 0.5) * tau; y = bottom(a) + v * (neckline(a) - bottom(a)); b = np.abs(a); seam = np.maximum.reduce([line(b - at * (0.7 + 0.32 * np.abs(y - 2.9) / 2), 0.012) for at in (0.36, 0.8, 1.35, 2.0, 2.7)]) * 0.75
edge = np.maximum(ramp(y, neckline(a) - 0.13, neckline(a) - 0.09), ramp(-y, -bottom(a) - 0.12, -bottom(a) - 0.08)); vine = np.maximum(scrolls(N, 0.07, 0.25, 16, 0.75), scrolls(N, 0.0, 0.0001, 1, 0.01) * 0) * ramp(-b, -1.7, -1.4); vine = np.maximum(vine, np.roll(scrolls(N, 0.46, 0.54, 9, 0.7).T, 0, 1) * ramp(-y, -4.0, -3.7))
middle_ = np.exp(-((np.sin(y * 4.4) * 0.16 * ramp(y, 1.6, 3.8) + 0.05 - b) / 0.022) ** 2) * ramp(-b, -0.4, -0.25); gold = np.clip(edge + vine * 0.95 + middle_ + seam * 0.5, 0, 1)
def bodice(depth):
    def point(u, v): a = (u - 0.5) * tau; lo, hi = bottom(a), neckline(a); y = lo + (hi - lo) * v; r = on_torso(a, y)[0] + 0.16 - depth; return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
    return point
bodice_w = lambda p, v: on_torso(side_angle(p), p[:, 1])[1]
sheet("bodice", bodice(0), 150, 46, bodice_w, cloth(PURPLE, gold, seed=51)); sheet("bodice inside", bodice(0.06), 120, 10, bodice_w, fabric("#2a1a52", weave * 0.3 + fbm(512, 5, 7) * 0.5, 0.8, 0.2, 0.7), flip=True)
q = np.linspace(0, 1, 121); tube(bodice(-0.015)(q, np.ones(121)), 0.045, 1, lambda q: on_torso(side_angle(q[None]), np.array([min(q[1], 5.0)]))[1][0], GILDED, "bodice rim", 8, 8, 0)
garment("shorts", tp, tw, [f for f in tf if torso_only[f].mean() < 0.3 and 0.2 < centre(f)[1] < 1.9 and abs(centre(f)[0]) < 2.2], 0.05, fabric("#33206e", weave * 0.3 + fbm(512, 5, 7) * 0.5, 0.8, 0.2, 0.7), 0.5, 0)

# lace over her chest, and a small high collar

def small_collar(u, v):
    a = (u - 0.5) * tau; y = 5.86 - 0.1 * np.cos(a) + (0.68 + 0.05 * np.cos(a) - 0.2 * line(a, 0.3)) * v; d = (((a[:, None] - na[None] + np.pi) % tau - np.pi) * 1.2) ** 2 + ((np.maximum(y, 6.15)[:, None] - ny[None]) * 1.5) ** 2; w = np.exp(-d / 0.03) + 1e-12
    r = np.minimum((w * nr).sum(1) / w.sum(1), 0.72) + 0.055 + 0.14 * (1 - v) ** 2.5; return np.stack([np.sin(a) * r, y, 0.08 + np.cos(a) * r], -1)
def lace(u, v): a = (u - 0.5) * 2.5; lo = neckline(a) - 0.1; hi = np.interp(np.abs(a), [0, 0.6, 1.25], [5.86, 5.72, 5.2]); y = lo + (hi - lo) * v; r = on_torso(a, y)[0] + 0.12; return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
gu, gv = grid(512); la = (gu - 0.5) * 2.5; net = np.maximum(line(np.sin(la * 42 + gv * 30), 0.16), line(np.sin(la * 42 - gv * 30), 0.16)) * 0.35; curl_ = scrolls(512, 0.5, 0.98, 7, 1.3) + scrolls(512, 0.2, 0.48, 10, 0.9) * 0.8; k = np.clip(curl_ + ramp(np.abs(gu - 0.5), 0.485, 0.492), 0, 1)
sheet("lace", lace, 60, 20, bodice_w, surface(mix(np.broadcast_to(rgb("#f7c3dc"), (512, 512, 3)) * 1.0, k, GILT * 0.95), k, 1.4, 0.36, k * 0.8, None, 0.3 + net * 1.4 + k * 0.9))
e = np.clip(ramp(gv, 0.86, 0.9) + ramp(-gv, -0.12, -0.08) + line(gu - 0.5, 0.006) + scrolls(512, 0.2, 0.84, 18, 1.0) * 0.9, 0, 1); sheet("collar", small_collar, 80, 12, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.3), ("chest", 0.7))), cloth(PURPLE, e, seed=8))

# sleeves to below the elbow, lace gloves after that

arm_t, _ = along_arm(tp); limb = part_of(tw, "arm", "forearm", "hand")
def trimmed(lo, hi):
    def trim(q, w):
        side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]; goal = lo if abs(t - lo) < abs(t - hi) else hi; a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in (("arm", "forearm") if t < 1 else ("forearm", "hand"))); return q + (b - a) * (goal - t)
    return trim
def sleeve(name, lo, hi, lift, material, thick=0.05): garment(name, tp, tw, [f for f in tf if limb[f].mean() > 0.6 and abs(centre(f)[0]) > 1.9 and lo < arm_t[f].mean() < hi], lift, material, thickness=thick, trim=trimmed(lo, hi), uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - lo) / (hi - lo)))(*along_arm(p)))
e = np.clip(ramp(-gv, -0.045, -0.025) + ramp(gv, 0.94, 0.96) + scrolls(512, 0.78, 0.97, 8, 1.2), 0, 1); sleeve("sleeves", 0.44, 1.44, 0.07, cloth(PURPLE, e, seed=13))
e = np.clip(ramp(-gv, -0.05, -0.03) + ramp(gv, 0.95, 0.97) + scrolls(512, 0.12, 0.62, 5, 1.0) * 0.9, 0, 1); sleeve("gloves", 1.40, 1.95, 0.03, surface(mix(rgb("#ecc0cf") * (0.85 + fbm(512, 5, 3)[..., None] * 0.25), e, GILT), e, 1.2, 0.5 - e * 0.15, e * 0.85), 0.02)

# puffs under pointed shoulder caps

for s, side in ((1, "Left"), (-1, "Right")):
    A, B = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in ("arm", "forearm")); way = (B - A) / np.linalg.norm(B - A); up = np.array([0, 1.0, 0]) - way * way[1]; up /= np.linalg.norm(up); fw = np.cross(way, up); long_ = np.linalg.norm(B - A)
    def puff(u, v, A=A, way=way, up=up, fw=fw, long_=long_): q = u * tau; t = 0.2 + 0.34 * (1 - v); r = 0.46 + 0.26 * np.sin(np.pi * (1 - v)) ** 0.7 + 0.045 * np.cos(q * 13 + 3 * v) * np.sin(np.pi * v); return A + np.outer(t * long_, way) + np.outer(np.cos(q) * r, up) + np.outer(np.sin(q) * r, fw)
    sheet(f"puff{s}", puff, 90, 14, lambda p, v, side=side: np.tile(one((f"arm{side}", 1)), (len(p), 1)), cloth(rgb("#efb9d2"), gu * 0, rough=0.36, seed=23), flip=s < 0)
    def cap(u, v, s=s, lift=0.0): m = (u - 0.5) * 2; q = m * 1.45; tip = np.maximum(0, 1 - np.abs(m)) ** 1.3; out = 1.02 + (1.5 + 0.5 * tip) * v; return np.stack([s * out, 6.12 - 0.35 * v * (1 - v) + (0.55 * tip + 0.05) * v ** 2 - (1 - np.cos(q)) * (0.6 + 0.85 * v) - lift, 0.12 + np.sin(q) * (0.72 + 0.62 * v)], -1)
    e = np.clip(ramp(gv, 0.9, 0.93) + ramp(np.abs(gu - 0.5), 0.47, 0.48) + scrolls(512, 0.14, 0.5, 6, 1.3) + line(gu - 0.5, 0.008), 0, 1); cap_w = lambda p, v, side=side: np.tile(one((f"shoulder{side}", 0.9), (f"arm{side}", 0.1)), (len(p), 1)); sheet(f"shoulder{s}", cap, 44, 18, cap_w, cloth(PURPLE, e, seed=17), flip=s > 0); sheet(f"shoulder under{s}", lambda u, v, c=cap: c(u, v, lift=0.05), 30, 12, cap_w, cloth(rgb("#7a4fc0"), gu * 0, seed=18), flip=s < 0)
    tube([cap(np.array([x]), np.array([1.0]))[0] for x in np.linspace(0, 1, 40)], 0.045, 1, lambda q, w=cap_w(np.zeros((1, 3)), None)[0]: w, GILDED, f"cap rim{s}", 2, 8, 0)

# the gown. a runs round her, 0 is the front, d runs down

def layer(top, drop, gap0, gap1, flare_, folds, lift, sweep=0.0):
    """One skirt: drop(a) is the height of the hem, the gaps say how far it opens in front."""
    def point(u, v, more=0.0):
        d = 1 - v; gap = gap0 + (gap1 - gap0) * ramp(d, 0.05, 1.0); a = gap + (tau - 2 * gap) * u; c = np.cos(a); y = top + (drop(a) - top) * d
        rx = np.interp(y, [-9, -1, 0.5, 1.62], [2.0, 1.98, 1.95, 1.72]) + 0.12; rz = np.interp(y, [-9, 0.5, 1.62], [1.3, 1.3, 1.16]) + 0.12; cz = np.interp(y, [-9, 0.5, 1.62], [0.25, 0.2, 0.32])
        fold = (0.02 + folds * d ** 1.3) * (0.6 * np.cos(10 * a + 0.6) + 0.4 * np.cos(17 * a + 2.1)); r = 0.1 * d + flare_ * d ** 1.55 * (1.1 - 0.12 * c) + fold + lift + more; y = y + folds * 0.9 * d ** 2.6 * np.cos(10 * a + 1.9)
        x = np.sin(a) * (rx + r); x = x * (1 + sweep * d ** 2 * (x < 0)); return np.stack([x, y + sweep * 1.6 * d ** 3 * ramp(-np.sin(a), 0, 1), cz + np.cos(a) * (rz + r)], -1)
    return point
def skirt_w(p, v): k = 0.36 * (1 - v) ** 0.8; left = ramp(p[:, 0], -1.2, 1.2); return np.outer(1 - k, pick(hips=0.8, spine=0.2)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1))
d = 1 - v; sides = ramp(np.abs(u - 0.5), 0.489, 0.492)
pink = layer(1.5, lambda a: -4.7 + 3.0 * np.cos(a) - 0.4 * np.cos(2 * a), 0.12, 0.62, 2.6, 0.6, 0.02); hem = np.clip(ramp(d, 0.978, 0.984) + sides + line(d - 0.955, 0.0022) + scrolls(N, 0.77, 0.94, 26, 0.55), 0, 1)
sheet("skirt satin", pink, 200, 40, skirt_w, cloth(SATIN, hem, rough=0.34, seed=71, shine=0.12)); sheet("lining satin", lambda u, v: pink(u, v, -0.05), 160, 30, skirt_w, cloth(rgb("#c9709f"), d * 0, rough=0.4, seed=72), flip=True)
over = layer(1.62, lambda a: -4.5 + 1.9 * np.cos(a), 0.62, 1.3, 3.4, 0.66, 0.18, 0.2); hem = np.clip(ramp(d, 0.976, 0.983) + sides + scrolls(N, 0.76, 0.94, 20, 0.7) + 0.7 * line(np.abs(u - 0.5) - 0.462 + 0.012 * np.sin(d * 40), 0.0022) * ramp(d, 0.1, 0.2), 0, 1)
sheet("skirt velvet", over, 200, 40, skirt_w, cloth(PURPLE * 0.86, hem, rough=0.5, seed=81)); sheet("lining velvet", lambda u, v: over(u, v, -0.05), 160, 30, skirt_w, cloth(ROSE, d * 0, rough=0.42, seed=82), flip=True)
hem_line = over(np.linspace(0, 1, 201), np.zeros(201)); tube(hem_line, 0.05, 1, lambda q: skirt_w(q[None], np.zeros(1))[0], GILDED, "skirt velvet rim", 8, 6, 0) if False else None
def drape(u, v): m = (u - 0.5) * 2; d = 1 - v; a = m * (0.4 + 0.1 * d); y = 1.45 - (2.7 - 1.5 * np.abs(m) ** 1.4) * d; r = 1.36 + 0.42 * d ** 1.2 + 0.05 * np.cos(m * 7) * d; return np.stack([np.sin(a) * r * 1.35, y, 0.18 + np.cos(a) * r], -1)
k = np.clip(ramp(1 - gv, 0.94, 0.96) + ramp(np.abs(gu - 0.5), 0.47, 0.48) + scrolls(512, 0.62, 0.92, 6, 0.9), 0, 1); sheet("front drape", drape, 40, 18, skirt_w, cloth(PURPLE * 1.1, k, seed=33))

# stiff hip pieces, belt and pearls

def hip(lift):
    def point(u, v): a = 0.3 + (tau - 0.6) * u; d = 1 - v; side = np.abs(np.sin(a)); y = 1.72 - (0.55 + 1.75 * side ** 1.6) * d + 0.3 * d ** 4; r = 0.2 + lift + 0.3 * d + (0.3 + 0.62 * side) * d ** 2 + 0.06 * np.cos(a * 8) * d; return np.stack([np.sin(a) * (1.72 + r), y, 0.32 + np.cos(a) * (1.18 + r)], -1)
    return point
k = np.clip(ramp(1 - v, 0.93, 0.95) + sides + scrolls(N, 0.2, 0.88, 12, 1.3), 0, 1); hips_ = lambda p, v: np.tile(one(("hips", 0.75), ("spine", 0.25)), (len(p), 1)); sheet("hip", hip(0), 130, 14, hips_, cloth(PURPLE * 1.05, k, seed=41)); sheet("hip under", hip(-0.05), 100, 10, hips_, cloth(ROSE * 0.9, gu * 0, seed=42), flip=True)
belt_w = one(("hips", 0.5), ("spine", 0.5)); an = np.linspace(-np.pi, np.pi, 91); by = 1.74 - 0.5 * line(an, 0.42)
for i, (dy, r_) in enumerate(((0.07, 0.06), (-0.07, 0.06), (0, 0.045))): rr = on_torso(an, by + dy)[0] + 0.24 + (0.04 if i == 2 else 0); tube(np.stack([np.sin(an) * rr, by + dy, 0.45 + np.cos(an) * rr], -1), r_, 1.3, lambda q: belt_w, GILDED, f"belt{i}", 2, 8, 0)
fz = lambda x, y: front_z(x, y) + 0.24
ch = one(("chest", 1)); at_ = lambda x, y, more=0.0: [x, y, fz(x, y) + more]
foil("buckle", fan(at_(0, 1.3, 0.05), (0, 0.1, 1), belt_w, 0.5, 11) + [l for s in (1, -1) for l in fan(at_(s * 0.62, 1.56, 0.06), (s * 0.4, 0.1, 1), belt_w, 0.26, 7) + fan(at_(s * 1.05, 1.72, 0.06), (s * 0.7, 0.1, 1), belt_w, 0.2, 7)], GILDED)
drops = [([0, 1.24, fz(0, 1.3) + 0.12], (0, 0.1, 1), 0.2, 2, 0.12, belt_w), ([0, 0.72, fz(0, 0.9) + 0.22], (0, 0, 1), 0.24, 2, 0.08, belt_w), ([0, 3.72, front_z(0, 3.72) + 0.24], (0, 0, 1), 0.26, 2, 0.12, ch), ([0, 3.2, front_z(0, 3.2) + 0.22], (0, 0, 1), 0.17, 2, 0.08, ch), ([0, 5.92, front_z(0, 5.9) + 0.14], (0, 0.25, 1), 0.17, 2, 0.07, ch)]
foil("brooch", fan([0, 3.86, front_z(0, 3.86) + 0.17], (0, 0, 1), ch, 0.62, 9, 4.2) + fan([0, 3.6, front_z(0, 3.6) + 0.17], (0, 0, 1), ch, 0.7, 5, 1.5, np.pi) + fan([0, 5.92, front_z(0, 5.9) + 0.1], (0, 0.25, 1), ch, 0.3, 9), GILDED)
for s in (0, 1):  # strings of crystals along the front edges of the purple skirt
    for t in np.linspace(0.02, 0.62, 19): q = over(np.array([0.004 if s else 0.996]), np.array([1 - t]))[0]; drops.append((q + [0, 0, 0.06], (0.3 if s else -0.3, 0.1, 1), 0.085, 6, 0.07, skirt_w(q[None], np.array([1 - t]))[0]))
star_gem("crystals", drops, GEM)

# crystal heels

GLASS = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.6, 0.48, 0.95, 1], "metallicFactor": 0.35, "roughnessFactor": 0.07}, "emissiveFactor": [0.16, 0.09, 0.3]}
def in_shoe(f): c = centre(f); return torso_only[f].mean() < 0.1 and c[1] < -7.45 and not (0.35 < c[2] < 1.25 and c[1] > -8.0)
garment("shoes", pointed(tp), tw, [f for f in tf if in_shoe(f)], 0.07, GLASS, 0.6, 0.03); add_heels(GLASS)
gems = []
for s, side in ((1, "Left"), (-1, "Right")):
    w_ = one((f"shin{side}", 0.5), (f"foot{side}", 0.5)); c0 = np.array([s * leg_x(-7.2), -7.15, leg_z(-7.2)]); pts = [c0 + [np.sin(q) * 0.52, 0.05 * np.cos(q), np.cos(q) * 0.56] for q in np.linspace(0, tau, 31)]; tube(pts, 0.04, 1.6, lambda q, w=w_: w, GILDED, f"strap{s}", 2, 8, 0)
    gems += [(c0 + [np.sin(q) * 0.55, 0.05, np.cos(q) * 0.6], (np.sin(q), 0, np.cos(q)), 0.1, 6, 0.06, w_) for q in (-0.7, 0, 0.7)]
    # bracelets
    a_, b_ = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in ("forearm", "hand")); way = (b_ - a_) / np.linalg.norm(b_ - a_); e1 = np.cross(way, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, way); w2 = one((f"forearm{side}", 0.6), (f"hand{side}", 0.4)); at = b_ - way * 0.22
    gems += [(at + (e1 * np.cos(q) + e2 * np.sin(q)) * 0.34 + way * 0.05 * np.sin(q * 3), e1 * np.cos(q) + e2 * np.sin(q), 0.1, 6, 0.09, w2) for q in np.linspace(0, tau, 12)[:-1]]
star_gem("small gems", gems, GEM)

# earrings

hd = one(("head", 1)); lobe_x = np.abs(face_pts[np.abs(face_pts[:, 1] - eyes_at[1] + 0.35) < 0.25][:, 0]).max() + 0.02; y0 = eyes_at[1] - 0.5
star_gem("earring gold", [([s * lobe_x, y0, 0.3], (s, 0, 0.7), 0.075, 6, 0.05, hd) for s in (1, -1)], GILDED); star_gem("earring gems", [([s * lobe_x, y0 - dy, 0.3], (s, 0, 0.7), r, 2, 0.05, hd) for s in (1, -1) for dy, r in ((0.17, 0.11), (0.42, 0.15))], GEM)

# hair: a side parting, then big waves that all go the same way

def swept(p):
    drop = np.maximum(0, 7.0 - p[:, 1]); k = ramp(drop, 0.2, 3.0); q = p.copy(); q[:, 0] = p[:, 0] * (1 - 0.15 * k) + k * drop * (0.36 + 0.1 * np.clip(p[:, 0], -1, 1)); q[:, 1] = p[:, 1] + k * drop * (0.24 + 0.16 * np.clip(p[:, 0] / 2, -1, 1)); q[:, 2] = p[:, 2] - k * drop * 0.1; return q
long_hair((), (1, 1), 0, 0, 3, parted=True)
long_hair(((26, 0.05), (25, 0.22), (23, 0.42), (20, 0.62)), (5.2, 7.6), 0.42, 0.55, 9, (0.5, 0.78), False, (1.5, 1.9), 0.62, 0.42, swept, None, True)
hp_, hu_, hf_, hw_ = proxy("hair", S["hairstyle"]); short = [f for f in hf_ if hp_[[a for a, _ in f]].mean(0)[1] > y_of("head") - 0.55]; m = to_mesh(hp_, hu_, short, hw_); m["c"] = fade_hair(m["p"]); nodes[:] = [n_ for n_ in nodes if n_["name"] != "hair"]
add("hair", m, {"alphaMode": "MASK", "alphaCutoff": 0.38, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(strands, 90), "metallicFactor": 0, "roughnessFactor": 0.5}})
