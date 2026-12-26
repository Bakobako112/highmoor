import * as THREE from "three";
import { halo, light, noise } from "./kit";
import { boulder, stone } from "./surface";

// Laura: things that move, and things that stopped
const ICE = "#8fe0ff", VIOLET = "#a66bff";
const RING = new THREE.TorusGeometry(1, 0.018, 6, 72).rotateX(Math.PI / 2), CRYSTAL = new THREE.OctahedronGeometry(1, 0), ARC = new THREE.TorusGeometry(1, 0.011, 5, 30, 1.3).rotateX(Math.PI / 2);
export const motionTime = { value: 0 };
const glassy = (color: string, glow: number) => new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.86, flatShading: true });

/** A spear of pure speed. Flies along +x, with rings that spin around it. */
export function buildLance(size: number) {
  const g = new THREE.Group(), tip = new THREE.Mesh(CRYSTAL, glassy("#bdeeff", 1.1)), core = new THREE.Mesh(CRYSTAL, light("#ffffff", 0.95));
  tip.scale.set(1.5, 0.26, 0.26); core.scale.set(1.15, 0.1, 0.1);
  g.add(tip, core);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(CRYSTAL, glassy(i % 2 ? "#9fb4ff" : "#a5e8ff", 0.8)), a = (i / 4) * Math.PI * 2; f.scale.set(0.7, 0.09, 0.2); f.position.set(-0.75, Math.cos(a) * 0.3, Math.sin(a) * 0.3); f.rotation.x = a; f.rotation.z = -Math.cos(a) * 0.3; f.rotation.y = Math.sin(a) * 0.3; g.add(f); }
  const hoops = [0.2, -0.5, -1.2].map((x, i) => { const h = new THREE.Mesh(RING, light(i % 2 ? VIOLET : ICE, 0.95)); h.rotation.z = Math.PI / 2; h.position.x = x; h.scale.setScalar(0.42 + i * 0.16); g.add(h); return h; });
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(CRYSTAL, light(i % 3 ? ICE : VIOLET, 0.5)), a = i * 2.4, r = 0.2 + (i % 3) * 0.2; s.scale.set(1.1 + noise(i, 1) * 1.3, 0.02, 0.02); s.position.set(-2 - noise(i, 2) * 1.6, Math.cos(a) * r, Math.sin(a) * r); g.add(s); }
  g.add(halo("#8fdcff", 2.6, 0.6));
  g.scale.setScalar(size);
  return { root: g, hoops };
}

