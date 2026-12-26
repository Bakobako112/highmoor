# Laura: a dark suit with glowing lines, silver plates over it, coat tails, wrist rings and hair that never comes down

NAVY, STEEL_, GLOW = rgb("#1f2347"), rgb("#b9bccb"), rgb("#a45cff")
HIP, WAIST, SHOULDER, NECK, KNEE, ANKLE = y_of("upperleg01.L"), y_of("spine04") + 0.3, y_of("upperarm01.L"), y_of("neck01"), y_of("lowerleg01.L"), y_of("foot.L"); CZ = 0.45
limbless = part_of(tw, "arm", "forearm", "hand"); hands = weight_of("hand", "thumb", "index", "middle", "ring", "pinky")
bare_skin(lambda f: id(f) not in in_head and hands[[a for a, _ in f]].mean() > 0.3)
line = lambda x, w: np.exp(-(x / w) ** 2)
mix = lambda c, k, d: c * (1 - np.clip(k, 0, 1)[..., None]) + d * np.clip(k, 0, 1)[..., None]
hide, cloudy = fbm(1024, 6, 17, 20), fbm(1024, 5, 3)

body_i = np.flatnonzero((limbless < 0.35) & (np.abs(tp[:, 0]) < 2.1) & (tp[:, 1] > HIP - 1.6) & (tp[:, 1] < NECK - 0.05)); round_p = relax(tp, tf, 12, np.full(len(tp), 0.45))[body_i]
ba, by, br = side_angle(round_p, CZ), round_p[:, 1], np.hypot(round_p[:, 0], round_p[:, 2] - CZ)
def on_body(a, y):
    d = (((a[:, None] - ba[None] + np.pi) % tau - np.pi) * 1.5) ** 2 + (y[:, None] - by[None]) ** 2; k = np.argpartition(d, 10, axis=1)[:, :10]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.05) + 1e-9; w /= w.sum(1, keepdims=True); return (br[k] * w).sum(1), (tw[body_i][k] * w[..., None]).sum(1)
ring = lambda a, y, r: np.stack([np.sin(a) * r, y, CZ + np.cos(a) * r], -1)
body_w = lambda p, v: on_body(side_angle(p, CZ), np.clip(p[:, 1], HIP - 1, NECK - 0.3))[1]
LEG = {k: heads[index[k + ".L"]] for k in ("upperleg01", "lowerleg01", "foot")}; leg_ys = [LEG["foot"][1], LEG["lowerleg01"][1], LEG["upperleg01"][1]]
leg_x = lambda y: np.interp(y, leg_ys, [LEG[k][0] for k in ("foot", "lowerleg01", "upperleg01")]); leg_z = lambda y: np.interp(y, leg_ys, [LEG[k][2] for k in ("foot", "lowerleg01", "upperleg01")])
leg_angle = lambda p: np.arctan2((p[..., 0] - np.sign(p[..., 0]) * leg_x(p[..., 1])) * np.sign(p[..., 0]), p[..., 2] - leg_z(p[..., 1]))
leg_i = np.flatnonzero((limbless < 0.1) & (tp[:, 0] > 0.05) & (tp[:, 1] < HIP + 0.3) & (tp[:, 1] > ANKLE - 0.2)); la, ly, lr = leg_angle(tp[leg_i]), tp[leg_i, 1], np.hypot(tp[leg_i, 0] - leg_x(tp[leg_i, 1]), tp[leg_i, 2] - leg_z(tp[leg_i, 1]))
def on_leg(a, y):
    d = (((a[:, None] - la[None] + np.pi) % tau - np.pi) * 0.9) ** 2 + (y[:, None] - ly[None]) ** 2; k = np.argpartition(d, 8, axis=1)[:, :8]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.04) + 1e-9; w /= w.sum(1, keepdims=True); return (lr[k] * w).sum(1), (tw[leg_i][k] * w[..., None]).sum(1)
def leg_plate(s, a, y, lift):
    r = on_leg(a, y)[0] + lift; return np.stack([s * (leg_x(y) + np.sin(a) * r), y, leg_z(y) + np.cos(a) * r], -1)
