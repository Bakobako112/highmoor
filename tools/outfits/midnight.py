# Marten: a marten's head, paws and two tails on a hunter's body, in leather, steel and a torn blue cloak

import sculpt; from sculpt import Beast, bend, curve
unit_ = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); mix = lambda c, k, d: c * (1 - np.clip(k, 0, 1)[..., None]) + d * np.clip(k, 0, 1)[..., None]; line = lambda x, w: np.exp(-(x / w) ** 2)
nodes[:] = []  # none of the human face stays
COAT, CLOTH, LEATHER, STEEL, PALE = rgb(S["coat"]), rgb(S["cloth"]), rgb(S["leather"]), rgb("#8d95a3"), rgb("#a59a9d")
HIP, WAIST, SHOULDER, NECK, KNEE, ANKLE = y_of("upperleg01.L"), y_of("spine04") + 0.3, y_of("upperarm01.L"), y_of("neck01"), y_of("lowerleg01.L"), y_of("foot.L"); CZ = 0.45; HEAD = heads[index["head"]] + [0, 0.95, 0.35]

# two tails need bones

def bone(name, at, parent):
    global full, tw, heads
    KEEP[name] = name; index[name] = len(order); order.append(name); parents.append(index[parent]); heads = np.concatenate([heads, [at]]); full = np.pad(full, ((0, 0), (0, 1))); tw = np.pad(tw, ((0, 0), (0, 1)))
LINKS, LINK = 8, 1.28; tails = {}
for s, side in ((1, "Left"), (-1, "Right")):
    path = [np.array([s * 0.22, HIP + 0.75, CZ - 0.75]) + unit_(np.array([s * 0.3, 0, -1.0])) * LINK * i for i in range(LINKS + 1)]; tails[side] = np.array(path)
    for i in range(LINKS): bone(f"tail{i + 1}{side}", path[i], "root" if i == 0 else f"tail{i}{side}")

