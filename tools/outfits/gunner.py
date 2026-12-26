# Mimi: cropped jacket, hooded scarf with a cat brooch, coral skirt over shorts, one long stocking, big gloves and bigger boots

CREAM, LILAC, TEAL, CORAL, WINE, NAVY, GILT = (rgb(c) for c in ("#dccbb0", "#8d79bd", "#55a89d", "#d9705f", "#8a4250", "#2b2c48", "#c89a4e"))
HIP, WAIST, SHOULDER, NECK, KNEE, ANKLE = y_of("upperleg01.L"), y_of("spine04") + 0.35, y_of("upperarm01.L"), y_of("neck01"), y_of("lowerleg01.L"), y_of("foot.L"); CZ = 0.45
hands = weight_of("hand", "thumb", "index", "middle", "ring", "pinky"); limbless = part_of(tw, "arm", "forearm", "hand")
mid = lambda f: verts[[a for a, _ in f]].mean(0)
even = even * np.array([0.93, 1.06, 1.14])  # closer to her face
bare_skin(lambda f: id(f) not in in_head and armish[[a for a, _ in f]].mean() < 0.3 and mid(f)[0] < 0 and KNEE - 2.6 < mid(f)[1] < KNEE + 2.3)

body_i = np.flatnonzero((limbless < 0.35) & (np.abs(tp[:, 0]) < 2.1) & (tp[:, 1] > HIP - 1.6) & (tp[:, 1] < NECK - 0.05)); round_p = relax(tp, tf, 16, np.full(len(tp), 0.5))[body_i]
ba, by, br = side_angle(round_p, CZ), round_p[:, 1], np.hypot(round_p[:, 0], round_p[:, 2] - CZ)
def on_body(a, y):
    d = (((a[:, None] - ba[None] + np.pi) % tau - np.pi) * 1.5) ** 2 + (y[:, None] - by[None]) ** 2; k = np.argpartition(d, 10, axis=1)[:, :10]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.05) + 1e-9; w /= w.sum(1, keepdims=True); return (br[k] * w).sum(1), (tw[body_i][k] * w[..., None]).sum(1)
ring = lambda a, y, r: np.stack([np.sin(a) * r, y, CZ + np.cos(a) * r], -1)
body_w = lambda p, v: on_body(side_angle(p, CZ), np.clip(p[:, 1], HIP - 1, NECK - 0.3))[1]
wool, soft, hide = fbm(1024, 6, 71, 10), fbm(1024, 5, 3), fbm(1024, 6, 17, 20)
line = lambda x, w: np.exp(-(x / w) ** 2)
mix = lambda c, k, d: c * (1 - np.clip(k, 0, 1)[..., None]) + d * np.clip(k, 0, 1)[..., None]
cloth = lambda c, h=wool, s=1.3, r=0.88: surface(c, h, s, r)
gold = {"pbrMetallicRoughness": {"baseColorFactor": [0.78, 0.5, 0.18, 1], "metallicFactor": 1, "roughnessFactor": 0.34}}
at = lambda *b: (lambda w: lambda p, v: np.tile(w, (len(p), 1)))(one(*b))
leg_faces = lambda s, lo, hi: [f for f in tf if limbless[f].mean() < 0.2 and lo < centre(f)[1] < hi and centre(f)[0] * s > 0 and abs(centre(f)[0]) < 2.6]
LEG = {k: heads[index[k + ".L"]] for k in ("upperleg01", "lowerleg01", "foot")}; leg_ys = [LEG["foot"][1], LEG["lowerleg01"][1], LEG["upperleg01"][1]]
leg_x = lambda y: np.interp(y, leg_ys, [LEG[k][0] for k in ("foot", "lowerleg01", "upperleg01")]); leg_z = lambda y: np.interp(y, leg_ys, [LEG[k][2] for k in ("foot", "lowerleg01", "upperleg01")])
leg_angle = lambda p: np.arctan2((p[..., 0] - np.sign(p[..., 0]) * leg_x(p[..., 1])) * np.sign(p[..., 0]), p[..., 2] - leg_z(p[..., 1]))
leg_uv = lambda lo, hi: lambda p, w: (leg_angle(p) / tau + 0.5, (p[:, 1] - lo) / (hi - lo))

# shirt with violet sides, dark collar

u, v = grid(1024); a = np.abs(u - 0.5) * tau; side_ = 0.42 + 1.0 * v ** 1.3; k = ramp(a, side_ + 0.1, side_ + 0.12); pipe = line(a - side_ - 0.05, 0.05); c = CREAM * (0.8 + wool[..., None] * 0.35); c = mix(c, k, rgb("#6b52a0") * (0.75 + wool[..., None] * 0.5)); c = mix(c, pipe, rgb("#b9a6d8")); c = mix(c, line(a, 0.012) * 0.5, rgb("#8d7a62"))
LOW = WAIST - 0.7; garment("shirt", tp, tw, [f for f in tf if limbless[f].mean() < 0.62 and LOW < centre(f)[1] < NECK - 0.05 and abs(centre(f)[0]) < 1.9], 0.06, cloth(c, wool * 0.4 + pipe * 0.6 - line(a, 0.012) * 0.4), thickness=0, uv=lambda p, w: (side_angle(p, CZ) / tau + 0.5, np.clip((p[:, 1] - LOW) / (NECK - LOW), 0, 1)))
neck_i = np.flatnonzero((np.abs(tp[:, 1] - NECK - 0.05) < 0.5) & (np.abs(tp[:, 0]) < 1.0)); nk_a, nk_y, nk_r = side_angle(tp[neck_i], 0.08), tp[neck_i, 1], np.hypot(tp[neck_i, 0], tp[neck_i, 2] - 0.08)
def neckband(u, v):
    a = (u - 0.5) * tau; y = NECK - 0.3 - 0.12 * np.cos(a) + (0.74 + 0.1 * np.cos(a)) * v; d = (((a[:, None] - nk_a[None] + np.pi) % tau - np.pi) * 1.2) ** 2 + ((np.maximum(y, NECK - 0.1)[:, None] - nk_y[None]) * 1.5) ** 2; w = np.exp(-d / 0.03) + 1e-12
    r = np.minimum((w * nk_r).sum(1) / w.sum(1), 0.8) + 0.07 + 0.08 * (1 - v) ** 2; return np.stack([np.sin(a) * r, y, 0.08 + np.cos(a) * r], -1)
