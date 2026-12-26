# loaded by human.py: skin, hair and the tools to make clothes. the clothes are in outfits/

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

if S.get("bare"): head_faces = [f for f in head_faces if all(0 <= head_uv[t, 0] <= 1 and 0 <= head_uv[t, 1] <= 1 for _, t in f)]

def locate(faces, uv, W, H):
    """Where on the body is each pixel?"""
    place = np.zeros((H, W, 3)); covered = np.zeros((H, W), bool)
    for face in faces:
        for k in range(1, len(face) - 1):
            tri = [face[0], face[k], face[k + 1]]
            px = np.array([[uv[t, 0] * W, (1 - uv[t, 1]) * H] for _, t in tri]); xyz = verts[[v for v, _ in tri]]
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
    return place, covered
place, covered = locate(head_faces, head_uv, W, H)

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
# bare neck and shoulders: even skin from the jaw down, in the colour of her own face
cheek = (front > 0.5) & (np.abs(rel[..., 0]) < 1) & (rel[..., 1] > -0.95) & (rel[..., 1] < -0.3)
even = np.median(paint[cheek], axis=0) * [1.0, 0.985, 0.97]
if S.get("bare"):
    behind = np.clip((eyes_at[2] - 0.95 - place[..., 2]) / 0.3, 0, 1) * np.clip((-rel[..., 1] - 0.3) / 0.5, 0, 1); below = np.clip((-rel[..., 1] - 1.95) / 0.5, 0, 1)
    k = (np.maximum(behind, below) * covered)[..., None]; paint = paint * (1 - k) + even * k; sharp = sharp * (1 - k) + sharp[covered].mean(0) * k
