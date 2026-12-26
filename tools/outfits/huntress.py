# Jessie: dark leather, gem belts with beast charms, a long split skirt with scrollwork, and tall boots

NIGHT, PLUM, SLATE = rgb(S["leather"]), rgb(S["ribbon"]), rgb(S["cloth"])
shiny = {"pbrMetallicRoughness": {"baseColorFactor": [*(np.array([170, 165, 185]) / 255) ** 2.2, 1], "metallicFactor": 0.95, "roughnessFactor": 0.3}}
TRIM = rgb("#a9a3b4")

def shows(f):
    if id(f) in in_head: return False
    v = [a for a, _ in f]; c = verts[v].mean(0)
    return armish[v].mean() > 0.5 or c[1] > 4.2 or -4.6 < c[1] < -0.4
bare_skin(shows)

def flourish(u, v, k=1.0, thin=0.09):
    """Long hooked curls, like ironwork."""
    a = np.sin((np.abs(u - 0.5) * 2.4 + 0.22 * np.sin(v * 7 * k)) * tau * k + v * 5 * k); b = np.sin(v * tau * 1.1 * k + np.cos((u - 0.5) * 9 * k) * 2.0)
    return np.clip(np.exp(-(a / thin) ** 2) * (0.5 + 0.5 * np.sin(v * 13 * k)) + np.exp(-(b / (thin * 0.7)) ** 2) * 0.5, 0, 1)

# bodice with a narrow front panel

def neckline(a): a = np.abs(a); return np.interp(a, [0, 0.16, 0.5, 0.85, 1.25, 1.7, np.pi], [4.55, 4.72, 5.04, 5.1, 4.95, 4.8, 4.75])
def bodice(depth):
    def point(u, v): a = (u - 0.5) * tau; y = 1.3 + (neckline(a) - 1.3) * v; r = on_torso(a, y)[0] + 0.15 - depth; return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
    return point
torso_w = lambda p, v: on_torso(side_angle(p), np.minimum(p[:, 1], 5.5))[1]
u, v = grid(1024); hide = fbm(1024, 6, 17, 20); a = np.abs(u - 0.5) * tau
panel_edge = 0.2 + 0.16 * np.abs(v - 0.35); seam = sum(np.exp(-((a - at) / 0.018) ** 2) for at in (panel_edge, panel_edge + 0.07, 0.85 + 0.2 * np.abs(v - 0.5), 1.5, 2.2)); edge = ramp(v, 0.925, 0.945)
brocade = flourish(u * 5, v * 1.6, 1.2, 0.14) * (a < panel_edge) * 0.4; e = np.clip(edge + seam * 0.8, 0, 1)
c = NIGHT * (0.72 + hide[..., None] * 0.7) * (1 + (a < panel_edge)[..., None] * -0.35); c = c + brocade[..., None] * 40; c = c * (1 - e[..., None]) + TRIM * 0.85 * e[..., None]
sheet("bodice", bodice(0), 150, 44, torso_w, surface(c, e * 0.7 + hide * 0.2 + brocade * 0.4, 2.0, 0.44 - e * 0.1, e * 0.8))
sheet("bodice inside", bodice(0.07), 120, 10, torso_w, {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.008, 0.008, 0.016, 1], "metallicFactor": 0, "roughnessFactor": 0.8}}, flip=True)
rim_line = bodice(-0.015)(np.linspace(0, 1, 121), np.ones(121)); tube(rim_line, 0.032, 1, lambda q: torso_w(q[None], 0)[0], shiny, "bodice rim", 8, 8, 0)

# collar, two straps, and a violet stone where they meet

u, v = grid(256); e = np.clip(ramp(v, 0.86, 0.9) + ramp(-v, -0.14, -0.1), 0, 1)
sheet("collar", collar, 80, 10, lambda p, v: np.outer(v, one(("neck", 1))) + np.outer(1 - v, one(("neck", 0.3), ("chest", 0.7))), surface(NIGHT * (1 - e[..., None]) + TRIM * e[..., None], e, 1.8, 0.45 - e * 0.1, e * 0.8))
for s in (-1, 1):
    for x0, x1, y1, r_ in ((0.34, 1.12, 5.0, 0.042), (0.08, 0.6, 4.98, 0.026)):
        line = [np.array([s * np.interp(t, [0, 1], [x0, x1]), np.interp(t, [0, 1], [5.98, y1]), 0]) for t in np.linspace(0, 1, 16)]
        for q in line: q[2] = front_z(q[0], q[1]) + 0.03
        tube(line, r_, 2.6, lambda q: one(("chest", 1)), {"pbrMetallicRoughness": {"baseColorFactor": [*(NIGHT / 255) ** 2.2 * 1.2, 1], "metallicFactor": 0.1, "roughnessFactor": 0.45}}, f"strap{s}{x0}", 1, 8, 0)

