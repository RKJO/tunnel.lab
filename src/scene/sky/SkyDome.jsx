import { useMemo } from 'react';
import * as THREE from 'three';
import { HORIZON_ELEV } from '../sky.js';
import { AERIAL_GLSL } from './aerial.js';

/**
 * Kopuła nieba (spec 2026-10-10, sekcja 5): panorama wypalona w Blenderze z tego samego nieba co filmy.
 * Obraz jest już po view transformie (AgX), więc idzie na ekran bez tone mappingu.
 *
 * Sześcian wokół kamery rysowany na dalekiej płaszczyźnie (`z = w`), kierunek liczony na piksel — bez
 * biegunów i szwów siatki sfery. Poniżej `HORIZON_ELEV` kopuła trzyma kolor horyzontu: panorama ma tam
 * ciemny „spód” modelu nieba, a ziemia za `far` ma się zlewać z mgłą, nie z granatem.
 */
const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;
const FRAG = /* glsl */ `
uniform sampler2D uSky;
varying vec3 vDir;
${AERIAL_GLSL}
void main() {
  vec3 d = normalize(vDir);
  float el = max(asin(clamp(d.y, -1.0, 1.0)), ${HORIZON_ELEV.toFixed(4)});
  vec3 c = texture2D(uSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, el * 0.31830989 + 0.5)).rgb;
  gl_FragColor = vec4(mix(c, aerialHorizon(d), uAerialFade), 1.0);
  #include <colorspace_fragment>
}
`;

export function SkyDome({ map, aerial }) {
  const material = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    // Bez mipmap: `atan` skacze na ±π i mipmapa rysowałaby tam szew; panorama jest i tak powiększana.
    map.minFilter = THREE.LinearFilter;
    map.generateMipmaps = false;
    map.needsUpdate = true;
    return new THREE.ShaderMaterial({
      uniforms: { uSky: { value: map }, ...aerial },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  }, [map, aerial]);

  return (
    <mesh material={material} renderOrder={-1} frustumCulled={false}>
      <boxGeometry args={[2, 2, 2]} />
    </mesh>
  );
}
