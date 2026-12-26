// every shop item as a small 3D model, photographed for its icon. open /tools/dev/items.html
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { halo, lathe, noise, smoothNoise } from "/src/view/kit.ts";
import { boulder, loadTextures, stone } from "/src/view/surface.ts";
import { leafShape } from "/src/view/life.ts";

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
await loadTextures();

// fine bumps, so nothing looks like plastic
const bumps = (sx, sy, seed) => {
  const c = Object.assign(document.createElement("canvas"), { width: 256, height: 256 }), x = c.getContext("2d"), d = x.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { const u = i % 256, v = i >> 8, a = smoothNoise(u * sx + seed, v * sy) * 0.6 + smoothNoise(u * sx * 2.7, v * sy * 2.7 + seed) * 0.4; d.data.set([a * 255, a * 255, a * 255, 255], i * 4); }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const GRAIN = bumps(0.22, 0.02, 3), SKIN = bumps(0.16, 0.16, 9), KNIT = bumps(0.5, 0.12, 5);
const M = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.7, side: THREE.DoubleSide, ...o });
const wood = (c = "#7a4f2c") => M(c, { roughness: 0.72, bumpMap: GRAIN, bumpScale: 3, roughnessMap: GRAIN });
const metal = (c, rough = 0.32) => M(c, { metalness: 1, roughness: rough, bumpMap: SKIN, bumpScale: 0.7 });
const leather = (c) => M(c, { roughness: 0.62, bumpMap: SKIN, bumpScale: 0.7, clearcoat: 0.25, clearcoatRoughness: 0.45 });
const cloth = (c) => M(c, { roughness: 1, bumpMap: KNIT, bumpScale: 3, sheen: 0.25, sheenColor: new THREE.Color(c), sheenRoughness: 0.6 });
const lit = (c, power = 3) => new THREE.MeshStandardMaterial({ color: "#000", emissive: c, emissiveIntensity: power, side: THREE.DoubleSide });
const glass = (c, o = 0.28) => M(c, { roughness: 0.06, transparent: true, opacity: o, clearcoat: 1, depthWrite: false, envMapIntensity: 1.6 });
const IRON = metal("#6d6a72", 0.42), DARK = metal("#3a3640", 0.45), GOLD = metal("#e2a94a", 0.26), BRONZE = metal("#b07a3e", 0.34), STEEL = metal("#c9d0da", 0.2), SILVER = metal("#dfe4ee", 0.16);

const add = (g, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  if (Array.isArray(s)) m.scale.set(...s); else m.scale.setScalar(s);
  m.castShadow = m.receiveShadow = !material.transparent;
  g.add(m);
  return m;
};
const ball = (r = 1, n = 28) => new THREE.SphereGeometry(r, n, n / 2);
const tube = (points, r, closed = false, n = 120) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), n, r, 12, closed);
const plate = (draw, depth, bevel = 0.04) => { const s = new THREE.Shape(); draw(s); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 28 }).translate(0, 0, -depth / 2); };
// a flat band that follows a line, for ribbons, straps and scarves
function band(points, wide, side, thick = 0.03, n = 90) {
  const curve = new THREE.CatmullRomCurve3(points), at = [], uv = [], index = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), along = curve.getTangentAt(t), across = (typeof side === "function" ? side(t) : side.clone()).normalize(), out = along.clone().cross(across).normalize(), w = typeof wide === "function" ? wide(t) : wide;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { at.push(...p.clone().addScaledVector(across, a * w).addScaledVector(out, b * thick).toArray()); uv.push(t * 4, k / 4); });
    if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 4 + k, b = (i - 1) * 4 + ((k + 1) % 4); index.push(a, b, b + 4, a, b + 4, a + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  return flat;
}
const leaf = leafShape(0.3, 0.14);
const LEAVES = ["#5f8f3a", "#76a845", "#4a7a34"].map((c) => M(c, { roughness: 0.55, sheen: 0.4 }));
const HEATHER = ["#9a3fb4", "#b95cc8", "#6d2f98", "#cf7fd0"].map((c) => M(c, { roughness: 0.6 }));
function sprig(g, from, to, size = 1, seed = 1) {
  const mid = from.clone().lerp(to, 0.5).add(V(0.08 * size, 0, 0.05)), line = new THREE.CatmullRomCurve3([from, mid, to]);
  add(g, new THREE.TubeGeometry(line, 30, 0.022 * size, 8), wood("#6a5a34"));
  for (let i = 0; i < 46; i++) {
    const t = 0.36 + (i / 46) * 0.64, a = i * 2.4 + seed, p = line.getPointAt(t), r = (0.19 - (t - 0.36) * 0.2) * size;
    p.add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
    add(g, ball(0.075 * size * (1.15 - (t - 0.3) * 0.7), 12), HEATHER[(i + seed) % 4], p.x, p.y, p.z, 0, 0, 0, [1, 1.35, 1]);
  }
  for (let i = 0; i < 12; i++) { const p = line.getPointAt(0.05 + i * 0.045), a = i * 2.2 + seed; add(g, leaf, LEAVES[i % 3], p.x, p.y, p.z, Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1, 0.26 * size); }
}
function flame(g, x, y, z, size, outer, inner) {
  const drop = lathe([[0.001, -0.3], [0.2, -0.22], [0.29, 0], [0.22, 0.28], [0.1, 0.6], [0.001, 0.95]], 24);
  add(g, drop, new THREE.MeshBasicMaterial({ color: outer, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), x, y, z, 0, 0, 0.05, size);
  add(g, drop, new THREE.MeshBasicMaterial({ color: inner, transparent: true, opacity: 1, depthWrite: false, toneMapped: false }), x, y - 0.04 * size, z + 0.02, 0, 0, 0, size * 0.58);
  const glow = halo(outer, size * 3.4, 0.75); glow.position.set(x, y + 0.2 * size, z); g.add(glow);
  const l = new THREE.PointLight(outer, 4 * size, 5, 1.6); l.position.set(x, y + 0.15, z + 0.12); g.add(l);
}
function lantern(g, color, inner, frame = DARK) {
  add(g, lathe([[0.001, -0.95], [0.62, -0.95], [0.66, -0.86], [0.56, -0.8], [0.5, -0.7], [0.001, -0.7]], 40), frame);
  add(g, lathe([[0.42, -0.7], [0.5, -0.3], [0.5, 0.1], [0.38, 0.42]], 40), glass(color, 0.2));
  add(g, lathe([[0.4, 0.4], [0.62, 0.44], [0.6, 0.52], [0.3, 0.72], [0.16, 0.86], [0.001, 0.88]], 40), frame);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.35; add(g, tube([V(Math.cos(a) * 0.5, -0.74, Math.sin(a) * 0.5), V(Math.cos(a) * 0.57, -0.2, Math.sin(a) * 0.57), V(Math.cos(a) * 0.5, 0.44, Math.sin(a) * 0.5)], 0.026, false, 20), frame); }
  add(g, new THREE.TorusGeometry(0.24, 0.035, 12, 40), frame, 0, 1.06, 0, 0, 0.5);
  flame(g, 0, -0.32, 0, 0.85, color, inner);
}
function feather(g, x, y, z, long, turn, tilt, colors = ["#8a5a34", "#3b2a22", "#e9d6b4"]) {
  const root = new THREE.Group(), at = [], color = [], rows = 90, pick = colors.map((c) => new THREE.Color(c));
  const width = (t) => 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05) ** 0.72) + 0.012, bend = (t) => Math.sin(t * 2.2) * 0.14;
  for (let i = 0; i < rows; i++) for (const s of [-1, 1]) {
    const t = i / rows, u = (i + 1) / rows, notch = noise(i, s) > 0.9 ? 0.72 : 1;
    const c = Math.sin(t * 34) > 0.35 ? pick[1] : t > 0.86 ? pick[2] : pick[0].clone().lerp(pick[2], smoothNoise(t * 9, s) * 0.35);
    const quad = [[0, t], [s * width(t) * notch, t - 0.09], [s * width(u) * notch, u - 0.09], [0, t], [s * width(u) * notch, u - 0.09], [0, u]];
    for (const [px, py] of quad) { at.push(px + bend(py), py, 0.07 * (1 - Math.abs(px) * 5) + Math.sin(py * 2.5) * 0.12); color.push(c.r, c.g, c.b); }
  }
  const f = new THREE.BufferGeometry(); f.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); f.setAttribute("color", new THREE.Float32BufferAttribute(color, 3)); f.computeVertexNormals();
  add(root, f, M("#ffffff", { vertexColors: true, roughness: 0.55, sheen: 0.6 }));
  add(root, tube(Array.from({ length: 9 }, (_, i) => { const t = -0.16 + (i / 8) * 1.1; return V(bend(t), t, Math.sin(t * 2.5) * 0.12 + 0.075); }), 0.012, false, 40), M("#f0e2c4", { roughness: 0.4 }));
  root.position.set(x, y, z); root.rotation.set(0, turn, tilt); root.scale.setScalar(long); g.add(root);
}
function drop(g, x, y, z, s, m = glass("#8fc4ff", 0.75)) { add(g, lathe([[0.001, -0.5], [0.26, -0.42], [0.36, -0.2], [0.27, 0.08], [0.1, 0.42], [0.001, 0.62]], 24), m, x, y, z, 0, 0, 0, s); }
function boot(g, x, z, turn, leatherM, soleM, extra) {
  const b = new THREE.Group();
  add(b, plate((s) => s.moveTo(-0.3, 0.75).lineTo(0.28, 0.78).bezierCurveTo(0.24, 0.3, 0.2, 0.05, 0.3, -0.12).bezierCurveTo(0.5, -0.3, 0.98, -0.3, 1.02, -0.56).lineTo(1.0, -0.72).lineTo(-0.36, -0.72).bezierCurveTo(-0.44, -0.4, -0.24, 0.1, -0.3, 0.75), 0.26, 0.15), leatherM);
  add(b, plate((s) => s.moveTo(-0.44, -0.78).lineTo(1.1, -0.78).lineTo(1.12, -0.92).lineTo(0.1, -0.92).lineTo(0.02, -1.0).lineTo(-0.44, -1.0).closePath(), 0.5, 0.05), soleM);
  add(b, plate((s) => s.moveTo(-0.36, 0.72).lineTo(0.34, 0.75).lineTo(0.35, 0.92).lineTo(-0.38, 0.9).closePath(), 0.36, 0.13), extra.cuff ?? leatherM);
  extra.draw?.(b);
  b.position.set(x, 0, z); b.rotation.y = turn; g.add(b);
}
const laces = (b, m) => { for (let i = 0; i < 5; i++) add(b, tube([V(0.3 + i * i * 0.022, 0.5 - i * 0.16, -0.2), V(0.4 + i * i * 0.025, 0.47 - i * 0.16, 0), V(0.3 + i * i * 0.022, 0.42 - i * 0.16, 0.2)], 0.028, false, 16), m); };
const straps = (b, m) => { for (const y of [0.35, -0.05]) add(b, plate((s) => s.moveTo(-0.32, y).lineTo(0.3, y + 0.02).lineTo(0.29, y + 0.15).lineTo(-0.33, y + 0.13).closePath(), 0.4, 0.12), m); };
const cone = (r, h) => new THREE.ConeGeometry(r, h, 14);

