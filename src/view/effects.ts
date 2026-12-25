import * as THREE from "three";
import type { Vec } from "../sim/types";
import { glow, halo, light, mat, mesh, noise } from "./kit";
import { boulder, flame, stone } from "./surface";

type Effect = { object: THREE.Object3D; age: number; life: number; update: (t: number, dt: number) => void };

export const SHAPES = {
  ring: new THREE.RingGeometry(0.9, 1, 72).rotateX(-Math.PI / 2),
  thinRing: new THREE.RingGeometry(0.965, 1, 90).rotateX(-Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
  wall: new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0),
  arc: new THREE.TorusGeometry(1, 0.05, 8, 28, Math.PI * 0.8).rotateZ(Math.PI * 0.1).rotateY(Math.PI / 2),
};

export function createEffects(scene: THREE.Scene) {
  let list: Effect[] = [];
  const add = (object: THREE.Object3D, life: number, update: Effect["update"]) => {
    scene.add(object);
    list.push({ object, age: 0, life, update });
    update(0, 0);
  };
  const plain = (geometry: THREE.BufferGeometry, material: THREE.Material) => new THREE.Mesh(geometry, material);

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

  return {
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
