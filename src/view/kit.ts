import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const TEAM_COLOR = ["#35e2c4", "#ff5a4e"] as const;

export function noise(x: number, y: number, z = 0) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export function smoothNoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = noise(xi, yi), b = noise(xi + 1, yi), c = noise(xi, yi + 1), d = noise(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, o: { flat?: boolean; rough?: number; metal?: number; glow?: number; double?: boolean } = {}) {
  const key = JSON.stringify([color, o]);
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, flatShading: o.flat ?? false, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0,
      side: o.double ? THREE.DoubleSide : THREE.FrontSide,
      ...(o.glow && { emissive: new THREE.Color(color), emissiveIntensity: o.glow }),
    });
    mats.set(key, m);
  }
  return m;
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent?: THREE.Object3D, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}

export function joint(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export const lathe = (points: [number, number][], segments = 20, start = 0, length = Math.PI * 2) =>
  new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments, start, length);

export const capsule = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 4, 12);

let glowTexture: THREE.Texture | null = null;
export function glow() {
  if (glowTexture) return glowTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return (glowTexture = new THREE.CanvasTexture(c));
}

export const light = (color: string, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

export function halo(color: string, size: number, opacity = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}

/** A star with real edges, so it catches the light. */
export function starShape(points = 5, inner = 0.45, thick = 0.32) {
  const at: number[] = [], rim = Array.from({ length: points * 2 }, (_, k) => { const a = (k / points / 2) * Math.PI * 2, r = k % 2 ? inner : 1; return [Math.sin(a) * r, Math.cos(a) * r, 0]; });
  for (let k = 0; k < rim.length; k++) { const a = rim[k], b = rim[(k + 1) % rim.length]; at.push(0, 0, thick, ...b, ...a, 0, 0, -thick, ...a, ...b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}

/** A crescent lying in the xy plane, the round side towards +x. */
export function crescentShape(thick = 0.1) {
  const tip = 1.98, inner = new THREE.Vector2(-0.52, 0), x = Math.cos(tip), y = Math.sin(tip), r = Math.hypot(x - inner.x, y), a = Math.atan2(y, x - inner.x);
  const s = new THREE.Shape();
  s.absarc(0, 0, 1, -tip, tip, false);
  s.absarc(inner.x, 0, r, a, -a, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.6, bevelSize: 0.035, bevelSegments: 3, curveSegments: 40 });
  return g.translate(0, 0, -thick / 2);
}

export const ease = (current: number, target: number, speed: number, dt: number) => current + (target - current) * (1 - Math.exp(-speed * dt));

export type Pose = {
  time: number;
  moving: number;
  // 0 to 1 while hitting, -1 otherwise
  swing: number;
  cast: { key: string; t: number; mode?: "solar" | "lunar" | "both" } | null;
  // Zella: which hand is awake
  phase?: "solar" | "lunar" | "both";
  shield: boolean;
  stunned: boolean;
  dashing: boolean;
  // 0 alive, 1 gone
  dead: number;
  hp: number;
  // Mimi: her cannon runs wild, and she is dreaming
  wild?: boolean;
  dream?: boolean;
  // Marten: low in the dark, up on a stone, or all over somebody
  stalk?: boolean;
  cling?: boolean;
  flurry?: boolean;
  // Tayra: head down and running, both horns ready, and the void has her
  charge?: boolean;
  horns?: boolean;
  titan?: boolean;
  // champion screen: look at the camera
  portrait?: boolean;
};
export type Rig = {
  root: THREE.Group;
  height: number;
  update: (dt: number, pose: Pose) => void;
  // 1 solid, 0 gone
  fade?: (solid: number) => void;
  // turns this copy into a dark shadow, for good
  shade?: () => void;
};

// joins parts that never move on their own, far fewer draw calls. set userData.keep to leave one out
export function fuse(root: THREE.Object3D) {
  root.traverse((group) => {
    const byMaterial = new Map<string, THREE.Mesh[]>();
    for (const c of group.children) {
      if (!(c instanceof THREE.Mesh) || c.children.length || c.userData.keep || Array.isArray(c.material)) continue;
      const key = `${c.material.uuid}${c.castShadow}`;
      byMaterial.set(key, [...(byMaterial.get(key) ?? []), c]);
    }
    for (const parts of byMaterial.values()) {
      if (parts.length < 2) continue;
      const merged = mergeGeometries(parts.map((m) => {
        m.updateMatrix();
        const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
        for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
        return g;
      }));
      const one = new THREE.Mesh(merged, parts[0].material);
      one.castShadow = parts[0].castShadow;
      one.receiveShadow = parts[0].receiveShadow;
      for (const m of parts) { group.remove(m); m.geometry.dispose(); }
      group.add(one);
    }
  });
}

// models are built facing +z, the game thinks +x is forward
export function body(scale = 1) {
  const root = new THREE.Group();
  const inner = joint(root);
  inner.rotation.y = Math.PI / 2;
  inner.scale.setScalar(scale);
  return { root, inner };
}
