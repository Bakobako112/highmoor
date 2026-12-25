import * as THREE from "three";
import { body, fuse, halo, joint, light, mat, mesh, noise, rockShape, TEAM_COLOR, type Rig } from "../kit";

const IRON = mat("#3b3842", { rough: 0.5, metal: 0.6 });

// little walking lanterns
export function buildLantern(team: 0 | 1, thrower: boolean): Rig {
  const { root, inner } = body(thrower ? 0.95 : 1.1);
  const color = TEAM_COLOR[team];
  const top = joint(inner, 0, 0.62);
  mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.46, 6), mat(color, { glow: 0.95, rough: 0.3 }), top).castShadow = false;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), IRON, top, Math.sin(a) * 0.265, 0, Math.cos(a) * 0.265);
  }
  mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 6), IRON, top, 0, -0.25);
  mesh(new THREE.ConeGeometry(thrower ? 0.4 : 0.35, thrower ? 0.42 : 0.26, 6), IRON, top, 0, thrower ? 0.43 : 0.36);
  mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 14), IRON, top, 0, thrower ? 0.7 : 0.54);
  for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(0.04, 8, 6), mat("#1d1a22"), top, side * 0.09, 0.03, 0.245);
  const shine = halo(color, 1.7, 0.4);
  top.add(shine);
  const feet = [-1, 1].map((side) => {
    const hip = joint(inner, side * 0.13, 0.36);
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3), IRON, hip, 0, -0.15);
    mesh(new THREE.SphereGeometry(0.075, 8, 6), IRON, hip, 0, -0.3, 0.04).scale.set(1, 0.6, 1.5);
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
      top.rotation.z = Math.cos(step) * 0.13 * p.moving;
      top.position.y = 0.62 + Math.abs(s) * 0.05 * p.moving;
      const hop = p.swing >= 0 ? Math.sin(Math.min(1, p.swing * 1.6) * Math.PI) : 0;
      top.rotation.x = hop * 0.6;
      inner.position.z = hop * 0;
      inner.position.y = hop * 0.12;
      shine.material.opacity = 0.4 * (1 - p.dead);
      inner.scale.setScalar((thrower ? 0.95 : 1.1) * (1 - p.dead));
    },
  };
}

export function buildWatchfire(team: 0 | 1): Rig {
  const { root, inner } = body();
  const stone = mat("#716b7c", { flat: true, rough: 1 }), dark = mat("#544f60", { flat: true, rough: 1 });
  for (let ring = 0; ring < 6; ring++) {
    const count = 8 - ring, r = 1.55 - ring * 0.17;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.4;
      const m = mesh(rockShape(0.58, 0.42, 0.5, ring * 20 + i + team * 99), (i + ring) % 3 ? stone : dark, inner, Math.sin(a) * r * 0.75, 0.3 + ring * 0.56, Math.cos(a) * r * 0.75);
      m.rotation.y = a;
    }
  }
  const basket = joint(inner, 0, 3.75);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bar = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9), IRON, basket, Math.sin(a) * 0.6, 0.35, Math.cos(a) * 0.6);
    bar.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
  }
  for (const [y, r] of [[0, 0.5], [0.72, 0.76]]) mesh(new THREE.TorusGeometry(r, 0.045, 8, 28), IRON, basket, 0, y).rotation.x = Math.PI / 2;

  const flames = Array.from({ length: 9 }, (_, i) => {
    const m = mesh(new THREE.ConeGeometry(0.3 + noise(i, 2) * 0.18, 1.5 + noise(i, 5), 7, 1, true), light(i % 3 === 0 ? "#fff3d0" : TEAM_COLOR[team], i % 3 === 0 ? 0.5 : 0.42), basket);
    m.castShadow = m.receiveShadow = false;
    m.userData.keep = true;
    return m;
  });
  const shine = halo(TEAM_COLOR[team], 8, 0.55);
  shine.position.y = 1.1;
  basket.add(shine);
  fuse(root);
  const lamp = new THREE.PointLight(TEAM_COLOR[team], 60, 22, 1.7);
  lamp.position.y = 1.4;
  basket.add(lamp);

  return {
    root, height: 6,
    update(_dt, p) {
      // the fire is the health bar
      const size = p.dead > 0 ? Math.max(0, 1 - p.dead * 1.4) : 0.45 + p.hp * 0.65;
      flames.forEach((f, i) => {
        const w = Math.sin(p.time * (5 + (i % 4)) + i * 1.7);
        f.scale.set(size, size * (0.85 + w * 0.22), size);
        f.position.set(Math.sin(i * 2.4) * 0.26, 0.75 * size + 0.1, Math.cos(i * 2.4) * 0.26);
        f.rotation.set(w * 0.09, i + p.time * 0.6, Math.cos(p.time * 4 + i) * 0.09);
      });
      shine.material.opacity = 0.5 * size + Math.sin(p.time * 9) * 0.03;
      lamp.intensity = 60 * size * (0.92 + Math.sin(p.time * 13) * 0.06);
    },
  };
}