def furry(name, p, n, f, w, colour, length, flow):
    """Skin that grows fur in the game: a colour, a length and a direction for every point."""
    along = unit_(flow); along = along - n * (along * n).sum(1, keepdims=True); m = dict(p=p, n=n, t=np.zeros((len(p), 2)), w=w, f=np.asarray(f), c=(np.clip(colour, 0, 255) / 255) ** 2.2, fur=np.concatenate([along * 0.98, np.clip(length, 0, 1)[:, None]], 1))
    add("fur " + name, m, {"pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.78}})
def bones_of(b): w = np.zeros((len(b.w), len(order))); [w.__setitem__((slice(None), index[name]), w[:, index[name]] + b.w[:, i]) for i, (name, _, _) in enumerate(b.bones)]; return w
patchy = lambda p, seed=3: noise3(p, 1.1, seed) * 0.6 + noise3(p, 3.2, seed + 4) * 0.4

# head

X, Y, Z = HEAD; K = 1.16; at = lambda x, y, z: (X + x * K, Y + y * K, Z + z * K); b = Beast("head").bone("neck01", heads[index["neck01"]]).bone("head", heads[index["head"]], "neck01"); hl = lambda a, c, r1, r2, g=1: b.limb("head", at(*a), at(*c), r1 * K, r2 * K, g)
hl((0, 0.08, -0.36), (0, 0.06, 0.1), 0.8, 0.76, 0); hl((0, -0.2, -0.3), (0, -0.2, 0.2), 0.72, 0.66, 0)
hl((0, -0.22, 0.45), (0, -0.3, 1.16), 0.42, 0.235); hl((0, 0.2, 0.5), (0, -0.14, 1.12), 0.3, 0.17); hl((0, -0.5, 0.2), (0, -0.55, 0.98), 0.33, 0.17)
for s in (1, -1): hl((s * 0.5, -0.24, 0.12), (s * 0.24, -0.36, 0.78), 0.4, 0.2); hl((s * 0.15, 0.33, 0.7), (s * 0.64, 0.5, 0.42), 0.14, 0.15); hl((s * 0.13, -0.38, 1.12), (s * 0.13, -0.4, 1.24), 0.15, 0.14); hl((s * 0.3, 0.55, 0.2), (s * 0.55, 0.5, -0.1), 0.3, 0.3)
b.limb("neck01", at(0, -0.55, -0.32), at(0, -1.45, -0.5), 0.62, 0.72); b.sculpt(0.055, {0: 0.1, 1: 0.05}, 3.0, 0.0)
p, n = b.p.astype(float), b.n.astype(float); r = (p - HEAD) / K; ax = np.abs(r[:, 0]); eye = np.array([0.4, 0.14, 0.62])
near_eye = np.sqrt(((np.stack([ax, r[:, 1], r[:, 2]], 1) - eye) ** 2).sum(1)); muzzle = ramp(r[:, 2], 0.72, 1.15); brow = np.exp(-(((ax - 0.4) / 0.15) ** 2 + ((r[:, 1] - 0.52) / 0.1) ** 2)) * (r[:, 2] > 0.2); cheek = np.exp(-(((ax - 0.62) / 0.3) ** 2 + ((r[:, 1] + 0.28) / 0.22) ** 2 + ((r[:, 2] - 0.42) / 0.4) ** 2))
c = COAT * (0.86 + 0.3 * patchy(p)[:, None]); c = mix(c, muzzle * 0.55, rgb("#7a6866")); c = mix(c, brow * 0.95, PALE * 1.1); c = mix(c, cheek * 0.7, PALE * 0.85); c = mix(c, ramp(-r[:, 1], 0.42, 0.66) * (r[:, 2] > 0.1) * 0.6, PALE * 0.75); c = mix(c, line(near_eye - 0.24, 0.09), rgb("#0d0809")); c = mix(c, line(ax, 0.1) * ramp(r[:, 1], 0.2, 0.8) * 0.5, rgb("#1d1416"))
long_ = 0.09 + 0.16 * ramp(-r[:, 2], -0.5, 0.1) + 0.26 * cheek + 0.2 * ramp(r[:, 1], 0.6, 0.9) + 0.25 * ramp(-r[:, 1], 0.7, 1.2); long_ = long_ * (1 - ramp(r[:, 2], 0.5, 0.95) * 0.75) * ramp(near_eye, 0.2, 0.5)
furry("head", p, n, b.f, bones_of(b), c, long_, r * [0.7, 0.25, 0] + [0, -0.25, -1.0])
hw = one(("head", 1)); DARK = {"pbrMetallicRoughness": {"baseColorFactor": [0.012, 0.008, 0.009, 1], "metallicFactor": 0, "roughnessFactor": 0.22}}
def blob_(name, list_, material, colour=None):
    P, N, F, C, W = [], [], [], [], []
    for centre_, radius, squash, look, weight in list_:
        a, t = np.meshgrid(np.linspace(0, tau, 57), np.linspace(0, np.pi, 37)); d = np.stack([np.cos(a) * np.sin(t), np.cos(t), np.sin(a) * np.sin(t)], -1).reshape(-1, 3); k = len(P) and sum(len(x) for x in P); P.append(np.array(centre_) + d * radius * np.array(squash)); N.append(unit_(d / np.array(squash))); W.append(np.tile(weight, (len(d), 1)))
        F += [[k + i * 57 + j, k + i * 57 + j + 1, k + (i + 1) * 57 + j + 1] for i in range(36) for j in range(56)] + [[k + i * 57 + j, k + (i + 1) * 57 + j + 1, k + (i + 1) * 57 + j] for i in range(36) for j in range(56)]; C.append(colour(d, unit_(np.array(look, float))) if colour else np.ones((len(d), 3)))
    add(name, dict(p=np.concatenate(P), n=np.concatenate(N), t=np.zeros((sum(len(x) for x in P), 2)), w=np.concatenate(W), f=np.array(F), **({"c": np.concatenate(C)} if colour else {})), material)
def iris_(d, look):
    """Gold with a slit, under a heavy lid that comes down towards the nose."""
    k = np.arccos(np.clip(d @ look, -1, 1)); side = unit_(np.cross([0, 1, 0], look)); upw = np.cross(look, side); x, y = (d @ side) * np.sign(look[0]), d @ upw; slit = np.hypot(x * 2.6, y * 0.8); g = mix(np.tile(rgb("#ffd34a"), (len(d), 1)), ramp(k, 0.25, 0.9), rgb("#c0620f")); g = mix(g, ramp(-slit, -0.36, -0.3), rgb("#050303"))
    lid = np.maximum(ramp(y, 0.3 + 0.34 * x, 0.38 + 0.34 * x), ramp(-y, 0.42 - 0.12 * x, 0.5 - 0.12 * x)); return (mix(mix(g, ramp(k, 0.95, 1.1), rgb("#060404")), lid, rgb("#0c0708")) / 255) ** 2.2
blob_("wild eyes", [(at(s * 0.385, 0.13, 0.59), 0.25, (1, 1, 1), (s * 0.36, 0.0, 1), hw) for s in (1, -1)], {"pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.08}}, iris_)
blob_("nose", [(at(0, -0.2, 1.33), 0.14, (1.2, 0.8, 0.8), (0, 0, 1), hw), (at(0, -0.3, 1.34), 0.075, (0.8, 1.2, 0.8), (0, 0, 1), hw)], DARK)
lip = [at(x, -0.5 + 0.14 * (abs(x) / 0.4) ** 1.5, 1.24 - 1.3 * abs(x) ** 1.2) for x in np.linspace(-0.42, 0.42, 25)]; tube(lip, 0.026, 1.0, lambda q: hw, DARK, "lips", 1, 6, 0)
def spikes(name, list_, material):
    for i, (path, radius, weight) in enumerate(list_): tube(path, radius * (1 - np.linspace(0, 1, len(path)) ** 1.4 * 0.97), 0.8, lambda q, w=weight: w, material, f"{name}{i}", 1, 7, 0, (0.3, 0.1, 1))
BONE = {"pbrMetallicRoughness": {"baseColorFactor": [0.72, 0.66, 0.55, 1], "metallicFactor": 0, "roughnessFactor": 0.3}}; CLAW = {"pbrMetallicRoughness": {"baseColorFactor": [0.05, 0.04, 0.045, 1], "metallicFactor": 0.1, "roughnessFactor": 0.22}}
spikes("fang", [(bend(at(s * 0.15, -0.46, 1.16), at(s * 0.16, -0.55, 1.18), at(s * 0.15, -0.66, 1.13), 6), 0.035, hw) for s in (1, -1)], BONE)
spikes("whisker", [(bend(at(s * 0.22, -0.36 - 0.05 * k, 1.12 - 0.05 * k), at(s * 0.8, -0.3 - 0.1 * k, 1.15), at(s * 1.02, -0.44 - 0.14 * k, 0.85), 9), 0.005, hw) for s in (1, -1) for k in range(3)], {"pbrMetallicRoughness": {"baseColorFactor": [0.3, 0.3, 0.34, 1], "metallicFactor": 0, "roughnessFactor": 0.5}})
# ears: round, cupped, dark outside and warm inside
for s in (1, -1):
    up = unit_(np.array([s * 0.5, 1.0, -0.12])); out = unit_(np.array([s * 0.35, -0.05, 1.0])); out = unit_(out - up * (out @ up)); wide = np.cross(up, out); base = np.array(at(s * 0.6, 0.56, -0.08)); gu, gv = np.meshgrid(np.linspace(0, 1, 26), np.linspace(0, 1, 12))
    a, k = (gu.ravel() - 0.5) * 2, gv.ravel(); w_ = 0.46 * np.sqrt(np.clip(1 - np.clip(k * 1.12 - 0.42, 0, 1) ** 2 * 2.05, 0, 1)) * (0.72 + 0.5 * np.minimum(k, 0.5)); shape = lambda lift: base + np.outer(k * 1.08, up) + np.outer(a * w_, wide) + np.outer(0.26 * a ** 2 * (1 - 0.4 * k) - 0.16 * np.sin(k * np.pi) + lift, out)
    F = [[i * 26 + j + x for x in t_] for i in range(11) for j in range(25) for t_ in ((0, 1, 27), (0, 27, 26))]; F = F if s > 0 else F; quads = [[(x, x) for x in f] for f in F]
    for name, lift, flip in (("ear back", 0.0, True), ("ear inside", 0.045, False)):
        p = shape(lift); f = np.array([x[::-1] for x in F] if flip else F); n = smooth_normals(p, [[(x, x) for x in t_] for t_ in f]); toward = -1 if flip else 1; f, n = (f, n) if (n @ out).mean() * toward > 0 else (f[:, ::-1], -n)
        rim_ = np.maximum(np.abs(a), ramp(k, 0.8, 1)); c = COAT * 0.9 * np.ones((len(p), 1)) if flip else mix(np.tile(rgb("#6e4038"), (len(p), 1)), ramp(rim_, 0.62, 0.9), PALE * 0.55); c = c if flip else mix(c, ramp(-k, -0.3, 0), rgb("#2a1a1a"))
        furry(f"{name}{s}", p, n, f, np.tile(hw, (len(p), 1)), c, np.where(flip, 0.14, 0.03 + 0.2 * ramp(rim_, 0.66, 0.95) + 0.22 * ramp(-k, -0.35, 0)), np.tile(up, (len(p), 1)) + np.outer(a, wide) * 0.6)

# arms, hands and legs

arm_ = weight_of("arm", "forearm", "hand", "thumb", "index", "middle", "ring", "pinky"); hand_ = weight_of("hand", "thumb", "index", "middle", "ring", "pinky"); body_n = smooth_normals(verts, groups["body"]); t_all, _ = along_arm(verts)
def skin_part(name, keep, colour, length, flow):
    faces = [f for f in groups["body"] if keep([a for a, _ in f])]; m = to_mesh(verts, uvs, faces, full, body_n); furry(name, m["p"], m["n"], m["f"], m["w"], colour(m["p"], m["w"]), length(m["p"], m["w"]), flow(m["p"], m["w"]))
hand_col = [i for i, o in enumerate(order) if KEEP[o].startswith(("hand", "thumb", "index", "middle", "ring", "pinky"))]
down_arm = lambda p, w: np.stack([np.sign(p[:, 0]) * 0.72, -0.7 * np.ones(len(p)), 0 * p[:, 0]], 1)
skin_part("arms", lambda v: arm_[v].mean() > 0.5 and t_all[v].mean() > 0.12, lambda p, w: mix(COAT * (0.8 + 0.3 * patchy(p)[:, None]), w[:, hand_col].sum(1) * 0.55, rgb("#1c1415")), lambda p, w: 0.25 * (1 - w[:, hand_col].sum(1) * 0.8), down_arm)
skin_part("legs", lambda v: arm_[v].mean() < 0.1 and ANKLE + 0.35 < verts[v][:, 1].mean() < HIP - 0.2, lambda p, w: COAT * (0.84 + 0.32 * patchy(p)[:, None]), lambda p, w: 0.24 + 0.16 * ramp(p[:, 1], KNEE - 1, HIP - 1), lambda p, w: np.tile([0, -1.0, -0.25], (len(p), 1)))
claws_ = []
for s, side in ((1, "Left"), (-1, "Right")):
    for f in ("thumb", "index", "middle", "ring", "pinky"):
        k2, k3 = (heads[next(i for i, o in enumerate(order) if KEEP[o] == f"{f}{k}{side}")] for k in (2, 3)); way = unit_(k3 - k2); tip = k3 + way * 0.17; claws_.append((bend(tip, tip + way * 0.24 + [0, 0.03, 0], tip + way * 0.42 + [0, -0.14, 0], 6), 0.062, one((f"{f}3{side}", 1))))
    # paws
    A = heads[index["foot." + side[0]]]; ax_, az = A[0], A[2]; g = floor; paw = Beast("paw").bone("lowerleg01." + side[0], heads[index["lowerleg01." + side[0]]]).bone("foot." + side[0], A); sh, ft = "lowerleg01." + side[0], "foot." + side[0]
    paw.limb(sh, (ax_, ANKLE + 1.5, az - 0.1), (ax_, ANKLE + 0.2, az - 0.05), 0.47, 0.36).limb(ft, (ax_, ANKLE + 0.1, az), (ax_ * 1.04, g + 0.44, az + 1.15), 0.38, 0.4).limb(ft, (ax_, ANKLE, az), (ax_, g + 0.34, az - 0.3), 0.36, 0.34).limb(ft, (ax_ * 1.04 - 0.3, g + 0.36, az + 1.2), (ax_ * 1.04 + 0.3, g + 0.36, az + 1.2), 0.34, 0.34)
    for q in (-0.48, -0.16, 0.16, 0.48): x0 = ax_ * 1.04 + q; z1 = az + 1.95 - abs(q) * 0.5; paw.limb(ft, (x0, g + 0.36, az + 1.35), (x0 + q * 0.3, g + 0.25, z1), 0.25, 0.21, 1); claws_.append((bend((x0 + q * 0.3, g + 0.3, z1 + 0.12), (x0 + q * 0.36, g + 0.34, z1 + 0.42), (x0 + q * 0.4, g + 0.03, z1 + 0.58), 7), 0.085, one((f"foot{side}", 1))))
    paw.sculpt(0.07, {0: 0.12, 1: 0.04}, 3.0); p, n = paw.p.astype(float), paw.n.astype(float); furry(f"paw{s}", p, n, paw.f, bones_of(paw), COAT * (0.72 + 0.25 * patchy(p)[:, None]), 0.09 + 0.16 * ramp(p[:, 1], g + 0.9, ANKLE + 0.6), np.tile([0, -0.35, 1.0], (len(p), 1)) * np.where(p[:, 1:2] > ANKLE + 0.3, [0, 3, 0], [0, 1, 1]))
spikes("claw", claws_, CLAW)

# tails

for s, side in ((1, "Left"), (-1, "Right")):
    P = tails[side]; m_, k_ = 74, 34; t = np.linspace(0, 1, m_); mid = np.stack([np.interp(t * LINKS, np.arange(LINKS + 1), P[:, i]) for i in range(3)], 1); way = unit_(P[1] - P[0]); e1 = unit_(np.cross(way, [0, 1, 0])); e2 = np.cross(e1, way); rad = np.interp(t, [0, 0.12, 0.35, 0.62, 0.82, 0.94, 1], [0.24, 0.27, 0.42, 0.54, 0.46, 0.24, 0.03]); a = np.arange(k_) / k_ * tau
    p = np.concatenate([mid[i] + (np.outer(np.cos(a), e1) + np.outer(np.sin(a), e2)) * rad[i] for i in range(m_)]); slope = np.gradient(rad, t * LINKS * LINK); n = unit_(np.concatenate([np.outer(np.cos(a), e1) + np.outer(np.sin(a), e2) - way * slope[i] for i in range(m_)])); f = [[i * k_ + j, i * k_ + (j + 1) % k_, (i + 1) * k_ + (j + 1) % k_] for i in range(m_ - 1) for j in range(k_)] + [[i * k_ + j, (i + 1) * k_ + (j + 1) % k_, (i + 1) * k_ + j] for i in range(m_ - 1) for j in range(k_)]
    f = np.array(f); f = f if (np.cross(p[f[0][1]] - p[f[0][0]], p[f[0][2]] - p[f[0][0]]) @ n[f[0][0]]) > 0 else f[:, ::-1]; T = np.repeat(t, k_); w = np.zeros((len(p), len(order))); u_ = np.clip(T * LINKS - 0.5, 0, LINKS - 1 - 1e-6); i0 = u_.astype(int); fr = u_ - i0
    for i in range(LINKS): col = index[f"tail{i + 1}{side}"]; w[:, col] += np.where(i0 == i, 1 - fr, 0) + np.where(i0 == i - 1, fr, 0)
    base_ = ramp(-T, -0.1, 0); w *= (1 - base_ * 0.5)[:, None]; w[:, 0] += base_ * 0.5
    c = COAT * (0.84 + 0.36 * patchy(p)[:, None]); c = mix(c, ramp(T, 0.72, 1.0) * 0.55, rgb("#75656e")); c = mix(c, ramp(np.sin(np.tile(a, m_)), 0.3, 1) * 0.3, rgb("#1c1416")); furry(f"tail{s}", p, n, f, w, c, np.interp(T, [0, 0.15, 0.4, 0.8, 1], [0.25, 0.45, 0.8, 1.0, 1.0]), np.tile(way, (len(p), 1)))

# cloth, leather and steel

N = 1024; u, v = grid(N); gu, gv = grid(512); hide, clouds, scuff = fbm(N, 6, 17, 22), fbm(N, 5, 3), ramp(fbm(N, 6, 41, 9), 0.56, 0.7); h5, c5, s5 = fbm(512, 6, 17, 22), fbm(512, 5, 3), ramp(fbm(512, 6, 41, 9), 0.56, 0.7)
def leather(rim, seams=None, rivets=None, small=False, tone=LEATHER, metal_rim=False):
    hd, cl, sc = (h5, c5, s5) if small else (hide, clouds, scuff); k = np.clip(rim, 0, 1); se = np.zeros_like(hd) if seams is None else np.clip(seams, 0, 1); rv = np.zeros_like(hd) if rivets is None else np.clip(rivets, 0, 1); c = tone * (0.62 + hd[..., None] * 0.5 + cl[..., None] * 0.3); c = mix(c, sc * 0.35, tone * 1.7); c = mix(c, se * 0.7, tone * 0.3); st = np.maximum(rv, k if metal_rim else 0); c = mix(c, 0 if metal_rim else k * 0.7, tone * 0.42) if not metal_rim else c; c = mix(c, st, STEEL * (0.7 + hd[..., None] * 0.6)); return surface(c, k * 0.5 + rv * 0.8 - se * 0.5 + hd * 0.3, 2.2, 0.55 - st * 0.25, st * 0.92)
def steel(rim, groove=None, small=True, dark=0.55):
    hd, cl, sc = (h5, c5, s5) if small else (hide, clouds, scuff); k = np.clip(rim, 0, 1); g_ = np.zeros_like(hd) if groove is None else np.clip(groove, 0, 1); c = STEEL * (dark * (0.55 + hd[..., None] * 0.6 + cl[..., None] * 0.4)); c = mix(c, k, STEEL * 1.25); c = mix(c, g_ * 0.8, STEEL * 0.22); c = mix(c, sc * 0.4, STEEL * 1.1); return surface(c, k * 0.8 - g_ * 0.7 + hd * 0.15, 2.0, 0.36 + hd * 0.2 - k * 0.08, np.full_like(hd, 0.92))
limbless = part_of(tw, "arm", "forearm", "hand"); body_i = np.flatnonzero((limbless < 0.35) & (np.abs(tp[:, 0]) < 2.2) & (tp[:, 1] > HIP - 1.6) & (tp[:, 1] < NECK - 0.05)); round_p = relax(tp, tf, 10, np.full(len(tp), 0.45))[body_i]; ba, by, br = side_angle(round_p, CZ), round_p[:, 1], np.hypot(round_p[:, 0], round_p[:, 2] - CZ)
def on_body(a, y):
    d = (((a[:, None] - ba[None] + np.pi) % tau - np.pi) * 1.5) ** 2 + (y[:, None] - by[None]) ** 2; k = np.argpartition(d, 10, axis=1)[:, :10]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.05) + 1e-9; w /= w.sum(1, keepdims=True); return (br[k] * w).sum(1), (tw[body_i][k] * w[..., None]).sum(1)
ring_ = lambda a, y, r: np.stack([np.sin(a) * r, y, CZ + np.cos(a) * r], -1); body_w = lambda p, v: on_body(side_angle(p, CZ), np.clip(p[:, 1], HIP - 1, NECK - 0.3))[1]; body_uv = lambda lo, hi: lambda p, w: (side_angle(p, CZ) / tau + 0.5, np.clip((p[:, 1] - lo) / (hi - lo), 0, 1))
weave_ = lambda c, k=1.0: c * (0.62 + hide[..., None] * 0.55 + clouds[..., None] * 0.35) * k
garment("shirt", tp, tw, [f for f in tf if limbless[f].mean() < 0.72 and HIP - 0.4 < centre(f)[1] < NECK + 0.1 and abs(centre(f)[0]) < 2.45], 0.05, surface(weave_(CLOTH, 0.8), hide * 0.6, 1.8, 0.85), thickness=0.05, folds=0.05, uv=body_uv(HIP - 0.4, NECK + 0.1))
LO, HI = WAIST - 0.35, SHOULDER - 0.35; y = LO + v * (HI - LO); a = (u - 0.5) * tau; straps = sum(line(np.abs(y - yy_) - 0.17, 0.025) for yy_ in (WAIST + 0.75, WAIST + 1.75)); band_ = sum((np.abs(y - yy_) < 0.17) * 1.0 for yy_ in (WAIST + 0.75, WAIST + 1.75)); lace_ = line(np.abs(a) - 0.05, 0.012) * (1 - np.clip(band_, 0, 1)); buckle = sum(((np.abs(np.abs(a - 0.25) - 0.09) < 0.022) & (np.abs(y - yy_) < 0.2)) | ((np.abs(a - 0.25) < 0.11) & (np.abs(np.abs(y - yy_) - 0.18) < 0.03)) for yy_ in (WAIST + 0.75, WAIST + 1.75)) * 1.0
stitch_ = line(np.abs(np.abs(a) - 0.95) - 0.05, 0.008) * (np.sin(y * 60) > 0); garment("vest", tp, tw, [f for f in tf if limbless[f].mean() < 0.3 and LO < centre(f)[1] < HI and abs(centre(f)[0]) < 1.75], 0.12, leather(ramp(v, 0.95, 0.97) + ramp(-v, -0.05, -0.03) + band_ * 0.6, lace_ + straps + stitch_, buckle), thickness=0.08, uv=body_uv(LO, HI))
garment("breeches", tp, tw, [f for f in tf if limbless[f].mean() < 0.1 and HIP - 1.75 < centre(f)[1] < WAIST and abs(centre(f)[0]) < 2.6], 0.09, surface(rgb("#17110f") * (0.6 + h5[..., None] * 0.6 + c5[..., None] * 0.3), h5 * 0.6, 1.8, 0.92), thickness=0.08, uv=body_uv(HIP - 1.75, WAIST))

# belts, buckles, knives and a purse

belt_w = one(("hips", 0.6), ("spine", 0.4)); an = np.linspace(-np.pi, np.pi, 81); LEATHERY = leather(ramp(gv, 0.8, 0.9) + ramp(-gv, -0.2, -0.1), small=True, tone=LEATHER * 1.05); IRON_ = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0.3, 0.32, 0.36, 1], "metallicFactor": 1, "roughnessFactor": 0.32}}
def belt(name, y0, tilt, lift, h): r_ = lambda a, y: on_body(a, y)[0] + lift; sheet(name, lambda u, v: (lambda a: ring_(a, y0 + tilt * np.sin(a) + (v - 0.5) * h, r_(a, y0 + tilt * np.sin(a)) + 0.03 * np.sin(v * np.pi)))((u - 0.5) * tau), 90, 6, lambda p, v: np.tile(belt_w, (len(p), 1)), LEATHERY)
belt("belt", WAIST - 0.35, 0.03, 0.2, 0.42); belt("belt low", WAIST - 0.75, 0.32, 0.27, 0.3)
fz = lambda x, y, more=0.0: [x, y, front_z(x, y) + 0.27 + more]
def frame(name, c0, w_, h_, r=0.045): x, y, z = c0; tube([[x - w_, y - h_, z], [x - w_, y + h_, z], [x + w_, y + h_, z], [x + w_, y - h_, z], [x - w_, y - h_, z]], r, 1, lambda q: belt_w, IRON_, name, 1, 6, 0, (0.1, 0.2, 1))
frame("buckle", fz(0.05, WAIST - 0.35, 0.05), 0.24, 0.23); frame("buckle low", fz(-0.35, WAIST - 0.86, 0.12), 0.15, 0.16, 0.035)
for i, (s, back) in enumerate(((-1, 0.5), (1, -0.15))):
    q = np.array([s * 1.45, WAIST - 0.55, CZ + back]); way = unit_(np.array([s * 0.35, 0.75, 0.45])); tube([q + way * t for t in np.linspace(-0.1, 0.72, 8)], 0.1, 1, lambda q_: belt_w, leather(gu * 0, np.abs(np.sin(gv * 40)) > 0.8, small=True, tone=LEATHER * 0.8), f"hilt{i}", 3, 9, 0, (0.2, 0, 1)); tube([q + way * t for t in np.linspace(-1.1, -0.1, 6)], np.linspace(0.05, 0.15, 6), 1.3, lambda q_: belt_w, LEATHERY, f"sheath{i}", 2, 8, 0, (0.2, 0, 1)); blob_(f"pommel{i}", [(q + way * 0.76, 0.13, (1, 1, 1), way, belt_w), (q - way * 0.08, 0.17, (1.3, 0.5, 1), way, belt_w)], IRON_)

