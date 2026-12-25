import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { createEffects, SHAPES } from "./effects";
import { light, type Rig } from "./kit";
import { buildMaren } from "./models/maren";
import { buildOru } from "./models/oru";
import { buildMoor } from "./moor";

export const RIGS: Record<string, () => Rig> = { oru: buildOru, maren: buildMaren };

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
  const slowGpu = /swiftshader|llvmpipe|software/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "");
  const phone = matchMedia("(pointer: coarse)").matches;
  let quality = location.hash === "#high" ? 2 : slowGpu ? 0 : phone ? 1 : 2;

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = quality > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 420);
  const moor = buildMoor(scene, quality === 2);
  const effects = createEffects(scene);

  // extra lights for the champion screen only
  const studio = new THREE.Group();
  const key = new THREE.SpotLight("#ffe3c4", 260, 30, 0.5, 0.7, 1.7), rim = new THREE.SpotLight("#a99bff", 190, 30, 0.6, 0.8, 1.7);
  key.position.set(-5, 6, 7);
  rim.position.set(6.5, 5, -7);
  for (const l of [key, rim]) { l.target.position.set(0, 1.6, -1.5); studio.add(l, l.target); }
  scene.add(studio);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { samples: quality ? 4 : 0, type: THREE.HalfFloatType }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 0.88);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // aiming marks
  const aim = new THREE.Group();
  const reach = new THREE.Mesh(SHAPES.thinRing, light("#f3eadb", 0.5));
  const spot = new THREE.Mesh(SHAPES.disc, light("#f0b64a", 0.3));
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), light("#f0b64a", 0.3));
  aim.add(reach, spot, line);
  aim.position.y = 0.16;
  aim.visible = false;
  scene.add(aim);

  function resize() {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, quality === 2 ? 1.75 : quality === 1 ? 1.25 : 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);

  let slowFrames = 0;
  return {
    scene, camera, moor, effects, studio, aim, reach, spot, line, renderer,
    render(dt: number) {
      // drop quality if this device can't keep up
      slowFrames = dt > 0.034 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
      if (slowFrames > 50 && quality > 0 && location.hash !== "#high") { quality--; slowFrames = 0; resize(); if (quality === 0) renderer.shadowMap.enabled = false; }
      if (quality > 0) composer.render(); else renderer.render(scene, camera);
    },
  };
}
export type Stage = ReturnType<typeof createStage>;