sheet("collar", neckband, 60, 10, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.4), ("chest", 0.6))), fabric("#26242e", stitch * 0.5 + weave * 0.3, 1.2, 0.2, 0.75))
star_gem("collar gem", [([0, NECK + 0.02, 1.02], (0, 0.1, 1), 0.1, 4, 0.05, one(("neck", 0.6), ("chest", 0.4)))], CRYSTAL)

# sleeves, gloves and their turned-up cuffs

arm_t, _ = along_arm(tp); TOP, WRIST = -0.12, 1.82
def cuff(q, w):
    side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]
    if t < 1: return q
    a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in ("forearm", "hand")); return q + (b - a) * (WRIST - 1 - (t - 1))
def puffed(p, w): t, a = along_arm(p); return 0.1 + 0.16 * np.exp(-((t - 1.2) / 0.35) ** 2) + 0.1 * ramp(t, 0.1, 0.7) + 0.035 * np.sin(a * 6 + t * 4) * ramp(t, 0.6, 1.1)
t = TOP + (1 - grid(1024)[1]) * (WRIST - TOP); folds = np.cos(grid(1024)[0] * tau * 7 + np.sin(t * 5)) * 0.5 + 0.5
for s, tint in ((-1, CREAM), (1, rgb("#b9add0"))):
    sl = [f for f in tf if part_of(tw, "arm", "forearm", "hand")[f].mean() > 0.42 and 0.12 < arm_t[f].mean() < WRIST and abs(centre(f)[0]) > 1.3 and centre(f)[0] * s > 0]
    garment(f"sleeve{s}", relax(tp, tf, 8, 0.45 * np.clip(limbless * 1.4 - part_of(tw, "hand") * 3, 0, 1)), tw, sl, puffed, cloth(tint * (0.78 + soft[..., None] * 0.3 + folds[..., None] * 0.1), folds * 0.5 + soft * 0.3, 1.5), thickness=0.05, trim=cuff, uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - TOP) / (WRIST - TOP)))(*along_arm(p)))
hand_faces = [[a for a, _ in f] for f in groups["body"] if hands[[a for a, _ in f]].mean() > 0.4]
for s, side, tint, rim in ((-1, "Right", "#7d4a33", "#8a6a90"), (1, "Left", "#8c6b80", "#a48fbe")):
    garment(f"glove{s}", verts, full, [f for f in hand_faces if verts[f].mean(0)[0] * s > 0], 0.055, fabric(tint, grain, 1.0, 0.35, 0.62, wear="#c79a76"), 1.2, 0)
    el, wr = heads[index["lowerarm01." + side[0]]], heads[index["wrist." + side[0]]]; way = wr - el; far_ = np.linalg.norm(way); way /= far_; e1 = np.cross(way, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, way)
    def turned(u, v, el=el, way=way, far_=far_, e1=e1, e2=e2):
        q = u * tau; m = 1 - v; back_ = np.interp(m, [0, 0.12, 0.5, 0.86, 0.95, 1], [1.02, 1.0, 0.78, 0.52, 0.5, 0.54]); r = np.interp(m, [0, 0.12, 0.5, 0.86, 0.95, 1], [0.4, 0.47, 0.66, 0.86, 0.84, 0.72]) + 0.03 * np.cos(q * 5); return el + way * (far_ * back_)[:, None] + (e1 * np.cos(q)[:, None] + e2 * np.sin(q)[:, None]) * r[:, None]
    gv = grid(1024)[1]; band = ramp(-gv, -0.2, -0.17) + 0; c = mix(rgb(tint) * (0.75 + hide[..., None] * 0.6), band, rgb(rim)); c = mix(c, line(gv - 0.19, 0.008), GILT if s < 0 else TEAL)
    sheet(f"cuff{s}", turned, 44, 18, lambda p, v, side=side: np.outer(0.15 * v, one(("hand" + side, 1))) + np.outer(1 - 0.15 * v, one(("forearm" + side, 1))), surface(c, hide * 0.5 + band * 0.5, 1.6, 0.6))

# the cropped jacket and its stiff little shoulders

