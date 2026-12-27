import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { boulder, stone, sunDisc } from "../surface";
import { buildCannon, printSprite, RAINBOW } from "../dream";
import { buildOrb } from "../life";
import { buildBats, buildBeast } from "./beasts";
import { body, crescentShape, ease, halo, joint, lathe, light as shining, mat, mesh, noise, starShape, type Rig } from "../kit";
import { buildHeel } from "../couture";
import { growFur } from "../fur";

type Clip = { frames: number; speed: number; height: number[]; rotation: string };
let motion: { fps: number; bones: string[]; clips: Record<string, Clip & { q: Int16Array }> };
const people = new Map<string, THREE.Object3D>();

export async function loadMotion() {
  const m = await (await fetch("models/motion.json")).json();
  for (const c of Object.values(m.clips) as (Clip & { q: Int16Array })[]) c.q = new Int16Array(Uint8Array.from(atob(c.rotation), (x) => x.charCodeAt(0)).buffer);
  motion = m;
}

export async function loadPerson(name: string, progress: (part: number) => void) {
  const loader = new GLTFLoader().register((parser) => {
    // plain image loading works on more sites than the default
    parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
    return { name: "plain images" };
  });
  const g = await loader.loadAsync(`models/${name}.glb`, (e) => progress(e.total ? Math.min(1, e.loaded / e.total) : 0.5));
  prepare(g.scene);
  people.set(name, g.scene);
}

/** A copy of somebody who doesn't move like a person. */
export function creature(name: string) {
  const model = clone(people.get(name)!), bones: Record<string, THREE.Bone> = {};
  model.traverse((o) => { if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone; });
  return { model, bones };
}

function prepare(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    const m = o.material as THREE.MeshStandardMaterial;
    for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 8;
    if (m.name === "skin") {
      m.color.set("#ffe9dc");
      // light bleeds a little through skin, red the furthest
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace(
          /reflectedLight\.directDiffuse \+= irradiance \*/, "vec3 bleed = vec3(.4,.15,.09); reflectedLight.directDiffuse += saturate((dot(geometryNormal, directLight.direction) + bleed) / (1. + bleed)) * directLight.color *"));
      };
    }
    if (m.name === "eyes" || m.name === "eyebrows" || m.name === "eyelashes") { o.castShadow = false; m.depthWrite = m.name === "eyes"; o.renderOrder = m.name === "eyes" ? 1 : 2; }
    // the clear lens in front must not hide the iris behind it
    if (m.name === "eyes") { m.roughness = 0.32; m.envMapIntensity = 0.9; m.alphaTest = 0.1; }
    if (m.name === "cape" || m.name.endsWith("petals") || m.name.startsWith("veil")) { o.castShadow = false; m.depthWrite = false; o.renderOrder = m.name === "cape" ? 3 : 4; }
    if (m.name === "locks" || m.name === "strands") { m.alphaToCoverage = true; m.alphaTest = 0.35; m.envMapIntensity = 0.7; }
    if (m.name === "hair") { m.alphaToCoverage = true; m.alphaTest = 0.3; m.envMapIntensity = 0.7; }
  });
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
const smooth = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), DIR = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** A person driven by recorded motion, with hand-made poses layered on top. */
function person(name: string) {
  const model = clone(people.get(name)!);
  const bones: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Vector3> = {};
  model.traverse((o) => { if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone; });
  for (const s of ["Left", "Right"]) for (const [a, b] of [["arm", "forearm"], ["forearm", "hand"], ["thigh", "shin"], ["shin", "foot"]]) rest[a + s] = bones[b + s].position.clone().normalize();
  const hipsY = bones.hips.position.y, bounce = hipsY < 0.8 ? hipsY / 0.9 : 1; // short legs bounce less

  function sample(clip: string, seconds: number, weight: number) {
    const c = motion.clips[clip], f = ((seconds * motion.fps) % c.frames + c.frames) % c.frames, i = Math.floor(f), j = (i + 1) % c.frames, n = motion.bones.length;
    motion.bones.forEach((bone, k) => {
      const a = (i * n + k) * 4, b = (j * n + k) * 4;
      Q.set(c.q[a], c.q[a + 1], c.q[a + 2], c.q[a + 3]).normalize();
      Q2.set(c.q[b], c.q[b + 1], c.q[b + 2], c.q[b + 3]).normalize();
      Q.slerp(Q2, f - i);
      if (weight >= 1) bones[bone].quaternion.copy(Q); else bones[bone].quaternion.slerp(Q, weight);
    });
    const h = c.height[i] + (c.height[j] - c.height[i]) * (f - i);
    bones.hips.position.y = weight >= 1 ? hipsY + h * bounce : bones.hips.position.y + (hipsY + h * bounce - bones.hips.position.y) * weight;
  }
  /** Points a limb in a direction, as seen by the person: x is their left, y up, z ahead. */
  function point(bone: string, to: THREE.Vector3, weight = 1) {
    if (weight <= 0) return;
    let p: THREE.Object3D | null = bones[bone].parent;
    Q2.identity();
    while (p && p !== model) { Q2.premultiply(p.quaternion); p = p.parent; }
    DIR.copy(to).normalize().applyQuaternion(Q2.invert());
    Q.setFromUnitVectors(rest[bone], DIR);
    bones[bone].quaternion.slerp(Q, Math.min(1, weight));
  }
  /** Turns the head to an exact direction, whatever the body is doing. */
  function face(yaw: number, pitch: number, weight: number) {
    for (const [bone, share] of [["neck", 0.5], ["head", 1]] as const) {
      let b: THREE.Object3D | null = bones[bone].parent;
      Q2.identity();
      while (b && b !== model) { Q2.premultiply(b.quaternion); b = b.parent; }
      Q.setFromEuler(new THREE.Euler(pitch * share, yaw * share, 0, "YXZ")).premultiply(Q2.invert());
      bones[bone].quaternion.slerp(Q, weight * (share === 1 ? 1 : 0.6));
    }
  }
  const turn = (bone: string, x: number, y: number, z = 0) => bones[bone].quaternion.multiply(Q.setFromEuler(new THREE.Euler(x, y, z)));

  // close the hands: fingers bend around the line across the knuckles
  function grip(side: "Left" | "Right", amount: number) {
    const across = bones[`pinky1${side}`].position.clone().sub(bones[`index1${side}`].position).normalize();
    for (const f of ["index", "middle", "ring", "pinky"]) for (const k of [1, 2, 3]) bones[f + k + side]?.quaternion.setFromAxisAngle(across, (side === "Left" ? 1 : -1) * amount * (k === 1 ? 0.8 : 1));
    // the thumb folds over the fingers, not with them
    const along = bones[`middle1${side}`].position.clone().normalize();
    for (const k of [1, 2, 3]) bones[`thumb${k}${side}`]?.quaternion.setFromAxisAngle(along, (side === "Left" ? -1 : 1) * amount * (k === 1 ? 0.75 : 0.3)).multiply(Q.setFromAxisAngle(across, (side === "Left" ? 1 : -1) * amount * (k === 1 ? 0.2 : 0.55)));
  }
  return { model, bones, sample, point, turn, grip, face };
}

const WOOD = mat("#4a3020", { rough: 0.7 }), IRON = mat("#2c2b30", { rough: 0.42, metal: 0.85 });

function lampPole() {
  const pole = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.014, 0.019, 1.9, 12), WOOD, pole, 0, 0.35);
  for (const y of [-0.12, 0.12]) mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.05, 12), mat("#6e4a33", { rough: 0.6 }), pole, 0, y);
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 12), IRON, pole, 0, 1.28);
  mesh(new THREE.ConeGeometry(0.021, 0.11, 12), IRON, pole, 0, -0.65).rotation.x = Math.PI;
  const crook = new THREE.CatmullRomCurve3([[0, 1.3, 0], [0, 1.45, 0], [0, 1.55, 0.05], [0, 1.57, 0.14], [0, 1.52, 0.2], [0, 1.46, 0.205]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  mesh(new THREE.TubeGeometry(crook, 30, 0.0095, 10), IRON, pole);
  const lamp = joint(pole, 0, 1.455, 0.205);
  mesh(lathe([[0, 0], [0.012, -0.005], [0.02, -0.03], [0.062, -0.055], [0.068, -0.068], [0.05, -0.07], [0, -0.07]], 24), IRON, lamp);
  mesh(lathe([[0, -0.226], [0.052, -0.222], [0.06, -0.205], [0.054, -0.2], [0, -0.2]], 24), IRON, lamp);
  for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.14, 6), IRON, lamp, Math.sin(i * Math.PI / 2 + 0.8) * 0.052, -0.135, Math.cos(i * Math.PI / 2 + 0.8) * 0.052);
  const glass = mesh(lathe([[0.034, -0.07], [0.046, -0.1], [0.049, -0.14], [0.04, -0.2]], 24), new THREE.MeshPhysicalMaterial({ color: "#ffd9a0", roughness: 0.06, transparent: true, opacity: 0.32, side: THREE.DoubleSide, emissive: "#ff9a3c", emissiveIntensity: 0.5 }), lamp);
  glass.castShadow = false;
  const flame = mesh(new THREE.SphereGeometry(0.016, 12, 10), mat("#ffc36a", { glow: 14 }), lamp, 0, -0.145);
  flame.scale.y = 1.9;
  flame.castShadow = false;
  const shine = halo("#ffab52", 0.6, 0.55);
  shine.position.y = -0.14;
  const light = new THREE.PointLight("#ffa850", 9, 8, 1.9);
  light.position.set(0, -0.14, 0);
  lamp.add(shine, light);
  return { pole, lamp, flame, shine, light };
}

