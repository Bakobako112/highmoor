import * as THREE from "three";
import type { Vec } from "../sim/types";
import { crescentShape, glow, halo, light, mat, mesh, noise, starShape } from "./kit";
import { pawPrint } from "./dream";
import { LEAF } from "./life";
import { boulder, flame, stone, sunDisc } from "./surface";

type Effect = { object: THREE.Object3D; age: number; life: number; update: (t: number, dt: number) => void };

export const SHAPES = {
  ring: new THREE.RingGeometry(0.9, 1, 72).rotateX(-Math.PI / 2),
  thinRing: new THREE.RingGeometry(0.965, 1, 90).rotateX(-Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
  wall: new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0),
  star: starShape(),
  // a flat star drawn on the ground
  sign: starShape(8, 0.62, 0).rotateX(-Math.PI / 2),
  // lies flat, round side first
  crescent: crescentShape(0.08).rotateX(-Math.PI / 2),
  rays: starShape(16, 0.74, 0).rotateX(-Math.PI / 2),
  streak: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  claw: crescentShape(0.02).scale(0.5, 1, 1),
  tail: new THREE.ConeGeometry(0.5, 1, 10, 1, true).translate(0, 0.5, 0),
  arc: new THREE.TorusGeometry(1, 0.05, 8, 28, Math.PI * 0.8).rotateZ(Math.PI * 0.1).rotateY(Math.PI / 2),
};