u, v = grid(1024); m_ = np.minimum(u, 1 - u); zig = 0.2 + 0.07 * np.abs(((u * 26) % 1) * 2 - 1) * (m_ < 0.3); c = TEAL * (0.72 + wool[..., None] * 0.5); c = mix(c, ramp(-m_, -0.16, -0.15), LILAC * (0.85 + wool[..., None] * 0.3)); c = mix(c, ramp(-v, -zig, -zig + 0.01), CREAM * (0.8 + wool[..., None] * 0.35)); lines = line(v - zig, 0.013) + line(v - 0.015, 0.02) + line(m_ - 0.008, 0.01); c = mix(c, lines, GILT * 0.95)
def jacket(lift):
    def point(u, v):
        d = 1 - v; gap = 0.3 + 0.26 * d; a = gap + (tau - 2 * gap) * u; top = SHOULDER + 0.12 - 0.62 * np.exp(-((np.abs((a + np.pi) % tau - np.pi) - 1.5) / 0.46) ** 2); low = WAIST + 1.35 - 0.3 * np.exp(-((a - np.pi) / 1.1) ** 2) - 0.12 * np.exp(-((np.abs((a + np.pi) % tau - np.pi) - 0.75) / 0.25) ** 2)
        y = low + (top - low) * v; r = on_body(a, np.maximum(y, WAIST + 1.9))[0] + 0.17 + lift + 0.42 * d ** 2.2 + 0.03 * np.cos(a * 9) * d; return ring(a, y, r)
    return point
sheet("jacket", jacket(0.05), 150, 26, body_w, surface(c, wool * 0.4 + lines * 0.6, 1.5, 0.8)); sheet("jacket inside", jacket(0), 110, 18, body_w, cloth(rgb("#7a6c86") * (0.7 + wool[..., None] * 0.5)), flip=True)
gu, gv = grid(512); w5 = fbm(512, 5, 9); rim_ = np.clip(ramp(-gv, -0.13, -0.1) + ramp(np.abs(gu - 0.5), 0.45, 0.47), 0, 1); cap_c = mix(LILAC * (0.8 + w5[..., None] * 0.4), rim_, rgb("#d9cfe6"))
for s, side in ((1, "Left"), (-1, "Right")):
    sh, el = heads[index["upperarm01." + side[0]]], heads[index["lowerarm01." + side[0]]]; way = (el - sh) / np.linalg.norm(el - sh); up = np.array([0, 1.0, 0]) - way * way[1]; up /= np.linalg.norm(up); fw = np.cross(up, way) * s
    def shoulder(u, v, sh=sh, way=way, up=up, fw=fw):
        q = (u - 0.5) * 3.5; d = 1 - v; r = 0.66 + 0.42 * d ** 1.3; return sh + np.outer(-0.32 + 0.98 * d - 0.18 * np.abs(u - 0.5) * 2 * d, way) + np.outer(np.cos(q) * r + 0.08, up) + np.outer(np.sin(q) * r, fw)
    sheet(f"shoulder{s}", shoulder, 30, 10, at((f"shoulder{side}", 0.5), (f"arm{side}", 0.5)), surface(cap_c, w5 * 0.4 + rim_ * 0.5, 1.4, 0.8))

# the scarf: two folds round the neck, the hood behind, a cat brooch and a rainbow

c = LILAC * (0.7 + wool[..., None] * 0.65)
def scarf(u, v):
    a = u * tau; d = 1 - v; f_ = np.cos(a); front = np.exp(-(((a + np.pi) % tau - np.pi) / 0.75) ** 2); y = NECK + 0.3 - 0.16 * f_ - d * (0.62 + 0.75 * front + 0.1 * (f_ < 0)); r = 0.72 + 0.62 * np.sin(np.clip(d * 1.2, 0, 1) * np.pi / 2) + 0.07 * np.sin(d * 13 + a * 2) * d + 0.1 * np.exp(-((d - 0.12) / 0.12) ** 2)
    return np.stack([np.sin(a) * r * (1.12 - 0.34 * front * d), y, 0.12 + np.cos(a) * r * 0.86 + 0.34 * front * d], -1)
