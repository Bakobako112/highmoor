# loaded by human.py: skin, hair and clothes

y_of = lambda bone: heads[index[bone]][1]
weight_of = lambda *names: full[:, [i for i, b in enumerate(order) if any(KEEP[b].startswith(n) for n in names)]].sum(1)
S = spec["style"]
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

def noise3(p, scale, seed):
    q = p * scale; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = np.sin((i[..., 0] + dx) * 127.1 + (i[..., 1] + dy) * 311.7 + (i[..., 2] + dz) * 74.7 + seed) * 43758.5453
                out = out + (h - np.floor(h)) * np.where(dx, f[..., 0], 1 - f[..., 0]) * np.where(dy, f[..., 1], 1 - f[..., 1]) * np.where(dz, f[..., 2], 1 - f[..., 2])
    return out * 2 - 1

# head

skinny = weight_of("head", "neck", "eye")
head_faces = [f for f in groups["body"] if (lambda c: skinny[[v for v, _ in f]].mean() > 0.35 or (c[1] > y_of("neck01") - 0.75 and abs(c[0]) < 1.5))(verts[[v for v, _ in f]].mean(0))]
box = (0.635, 0.17, 0.998, 0.865)  # the part of the skin texture with the head on it
W, H = 1024, 1960
source = Image.open(f"{SKINS}/{S['skin']}").convert("RGB")
s = source.size[0]
paint = np.asarray(source.crop(tuple(int(b * s) for b in box)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2.2)), float)
sharp = np.asarray(source.crop(tuple(int(b * s) for b in box)).resize((W, H), Image.LANCZOS), float)
paint = paint * 0.45 + sharp * 0.55

head_uv = uvs.copy()
head_uv[:, 0] = (uvs[:, 0] - box[0]) / (box[2] - box[0])
head_uv[:, 1] = 1 - ((1 - uvs[:, 1]) - box[1]) / (box[3] - box[1])

# where on the head is each pixel?
place = np.zeros((H, W, 3)); covered = np.zeros((H, W), bool)
for face in head_faces:
    for k in range(1, len(face) - 1):
        tri = [face[0], face[k], face[k + 1]]
        px = np.array([[head_uv[t, 0] * W, (1 - head_uv[t, 1]) * H] for _, t in tri]); xyz = verts[[v for v, _ in tri]]
        lo = np.maximum(np.floor(px.min(0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(px.max(0)).astype(int) + 2, [W, H])
        if (hi <= lo).any(): continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        (x0, y0), (x1, y1), (x2, y2) = px
        area = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(area) < 1e-9: continue
        a = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) / area; b = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) / area; c = 1 - a - b
        ok = (a > -0.04) & (b > -0.04) & (c > -0.04)
        cell = place[lo[1]:hi[1], lo[0]:hi[0]]; cell[ok] = (a[..., None] * xyz[0] + b[..., None] * xyz[1] + c[..., None] * xyz[2])[ok]
        covered[lo[1]:hi[1], lo[0]:hi[0]] |= ok

eyes_at = (heads[index["eye.L"]] + heads[index["eye.R"]]) / 2
gap = heads[index["eye.L"]][0] - heads[index["eye.R"]][0]
rel = (place - eyes_at) / gap            # 1 = distance between the eyes
front = np.clip((place[..., 2] - eyes_at[2] + 0.55 * gap) / (0.5 * gap), 0, 1) * covered
near = lambda x, y, r: np.exp(-(((np.abs(rel[..., 0]) - x) / r[0]) ** 2 + ((rel[..., 1] - y) / r[1]) ** 2)) * front

