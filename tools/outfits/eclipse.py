# Zella: black and violet, one arm bare for the sun and one in armour for the moon

BLACK, VIOLET, STEEL = rgb(S["leather"]), rgb(S["silk"]), rgb(S["steel"])
shiny = {"pbrMetallicRoughness": {"baseColorFactor": [*(SILVER / 255) ** 2.2, 1], "metallicFactor": 0.95, "roughnessFactor": 0.28}}

def shows(f):
    if id(f) in in_head: return False
    v = [a for a, _ in f]; c = verts[v].mean(0)
    return (armish[v].mean() > 0.5 and (c[0] < 0 or abs(c[0]) > 4.2 or c[0] < 2.2)) or c[1] > 4.2
bare_skin(shows)

def scroll(u, v, k=1.0, thin=0.1):
    """Curling engraved lines."""
    a = np.sin((u + 0.18 * np.sin(v * 9 * k)) * tau * 1.6 * k + np.sin(v * 5.2 * k) * 1.4); b = np.sin(v * tau * 1.3 * k + np.cos(u * 8 * k) * 1.7)
    return np.clip(np.exp(-(a / thin) ** 2) * 0.8 + np.exp(-(b / (thin * 0.8)) ** 2) * 0.5, 0, 1)
def plate(n, emblem=None, edge=0.07, k=1.0, amount=0.55):
    """Dark engraved steel with a bright rim, and an eclipse on it if emblem = (u, v, radius, stretch)."""
    u, v = grid(n); d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); rim = ramp(-d, -edge, -edge * 0.6); inner = np.exp(-((d - edge * 1.7) / 0.009) ** 2)
    lines = scroll(u, v, k) * amount * (d > edge * 2); glow = None; ring = hole = np.zeros((n, n))
    if emblem:
        cu, cv, r, st = emblem; q = np.hypot((u - cu) * st, v - cv); ring = np.exp(-((q - r) / 0.02) ** 2); hole = (q < r * 0.94) * 1.0; lines = lines * (q > r * 1.35)
        warm = np.clip((cu - u) * st / r * 0.5 + 0.5, 0, 1)[..., None]; glow = (np.exp(-((q - r * 1.04) / 0.03) ** 2))[..., None] * (rgb("#ff9a3c") * warm + rgb("#9a7bff") * (1 - warm)) * 0.9
    e = np.clip(rim + inner * 0.8 + lines + ring, 0, 1); wear = fbm(n, 5, 41, 6)
    c = STEEL * (0.7 + wear[..., None] * 0.6); c = c * (1 - e[..., None]) + SILVER * 0.92 * e[..., None]; c = c * (1 - hole[..., None]) + rgb("#050409") * hole[..., None]
    return surface(c, rim * 0.6 + e * 0.5 + wear * 0.1 - hole * 0.4, 2.0, 0.38 - e * 0.12, np.clip(0.82 + e * 0.15 - hole * 0.6, 0, 1), glow)

# bodice, then a violet sash over the moon shoulder

def neckline(a): a = np.abs(a); return np.interp(a, [0, 0.16, 0.5, 0.85, 1.25, 1.7, np.pi], [4.62, 4.76, 5.02, 5.04, 4.84, 4.66, 4.6])
def bodice(depth):
    def point(u, v): a = (u - 0.5) * tau; y = 1.35 + (neckline(a) - 1.35) * v; r = on_torso(a, y)[0] + 0.15 - depth; return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
    return point
