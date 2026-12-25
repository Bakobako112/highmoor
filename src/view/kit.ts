import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const TEAM_COLOR = ["#62e6c8", "#ff9447"] as const;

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

export function rockShape(w: number, h: number, d: number, seed: number, rough = 0.26, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 - rough * noise(Math.round(x * 40) + seed, Math.round(y * 40), Math.round(z * 40));
    p.setXYZ(i, x * k * w, y * k * h, z * k * d);
  }
  g.computeVertexNormals();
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

export const ease = (current: number, target: number, speed: number, dt: number) => current + (target - current) * (1 - Math.exp(-speed * dt));

export type Pose = {
  time: number;
  moving: number;
  // 0 to 1 while hitting, -1 otherwise
  swing: number;
  cast: { key: string; t: number } | null;
  shield: boolean;
  stunned: boolean;
  dashing: boolean;
  // 0 alive, 1 gone
  dead: number;
  hp: number;
};
export type Rig = { root: THREE.Group; height: number; update: (dt: number, pose: Pose) => void };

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
