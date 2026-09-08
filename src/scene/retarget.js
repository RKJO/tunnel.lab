import * as THREE from 'three';
import { segmentDirections } from './rig.js';

/**
 * Przeniesienie pozy na szkielet Mixamo.
 *
 * Problem: model z Mixamo stoi w T-pozie, a nasz schemat opisuje kąty względem
 * "ręce wzdłuż ciała". Zgadywanie, wokół której osi lokalnej obraca się dana
 * kość, kończy się połamaną postacią — konwencje osi różnią się między kośćmi.
 *
 * Dlatego nie ustawiamy kątów. Liczymy, w którą stronę ma CELOWAĆ każdy
 * segment (to wie `segmentDirections`), i obracamy kość tak, żeby jej dziecko
 * wskazywało ten kierunek. Odporne na konwencje osi, bo używa wyłącznie
 * kierunków.
 *
 * Ograniczenie: skręt wokół własnej osi kości (twist) zostaje nieokreślony —
 * bierzemy obrót minimalny. Dla pokazywania pozycji ciała to nie ma znaczenia,
 * dla obrotu dłoni miałoby.
 */

/** [segment, kość, dziecko wyznaczające kierunek]. Rodzice przed dziećmi. */
export const BONE_CHAIN = [
  ['spine', 'mixamorig:Spine', 'mixamorig:Spine1'],
  ['neck', 'mixamorig:Neck', 'mixamorig:Head'],
  ['upperArm_left', 'mixamorig:LeftArm', 'mixamorig:LeftForeArm'],
  ['forearm_left', 'mixamorig:LeftForeArm', 'mixamorig:LeftHand'],
  ['upperArm_right', 'mixamorig:RightArm', 'mixamorig:RightForeArm'],
  ['forearm_right', 'mixamorig:RightForeArm', 'mixamorig:RightHand'],
  ['thigh_left', 'mixamorig:LeftUpLeg', 'mixamorig:LeftLeg'],
  ['shin_left', 'mixamorig:LeftLeg', 'mixamorig:LeftFoot'],
  ['thigh_right', 'mixamorig:RightUpLeg', 'mixamorig:RightLeg'],
  ['shin_right', 'mixamorig:RightLeg', 'mixamorig:RightFoot'],
];

export const ROOT_BONE = 'mixamorig:Hips';

/** Obrót kości względem korzenia postaci, z bieżących kwaternionów. */
function rotationRelativeToRoot(bone, rootName) {
  const q = new THREE.Quaternion();
  for (let n = bone; n; n = n.parent) {
    if (n.name === rootName) break;
    q.premultiply(n.quaternion);
  }
  return q;
}

/**
 * Ustawia kwaterniony kości tak, żeby model przyjął zadaną pozę.
 * `bones` to mapa nazwa -> Object3D/Bone.
 */
export function applyPoseToBones(bones, pose) {
  const dirs = segmentDirections(pose);
  const target = new THREE.Vector3();
  const restDir = new THREE.Vector3();

  for (const [segment, boneName, childName] of BONE_CHAIN) {
    const bone = bones[boneName];
    const child = bones[childName];
    const wanted = dirs[segment];
    if (!bone || !child || !wanted) continue;

    // Kierunek na dziecko w układzie lokalnym kości. Pozycje kości się nie
    // zmieniają — pozujemy wyłącznie obrotami — więc to jest stałe.
    restDir.copy(child.position);
    if (restDir.lengthSq() < 1e-12) continue;
    restDir.normalize();

    // Cel wyrażony w układzie rodzica tej kości.
    const parentRot = rotationRelativeToRoot(bone.parent, ROOT_BONE);
    target.copy(wanted).applyQuaternion(parentRot.invert());

    bone.quaternion.setFromUnitVectors(restDir, target);
  }
}

/** Zbiera kości po nazwie z dowolnego poddrzewa. */
export function collectBones(root) {
  const bones = {};
  root.traverse((o) => {
    if (o.isBone || o.name.startsWith('mixamorig:')) bones[o.name] = o;
  });
  return bones;
}
