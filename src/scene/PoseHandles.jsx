import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { buildRig } from './rig.js';
import { aimJoint, chainFor } from './aim.js';
import { deg } from '../poses/schema.js';
import { JOINTS } from '../poses/joints.js';
import { FLIGHT_ALTITUDE } from './dimensions.js';

/**
 * Chwytanie kończyny w scenie.
 *
 * Uchwyt siedzi na KOŃCU kończyny, którą się celuje: łapiesz łokieć, żeby
 * ustawić ramię, i dłoń, żeby ustawić przedramię. To odpowiada temu, co się
 * robi rękami przy kursancie.
 *
 * Przeciąganie rzutuje promień myszy na sferę o środku w stawie i promieniu
 * równym długości kończyny, a wynikowy kierunek idzie do solvera (aim.js),
 * który zwraca KĄTY. Te same kąty pokazują suwaki — nie ma dwóch równoległych
 * dróg sterowania pozą.
 */

/** [staw celowany, punkt uchwytu]. Uchwyt to koniec kończyny. */
const HANDLES = [
  ['shoulder_left', 'elbow_left'],
  ['elbow_left', 'wrist_left'],
  ['wrist_left', 'hand_left'],
  ['shoulder_right', 'elbow_right'],
  ['elbow_right', 'wrist_right'],
  ['wrist_right', 'hand_right'],
  ['hip_left', 'knee_left'],
  ['knee_left', 'ankle_left'],
  ['ankle_left', 'foot_left'],
  ['hip_right', 'knee_right'],
  ['knee_right', 'ankle_right'],
  ['ankle_right', 'foot_right'],
  ['neck', 'headTop'],
  // Uchwyt kręgosłupa siedzi na KLATCE, nie u nasady szyi. Nasada szyi wypada
  // 0,28 m od uchwytu głowy, czyli praktycznie w tym samym miejscu, i wygląda
  // jakby uchwytu kręgosłupa nie było. Klatka jest 0,40 m od głowy i jest
  // naturalną dźwignią do wyginania pleców.
  ['spineA', 'spineC'],
];

const JOINT_BY_NAME = Object.fromEntries(JOINTS.map((j) => [j.name, j]));

export function PoseHandles({ pose, symmetric, onAim, altitude = FLIGHT_ALTITUDE }) {
  const group = useRef();
  const controls = useThree((s) => s.controls);
  const [held, setHeld] = useState(null);
  const [hovered, setHovered] = useState(null);

  const rig = useMemo(() => buildRig(pose, { applyBodyOrientation: false }), [pose]);

  const drag = useRef(null);
  const scratch = useMemo(
    () => ({
      center: new THREE.Vector3(),
      point: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      oc: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      p: new THREE.Quaternion(),
    }),
    []
  );

  const begin = (e, aim, tip) => {
    const joint = JOINT_BY_NAME[aim];
    // Łańcuch kończy się tam, gdzie siedzi uchwyt — inaczej solver celowałby
    // innym punktem niż ten, który trzymasz.
    const chain = chainFor(aim, tip);
    if (!joint || !chain) return;

    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    // Bez tego przeciąganie kończyny obraca też kamerę.
    if (controls) controls.enabled = false;

    drag.current = {
      aim,
      joint,
      chain,
      radius: rig.position[tip].distanceTo(rig.position[aim]),
    };
    setHeld(aim);
  };

  const move = (e) => {
    const d = drag.current;
    if (!d || !group.current) return;
    e.stopPropagation();

    group.current.updateMatrixWorld();
    scratch.center.copy(rig.position[d.aim]).applyMatrix4(group.current.matrixWorld);

    hitSphere(e.ray, scratch.center, d.radius, scratch.point, scratch);

    // Kierunek: świat -> układ postaci -> układ rodzica stawu.
    scratch.dir.subVectors(scratch.point, scratch.center).normalize();
    group.current.getWorldQuaternion(scratch.q);
    scratch.dir.applyQuaternion(scratch.q.invert());
    const parent = d.joint.parent ?? 'root';
    scratch.dir.applyQuaternion(scratch.p.copy(rig.quaternion[parent]).invert());

    const groupName = d.joint.group;
    const side = d.joint.side;
    const angles = aimJoint({
      group: groupName,
      angles: currentAngles(pose, groupName, side),
      jointName: d.aim,
      chain: d.chain,
      target: scratch.dir,
    });

    onAim(groupName, symmetric || !side ? null : side, angles);
  };

  const end = (e) => {
    if (!drag.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    drag.current = null;
    setHeld(null);
    if (controls) controls.enabled = true;
  };

  return (
    <group
      ref={group}
      position-y={altitude}
      rotation-x={deg(pose.body.pitch)}
      rotation-y={deg(pose.body.yaw)}
      rotation-z={deg(pose.body.roll)}
    >
      {HANDLES.map(([aim, tip]) => {
        const active = held === aim;
        const lit = active || hovered === aim;
        return (
          <mesh
            key={aim}
            position={rig.position[tip]}
            renderOrder={10}
            onPointerDown={(e) => begin(e, aim, tip)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHovered(aim);
            }}
            onPointerOut={() => setHovered((h) => (h === aim ? null : h))}
          >
            <sphereGeometry args={[lit ? 0.062 : 0.05, 14, 12]} />
            <meshBasicMaterial
              color={active ? '#F5C518' : '#EF3B24'}
              transparent
              opacity={lit ? 0.95 : 0.42}
              depthTest={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Punkt na sferze wskazany promieniem myszy. Gdy promień mija sferę — a mija
 * zawsze, gdy celujesz poza zasięg kończyny — bierzemy punkt najbliższy, czyli
 * kończyna wyciąga się maksymalnie w stronę kursora zamiast przestać reagować.
 */
function hitSphere(ray, center, radius, out, scratch) {
  scratch.oc.subVectors(ray.origin, center);
  const b = scratch.oc.dot(ray.direction);
  const c = scratch.oc.lengthSq() - radius * radius;
  const disc = b * b - c;

  if (disc >= 0) {
    const root = Math.sqrt(disc);
    const t = -b - root >= 0 ? -b - root : -b + root;
    if (t >= 0) return ray.at(t, out);
  }

  ray.at(Math.max(-b, 0), out);
  return out.sub(center).normalize().multiplyScalar(radius).add(center);
}

/** Bieżące kąty grupy widziane przez daną stronę ciała. */
function currentAngles(pose, group, side) {
  return {
    ...(pose.joints?.[group] ?? {}),
    ...(side ? pose.joints?.[side]?.[group] ?? {} : {}),
  };
}
