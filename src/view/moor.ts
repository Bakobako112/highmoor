import * as THREE from "three";
import { HALF_LENGTH, HALF_WIDTH, HEARTH, HEATHER, laneZ, STONES, WATCHFIRE } from "../sim/map";
import { glow, mesh, noise, smoothNoise, TEAM_COLOR } from "./kit";
import { spiritTime } from "./models/beasts";
import { boulder, stone, textures, tickFlames } from "./surface";

const edge = (x: number, z: number) => Math.hypot(x / HALF_LENGTH, z / HALF_WIDTH);
const pathAt = (x: number, z: number) => {
  const wobble = (smoothNoise(x * 0.5, z * 0.5) - 0.5) * 1.8 + (smoothNoise(x * 1.7, z * 1.7) - 0.5) * 0.7;
  return 1 - THREE.MathUtils.smoothstep(Math.abs(z - laneZ(x)) + wobble, 1.7, 3.5);
};
const heatherAt = (x: number, z: number) => THREE.MathUtils.smoothstep(smoothNoise(x * 0.13 + 4, z * 0.13) + (smoothNoise(x * 0.6, z * 0.6) - 0.5) * 0.22, 0.5, 0.66) * (1 - pathAt(x, z));

function height(x: number, z: number) {
  const e = edge(x, z), bumps = (smoothNoise(x * 0.3, z * 0.3) - 0.5) * 0.14 + (smoothNoise(x * 0.9, z * 0.9) - 0.5) * 0.05;
  if (e < 1.02) return (bumps - 0.02) * (1 - pathAt(x, z));
  const k = Math.min(1, (e - 1.02) / 1.5);
  return bumps + k * k * (2 + smoothNoise(x * 0.045 + 9, z * 0.045) * 13) + k * smoothNoise(x * 0.17, z * 0.17) * 2;
}

function heatherTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 46; i++) {
    const x0 = 128 + (noise(i, 1) - 0.5) * 70, lean = (noise(i, 2) - 0.5) * 150, top = 14 + noise(i, 3) * 110;
    g.strokeStyle = ["#4b4a24", "#5d5a2c", "#3c4320"][i % 3];
    g.lineWidth = 1.7;
    g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0 + lean * 0.25, 150, x0 + lean * 0.62, top); g.stroke();
    for (let k = 0; k < 34; k++) {
      const t = k / 34, x = x0 + lean * 0.62 * t * t + lean * 0.1 * t + (noise(i, k, 4) - 0.5) * 11, y = 256 - (256 - top) * t, bloom = t > 0.4;
      g.fillStyle = bloom ? ["#8e4f8c", "#a765a2", "#6f3a72", "#bb83b2", "#7d4a62"][Math.floor(noise(i, k, 5) * 5)] : ["#4d5a28", "#65682f", "#3b471f"][Math.floor(noise(i, k, 6) * 3)];
      g.beginPath(); g.ellipse(x, y, bloom ? 2.6 : 1.5, bloom ? 3.6 : 4.6, (noise(i, k, 7) - 0.5) * 2, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildMoor(scene: THREE.Scene, detailed: boolean) {
  const wind = { value: 0 };
  scene.fog = new THREE.FogExp2("#6a6d78", 0.0115);

  const sun = new THREE.DirectionalLight("#ffc78c", 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(detailed ? 3072 : 1024);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 100 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  // ground, three real surfaces blended together
  const ground = new THREE.PlaneGeometry(250, 190, detailed ? 250 : 125, detailed ? 190 : 95).rotateX(-Math.PI / 2);
  const p = ground.attributes.position, blend = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, height(x, z));
    blend[i * 2] = pathAt(x, z);
    blend[i * 2 + 1] = heatherAt(x, z);
  }
  ground.setAttribute("blend", new THREE.BufferAttribute(blend, 2));
  ground.computeVertexNormals();
  const earth = new THREE.MeshStandardMaterial({ roughness: 1 });
  earth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tTurf: { value: textures.turf }, tTurfN: { value: textures.turf_n }, tRoad: { value: textures.road }, tRoadN: { value: textures.road_n } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 blend; varying vec2 vBlend; varying vec2 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBlend = blend; vAt = position.xz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tTurf, tTurfN, tRoad, tRoadN; uniform mat3 normalMatrix; varying vec2 vBlend; varying vec2 vAt; float road;")
      .replace("#include <map_fragment>", `
        vec2 a = vAt * .21, b = mat2(.8,-.6,.6,.8) * vAt * .057;
        vec3 turf = texture2D(tTurf, a).rgb, wide = texture2D(tTurf, b).rgb, dirt = texture2D(tRoad, vAt * .17).rgb, far = texture2D(tRoad, b * .8).rgb;
        turf = turf * (.55 + wide * 3.6); dirt = dirt * (.45 + far * 1.5);
        vec3 heath = mix(turf * vec3(1.05,.78,.72), dirt * vec3(.42,.36,.33), .55);
        turf = mix(turf, heath, vBlend.y);
        road = smoothstep(.3, .62, vBlend.x + (dirt.r - .3) * .75 - turf.g * .35);
        diffuseColor.rgb = mix(turf, dirt, road);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 t = mix(texture2D(tTurfN, vAt * .21).xy, texture2D(tRoadN, vAt * .17).xy, road) * 2. - 1.;
        normal = normalize(normal + normalMatrix * vec3(t.x, 0., -t.y) * 1.15);`);
  };
  const floor = mesh(ground, earth, scene);
  floor.castShadow = false;

  // standing stones, leaning a little
  const old = stone({ color: "#b5b0ae", moss: 1, scale: 0.3, bump: 1.4 });
  STONES.forEach((s, i) => {
    const m = mesh(boulder(s.r * 0.98, s.h * 0.66, s.r * 0.66, i * 3 + 101, detailed ? 14 : 8), old, scene, s.x, s.h * 0.42, s.z);
    m.rotation.set((noise(i, 1) - 0.5) * 0.2, noise(i, 2) * 3, (noise(i, 3) - 0.5) * 0.22);
    for (let k = 0; k < 5; k++) { const a = noise(i, k, 8) * 6.3, r = 0.16 + noise(i, k, 9) * 0.28; mesh(boulder(r, r * 0.7, r, k + 40, 4), old, scene, s.x + Math.cos(a) * s.r * 1.25, r * 0.2, s.z + Math.sin(a) * s.r * 1.25); }
  });
  for (let i = 0; i < 90; i++) {
    const a = noise(i, 11) * Math.PI * 2, e = 1.03 + noise(i, 12) * 0.7, x = Math.cos(a) * HALF_LENGTH * e, z = Math.sin(a) * HALF_WIDTH * e, r = 0.35 + noise(i, 13) ** 2 * 2;
    const m = mesh(boulder(r, r * (0.55 + noise(i, 14) * 0.5), r * 0.85, (i % 9) + 20, detailed ? 8 : 5), old, scene, x, height(x, z) + r * 0.12, z);
    m.rotation.y = i;
  }

  // each side's hearth
  for (const team of [0, 1] as const) {
    const h = HEARTH[team];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, m = mesh(boulder(0.44, 0.3, 0.36, (i % 6) + 30, 6), old, scene, h.x + Math.cos(a) * 4.6, 0.12, h.z + Math.sin(a) * 4.6); m.rotation.y = a * 2; }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow(), color: TEAM_COLOR[team], transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.position.set(h.x, 0.12, h.z);
    const lamp = new THREE.PointLight(TEAM_COLOR[team], 22, 13, 1.7);
    lamp.position.set(h.x, 1.6, h.z);
    scene.add(pool, lamp);
  }

  // plants
  const blocked = (x: number, z: number) => pathAt(x, z) > 0.42 + noise(x * 9, z * 9) * 0.4 || STONES.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 0.9)
    || Object.values(WATCHFIRE).some((w) => Math.hypot(w.x - x, w.z - z) < 1.3) || Object.values(HEARTH).some((h) => Math.hypot(h.x - x, h.z - z) < 4.2);
  const c = new THREE.Color(), fields: THREE.InstancedMesh[] = [];
  function scatter(count: number, geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, seed: number, palette: string[], size: (i: number) => number, sway: number, want: (x: number, z: number) => number, shadow: boolean, spots?: [number, number][]) {
    material.onBeforeCompile = (s) => {
      s.uniforms.uWind = wind;
      s.vertexShader = `uniform float uWind;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        float gust = sin(uWind*1.3 + instanceMatrix[3][0]*.22 + instanceMatrix[3][2]*.3) + .45*sin(uWind*3.1 + instanceMatrix[3][0]*1.7);
        transformed.x += (gust + .6) * position.y * position.y * ${sway.toFixed(3)};`);
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal *= faceDirection;");
    };
    material.customProgramCacheKey = () => `plant${sway}`;
    const field = new THREE.InstancedMesh(geometry, material, count), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let n = 0;
    for (let i = 0; n < count && i < count * 5; i++) {
      const a = noise(i, seed) * Math.PI * 2, r = Math.sqrt(noise(i, seed + 1)) * 1.3, [x, z] = spots ? spots[i] : [Math.cos(a) * HALF_LENGTH * r, Math.sin(a) * HALF_WIDTH * r];
      if (!spots && (blocked(x, z) || noise(i, seed + 6) > want(x, z))) continue;
      const s = size(i);
      m.compose(new THREE.Vector3(x, height(x, z) - 0.02, z), q.setFromEuler(e.set((noise(i, seed + 7) - 0.5) * 0.35, noise(i, seed + 2) * 6.3, (noise(i, seed + 8) - 0.5) * 0.35)), new THREE.Vector3(s, s * (0.75 + noise(i, seed + 3) * 0.6), s));
      field.setMatrixAt(n, m);
      field.setColorAt(n++, c.set(palette[Math.floor(noise(i, seed + 4) * palette.length)]).multiplyScalar(0.75 + noise(i, seed + 5) * 0.5));
    }
    field.count = n;
    field.receiveShadow = true;
    field.castShadow = shadow;
    scene.add(field);
    fields.push(field);
  }

  // a tuft is seven thin, bent blades
  const at: number[] = [], shade: number[] = [];
  for (let b = 0; b < 7; b++) {
    const a = b * 2.4, r = 0.03 + noise(b, 1) * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r, bend = 0.08 + noise(b, 2) * 0.22, tall = 0.3 + noise(b, 3) * 0.24, w = 0.0095, dx = Math.cos(a), dz = Math.sin(a);
    const level = (t: number): [number, number, number, number] => [x + dx * bend * t * t, tall * t * (1 - t * 0.12), z + dz * bend * t * t, w * (1 - t * 0.85)];
    for (let k = 0; k < 3; k++) {
      const [x0, y0, z0, w0] = level(k / 3), [x1, y1, z1, w1] = level((k + 1) / 3), l = [x0 - dz * w0, y0, z0 + dx * w0], R = [x0 + dz * w0, y0, z0 - dx * w0], L = [x1 - dz * w1, y1, z1 + dx * w1], T = [x1 + dz * w1, y1, z1 - dx * w1];
      at.push(...l, ...R, ...L, ...R, ...T, ...L);
      const dark = 0.3 + (k / 3) * 0.7, lit = 0.3 + ((k + 1) / 3) * 0.7;
      for (const v of [dark, dark, lit, dark, lit, lit]) shade.push(v, v, v * 0.92);
    }
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  tuft.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3));
  tuft.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: at.length / 3 }, () => [0, 1, 0]).flat(), 3));
  scatter(detailed ? 20000 : 5000, tuft, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 21, ["#6f7a34", "#8c8a42", "#5a6b2c", "#a8975a", "#7b7d38", "#b7a368"], (i) => 0.75 + noise(i, 31) * 0.75, 0.26, (x, z) => 0.35 + smoothNoise(x * 0.35, z * 0.35) * 0.9 - heatherAt(x, z) * 0.45, false);

  const cards = new THREE.BufferGeometry(), cp: number[] = [], cuv: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5;
    cp.push(-dx, 0, -dz, dx, 0, dz, dx, 0.86, dz, -dx, 0, -dz, dx, 0.86, dz, -dx, 0.86, -dz);
    cuv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  cards.setAttribute("position", new THREE.Float32BufferAttribute(cp, 3));
  cards.setAttribute("uv", new THREE.Float32BufferAttribute(cuv, 2));
  cards.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: 18 }, () => [0, 1, 0]).flat(), 3));
  scatter(detailed ? 6500 : 1800, cards, new THREE.MeshStandardMaterial({ map: heatherTexture(), alphaTest: 0.32, roughness: 0.95, side: THREE.DoubleSide }), 41, ["#ffffff", "#e9d2e6", "#d9c6c0", "#f6e2ee"], (i) => 0.55 + noise(i, 51) * 0.6, 0.12, (x, z) => heatherAt(x, z) * 1.15, detailed);

  // thickets: tall enough to hide in
  const thicket = HEATHER.flatMap((h, k) => Array.from({ length: detailed ? 120 : 60 }, (_, i): [number, number] => { const r = Math.sqrt((i + 0.5) / (detailed ? 120 : 60)) * h.r, a = i * 2.4 + k; return [h.x + Math.cos(a) * r + (noise(i, k, 91) - 0.5) * 0.3, h.z + Math.sin(a) * r + (noise(i, k, 92) - 0.5) * 0.3]; }));
  scatter(thicket.length, cards, new THREE.MeshStandardMaterial({ map: heatherTexture(), alphaTest: 0.32, roughness: 0.95, side: THREE.DoubleSide }), 43, ["#cfa6ee", "#b58fe0", "#dcb4e6", "#a983d6"], (i) => 1.45 + noise(i, 53) * 0.7, 0.05, () => 1, detailed, thicket);

  const pebbles = new THREE.InstancedMesh(boulder(1, 0.62, 0.8, 44, 3), stone({ color: "#c9c2b8", scale: 0.8 }), 620), pm = new THREE.Matrix4();
  for (let i = 0; i < 620; i++) {
    const x = (noise(i, 81) - 0.5) * 88, z = laneZ(x) + (noise(i, 82) - 0.5) * 7.4, s = 0.03 + noise(i, 83) ** 3 * 0.17;
    pebbles.setMatrixAt(i, pm.compose(new THREE.Vector3(x, height(x, z) + s * 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i, 0)), new THREE.Vector3(s, s, s)));
  }
  pebbles.castShadow = pebbles.receiveShadow = true;
  scene.add(pebbles);

  // low mist, a few sparks in the air
  const mist = Array.from({ length: detailed ? 22 : 8 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), new THREE.MeshBasicMaterial({ map: glow(), color: "#c6ccd4", transparent: true, opacity: 0.05, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((noise(i, 61) - 0.5) * 110, 0.8 + noise(i, 62) * 1.2, (noise(i, 63) - 0.5) * 60);
    scene.add(m);
    return m;
  });
  const dust = new THREE.BufferGeometry(), spots = new Float32Array(200 * 3);
  for (let i = 0; i < 200; i++) spots.set([(noise(i, 71) - 0.5) * 88, 0.4 + noise(i, 72) * 3.4, (noise(i, 73) - 0.5) * 40], i * 3);
  dust.setAttribute("position", new THREE.BufferAttribute(spots, 3));
  const motes = new THREE.Points(dust, new THREE.PointsMaterial({ map: glow(), color: "#ffe2ad", size: 0.075, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(motes);

  return {
    sun,
    lighten() { for (const f of fields) f.count = Math.floor(f.count * 0.45); },
    // sun comes from one side in a match, and from behind on the champion screen
    update(time: number, focus: THREE.Vector3, portrait = false) {
      wind.value = time;
      tickFlames(time);
      spiritTime.value = time;
      mist.forEach((m, i) => { m.position.x += Math.sin(time * 0.05 + i) * 0.005; });
      motes.position.set(Math.sin(time * 0.21) * 1.2, Math.sin(time * 0.6) * 0.3, Math.cos(time * 0.17) * 1.2);
      sun.target.position.copy(focus);
      if (portrait) sun.position.set(focus.x - 20, 11, focus.z - 22); else sun.position.set(focus.x - 27, 21, focus.z + 11);
    },
  };
}