torso_w = lambda p, v: on_torso(side_angle(p), np.minimum(p[:, 1], 5.5))[1]
u, v = grid(1024); hide = fbm(1024, 6, 17, 20); a = np.abs(u - 0.5) * tau
seam = sum(np.exp(-((a - at * (0.75 + 0.4 * np.abs(v - 0.45))) / 0.02) ** 2) for at in (0.32, 0.8, 1.4, 2.1)); edge = ramp(v, 0.93, 0.945); lines = scroll(u * 4, v, 1.0, 0.07) * 0.32 * ramp(a, 0.35, 0.45) * (1 - edge); e = np.clip(edge + seam * 0.45 + lines, 0, 1)
c = BLACK * (0.75 + hide[..., None] * 0.7); c = c * (1 - e[..., None]) + SILVER * 0.85 * e[..., None]
sheet("bodice", bodice(0), 150, 44, torso_w, surface(c, e * 0.6 + hide * 0.15, 1.8, 0.45 - e * 0.12, e * 0.85))
sheet("bodice inside", bodice(0.07), 120, 10, torso_w, {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.01, 0.008, 0.015, 1], "metallicFactor": 0, "roughnessFactor": 0.8}}, flip=True)
rim_line = bodice(-0.015)(np.linspace(0, 1, 121), np.ones(121)); tube(rim_line, 0.035, 1, lambda q: torso_w(q[None], 0)[0], shiny, "bodice rim", 8, 8, 0)

def sash(u, v):
    t = 1 - v; s = (u * 2 - 1) * (0.36 + 0.24 * np.sin(np.clip(t * 1.25, 0, 1) * np.pi)); a = np.interp(t, [0, 0.25, 0.6, 1], [1.2, 0.8, 0.2, -0.62]) + s * 0.8; y = np.interp(t, [0, 0.25, 0.6, 1], [5.7, 5.02, 3.55, 1.95]) - s * 0.42
    r = on_torso(a, np.minimum(y, 5.6))[0] + 0.25 + 0.035 * np.cos(u * tau * 5 + np.sin(t * 5)) - 0.05 * (np.abs(u * 2 - 1) ** 6); return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
u, v = grid(512); silk = fbm(512, 5, 71, 3); pleat = np.cos(u * tau * 9 + np.sin(v * 6) * 1.2) * 0.5 + 0.5; hemline = np.clip(ramp(-u, -0.03, -0.02) + ramp(u, 0.97, 0.98), 0, 1)
def silky(base, line): return surface(base * (0.55 + 0.45 * pleat[..., None] + silk[..., None] * 0.35) * (1 - line[..., None]) + SILVER * line[..., None], pleat * 0.6 + silk * 0.3, 1.5, 0.4 - line * 0.1, line * 0.85)
sheet("sash", sash, 44, 46, torso_w, silky(VIOLET, hemline))

# collar with a hanging moonstone

u, v = grid(256); e = np.clip(ramp(v, 0.84, 0.88) + ramp(-v, -0.16, -0.12) + scroll(u * 6, v, 0.7, 0.12) * 0.6, 0, 1)
sheet("collar", collar, 80, 10, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.3), ("chest", 0.7))), surface(BLACK * (1 - e[..., None]) + SILVER * e[..., None], e, 1.8, 0.42 - e * 0.1, e * 0.85))

# the moon arm: sleeve and three plates

arm_t, _ = along_arm(tp); TOP, WRIST = 0.16, 1.93
sl = [f for f in tf if part_of(tw, "arm", "forearm", "hand")[f].mean() > 0.5 and centre(f)[0] > 1.75 and TOP < arm_t[f].mean() < WRIST]
def sleeve_trim(q, w):
    t = along_arm(q[None])[0][0]; a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + "Left")] for n in (("arm", "forearm") if t < 1 else ("forearm", "hand")))
    return q + (b - a) * ((TOP if t < 1 else WRIST - 1) - (t if t < 1 else t - 1))
u, v = grid(512); t = TOP + (1 - v) * (WRIST - TOP); cuff = ramp(t, WRIST - 0.14, WRIST - 0.1); long_lines = np.exp(-((np.sin(u * tau * 2.5 + np.sin(t * 4) * 0.9)) / 0.07) ** 2) * ramp(t, 0.95, 1.2) * 0.75; e = np.clip(cuff + long_lines + np.exp(-((t - 1.02) / 0.02) ** 2), 0, 1)
garment("sleeve", tp, tw, sl, 0.05, surface(BLACK * (0.8 + fbm(512, 5, 3)[..., None] * 0.5) * (1 - e[..., None]) + SILVER * 0.85 * e[..., None], e * 0.5 + fbm(512, 5, 13, 6) * 0.5, 1.6, 0.5 - e * 0.15, e * 0.85), thickness=0.05, folds=0.02, trim=sleeve_trim,
        uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - TOP) / (WRIST - TOP)))(*along_arm(p)))