light = paint.mean(-1, keepdims=True)
paint = light + (paint - light) * 1.12
paint = paint * (rgb(S["tone"]) / np.array([214, 168, 141]))
flush = near(0.85, -0.62, (0.42, 0.34)) * 0.5 + near(0, -0.72, (0.3, 0.26)) * 0.55 + near(0, -1.9, (0.4, 0.2)) * 0.2
paint *= 1 - flush[..., None] * np.array([0.0, 0.16, 0.15])
# lips
red = np.clip((sharp[..., 0] - sharp[..., 1] - 52) / 34, 0, 1) * near(0, -1.24, (0.62, 0.26)) ** 0.3 * (np.abs(rel[..., 1] + 1.24) < 0.42) * (np.abs(rel[..., 0]) < 0.72)
red = np.asarray(Image.fromarray((red * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(3)), float) / 255
paint = paint * (1 - red[..., None] * 0.55) + rgb(S["lips"]) * (paint.mean(-1, keepdims=True) / 150) * red[..., None] * 0.55
# scalp takes the hair colour
scalp = np.clip((118 - sharp[..., 2]) / 26, 0, 1) * (rel[..., 1] > 0.35) * covered
scalp = np.asarray(Image.fromarray((scalp * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5)), float) / 255
paint = paint * (1 - scalp[..., None] * 0.8) + rgb(S["hair"]) * 0.5 * scalp[..., None] * 0.8

# pores, fine lines and freckles, placed on the real surface so they never stretch
pores = noise3(place, 46, 1.0) * 0.55 + noise3(place, 92, 5.0) * 0.45
blotch = noise3(place, 2.4, 9.0) * 0.5 + noise3(place, 6.5, 3.0) * 0.5
paint *= 1 + (pores[..., None] * 0.022 + blotch[..., None] * np.array([0.012, 0.028, 0.03])) * covered[..., None]
spots = np.argwhere((near(0.6, -0.52, (0.72, 0.3)) + near(0, -0.5, (0.35, 0.3)) > 0.28) & (red < 0.05))
marks = np.zeros((H, W))
for cy, cx in spots[rng.choice(len(spots), S["freckles"], replace=False)]:
    r = rng.uniform(1.4, 4.2); y0, x0 = max(0, cy - 9), max(0, cx - 9)
    gy, gx = np.mgrid[y0:min(H, cy + 10), x0:min(W, cx + 10)]
    marks[y0:y0 + gy.shape[0], x0:x0 + gy.shape[1]] = np.maximum(marks[y0:y0 + gy.shape[0], x0:x0 + gy.shape[1]], rng.uniform(0.25, 0.8) * np.exp(-((gy - cy) ** 2 + (gx - cx) ** 2) / (r * r)))
paint *= 1 - marks[..., None] * np.array([0.2, 0.36, 0.42])
paint = np.where(covered[..., None], paint, np.asarray(Image.fromarray(np.clip(paint, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(9)), float))

fine = pores * (1 - red * 0.6) * 1.1 + noise3(place * [1, 0.25, 1], 60, 2.0) * red * 1.6
detail = sharp.mean(-1) - np.asarray(Image.fromarray(np.clip(sharp.mean(-1), 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(14)), float)
bump = normal_map(fine * covered + detail * 0.05, 0.34)
m = to_mesh(verts, head_uv, head_faces, full)
add("skin", m, {"pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.clip(paint, 0, 255).astype("uint8")), 92), "metallicFactor": 0, "roughnessFactor": 0.5}, "normalTexture": {**image(bump, 90), "scale": 0.75}})

# eyes, brows, lashes, hair

def recolour(path, colour, low, high, size=None):
    i = Image.open(path).convert("RGBA")
    if size: i = i.resize((size, size), Image.LANCZOS)
    a = np.asarray(i, float); l = a[..., :3].mean(-1); l = (l - np.percentile(l[a[..., 3] > 128], 4)) / (np.ptp(np.percentile(l[a[..., 3] > 128], [4, 98])) + 1e-6)
    out = rgb(colour) * (low + (high - low) * np.clip(l, 0, 1.2))[..., None]
    return Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], -1).astype("uint8"), "RGBA")

p, uv, faces, w = proxy("eyes", "HighPolyEyes")
from PIL import ImageEnhance
iris = Image.open(f"{PROXY}/eyes/HighPolyEyes/textures/{S['eyes']}").convert("RGBA").resize((1024, 1024), Image.LANCZOS)
soft = ImageEnhance.Color(iris.convert("RGB")).enhance(0.6).convert("RGBA"); soft.putalpha(iris.getchannel("A")); iris = soft
add("eyes", to_mesh(p, uv, faces, w), {"alphaMode": "BLEND", "pbrMetallicRoughness": {"baseColorTexture": image(iris, 92), "metallicFactor": 0, "roughnessFactor": 0.06}})
for kind, name, texture, colour in (("eyebrows", S["brows"], f"{S['brows']}.png", S["brow"]), ("eyelashes", "eyelashes02", "eyelashes02.png", "#2a160e")):
    p, uv, faces, w = proxy(kind, name)
    add(kind, to_mesh(p, uv, faces, w), {"alphaMode": "BLEND", "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(recolour(f"{PROXY}/{kind}/{name}/textures/{texture}", colour, 0.8, 1.2, 512)), "metallicFactor": 0, "roughnessFactor": 0.8}})
p, uv, faces, w = proxy("hair", S["hairstyle"])
strands = recolour(f"{PROXY}/hair/{S['hairstyle']}/textures/{S['hairstyle'].lower()}_diffuse.png", S["hair"], 0.5, 1.28, 1024)
add("hair", to_mesh(p, uv, faces, w), {"alphaMode": "MASK", "alphaCutoff": 0.38, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(strands, 90), "metallicFactor": 0, "roughnessFactor": 0.62}})

# cloth

def subdivide(p, w, faces):
    """One round of Catmull-Clark on quads, for smoother cloth."""
    n = len(p); data = np.concatenate([p, w], 1); fp = np.array([data[f].mean(0) for f in faces])
    edges = {}
    for k, f in enumerate(faces):
        for a, b in zip(f, f[1:] + f[:1]): edges.setdefault((min(a, b), max(a, b)), []).append(k)
    ids = {e: n + len(faces) + i for i, e in enumerate(edges)}
    ep = np.array([(data[a] + data[b] + fp[k].sum(0)) / (2 + len(k)) if len(k) > 1 else (data[a] + data[b]) / 2 for (a, b), k in edges.items()])
    total, count, rim = np.zeros_like(data), np.zeros(n), {}
    for k, f in enumerate(faces):
        for v in f: total[v] += fp[k]; count[v] += 1
    mids = np.zeros_like(data); links = np.zeros(n)
    for (a, b), k in edges.items():
        for v in (a, b): mids[v] += (data[a] + data[b]) / 2; links[v] += 1
        if len(k) == 1: rim.setdefault(a, []).append(b); rim.setdefault(b, []).append(a)
    c = np.maximum(count, 1)[:, None]; l = np.maximum(links, 1)[:, None]
    moved = np.where(count[:, None] > 2, (total / c + 2 * mids / l + (c - 3) * data) / c, data)
    for v, o in rim.items(): moved[v] = data[v] * 0.75 + sum(data[x] for x in o[:2]) * 0.125 if len(o) == 2 else data[v]
    out = np.concatenate([moved, fp, ep]); quads = []
    for k, f in enumerate(faces):
        for i, v in enumerate(f):
            a, b = f[i - 1], f[(i + 1) % len(f)]
            quads.append([v, ids[(min(v, b), max(v, b))], n + k, ids[(min(v, a), max(v, a))]])
    return out[:, :3], out[:, 3:], quads

def patch(name):
    used = sorted({v for f in groups[name] for v, _ in f}); at = {v: i for i, v in enumerate(used)}
    return verts[used], full[used], [[at[v] for v, _ in f] for f in groups[name]]

part_of = lambda w, *names: w[:, [i for i, b in enumerate(order) if any(KEEP[b].startswith(n) for n in names)]].sum(1)
def normals(p, faces): return smooth_normals(p, [[(v, 0) for v in f] for f in faces])

def relax(p, faces, rounds, amount):
    """Pulls cloth straight, so it hangs over the body instead of clinging to it."""
    links = [set() for _ in p]
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]): links[a].add(b); links[b].add(a)
    rows = np.repeat(np.arange(len(p)), [len(l) for l in links]); cols = np.array([x for l in links for x in l], int); n = np.maximum(np.bincount(rows, minlength=len(p)), 1)[:, None]
    for _ in range(rounds):
        mean = np.zeros_like(p); np.add.at(mean, rows, p[cols]); p = p + (mean / n - p) * amount[:, None]
    return p

def wrap_uv(p, w, faces, density, sleeves=True):
    """Wraps cloth around whichever limb it belongs to."""
    pairs, flat = [], []
    limbs = {}
    for side in ("Left", "Right"):
        for a, b in (("arm", "forearm"), ("forearm", "hand"), ("thigh", "shin"), ("shin", "foot")):
            limbs[a + side] = tuple(heads[next(i for i, o in enumerate(order) if KEEP[o] == x + side)] for x in (a, b))
    keys = [k for k in limbs if sleeves is True or k.startswith(tuple(sleeves or ["-"]))]; strength = np.stack([part_of(w, k) for k in keys] + [1 - sum((part_of(w, k) for k in keys), np.zeros(len(w)))], 1)
    best = strength.argmax(1)
    for f in faces:
        k = np.bincount(best[f]).argmax(); q = p[f]
        if k < len(keys):
            a, b = limbs[keys[k]]; axis = (b - a) / np.linalg.norm(b - a); side = np.cross(axis, [0, 0, 1]); side /= np.linalg.norm(side); up = np.cross(side, axis)
            r = q - a; ang = np.arctan2(r @ side, r @ up); u, v = ang * 0.62, r @ axis
        else: ang = np.arctan2(q[:, 0], q[:, 2]); u, v = ang * 1.35, -q[:, 1]
        span = 0.62 if k < len(keys) else 1.35
        base_ = u[0]; u = np.where(u - base_ > np.pi * span, u - 2 * np.pi * span, np.where(u - base_ < -np.pi * span, u + 2 * np.pi * span, u))
        ids = []
        for i in range(len(f)): flat.append([u[i] * density, v[i] * density]); ids.append((f[i], len(flat) - 1))
        pairs.append(ids)
    return np.array(flat), pairs

def rim_band(p, w, faces, n, depth):
    """Folds the open edges inwards so the cloth has thickness."""
    count = {}
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]): count.setdefault((min(a, b), max(a, b)), []).append((a, b))
    border = [e[0] for e in count.values() if len(e) == 1]
    ids = sorted({v for e in border for v in e}); new = {v: len(p) + i for i, v in enumerate(ids)}
    p2 = np.concatenate([p, p[ids] - n[ids] * depth]); w2 = np.concatenate([w, w[ids]])
    return p2, w2, faces + [[b, a, new[a], new[b]] for a, b in border]

