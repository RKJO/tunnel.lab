import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Tyle obrazów sceny składa się na jedną klatkę filmu „jak z kamery”. */
const SAMPLES = 32;

/** Migawka 180°: otwarta przez połowę klatki, jak w kamerze filmowej. */
const SHUTTER = 0.5;

/** Ciąg Haltona: punkty rozłożone równiej niż losowe i zawsze takie same, więc film jest powtarzalny. */
function halton(i, base) {
  let f = 1;
  let r = 0;
  for (let k = i; k > 0; k = Math.floor(k / base)) {
    f /= base;
    r += f * (k % base);
  }
  return r;
}

/** Próbki jednej klatki: `dt` w klatkach wokół jej chwili, `x`/`y` to przesunięcie kadru w pikselach. */
export const filmSamples = (n = SAMPLES) =>
  Array.from({ length: n }, (_, i) => ({
    dt: ((i + 0.5) / n - 0.5) * SHUTTER,
    x: halton(i + 1, 2) - 0.5,
    y: halton(i + 1, 3) - 0.5,
  }));

const pass = (fragmentShader, blending) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, k: { value: 1 } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform float k; varying vec2 v; void main() { ${fragmentShader} }`,
    blending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

/**
 * Średnia wielu obrazów sceny. Bierze gotowe piksele z płótna, a nie scenę renderowaną w HDR: Niebo ma ekspozycję
 * wypaloną w teksturach, a szyba miesza się już po tone mappingu, więc inna droga dałaby inny wygląd niż podgląd.
 * Dodaje w świetle liniowym, jak matryca.
 * ponytail: odblask jaśniejszy niż biel smuży się słabiej niż w kamerze; gdyby raziło, trzeba renderu w HDR.
 */
export function createFilmStack(gl, width, height) {
  const shot = new THREE.FramebufferTexture(width, height);
  const sum = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false });
  const add = pass('gl_FragColor = vec4(sRGBTransferEOTF(texture2D(t, v)).rgb * k, 1.0);', THREE.CustomBlending);
  const show = pass('gl_FragColor = sRGBTransferOETF(vec4(texture2D(t, v).rgb, 1.0));', THREE.NoBlending);
  const quad = new FullScreenQuad();

  const draw = (material, texture, target) => {
    const { autoClear } = gl;
    gl.autoClear = false;
    quad.material = material;
    material.uniforms.t.value = texture;
    gl.setRenderTarget(target);
    quad.render(gl);
    gl.setRenderTarget(null);
    gl.autoClear = autoClear;
  };

  return {
    /** Dokłada to, co jest teraz na płótnie, jako próbkę `i` z `n`. W tym samym zadaniu co rysowanie sceny. */
    add(i, n) {
      gl.copyFramebufferToTexture(shot);
      add.blending = i === 0 ? THREE.NoBlending : THREE.CustomBlending;
      add.uniforms.k.value = 1 / n;
      draw(add, shot, sum);
    },
    /** Gotowa klatka z powrotem na płótno. */
    show: () => draw(show, sum.texture, null),
    dispose() {
      [shot, sum, add, show, quad].forEach((o) => o.dispose());
    },
  };
}