swap = [next(i for i, o in enumerate(order) if KEEP[o] == (n.replace("Left", "Right") if "Left" in n else n.replace("Right", "Left"))) for n in (KEEP[o] for o in order)]
leg_w = lambda s: lambda p, v: (lambda w: w if s > 0 else w[:, swap])(on_leg(leg_angle(p), p[:, 1])[1])

def glowing(colour, lines, height, rough=0.55, metal=None): return surface(mix(colour, lines, GLOW * 1.15), height, 1.4, rough, metal, lines[..., None] * GLOW * 0.95)
def silver(u, v, edge, extra=None, lines=None, size=1024):
    """Brushed plate with a raised rim."""
    n_ = fbm(size, 6, 9, 14); brushed = fbm(size, 4, 5, 3); e = np.clip(edge, 0, 1); c = STEEL_ * (0.62 + n_[..., None] * 0.35 + brushed[..., None] * 0.2); c = mix(c, e, rgb("#e4e6f0")); k = np.zeros_like(u) if lines is None else np.clip(lines, 0, 1); c = mix(c, k, GLOW * 1.1)
    return surface(c, e * 0.8 + n_ * 0.12 + (0 if extra is None else extra), 2.0, 0.3 + n_ * 0.12, 0.9 * (1 - k), k[..., None] * GLOW * 0.95 if lines is not None else None)
SILVERY = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.62, 0.64, 0.72, 1], "metallicFactor": 1, "roughnessFactor": 0.24}}; VIOLET = {"pbrMetallicRoughness": {"baseColorFactor": [0.5, 0.2, 0.95, 1], "metallicFactor": 0.1, "roughnessFactor": 0.1}, "emissiveFactor": [0.26, 0.05, 0.75]}
at = lambda *b: (lambda w: lambda p, v: np.tile(w, (len(p), 1)))(one(*b))

# the suit: body, sleeves and legs, each with its own lines

u, v = grid(1024); a = np.abs(u - 0.5) * tau; LOW = HIP - 0.5; y = LOW + v * (NECK - LOW)
curve_ = np.interp(y, [HIP - 0.4, WAIST - 0.2, WAIST + 0.8, WAIST + 2.0], [1.25, 0.72, 0.52, 0.8]); lines = line(a - curve_, 0.022) * ramp(y, HIP, HIP + 0.4) * ramp(-y, -WAIST - 2.2, -WAIST - 1.9) + line(a - curve_ - 1.35, 0.018) * ramp(y, HIP, HIP + 0.4) * ramp(-y, -WAIST - 2.2, -WAIST - 1.9)
seams = line(a, 0.012) + line(a - curve_ - 0.12, 0.012) + line(a - 1.55, 0.012) + line(a - curve_ + 0.12, 0.012); c = NAVY * (0.72 + hide[..., None] * 0.6 + cloudy[..., None] * 0.2) * (1 - 0.3 * seams[..., None])
garment("suit", tp, tw, [f for f in tf if limbless[f].mean() < 0.62 and LOW < centre(f)[1] < NECK - 0.05 and abs(centre(f)[0]) < 2.2], 0.05, glowing(c, lines, hide * 0.25 - seams * 0.5), thickness=0, uv=lambda p, w: (side_angle(p, CZ) / tau + 0.5, np.clip((p[:, 1] - LOW) / (NECK - LOW), 0, 1)))
arm_t, _ = along_arm(tp); TOP, WRIST = -0.12, 1.93
def cuff(q, w):
    side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]
    if t < 1: return q
    p0, p1 = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in ("forearm", "hand")); return q + (p1 - p0) * (WRIST - 1 - (t - 1))