def garment(name, p, w, faces, offset, material, density=0.55, thickness=0.06, folds=0.0, trim=None, sleeves=True):
    used = sorted({v for f in faces for v in f}); at = {v: i for i, v in enumerate(used)}
    p, w, faces = p[used], w[used], [[at[v] for v in f] for f in faces]
    n = normals(p, faces)
    p = p + n * (offset(p, w) if callable(offset) else offset)[..., None] if callable(offset) else p + n * offset
    if folds: p = p + n * ((noise3(p * [1, 0.5, 1], 1.9, 3) * 0.6 + noise3(p * [1, 1.6, 1], 4.2, 8) * 0.4) * folds)[:, None]
    if trim:
        count = {}
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]): count[(min(a, b), max(a, b))] = count.get((min(a, b), max(a, b)), 0) + 1
        edge = sorted({v for e, k in count.items() if k == 1 for v in e})
        p[edge] = np.array([trim(p[v], w[v]) for v in edge])
        soft = np.zeros(len(p)); soft[sorted({v for f in faces if set(f) & set(edge) for v in f} - set(edge))] = 0.5
        p = relax(p, faces, 3, soft)
    n = normals(p, faces)
    if thickness: p, w, faces = rim_band(p, w, faces, n, thickness)
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-6)
    flat, pairs = wrap_uv(p, w, faces, density, sleeves)
    m = to_mesh(p, flat, pairs, w)
    add(name, m, material)
    return p, n