sh_, el_ = heads[index["upperarm01.L"]], heads[index["lowerarm01.L"]]; way = (el_ - sh_) / np.linalg.norm(el_ - sh_); out_ = np.array([-way[1], way[0], 0]); out_ /= np.linalg.norm(out_); fwd = np.cross(out_, way); length_ = np.linalg.norm(el_ - sh_)
if fwd[2] < 0: fwd = -fwd
def shell(t0, t1, r0, r1, wide, point_, lip):
    def point(u, v):
        f = (u * 2 - 1) * wide; d = 1 - v; t = t0 + (t1 - t0) * d + point_ * d ** 2 * (1 - np.abs(u * 2 - 1)) ** 1.2; r = r0 + (r1 - r0) * d + 0.12 * np.sin(d * np.pi) + lip * np.clip(1 - d * 4, 0, 1) ** 2 * (0.4 + np.cos(f)) + 0.08 * ramp(d, 0.8, 1)
        return sh_ + np.outer(t * length_, way) + (np.outer(np.cos(f), out_) + np.outer(np.sin(f), fwd)) * r[:, None]
    return point
on_arm = lambda k: (lambda p, v: np.tile(one(("armLeft", k), ("shoulderLeft", 1 - k)), (len(p), 1)))
sheet("shoulder plate 3", shell(0.42, 0.7, 0.6, 0.6, 1.5, 0.16, 0), 34, 16, on_arm(0.95), plate(256, None, 0.1, 0.8, 0.4))
sheet("shoulder plate 2", shell(0.22, 0.52, 0.7, 0.7, 1.55, 0.16, 0), 34, 16, on_arm(0.8), plate(256, None, 0.1, 0.8, 0.4))
def dome(u, v):
    f = (u * 2 - 1) * 1.45; d = 1 - v; b = -1.12 + 1.95 * d + 0.34 * d ** 3 * (1 - np.abs(u * 2 - 1)) ** 1.2; r = 0.93 + 0.1 * ramp(d, 0.75, 1); wing = np.clip(1 - d * 2.6, 0, 1) ** 1.5 * np.clip(np.cos(f), 0, 1)
    p = sh_ - way * 0.1 + (np.outer(np.cos(f), out_) + np.outer(np.sin(f), fwd)) * (np.cos(b) * r)[:, None] + np.outer(np.sin(b) * r, way); return p + np.outer(wing * 0.62, out_) + np.outer(wing * 0.2, -way)
sheet("shoulder plate", dome, 44, 30, on_arm(0.5), plate(512, (0.5, 0.36, 0.13, 1.25), 0.06, 1.1))

# bands on the sun arm
sr, er = heads[index["upperarm01.R"]], heads[index["lowerarm01.R"]]; wr = (er - sr) / np.linalg.norm(er - sr); o1 = np.cross(wr, [0, 0, 1.0]); o1 /= np.linalg.norm(o1); o2 = np.cross(wr, o1)
for i, (t, r, w_) in enumerate(((0.5, 0.5, 0.04), (0.58, 0.49, 0.022), (0.72, 0.465, 0.04))):
    tube([sr + (er - sr) * t + (o1 * np.cos(q) + o2 * np.sin(q)) * r for q in np.linspace(0, tau, 33)], w_, 1.6, lambda q: one(("armRight", 1)), shiny, f"band{i}", 1, 8, 0)

# legs: dark stockings and engraved boots