t = TOP + (1 - v) * (WRIST - TOP); lines = (line(((u * tau - 1.2 * (t - 1.1) - 1.4 + np.pi) % tau) - np.pi, 0.05) + line(((u * tau - 1.2 * (t - 1.1) - 1.85 + np.pi) % tau) - np.pi, 0.035)) * ramp(t, 1.0, 1.15) * ramp(-t, -1.85, -1.7) + line(((u * tau + 1.6 * t - 0.2 + np.pi) % tau) - np.pi, 0.045) * ramp(t, 0.5, 0.6) * ramp(-t, -0.95, -0.85)
c = NAVY * (0.72 + hide[..., None] * 0.6 + cloudy[..., None] * 0.2); band = ramp(t, 1.86, 1.88); c = mix(c, band, STEEL_)
garment("sleeves", tp, tw, [f for f in tf if limbless[f].mean() > 0.4 and arm_t[f].mean() < WRIST and abs(centre(f)[0]) > 1.2], 0.055, glowing(c, lines, hide * 0.3 + band * 0.5), thickness=0.04, trim=cuff, uv=lambda p, w: (lambda t, q: (q / tau + 0.5, 1 - (t - TOP) / (WRIST - TOP)))(*along_arm(p)))
LO, HI = floor, WAIST - 0.5; y = LO + v * (HI - LO); q = (u - 0.5) * tau; seams = line(q - 0.75 - 0.1 * np.sin(y), 0.014) + line(q + 0.8, 0.014) + line(q - 2.2, 0.014)
lines = line(q - 1.45 - 0.35 * np.sin((y - KNEE) * 1.3), 0.06) * ramp(y, KNEE + 0.9, KNEE + 1.4) * ramp(-y, -(HIP - 0.6), -(HIP - 1.3)) + line(q - 1.1 - 0.5 * np.sin((y - KNEE) * 1.1 + 0.5), 0.04) * ramp(y, KNEE + 1.0, KNEE + 1.5) * ramp(-y, -(HIP - 1.0), -(HIP - 1.8)) + line(q + 0.35 - 0.1 * (y - KNEE), 0.03) * ramp(y, KNEE - 2.9, KNEE - 2.5) * ramp(-y, -(KNEE - 1.1), -(KNEE - 1.5))
c = NAVY * (0.7 + hide[..., None] * 0.62 + cloudy[..., None] * 0.2) * (1 - 0.3 * np.clip(seams, 0, 1)[..., None]); boot = ramp(-y, -(ANKLE + 0.3), -(ANKLE + 0.25)); c = mix(c, boot, NAVY * 0.7)
garment("leggings", pointed(tp), tw, [f for f in tf if limbless[f].mean() < 0.2 and centre(f)[1] < HI and abs(centre(f)[0]) < 2.8], lambda p, w: 0.05 + 0.05 * ramp(-p[:, 1], -ANKLE - 0.5, -ANKLE - 0.2), glowing(c, lines, hide * 0.25 - seams * 0.5), thickness=0, uv=lambda p, w: (leg_angle(p) / tau + 0.5, np.clip((p[:, 1] - LO) / (HI - LO), 0, 1)))
add_heels({"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.42, 0.44, 0.52, 1], "metallicFactor": 1, "roughnessFactor": 0.3}}, 1.0)

# high collar, the band across the chest, breastplate

neck_i = np.flatnonzero((np.abs(tp[:, 1] - NECK - 0.05) < 0.5) & (np.abs(tp[:, 0]) < 1.0)); nk_a, nk_y, nk_r = side_angle(tp[neck_i], 0.08), tp[neck_i, 1], np.hypot(tp[neck_i, 0], tp[neck_i, 2] - 0.08)
def neckband(u, v):
    a = (u - 0.5) * tau; y = NECK - 0.4 - 0.12 * np.cos(a) + (0.92 + 0.02 * np.cos(a) - 0.16 * line(a, 0.35)) * v; d = (((a[:, None] - nk_a[None] + np.pi) % tau - np.pi) * 1.2) ** 2 + ((np.maximum(y, NECK - 0.1)[:, None] - nk_y[None]) * 1.5) ** 2; w = np.exp(-d / 0.03) + 1e-12
    r = np.minimum((w * nk_r).sum(1) / w.sum(1), 0.8) + 0.07 + 0.12 * (1 - v) ** 2 + 0.05 * v ** 3; return np.stack([np.sin(a) * r, y, 0.08 + np.cos(a) * r], -1)
gu, gv = grid(512); e = np.clip(ramp(gv, 0.9, 0.93) + ramp(-gv, -0.12, -0.08) + line(gu - 0.5, 0.012), 0, 1); c5 = NAVY * (0.8 + fbm(512, 5, 3)[..., None] * 0.5); sheet("collar", neckband, 64, 12, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.4), ("chest", 0.6))), surface(mix(c5, e, STEEL_), e, 1.6, 0.45 - e * 0.15, e * 0.9))
def breast(u, v):
    a = (u - 0.5) * 3.3; k = np.abs(a); top = np.interp(k, [0, 0.12, 0.5, 0.95, 1.4, 1.65], [SHOULDER - 1.15, SHOULDER - 0.95, SHOULDER - 0.5, SHOULDER - 0.62, SHOULDER - 1.05, SHOULDER - 1.25]); low = np.interp(k, [0, 0.3, 0.75, 1.2, 1.65], [WAIST + 1.0, WAIST + 1.65, WAIST + 1.72, WAIST + 1.6, WAIST + 1.5]); y = low + (top - low) * v; return ring(a, y, on_body(a, y)[0] + 0.17 + 0.05 * np.sin(v * np.pi) + 0.03 * np.cos(np.minimum(k * 4, np.pi)))
