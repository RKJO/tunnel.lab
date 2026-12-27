import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { markerBones } from './bodyParts.js';

/** Promień punktu na metr odległości od kamery. */
const DOT = 0.005;

const noRaycast = () => null;

/** Biały punkt na stawie części ciała, której suwaki są otwarte. Jedzie za kością i nie przechwytuje kliknięć. */
export function PartMarker({ bones, part }) {
  const dots = useRef([]);
  const at = useMemo(() => markerBones(bones, part), [bones, part]);

  // Siatek sceny nie ma w DOM-ie, więc testy czytają zaznaczoną część z płótna.
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    canvas.dataset.part = part;
    return () => delete canvas.dataset.part;
  }, [canvas, part]);

  // Ta sama wielkość na ekranie z daleka i po podjeździe kamery.
  useFrame(({ camera }) =>
    at.forEach((bone, i) => {
      const dot = dots.current[i];
      if (dot) dot.scale.setScalar(bone.getWorldPosition(dot.position).distanceTo(camera.position) * DOT);
    }),
  );

  return at.map((bone, i) => (
    <mesh key={bone.uuid} ref={(m) => (dots.current[i] = m)} renderOrder={10} raycast={noRaycast}>
      <sphereGeometry args={[1, 14, 12]} />
      <meshBasicMaterial color="#f3ece3" transparent opacity={0.92} depthTest={false} />
    </mesh>
  ));
}