garment("stockings", tp, tw, [f for f in tf if torso_only[f].mean() < 0.3 and centre(f)[1] < 1.9 and centre(f)[1] > -7.9 and abs(centre(f)[0]) < 2.4], 0.03, fabric("#1a1214", weave * 0.3 + fbm(512, 5, 7) * 0.4, 0.6, 0.3, 0.55), 0.5, 0)
boot_top = lambda a: -3.15 + 1.0 * np.maximum(0, np.cos(a)) ** 3
bt = [f for f in tf if torso_only[f].mean() < 0.1 and centre(f)[1] < boot_top(leg_angle(centre(f)))]
def boot_trim(q, w): return np.array([q[0], boot_top(leg_angle(q)), q[2]]) if q[1] > -4 else q
u, v = grid(1024); a = (u - 0.5) * tau; y = -8.3 + v * 7.2; top_edge = ramp(y, boot_top(a) - 0.2, boot_top(a) - 0.15); shin = np.exp(-((np.abs(a) - 0.5 - 0.15 * np.sin(y * 1.5)) / 0.035) ** 2); chevron = np.exp(-((np.sin((y * 1.0 - np.abs(a) * 0.9) * 2.4)) / 0.07) ** 2) * (np.abs(a) < 0.5)
e = np.clip(top_edge + shin * 0.9 + chevron * 0.8 + scroll(u * 3, v * 2.2, 1.0, 0.06) * 0.35 * (np.abs(a) > 0.6), 0, 1); hide = fbm(1024, 6, 17, 20)
c = rgb(S["boots"]) * (0.75 + hide[..., None] * 0.6); c = c * (1 - e[..., None]) + SILVER * 0.85 * e[..., None]
garment("boots", pointed(relax(tp, tf, 6, 0.4 * (tp[:, 1] < -7.2))), tw, bt, lambda p, w: 0.1 + 0.05 * ramp(p[:, 1], -4.2, -3.2), surface(c, e * 0.7 + hide * 0.14, 1.9, 0.4 - e * 0.12, 0.3 + e * 0.6), thickness=0.07, trim=boot_trim, uv=lambda p, w: (leg_angle(p) / tau + 0.5, (p[:, 1] + 8.3) / 7.2))

# skirt: a violet inside, long pointed panels over it, and two thin veils

def hip(y): return np.interp(y, [-8, -1, 0.5, 1.62], [2.0, 1.98, 1.95, 1.62]) + 0.1, np.interp(y, [-8, 0.5, 1.62], [1.3, 1.3, 1.12]) + 0.1, np.interp(y, [-8, 0.5, 1.62], [0.25, 0.2, 0.36])
def panel(a0, wide, long_, flare_, lift, tip, phase, start=1.72):
    def point(u, v):
        s = u * 2 - 1; d = 1 - v; a = a0 + s * wide * (1 + 0.45 * d) * (1 - 0.86 * ramp(d, 0.62, 1.0)) + 0.1 * d ** 2 * np.sin(phase); y = start - long_ * d * (1 - tip * np.abs(s))
        rx, rz, cz = hip(y); r = lift + 0.1 * d + flare_ * d ** 1.7 + 0.2 * d * np.sin(s * 2.4 + phase) + 0.12 * d * np.sin(d * 7 + phase * 2); return np.stack([np.sin(a) * (rx + r), y, cz + np.cos(a) * (rz + r)], -1)
    return point
def cloth_w(p, v):
    k = 0.55 * (1 - v) ** 0.7; left = ramp(p[:, 0], -1.0, 1.0); return np.outer(1 - k, pick(hips=0.85, spine=0.15)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1))
def inner(u, v):
    d = 1 - v; a = 0.62 + 0.25 * d + (tau - 1.24 - 0.5 * d) * u; y = 1.6 - 8.0 * d + 0.25 * d ** 3 * np.cos(9 * a); rx, rz, cz = hip(y); r = 1.95 * d ** 1.6 + (0.02 + 0.3 * d) * np.cos(9 * a + 1); return np.stack([np.sin(a) * (rx + r), y, cz + np.cos(a) * (rz + r)], -1)
