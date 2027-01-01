import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EXIT } from './skok.js';
import { cabinMaterial } from './samolotMaterial.js';

/* Drobiazgi samolotu, które się ruszają albo świecą. Układ samolotu: X ku dziobowi od krawędzi bramy, Y góra, Z prawa burta. */

const STRAPS = [1.15, 1.75, 2.35, 2.95, 3.55].flatMap((x, i) => [-1, 1].map((side) => ({ x: x + 0.07 * side, side, phase: i * 1.9 + side })));
const DROP = 0.52;

/** Pasy bezpieczeństwa wiszące nad ławkami: luźny koniec drga w strumieniu, tym mocniej, im bliżej bramy. */
export function Straps({ entry, uniforms }) {
  const mesh = useRef();
  const { geometry, material, time } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(0.045, DROP, 1, 8).translate(0, -DROP / 2, 0);
    geometry.setAttribute('sway', new THREE.InstancedBufferAttribute(new Float32Array(STRAPS.flatMap(({ x, side, phase }) => [1.4 / (0.6 + x), side * phase])), 2));
    const material = cabinMaterial({ color: '#a3281b', roughness: 0.75, side: THREE.DoubleSide }, uniforms);
    const time = { value: 0 };
    const cabin = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => {
      cabin(shader);
      shader.uniforms.uTime = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 sway;\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float hang = position.y * position.y * ${(1 / DROP ** 2).toFixed(3)};
          transformed.z += hang * sway.x * ( 0.05 + 0.035 * sin( uTime * 9.0 + sway.y + position.y * 7.0 ) );
          transformed.x += hang * sway.x * 0.045 * sin( uTime * 6.3 + sway.y * 1.7 );`)
        .replace('vPlaneWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;', 'vPlaneWorld = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;');
    };
    material.customProgramCacheKey = () => 'pasy';
    return { geometry, material, time };
  }, [uniforms]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    STRAPS.forEach(({ x, side }, i) => {
      o.position.set(x, 1, side * 0.965);
      o.rotation.y = side > 0 ? Math.PI : 0;
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [geometry]);
  useFrame(() => { time.value = entry.T; });
  return <instancedMesh ref={mesh} args={[geometry, material, STRAPS.length]} frustumCulled={false} />;
}

function glow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,.75)');
  g.addColorStop(0.35, 'rgba(255,255,255,.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
const useGlow = () => {
  const map = useMemo(() => glow(), []);
  useEffect(() => () => map.dispose(), [map]);
  return map;
};

const GREEN = EXIT - 1.5; // pilot daje zgodę tuż przed wyjściem
const LAMPS = [['#ff2a14', 1.68], ['#22ff66', 1.56]];

/** Lampka przy bramie: czerwona, a 1,5 s przed wyjściem zielona. Gdzie wisi skrzynka: `skyvan.py`, `cabin`. */
export function CabinLight({ entry }) {
  const group = useRef();
  const map = useGlow();
  useFrame(() => {
    const on = entry.T < GREEN ? 0 : 1;
    group.current.children.forEach((lamp, i) => {
      lamp.children[0].material.color.set(LAMPS[i][0]).multiplyScalar(i === on ? 1 : 0.12);
      lamp.children[1].visible = i === on;
    });
  });
  return (
    <group ref={group}>
      {LAMPS.map(([color, y]) => (
        <group key={color} position={[0.32, y, -0.905]}>
          <mesh>
            <sphereGeometry args={[0.032, 12, 8]} />
            <meshBasicMaterial toneMapped={false} />
          </mesh>
          <sprite position-z={0.05} scale={0.34}>
            <spriteMaterial map={map} color={color} blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.6} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

// Lewa burta (−Z) czerwona, prawa zielona, na ogonie biały błysk. Końcówki skrzydeł i ogon jak w `skyvan.py`.
const NAV = [
  { at: [2.68, 2.71, -9.95], color: '#ff3018', size: 0.7 },
  { at: [2.68, 2.71, 9.95], color: '#2dff7a', size: 0.7 },
];
const FLASH = [[-4.6, 1.75, 0], [2.3, 2.72, -9.9], [2.3, 2.72, 9.9]];
/** Podwójny błysk co 1,2 s, jak w światłach antykolizyjnych. */
const strobe = (T) => { const t = T % 1.2; return Math.exp(-(((t - 0.06) / 0.03) ** 2)) + Math.exp(-(((t - 0.2) / 0.03) ** 2)); };

export function Lamps({ entry }) {
  const flashes = useRef();
  const map = useGlow();
  useFrame(() => {
    const k = strobe(entry.T);
    for (const o of flashes.current.children) {
      o.visible = k > 0.02;
      o.material.opacity = k;
    }
  });
  return (
    <>
      {NAV.map(({ at, color, size }) => (
        <sprite key={color} position={at} scale={size}>
          <spriteMaterial map={map} color={color} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
      ))}
      <group ref={flashes}>
        {FLASH.map((at) => (
          <sprite key={at.join()} position={at} scale={1.5}>
            <spriteMaterial map={map} blending={THREE.AdditiveBlending} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </>
  );
}
