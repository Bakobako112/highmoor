import * as THREE from "three";

// Real fur: the skin is drawn many times, each time a little bigger, and every time fewer hairs are left.
// The model says how long the fur is and which way it lies (_FUR), so nothing extra has to be downloaded.
const NOISE = `
  float hair(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`;

export function growFur(model: THREE.Object3D, layers: number, reach = 0.15, thick = 235) {
  const skins: THREE.SkinnedMesh[] = [], shells: THREE.SkinnedMesh[] = [], wind = { uTime: { value: 0 }, uPull: { value: new THREE.Vector3() }, uRim: { value: new THREE.Color("#8fb0e6") } };
  model.traverse((o) => { if (o instanceof THREE.SkinnedMesh && (o.material as THREE.Material).name.startsWith("fur")) skins.push(o); });
  for (const skin of skins) {
    // the file stores points in a smaller space, the bones know how much smaller
    const size = skin.skeleton.boneInverses[0].getMaxScaleOnAxis(), tail = (skin.material as THREE.Material).name.includes("tail"), density = tail ? 125 : thick;
    for (let i = 0; i <= layers; i++) {
      const h = i / layers, from = skin.material as THREE.MeshStandardMaterial, m = from.clone();
      m.side = THREE.FrontSide;
      m.roughness = 1;
      m.envMapIntensity = 0.55;
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, wind, { uH: { value: h } });
        s.vertexShader = `attribute vec4 _fur; uniform float uH, uTime; uniform vec3 uPull; varying vec3 vRest, vRestN; varying float vLong;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
          vRest = position * ${size.toFixed(5)}; vRestN = objectNormal; vLong = _fur.w;
          vec3 lie = _fur.xyz * uH * uH * 1.15 + objectNormal * uH * (1. - uH * .35) + uPull * uH * uH;
          lie += vec3(sin(uTime * 1.9 + vRest.y * 9.), 0., cos(uTime * 1.6 + vRest.x * 8.)) * .07 * uH * uH;
          transformed += lie * _fur.w * ${(reach / size).toFixed(6)};`);
        s.fragmentShader = `uniform float uH; uniform vec3 uRim; varying vec3 vRest, vRestN; varying float vLong;${NOISE}\n${s.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
          vec3 cell = vRest * ${density.toFixed(1)}; cell += sin(cell.yzx * 1.31 + 1.7) * .55 + sin(cell.zxy * .47) * .8; vec3 id = floor(cell), f = fract(cell) - .5, up = normalize(vRestN);
          f -= up * dot(f, up); float r = hair(id), r2 = hair(id + 17.3), big = hair(floor(vRest * 46. + sin(vRest.yzx * 71.) * .6) + 3.1);
          if (uH > 0. && length(f) > .62 * (1. - pow(uH / (.32 + .3 * r + .5 * big), 1.5))) discard;
          diffuseColor.rgb *= mix(.3, 1.28, pow(uH, .8)) * (.74 + .42 * r2) * (.72 + .56 * big);`)
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += uRim * (.16 + diffuseColor.rgb * 2.4) * pow(1. - abs(dot(normalize(vViewPosition), normalize(vNormal))), 2.) * uH * uH * .75;`);
      };
      m.customProgramCacheKey = () => `fur${density}${reach}${size.toFixed(4)}`;
      if (i === 0) { skin.material = m; continue; }
      const shell = new THREE.SkinnedMesh(skin.geometry, m);
      shell.bind(skin.skeleton, skin.bindMatrix);
      shell.frustumCulled = false;
      shell.receiveShadow = true;
      shell.castShadow = i === Math.ceil(layers * 0.5);
      shell.userData.layer = i;
      skin.parent!.add(shell);
      shells.push(shell);
    }
  }
  let shown = 1;
  return {
    wind,
    /** 1 draws every layer, 2 every second one, 0 only the skin. */
    every(n: number) { if (n === shown) return; shown = n; for (const s of shells) s.visible = n > 0 && s.userData.layer % n === 0; },
  };
}
