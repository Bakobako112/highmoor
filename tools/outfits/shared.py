# shared by the outfits: painted cloth, sheets from formulas, measured body parts, long hair and jewels

from PIL import ImageDraw
SILVER = rgb("#c9d3ea")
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

# skin that shows

armish = weight_of("arm", "forearm", "hand", "thumb", "index", "middle", "ring", "pinky")
in_head = {id(f) for f in head_faces}
def bare_skin(shows):
    source2 = source.resize((1024, 1024), Image.LANCZOS); base = np.asarray(source2, float)
    grey = base.mean(-1, keepdims=True); base = (grey + (base - grey) * 1.12) * (rgb(S["tone"]) / np.array([214, 168, 141]))
    skin_faces = [f for f in groups["body"] if shows(f)]
    place2, covered2 = locate(skin_faces, uvs, 1024, 1024)
    # keep only the fine detail of the old picture
    soft2 = np.asarray(Image.fromarray(np.clip(base, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(7)), float); fine2 = np.clip(base / np.maximum(soft2, 1), 0.93, 1.05) ** 0.7
    base = even * fine2
    base *= 1 + ((noise3(place2, 46, 1.0) * 0.02 + noise3(place2, 2.4, 9.0) * 0.012) * covered2)[..., None]
    base = np.where(covered2[..., None], base, np.asarray(Image.fromarray(np.clip(base, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(6)), float))
    add("skin", to_mesh(verts, uvs, skin_faces, full, body_n), {"pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.clip(base, 0, 255).astype("uint8")), 90), "metallicFactor": 0, "roughnessFactor": 0.5}})

# measured body

side_angle = lambda p, cz=0.45: np.arctan2(p[..., 0], p[..., 2] - cz)
torso_only = part_of(tw, "arm", "forearm", "hand")
shape_p = relax(tp, tf, 14, np.full(len(tp), 0.45)); near_torso = np.flatnonzero((torso_only < 0.3) & (np.abs(tp[:, 0]) < 2.1) & (tp[:, 1] > 0) & (tp[:, 1] < 5.7))
ta, ty = side_angle(shape_p[near_torso]), shape_p[near_torso, 1]; tr = np.hypot(shape_p[near_torso, 0], shape_p[near_torso, 2] - 0.45)
def on_torso(a, y):
    """Distance from the middle of the body, and bone weights, at an angle and height."""
    d = (((a[:, None] - ta[None] + np.pi) % tau - np.pi) * 1.5) ** 2 + (y[:, None] - ty[None]) ** 2; k = np.argpartition(d, 10, axis=1)[:, :10]; w = np.exp(-np.take_along_axis(d, k, 1) / 0.05) + 1e-9
    w /= w.sum(1, keepdims=True); return (tr[k] * w).sum(1), (tw[near_torso][k] * w[..., None]).sum(1)
def banded(w_, h_, base_colour, edges=0.16):
    u, v = grid(256); e = np.clip(ramp(v, 1 - edges, 1 - edges * 0.7) + ramp(-v, -edges, -edges * 0.7), 0, 1)
    return surface(base_colour * (1 - e[..., None]) + SILVER * e[..., None], e * 0.6, 1.6, 0.4 - e * 0.1, e * 0.85)
col_lo, col_hi = 5.92, 6.62
near_neck = np.flatnonzero((np.abs(tp[:, 1] - 6.3) < 0.45) & (np.abs(tp[:, 0]) < 1.0)); na, ny = side_angle(tp[near_neck], 0.08), tp[near_neck, 1]; nr = np.hypot(tp[near_neck, 0], tp[near_neck, 2] - 0.08)
def collar(u, v):
    a = (u - 0.5) * tau; y = col_lo - 0.14 * np.cos(a) + (col_hi - col_lo + 0.1 * np.cos(a)) * v; d = (((a[:, None] - na[None] + np.pi) % tau - np.pi) * 1.2) ** 2 + ((np.maximum(y, 6.12)[:, None] - ny[None]) * 1.5) ** 2; w = np.exp(-d / 0.03) + 1e-12
    r = (w * nr).sum(1) / w.sum(1) + 0.08 + 0.1 * (1 - v) ** 2 + 0.04 * v ** 2; r = np.minimum(r, 0.86 + 0.16 * (1 - v)); return np.stack([np.sin(a) * r, y, 0.08 + np.cos(a) * r], -1)
front_points = np.concatenate([tp[(tp[:, 2] > 0.1) & (np.abs(tp[:, 0]) < 2.2) & (tp[:, 1] > 0)]])
def front_z(x, y):
    d = ((front_points[:, :2] - [x, y]) ** 2).sum(1); k = np.argsort(d)[:6]; w = 1 / (d[k] + 0.003); return (front_points[k, 2] * w).sum() / w.sum()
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
leg_x = lambda y: np.interp(y, [-8.2, -7.48, -3.27, 0.66], [1.69, 1.69, 1.4, 0.97]); leg_z = lambda y: np.interp(y, [-8.2, -7.48, -3.27, 0.66], [0.4, 0.25, 0.49, 0.17])
leg_angle = lambda p: np.arctan2((p[..., 0] - np.sign(p[..., 0]) * leg_x(p[..., 1])) * np.sign(p[..., 0]), p[..., 2] - leg_z(p[..., 1]))
def pointed(p):
    k = np.clip((p[:, 2] - 1.0) / 1.2, 0, 1) * (p[:, 1] < -7.0); q = p.copy(); fx = np.sign(p[:, 0]) * 1.86
    q[:, 0] = fx + (p[:, 0] - fx) * (1 - 0.42 * k); q[:, 2] += 0.3 * k ** 2; return q
def add_heels(material=None, tall=1.0):
    hp, hf = [], []
    for s in (-1, 1):
        start = len(hp); foot = heads[index["foot.L"]] * [s, 1, 1]
        for yy_, r in ((-7.75, 0.42), (-8.1, 0.36), (-8.45, 0.2), (-8.95 + 0.9 * (1 - tall), 0.12), (-9.05 + 1.0 * (1 - tall), 0.13)):
            for k in range(12): hp.append([foot[0] + r * np.sin(k / 12 * tau), yy_, foot[2] - 0.42 + r * np.cos(k / 12 * tau) * 0.9 + (yy_ + 8) * -0.05])
        hf += [[(start + i * 12 + k, 0), (start + (i + 1) * 12 + k, 0), (start + (i + 1) * 12 + (k + 1) % 12, 0), (start + i * 12 + (k + 1) % 12, 0)] for i in range(4) for k in range(12)]
    add("heels", to_mesh(np.array(hp), np.zeros((1, 2)), hf, np.array([one(("footLeft" if q[0] > 0 else "footRight", 1)) for q in hp])), material or {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [*(SILVER / 255) ** 2.2, 1], "metallicFactor": 0.9, "roughnessFactor": 0.3}})

# long hair

def long_hair(layers, length, curl, spread, seed=12, width=(0.3, 0.46), parted=False, turns_=(1.5, 2.1), bounce=0.32, puff=0.0, warp=None, middle=None, relight=False):
    hair_n = 512; u, v = np.meshgrid((np.arange(hair_n) + 0.5) / hair_n, 1 - (np.arange(1024) + 0.5) / 1024); r = np.random.default_rng(8)
    lanes = np.zeros(hair_n); reach = np.zeros(hair_n)
    for w_, a_ in ((40, 0.5), (90, 0.35), (170, 0.25)): lanes += np.interp(np.arange(hair_n) / hair_n * w_, np.arange(w_ + 1), r.random(w_ + 1)) * a_
    for w_, a_ in ((26, 0.6), (80, 0.4)): reach += np.interp(np.arange(hair_n) / hair_n * w_, np.arange(w_ + 1), r.random(w_ + 1)) * a_
    lanes = (lanes - lanes.min()) / np.ptp(lanes); across = np.abs(u - 0.5) * 2
    tone = 0.6 + lanes[None] * 0.48; k_ = np.clip((v - 0.72) / 0.28, 0, 1); tone = tone * (1 - k_) + 0.96 * k_; tone = tone * (0.94 + 0.1 * np.sin(v * 9 + lanes[None] * 3))
    solid = np.clip((1.02 - across + (reach[None] - 0.5) * 0.4) * 5, 0, 1) * np.clip((v - 0.24 * (1 - reach[None]) - 0.1 * across) * 9, 0, 1) * np.clip((1 - v - 0.3 * reach[None] ** 1.5) * 20, 0, 1)
    lock_tex = {"alphaMode": "MASK", "alphaCutoff": 0.4, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.concatenate([np.clip(rgb(S["hair"]) * tone[..., None] * 1.05, 0, 255), solid[..., None] * 255], -1).astype("uint8"), "RGBA"), 88), "metallicFactor": 0, "roughnessFactor": 0.55}}
    hp, ht, hq, hw, hn, hc = [], [], [], [], [], []
    skull = heads[index["head"]] + [0, 0.62, -0.05] if middle is None else np.array(middle, float); r = np.random.default_rng(seed)
    for layer, (count, push) in enumerate(layers):
        for i in range(count):
            th = np.interp(i + r.uniform(-0.25, 0.25), [0, count - 1], [-1.72, 1.72]) * (1 - 0.1 * layer)  # 0 = straight back
            long_ = r.uniform(*length) * (1 - 0.16 * abs(th) / 2); wide = r.uniform(*width); phase = r.uniform(0, tau); turns = r.uniform(*turns_); start = len(hp); out = np.array([np.sin(th), 0, -np.cos(th)]); side = np.array([np.cos(th), 0, np.sin(th)])
            path = []
            for k in np.linspace(0, 1, 30):
                drop = long_ * k; y = skull[1] + 0.5 - 0.25 * layer * 0.4 - drop
                # over the skull, in at the neck, out over the shoulders, then free
                rad = np.interp(y, [-1.5, 1.5, 3.5, 5.0, 5.9, 6.8, 7.6, 8.4], [2.7, 2.2, 1.95, 1.66, 1.14, 0.82, 0.6, 0.3]) + push * ramp(k, 0.16, 0.4)
                if puff: rad += puff * np.exp(-((y - 6.3) / 1.25) ** 2) * ramp(k, 0.02, 0.2)
                wave = ramp(k, 0.25, 0.75); curl_ = curl * wave * np.sin(k * turns * tau + phase); lift = bounce * wave * np.cos(k * turns * tau + phase)
                p = np.array([skull[0], 0, skull[2] - 0.12 * k]) + out * (rad + lift) * [1.05, 1, 0.92] + side * (curl_ + np.sin(th) * 0.55 * k ** 1.5) + np.array([np.sin(th) * (spread + 0.25 * layer) * ramp(k, 0.2, 0.75), 0, 0])
                p[1] = y + 0.35 * ramp(k, 0.82, 1) ** 2; path.append(p)
            path = np.array(path)
            for k in range(30):
                ahead = path[min(29, k + 1)] - path[max(0, k - 1)]; ahead /= np.linalg.norm(ahead); outk = path[k] - [skull[0], path[k][1], skull[2]]; outk /= np.linalg.norm(outk); sd = np.cross(ahead, outk); sd /= np.linalg.norm(sd); up_ = np.cross(sd, ahead); kk = k / 29
                half = wide * (0.26 + 0.9 * np.sin(np.pi * min(1, kk * 1.02 + 0.03)) - 0.25 * kk)
                for j in range(5):
                    s = j / 2 - 1; hp.append(path[k] + sd * half * s - up_ * 0.16 * half * 2 * s * s); ht.append([(s + 1) / 2 * 0.98 + 0.01, 1 - kk]); n_ = up_ * (1 if up_ @ outk > 0 else -1) + sd * s * 0.55; hn.append(n_ / np.linalg.norm(n_))
                    free = ramp(6.9 - hp[-1][1], 0, 2.6); hw.append(one(("head", 1 - free), ("chest", free * 0.8 + 1e-6), ("spine", free * 0.2 + 1e-6)))
            hq += [[(start + k * 5 + j + x, start + k * 5 + j + x) for x in (0, 1, 6, 5)] for k in range(29) for j in range(4)]
    if parted:  # strands from a parting on top of the head down both sides
        cap = proxy("hair", S["hairstyle"])[0] - skull; far = np.linalg.norm(cap, axis=1); cap = cap / far[:, None]; unit = lambda x: np.array(x, float) / np.linalg.norm(x)
        def on_cap(q): w_ = np.exp((cap @ q - 1) / 0.012); return (far * w_).sum() / w_.sum()
        long_part = (hp, ht, hq, hw, hn); hp, ht, hq, hw, hn = [], [], [], [], []
        for layer in (0, 1):
            for s_ in (-1, 1):
                for i in range(12):
                    f = i / 11; a_, b_ = unit([s_ * 0.03, 0.78 + 0.35 * np.sin(f * np.pi), 0.74 - 1.5 * f]), unit([s_ * (1.0 - 0.45 * f), -0.62 + r.uniform(-0.12, 0.12), 0.34 - 1.25 * f]); wide = r.uniform(0.2, 0.3); start = len(hp); path = []
                    for k in np.linspace(0, 1, 30):
                        q = unit(a_ * (1 - k) + b_ * k + np.array([s_ * 0.32, 0.18, 0]) * np.sin(k * np.pi)); path.append(skull + q * (on_cap(q) + 0.02 + 0.045 * layer + 0.02 * np.sin(i * 2.3 + k * 5)))
                    path = np.array(path)
                    for k in range(30):
                        ahead = unit(path[min(29, k + 1)] - path[max(0, k - 1)]); outk = unit(path[k] - skull); sd = unit(np.cross(ahead, outk)); up_ = np.cross(sd, ahead); kk = k / 29; half = wide * (0.55 + 0.6 * np.sin(np.pi * min(1, kk + 0.1)))
                        for j in range(5):
                            s = j / 2 - 1; hp.append(path[k] + sd * half * s - up_ * 0.1 * half * s * s); ht.append([(s + 1) / 2 * 0.98 + 0.01, 0.93 - kk * 0.82]); n_ = up_ * (1 if up_ @ outk > 0 else -1) + sd * s * 0.45; hn.append(n_ / np.linalg.norm(n_)); free = ramp(6.9 - hp[-1][1], 0, 2.6); hw.append(one(("head", 1 - free), ("chest", free + 1e-6)))
                    hq += [[(start + k * 5 + j + x, start + k * 5 + j + x) for x in (0, 1, 6, 5)] for k in range(29) for j in range(4)]
        m = to_mesh(np.array(hp), np.array(ht), hq, np.array(hw), np.array(hn)); m["c"] = fade_hair(m["p"]); add("strands", m, lock_tex); hp, ht, hq, hw, hn = long_part
    if not hp: return
    if warp: hp = warp(np.array(hp))  # made for a grown-up, fitted to somebody else
    if relight:  # moved so far that the light has to be worked out again: every lock looks up and forward
        pts_ = np.array(hp); sky = np.array([0, 0.7, 0.7]); turned = []
        for f in hq: c = pts_[[k[0] if isinstance(k, (tuple, list)) else k for k in f]]; turned.append(list(f)[::-1] if np.cross(c[2] - c[0], c[-1] - c[1]) @ sky < 0 else list(f))
        hq = turned; hn = smooth_normals(pts_, hq) * 0.55 + sky; hn /= np.linalg.norm(hn, axis=1, keepdims=True)
    hp, hn = np.array(hp), np.array(hn); m = to_mesh(hp, np.array(ht), hq, np.array(hw), hn); m["c"] = fade_hair(m["p"]); add("locks", m, lock_tex)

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
brow_y = eyes_at[1] + 0.62; face_pts = verts[sorted({a for f in head_faces for a, _ in f})]
def face_z(x, y): d = ((face_pts[:, :2] - [x, y]) ** 2).sum(1) + (face_pts[:, 2] < 0.4) * 9; k = np.argsort(d)[:4]; return face_pts[k, 2].mean()