export function buildMaren(): Rig {
  const { root, inner } = body(1.52), p = person("maren"), { pole, lamp, flame, shine, light } = lampPole();
  inner.add(p.model, pole);
  p.grip("Right", 1.15);
  p.grip("Left", 0.35);
  let stride = Math.random(), swayX = 0, last = new THREE.Vector3();
  const hand = new THREE.Vector3(), aim = new THREE.Vector3(), target = new THREE.Vector3();

  return {
    root, height: 2.72,
    update(dt, s) {
      stride += dt * 1.32 * (0.4 + s.moving * 0.6);
      p.sample("idle", s.time * 0.8, 1);
      p.sample("run", stride, s.moving);

      // stands with her feet apart, toes out
      const still = 1 - s.moving;
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) { p.turn(`thigh${side}`, 0, 0.1 * k * still, 0.085 * k * still); p.turn(`foot${side}`, 0, 0.16 * k * still, -0.07 * k * still); }

      // carries the pole in her right hand
      const run = s.moving;
      let upper = v(-0.3, -0.92 + run * 0.12, 0.12 + run * 0.2), lower = v(-0.12, -0.05 - run * 0.1, 0.95), way = v(-0.03 - run * 0.12, 1, 0.03 + run * 0.42), left = 0;
      let leftUp = v(0.5, -0.9, 0), leftLow = v(0.1, -0.7, 0.6);
      if (s.swing >= 0) {
        const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.56, s.swing), end = smooth(0.74, 1, s.swing);
        upper = v(-0.35 - back * 0.45 + go * 0.55, -0.92 + back * 0.95 - go * 0.25 - end * 0.6, 0.12 - back * 0.35 + go * 1.1 - end * 0.6);
        lower = v(-0.12 - back * 0.3 + go * 0.4, 0.05 + back * 0.95 - go * 0.9, 0.95 - back * 0.9 + go * 1.0);
        way = v(-0.03 - back * 0.25, 1 - go * 0.85 + end * 0.7, 0.03 - back * 0.75 + go * 1.7 - end * 0.85);
        p.turn("spine", 0.02 + go * 0.14 * (1 - end), (-0.4 * back + 0.75 * go) * (1 - end));
        p.turn("chest", go * 0.1 * (1 - end), (-0.28 * back + 0.5 * go) * (1 - end));
        left = back * (1 - end); leftUp = v(0.55, -0.5, 0.65 - go * 0.9); leftLow = v(0.1, -0.1, 0.9);
      }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.35, t), go = smooth(0.38, 0.6, t), end = smooth(0.75, 1, t);
        if (s.cast.key === "q") {
          // overarm throw with the free hand
          left = up * (1 - end); leftUp = v(0.75 - go * 0.5, 0.25 - go * 0.15, -0.35 + go * 1.4); leftLow = v(0.15, 0.95 - go * 1.0, -0.25 + go * 1.2);
          p.turn("spine", go * 0.16 * (1 - end), (0.45 * up - 0.95 * go) * (1 - end)); p.turn("chest", 0, (0.3 * up - 0.5 * go) * (1 - end));
        }
        if (s.cast.key === "w") { p.turn("spine", 0.28 * (1 - t), 0); left = 1 - t; leftUp = v(0.2, -0.7, 0.7); leftLow = v(-0.6, 0.35, 0.7); }
        if (s.cast.key === "r") {
          upper = v(-0.35, -0.9 + up * 1.75 - go * 1.0, 0.1 + up * 0.2 + go * 0.75); lower = v(-0.12, 0.05 + up * 0.95 - go * 1.0, 0.95 - up * 0.75 + go * 0.8);
          way = v(0, 1 - go * 1.15 + end * 1.1, 0.05 - up * 0.45 + go * 1.4 - end * 0.9);
          left = up * (1 - end); leftUp = v(0.9, -0.15 + up * 0.35, 0.2 + go * 0.5); leftLow = v(0.75, 0.4 - go * 0.4, 0.4 + go * 0.6);
          p.turn("spine", (-0.16 * up + 0.34 * go) * (1 - end), 0); p.turn("head", -0.12 * up, 0);
        }
      }
      if (s.dashing) {
        for (const side of ["Left", "Right"]) { p.point(`thigh${side}`, v(side === "Left" ? 0.12 : -0.12, side === "Left" ? -0.35 : -0.7, side === "Left" ? 0.9 : 0.55), 1); p.point(`shin${side}`, v(0, -0.75, side === "Left" ? -0.55 : -0.8), 1); }
        p.turn("spine", 0.3, 0); upper = v(-0.4, 0.55, 0.7); lower = v(-0.1, 0.35, 0.8); way = v(0, -0.75, -0.55); left = 1; leftUp = v(0.6, 0.35, 0.7); leftLow = v(-0.1, 0.45, 0.8);
      }
      p.point("armRight", upper);
      p.point("forearmRight", lower);
      p.point("armLeft", leftUp, left);
      p.point("forearmLeft", leftLow, left);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(s.time * 6) * 0.08, Math.sin(s.time * 4) * 0.2);

      if (s.portrait) p.face(-0.12 + Math.sin(s.time * 0.4) * 0.07, 0.03 + Math.sin(s.time * 0.7) * 0.02, 1);
      else if (s.swing >= 0 || s.cast) p.face(0, 0.05, 0.8);

      // the pole follows her hand, the lamp swings behind it
      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      hand.setFromMatrixPosition(p.bones.middle1Right.matrixWorld).applyMatrix4(M);
      pole.position.copy(hand);
      aim.lerp(target.copy(way), 1 - Math.exp(-26 * dt)).normalize();
      pole.quaternion.setFromUnitVectors(UP, aim);
      const pull = root.position.clone().sub(last);
      last.copy(root.position);
      swayX = ease(swayX, THREE.MathUtils.clamp(pull.length() * -3.2, -0.6, 0) + Math.sin(s.time * 2.1) * 0.05, 5, dt);
      lamp.quaternion.copy(pole.quaternion).invert().multiply(Q.setFromEuler(new THREE.Euler(swayX, 0, Math.sin(s.time * 1.7) * 0.04)));
      const flicker = 0.9 + Math.sin(s.time * 17) * 0.06 + Math.sin(s.time * 29) * 0.05;
      flame.scale.set(flicker, 1.9 * flicker, flicker);
      shine.material.opacity = 0.5 * flicker * (1 - s.dead);
      light.intensity = 9 * flicker * (1 - s.dead);

      const fall = smooth(0, 0.5, s.dead);
      inner.rotation.x = -fall * 1.5;
      inner.position.y = fall * 0.12 - Math.max(0, s.dead - 0.7) * 1.2;
      if (fall) for (const side of ["Left", "Right"]) p.point(`shin${side}`, v(0, -0.8, -0.6), fall * 0.5);
    },
  };
}

const STAR = starShape(), GOLD_STAR = mat("#ffcf7a", { glow: 1.6, rough: 0.25, metal: 0.6 }), PALE_STAR = new THREE.MeshPhysicalMaterial({ color: "#e4e6ff", roughness: 0.15, metalness: 0.2, emissive: "#a9b4ff", emissiveIntensity: 0.9, iridescence: 1 });

// cloth and hair drift on their own: the loose end moves the most
function drift(model: THREE.Object3D, softHair = false) {
  const wind = { uTime: { value: 0 }, uTrail: { value: 0 }, uSide: { value: 0 } }, amount: Record<string, number> = { cape: 1, skirt: 0.32, lining: 0.32, locks: 0.3, panel: 0.34, veil: 0.8, "front drape": 0.16, cloak: 0.55, petticoat: 0.32, rainbow: 0.2 };
  model.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const name = (o.material as THREE.Material).name, loose = amount[Object.keys(amount).find((k) => name.startsWith(k)) ?? ""];
    if (!loose) return;
    const m = (o.material as THREE.MeshStandardMaterial).clone();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, wind);
      s.vertexShader = `uniform float uTime, uTrail, uSide;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        float end = uv.y * uv.y * ${loose.toFixed(2)};
        transformed.z -= end * (uTrail * .5 + .05 * sin(uTime * 1.7 + uv.x * 7. + uv.y * 4.));
        transformed.x += end * uSide + end * .07 * sin(uTime * 1.2 + uv.y * 5. + uv.x * 3.);
        transformed.y += end * (uTrail * .22 + .03 * sin(uTime * 2.1 + uv.x * 11.));`);
    };
    const soft = softHair && name.startsWith("locks");
    // hair is lit the same from both sides
    if (soft) { const before = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal );\n vec3 nonPerturbedNormal = normal;"); }; }
    m.customProgramCacheKey = () => `drift${loose}${soft}`;
    o.material = m;
  });
  return wind;
}

export function buildAlina(): Rig {
  const { root, inner } = body(1.52), p = person("alina"), wind = drift(p.model);
  inner.add(p.model);
  p.grip("Right", 0.22);
  p.grip("Left", 0.3);

  // a ring of stars over her head
  const crown = joint(p.bones.head, 0, 0.215, -0.02);
  crown.rotation.x = -0.12;
  mesh(new THREE.TorusGeometry(0.135, 0.0022, 8, 72).rotateX(Math.PI / 2), GOLD_STAR, crown).castShadow = false;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, s = mesh(STAR, GOLD_STAR, crown, Math.sin(a) * 0.135, 0, Math.cos(a) * 0.135);
    s.scale.setScalar(i ? 0.017 + noise(i, 3) * 0.006 : 0.03);
    s.rotation.y = a;
    s.castShadow = false;
  }
  const shine = halo("#ffdf9a", 0.7, 0.09);
  crown.add(shine);

  // the star in her hand, there while she casts or throws
  const spark = new THREE.Group(), gem = mesh(STAR, PALE_STAR, spark), flare = halo("#ffe6b0", 0.5, 0.7), lamp = new THREE.PointLight("#cdbcff", 5, 7, 1.8);
  gem.scale.setScalar(0.055);
  gem.castShadow = false;
  spark.add(flare);
  inner.add(spark);
  lamp.position.set(0.1, 1.2, 0.75);
  inner.add(lamp);

  // three stars that circle her on the champion screen
  const orbit = new THREE.Group(), circle = Array.from({ length: 3 }, (_, i) => {
    const s = new THREE.Group(), big = mesh(STAR, PALE_STAR, s);
    big.scale.setScalar(0.075);
    big.castShadow = false;
    s.add(halo("#ffe3a6", 0.36, 0.3));
    orbit.add(s);
    const trail = new THREE.Mesh(new THREE.TorusGeometry(1, 0.007, 6, 60, 1.75), shining("#ffd98f", 0.75));
    orbit.add(trail);
    return { s, big, trail, start: (i / 3) * Math.PI * 2 };
  });
  inner.add(orbit);

  let lean = 0, glowing = 0;
  const hand = new THREE.Vector3(), last = new THREE.Vector3();
  return {
    root, height: 2.95,
    update(dt, s) {
      p.sample("idle", s.time * 0.7, 1);
      const breathe = Math.sin(s.time * 1.3), run = s.moving;
      lean = ease(lean, run, 6, dt);

      // she floats: toes down, one knee a little bent, legs trailing behind when she moves
      const legs = [["Left", 1, 0.1], ["Right", -1, 0.32]] as const;
      for (const [side, k, bend] of legs) {
        p.point(`thigh${side}`, v(-0.01 * k, -1, 0.1 + bend * 0.5 - lean * 0.45), 1);
        p.point(`shin${side}`, v(-0.05 * k, -1, -0.05 - bend * 1.1 - lean * (0.6 + bend) + breathe * 0.02 * k), 1);
        p.bones[`foot${side}`].quaternion.identity();
        p.turn(`foot${side}`, 0.72 + lean * 0.15, 0, 0);
      }
      p.turn("spine", lean * 0.3 - 0.03, 0);
      p.turn("chest", lean * 0.08 - 0.02 + breathe * 0.012, 0);

      // hands: one raised to the stars, one open at her side
      let rUp = v(-0.62, -0.62 - lean * 0.2, 0.25 - lean * 0.7), rLow = v(-0.5, 0.45 + breathe * 0.05 - lean * 0.9, 0.62 - lean * 0.9), lUp = v(0.6, -0.8, 0.12 - lean * 0.6), lLow = v(0.62, -0.18 + breathe * 0.04 - lean * 0.4, 0.62 - lean * 0.9);
      if (s.portrait) { rUp = v(-0.72, -0.28, 0.3); rLow = v(-0.34, 0.92 + breathe * 0.03, 0.3); }
      let hold = 0;
      if (s.swing >= 0) {
        const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.54, s.swing), end = smooth(0.74, 1, s.swing), k = back * (1 - end);
        rUp = rUp.multiplyScalar(1 - k).add(v(-0.75 + go * 0.55, 0.35 - go * 0.35, -0.25 + go * 1.2).multiplyScalar(k)).normalize();
        rLow = rLow.multiplyScalar(1 - k).add(v(-0.1, 0.95 - go * 0.9, -0.2 + go * 1.25).multiplyScalar(k)).normalize();
        p.turn("spine", go * 0.1 * (1 - end), (-0.3 * back + 0.62 * go) * (1 - end));
        hold = back * (1 - smooth(0.42, 0.5, s.swing));
      }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.32, t), go = smooth(0.36, 0.56, t), end = smooth(0.72, 1, t), k = up * (1 - end), mix = (from: THREE.Vector3, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
        if (s.cast.key === "q") { rUp = mix(rUp, -0.3, 0.95 - go * 0.8, 0.1 + go * 0.8); rLow = mix(rLow, -0.05, 1 - go * 0.95, 0.05 + go * 1.0); p.turn("spine", (-0.14 * up + 0.32 * go) * (1 - end), 0.2 * go * (1 - end)); }
        if (s.cast.key === "w") { rUp = mix(rUp, -0.25, -0.5, 0.75); rLow = mix(rLow, 0.42, 0.45, 0.75); lUp = mix(lUp, 0.25, -0.5, 0.75); lLow = mix(lLow, -0.42, 0.45, 0.75); }
        if (s.cast.key === "e") { rUp = mix(rUp, -1, 0.12, 0.1); rLow = mix(rLow, -0.8, 0.5, 0.3); lUp = mix(lUp, 1, 0.12, 0.1); lLow = mix(lLow, 0.8, 0.5, 0.3); }
        if (s.cast.key === "r") { rUp = mix(rUp, -0.55, 0.85, 0.12); rLow = mix(rLow, -0.25, 1, 0.1); lUp = mix(lUp, 0.55, 0.85, 0.12); lLow = mix(lLow, 0.25, 1, 0.1); p.turn("spine", -0.22 * k, 0); p.turn("head", -0.3 * k, 0); }
        hold = Math.max(hold, s.cast.key === "q" ? up * (1 - go) : k);
      }
      p.point("armRight", rUp); p.point("forearmRight", rLow); p.point("armLeft", lUp); p.point("forearmLeft", lLow);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(s.time * 6) * 0.08, Math.sin(s.time * 4) * 0.2);
      if (s.portrait) p.face(-0.06 + Math.sin(s.time * 0.4) * 0.07, 0.02 + Math.sin(s.time * 0.7) * 0.02, 1);
      else if (!s.cast || s.cast.key !== "r") p.face(0, 0.06, 0.8);

      wind.uTime.value = s.time;
      const pull = root.position.clone().sub(last).length();
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.35 : Math.min(1.5, pull / Math.max(dt, 0.001) / 6), 4, dt);

      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      hand.setFromMatrixPosition(p.bones.middle1Right.matrixWorld).applyMatrix4(M);
      spark.position.copy(hand).add(DIR.set(-0.02, 0.09, 0.05));
      glowing = ease(glowing, hold, 14, dt);
      spark.visible = glowing > 0.02;
      spark.scale.setScalar(Math.max(0.01, glowing));
      gem.rotation.set(0.3, s.time * 3, 0);
      lamp.intensity = (3 + glowing * 9) * (1 - s.dead);
      crown.rotation.y = s.time * 0.25;
      shine.material.opacity = 0.09 * (1 - s.dead);

      orbit.visible = s.portrait === true;
      orbit.position.set(0, 1.02, 0);
      orbit.rotation.set(0.24, 0, 0.17);
      for (const o of circle) {
        const a = o.start + s.time * 0.55;
        o.s.position.set(Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72);
        o.big.rotation.set(0.2, s.time * 0.9 + o.start, 0);
        o.trail.scale.setScalar(0.72);
        o.trail.rotation.set(Math.PI / 2, 0, Math.PI / 2 - a + 0.06);
      }

      const fall = smooth(0, 0.5, s.dead);
      inner.rotation.x = -fall * 1.45;
      inner.position.y = (0.3 + breathe * 0.035) * (1 - fall) + fall * 0.14 - Math.max(0, s.dead - 0.7) * 1.2;
    },
  };
}

