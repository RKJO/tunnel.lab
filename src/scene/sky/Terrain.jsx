import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { BG_FAR, CLOUD_SHADE } from '../sky.js';
import { applyAerial } from './aerial.js';
import { TERRAIN_GLSL, boundsBox, gunzipIfNeeded, parseTerrain } from './terrain.js';

/**
 * Loader terenu: bajty jak `arraybuffer`, a gzip rozpakowany przed `onLoad`. Osobna klasa, więc R3F trzyma
 * własną instancję (nie dzieli stanu z `FileLoader` opisów).
 */
export class TerrainLoader extends THREE.FileLoader {
  constructor(manager) {
    super(manager);
    this.setResponseType('arraybuffer');
  }

  load(url, onLoad, onProgress, onError) {
    return super.load(url, (buf) => gunzipIfNeeded(buf).then(onLoad, onError), onProgress, onError);
  }
}

/**
 * Adres pliku terenu poziomu `level`. Jedna funkcja dla `useLoader` niżej i dla preloadu w SkyScenery.jsx:
 * klucz cache `useLoader` to adresy, więc inny napis = podwójne pobranie. `.gz` tam, gdzie przeglądarka umie
 * rozpakować; starsza (Safari < 16.4) bierze surowe `.bin`.
 */
export const terrainUrl = (dir, meta, level) =>
  `${dir}${meta.levels[level].file}${typeof DecompressionStream !== 'undefined' ? '.gz' : ''}`;

/**
 * Teren Podhala w przebiegu tła (spec 2026-10-10, sekcja 4): jedna statyczna siatka RTIN wg poziomu
 * (`full` / `lite` / `soft`) i kołnierz do horyzontu. Materiał nieoświetlony — zdjęcia są już oświetlone
 * prawdziwym słońcem; `toneMapped={false}`, bo wynik miesza się z panoramą po view transformie Blendera.
 * UV nie ma w pliku: shader liczy je z pozycji świata (`terrain.js`).
 */
export function Terrain({ dir, meta, level, textures, grade, shadow, aerial }) {
  const buffer = useLoader(TerrainLoader, terrainUrl(dir, meta, level));

  const geometry = useMemo(() => {
    const { positions, index } = parseTerrain(buffer);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    return g;
  }, [buffer]);

  // Przestrzeń barw i anizotropia tekstur terenu są ustawione w SkyScenery.jsx, raz na teksturę. Materiał
  // zależy tylko od tekstur, opisu i mgły; korekta barwy i cień chmur (`grade`, `shadow`) wchodzą
  // przez wartości uniformów niżej, więc przełącznik chmur nie przelicza materiału ani nie rusza tekstur.
  const { material, uniforms } = useMemo(() => {
    const [, near, mid, far] = textures; // [0] to panorama nieba (`IMAGES` w SkyScenery.jsx)
    const uniforms = {
      uNear: { value: near },
      uMid: { value: mid },
      uFar: { value: far },
      uNearBox: { value: new THREE.Vector4(...boundsBox(meta.textures.near.bounds)) },
      uMidBox: { value: new THREE.Vector4(...boundsBox(meta.textures.mid.bounds)) },
      uFarBox: { value: new THREE.Vector4(...boundsBox(meta.textures.far.bounds)) },
      uGain: { value: new THREE.Vector3() },
      uSaturation: { value: 1 },
      uShadow: { value: null },
      uShadowBox: { value: new THREE.Vector4() },
      uSunSlope: { value: new THREE.Vector2() },
      uShade: { value: new THREE.Vector3(...CLOUD_SHADE) },
    };
    const m = new THREE.MeshBasicMaterial({ toneMapped: false });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `varying vec3 vTerrainPos;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvTerrainPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
      shader.fragmentShader = `varying vec3 vTerrainPos;\n${TERRAIN_GLSL}${shader.fragmentShader}`.replace(
        '#include <map_fragment>',
        'diffuseColor.rgb = terrainColor(vTerrainPos.xz) * terrainShade(vTerrainPos);'
      );
    };
    m.customProgramCacheKey = () => 'terrain';
    return { material: applyAerial(m, aerial), uniforms };
  }, [textures, meta, aerial]);

  // Warstwa efektów przed pierwszą klatką: wartości stoją, zanim materiał trafi do rysowania.
  useLayoutEffect(() => {
    uniforms.uGain.value.set(...grade.gain).multiplyScalar(meta.terrainGain);
    uniforms.uSaturation.value = grade.saturation;
    uniforms.uShadow.value = shadow.map;
    uniforms.uShadowBox.value.set(-shadow.half, -shadow.half, 0.5 / shadow.half, 0.5 / shadow.half);
    uniforms.uSunSlope.value.set(...shadow.slope);
  }, [uniforms, meta, grade, shadow]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  return (
    <>
      <mesh geometry={geometry} material={material} />
      {/* Kołnierz (spec 4, „krawędź świata”): dane kończą się 26–36 km od osi, gdzie mgła zostawia jeszcze
          ~30% kontrastu. Płaszczyzna pod najniższym punktem terenu, w średnim kolorze brzegu satelity,
          ciągnie ziemię do `far` kamery tła; dalej kopuła ma już ten sam kolor horyzontu. */}
      <mesh material={material} rotation-x={-Math.PI / 2} position-y={meta.heightMin - 50}>
        <planeGeometry args={[2 * BG_FAR, 2 * BG_FAR]} />
      </mesh>
    </>
  );
}
