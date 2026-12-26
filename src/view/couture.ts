import * as THREE from "three";
import { halo, light, noise } from "./kit";

// Tiffany: crystal, silk and stage lights
const GEM = new THREE.OctahedronGeometry(1, 0), HOOP = new THREE.TorusGeometry(1, 0.012, 6, 90).rotateX(Math.PI / 2);
const gold = new THREE.MeshStandardMaterial({ color: "#e0ae58", metalness: 1, roughness: 0.24, emissive: "#5a3608", emissiveIntensity: 0.6 });
const crystal = new THREE.MeshPhysicalMaterial({ color: "#efe2ff", emissive: "#b98cff", emissiveIntensity: 0.75, roughness: 0.03, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.82, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 2 });
const lerp = (x: number, xs: number[], ys: number[]) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++; const t = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i]))), k = t * t * (3 - 2 * t); return ys[i] + (ys[i + 1] - ys[i]) * k; };

/** A net of points from a formula, u and v from 0 to 1. */
function net(nu: number, nv: number, at: (u: number, v: number) => [number, number, number], shade?: (u: number, v: number) => number) {
  const p: number[] = [], c: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, s = shade?.(u, v) ?? 1; p.push(...at(u, v)); c.push(s, s, s); uv.push(u, v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

// from the heel (0) to the toe (1): the sole goes down like a slide, the sides close over the toes
const SHOE = net(16, 20, (u, v) => {
  const open = lerp(v, [0, 0.12, 0.45, 0.66, 0.8, 1], [2.5, 2.2, 1.75, 1.9, 3.14, 3.14]), a = (u * 2 - 1) * open;
  const wide = lerp(v, [0, 0.12, 0.45, 0.72, 0.9, 1], [0.05, 0.155, 0.125, 0.19, 0.12, 0.004]), low = lerp(v, [0, 0.14, 0.5, 0.72, 1], [0.6, 0.57, 0.24, 0.03, 0.02]), tall = lerp(v, [0, 0.12, 0.45, 0.72, 0.92, 1], [0.3, 0.32, 0.2, 0.2, 0.11, 0.03]);
  return [v * 1.45 - 0.7 + (v < 0.1 ? 0.04 * (1 - v * 10) * Math.cos(a) : 0), low + (1 - Math.cos(a)) * 0.5 * tall, Math.sin(a) * wide];
});
const STILETTO = net(8, 6, (u, v) => { const a = u * Math.PI * 2, r = lerp(v, [0, 0.2, 0.7, 1], [0.036, 0.024, 0.045, 0.1]); return [Math.cos(a) * r - 0.6 + v * 0.03 + (v < 0.7 ? 0 : (v - 0.7) * 0.12), v * 0.62, Math.sin(a) * r]; });

/** A crystal high heel, about 1.4 long, toe towards +x. */
export function buildHeel(size: number) {
  const g = new THREE.Group(), shoe = new THREE.Group(), bow = new THREE.Mesh(GEM, light("#ffffff", 0.95));
  shoe.add(new THREE.Mesh(SHOE, crystal), new THREE.Mesh(STILETTO, crystal), bow);
  bow.position.set(0.42, 0.25, 0); bow.scale.set(0.05, 0.05, 0.07);
  shoe.position.y = -0.35;
  g.add(shoe, halo("#d08aff", 2.4, 0.3));
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(GEM, light(i % 2 ? "#ffd8f4" : "#ffffff", 0.95)), a = i * 2.4; s.position.set(Math.cos(a) * 0.7, -0.2 + noise(i, 1) * 0.6, Math.sin(a) * 0.35); s.scale.setScalar(0.025 + noise(i, 2) * 0.03); g.add(s); }
  g.scale.setScalar(size);
  return g;
}

/** Pink and gold light that runs behind the heel. */
export function heelTrail() {
  const g = new THREE.Group();
  [["#ff9adf", 0.3, 0], ["#ffd98a", 0.14, 0.12], ["#c78bff", 0.2, -0.12]].forEach(([c, w, z], i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(w as number, 3.4 - i * 0.6, 10, 1, true).rotateZ(Math.PI / 2).translate(-1.9, 0, z as number), light(c as string, 0.26)); g.add(m); });
  return g;
}