export function createEffects(scene: THREE.Scene) {
  let list: Effect[] = [];
  const add = (object: THREE.Object3D, life: number, update: Effect["update"]) => {
    scene.add(object);
    list.push({ object, age: 0, life, update });
    update(0, 0);
  };
  const plain = <M extends THREE.Material>(geometry: THREE.BufferGeometry, material: M) => new THREE.Mesh(geometry, material);

  function sparks(pos: Vec, y: number, color: string, count: number, speed: number, life = 0.6, size = 0.28) {
    const g = new THREE.BufferGeometry(), at = new Float32Array(count * 3), vel: number[] = [];
    for (let i = 0; i < count; i++) {
      at.set([pos.x, y, pos.z], i * 3);
      const a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.8);
      vel.push(Math.cos(a) * s, speed * (0.3 + Math.random() * 0.8), Math.sin(a) * s);
    }
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    const m = new THREE.PointsMaterial({ map: glow(), color, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    add(points, life, (t, dt) => {
      for (let i = 0; i < count; i++) {
        vel[i * 3 + 1] -= 13 * dt;
        for (let k = 0; k < 3; k++) at[i * 3 + k] += vel[i * 3 + k] * dt;
        if (at[i * 3 + 1] < 0.05) { at[i * 3 + 1] = 0.05; vel[i * 3 + 1] *= -0.3; }
      }
      g.attributes.position.needsUpdate = true;
      m.opacity = 1 - t * t;
    });
  }

  function burst(pos: Vec, radius: number, color: string, y = 0.12) {
    const wave = plain(SHAPES.ring, light(color, 0.9)), fill = plain(SHAPES.disc, light(color, 0.35));
    const g = new THREE.Group().add(wave, fill);
    g.position.set(pos.x, y, pos.z);
    add(g, 0.45, (t) => {
      const k = 1 - (1 - t) ** 3;
      wave.scale.setScalar(Math.max(0.01, radius * k));
      fill.scale.setScalar(Math.max(0.01, radius * k));
      (wave.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      (fill.material as THREE.MeshBasicMaterial).opacity = 0.32 * (1 - t) ** 2;
    });
    const flash = halo(color, radius * 2.2, 0.45);
    flash.position.set(pos.x, 0.9, pos.z);
    add(flash, 0.28, (t) => { flash.material.opacity = 0.45 * (1 - t); });
  }

  function slam(pos: Vec, radius: number) {
    burst(pos, radius, "#ffd9a0");
    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);
    const rocks = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + noise(i, 1) * 0.3, r = radius * (0.35 + noise(i, 2) * 0.6), s = 0.22 + noise(i, 3) * 0.38;
      const m = mesh(boulder(s, s * 1.5, s, (i % 6) + 50, 5), stone({ color: "#a39d99", scale: 0.6 }), g, Math.cos(a) * r, 0, Math.sin(a) * r);
      m.rotation.set(Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5);
      return m;
    });
    add(g, 1.1, (t) => rocks.forEach((m, i) => { m.position.y = -0.5 + Math.sin(Math.min(1, t * (3.6 + noise(i, 4))) * Math.PI * 0.5) * 0.65 - Math.max(0, t - 0.6) * 2.4; }));
    sparks(pos, 0.3, "#e9d0a4", 26, 6);
  }

  function flask(from: Vec, to: Vec, time: number) {
    const g = new THREE.Group();
    mesh(new THREE.SphereGeometry(0.19, 14, 10), mat("#ff9d3c", { glow: 2.2, rough: 0.15 }), g);
    g.add(halo("#ff9d3c", 1.5, 0.75));
    add(g, time, (t) => {
      g.position.set(from.x + (to.x - from.x) * t, 1.9 + Math.sin(t * Math.PI) * 3 - t * 1.7, from.z + (to.z - from.z) * t);
      g.rotation.set(t * 11, 0, t * 7);
    });
  }

  function lamp(pos: Vec, radius: number, wait: number) {
    const mark = plain(SHAPES.thinRing, light("#ffb04a", 0.8));
    mark.position.set(pos.x, 0.12, pos.z);
    mark.scale.setScalar(radius);
    const g = new THREE.Group();
    const iron = mat("#26252a", { rough: 0.45, metal: 0.85 });
    for (const side of [-1, 1]) {
      const post = new THREE.Group();
      mesh(new THREE.CylinderGeometry(0.045, 0.085, 2.7, 16), iron, post, 0, 1.35);
      mesh(new THREE.CylinderGeometry(0.17, 0.11, 0.38, 20), mat("#ffb765", { glow: 3 }), post, 0, 2.9).castShadow = false;
      mesh(new THREE.ConeGeometry(0.24, 0.2, 24), iron, post, 0, 3.18);
      mesh(new THREE.SphereGeometry(0.035, 12, 8), iron, post, 0, 3.3);
      mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 20), iron, post, 0, 2.7);
      const shine = halo("#ffb04a", 2.4, 0.7);
      shine.position.y = 2.9;
      post.add(shine);
      post.position.set(0, 0, side * radius * 0.62);
      g.add(post);
    }
    g.position.set(pos.x, -3.4, pos.z);
    add(mark, wait, (t) => { (mark.material as THREE.MeshBasicMaterial).opacity = 0.35 + t * 0.6; });
    add(g, wait + 0.5, (_t) => {
      const s = (list.find((e) => e.object === g)?.age ?? 0);
      g.position.y = s < wait ? -3.4 * (1 - Math.min(1, s / (wait * 0.55))) ** 2 : -(((s - wait) / 0.5) ** 2) * 3.6;
    });
  }

  function flames(pos: Vec, radius: number, color: string, y = 0) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = radius * (0.25 + noise(i, 9) * 0.6);
      const m = flame(color, 1.5, 2.6);
      m.position.set(pos.x + Math.cos(a) * r, y, pos.z + Math.sin(a) * r);
      add(m, 0.55 + noise(i, 8) * 0.3, (t) => { m.scale.set(1.5 + t * 0.7, 0.4 + Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5) * 2.3, 1); (m.material as THREE.ShaderMaterial).uniforms.uPower.value = 1.25 * (1 - t * t); });
    }
  }

  function chime(at: THREE.Vector3, radius: number) {
    for (let i = 0; i < 2; i++) {
      const wave = plain(SHAPES.wall, light("#ffd890", 0.4));
      add(wave, 0.5 + i * 0.12, (t) => { wave.position.set(at.x, 0.1, at.z); const k = Math.max(0.02, radius * (1 - (1 - t) ** 2)); wave.scale.set(k, 0.7 * (1 - t) + 0.02, k); (wave.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - t); });
    }
  }

  // a column of light that stands on the ground, wherever the camera is
  const column = (color: string, opacity: number) => { const h = halo(color, 1, opacity); h.center.set(0.5, 0.33); return h; };
  const DOWN = new THREE.Vector3(0.42, 1, -0.3).normalize(), UP = new THREE.Vector3(0, 1, 0);
  function falling(to: THREE.Vector3, size: number, color: string, from: number, wait: number, time: number) {
    const g = new THREE.Group(), star = plain(SHAPES.star, mat("#fff0cf", { glow: 2.4, rough: 0.3 })), tail = plain(SHAPES.tail, light(color, 0.75)), core = plain(SHAPES.tail, light("#fff3d6", 0.7));
    star.scale.setScalar(size);
    for (const [m, w, l] of [[tail, 1.5, 9], [core, 0.6, 5]] as const) { m.scale.set(size * w, size * l, size * w); m.quaternion.setFromUnitVectors(UP, DOWN); }
    g.add(star, tail, core, halo(color, size * 6, 0.6));
    const life = wait + time;
    add(g, life, (t) => {
      const k = Math.max(0, (t * life - wait) / time);
      g.visible = k > 0 && k < 1;
      g.position.copy(to).addScaledVector(DOWN, from * (1 - k));
      star.rotation.set(t * 5, t * 7, 0);
    });
  }

  /** Starfall Rain: a star sign on the ground, then a shower that lands together with the damage. */
  function starfall(pos: Vec, radius: number, time: number) {
    const mark = new THREE.Group(), edge = plain(SHAPES.thinRing, light("#ffe2a0", 0.9)), inside = plain(SHAPES.thinRing, light("#b9a2ff", 0.8)), sign = plain(SHAPES.sign, light("#8f7bff", 0.22));
    inside.scale.setScalar(0.72);
    sign.scale.setScalar(0.7);
    mark.add(edge, inside, sign);
    mark.position.set(pos.x, 0.13, pos.z);
    add(mark, time + 0.7, (t) => {
      const s = t * (time + 0.7), open = 1 - (1 - Math.min(1, s / 0.22)) ** 3, gone = 1 - Math.max(0, (s - time) / 0.7);
      mark.scale.setScalar(Math.max(0.01, radius * open));
      mark.rotation.y = t * 1.2;
      for (const m of [edge, inside, sign]) m.material.opacity = (m === sign ? 0.13 : 0.8) * gone;
    });
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, r = radius * Math.sqrt((i + 0.3) / 15) * 0.92;
      falling(new THREE.Vector3(pos.x + Math.cos(a) * r, 0.15, pos.z + Math.sin(a) * r), i ? 0.17 + noise(i, 6) * 0.13 : 0.5, i % 3 ? "#ffc46a" : "#a98cff", 15, i ? noise(i, 5) * 0.28 : 0, Math.max(0.12, time - (i ? 0.1 : 0)));
    }
  }

  /** The good and the bad half of her wish: a shaft of light, then stars going up or thorns coming down. */
  function wish(at: THREE.Vector3, good: boolean) {
    const color = good ? "#ffdc8f" : "#8a3df0", beam = column(color, 0.5), core = column(good ? "#fff4d8" : "#d29bff", 0.6), g = new THREE.Group().add(beam, core);
    add(g, 1.4, (t) => {
      g.position.set(at.x, 0.3, at.z);
      const w = Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5) * (1 - t * 0.4);
      beam.scale.set(5.5 * w + 0.01, 19, 1);
      core.scale.set(1.9 * w + 0.01, 15, 1);
      beam.material.opacity = 0.6 * (1 - t);
      core.material.opacity = 0.75 * (1 - t) ** 1.5;
    });
    for (let i = 0; i < 8; i++) {
      const star = plain(SHAPES.star, good ? mat("#ffe0a0", { glow: 2 }) : mat("#5b1fb0", { glow: 1.6 })), a = i * 2.4, r = 0.7 + noise(i, 7) * 0.9;
      star.scale.setScalar(0.12 + noise(i, 8) * 0.08);
      add(star, 1 + noise(i, 9) * 0.6, (t) => { const y = good ? 0.2 + t * 4.4 : 4.6 * (1 - t); star.position.set(at.x + Math.cos(a + t * 2) * r, y, at.z + Math.sin(a + t * 2) * r); star.rotation.set(t * 6, t * 8, 0); star.visible = t < 0.96; });
    }
    burst({ x: at.x, z: at.z }, 2.4, color);
  }

  const shine = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ map: glow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  /** Solar Lance. */
  function beam(from: Vec, to: Vec, width: number) {
    const long = Math.hypot(to.x - from.x, to.z - from.z), g = new THREE.Group(), core = plain(SHAPES.streak, shine("#fff2cc", 1)), body = plain(SHAPES.streak, shine("#ffb347", 1)), floor = plain(SHAPES.streak, shine("#ff7a1f", 0.8)), up = plain(SHAPES.streak, shine("#ffd98a", 0.9));
    up.rotation.x = Math.PI / 2;
    floor.position.y = -1.15;
    g.add(core, body, floor, up);
    g.position.set((from.x + to.x) / 2, 1.35, (from.z + to.z) / 2);
    g.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x);
    add(g, 0.5, (t) => {
      const open = Math.min(1, t * 7), thin = 1 - Math.max(0, t - 0.25) / 0.75;
      core.scale.set(long * 1.25 * open, 1, width * 0.9 * thin + 0.01);
      body.scale.set(long * 1.35 * open, 1, width * 2.3 * thin + 0.01);
      up.scale.set(long * 1.3 * open, 1, width * 1.7 * thin + 0.01);
      floor.scale.set(long * 1.3 * open, 1, width * 4.2 * thin + 0.01);
      for (const m of [core, body, floor, up]) m.material.opacity = thin;
    });
    for (let i = 0; i < 5; i++) { const k = (i + 0.7) / 5; sparks({ x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k }, 1.2, "#ffc46b", 6, 4, 0.5, 0.24); }
  }

  /** Daybreak comes down as light, Moonfall as a dark circle with the moon sinking into it. */
  function sky(look: "solar" | "lunar", pos: Vec, radius: number, time: number) {
    const sun = look === "solar", g = new THREE.Group(), edge = plain(SHAPES.thinRing, light(sun ? "#ffd27a" : "#a98cff", 0.9)), inner = plain(SHAPES.thinRing, light(sun ? "#fff0c0" : "#dbe6ff", 0.8));
    const floor = plain(sun ? SHAPES.rays : SHAPES.disc, sun ? light("#ff9a35", 0.16) : new THREE.MeshBasicMaterial({ color: "#07040f", transparent: true, opacity: 0.6, depthWrite: false }));
    inner.scale.setScalar(sun ? 0.46 : 0.8);
    g.add(floor, edge, inner);
    g.position.set(pos.x, sun ? 0.14 : 0.12, pos.z);
    add(g, time + 0.8, (t) => {
      const s = t * (time + 0.8), open = 1 - (1 - Math.min(1, s / 0.25)) ** 3, gone = 1 - Math.max(0, (s - time) / 0.8);
      g.scale.setScalar(Math.max(0.01, radius * open));
      g.rotation.y = t * (sun ? 1.4 : -1);
      edge.material.opacity = inner.material.opacity = 0.9 * gone;
      floor.material.opacity = (sun ? 0.2 : 0.62) * gone;
    });
    const fall = sun ? new THREE.Group().add(column("#ffb04a", 0.9), column("#fff3d0", 0.9)) : new THREE.Group().add(plain(SHAPES.crescent, mat("#dfe8ff", { glow: 1.6 })), halo("#9fb4ff", 4, 0.5));
    add(fall, time + 0.3, (t) => {
      const s = t * (time + 0.3), k = Math.min(1, s / time);
      if (sun) {
        const [wide, thin] = fall.children as THREE.Sprite[], after = Math.max(0, (s - time) / 0.3);
        fall.position.set(pos.x, 0.3, pos.z);
        wide.scale.set(radius * (0.6 + k ** 3 * 1.9) * (1 - after), 16, 1);
        thin.scale.set(radius * (0.1 + k ** 4 * 0.95) * (1 - after) + 0.01, 15, 1);
        wide.material.opacity = thin.material.opacity = 0.15 + k ** 2 * 0.8;
      } else {
        fall.position.set(pos.x, 0.3 + 9 * (1 - k * k), pos.z);
        fall.rotation.set(0.5 * (1 - k), s * 6, 0.35 * (1 - k));
        fall.scale.setScalar(radius * 0.52 * (s > time ? 1 - (s - time) / 0.3 : 1) + 0.01);
      }
    });
  }

  /** Both halves met on someone. */
  function eclipse(at: THREE.Vector3, height: number, size = 3.4) {
    const d = sunDisc(size);
    d.material.depthTest = false;
    add(d, 0.85, (t) => {
      d.position.set(at.x, height + t * 0.35, at.z);
      d.material.uniforms.uMoon.value.set(Math.max(0, 1 - t * 4.5) * 2, 0);
      d.material.uniforms.uPower.value = Math.min(1, t * 9) * (1 - Math.max(0, t - 0.5) * 2);
      d.scale.setScalar(size * (0.75 + 0.45 * (1 - (1 - t) ** 3)));
    });
    burst({ x: at.x, z: at.z }, 1.9, "#ffb457");
    burst({ x: at.x, z: at.z }, 1.3, "#9a78ff", 0.16);
    sparks({ x: at.x, z: at.z }, height, "#ffcf8a", 14, 6, 0.6, 0.26);
    sparks({ x: at.x, z: at.z }, height, "#b49bff", 14, 6, 0.6, 0.26);
  }

  /** Petals and leaves that whirl up and away. */
  function petals(pos: Vec, count: number, radius: number, high = 3) {
    for (let i = 0; i < count; i++) {
      const m = plain(LEAF, mat(["#fff0cf", "#a6e04a", "#ffd98a", "#d8f5a8"][i % 4], { glow: 0.8, double: true })), a0 = i * 2.4, r0 = radius * Math.sqrt((i + 0.5) / count), size = 0.16 + noise(i, 4) * 0.16;
      add(m, 1.1 + noise(i, 2) * 0.9, (t) => { const a = a0 + t * 2.6, r = r0 * (0.5 + t * 0.7); m.position.set(pos.x + Math.cos(a) * r, 0.2 + t * high * (0.6 + noise(i, 3) * 0.6), pos.z + Math.sin(a) * r); m.rotation.set(t * 5 + i, a, t * 4); m.scale.setScalar(size * Math.sin(Math.PI * Math.min(1, t + 0.08))); });
    }
  }

  return {
    starfall, wish, beam, sky, eclipse, petals,
    /** A wide pillar of light that shoots up and thins out. */
    pillar(at: THREE.Vector3, outside: string, inside: string, wide: number) {
      const g = new THREE.Group(), a = column(outside, 1), b = column(inside, 1);
      g.add(a, b);
      add(g, 1.2, (t) => { const w = wide * (1 - t) ** 0.6; g.position.set(at.x, 0.2, at.z); a.scale.set(w * 1.5 + 0.01, 24, 1); b.scale.set(w * 0.6 + 0.01, 22, 1); a.material.opacity = 0.8 * (1 - t); b.material.opacity = 0.95 * (1 - t) ** 1.4; });
    },
    /** A paw print on the ground that fades away. */
    stamp(pos: Vec, size: number, color: string) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pawPrint(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.rotation.y = Math.random() * 6; m.position.set(pos.x, 0.14, pos.z);
      add(m, 1.6, (t) => { m.scale.setScalar(size * (0.7 + 0.3 * Math.min(1, t * 8))); m.material.opacity = 0.85 * (1 - t) ** 1.3; });
    },
    /** Somebody was about to fall, or just got up again. */
    life(at: THREE.Vector3, big: boolean) {
      const g = new THREE.Group(), wide = column("#a6e04a", 1), core = column("#fff6d0", 1);
      g.add(wide, core);
      add(g, big ? 1.7 : 1.1, (t) => { const w = Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * (1 - t * 0.5); g.position.set(at.x, 0.3, at.z); wide.scale.set((big ? 5 : 3.4) * w + 0.01, big ? 20 : 12, 1); core.scale.set((big ? 1.8 : 1.2) * w + 0.01, big ? 18 : 10, 1); wide.material.opacity = 0.75 * (1 - t); core.material.opacity = 0.9 * (1 - t) ** 1.4; });
      burst({ x: at.x, z: at.z }, big ? 4 : 2.6, "#c8f07a");
      petals({ x: at.x, z: at.z }, big ? 30 : 18, big ? 2.6 : 1.6, big ? 5 : 3);
    },
    /** Claw or tooth marks that flash across someone. */
    claws(at: THREE.Vector3, height: number, size: number, color: string) {
      const g = new THREE.Group(), lean = Math.random() > 0.5 ? 1 : -1, marks = [-1, 0, 1].map((k) => { const m = plain(SHAPES.claw, light(k ? color : "#ffffff", 0.9)); m.position.x = k * 0.34; m.material.depthTest = false; g.add(m); return m; });
      add(g, 0.34, (t) => {
        g.position.set(at.x, height, at.z);
        g.rotation.set(-0.75, 0, lean * 0.7);
        g.scale.setScalar(size * (0.7 + t * 0.5));
        marks.forEach((m, i) => { const k = Math.min(1, Math.max(0, t * 3.2 - i * 0.3)); m.scale.set(0.5 * (1 - t) + 0.02, k + 0.01, 1); m.material.opacity = 0.95 * (1 - t * t); });
      });
      sparks({ x: at.x, z: at.z }, height, color, 12, 5, 0.45, 0.22);
    },
    /** One flame of the trail a dragon leaves behind. */
    ember(pos: Vec, color: string, size: number) {
      const f = flame(color, size, size * 1.5);
      f.position.set(pos.x, 0, pos.z);
      add(f, 1.15, (t) => { f.scale.set(size * (1 - t * 0.4), size * 1.5 * (1 - t) + 0.02, 1); f.material.uniforms.uPower.value = 1.1 * (1 - t * t); });
    },
    /** The end of the ultimate: the sun and the moon let go. */
    finale(at: THREE.Vector3, height: number) {
      const g = new THREE.Group(), gold = column("#ffb04a", 1), violet = column("#9a6cff", 1), core = column("#ffffff", 1);
      g.add(gold, violet, core);
      add(g, 0.95, (t) => {
        const w = (1 - (1 - Math.min(1, t * 6)) ** 2) * (1 - Math.max(0, t - 0.3) / 0.7);
        g.position.set(at.x, 0.3, at.z);
        gold.position.x = -0.7 * w; violet.position.x = 0.7 * w;
        gold.scale.set(4.4 * w + 0.01, 21, 1); violet.scale.set(4.4 * w + 0.01, 21, 1); core.scale.set(1.6 * w + 0.01, 19, 1);
        for (const h of [gold, violet, core]) h.material.opacity = 1 - t;
      });
      eclipse(at, height, 4.6);
      burst({ x: at.x, z: at.z }, 3.4, "#ffe0a8");
    },
    smoke(pos: Vec, radius: number) {
      for (let i = 0; i < 9; i++) {
        const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: i % 2 ? "#1a0d3a" : "#0a0616", transparent: true, opacity: 0.8, depthWrite: false })), a = i * 2.4, r = radius * (0.2 + noise(i, 3) * 0.5);
        add(puff, 0.7 + noise(i, 4) * 0.4, (t) => { puff.position.set(pos.x + Math.cos(a) * r * (0.5 + t), 0.6 + noise(i, 5) + t * 1.4, pos.z + Math.sin(a) * r * (0.5 + t)); puff.scale.setScalar(radius * (0.6 + t * 0.9)); puff.material.opacity = 0.75 * (1 - t) ** 1.5; });
      }
      burst(pos, radius, "#8a5cff");
    },
    fallOn(at: THREE.Vector3, height: number, time: number) { falling(at.clone().setY(height), 0.34, "#ffd07a", 13, 0, time); },
    ripple(at: THREE.Vector3, radius: number, color: string) {
      const wave = plain(SHAPES.wall, light(color, 0.5));
      add(wave, 1.1, (t) => { const k = Math.max(0.05, radius * (1 - (1 - t) ** 2)); wave.position.set(at.x, 0.1, at.z); wave.scale.set(k, 1.6 * (1 - t) + 0.02, k); wave.material.opacity = 0.5 * (1 - t); });
    },
    sparks, burst, slam, flask, lamp, flames, chime,
    levelUp(at: THREE.Vector3) {
      const beam = plain(SHAPES.wall, light("#ffe7a8", 0.5));
      add(beam, 0.9, (t) => { beam.position.copy(at); beam.scale.set(1.5 - t * 0.4, 6 * Math.min(1, t * 3), 1.5 - t * 0.4); (beam.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t); });
    },
    click(pos: Vec, color: string) {
      const m = plain(SHAPES.ring, light(color, 0.9));
      m.position.set(pos.x, 0.14, pos.z);
      add(m, 0.35, (t) => { m.scale.setScalar(0.85 * (1 - t) + 0.05); });
    },
    update(dt: number) {
      for (const e of list) { e.age += dt; e.update(Math.min(1, e.age / e.life), dt); }
      for (const e of list) if (e.age >= e.life) {
        scene.remove(e.object);
        e.object.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m instanceof THREE.MeshBasicMaterial || m instanceof THREE.SpriteMaterial || m instanceof THREE.PointsMaterial || m instanceof THREE.ShaderMaterial) m.dispose(); });
      }
      list = list.filter((e) => e.age < e.life);
    },
    clear() { for (const e of list) scene.remove(e.object); list = []; },
  };
}
export type Effects = ReturnType<typeof createEffects>;