const MOON = crescentShape(), MOONLIGHT = new THREE.MeshPhysicalMaterial({ color: "#dfe8ff", roughness: 0.35, emissive: "#8fb0ff", emissiveIntensity: 1.5, iridescence: 0.6 });
const SILVER = mat("#c4cbdd", { rough: 0.25, metal: 0.95 }), PLANET = mat("#0c0a10", { rough: 0.22, metal: 0.4 });

export function buildZella(): Rig {
  const { root, inner } = body(1.52), p = person("zella"), wind = drift(p.model);
  inner.add(p.model);
  p.grip("Right", 0.2);
  p.grip("Left", 0.28);

  // a thin tilted ring over her head, with three small dark planets
  const ring = joint(p.bones.head, 0, 0.205, -0.02);
  ring.rotation.set(0.22, 0, -0.16);
  mesh(new THREE.TorusGeometry(0.155, 0.0035, 8, 80).rotateX(Math.PI / 2), SILVER, ring);
  const planets = [0.02, 0.013, 0.009].map((r) => mesh(new THREE.SphereGeometry(r, 18, 14), PLANET, ring));

  // loose rings around both wrists
  const cuffs = (["Left", "Right"] as const).map((side) => {
    const c = joint(p.bones[`hand${side}`]);
    mesh(new THREE.TorusGeometry(0.058, 0.0032, 8, 48), side === "Left" ? SILVER : mat("#d8a25a", { rough: 0.25, metal: 0.95 }), c);
    return c;
  });

  // the sun in her right hand, the moon in her left
  const sun = new THREE.Group(), disc = sunDisc(0.7), sunLight = new THREE.PointLight("#ff9a45", 8, 8, 1.8);
  sun.add(disc, halo("#ff7a20", 0.8, 0.16), sunLight);
  const moon = new THREE.Group(), blade = mesh(MOON, MOONLIGHT, moon), moonLight = new THREE.PointLight("#8fa6ff", 7, 8, 1.8), mist = [0, 1, 2].map((i) => {
    const h = halo("#a9bfff", 0.36 - i * 0.06, 0.22);
    moon.add(h);
    return h;
  });
  blade.scale.setScalar(0.115);
  blade.castShadow = false;
  moon.add(moonLight);
  inner.add(sun, moon);

  // stones that float around her on the champion screen
  const rubble = new THREE.Group(), black = stone({ color: "#57525c", scale: 1.6, bump: 1.6 }), stones = Array.from({ length: 11 }, (_, i) => {
    const r = 0.009 + noise(i, 2) ** 2 * 0.03;
    return mesh(boulder(r, r * 1.5, r, (i % 6) + 50, 4), black, rubble);
  });
  inner.add(rubble);

  let warm = 1, cool = 1, solid = 1, dark = false, stride = Math.random();
  const hand = new THREE.Vector3(), last = new THREE.Vector3();
  return {
    root, height: 2.85,
    fade(k) {
      if (Math.abs(k - solid) < 0.004) return;
      solid = k;
      p.model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        if (!o.userData.own) {
          // own copies, so nobody else on the moor fades with her
          const from = o.material as THREE.MeshStandardMaterial, m = from.clone();
          m.onBeforeCompile = from.onBeforeCompile;
          m.customProgramCacheKey = from.customProgramCacheKey;
          o.userData.own = { opacity: from.opacity, transparent: from.transparent, shadow: o.castShadow };
          o.material = m;
        }
        const m = o.material as THREE.MeshStandardMaterial, own = o.userData.own;
        m.opacity = own.opacity * k;
        if (m.transparent !== (own.transparent || k < 0.99)) { m.transparent = own.transparent || k < 0.99; m.needsUpdate = true; }
        o.castShadow = own.shadow && k > 0.6;
      });
    },
    shade() {
      dark = true;
      const shadow = new THREE.MeshStandardMaterial({ color: "#0b0616", roughness: 1, emissive: "#4a23a8", emissiveIntensity: 0.5, transparent: true, opacity: 0.72 });
      root.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = shadow; o.castShadow = false; } if (o instanceof THREE.Light) o.visible = false; });
      sun.visible = moon.visible = rubble.visible = false;
    },
    update(dt, s) {
      const run = s.moving, breathe = Math.sin(s.time * 1.3), phase = s.phase ?? "both";
      stride += dt * 1.28 * (0.4 + run * 0.6);
      p.sample("idle", s.time * 0.7, 1);
      p.sample("run", stride, run * 0.92);
      const still = 1 - run;
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) { p.turn(`thigh${side}`, 0, 0.12 * k * still, 0.07 * k * still); p.turn(`foot${side}`, 0, 0.16 * k * still, -0.06 * k * still); }

      // palms open: the sun held up on one side, the moon low on the other
      let rUp = v(-0.62, -0.68 - run * 0.1, 0.22 - run * 0.2), rLow = v(-0.5, 0.42 + breathe * 0.04 - run * 0.2, 0.66), lUp = v(0.6, -0.78, 0.1 - run * 0.25), lLow = v(0.52, -0.36 - breathe * 0.04, 0.68 - run * 0.3);
      if (s.portrait) { rUp = v(-0.8, -0.5, 0.2); rLow = v(-0.62, 0.68 + breathe * 0.03, 0.34); lUp = v(0.55, -0.82, 0.12); lLow = v(0.36, -0.5, 0.7); }
      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      // throws with whichever hand the spell belongs to
      const swing = (moonHand: boolean, up: number, go: number, k: number) => {
        const m = moonHand ? 1 : -1, a = moonHand ? lUp : rUp, b = moonHand ? lLow : rLow;
        mix(a, k, (0.75 - go * 0.6) * m, 0.3 - go * 0.35, -0.3 + go * 1.25);
        mix(b, k, 0.15 * m, 0.9 - go * 0.85, -0.2 + go * 1.25);
        p.turn("spine", go * 0.12 * k, (0.35 * up - 0.7 * go) * m * k);
      };
      if (s.swing >= 0) { const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.54, s.swing), end = smooth(0.74, 1, s.swing); swing(phase === "lunar", back, go, back * (1 - end)); }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.3, t), go = smooth(0.34, 0.54, t), end = smooth(0.74, 1, t), k = up * (1 - end), mode = s.cast.mode ?? "both";
        if (s.cast.key === "q") { if (mode !== "lunar") swing(false, up, go, k); if (mode !== "solar") swing(true, up, go, k); }
        if (s.cast.key === "w") {
          if (mode !== "lunar") { mix(rUp, k, -0.35, 0.9 - go * 1.0, 0.25 + go * 0.5); mix(rLow, k, -0.1, 1 - go * 1.3, 0.1 + go * 0.7); }
          if (mode !== "solar") { mix(lUp, k, 0.35, 0.9 - go * 1.0, 0.25 + go * 0.5); mix(lLow, k, 0.1, 1 - go * 1.3, 0.1 + go * 0.7); }
          p.turn("spine", (-0.12 * up + 0.3 * go) * (1 - end), 0);
        }
        if (s.cast.key === "e") { const shut = up * (1 - go); mix(rUp, k, -0.4 - go * 0.6, -0.4 + go * 0.4, 0.8 - go * 0.6); mix(rLow, k, 0.8 * shut - 0.8 * go, 0.4, 0.5); mix(lUp, k, 0.4 + go * 0.6, -0.4 + go * 0.4, 0.8 - go * 0.6); mix(lLow, k, -0.8 * shut + 0.8 * go, 0.4, 0.5); }
        if (s.cast.key === "r") { mix(rUp, k, -0.5, 0.88, 0.12); mix(rLow, k, -0.12, 1, 0.08); mix(lUp, k, 0.5, 0.88, 0.12); mix(lLow, k, 0.12, 1, 0.08); p.turn("spine", -0.2 * k, 0); }
      }
      p.point("armRight", rUp); p.point("forearmRight", rLow); p.point("armLeft", lUp); p.point("forearmLeft", lLow);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(s.time * 6) * 0.08, Math.sin(s.time * 4) * 0.2);
      if (s.portrait) p.face(-0.04 + Math.sin(s.time * 0.4) * 0.05, 0.05, 1); else p.face(0, s.cast?.key === "r" ? -0.4 : 0.06, 0.8);

      wind.uTime.value = s.time;
      const pull = root.position.clone().sub(last).length();
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.3 : Math.min(1.4, pull / Math.max(dt, 0.001) / 6.5), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? 0.85 + Math.sin(s.time * 0.6) * 0.12 : 0.12, 2, dt);

      planets.forEach((o, i) => { const a = s.time * (0.5 - i * 0.09) + i * 2.2; o.position.set(Math.sin(a) * 0.155, 0, Math.cos(a) * 0.155); });
      cuffs.forEach((c, i) => c.rotation.set(Math.PI / 2 + Math.sin(s.time * 0.9 + i) * 0.35, Math.cos(s.time * 0.7 + i * 2) * 0.35, 0));

      if (!dark) {
        const alive = (1 - s.dead) * solid;
        warm = ease(warm, phase === "both" ? 1.15 : phase === "solar" ? 1 : 0.42, 8, dt);
        cool = ease(cool, phase === "both" ? 1.15 : phase === "lunar" ? 1 : 0.42, 8, dt);
        p.model.updateMatrixWorld(true);
        M.copy(inner.matrixWorld).invert();
        hand.setFromMatrixPosition(p.bones.middle1Right.matrixWorld).applyMatrix4(M);
        sun.position.copy(hand).add(DIR.set(-0.03, 0.15, 0.03));
        sun.scale.setScalar(Math.max(0.01, warm * alive * (1 + Math.sin(s.time * 5) * 0.03)));
        disc.material.uniforms.uPower.value = Math.min(1, warm) * alive;
        sunLight.intensity = (s.portrait ? 2.2 : 6) * warm * alive;
        hand.setFromMatrixPosition(p.bones.middle1Left.matrixWorld).applyMatrix4(M);
        moon.position.copy(hand).add(DIR.set(0.11, 0.09, 0.05));
        moon.scale.setScalar(Math.max(0.01, cool * alive));
        blade.rotation.set(0.15, s.portrait ? -0.25 : s.time * 0.8, -0.35 + Math.sin(s.time * 0.8) * 0.08);
        mist.forEach((h, i) => { const a = s.time * 1.4 + i * 2.1; h.position.set(0.04 + i * 0.05 + Math.sin(a) * 0.03, Math.cos(a) * 0.04, -0.03 * i); });
        moonLight.intensity = (s.portrait ? 2.2 : 6) * cool * alive;
      }
      rubble.visible = s.portrait === true && !dark;
      if (rubble.visible) stones.forEach((o, i) => { const a = i * 2.4 + s.time * 0.09, r = 0.72 + noise(i, 5) * 0.55; o.position.set(Math.sin(a) * r, 0.25 + noise(i, 6) * 1.25 + Math.sin(s.time * 0.8 + i) * 0.03, Math.cos(a) * r * 0.7); o.rotation.set(s.time * 0.3 + i, s.time * 0.2 * (i % 2 ? 1 : -1), i); });

      const fall = smooth(0, 0.5, s.dead);
      inner.rotation.x = -fall * 1.45;
      inner.position.y = fall * 0.12 - Math.max(0, s.dead - 0.7) * 1.2;
    },
  };
}