// Royal Gown, Glass Dress, Crimson Collection, Golden Silhouette, Celestial Dress
export const DRESS = [
  { cloth: "#5a22b8", trim: "#d86ab4", glow: "#b06aff" }, { cloth: "#8fd0f2", trim: "#d8f0ff", glow: "#7fd4ff", glass: true }, { cloth: "#96081c", trim: "#d8404a", glow: "#ff3a50" }, { cloth: "#d08a14", trim: "#f2cc62", glow: "#ffbe3a" }, { cloth: "#123cae", trim: "#5a90ee", glow: "#4a8cff" },
] as const;
const folds = (u: number, v: number, n: number) => Math.cos(u * Math.PI * 2 * n) * Math.max(0, 1 - v / 0.62) ** 1.2;
const GOWN = net(84, 26, (u, v) => {
  const a = u * Math.PI * 2, r = lerp(v, [0, 0.16, 0.36, 0.56, 0.66, 0.74, 0.84, 0.92, 1], [0.8, 0.68, 0.46, 0.26, 0.165, 0.15, 0.2, 0.215, 0.17]) + folds(u, v, 11) * 0.085 + folds(u, v, 17) * 0.03, flat = v > 0.6 ? 0.78 : 1;
  return [Math.cos(a) * r, v * 1.5 + folds(u, v, 11) * 0.03 + (v > 0.93 ? (Math.abs(Math.sin(a)) * 0.05 - 0.03) * (v - 0.93) * 14 : 0), Math.sin(a) * r * flat];
}, (u, v) => 0.62 + 0.38 * (0.5 + 0.5 * folds(u, v, 11)) + Math.max(0, v - 0.6) * 0.3);
const OVER = net(60, 14, (u, v) => { const a = 0.5 + u * (Math.PI * 2 - 1), d = 1 - v, r = 0.19 + 0.62 * d ** 1.25 + Math.cos(a * 8) * 0.07 * d; return [Math.cos(a) * r, 1.0 - d * 0.62 + Math.cos(a * 8) * 0.03 * d, Math.sin(a) * r]; }, (_, v) => 0.75 + v * 0.25);

/** A gown that wears itself. */
export function buildDress(look: number, size: number) {
  const { cloth, trim, glow, ...rest } = DRESS[look], g = new THREE.Group(), body = new THREE.Group(), glass = "glass" in rest;
  const silk = new THREE.MeshPhysicalMaterial({ color: cloth, vertexColors: true, side: THREE.DoubleSide, roughness: glass ? 0.05 : 0.34, metalness: look === 3 ? 0.55 : 0.05, sheen: 0.6, sheenColor: new THREE.Color(trim), emissive: cloth, emissiveIntensity: glass ? 0.16 : 0.1, transparent: true, opacity: glass ? 0.72 : 1, flatShading: glass });
  const satin = new THREE.MeshPhysicalMaterial({ color: trim, vertexColors: true, side: THREE.DoubleSide, roughness: 0.3, emissive: trim, emissiveIntensity: 0.03, transparent: true, opacity: glass ? 0.4 : 0.92 });
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.016, 6, 40).rotateX(Math.PI / 2), gold), top = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.011, 6, 40).rotateX(Math.PI / 2), gold);
  belt.position.y = 1.02; top.position.y = 1.47; top.scale.z = 0.78;
  body.add(new THREE.Mesh(GOWN, silk), new THREE.Mesh(OVER, satin), belt, top);
  for (let i = 0; i < 16; i++) { const s = new THREE.Mesh(GEM, light(i % 3 ? trim : "#ffffff", 0.9)), a = i * 2.4, h = noise(i, look) * 0.95, r = lerp(h / 1.5, [0, 0.16, 0.36, 0.56, 0.66], [0.86, 0.74, 0.52, 0.32, 0.2]); s.position.set(Math.cos(a) * r, h, Math.sin(a) * r); s.scale.setScalar(0.014 + noise(i, 3) * 0.02); body.add(s); }
  const shine = halo(glow, 3.2, 0.5);
  shine.position.y = 0.8;
  g.add(body, shine);
  g.scale.setScalar(size);
  return { root: g, body, see(k: number) { silk.opacity = (glass ? 0.72 : 1) * k; satin.opacity = (glass ? 0.4 : 0.92) * k; shine.material.opacity = 0.5 * k; g.visible = k > 0.02; } };
}

