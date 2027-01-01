import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { asset } from '../asset.js';
import { CabinLight, Lamps, Straps } from './PlaneBits.jsx';
import { Exhaust, Wisps } from './JumpAir.jsx';
import { Jumpers } from './Jumpers.jsx';
import baked from './samolot.json';
import { discMaterial, planeMaterial, planeUniforms } from './samolotMaterial.js';
import { END, EXIT, HEADING, planeAt } from './skok.js';
import { WORLD_YAW_DEG, yawed } from './sky.js';

const FILES = ['burty.webp', 'platy.webp', 'kabina.webp', 'burty-nr.avif', 'platy-nr.avif', 'kabina-nr.avif', 'swiatlo.webp', 'smiglo.webp'].map((f) => asset(`samolot/${f}`));
const YAW = (-WORLD_YAW_DEG * Math.PI) / 180;
const GONE = 9.6; // od tej chwili samolot jest daleko poza kadrem

/**
 * Short SC.7 Skyvan w barwach Made4 (`tools/blender-samolot/`): nadlatuje i odlatuje w ujęciu wejścia (`skok.js`).
 * Ładuje się dopiero z tym ujęciem. Rysuje go główna scena, więc na czas ujęcia kamera sięga dalej (`far`).
 */
export default function Plane({ entry, sky, skyMap, exposure, onReady }) {
  const gltf = useGLTF(asset('samolot/skyvan.glb'));
  const maps = useLoader(THREE.TextureLoader, FILES);
  const group = useRef();
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);

  const { model, spinners, discs, skins, uniforms } = useMemo(() => {
    maps.forEach((t, i) => {
      t.flipY = false; // UV z glTF
      t.colorSpace = i >= 3 && i <= 5 ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.channel = i === 6 ? 1 : 0;
      t.anisotropy = 4;
      t.needsUpdate = true;
    });
    const uniforms = planeUniforms({ sky, skyMap, exposure, sunDir: yawed(sky.sun, -WORLD_YAW_DEG), yawDeg: WORLD_YAW_DEG });
    const light = { env: null, envIntensity: exposure, envYaw: YAW, lightScale: baked.light };
    const skin = (i) => planeMaterial({ map: maps[i], normalMap: maps[i + 3], lightMap: maps[6] }, light, uniforms);
    const disc = discMaterial(maps[7], uniforms);
    const materials = {
      burty: skin(0),
      platy: skin(1),
      kabina: skin(2),
      ruchome: planeMaterial({ map: maps[1], normalMap: maps[4] }, light, uniforms),
      szyba: planeMaterial(
        { color: new THREE.Color().setRGB(0.012, 0.016, 0.02), roughness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
        light,
        uniforms
      ),
      okno: new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.35, 0.5, 0.66) }),
    };
    const model = gltf.scene.clone(true);
    const spinners = [];
    const discs = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      const part = `${o.name} ${o.parent?.name ?? ''}`;
      o.frustumCulled = false;
      if (/dysk/.test(part)) {
        o.material = disc.clone();
        Object.assign(o.material.uniforms, { map: disc.uniforms.map, uSunDir: disc.uniforms.uSunDir, uSunE: disc.uniforms.uSunE });
        o.renderOrder = 2;
        discs.push(o);
      } else if (/blades/.test(part)) o.visible = false; // w locie widać tylko smugę
      else if (/spinner/.test(part)) {
        o.material = materials.ruchome;
        spinners.push(o);
      } else o.material = materials[Object.keys(materials).find((k) => part.includes(k))] ?? (/glass/.test(part) ? materials.szyba : materials.platy);
    });
    return { model, spinners, discs, uniforms, skins: [materials.burty, materials.platy, materials.kabina, materials.ruchome, materials.szyba] };
  }, [gltf, maps, sky, skyMap, exposure]);
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);

  // Ujęcie zgłasza gotowość dopiero z samolotem: `Scene` nie ruszy zegara wcześniej.
  useEffect(() => {
    onReady?.(entry.id, true);
    const { near, far } = camera;
    Object.assign(camera, { near: 0.3, far: 1000 });
    camera.updateProjectionMatrix();
    return () => {
      Object.assign(camera, { near, far });
      camera.updateProjectionMatrix();
    };
  }, [entry, camera, onReady]);

  const place = useMemo(() => ({ position: new THREE.Vector3(), roll: 0, pitch: 0 }), []);
  useFrame(() => {
    // Poszycie odbija to samo niebo co flyer, ale z własną mocą: cień bramy ma ściemnić człowieka, nie samolot.
    for (const m of skins) {
      if (m.envMap === scene.environment) continue;
      m.envMap = scene.environment;
      m.needsUpdate = true;
    }
    const T = Math.min(entry.T, END);
    group.current.visible = T < GONE;
    planeAt(T, entry.tables, place);
    group.current.position.copy(place.position).add(entry.from);
    group.current.rotation.set(place.roll, (-HEADING * Math.PI) / 180 - place.yaw, place.pitch, 'YZX');
    group.current.updateMatrixWorld(true);
    uniforms.uCabin.value.copy(group.current.matrixWorld).invert();
    for (const [i, o] of discs.entries()) o.material.uniforms.uSpin.value = T * 4.4 + i * 1.1;
    for (const o of spinners) o.rotation.x = T * 31;
  }, -1);

  return (
    <>
      <Wisps entry={entry} />
      <group ref={group}>
        <primitive object={model} />
        <Exhaust entry={entry} />
        <Footing entry={entry} />
        <Jumpers entry={entry} uniforms={uniforms} />
        <Straps entry={entry} uniforms={uniforms} />
        <CabinLight entry={entry} />
        <Lamps entry={entry} />
      </group>
    </>
  );
}

/** Miękki cień pod stopami: bez niego Skydiver w bramie wisi nad podłogą. */
function Footing({ entry }) {
  const mesh = useRef();
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }, []);
  useFrame(() => {
    mesh.current.material.opacity = Math.min(1, Math.max(0, (EXIT - 0.02 - entry.T) / 0.25));
  });
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[0.2, 0.012, -0.4]} renderOrder={1}>
      <planeGeometry args={[0.75, 0.9]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}