# torn cloth below the belt

def tear(seed, low, wild): r = np.interp(np.arange(N) / N, np.linspace(0, 1, 34), np.random.default_rng(seed).uniform(0, 1, 34)) * 0.7 + np.interp(np.arange(N) / N, np.linspace(0, 1, 120), np.random.default_rng(seed + 1).uniform(0, 1, 120)) * 0.3; return (v > (low + wild * r)[None]) * 1.0
def torn(seed, low, wild, tone, rim): k = tear(seed, low, wild); return {**surface(mix(weave_(tone), rim, LEATHER * 0.8), hide * 0.6 + rim * 0.5, 1.8, 0.86, None, None, k), "alphaMode": "MASK", "alphaCutoff": 0.5}
def tails_(a0, a1, long0): return lambda u, v: (lambda a, d: ring_(a, WAIST - 0.6 - long0 * d, on_body(a, np.full(len(a), HIP + 0.1))[0] + 0.2 + 0.55 * d ** 1.3 + 0.07 * np.cos(a * 11) * d))(a0 + (a1 - a0) * u, 1 - v)
skirt_w = lambda p, v: (lambda k, left: np.outer(1 - k, pick(hips=1)) + np.outer(k * left, pick(thighLeft=1)) + np.outer(k * (1 - left), pick(thighRight=1)))(0.55 * (1 - v) ** 0.8, ramp(p[:, 0], -0.8, 0.8)); edge_ = ramp(np.abs(u - 0.5), 0.47, 0.48) * 0.9
sheet("skirt front", tails_(-0.95, 0.35, 2.7), 60, 20, skirt_w, torn(5, 0.02, 0.2, CLOTH * 0.95, edge_)); sheet("skirt side", tails_(0.75, 2.3, 2.3), 60, 20, skirt_w, torn(8, 0.02, 0.22, CLOTH * 0.8, edge_)); sheet("skirt side 2", tails_(-2.3, -1.15, 2.1), 60, 20, skirt_w, torn(11, 0.02, 0.22, CLOTH * 0.8, edge_))