const spinning = (fragment: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms, vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `varying vec2 vP; uniform float uTime, uPower;\n${fragment}` });
const FLOOR = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** One act of the show. move(time, age, how much of it is left) */
export type Act = { root: THREE.Group; move: (time: number, age: number, left: number) => void };

/** The storm: silk, ribbons and pins that go round and round. */
export function buildStorm(radius: number, grand: boolean): Act {
  const g = new THREE.Group(), uniforms = { uTime: { value: 0 }, uPower: { value: 0 } };
  const floor = new THREE.Mesh(FLOOR, spinning(`void main(){ float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), s = .5 + .5 * sin(a * 3. + log(r + .06) * 7. + uTime * 7.), t = .5 + .5 * sin(a * 5. + log(r + .06) * 11. + uTime * 9.);
    vec3 c = mix(vec3(.2, .05, .42), vec3(.85, .32, .8), s * s) + vec3(1., .75, .35) * pow(t, 10.) * .9; float edge = smoothstep(.045, 0., abs(r - .965)); c += vec3(1., .7, .95) * edge; gl_FragColor = vec4(c, ((.28 + s * .42) * smoothstep(1., .8, r) + edge) * uPower); }`, uniforms));
  floor.scale.setScalar(radius);
  const colours = ["#8a4fe0", "#ff9ad2", "#f2c25a", "#e8e4ff", "#c0284e"], scarves = Array.from({ length: grand ? 18 : 13 }, (_, i) => {
    const long = 1.5 + noise(i, 1) * 1.6, wide = 0.3 + noise(i, 2) * 0.35;
    const m = new THREE.Mesh(net(18, 3, (u, v) => { const a = (u - 0.5) * long; return [Math.cos(a) - 1, Math.sin(u * 9 + i) * 0.14 + (v - 0.5) * wide * (1 - u * 0.45), Math.sin(a)]; }, (u) => 0.7 + 0.3 * Math.sin(u * 14 + i)), new THREE.MeshStandardMaterial({ color: colours[i % 5], emissive: colours[i % 5], emissiveIntensity: 0.35, vertexColors: true, roughness: 0.4, side: THREE.DoubleSide, transparent: true }));
    g.add(m);
    return m;
  });
  const dresses = [0, 2, 3].slice(0, grand ? 3 : 2).map((look) => { const d = buildDress(look, 0.95); g.add(d.root); return d; });
  const pins = Array.from({ length: 8 }, () => { const p = new THREE.Group(), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.004, 0.8, 6), gold), head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), gold); head.position.y = 0.42; p.add(stick, head); g.add(p); return p; });
  const hoops = [0.55, 0.85].map((r) => { const h = new THREE.Mesh(HOOP, light(grand ? "#ffd98a" : "#ff9ae0", 0.7)); h.scale.setScalar(radius * r); g.add(h); return h; });
  g.add(floor);
  return { root: g, move(time, age, left) {
    const k = Math.min(1, age * 5, left * 3), pull = grand ? Math.max(0, 1 - age * 2.4) : 0;
    uniforms.uTime.value = time; uniforms.uPower.value = k;
    scarves.forEach((m, i) => { const r = radius * (0.25 + 0.68 * ((i * 0.618) % 1)) * (1 + pull * 0.35), h = 0.35 + noise(i, 4) * 2.1; m.position.set(0, h + Math.sin(time * 3 + i) * 0.16, 0); m.rotation.set(Math.sin(i) * 0.2, -time * (3.2 + (i % 4) * 0.7) + i * 2.4, Math.cos(i * 2) * 0.2); m.position.x = Math.cos(m.rotation.y) * (r - 1); m.position.z = -Math.sin(m.rotation.y) * (r - 1); m.scale.setScalar(k + 0.001); (m.material as THREE.MeshStandardMaterial).opacity = k; });
    dresses.forEach((d, i) => { const a = -time * 2.6 + (i / dresses.length) * Math.PI * 2, r = radius * 0.48; d.root.position.set(Math.cos(a) * r, 0.5 + Math.sin(time * 2 + i) * 0.2, Math.sin(a) * r); d.root.rotation.set(Math.sin(a) * 0.35, time * 5, Math.cos(a) * 0.35); d.see(k); });
    pins.forEach((p, i) => { const a = -time * 4.4 + i * 0.785, r = radius * (0.6 + (i % 3) * 0.13); p.position.set(Math.cos(a) * r, 0.7 + (i % 4) * 0.5, Math.sin(a) * r); p.rotation.set(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3); p.scale.setScalar(k + 0.001); });
    hoops.forEach((h, i) => { h.position.y = 0.2 + i * 0.9 + Math.sin(time * 2 + i) * 0.1; h.scale.setScalar(radius * (0.55 + i * 0.3) * (1 + pull * 0.6)); (h.material as THREE.MeshBasicMaterial).opacity = 0.7 * k; });
  } };
}