# lips
red = np.clip((sharp[..., 0] - sharp[..., 1] - 52) / 34, 0, 1) * near(0, -1.24, (0.62, 0.26)) ** 0.3 * (np.abs(rel[..., 1] + 1.24) < 0.42) * (np.abs(rel[..., 0]) < 0.72)
red = np.asarray(Image.fromarray((red * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(3)), float) / 255
paint = paint * (1 - red[..., None] * 0.55) + rgb(S["lips"]) * (paint.mean(-1, keepdims=True) / 150) * red[..., None] * 0.55
# scalp takes the hair colour
scalp = np.clip((118 - sharp[..., 2]) / 26, 0, 1) * (rel[..., 1] > 0.35) * covered
scalp = np.asarray(Image.fromarray((scalp * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5)), float) / 255
paint = paint * (1 - scalp[..., None] * 0.8) + rgb(S.get("roots", S["hair"])) * 0.5 * scalp[..., None] * 0.8

if S.get("shadow"):  # eye make-up
    lid = np.clip(near(0.5, 0.1, (0.3, 0.13)) + near(0.68, 0.16, (0.24, 0.13)) * 0.7, 0, 1)[..., None] * 0.62
    paint = paint * (1 - lid) + rgb(S["shadow"]) * (paint.mean(-1, keepdims=True) / 165) * lid
if S.get("sigil"):  # a thin moon and a line of dots on her forehead
    x, y = rel[..., 0], rel[..., 1]; moon = (np.hypot(x, y - 0.93) < 0.13) & (np.hypot(x, y - 0.985) > 0.115); line = (np.abs(x) < 0.02 * np.clip((1.36 - y) / 0.3, 0, 1)) & (y > 0.62) & (y < 1.36)
    dots = sum((np.hypot(np.abs(x) - dx, y - dy) < r) for dx, dy, r in ((0.2, 0.98, 0.022), (0.31, 1.03, 0.018), (0.41, 1.1, 0.014), (0, 0.55, 0.022)))
    ink = np.asarray(Image.fromarray(((moon | line | (dots > 0)) * covered * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.6)), float)[..., None] / 255 * 0.88; paint = paint * (1 - ink) + rgb("#1b1016") * ink
# pores, fine lines and freckles, placed on the real surface so they never stretch
pores = noise3(place, 46, 1.0) * 0.55 + noise3(place, 92, 5.0) * 0.45
blotch = noise3(place, 2.4, 9.0) * 0.5 + noise3(place, 6.5, 3.0) * 0.5
paint *= 1 + (pores[..., None] * 0.022 + blotch[..., None] * np.array([0.012, 0.028, 0.03])) * covered[..., None]
spots = np.argwhere((near(0.6, -0.52, (0.72, 0.3)) + near(0, -0.5, (0.35, 0.3)) > 0.28) & (red < 0.05))
marks = np.zeros((H, W))
for cy, cx in spots[rng.choice(len(spots), S.get("freckles", 0), replace=False)]:
    r = rng.uniform(1.4, 4.2); y0, x0 = max(0, cy - 9), max(0, cx - 9)
    gy, gx = np.mgrid[y0:min(H, cy + 10), x0:min(W, cx + 10)]
    marks[y0:y0 + gy.shape[0], x0:x0 + gy.shape[1]] = np.maximum(marks[y0:y0 + gy.shape[0], x0:x0 + gy.shape[1]], rng.uniform(0.25, 0.8) * np.exp(-((gy - cy) ** 2 + (gx - cx) ** 2) / (r * r)))
paint *= 1 - marks[..., None] * np.array([0.2, 0.36, 0.42])
paint = np.where(covered[..., None], paint, np.asarray(Image.fromarray(np.clip(paint, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(9)), float))

fine = pores * (1 - red * 0.6) * 1.1 + noise3(place * [1, 0.25, 1], 60, 2.0) * red * 1.6
detail = sharp.mean(-1) - np.asarray(Image.fromarray(np.clip(sharp.mean(-1), 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(14)), float)
bump = normal_map(fine * covered + detail * 0.05, 0.34)
body_n = smooth_normals(verts, groups["body"])
m = to_mesh(verts, head_uv, head_faces, full, body_n)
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
if "iris" in S: a = np.asarray(iris, float).copy(); a[..., :3] = np.clip(a[..., :3] * S["iris"], 0, 255); iris = Image.fromarray(a.astype("uint8"), "RGBA")
m = to_mesh(p, uv, faces, w)
if "eye_glow" in S: m["c"] = np.where(m["p"][:, :1] < 0, (rgb(S["eye_glow"][0]) / 255) ** 2.2, (rgb(S["eye_glow"][1]) / 255) ** 2.2)
add("eyes", m, {"alphaMode": "BLEND", "pbrMetallicRoughness": {"baseColorTexture": image(iris, 92), "metallicFactor": 0, "roughnessFactor": 0.06}})
for kind, name, texture, colour in (("eyebrows", S["brows"], f"{S['brows']}.png", S["brow"]), ("eyelashes", "eyelashes02", "eyelashes02.png", S.get("lash", "#2a160e"))):
    p, uv, faces, w = proxy(kind, name)
    add(kind, to_mesh(p, uv, faces, w), {"alphaMode": "BLEND", "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(recolour(f"{PROXY}/{kind}/{name}/textures/{texture}", colour, 0.8, 1.2, 512)), "metallicFactor": 0, "roughnessFactor": 0.8}})
def fade_hair(p):
    y = p[:, 1]
    if "roots" in S:  # dark roots, and a different colour at the tips on each side
        k = np.clip((y_of("head") - 0.6 - y) / 6.0, 0, 1)[:, None] ** 0.9; side = np.clip(p[:, :1] / 1.6 + 0.62, 0, 1); lin = lambda c: (rgb(c) / 255) ** 2.2 / (rgb(S["hair"]) / 255) ** 2.2
        return lin(S["roots"]) * (1 - k) + (lin(S["tips"]) * side + lin(S["tips_sun"]) * (1 - side)) * k
    k = np.clip((y_of("head") - 0.1 - y) / 3.6, 0, 1)[:, None] ** 0.75
    return (1 - k) + k * (rgb(S["tips"]) / rgb(S["hair"])) ** 1.6
p, uv, faces, w = proxy("hair", S["hairstyle"])
strands = recolour(f"{PROXY}/hair/{S['hairstyle']}/textures/{S['hairstyle'].lower()}_diffuse.png", S["hair"], 0.5, 1.28, 1024)
m = to_mesh(p, uv, faces, w)
if S.get("tips"): m["c"] = fade_hair(m["p"])
add("hair", m, {"alphaMode": "MASK", "alphaCutoff": 0.38, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": image(strands, 90), "metallicFactor": 0, "roughnessFactor": 0.62}})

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

def chart(faces, u, v):
    """One picture wrapped once around: u goes 0 to 1 around, v 0 to 1 upwards."""
    flat, pairs = [], []
    for f in faces:
        a = u[f].copy(); a[a - a[0] > 0.5] -= 1; a[a - a[0] < -0.5] += 1
        pairs.append([(x, len(flat) + i) for i, x in enumerate(f)]); flat += [[a[i], v[x]] for i, x in enumerate(f)]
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

def garment(name, p, w, faces, offset, material, density=0.55, thickness=0.06, folds=0.0, trim=None, sleeves=True, uv=None):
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
    flat, pairs = chart(faces, *uv(p, w)) if uv else wrap_uv(p, w, faces, density, sleeves)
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

def tube(path, radius, squash, bone_weights, material, name, turns, sides=14, lumps=1, ref=(0, 1, 0)):
    path = np.array(path); n = len(path); closed = np.allclose(path[0], path[-1]); p, flat, pairs = [], [], []
    for i in range(n):
        t = path[(i + 1) % (n - 1) if closed else min(i + 1, n - 1)] - path[(i - 1) % (n - 1) if closed else max(i - 1, 0)]; t /= np.linalg.norm(t)
        side = np.cross(t, ref); side /= np.linalg.norm(side); up = np.cross(side, t)
        for k in range(sides):
            a = k / sides * tau; r = radius[i] if np.ndim(radius) else radius
            wob = 1 + lumps * (0.16 * np.sin(a * 3 + i * 0.7) + 0.1 * np.sin(a * 5 - i * 0.31))
            p.append(path[i] + (side * np.cos(a) * squash + up * np.sin(a)) * r * wob)
    for i in range(n - 1):
        for k in range(sides):
            ids = []
            for a, b in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)): flat.append([b / sides * 0.9, a / n * turns]); ids.append((a * sides + b % sides, len(flat) - 1))
            pairs.append(ids)
    p = np.array(p); w = np.array([bone_weights(q) for q in p])
    add(name, to_mesh(p, np.array(flat), pairs, w), material)

neck = heads[index["neck01"]]; one = lambda *b: (lambda v: v / v.sum())(np.array([dict(b).get(KEEP[o], 0) for o in order], float))

outfits = os.path.join(os.path.dirname(__file__), "outfits")
if S.get("bare"): exec(open(os.path.join(outfits, "shared.py")).read())
exec(open(os.path.join(outfits, S["outfit"] + ".py")).read())
