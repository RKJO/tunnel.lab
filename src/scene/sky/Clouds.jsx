import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { AERIAL_GLSL } from './aerial.js';
import { CloudTextureLoader } from './bitmaps.js';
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
attribute vec3 aCell;  // tekstura, kolumna azymutu, liczba kolumn tej tekstury
uniform vec3 uAtlas;   // wiersze, elewacja pierwszego wiersza i krok (radiany)
varying vec3 vWorld;
varying vec2 vUv;
varying vec4 vCell;    // tekstura, kolumna, wiersz, udział wiersza następnego
varying float vCols;
void main() {
  vec3 f = normalize(cameraPosition - aCloud.xyz);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
  vWorld = aCloud.xyz + (position.x * r + position.y * cross(f, r)) * aCloud.w;
  // Elewacja kierunku patrzenia: ujemna, gdy chmura jest pod skoczkiem (widok z góry).
  float row = clamp((asin(-f.y) - uAtlas.y) / uAtlas.z, 0.0, uAtlas.x - 1.0);
  vCell = vec4(aCell.xy, floor(row), fract(row));
  vCols = aCell.z;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

/** Tablica samplerów wymaga stałego indeksu, stąd gałąź na teksturę; pochodne liczone przed gałęzią. */
const frag = (count) => /* glsl */ `
uniform sampler2D uMaps[${count}];
uniform vec3 uAtlas;
varying vec3 vWorld;
varying vec2 vUv;
varying vec4 vCell;
varying float vCols;
${AERIAL_GLSL}
vec4 atlas(vec2 st, vec2 dx, vec2 dy) {
  int a = int(vCell.x + 0.5);
  ${Array.from({ length: count }, (_, i) => `if (a == ${i}) return textureGrad(uMaps[${i}], st, dx, dy);`).join('\n  ')}
  return vec4(0.0);
}
void main() {
  // Wiersz 0 atlasu leży u góry obrazu, a v tekstury rośnie od dołu.
  vec2 st = vec2((vCell.y + vUv.x) / vCols, 1.0 - (vCell.z + 1.0 - vUv.y) / uAtlas.x);
  vec2 dx = dFdx(st);
  vec2 dy = dFdy(st);
  float next = min(vCell.z + 1.0, uAtlas.x - 1.0) - vCell.z;
  vec4 c = mix(atlas(st, dx, dy), atlas(st - vec2(0.0, next / uAtlas.x), dx, dy), vCell.w);
  if (c.a < 0.004) discard;
  // Tekstura trzyma kolor ekranowy pomnożony przez alfę; mgła miesza się liniowo, jak w terenie.
  vec3 screen = c.rgb / c.a;
  vec3 lin = mix(pow((screen + 0.055) / 1.055, vec3(2.4)), screen / 12.92, step(screen, vec3(0.04045)));
  gl_FragColor = linearToOutputTexel(vec4(aerialMix(lin, vWorld), 1.0));
  gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a);
}
`;

/**
 * Adresy atlasów chmur (przy `full` także paski `near`) — kolejność tablicy jest częścią klucza cache `useLoader`.
 * Jedna funkcja dla `useLoader` niżej i dla preloadu w SkyScenery.jsx; inna tablica = podwójne pobranie.
 */
export const cloudUrls = (dir, field, level) => {
  const full = level === 'full';
  return [...field.archetypes.map((a) => (full ? a.file : a.lite)), ...(full ? field.near.map((n) => n.file) : [])].map(
    (f) => `${dir}clouds/${f}`
  );
};

/**
 * `field` = treść `clouds/field.json` (SkyScenery.jsx ładuje ją razem z maską cieni dla terenu).
 * Pełne atlasy to ~80 MB pamięci GPU plus ~45 MB pasków chmur największych na ekranie (`near`, ostrzejsze);
 * telefon i programowy WebGL biorą połówki atlasów (~20 MB) i obywają się bez pasków.
 */
export function Clouds({ dir, field, level, aerial }) {
  const full = level === 'full';
  const maps = useLoader(CloudTextureLoader, cloudUrls(dir, field, level));
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);
  // Alfa przemnożona (przy bitmapie już w `createImageBitmap`) i brak przestrzeni barw (shader sam rozkodowuje
  // kolor ekranowy po zdjęciu alfy) wynikają z `CloudTextureLoader`; wgrywa je `warm` (SkyScenery.jsx) przed
  // przełączeniem na Niebo, a przełącznik chmur podmienia tylko `field`.

  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    const { cloud, cell } = cloudInstances(field, full);
    g.setAttribute('aCloud', new THREE.InstancedBufferAttribute(cloud, 4));
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 3));
    g.instanceCount = field.instances.length;
    return g;
  }, [field, full]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Materiał zależy od atlasu i tekstur, nie od samego `field`: przełącznik chmur zmienia instancje (geometria),
  // a materiał, tekstury i program zostają.
  const { atlas } = field;
  const material = useMemo(() => {
    const { rows, elev0, step } = atlas;
    const rad = Math.PI / 180;
    return new THREE.ShaderMaterial({
      uniforms: { uMaps: { value: maps }, uAtlas: { value: new THREE.Vector3(rows, elev0 * rad, step * rad) }, ...aerial },
      vertexShader: VERT,
      fragmentShader: frag(maps.length),
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      toneMapped: false,
    });
  }, [atlas, maps, aerial]);
  useEffect(() => () => material.dispose(), [material]);

  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