a = np.abs(u - 0.5) * 3.3; mid_ = ramp(-a, -np.interp(v, [0, 0.45, 1], [0.05, 0.16, 0.4]) - 0.03, -np.interp(v, [0, 0.45, 1], [0.05, 0.16, 0.4])); rim = np.clip(ramp(v, 0.93, 0.95) + ramp(-v, -0.07, -0.05) + ramp(a, 1.56, 1.6) + line(a - np.interp(v, [0, 0.45, 1], [0.05, 0.16, 0.4]) - 0.03, 0.035) + line(a - 0.85 - 0.2 * np.sin(v * 3), 0.014) * 0.6, 0, 1); n_ = fbm(1024, 6, 9, 14)
c = STEEL_ * (0.62 + n_[..., None] * 0.36 + cloudy[..., None] * 0.18); c = mix(c, mid_, NAVY * (0.8 + hide[..., None] * 0.5)); c = mix(c, rim, rgb("#e4e6f0")); sheet("breastplate", breast, 110, 26, body_w, surface(c, rim * 0.8 + n_ * 0.1, 2.0, 0.32 + n_ * 0.1, 0.88 * (1 - mid_ * (1 - rim)))); sheet("breastplate inside", lambda u, v: breast(u, v) * [0.985, 1, 0.985] + [0, 0, CZ * 0.015], 60, 10, body_w, fabric("#23264a", hide[::2, ::2], 0.6, 0.2, 0.8), flip=True)
chest = one(("chest", 1)); bz = front_z(0, NECK - 0.75) + 0.2
for s in (1, -1): tube([[s * x, yy_ + 0.02, front_z(s * x, yy_) + 0.17] for x, yy_ in zip(np.linspace(0.12, 1.5, 12), NECK - 0.75 + 0.5 * np.linspace(0, 1, 12) ** 1.3)], 0.075, 1.5, lambda q: chest, SILVERY, f"band{s}", 3, 8, 0)
star_gem("gem frame", [([0, NECK - 0.75, bz - 0.02], (0, 0.15, 1), 0.36, 2, 0.1, chest)] + [([s * x, NECK - 0.75 + 0.5 * ((x - 0.12) / 1.38) ** 1.3, front_z(s * x, NECK - 0.6) + 0.2], (s * 0.3, 0.1, 1), 0.15, 6, 0.05, chest) for s in (1, -1) for x in (0.55, 1.0)], SILVERY)
star_gem("gems", [([0, NECK - 0.75, bz + 0.03], (0, 0.15, 1), 0.25, 2, 0.12, chest), ([0, WAIST + 1.45, front_z(0, WAIST + 1.45) + 0.2], (0, 0, 1), 0.24, 2, 0.09, chest)] + [([s * x, NECK - 0.75 + 0.5 * ((x - 0.12) / 1.38) ** 1.3, front_z(s * x, NECK - 0.6) + 0.23], (s * 0.3, 0.1, 1), 0.085, 6, 0.05, chest) for s in (1, -1) for x in (0.55, 1.0)], VIOLET)
tube([[x, yy_, front_z(x, yy_) + 0.17] for x, yy_ in [(-0.62, WAIST + 1.62), (-0.36, WAIST + 1.25), (-0.12, WAIST + 0.65), (0, WAIST + 0.3), (0.12, WAIST + 0.65), (0.36, WAIST + 1.25), (0.62, WAIST + 1.62)]], 0.045, 1.4, lambda q: one(("spine", 0.6), ("chest", 0.4)), SILVERY, "point", 3, 8, 0)

