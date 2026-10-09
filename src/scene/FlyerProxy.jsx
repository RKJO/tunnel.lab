import { useMemo } from 'react';
import * as THREE from 'three';
import { buildRig } from './rig.js';
import { deg } from '../poses/schema.js';
import { FLIGHT_ALTITUDE } from './dimensions.js';
import { SEG } from './segments.js';

/**
 * Schematyczna sylwetka sterowana kątami stawów.
 *
 * Proteza na czas ładowania modelu (~2,9 MB) i podgląd samego szkieletu.
 *
 * Rysuje się WYŁĄCZNIE z transformacji policzonych przez rig.js. Wcześniej
 * miała własną kopię składania obrotów w zagnieżdżonym JSX — czyli drugą
 * interpretację tego samego rekordu pozy, która mogła (i zaczynała) rozjeżdżać
 * się z modelem.
 */

const SUIT = { color: '#e3d9cd', roughness: 0.72, metalness: 0.05 };
// Kask w kolorze kombinezonu: proteza stoi tylko na czas pierwszego wczytania
// modelu, a czerwona głowa czytała się jak osobna, dziwna postać (właściciel 2026-10-09).
const HELMET = { color: SUIT.color, roughness: 0.35, metalness: 0.15 };

/** Kości rysowane jako kapsuły: [od stawu, do stawu, promień]. */
const BONES = [
  ['pelvis', 'spineA', 0.115],
  ['spineA', 'spineB', 0.13],
  ['spineB', 'spineC', 0.135],
  ['spineC', 'neck', 0.115],
  ['neck', 'head', 0.045],

  ['spineC', 'clavicle_left', 0.05],
  ['clavicle_left', 'shoulder_left', 0.05],
  ['shoulder_left', 'elbow_left', 0.052],
  ['elbow_left', 'wrist_left', 0.044],
  ['wrist_left', 'hand_left', 0.04],

  ['spineC', 'clavicle_right', 0.05],
  ['clavicle_right', 'shoulder_right', 0.05],
  ['shoulder_right', 'elbow_right', 0.052],
  ['elbow_right', 'wrist_right', 0.044],
  ['wrist_right', 'hand_right', 0.04],

  ['pelvis', 'hip_left', 0.08],
  ['hip_left', 'knee_left', 0.072],
  ['knee_left', 'ankle_left', 0.055],
  ['ankle_left', 'foot_left', 0.04],

  ['pelvis', 'hip_right', 0.08],
  ['hip_right', 'knee_right', 0.072],
  ['knee_right', 'ankle_right', 0.055],
  ['ankle_right', 'foot_right', 0.04],
];

const UP = new THREE.Vector3(0, 1, 0);

/** Kapsuła między dwoma punktami. Geometria idzie wzdłuż +Y, więc ją obracamy. */
function Segment({ from, to, radius }) {
  const { position, quaternion, length } = useMemo(() => {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const q = new THREE.Quaternion();
    if (len > 1e-6) q.setFromUnitVectors(UP, dir.clone().normalize());
    return {
      position: new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5),
      quaternion: q,
      length: len,
    };
  }, [from, to]);

  if (length < 1e-4) return null;

  return (
    <mesh position={position} quaternion={quaternion} castShadow>
      <capsuleGeometry args={[radius, Math.max(length - radius, 0.01), 4, 10]} />
      <meshStandardMaterial {...SUIT} />
    </mesh>
  );
}

export function FlyerProxy({ pose, altitude = FLIGHT_ALTITUDE }) {
  // Orientację całej sylwetki robi grupa, tak samo jak przy prawdziwym modelu.
  const rig = useMemo(() => buildRig(pose, { applyBodyOrientation: false }), [pose]);
  const p = rig.position;

  return (
    <group
      position-y={altitude}
      rotation-x={deg(pose.body.pitch)}
      rotation-y={deg(pose.body.yaw)}
      rotation-z={deg(pose.body.roll)}
    >
      {BONES.map(([from, to, radius]) => (
        <Segment key={`${from}-${to}`} from={p[from]} to={p[to]} radius={radius} />
      ))}

      {/* Kask siedzi w układzie głowy, więc obraca się razem z nią. */}
      <group position={p.head} quaternion={rig.quaternion.head}>
        <mesh position-y={SEG.headRadius} castShadow>
          <sphereGeometry args={[SEG.headRadius, 16, 14]} />
          <meshStandardMaterial {...HELMET} />
        </mesh>
        {/* Wizjer — pokazuje, w którą stronę patrzy */}
        <mesh position={[0, SEG.headRadius * 0.95, SEG.headRadius * 0.75]}>
          <sphereGeometry args={[SEG.headRadius * 0.55, 12, 10]} />
          <meshStandardMaterial color="#15100e" roughness={0.15} metalness={0.6} />
        </mesh>
      </group>
    </group>
  );
}