# sleeves with a pointed silver top

arm_t, _ = along_arm(tp); TOP, WRIST = 0.5, 1.95
sl = [f for f in tf if part_of(tw, "arm", "forearm", "hand")[f].mean() > 0.6 and abs(centre(f)[0]) > 1.9 and TOP < arm_t[f].mean() < WRIST]
def sleeve_trim(q, w):
    side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]; a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in (("arm", "forearm") if t < 1 else ("forearm", "hand")))
    return q + (b - a) * ((TOP if t < 1 else WRIST - 1) - (t if t < 1 else t - 1))
u, v = grid(512); t = TOP + (1 - v) * (WRIST - TOP); band = np.clip(ramp(-t, -TOP - 0.1, -TOP - 0.07) + ramp(t, WRIST - 0.1, WRIST - 0.07), 0, 1); vein = flourish(u * 2, v * 1.8, 1.0, 0.06) * ramp(t, 1.15, 1.5) * 0.8; e = np.clip(band + vein, 0, 1)
garment("sleeves", tp, tw, sl, 0.05, surface(NIGHT * (0.8 + fbm(512, 5, 3)[..., None] * 0.5) * (1 - e[..., None]) + TRIM * e[..., None], e * 0.5 + fbm(512, 5, 13, 6) * 0.5, 1.6, 0.52 - e * 0.15, e * 0.8, vein[..., None] * rgb("#7a5cff") * 0.35), thickness=0.05, folds=0.02, trim=sleeve_trim,
        uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - TOP) / (WRIST - TOP)))(*along_arm(p)))
for s, side in ((1, "L"), (-1, "R")):
    a_, b_ = heads[index[f"upperarm01.{side}"]], heads[index[f"lowerarm01.{side}"]]; way = (b_ - a_) / np.linalg.norm(b_ - a_); out_ = np.array([-way[1] * s, way[0] * s, 0]); out_ = out_ / np.linalg.norm(out_) * (1 if out_[0] * s > 0 else -1); fwd = np.cross(out_, way); fwd = fwd if fwd[2] > 0 else -fwd; L_ = np.linalg.norm(b_ - a_)
    def guard(u, v, s=s): f = (u * 2 - 1) * 1.2; d = 1 - v; t = 0.6 - 0.02 * d - (1 - d) * 0.34 * (1 - np.abs(u * 2 - 1)) ** 1.3 - (1 - d) * 0.06; r = 0.5 + 0.09 * (1 - d) ** 2; return a_ + np.outer(t * L_, way) + (np.outer(np.cos(f), out_) + np.outer(np.sin(f), fwd)) * np.broadcast_to(r, f.shape)[:, None]
    uu, vv = grid(128); m_ = np.minimum(np.minimum(uu, 1 - uu), np.minimum(vv, 1 - vv)); ee = np.clip(ramp(-m_, -0.1, -0.06) + flourish(uu, vv, 1.2, 0.12) * 0.6, 0, 1)
    sheet(f"arm guard{s}", guard, 22, 12, lambda p, v, s=s: np.tile(one((("armLeft" if s > 0 else "armRight"), 1)), (len(p), 1)), surface(TRIM * (0.45 + 0.5 * ee[..., None]), ee, 1.8, 0.35, 0.6 + ee * 0.35))

# short trousers under the skirt, and boots

