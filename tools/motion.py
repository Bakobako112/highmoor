"""Moves recorded human motion (CMU motion capture, .bvh) onto our skeleton.

python3 tools/motion.py <model.glb> <out.json> name=file.bvh:start:end[:loop] ...
"""
import json, struct, sys, base64
import numpy as np

GLB, OUT, *CLIPS = sys.argv[1:]
data = open(GLB, "rb").read()
gltf = json.loads(data[20:20 + struct.unpack("<I", data[12:16])[0]])
nodes = {n["name"]: n for n in gltf["nodes"]}
parent = {gltf["nodes"][c]["name"]: n["name"] for n in gltf["nodes"] for c in n.get("children", [])}
def rest(name): return np.array(nodes[name]["translation"]) + (rest(parent[name]) if name in parent else 0)

# ours: (theirs, the bone each one points at, for both)
MAP = {"hips": ("Hips", "spine", "LowerBack"), "spine": ("LowerBack", "chest", "Spine"), "chest": ("Spine1", "neck", "Neck"), "neck": ("Neck", "head", "Head"), "head": ("Head", None, None)}
for s in ("Left", "Right"):
    MAP |= {f"shoulder{s}": (f"{s}Shoulder", f"arm{s}", f"{s}Arm"), f"arm{s}": (f"{s}Arm", f"forearm{s}", f"{s}ForeArm"), f"forearm{s}": (f"{s}ForeArm", f"hand{s}", f"{s}Hand"), f"hand{s}": (f"{s}Hand", None, None),
            f"thigh{s}": (f"{s}UpLeg", f"shin{s}", f"{s}Leg"), f"shin{s}": (f"{s}Leg", f"foot{s}", f"{s}Foot"), f"foot{s}": (f"{s}Foot", None, None)}
order = list(MAP)

def read(path):
    joints, stack, lines = [], [], open(path).read().split("\n"); i = 0
    while "MOTION" not in lines[i]:
        t = lines[i].split()
        if t and t[0] in ("ROOT", "JOINT", "End"): joints.append({"name": t[1] if t[0] != "End" else stack[-1]["name"] + "_end", "parent": stack[-1]["name"] if stack else None, "channels": []}); cur = joints[-1]
        elif t and t[0] == "{": stack.append(cur)
        elif t and t[0] == "}": stack.pop()
        elif t and t[0] == "OFFSET": cur["offset"] = np.array([float(x) for x in t[1:4]])
        elif t and t[0] == "CHANNELS": cur["channels"] = t[2:]
        i += 1
    return joints, float(lines[i + 2].split()[-1]), np.array([[float(x) for x in l.split()] for l in lines[i + 3:] if l.strip()])

def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); m = np.tile(np.eye(3), (len(a), 1, 1)); i, j = {"X": (1, 2), "Y": (2, 0), "Z": (0, 1)}[axis]
    m[:, i, i] = c; m[:, j, j] = c; m[:, i, j] = -s; m[:, j, i] = s
    return m

def arc(a, b):
    if min(np.linalg.norm(a), np.linalg.norm(b)) < 1e-6: return np.eye(3)
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)

def quat(m):
    w = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2])) / 2; x = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2])) / 2
    y = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2])) / 2; z = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2])) / 2
    q = np.stack([np.copysign(x, m[:, 2, 1] - m[:, 1, 2]), np.copysign(y, m[:, 0, 2] - m[:, 2, 0]), np.copysign(z, m[:, 1, 0] - m[:, 0, 1]), w], 1)
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0: q[i] *= -1
    return q / np.linalg.norm(q, axis=1, keepdims=True)

out = {"fps": 30, "bones": order, "clips": {}}
for clip in CLIPS:
    name, rest_ = clip.split("=", 1); path, start, end, *loop = rest_.split(":")
    joints, step, frames = read(path); by = {j["name"]: j for j in joints}; world, k = {}, 0
    for j in joints:
        m = np.tile(np.eye(3), (len(frames), 1, 1)); p = np.zeros((len(frames), 3))
        for ch in j["channels"]:
            if ch.endswith("rotation"): m = m @ rot(ch[0], frames[:, k])
            else: p[:, "XYZ".index(ch[0])] = frames[:, k]
            k += 1
        world[j["name"]] = (world[j["parent"]] @ m) if j["parent"] else m
        if not j["parent"]: root = p
    keep = np.arange(int(start), int(end), round(1 / 30 / step))
    # face forward: take out the direction they walked in
    hips = world["Hips"][keep]; ahead = hips @ np.array([0, 0, 1.0]); a = np.arctan2(ahead[:, 0].mean(), ahead[:, 2].mean())
    c, s = np.cos(-a), np.sin(-a); turn = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    turned = {}
    for bone, (src, mine, theirs) in MAP.items():
        m = turn @ world[src][keep]
        # both skeletons rest in different poses, line up each bone first
        if mine and bone.startswith(("arm", "forearm", "thigh", "shin")): m = m @ arc(rest(mine) - rest(bone), by[theirs]["offset"] if by[theirs]["parent"] == src else sum((by[x]["offset"] for x in ("Spine1", theirs) if x in by), np.zeros(3)))
        elif bone.startswith("hand"): f = "forearm" + bone[4:]; m = m @ arc(rest(bone) - rest(f), by[src]["offset"])
        turned[bone] = m
    up = root[keep, 1]; q = {}
    for bone in order:
        m = turned[bone]
        if bone in parent and parent[bone] in turned: m = turned[parent[bone]].transpose(0, 2, 1) @ m
        q[bone] = quat(m)
    legs = rest("hips")[1] / np.median(root[:, 1])
    height = (up - np.median(up)) * legs
    if loop:
        # blend the end into the start so it repeats without a jump
        n = int(loop[0])
        for bone in order:
            x = q[bone]
            for i in range(n):
                t = (i + 1) / (n + 1); a_, b_ = x[len(x) - n + i], x[i]; b_ = b_ if a_ @ b_ > 0 else -b_
                v = a_ * (1 - t) + b_ * t; x[i] = v / np.linalg.norm(v)
            q[bone] = x[:len(x) - n]
        for i in range(n): t = (i + 1) / (n + 1); height[i] = height[len(height) - n + i] * (1 - t) + height[i] * t
        height = height[:len(height) - n]
    packed = (np.stack([q[b] for b in order], 1) * 32767).round().astype("<i2")
    speed = np.linalg.norm(np.diff(root[keep][:, [0, 2]], axis=0), axis=1).mean() * 30 * legs
    out["clips"][name] = {"frames": len(packed), "speed": round(float(speed), 2), "height": height.round(4).tolist(), "rotation": base64.b64encode(packed.tobytes()).decode()}
    print(name, len(packed), "frames", f"{len(packed) / 30:.2f} s", "speed", round(float(speed), 2))
json.dump(out, open(OUT, "w"), separators=(",", ":"))
