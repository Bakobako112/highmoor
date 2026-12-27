import * as THREE from "three";
import type { Act } from "./couture";
import { halo, light, noise } from "./kit";
import { stone } from "./surface";

// Tayra: broken stone, a hungry mouth, and light where the ground used to be
const GLOW = "#c04dff", HOT = "#ff9af8";
const smooth = THREE.MathUtils.smoothstep, SHARD = new THREE.OctahedronGeometry(1, 0), HOOP = new THREE.TorusGeometry(1, 0.03, 6, 80).rotateX(Math.PI / 2);
const slate = () => stone({ color: "#4b4d63", scale: 1.1 }), crystal = new THREE.MeshPhysicalMaterial({ color: "#5a1fae", emissive: "#a035ff", emissiveIntensity: 0.9, roughness: 0.1, clearcoat: 1, flatShading: true });

/** The carapace: plates of stone that hang around her, with light in between. */
export function buildCarapace() {
  const g = new THREE.Group(), faces = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), at = faces.attributes.position, plates: { m: THREE.Mesh; out: THREE.Vector3; seed: number }[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < at.count; i += 3) {
    a.fromBufferAttribute(at, i); b.fromBufferAttribute(at, i + 1); c.fromBufferAttribute(at, i + 2);
    const mid = a.clone().add(b).add(c).divideScalar(3);
    // pieces are missing, or nobody would see her in there
    if (mid.y < -0.35 || mid.y > 0.8 || noise(i, 5) < 0.42) continue;
    const p = [a, b, c].map((v) => v.clone().sub(mid).multiplyScalar(0.7)), out = mid.clone().normalize(), q: number[] = [], t = out.clone().multiplyScalar(0.05), top = p.map((v) => v.clone().multiplyScalar(0.72).add(t)), tri = (...l: THREE.Vector3[]) => l.forEach((v) => q.push(v.x, v.y, v.z));
    tri(top[0], top[1], top[2]); for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; tri(p[k], p[n], top[n]); tri(p[k], top[n], top[k]); } tri(p[0], p[2], p[1]);
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(q, 3)); geometry.computeVertexNormals();
    const m = new THREE.Mesh(geometry, slate()); m.position.copy(mid); m.castShadow = true; g.add(m); plates.push({ m, out, seed: i });
  }
  const inner = new THREE.Mesh(new THREE.SphereGeometry(0.93, 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 }, uTime: { value: 0 } },
    vertexShader: "varying vec3 vN, vE; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying vec3 vN, vE; uniform float uK, uTime; void main(){ float rim = pow(1. - abs(dot(vN, vE)), 2.); gl_FragColor = vec4(vec3(.62, .16, 1.) * (.03 + rim * .95) * uK * (.85 + .15 * sin(uTime * 9.)), 1.); }" }));
  g.add(inner);
  return { root: g, move(time: number, k: number, left: number) {
    // it starts to shake before it goes off
    const nervous = Math.max(0, 1 - left / 0.9);
    g.rotation.y = time * 0.5;
    for (const p of plates) { p.m.position.copy(p.out).multiplyScalar(0.96 + (1 - k) * 0.9 + Math.sin(time * 3 + p.seed) * 0.02 + nervous * 0.07 * Math.sin(time * 46 + p.seed)); p.m.scale.setScalar(Math.max(0.001, k)); }
    const u = (inner.material as THREE.ShaderMaterial).uniforms; u.uK.value = k * (0.8 + nervous * 1.8); u.uTime.value = time;
  } };
}

/** All that stone, all at once, in every direction. */
export function buildEruption(radius: number): Act {
  const g = new THREE.Group(), bits = Array.from({ length: 34 }, (_, i) => { const m = new THREE.Mesh(SHARD, i % 3 ? slate() : crystal), s = 0.12 + noise(i, 1) * 0.24; m.scale.set(s, s * (1.2 + noise(i, 2)), s * 0.7); m.castShadow = true; g.add(m); return { m, a: i * 2.4, up: 2 + noise(i, 3) * 5, far: 0.45 + noise(i, 4) * 0.6 }; }), wave = new THREE.Mesh(HOOP, light(GLOW, 0.9)), dome = halo(GLOW, radius * 2.4, 0.6);
  dome.position.y = 1; g.add(wave, dome);
  return { root: g, move(_time, age, left) { bits.forEach((b, i) => { const r = radius * b.far * (1 - Math.exp(-age * 5)), y = 1 + b.up * age - 9 * age * age; b.m.position.set(Math.cos(b.a) * r, Math.max(0.06, y), Math.sin(b.a) * r); if (y > 0.06) b.m.rotation.set(age * 9 + i, age * 7, i); const k = Math.min(1, left * 3); b.m.visible = k > 0.02; b.m.scale.multiplyScalar(k < 1 ? 0.93 : 1); }); wave.scale.setScalar(0.4 + radius * (1 - Math.exp(-age * 7))); wave.position.y = 0.3; (wave.material as THREE.MeshBasicMaterial).opacity = 0.9 * Math.max(0, 1 - age * 2.2); dome.material.opacity = 0.6 * Math.max(0, 1 - age * 3.4); } };
}

