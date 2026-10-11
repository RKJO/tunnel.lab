import { useEffect, useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BG_FAR, TERRAIN_GRADE } from '../sky.js';
import { applyAerial } from './aerial.js';
import { TERRAIN_GLSL, boundsBox, parseTerrain } from './terrain.js';

const asBuffer = (loader) => loader.setResponseType('arraybuffer');

/**
 * Teren Podhala w przebiegu tła (spec 2026-10-10, sekcja 4): jedna statyczna siatka RTIN wg poziomu
 * (`full` / `lite` / `soft`) i kołnierz do horyzontu. Materiał nieoświetlony — zdjęcia są już oświetlone
 * prawdziwym słońcem; `toneMapped={false}`, bo wynik miesza się z panoramą po view transformie Blendera.
 * UV nie ma w pliku: shader liczy je z pozycji świata (`terrain.js`).
 */
export function Terrain({ dir, meta, level, textures, aerial }) {
  const gl = useThree((s) => s.gl);
  const buffer = useLoader(THREE.FileLoader, `${dir}${meta.levels[level].file}`, asBuffer);

  const geometry = useMemo(() => {
    const { positions, index } = parseTerrain(buffer);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    return g;
  }, [buffer]);

  const material = useMemo(() => {
    const [, near, mid, far] = textures; // [0] to panorama nieba (`IMAGES` w SkyScenery.jsx)
    // Ziemia oglądana pod płaskim kątem: bez anizotropii daleki plan to rozmyta maź. Na programowym
    // WebGL każda próbka kosztuje procesor, więc tam zostaje 1.
    const anisotropy = level === 'soft' ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy());
    for (const t of [near, mid, far]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = anisotropy;
      t.needsUpdate = true;
    }
    const uniforms = {
      uNear: { value: near },
      uMid: { value: mid },
      uFar: { value: far },
      uNearBox: { value: new THREE.Vector4(...boundsBox(meta.textures.near.bounds)) },
      uMidBox: { value: new THREE.Vector4(...boundsBox(meta.textures.mid.bounds)) },
      uFarBox: { value: new THREE.Vector4(...boundsBox(meta.textures.far.bounds)) },
      uGain: { value: new THREE.Vector3(...TERRAIN_GRADE.gain).multiplyScalar(meta.terrainGain) },
      uSaturation: { value: TERRAIN_GRADE.saturation },
    };
    const m = new THREE.MeshBasicMaterial({ toneMapped: false });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `varying vec2 vTerrainXZ;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvTerrainXZ = (modelMatrix * vec4(transformed, 1.0)).xz;'
      );
      shader.fragmentShader = `varying vec2 vTerrainXZ;\n${TERRAIN_GLSL}${shader.fragmentShader}`.replace(
        '#include <map_fragment>',
        'diffuseColor.rgb = terrainColor(vTerrainXZ);'
      );
    };
    m.customProgramCacheKey = () => 'terrain';
    return applyAerial(m, aerial);
  }, [textures, meta, level, gl, aerial]);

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
