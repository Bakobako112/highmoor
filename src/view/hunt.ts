import * as THREE from "three";
import { crescentShape, halo, light } from "./kit";
import type { Act } from "./couture";

// Marten: claws, a moon with teeth, and smoke that eats the light
export const MOONLIT = "#7feaff", AMBER = "#ffb938";
const smooth = THREE.MathUtils.smoothstep;

/** One cut: thick in the middle, thin at both ends, bent like the arm that made it. */
function cut(long: number, wide: number, bend: number) {
  const p: number[] = [], uv: number[] = [], index: number[] = [], n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (t - 0.5) * bend, w = Math.sin(t * Math.PI) ** 0.8 * wide * 0.5, x = Math.sin(a) * long / bend, y = (Math.cos(a) - Math.cos(bend / 2)) * long / bend;
    p.push(x, y + w, 0, x, y - w * 0.4, 0); uv.push(t, 0, t, 1);
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}
const CUT = cut(2.7, 0.24, 1.7);
/** The cut opens from one end to the other, glows, and closes again behind itself. */
const edge = (color: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color(color) } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: "varying vec2 vUv; uniform float uT; uniform vec3 uColor; void main(){ float head = uT * 1.9, k = smoothstep(head, head - .12, vUv.x) * smoothstep(head - 1.1, head - .5, vUv.x), core = smoothstep(.75, .1, vUv.y); gl_FragColor = vec4((uColor * 1.4 + vec3(1.) * core * core) * k, 1.); }" });

/** Four claws at once, through the air in front of him. facing = where he looks, tilt = which arm. */
export function buildClaws(size: number, facing: number, tilt: number, color = MOONLIT): Act {
  const g = new THREE.Group(), hand = new THREE.Group(), cuts = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(CUT, edge(color)); m.position.set(0, (i - 1.5) * 0.34, (i - 1.5) * 0.09); m.scale.set(1 - Math.abs(i - 1.5) * 0.12, 1, 1); hand.add(m); return m; }), flash = halo(color, 3.2, 0.5);
  hand.rotation.set(-1.05, 0, tilt); hand.scale.setScalar(size);
  g.add(hand, flash); g.rotation.y = -facing + Math.PI / 2;
  return { root: g, move(_time, age) { cuts.forEach((m, i) => { (m.material as THREE.ShaderMaterial).uniforms.uT.value = Math.max(0, age - i * 0.018) * 3.6; }); flash.material.opacity = 0.5 * Math.max(0, 1 - age * 5); } };
}

/** The mark of somebody who is alone: a crescent in a ring, like looking through a sight. */
export function buildMark() {
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.022, 6, 60), light(MOONLIT, 0.95)), moon = new THREE.Mesh(crescentShape(0.02).scale(0.36, 0.36, 1), light("#e4fbff", 1)), ticks = [0, 1, 2, 3].map((i) => { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.34), light(MOONLIT, 0.95)), a = (i / 4) * Math.PI * 2; t.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0); t.rotation.z = a + Math.PI / 2; return t; }), spin = new THREE.Group(), glow = halo(MOONLIT, 2, 0.3);
  spin.add(ring, ...ticks); g.add(spin, moon, glow);
  return { root: g, spin };
}

/** Dark smoke he leaves behind when he steps into the night. */
export function buildSmoke(): Act {
  const g = new THREE.Group(), puffs = Array.from({ length: 16 }, (_, i) => { const s = halo(i % 4 ? "#1a2c4a" : "#3f78a8", 1, 0); s.material.blending = i % 4 ? THREE.NormalBlending : THREE.AdditiveBlending; const a = i * 2.4; s.position.set(Math.cos(a) * 0.4, 0.3 + (i % 5) * 0.45, Math.sin(a) * 0.4); g.add(s); return { s, a }; });
  return { root: g, move(_time, age, left) { puffs.forEach(({ s, a }, i) => { const r = 0.4 + age * (1.3 + (i % 3) * 0.5); s.position.x = Math.cos(a + age) * r; s.position.z = Math.sin(a + age) * r; s.position.y += 0.012; s.scale.setScalar(1.2 + age * 2.6); s.material.opacity = 0.62 * smooth(age, 0, 0.12) * Math.min(1, left * 1.4); }); } };
}

/** A moon that rises behind his prey, with four claws through it. */
export function buildMoonrise(seconds: number): Act {
  const g = new THREE.Group(), disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } }, vertexShader: "varying vec2 vP; void main(){ vP = position.xy / 1.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 vP; uniform float uK; void main(){ float r = length(vP), craters = .82 + .18 * sin(vP.x * 9. + sin(vP.y * 7.) * 2.) * sin(vP.y * 8.), cuts = 0.; for (int i = 0; i < 4; i++) { float o = (float(i) - 1.5) * .3; cuts = max(cuts, smoothstep(.055, .0, abs(vP.x * .82 + vP.y * .5 - o)) * smoothstep(1., .5, r)); } gl_FragColor = vec4((vec3(.55, .82, 1.) * craters * (1. - cuts * .9) * smoothstep(1., .94, r) + vec3(.3, .6, 1.) * smoothstep(.2, 0., abs(r - .97))) * uK, 1.); }" })), glow = halo("#8fc4ff", 7, 0.4);
  g.add(disc, glow);
  return { root: g, move(_time, age, left) { const k = Math.min(1, age * 2.4) * Math.min(1, left * 2); disc.position.y = glow.position.y = 1.2 + 2 * smooth(age, 0, 0.6); (disc.material as THREE.ShaderMaterial).uniforms.uK.value = k * (seconds > 1 ? 0.42 : 0.6); glow.material.opacity = 0.4 * k; } };
}
