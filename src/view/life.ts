import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { spiritTime } from "./models/beasts";
import { halo, noise } from "./kit";

/** A leaf or petal along +y, slightly cupped. */
export function leafShape(wide = 0.3, cup = 0.12) {
  const at: number[] = [], rows = 7, P = (i: number, m: number) => { const t = i / (rows - 1), w = wide * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.04) ** 0.8); return [m * w, t, cup * (Math.sin(t * Math.PI * 0.7) - 0.3) + Math.abs(m) * w * 0.35]; };
  for (let i = 0; i < rows - 1; i++) for (const [a, b] of [[-1, 0], [0, 1]]) at.push(...P(i, a), ...P(i, b), ...P(i + 1, b), ...P(i, a), ...P(i + 1, b), ...P(i + 1, a));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}
export const LEAF = leafShape();
const glowing = (color: string, glow: number, opacity = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.55, side: THREE.DoubleSide, transparent: opacity < 1, opacity });
const GREEN = glowing("#8fd45a", 0.5), PETAL = glowing("#fff0cf", 0.55), HEART = glowing("#ffc84a", 1.5), BLUE = glowing("#bfe0ff", 0.6);

// a water lily: three rings of petals, opening
const ringOf = (count: number, size: number, tilt: number, turn: number) => Array.from({ length: count }, (_, i) => LEAF.clone().scale(size * 1.05, size, size).rotateX(tilt).rotateY((i / count) * Math.PI * 2 + turn));
const LILY = mergeGeometries([...ringOf(8, 0.62, 1.15, 0), ...ringOf(7, 0.5, 0.75, 0.3), ...ringOf(5, 0.36, 0.38, 0.6)]), PADS = mergeGeometries(ringOf(5, 0.7, 1.5, 0.4)), CORE = new THREE.SphereGeometry(0.12, 12, 8).translate(0, 0.12, 0);
export function lily(blue = false) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(LILY, blue ? BLUE : PETAL), new THREE.Mesh(PADS, GREEN), new THREE.Mesh(CORE, HEART));
  return g;
}

const WING = new THREE.ShapeGeometry(new THREE.Shape().moveTo(0, 0.05).bezierCurveTo(0.3, 0.55, 0.75, 0.6, 0.72, 0.25).bezierCurveTo(0.7, 0.05, 0.4, 0, 0.3, -0.02).bezierCurveTo(0.55, -0.15, 0.5, -0.5, 0.25, -0.42).bezierCurveTo(0.1, -0.38, 0.02, -0.2, 0, -0.05), 8).rotateX(-Math.PI / 2), WINGS = [glowing("#ffd98a", 0.6), glowing("#fff3d6", 0.5), glowing("#f0a65a", 0.6)];
export function butterfly(i: number, size: number) {
  const g = new THREE.Group(), wings = [1, -1].map((s) => { const m = new THREE.Mesh(WING, WINGS[i % 3]); m.scale.set(s, 1, 1); g.add(m); return m; });
  g.scale.setScalar(size);
  return { root: g, flap(time: number) { const a = 0.25 + Math.abs(Math.sin(time * 9 + i * 1.7)) * 1.05; wings[0].rotation.z = a; wings[1].rotation.z = -a; } };
}

const NOISE = "float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5); } float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }";
/** A thin glowing shell: the orb in her hand, and the dome over the garden. */
export function shell(geometry: THREE.BufferGeometry, inner: string, edge: string, fill: number) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: spiritTime, uIn: { value: new THREE.Color(inner) }, uEdge: { value: new THREE.Color(edge) }, uPower: { value: 1 }, uFill: { value: fill } },
    vertexShader: "varying vec3 vN, vE, vP; void main(){ vP = position; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: `varying vec3 vN, vE, vP; uniform float uTime, uPower, uFill; uniform vec3 uIn, uEdge; ${NOISE}
      void main(){ vec3 q = normalize(vP); float rim = pow(1. - abs(dot(normalize(vN), normalize(vE))), 2.6), swirl = n(q * 4. + vec3(0., -uTime * .35, uTime * .2)) * .6 + n(q * 9. + uTime * .3) * .4;
        gl_FragColor = vec4((uEdge * rim * 1.1 + uIn * smoothstep(.42, .8, swirl) * uFill + uIn * uFill * .22) * uPower, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geometry, material);
  m.renderOrder = 5;
  return m;
}

