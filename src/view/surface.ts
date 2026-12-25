import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise } from "./kit";

export const textures: Record<string, THREE.Texture> = {};
export async function loadTextures() {
  const loader = new THREE.TextureLoader();
  await Promise.all(["rock", "road", "turf"].flatMap((name) => [name, `${name}_n`]).map(async (name) => {
    const t = await loader.loadAsync(`textures/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (!name.endsWith("_n")) t.colorSpace = THREE.SRGBColorSpace;
    textures[name] = t;
  }));
}

// wraps a texture around any shape from three sides, so it never stretches
type Stone = { color?: string; scale?: number; bump?: number; moss?: number; rough?: number; metal?: number; amount?: number; patina?: number };
const made = new Map<string, THREE.MeshStandardMaterial>();
export function stone(o: Stone = {}) {
  const key = JSON.stringify(o);
  const have = made.get(key);
  if (have) return have;
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? "#ffffff", roughness: o.rough ?? 0.92, metalness: o.metal ?? 0 });
  m.customProgramCacheKey = () => "stone";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRock: { value: textures.rock }, tRockN: { value: textures.rock_n }, uScale: { value: o.scale ?? 0.32 }, uBump: { value: o.bump ?? 1.1 }, uMoss: { value: o.moss ?? 0 }, uAmount: { value: o.amount ?? 1 }, uPatina: { value: o.patina ?? 0 } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt; varying vec3 vOut; varying vec3 vWorldUp;")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvOut = objectNormal; vWorldUp = mat3(modelMatrix) * objectNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vAt; varying vec3 vOut; varying vec3 vWorldUp;
      uniform sampler2D tRock, tRockN; uniform float uScale, uBump, uMoss, uAmount, uPatina; uniform mat3 normalMatrix;
      vec3 sides; float mossy, green;`)
      .replace("#include <map_fragment>", `
        sides = pow(abs(normalize(vOut)), vec3(5.)); sides /= sides.x + sides.y + sides.z;
        vec3 at = vAt * uScale;
        vec3 rock = texture2D(tRock, at.zy).rgb * sides.x + texture2D(tRock, at.xz).rgb * sides.y + texture2D(tRock, at.xy).rgb * sides.z;
        float big = texture2D(tRock, at.xz * .23 + at.y * .17).g, fine = texture2D(tRock, at.xy * 3.1 + at.z * 2.3).g;
        diffuseColor.rgb *= mix(vec3(1.), pow(rock * 1.75, vec3(1.35)) * 1.25, uAmount);
        // undersides sit in shadow
        diffuseColor.rgb *= .42 + .58 * smoothstep(-.9, .5, normalize(vWorldUp).y);
        mossy = uMoss * smoothstep(.42, .72, normalize(vWorldUp).y * .75 + big * .8 + fine * .5 - .04);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .1, .022) * (.55 + fine * 1.9), mossy);
        green = uPatina * smoothstep(.42, .62, big + fine * .35 - normalize(vOut).y * .1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .2, .16) * (.6 + fine), green);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(mix(roughness * (.78 + rock.g * .5), 1., max(mossy, green * .8)), .05, 1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalness * (1. - green * .85);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 nx = texture2D(tRockN, at.zy).xyz * 2. - 1., ny = texture2D(tRockN, at.xz).xyz * 2. - 1., nz = texture2D(tRockN, at.xy).xyz * 2. - 1.;
        vec3 tilt = vec3(0., nx.y, nx.x) * sides.x + vec3(ny.x, 0., ny.y) * sides.y + vec3(nz.x, nz.y, 0.) * sides.z;
        normal = normalize(normal + normalMatrix * tilt * uBump);`);
  };
  made.set(key, m);
  return m;
}

const layered = (x: number, y: number, z: number, seed: number) => {
  let sum = 0, amp = 0.5;
  for (let o = 0; o < 3; o++) {
    const s = 1.7 * 2 ** o, X = x * s + seed, Y = y * s, Z = z * s, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z);
    const f = (t: number) => t * t * (3 - 2 * t), u = f(X - i), v = f(Y - j), w = f(Z - k);
    let c = 0;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let d = 0; d < 2; d++) c += noise(i + a, j + b, k + d + o * 7) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
    sum += (c - 0.5) * amp;
    amp *= 0.5;
  }
  return sum;
};

