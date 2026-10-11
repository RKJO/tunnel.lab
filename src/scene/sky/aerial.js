import * as THREE from 'three';
import { HORIZON_ELEV } from '../sky.js';

/**
 * Perspektywa powietrzna (spec 2026-10-10, sekcja 5) — wzór z filmów (`scene.py`):
 * `mgła = 1 − exp(−d / haze_m)`, mieszanie do koloru nieba przy horyzoncie W TYM AZYMUCIE.
 * Jeden fragment GLSL dla terenu, chmur i przyszłych kafli Google: `applyAerial(material, uniforms)`.
 *
 * Kolor mgły pochodzi z panoramy po view transformie Blendera, więc mieszamy PO tone mappingu
 * materiału (tuż przed zamianą na sRGB) — inaczej mgła byłaby tonowana drugi raz.
 */

/** Pasek horyzontu: 128×1 px wycięte z panoramy na `HORIZON_ELEV`. Bez mipmap — `atan` ma szew na ±π. */
export function horizonStrip(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 1;
  // Wiersz 0 obrazu = zenit; 4 wiersze uśrednione, żeby szum kompresji nie robił pasów na terenie.
  const row = Math.round(image.height * (0.5 - HORIZON_ELEV / Math.PI));
  canvas.getContext('2d').drawImage(image, 0, row - 2, image.width, 4, 0, 0, canvas.width, 1);
  const strip = new THREE.CanvasTexture(canvas);
  strip.colorSpace = THREE.SRGBColorSpace;
  strip.wrapS = THREE.RepeatWrapping;
  strip.minFilter = THREE.LinearFilter;
  strip.generateMipmaps = false;
  return strip;
}

/** Uniformy wspólne dla wszystkich materiałów tła — jedna zmiana `uAerialFade` gasi cały świat naraz. */
export const aerialUniforms = (strip, haze) => ({
  uAerialStrip: { value: strip },
  uAerialHaze: { value: haze },
  // 0–1: przygaszenie do mgły przy zawinięciu pętli wysokości (`altitudeAt` w sky.js).
  uAerialFade: { value: 0 },
});

/** Mapowanie panoramy = domyślny equirect three.js (`sky.json`): środek obrazu to +X, u = 0,75 to +Z. */
export const AERIAL_GLSL = /* glsl */ `
uniform sampler2D uAerialStrip;
uniform float uAerialHaze;
uniform float uAerialFade;
vec3 aerialHorizon(vec3 dir) {
  return texture2D(uAerialStrip, vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5, 0.5)).rgb;
}
vec3 aerialMix(vec3 color, vec3 worldPos) {
  vec3 ray = worldPos - cameraPosition;
  float haze = 1.0 - exp(-length(ray) / uAerialHaze);
  return mix(color, aerialHorizon(ray), max(haze, uAerialFade));
}
`;

/**
 * Dokłada mgłę do wbudowanego materiału three.js (Basic, Standard…) przez `onBeforeCompile`.
 * Wcześniejszy `onBeforeCompile` materiału zostaje (teren wstrzykuje nim swoje tekstury).
 */
export function applyAerial(material, uniforms) {
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vAerialWorld;\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
      vec4 aerialWorld = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        aerialWorld = instanceMatrix * aerialWorld;
      #endif
      vAerialWorld = (modelMatrix * aerialWorld).xyz;`
    );
    shader.fragmentShader = `varying vec3 vAerialWorld;\n${AERIAL_GLSL}${shader.fragmentShader}`.replace(
      '#include <colorspace_fragment>',
      /* glsl */ `gl_FragColor.rgb = aerialMix(gl_FragColor.rgb, vAerialWorld);
      #include <colorspace_fragment>`
    );
  };
  // three.js rozróżnia programy po tekście `onBeforeCompile` — ten jest wspólny, więc klucz jawnie.
  material.customProgramCacheKey = () => `aerial:${prevKey}`;
  return material;
}
