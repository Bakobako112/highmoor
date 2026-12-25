import * as THREE from "three";
import { body, capsule, fuse, halo, joint, lathe, mat, mesh, type Rig } from "../kit";

const COAT = mat("#e0a32e", { rough: 0.62, double: true });
const LINING = mat("#8a5a1c", { rough: 0.9, double: true });
const SHIRT = mat("#e9dfcd", { rough: 0.95 });
const TROUSERS = mat("#34303f", { rough: 0.95 });
const LEATHER = mat("#5b3626", { rough: 0.6 });
const SKIN = mat("#d9a07c", { rough: 0.7 });
const HAIR = mat("#a8431f", { rough: 0.55 });
const SCARF = mat("#8c2f45", { rough: 1 });
const IRON = mat("#3a3a44", { rough: 0.45, metal: 0.7 });
const WHITE = mat("#f7f1e6", { rough: 0.4 });
const PUPIL = mat("#22303a", { rough: 0.3 });
const FLAME = mat("#ffb648", { glow: 4 });

export function buildMaren(): Rig {
  const { root, inner } = body(1.32);
  const hips = joint(inner, 0, 0.98);
  mesh(new THREE.SphereGeometry(0.165, 18, 12), TROUSERS, hips).scale.set(1.05, 0.75, 0.8);

  const legs = [-1, 1].map((side) => {
    const hip = joint(hips, side * 0.095, -0.04);
    mesh(capsule(0.088, 0.3), TROUSERS, hip, 0, -0.22);
    const knee = joint(hip, 0, -0.45);
    mesh(lathe([[0, 0.05], [0.082, 0.04], [0.092, -0.08], [0.074, -0.3], [0.078, -0.4], [0, -0.4]], 14), LEATHER, knee);
    const cuff = mesh(new THREE.TorusGeometry(0.086, 0.018, 8, 18), LEATHER, knee, 0, 0.03);
    cuff.rotation.x = Math.PI / 2;
    const foot = mesh(capsule(0.066, 0.13), LEATHER, knee, 0, -0.425, 0.06);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1, 1, 0.8);
    return { hip, knee };
  });

  const spine = joint(hips, 0, 0.06);
  mesh(lathe([[0, 0], [0.14, 0], [0.12, 0.12], [0.155, 0.3], [0.165, 0.4], [0.13, 0.49], [0.06, 0.52], [0, 0.52]], 24), SHIRT, spine).scale.z = 0.74;
  const gap = 0.5;
  const coat = mesh(lathe([[0.15, 0], [0.132, 0.12], [0.172, 0.3], [0.182, 0.42], [0.13, 0.51], [0.09, 0.53]], 30, gap / 2, Math.PI * 2 - gap), COAT, spine);
  coat.scale.z = 0.78;
  // skirt of the coat, open at the front
  const skirt = joint(spine, 0, 0.02);
  const tail = lathe([[0.155, 0.02], [0.2, -0.16], [0.27, -0.36], [0.345, -0.58]], 30, gap * 0.8, Math.PI * 2 - gap * 1.6);
  mesh(tail, COAT, skirt).scale.z = 0.86;
  mesh(tail, LINING, skirt).scale.set(0.97, 1, 0.83);
  const belt = mesh(new THREE.TorusGeometry(0.158, 0.022, 8, 28), LEATHER, spine, 0, 0.02);
  belt.rotation.x = Math.PI / 2;
  belt.scale.y = 0.8;
  mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), mat("#d9b45a", { metal: 0.8, rough: 0.35 }), spine, 0, 0.02, 0.135);
  for (const x of [-0.12, 0.13]) {
    const flask = mesh(new THREE.SphereGeometry(0.045, 12, 10), mat("#ff9d3c", { glow: 1.1, rough: 0.2 }), spine, x, -0.06, 0.12);
    mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.05, 8), LEATHER, flask, 0, 0.055);
  }
  const wrap = mesh(new THREE.TorusGeometry(0.098, 0.05, 10, 24), SCARF, spine, 0, 0.53, 0.005);
  wrap.rotation.x = Math.PI / 2 - 0.12;
  const scarfTail = joint(spine, 0.06, 0.52, -0.1);
  const cloth = mesh(new THREE.BoxGeometry(0.1, 0.42, 0.018), SCARF, scarfTail, 0, -0.2);

  const head = joint(spine, 0, 0.62);
  mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.12, 12), SKIN, head, 0, -0.03);
  const skull = mesh(new THREE.SphereGeometry(0.135, 28, 22), SKIN, head, 0, 0.15);
  skull.scale.set(0.9, 1.04, 0.95);
  // one smooth jaw, narrow at the chin
  mesh(lathe([[0, -0.018], [0.026, -0.014], [0.062, 0.02], [0.094, 0.07], [0.112, 0.13], [0.1, 0.17]], 24), SKIN, head, 0, 0.022, 0.012).scale.z = 0.98;
  mesh(new THREE.SphereGeometry(0.014, 12, 10), SKIN, head, 0, 0.113, 0.13).scale.set(0.85, 0.75, 1.1);
  const bridge = mesh(capsule(0.0085, 0.036), SKIN, head, 0, 0.137, 0.121);
  bridge.rotation.x = -0.24;
  mesh(new THREE.SphereGeometry(0.02, 14, 8), mat("#b5524f", { rough: 0.5 }), head, 0, 0.074, 0.107).scale.set(1.15, 0.32, 0.6);
  const lids = [-1, 1].map((side) => {
    mesh(new THREE.SphereGeometry(0.025, 16, 12), WHITE, head, side * 0.047, 0.15, 0.104).scale.set(1.15, 0.82, 0.7);
    mesh(new THREE.SphereGeometry(0.0155, 12, 10), mat("#4f7f6a", { rough: 0.25 }), head, side * 0.046, 0.15, 0.1145).scale.set(1, 1, 0.6);
    mesh(new THREE.SphereGeometry(0.008, 10, 8), PUPIL, head, side * 0.0455, 0.15, 0.1215);
    const lash = mesh(new THREE.TorusGeometry(0.026, 0.0035, 6, 14, Math.PI), PUPIL, head, side * 0.047, 0.151, 0.112);
    lash.scale.y = 0.72;
    const brow = mesh(capsule(0.0045, 0.036), HAIR, head, side * 0.049, 0.187, 0.118);
    brow.rotation.z = Math.PI / 2 - side * 0.14;
    mesh(new THREE.SphereGeometry(0.02, 10, 8), SKIN, head, side * 0.12, 0.13, -0.005).scale.set(0.45, 1, 0.75);
    const lid = mesh(new THREE.SphereGeometry(0.0265, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), SKIN, head, side * 0.047, 0.15, 0.104);
    lid.scale.set(1.15, 0.84, 0.74);
    return lid;
  });
  // hair: parted at the side, tucked behind the ears, one long braid over the shoulder
  const cap = mesh(new THREE.SphereGeometry(0.151, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.6), HAIR, head, 0, 0.163, -0.02);
  cap.rotation.x = -0.5;
  for (const [x, y, z, r, sx, sy, rz] of [[-0.058, 0.263, 0.074, 0.056, 1.55, 0.62, 0.5], [0.045, 0.27, 0.078, 0.046, 1.35, 0.6, -0.42], [-0.119, 0.18, 0.048, 0.034, 0.7, 2.1, 0.1], [0.12, 0.185, 0.044, 0.031, 0.7, 1.9, -0.1], [-0.112, 0.1, 0.03, 0.022, 0.8, 2.2, -0.12], [0.115, 0.11, 0.026, 0.02, 0.8, 2, 0.12]]) {
    const lock = mesh(new THREE.SphereGeometry(r, 16, 12), HAIR, head, x, y, z);
    lock.scale.set(sx, sy, 0.8);
    lock.rotation.z = rz;
  }
  mesh(new THREE.SphereGeometry(0.075, 16, 12), HAIR, head, -0.05, 0.06, -0.09).scale.set(1.2, 1, 0.8);
  const braid: THREE.Group[] = [];
  let link = joint(spine, -0.115, 0.555, 0.045);
  for (let i = 0; i < 7; i++) {
    mesh(new THREE.SphereGeometry(0.043 - i * 0.0035, 12, 9), i === 6 ? SCARF : HAIR, link).scale.set(1.05, 1.1, 0.85);
    braid.push(link);
    link = joint(link, i ? 0.003 : -0.01, -0.062, i ? 0.004 : 0.075);
  }

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(spine, side * 0.182, 0.435);
    mesh(new THREE.SphereGeometry(0.07, 16, 12), COAT, shoulder);
    mesh(capsule(0.056, 0.2), COAT, shoulder, side * 0.012, -0.14);
    const elbow = joint(shoulder, side * 0.016, -0.28);
    mesh(lathe([[0, 0.05], [0.06, 0.04], [0.057, -0.08], [0.066, -0.2], [0.05, -0.2]], 14), COAT, elbow);
    mesh(new THREE.SphereGeometry(0.048, 14, 10), LEATHER, elbow, 0, -0.25, 0.005).scale.set(0.85, 1.2, 0.95);
    const thumb = mesh(capsule(0.014, 0.03), LEATHER, elbow, -side * 0.035, -0.245, 0.03);
    thumb.rotation.z = side * 0.5;
    return { shoulder, elbow };
  });

  // lamp pole
  const pole = joint(arms[1].elbow, 0, -0.25, 0.02);
  const shaft = joint(pole);
  mesh(new THREE.CylinderGeometry(0.017, 0.022, 2.3, 10), LEATHER, shaft, 0, 0.45);
  mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 10), IRON, shaft, 0, 1.55);
  mesh(new THREE.ConeGeometry(0.026, 0.12, 10), IRON, shaft, 0, -0.75).rotation.x = Math.PI;
  const crook = mesh(new THREE.TorusGeometry(0.16, 0.014, 8, 24, Math.PI * 1.05), IRON, shaft, 0, 1.6, 0.16);
  crook.rotation.y = -Math.PI / 2;
  const lamp = joint(shaft, 0, 1.6, 0.32);
  mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.17, 6, 1, true), mat("#ffdca0", { glow: 0.9, double: true }), lamp, 0, -0.17).castShadow = false;
  mesh(new THREE.ConeGeometry(0.1, 0.08, 6), IRON, lamp, 0, -0.05);
  mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.025, 6), IRON, lamp, 0, -0.265);
  const flame = mesh(new THREE.SphereGeometry(0.036, 10, 8), FLAME, lamp, 0, -0.18);
  flame.castShadow = false;
  const shine = halo("#ffb45a", 1.0, 0.7);
  shine.position.y = -0.17;
  lamp.add(shine);
  const glowLight = new THREE.PointLight("#ffac55", 5, 7, 1.8);
  glowLight.position.y = -0.17;
  lamp.add(glowLight);

  for (const m of [...lids, flame, cloth]) m.userData.keep = true;
  fuse(root);
  let step = 0;
  return {
    root, height: 2.75,
    update(dt, p) {
      step += dt * p.moving * 10;
      const s = Math.sin(step), breathe = Math.sin(p.time * 1.9);
      legs.forEach(({ hip, knee }, i) => {
        const a = (i ? -s : s) * 0.85 * p.moving;
        hip.rotation.x = -a - 0.02;
        knee.rotation.x = Math.max(0, i ? Math.cos(step) * -1 : Math.cos(step)) * 0.9 * p.moving + 0.05;
      });
      if (p.moving < 0.1) { legs[0].hip.rotation.set(-0.12, 0.12, -0.05); legs[1].hip.rotation.set(0.1, -0.2, 0.08); }
      hips.position.y = 0.98 + Math.abs(Math.cos(step)) * 0.045 * p.moving + breathe * 0.004;
      hips.rotation.y = s * 0.12 * p.moving;
      spine.rotation.set(0.05 + p.moving * 0.17, -s * 0.18 * p.moving, breathe * 0.008);
      head.rotation.set(-p.moving * 0.12 + breathe * 0.012, Math.sin(p.time * 0.5) * 0.2 * (1 - p.moving), 0);
      skirt.rotation.x = p.moving * (0.22 + s * 0.05);
      scarfTail.rotation.x = 0.12 + p.moving * 0.95 + Math.sin(p.time * 5) * 0.07 * (0.3 + p.moving);
      cloth.rotation.y = Math.sin(p.time * 4) * 0.2;
      braid.forEach((b, i) => { b.rotation.x = Math.sin(p.time * 4 - i * 0.6) * 0.05 * (0.2 + p.moving); });
      const blink = p.time % 3.7 < 0.12 ? 1 : 0;
      for (const lid of lids) lid.rotation.x = blink ? 0.95 : -0.55;

      const la = arms[0], ra = arms[1];
      la.shoulder.rotation.set(s * 0.6 * p.moving + breathe * 0.02, 0, -0.14);
      la.elbow.rotation.x = -0.25 - p.moving * 0.8;
      ra.shoulder.rotation.set(-0.35 - s * 0.12 * p.moving, 0, 0.2);
      ra.elbow.rotation.x = -0.85;
      // keep the pole upright whatever the arm does
      let tilt = 1.2 - 0.05 - p.moving * 0.17 + p.moving * 0.28, lean = -0.2;

      if (p.swing >= 0) {
        const t = p.swing, back = t < 0.35 ? t / 0.35 : 1, go = Math.max(0, Math.min(1, (t - 0.35) / 0.22));
        ra.shoulder.rotation.x = -0.35 - 1.3 * back + 0.35 * go;
        ra.elbow.rotation.x = -0.85 - 0.4 * back + 1.05 * go;
        tilt = 1.3 + 0.2 * back + 0.75 * go;
        spine.rotation.y += -0.45 * back + 0.85 * go;
        la.shoulder.rotation.x = -0.7 * back;
      }
      if (p.cast) {
        const t = Math.min(1, p.cast.t), up = Math.sin(Math.min(1, t * 2) * Math.PI * 0.5), go = Math.max(0, Math.min(1, (t - 0.4) / 0.3));
        if (p.cast.key === "q") { la.shoulder.rotation.x = -2.6 * up + 1.5 * go; la.elbow.rotation.x = -1.1 * up + 0.9 * go; spine.rotation.y += 0.4 * up - 0.7 * go; }
        if (p.cast.key === "w") { spine.rotation.x += 0.35 * (1 - t); head.rotation.x += 0.2 * (1 - t); }
        if (p.cast.key === "r") { ra.shoulder.rotation.x = -2.7 * up + 1.6 * go; ra.elbow.rotation.x = -0.2; tilt = 2.6 * up - 1.2 * go; la.shoulder.rotation.set(-0.6 * up, 0, -0.9 * up); spine.rotation.x += -0.2 * up + 0.35 * go; }
      }
      if (p.dashing) {
        legs[0].hip.rotation.x = -1.3; legs[1].hip.rotation.x = -0.9; legs[0].knee.rotation.x = 1.3; legs[1].knee.rotation.x = 1.0;
        ra.shoulder.rotation.x = -2.2; la.shoulder.rotation.x = -2.0; tilt = 3.6; spine.rotation.x = 0.25;
      }
      shaft.rotation.set(tilt, 0, lean);
      lamp.rotation.x = -tilt + 1.2 + Math.sin(p.time * 2.4) * 0.08 + s * 0.15 * p.moving;
      const flicker = 0.85 + Math.sin(p.time * 17) * 0.08 + Math.sin(p.time * 29) * 0.06;
      flame.scale.setScalar(flicker);
      shine.material.opacity = 0.62 * flicker;
      glowLight.intensity = 5 * flicker * (1 - p.dead);
      if (p.stunned) head.rotation.z = Math.sin(p.time * 9) * 0.2;
      inner.position.y = p.dead * -0.1;
      inner.rotation.x = -p.dead * 1.45;
      inner.scale.setScalar(1.32 * (1 - Math.max(0, p.dead - 0.6) * 2.2));
    },
  };
}