# shoulders: three plates over each other and a stiff wing

gu, gv = grid(512)
for s, side in ((1, "Left"), (-1, "Right")):
    sh, el = heads[index["upperarm01." + side[0]]], heads[index["lowerarm01." + side[0]]]; way = (el - sh) / np.linalg.norm(el - sh); up = np.array([0, 1.0, 0]) - way * way[1]; up /= np.linalg.norm(up); fw = np.cross(up, way) * s; W_ = at((f"shoulder{side}", 0.55), (f"arm{side}", 0.45))
    for i, (start, long_, wide, r0) in enumerate(((0.72, 0.85, 3.2, 0.86), (0.2, 0.95, 3.5, 0.98), (-0.62, 1.2, 3.8, 1.04))):
        def plate(u, v, sh=sh, way=way, up=up, fw=fw, start=start, long_=long_, wide=wide, r0=r0):
            q = (u - 0.5) * wide; d = 1 - v; tip = 0.26 * line(q, 0.55) * d; r = r0 + 0.3 * d ** 1.5 - 0.05 * np.abs(q) - 0.34 * (1 - d) ** 3 * (start < 0); return sh + np.outer(start + long_ * d - 0.2 * (np.abs(q) / 1.8) ** 2 * d + tip, way) + np.outer(np.cos(q) * r + 0.06, up) + np.outer(np.sin(q) * r * 0.98, fw)
        e = np.clip(ramp(-gv, -0.14, -0.1) + ramp(np.abs(gu - 0.5), 0.455, 0.47) + line(np.abs(gu - 0.5) - 0.2 - 0.1 * gv, 0.008) * 0.6, 0, 1); glow_ = (line(gv - 0.32 - 1.3 * np.abs(gu - 0.5), 0.035) * ramp(-np.abs(gu - 0.5), -0.13, -0.09)) if i == 0 else None
        sheet(f"shoulder{s}{i}", plate, 40, 12, W_, silver(gu, gv, e, None, glow_, 512))

# hip plates and the coat: open in front, long points behind

hips_ = at(("hips", 0.75), ("spine", 0.25)); 
def belt(lo, hi, lift): return lambda u, v: (lambda a: ring(a, WAIST - 0.35 + lo + (hi - lo) * v - 0.62 * line(np.abs((a + np.pi) % tau - np.pi), 0.5) * (1 - v * 0.7), on_body(a, np.full(len(a), WAIST - 0.45))[0] + lift + 0.08 * (1 - v)))(0.42 + u * (tau - 0.84))
e = np.clip(ramp(gv, 0.84, 0.88) + ramp(-gv, -0.16, -0.12) + ramp(np.abs(gu - 0.5), 0.475, 0.485), 0, 1); sheet("hip plate", belt(-0.35, 0.3, 0.2), 110, 8, hips_, silver(gu, gv, e, None, line(gv - 0.5, 0.05) * line(np.abs(gu - 0.5) - 0.4, 0.03), 512)); sheet("hip plate 2", belt(-0.02, 0.5, 0.13), 110, 8, hips_, silver(gu, gv, e, None, None, 512))
def coat(lift):
    def point(u, v):
        a = 0.62 + u * (tau - 1.24); d = 1 - v; pts = (1 - np.abs(((u * 5) % 1) * 2 - 1)) ** 1.35; long_ = 1.9 + 2.3 * np.sin(u * np.pi) ** 0.9 + 2.5 * pts * (0.45 + 0.55 * np.sin(u * np.pi)); y = WAIST - 0.45 - long_ * d; r = on_body(a, np.clip(y, HIP - 0.2, None))[0] + 0.16 + lift + 1.15 * d ** 1.15 + 0.14 * np.cos(u * 26) * d; return ring(a, y, r) + np.stack([0 * d, 0 * d, -0.7 * d ** 1.6 * np.sin(u * np.pi)], -1)
    return point