# steel: one shoulder, both forearms

sh, el = heads[index["upperarm01.L"]], heads[index["lowerarm01.L"]]; way = unit_(el - sh); up = unit_(np.array([0, 1.0, 0]) - way * way[1]); fw = np.cross(up, way)
for i, (start, long_, wide, r0) in enumerate(((0.75, 0.62, 2.7, 0.88), (0.42, 0.62, 3.0, 0.98), (-0.5, 1.2, 3.7, 1.06))):
    def plate(u, v, start=start, long_=long_, wide=wide, r0=r0): q = (u - 0.5) * wide; d = 1 - v; r = r0 + 0.12 * d - 0.05 * np.abs(q) - (0.3 * (1 - d) ** 3 if start < 0 else 0); return sh + np.outer(start + long_ * d + 0.16 * line(q, 0.6) * d, way) + np.outer(np.cos(q) * r + 0.05, up) + np.outer(np.sin(q) * r, fw)
    rim = ramp(-gv, -0.13, -0.09) + ramp(np.abs(gu - 0.5), 0.45, 0.465); lines = line(np.sin(gu * 9 + gv * 3) - gv * 1.6 + 0.4, 0.05) * (i == 2) * ramp(gv, 0.2, 0.3) + line(np.abs(gu - 0.5) - 0.4, 0.008); rivet = sum(line(np.hypot((gu - x) * 2.2, gv - 0.07), 0.018) for x in np.linspace(0.08, 0.92, 8))
    sheet(f"shoulder{i}", plate, 40, 12, lambda p, v: np.tile(one(("shoulderLeft", 0.55), ("armLeft", 0.45)), (len(p), 1)), leather(rim, lines, rivet, True, LEATHER * 0.85, True) if i == 2 else steel(rim, lines))
