import * as THREE from "three";
import { body, ease, fuse, halo, joint, lathe, mat, mesh, rockShape, type Rig } from "../kit";

const STONE = mat("#8f8a99", { flat: true, rough: 0.95 });
const DARK = mat("#6b6678", { flat: true, rough: 1 });
const MOSS = mat("#6f8a45", { flat: true, rough: 1 });
const HEATHER = mat("#b06aa0", { flat: true, rough: 1 });
const BRONZE = mat("#b0803a", { rough: 0.38, metal: 0.75 });
const GLOW = mat("#ffd58a", { glow: 3.2 });

export function buildOru(): Rig {
  const { root, inner } = body(0.92);
  let seed = 1;
  const rock = (parent: THREE.Object3D, w: number, h: number, d: number, x = 0, y = 0, z = 0, m: THREE.Material = STONE, detail = 1) =>
    mesh(rockShape(w, h, d, seed++ * 7, 0.26, detail), m, parent, x, y, z);
  const moss = (parent: THREE.Object3D, w: number, d: number, x: number, y: number, z: number) => rock(parent, w, 0.14, d, x, y, z, MOSS);

  const hips = joint(inner, 0, 1.3);
  rock(hips, 0.68, 0.36, 0.52, 0, 0.05, 0, DARK);

  const legs = [-1, 1].map((side) => {
    const hip = joint(hips, side * 0.5, -0.05);
    rock(hip, 0.36, 0.5, 0.4, 0, -0.32, 0);
    const knee = joint(hip, 0, -0.62);
    rock(knee, 0.42, 0.42, 0.46, 0, -0.18, 0.02, DARK);
    rock(knee, 0.48, 0.22, 0.62, side * 0.04, -0.52, 0.14);
    return { hip, knee };
  });

  const chest = joint(hips, 0, 0.22);
  rock(chest, 1.0, 1.0, 0.42, 0, 0.75, -0.5, DARK, 2);
  rock(chest, 0.72, 0.3, 0.56, 0, 0.05, 0.12);
  for (const side of [-1, 1]) {
    rock(chest, 0.34, 0.5, 0.52, side * 0.86, 0.42, 0.06);
    rock(chest, 0.36, 0.46, 0.5, side * 0.9, 1.02, 0.08);
    // glowing cracks on the ribs
    const crack = mesh(new THREE.BoxGeometry(0.035, 0.4, 0.03), GLOW, chest, side * 0.78, 0.66, 0.53);
    crack.rotation.z = side * 0.35;
  }
  rock(chest, 1.12, 0.32, 0.6, 0, 1.5, -0.02, STONE, 2);
  moss(chest, 0.5, 0.34, -0.45, 1.76, -0.05);

  // the bell
  const bell = joint(chest, 0, 1.3, 0.12);
  mesh(lathe([[0, 0], [0.13, 0], [0.24, -0.06], [0.29, -0.2], [0.32, -0.45], [0.39, -0.68], [0.52, -0.84], [0.55, -0.92], [0.49, -0.92], [0.36, -0.7], [0.28, -0.44], [0, -0.1]], 28), BRONZE, bell);
  for (const [y, r] of [[-0.24, 0.305], [-0.74, 0.44]]) {
    const band = mesh(new THREE.TorusGeometry(r, 0.022, 8, 32), BRONZE, bell, 0, y);
    band.rotation.x = Math.PI / 2;
  }
  const crackShape = new THREE.Shape([[0, 0], [0.05, -0.18], [0.0, -0.3], [0.07, -0.5], [-0.02, -0.34], [0.0, -0.2], [-0.04, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  const crack = mesh(new THREE.ShapeGeometry(crackShape), GLOW, bell, 0.06, -0.38, 0.45);
  crack.rotation.x = -0.24;
  const clapper = joint(bell, 0, -0.4);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45), DARK, clapper, 0, -0.2);
  mesh(new THREE.SphereGeometry(0.1, 12, 10), BRONZE, clapper, 0, -0.45);
  const shine = halo("#ffcf80", 1.25, 0.2);
  shine.position.set(0, -0.55, 0.5);
  bell.add(shine);

  const head = joint(chest, 0, 1.86, 0.3);
  rock(head, 0.4, 0.36, 0.42);
  rock(head, 0.44, 0.15, 0.24, 0, 0.13, 0.26, DARK);
  rock(head, 0.28, 0.16, 0.22, 0, -0.2, 0.24, DARK);
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.BoxGeometry(0.13, 0.05, 0.05), GLOW, head, side * 0.15, 0.0, 0.38);
    eye.rotation.z = side * 0.22;
  }
  moss(head, 0.34, 0.32, 0.05, 0.3, -0.05);
  for (let i = 0; i < 5; i++) rock(head, 0.05, 0.13, 0.05, -0.12 + i * 0.07, 0.42 + (i % 2) * 0.05, -0.05, HEATHER, 0);

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(chest, side * 1.2, 1.36);
    rock(shoulder, 0.56, 0.5, 0.56, side * 0.06, 0.08, 0, STONE, 2);
    if (side === 1) { moss(shoulder, 0.42, 0.4, 0.05, 0.5, 0); for (let i = 0; i < 4; i++) rock(shoulder, 0.06, 0.16, 0.06, -0.15 + i * 0.13, 0.62, 0.05 - (i % 2) * 0.14, HEATHER, 0); }
    rock(shoulder, 0.27, 0.42, 0.3, side * 0.1, -0.48, 0, DARK);
    const elbow = joint(shoulder, side * 0.14, -0.86);
    rock(elbow, 0.44, 0.58, 0.46, 0, -0.38, 0.04, STONE, 2);
    rock(elbow, 0.4, 0.34, 0.42, 0, -0.98, 0.08, DARK);
    const seam = mesh(new THREE.BoxGeometry(0.03, 0.36, 0.03), GLOW, elbow, side * 0.1, -0.35, 0.45);
    seam.rotation.z = 0.3 * side;
    return { shoulder, elbow };
  });

  fuse(root);
  let ring = 0, step = 0;
  return {
    root, height: 3.7,
    update(dt, p) {
      step += dt * p.moving * 6.2;
      const s = Math.sin(step), breathe = Math.sin(p.time * 1.5);
      legs.forEach(({ hip, knee }, i) => {
        const a = (i ? -s : s) * 0.62 * p.moving;
        hip.rotation.x = -a;
        knee.rotation.x = Math.max(0, a) * 0.9 + 0.08;
      });
      hips.position.y = 1.3 + Math.abs(Math.cos(step)) * 0.1 * p.moving + breathe * 0.015 - p.dead * 0.9;
      hips.rotation.z = s * 0.06 * p.moving;
      chest.rotation.set(0.07 + p.moving * 0.1 + breathe * 0.012, s * 0.1 * p.moving, 0);
      head.rotation.set(-0.05 - p.moving * 0.05, Math.sin(p.time * 0.6) * 0.16 * (1 - p.moving), 0);

      let left = s * 0.5 * p.moving + breathe * 0.03, right = -s * 0.5 * p.moving - breathe * 0.03;
      let bendL = -0.35, bendR = -0.35, spread = 0.12;
      if (p.swing >= 0) {
        // big overhead right hook
        const t = p.swing;
        right = t < 0.4 ? -2.5 * (t / 0.4) : -2.5 + 2.4 * Math.min(1, (t - 0.4) / 0.25);
        chest.rotation.y += t < 0.4 ? -0.45 * (t / 0.4) : -0.45 + 0.9 * Math.min(1, (t - 0.4) / 0.3);
        chest.rotation.x += t > 0.4 ? 0.22 : -0.1;
      }
      if (p.cast) {
        const t = Math.min(1, p.cast.t);
        const up = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5);
        if (p.cast.key === "q") { left = right = -1.35 * up; spread = 0.5; chest.rotation.x -= 0.2 * up; ring = 1; }
        if (p.cast.key === "w") { left = right = -1.15; bendL = bendR = -1.5; spread = -0.28; }
        if (p.cast.key === "e") { left = right = t < 0.55 ? -2.9 * (t / 0.55) : -2.9 + 2.6 * Math.min(1, (t - 0.55) / 0.2); chest.rotation.x += t > 0.55 ? 0.5 : -0.2; hips.position.y -= t > 0.6 ? 0.25 : 0; }
        if (p.cast.key === "r") { left = right = -0.5 * up; spread = 1.35 * up; chest.rotation.x -= 0.35 * up; head.rotation.x -= 0.45 * up; ring = 1.6; }
      }
      if (p.shield && !p.cast) { left = right = -1.05; bendL = bendR = -1.45; spread = -0.25; }
      arms[0].shoulder.rotation.set(left, 0, -spread);
      arms[1].shoulder.rotation.set(right, 0, spread);
      arms[0].elbow.rotation.x = bendL;
      arms[1].elbow.rotation.x = bendR;

      ring = ease(ring, 0, 1.6, dt);
      const swing = p.shield ? 0 : s * 0.12 * p.moving + Math.sin(p.time * 1.1) * 0.03 + Math.sin(p.time * 11) * ring * 0.42;
      bell.rotation.set(swing * 0.5, 0, swing);
      clapper.rotation.z = -swing * 1.8;
      shine.material.opacity = 0.2 + breathe * 0.05 + ring * 0.45;
      if (p.stunned) head.rotation.z = Math.sin(p.time * 8) * 0.18; else head.rotation.z = 0;
      inner.rotation.x = p.dead * 0.35;
      inner.scale.setScalar(0.92 * (1 - Math.max(0, p.dead - 0.6) * 1.6));
    },
  };
}
