import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { AERIAL_GLSL } from './aerial.js';
import { cloudInstances } from './clouds.js';

/**
 * Chmury w przebiegu tła (spec 2026-10-10, sekcja 6; metoda zmieniona 2026-10-11): pole cumulusów to kopie
 * kilku kształtów wzorcowych wypalonych w Cycles (`cumulus.py`) jako atlas widoków — kolumna = azymut
 * patrzenia (słońce stoi w świecie, więc każdy kierunek ma swoje światło), wiersz = elewacja. Jedna siatka
 * instancji: prostokąt zwrócony do kamery, shader bierze dwa sąsiednie wiersze wg kąta, pod jakim skoczek
 * widzi chmurę, i przenika między nimi. Ta sama mgła co teren (`aerialMix`).
 *
 * Kolejność rysowania = kolejność w pliku (od najdalszej): kamera tła nie odchodzi od osi zrzutu dalej niż
 * na kilka metrów, więc sortowanie na klatkę jest zbędne. Obraz jest po view transformie Blendera — bez
 * tone mappingu, jak kopuła i teren.
 */
const VERT = /* glsl */ `
attribute vec4 aCloud; // xyz = środek w świecie, w = bok kadru w metrach
attribute vec2 aCell;  // x = archetyp, y = kolumna azymutu
uniform vec4 uAtlas;   // kolumny, wiersze, elewacja pierwszego wiersza i krok (radiany)
varying vec3 vWorld;
varying vec2 vUv;
varying vec4 vCell;    // archetyp, kolumna, wiersz, udział wiersza następnego
void main() {
  vec3 f = normalize(cameraPosition - aCloud.xyz);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
  vWorld = aCloud.xyz + (position.x * r + position.y * cross(f, r)) * aCloud.w;
  // Elewacja kierunku patrzenia: ujemna, gdy chmura jest pod skoczkiem (widok z góry).
  float row = clamp((asin(-f.y) - uAtlas.z) / uAtlas.w, 0.0, uAtlas.y - 1.0);
  vCell = vec4(aCell, floor(row), fract(row));
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

/** Tablica samplerów wymaga stałego indeksu, stąd gałąź na archetyp; pochodne liczone przed gałęzią. */
const frag = (count) => /* glsl */ `
uniform sampler2D uMaps[${count}];
uniform vec4 uAtlas;
varying vec3 vWorld;
varying vec2 vUv;
varying vec4 vCell;
${AERIAL_GLSL}
vec4 atlas(vec2 st, vec2 dx, vec2 dy) {
  int a = int(vCell.x + 0.5);
  ${Array.from({ length: count }, (_, i) => `if (a == ${i}) return textureGrad(uMaps[${i}], st, dx, dy);`).join('\n  ')}
  return vec4(0.0);
}
void main() {
  // Wiersz 0 atlasu leży u góry obrazu, a v tekstury rośnie od dołu.
  vec2 st = vec2((vCell.y + vUv.x) / uAtlas.x, 1.0 - (vCell.z + 1.0 - vUv.y) / uAtlas.y);
  vec2 dx = dFdx(st);
  vec2 dy = dFdy(st);
  float next = min(vCell.z + 1.0, uAtlas.y - 1.0) - vCell.z;
  vec4 c = mix(atlas(st, dx, dy), atlas(st - vec2(0.0, next / uAtlas.y), dx, dy), vCell.w);
  if (c.a < 0.004) discard;
  // Tekstura trzyma kolor ekranowy pomnożony przez alfę; mgła miesza się liniowo, jak w terenie.
  vec3 screen = c.rgb / c.a;
  vec3 lin = mix(pow((screen + 0.055) / 1.055, vec3(2.4)), screen / 12.92, step(screen, vec3(0.04045)));
  gl_FragColor = linearToOutputTexel(vec4(aerialMix(lin, vWorld), 1.0));
  gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a);
}
`;

/**
 * `field` = treść `clouds/field-*.json` (SkyScenery.jsx ładuje ją razem z maską cieni dla terenu).
 * Pełne atlasy to ~100 MB pamięci GPU; telefon i programowy WebGL biorą połówki (~25 MB).
 */
export function Clouds({ dir, field, level, aerial }) {
  const maps = useLoader(
    THREE.TextureLoader,
    field.archetypes.map((a) => `${dir}clouds/${level === 'full' ? a.file : a.lite}`)
  );
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);

  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    const { cloud, cell } = cloudInstances(field);
    g.setAttribute('aCloud', new THREE.InstancedBufferAttribute(cloud, 4));
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
    g.instanceCount = field.instances.length;
    return g;
  }, [field]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(() => {
    for (const t of maps) {
      // Bez przestrzeni barw: shader sam rozkodowuje kolor ekranowy po zdjęciu alfy.
      t.premultiplyAlpha = true;
      t.needsUpdate = true;
    }
    const { cols, rows, elev0, step } = field.atlas;
    const rad = Math.PI / 180;
    return new THREE.ShaderMaterial({
      uniforms: { uMaps: { value: maps }, uAtlas: { value: new THREE.Vector4(cols, rows, elev0 * rad, step * rad) }, ...aerial },
      vertexShader: VERT,
      fragmentShader: frag(maps.length),
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      toneMapped: false,
    });
  }, [field, maps, aerial]);
  useEffect(() => () => material.dispose(), [material]);

  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