export function buildJessie(): Rig {
  const { root, inner } = body(1.52), p = person("jessie"), wind = drift(p.model);
  // dark hair on a dark moor needs a little more sky in it
  p.model.traverse((o) => { if (o instanceof THREE.Mesh && /locks|strands|hair|skirt|panel/.test((o.material as THREE.Material).name)) (o.material as THREE.MeshStandardMaterial).envMapIntensity = 2.2; });
  inner.add(p.model);
  p.grip("Right", 0.3);
  p.grip("Left", 0.2);

  // spirit light in both hands
  const hands = (["Right", "Left"] as const).map((side) => { const g = new THREE.Group(), h = halo("#a98cff", 0.34, 0.5), core = halo("#e9dcff", 0.13, 0.8); g.add(h, core); inner.add(g); return { side, g, h, core }; });
  const lamp = new THREE.PointLight("#9d84ff", 4, 7, 1.8);
  lamp.position.set(0, 1.15, 0.7);
  inner.add(lamp);

  // her whole pack, only on the champion screen
  const pack = new THREE.Group();
  let beasts: { wolf: ReturnType<typeof buildBeast>; fox: ReturnType<typeof buildBeast>; bird: ReturnType<typeof buildBeast>; dragon: ReturnType<typeof buildBeast>; bats: THREE.InstancedMesh } | null = null;
  const place = new THREE.Matrix4(), spin = new THREE.Quaternion(), tilt = new THREE.Euler(), where = new THREE.Vector3(), size = new THREE.Vector3();

  let stride = Math.random(), glow = 0;
  const hand = new THREE.Vector3(), last = new THREE.Vector3();
  return {
    root, height: 2.7,
    update(dt, s) {
      const run = s.moving, breathe = Math.sin(s.time * 1.3), still = 1 - run;
      stride += dt * 1.3 * (0.4 + run * 0.6);
      p.sample("idle", s.time * 0.75, 1);
      p.sample("run", stride, run);
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) { p.turn(`thigh${side}`, 0, 0.1 * k * still, 0.05 * k * still); p.turn(`foot${side}`, 0.2 * still, 0.12 * k * still, -0.05 * k * still); }

      let rUp = v(-0.45, -0.88, 0.05), rLow = v(-0.42, -0.62 + breathe * 0.03, 0.5), lUp = v(0.62, -0.68, 0.28), lLow = v(0.12, 0.42 + breathe * 0.04, 0.85), arms = 1 - run * 0.75;
      if (s.portrait) { rUp = v(-0.5, -0.86, 0.02); rLow = v(-0.6, -0.55, 0.4); lUp = v(0.8, -0.42, 0.34); lLow = v(0.34, 0.86 + breathe * 0.03, 0.34); arms = 1; }
      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      let power = 0;
      if (s.swing >= 0) {
        const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.54, s.swing), end = smooth(0.74, 1, s.swing), k = back * (1 - end);
        mix(lUp, k, 0.7 - go * 0.55, 0.25 - go * 0.3, -0.25 + go * 1.2); mix(lLow, k, 0.1, 0.9 - go * 0.85, -0.2 + go * 1.25);
        p.turn("spine", go * 0.1 * k, (0.3 * back - 0.6 * go) * k); arms = Math.max(arms, k); power = k;
      }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.28, t), go = smooth(0.32, 0.52, t), end = smooth(0.74, 1, t), k = up * (1 - end);
        // sends the werewolf off with a whole-arm sweep
        if (s.cast.key === "q") { mix(rUp, k, -0.85 + go * 0.7, 0.1 - go * 0.1, -0.4 + go * 1.3); mix(rLow, k, -0.5 + go * 0.6, 0.35 - go * 0.3, 0.1 + go * 1.0); p.turn("spine", go * 0.18 * k, (-0.45 * up + 0.95 * go) * k); }
        if (s.cast.key === "w") { mix(rUp, k, -0.3 - go * 0.6, -0.5 + go * 0.5, 0.75 - go * 0.55); mix(rLow, k, 0.6 - go * 1.2, 0.5, 0.6); mix(lUp, k, 0.3 + go * 0.6, -0.5 + go * 0.5, 0.75 - go * 0.55); mix(lLow, k, -0.6 + go * 1.2, 0.5, 0.6); }
        if (s.cast.key === "e") { mix(lUp, k, 0.5, 0.75 - go * 0.6, 0.2 + go * 0.6); mix(lLow, k, 0.1, 1 - go * 0.9, 0.1 + go * 0.9); mix(rUp, k, -0.5, 0.75 - go * 0.6, 0.2 + go * 0.6); mix(rLow, k, -0.1, 1 - go * 0.9, 0.1 + go * 0.9); p.turn("spine", (-0.14 * up + 0.3 * go) * (1 - end), 0); }
        if (s.cast.key === "r") { mix(rUp, up, -0.6, 0.82, 0.05); mix(rLow, up, -0.25, 1, 0.05); mix(lUp, up, 0.6, 0.82, 0.05); mix(lLow, up, 0.25, 1, 0.05); p.turn("spine", -0.26 * up, 0); }
        arms = Math.max(arms, k); power = Math.max(power, k);
      }
      p.point("armRight", rUp, arms); p.point("forearmRight", rLow, arms); p.point("armLeft", lUp, arms); p.point("forearmLeft", lLow, arms);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(s.time * 6) * 0.08, Math.sin(s.time * 4) * 0.2);
      if (s.portrait) p.face(0.1 + Math.sin(s.time * 0.4) * 0.05, 0.07, 1); else p.face(0, s.cast?.key === "r" ? -0.4 : 0.06, 0.8);

      wind.uTime.value = s.time;
      const pull = root.position.clone().sub(last).length();
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.25 : Math.min(1.4, pull / Math.max(dt, 0.001) / 6.5), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? -0.3 + Math.sin(s.time * 0.6) * 0.1 : 0.08, 2, dt);

      glow = ease(glow, power, 10, dt);
      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      for (const h of hands) {
        hand.setFromMatrixPosition(p.bones[`middle1${h.side}`].matrixWorld).applyMatrix4(M);
        h.g.position.copy(hand).add(DIR.set(0, 0.03, 0.04));
        const k = (0.75 + glow * 1.1 + Math.sin(s.time * 6 + (h.side === "Left" ? 1 : 0)) * 0.08) * (1 - s.dead);
        h.h.scale.setScalar(0.34 * k + 0.001); h.core.scale.setScalar(0.13 * k + 0.001);
      }
      lamp.intensity = (3 + glow * 7) * (1 - s.dead);

      if (s.portrait) {
        if (!beasts) {
          beasts = { wolf: buildBeast("wolf"), fox: buildBeast("fox"), bird: buildBeast("bird"), dragon: buildBeast("dragon"), bats: buildBats(7) };
          pack.add(beasts.wolf.root, beasts.fox.root, beasts.bird.root, beasts.dragon.root, beasts.bats);
          inner.add(pack);
        }
        const { wolf, fox, bird, dragon, bats } = beasts, t = s.time;
        wolf.root.position.set(-0.66, 0, 0.42); wolf.root.rotation.y = -0.42; wolf.root.scale.setScalar(0.66); wolf.move(t, { bite: 0.12 });
        fox.root.position.set(0.72, 0, 0.16); fox.root.rotation.y = 0.5; fox.root.scale.setScalar(0.6); fox.move(t + 2, {});
        const a = t * 0.5; bird.root.position.set(0.62 + Math.sin(a) * 0.22, 1.02 + Math.sin(t * 0.9) * 0.06, 0.1 + Math.cos(a) * 0.3); bird.root.rotation.set(0, a + Math.PI / 2, 0.2); bird.root.scale.setScalar(0.5); bird.move(t, { flap: 0.8 });
        dragon.root.position.set(-0.55, 1.12 + Math.sin(t * 0.8) * 0.05, -3.4); dragon.root.rotation.set(-0.05, 0.62, 0); dragon.root.scale.setScalar(0.74); dragon.move(t * 0.6, { glide: 0.5, bite: 0.35 }); dragon.fade(0.75);
        for (let i = 0; i < 7; i++) { const b = t * 0.8 + i * 0.9, w = 0.18 + i * 0.06; tilt.set(0, b + Math.PI / 2, 0.35); bats.setMatrixAt(i, place.compose(where.set(0.02 + Math.sin(b) * w * 1.3, 1.95 + i * 0.03, -0.5 + Math.cos(b) * w), spin.setFromEuler(tilt), size.setScalar(0.17 + (i % 3) * 0.03))); }
        bats.instanceMatrix.needsUpdate = true;
      }
      pack.visible = s.portrait === true;

      const fall = smooth(0, 0.5, s.dead);
      inner.rotation.x = -fall * 1.45;
      inner.position.y = 0.05 * (1 - fall) + fall * 0.12 - Math.max(0, s.dead - 0.7) * 1.2;
    },
  };
}