def fabric(base_colour, height, strength, vary, rough, metal=0.0, wear=None, size=512, extra=None):
    colour = rgb(base_colour) * (1 + (fbm(size, 5, 11) - 0.5)[..., None] * vary + (height - height.mean())[..., None] * 0.35)
    if wear: k = np.clip((fbm(size, 7, 21, 9) - 0.55) * 5, 0, 1)[..., None]; colour = colour * (1 - k * 0.28) + rgb(wear) * k * 0.28
    return {"doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(Image.fromarray(np.clip(colour, 0, 255).astype("uint8")), 86), "metallicFactor": metal, "roughnessFactor": rough}, "normalTexture": {**image(normal_map(height, strength), 86), "scale": 1.0}, **(extra or {})}

yy, xx = np.mgrid[0:512, 0:512] / 512
tau = 2 * np.pi
weave = (np.sin(xx * tau * 96) * np.cos(yy * tau * 96)) * 0.5 + 0.5
creases = 1 - np.abs(fbm(512, 5, 31, 3) * 2 - 1) ** 0.6
oilskin = weave * 0.1 + creases * 0.5
twill = (np.sin((xx + yy) * tau * 80) * 0.5 + 0.5) * 0.2 + fbm(512, 5, 7) * 0.5
grain = fbm(512, 6, 17, 24) * 0.8 + creases * 0.3
stitch = np.abs(np.sin(xx * tau * 20)) * 0.75 + 0.25 * np.sin((yy * 40 + np.abs(((xx * 20) % 1) - 0.5) * 1.6) * tau)

tp, tw, tf = subdivide(*patch("helper-tights"))
centre = lambda f: tp[f].mean(0)
waist, collar, knee, ankle = y_of("upperleg01.L") + 0.85, y_of("neck01") - 0.32, y_of("lowerleg01.L"), y_of("foot.L")
arms_w, hand_w = part_of(tw, "arm", "forearm", "hand", "shoulder"), part_of(tw, "hand", "thumb", "index", "middle", "ring", "pinky")
torso = [f for f in tf if centre(f)[1] > waist - 0.35 and centre(f)[1] < collar + 0.5 and arms_w[f].mean() < 0.75 and abs(centre(f)[0]) < 1.6]
garment("shirt", tp, tw, torso, 0.05, fabric(S["shirt"], weave * 0.6 + fbm(512, 5, 3) * 0.5, 0.9, 0.16, 0.92), 0.5, 0)
legs = [f for f in tf if centre(f)[1] < waist + 0.15 and centre(f)[1] > ankle + 1.3 and hand_w[f].mean() < 0.05 and arms_w[f].mean() < 0.2]
garment("trousers", relax(tp, tf, 8, 0.5 * np.clip(1 - np.abs(tp[:, 1] - waist + 1.2) / 1.6, 0, 1)), tw, legs, 0.1, fabric(S["trousers"], twill, 1.1, 0.35, 0.93), 0.5, 0, 0.055)

shaft = knee - 0.75
boots = [f for f in tf if centre(f)[1] < shaft]
def boot_shape(p, w):
    top = np.clip((p[:, 1] - (shaft - 0.5)) / 0.5, 0, 1)
    return 0.13 + top ** 2 * 0.09
garment("boots", tp, tw, boots, boot_shape, fabric(S["boots"], grain, 1.0, 0.4, 0.5, wear="#8a6a4c"), 0.5, 0.07, 0.035, lambda q, w: np.array([q[0], shaft + 0.08 * np.cos(np.arctan2(q[0] - np.sign(q[0]) * 1.7, q[2])), q[2]]))

hem = knee - 1.35
def coat_open(c, y0, y1, a, b): return c[2] > 0 and abs(c[0] - 0.05) < np.interp(c[1], [y0, y1], [a, b])
upper = [f for f in tf if hand_w[f].mean() < 0.42 and centre(f)[1] > waist - 0.1 and centre(f)[1] < collar + 0.28 and not coat_open(centre(f), waist, collar, 0.1, 0.5)]
upper += [f for f in tf if hand_w[f].mean() < 0.42 and arms_w[f].mean() > 0.75 and centre(f)[1] <= waist - 0.1]
def coat_shape(p, w):
    arm = part_of(w, "arm", "forearm", "hand"); cuff = part_of(w, "hand") * 0.12
    return 0.17 + arm * 0.02 + cuff + np.clip((p[:, 1] - collar + 0.4) / 0.6, 0, 1) * 0.05
oil = fabric(S["coat"], oilskin, 1.3, 0.12, 0.56, wear=S["coat_worn"], extra={"name": "coat"})
def gap_at(y): return np.interp(y, [hem, waist, waist + 1.6, collar + 0.3], [0.62, 0.1, 0.12, 0.62])
def coat_trim(q, w):
    q = q.copy()
    if part_of(w[None], "hand", "forearm")[0] > 0.5:
        s = "Left" if q[0] > 0 else "Right"; a, b = (heads[next(i for i, o in enumerate(order) if KEEP[o] == x + s)] for x in ("forearm", "hand"))
        axis = (b - a) / np.linalg.norm(b - a); return q + axis * (np.linalg.norm(b - a) * 1.03 - (q - a) @ axis)
    if q[2] > 0 and abs(q[0]) < 1.25 and hem + 0.05 < q[1] < collar + 0.12: q[0] = 0.05 + np.sign(q[0] - 0.05) * gap_at(q[1])
    elif q[1] < hem + 0.5: q[1] = hem
    return q
loose = 0.55 * np.clip(1 - part_of(tw, "forearm", "hand") * 2, 0, 1) * np.clip((collar - tp[:, 1]) / 0.5 + 0.2, 0, 1)
coat_p, _ = garment("coat", relax(tp, tf, 26, loose), tw, upper, lambda p, w: coat_shape(p, w) + 0.1, oil, 0.42, 0.08, 0.05, coat_trim, ("arm", "forearm"))

sp, sw, sf = subdivide(*patch("helper-skirt"))
def flare(p, w): return 0.2 + np.clip((waist - p[:, 1]) / (waist - hem), 0, 1) * 0.3 + np.clip(p[:, 2], 0, 1) * 0.12
skirt_faces = [f for f in sf if hem < sp[f].mean(0)[1] < waist + 0.12 and not coat_open(sp[f].mean(0), hem, waist, 0.62, 0.1)]
# cloth hangs from the hips more than it sticks to the legs
hips_i = index["root"]; down = np.clip((waist - sp[:, 1]) / 1.7, 0, 1); ahead = np.clip(sp[:, 2] / 0.5, 0, 1); sw = sw * (down * (0.5 + 0.48 * ahead))[:, None]; sw[:, hips_i] += 1 - sw.sum(1)
lower = {**oil}
garment("coat skirt", relax(sp, sf, 10, np.full(len(sp), 0.4)), sw, skirt_faces, flare, lower, 0.42, 0.08, 0.13, coat_trim, None)

glove = [[v for v, _ in f] for f in groups["body"] if full[[v for v, _ in f]][:, [i for i, b in enumerate(order) if any(KEEP[b].startswith(n) for n in ("hand", "thumb", "index", "middle", "ring", "pinky"))]].sum(1).mean() > 0.35]
garment("gloves", verts, full, glove, lambda p, w: 0.035 + np.clip(1.3 - part_of(w, "hand", "thumb", "index", "middle", "ring", "pinky") * 1.3, 0, 1) * 0.08, fabric(S["gloves"], grain, 0.8, 0.35, 0.58, wear="#7d5b41"), 0.9, 0.03)

def tube(path, radius, squash, bone_weights, material, name, turns, sides=14, knob=None):
    path = np.array(path); n = len(path); closed = np.allclose(path[0], path[-1]); p, flat, pairs = [], [], []
    for i in range(n):
        t = path[(i + 1) % (n - 1) if closed else min(i + 1, n - 1)] - path[(i - 1) % (n - 1) if closed else max(i - 1, 0)]; t /= np.linalg.norm(t)
        side = np.cross(t, [0, 1, 0]); side /= np.linalg.norm(side); up = np.cross(side, t)
        for k in range(sides):
            a = k / sides * tau; r = radius[i] if np.ndim(radius) else radius
            wob = 1 + 0.16 * np.sin(a * 3 + i * 0.7) + 0.1 * np.sin(a * 5 - i * 0.31)
            p.append(path[i] + (side * np.cos(a) * squash + up * np.sin(a)) * r * wob)
    for i in range(n - 1):
        for k in range(sides):
            ids = []
            for a, b in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)): flat.append([b / sides * 0.9, a / n * turns]); ids.append((a * sides + b % sides, len(flat) - 1))
            pairs.append(ids)
    p = np.array(p); w = np.array([bone_weights(q) for q in p])
    add(name, to_mesh(p, np.array(flat), pairs, w), material)

