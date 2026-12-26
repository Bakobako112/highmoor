"""Builds a realistic human as a .glb from MakeHuman's CC0 body, face shapes and skeleton.

python3 tools/human.py <makehuman data folder> <proxy folder> <skin folder> <character.json> <out.glb>
"""
import json, struct, sys, io, os
import numpy as np
from PIL import Image, ImageFilter

MH, PROXY, SKINS, SPEC, OUT = sys.argv[1:6]
spec = json.load(open(SPEC))
rng = np.random.default_rng(4)

# body

def read_obj(path):
    v, vt, faces, group = [], [], {}, "none"
    for line in open(path):
        p = line.split()
        if not p: continue
        if p[0] == "v": v.append([float(x) for x in p[1:4]])
        elif p[0] == "vt": vt.append([float(x) for x in p[1:3]])
        elif p[0] == "g": group = p[1]
        elif p[0] == "f": faces.setdefault(group, []).append([tuple(int(i) - 1 for i in c.split("/")[:2]) for c in p[1:]])
    return np.array(v), np.array(vt), faces

verts, uvs, groups = read_obj(f"{MH}/3dobjs/base.obj")

def target(name, weight):
    for line in open(f"{MH}/targets/{name}.target"):
        if line[0] == "#" or not line.strip(): continue
        i, x, y, z = line.split()
        verts[int(i)] += weight * np.array([float(x), float(y), float(z)])

for name, weight in spec["shape"].items(): target(name, weight)

# skeleton: keep the bones that matter, fold the rest into their parent

rig = json.load(open(f"{MH}/rigs/default.mhskel"))
KEEP = {"root": "hips", "spine04": "spine", "spine02": "chest", "neck01": "neck", "head": "head"}
for s, side in (("L", "Left"), ("R", "Right")):
    KEEP |= {f"clavicle.{s}": f"shoulder{side}", f"upperarm01.{s}": f"arm{side}", f"lowerarm01.{s}": f"forearm{side}", f"wrist.{s}": f"hand{side}",
             f"upperleg01.{s}": f"thigh{side}", f"lowerleg01.{s}": f"shin{side}", f"foot.{s}": f"foot{side}", f"eye.{s}": f"eye{side}"}
    for f, label in ((1, "thumb"), (2, "index"), (3, "middle"), (4, "ring"), (5, "pinky")):
        for k in (1, 2, 3): KEEP[f"finger{f}-{k}.{s}"] = f"{label}{k}{side}"

def kept(bone):
    while bone not in KEEP: bone = rig["bones"][bone]["parent"]
    return bone

joint = lambda name: verts[rig["joints"][name]].mean(axis=0)
order = []
def visit(bone):
    if bone in KEEP: order.append(bone)
    for child, b in rig["bones"].items():
        if b["parent"] == bone: visit(child)
visit("root")
index = {b: i for i, b in enumerate(order)}
heads = np.array([joint(rig["bones"][b]["head"]) for b in order])
parents = [index[kept(rig["bones"][b]["parent"])] if rig["bones"][b]["parent"] else -1 for b in order]

full = np.zeros((len(verts), len(order)))
for bone, pairs in json.load(open(f"{MH}/rigs/default_weights.mhw"))["weights"].items():
    k = index[kept(bone)]
    for i, w in pairs: full[int(i), k] += w
full /= np.maximum(full.sum(axis=1, keepdims=True), 1e-6)

# helpers

def to_mesh(position, uv, quads, weight, normal=None):
    """Splits quads into triangles and gives every position/uv pair its own vertex."""
    seen, vi, ti, tris = {}, [], [], []
    for face in quads:
        ids = []
        for a, b in face:
            if (a, b) not in seen: seen[(a, b)] = len(vi); vi.append(a); ti.append(b)
            ids.append(seen[(a, b)])
        for k in range(1, len(ids) - 1): tris.append([ids[0], ids[k], ids[k + 1]])
    vi, ti, tris = np.array(vi), np.array(ti), np.array(tris)
    if normal is None: normal = smooth_normals(position, quads)
    t = uv[ti].copy(); t[:, 1] = 1 - t[:, 1]
    return dict(p=position[vi], n=normal[vi], t=t, w=weight[vi], f=tris)

def smooth_normals(position, quads):
    n = np.zeros_like(position)
    for face in quads:
        ids = [c[0] for c in face]
        a, b, c = position[ids[0]], position[ids[1]], position[ids[2]]
        d = position[ids[-1]]
        cross = np.cross(b - a, c - a) + (np.cross(c - a, d - a) if len(ids) > 3 else 0)
        for i in ids: n[i] += cross
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def proxy(kind, name):
    """Hair, eyes and clothes store how they sit on the body, so they follow any body shape."""
    d = json.load(open(f"{PROXY}/{kind}/{name}/{name}.json"))
    ref, w = np.array(d["ref_vIdxs"]), np.array(d["weights"])
    p = (verts[ref] * w[:, :, None]).sum(axis=1) + np.array(d["offsets"])
    skin = (full[ref] * np.clip(w, 0, 1)[:, :, None]).sum(axis=1)
    skin /= np.maximum(skin.sum(axis=1, keepdims=True), 1e-6)
    uv = np.array(d["uvs"][0]).reshape(-1, 2)
    faces, i, raw = [], 0, d["faces"]
    while i < len(raw):
        kind_bits = raw[i]; i += 1
        n = 4 if kind_bits & 1 else 3
        v = raw[i:i + n]; i += n
        if kind_bits & 2: i += 1
        t = v
        if kind_bits & 4: i += 1
        if kind_bits & 8: t = raw[i:i + n]; i += n
        if kind_bits & 16: i += 1
        if kind_bits & 32: i += n
        if kind_bits & 64: i += 1
        if kind_bits & 128: i += n
        faces.append([(a, b) for a, b in zip(v, t)])
    return p, uv, faces, skin