sheet("scarf", scarf, 90, 22, lambda p, v: np.outer(v * 0.6, one(("neck", 1))) + np.outer(1 - v * 0.6, one(("chest", 1))), cloth(c, wool * 0.8, 1.6))
def hood(u, v): a = np.pi + (u * 2 - 1) * 2.0; q = v * tau; k = np.cos((u * 2 - 1) * 1.45) ** 0.7; r = 0.14 + 0.36 * k; R_ = 0.9 + 0.22 * k; return np.stack([np.sin(a) * (R_ + np.cos(q) * r * 0.8), NECK + 0.02 - 0.2 * k + np.sin(q) * r * 0.8 - 0.25 * (np.cos(q) > 0) * np.cos(q) * k, 0.05 + np.cos(a) * (R_ + np.cos(q) * r)], -1)
sheet("hood", hood, 50, 18, at(("chest", 0.8), ("neck", 0.2)), cloth(c, wool * 0.8, 1.6), flip=True)
def ball(name, middle, size, w, material, n=26):
    middle, size = np.array(middle, float), np.array(size, float); sheet(name, lambda u, v: middle + np.stack([np.sin(u * tau) * np.sin(v * np.pi), -np.cos(v * np.pi), np.cos(u * tau) * np.sin(v * np.pi)], -1) * size, n, n // 2 + 2, lambda p, v: np.tile(w, (len(p), 1)), material)
def cat_head(name, middle, s, w, material, ears, face=None):
    middle = np.array(middle, float); ball(name, middle, [s, s * 0.82, s * 0.5], w, material)
    for m in (1, -1): tube([middle + [m * s * t, s * h_, 0] for t, h_ in ((0.48, 0.42), (0.56, 0.66), (0.63, 0.9), (0.69, 1.1))], np.array([0.4, 0.3, 0.17, 0.02]) * s, 0.5, lambda q: w, ears, f"{name} ear{m}", 1, 10, 0, (1, 0, 0))
    if face:
        for m in (1, -1): ball(f"{name} eye{m}", middle + [m * s * 0.36, s * 0.08, s * 0.44], [s * 0.09, s * 0.11, s * 0.06], w, face, 10); tube([middle + [m * s * t, -s * 0.2 - s * 0.12 * np.sin(np.pi * t / 0.3), s * 0.47] for t in np.linspace(0, 0.3, 8)], s * 0.025, 1, lambda q: w, face, f"{name} smile{m}", 1, 5, 0, (0, 0, 1))
chest = one(("chest", 1)); dark = {"pbrMetallicRoughness": {"baseColorFactor": [0.05, 0.025, 0.015, 1], "metallicFactor": 0.2, "roughnessFactor": 0.5}}
by_, bz = NECK - 1.12, front_z(0, NECK - 1.12) + 0.66; cat_head("brooch", [0, by_, bz], 0.36, chest, gold, gold, dark)
for m in (1, -1): ball(f"button{m}", [m * 0.72, SHOULDER - 0.3, front_z(m * 0.72, SHOULDER - 0.3) + 0.46], [0.15, 0.15, 0.08], chest, gold, 16)
gu, gv = grid(256); stripes = np.array([rgb(x) for x in ("#e8574f", "#f0a04a", "#f2de6a", "#6cc98a", "#5aa7e0", "#9a78d8")]); c = stripes[np.clip((gu * 6).astype(int), 0, 5)] * (0.85 + fbm(256, 4, 3)[..., None] * 0.25)
sheet("rainbow", lambda u, v: np.stack([(u - 0.5) * 0.34 + 0.12 * (1 - v), by_ - 0.2 - 0.95 * (1 - v), bz - 0.1 - 0.16 * (1 - v) + 0.05 * np.sin(v * 5)], -1), 7, 14, at(("chest", 1)), surface(c, None, 0, 0.6))

# coral skirt over dark shorts, and what trails behind it

HEM = KNEE + 1.55; garment("shorts", relax(tp, tf, 6, 0.4 * (tp[:, 1] > HEM + 0.5)), tw, [f for f in tf if torso_only[f].mean() < 0.3 and HEM < centre(f)[1] < WAIST and abs(centre(f)[0]) < 2.5], 0.09, fabric("#2b2c48", weave * 0.3 + fbm(512, 5, 7) * 0.5, 0.8, 0.2, 0.8), 0.5, 0.05, trim=lambda q, w: np.array([q[0], HEM, q[2]]) if q[1] < HEM + 0.6 else q)
def skirt(a0, a1, long_, flare_, lift, k_, seed, short=0.0):
    def point(u, v):
        d = 1 - v; a = a0 + (a1 - a0) * u; l = long_ * (1 - short * np.exp(-((((a - 0.35) + np.pi) % tau - np.pi) / 0.55) ** 2)); y = WAIST + 0.05 - l * d + 0.1 * d ** 2 * np.cos(k_ * a + seed + 1); base_ = on_body(a, np.clip(y, HIP - 0.4, None))[0]; r = base_ + lift + flare_ * d ** 1.2 + (0.02 + 0.13 * d) * np.cos(k_ * a + seed); return np.stack([np.sin(a) * r, y, CZ + np.cos(a) * r * 0.95], -1)
    return point
def skirt_w(p, v): k = 0.45 * (1 - v) ** 0.8; left = ramp(p[:, 0], -0.8, 0.8); return np.outer(1 - k, pick(hips=0.8, spine=0.2)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1))
u, v = grid(1024); pleats = np.cos(u * tau * 9 + 0.5) * 0.5 + 0.5; petal = np.clip(1.15 - np.hypot((((u * 14) % 1) - 0.5) * 3.2, (v - 0.27) * 7.5), 0, 0.2) * 5; hem = line(v - 0.05, 0.016) + line(v - 0.095, 0.006); c = CORAL * (0.68 + wool[..., None] * 0.45 + pleats[..., None] * 0.14); c = mix(c, petal * 0.75, rgb("#e6c98c") * (0.8 + wool[..., None] * 0.3)); c = mix(c, hem, rgb("#f0d9b0"))
sheet("skirt", skirt(0, tau, 2.75, 1.0, 0.16, 9, 0.5, 0.14), 170, 24, skirt_w, cloth(c, wool * 0.5 + hem * 0.5)); c2 = rgb("#a34a4a") * (0.7 + wool[..., None] * 0.5); sheet("skirt lining", skirt(0, tau, 2.68, 0.95, 0.1, 9, 0.5, 0.14), 130, 16, skirt_w, cloth(c2), flip=True)
c = TEAL * (0.65 + wool[..., None] * 0.6); c = mix(c, line(np.minimum(u, 1 - u) - 0.03, 0.02) + line(v - 0.02, 0.015), GILT); sheet("skirt sash", skirt(0.75, 1.9, 3.2, 1.2, 0.24, 7, 1.2), 50, 22, skirt_w, cloth(c))
gu, gv = grid(512); c = mix(LILAC * 1.12 * (0.75 + w5[..., None] * 0.45), line(np.minimum(gu, 1 - gu) - 0.05, 0.03), rgb("#e4dbf0"))
for s in (1, -1):
    def tail(u, v, s=s): d = 1 - v; a = np.pi - s * (0.34 + 0.22 * d) + (u - 0.5) * (0.34 + 0.3 * d); y = WAIST - 0.1 - (4.6 - 0.5 * s) * d - 0.5 * np.abs(u - 0.5) * d; r = on_body(a, np.clip(y, HIP - 0.2, None))[0] + 0.3 + 1.0 * d ** 0.9 + 0.12 * np.cos(u * 9 + d * 6) * d; return ring(a, y, r)
    sheet(f"panel tail{s}", tail, 16, 34, lambda p, v: np.outer(v, pick(hips=0.8, spine=0.2)) + np.outer(1 - v, pick(hips=1)), cloth(c, w5 * 0.6))