pts = 1 - np.abs(((u * 5) % 1) * 2 - 1); edge = np.clip(ramp(-v, -0.05, -0.03) + ramp(np.abs(u - 0.5), 0.485, 0.49), 0, 1); fold = line(pts, 0.05); c = rgb("#a3a5b6") * (0.6 + n_[..., None] * 0.4 + cloudy[..., None] * 0.25) * (1 - 0.25 * fold[..., None]); c = mix(c, edge, rgb("#e4e6f0")); coat_w = lambda p, v: np.outer(0.5 + 0.5 * v, one(("hips", 0.8), ("spine", 0.2))) + np.outer(0.5 - 0.5 * v, one(("hips", 1)))
sheet("panel coat", coat(0.05), 181, 34, coat_w, surface(c, edge * 0.6 + n_ * 0.15 - fold * 0.4, 1.7, 0.42, 0.55 + edge * 0.3)); glow_ = ramp(-v, -0.5, -0.02) ** 2 * (0.35 + 0.65 * cloudy) * 0.75; c = rgb("#3d2a72") * (0.6 + cloudy[..., None] * 0.7); sheet("panel lining", coat(0.0), 181, 26, coat_w, surface(mix(c, glow_, GLOW), cloudy * 0.3, 1.0, 0.6, None, glow_[..., None] * GLOW * 0.5), flip=True)

# legs: thigh plate, knee and shin, ankle ring with a gem, silver toes

for s, side in ((1, "Left"), (-1, "Right")):
    lw = leg_w(s); e = np.clip(ramp(gv, 0.92, 0.95) + ramp(-gv, -0.06, -0.03) + ramp(np.abs(gu - 0.5), 0.46, 0.475), 0, 1)
    def thigh(u, v, s=s): m = (u - 0.5) * 2; y0, y1 = KNEE + 0.55 + 0.5 * m ** 2, HIP - 1.5 - 1.2 * m ** 2 + 0.7 * m; return leg_plate(s, 1.25 + m * (0.75 - 0.35 * v), y0 + (y1 - y0) * v, 0.12)
    sheet(f"thigh plate{s}", thigh, 26, 26, lw, silver(gu, gv, e, None, line(gu - 0.5 - 0.12 * np.sin(gv * 7), 0.022) * ramp(gv, 0.45, 0.55), 512), flip=s < 0)
    def knee(u, v, s=s): m = (u - 0.5) * 2; y0, y1 = KNEE - 0.95 + 0.62 * m ** 2, KNEE + 1.05 - 0.75 * m ** 2; return leg_plate(s, m * 1.25, y0 + (y1 - y0) * v, 0.13 + 0.14 * np.sin(v * np.pi) * (1 - m ** 2))
    sheet(f"knee plate{s}", knee, 30, 20, lw, silver(gu, gv, e + line(np.abs(gu - 0.5) - 0.16, 0.01), None, None, 512), flip=s < 0)
    def shin(u, v, s=s): m = (u - 0.5) * 2; y0, y1 = KNEE - 2.7 + 1.3 * np.abs(m), KNEE - 0.65 + 0.1 * m ** 2; return leg_plate(s, m * 1.05, y0 + (y1 - y0) * v, 0.09)
    sheet(f"shin plate{s}", shin, 26, 20, lw, silver(gu, gv, e, None, None, 512), flip=s < 0)
    ankle_w = one((f"shin{side}", 0.6), (f"foot{side}", 0.4)); y0 = ANKLE + 0.75; an = np.linspace(0, tau, 31); pr = leg_plate(s, an, y0 - 0.28 * np.exp(-((an + np.pi) % tau - np.pi) ** 2 / 0.12), 0.11); tube(pr, 0.06, 1.6, lambda q, w=ankle_w: w, SILVERY, f"ankle{s}", 2, 8, 0)
    gp = leg_plate(s, np.array([0.0]), np.array([y0 - 0.22]), 0.2)[0]; star_gem(f"ankle gem{s}", [(gp, (0, 0.1, 1), 0.18, 2, 0.07, ankle_w)], VIOLET)
    # rings round her wrists, too big and never touching
    wr, el = heads[index["wrist." + side[0]]], heads[index["lowerarm01." + side[0]]]; way = (wr - el) / np.linalg.norm(wr - el); e1 = np.cross(way, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, way); fore = one((f"forearm{side}", 0.7), (f"hand{side}", 0.3))
    for i, (back, r, tilt, thick) in enumerate(((0.32, 0.47, 0.1, 0.055), (0.62, 0.7, 0.42, 0.06), (0.2, 0.62, -0.3, 0.04))): tube([wr - way * (back + np.sin(q) * tilt * r) + e1 * np.cos(q) * r + e2 * np.sin(q) * r for q in np.linspace(0, tau, 41)], thick, 1.7, lambda q, w=fore: w, SILVERY, f"wrist ring{s}{i}", 2, 8, 0, tuple(way))
