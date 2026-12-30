import { useLayoutEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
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

/**
 * Odbicia scenerii (mapa otoczenia z `children`). `<Environment>` z drei też przywraca przy odpinaniu to, co zastało, więc po
 * przełączeniu zostawały odbicia poprzedniej scenerii, obrót nieba albo nic. Dajemy mu więc scenę pomocniczą, a prawdziwej
 * ustawiamy sami: komplet wartości przy wejściu, a przy wyjściu sprzątanie tylko po sobie.
 */
export function Reflections({ resolution, intensity, children }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const [holder] = useState(() => new THREE.Scene());
  const own = useRef(null);
  // Rozmyte kopie liczymy sami: gdy robi to three, przy mapie z bufora nigdy ich nie zwalnia (24 MB na każde wejście do Strefy).
  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromCubemap(holder.environment);
    pmrem.dispose();
    own.current = target.texture;
    scene.environment = target.texture;
    scene.environmentRotation.set(0, 0, 0);
    return () => {
      dropReflections(scene, target.texture);
      target.dispose();
    };
  }, [gl, scene, holder]);
  useLayoutEffect(() => {
    if (scene.environment === own.current) scene.environmentIntensity = intensity;
  }, [scene, intensity]);
  return (
    <Environment scene={holder} frames={1} resolution={resolution}>
      {children}
    </Environment>
  );
}

/** Zdejmuje odbicia, ale tylko własne: następna sceneria mogła już ustawić swoje. */
export function dropReflections(scene, own) {
  if (scene.environment !== own) return;
  scene.environment = null;
  scene.environmentIntensity = 1;
  scene.environmentRotation.set(0, 0, 0);
}
