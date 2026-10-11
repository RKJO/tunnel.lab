import { useEffect, useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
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
 * `field` = treść `clouds/field.json` (SkyScenery.jsx ładuje ją razem z maską cieni dla terenu).
 * Pełne atlasy to ~80 MB pamięci GPU plus ~45 MB pasków chmur największych na ekranie (`near`, ostrzejsze);
 * telefon i programowy WebGL biorą połówki atlasów (~20 MB) i obywają się bez pasków.
 */
export function Clouds({ dir, field, level, aerial }) {
  const full = level === 'full';
  const maps = useLoader(
    THREE.TextureLoader,
    [...field.archetypes.map((a) => (full ? a.file : a.lite)), ...(full ? field.near.map((n) => n.file) : [])].map((f) => `${dir}clouds/${f}`)
  );
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);

  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    const { cloud, cell } = cloudInstances(field, full);
    g.setAttribute('aCloud', new THREE.InstancedBufferAttribute(cloud, 4));
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 3));
    g.instanceCount = field.instances.length;
    return g;
  }, [field, full]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(() => {
    for (const t of maps) {
      // Bez przestrzeni barw: shader sam rozkodowuje kolor ekranowy po zdjęciu alfy.
      t.premultiplyAlpha = true;
      t.needsUpdate = true;
    }
    const { rows, elev0, step } = field.atlas;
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
  }, [field, maps, aerial]);
  useEffect(() => () => material.dispose(), [material]);

  // Po wysokiej warstwie (renderOrder 1): każdy promień w górę przecina najpierw cumulusy, potem ją.
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={2} />;
}

/**
 * Wysoka warstwa drobnych chmur (altocumulus, 6,5 km n.p.m.; właściciel 2026-10-11: „z możliwością wyłączenia”).
 * Skoczek jest zawsze pod nią, więc wystarcza jedna płaszczyzna z teksturą kłaczków (`high.webp`, `high_layer`
 * w `cumulus.py`) — bez Cycles i bez widoków. Kanał R to grubość kłaczków na kaflu, G to pokrycie w dużej skali,
 * próbkowane inną podziałką, żeby kafel się nie powtarzał.
 */
const HIGH_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;
const HIGH_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTile;
uniform vec3 uLit;
uniform vec3 uShade;
varying vec3 vWorld;
${AERIAL_GLSL}
void main() {
  vec2 p = vWorld.xz;
  float cover = texture2D(uMap, p / (uTile * 6.83) + vec2(0.31, 0.67)).g;
  float t = texture2D(uMap, p / uTile).r + (cover - 0.5) * 1.7;
  // Warstwa gaśnie przed własnym brzegiem (60 km), gdzie mgła i tak zostawia z niej kilkanaście procent.
  float a = 0.75 * smoothstep(0.56, 0.84, t) * (1.0 - smoothstep(42000.0, 58000.0, length(p)));
  if (a < 0.004) discard;
  // Z dołu cienki brzeg kłaczka świeci, gruby środek jest szary.
  vec3 c = mix(uLit, uShade, smoothstep(0.64, 0.90, t));
  gl_FragColor = linearToOutputTexel(vec4(aerialMix(c, vWorld), 1.0));
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;
const HIGH_SPAN = 120_000;

export function HighClouds({ dir, field, level, aerial }) {
  const gl = useThree((s) => s.gl);
  const map = useLoader(THREE.TextureLoader, `${dir}clouds/${field.high.file}`);
  useEffect(() => () => map.dispose(), [map]);

  const material = useMemo(() => {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    // Warstwa przy horyzoncie jest oglądana pod płaskim kątem; na programowym WebGL każda próbka kosztuje procesor.
    map.anisotropy = level === 'soft' ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy());
    map.needsUpdate = true;
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uTile: { value: field.high.tile },
        uLit: { value: new THREE.Color('#dfe3e6') },
        uShade: { value: new THREE.Color('#9ca7b4') },
        ...aerial,
      },
      vertexShader: HIGH_VERT,
      fragmentShader: HIGH_FRAG,
      side: THREE.DoubleSide,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      toneMapped: false,
    });
  }, [map, field, level, gl, aerial]);
  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} rotation-x={Math.PI / 2} position-y={field.high.alt} renderOrder={1}>
      <planeGeometry args={[HIGH_SPAN, HIGH_SPAN]} />
    </mesh>
  );
}
