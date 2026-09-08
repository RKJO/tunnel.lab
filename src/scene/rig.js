import * as THREE from 'three';
import { resolvePose, deg } from '../poses/schema.js';
import { SEG } from './segments.js';

/**
 * Referencyjny szkielet zbudowany z kątów pozy — czysty three, bez Reacta.
 *
 * To jest kanoniczna interpretacja rekordu pozy. Korzystają z niego trzy
 * rzeczy: weryfikator, retarget (przenosi pozę na kości Mixamo) i FlyerProxy.
 * Gdyby każde liczyło po swojemu, model i proteza pokazywałyby dwie różne
 * pozycje.
 *
 * Uwaga na alokacje: od czasu wprowadzenia ruchu w wietrze poza jest liczona
 * co klatkę, więc `segmentDirections` używa jednego, współdzielonego drzewa
 * zamiast budować nowe 60 razy na sekundę.
 */

/** Buduje puste drzewo stawów. Rotacje ustawia dopiero `applyPoseToTree`. */
function makeTree() {
  const j = {};
  const node = (parent, key, x = 0, y = 0, z = 0) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent?.add(o);
    if (key) j[key] = o;
    return o;
  };

  const root = node(null, 'hips');

  const limbs = {};
  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    const hip = node(root, `hip_${side}`, sign * SEG.hipSpan);
    const thigh = node(hip, null);
    node(thigh, `knee_${side}`, 0, -SEG.thigh);
    const shin = node(j[`knee_${side}`], null);
    node(shin, `foot_${side}`, 0, -SEG.shin);
    limbs[`thigh_${side}`] = thigh;
    limbs[`shin_${side}`] = shin;
  }

  const spine = node(root, null);
  node(spine, 'chest', 0, SEG.torso);
  limbs.spine = spine;

  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    const shoulder = node(spine, `shoulder_${side}`, sign * SEG.shoulderSpan, SEG.torso * 0.92);
    const arm = node(shoulder, null);
    node(arm, `elbow_${side}`, 0, -SEG.upperArm);
    const forearm = node(j[`elbow_${side}`], null);
    node(forearm, `hand_${side}`, 0, -SEG.forearm);
    limbs[`arm_${side}`] = arm;
    limbs[`forearm_${side}`] = forearm;
  }

  const neck = node(spine, 'neck', 0, SEG.torso);
  node(neck, 'head', 0, SEG.neck + SEG.headRadius);
  // Punkt metr przed twarzą — po obrotach daje kierunek wzroku.
  node(neck, 'gaze', 0, SEG.neck + SEG.headRadius, 1);
  limbs.neck = neck;

  return { root, joints: j, limbs };
}

/** Ustawia rotacje drzewa z rekordu pozy i przelicza macierze. */
function applyPoseToTree(tree, pose, applyBodyOrientation) {
  const { root, limbs } = tree;
  const left = resolvePose(pose, 'left');
  const right = resolvePose(pose, 'right');

  root.rotation.set(
    applyBodyOrientation ? deg(pose.body.pitch) : 0,
    applyBodyOrientation ? deg(pose.body.yaw) : 0,
    applyBodyOrientation ? deg(pose.body.roll) : 0
  );

  for (const [side, j, sign] of [['left', left, 1], ['right', right, -1]]) {
    limbs[`thigh_${side}`].rotation.set(deg(j.hip.extend), 0, sign * deg(j.hip.spread));
    limbs[`shin_${side}`].rotation.set(deg(j.knee.bend), 0, 0);
    limbs[`arm_${side}`].rotation.set(
      -deg(j.shoulder.forward),
      0,
      sign * deg(j.shoulder.abduct)
    );
    limbs[`forearm_${side}`].rotation.set(-deg(j.elbow.bend), 0, 0);
  }

  // Tors i szyja są symetryczne z definicji schematu.
  limbs.spine.rotation.set(-deg(left.spine.arch), 0, 0);
  limbs.neck.rotation.set(-deg(left.neck.pitch), 0, 0);

  root.updateMatrixWorld(true);
}

/** Świeże drzewo plus pozycje stawów w świecie. Dla weryfikatora. */
export function buildRig(pose, { applyBodyOrientation = true } = {}) {
  const tree = makeTree();
  applyPoseToTree(tree, pose, applyBodyOrientation);

  const world = Object.fromEntries(
    Object.entries(tree.joints).map(([k, o]) => [k, o.getWorldPosition(new THREE.Vector3())])
  );

  return { ...tree, world };
}

// Drzewo współdzielone przez wywołania per-klatkę; nigdy nie wychodzi na zewnątrz.
let shared = null;
const scratch = { a: new THREE.Vector3(), b: new THREE.Vector3() };

const SEGMENTS = [
  ['spine', 'hips', 'chest'],
  ['neck', 'neck', 'head'],
  ['upperArm_left', 'shoulder_left', 'elbow_left'],
  ['forearm_left', 'elbow_left', 'hand_left'],
  ['upperArm_right', 'shoulder_right', 'elbow_right'],
  ['forearm_right', 'elbow_right', 'hand_right'],
  ['thigh_left', 'hip_left', 'knee_left'],
  ['shin_left', 'knee_left', 'foot_left'],
  ['thigh_right', 'hip_right', 'knee_right'],
  ['shin_right', 'knee_right', 'foot_right'],
];

/**
 * Kierunki segmentów ciała wynikające z pozy, w układzie lokalnym postaci.
 * Retarget celuje w nie kośćmi modelu.
 *
 * `out` pozwala uniknąć alokacji przy wywołaniu co klatkę.
 */
export function segmentDirections(pose, out = null) {
  shared ??= makeTree();
  applyPoseToTree(shared, pose, false);

  const result = out ?? {};
  for (const [name, from, to] of SEGMENTS) {
    const v = (result[name] ??= new THREE.Vector3());
    shared.joints[from].getWorldPosition(scratch.a);
    shared.joints[to].getWorldPosition(scratch.b);
    v.subVectors(scratch.b, scratch.a).normalize();
  }
  return result;
}
