import * as THREE from 'three';
import { FLOOR_RULE } from './occlusion.js';

/**
 * Materiały sali z wypalonym światłem (`HallRoom.jsx`). Mapa światła to E/π białej ściany, zapisana w sRGB
 * i podzielona przez mnożnik z `hala.json`; three dzieli `lightMap` przez π, stąd π w intensywności.
 */
export function bakedMaterial(params, scale) {
  const m = new THREE.MeshBasicMaterial(params);
  m.userData.power = (p) => (m.lightMapIntensity = Math.PI * scale * p);
  m.userData.power(1);
  return m;
}

/** Tkanina: bok pufy od strony bez lamp był czarny jak dziura; dolny próg zostawia kolor i splot. */
export function floorLit(material, least) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );',
      `vec4 lightMapTexel = max(texture2D(lightMap, vLightMapUv), vec4(${least.toFixed(3)}));`
    );
  };
  material.customProgramCacheKey = () => `least-${least}`;
  return material;
}

/**
 * Raster sufitu: z daleka oczko jest mniejsze niż piksel i pełzałoby w mory, więc blaszki i pustka nad nimi
 * schodzą się do wspólnego koloru, gdy oczko maleje na ekranie.
 */
export function gridMaterial(params, scale, { cell = 0.15, neutral = 0 } = {}) {
  const m = bakedMaterial(params, scale);
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrid = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrid;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float cells = max(fwidth(vGrid.x), fwidth(vGrid.z)) / ${cell.toFixed(3)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.047, 0.053), smoothstep(0.2, 0.6, cells));`
      )
      .replace(
        '#include <opaque_fragment>',
        // Odbicie dębu barwi czarne blaszki na brązowo; na zdjęciach są prawie neutralne.
        `outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))), ${neutral.toFixed(2)});
        #include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => `grid-${cell}-${neutral}`;
  return m;
}

/** Sala jako pudełko: odbicie na podłodze trafia w okno tam, gdzie okno stoi, a nie w nieskończoności. */
const BOX = { min: new THREE.Vector3(-13.3, -0.01, -10), max: new THREE.Vector3(15, 4.6, 12), eye: new THREE.Vector3(0, 1.6, 0) };

/**
 * Dąb i płytki: kolor × światło plus odbicie panoramy (Fresnel, F0 = 0,04), rozmyte poziomem mipmapy.
 * `dark` = połysk tylko na ciemnym (płytka, nie fuga).
 */
export function glossMaterial({ map, lightMap, bare = null, rough = null, pano }, { scale, envScale, gloss, lod, dark = false, tint = [1, 1, 1] }) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      light: { value: lightMap },
      bare: { value: bare },
      rough: { value: rough },
      pano: { value: pano },
      power: { value: 1 },
      boxMin: { value: BOX.min },
      boxMax: { value: BOX.max },
      eye: { value: BOX.eye },
    },
    vertexShader: `
      attribute vec2 uv1;
      varying vec2 vUv; varying vec2 vLight; varying vec3 vPos; varying vec3 vN;
      void main() {
        vUv = uv; vLight = uv1;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vPos = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform sampler2D map, light, pano; ${rough ? 'uniform sampler2D rough;' : ''}
      uniform float power; uniform vec3 boxMin, boxMax, eye;
      varying vec2 vUv; varying vec2 vLight; varying vec3 vPos; varying vec3 vN;
      ${bare ? `uniform sampler2D bare; ${FLOOR_RULE}` : ''}
      void main() {
        vec3 albedo = texture2D(map, vUv).rgb * vec3(${tint.map((c) => c.toFixed(3)).join(', ')});
        vec3 lit = texture2D(light, vLight).rgb;
        ${bare ? 'lit = mix(lit, texture2D(bare, vLight).rgb, floorHide(vPos));' : ''}
        vec3 color = albedo * lit * ${scale.toFixed(4)};
        color = mix(color, 0.55 + (color - 0.55) * 0.45, step(0.55, color)); // przy oknie deski mają zostać deskami
        vec3 n = normalize(vN);
        vec3 v = normalize(vPos - cameraPosition);
        vec3 r = reflect(v, n);
        vec3 a = (boxMax - vPos) / r, b = (boxMin - vPos) / r;
        vec3 far = max(a, b);
        vec3 d = normalize(vPos + r * min(min(far.x, far.y), far.z) - eye);
        vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
        float k = ${rough ? 'clamp((texture2D(rough, vUv).g - 0.36) / 0.2, 0.0, 1.0)' : '0.5'};
        vec3 env = textureLod(pano, uv, mix(${lod[0].toFixed(2)}, ${lod[1].toFixed(2)}, k)).rgb * ${envScale.toFixed(4)};
        env = min(env, vec3(0.9)); // okno w podłodze ma lśnić, a nie zjadać deski
        float f = 0.04 + 0.96 * pow(1.0 - clamp(-dot(v, n), 0.0, 1.0), 5.0);
        f *= ${gloss.toFixed(2)} * mix(1.0, 0.45, k);
        ${dark ? 'f *= 1.0 - smoothstep(0.03, 0.2, albedo.g);' : ''}
        gl_FragColor = vec4((color + env * f) * power, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.userData.power = (p) => (m.uniforms.power.value = p);
  return m;
}