const shapes = new Map<string, THREE.BufferGeometry>();
/** A boulder: a ball with flat sides broken off, then weathered. */
export function boulder(w: number, h: number, d: number, seed: number, detail = 7) {
  const key = `${seed},${detail}`;
  let base = shapes.get(key);
  if (!base) {
    base = new THREE.IcosahedronGeometry(1, detail);
    base.deleteAttribute("uv");
    base.deleteAttribute("normal");
    base = mergeVertices(base, 1e-4);
    const p = base.attributes.position, v = new THREE.Vector3();
    const cuts = Array.from({ length: 13 }, (_, i) => ({ n: new THREE.Vector3(noise(seed, i, 1) - 0.5, noise(seed, i, 2) - 0.5, noise(seed, i, 3) - 0.5).normalize(), at: 0.7 + noise(seed, i, 4) * 0.22 }));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (const c of cuts) { const over = v.dot(c.n) - c.at; if (over > 0) v.addScaledVector(c.n, -over * 0.94); }
      v.multiplyScalar(1.08 + layered(v.x, v.y, v.z, seed) * 0.2);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    shapes.set(key, base);
  }
  const g = base.clone().scale(w, h, d);
  g.computeVertexNormals();
  return g;
}

// fire: noise that rises and thins out, always facing the camera
const flameTime = { value: 0 };
export const tickFlames = (time: number) => { flameTime.value = time; };
const flamePlane = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0);
export function flame(color: string, width: number, height: number, seed = Math.random() * 50) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: flameTime, uColor: { value: new THREE.Color(color) }, uSeed: { value: seed }, uPower: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec3 p = (modelMatrix * vec4(0.,0.,0.,1.)).xyz; vec3 s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.);
      vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])), up = normalize(vec3(0.,1.,0.) * 1. + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * .8);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + right * position.x * s.x + up * position.y * s.y, 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime, uSeed, uPower; uniform vec3 uColor;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ return n(p)*.55 + n(p*2.1+3.)*.29 + n(p*4.3+9.)*.16; }
      void main(){
        float y = vUv.y; vec2 p = vec2((vUv.x - .5) * 2., y);
        p.x += (fb(vec2(y * 2.4 - uTime * 2.1, uSeed)) - .5) * 1.1 * y;
        float body = 1. - smoothstep(.0, 1., abs(p.x) / (.78 * pow(1. - y, .62) * smoothstep(-.12, .22, y) + .001));
        float lick = fb(vec2(p.x * 2.6 + uSeed, y * 2.3 - uTime * 2.7));
        float f = clamp(body * 1.5 - (1. - lick) * (.35 + y * 1.35), 0., 1.) * uPower;
        vec3 c = mix(uColor * 1.15, mix(uColor, vec3(1., .82, .5), .7) * 1.7, smoothstep(.45, 1., f)); c = mix(uColor * .5, c, smoothstep(0., .4, f));
        gl_FragColor = vec4(c * f * .62, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(flamePlane, material);
  m.scale.set(width, height, 1);
  m.userData.keep = true;
  m.frustumCulled = false;
  return m;
}

/** The sun: a boiling disc with long flames, always facing the camera. A black moon can slide over it. */
export function sunDisc(size: number, warm = "#ff8a26") {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: flameTime, uColor: { value: new THREE.Color(warm) }, uMoon: { value: new THREE.Vector2(9, 0) }, uPower: { value: 1 }, uSeed: { value: Math.random() * 40 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uSeed; uniform vec3 uColor; uniform vec2 uMoon;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ return n(p)*.52 + n(p*2.1+3.)*.28 + n(p*4.4+9.)*.2; }
      void main(){
        vec2 p = (vUv - .5) * 2.; float r = length(p), R = .4; vec2 way = p / max(r, .001);
        float boil = fb(p * 7. + vec2(uSeed, uTime * .7) + fb(p * 5. - uTime * .5) * 2.);
        float disc = smoothstep(R, R - .03, r);
        float reach = fb(way * 2.6 + vec2(uTime * .25, uSeed)) * .62 + fb(way * 7. - uTime * .3) * .3;
        float flare = pow(clamp(1. - (r - R * .92) / (.18 + reach * .55), 0., 1.), 2.4) * (1. - disc * .4);
        vec3 c = mix(uColor * vec3(.85, .5, .35), vec3(1.25, .5, .07), smoothstep(.3, .8, boil)) * disc + mix(uColor * vec3(1., .7, .4), vec3(1.2, .5, .1), flare) * flare * 1.1;
        float moon = smoothstep(R * 1.02, R * .97, length(p - uMoon * R));
        c *= 1. - moon; c += vec3(1., .82, .6) * smoothstep(.035, .0, abs(length(p - uMoon * R) - R)) * disc * .6;
        float fade = smoothstep(1., .82, r) * uPower;
        gl_FragColor = vec4(c * fade, max(moon * .96, disc * .92 + flare * .5) * uPower);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  m.scale.setScalar(size);
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}
