import * as THREE from "three";
import { HALF_LENGTH, HALF_WIDTH, HEARTH, laneZ, STONES, WATCHFIRE } from "../sim/map";
import { glow, halo, mat, mesh, noise, rockShape, smoothNoise, TEAM_COLOR } from "./kit";

const edge = (x: number, z: number) => Math.hypot(x / HALF_LENGTH, z / HALF_WIDTH);

const pathAt = (x: number, z: number) => {
  const wobble = (smoothNoise(x * 0.5, z * 0.5) - 0.5) * 1.6;
  return 1 - THREE.MathUtils.smoothstep(Math.abs(z - laneZ(x)) + wobble, 1.9, 3.7);
};

function height(x: number, z: number) {
  const e = edge(x, z);
  const bumps = (smoothNoise(x * 0.3, z * 0.3) - 0.5) * 0.12;
  if (e < 1.02) return (bumps - 0.02) * (1 - pathAt(x, z));
  const k = Math.min(1, (e - 1.02) / 1.1);
  return bumps + k * k * (1.5 + smoothNoise(x * 0.05 + 9, z * 0.05) * 9) + k * smoothNoise(x * 0.2, z * 0.2) * 1.4;
}

export function buildMoor(scene: THREE.Scene, detailed: boolean) {
  const wind = { value: 0 };
  scene.fog = new THREE.FogExp2("#7a4f72", 0.0115);

  // dusk sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 v;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
      void main(){
        float y=clamp(v.y,-.1,1.);
        vec3 c=mix(vec3(.95,.42,.24),vec3(.42,.17,.36),smoothstep(-.02,.2,y));
        c=mix(c,vec3(.075,.055,.2),smoothstep(.14,.6,y));
        float sun=max(0.,dot(v,normalize(vec3(-.55,.05,-.83))));
        c+=vec3(1.,.55,.28)*pow(sun,14.)*.55;
        vec2 g=floor(v.xz/(v.y+.35)*70.); float s=step(.988,h(g))*smoothstep(.22,.6,y);
        gl_FragColor=vec4(c+s*.55,1.);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);

  const sun = new THREE.DirectionalLight("#ffca9c", 2.9);
  sun.position.set(-27, 27, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(detailed ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 110 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target, new THREE.HemisphereLight("#a79df0", "#5b4650", 1.7));

  // ground
  const ground = new THREE.PlaneGeometry(230, 170, detailed ? 230 : 120, detailed ? 170 : 90);
  ground.rotateX(-Math.PI / 2);
  const p = ground.attributes.position, colors = new Float32Array(p.count * 3), c = new THREE.Color();
  const [moss, heather, dry, path] = ["#66803f", "#8a5688", "#9c8c52", "#c9b28c"].map((x) => new THREE.Color(x));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, height(x, z));
    c.copy(moss).lerp(heather, THREE.MathUtils.smoothstep(smoothNoise(x * 0.13 + 4, z * 0.13), 0.42, 0.72));
    c.lerp(dry, smoothNoise(x * 0.4, z * 0.4 + 20) * 0.35);
    c.lerp(path, pathAt(x, z) * 0.9);
    c.multiplyScalar(0.86 + noise(x, z) * 0.2);
    c.toArray(colors, i * 3);
  }
  ground.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  const floor = mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), scene);
  floor.castShadow = false;

  // standing stones, leaning a little
  STONES.forEach((s, i) => {
    const stone = mesh(rockShape(s.r * 0.95, s.h * 0.62, s.r * 0.62, i * 31 + 5, 0.24, 2), mat(i % 2 ? "#6f6a7b" : "#7d7786", { flat: true, rough: 1 }), scene, s.x, s.h * 0.45, s.z);
    stone.rotation.set((noise(i, 1) - 0.5) * 0.22, noise(i, 2) * 3, (noise(i, 3) - 0.5) * 0.24);
    const cap = mesh(rockShape(s.r * 0.42, 0.14, s.r * 0.3, i + 300), mat("#6f8a45", { flat: true, rough: 1 }), scene, s.x, s.h * 0.95, s.z);
    cap.rotation.y = stone.rotation.y;
  });
  for (let i = 0; i < 70; i++) {
    const a = noise(i, 11) * Math.PI * 2, e = 1.03 + noise(i, 12) * 0.5;
    const x = Math.cos(a) * HALF_LENGTH * e, z = Math.sin(a) * HALF_WIDTH * e, r = 0.4 + noise(i, 13) * 1.6;
    mesh(rockShape(r, r * (0.6 + noise(i, 14)), r * 0.8, i + 50), mat("#645f70", { flat: true, rough: 1 }), scene, x, height(x, z) + r * 0.2, z);
  }

  // each side's hearth
  for (const team of [0, 1] as const) {
    const h = HEARTH[team];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      mesh(rockShape(0.45, 0.35, 0.4, i + team * 40 + 700), mat("#5d5868", { flat: true, rough: 1 }), scene, h.x + Math.cos(a) * 4.6, 0.12, h.z + Math.sin(a) * 4.6);
    }
    const pool = mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshBasicMaterial({ color: TEAM_COLOR[team], transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }), scene, h.x, 0.09, h.z);
    pool.rotation.x = -Math.PI / 2;
    pool.castShadow = pool.receiveShadow = false;
    const shine = halo(TEAM_COLOR[team], 9, 0.22);
    shine.position.set(h.x, 0.6, h.z);
    scene.add(shine);
  }

  // grass and heather, all instanced
  const blocked = (x: number, z: number) => pathAt(x, z) > 0.25 || STONES.some((s) => Math.hypot(s.x - x, s.z - z) < s.r)
    || Object.values(WATCHFIRE).some((w) => Math.hypot(w.x - x, w.z - z) < 1.6) || Object.values(HEARTH).some((h) => Math.hypot(h.x - x, h.z - z) < 4);
  function scatter(count: number, geometry: THREE.BufferGeometry, seed: number, palette: string[], size: (i: number) => number, sway: number, clump: boolean) {
    const material = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, flatShading: clump });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = wind;
      shader.vertexShader = `uniform float uWind;\n${shader.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        float gust = sin(uWind*1.5 + instanceMatrix[3][0]*.32 + instanceMatrix[3][2]*.45) + .4*sin(uWind*3.7 + instanceMatrix[3][0]);
        transformed.x += gust * position.y * position.y * ${sway.toFixed(3)};`);
      // light both sides of a blade the same way
      if (!clump) shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal *= faceDirection;");
    };
    if (!clump) material.customProgramCacheKey = () => "grass";
    const field = new THREE.InstancedMesh(geometry, material, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let i = 0; n < count && i < count * 6; i++) {
      const a = noise(i, seed) * Math.PI * 2, r = Math.sqrt(noise(i, seed + 1)) * 1.25;
      const x = Math.cos(a) * HALF_LENGTH * r, z = Math.sin(a) * HALF_WIDTH * r;
      if (blocked(x, z) || (clump && smoothNoise(x * 0.13 + 4, z * 0.13) < 0.46)) continue;
      const s = size(i);
      m.compose(new THREE.Vector3(x, height(x, z), z), q.setFromAxisAngle(up, noise(i, seed + 2) * 6.3), new THREE.Vector3(s, s * (0.8 + noise(i, seed + 3) * 0.6), s));
      field.setMatrixAt(n, m);
      field.setColorAt(n++, c.set(palette[Math.floor(noise(i, seed + 4) * palette.length)]));
    }
    field.count = n;
    field.receiveShadow = true;
    scene.add(field);
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute("position", new THREE.Float32BufferAttribute([-0.028, 0, 0, 0.028, 0, 0, 0.05, 0.42, 0.04, 0.03, 0, 0.1, 0.085, 0, 0.08, 0.0, 0.33, 0.15, -0.09, 0, 0.05, -0.035, 0, 0.07, -0.13, 0.36, 0.02], 3));
  blade.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0.15]).flat(), 3));
  scatter(detailed ? 21000 : 6000, blade, 21, ["#86a052", "#a3a158", "#6c8a49", "#b5a766"], (i) => 0.65 + noise(i, 31) * 0.7, 0.32, false);
  scatter(detailed ? 1500 : 500, rockShape(0.32, 0.26, 0.32, 3, 0.4), 41, ["#b86aac", "#a05a9e", "#d08cc0", "#8a5085"], (i) => 0.5 + noise(i, 51) * 0.8, 0.1, true);

  // low mist and fireflies
  const mist = Array.from({ length: detailed ? 16 : 8 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshBasicMaterial({ map: glow(), color: "#c9b2d6", transparent: true, opacity: 0.085, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((noise(i, 61) - 0.5) * 95, 0.7 + noise(i, 62) * 0.8, (noise(i, 63) - 0.5) * 44);
    scene.add(m);
    return m;
  });
  const flies = new THREE.BufferGeometry(), spots = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) spots.set([(noise(i, 71) - 0.5) * 88, 0.4 + noise(i, 72) * 3.4, (noise(i, 73) - 0.5) * 40], i * 3);
  flies.setAttribute("position", new THREE.BufferAttribute(spots, 3));
  const swarm = new THREE.Points(flies, new THREE.PointsMaterial({ map: glow(), color: "#ffe3a0", size: 0.2, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(swarm);

  return {
    sun,
    update(time: number, focus: THREE.Vector3) {
      wind.value = time;
      mist.forEach((m, i) => { m.position.x += Math.sin(time * 0.05 + i) * 0.004; m.rotation.z = Math.sin(time * 0.03 + i) * 0.2; });
      swarm.position.set(Math.sin(time * 0.21) * 1.2, Math.sin(time * 0.6) * 0.3, Math.cos(time * 0.17) * 1.2);
      // shadows follow the camera
      sun.target.position.copy(focus);
      sun.position.set(focus.x - 27, 27, focus.z + 12);
    },
  };
}