export function buildOrb(size: number) {
  const root = new THREE.Group(), ball = shell(new THREE.SphereGeometry(size, 32, 24), "#6fae2a", "#d8f58a", 0.3), glow = halo("#a8dc4a", size * 5, 0.24), core = halo("#ffe27a", size * 1.5, 0.4);
  root.add(ball, glow, core);
  const leaves = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(LEAF, i % 4 === 3 ? WINGS[2] : GREEN); m.scale.setScalar(size * (0.46 + noise(i, 3) * 0.26)); root.add(m); return m; }), wings = [0, 1, 2].map((i) => { const b = butterfly(i, size * 0.42); root.add(b.root); return b; });
  return {
    root,
    move(time: number, power: number) {
      leaves.forEach((m, i) => { const inside = i < 6, a = time * (inside ? 0.7 : 0.45) + i * 2.1, r = size * (inside ? 0.62 : 1.3 + noise(i, 5) * 0.35), y = Math.sin(time * 0.6 + i * 1.3) * size * (inside ? 0.55 : 0.9); m.position.set(Math.sin(a) * r, y, Math.cos(a) * r); m.rotation.set(time * 0.8 + i, a, i * 1.4); });
      wings.forEach((b, i) => { const a = -time * 0.5 + i * 2.2, r = size * (1.7 + 0.2 * Math.sin(time + i)); b.root.position.set(Math.sin(a) * r, size * (0.5 + 0.6 * Math.sin(time * 0.7 + i * 2)), Math.cos(a) * r); b.root.rotation.set(0.5, a - Math.PI / 2, 0); b.flap(time); });
      ball.material.uniforms.uPower.value = power;
      glow.material.opacity = 0.24 * power;
      core.material.opacity = (0.32 + Math.sin(time * 3) * 0.08) * power;
    },
  };
}

/** The tree of life: a trunk that splits again and again, with glowing leaves at the ends. */
let TREE: { wood: THREE.BufferGeometry; leaves: THREE.Matrix4[]; roots: THREE.BufferGeometry } | null = null;
function growTree() {
  const parts: THREE.BufferGeometry[] = [], leaves: THREE.Matrix4[] = [], under: THREE.BufferGeometry[] = [];
  let k = 0;
  const branch = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, depth: number) => {
    const side = new THREE.Vector3(noise(k, 1) - 0.5, 0.15, noise(k++, 2) - 0.5).multiplyScalar(long * 0.55), to = from.clone().addScaledVector(way, long).add(side.clone().multiplyScalar(0.4)), mid = from.clone().addScaledVector(way, long * 0.5).add(side);
    const curve = new THREE.CatmullRomCurve3([from, mid, to]), tube = new THREE.TubeGeometry(curve, 7, thick, 7), p = tube.attributes.position;
    // thinner towards the end
    for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 8) / 7, c = curve.getPointAt(Math.min(1, t)), q = new THREE.Vector3().fromBufferAttribute(p, i).sub(c).multiplyScalar(1 - t * 0.38).add(c); p.setXYZ(i, q.x, q.y, q.z); }
    parts.push(tube);
    if (depth === 0) { for (let i = 0; i < 9; i++) leaves.push(new THREE.Matrix4().compose(to.clone().add(new THREE.Vector3(noise(k, i, 3) - 0.5, noise(k, i, 4) - 0.35, noise(k, i, 5) - 0.5).multiplyScalar(1.7)), new THREE.Quaternion().setFromEuler(new THREE.Euler(noise(k, i, 6) * 6, noise(k, i, 7) * 6, noise(k, i, 8) * 6)), new THREE.Vector3().setScalar(0.3 + noise(k, i, 9) * 0.28))); return; }
    const count = depth > 2 ? 4 : 3;
    for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2 + noise(k, 9) * 2, out = depth > 2 ? 0.95 : 0.8; branch(to, way.clone().multiplyScalar(0.75).add(new THREE.Vector3(Math.cos(a) * out, 0.32, Math.sin(a) * out)).normalize(), long * 0.68, thick * 0.6, depth - 1); }
  };
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 2.7, 0.46, 3);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + noise(i, 3) * 0.4, l = 2.4 + noise(i, 4) * 2.6, bend = noise(i, 5) - 0.5; under.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.1, 0.7], [0.55, 0.22], [l * 0.6, 0.1], [l, 0.02]].map(([r, y], j) => new THREE.Vector3(Math.cos(a + bend * j * 0.25) * r, y, Math.sin(a + bend * j * 0.25) * r))), 12, 0.13, 6)); }
  return { wood: mergeGeometries(parts), leaves, roots: mergeGeometries(under) };
}
export function buildTree() {
  TREE ??= growTree();
  const root = new THREE.Group(), bark = new THREE.MeshStandardMaterial({ color: "#8a7a4e", emissive: "#b7d65a", emissiveIntensity: 0.32, roughness: 0.8, transparent: true, opacity: 0.86 }), leafy = new THREE.MeshStandardMaterial({ color: "#b8e86a", emissive: "#a6e04a", emissiveIntensity: 0.85, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const wood = new THREE.Mesh(TREE.wood, bark), roots = new THREE.Mesh(TREE.roots, bark), crown = new THREE.InstancedMesh(LEAF, leafy, TREE.leaves.length), light = new THREE.PointLight("#d8f58a", 70, 20, 1.6);
  TREE.leaves.forEach((m, i) => crown.setMatrixAt(i, m));
  wood.castShadow = true;
  light.position.y = 4;
  const shine = halo("#d8f58a", 11, 0.24);
  shine.position.y = 5.4;
  root.add(wood, roots, crown, light, shine);
  return { root, fade(k: number) { bark.opacity = 0.86 * k; leafy.opacity = 0.85 * k; shine.material.opacity = 0.24 * k; light.intensity = 70 * k; root.visible = k > 0.01; } };
}