export function buildWanderer(): Rig {
  const { root, inner } = body(1.52), p = person("wanderer"), wind = drift(p.model), orb = buildOrb(0.085), sparrow = buildBeast("sparrow"), light = new THREE.PointLight("#d4f08a", 5, 7, 1.8);
  inner.add(p.model, orb.root, sparrow.root);
  orb.root.add(light);
  sparrow.root.scale.setScalar(0.3);
  p.grip("Right", 0.75);
  p.grip("Left", 0.12);

  let stride = Math.random(), power = 1;
  const hand = new THREE.Vector3(), want = new THREE.Vector3(), float = new THREE.Vector3(0.35, 0.75, 0.3), nest = new THREE.Vector3(0.3, 1.1, 0), before = new THREE.Vector3(), last = new THREE.Vector3(), home = new THREE.Vector3();
  return {
    root, height: 1.95,
    update(dt, s) {
      const run = s.moving, breathe = Math.sin(s.time * 1.5), still = 1 - run;
      stride += dt * 1.75 * (0.4 + run * 0.6);
      p.sample("idle", s.time * 0.85, 1);
      p.sample("run", stride, run * 0.9);
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) { p.turn(`thigh${side}`, 0, 0.06 * k * still, 0.02 * k * still); p.turn(`foot${side}`, 0, 0.04 * k * still, 0); }

      // one hand on her pouch, the other under the light
      let rUp = v(-0.42, -0.88, 0.16), rLow = v(0.12, -0.3, 0.9), lUp = v(0.5, -0.78, 0.3), lLow = v(0.42, 0.08 + breathe * 0.04, 0.9), lift = 0.16, arms = 1 - run * 0.55;
      if (s.portrait) { lUp = v(0.62, -0.66, 0.36); lLow = v(0.72, 0.16 + breathe * 0.03, 0.62); arms = 1; }
      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      let bright = 1;
      if (s.swing >= 0) { const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.54, s.swing), end = smooth(0.74, 1, s.swing), k = back * (1 - end); mix(lUp, k, 0.55 - go * 0.4, -0.2 + go * 0.15, 0.1 + go * 0.9); mix(lLow, k, 0.15, 0.6 - go * 0.55, 0.3 + go * 0.8); arms = Math.max(arms, k); bright += k * 0.5; }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.25, t), go = smooth(0.3, 0.5, t), end = smooth(0.76, 1, t), k = up * (1 - end);
        if (s.cast.key === "q") { mix(lUp, k, 0.4, -0.35 + go * 0.25, 0.4 + go * 0.6); mix(lLow, k, 0.05, 0.35 - go * 0.3, 0.5 + go * 0.6); mix(rUp, k, -0.4, -0.35 + go * 0.25, 0.4 + go * 0.6); mix(rLow, k, -0.05, 0.35 - go * 0.3, 0.5 + go * 0.6); p.turn("spine", go * 0.14 * (1 - end), 0); }
        // blows a breath of life from her open hands
        if (s.cast.key === "w") { mix(lUp, k, 0.3, -0.55, 0.7); mix(lLow, k, -0.35 + go * 0.5, 0.75 - go * 0.45, 0.5 + go * 0.4); mix(rUp, k, -0.3, -0.55, 0.7); mix(rLow, k, 0.35 - go * 0.5, 0.75 - go * 0.45, 0.5 + go * 0.4); p.turn("spine", 0.1 * k, 0); }
        // kneels to touch the ground
        if (s.cast.key === "e") { p.turn("spine", 0.55 * k, 0); p.turn("chest", 0.25 * k, 0); p.turn("thighLeft", -0.75 * k, 0); p.turn("shinLeft", 1.25 * k, 0); p.turn("thighRight", -0.2 * k, 0); p.turn("shinRight", 1.3 * k, 0); p.bones.hips.position.y -= 0.17 * k; mix(lUp, k, 0.3, -0.7, 0.65); mix(lLow, k, 0.05, -0.85, 0.5); mix(rUp, k, -0.3, -0.7, 0.65); mix(rLow, k, -0.05, -0.85, 0.5); lift = 0.16 + 0.1 * k; }
        // two seconds of calling, the light rises over her head
        if (s.cast.key === "r") { const call = smooth(0, 0.14, t) * (1 - smooth(0.7, 0.9, t)), grow = smooth(0.05, 0.57, t) * (1 - smooth(0.6, 0.72, t)); mix(lUp, call, 0.42, 0.75, 0.4); mix(lLow, call, 0.0, 1, 0.12); mix(rUp, call, -0.42, 0.75, 0.4); mix(rLow, call, 0.0, 1, 0.12); p.turn("spine", -0.12 * call, 0); lift = 0.16 + 0.12 * call; bright += grow * 1.6; }
        arms = Math.max(arms, k, s.cast.key === "r" ? smooth(0, 0.14, t) * (1 - smooth(0.7, 0.9, t)) : 0);
        bright += k * 0.6;
      }
      p.point("armRight", rUp, arms); p.point("forearmRight", rLow, arms); p.point("armLeft", lUp, arms); p.point("forearmLeft", lLow, arms);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(s.time * 6) * 0.08, Math.sin(s.time * 4) * 0.2);
      if (s.portrait) p.face(0.2 + Math.sin(s.time * 0.5) * 0.09, 0.08 + Math.sin(s.time * 0.8) * 0.03, 1); else p.face(0, s.cast?.key === "r" ? -0.35 : 0.04, 0.8);

      wind.uTime.value = s.time;
      const pull = root.position.clone().sub(last).length(), speed = pull / Math.max(dt, 0.001);
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.12 : Math.min(1.1, speed / 7), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? -0.32 + Math.sin(s.time * 0.7) * 0.08 : 0.04, 2, dt);

      // the light follows her hand, a little late
      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      hand.setFromMatrixPosition(p.bones.middle1Left.matrixWorld).applyMatrix4(M);
      want.copy(hand).add(DIR.set(s.cast?.key === "r" ? -hand.x : 0.02, lift, 0.05));
      float.lerp(want, 1 - Math.exp(-(s.portrait ? 30 : 9) * dt));
      orb.root.position.copy(float);
      power = ease(power, bright, 8, dt);
      const alive = 1 - s.dead;
      orb.root.scale.setScalar(Math.max(0.01, (0.75 + power * 0.25) * alive));
      orb.move(s.time, Math.min(1.8, power) * alive);
      light.intensity = (s.portrait ? 0.7 : 4) * power * alive;

      // the sparrow she mended never left
      const a = s.time * (s.portrait ? 0.35 : 0.8), r = s.portrait ? 0.22 : 0.42;
      before.copy(nest);
      home.set(s.portrait ? 0.62 : 0, s.portrait ? 0.36 : 1.32, s.portrait ? 0.45 : -0.05);
      nest.set(home.x + Math.sin(a) * r, home.y + Math.sin(s.time * 1.3) * 0.05, home.z + Math.cos(a) * r);
      sparrow.root.position.copy(nest);
      sparrow.root.rotation.set(0, a + Math.PI / 2, -0.25);
      sparrow.root.visible = s.dead < 0.3;
      sparrow.move(s.time * 1.9, { flap: 1 });

      // she does not fall: she turns into petals
      const gone = smooth(0, 0.42, s.dead);
      inner.scale.setScalar(1.52 * Math.max(0.001, 1 - gone));
      inner.position.y = gone * 1.1;
    },
  };
}

export function buildMimi(): Rig {
  const { root, inner } = body(1.6), p = person("mimi"), wind = drift(p.model), gun = buildCannon();
  inner.add(p.model, gun.root);
  p.bones.head.scale.setScalar(1.12);
  p.grip("Right", 1.05);
  gun.root.scale.setScalar(1.1);
  // two of her dreams never quite leave, and paw prints fly off the cannon when it goes wild
  const pets = [0, 1, 2].map((i) => { const b = buildBeast(i % 2 ? "dog" : "cat", undefined, undefined, i); b.root.visible = false; inner.add(b.root); return b; });
  const prints = RAINBOW.map((c) => { const s = printSprite(c, 0.24); inner.add(s); return s; });

  let stride = Math.random(), wild = 0, float = 0, kick = 0;
  const hand = new THREE.Vector3(), aim = new THREE.Vector3(0, 0, 1), side = new THREE.Vector3(), up = new THREE.Vector3(), last = new THREE.Vector3(), basis = new THREE.Matrix4();
  return {
    root, height: 2.4,
    update(dt, s) {
      const run = s.moving, still = 1 - run, T = s.time;
      wild = ease(wild, s.wild ? 1 : 0, 9, dt);
      float = ease(float, s.dream && !s.dead ? 1 : 0, 4, dt);
      stride += dt * 1.55 * (0.4 + run * 0.6);
      p.sample("idle", T * 0.95, 1);
      p.sample("run", stride, run * (1 - float));
      for (const [bone, k] of [["Left", 1], ["Right", -1]] as const) { p.turn(`thigh${bone}`, 0, 0.12 * k * still, 0.09 * k * still); p.turn(`foot${bone}`, 0, 0.14 * k * still, -0.07 * k * still); }

      // the cannon hangs at her side, comes up to fire, and jumps back every time
      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      let rUp = v(-0.42, -0.86, 0.3), rLow = v(0.08, -0.12, 0.95), way = v(0.12, -0.12 + run * 0.35, 1), lUp = v(0.5, -0.82, 0.1), lLow = v(0.3, -0.3, 0.75), free = 1 - run * 0.7, recoil = 0;
      if (s.portrait) { rUp = v(-0.62, -0.76, 0.12); rLow = v(-0.52, 0.12 + Math.sin(T * 1.6) * 0.03, 0.8); way = v(-0.52, 0.24 + Math.sin(T * 1.6) * 0.05, 0.8); lUp = v(0.86, -0.34, 0.14); lLow = v(0.74, 0.5 + Math.sin(T * 1.9) * 0.08, 0.34); free = 1; }
      if (wild > 0.01) { rUp = mix(rUp, wild, -0.35, -0.4, 0.8); rLow = mix(rLow, wild, 0.1, 0.15, 1); way = mix(way, wild, 0, 0.12, 1); }
      if (s.swing >= 0) {
        const lift = smooth(0, 0.22, s.swing), end = smooth(0.78, 1, s.swing), k = Math.max(lift * (1 - end), wild);
        rUp = mix(rUp, k, -0.3, -0.22, 0.95); rLow = mix(rLow, k, 0.1, 0.12, 1); way = mix(way, k, 0, 0.02, 1);
        lUp = mix(lUp, k, 0.35, -0.5, 0.8); lLow = mix(lLow, k, -0.55, 0.12, 0.8); free = Math.max(free, k);
        recoil = smooth(0.34, 0.4, s.swing) * (1 - smooth(0.42, 0.72, s.swing));
        p.turn("spine", 0.05 * k - recoil * 0.1, 0.16 * k);
      }
      let spread = 0;
      if (s.cast) {
        const t = Math.min(1, s.cast.t), k = smooth(0, 0.22, t) * (1 - smooth(0.76, 1, t));
        if (s.cast.key === "q") {
          rUp = mix(rUp, k, -0.3, -0.18, 0.95); rLow = mix(rLow, k, 0.12, 0.14, 1); way = mix(way, k, 0, 0.03, 1); lUp = mix(lUp, k, 0.35, -0.42, 0.85); lLow = mix(lLow, k, -0.55, 0.16, 0.8);
          recoil = Math.max(recoil, smooth(0.4, 0.46, t) * (1 - smooth(0.5, 0.85, t)) * 1.7); p.turn("spine", 0.1 * k - recoil * 0.2, 0.16 * k);
        }
        // a hop and a cheer
        if (s.cast.key === "w") { lUp = mix(lUp, k, 0.5, 0.8, 0.2); lLow = mix(lLow, k, 0.1, 1, 0.1); rUp = mix(rUp, k, -0.8, 0.3, 0.2); rLow = mix(rLow, k, -0.4, 0.9, 0.2); way = mix(way, k, -0.3, 1, 0.1); }
        if (s.cast.key === "e") { p.turn("head", 0.15 * k, 0); recoil = Math.max(recoil, k * 0.4 * Math.abs(Math.sin(T * 26))); }
        if (s.cast.key === "r") { spread = k; }
        free = Math.max(free, k);
      }
      spread = Math.max(spread, float * (s.swing >= 0 || s.cast ? 0 : 0.8));
      if (spread) { rUp = mix(rUp, spread, -0.9, 0.05, 0.2); rLow = mix(rLow, spread, -0.8, 0.35, 0.35); way = mix(way, spread, -0.6, 0.5, 0.6); lUp = mix(lUp, spread, 0.9, 0.05, 0.2); lLow = mix(lLow, spread, 0.85, 0.4, 0.2); free = Math.max(free, spread); p.turn("spine", -0.14 * spread, 0); }
      p.point("armRight", rUp); p.point("forearmRight", rLow);
      p.point("armLeft", lUp, free); p.point("forearmLeft", lLow, free);
      if (float > 0.01) for (const [bone, k] of [["Left", 1], ["Right", -1]] as const) { p.point(`thigh${bone}`, v(0.1 * k, -0.9, 0.35 + 0.2 * k), float); p.point(`shin${bone}`, v(0.04 * k, -0.85, -0.6 + 0.15 * k), float); }
      if (s.stunned) p.turn("head", 0.2 + Math.sin(T * 6) * 0.08, Math.sin(T * 4) * 0.2);
      if (s.portrait) p.face(-0.16 + Math.sin(T * 0.6) * 0.12, 0.02 + Math.sin(T * 0.9) * 0.04, 1); else p.face(0, float ? -0.15 * float : 0.05, 0.8);
      p.turn("head", 0, 0, s.portrait ? 0.1 + Math.sin(T * 0.8) * 0.05 : 0);

      wind.uTime.value = T;
      const speed = root.position.clone().sub(last).length() / Math.max(dt, 0.001);
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.16 : Math.min(1.1, speed / 7), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? 0.24 + Math.sin(T * 0.9) * 0.08 : 0.04, 2, dt);

      // the cannon sits in her hand
      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      hand.setFromMatrixPosition(p.bones.middle1Right.matrixWorld).applyMatrix4(M);
      kick = ease(kick, recoil, 34, dt);
      const shake = wild * 0.1 + (s.portrait ? 0 : 0.0);
      aim.lerp(DIR.copy(way), 1 - Math.exp(-(s.portrait ? 40 : 24) * dt)).normalize();
      DIR.copy(aim).add(side.set(Math.sin(T * 47) * shake, kick * 0.38 + Math.sin(T * 53) * shake, 0)).normalize();
      side.crossVectors(UP, DIR).normalize(); up.crossVectors(DIR, side);
      gun.root.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, DIR));
      gun.root.position.copy(hand).addScaledVector(DIR, -kick * 0.09 - 0.01).addScaledVector(up, 0.02);
      const pulse = 0.85 + Math.sin(T * 3) * 0.15 + wild * (0.5 + Math.sin(T * 31) * 0.4) + kick * 1.6, alive = 1 - s.dead;
      gun.fire.material.opacity = Math.min(1, 0.4 * pulse) * alive; gun.fire.scale.setScalar(0.36 * pulse + 0.05 + wild * 0.35); gun.fire.material.color.set(wild > 0.5 ? RAINBOW[Math.floor(T * 14) % 6] : "#ffd27a");
      gun.light.intensity = (s.portrait ? 0.6 : 2.4) * pulse * alive;
      gun.pad.emissiveIntensity = 1.3 * pulse * alive;
      gun.root.scale.setScalar(1.1 * (1 + wild * Math.sin(T * 24) * 0.05));
      for (const { c, start } of gun.charms) { c.quaternion.copy(gun.root.quaternion).invert(); c.rotateX(Math.sin(T * 2.6 + start) * 0.2 + kick * 0.9); c.rotateY(Math.PI * 0.6); }
      prints.forEach((o, i) => {
        const t = (T * 1.5 + i / prints.length) % 1, a = i * 2.1 + T * 5; o.visible = wild > 0.05 && alive > 0.5;
        o.position.copy(gun.root.position).addScaledVector(DIR, 0.3 - t * 0.5).addScaledVector(side, Math.cos(a) * (0.2 + t * 0.4)).addScaledVector(up, 0.13 + Math.sin(a) * (0.2 + t * 0.4)); o.material.opacity = wild * Math.sin(t * Math.PI);
      });

      // champion screen: the whole dream runs through the air. in a fight two of them race around the wild cannon
      pets.forEach((b, i) => {
        const show = s.portrait ? 1 : i < 2 ? wild : 0;
        b.root.visible = show > 0.03 && alive > 0.5;
        if (!b.root.visible) return;
        const a = s.portrait ? -T * 0.62 + (i / 3) * Math.PI * 2 : T * 7 + i * Math.PI, r = s.portrait ? 1.06 + i * 0.1 : 0.86, h = s.portrait ? [1.42, 0.1, 0.5][i] + Math.sin(a * 2 + i) * 0.1 : 0.02 + Math.abs(Math.sin(T * 12 + i)) * 0.1;
        b.root.position.set(Math.sin(a) * r, h, Math.cos(a) * r * (s.portrait ? 0.75 : 1));
        b.root.rotation.set(0, a + (s.portrait ? -Math.PI / 2 : Math.PI / 2), 0);
        b.root.scale.setScalar((s.portrait ? 0.3 : 0.46) * show);
        b.move(T * (s.portrait ? 0.8 : 1.3) + i, { run: 1 });
      });

      const hop = s.cast?.key === "w" ? Math.sin(Math.min(1, s.cast.t * 1.4) * Math.PI) * 0.16 : 0, fall = smooth(0, 0.5, s.dead);
      inner.position.y = float * (0.3 + Math.sin(T * 2.2) * 0.06) + hop + fall * 0.14 - Math.max(0, s.dead - 0.7) * 1.2;
      inner.rotation.x = -fall * 1.5;
      if (fall) for (const bone of ["Left", "Right"]) p.point(`shin${bone}`, v(0, -0.8, -0.6), fall * 0.5);
    },
  };
}