# knitted scarf: two loops and a tail
neck = heads[index["neck01"]]; one = lambda *b: (lambda v: v / v.sum())(np.array([dict(b).get(KEEP[o], 0) for o in order], float))
loops = [[neck[0] + np.sin(a) * (0.86 + 0.05 * np.sin(a * 3)), neck[1] + 0.02 + 0.13 * np.sin(a * 0.5 + 0.7) - 0.24 * np.cos(a) + (a / tau) * 0.3, neck[2] + 0.03 + np.cos(a) * 0.84] for a in np.linspace(0.4, 0.4 + tau * 1.85, 90)]
knit = fabric(S["scarf"], stitch, 2.4, 0.25, 0.97, size=512)
tube(loops, np.interp(np.arange(90), [0, 6, 84, 89], [0.1, 0.21, 0.21, 0.1]), 0.72, lambda q: one(("neck", 0.55), ("chest", 0.45)), knit, "scarf", 9)
tail = [[-0.42 - 0.1 * np.sin(t * 2), neck[1] - 0.18 - t * 2.3, neck[2] + 0.93 + 0.34 * np.sin(t * 1.5) - max(0, t - 0.6) * 0.35] for t in np.linspace(0, 1, 26)]
tube(tail, 0.17, 1.25, lambda q: one(("chest", 0.8), ("spine", 0.2)), knit, "scarf tail", 4)