# belt, cat bag, small pouch

hip_w = at(("hips", 0.7), ("spine", 0.3)); sheet("belt", lambda u, v: (lambda a: ring(a, WAIST - 0.16 + 0.3 * v + 0.1 * np.sin(a), on_body(a, np.full(len(a), WAIST - 0.1))[0] + 0.22))((u - 0.5) * tau), 90, 6, hip_w, fabric("#5f4230", grain, 1.0, 0.4, 0.7))
fz = on_body(np.array([0.0]), np.array([WAIST]))[0][0] + CZ + 0.27; tube([[0.2 + np.cos(q) * 0.24, WAIST + np.sin(q) * 0.21, fz] for q in np.linspace(0, tau, 25)], 0.045, 1, lambda q: one(("hips", 0.7), ("spine", 0.3)), gold, "buckle", 1, 8, 0, (0, 0, 1))
d_ = Image.new("RGB", (512, 256), "#efe6dc"); q_ = ImageDraw.Draw(d_)
q_.ellipse([-70, -40, 95, 150], fill="#b58a63"); q_.ellipse([420, -40, 585, 150], fill="#b58a63")
for x0 in (0, 512):  # the face is where u = 0
    for m in (1, -1): q_.ellipse([x0 + m * 34 - 13, 96, x0 + m * 34 + 13, 126], fill="#2a1a16"); q_.ellipse([x0 + m * 34 - 3, 100, x0 + m * 34 + 5, 108], fill="#ffffff"); q_.arc([x0 + m * 11 - 11, 132, x0 + m * 11 + 11, 150], 0, 180, fill="#4a2c26", width=4); q_.ellipse([x0 + m * 58 - 11, 128, x0 + m * 58 + 11, 142], fill="#e8a59a")
    q_.polygon([(x0 - 7, 126), (x0 + 7, 126), (x0, 135)], fill="#c46a62")
bag = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(d_.filter(ImageFilter.GaussianBlur(0.8)), 92), "metallicFactor": 0, "roughnessFactor": 0.75}}
ba_, bagw = 1.02, one(("hips", 0.75), ("thighLeft", 0.25)); br_ = on_body(np.array([ba_]), np.array([WAIST - 0.5]))[0][0] + 0.62; bc = np.array([np.sin(ba_) * br_, WAIST - 0.72, CZ + np.cos(ba_) * br_]); turn_ = np.array([[np.cos(ba_), 0, np.sin(ba_)], [0, 1, 0], [-np.sin(ba_), 0, np.cos(ba_)]]); place_ = lambda q: bc + np.asarray(q) @ turn_.T
sheet("cat bag", lambda u, v: place_(np.stack([np.sin(u * tau) * np.sin(v * np.pi) * 0.62, -np.cos(v * np.pi) * 0.54, np.cos(u * tau) * np.sin(v * np.pi) * 0.36], -1)), 40, 22, lambda p, v: np.tile(bagw, (len(p), 1)), bag)
for m, tint in ((1, "#b58a63"), (-1, "#b58a63")): tube([place_([m * x_, y_, 0]) for x_, y_ in ((0.32, 0.3), (0.37, 0.46), (0.42, 0.62), (0.46, 0.78))], np.array([0.27, 0.21, 0.12, 0.015]), 0.5, lambda q: bagw, fabric(tint, w5, 0.8, 0.2, 0.8), f"cat bag ear{m}", 1, 10, 0, tuple(turn_ @ [1, 0, 0]))
pa = -1.15; pr_ = on_body(np.array([pa]), np.array([WAIST - 0.4]))[0][0] + 0.42; ball("pouch", [np.sin(pa) * pr_, WAIST - 0.45, CZ + np.cos(pa) * pr_], [0.4, 0.4, 0.42], one(("hips", 0.8), ("thighRight", 0.2)), fabric("#8d7350", grain, 1.2, 0.35, 0.8))

# one long stocking, one short sock

LO, HI = ANKLE - 0.4, KNEE + 2.3; y = LO + grid(1024)[1] * (HI - LO); gu = grid(1024)[0]; knit = np.sin(gu * tau * 70) * 0.5 + 0.5; frill = ramp(y, KNEE - 1.75, KNEE - 1.72) * ramp(-y, -(KNEE - 1.25), -(KNEE - 1.28)); c = rgb("#a596d0") * (0.8 + soft[..., None] * 0.3 + knit[..., None] * 0.06); c = mix(c, frill, rgb("#d8c0a6") * (0.75 + 0.35 * (np.sin(gu * tau * 16 + np.sin(y * 9) * 1.5) * 0.5 + 0.5)[..., None])); c = mix(c, ramp(-y, -(KNEE - 1.72), -(KNEE - 1.8)), rgb("#dfe4e6"))
garment("stocking", tp, tw, leg_faces(1, LO, HI), 0.045, cloth(c, knit * 0.3 + soft * 0.3 + frill * 0.4), thickness=0.03, uv=leg_uv(LO, HI))
garment("sock", tp, tw, leg_faces(-1, LO, KNEE - 1.45), 0.06, fabric("#dfe4e6", stitch * 0.5, 0.9, 0.1, 0.9), 0.9, 0.05)