def trimmed(lo, hi):
    def trim(q, w):
        side = "Left" if q[0] > 0 else "Right"; t = along_arm(q[None])[0][0]; goal = lo if abs(t - lo) < abs(t - hi) else hi; a_, b_ = (heads[next(i for i, o in enumerate(order) if KEEP[o] == n + side)] for n in (("arm", "forearm") if t < 1 else ("forearm", "hand"))); return q + (b_ - a_) * (goal - t)
    return trim
arm_t, _ = along_arm(tp)
def cuff(name, lo, hi, lift, material, thick): garment(name, tp, tw, [f for f in tf if limbless[f].mean() > 0.6 and abs(centre(f)[0]) > 1.9 and lo < arm_t[f].mean() < hi], lift, material, thickness=thick, trim=trimmed(lo, hi), uv=lambda p, w: (lambda t, a: (a / tau + 0.5, 1 - (t - lo) / (hi - lo)))(*along_arm(p)))
wraps = line(np.sin(gv * 34 + np.sin(gu * tau) * 1.2), 0.2); cuff("wraps", 1.06, 1.96, 0.05, leather(wraps * 0.6, line(np.sin(gv * 34 + np.sin(gu * tau) * 1.2 + 0.8), 0.12), small=True, tone=LEATHER * 0.9), 0.04)
for s, side in ((1, "L"), (-1, "R")):
    a_, b_ = heads[index["lowerarm01." + side]], heads[index["wrist." + side]]; way = unit_(b_ - a_); long_ = np.linalg.norm(b_ - a_); back = unit_(np.cross(way, [0, 0, 1.0]) * s); back = back if back[1] > 0 else -back; sidew = np.cross(way, back); W_ = one((f"forearm{'Left' if s > 0 else 'Right'}", 1))
    def guard(u, v, a_=a_, way=way, long_=long_, back=back, sidew=sidew): m = (u - 0.5) * 2; q = m * 1.5; t = 1 - v; tip = 0.24 * line(m, 0.45) * (1 - t) ** 3; r = np.interp(t, [0, 0.3, 1], [0.62, 0.6, 0.45]) + 0.05 * np.abs(np.cos(q)); return a_ + np.outer(long_ * (0.02 + 0.9 * t) - tip * long_ * 0.6, way) + np.outer(np.cos(q) * r, back) + np.outer(np.sin(q) * r, sidew)
    rim = ramp(gv, 0.93, 0.95) + ramp(-gv, -0.07, -0.05) + ramp(np.abs(gu - 0.5), 0.46, 0.475); sheet(f"bracer{s}", guard, 34, 18, lambda p, v, w=W_: np.tile(w, (len(p), 1)), steel(rim + line(gu - 0.5, 0.012), line(gv - 0.62 - 0.5 * np.abs(gu - 0.5), 0.012) + line(gv - 0.3 - 0.5 * np.abs(gu - 0.5), 0.012)), flip=s > 0)