garment("shorts", tp, tw, [f for f in tf if torso_only[f].mean() < 0.3 and -1.35 < centre(f)[1] < 1.9 and abs(centre(f)[0]) < 2.4], 0.045, fabric(S["leather"], weave * 0.3 + fbm(512, 5, 7) * 0.5, 0.8, 0.2, 0.7), 0.5, 0)
boot_top = lambda a: -3.95 + 0.5 * np.maximum(0, np.cos(a)) ** 2 + 0.18 * np.cos(2 * a)
bt = [f for f in tf if torso_only[f].mean() < 0.1 and centre(f)[1] < boot_top(leg_angle(centre(f)))]
def boot_trim(q, w): return np.array([q[0], boot_top(leg_angle(q)), q[2]]) if q[1] > -4.9 else q
u, v = grid(1024); a = (u - 0.5) * tau; y = -8.3 + v * 5.4; top_edge = ramp(y, boot_top(a) - 0.17, boot_top(a) - 0.12); front_ = np.exp(-((np.abs(a) - 0.62 + 0.22 * np.sin(y * 1.9)) / 0.05) ** 2); spear = np.exp(-((np.abs(a) - 0.3 * np.abs(np.sin((y + 8.2) * 1.05))) / 0.045) ** 2); knot = flourish(u * 2.4, v * 1.7, 1.1, 0.08) * (np.abs(a) < 0.62) * 0.8; toe = ramp(-y, 7.75, 7.95) * ramp(np.cos(a), 0.2, 0.5)
e = np.clip(top_edge + front_ + spear * 0.9 + knot * 0.6 + toe * 0.8, 0, 1); hide = fbm(1024, 6, 17, 20); c = rgb(S["boots"]) * (0.7 + hide[..., None] * 0.7); c = c * (1 - e[..., None]) + rgb("#9a8f92") * e[..., None]
garment("boots", pointed(relax(tp, tf, 6, 0.4 * (tp[:, 1] < -7.2))), tw, bt, lambda p, w: 0.1 + 0.08 * ramp(p[:, 1], -4.9, -3.8), surface(c, e * 0.8 + hide * 0.16, 2.0, 0.42 - e * 0.1, 0.1 + e * 0.72), thickness=0.07, trim=boot_trim, uv=lambda p, w: (leg_angle(p) / tau + 0.5, (p[:, 1] + 8.3) / 5.4))
add_heels({"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.02, 0.016, 0.022, 1], "metallicFactor": 0.2, "roughnessFactor": 0.45}}, 0.55)

# skirt

def hip(y): return np.interp(y, [-8, -1, 0.5, 1.62], [2.0, 1.98, 1.95, 1.62]) + 0.1, np.interp(y, [-8, 0.5, 1.62], [1.3, 1.3, 1.12]) + 0.1, np.interp(y, [-8, 0.5, 1.62], [0.25, 0.2, 0.36])
def cloth_w(p, v):
    k = 0.55 * (1 - v) ** 0.7; left = ramp(p[:, 0], -1.0, 1.0); return np.outer(1 - k, pick(hips=0.85, spine=0.15)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1))
OPEN = 0.16  # the split sits a little to her left
def skirt(lift, short=1.0):
    def point(u, v):
        d = 1 - v; gap_ = 0.03 + 0.74 * ramp(d, 0.16, 1.0); a = OPEN + gap_ + (tau - 2 * gap_) * u; c = np.cos(a - OPEN); y = 1.6 + (-6.7 + 1.05 * c - 1.6) * d * short + 0.24 * d ** 3 * np.cos(9 * a + 1.2)
        rx, rz, cz = hip(y); r = 0.06 + 1.75 * d ** 1.6 * (1.1 - 0.1 * c) + (0.02 + 0.32 * d ** 1.3) * (0.6 * np.cos(9 * a + 0.4) + 0.4 * np.cos(14 * a + 2)) + lift; return np.stack([np.sin(a) * (rx + r), y, cz + np.cos(a) * (rz + r)], -1)
    return point
u, v = grid(1024); d = 1 - v; m_ = np.minimum(u, 1 - u); cloth = fbm(1024, 6, 71, 4); border = np.clip(ramp(d, 0.972, 0.98) + ramp(-m_, -0.011, -0.007), 0, 1); second = np.exp(-((d - 0.945) / 0.004) ** 2) + np.exp(-((m_ - 0.024) / 0.0016) ** 2); curls = flourish((u * 9) % 1, v * 2.4, 0.9, 0.07) * ramp(d, 0.5, 0.75) * 0.95; e = np.clip(border + second * 0.7 + curls, 0, 1)
c = SLATE * (0.75 + cloth[..., None] * 0.6) * (1 - 0.3 * ramp(d, 0.4, 1)[..., None]); c = c * (1 - e[..., None]) + TRIM * 0.9 * e[..., None]
sheet("skirt", skirt(0.03), 170, 38, cloth_w, surface(c, cloth * 0.6 + e * 0.4, 1.5, 0.7 - e * 0.35, e * 0.78))
c = PLUM * 0.55 * (0.7 + cloth[..., None] * 0.7); sheet("lining", skirt(-0.04), 170, 38, cloth_w, surface(c, None, 0, 0.7), flip=True)
def panel(a0, wide, long_, flare_, lift, phase, start=1.7):
    def point(u, v):
        s = u * 2 - 1; d = 1 - v; a = a0 + s * wide * (1 + 0.4 * d) * (1 - 0.85 * ramp(d, 0.66, 1.0)) + 0.16 * d ** 2 * np.sin(phase); y = start - long_ * d * (1 - 0.07 * np.abs(s)); rx, rz, cz = hip(y); r = lift + 0.08 * d + flare_ * d ** 1.6 + 0.16 * d * np.sin(s * 2.4 + phase) + 0.14 * d * np.sin(d * 7 + phase * 2); return np.stack([np.sin(a) * (rx + r), y, cz + np.cos(a) * (rz + r)], -1)
    return point
u, v = grid(1024); d = 1 - v; m_ = np.minimum(u, 1 - u); border = ramp(-m_, -0.05, -0.034); hooks = flourish(u, v * 3.0, 1.0, 0.09) * ramp(d, 0.45, 0.7) * (m_ > 0.1); e = np.clip(border + hooks * 0.9, 0, 1); c = SLATE * 1.25 * (0.7 + cloth[..., None] * 0.6) * (1 - e[..., None]) + TRIM * e[..., None]
leather_panel = surface(c, cloth * 0.4 + e * 0.6, 1.8, 0.62 - e * 0.28, e * 0.8)
for i, (a0, long_, flare_) in enumerate(((-0.42, 7.2, 1.25), (0.98, 7.6, 1.9), (-1.35, 7.4, 1.9), (2.2, 8.0, 2.3), (-2.3, 8.0, 2.3))): sheet(f"panel{i}", panel(a0, 0.25, long_, flare_, 0.16, i * 1.9 + 0.5), 18, 32, cloth_w, leather_panel)
u, v = grid(512); silk = fbm(512, 5, 71, 3); line = ramp(-np.minimum(u, 1 - u), -0.06, -0.04); ribbon = surface(PLUM * (0.6 + silk[..., None] * 0.7) * (1 - line[..., None]) + TRIM * 0.7 * line[..., None], silk, 1.2, 0.5, line * 0.7)
for i, (a0, long_, flare_) in enumerate(((1.32, 8.4, 3.0), (-1.05, 8.0, 2.8))): sheet(f"veil{i}", panel(a0, 0.13, long_, flare_, 0.3, i * 2.1 + 1.1), 12, 34, cloth_w, ribbon)

# three belts: two crossed, one with gems, and the charms that hang from it

waist_w = lambda p, v: np.tile(one(("hips", 0.6), ("spine", 0.4)), (len(p), 1))
def belt(y0, tilt, high, lift):
    def point(u, v): a = (u - 0.5) * tau; y = y0 + tilt * np.sin(a) + high * (v - 0.5) - 0.14 * np.exp(-(a / 0.5) ** 2); r = on_torso(a, np.maximum(y, 0.9))[0] + lift + 0.04 * np.sin(v * np.pi); return np.stack([np.sin(a) * r, y, 0.45 + np.cos(a) * r], -1)
    return point
u, v = grid(512); edge = np.clip(ramp(v, 0.82, 0.88) + ramp(-v, -0.18, -0.12), 0, 1); wear = fbm(512, 5, 41, 6); studs = np.exp(-(((u * 26) % 1 - 0.5) ** 2 * 60 + (v - 0.5) ** 2 * 30)); e = np.clip(edge * 0.4 + studs, 0, 1)
strap = surface(PLUM * 0.75 * (0.6 + wear[..., None] * 0.9) * (1 - e[..., None]) + TRIM * e[..., None], e + wear * 0.2, 1.6, 0.5 - e * 0.15, e * 0.8)
e2 = np.clip(edge + flourish(u * 9 % 1, v, 0.8, 0.12) * 0.5, 0, 1); dark = surface(NIGHT * (0.7 + wear[..., None] * 0.7) * (1 - e2[..., None]) + TRIM * e2[..., None], e2, 1.6, 0.45, e2 * 0.8)
sheet("belt", belt(1.72, 0.0, 0.52, 0.27), 120, 10, waist_w, dark); sheet("belt 2", belt(1.36, 0.3, 0.24, 0.42), 120, 8, waist_w, strap); sheet("belt 3", belt(1.3, -0.34, 0.24, 0.46), 120, 8, waist_w, strap)
VIOLET_GEM = {"pbrMetallicRoughness": {"baseColorFactor": [0.42, 0.16, 0.95, 1], "metallicFactor": 0.2, "roughnessFactor": 0.08}, "emissiveFactor": [0.3, 0.1, 0.75]}; TEAL_GEM = {"pbrMetallicRoughness": {"baseColorFactor": [0.12, 0.75, 0.85, 1], "metallicFactor": 0.2, "roughnessFactor": 0.08}, "emissiveFactor": [0.05, 0.5, 0.6]}
hd, ch, wa = one(("head", 1)), one(("chest", 1)), one(("hips", 0.6), ("spine", 0.4)); top_z = front_z(0, 5.8) + 0.14
star_gem("silver", [([0, 5.86, top_z - 0.02], (0, 0.2, 1), 0.23, 4, 0.05, ch), ([0, 1.6, front_z(0, 1.6) + 0.38], (0, 0, 1), 0.36, 4, 0.08, wa)] + [([s * 0.72, 1.72, front_z(s * 0.72, 1.72) + 0.34], (s * 0.4, 0, 1), 0.2, 8, 0.05, wa) for s in (-1, 1)], shiny)
star_gem("violet gems", [([0, 5.86, top_z + 0.02], (0, 0.2, 1), 0.13, 3, 0.1, ch), ([0, 1.6, front_z(0, 1.6) + 0.44], (0, 0, 1), 0.17, 4, 0.12, wa), ([-0.5, 0.92, front_z(-0.5, 0.92) + 0.55], (-0.3, 0, 1), 0.12, 6, 0.1, wa), ([0.5, 0.92, front_z(0.5, 0.92) + 0.55], (0.3, 0, 1), 0.12, 6, 0.1, wa)], VIOLET_GEM)
star_gem("teal gems", [([s * 0.72, 1.72, front_z(s * 0.72, 1.72) + 0.38], (s * 0.4, 0, 1), 0.1, 6, 0.08, wa) for s in (-1, 1)] + [([0, 0.84, front_z(0, 0.84) + 0.56], (0, 0, 1), 0.13, 6, 0.1, wa), ([-1.0, 1.05, front_z(-1.0, 1.05) + 0.55], (-0.6, 0, 1), 0.11, 6, 0.1, wa)], TEAL_GEM)
def charm(name, at, size, outline, material):
    """A flat little animal hanging from the belt."""
    o = np.array(outline, float) * size; c_ = o.mean(0); k = len(o); at = np.array(at); f = lambda q, z: at + np.array([q[0], q[1], z]); p = [f(q, 0.03) for q in o] + [f(q, -0.03) for q in o] + [f(c_, 0.07), f(c_, -0.07)]; q = [[(2 * k, 0), (i, 0), ((i + 1) % k, 0)] for i in range(k)] + [[(2 * k + 1, 0), (k + (i + 1) % k, 0), (k + i, 0)] for i in range(k)] + [[(i, 0), (k + i, 0), (k + (i + 1) % k, 0), ((i + 1) % k, 0)] for i in range(k)]
    add(name, to_mesh(np.array(p), np.zeros((1, 2)), q, np.tile(one(("hips", 0.8), ("thighLeft", 0.2)), (len(p), 1))), {"doubleSided": True, **material})
WOLF = [(0.0, 0.5), (0.12, 0.28), (0.3, 0.42), (0.3, 0.16), (0.42, 0.0), (0.2, -0.05), (0.42, -0.16), (0.16, -0.24), (0.1, -0.46), (-0.06, -0.24), (-0.3, -0.34), (-0.2, -0.05), (-0.34, 0.12), (-0.14, 0.2)]
FOX = [(-0.5, 0.1), (-0.3, 0.3), (-0.12, 0.14), (0.12, 0.16), (0.26, 0.42), (0.34, 0.2), (0.52, 0.12), (0.34, 0.02), (0.3, -0.36), (0.18, -0.06), (-0.1, -0.06), (-0.16, -0.36), (-0.28, -0.04)]
charm("charm wolf", [0.98, 0.42, front_z(0.98, 0.7) + 0.78], 0.86, WOLF, VIOLET_GEM); charm("charm fox", [1.62, 0.36, front_z(1.4, 0.7) + 0.56], 0.86, FOX, TEAL_GEM)
star_gem("earrings", [((lambda lobe: [lobe[0] + s * 0.05, lobe[1] - 0.26, lobe[2]])(face_pts[np.argmin(((face_pts - [s * 0.78, eyes_at[1] - 0.42, 0.25]) ** 2).sum(1))]), (s, 0, 0.6), 0.11, 4, 0.05, hd) for s in (-1, 1)], shiny)

long_hair(((26, 0.0), (24, 0.24), (22, 0.5), (18, 0.76)), (5.4, 7.6), 0.4, 1.0, 5, (0.34, 0.5), True, (2.6, 4.2), 0.34, 0.42)
