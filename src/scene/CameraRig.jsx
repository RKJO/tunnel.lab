import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { CHAMBER, FLIGHT_ALTITUDE } from './dimensions.js';

/**
 * Kamera: swobodna orbita plus kanoniczne ujęcia.
 *
 * Presety są po to, żeby dało się porównywać pozycje między sobą — na
 * briefingu "ten sam widok, inna pozycja" jest ważniejsze niż ładny kąt.
 */
const TARGET = new THREE.Vector3(0, FLIGHT_ALTITUDE, 0);

export const VIEWS = {
  free: { label: 'Swobodny', position: [4.4, 2.9, 4.4] },
  front: { label: 'Przód', position: [0, FLIGHT_ALTITUDE + 0.2, 5.6] },
  side: { label: 'Bok', position: [5.6, FLIGHT_ALTITUDE + 0.2, 0] },
  top: { label: 'Góra', position: [0, 7.2, 0.01] },
};

export function CameraRig({ view = 'free' }) {
  const controls = useRef();
  const camera = useThree((s) => s.camera);
  const goal = useRef(null);

  useEffect(() => {
    goal.current = new THREE.Vector3(...VIEWS[view].position);
  }, [view]);

  useFrame((_, delta) => {
    if (!goal.current || !controls.current) return;

    // Wykładnicze dochodzenie — niezależne od klatkażu.
    const t = 1 - Math.pow(0.001, delta);
    camera.position.lerp(goal.current, t);
    controls.current.target.lerp(TARGET, t);
    controls.current.update();

    // Blisko celu: oddaj sterowanie użytkownikowi, przestań nadpisywać.
    if (camera.position.distanceTo(goal.current) < 0.02) goal.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      target={TARGET}
      enableDamping
      dampingFactor={0.08}
      minDistance={1.2}
      maxDistance={CHAMBER.height * 1.4}
      maxPolarAngle={Math.PI * 0.92}
      makeDefault
    />
  );
}