const ITEMS = {
  foxfire: ["spells", (g) => lantern(g, "#3fe0c0", "#e8fff4")],
  crown: ["spells", (g) => {
    const ring = (r, wave, p) => tube(Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * TAU; return V(Math.cos(a) * (r + Math.sin(a * wave + p) * 0.06), Math.cos(a * wave + p) * 0.08, Math.sin(a) * (r + Math.sin(a * wave + p) * 0.06)); }), 0.045, true, 200);
    for (let i = 0; i < 4; i++) add(g, ring(0.86, 5, i * 1.6), wood(["#6b4a2c", "#8a6238"][i % 2]));
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, up = 0.34 + noise(i, 3) * 0.3; const c = new THREE.Group(); for (let k = 0; k < 11; k++) add(c, ball(0.075, 12), HEATHER[(i + k) % 4], (noise(k, i) - 0.5) * 0.24, k * 0.045 * (up + 0.6), (noise(i, k) - 0.5) * 0.24, 0, 0, 0, [1, 1.3, 1]); c.position.set(Math.cos(a) * 0.86, 0.05, Math.sin(a) * 0.86); c.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(c); if (i % 2) add(g, leaf, LEAVES[i % 3], Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92, 0.9 * Math.sin(a), 0, -0.9 * Math.cos(a) , 0.4); }
    g.rotation.x = 0.42;
  }],
  cup: ["spells", (g) => {
    add(g, lathe([[0.001, -1], [0.5, -1], [0.52, -0.93], [0.2, -0.82], [0.1, -0.6], [0.16, -0.48], [0.1, -0.36], [0.3, -0.24], [0.66, 0.05], [0.76, 0.42], [0.72, 0.42], [0.62, 0.1], [0.001, -0.12]], 56), SILVER);
    add(g, new THREE.TorusGeometry(0.74, 0.035, 12, 60), GOLD, 0, 0.42, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; add(g, ball(0.055, 14), M("#5a8cff", { roughness: 0.1, clearcoat: 1 }), Math.cos(a) * 0.745, 0.22, Math.sin(a) * 0.745); }
    add(g, new THREE.CircleGeometry(0.71, 50), M("#4f8fe6", { roughness: 0.04, metalness: 0.3, clearcoat: 1, emissive: "#1d4fa8", emissiveIntensity: 0.5 }), 0, 0.33, 0, -Math.PI / 2);
    for (const r of [0.2, 0.38]) add(g, new THREE.TorusGeometry(r, 0.014, 8, 50), lit("#cfe6ff", 1.4), 0, 0.345, 0, Math.PI / 2);
    drop(g, 0, 0.86, 0, 0.42); drop(g, -0.36, 1.08, 0.1, 0.24); drop(g, 0.4, 0.98, 0, 0.28);
    g.rotation.x = 0.24;
  }],
  mirror: ["spells", (g) => {
    const oval = Array.from({ length: 30 }, (_, i) => V(Math.cos((i / 30) * TAU) * 0.62, 0.28 + Math.sin((i / 30) * TAU) * 0.76));
    add(g, tube(oval, 0.1, true, 160), GOLD);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; add(g, ball(0.062, 12), GOLD, Math.cos(a) * 0.74, 0.28 + Math.sin(a) * 0.88, 0); }
    add(g, new THREE.CircleGeometry(1, 60), M("#7fa6d8", { metalness: 1, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.9, emissive: "#24457e", emissiveIntensity: 0.55 }), 0, 0.28, 0.02, 0, 0, 0, [0.6, 0.74, 1]);
    add(g, lathe([[0.001, -1.28], [0.1, -1.24], [0.07, -1.1], [0.1, -0.9], [0.07, -0.72], [0.16, -0.6], [0.05, -0.5]], 26), GOLD);
    [[-0.28, 0.55, 0.16], [0.12, 0.3, 0.2], [-0.1, 0.02, 0.13], [0.3, 0.66, 0.12], [0.28, -0.05, 0.15], [-0.36, 0.2, 0.1]].forEach(([x, y, s]) => drop(g, x, y, 0.07, s, M("#dcebff", { roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.8 })));
    g.rotation.set(-0.08, -0.32, 0.22);
  }],
  kestrel: ["attacks", (g) => {
    add(g, new THREE.TorusGeometry(0.42, 0.075, 16, 60), GOLD, 0, 0.72, 0);
    add(g, tube([V(-0.36, 0.76), V(0, 0.42, 0.06), V(0.36, 0.76)], 0.018, false, 30), leather("#5a3522")); add(g, tube([V(-0.2, 1.08), V(0, 0.6, 0.06), V(0.2, 1.08)], 0.018, false, 30), leather("#5a3522"));
    add(g, ball(0.13, 24), M("#ff9a3c", { roughness: 0.12, clearcoat: 1, emissive: "#a83c00", emissiveIntensity: 0.5 }), 0, 0.6, 0.06);
    [[-0.3, -0.42, 1.25], [0, 0, 1.5], [0.3, 0.42, 1.25]].forEach(([x, tilt, long], i) => { feather(g, x, 0.22, i === 1 ? 0.12 : 0, long, 0.1, Math.PI + tilt); add(g, ball(0.085, 16), i === 1 ? GOLD : M("#c23f2a", { roughness: 0.3 }), x, 0.26, 0.08); });
  }],
  sickle: ["attacks", (g) => {
    const blade = plate((s) => { s.moveTo(-0.08, -0.32).bezierCurveTo(-1.0, 0.05, -0.75, 1.18, 0.28, 1.12).bezierCurveTo(0.6, 1.08, 0.82, 0.9, 0.98, 0.62).bezierCurveTo(0.72, 0.8, 0.42, 0.88, 0.2, 0.82).bezierCurveTo(-0.42, 0.72, -0.5, 0.18, 0.08, -0.2).closePath(); }, 0.03, 0.035);
    add(g, blade, STEEL);
    add(g, tube([V(-0.4, 0.52, 0.05), V(-0.2, 0.86, 0.05), V(0.3, 0.98, 0.05), V(0.8, 0.78, 0.05)], 0.012, false, 40), lit("#ffd9a0", 1.2));
    add(g, lathe([[0.001, -1.15], [0.13, -1.12], [0.15, -0.95], [0.1, -0.7], [0.13, -0.45], [0.1, -0.24]], 26), wood("#8a5530"), 0.05, 0, 0);
    add(g, lathe([[0.12, -0.3], [0.15, -0.26], [0.15, -0.14], [0.1, -0.1]], 26), GOLD, 0.05);
    g.rotation.set(0, -0.25, -0.38);
  }],
  hook: ["attacks", (g) => {
    add(g, new THREE.CylinderGeometry(0.075, 0.085, 2.1, 20), wood("#6e4526"), 0, -0.2, 0);
    add(g, plate((s) => { s.moveTo(-0.12, 0.62).lineTo(-0.14, 1.12).bezierCurveTo(0, 1.36, 0.6, 1.34, 0.72, 0.86).bezierCurveTo(0.5, 1.06, 0.32, 0.98, 0.28, 0.8).bezierCurveTo(0.24, 0.62, 0.2, 0.5, 0.14, 0.42).closePath(); }, 0.05, 0.035), metal("#aeb4bf", 0.25));
    add(g, plate((s) => { s.moveTo(-0.1, 0.7).lineTo(-0.5, 0.95).lineTo(-0.12, 0.98).closePath(); }, 0.04, 0.03), metal("#aeb4bf", 0.25));
    const vine = Array.from({ length: 34 }, (_, i) => { const t = i / 33, a = t * TAU * 3.1; return V(Math.cos(a) * 0.14, -1.05 + t * 1.75, Math.sin(a) * 0.14); });
    add(g, tube(vine, 0.034, false, 220), M("#6d8a3a", { roughness: 0.6 }));
    vine.forEach((p, i) => { if (i % 2) { const a = Math.atan2(p.z, p.x); add(g, cone(0.03, 0.17), M("#a83a3a", { roughness: 0.4 }), p.x * 1.6, p.y, p.z * 1.6, Math.PI / 2 * Math.sin(a), 0, -Math.PI / 2 * Math.cos(a)); } if (i % 5 === 2) add(g, leaf, LEAVES[i % 3], p.x, p.y, p.z, 0.8, i, 0.6, 0.34); });
    for (let i = 0; i < 4; i++) add(g, ball(0.06, 14), M("#d02f45", { roughness: 0.2, clearcoat: 1 }), 0.2 + (i % 2) * 0.09, -0.55 + i * 0.09 - (i > 1 ? 0.12 : 0), 0.14);
    g.rotation.set(0, -0.3, -0.42);
  }],
  maul: ["attacks", (g) => {
    add(g, new THREE.CylinderGeometry(0.075, 0.095, 2.2, 20), wood("#96653a"), 0, -0.25, 0);
    add(g, plate((s) => { s.moveTo(-0.62, 0.42).lineTo(-0.62, 0.98).lineTo(-0.1, 0.94).bezierCurveTo(0.25, 0.98, 0.55, 1.08, 0.8, 1.2).lineTo(0.8, 0.2).bezierCurveTo(0.55, 0.34, 0.25, 0.44, -0.1, 0.46).closePath(); }, 0.24, 0.06), metal("#83808c", 0.36));
    add(g, plate((s) => { s.moveTo(0.7, 1.14).lineTo(0.92, 1.26).quadraticCurveTo(1.02, 0.7, 0.92, 0.14).lineTo(0.7, 0.26).closePath(); }, 0.06, 0.05), STEEL);
    for (const y of [-0.9, -1.05, -1.2]) add(g, new THREE.TorusGeometry(0.095, 0.035, 10, 30), leather("#4d2d1c"), 0, y, 0, Math.PI / 2);
    add(g, new THREE.TorusGeometry(0.1, 0.04, 10, 30), DARK, 0, 0.36, 0, Math.PI / 2);
    for (let i = 0; i < 7; i++) add(g, new THREE.OctahedronGeometry(0.05 + noise(i, 2) * 0.05), lit("#ffb45a", 3), 1.02 + noise(i, 1) * 0.3, 0.2 + i * 0.16, (noise(i, 5) - 0.5) * 0.3);
    g.rotation.set(0.1, -0.35, 0.4);
  }],
  nettle: ["attacks", (g) => {
    const line = Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = t * TAU * 2.6 + 0.8, r = 0.82 - t * 0.38; return V(Math.cos(a) * r, Math.sin(a) * r * 0.86 + 0.12, t * 0.34 - 0.1); });
    add(g, tube(line, 0.065, false, 300), M("#4f8a3c", { roughness: 0.5, bumpMap: KNIT, bumpScale: 3 }));
    line.forEach((p, i) => { if (i % 3) return; const a = i * 1.9, out = V(p.x, p.y - 0.12, 0).normalize(); for (const s of [-1, 1]) add(g, leaf, LEAVES[(i + (s > 0 ? 1 : 0)) % 3], p.x, p.y, p.z, s * 0.5, a * 0.1, Math.atan2(-out.x, out.y) + s * 0.75, 0.42 - i * 0.003); if (i % 6 === 0) add(g, cone(0.022, 0.13), M("#e9f2c8"), p.x + out.x * 0.11, p.y + out.y * 0.11, p.z, 0, 0, Math.atan2(-out.x, out.y)); });
    const h = line[0]; add(g, lathe([[0.001, -0.52], [0.13, -0.5], [0.1, -0.2], [0.12, 0.2], [0.07, 0.3]], 22), leather("#6b3a22"), h.x + 0.08, h.y - 0.35, h.z + 0.1, 0, 0, -0.35, 1.15);
    add(g, new THREE.TorusGeometry(0.12, 0.04, 10, 26), GOLD, h.x - 0.02, h.y - 0.05, h.z + 0.08, Math.PI / 2, 0.35);
  }],
  standing: ["toughness", (g) => {
    const rock = boulder(0.62, 1.12, 0.46, 7, 9); add(g, rock, stone({ color: "#8d8b96", scale: 0.9, bump: 1.4, moss: 0.7 }), 0, 0, 0, 0, 0, 0.06);
    const spiral = Array.from({ length: 50 }, (_, i) => { const t = i / 49, a = t * TAU * 2.2; return V(Math.cos(a) * 0.29 * t, 0.12 + Math.sin(a) * 0.33 * t, 0.66 - t * 0.1); });
    add(g, tube(spiral, 0.036, false, 160), new THREE.MeshBasicMaterial({ color: "#8fffe0", toneMapped: false })); const h = halo("#2fc79a", 1.5, 0.4); h.position.set(0, 0.12, 0.6); g.add(h);
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.45 + noise(i, 1) * 0.4; add(g, leaf, LEAVES[i % 3], Math.cos(a) * r, -1.0, Math.sin(a) * r, 0.5 * Math.sin(a), a, -0.5 * Math.cos(a), [0.16, 0.36 + noise(i, 2) * 0.25, 0.3]); }
  }],
  thorns: ["toughness", (g) => {
    const wrap = (r, y, wave = 0) => tube(Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU; return V(Math.cos(a) * r, y + Math.sin(a * 2 + wave) * 0.12, Math.sin(a) * r * 0.62); }), 0.05, true, 160);
    add(g, lathe([[0.62, -0.95], [0.64, -0.86], [0.47, -0.42], [0.66, 0.1], [0.78, 0.42], [0.66, 0.66], [0.34, 0.76], [0.31, 0.92]], 60), leather("#3d3226"), 0, 0, 0, 0, 0, 0, [1, 1, 0.62]);
    for (const s of [-1, 1]) add(g, ball(0.3, 30), metal("#6b7468", 0.4), s * 0.72, 0.5, 0, 0, 0, s * -0.4, [1, 0.72, 1]);
    [[0.6, -0.62, 0], [0.62, -0.2, 2], [0.74, 0.24, 4]].forEach(([r, y, w], k) => { add(g, wrap(r, y, w), M("#5f7a3a", { roughness: 0.6 })); for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU + k; add(g, cone(0.045, 0.26), M("#d8c9a4", { roughness: 0.35 }), Math.cos(a) * (r + 0.12), y + Math.sin(a * 2 + w) * 0.12, Math.sin(a) * (r + 0.12) * 0.62, Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4); } });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(g, cone(0.05, 0.3), M("#d8c9a4", { roughness: 0.35 }), s * (0.66 + i * 0.13), 0.76 - i * 0.1, 0, 0, 0, -s * (0.25 + i * 0.4));
    add(g, lathe([[0.62, -0.98], [0.64, -0.9]], 50), GOLD, 0, 0, 0, 0, 0, 0, [1, 1, 0.62]);
    // open at the neck, buttons down the front
    add(g, ball(0.27, 24), new THREE.MeshBasicMaterial({ color: "#0d0907" }), 0, 0.9, 0, 0, 0, 0, [1, 0.2, 0.6]);
    add(g, tube([[0.3, 0.95, 0.12], [0.16, 0.72, 0.36], [0, 0.46, 0.5], [-0.16, 0.72, 0.36], [-0.3, 0.95, 0.12]].map((p) => V(...p)), 0.05, false, 40), leather("#7a5a3a"));
    for (let i = 0; i < 4; i++) add(g, ball(0.062, 16), GOLD, 0, 0.3 - i * 0.3, [0.46, 0.41, 0.33, 0.38][i] + 0.02);
    for (const m of [-1, 1]) add(g, tube([[m * 0.72, 0.5, 0.1], [m * 0.86, 0.1, 0.12], [m * 0.84, -0.25, 0.2]].map((p) => V(...p)), 0.17, false, 30), leather("#4b3c2c"));
  }],
  fog: ["toughness", (g) => {
    const at = (u, v) => { const a = (u - 0.5) * 5.1 + Math.PI / 2 + Math.PI, r = 0.3 + v ** 0.75 * 0.62 + Math.sin(u * 44) * 0.055 * v; return [Math.cos(a) * r, 0.42 - v * 1.4, -Math.sin(a) * r * -0.72]; }, pos = [], uv = [], idx = [], n = 120, m = 30;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { pos.push(...at(i / n, j / m)); uv.push((i / n) * 5, (j / m) * 3); if (i && j) { const a = j * (n + 1) + i; idx.push(a - n - 2, a - n - 1, a, a - n - 2, a, a - 1); } }
    const c = new THREE.BufferGeometry(); c.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); c.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); c.setIndex(idx); c.computeVertexNormals();
    const wool = cloth("#4a5f7c"); add(g, c, wool);
    add(g, new THREE.SphereGeometry(0.44, 40, 30, Math.PI / 2 + 0.72, TAU - 1.44, 0, 2.3), wool, 0, 0.6, -0.04, 0.16, 0, 0, [1, 1.15, 1]);
    add(g, ball(0.36, 24), new THREE.MeshBasicMaterial({ color: "#0d1118" }), 0, 0.58, -0.02);
    add(g, ball(0.085, 20), SILVER, 0, 0.2, 0.4); add(g, new THREE.TorusGeometry(0.13, 0.026, 10, 40), SILVER, 0, 0.2, 0.4);
    [[-0.6, -0.85, 0.6, 1.5], [0.55, -0.9, 0.6, 1.6], [0, -1, 0.8, 1.7], [-0.75, 0.1, 0.2, 0.9], [0.8, 0.0, 0.2, 0.9]].forEach(([x, y, z, s]) => { const h = halo("#b9cbe0", s, 0.34); h.position.set(x, y, z); g.add(h); });
  }],
  bell: ["toughness", (g) => {
    add(g, lathe([[0.86, -0.82], [0.9, -0.74], [0.72, -0.5], [0.56, -0.1], [0.5, 0.3], [0.36, 0.56], [0.12, 0.66], [0.001, 0.67]], 60), stone({ color: "#e8a552", scale: 0.8, bump: 0.5, metal: 0.95, rough: 0.34, amount: 0.35, patina: 0.55 }));
    for (const [r, y] of [[0.62, -0.28], [0.52, 0.26], [0.83, -0.68]]) add(g, new THREE.TorusGeometry(r, 0.025, 10, 60), BRONZE, 0, y, 0, Math.PI / 2);
    add(g, new THREE.TorusGeometry(0.17, 0.06, 14, 40), BRONZE, 0, 0.82, 0); add(g, ball(0.19), DARK, 0.04, -0.88, 0.1);
    const crack = [[0.12, 0.42, 0.44], [0.02, 0.2, 0.52], [0.16, 0.02, 0.54], [0.04, -0.2, 0.6], [0.2, -0.42, 0.67], [0.1, -0.62, 0.8], [0.18, -0.8, 0.88]].map((p) => V(...p));
    for (let i = 1; i < crack.length; i++) { add(g, tube([crack[i - 1], crack[i]], 0.035 + i * 0.004, false, 4), new THREE.MeshBasicMaterial({ color: "#120a08" })); add(g, tube([crack[i - 1].clone().add(V(0.03, 0, 0.012)), crack[i].clone().add(V(0.03, 0, 0.012))], 0.011, false, 4), lit("#ffcf80", 2.2)); }
    g.rotation.set(0.06, 0, 0.16);
  }],
  kind: ["friends", (g) => {
    add(g, ball(0.66, 48), glass("#ffcf7a", 0.26), 0, -0.12, 0);
    add(g, lathe([[0.001, -0.98], [0.4, -0.98], [0.42, -0.88], [0.3, -0.8], [0.34, -0.68]], 40), GOLD); add(g, lathe([[0.34, 0.44], [0.42, 0.52], [0.34, 0.62], [0.16, 0.78], [0.001, 0.8]], 40), GOLD);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; add(g, tube([V(Math.cos(a) * 0.34, -0.72, Math.sin(a) * 0.34), V(Math.cos(a) * 0.7, -0.12, Math.sin(a) * 0.7), V(Math.cos(a) * 0.34, 0.48, Math.sin(a) * 0.34)], 0.028, false, 30), GOLD); }
    add(g, new THREE.TorusGeometry(0.2, 0.035, 12, 40), GOLD, 0, 0.98, 0);
    const heart = plate((s) => { s.moveTo(0, -0.3).bezierCurveTo(-0.5, 0.05, -0.32, 0.4, 0, 0.18).bezierCurveTo(0.32, 0.4, 0.5, 0.05, 0, -0.3); }, 0.12, 0.05); add(g, heart, new THREE.MeshBasicMaterial({ color: "#ff6a2a", toneMapped: false }), 0, -0.14, 0);
    const h = halo("#ff9d3a", 2.2, 0.45); h.position.set(0, -0.1, 0); g.add(h); g.add(Object.assign(new THREE.PointLight("#ffb85a", 2, 5, 1.6), {}));
    for (let i = 0; i < 7; i++) add(g, leaf, LEAVES[i % 3], -0.3 + i * 0.1, 0.5, 0.34, 1.7 - i * 0.08, 0, (i - 3) * 0.55, 0.36);
  }],
  ribbon: ["friends", (g) => {
    const teal = M("#12806f", { roughness: 0.38, sheen: 0.3, sheenColor: new THREE.Color("#7fe6d2") }), rose = M("#c2304f", { roughness: 0.38, sheen: 0.3, sheenColor: new THREE.Color("#ff9ab0") }), z = V(0, 0.25, 1);
    add(g, band([V(0, 0.1, 0), V(-0.5, 0.62, 0.05), V(-0.98, 0.42, 0), V(-0.72, 0.02, -0.06), V(0, 0.08, 0)], (t) => 0.1 + Math.sin(t * Math.PI) * 0.2, z), teal);
    add(g, band([V(0, 0.1, 0), V(0.5, 0.62, 0.05), V(0.98, 0.42, 0), V(0.72, 0.02, -0.06), V(0, 0.08, 0)], (t) => 0.1 + Math.sin(t * Math.PI) * 0.2, z), rose);
    add(g, band([V(-0.02, 0.05, 0.05), V(-0.3, -0.35, 0.18), V(-0.2, -0.65, 0.1), V(-0.55, -1.05, 0.16)], (t) => 0.1 + t * 0.1, (t) => V(1, 0.25 + Math.sin(t * 5) * 0.5, 0.3)), teal);
    add(g, band([V(0.02, 0.05, 0.05), V(0.3, -0.35, 0.18), V(0.2, -0.65, 0.1), V(0.55, -1.05, 0.16)], (t) => 0.1 + t * 0.1, (t) => V(1, -0.25 - Math.sin(t * 5) * 0.5, 0.3)), rose);
    add(g, ball(0.2, 30), GOLD, 0, 0.1, 0.1, 0, 0, 0, [1, 1, 0.8]); add(g, ball(0.09, 20), M("#fff3d0", { roughness: 0.1, clearcoat: 1 }), 0, 0.1, 0.27);
  }],
  runner: ["boots", (g) => { const wing = (b) => [0, 1, 2].forEach((i) => feather(b, -0.28, 0.28 - i * 0.17, 0.32, 0.95 - i * 0.14, 0, 1.02 + i * 0.24, ["#f2ead8", "#c9b79a", "#ffffff"])); const o = { cuff: leather("#b9823c"), draw: (b) => { laces(b, M("#f0dcae")); wing(b); } }; boot(g, -0.1, -0.42, 0, leather("#8f4a24"), M("#33201a"), { cuff: o.cuff }); boot(g, -0.3, 0.3, 0, leather("#a5562a"), M("#33201a"), o); }],
  pilgrim: ["boots", (g) => { const o = { cuff: cloth("#a89468"), draw: (b) => { straps(b, leather("#3f2a4a")); add(b, new THREE.TorusGeometry(0.075, 0.024, 10, 24), GOLD, 0.02, 0.43, 0.36); add(b, new THREE.TorusGeometry(0.075, 0.024, 10, 24), GOLD, 0.02, 0.03, 0.36); add(b, new THREE.CylinderGeometry(0.09, 0.1, 0.24, 20), M("#f3e6c8", { roughness: 0.4 }), -0.34, -0.42, 0.3); flame(b, -0.34, -0.2, 0.3, 0.26, "#a97aff", "#f4eaff"); } }; boot(g, -0.1, -0.42, 0, leather("#5e4668"), M("#241a2a"), { cuff: o.cuff }); boot(g, -0.3, 0.3, 0, leather("#6f5279"), M("#241a2a"), o); }],
  iron: ["boots", (g) => { const o = { cuff: STEEL, draw: (b) => { for (const [x, y, a] of [[0.36, -0.2, -0.75], [0.6, -0.33, -0.4], [0.84, -0.44, -0.55]]) add(b, ball(0.27, 26), metal("#a7adb8", 0.28), x, y - 0.06, 0, 0, 0, a, [0.62, 0.4, 1.12]); for (let i = 0; i < 5; i++) add(b, ball(0.035, 12), GOLD, -0.22 + i * 0.11, 0.82, 0.32); add(b, plate((s) => s.moveTo(0.02, 0.62).lineTo(0.36, 0.62).lineTo(0.28, 0).lineTo(0.1, 0).closePath(), 0.4, 0.07), metal("#a7adb8", 0.28)); } }; boot(g, -0.1, -0.42, 0, metal("#6c7078", 0.4), DARK, { cuff: STEEL }); boot(g, -0.3, 0.3, 0, metal("#7b808a", 0.36), DARK, o); }],
  sprig: ["parts", (g) => { sprig(g, V(-0.1, -1.1), V(0.1, 1.05), 1.35, 1); sprig(g, V(-0.05, -1.05, -0.1), V(-0.68, 0.55, -0.1), 1.05, 5); sprig(g, V(-0.02, -1.0, 0.1), V(0.7, 0.5, 0.05), 1.0, 9); add(g, new THREE.TorusGeometry(0.13, 0.04, 10, 30), M("#e6d5ae"), -0.06, -0.72, 0, Math.PI / 2); }],
  candle: ["parts", (g) => { const wax = M("#f4e4bd", { roughness: 0.35, sheen: 0.6, emissive: "#c97a2a", emissiveIntensity: 0.25 }); add(g, lathe([[0.001, -0.6], [0.44, -0.6], [0.43, 0.18], [0.36, 0.26], [0.26, 0.16], [0.001, 0.1]], 40), wax); for (let i = 0; i < 9; i++) { const a = i * 0.72 + 0.3, l = 0.2 + noise(i, 1) * 0.5; add(g, new THREE.CapsuleGeometry(0.075, l, 6, 14), wax, Math.cos(a) * 0.42, 0.18 - l / 2, Math.sin(a) * 0.42); } add(g, lathe([[0.001, -0.78], [0.85, -0.72], [0.92, -0.6], [0.86, -0.6], [0.8, -0.66], [0.001, -0.68]], 50), BRONZE); add(g, new THREE.TorusGeometry(0.2, 0.05, 12, 30), BRONZE, 0.98, -0.62, 0.1, 0, 0.3); add(g, tube([V(0, 0.08), V(0.02, 0.24), V(0.05, 0.36)], 0.025, false, 10), M("#1c1412")); flame(g, 0.05, 0.6, 0, 0.72, "#ff9a2e", "#fff2c0"); }],
  well: ["parts", (g) => { add(g, lathe([[0.001, -0.96], [0.42, -0.94], [0.7, -0.62], [0.72, -0.3], [0.5, 0.06], [0.2, 0.22], [0.18, 0.62], [0.27, 0.68]], 50), glass("#cfe6ff", 0.3)); add(g, lathe([[0.001, -0.9], [0.38, -0.88], [0.64, -0.58], [0.66, -0.3], [0.58, -0.16], [0.001, -0.16]], 50), M("#3f7ee0", { roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.88, emissive: "#1b4fb8", emissiveIntensity: 0.6 })); add(g, new THREE.CylinderGeometry(0.17, 0.15, 0.28, 24), wood("#a8794a"), 0, 0.76, 0); add(g, new THREE.TorusGeometry(0.2, 0.035, 10, 40), leather("#7a4a2a"), 0, 0.34, 0, Math.PI / 2); for (let i = 0; i < 8; i++) add(g, ball(0.035 + noise(i, 1) * 0.04, 14), glass("#e6f3ff", 0.7), (noise(i, 2) - 0.5) * 0.8, -0.75 + i * 0.07, 0.35 + noise(i, 3) * 0.15); add(g, tube([V(-0.42, -0.02, 0.32), V(-0.62, -0.32, 0.3), V(-0.52, -0.66, 0.28)], 0.022, false, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75 })); }],
  whetstone: ["parts", (g) => { add(g, plate((s) => { s.moveTo(-0.95, -0.24).lineTo(0.95, -0.24).lineTo(0.95, 0.24).lineTo(-0.95, 0.24).closePath(); }, 0.5, 0.07), stone({ color: "#c4c8d2", scale: 1.1, bump: 0.8, rough: 0.6 }), 0, -0.35, 0, 0.35, -0.45, 0.1); add(g, plate((s) => { s.moveTo(-1.1, 0.02).lineTo(0.55, -0.1).lineTo(0.75, 0.05).lineTo(0.52, 0.16).lineTo(-1.1, 0.12).closePath(); }, 0.015, 0.018), STEEL, 0.1, 0.36, 0.32, 0.7, -0.35, 0.42); add(g, lathe([[0.001, -0.3], [0.09, -0.28], [0.1, 0.1], [0.07, 0.24]], 18), leather("#6b3a22"), -1.06, -0.03, 0.05, 0.2, 0, -1.2); for (let i = 0; i < 12; i++) add(g, new THREE.OctahedronGeometry(0.025 + noise(i, 1) * 0.04), lit("#ffc46a", 4), 0.45 + noise(i, 2) * 0.55, 0.1 + noise(i, 3) * 0.8, 0.5); }],
  feather: ["parts", (g) => feather(g, 0.45, -1.05, 0, 2.25, -0.15, 0.42)],
  river: ["parts", (g) => { const wet = (c) => M(c, { roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.2, bumpMap: SKIN, bumpScale: 0.7 }); add(g, boulder(0.82, 0.5, 0.62, 3, 8), wet("#6f8791"), -0.15, -0.38, 0); add(g, boulder(0.56, 0.36, 0.48, 11, 8), wet("#a39a8c"), 0.14, 0.32, 0.05, 0, 0.6, 0.1); add(g, boulder(0.32, 0.22, 0.3, 23, 8), wet("#54606e"), 0.02, 0.84, 0.05); add(g, tube([V(-0.72, -0.2, 0.42), V(-0.2, -0.05, 0.6), V(0.5, -0.24, 0.45)], 0.022, false, 30), M("#dfe8ea")); for (let i = 0; i < 6; i++) drop(g, -0.6 + i * 0.27, -0.3 + noise(i, 2) * 0.6, 0.62, 0.11); }],
  buckle: ["parts", (g) => { add(g, band([V(-1.25, 0, -0.1), V(-0.5, 0.03, 0), V(0.2, 0.05, 0.02), V(1.25, 0, -0.1)], 0.36, V(0, 1, 0), 0.05), leather("#7a4426")); for (const y of [-0.29, 0.29]) for (let i = 0; i < 15; i++) add(g, ball(0.022, 8), M("#e0c48a"), -1.1 + i * 0.16, y, 0.06); const frame = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2; return V(c * k * 0.62, s * k * 0.62, 0.14); }); add(g, tube(frame, 0.115, true, 200), metal("#8d929e", 0.3)); add(g, tube([V(-0.62, 0, 0.18), V(0, 0.02, 0.26), V(0.72, 0, 0.26)], 0.06, false, 20), metal("#a7adb8", 0.26)); for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) add(g, ball(0.075, 16), GOLD, x, y, 0.25); g.rotation.set(-0.1, -0.35, 0.14); }],
  scarf: ["parts", (g) => { const wool = cloth("#8e211f"), cream = cloth("#c9b48a"); for (const [r, y, z] of [[0.62, 0.42, 0], [0.7, 0.2, 0.02], [0.6, 0.62, -0.04]]) add(g, new THREE.TorusGeometry(r, 0.19, 20, 70), wool, 0, y, z, Math.PI / 2 - 0.12, 0.05); const end = (x, z, turn, long) => { for (let k = 0; k < 7; k++) add(g, band([V(x + turn * k * 0.05, 0.22 - (k * long) / 7, z), V(x + turn * (k + 1) * 0.05, 0.22 - ((k + 1) * long) / 7, z)], 0.23, V(1, 0, 0.12 * turn), 0.075, 6), k % 3 === 1 ? cream : wool); for (let i = 0; i < 7; i++) add(g, tube([V(x + turn * 0.35 - 0.19 + i * 0.062, 0.24 - long, z), V(x + turn * 0.37 - 0.19 + i * 0.066, 0.06 - long, z + 0.02)], 0.024, false, 6), cream); }; end(0.1, 0.72, -1, 1.15); end(0.32, 0.64, 1, 0.92); }],
  boots: ["parts", (g) => { const o = { cuff: leather("#6b4a30"), draw: (b) => laces(b, M("#c9ab78")) }; boot(g, -0.1, -0.42, 0, leather("#5a3a24"), M("#241812"), { cuff: o.cuff }); boot(g, -0.3, 0.3, 0, leather("#69452b"), M("#241812"), o); }],
};
// the ten spells of Maren and Oru, same idea with more light
const arc = (r, t, from, length, m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => add(g, new THREE.TorusGeometry(r, t, 12, 90, length).rotateZ(from), m, x, y, z, rx, ry, rz);
const ring = (g, r, y, color, power, t = 0.03) => add(g, new THREE.TorusGeometry(r, t, 12, 90), lit(color, power), 0, y, 0, Math.PI / 2);
const bigBell = (g, s = 1, x = 0, y = 0, z = 0) => { const b = new THREE.Group(); ITEMS.bell[1](b); b.rotation.set(0.06, 0, 0); b.position.set(x, y, z); b.scale.setScalar(s); g.add(b); return b; };
const embers = (g, n, color, wide = 1, up = 1.2) => { for (let i = 0; i < n; i++) add(g, ball(0.02 + noise(i, 1) * 0.035, 8), lit(color, 4), (noise(i, 2) - 0.5) * 2.2 * wide, -0.6 + noise(i, 3) * 2 * up, (noise(i, 4) - 0.2) * 0.9).userData.loose = true; };
const post = (g, x, z, s) => { const p = new THREE.Group(); add(p, new THREE.CylinderGeometry(0.035, 0.05, 1.7, 10), DARK, 0, -0.35, 0); add(p, lathe([[0.001, 0], [0.13, 0.02], [0.16, 0.3], [0.2, 0.32], [0.001, 0.48]], 20), DARK, 0, 0.5, 0); add(p, ball(0.12, 16), new THREE.MeshBasicMaterial({ color: "#ffe2a0", toneMapped: false }), 0, 0.66, 0.05); const h = halo("#ff9a3c", 1.3, 0.85); h.position.set(0, 0.66, 0.12); p.add(h); p.position.set(x, 0, z); p.scale.setScalar(s); g.add(p); };
const SPELLS = {
  "maren/passive": ["fire", (g) => { flame(g, 0, -0.1, -0.2, 1.7, "#d92f0c", "#ff7a1e"); flame(g, 0, -0.28, 0, 1.15, "#ff6a1e", "#fff0b8"); flame(g, -0.5, -0.4, 0.1, 0.8, "#f0480f", "#ffd27a"); flame(g, 0.52, -0.42, 0.05, 0.9, "#f0480f", "#ffd27a"); embers(g, 26, "#ffb04a", 0.8); }],
  "maren/q": ["fire", (g) => { const f = new THREE.Group(); ITEMS.well[1](f); f.traverse((o) => { if (o.isMesh && o.material.emissiveIntensity === 0.6) o.material = M("#ff7a1e", { roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.92, emissive: "#ff3a00", emissiveIntensity: 0.45 }); }); f.rotation.z = -0.5; g.add(f); flame(g, 0.42, 0.95, 0, 0.6, "#ff7a1e", "#fff0c0"); embers(g, 22, "#ffb04a"); }],
  "maren/w": ["dusk", (g) => { const moon = plate((s) => { s.moveTo(0.15, 1).bezierCurveTo(-0.85, 0.75, -0.85, -0.75, 0.15, -1).bezierCurveTo(-0.35, -0.5, -0.35, 0.5, 0.15, 1); }, 0.1, 0.06); add(g, moon, lit("#ffe9b8", 1.5), 0.55, 0.4, -0.5, 0, 0, -0.5, 0.75); const h = halo("#ffdf9a", 2.4, 0.4); h.position.set(0.4, 0.4, -0.6); g.add(h);
    const l = new THREE.Group(); lantern(l, "#6f8cff", "#cfe0ff"); l.scale.setScalar(0.78); l.rotation.z = -0.3; l.position.set(0.18, -0.2, 0.2); g.add(l);
    [[0.42, 3], [0.12, 2.2], [-0.2, 2.6], [-0.52, 1.8]].forEach(([y, p], i) => add(g, tube([V(-1.25 + i * 0.12, y - 0.1), V(-0.85, y + 0.04, 0.1), V(-0.42 - i * 0.04, y, 0.15)], 0.028, false, 20), lit("#b9c8ff", p)));  }],
  "maren/e": ["fire", (g) => { const p = new THREE.Group(); add(p, new THREE.CylinderGeometry(0.045, 0.06, 2.6, 14), wood("#5a3a22")); add(p, tube([V(0, 1.28), V(0, 1.5, 0.02), V(0.16, 1.62, 0.02), V(0.32, 1.5, 0.02)], 0.035, false, 30), DARK); const l = new THREE.Group(); lantern(l, "#ff9a3c", "#fff0c0"); l.scale.setScalar(0.3); l.position.set(0.32, 1.14, 0); p.add(l); p.rotation.z = -0.75; g.add(p);
    for (const [r, k] of [[1.15, 3], [1.02, 1.6]]) arc(r, 0.028, 0.5, 2.2, lit("#ffc46a", k), g, -0.1, -0.55, 0.1); add(g, cone(0.12, 0.3), lit("#ffc46a", 3), 0.94, 0.04, 0.1, 0, 0, -2.3); embers(g, 14, "#ffb04a"); }],
  "maren/r": ["dusk", (g) => { [[-0.95, 0.7, 1.15], [0.95, 0.7, 1.15], [-0.62, -0.5, 0.92], [0.62, -0.5, 0.92], [-0.36, -1.6, 0.74], [0.36, -1.6, 0.74]].forEach(([x, z, s]) => post(g, x, z, s)); add(g, new THREE.PlaneGeometry(1.5, 4.4).rotateX(-Math.PI / 2), M("#7a4a30", { roughness: 0.9, emissive: "#ff7a1e", emissiveIntensity: 0.25 }), 0, -1.15, -0.4); embers(g, 20, "#ffb04a", 0.8); }],
  "oru/passive": ["bell", (g) => { bigBell(g, 1.05); const h = halo("#ffb347", 2.6, 0.5); h.position.set(0.05, -0.2, 0.9); g.add(h); embers(g, 14, "#ffcf80"); }],
  "oru/q": ["bell", (g) => { const b = bigBell(g, 0.72, -0.62, 0, 0); b.rotation.z = 0.35; for (let i = 0; i < 4; i++) arc(0.62 + i * 0.32, 0.05 - i * 0.007, -0.75, 1.5, lit("#ffe2a0", 3 - i * 0.6), g, -0.5, 0, 0.1); }],
  "oru/w": ["stone", (g) => { bigBell(g, 0.8, 0, 0.05, 0); const c = cloth("#7d97b0"); for (const [y, r] of [[-0.32, 0.72], [-0.05, 0.62], [0.2, 0.55]]) add(g, new THREE.TorusGeometry(r, 0.15, 16, 60), c, 0, y, 0, Math.PI / 2 - 0.12, 0.08); const s = add(g, ball(1.22, 40), new THREE.MeshPhysicalMaterial({ color: "#9fd8e8", transparent: true, opacity: 0.16, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), 0, -0.02, 0); s.castShadow = false; arc(1.22, 0.022, 0, TAU, lit("#bff0ff", 1.6), g, 0, -0.02, 0); }],
  "oru/e": ["stone", (g) => { add(g, boulder(0.62, 0.55, 0.6, 5, 9), stone({ color: "#a59a9a", scale: 0.9, bump: 1.4, moss: 0.4 }), 0, 0.42, 0); add(g, boulder(0.42, 0.6, 0.42, 9, 8), stone({ color: "#9a8f90", scale: 0.9, bump: 1.4 }), 0.12, 1.25, -0.1, 0, 0, -0.2); ring(g, 0.8, -0.2, "#ffcf80", 3.2, 0.035); ring(g, 1.2, -0.22, "#ffb04a", 1.7, 0.028);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2, l = 0.7 + noise(i, 2) * 0.6; add(g, tube([V(Math.cos(a) * 0.5, -0.24, Math.sin(a) * 0.5), V(Math.cos(a + 0.16) * (0.5 + l * 0.5), -0.24, Math.sin(a + 0.16) * (0.5 + l * 0.5)), V(Math.cos(a) * (0.5 + l), -0.24, Math.sin(a) * (0.5 + l))], 0.024, false, 16), lit("#ffb04a", 3)); add(g, boulder(0.09, 0.08, 0.09, i + 3, 4), stone({ color: "#b0a4a0", scale: 1.2 }), Math.cos(a) * 1.05, 0.05 + noise(i, 5) * 0.55, Math.sin(a) * 1.05); } }],
  "oru/r": ["bell", (g) => { bigBell(g, 0.95, 0, 0.3, 0); [[1.0, 3], [1.4, 2], [1.8, 1.2]].forEach(([r, p]) => ring(g, r, -0.62, "#ffe2a0", p, 0.035)); const h = halo("#ffcf70", 4, 0.6); h.position.set(0, 0.2, -0.7); g.add(h); for (let i = 0; i < 7; i++) { const a = 0.5 + (i / 6) * 2.14; add(g, new THREE.CylinderGeometry(0.02, 0.05, 0.5, 8), lit("#ffe9b8", 2.4), Math.cos(a) * 1.35, 0.35 + Math.sin(a) * 1.05, -0.3, 0, 0, a - Math.PI / 2); } }],
};
Object.assign(ITEMS, SPELLS);
// what is behind it: one color for each kind
const BACK = { spells: ["#5b3fa0", "#1c1238"], attacks: ["#a8482c", "#2c100c"], toughness: ["#4f7a6a", "#10211d"], friends: ["#2a8a86", "#0a2428"], boots: ["#9a6a3a", "#26160c"], parts: ["#6a5a78", "#1d1524"], fire: ["#e0522a", "#3a0f10"], dusk: ["#6a4aa8", "#1b1036"], bell: ["#c4843a", "#2f1a1c"], stone: ["#5a8a94", "#152430"] };

const SIZE = 320, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(SIZE, SIZE); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.shadowMap.enabled = true;
const sky = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture;
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
function shoot(id) {
  const [kind, make] = ITEMS[id], s = new THREE.Scene(), g = new THREE.Group(), pivot = new THREE.Group();
  s.environment = sky; s.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight("#ffe2ba", 2.5), rim = new THREE.DirectionalLight(BACK[kind][0], 6), cool = new THREE.DirectionalLight("#bcd0ff", 1.2);
  key.position.set(-2.6, 4, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 }); key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  rim.position.set(3, 2.5, -4); cool.position.set(4, 0, 3); s.add(key, rim, cool, pivot);
  make(g); pivot.add(g);
  const spell = id.includes("/"), wide = spell ? 224 : 144;
  camera.position.set(spell ? 0.5 : 1.1, id === "oru/r" || id === "oru/e" ? 2.6 : 1.5, 5.9); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  // the item fills the picture, whatever its size
  const p = new THREE.Vector3();
  for (let turn = 0; turn < 3; turn++) {
    let [x0, x1, y0, y1] = [9, -9, 9, -9]; s.updateMatrixWorld(true);
    g.traverse((o) => { if (!o.isMesh || o.userData.loose) return; const at = o.geometry.attributes.position, step = Math.max(1, Math.floor(at.count / 1500)); for (let i = 0; i < at.count; i += step) { p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(camera); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } });
    const k = (spell ? 1.95 : 1.72) / Math.max(x1 - x0, y1 - y0), half = Math.tan((12 * Math.PI) / 180) * camera.position.length();
    pivot.position.add(new THREE.Vector3(-(x0 + x1) / 2, -(y0 + y1) / 2, 0).multiplyScalar(half).applyQuaternion(camera.quaternion)).multiplyScalar(k); pivot.scale.multiplyScalar(k);
  }
  r.setClearColor(0, 0); r.render(s, camera);
  const c = Object.assign(document.createElement("canvas"), { width: wide, height: wide }), x = c.getContext("2d"), [a, b] = BACK[kind], glow = x.createRadialGradient(wide / 2, wide * 0.42, wide * 0.04, wide / 2, wide / 2, wide * 0.72);
  glow.addColorStop(0, a); glow.addColorStop(1, b); x.fillStyle = glow; x.fillRect(0, 0, wide, wide);
  if (spell) { x.globalCompositeOperation = "lighter"; x.globalAlpha = 0.045; x.fillStyle = "#fff"; for (let i = 0; i < 9; i++) { const t = i * 0.7 + 0.2; x.beginPath(); x.moveTo(wide / 2, wide / 2); x.arc(wide / 2, wide / 2, wide, t, t + 0.22); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }
  x.imageSmoothingQuality = "high"; x.shadowColor = "#0009"; x.shadowBlur = wide / 16; x.shadowOffsetY = wide / 29; x.drawImage(r.domElement, 0, 0, wide, wide);
  return c.toDataURL("image/webp", 0.88);
}
const only = new URLSearchParams(location.search).get("only")?.split(",");
window.shots = {};
for (const id of only ?? Object.keys(ITEMS)) { try { window.shots[id] = shoot(id); document.body.append(Object.assign(new Image(), { src: window.shots[id], title: id })); } catch (e) { console.error(id, e.message); } }
window.done = 1;