# boots: wine leather, cream toes, thick soles, soft teal cuffs

BT = ANKLE + 1.95; big = relax(tp, tf, 10, 0.45 * (tp[:, 1] < ANKLE - 0.2)); stretch = np.clip((big[:, 2] - 0.9) / 1.2, 0, 1) * (big[:, 1] < ANKLE + 0.1); foot_v = big.copy(); fx0 = heads[index["foot.L"]][0]
fx = np.sign(big[:, 0]) * (fx0 + 0.2); foot_v[:, 0] = fx + (big[:, 0] - fx) * (1 + 0.2 * stretch); foot_v[:, 2] += 0.22 * stretch
u, v = grid(1024); y = floor + v * (BT - floor); heel = ramp(-y, -(ANKLE - 0.05), -(ANKLE - 0.1)); seam = line(y - ANKLE + 0.08, 0.03) + line(np.abs(u - 0.5) - 0.13, 0.006) * ramp(y, ANKLE, ANKLE + 0.1); c = WINE * (0.7 + hide[..., None] * 0.65); c = mix(c, heel, rgb("#5b4274") * (0.75 + hide[..., None] * 0.5)); c = mix(c, seam, GILT * 0.8); boot_f = [f for f in tf if limbless[f].mean() < 0.1 and centre(f)[1] < BT]
garment("boots", foot_v, tw, boot_f, lambda p, w: 0.2 + 0.08 * ramp(p[:, 1], ANKLE + 0.4, BT), surface(c, hide * 0.4 + seam * 0.6, 1.8, 0.48), thickness=0.08, uv=lambda p, w: (leg_angle(p) / tau + 0.5, (p[:, 1] - floor) / (BT - floor)))
for s, side in ((1, "Left"), (-1, "Right")):
    foot = one((f"foot{side}", 1)); shin = one((f"shin{side}", 1)); pts = foot_v[(np.sign(foot_v[:, 0]) == s) & (foot_v[:, 1] < floor + 0.5)]; c0 = np.array([pts[:, 0].mean(), (pts[:, 2].min() + pts[:, 2].max()) / 2])
    def sole(u, v, c0=c0, pts=pts):
        a = u * tau; d_ = np.stack([np.sin(a), np.cos(a)], 1); off_ = pts[:, [0, 2]] - c0; far_p = np.hypot(*off_.T); gap_ = np.abs((np.arctan2(off_[:, 0], off_[:, 1])[:, None] - a[None] + np.pi) % tau - np.pi); r = np.mean([np.where(np.abs((np.arctan2(off_[:, 0], off_[:, 1])[:, None] - a[None] + sh_ + np.pi) % tau - np.pi) < 0.22, far_p[:, None], 0).max(0) for sh_ in (-0.12, 0, 0.12)], 0) + np.interp(v, [0, 0.02, 0.15, 0.85, 1], [0, 0.14, 0.22, 0.22, 0.16]); r = np.where(v < 0.02, 0.01, r); return np.stack([c0[0] + d_[:, 0] * r, np.interp(v, [0, 0.02, 0.15, 0.85, 1], [-0.2, -0.2, -0.16, 0.2, 0.26]) + floor, c0[1] + d_[:, 1] * r], -1)
    gu, gv = grid(256); sheet(f"sole{s}", sole, 44, 12, lambda p, v, w=foot: np.tile(w, (len(p), 1)), surface(mix(rgb("#6b4630") * (0.8 + fbm(256, 5, 3)[..., None] * 0.4), line(gv - 0.86, 0.05), GILT), fbm(256, 5, 3), 1.0, 0.75))
    lx, lz = (lambda y: s * np.interp(y, [ANKLE, KNEE], [fx0, abs(heads[index["lowerleg01.L"]][0])])), (lambda y: np.interp(y, [ANKLE, KNEE], [heads[index["foot.L"]][2], heads[index["lowerleg01.L"]][2]]) - 0.08)
    def top(u, v): a = u * tau; d = 1 - v; y = BT + 0.42 - 0.8 * d - 0.16 * np.cos(a * 4 + 0.6) * d; r = 0.76 + 0.3 * np.sin(np.clip(d * 1.25, 0, 1) * np.pi / 2) + 0.05 * np.cos(a * 4 + 0.6) * d; return np.stack([lx(y) + np.sin(a) * r, y, lz(y) + np.cos(a) * r], -1)
    sheet(f"boot top{s}", top, 60, 14, lambda p, v, w=shin: np.tile(w, (len(p), 1)), cloth(mix(TEAL * (0.72 + wool[..., None] * 0.5), line(grid(1024)[1] - 0.03, 0.03), rgb("#d6efe6")), wool * 0.7))
    for i in range(4):
        y0 = ANKLE + 0.18 + i * 0.32; zf = lambda x, y: lz(y) + 0.72 + 0.1 * (ANKLE + 1.4 - y) * (y < ANKLE + 0.5); tube([[lx(y0) + m * 0.32, y0 + m * (0.11 if i % 2 else -0.11), zf(m, y0) - 0.2 * m * m] for m in np.linspace(-1, 1, 9)], 0.05, 2.0, lambda q, w=shin: w, fabric("#c08a55", grain, 0.8, 0.25, 0.7), f"lace{s}{i}", 2, 7, 0)
    toe = foot_v[(np.sign(foot_v[:, 0]) == s) & (foot_v[:, 2] > 1.35) & (foot_v[:, 1] < ANKLE)]; tz, tx, tw_, th = 1.4, (toe[:, 0].min() + toe[:, 0].max()) / 2, np.ptp(toe[:, 0]) / 2 + 0.36, toe[:, 1].max() - floor + 0.34; tl = toe[:, 2].max() - 1.4 + 0.42
    def cap_(u, v): q = (u - 0.5) * np.pi; e = v * np.pi / 2; return np.stack([tx + np.sin(q) * np.cos(e) ** 0.75 * tw_, floor + 0.05 + np.sin(e) * th * (0.72 + 0.28 * (1 - np.cos(q))), tz + np.cos(q) * np.cos(e) ** 0.75 * tl], -1)
    sheet(f"toe cap{s}", cap_, 40, 16, lambda p, v, w=foot: np.tile(w, (len(p), 1)), fabric("#ded3c0", grain * 0.5, 0.5, 0.12, 0.32))
    tube([[tx + np.cos(q) * tw_ * 0.98, floor + 0.05 + np.sin(q) * th, tz + 0.03] for q in np.linspace(0.15, np.pi - 0.15, 21)], 0.045, 1, lambda q, w=foot: w, gold, f"toe rim{s}", 1, 7, 0, (0, 0, 1))