/** A mouth full of stone teeth that closes around somebody, with nothing at all behind it. */
export function buildMaw(size: number): Act {
  const g = new THREE.Group(), tooth = new THREE.ConeGeometry(0.17, 0.62, 5), ivory = new THREE.MeshStandardMaterial({ color: "#d8cbb8", roughness: 0.35, emissive: "#7a2fd0", emissiveIntensity: 0.35 }), jaws = [1, -1].map((s) => { const j = new THREE.Group(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, t = new THREE.Mesh(tooth, ivory); t.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95); t.rotation.set(0, -a, s > 0 ? Math.PI + 0.25 : -0.25, "YXZ"); t.scale.setScalar(0.8 + noise(i, s + 2) * 0.5); j.add(t); } const lip = new THREE.Mesh(HOOP, light(GLOW, 0.8)); lip.scale.setScalar(1.02); lip.position.y = 0.26 * s; j.add(lip); g.add(j); return j; });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), new THREE.MeshBasicMaterial({ color: "#08020f", transparent: true, opacity: 0.8 })), glow = halo(GLOW, 3.4, 0.6);
  g.add(core, glow); g.scale.setScalar(size);
  return { root: g, move(time, age, left) { const shut = smooth(age, 0.02, 0.15), open = 1.5 * (1 - shut) + 0.26; jaws[0].position.y = open; jaws[1].position.y = -open; const k = Math.min(1, left * 5); g.rotation.y = time * 2; jaws.forEach((j) => j.scale.setScalar(k * (0.7 + 0.3 * shut) + 0.001)); core.scale.setScalar(Math.max(0.001, (1 - shut * 0.6) * k)); glow.material.opacity = 0.7 * shut * k; } };
}

/** The ground opens behind her while she runs. */
export function buildRift(long: number, facing: number): Act {
  const g = new THREE.Group(), n = 9, strip = new THREE.BufferGeometry(), p: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, w = 0.32 * Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI) ** 0.6 + 0.03, x = t * long, z = (noise(i, long * 7) - 0.5) * 0.7 * Math.sin(t * Math.PI); p.push(x, 0, z - w * (0.6 + noise(i, 3) * 0.8), x, 0, z + w * (0.6 + noise(i, 4) * 0.8)); if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  strip.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); strip.setIndex(index);
  const under = new THREE.Mesh(strip, light(GLOW, 0.8)), core = new THREE.Mesh(strip, new THREE.MeshBasicMaterial({ color: HOT, transparent: true, depthWrite: false })), rubble = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(SHARD, slate()), s = 0.07 + noise(i, 6) * 0.13; m.scale.set(s, s * 0.7, s); m.position.set(noise(i, 7) * long, 0.05, (i % 2 ? 1 : -1) * (0.45 + noise(i, 8) * 0.4)); m.rotation.set(i, i * 2, 0); g.add(m); return m; });
  (under.material as THREE.MeshBasicMaterial).side = (core.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; core.scale.z = 0.35; core.position.y = 0.01;
  g.add(under, core); g.rotation.y = -facing;
  return { root: g, move(_time, age, left) { const k = Math.min(1, age * 9), f = Math.min(1, left * 1.6); under.scale.x = core.scale.x = k; (under.material as THREE.MeshBasicMaterial).opacity = 0.75 * f; (core.material as THREE.MeshBasicMaterial).opacity = 0.95 * f * f; rubble.forEach((m, i) => { m.position.y = 0.05 + Math.max(0, Math.sin(Math.min(1, age * 2.6) * Math.PI)) * (0.4 + noise(i, 9) * 0.8); m.visible = f > 0.1; }); } };
}

/** Where the void comes up: a ring that opens in the moor, and everything loose goes up. */
export function buildAwakening(): Act {
  const g = new THREE.Group(), hole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 vP; uniform float uT, uK; void main(){ float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), arms = .5 + .5 * sin(a * 5. - log(r + .04) * 8. + uT * 9.), edge = smoothstep(.12, 0., abs(r - .86 - .05 * sin(a * 9. + uT * 4.))); vec3 c = mix(vec3(.02, 0., .05), vec3(.5, .1, .95), arms * smoothstep(.1, .9, r)) + vec3(1., .5, 1.) * edge; gl_FragColor = vec4(c, (.86 * smoothstep(1., .82, r) + edge) * uK); }" })), bits = Array.from({ length: 22 }, (_, i) => { const m = new THREE.Mesh(SHARD, i % 4 ? slate() : crystal), s = 0.1 + noise(i, 1) * 0.22; m.scale.set(s, s * 1.4, s * 0.8); g.add(m); return m; });
  hole.position.y = 0.05; g.add(hole);
  return { root: g, move(time, age, left) { const k = Math.min(1, left * 1.8), u = (hole.material as THREE.ShaderMaterial).uniforms; u.uT.value = time; u.uK.value = k; hole.scale.setScalar(4.4 * (1 - Math.exp(-age * 5))); bits.forEach((m, i) => { const a = i * 2.4 + age * 1.8, r = 1.4 + noise(i, 3) * 2.4; m.position.set(Math.cos(a) * r, 0.1 + age * (1.6 + noise(i, 4) * 3), Math.sin(a) * r); m.rotation.set(age * 4 + i, age * 3, 0); m.visible = k > 0.15; }); } };
}