toe = [f for f in tf if limbless[f].mean() < 0.05 and centre(f)[1] < ANKLE - 0.15 and pointed(tp)[f].mean(0)[2] > 1.55]
garment("toes", pointed(tp), tw, toe, 0.13, SILVERY | {"doubleSided": True}, 0.9, 0.03, trim=lambda q, w: np.array([q[0], q[1], 1.5]))

# light under her eyes, earrings, and hair caught in its own wind

head_w = one(("head", 1)); ex = abs(heads[index["eye.L"]][0]); ey = eyes_at[1]
star_gem("tears", [([s * (ex + dx), ey - dy, face_z(s * (ex + dx), ey - dy) + 0.015], (s * 0.35, 0, 1), size, 4, 0.01, head_w) for s in (1, -1) for dx, dy, size in ((0.02, 0.2, 0.034), (0.12, 0.24, 0.028), (-0.07, 0.25, 0.026), (0.05, 0.32, 0.03), (0.16, 0.34, 0.022), (0.04, 0.42, 0.022))], VIOLET)
ears = verts[[a for f in head_faces for a, _ in f]]; ear_x = np.abs(ears[np.abs(ears[:, 1] - ey + 0.2) < 0.25][:, 0]).max()
star_gem("earrings", [([s * (ear_x + 0.02), ey - 0.68, 0.32], (s, 0, 0.6), 0.17, 2, 0.05, head_w) for s in (1, -1)], VIOLET); star_gem("earring frames", [([s * (ear_x + 0.02), ey - 0.5, 0.32], (s, 0, 0.6), 0.07, 6, 0.04, head_w) for s in (1, -1)], SILVERY)
def blown(p):
    """Everything that would hang down streams away behind her instead, each lock a little differently."""
    y0 = 7.5; drop = np.maximum(0, y0 - p[:, 1]); k = ramp(drop, 0, 1.9); q = p.copy(); fan = np.clip(p[:, 0] / 1.5, -1.3, 1.3) + 0.45 * np.sin(p[:, 2] * 3 + p[:, 0] * 2); far_ = drop * k; wave = np.sin(far_ * 1.05 + fan * 1.9) * 0.5 * k
    q[:, 0] = p[:, 0] * (1 - 0.2 * k) + far_ * (0.66 + 0.16 * fan) + wave * 0.4; q[:, 1] = p[:, 1] * (1 - k) + k * (y0 - 0.35 + far_ * (0.1 + 0.4 * fan) - 0.03 * far_ ** 2 + wave * 0.9 + 0.4 * fan); q[:, 2] = p[:, 2] * (1 - 0.15 * k) - far_ * (0.34 - 0.2 * fan) + 0.4 * wave; return q
long_hair((), (1, 1), 0, 0, 3, parted=True)
long_hair(((28, 0.02), (28, 0.2), (26, 0.4), (22, 0.6), (18, 0.8)), (5.8, 9.2), 0.42, 0.5, 5, (0.42, 0.66), False, (1.2, 2.2), 0.36, 0.3, blown, None, True)
# the hair that lies on her head, without the part that hangs down
hp_, hu_, hf_, hw_ = proxy("hair", S["hairstyle"]); short = [f for f in hf_ if hp_[[a for a, _ in f]].mean(0)[1] > y_of("head") - 0.55]; m = to_mesh(hp_, hu_, short, hw_); m["c"] = fade_hair(m["p"]); nodes[:] = [n_ for n_ in nodes if n_["name"] != "hair"]
add("hair", m, {"alphaMode": "MASK", "alphaCutoff": 0.38, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(strands, 90), "metallicFactor": 0, "roughnessFactor": 0.5}})
