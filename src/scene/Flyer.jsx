import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { windIdle } from './windIdle.js';
import { travel } from './travel.js';
// SkeletonUtils eksportuje nazwane funkcje, nie obiekt-namespace.
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyPoseToBones, collectBones, boneOf, ROOT_BONE } from './retarget.js';
import { FLIGHT_ALTITUDE, FLYER_HEIGHT } from './dimensions.js';

const MODEL_URL = '/models/xbot.glb';

const SUIT_COLOR = '#ded4c8';
const HELMET_COLOR = '#EF3B24';
const VISOR_COLOR = '#15100e';

/**
 * Flyer na modelu z Mixamo (X Bot — atletyczny mannequin, bez twarzy).
 *
 * Pozę nakłada `retarget`, który celuje kośćmi w kierunki wyliczone z rekordu
 * pozy. Ten sam rekord steruje FlyerProxy, więc model i proteza pokazują
 * dokładnie tę samą pozycję.
 *
 * Kask jest dokładany osobno do kości głowy — X Bot go nie ma, a bez niego
 * sylwetka nie czyta się jako flyer.
 */
export function Flyer({
  pose,
  altitude = FLIGHT_ALTITUDE,
  wind = 0,
  travelAxis = 'none',
  travelAmplitude = 0.6,
  travelPeriod = 4,
  onBones,
}) {
  const { scene } = useGLTF(MODEL_URL);
  const rig = useRef();

  const { model, bones, hipsOffset, helmet } = useMemo(() => {
    // Klon, bo StrictMode montuje dwa razy, a pozowanie mutuje kości.
    const model = cloneSkinned(scene);
    const bones = collectBones(model);

    model.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      o.castShadow = true;
      o.frustumCulled = false; // pozowanie wychodzi poza bounding box z bindu
      o.material = new THREE.MeshStandardMaterial({
        color: SUIT_COLOR,
        roughness: 0.68,
        metalness: 0.06,
      });
    });

    // Model przychodzi w metrach, ale nie zakładamy tego — normalizujemy do
    // FLYER_HEIGHT, żeby proporcja człowiek:komora była pewna.
    model.updateMatrixWorld(true);
    const top = boneOf(bones, 'mixamorig:HeadTop_End') ?? boneOf(bones, 'mixamorig:Head');
    const bottom = boneOf(bones, 'mixamorig:LeftToeBase') ?? boneOf(bones, 'mixamorig:LeftFoot');
    const measured =
      top && bottom
        ? top.getWorldPosition(new THREE.Vector3()).y -
          bottom.getWorldPosition(new THREE.Vector3()).y
        : FLYER_HEIGHT;
    const scale = FLYER_HEIGHT / (measured || FLYER_HEIGHT);
    model.scale.setScalar(scale);

    // Nasz rig ma biodra w origin. Model ma je na wysokości bioder stojącej
    // postaci, więc trzeba go przesunąć, inaczej flyer wisi za wysoko.
    model.updateMatrixWorld(true);
    const hips = boneOf(bones, ROOT_BONE);
    const hipsOffset = hips
      ? hips.getWorldPosition(new THREE.Vector3()).negate()
      : new THREE.Vector3();

    // Kask na kości głowy.
    let helmet = null;
    const head = boneOf(bones, 'mixamorig:Head');
    if (head) {
      const headScale = 1 / scale; // kość dziedziczy skalę modelu
      helmet = new THREE.Group();
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.115 * headScale, 20, 16),
        new THREE.MeshStandardMaterial({
          color: HELMET_COLOR,
          roughness: 0.34,
          metalness: 0.16,
        })
      );
      shell.castShadow = true;
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.088 * headScale, 16, 12),
        new THREE.MeshStandardMaterial({
          color: VISOR_COLOR,
          roughness: 0.14,
          metalness: 0.6,
        })
      );
      // Kości Mixamo mają czaszkę wzdłuż +Y, twarz w +Z.
      shell.position.y = 0.06 * headScale;
      visor.position.set(0, 0.05 * headScale, 0.055 * headScale);
      helmet.add(shell, visor);
      head.add(helmet);
    }

    return { model, bones, hipsOffset, helmet };
  }, [scene]);

  // Uchwyty pozowania siadają na prawdziwych kościach, więc muszą dostać TĘ
  // mapę kości — tę samą, którą mutuje retarget. Kopia albo drugi klon
  // pokazywałyby pozę sprzed klatki.
  useEffect(() => {
    onBones?.(bones);
    return () => onBones?.(null);
  }, [bones, onBones]);

  // Sprzątanie: klon i kask nie są zarządzane przez cache useGLTF.
  useEffect(
    () => () => {
      helmet?.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      model.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh) o.material?.dispose();
      });
    },
    [model, helmet]
  );

  // Poza jest przeliczana co klatkę, bo drgania modyfikują kąty stawów. Nie
  // idzie przez stan Reacta — to by znaczyło re-render 60 razy na sekundę.
  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // Dwie niezależne warstwy: drgania ("on żyje") i przemieszczanie
    // ("wykonuje Forward & Backward"). Drgania domyślnie wyłączone.
    const { pose: animated, offset: jitter } = windIdle(pose, t, wind);
    const move = travel(travelAxis, travelAmplitude, travelPeriod, t, pose.body.yaw);

    applyPoseToBones(bones, animated);

    if (rig.current) {
      rig.current.position.set(
        jitter[0] + move.offset[0],
        altitude + jitter[1] + move.offset[1],
        jitter[2] + move.offset[2]
      );
      rig.current.rotation.set(
        THREE.MathUtils.degToRad(animated.body.pitch + move.lean[0]),
        THREE.MathUtils.degToRad(animated.body.yaw),
        THREE.MathUtils.degToRad(animated.body.roll + move.lean[1])
      );
    }
  });

  return (
    <group ref={rig} position-y={altitude}>
      <group position={hipsOffset}>
        <primitive object={model} />
      </group>
    </group>
  );
}

useGLTF.preload(MODEL_URL);