/** The Grand Collection: a round stage with lights, ropes and room for five dresses. */
export function buildVenue(radius: number, seconds: number): Act & { place: (look: number) => void } {
  const g = new THREE.Group(), uniforms = { uTime: { value: 0 }, uPower: { value: 0 }, uHeat: { value: 0 } };
  const floor = new THREE.Mesh(FLOOR, spinning(`uniform float uHeat; float ring(float r, float at, float w){ return smoothstep(w, 0., abs(r - at)); }
    void main(){ float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), rays = smoothstep(.93, 1., cos(a * 10.)) * step(.3, r) * step(r, .86), gold = ring(r, .975, .02) + ring(r, .9, .008) + ring(r, .3, .012) + ring(r, .26, .006) + rays * .7;
      float tile = smoothstep(.0, .06, abs(fract(r * 6.) - .5) - .44) * .15, spark = pow(fract(sin(dot(floor(vP * 30.), vec2(12.9, 78.2))) * 43758.5 + uTime * .3), 24.) * smoothstep(.22, .0, length(fract(vP * 30.) - .5)), sweep = pow(.5 + .5 * cos(a * 2. - uTime * 1.6), 6.) * .3;
      vec3 marble = mix(vec3(.05, .015, .11), vec3(.15, .05, .2), .5 + .5 * sin(vP.x * 7. + sin(vP.y * 9.) * 1.6)) * (1. - tile) + vec3(.5, .16, .42) * sweep * .7, c = marble + vec3(.95, .5, .1) * gold + vec3(1., .8, .5) * spark; c = mix(c, vec3(1.3, .8, 1.1), uHeat * (.2 + .7 * (1. - r)));
      gl_FragColor = vec4(c, min(1., .8 + gold) * uPower); }`, uniforms));
  floor.scale.setScalar(radius);
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.12, 1.5, 10).translate(0, 0.75, 0), gold, 20), knobs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 14, 10), light("#ffe9b0", 0.95), 20), m = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; m.makeTranslation(Math.cos(a) * radius, 0, Math.sin(a) * radius); posts.setMatrixAt(i, m); m.makeTranslation(Math.cos(a) * radius, 1.6, Math.sin(a) * radius); knobs.setMatrixAt(i, m); }
  const rope = new THREE.Mesh(net(200, 6, (u, v) => { const a = u * Math.PI * 2, sag = Math.abs(Math.sin(a * 10)) * 0.42, b = v * Math.PI * 2; return [Math.cos(a) * (radius + Math.cos(b) * 0.055), 1.36 - sag + Math.sin(b) * 0.055, Math.sin(a) * (radius + Math.cos(b) * 0.055)]; }), new THREE.MeshStandardMaterial({ color: "#a3164c", roughness: 0.7, emissive: "#5c0a2c", emissiveIntensity: 0.6 }));
  const beams = DRESS.map((d, i) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.5, 13, 28, 1, true).translate(0, 6.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(d.glow) }, uPower: { value: 0 } },
      vertexShader: "varying float vH; varying vec3 vN, vE; void main(){ vH = position.y / 13.; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vH; varying vec3 vN, vE; uniform vec3 uColor; uniform float uPower; void main(){ float k = pow(abs(dot(vN, vE)), 1.6) * (1. - vH) * (.35 + .65 * smoothstep(0., .1, vH)); gl_FragColor = vec4(uColor * k * uPower, 1.); }" }));
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2; b.position.set(Math.cos(a) * radius * 0.58, 0, Math.sin(a) * radius * 0.58); g.add(b);
    return b;
  });
  const shown: { d: ReturnType<typeof buildDress>; at: number }[] = [];
  let now = 0;
  g.add(floor, posts, knobs, rope);
  return { root: g,
    // a dress that has landed takes its place under its own light
    place(look) { const d = buildDress(look, 1.55); d.root.position.copy(beams[look].position); g.add(d.root); shown.push({ d, at: now }); beams[look].userData.on = now; },
    move(time, age, left) {
      now = age;
      const k = Math.min(1, age * 4, Math.max(0, left * 3)), end = Math.max(0, 1 - (seconds - age) / 0.8);
      uniforms.uTime.value = time; uniforms.uPower.value = k; uniforms.uHeat.value = age < seconds ? end * end : 1;
      posts.scale.y = knobs.scale.y = rope.scale.y = Math.min(1, age * 4) * k + 0.001;
      beams.forEach((b, i) => { const on = b.userData.on as number | undefined, u = (b.material as THREE.ShaderMaterial).uniforms; u.uPower.value = (on === undefined ? 0.12 : 0.34 + Math.max(0, 1 - (age - on) * 2) * 0.9 + end * 0.6) * k; b.rotation.set(Math.sin(time * 0.9 + i) * 0.07, 0, Math.cos(time * 0.8 + i * 2) * 0.07); });
      for (const s of shown) { const t = Math.min(1, (age - s.at) * 3); s.d.see(t * k * 0.95); s.d.root.rotation.y = time * 1.5; s.d.root.position.y = 0.15 + Math.sin(time * 2 + s.at) * 0.08 + end * 1.4; s.d.root.scale.setScalar(1.55 * (0.6 + 0.4 * t) * (1 + end * 0.2)); }
    } };
}