/** Lines of speed in a ring around somebody, all running the same way. */
export function buildField(radius: number) {
  const g = new THREE.Group(), n = 64, streaks = new THREE.InstancedMesh(CRYSTAL, light(ICE, 0.75), n), edge = new THREE.Mesh(RING, light("#d6f4ff", 0.9)), inner = new THREE.Mesh(RING, light(VIOLET, 0.7)), arrows = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 44, 18, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: motionTime, uPower: { value: 1 } },
    vertexShader: "varying vec3 vN, vE, vP; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    // honeycomb, brighter where the light runs over it
    fragmentShader: `varying vec3 vN, vE, vP; uniform float uTime, uPower;
      float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.) * .5; p = abs(mod(p, 1.) - .5); return abs(max(p.x * 1.5 + p.y, p.y * 2.) - 1.); }
      void main(){ float a = atan(vP.z, vP.x), rim = pow(1. - abs(dot(vN, vE)), 2.2), line = 1. - smoothstep(0., .13, hex(vec2(a * 5.5, vP.y * 7.))), run = pow(.5 + .5 * sin(a * 2. + uTime * 6. - vP.y * 3.), 5.);
        vec3 c = mix(vec3(.2, .62, 1.), vec3(.62, .36, 1.), vP.y); gl_FragColor = vec4(c * (rim * .75 + line * (.1 + run * .7)) * uPower, 1.); }` }));
  shell.scale.set(radius, radius * 0.5, radius); edge.scale.setScalar(radius); inner.scale.setScalar(radius * 0.66); streaks.frustumCulled = false;
  const head = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0.55, 0), new THREE.Vector2(-0.2, 0.42), new THREE.Vector2(0, 0), new THREE.Vector2(-0.2, -0.42)])).rotateX(-Math.PI / 2);
  for (let i = 0; i < 8; i++) { const o = new THREE.Mesh(head, light("#c4f0ff", 0.85)), a = (i / 8) * Math.PI * 2; (o.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; o.position.set(Math.cos(a) * radius * 0.83, 0.05, Math.sin(a) * radius * 0.83); o.rotation.y = -a - Math.PI / 2; arrows.add(o); }
  g.add(shell, streaks, edge, inner, arrows);
  return { root: g, move(time: number, k: number) {
    for (let i = 0; i < n; i++) { const a = -time * (2.6 + (i % 5) * 0.5) + i * 2.4, r = radius * (0.25 + 0.72 * Math.sqrt(noise(i, 7))), h = 0.2 + noise(i, 3) * 2.1; e.set(0, -a - Math.PI / 2, 0); m.compose(p.set(Math.cos(a) * r, h, Math.sin(a) * r), q.setFromEuler(e), s.set((0.5 + noise(i, 5) * 0.8) * k + 0.001, 0.018, 0.018)); streaks.setMatrixAt(i, m); }
    streaks.instanceMatrix.needsUpdate = true; arrows.rotation.y = -time * 1.6;
    (shell.material as THREE.ShaderMaterial).uniforms.uPower.value = k; (edge.material as THREE.MeshBasicMaterial).opacity = 0.9 * k; (inner.material as THREE.MeshBasicMaterial).opacity = 0.6 * k; (streaks.material as THREE.MeshBasicMaterial).opacity = 0.7 * k; arrows.children.forEach((o) => { ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.85 * k; });
  } };
}