/** The orb Laura keeps her spare motion in. */
export function buildCore(size: number) {
  const root = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(size, 30, 20), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPower: { value: 1 } },
    vertexShader: "varying vec3 vN, vE, vP; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `varying vec3 vN, vE, vP; uniform float uTime, uPower;
      void main(){ float rim = pow(1. - abs(dot(vN, vE)), 2.), a = atan(vP.z, vP.x), swirl = pow(.5 + .5 * sin(a * 3. + vP.y * ${(26 / size / 10).toFixed(1)} - uTime * 5.), 4.);
        vec3 c = mix(vec3(.45, .16, 1.), vec3(.86, .72, 1.), rim) * (.35 + rim * 1.5) + vec3(.55, .8, 1.) * swirl * .7; gl_FragColor = vec4(c * uPower, 1.); }` }));
  const heart = halo("#ffffff", size * 1.5, 0.95), glow = halo("#a35cff", size * 6, 0.55), hoops = [0, 1].map((i) => { const h = new THREE.Mesh(new THREE.TorusGeometry(size * (1.35 + i * 0.35), size * 0.035, 6, 50), shining(i ? "#7fd4ff" : "#d0a4ff", 0.9)); root.add(h); return h; });
  root.add(ball, heart, glow);
  return { root, move(time: number, power: number) {
    const u = (ball.material as THREE.ShaderMaterial).uniforms; u.uTime.value = time; u.uPower.value = power;
    heart.material.opacity = Math.min(1, 0.8 * power); glow.material.opacity = Math.min(1, 0.45 * power); hoops.forEach((h, i) => { h.rotation.set(time * (1.3 + i), time * (0.9 - i * 1.7), 0); (h.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.8 * power); });
  } };
}

export function buildLaura(): Rig {
  const { root, inner } = body(1.5), p = person("laura"), wind = drift(p.model, true), orb = buildCore(0.055), light = new THREE.PointLight("#b07bff", 4, 7, 1.8), silver = mat("#c4c8d8", { metal: 1, rough: 0.18 });
  inner.add(p.model, orb.root, light);
  p.grip("Right", 0.3); p.grip("Left", 0.2);
  // her eyes have been full of light since that night
  p.model.traverse((o) => { if (!(o instanceof THREE.SkinnedMesh)) return; const m = o.material as THREE.MeshStandardMaterial; if (m.name === "eyes") { const own = m.clone(); own.emissive.set("#c79bff"); own.emissiveMap = m.map; own.emissiveIntensity = 1.5; o.material = own; } });
  // hair with a little light of its own
  p.model.traverse((o) => { if (!(o instanceof THREE.SkinnedMesh)) return; const m = o.material as THREE.MeshStandardMaterial; if (o.name.startsWith("locks") || m.name === "locks") { const own = m.clone(); own.emissive.set("#8d86b4"); own.emissiveMap = m.map; own.emissiveIntensity = 0.3; own.onBeforeCompile = m.onBeforeCompile; own.customProgramCacheKey = m.customProgramCacheKey; o.material = own; } });
  const rings = [[0.17, 0.011], [0.24, 0.0135], [0.18, 0.0105], [0.105, 0.008]].map(([r, t], i) => { const o = mesh(new THREE.TorusGeometry(r, t, 12, 60), silver, inner); o.scale.z = 1.9; const line = new THREE.Mesh(new THREE.TorusGeometry(r - t * 0.9, t * 0.18, 6, 60), shining(i % 2 ? "#7fd4ff" : "#b583ff", 0.9)); o.add(line); return o; });
  // broken stone that forgot to fall
  const rubble = Array.from({ length: 9 }, (_, i) => { const s = mesh(boulder(0.05 + noise(i, 1) * 0.06, 0.05 + noise(i, 2) * 0.05, 0.04 + noise(i, 3) * 0.05, i + 4, 3), stone({ color: "#a8a4ac", scale: 2.4 }), inner); s.visible = false; return s; });

  let lean = 0, power = 1, spin = 0, open = 0;
  const hand = new THREE.Vector3(), core = new THREE.Vector3(0.4, 1.3, 0.2), cloud = new THREE.Vector3(-0.4, 1.3, 0.2), want = new THREE.Vector3(), last = new THREE.Vector3();
  return {
    root, height: 2.9,
    update(dt, s) {
      const T = s.time, breathe = Math.sin(T * 1.25), alive = 1 - s.dead;
      p.sample("idle", T * 0.7, 1);
      lean = ease(lean, s.moving, 6, dt);
      // she floats, one knee up
      for (const [side, k, bend] of [["Left", 1, 0.08], ["Right", -1, 0.62]] as const) {
        p.point(`thigh${side}`, v(-0.02 * k, -1, 0.06 + bend * 0.75 - lean * 0.5), 1);
        p.point(`shin${side}`, v(-0.04 * k, -1, -0.06 - bend * 1.25 - lean * (0.55 + bend) + breathe * 0.02 * k), 1);
        p.bones[`foot${side}`].quaternion.identity(); p.turn(`foot${side}`, 0.75 + lean * 0.12, 0, 0);
      }
      p.turn("spine", lean * 0.3 - 0.02, 0); p.turn("chest", lean * 0.06 + breathe * 0.012, 0);

      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      let rUp = v(-0.62, -0.74, 0.12 - lean * 0.5), rLow = v(-0.62, 0.42 + breathe * 0.04 - lean * 0.7, 0.55 - lean * 0.7), lUp = v(0.64, -0.7, 0.14 - lean * 0.3), lLow = v(0.66, 0.24 + breathe * 0.05 - lean * 0.3, 0.6 - lean * 0.3), bright = 1, wide = 0, turn = 1;
      if (s.portrait) { rUp = v(-0.74, -0.62, 0.16); rLow = v(-0.72, 0.52 + breathe * 0.03, 0.4); lUp = v(0.78, -0.58, 0.16); lLow = v(0.82, 0.3 + breathe * 0.03, 0.4); }
      if (s.swing >= 0) { const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.54, s.swing), k = back * (1 - smooth(0.74, 1, s.swing)); rUp = mix(rUp, k, -0.7 + go * 0.55, 0.1 - go * 0.1, -0.2 + go * 1.2); rLow = mix(rLow, k, -0.2, 0.8 - go * 0.75, -0.1 + go * 1.2); p.turn("spine", go * 0.08 * k, (-0.3 * back + 0.6 * go) * k); turn += k * 3; }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.28, t), go = smooth(0.34, 0.5, t), k = up * (1 - smooth(0.76, 1, t));
        // throws the whole orb forward
        if (s.cast.key === "q") { lUp = mix(lUp, k, 0.5 - go * 0.35, -0.05, -0.2 + go * 1.2); lLow = mix(lLow, k, 0.1, 0.75 - go * 0.7, -0.1 + go * 1.2); rUp = mix(rUp, k, -0.75, -0.2, -0.3); p.turn("spine", go * 0.12 * k, (0.35 * up - 0.75 * go) * k); }
        if (s.cast.key === "w") { rUp = mix(rUp, k, -0.95, 0.1, 0.1); rLow = mix(rLow, k, -0.8, 0.55, 0.2); lUp = mix(lUp, k, 0.95, 0.1, 0.1); lLow = mix(lLow, k, 0.8, 0.55, 0.2); wide = k; turn += k * 5; }
        // presses the air flat
        if (s.cast.key === "e") { lUp = mix(lUp, k, 0.35, 0.5 - go * 0.7, 0.75); lLow = mix(lLow, k, 0.05, 0.75 - go * 1.3, 0.8); rUp = mix(rUp, k, -0.35, 0.5 - go * 0.7, 0.75); rLow = mix(rLow, k, -0.05, 0.75 - go * 1.3, 0.8); p.turn("spine", (-0.1 * up + 0.28 * go) * k, 0); }
        if (s.cast.key === "r") { rUp = mix(rUp, k, -0.5, 0.85, 0.1); rLow = mix(rLow, k, -0.22, 1, 0.1); lUp = mix(lUp, k, 0.5, 0.85, 0.1); lLow = mix(lLow, k, 0.22, 1, 0.1); p.turn("spine", -0.2 * k, 0); wide = k; turn += k * 7; }
        bright += k * 1.1;
      }
      p.point("armRight", rUp); p.point("forearmRight", rLow); p.point("armLeft", lUp); p.point("forearmLeft", lLow);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(T * 6) * 0.08, Math.sin(T * 4) * 0.2);
      if (s.portrait) p.face(0.02 + Math.sin(T * 0.45) * 0.08, -0.02 + Math.sin(T * 0.7) * 0.02, 1); else p.face(0, s.cast?.key === "r" ? -0.3 : 0.05, 0.8);

      wind.uTime.value = T;
      const speed = root.position.clone().sub(last).length() / Math.max(dt, 0.001);
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.1 : Math.min(1, speed / 7), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? 0.2 + Math.sin(T * 0.8) * 0.12 : 0.05, 2, dt);

      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      power = ease(power, bright, 9, dt); spin += dt * turn; open = ease(open, wide, 8, dt);
      hand.setFromMatrixPosition(p.bones.middle1Left.matrixWorld).applyMatrix4(M);
      core.lerp(want.copy(hand).add(DIR.set(0.03, 0.12, 0.04)), 1 - Math.exp(-(s.portrait ? 30 : 14) * dt));
      orb.root.position.copy(core); orb.root.scale.setScalar(Math.max(0.01, (0.8 + power * 0.25) * alive)); orb.move(T, power * alive);
      light.position.copy(core); light.intensity = (s.portrait ? 0.3 : 3.4) * power * alive;
      // the rings hang in the air by her other hand, and circle all of her when she casts
      hand.setFromMatrixPosition(p.bones.middle1Right.matrixWorld).applyMatrix4(M);
      cloud.lerp(want.copy(hand), 1 - Math.exp(-(s.portrait ? 30 : 10) * dt));
      rings.forEach((o, i) => {
        const t = i / 3, bob = Math.sin(T * 1.3 + i * 1.4) * 0.02, k = 1 - open;
        o.position.set((cloud.x - 0.24 + t * 0.34) * k, (cloud.y - 0.02 + Math.sin(t * Math.PI) * 0.14 + t * 0.12 + bob) * k + (0.55 + i * 0.34) * open, (cloud.z + 0.02 - t * 0.12) * k);
        o.rotation.set(0.25 * k + (Math.PI / 2 + Math.sin(T * 3 + i) * 0.14) * open, (0.9 + i * 0.12) * k + Math.sin(spin * 0.7 + i) * 0.25, spin * (i % 2 ? 0.8 : -0.8));
        o.scale.set(1, 1, 2.3).multiplyScalar(Math.max(0.01, (1 + open * [2.1, 1.5, 1.8, 2.6][i]) * alive)); if (s.dead > 0.02) o.position.y = Math.max(0.03, o.position.y - s.dead * 1.4);
      });
      rubble.forEach((o, i) => {
        o.visible = s.portrait === true;
        if (!o.visible) return;
        const side = i % 2 ? 1 : -1, x = side * (0.5 + noise(i, 5) * 0.75); o.position.set(x + Math.sin(T * 0.23 + i) * 0.05, 0.15 + (i / 9) * 1.75 + Math.sin(T * 0.7 + i) * 0.05, -0.55 - noise(i, 6) * 0.5); o.rotation.set(T * 0.2 + i, T * 0.14 + i * 2, 0);
      });

      const fall = smooth(0, 0.55, s.dead), hover = 0.17 + breathe * 0.035;
      inner.position.y = hover * (1 - fall) + fall * 0.14 - Math.max(0, s.dead - 0.7) * 1.2;
      inner.rotation.x = -fall * 1.5;
    },
  };
}

/** A ribbon of light through some points. It runs, and fades out at both ends. */
function ribbon(points: THREE.Vector3[], color: string, thick: number) {
  const uniforms = { uTime: { value: 0 }, uPower: { value: 1 }, uColor: { value: new THREE.Color(color) } };
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 110, thick, 8), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: "varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * sin(uv.x * 3.14159) * .004, 1.); }",
    fragmentShader: "varying float vU; uniform float uTime, uPower; uniform vec3 uColor; void main(){ float ends = smoothstep(0., .16, vU) * smoothstep(1., .7, vU), run = .45 + .55 * pow(.5 + .5 * sin(vU * 11. - uTime * 2.4), 2.); gl_FragColor = vec4((uColor + vec3(.25) * run) * ends * run * uPower, 1.); }" }));
  return Object.assign(m, { uniforms });
}

export function buildTiffany(): Rig {
  const { root, inner } = body(1.52), p = person("tiffany"), wind = drift(p.model, true), slipper = buildHeel(0.12), lamp = new THREE.PointLight("#ffb6ee", 2, 6, 1.8);
  // satin wants something to reflect
  p.model.traverse((o) => { if (o instanceof THREE.Mesh && /skirt|lining|bodice|sleeves|shoulder|hip|puff|shoes|heels/.test((o.material as THREE.Material).name)) (o.material as THREE.MeshStandardMaterial).envMapIntensity = 1.7; });
  inner.add(p.model, slipper, lamp);
  p.grip("Right", 0.16); p.grip("Left", 0.14);
  const curl = (turns: number, from: number, r0: number, r1: number, y0: number, y1: number) => Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = from + t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t; return new THREE.Vector3(Math.sin(a) * r, y0 + (y1 - y0) * t + Math.sin(t * 9) * 0.03, Math.cos(a) * r * 0.8); });
  const show = new THREE.Group(), ribbons = [ribbon(curl(1.05, 2.4, 1.0, 0.78, 0.06, 0.32), "#ff7fd6", 0.018), ribbon(curl(0.95, 2.7, 1.08, 0.84, 0.1, 0.2), "#ffc864", 0.01), ribbon(curl(-0.6, -1.5, 0.8, 0.72, 1.5, 1.2), "#ff8fdc", 0.013), ribbon(curl(0.62, 1.25, 0.72, 0.78, 1.0, 1.55), "#ffd27a", 0.008)];
  show.add(...ribbons);
  const bits = Array.from({ length: 26 }, (_, i) => { const s = mesh(new THREE.OctahedronGeometry(0.008 + noise(i, 1) * 0.01, 0), shining(i % 3 ? "#ffc4ee" : "#ffe2a0", 0.95), show); s.castShadow = false; return s; });
  inner.add(show);

  let stride = Math.random(), glow = 1, away = 0;
  const hand = new THREE.Vector3(), seat = new THREE.Vector3(0.45, 1.25, 0.2), last = new THREE.Vector3();
  return {
    root, height: 2.85,
    update(dt, s) {
      const T = s.time, run = s.moving, still = 1 - run, breathe = Math.sin(T * 1.2);
      stride += dt * 1.24 * (0.4 + run * 0.6);
      p.sample("idle", T * 0.65, 1);
      p.sample("run", stride, run * 0.86);
      // one foot in front of the other, like at the end of a runway
      p.point("thighLeft", v(-0.06, -1, 0.17), still * 0.85); p.point("shinLeft", v(-0.05, -1, 0.02), still * 0.85);
      p.point("thighRight", v(0.03, -1, -0.07), still * 0.7); p.point("shinRight", v(0.05, -1, -0.12), still * 0.7);
      p.turn("footLeft", -0.06 * still, 0.14 * still); p.turn("footRight", 0.02 * still, -0.32 * still);
      p.turn("hips", 0, 0, 0.045 * still); p.turn("spine", -0.04 * still, 0.08 * still, -0.07 * still); p.turn("chest", breathe * 0.01, 0, -0.02 * still);

      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      let rUp = v(-0.66, -0.72, 0.08 - run * 0.3), rLow = v(-0.74, 0.1 + breathe * 0.04, 0.42 - run * 0.4), lUp = v(0.62, -0.74, 0.12 - run * 0.2), lLow = v(0.56, 0.28 + breathe * 0.04, 0.62 - run * 0.3), bright = 1, gone = 0;
      if (s.portrait) { rUp = v(-0.86, -0.4, 0.14); rLow = v(-0.72, 0.66 + breathe * 0.03, 0.3); lUp = v(0.8, -0.56, 0.16); lLow = v(0.92, 0.24 + breathe * 0.03, 0.34); }
      if (s.swing >= 0) { const back = smooth(0, 0.34, s.swing), go = smooth(0.36, 0.54, s.swing), k = back * (1 - smooth(0.74, 1, s.swing)); mix(rUp, k, -0.7 + go * 0.5, 0.15 - go * 0.1, -0.2 + go * 1.2); mix(rLow, k, -0.1, 0.9 - go * 0.8, -0.1 + go * 1.2); p.turn("spine", go * 0.06 * k, (-0.25 * back + 0.5 * go) * k); }
      if (s.cast) {
        const t = Math.min(1, s.cast.t), up = smooth(0, 0.28, t), go = smooth(0.32, 0.5, t), k = up * (1 - smooth(0.76, 1, t));
        // the slipper leaves her hand
        if (s.cast.key === "q") { mix(lUp, k, 0.9 - go * 0.7, 0.1, -0.3 + go * 1.2); mix(lLow, k, 0.4 - go * 0.3, 0.6 - go * 0.5, -0.4 + go * 1.4); p.turn("spine", go * 0.1 * k, (0.45 * up - 0.95 * go) * k); gone = smooth(0.3, 0.4, t); }
        if (s.cast.key === "w") { mix(lUp, k, 0.3, -0.5, 0.75); mix(lLow, k, -0.3, 0.55, 0.7); mix(rUp, k, -0.4, -0.45, 0.7); mix(rLow, k, 0.35 + Math.sin(T * 14) * 0.12, 0.75, 0.5); }
        // a snap of both hands, and the wardrobe opens
        if (s.cast.key === "e") { mix(rUp, k, -0.4 - go * 0.3, 0.6 - go * 0.4, 0.5); mix(rLow, k, -0.1 - go * 0.5, 1 - go * 0.6, 0.2 + go * 0.4); mix(lUp, k, 0.4 + go * 0.3, 0.6 - go * 0.4, 0.5); mix(lLow, k, 0.1 + go * 0.5, 1 - go * 0.6, 0.2 + go * 0.4); p.turn("spine", (-0.12 * up + 0.16 * go) * k, go * 0.5 * k); }
        // and a bow is not necessary
        if (s.cast.key === "r") { mix(rUp, k, -0.7, 0.72, 0.1); mix(rLow, k, -0.4, 0.95, 0.05); mix(lUp, k, 0.8, 0.5, 0.1); mix(lLow, k, 0.75, 0.66, 0.1); p.turn("spine", -0.16 * k, 0.15 * k); }
        bright += k * 1.2;
      }
      p.point("armRight", rUp); p.point("forearmRight", rLow); p.point("armLeft", lUp); p.point("forearmLeft", lLow);
      if (s.stunned) p.turn("head", 0.2 + Math.sin(T * 6) * 0.08, Math.sin(T * 4) * 0.2);
      if (s.portrait) p.face(-0.1 + Math.sin(T * 0.42) * 0.07, -0.05, 1); else p.face(0, s.cast?.key === "r" ? -0.35 : 0.02, 0.8);

      wind.uTime.value = T;
      const speed = root.position.clone().sub(last).length() / Math.max(dt, 0.001);
      last.copy(root.position);
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.35 : Math.min(1.3, speed / 6.5), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? -0.35 + Math.sin(T * 0.7) * 0.16 : 0.08, 2, dt);

      p.model.updateMatrixWorld(true);
      M.copy(inner.matrixWorld).invert();
      glow = ease(glow, bright, 9, dt); away = ease(away, gone, 14, dt);
      hand.setFromMatrixPosition(p.bones.middle1Left.matrixWorld).applyMatrix4(M).add(DIR.set(0.05, 0.13 + Math.sin(T * 1.6) * 0.012, 0.03));
      seat.lerp(hand, 1 - Math.exp(-(s.portrait ? 30 : 16) * dt));
      const alive = 1 - s.dead;
      slipper.position.copy(seat); slipper.rotation.set(0, s.portrait ? 2.75 + Math.sin(T * 0.6) * 0.35 : T * 1.4, 0.1); slipper.scale.setScalar(Math.max(0.001, 0.12 * (0.9 + glow * 0.12) * alive * (1 - away)));
      lamp.position.copy(seat); lamp.intensity = (s.portrait ? 0.5 : 2.4) * glow * alive;
      show.visible = s.portrait === true;
      if (show.visible) {
        ribbons.forEach((r, i) => { r.uniforms.uTime.value = T + i; r.rotation.y = Math.sin(T * 0.25 + i) * 0.25 + (i < 2 ? 0 : 0.1); });
        bits.forEach((b, i) => { const a = i * 2.4 + T * 0.16, r = 0.55 + noise(i, 5) * 0.65; b.position.set(Math.sin(a) * r, (noise(i, 6) * 1.8 + T * 0.05 * (0.5 + noise(i, 7))) % 1.85, Math.cos(a) * r * 0.7); if (Math.abs(b.position.x) < 0.3) b.position.z = -Math.abs(b.position.z) - 0.2; b.rotation.set(T + i, T * 0.7, 0); });
      }
      const fall = smooth(0, 0.5, s.dead);
      inner.rotation.x = -fall * 1.45;
      inner.position.y = fall * 0.16 - Math.max(0, s.dead - 0.7) * 1.2;
    },
  };
}

/** A curved hunting blade with a crescent cut into it. The grip is at the origin, the point goes along +y. */
export function buildBlade() {
  const g = new THREE.Group(), outline = new THREE.Shape();
  outline.moveTo(-0.018, 0.07); outline.lineTo(-0.034, 0.1); outline.quadraticCurveTo(-0.03, 0.2, 0.01, 0.31); outline.quadraticCurveTo(0.05, 0.42, 0.135, 0.5); outline.quadraticCurveTo(0.075, 0.38, 0.062, 0.29); outline.lineTo(0.074, 0.27); outline.quadraticCurveTo(0.05, 0.25, 0.046, 0.19); outline.quadraticCurveTo(0.044, 0.13, 0.062, 0.1); outline.lineTo(0.02, 0.07);
  const moon = new THREE.Path(); moon.absarc(0.008, 0.18, 0.017, 0.9, 5.4, false); moon.absarc(0.017, 0.18, 0.0125, 5.0, 1.3, true); outline.holes.push(moon);
  const steel = new THREE.ExtrudeGeometry(outline, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.006, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.002);
  mesh(steel, mat("#8d99ad", { metal: 0.9, rough: 0.3 }), g);
  mesh(new THREE.CapsuleGeometry(0.0145, 0.12, 6, 12), mat("#33241c", { rough: 0.75 }), g);
  for (let i = 0; i < 6; i++) mesh(new THREE.TorusGeometry(0.0155, 0.003, 6, 16).rotateX(Math.PI / 2 + 0.25), mat("#1c1412", { rough: 0.8 }), g, 0, -0.05 + i * 0.02, 0);
  mesh(new THREE.CapsuleGeometry(0.012, 0.075, 4, 10).rotateZ(Math.PI / 2 - 0.25).scale(1, 1, 0.8), mat("#3a3f4a", { metal: 0.95, rough: 0.35 }), g, 0.006, 0.075, 0);
  mesh(new THREE.ConeGeometry(0.02, 0.05, 8).rotateX(Math.PI), mat("#3a3f4a", { metal: 0.95, rough: 0.35 }), g, 0, -0.095, 0);
  return g;
}

export function buildMarten(): Rig {
  const { root, inner } = body(1.62), p = person("marten"), wind = drift(p.model), fur = growFur(p.model, 14), blade = buildBlade(), hold = joint(p.bones.handRight);
  inner.add(p.model);
  p.grip("Right", 0.95); p.grip("Left", 0.42);
  hold.add(blade);
  blade.name = "blade";
  blade.position.copy(p.bones.middle1Right.position).multiplyScalar(0.82).add(new THREE.Vector3(0, -0.028, 0.012));
  blade.rotation.set(2.4, 0, 0.65);
  // eyes that burn in the dark
  const eyes: THREE.MeshStandardMaterial[] = [];
  p.model.traverse((o) => { if (o instanceof THREE.SkinnedMesh && (o.material as THREE.Material).name === "wild eyes") { const m = (o.material as THREE.MeshStandardMaterial).clone(); m.emissive.set("#ffae2a"); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor.rgb * vColor.rgb * 1.6;"); }; o.material = m; eyes.push(m); } });
  const glints = [-1, 1].map((s) => { const h = halo("#ffb52e", 0.16, 0); joint(p.bones.head, s * 0.045, 0.105, 0.125).add(h); return h; });

  type Skin = THREE.MeshStandardMaterial & { userData: { was?: { opacity: number; transparent: boolean } } };
  // fewer hairs on a phone, nobody sees the difference from up there
  const coarse = matchMedia("(pointer: coarse)").matches, near = coarse ? 2 : 1, afar = coarse ? 4 : 2;
  let solid = 1, stride = Math.random(), low = 0, high = 0, wild = 0, sway = 0, turnBefore = 0;
  const last = new THREE.Vector3(), pull = new THREE.Vector3();
  return {
    root, height: 2.75,
    fade(k) {
      if (Math.abs(k - solid) < 0.004) return;
      solid = k;
      fur.every(k > 0.97 ? afar : 0);
      p.model.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || o.userData.layer) return;
        const own = o.userData.own as Skin | undefined ?? ((from: Skin) => { const m = from.clone() as Skin; m.onBeforeCompile = from.onBeforeCompile; m.customProgramCacheKey = from.customProgramCacheKey; m.userData.was = { opacity: from.opacity, transparent: from.transparent }; return (o.userData.own = o.material = m); })(o.material as Skin);
        const was = own.userData.was!, bright = own.name === "wild eyes";
        own.opacity = was.opacity * (bright ? Math.max(k, Math.min(1, k * 3)) : k);
        const thin = was.transparent || k < 0.99;
        if (own.transparent !== thin) { own.transparent = thin; own.needsUpdate = true; }
        o.castShadow = k > 0.6;
      });
      blade.visible = k > 0.2;
    },
    update(dt, s) {
      const T = s.time, run = s.moving, breathe = Math.sin(T * 1.7);
      low = ease(low, s.stalk ? 1 : 0, 8, dt); high = ease(high, s.cling ? 1 : 0, 12, dt); wild = ease(wild, s.flurry ? 1 : 0, 20, dt);
      stride += dt * 1.45 * (0.4 + run * 0.6);
      p.sample("idle", T * 0.8, 1);
      p.sample("run", stride, run);
      const still = 1 - run, crouch = (s.portrait ? 0.82 : 0.34) + low * 0.5;
      // knees bent, weight forward, ready to go
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) {
        const front = side === "Right" ? 1 : -1;
        p.point(`thigh${side}`, v(0.3 * k, -1, 0.42 * crouch + front * 0.34), still * 0.9); p.point(`shin${side}`, v(0.1 * k, -1, -0.62 * crouch + front * 0.1 - 0.12), still * 0.9);
        p.turn(`foot${side}`, (0.2 * crouch) * still, 0.25 * k * still);
      }
      const lean = 0.22 + crouch * 0.4 + run * 0.16;
      p.turn("spine", lean * 0.75 + breathe * 0.012, s.portrait ? 0.1 : 0); p.turn("chest", lean * 0.45, s.portrait ? 0.12 : 0);

      const mix = (from: THREE.Vector3, k: number, x: number, y: number, z: number) => from.multiplyScalar(1 - k).add(v(x, y, z).multiplyScalar(k)).normalize();
      // the blade hand low, the other hand open in front
      let rUp = v(-0.62, -0.78, 0.12 - run * 0.4), rLow = v(-0.24, -0.72, 0.66 - run * 0.5), lUp = v(0.7, -0.52, 0.4 - run * 0.8), lLow = v(0.24, -0.12 + breathe * 0.04, 0.95 - run * 1.3), swipe = 0;
      if (s.portrait) { rUp = v(-0.66, -0.7, 0.34); rLow = v(-0.16, -0.66, 0.72); lUp = v(0.86, -0.3, 0.4); lLow = v(0.52, 0.1 + breathe * 0.03, 0.85); }
      if (low > 0.01) { mix(rUp, low, -0.6, -0.55, -0.5); mix(rLow, low, -0.4, -0.75, 0.3); mix(lUp, low, 0.5, -0.8, 0.5); mix(lLow, low, 0.1, -0.7, 0.8); }
      const slash = (right: boolean, back: number, go: number, k: number) => {
        const m = right ? -1 : 1, up = right ? rUp : lUp, down = right ? rLow : lLow;
        mix(up, k, m * (0.95 - go * 1.5), 0.35 - go * 0.75, 0.1 + go * 0.9); mix(down, k, m * (0.6 - go * 1.7), 0.7 - go * 1.2, 0.3 + go * 0.8);
        p.turn("spine", go * 0.18 * k, m * (-0.55 * back + 1.15 * go) * k); swipe = Math.max(swipe, k);
      };
      if (s.swing >= 0) { const back = smooth(0, 0.3, s.swing), go = smooth(0.32, 0.5, s.swing), k = back * (1 - smooth(0.72, 1, s.swing)); slash(Math.floor(T * 0.9) % 2 === 0, back, go, k); }
      if (s.cast) {
        const t = Math.min(1, s.cast.t);
        if (s.cast.key === "q") { slash(false, smooth(0, 0.1, t), smooth(0.02, 0.3, t), smooth(0, 0.06, t) * (1 - smooth(0.34, 0.5, t))); slash(true, smooth(0.36, 0.5, t), smooth(0.5, 0.72, t), smooth(0.36, 0.5, t) * (1 - smooth(0.82, 1, t))); }
        if (s.cast.key === "e" || s.cast.key === "r") { const k = smooth(0, 0.12, t) * (1 - smooth(0.7, 1, t)); mix(rUp, k, -0.5, 0.8, 0.3); mix(rLow, k, -0.2, 0.85, 0.5); mix(lUp, k, 0.5, 0.8, 0.3); mix(lLow, k, 0.2, 0.85, 0.5); p.turn("spine", -0.5 * k, 0); }
      }
      if (wild > 0.01) slash(Math.sin(T * 34) > 0, 0.5, 0.5 + 0.5 * Math.sin(T * 34), wild);
      if (high > 0.01) {
        // back against the stone, one hand holding on above
        mix(rUp, high, -0.55, 0.8, -0.45); mix(rLow, high, -0.15, 0.9, -0.5); mix(lUp, high, 0.62, -0.55, 0.3); mix(lLow, high, 0.35, -0.1, 0.9);
        for (const [side, k] of [["Left", 1], ["Right", -1]] as const) { p.point(`thigh${side}`, v(0.55 * k, -0.25, 0.8), high); p.point(`shin${side}`, v(0.12 * k, -0.95, -0.75), high); }
      }
      p.point("armRight", rUp); p.point("forearmRight", rLow); p.point("armLeft", lUp); p.point("forearmLeft", lLow);
      if (s.stunned) p.turn("head", 0.3 + Math.sin(T * 6) * 0.08, Math.sin(T * 4) * 0.25);
      if (s.portrait) p.face(-0.12 + Math.sin(T * 0.5) * 0.1, 0.16, 1); else p.face(Math.sin(T * 0.6) * 0.08 * still, 0.1, 0.9);

      // two tails with a mind of their own. they swing out when he turns and stream behind when he runs
      const speed = root.position.clone().sub(last), fast = speed.length() / Math.max(dt, 0.001), turned = Math.atan2(Math.sin(root.rotation.y - turnBefore), Math.cos(root.rotation.y - turnBefore)) / Math.max(dt, 0.001);
      last.copy(root.position); turnBefore = root.rotation.y;
      sway = ease(sway, THREE.MathUtils.clamp(turned * 0.05, -0.35, 0.35), 5, dt);
      const stream = Math.min(1, fast / 7);
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) for (let i = 0; i < 8; i++) {
        const wave = Math.sin(T * (1.5 + stream * 5) - i * 0.62 + (k > 0 ? 0 : 1.7)) * (0.05 + i * 0.013), rest = s.portrait ? 1 : 0.8;
        const lift = [-0.32, -0.12, 0.16, 0.34, 0.44, 0.46, 0.42, 0.36][i] * rest * (1 - stream * 0.75) + (i === 0 ? 0.28 * lean : 0) + low * (i < 3 ? 0.12 : -0.1), out = [0.62, 0.3, 0.1, -0.1, -0.2, -0.24, -0.24, -0.2][i] * rest * (1 - stream * 0.6);
        const b = p.bones[`tail${i + 1}${side}`];
        b.quaternion.setFromEuler(new THREE.Euler(lift + wave * 0.5, -k * out + wave + sway * (0.4 + i * 0.12), 0));
      }

      wind.uTime.value = T;
      wind.uTrail.value = ease(wind.uTrail.value, s.portrait ? 0.7 : Math.min(1.6, fast / 5.5), 4, dt);
      wind.uSide.value = ease(wind.uSide.value, s.portrait ? 0.5 + Math.sin(T * 0.7) * 0.18 : 0.06, 2, dt);
      fur.wind.uTime.value = T;
      fur.wind.uPull.value.lerp(pull.set(0, -0.12, -stream * 0.5), 1 - Math.exp(-6 * dt));
      if (solid > 0.97) fur.every(s.portrait ? near : afar);
      const alive = 1 - s.dead, burn = (1.1 + low * 1.6 + wild * 1.4) * alive;
      for (const m of eyes) m.emissiveIntensity = burn;
      for (const h of glints) { h.material.opacity = (low * 0.5 + wild * 0.6 + (s.portrait ? 0.05 : 0.1)) * alive * Math.min(1, solid * 2.4); }

      const fall = smooth(0, 0.5, s.dead);
      inner.rotation.x = -fall * 1.45 - high * 0.12;
      inner.position.y = -0.1 * crouch * still * (1 - high) - run * 0.02 + fall * 0.24 - Math.max(0, s.dead - 0.7) * 1.2;
    },
  };
}
