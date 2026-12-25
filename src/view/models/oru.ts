import * as THREE from "three";
import { body, ease, fuse, halo, joint, lathe, mat, mesh, type Rig } from "../kit";
import { boulder, stone } from "../surface";

export function buildOru(): Rig {
  const ROCK = stone({ color: "#bdb9b8", scale: 0.62, moss: 0.62, bump: 2.1 }), DEEP = stone({ color: "#827e80", scale: 0.72, moss: 0.3, bump: 2.1 });
  const BRONZE = stone({ color: "#b8803c", metal: 1, rough: 0.34, amount: 0.35, bump: 0.22, patina: 0.8, scale: 0.6 });
  const EMBER = mat("#ffb45a", { glow: 7 }), SOCKET = mat("#0b0908", { rough: 1 });
  const { root, inner } = body(0.94);
  let seed = 3;
  const rock = (parent: THREE.Object3D, w: number, h: number, d: number, x = 0, y = 0, z = 0, m: THREE.Material = ROCK, detail = 8) => {
    const r = mesh(boulder(w * 1.12, h * 1.12, d * 1.12, seed++, detail), m, parent, x, y, z);
    r.rotation.set((seed % 5) * 0.09 - 0.18, (seed % 7) * 0.12 - 0.36, (seed % 3) * 0.1 - 0.1);
    return r;
  };

  const hips = joint(inner, 0, 1.3);
  rock(hips, 0.66, 0.4, 0.52, 0, 0.02, 0, DEEP);
  rock(hips, 0.4, 0.34, 0.4, -0.36, 0.0, 0.12); rock(hips, 0.4, 0.34, 0.4, 0.36, -0.02, 0.1);

  const legs = [-1, 1].map((side) => {
    const hip = joint(hips, side * 0.5, -0.05);
    rock(hip, 0.38, 0.52, 0.42, 0, -0.3, 0);
    rock(hip, 0.22, 0.26, 0.2, side * 0.24, -0.16, 0.18, DEEP, 6);
    const knee = joint(hip, 0, -0.62);
    rock(knee, 0.3, 0.26, 0.3, 0, 0.0, 0.16, ROCK, 6);
    rock(knee, 0.42, 0.44, 0.44, 0, -0.24, 0.0, DEEP);
    rock(knee, 0.46, 0.22, 0.54, side * 0.03, -0.52, 0.1);
    for (const x of [-0.24, 0, 0.24]) rock(knee, 0.16, 0.15, 0.24, x + side * 0.03, -0.56, 0.5, DEEP, 5);
    return { hip, knee };
  });

  const chest = joint(hips, 0, 0.22);
  // a hollow where the heart would be
  rock(chest, 1.02, 1.0, 0.44, 0, 0.72, -0.52, DEEP, 9);
  rock(chest, 0.62, 0.5, 0.34, -0.42, 1.12, -0.62); rock(chest, 0.6, 0.46, 0.34, 0.46, 1.0, -0.66);
  rock(chest, 0.7, 0.3, 0.52, 0, 0.02, 0.1);
  for (const side of [-1, 1]) {
    rock(chest, 0.34, 0.46, 0.5, side * 0.84, 0.36, 0.04);
    rock(chest, 0.38, 0.44, 0.5, side * 0.88, 0.98, 0.06);
    rock(chest, 0.2, 0.4, 0.2, side * 0.66, 0.66, 0.36, DEEP, 6);
    rock(chest, 0.4, 0.26, 0.42, side * 0.52, 1.46, 0.1);
  }
  rock(chest, 0.86, 0.28, 0.5, 0, 1.5, -0.14, ROCK, 9);
  const cave = new THREE.PointLight("#ff9a45", 5, 3.4, 1.8);
  cave.position.set(0, 0.62, 0.55);
  chest.add(cave);

  // the bell
  const bell = joint(chest, 0, 1.28, 0.14);
  mesh(lathe([[0, 0.02], [0.1, 0.02], [0.17, 0.0], [0.235, -0.05], [0.265, -0.13], [0.283, -0.26], [0.3, -0.4], [0.33, -0.54], [0.38, -0.67], [0.445, -0.77], [0.5, -0.84], [0.535, -0.9], [0.54, -0.935], [0.52, -0.95], [0.48, -0.93], [0.4, -0.78], [0.31, -0.55], [0.265, -0.3], [0.2, -0.08], [0, -0.06]], 72), BRONZE, bell);
  for (const [y, r, t] of [[-0.1, 0.262, 0.012], [-0.135, 0.272, 0.008], [-0.6, 0.355, 0.012], [-0.64, 0.372, 0.009], [-0.8, 0.472, 0.014]]) mesh(new THREE.TorusGeometry(r, t, 10, 72).rotateX(Math.PI / 2), BRONZE, bell, 0, y);
  const loop = mesh(new THREE.TorusGeometry(0.09, 0.034, 12, 28), BRONZE, bell, 0, 0.08);
  loop.rotation.y = Math.PI / 2;
  // the crack follows the curve of the bell
  const outer = (y: number) => THREE.MathUtils.lerp(0.29, 0.51, THREE.MathUtils.clamp((-y - 0.3) / 0.56, 0, 1) ** 1.6);
  const path = [[0.1, -0.24], [0.04, -0.33], [0.09, -0.4], [0.01, -0.5], [0.07, -0.58], [-0.01, -0.68], [0.05, -0.78], [0.02, -0.92]].map(([a, y]) => new THREE.Vector3(Math.sin(a) * (outer(y) + 0.004), y, Math.cos(a) * (outer(y) + 0.004)));
  const crack = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, "catmullrom", 0.1), 60, 0.011, 6), EMBER, bell);
  crack.castShadow = false;
  const clapper = joint(bell, 0, -0.3);
  mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.56, 12), BRONZE, clapper, 0, -0.26);
  mesh(new THREE.SphereGeometry(0.095, 24, 18), BRONZE, clapper, 0, -0.58);
  const shine = halo("#ffb45a", 1.1, 0.1);
  shine.position.set(0, -0.55, 0.5);
  bell.add(shine);

  const head = joint(chest, 0, 1.96, 0.28);
  rock(head, 0.37, 0.38, 0.38, 0, 0.04, -0.08, ROCK, 9);
  rock(head, 0.24, 0.17, 0.2, 0, -0.2, 0.17, DEEP, 7);
  rock(head, 0.085, 0.15, 0.1, 0, -0.01, 0.31, ROCK, 5);
  for (const side of [-1, 1]) {
    // one heavy brow stone over each eye
    const brow = mesh(boulder(0.21, 0.085, 0.16, side > 0 ? 71 : 74, 6), ROCK, head, side * 0.165, 0.155, 0.25);
    brow.rotation.set(0.15, side * 0.3, side * 0.3);
    rock(head, 0.12, 0.13, 0.12, side * 0.25, -0.12, 0.17, ROCK, 5);
    mesh(new THREE.SphereGeometry(0.085, 18, 12), SOCKET, head, side * 0.15, 0.055, 0.262).scale.set(1.15, 0.75, 0.7);
    const eye = mesh(new THREE.SphereGeometry(0.031, 16, 12), EMBER, head, side * 0.15, 0.05, 0.318);
    eye.scale.set(1.5, 0.8, 0.8);
    eye.castShadow = false;
  }

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(chest, side * 1.2, 1.32);
    rock(shoulder, 0.56, 0.5, 0.56, side * 0.05, 0.08, 0, ROCK, 9);
    rock(shoulder, 0.3, 0.24, 0.3, side * 0.32, 0.32, -0.12, DEEP, 6);
    rock(shoulder, 0.28, 0.44, 0.3, side * 0.1, -0.5, 0, DEEP);
    const elbow = joint(shoulder, side * 0.14, -0.86);
    rock(elbow, 0.26, 0.24, 0.26, 0, 0.02, -0.08, ROCK, 6);
    rock(elbow, 0.42, 0.56, 0.44, 0, -0.4, 0.03, ROCK, 9);
    rock(elbow, 0.34, 0.28, 0.32, 0, -0.96, 0.05, DEEP);
    for (let i = 0; i < 4; i++) { rock(elbow, 0.12, 0.17, 0.14, side * (-0.2 + i * 0.13), -1.18, 0.12 - Math.abs(i - 1.5) * 0.05, ROCK, 5); rock(elbow, 0.1, 0.13, 0.12, side * (-0.2 + i * 0.13), -1.34, 0.2, DEEP, 4); }
    rock(elbow, 0.12, 0.2, 0.13, side * -0.34, -1.06, 0.16, ROCK, 5);
    return { shoulder, elbow };
  });

  fuse(root);
  let ring = 0, step = 0;
  return {
    root, height: 3.75,
    update(dt, p) {
      step += dt * p.moving * 5.6;
      const s = Math.sin(step), breathe = Math.sin(p.time * 1.5);
      legs.forEach(({ hip, knee }, i) => {
        const a = (i ? -s : s) * 0.55 * p.moving, lift = Math.max(0, i ? -Math.cos(step) : Math.cos(step)) * p.moving;
        hip.rotation.x = -a - lift * 0.22;
        knee.rotation.x = lift * 0.75 + 0.06;
      });
      // heavy steps: drops onto each foot
      hips.position.y = 1.3 + (Math.abs(Math.cos(step)) ** 1.6 * 0.13 - 0.05) * p.moving + breathe * 0.012 - p.dead * 0.9;
      hips.rotation.set(0, s * 0.12 * p.moving, Math.cos(step) * 0.05 * p.moving);
      chest.rotation.set(0.07 + p.moving * 0.12 + breathe * 0.012, -s * 0.2 * p.moving, -Math.cos(step) * 0.06 * p.moving);
      head.rotation.set(-0.05 - p.moving * 0.06, Math.sin(p.time * 0.6) * 0.16 * (1 - p.moving) + s * 0.08 * p.moving, 0);

      let left = s * 0.45 * p.moving + breathe * 0.03, right = -s * 0.45 * p.moving - breathe * 0.03;
      let bendL = -0.38, bendR = -0.38, spread = 0.12;
      if (p.swing >= 0) {
        const back = THREE.MathUtils.smoothstep(p.swing, 0, 0.36), go = THREE.MathUtils.smoothstep(p.swing, 0.38, 0.55), end = THREE.MathUtils.smoothstep(p.swing, 0.72, 1);
        right = THREE.MathUtils.lerp(right, -2.6 * back + 2.35 * go, 1 - end);
        bendR = -0.38 - 0.7 * back * (1 - go);
        chest.rotation.y += (-0.5 * back + 1.0 * go) * (1 - end);
        chest.rotation.x += (-0.12 * back + 0.42 * go) * (1 - end);
      }
      if (p.cast) {
        const t = Math.min(1, p.cast.t), end = THREE.MathUtils.smoothstep(t, 0.78, 1), up = THREE.MathUtils.smoothstep(t, 0, 0.4) * (1 - end);
        if (p.cast.key === "q") { left = right = -1.3 * up; spread = 0.12 + 0.5 * up; chest.rotation.x -= 0.24 * up; ring = 1; }
        if (p.cast.key === "w") { left = right = -1.15 * (1 - end) - 0.1; bendL = bendR = -1.5; spread = -0.28; }
        if (p.cast.key === "e") { const down = THREE.MathUtils.smoothstep(t, 0.5, 0.64); left = right = (-2.9 * THREE.MathUtils.smoothstep(t, 0, 0.45) + 2.5 * down) * (1 - end); chest.rotation.x += (-0.2 + down * 0.8) * (1 - end); hips.position.y -= down * 0.3 * (1 - end); }
        if (p.cast.key === "r") { left = right = -0.5 * up; spread = 0.12 + 1.3 * up; chest.rotation.x -= 0.36 * up; head.rotation.x -= 0.45 * up; ring = 1.6; }
      }
      if (p.shield && !p.cast) { left = right = -1.05; bendL = bendR = -1.45; spread = -0.25; }
      arms[0].shoulder.rotation.set(left, 0, -spread);
      arms[1].shoulder.rotation.set(right, 0, spread);
      arms[0].elbow.rotation.x = bendL;
      arms[1].elbow.rotation.x = bendR;

      ring = ease(ring, 0, 1.6, dt);
      const swing = p.shield ? 0 : s * 0.1 * p.moving + Math.sin(p.time * 1.1) * 0.025 + Math.sin(p.time * 11) * ring * 0.38;
      bell.rotation.set(swing * 0.5, 0, swing);
      clapper.rotation.z = -swing * 1.8;
      const pulse = 0.85 + breathe * 0.12 + ring * 1.6;
      shine.material.opacity = 0.09 * pulse;
      cave.intensity = 5 * pulse * (1 - p.dead);
      head.rotation.z = p.stunned ? Math.sin(p.time * 8) * 0.18 : 0;
      inner.rotation.x = p.dead * 0.35;
      inner.position.y = -Math.max(0, p.dead - 0.55) * 5;
    },
  };
}
