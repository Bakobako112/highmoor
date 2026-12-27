import * as THREE from "three";
import { growFur } from "../fur";
import { ease, halo, joint, light, mesh, noise, type Rig } from "../kit";
import { boulder, stone, textures } from "../surface";
import { creature } from "./people";

export const VOID = "#c04dff", PALE_VOID = "#f0b8ff";
const smooth = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);

/** Stone or hide with something bright underneath. The cracks follow the shape, so nothing has to be painted. */
function cracked(from: THREE.MeshStandardMaterial, size: number, o: { rock: number; scale: number; bump: number; fine: number; much: [number, number]; rough: number }, glow: { uTime: THREE.IUniform; uPower: THREE.IUniform }) {
  const m = from.clone();
  m.roughness = o.rough; m.envMapIntensity = 0.8;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, glow, { tRock: { value: textures.rock }, tRockN: { value: textures.rock_n }, uGlow: { value: new THREE.Color(VOID) } });
    s.vertexShader = `varying vec3 vRest, vRestN;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>\n vRest = position * ${size.toFixed(5)}; vRestN = normal;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRest, vRestN; uniform sampler2D tRock, tRockN; uniform float uTime, uPower; uniform vec3 uGlow; uniform mat3 normalMatrix; vec3 sides; float line, heat;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        sides = pow(abs(normalize(vRestN)), vec3(4.)); sides /= sides.x + sides.y + sides.z; vec3 at = vRest * ${o.scale.toFixed(2)};
        vec3 rock = texture2D(tRock, at.zy).rgb * sides.x + texture2D(tRock, at.xz).rgb * sides.y + texture2D(tRock, at.xy).rgb * sides.z;
        rock = mix(rock, vec3(dot(rock, vec3(.34))), .8);
        diffuseColor.rgb *= mix(vec3(1.), pow(rock * 2.1, vec3(1.35)), ${o.rock.toFixed(2)});
        vec3 q = vRest * ${o.fine.toFixed(2)} + (rock - .4) * .3 + sin(vRest.yzx * 23.) * .12; float ridge = 1. - abs(n3(q) * 2. - 1.), where = smoothstep(${o.much[0].toFixed(2)}, ${o.much[1].toFixed(2)}, n3(vRest * 2.7 + 5.) + (uPower - 1.) * .07);
        line = smoothstep(.945, .99, ridge) * where; heat = smoothstep(.74, 1., ridge) * where; diffuseColor.rgb *= 1. - line * .8;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 nx = texture2D(tRockN, at.zy).xyz * 2. - 1., ny = texture2D(tRockN, at.xz).xyz * 2. - 1., nz = texture2D(tRockN, at.xy).xyz * 2. - 1.;
        normal = normalize(normal + normalMatrix * (vec3(0., nx.y, nx.x) * sides.x + vec3(ny.x, 0., ny.y) * sides.y + vec3(nz.x, nz.y, 0.) * sides.z) * ${o.bump.toFixed(2)});`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float beat = .78 + .22 * sin(uTime * 2.2 + vRest.y * 5. + vRest.z * 3.), rim = pow(1. - abs(dot(normalize(vViewPosition), normalize(vNormal))), 3.);
        totalEmissiveRadiance += (uGlow * (line * 2.1 + heat * heat * .3) + vec3(1., .72, 1.) * line * line * .55) * uPower * beat + (uGlow * .5 + vec3(.12, .16, .4)) * rim * (.5 + .5 * (uPower - 1.));`);
  };
  m.customProgramCacheKey = () => `cracked${o.fine}${size.toFixed(4)}`;
  return m;
}

/** A small lightning bolt between two points that never looks the same twice. */
function bolt(parent: THREE.Object3D, wide: number) {
  const n = 20, g = new THREE.BufferGeometry(), wash = new THREE.BufferGeometry(), at = new Float32Array(n * 12), far = new Float32Array(n * 12), index: number[] = [];
  for (let i = 0; i < n - 1; i++) for (const o of [0, 2]) { const a = i * 4 + o; index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setIndex(index); wash.setAttribute("position", new THREE.BufferAttribute(far, 3)); wash.setIndex(index);
  const m = new THREE.Mesh(g, light("#f3ddff", 0.95)), around = new THREE.Mesh(wash, light("#a43bff", 0.3)), p = new THREE.Vector3(), way = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3();
  for (const o of [m, around]) { (o.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; o.frustumCulled = false; }
  m.add(around); parent.add(m);
  let next = 0;
  return { mesh: m, strike(time: number, a: THREE.Vector3, b: THREE.Vector3, wild: number, power: number) {
    const mat = m.material as THREE.MeshBasicMaterial; mat.opacity = Math.max(0, mat.opacity - 0.05); (around.material as THREE.MeshBasicMaterial).opacity = mat.opacity * 0.3;
    if (time < next && next - time < 1) return;
    next = time + 0.05 + Math.random() * 0.16; mat.opacity = Math.random() < 0.5 + power * 0.25 ? 0.95 : 0; m.visible = mat.opacity > 0;
    way.copy(b).sub(a).normalize(); up.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5).cross(way).normalize(); side.crossVectors(way, up);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), k = Math.sin(t * Math.PI), w = wide * (0.35 + k * 0.65); p.lerpVectors(a, b, t).addScaledVector(up, ((Math.random() - 0.5) * 2 + 0.5) * wild * k).addScaledVector(side, (Math.random() - 0.5) * 2 * wild * k);
      for (const [o, d, s] of [[0, up, 1], [1, up, -1], [2, side, 1], [3, side, -1]] as const) { const j = (i * 4 + o) * 3; at[j] = p.x + d.x * w * s; at[j + 1] = p.y + d.y * w * s; at[j + 2] = p.z + d.z * w * s; far[j] = p.x + d.x * w * s * 5; far[j + 1] = p.y + d.y * w * s * 5; far[j + 2] = p.z + d.z * w * s * 5; }
    }
    g.attributes.position.needsUpdate = wash.attributes.position.needsUpdate = true;
  } };
}

export function buildTayra(): Rig {
  const root = new THREE.Group(), inner = new THREE.Group(), { model, bones } = creature("tayra"), glow = { uTime: { value: 0 }, uPower: { value: 1 } }, home: Record<string, THREE.Vector3> = {};
  for (const [k, b] of Object.entries(bones)) home[k] = b.position.clone();
  root.add(inner); inner.add(model);
  const eyes: THREE.MeshBasicMaterial[] = [], crystals: THREE.MeshStandardMaterial[] = [];
  model.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const m = o.material as THREE.MeshStandardMaterial, size = o.skeleton.boneInverses[0].getMaxScaleOnAxis();
    if (m.name === "hide") o.material = cracked(m, size, { rock: 0.35, scale: 0.9, bump: 0.35, fine: 5.2, much: [0.5, 0.72], rough: 0.62 }, glow);
    if (m.name === "stone") o.material = cracked(m, size, { rock: 0.95, scale: 0.75, bump: 0.8, fine: 3.4, much: [0.42, 0.62], rough: 0.7 }, glow);
    if (m.name === "horn") o.material = cracked(m, size, { rock: 0.45, scale: 1.6, bump: 0.5, fine: 4.4, much: [0.56, 0.74], rough: 0.6 }, glow);
    if (m.name === "hoof") { const h = m.clone(); h.roughness = 0.5; o.material = h; }
    if (m.name === "nostril") { const h = m.clone(); h.roughness = 1; h.envMapIntensity = 0; o.material = h; }
    if (m.name === "nose") { const h = m.clone(); h.roughness = 0.45; o.material = h; }
    if (m.name === "crystal") { const c = new THREE.MeshPhysicalMaterial({ color: "#5a1fae", emissive: "#8a22e8", emissiveIntensity: 0.4, roughness: 0.12, clearcoat: 1, flatShading: true, envMapIntensity: 1.8 }); crystals.push(c); o.material = c; }
    if (m.name === "eyes") { const e = new THREE.MeshBasicMaterial({ vertexColors: true }); eyes.push(e); o.material = e; o.castShadow = false; }
  });
  const fur = growFur(model, 12, 0.2, 170), coarse = matchMedia("(pointer: coarse)").matches;
  const tips = [1, -1].map((s) => joint(bones.head, 0.8 * s, 0.82, 0.34)), bends = [1, -1].map((s) => joint(bones.head, 0.86 * s, 0.04, 0.16)), arcs = [0, 1, 2, 3].map((i) => bolt(root, i < 2 ? 0.013 : 0.01));
  const glares = [1, -1].map((s) => { const h = halo("#e040ff", 0.36, 0.3); joint(bones.head, 0.17 * s, -0.08, 0.38).add(h); return h; });
  // dark fire along her back
  const fire = [0.55, 0.3, 0.02, -0.26, -0.5].flatMap((z, i) => [0, 1, 2].map((k) => { const h = halo(k ? "#7a1fd0" : "#d050ff", 0.6 - k * 0.12, 0); joint(bones[z > 0 ? "chest" : "spine"], (noise(i, k) - 0.5) * 0.3, 0, 0).add(h); return { h, z: z - (z > 0 ? 0.25 : -0.35), seed: i * 1.7 + k * 0.6 }; }));
  // rubble that has forgotten which way is down
  const loose = new THREE.Group(), rock = stone({ color: "#454766", scale: 1.3 }), gem = new THREE.MeshPhysicalMaterial({ color: "#5a1fae", emissive: "#8a22e8", emissiveIntensity: 0.5, roughness: 0.08, clearcoat: 1, flatShading: true }), bits = Array.from({ length: 16 }, (_, i) => i % 4 ? mesh(boulder(0.05 + noise(i, 1) * 0.1, 0.05 + noise(i, 2) * 0.09, 0.05 + noise(i, 3) * 0.08, i + 60, 3), rock, loose) : mesh(new THREE.OctahedronGeometry(0.09 + noise(i, 4) * 0.05).scale(0.55, 1.35, 0.55), gem, loose));
  inner.add(loose);
  const lamp = new THREE.PointLight("#c98cff", 3, 9, 1.7); lamp.position.set(0.5, 1.75, 2.35); inner.add(lamp);

  let stride = Math.random() * 6, power = 1, grown = 0, ram = 0, brace = 0, toss = 0, rise = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), M = new THREE.Matrix4(), S = Math.sin, C = Math.cos;
  const set = (name: string, x: number, y = 0, z = 0) => bones[name].rotation.set(x, y, z);
  return {
    root, height: 3,
    update(dt, s) {
      const T = s.time, alive = 1 - s.dead;
      grown = ease(grown, s.titan ? 1 : 0, 3.2, dt); ram = ease(ram, s.charge ? 1 : 0, 12, dt); brace = ease(brace, s.shield && !s.charge ? 1 : 0, 6, dt); rise = ease(rise, s.portrait ? 1 : 0, 8, dt);
      const run = Math.max(s.moving, ram), t = (stride += dt * (6.6 + ram * 7) * (0.25 + run * 0.75)), breathe = S(T * 1.5), gallop = ram * 0.75, amp = run * (0.62 + ram * 0.35), still = 1 - run;
      // walks like something heavy, gallops like something worse
      bones.hips.position.y = home.hips.y + Math.abs(S(t)) * 0.035 * run + ram * S(t) * 0.07 + breathe * 0.006 - brace * 0.05;
      let nod = 0.04 * S(T * 0.9) * still + 0.05 * S(t * 2) * run + ram * 0.42 + brace * 0.12, look = S(T * 0.5) * 0.14 * still, tilt = 0, chest = 0, jaw = 0.03 + 0.03 * breathe, hips = 0;
      toss = 0;
      if (s.swing >= 0) { const down = smooth(0, 0.34, s.swing), up = smooth(0.34, 0.52, s.swing), k = down * (1 - smooth(0.72, 1, s.swing)); nod += (0.5 - up * 1.15) * k; tilt = (s.horns ? 0 : 0.42) * up * k; chest += (0.1 - up * 0.22) * k; toss = k; jaw += up * k * 0.35; }
      if (s.cast) {
        const c = Math.min(1, s.cast.t), k = smooth(0, 0.2, c) * (1 - smooth(0.7, 1, c));
        if (s.cast.key === "q") { nod -= 0.35 * k; jaw += 0.3 * k; }
        if (s.cast.key === "w") { nod += 0.4 * k; chest += 0.08 * k; hips += 0.05 * k; }
        if (s.cast.key === "r") { const up = smooth(0.05, 0.4, c) * (1 - smooth(0.6, 0.85, c)); hips -= 0.42 * up; nod -= 0.35 * up; jaw += 0.65 * up; bones.hips.position.y += 0.12 * up; }
      }
      if (s.stunned) { nod += 0.3 + S(T * 6) * 0.06; look += S(T * 4) * 0.2; }
      if (s.portrait) { nod += 0.16 + S(T * 0.7) * 0.03; look = 0.16 + S(T * 0.45) * 0.08; }
      set("hips", hips - 0.05 * S(t) * amp - gallop * 0.14 * S(t)); set("spine", 0.07 * S(t + 0.5) * amp + gallop * 0.16 * S(t + 0.5)); set("chest", chest + 0.05 * S(t + 0.9) * amp + gallop * 0.12 * S(t + 0.9), 0, 0.03 * S(t) * run);
      set("neck", nod * 0.6, look * 0.5, tilt * 0.5); set("head", nod * 0.55 - ram * 0.12, look * 0.6, tilt * 0.6); set("jaw", jaw);
      [["Left", 0], ["Right", 1]].forEach(([side, k]) => {
        // walking: each leg on its own. charging: front pair, back pair
        const off = Math.PI * (k as number) * (1 - ram * 0.82), f = t + off, h = t + off + Math.PI * (0.5 + ram * 0.45), q = k ? -1 : 1;
        const scrape = s.portrait && !k ? Math.max(0, S(T * 0.8)) ** 3 : 0;
        set(`arm${side}`, -S(f) * 0.72 * amp + 0.05 * brace - scrape * 0.5, 0, 0.06 * q * brace); set(`fore${side}`, Math.max(0, C(f)) * 0.95 * amp + scrape * 0.9); set(`paw${side}`, Math.max(0, C(f)) * 0.7 * amp + scrape * 0.5);
        set(`thigh${side}`, -S(h) * 0.6 * amp - hips * 0.9); set(`shin${side}`, Math.max(0, C(h)) * 0.62 * amp + hips * 0.2); set(`hock${side}`, -Math.max(0, C(h)) * 0.5 * amp); set(`toes${side}`, Math.max(0, C(h)) * 0.5 * amp);
        set(`ear${side}`, 0.1 * S(T * 1.3 + (k as number) * 2) + ram * 0.3, (ram * 0.5 + Math.max(0, S(T * 0.9 + (k as number) * 3)) ** 12 * 0.6) * q, -0.16 * q * run);
      });
      set("tail1", 0.25 + run * 0.35 + ram * 0.5, S(T * 1.7) * 0.32); set("tail2", 0.1 + ram * 0.3, S(T * 1.7 - 0.7) * 0.36); set("tail3", 0.05, S(T * 1.7 - 1.4) * 0.4);

      power = ease(power, 1 + grown * 1.5 + ram * 0.6 + brace * 0.35 + toss * 0.5 + (s.horns ? 0.5 : 0), 7, dt);
      glow.uTime.value = T; glow.uPower.value = (1 + (power - 1) * 0.45) * (0.15 + 0.85 * alive);
      for (const m of eyes) m.color.setScalar(1.5 * power * alive);
      for (const m of crystals) m.emissiveIntensity = (0.34 + (power - 1) * 0.55 + (s.horns ? 0.9 : 0)) * alive;
      for (const h of glares) h.material.opacity = Math.min(0.9, 0.26 * power) * alive;
      fire.forEach(({ h, z, seed }) => { const u = (T * (0.55 + grown * 0.5) + seed) % 1; h.position.set(S(seed * 9 + T) * 0.1, 0.55 + u * (0.5 + grown * 0.7), z - u * 0.35); h.scale.setScalar((0.35 + u * 0.7) * (0.8 + grown * 0.4)); h.material.opacity = (0.08 + grown * 0.13) * S(u * Math.PI) * alive; });
      lamp.intensity = (s.portrait ? 5.5 : 2.6) * power * alive;

      inner.scale.setScalar(1.26 * (1 + grown * 0.32));
      inner.rotation.set(0, Math.PI / 2 - rise * 0.62, 0);
      const fall = smooth(0, 0.55, s.dead); inner.rotateZ(fall * 1.35); inner.position.y = fall * 0.55 - Math.max(0, s.dead - 0.7) * 2;

      root.updateMatrixWorld(true); M.copy(root.matrixWorld).invert();
      const world = (o: THREE.Object3D, v: THREE.Vector3) => v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(M), wild = 0.1 + grown * 0.08, sparks = alive > 0.95;
      arcs.forEach((l, i) => { l.mesh.visible &&= sparks; if (!sparks) return; if (i < 2) l.strike(T, world(tips[i], a), world(bends[i], b), wild, power); else if (i === 2 || power > 1.4) l.strike(T + i, world(i === 2 ? bends[0] : tips[0], a), world(i === 2 ? bends[1] : tips[1], b), wild * 1.7, power * 0.5); });
      const around = Math.max(rise, grown);
      loose.visible = around > 0.05;
      if (loose.visible) bits.forEach((o, i) => { const q = i * 2.4 + T * (0.12 + grown * 0.5), r = 1.25 + noise(i, 5) * 0.75; o.position.set(S(q) * r, 0.2 + ((noise(i, 6) * 2 + T * 0.07 * (0.5 + grown)) % 2.1), C(q) * r * 1.15); o.rotation.set(T * 0.3 + i, T * 0.2 * (i % 2 ? 1 : -1), i); o.scale.setScalar(around); });
      fur.wind.uTime.value = T; fur.wind.uPull.value.set(0, -0.35, -run * 0.35 - ram * 0.4); fur.every(s.portrait ? (coarse ? 2 : 1) : coarse ? 4 : 2);
    },
  };
}
