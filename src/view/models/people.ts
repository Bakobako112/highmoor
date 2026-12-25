import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { body, ease, halo, joint, lathe, light as shining, mat, mesh, noise, starShape, type Rig } from "../kit";

type Clip = { frames: number; speed: number; height: number[]; rotation: string };
let motion: { fps: number; bones: string[]; clips: Record<string, Clip & { q: Int16Array }> };
const people = new Map<string, THREE.Object3D>();

export async function loadPeople(names: string[], progress: (part: number) => void) {
  const loader = new GLTFLoader().register((parser) => {
    // plain image loading works on more sites than the default
    parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
    return { name: "plain images" };
  });
  const done = new Array(names.length).fill(0);
  const [m] = await Promise.all([
    fetch("models/motion.json").then((r) => r.json()),
    ...names.map((name, i) => loader.loadAsync(`models/${name}.glb`, (e) => { done[i] = e.total ? e.loaded / e.total : 0.5; progress(done.reduce((a, b) => a + b, 0) / names.length); })
      .then((g) => { prepare(g.scene); people.set(name, g.scene); })),
  ]);
  for (const c of Object.values(m.clips) as (Clip & { q: Int16Array })[]) c.q = new Int16Array(Uint8Array.from(atob(c.rotation), (x) => x.charCodeAt(0)).buffer);
  motion = m;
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
    if (m.name === "eyes") { m.roughness = 0.32; m.envMapIntensity = 1.4; }
    if (m.name === "cape" || m.name.endsWith("petals")) { o.castShadow = false; m.depthWrite = false; o.renderOrder = m.name === "cape" ? 3 : 4; }
    if (m.name === "locks") { m.alphaToCoverage = true; m.alphaTest = 0.35; m.envMapIntensity = 0.7; }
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
  const hipsY = bones.hips.position.y;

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
    bones.hips.position.y = weight >= 1 ? hipsY + h : bones.hips.position.y + (hipsY + h - bones.hips.position.y) * weight;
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
function drift(model: THREE.Object3D) {
  const wind = { uTime: { value: 0 }, uTrail: { value: 0 } }, amount: Record<string, number> = { cape: 1, skirt: 0.32, lining: 0.32, locks: 0.3 };
  model.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const loose = amount[(o.material as THREE.Material).name];
    if (!loose) return;
    const m = (o.material as THREE.MeshStandardMaterial).clone();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, wind);
      s.vertexShader = `uniform float uTime, uTrail;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        float end = uv.y * uv.y * ${loose.toFixed(2)};
        transformed.z -= end * (uTrail * .5 + .05 * sin(uTime * 1.7 + uv.x * 7. + uv.y * 4.));
        transformed.x += end * .07 * sin(uTime * 1.2 + uv.y * 5. + uv.x * 3.);
        transformed.y += end * (uTrail * .22 + .03 * sin(uTime * 2.1 + uv.x * 11.));`);
    };
    m.customProgramCacheKey = () => `drift${loose}`;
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