# short hair that flicks out in every direction, pink underneath, and one big curl on top

lock_n = 256; lu, lv = np.meshgrid((np.arange(lock_n) + 0.5) / lock_n, 1 - (np.arange(512) + 0.5) / 512); r = np.random.default_rng(5); lanes = sum(np.interp(np.arange(lock_n) / lock_n * n_, np.arange(n_ + 1), r.random(n_ + 1)) * k_ for n_, k_ in ((14, 0.5), (38, 0.35), (80, 0.2))); lanes = (lanes - lanes.min()) / np.ptp(lanes)
tone = (0.74 + 0.34 * lanes[None]) * (0.9 + 0.14 * np.sin(lv * 7 + lanes[None] * 2)); solid = np.clip((1.02 - np.abs(lu - 0.5) * 2) * 6, 0, 1) * np.clip((lv - 0.005 - 0.05 * lanes[::-1][None]) * 40, 0, 1)
lock_tex = {"alphaMode": "MASK", "alphaCutoff": 0.4, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.concatenate([np.clip(np.array([255, 255, 255]) * tone[..., None], 0, 255), solid[..., None] * 255], -1).astype("uint8")), 90), "metallicFactor": 0, "roughnessFactor": 0.48}}
skull = np.array([0, y_of("head") + 0.62, 0.3]); cap = proxy("hair", S["hairstyle"])[0]; HEAD = verts[sorted({a for f in head_faces for a, _ in f})]; HEAD = HEAD[HEAD[:, 1] > y_of("head") - 0.2] - skull; far_h = np.linalg.norm(HEAD, axis=1); dir_h = HEAD / far_h[:, None]; unit_ = lambda x: np.array(x, float) / np.linalg.norm(x)
def on_head_r(q): w_ = np.exp((dir_h @ q - 1) / 0.02); return (far_h * w_).sum() / w_.sum()
SILV, PINK, DEEP = (rgb(x) / 255 for x in ("#dcd3e2", "#d77fa6", "#a04a78")); lin_ = lambda c: c ** 2.2
hp, ht, hq, hw, hn, hc = [], [], [], [], [], []
def lock(path, half, w_of, colour, cup=0.35, across=None):
    path = np.array(path); n_ = len(path); start = len(hp)
    for k in range(n_):
        kk = k / (n_ - 1); ahead = unit_(path[min(n_ - 1, k + 1)] - path[max(0, k - 1)]); outk = unit_(path[k] - skull); sd = np.cross(ahead, outk) if across is None else np.array(across, float); sd = unit_(sd - ahead * (sd @ ahead)); up_ = np.cross(sd, ahead); hf = half * min(1, 0.45 + kk * 2) * np.sqrt(max(0, 1 - np.clip((kk - 0.55) / 0.45, 0, 1) ** 2.2)) + 0.004
        for j in range(5):
            s_ = j / 2 - 1; hp.append(path[k] + sd * hf * s_ - up_ * cup * hf * s_ * s_); ht.append([(s_ + 1) / 2, 1 - kk]); nn = up_ + sd * s_ * 0.6; hn.append(unit_(nn)); hw.append(w_of(path[k])); hc.append(lin_(colour(kk)))
    for k in range(n_ - 1):
        for j in range(4): hq.append([(start + k * 5 + j + x, start + k * 5 + j + x) for x in (0, 1, 6, 5)])
