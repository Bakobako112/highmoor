# Maren: oilskin coat, scarf, boots and two flasks of lamp oil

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

# knitted scarf: two loops and a tail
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
