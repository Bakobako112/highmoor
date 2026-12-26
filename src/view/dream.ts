import * as THREE from "three";
import { fuse, halo, lathe, mat, mesh, noise } from "./kit";

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const ball = (r: number, n = 22) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));

// a paw print, drawn once
let print: THREE.Texture | null = null;
export function pawPrint() {
  if (print) return print;
  const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }), x = c.getContext("2d")!;
  x.shadowColor = "#fff"; x.shadowBlur = 9; x.fillStyle = "#fff";
  for (const [px, py, w, h, a] of [[27, 58, 12, 16, -0.45], [49, 33, 12, 17, -0.12], [79, 33, 12, 17, 0.12], [101, 58, 12, 16, 0.45]]) { x.beginPath(); x.ellipse(px, py, w, h, a, 0, 7); x.fill(); }
  x.beginPath(); x.moveTo(64, 56); x.bezierCurveTo(84, 56, 94, 82, 96, 94); x.bezierCurveTo(97, 112, 78, 108, 64, 105); x.bezierCurveTo(50, 108, 31, 112, 32, 94); x.bezierCurveTo(34, 82, 44, 56, 64, 56); x.fill();
  return (print = new THREE.CanvasTexture(c));
}
export const RAINBOW = ["#ff7a8a", "#ffb45a", "#ffe870", "#7ff0a0", "#6cc8ff", "#c08cff"];
export function printSprite(color: string, size: number, opacity = 0.9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pawPrint(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

/** Bands of colour that run along a curve, bright in the middle and gone at the ends. */
export function rainbow(points: THREE.Vector3[], wide: number, up = V(0, 1, 0)) {
  const curve = new THREE.CatmullRomCurve3(points), n = 40, at: number[] = [], uv: number[] = [], index: number[] = [], p = new THREE.Vector3(), t = new THREE.Vector3(), side = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p); curve.getTangentAt(i / n, t); side.crossVectors(t, up).normalize();
    for (const s of [-1, 1]) { at.push(p.x + side.x * wide * s, p.y + side.y * wide * s, p.z + side.z * wide * s); uv.push(i / n, (s + 1) / 2); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const m = new THREE.Mesh(g, rainbowSkin());
  m.frustumCulled = false;
  return m;
}
export const dreamTime = { value: 0 };
export function rainbowSkin(power = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: dreamTime, uPower: { value: power } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower;
      void main(){ float h = vUv.y * .82; vec3 c = clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); c = mix(vec3(1.), c, .72);
        float flow = .7 + .3 * sin(vUv.x * 26. - uTime * 11. + vUv.y * 5.), a = smoothstep(0., .25, vUv.x) * smoothstep(1., .55, vUv.x) * smoothstep(0., .14, vUv.y) * smoothstep(1., .86, vUv.y);
        gl_FragColor = vec4(c * flow * 1.15, a * uPower); }`,
  });
}

/** The gigantic kitten paw. It flies along +z, pads first. */
export function buildPaw(size: number) {
  const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: "#fff4fb", emissive: "#ffb8e0", emissiveIntensity: 0.32, roughness: 0.9 }), pink = new THREE.MeshPhysicalMaterial({ color: "#ff7d98", emissive: "#ff4a78", emissiveIntensity: 0.5, roughness: 0.3, clearcoat: 0.6 }), claw = mat("#fff0dc", { glow: 0.4, rough: 0.3 });
  const part = (geometry: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => { const o = mesh(geometry, m, g, x, y, z); o.scale.set(sx, sy, sz); o.castShadow = false; return o; };
  const round = ball(1);
  part(round, white, 0, -0.08, 0, 0.66, 0.6, 0.5);
  part(round, white, 0, -0.18, -0.45, 0.5, 0.48, 0.7);
  for (const [x, y] of [[-0.6, 0.2], [-0.23, 0.52], [0.23, 0.52], [0.6, 0.2]]) {
    part(round, white, x, y, 0.1, 0.26, 0.31, 0.33);
    part(round, pink, x, y - 0.015, 0.33, 0.145, 0.185, 0.13);
    part(new THREE.ConeGeometry(0.045, 0.2, 10).rotateX(0.9), claw, x * 1.1, y + 0.28, 0.24, 1, 1, 1);
  }
  // the big pad is three lobes
  for (const [x, y, r] of [[0, 0.02, 0.23], [-0.18, -0.17, 0.19], [0.18, -0.17, 0.19]]) part(round, pink, x, y, 0.4, r, r * 0.95, 0.13);
  // tufts of fur along the wrist
  for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 0.46, o = part(new THREE.ConeGeometry(0.09, 0.34, 6).translate(0, 0.12, 0), white, Math.cos(a) * r, -0.16 + Math.sin(a) * r * 0.95, -0.35 - noise(i, 3) * 0.6, 1, 1, 0.5); o.rotation.set(-1.9, 0, 0); o.rotateOnWorldAxis(V(0, 0, 1), a - Math.PI / 2); }
  fuse(g);
  g.add(halo("#ffb0e8", 2.6, 0.4));
  const trails = [0, 1, 2].map((k) => { const a = (k / 3) * Math.PI * 2, r = rainbow(Array.from({ length: 9 }, (_, i) => { const t = i / 8, b = a + t * 3.6; return V(Math.cos(b) * (0.42 + t * 0.35), -0.1 + Math.sin(b) * (0.42 + t * 0.35), -0.3 - t * 3.1); }), 0.2, V(Math.cos(a), Math.sin(a), 0.3)); g.add(r); return r; });
  g.scale.setScalar(size);
  return { root: g, trails };
}

/** Her cannon. The muzzle points along +z, her hand is at the middle of the grip. */
export function buildCannon() {
  const root = new THREE.Group(), body = new THREE.Group();
  const silver = mat("#aeb0c4", { metal: 0.85, rough: 0.3 }), red = mat("#a8404a", { metal: 0.45, rough: 0.38 }), teal = mat("#5f8f96", { metal: 0.7, rough: 0.36 }), gold = mat("#d79a3c", { metal: 0.95, rough: 0.28 }), wood = mat("#5a3524", { rough: 0.6 }), pinkish = mat("#d06a78", { rough: 0.5 }), dark = mat("#2a2230", { rough: 0.6 });
  const pad = new THREE.MeshStandardMaterial({ color: "#ffc95a", emissive: "#ffa52e", emissiveIntensity: 1.6, roughness: 0.3 }), inside = new THREE.MeshBasicMaterial({ color: "#ffe2a0", toneMapped: false });
  const tube = (r1: number, r2: number, long: number, m: THREE.Material, z: number, start = 0, length = Math.PI * 2, open = false) => mesh(new THREE.CylinderGeometry(r2, r1, long, 40, 1, open, start, length).rotateX(Math.PI / 2), m, body, 0, 0.13, z);
  // grip and frame
  const shape = new THREE.Shape().moveTo(0.035, 0.05).bezierCurveTo(0.04, -0.02, 0.02, -0.06, 0.012, -0.115).lineTo(-0.055, -0.115).bezierCurveTo(-0.06, -0.06, -0.05, 0, -0.03, 0.05).closePath();
  mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 4, curveSegments: 16 }).translate(0, 0, -0.015).rotateY(-Math.PI / 2), wood, body);
  mesh(new THREE.BoxGeometry(0.058, 0.018, 0.088), silver, body, 0, -0.122, -0.02);
  const frame = new THREE.Shape().moveTo(-0.075, 0.05).lineTo(0.12, 0.045).lineTo(0.15, 0.09).lineTo(0.15, 0.2).lineTo(0.02, 0.215).bezierCurveTo(-0.06, 0.2, -0.085, 0.13, -0.075, 0.05);
  mesh(new THREE.ExtrudeGeometry(frame, { depth: 0.062, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 4, curveSegments: 16 }).translate(0, 0, -0.031).rotateY(-Math.PI / 2), teal, body);
  mesh(new THREE.TorusGeometry(0.042, 0.008, 10, 30).rotateY(Math.PI / 2), teal, body, 0, 0.012, 0.07);
  mesh(new THREE.CapsuleGeometry(0.006, 0.03, 4, 8), gold, body, 0, 0.018, 0.062).rotation.x = -0.3;
  // barrel: silver above, red below, held by gold rings
  tube(0.112, 0.118, 0.34, silver, 0.31, Math.PI / 2, Math.PI);
  tube(0.112, 0.118, 0.34, red, 0.31, -Math.PI / 2, Math.PI);
  tube(0.085, 0.112, 0.05, red, 0.12);
  tube(0.122, 0.122, 0.04, gold, 0.155); tube(0.122, 0.126, 0.03, red, 0.475);
  for (const s of [1, -1]) {
    // a bracket like cat ears along the side, and a cat badge
    const line = [V(s * 0.119, 0.04, 0.2), V(s * 0.124, 0.13, 0.215), V(s * 0.122, 0.165, 0.245), V(s * 0.126, 0.145, 0.275), V(s * 0.126, 0.145, 0.33), V(s * 0.122, 0.17, 0.36), V(s * 0.124, 0.13, 0.39), V(s * 0.119, 0.04, 0.41)];
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, false, "catmullrom", 0.1), 60, 0.0095, 8), silver, body);
    const badge = new THREE.Group(); badge.position.set(s * 0.086, 0.215, 0.41); badge.rotation.z = -s * 0.72; badge.rotation.y = s * Math.PI / 2; body.add(badge);
    mesh(ball(0.024), gold, badge).scale.set(1, 0.85, 0.4);
    for (const m of [1, -1]) mesh(new THREE.ConeGeometry(0.011, 0.024, 4), gold, badge, m * 0.014, 0.023);
    // the glowing paw on the frame
    const seal = new THREE.Group(); seal.position.set(s * 0.047, 0.125, 0.045); seal.rotation.y = s * Math.PI / 2; body.add(seal);
    mesh(new THREE.TorusGeometry(0.05, 0.006, 10, 40), silver, seal);
    mesh(new THREE.CircleGeometry(0.048, 40), mat("#b04a9a", { glow: 0.7, rough: 0.3 }), seal, 0, 0, 0.001);
    mesh(ball(0.018), pad, seal, 0, -0.01, 0.004).scale.set(1.1, 0.95, 0.3);
    for (const [x, y] of [[-0.026, 0.008], [-0.01, 0.026], [0.01, 0.026], [0.026, 0.008]]) mesh(ball(0.008), pad, seal, x, y, 0.004).scale.set(0.85, 1.15, 0.4);
  }
  // ears on the back ring, and a tiny cat on top
  for (const s of [1, -1]) { const ear = mesh(new THREE.ConeGeometry(0.034, 0.085, 4, 1).rotateY(Math.PI / 4), gold, body, s * 0.062, 0.275, 0.14); ear.rotation.z = -s * 0.3; ear.scale.z = 0.45; const inner = mesh(new THREE.ConeGeometry(0.02, 0.055, 4, 1).rotateY(Math.PI / 4), pinkish, body, s * 0.062, 0.268, 0.149); inner.rotation.z = -s * 0.3; inner.scale.z = 0.4; }
  const top = new THREE.Group(); top.position.set(0, 0.27, 0.23); body.add(top); mesh(ball(0.03), gold, top).scale.set(1.05, 0.9, 0.9); for (const m of [1, -1]) { mesh(new THREE.ConeGeometry(0.012, 0.026, 6), gold, top, m * 0.018, 0.03); mesh(ball(0.004, 8), dark, top, m * 0.011, 0.004, 0.026); }
  // the muzzle is a paw: a thick ring and four toes with glowing pads
  mesh(lathe([[0.1, -0.04], [0.14, -0.035], [0.158, 0], [0.15, 0.035], [0.118, 0.042], [0.1, 0.02], [0.1, -0.04]], 44).rotateX(Math.PI / 2), silver, body, 0, 0.12, 0.52);
  for (const [x, y, r] of [[-0.15, 0.19, 0.05], [-0.064, 0.268, 0.058], [0.064, 0.268, 0.058], [0.15, 0.19, 0.05]]) {
    mesh(ball(r), silver, body, x, y, 0.51).scale.set(1, 1.12, 0.72);
    mesh(ball(r * 0.56), pad, body, x, y, 0.512 + r * 0.52).scale.set(0.85, 1.1, 0.6);
    mesh(new THREE.ConeGeometry(0.012, 0.05, 8), silver, body, x * 1.12, y + r * 1.15, 0.5).rotation.z = -x * 2;
  }
  mesh(new THREE.CircleGeometry(0.1, 40), inside, body, 0, 0.125, 0.45).castShadow = false;
  fuse(body);
  root.add(body);
  // two charms on little chains
  const charms = ([[0.23, "#8a8fb8", true], [0.36, "#c89a5a", false]] as const).map(([z, color, cat], i) => {
    const c = new THREE.Group(), m = mat(color, { metal: 0.5, rough: 0.4 });
    c.position.set(0.02, 0.012, z);
    for (let k = 0; k < 3; k++) mesh(new THREE.TorusGeometry(0.0065, 0.0018, 6, 14), gold, c, 0, -0.008 - k * 0.011).rotation.y = (k % 2) * Math.PI / 2;
    mesh(ball(0.022, 16), m, c, 0, -0.062); for (const s of [1, -1]) { if (cat) mesh(new THREE.ConeGeometry(0.009, 0.02, 6), m, c, 0, -0.041, s * 0.013); else mesh(ball(0.011, 10), m, c, 0, -0.064, s * 0.024).scale.set(0.6, 1.4, 0.6); mesh(ball(0.0032, 8), dark, c, 0.02, -0.059, s * 0.008); }
    if (cat) { mesh(new THREE.CapsuleGeometry(0.011, 0.02, 4, 10).rotateX(Math.PI / 2), m, c, 0, -0.092, -0.008); }
    root.add(c);
    return { c, start: i * 1.7 };
  });
  const fire = halo("#ffd27a", 0.42, 0.7), light = new THREE.PointLight("#ffb7e6", 3, 6, 1.8);
  fire.position.set(0, 0.125, 0.57); light.position.set(0, 0.13, 0.75);
  root.add(fire, light);
  return { root, charms, fire, light, pad, inside, muzzle: V(0, 0.125, 0.62) };
}