u, v = grid(1024); d = 1 - v; soft = fbm(1024, 6, 71, 4); line = ramp(d, 0.975, 0.982)
mauve = rgb(S["lining"]); c = VIOLET * 0.5 * (1 - ramp(d, 0.2, 1)[..., None]) + mauve * ramp(d, 0.2, 1)[..., None]
sheet("skirt", inner, 150, 34, cloth_w, surface(c * (0.8 + soft[..., None] * 0.45) * (1 - line[..., None]) + SILVER * line[..., None], soft, 1.2, 0.5, line * 0.8))
u, v = grid(1024); d = 1 - v; m_ = np.minimum(u, 1 - u); border = np.clip(ramp(-m_, -0.035, -0.022) + ramp(d, 0.985, 0.99), 0, 1); second = np.exp(-((m_ - 0.065) / 0.006) ** 2); runes = scroll(u * 1.2, v * 3.2, 1.1, 0.06) * ramp(d, 0.55, 0.78) * (m_ > 0.09); e = np.clip(border + second * 0.7 + runes * 0.75, 0, 1); twill_ = fbm(1024, 6, 19, 8)
c = BLACK * (0.8 + twill_[..., None] * 0.7) * (1 - ramp(d, 0.5, 1.1)[..., None] * 0.35) + VIOLET * 0.2 * ramp(d, 0.4, 1)[..., None]
black_cloth = surface(c * (1 - e[..., None]) + rgb("#cfc4b4") * e[..., None], twill_ * 0.5 + e * 0.4, 1.5, 0.82 - e * 0.45, e * 0.85)
for i, (a0, wide, long_, flare_) in enumerate(((0.66, 0.27, 8.9, 2.1), (-0.62, 0.27, 9.1, 1.9), (1.3, 0.33, 9.3, 2.9), (-1.22, 0.33, 9.3, 2.7), (2.05, 0.37, 9.4, 3.2), (-1.95, 0.37, 9.4, 3.2), (2.8, 0.37, 9.5, 3.3), (-2.7, 0.37, 9.5, 3.3))): sheet(f"panel{i}", panel(a0, wide, long_, flare_, 0.14, 0.08, i * 1.9), 18, 34, cloth_w, black_cloth)
u, v = grid(512); pleat = np.cos(u * tau * 6 + np.sin(v * 5)) * 0.5 + 0.5; sheet("front drape", panel(0.1, 0.36, 7.2, 0.7, 0.09, 0.05, 0.6), 26, 32, cloth_w, silky(VIOLET * 0.85, hemline))
veil_line = np.clip(ramp(-np.minimum(u, 1 - u), -0.03, -0.015) + np.exp(-((np.sin((u * 1.4 + v * 2.6) * np.pi * 2)) / 0.06) ** 2) * 0.5, 0, 1)
veil = surface(rgb("#b9a8d8") * (1 - veil_line[..., None]) + 245 * veil_line[..., None], None, 0, 0.35, None, rgb("#5a4a80")[None, None] * 0.18 + veil_line[..., None] * 40, 0.15 + veil_line * 0.42)
for i, (a0, long_, flare_) in enumerate(((1.02, 8.3, 3.1), (-0.98, 8.0, 2.9), (1.75, 8.8, 3.7), (-1.7, 8.6, 3.5))): sheet(f"veil{i}", panel(a0, 0.34, long_, flare_, 0.24, 0.06, i * 2.3 + 1), 16, 30, cloth_w, veil)

# belt with the eclipse, and a plate on each hip

