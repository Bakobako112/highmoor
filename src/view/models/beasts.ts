import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

export type Kind = "wolf" | "fox" | "werewolf" | "bird" | "bat" | "dragon" | "sparrow";
const kinds = new Map<Kind, THREE.Object3D>();
export const spiritTime = { value: 0 };

export async function loadBeasts(progress: (part: number) => void) {
  const g = await new GLTFLoader().loadAsync("models/beasts.glb", (e) => progress(e.total ? Math.min(1, e.loaded / e.total) : 0.5));
  for (const o of [...g.scene.children]) kinds.set(o.name as Kind, o);
}

export async function loadSparrow() {
  const g = await new GLTFLoader().loadAsync("models/sparrow.glb");
  for (const o of [...g.scene.children]) kinds.set(o.name as Kind, o);
}

/** Ghostly: see-through in the middle, bright at the edges, with light drifting along the body. */
function spirit(tint: string, edge: string) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, vertexColors: true, depthWrite: false,
    uniforms: { uTime: spiritTime, uTint: { value: new THREE.Color(tint) }, uEdge: { value: new THREE.Color(edge) }, uSolid: { value: 1 }, uFlap: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN, vE, vAt; varying float vGlow; uniform float uTime, uFlap;
      void main(){
        vGlow = color.r; vAt = position;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #ifdef USE_INSTANCING
          float beat = sin(uTime * 17. + float(gl_InstanceID) * 2.4);
          transformed.y += abs(position.x) * beat * .75; transformed.x *= 1. - abs(beat) * .22;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(transformed, 1.);
          vN = normalize(normalMatrix * mat3(instanceMatrix) * objectNormal);
        #else
          vec4 mv = modelViewMatrix * vec4(transformed, 1.);
          vN = normalize(normalMatrix * objectNormal);
        #endif
        vE = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN, vE, vAt; varying float vGlow; uniform float uTime, uSolid; uniform vec3 uTint, uEdge;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5); }
      float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        vec3 N = normalize(vN); float facing = abs(dot(N, normalize(vE))), rim = pow(1. - facing, 1.7);
        float drift = n(vAt * vec3(5., 5., 2.6) + vec3(0., -uTime * .5, uTime * 1.6)), fine = n(vAt * vec3(22., 22., 9.) + vec3(0., 0., uTime * 2.));
        float lit = .5 + .5 * N.y;
        vec3 c = mix(uTint * (.5 + .55 * lit + .4 * drift), uEdge * 1.35, clamp(.06 + rim * 1.2 + (fine - .5) * .32 + lit * .12, 0., 1.));
        c += uEdge * smoothstep(.6, .85, drift) * .35;
        float horn = smoothstep(.3, .6, vGlow), eye = smoothstep(.93, .99, vGlow);
        c = mix(c, uEdge * (.75 + lit * .5), horn * .75);
        c = mix(c, vec3(1., .78, 1.) * 3.6, eye);
        // wings are only a thin skin
        float skin = smoothstep(.01, .02, vGlow) * (1. - smoothstep(.04, .06, vGlow));
        float a = clamp(.42 + rim * .6 + drift * .2 + horn * .4 + eye, 0., 1.) * (1. - skin * .45);
        gl_FragColor = vec4(c, a * uSolid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
export const TINT = "#7867ff", EDGE = "#ddd0ff";

// drawn first without colour, so only the outside of a ghost is seen and not its insides
function mould(m: THREE.ShaderMaterial) {
  const d = m.clone();
  d.uniforms = m.uniforms;
  d.colorWrite = false;
  d.depthWrite = true;
  return d;
}

export type Beast = { root: THREE.Group; bones: Record<string, THREE.Bone>; fade: (solid: number) => void; move: (time: number, how: { run?: number; bite?: number; flap?: number; glide?: number; rear?: number }) => void };

export function buildBeast(kind: Exclude<Kind, "bat">, tint = TINT, edge = EDGE): Beast {
  const root = new THREE.Group(), model = clone(kinds.get(kind)!), material = spirit(tint, edge), alive = kind === "sparrow", bones: Record<string, THREE.Bone> = {}, home: Record<string, THREE.Vector3> = {}, skins: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) { const name = o.name.replace(/_\d+$/, ""); bones[name] = o as THREE.Bone; home[name] = o.position.clone(); }
    if (o instanceof THREE.SkinnedMesh) {
      o.frustumCulled = false;
      if (alive) { o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }); o.castShadow = true; return; }
      o.material = material; o.renderOrder = 4; skins.push(o);
    }
  });
  for (const o of skins) {
    const under = new THREE.SkinnedMesh(o.geometry, mould(material));
    under.bind(o.skeleton, o.bindMatrix);
    under.position.copy(o.position); under.quaternion.copy(o.quaternion); under.scale.copy(o.scale);
    under.frustumCulled = false;
    under.renderOrder = 3;
    o.parent!.add(under);
  }
  root.add(model);
  const set = (name: string, x: number, y = 0, z = 0) => bones[name]?.rotation.set(x, y, z), S = Math.sin, C = Math.cos;

  const gait: Record<string, Beast["move"]> = {
    // four legs: a gallop, front and back pairs half a beat apart
    hound(time, { run = 0, bite = 0 }) {
      const t = time * 13, breathe = S(time * 2.2);
      const sway = S(t) * run;
      bones.hips.position.y = home.hips.y + (Math.abs(S(t * 0.5 + 0.6)) * 0.11 - 0.04) * run + breathe * 0.004;
      set("hips", -0.16 * sway - bite * 0.18); set("spine", 0.24 * S(t + 0.5) * run); set("chest", 0.18 * S(t + 0.9) * run - bite * 0.12);
      set("neck", 0.12 * run - 0.14 * S(t + 0.6) * run + breathe * 0.02 + bite * 0.35, S(time * 0.8) * 0.12 * (1 - run)); set("head", -0.08 * run - 0.1 * S(t + 0.9) * run - bite * 0.3, S(time * 0.8) * 0.2 * (1 - run));
      set("jaw", -0.12 + bite * 0.35 * S(time * 24) + 0.05 * breathe);
      [["Left", 0], ["Right", 0.75]].forEach(([side, off]) => {
        const a = t + (off as number), b = t + Math.PI * 0.95 + (off as number);
        set(`arm${side}`, S(a) * 0.95 * run); set(`fore${side}`, -Math.max(0, C(a)) * 1.25 * run); set(`paw${side}`, Math.max(0, C(a)) * 0.9 * run);
        set(`thigh${side}`, S(b) * 0.9 * run); set(`shin${side}`, Math.max(0, C(b)) * 0.95 * run); set(`hock${side}`, -Math.max(0, C(b)) * 0.8 * run + S(b) * 0.2 * run); set(`toes${side}`, 0);
      });
      set("tail1", 0.25 - run * 0.55 + S(t + 1) * 0.14 * run, S(time * 2.4) * 0.22); set("tail2", 0.15 - run * 0.12, S(time * 2.4 - 0.7) * 0.28); set("tail3", 0.1, S(time * 2.4 - 1.4) * 0.3);
    },
    // two legs: long leaps with the claws going round
    werewolf(time, { run = 0, bite = 0 }) {
      const t = time * 11, s = S(t), slash = S(time * 9);
      bones.hips.position.y = home.hips.y - 0.12 * run + Math.abs(C(t)) * 0.12 * run + S(time * 2) * 0.006;
      set("hips", 0.42 * run, s * 0.15 * run); set("spine", 0.28 * run, -slash * 0.28 * run); set("chest", 0.16 * run + S(time * 2) * 0.02, -slash * 0.42 * run); set("neck", -0.4 * run, slash * 0.22 * run); set("head", -0.38 * run, slash * 0.2 * run); set("jaw", -0.08 + 0.14 * S(time * 5) + bite * 0.1);
      [["Left", 1], ["Right", -1]].forEach(([side, k]) => {
        const m = k as number, a = Math.max(0, slash * m), b = Math.max(0, -slash * m);
        set(`arm${side}`, -0.5 * run - a * 1.9 * run + b * 0.5 * run + 0.1 * S(time * 2), 0, (0.22 + a * 0.5) * m * run); set(`fore${side}`, -0.45 * run - a * 0.35 * run - 0.15); set(`paw${side}`, -0.2 + a * 0.6 * run);
        set(`thigh${side}`, -0.35 * run - s * m * 0.95 * run); set(`shin${side}`, 0.25 * run + Math.max(0, C(t) * m) * 0.9 * run); set(`hock${side}`, -0.2 * run - Math.max(0, C(t) * m) * 0.5 * run); set(`toes${side}`, 0.2 * run);
      });
      set("tail1", -0.7 * run + 0.1, S(time * 3) * 0.25); set("tail2", 0.1, S(time * 3 - 0.8) * 0.3); set("tail3", 0.1, S(time * 3 - 1.5) * 0.3);
    },
    bird(time, { flap = 1 }) {
      const t = time * 9, up = S(t);
      model.position.y = -up * 0.03 * flap;
      for (const [side, k] of [["Left", 1], ["Right", -1]] as const) { set(`wing${side}`, 0, 0, (up * 0.75 * flap + 0.18) * k); set(`tip${side}`, 0, 0, (S(t - 0.9) * 0.85 * flap - 0.12) * k); }
      set("tail", -0.1 + up * 0.08); set("head", 0.05);
    },
    dragon(time, { flap = 1, glide = 0, bite = 0, rear = 0 }) {
      const t = time * 4.2, up = S(t), k = flap * (1 - glide * 0.75);
      bones.hips.position.y = home.hips.y - S(t - 0.5) * 0.16 * k;
      set("hips", -rear * 0.75 + 0.05); set("chest", -rear * 0.2 + S(t - 0.6) * 0.05 * k);
      const look = S(time * 0.7) * 0.12;
      set("neck1", rear * 0.1 + S(time * 1.6) * 0.06, look); set("neck2", 0.02 + rear * 0.3 + S(time * 1.6 - 0.7) * 0.07, look); set("neck3", 0.04 + rear * 0.3 + S(time * 1.6 - 1.4) * 0.07, look); set("head", 0.14 + rear * 0.25, look); set("jaw", -0.12 + bite * 0.22 + S(time * 2.3) * 0.04);
      for (const [side, m] of [["Left", 1], ["Right", -1]] as const) {
        set(`wing${side}`, 0, up * 0.12 * m * k, (up * 0.52 * k + 0.24) * m); set(`elbow${side}`, 0, S(t - 0.5) * 0.16 * m * k, (S(t - 0.7) * 0.3 * k + 0.02) * m); set(`wrist${side}`, 0, S(t - 0.9) * 0.18 * m * k, (S(t - 1.25) * 0.34 * k - 0.08) * m);
        set(`arm${side}`, 0.35 + S(time * 1.9 + m) * 0.08); set(`fore${side}`, -0.3); set(`thigh${side}`, 0.6 + S(time * 1.7 + m) * 0.08); set(`shin${side}`, 0.3); set(`hock${side}`, 0.2);
      }
      for (let i = 1; i <= 4; i++) set(`tail${i}`, S(time * 2.1 - i * 0.75) * 0.1 + (i === 1 ? rear * 0.4 : 0), S(time * 1.35 - i * 0.7) * 0.17);
    },
  };
  gait.wolf = gait.fox = gait.hound;
  gait.sparrow = gait.bird;
  const step = gait[kind];
  step(0, {});
  return { root, bones, fade(solid) { material.uniforms.uSolid.value = solid; root.visible = solid > 0.01; }, move: step };
}

/** Many bats in one draw call. Place them with setMatrixAt, the wings beat by themselves. */
export function buildBats(count: number, tint = TINT, edge = EDGE) {
  let geometry: THREE.BufferGeometry | null = null;
  kinds.get("bat")!.updateMatrixWorld(true);
  kinds.get("bat")!.traverse((o) => { if (o instanceof THREE.Mesh) geometry = o.geometry.clone().applyMatrix4(o.matrixWorld); });
  const bats = new THREE.InstancedMesh(geometry!, spirit(tint, edge), count);
  bats.frustumCulled = false;
  bats.renderOrder = 4;
  return bats;
}
