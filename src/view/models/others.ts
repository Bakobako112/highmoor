import * as THREE from "three";
import { body, fuse, halo, joint, lathe, mat, mesh, noise, TEAM_COLOR, type Rig } from "../kit";
import { boulder, flame, stone } from "../surface";

const IRON = mat("#26252a", { rough: 0.45, metal: 0.85 });

// little walking lanterns
export function buildLantern(team: 0 | 1, thrower: boolean): Rig {
  const { root, inner } = body(thrower ? 1.0 : 1.15);
  const color = TEAM_COLOR[team];
  const top = joint(inner, 0, 0.6);
  mesh(lathe([[0, 0.5], [0.03, 0.49], [0.05, 0.42], [0.1, 0.38], [0.26, 0.28], [0.3, 0.24], [0.28, 0.225], [0.2, 0.23], [0, 0.23]], 28), IRON, top, 0, thrower ? 0.06 : 0);
  mesh(lathe([[0, -0.27], [0.2, -0.27], [0.26, -0.24], [0.27, -0.21], [0.22, -0.2], [0, -0.2]], 28), IRON, top);
  mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 20), IRON, top, 0, thrower ? 0.62 : 0.56);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; const bar = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.46, 6), IRON, top, Math.sin(a) * 0.235, 0.01, Math.cos(a) * 0.235); bar.rotation.set(Math.cos(a) * -0.06, 0, Math.sin(a) * 0.06); }
  const glass = mesh(lathe([[0.17, -0.2], [0.215, -0.08], [0.215, 0.06], [0.17, 0.23]], 28), new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, transparent: true, opacity: 0.28, emissive: color, emissiveIntensity: 0.5, side: THREE.DoubleSide, depthWrite: false }), top);
  glass.castShadow = false;
  glass.userData.keep = true;
  const fire = flame(color, 0.32, 0.42);
  fire.position.y = -0.19;
  top.add(fire);
  const shine = halo(color, 1.5, 0.3);
  top.add(shine);
  const feet = [-1, 1].map((side) => {
    const hip = joint(inner, side * 0.12, 0.35);
    mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.3, 8), IRON, hip, 0, -0.14);
    mesh(new THREE.SphereGeometry(0.06, 16, 10), IRON, hip, 0, -0.31, 0.04).scale.set(0.9, 0.5, 1.6);
    return hip;
  });
  fuse(root);
  let step = Math.random() * 6;
  return {
    root, height: 1.45,
    update(dt, p) {
      step += dt * p.moving * 11;
      const s = Math.sin(step);
      feet[0].rotation.x = s * 0.7 * p.moving;
      feet[1].rotation.x = -s * 0.7 * p.moving;
      top.rotation.z = Math.cos(step) * 0.12 * p.moving;
      top.position.y = 0.6 + Math.abs(s) * 0.05 * p.moving;
      const hop = p.swing >= 0 ? Math.sin(Math.min(1, p.swing * 1.6) * Math.PI) : 0;
      top.rotation.x = hop * 0.6;
      inner.position.y = hop * 0.12 - p.dead * 0.3;
      inner.rotation.x = p.dead * 1.3;
      fire.visible = p.dead === 0;
      shine.material.opacity = 0.3 * (1 - p.dead);
    },
  };
}

export function buildWatchfire(team: 0 | 1): Rig {
  const { root, inner } = body();
  const pale = stone({ color: "#bdb7b4", moss: 0.9, scale: 0.4 }), dark = stone({ color: "#827d7e", moss: 0.6, scale: 0.46 });
  for (let ring = 0; ring < 9; ring++) {
    const count = 9 - Math.floor(ring * 0.55), r = 1.42 - ring * 0.1;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.37, size = 0.92 + noise(i, ring, team) * 0.3;
      const m = mesh(boulder(0.52 * size, 0.27 * size, 0.42 * size, (ring * 9 + i) % 14 + 60, 6), (i + ring) % 3 ? pale : dark, inner, Math.sin(a) * r * 0.76, 0.2 + ring * 0.385, Math.cos(a) * r * 0.76);
      m.rotation.set(noise(i, ring, 5) * 0.2 - 0.1, a + noise(i, ring, 6) * 0.5, noise(i, ring, 7) * 0.2 - 0.1);
    }
  }
  const basket = joint(inner, 0, 3.62);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, bar = new THREE.CatmullRomCurve3([[0.34, -0.12], [0.5, 0.08], [0.62, 0.42], [0.74, 0.84]].map(([r, y]) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)));
    mesh(new THREE.TubeGeometry(bar, 12, 0.026, 7), IRON, basket);
  }
  for (const [y, r] of [[0.04, 0.48], [0.42, 0.63], [0.8, 0.735]]) mesh(new THREE.TorusGeometry(r, 0.03, 8, 40).rotateX(Math.PI / 2), IRON, basket, 0, y);
  const char = mat("#1c1512", { rough: 1 });
  for (let i = 0; i < 8; i++) { const log = mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.0, 9), char, basket, Math.sin(i * 2.4) * 0.2, 0.38, Math.cos(i * 2.4) * 0.2); log.rotation.set(Math.cos(i * 2.4) * 0.5, i, Math.sin(i * 1.9) * 0.55); }
  fuse(root);

  const flames = Array.from({ length: 7 }, (_, i) => {
    const f = flame(TEAM_COLOR[team], 1.5, 2.9, i * 7.3);
    f.position.set(Math.sin(i * 2.4) * 0.26, 0.12, Math.cos(i * 2.4) * 0.26);
    basket.add(f);
    return f;
  });
  const shine = halo(TEAM_COLOR[team], 7, 0.3);
  shine.position.y = 1.1;
  basket.add(shine);
  const lamp = new THREE.PointLight(TEAM_COLOR[team], 110, 26, 1.7);
  lamp.position.y = 1.5;
  basket.add(lamp);

  return {
    root, height: 6,
    update(_dt, p) {
      // the fire is the health bar
      const size = p.dead > 0 ? Math.max(0, 1 - p.dead * 1.4) : 0.4 + p.hp * 0.65;
      flames.forEach((f, i) => f.scale.set(1.5 * size * (0.8 + noise(i, 4) * 0.4), 2.9 * size * (0.7 + noise(i, 5) * 0.55) + 0.001, 1));
      shine.material.opacity = 0.3 * size + Math.sin(p.time * 9) * 0.02;
      lamp.intensity = 110 * size * (0.9 + Math.sin(p.time * 13) * 0.05 + Math.sin(p.time * 23) * 0.05);
    },
  };
}