# textures

def fbm(size, octaves, seed, start=4):
    r = np.random.default_rng(seed); out = np.zeros((size, size)); amp = 1; total = 0
    for o in range(octaves):
        n = min(size, start * 2 ** o)
        a = r.random((n, n)); a = np.pad(a, ((0, 1), (0, 1)), mode="wrap")
        out += amp * np.asarray(Image.fromarray((a * 255).astype("uint8")).resize((size, size), Image.BICUBIC), float) / 255
        total += amp; amp *= 0.55
    return out / total

def normal_map(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(height)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype("uint8"))

images, textures, materials, buffers, views, accessors, meshes, nodes = [], [], [], bytearray(), [], [], [], []

def blob(data, target_=None):
    while len(buffers) % 4: buffers.append(0)
    views.append({"buffer": 0, "byteOffset": len(buffers), "byteLength": len(data), **({"target": target_} if target_ else {})})
    buffers.extend(data)
    return len(views) - 1

def image(img, quality=88):
    b = io.BytesIO()
    if img.mode == "RGBA": img.save(b, "WEBP", quality=quality, method=5); mime = "image/webp"
    else: img.convert("RGB").save(b, "JPEG", quality=quality); mime = "image/jpeg"
    images.append({"bufferView": blob(b.getvalue()), "mimeType": mime})
    textures.append({"extensions": {"EXT_texture_webp": {"source": len(images) - 1}}} if mime == "image/webp" else {"source": len(images) - 1})
    return {"index": len(textures) - 1}

def accessor(array, kind, component, target_, bounds=False):
    a = {"bufferView": blob(array.tobytes(), target_), "componentType": component, "count": len(array), "type": kind}
    if bounds: a |= {"min": array.min(0).tolist(), "max": array.max(0).tolist()}
    accessors.append(a)
    return len(accessors) - 1

SCALE = 0.1
floor = verts[[c[0] for f in groups["body"] for c in f]][:, 1].min()

def add(name, m, material):
    p = ((m["p"] - [0, floor, 0]) * SCALE).astype("<f4")
    top = np.argsort(-m["w"], axis=1)[:, :4]
    w = np.take_along_axis(m["w"], top, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    materials.append({"name": name, **material})
    meshes.append({"name": name, "primitives": [{"material": len(materials) - 1, "indices": accessor(m["f"].astype("<u4").reshape(-1), "SCALAR", 5125, 34963),
        "attributes": {"POSITION": accessor(p, "VEC3", 5126, 34962, True), "NORMAL": accessor(m["n"].astype("<f4"), "VEC3", 5126, 34962), "TEXCOORD_0": accessor(m["t"].astype("<f4"), "VEC2", 5126, 34962),
                       "JOINTS_0": accessor(top.astype("<u2"), "VEC4", 5123, 34962), "WEIGHTS_0": accessor(w.astype("<f4"), "VEC4", 5126, 34962),
                       **({"COLOR_0": accessor(np.clip(m["c"], 0, 1).astype("<f4"), "VEC3", 5126, 34962)} if "c" in m else {}),
                       # which way the fur lies, and how long it is
                       **({"_FUR": accessor(np.clip(m["fur"], -1, 1).astype("<f4"), "VEC4", 5126, 34962)} if "fur" in m else {})}}]})
    nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": 0})

exec(open(os.path.join(os.path.dirname(__file__), "wardrobe.py")).read())

# write it out

base = len(nodes)
for i, b in enumerate(order):
    at = (heads[i] - [0, floor, 0]) * SCALE if parents[i] < 0 else (heads[i] - heads[parents[i]]) * SCALE
    nodes.append({"name": KEEP[b], "translation": at.tolist(), "children": [base + k for k, p in enumerate(parents) if p == i]})
for n in nodes:
    if "children" in n and not n["children"]: del n["children"]
inverse = np.tile(np.eye(4), (len(order), 1, 1))
inverse[:, :3, 3] = -(heads - [0, floor, 0]) * SCALE
skin_accessor = accessor(inverse.transpose(0, 2, 1).astype("<f4").reshape(-1, 16), "MAT4", 5126, None)
gltf = {"asset": {"version": "2.0", "generator": "highmoor human.py"}, "extensionsUsed": ["EXT_texture_webp"], "scene": 0,
        "scenes": [{"nodes": list(range(base)) + [base]}], "nodes": nodes, "meshes": meshes, "materials": materials, "textures": textures, "images": images,
        "skins": [{"joints": [base + i for i in range(len(order))], "inverseBindMatrices": skin_accessor, "skeleton": base}],
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(buffers)}]}
head = json.dumps(gltf, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4)
while len(buffers) % 4: buffers.append(0)
with open(OUT, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(buffers)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(buffers), b"BIN\0") + buffers)
print(OUT, f"{os.path.getsize(OUT) / 1e6:.1f} MB,", sum(len(m["primitives"]) for m in meshes), "meshes,", len(order), "bones,", f"{(verts[:, 1].max() - floor) * SCALE:.2f} m tall")