# brass buttons down the front
brass = {"pbrMetallicRoughness": {"baseColorFactor": [0.62, 0.42, 0.17, 1], "metallicFactor": 1, "roughnessFactor": 0.34}}
bp, bf = [], []
for y in np.linspace(waist + 0.75, collar - 0.75, 5):
    want = np.array([0.05 - gap_at(y) - 0.17, y]); c = coat_p[coat_p[:, 2] > 0]; at = c[np.argmin(((c[:, :2] - want) ** 2).sum(1))]
    start = len(bp)
    for r, z in ((0.0, 0.05), (0.06, 0.045), (0.085, 0.02), (0.085, -0.03)):
        for k in range(14): bp.append([want[0] + r * np.sin(k / 14 * tau), y + r * np.cos(k / 14 * tau), at[2] + z + 0.02])
    bf += [[(start + i * 14 + (k + 1) % 14, 0), (start + (i + 1) * 14 + (k + 1) % 14, 0), (start + (i + 1) * 14 + k, 0), (start + i * 14 + k, 0)] for i in range(3) for k in range(14)]
add("buttons", to_mesh(np.array(bp), np.zeros((1, 2)), bf, np.array([one(("chest", 0.5), ("spine", 0.5)) if q[1] < waist + 1.6 else one(("chest", 1)) for q in bp])), brass)