def belt(u, v): a = (u - 0.5) * tau; y = 1.42 + 0.72 * v - 0.42 * np.exp(-(a / 0.42) ** 2) * (1 - v) + 0.12 * np.exp(-(a / 0.5) ** 2) * v; r = on_torso(a, np.maximum(y, 1.5))[0] + 0.29 + 0.05 * np.sin(v * np.pi); return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
u, v = grid(512); e = np.clip(ramp(v, 0.84, 0.89) + ramp(-v, -0.16, -0.11) + scroll(u * 7, v, 0.6, 0.1) * 0.45, 0, 1); wear = fbm(512, 5, 41, 6)
waist_w = lambda p, v: np.tile(one(("hips", 0.55), ("spine", 0.45)), (len(p), 1))
sheet("belt", belt, 120, 12, waist_w, surface(STEEL * 0.8 * (0.7 + wear[..., None] * 0.6) * (1 - e[..., None]) + SILVER * 0.9 * e[..., None], e, 1.8, 0.4 - e * 0.1, 0.6 + e * 0.35))
mid = np.array([0, 1.74, front_z(0, 1.74) + 0.36])
def buckle(u, v): q, r = u * tau, v * 0.6; return mid + np.stack([np.sin(q) * r, np.cos(q) * r, 0.14 * np.sqrt(np.clip(1 - v ** 2 * 0.9, 0, 1))], -1)
u, v = grid(256); ring = np.exp(-((v - 0.82) / 0.09) ** 2); hole = (v < 0.7) * 1.0; warm = (np.sin(u * tau) * -0.5 + 0.5)[..., None]
sheet("buckle", buckle, 41, 14, waist_w, surface(SILVER * (1 - hole[..., None]) + rgb("#040308") * hole[..., None], ring * 0.6, 1.4, 0.2 + hole * 0.08, 1 - hole * 0.7, np.exp(-((v - 0.72) / 0.035) ** 2)[..., None] * (rgb("#ffa54a") * warm + rgb("#a78bff") * (1 - warm)) * 0.5))
def tasset(a0):
    def point(u, v):
        s = u * 2 - 1; d = 1 - v; a = a0 + s * (0.5 - 0.12 * d); y = 1.62 - 2.5 * d * (1 - 0.34 * np.abs(s) ** 1.3) + 0.22 * (1 - d) * np.abs(s) ** 2; rx, rz, cz = hip(y); r = 0.34 + 0.3 * d ** 1.4 + 0.06 * np.cos(s * 1.4); return np.stack([np.sin(a) * (rx + r), y, cz + np.cos(a) * (rz + r)], -1)
    return point
hip_plate = plate(512, (0.5, 0.52, 0.14, 0.95), 0.06, 1.2)
for i, a0 in enumerate((1.08, -1.08)): sheet(f"hip plate{i}", tasset(a0), 24, 22, lambda p, v: np.tile(one(("hips", 0.86), ("thighLeft" if p[0, 0] > 0 else "thighRight", 0.14)), (len(p), 1)), hip_plate)

long_hair(((18, 0.0), (16, 0.12), (13, 0.24)), (8.4, 11.4), 0.3, 0.85, 31, (0.4, 0.6), True)

# jewels

MOONSTONE = {"pbrMetallicRoughness": {"baseColorFactor": [0.75, 0.72, 1, 1], "metallicFactor": 0.3, "roughnessFactor": 0.1}, "emissiveFactor": [0.3, 0.26, 0.55]}
hd, ch = one(("head", 1)), one(("chest", 1)); top_z = front_z(0, 5.75) + 0.16
star_gem("pendant", [([0, 5.66, top_z], (0, 0.2, 1), 0.14, 4, 0.08, ch)], MOONSTONE); star_gem("collar star", [([0, 5.92, top_z + 0.0], (0, 0.25, 1), 0.2, 4, 0.05, ch)], shiny)
chain = [[x, brow_y + 0.2 + 0.2 * abs(x) ** 1.4 - 0.06 * np.cos(x * 9) * (abs(x) < 0.3), face_z(x, brow_y + 0.2 + 0.2 * abs(x) ** 1.4) + 0.03] for x in np.linspace(-0.62, 0.62, 33)]
tube(chain, 0.011, 1, lambda q: hd, shiny, "circlet", 1, 6, 0)
for s in (-1, 1):
    lobe = face_pts[np.argmin(((face_pts - [s * 0.78, eyes_at[1] - 0.42, 0.25]) ** 2).sum(1))]; star_gem(f"drop{s}", [([lobe[0] + s * 0.05, lobe[1] - 0.24, lobe[2]], (s, 0, 0.6), 0.1, 4, 0.05, hd)], MOONSTONE if s > 0 else {"pbrMetallicRoughness": {"baseColorFactor": [1, 0.6, 0.25, 1], "metallicFactor": 0.3, "roughnessFactor": 0.1}, "emissiveFactor": [0.6, 0.25, 0.05]})
