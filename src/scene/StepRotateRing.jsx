import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { ringRotate } from '../ui/sequenceMode.js';

const R = 0.35;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Pierścień obrotu na starcie zaznaczonego kroku (spec, ustalenie 11; A2 C4).
 * Wskazówka pokazuje, dokąd poleci tor; przeciągnięcie ustawia `rotate` tak,
 * by kierunek start→koniec lidera wskazał kursor. Chwyt to niewidzialny gruby
 * torus (0,35 × 0,1 m) — palcem nie da się trafić w cienką obręcz. Rysowany
 * bez testu głębi, żeby nie chował się za flyerem.
 */
export function StepRotateRing({ pivot, rawEnd, rotate, onRotate, onGestureStart, onGestureEnd }) {
  const controls = useThree((s) => s.controls);
  const drag = useRef(false);
  const [held, setHeld] = useState(false);
  const plane = useMemo(() => new THREE.Plane(UP, -pivot.y), [pivot.y]);
  const hit = useMemo(() => new THREE.Vector3(), []);

  const base = Math.atan2(rawEnd.x - pivot.x, rawEnd.z - pivot.z);
  const a = base + (rotate * Math.PI) / 180;
  const tip = [Math.sin(a) * R, 0, Math.cos(a) * R];

  // Odmontowanie w trakcie przeciągania (Ctrl+Z usuwa krok, zmiana widoku) nie
  // wywoła `end` — gest zostałby otwarty i sklejał każdą następną edycję (jak w `FlightPath`),
  // a kamera zostałaby zablokowana na stałe.
  useEffect(
    () => () => {
      onGestureEnd?.();
      if (drag.current && controls) controls.enabled = true;
    },
    [onGestureEnd, controls]
  );

  const begin = (e) => {
    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    if (controls) controls.enabled = false;
    drag.current = true;
    setHeld(true);
    onGestureStart?.(); // całe przeciągnięcie = jeden krok Ctrl+Z
  };
  const move = (e) => {
    if (!drag.current) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(plane, hit)) return;
    // Tylko prawdziwa zmiana: gest zużywa wpis na pierwszym `commit` (useHistory).
    const d = ringRotate(pivot, rawEnd, { x: hit.x, y: hit.y, z: hit.z });
    if (d !== rotate) onRotate(d);
  };
  const end = (e) => {
    if (!drag.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    drag.current = false;
    setHeld(false);
    onGestureEnd?.();
    if (controls) controls.enabled = true;
  };

  const color = held ? '#F5C518' : '#EF3B24';
  return (
    <group position={[pivot.x, pivot.y, pivot.z]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={20}>
        <torusGeometry args={[R, 0.012, 8, 64]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} depthTest={false} />
      </mesh>
      <Line points={[[0, 0, 0], tip]} color={color} lineWidth={2} depthTest={false} renderOrder={20} />
      <mesh position={tip} renderOrder={21}>
        <sphereGeometry args={[0.05, 14, 12]} />
        <meshBasicMaterial color={color} depthTest={false} />
      </mesh>
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <torusGeometry args={[R, 0.1, 8, 48]} />
        <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