/** A dress on its way down to somebody. */
export function buildFalling(look: number, time: number): Act {
  const g = new THREE.Group(), d = buildDress(look, 1.9), ring = new THREE.Mesh(HOOP, light(DRESS[look].glow, 0.95)), beam = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 12, 24, 1, true).translate(0, 6, 0), light(DRESS[look].glow, 0.22));
  g.add(d.root, ring, beam);
  return { root: g, move(now, age, left) {
    const t = Math.min(1, age / time), after = Math.max(0, age - time) / 0.35;
    d.root.position.y = 9 * (1 - t) ** 1.6; d.root.rotation.y = now * 7; d.see(Math.min(1, age * 8) * Math.max(0, 1 - after)); d.root.scale.setScalar(1.9 * (1 + after * 0.45));
    ring.position.y = 0.12; ring.scale.setScalar(0.6 + 1.9 * (1 - t) + after * 2.4); (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - after); (beam.material as THREE.MeshBasicMaterial).opacity = 0.22 * Math.max(0, Math.min(1, left * 3)); beam.scale.set(1 - after * 0.8, 1, 1 - after * 0.8);
  } };
}

/** The little make-up mirror, open, with powder coming out. */
export function buildCompact(): Act {
  const g = new THREE.Group(), base = new THREE.Group(), lid = new THREE.Group(), rim = new THREE.TorusGeometry(0.42, 0.05, 10, 44).rotateX(Math.PI / 2), disc = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 44);
  base.add(new THREE.Mesh(rim, gold), new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: "#ffb3cf", emissive: "#ff8fbd", emissiveIntensity: 0.6, roughness: 0.9 })));
  lid.add(new THREE.Mesh(rim, gold), new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: "#eaf6ff", metalness: 1, roughness: 0.03, emissive: "#9fc8ff", emissiveIntensity: 0.5 })));
  lid.children.forEach((c) => { c.position.z = -0.42; });
  const hinge = new THREE.Group(); hinge.position.set(0, 0.06, -0.42); hinge.add(lid);
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(GEM, light("#ffffff", 0.95)), a = (i / 4) * Math.PI * 2; s.position.set(Math.cos(a) * 0.47, 0, Math.sin(a) * 0.47); s.scale.setScalar(0.06); base.add(s); }
  const puff = Array.from({ length: 16 }, (_, i) => { const h = halo(i % 3 ? "#ffb8dc" : "#ffe6b8", 0.7 + noise(i, 1) * 0.8, 0.5); g.add(h); return h; }), shine = halo("#ffc4e4", 2.2, 0.25);
  g.add(base, hinge, shine);
  return { root: g, move(time, age, left) {
    const k = Math.min(1, age * 6, left * 4), open = Math.min(1, age * 4);
    hinge.rotation.x = -open * 1.75; base.scale.setScalar(k + 0.001); hinge.scale.setScalar(k + 0.001); g.rotation.y = time * 0.9; shine.material.opacity = 0.25 * k;
    puff.forEach((h, i) => { const t = Math.min(1, age * 1.3), a = i * 2.4; h.position.set(Math.cos(a) * t * (0.5 + noise(i, 2) * 1.2), 0.1 + t * (noise(i, 3) * 1.4 - 0.9), Math.sin(a) * t * (0.5 + noise(i, 2) * 1.2)); h.material.opacity = 0.5 * (1 - t) * Math.min(1, age * 8); });
  } };
}

