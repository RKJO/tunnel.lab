import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Jednolite tło sceny. Nie `<color attach="background">`: R3F przy odpinaniu przywraca tło zastane przy przypięciu, więc po
 * zamianie zaślepki Suspense na salę zostawało tło zaślepki. W Niebie, które rysuje góry osobnym przebiegiem, zamalowywało je
 * na czarno (2026-12-30). Tu każdy sprząta tylko po sobie.
 */
export function Backdrop({ color }) {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const own = new THREE.Color(color);
    scene.background = own;
    return () => {
      if (scene.background === own) scene.background = null;
    };
  }, [scene, color]);
  return null;
}