head_w = one(("head", 1)); crown_ = unit_([0, 1, -0.12]); rr = np.random.default_rng(11)
for layer, (count, push, end_y, out_, wide) in enumerate(((26, 0.1, -1.78, 0.34, 0.34), (24, 0.2, -1.58, 0.5, 0.36), (21, 0.29, -1.3, 0.62, 0.38), (17, 0.37, -0.98, 0.6, 0.38), (12, 0.43, -0.66, 0.42, 0.36))):
    for i in range(count):
        phi = (i + 0.5 * (layer % 2) + rr.uniform(-0.2, 0.2)) / count * tau  # 0 = front
        away = abs((phi + np.pi) % tau - np.pi)
        if away < 0.86 + 0.06 * layer: continue
        flat_ = np.array([np.sin(phi), 0, np.cos(phi)]); low = end_y + rr.uniform(-0.2, 0.2); out_k = out_ * rr.uniform(0.65, 1.3); swirl = rr.uniform(-0.28, 0.28); pts = []; hang = None
        for k in np.linspace(0, 1, 20):
            ang = 0.08 + 1.5 * min(1, k / 0.5); q = unit_(flat_ * np.sin(ang) + np.array([0, 1, 0]) * np.cos(ang)); p_ = q * (on_head_r(q) + 0.05 + push * np.sin(min(1, k * 2) * np.pi / 2))
            if k > 0.5:  # hangs down from the widest part, then flicks out
                hang = p_ if hang is None else hang; m_k = (k - 0.5) / 0.5; p_ = hang * [1, 0, 1] + np.array([0, hang[1] + (low - hang[1]) * m_k + 0.3 * np.clip((m_k - 0.62) / 0.38, 0, 1) ** 2, 0]) + flat_ * (-0.07 * np.sin(m_k * np.pi) * (layer < 3) + out_k * np.clip((m_k - 0.3) / 0.7, 0, 1) ** 2.1) + np.array([np.cos(phi), 0, -np.sin(phi)]) * swirl * m_k ** 2
            pts.append(skull + p_ + np.array([np.cos(phi), 0, -np.sin(phi)]) * np.sin(phi * 3 + layer) * 0.12 * k)
        tint_ = (lambda kk: DEEP * (1 - kk) + PINK * kk) if layer == 0 and away > 1.35 else (lambda kk, layer=layer: (lambda q_: SILV * (1 - q_) + PINK * q_)((0.8 - 0.1 * layer) * np.clip((kk - 0.74) / 0.26, 0, 1) ** 1.3))
        lock(pts, wide * rr.uniform(0.85, 1.15), lambda q: head_w, tint_, 0.35, [-np.cos(phi), 0, np.sin(phi)])
for i, (x0, x1, y1, w_, z_) in enumerate(((-0.12, -0.95, -0.02, 0.36, 0.12), (-0.05, -0.68, 0.06, 0.36, 0.17), (0.0, -0.4, 0.09, 0.36, 0.21), (0.05, -0.12, 0.13, 0.34, 0.24), (0.1, 0.16, 0.13, 0.34, 0.24), (0.14, 0.44, 0.08, 0.36, 0.21), (0.18, 0.74, 0.04, 0.36, 0.16), (0.2, 1.0, -0.06, 0.36, 0.11), (-0.18, -1.08, -0.5, 0.3, 0.08), (0.24, 1.08, -0.55, 0.3, 0.08), (-0.2, -1.1, -0.95, 0.24, 0.12), (0.26, 1.1, -1.0, 0.24, 0.12))):  # fringe, swept to both sides
    pts = []; y1 += 0.09 * np.sin(i * 2.4) * (i < 8)
    for k in np.linspace(0, 1, 16):
        q = unit_([x0 + (x1 - x0) * k ** 1.2, np.interp(k, [0, 0.5, 1], [1.0, 0.82, y1]), np.interp(k, [0, 0.5, 1], [0.02, 0.72, 0.95 - 0.5 * abs(x1) ** 2])]); pts.append(skull + q * (on_head_r(q) + 0.08 + z_ * np.sin(k * np.pi * 0.85)))
    lock(pts, w_, lambda q: head_w, lambda kk: SILV * (1 - 0.35 * kk ** 3) + PINK * 0.35 * kk ** 3, 0.35, (lambda f_: [-np.cos(f_), 0, np.sin(f_)])(np.arctan2(*(pts[10] - skull)[[0, 2]])))
top_y = on_head_r(unit_([0, 1, 0])); curl = [skull + np.array([0.02 + x, top_y - 0.05 + y, z]) for x, y, z in ((0, 0, 0.05), (0.1, 0.2, 0.08), (0.2, 0.46, 0.12), (0.16, 0.76, 0.16), (-0.08, 0.98, 0.18), (-0.4, 1.04, 0.16), (-0.66, 0.9, 0.12), (-0.74, 0.7, 0.1))]
fine = [np.array([np.interp(k, np.linspace(0, 1, len(curl)), [c_[j] for c_ in curl]) for j in range(3)]) for k in np.linspace(0, 1, 26)]
for q_a in (0.0, 0.9, -0.9): lock([p_ + np.array([0, 0, 0.1 * q_a]) for p_ in fine], 0.2, lambda q: head_w, lambda kk: SILV * (1 - 0.6 * kk ** 2) + PINK * 0.6 * kk ** 2, 0.7, [0, 0, 1])
m = to_mesh(np.array(hp), np.array(ht), hq, np.array(hw), np.array(hn)); 
order_ = []; seen_ = set()
for f in hq:
    for a, b in f:
        if (a, b) not in seen_: seen_.add((a, b)); order_.append(a)
m["c"] = np.array(hc)[order_]; add("strands", m, lock_tex); nodes[:] = [n_ for n_ in nodes if n_["name"] != "hair"]  # her own locks are enough