# belt over the coat, with two flasks of lamp oil
ring = []
band = coat_p[np.abs(coat_p[:, 1] - waist - 0.25) < 0.4]
band = band[np.abs(band[:, 0]) < 1.9]
for a in np.linspace(0, tau, 49):
    d = np.array([np.sin(a), np.cos(a)]); reach = (band[:, [0, 2]] @ d).max()
    ring.append([d[0] * (reach + 0.03), waist + 0.25, d[1] * (reach + 0.03)])
belt = fabric(S["boots"], grain, 0.7, 0.3, 0.46)
tube(ring, 0.17, 0.32, lambda q: one(("hips", 0.4), ("spine", 0.6)), belt, "belt", 6, 8)
glass = {"pbrMetallicRoughness": {"baseColorFactor": [1.0, 0.5, 0.14, 1], "metallicFactor": 0, "roughnessFactor": 0.08}, "emissiveFactor": [0.75, 0.3, 0.06]}
for side in (-1, 1):
    at = np.array(ring[int(24 + side * 19) % 48]) + [0, -0.36, 0.05]
    profile = [(0.02, -0.26), (0.2, -0.2), (0.25, 0), (0.17, 0.17), (0.075, 0.25), (0.085, 0.34), (0.02, 0.35)]
    p = np.array([[at[0] + r * np.sin(k / 16 * tau), at[1] + y, at[2] + r * np.cos(k / 16 * tau)] for r, y in profile for k in range(16)])
    faces = [[(i * 16 + k, 0), (i * 16 + (k + 1) % 16, 0), ((i + 1) * 16 + (k + 1) % 16, 0), ((i + 1) * 16 + k, 0)] for i in range(len(profile) - 1) for k in range(16)]
    add(f"flask{side}", to_mesh(p, np.zeros((1, 2)), faces, np.tile(one(("hips", 0.6), ("spine", 0.4)), (len(p), 1))), glass)