# scarf and cloak

def fold(name, y0, r0, thick, seed, drop):
    r = np.random.default_rng(seed); q = np.linspace(0, tau, 61); wob = sum(r.uniform(-0.05, 0.05) * np.sin(q * k + r.uniform(0, 6)) for k in range(1, 6)); path = np.stack([np.sin(q) * (r0 + 0.12 + wob), y0 - drop * np.cos(q) + wob * 1.3, 0.18 + np.cos(q) * (r0 + wob * 0.8)], -1); path[-1] = path[0]
    tube(path, thick * (1 + 0.18 * np.sin(q * 3 + seed)), 1.25, lambda q_: one(("chest", 0.55), ("neck", 0.45)), surface(weave_(CLOTH, 1.05), hide * 0.5 + line(np.sin(v * 24 + clouds * 5), 0.3) * 0.6, 2.6, 0.86), name, 4, 14, 0.7)
fold("scarf", NECK - 0.28, 1.12, 0.4, 2, 0.3); fold("scarf 2", NECK + 0.12, 0.95, 0.34, 5, 0.18); fold("scarf 3", NECK - 0.62, 1.2, 0.34, 9, 0.46)
bx, byy = 0.62, NECK - 0.95; bz = front_z(bx, byy) + 0.95; tube([[bx + np.cos(q) * (0.24 - 0.02 * q), byy + np.sin(q) * (0.27 - 0.02 * q), bz] for q in np.linspace(-0.6, 7.2, 34)], np.interp(np.linspace(0, 1, 34), [0, 0.5, 1], [0.03, 0.07, 0.02]), 1, lambda q: one(("chest", 1)), IRON_, "brooch", 1, 7, 0, (0, 0.1, 1))
def cloak(u, v):
    s = u * 2 - 1; d = 1 - v; return np.stack([s * (1.5 + 1.1 * d) + 1.0 * d ** 1.6, SHOULDER + 0.25 - 0.3 * s * s - 7.4 * d * (1 - 0.06 * s * s), CZ - 1.15 + 0.75 * s * s * (1 - 0.6 * d) - 1.9 * d ** 1.2 + (0.04 + 0.34 * d) * np.cos(s * 8.5 + 1) * ramp(d, 0.02, 0.35)], -1)
sheet("cloak", cloak, 70, 46, lambda p, v: np.outer(v, pick(chest=1)) + np.outer(1 - v, pick(chest=0.7, spine=0.3)), {**torn(21, 0.01, 0.26, CLOTH, u * 0), "doubleSided": True})
