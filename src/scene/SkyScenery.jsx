import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { SKY_DISTANCE, SKY_FAR, sunDirection } from './sky.js';
import { Ground } from './Ground.jsx';
import { CloudField } from './CloudField.jsx';

/**
 * Sceneria „Niebo” (spec 2026-10-07): proceduralne niebo, mgła i światło z presetu. Ładowana
 * leniwie przez `Scenery.jsx` — widz tunelu tego kodu nie pobiera (D13). Bez cieni i bez
 * czerwonego akcentu (D14): w powietrzu nie ma na co ich rzucać.
 */
export default function SkyScenery({ preset, tempo, flyers, player, lite }) {
  const camera = useThree((s) => s.camera);

  // `far` 100 studia nie sięga ani narożników pudła nieba, ani ziemi w mgle — patrz `SKY_FAR`.
  useEffect(() => {
    const prev = camera.far;
    camera.far = SKY_FAR;
    camera.updateProjectionMatrix();
    return () => {
      camera.far = prev;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  const sun = useMemo(() => sunDirection(preset.sun), [preset]);
  const { sky, light, hemi, fog } = preset;

  return (
    <>
      <color attach="background" args={[fog.color]} />
      <fog attach="fog" args={[fog.color, fog.near, fog.far]} />
      <Sky distance={SKY_DISTANCE} sunPosition={sun} {...sky} />
      <hemisphereLight args={[hemi.sky, hemi.ground, hemi.intensity]} />
      {/* Kierunek = słońce z <Sky>, więc światło na flyerze zgadza się z niebem. */}
      <directionalLight position={sun.map((v) => v * 10)} color={light.color} intensity={light.intensity} />
      <Ground colors={preset.ground.colors} />
      <CloudField preset={preset} tempo={tempo} flyers={flyers} player={player} lite={lite} />
    </>
  );
}
