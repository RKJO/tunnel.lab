import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { BODY_TUNABLE } from '../poses/tunable.js';
import { bodyAxisFrames } from './rig.js';

const TAIL = -0.35; // oś przechodzi przez miednicę, żeby było widać, że to oś, a nie strzałka
const TIP = 1.15; // nad czubek kasku (0,87 m nad miednicą), żeby litera nie siedziała w głowie
const ARC_AT = 0.95;
const ARC_R = 0.14;
const ARC = Math.PI * 1.5;

// Oś rysujemy wzdłuż lokalnego +Z, a ten obrót kładzie ją na X albo Y. Obrót właściwy, więc łuk
// zostaje prawoskrętny — strzałka pokazuje, dokąd idzie ciało, gdy suwak rośnie.
const ALIGN = { x: [0, Math.PI / 2, 0], y: [-Math.PI / 2, 0, 0], z: [0, 0, 0] };

/**
 * Osie obrotu suwaków „Ciała" (X, Y, Z) przy miednicy aktywnego flyera — tam, gdzie obraca się
 * sylwetka. Każda stoi w układzie, w którym jej suwak naprawdę obraca (`bodyAxisFrames`), w kolorze
 * i z literą swojego suwaka; łuk ze strzałką wskazuje stronę dodatnią. Bez testu głębi, jak
 * `StepRotateRing` — inaczej chowałyby się w ciele.
 */
export function BodyAxes({ sample }) {
  const group = useRef();
  const refs = { x: useRef(), y: useRef(), z: useRef() };
  const frames = useMemo(
    () => ({ x: new THREE.Quaternion(), y: new THREE.Quaternion(), z: new THREE.Quaternion() }),
    []
  );

  // Mesh-e sceny nie są w DOM — e2e czyta z płótna, czy osie stoją (jak `data-handles`).
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    canvas.dataset.axes = 'xyz';
    return () => delete canvas.dataset.axes;
  }, [canvas]);

  useFrame(() => {
    const flight = sample();
    if (!flight.pose || !group.current) return;
    group.current.position.set(flight.at.x, flight.at.y, flight.at.z);
    bodyAxisFrames(flight.heading, flight.pose.body, frames);
    for (const k of ['x', 'y', 'z']) refs[k].current.quaternion.copy(frames[k]);
  });

  return (
    <group ref={group}>
      {BODY_TUNABLE.map(({ axis, color }) => (
        <group key={axis} ref={refs[axis]}>
          <group rotation={ALIGN[axis]}>
            <Line points={[[0, 0, TAIL], [0, 0, TIP]]} color={color} lineWidth={2} depthTest={false} renderOrder={20} />
            <mesh position={[0, 0, TIP]} rotation={[Math.PI / 2, 0, 0]} renderOrder={21}>
              <coneGeometry args={[0.035, 0.11, 12]} />
              <meshBasicMaterial color={color} depthTest={false} />
            </mesh>
            <group position={[0, 0, ARC_AT]}>
              <mesh renderOrder={20}>
                <torusGeometry args={[ARC_R, 0.01, 8, 32, ARC]} />
                <meshBasicMaterial color={color} depthTest={false} />
              </mesh>
              <mesh
                position={[Math.cos(ARC) * ARC_R, Math.sin(ARC) * ARC_R, 0]}
                rotation={[0, 0, ARC]}
                renderOrder={21}
              >
                <coneGeometry args={[0.035, 0.1, 10]} />
                <meshBasicMaterial color={color} depthTest={false} />
              </mesh>
            </group>
            <Html position={[0, 0, TIP + 0.14]} center style={{ pointerEvents: 'none' }}>
              <span
                style={{
                  display: 'block',
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#0a0908',
                  background: color,
                  padding: '1px 5px',
                  borderRadius: 4,
                }}
              >
                {axis.toUpperCase()}
              </span>
            </Html>
          </group>
        </group>
      ))}
    </group>
  );
}