/** Where nothing wants to move: a cracked floor, a crystal, and dust that hangs in the air. */
export function buildZero(radius: number) {
  const g = new THREE.Group(), uniforms = { uTime: motionTime, uPower: { value: 0 }, uTight: { value: 0 } };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, uniforms,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uTight;
      vec2 h(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5); }
      float cracks(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = h(i + g); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
      void main(){ float r = length(vUv); if (r > 1.) discard; float c = 1. - smoothstep(0., .09, cracks(vUv * 4.5)), near = smoothstep(uPower * 1.1, uPower * 1.1 - .25, r), hoop = smoothstep(.035, 0., abs(r - .975)) + smoothstep(.02, 0., abs(r - mix(.95, .12, uTight))) * .9;
        vec3 col = mix(vec3(.03, .05, .16), vec3(.1, .2, .48), 1. - r) + vec3(.45, .85, 1.) * c * near * (1.15 - r * .5) + mix(vec3(.6, .9, 1.), vec3(.72, .5, 1.), r) * hoop;
        gl_FragColor = vec4(col, (.5 + c * near * .5 + hoop) * min(1., uPower * 2.)); }` }));
  floor.scale.setScalar(radius);
  const gem = new THREE.Group(), big = new THREE.Mesh(CRYSTAL, glassy("#8fdcff", 0.9)), glow = halo("#7fd4ff", 3.6, 0.55); big.scale.set(0.42, 1.05, 0.42); gem.add(big, glow);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(CRYSTAL, glassy(i % 2 ? "#a9b8ff" : "#a5e8ff", 0.7)), a = i * 1.05; s.scale.set(0.12, 0.34, 0.12); s.position.set(Math.cos(a) * 0.62, -0.1 + (i % 3) * 0.24, Math.sin(a) * 0.62); s.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); gem.add(s); }
  gem.position.y = 1.7;
  const dust = Array.from({ length: 34 }, (_, i) => { const s = new THREE.Mesh(CRYSTAL, light(i % 4 ? "#c8f0ff" : "#c4a4ff", 0.9)), a = i * 2.4, r = radius * Math.sqrt((i + 0.5) / 34) * 0.95; s.position.set(Math.cos(a) * r, 0.3 + noise(i, 2) * 2.2, Math.sin(a) * r); s.scale.setScalar(0.03 + noise(i, 4) * 0.05); g.add(s); return s; });
  g.add(floor, gem);
  return { root: g, move(time: number, age: number, k: number, after: number) {
    // everything slows down until it stands still
    const slowed = 1 - Math.exp(-age * 2.2); uniforms.uPower.value = Math.min(1, age * 4) * k; uniforms.uTight.value = Math.min(1, age / after);
    gem.rotation.y = slowed * 5; gem.scale.setScalar(Math.min(1, age * 5) * k + 0.001); gem.position.y = 1.7 + Math.sin(time * 2) * 0.04; glow.material.opacity = 0.55 * k;
    dust.forEach((s, i) => { s.rotation.y = slowed * 6 + i; s.position.y += (1 - slowed) * 0.03; (s.material as THREE.MeshBasicMaterial).opacity = 0.9 * k; });
  } };
}

/** Three rings that lock around somebody's legs. */
export function buildShackle() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const h = new THREE.Mesh(RING, light(i === 1 ? VIOLET : ICE, 0.95)); h.position.y = 0.2 + i * 0.3; g.add(h); }
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(CRYSTAL, glassy("#a5e8ff", 0.7)), a = i * 1.05; s.scale.set(0.12, 0.55 + (i % 3) * 0.16, 0.12); s.position.set(Math.cos(a), 0.25, Math.sin(a)); s.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(s); }
  return g;
}

/** All the motion around her, wound up like a spring: rings close in, stones rise. */
export function buildSpring(radius: number) {
  const g = new THREE.Group(), hoops = Array.from({ length: 7 }, (_, i) => { const h = new THREE.Mesh(RING, light(i % 2 ? VIOLET : ICE, 0.9)); g.add(h); return h; });
  const swirl = Array.from({ length: 10 }, (_, i) => { const s = new THREE.Mesh(ARC, light(i % 2 ? "#c79bff" : "#a5e8ff", 0.8)); g.add(s); return s; });
  const stones = Array.from({ length: 22 }, (_, i) => { const s = new THREE.Mesh(boulder(0.16 + noise(i, 1) * 0.2, 0.14 + noise(i, 2) * 0.16, 0.14 + noise(i, 3) * 0.16, i + 2, 3), stone({ color: "#a39a94", scale: 1.6 })); s.castShadow = true; g.add(s); return s; }), glow = halo("#9c6bff", 6, 0.5);
  glow.position.y = 1.4; g.add(glow);
  return { root: g, move(time: number, t: number) {
    const k = Math.min(1, t * 6);
    hoops.forEach((h, i) => { const a = (t * 1.7 + i / 7) % 1; h.scale.setScalar(radius * (1 - a) + 0.3); h.position.y = 0.15 + a * a * 2.4; (h.material as THREE.MeshBasicMaterial).opacity = Math.sin(a * Math.PI) * 0.95 * k; });
    swirl.forEach((s, i) => { const r = radius * (0.95 - i * 0.075) * (1 - t * 0.55); s.position.y = 0.25 + (i % 5) * 0.45 + t; s.scale.set(r, 1.6, r); s.rotation.y = time * (4 + t * 9 + (i % 3)) + i * 2.1; (s.material as THREE.MeshBasicMaterial).opacity = 0.8 * k; });
    stones.forEach((s, i) => { const a = i * 2.4 + time * (0.8 + t * 2.6), r = radius * (0.35 + noise(i, 6) * 0.6) * (1 - t * 0.3); s.position.set(Math.cos(a) * r, k * (0.3 + noise(i, 8) * 1.2 + t * (1.4 + noise(i, 9) * 1.4)), Math.sin(a) * r); s.rotation.set(time * 2 + i, time * 1.4, i); });
    glow.material.opacity = 0.25 + t * 0.6; glow.scale.setScalar(4 + t * 5);
  } };
}