/** Defensive Mode: the gown spins gold and silk around her. */
export function buildGuard() {
  const g = new THREE.Group(), uniforms = { uTime: { value: 0 }, uPower: { value: 1 } };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.75, 40, 26), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: "varying vec3 vN, vE, vP; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `varying vec3 vN, vE, vP; uniform float uTime, uPower; void main(){ float rim = pow(1. - abs(dot(vN, vE)), 2.4), a = atan(vP.z, vP.x), silk = pow(.5 + .5 * sin(a * 4. + vP.y * 3.4 - uTime * 2.6), 8.); gl_FragColor = vec4((vec3(1., .74, .34) * rim * 1.1 + vec3(1., .5, .86) * silk * (.12 + rim)) * uPower, 1.); }` }));
  const bands = [0, 1, 2].map((i) => { const b = new THREE.Mesh(net(70, 2, (u, v) => { const a = u * 4.6; return [Math.cos(a) * 1.8, (u - 0.5) * 1.3 + (v - 0.5) * 0.24 * Math.sin(u * Math.PI), Math.sin(a) * 1.8]; }), light(["#ffd98a", "#ff9ae0", "#c99bff"][i], 0.6)); (b.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; g.add(b); return b; });
  shell.position.y = 1.35;
  g.add(shell);
  return { root: g, move(time: number, k: number) { uniforms.uTime.value = time; uniforms.uPower.value = k; bands.forEach((b, i) => { b.position.y = 1.35; b.rotation.set(Math.sin(time + i) * 0.2, time * (2 + i * 0.5) + i * 2.1, 0); (b.material as THREE.MeshBasicMaterial).opacity = 0.6 * k; }); } };
}
