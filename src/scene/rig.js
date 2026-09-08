import * as THREE from 'three';
import { resolvePose, deg } from '../poses/schema.js';
import { SEG } from './segments.js';

/**
 * Referencyjny szkielet zbudowany z kątów pozy — czysty three, bez Reacta.
 *
 * To jest kanoniczna interpretacja rekordu pozy. Korzystają z niego trzy
 * rzeczy: weryfikator (sprawdza pozycje stawów), retarget (przenosi pozę na
 * kości modelu z Mixamo) i pośrednio FlyerProxy. Gdyby każde liczyło po
 * swojemu, model i proteza pokazywałyby dwie różne pozycje.
 *
 * `applyBodyOrientation: false` daje pozę w układzie lokalnym postaci — tego
 * potrzebuje retarget, bo orientację ciała nakłada osobno grupa nadrzędna.
 */
export function buildRig(pose, { applyBodyOrientation = true } = {}) {
  const sides = [
    ['left', resolvePose(pose, 'left'), 1],
    ['right', resolvePose(pose, 'right'), -1],
  ];
  const { spine, neck } = sides[0][1]; // tors jest wspólny dla obu stron
  const joints = {};

  const root = new THREE.Object3D();
  if (applyBodyOrientation) {
    root.rotation.set(deg(pose.body.pitch), deg(pose.body.yaw), deg(pose.body.roll));
  }
  joints.hips = root;

  for (const [side, j, sign] of sides) {
    const hip = new THREE.Object3D();
    hip.position.x = sign * SEG.hipSpan;
    root.add(hip);
    joints[`hip_${side}`] = hip;

    const thigh = new THREE.Object3D();
    thigh.rotation.set(deg(j.hip.extend), 0, sign * deg(j.hip.spread));
    hip.add(thigh);

    const knee = new THREE.Object3D();
    knee.position.y = -SEG.thigh;
    thigh.add(knee);
    joints[`knee_${side}`] = knee;

    const shin = new THREE.Object3D();
    shin.rotation.x = deg(j.knee.bend);
    knee.add(shin);

    const ankle = new THREE.Object3D();
    ankle.position.y = -SEG.shin;
    shin.add(ankle);
    joints[`foot_${side}`] = ankle;
  }

  const spinePivot = new THREE.Object3D();
  spinePivot.rotation.x = -deg(spine.arch);
  root.add(spinePivot);

  // Szczyt kręgosłupa — punkt, do którego celuje tors modelu.
  const chest = new THREE.Object3D();
  chest.position.y = SEG.torso;
  spinePivot.add(chest);
  joints.chest = chest;

  for (const [side, j, sign] of sides) {
    const shoulder = new THREE.Object3D();
    shoulder.position.set(sign * SEG.shoulderSpan, SEG.torso * 0.92, 0);
    spinePivot.add(shoulder);
    joints[`shoulder_${side}`] = shoulder;

    const arm = new THREE.Object3D();
    arm.rotation.set(-deg(j.shoulder.forward), 0, sign * deg(j.shoulder.abduct));
    shoulder.add(arm);

    const elbow = new THREE.Object3D();
    elbow.position.y = -SEG.upperArm;
    arm.add(elbow);
    joints[`elbow_${side}`] = elbow;

    const forearm = new THREE.Object3D();
    forearm.rotation.x = -deg(j.elbow.bend);
    elbow.add(forearm);

    const hand = new THREE.Object3D();
    hand.position.y = -SEG.forearm;
    forearm.add(hand);
    joints[`hand_${side}`] = hand;
  }

  const neckPivot = new THREE.Object3D();
  neckPivot.position.y = SEG.torso;
  neckPivot.rotation.x = -deg(neck.pitch);
  spinePivot.add(neckPivot);
  joints.neck = neckPivot;

  const head = new THREE.Object3D();
  head.position.y = SEG.neck + SEG.headRadius;
  neckPivot.add(head);
  joints.head = head;

  // Punkt metr przed twarzą — po obrotach daje kierunek wzroku.
  const gaze = new THREE.Object3D();
  gaze.position.set(0, SEG.neck + SEG.headRadius, 1);
  neckPivot.add(gaze);
  joints.gaze = gaze;

  root.updateMatrixWorld(true);

  const world = Object.fromEntries(
    Object.entries(joints).map(([k, o]) => [k, o.getWorldPosition(new THREE.Vector3())])
  );

  return { root, joints, world };
}

/**
 * Kierunki segmentów ciała wynikające z pozy, w układzie lokalnym postaci.
 * Retarget celuje w nie kośćmi modelu.
 */
export function segmentDirections(pose) {
  const { world } = buildRig(pose, { applyBodyOrientation: false });
  const dir = (from, to) => world[to].clone().sub(world[from]).normalize();

  const out = {
    spine: world.chest.clone().sub(world.hips).normalize(),
    neck: dir('neck', 'head'),
  };

  for (const side of ['left', 'right']) {
    out[`upperArm_${side}`] = dir(`shoulder_${side}`, `elbow_${side}`);
    out[`forearm_${side}`] = dir(`elbow_${side}`, `hand_${side}`);
    out[`thigh_${side}`] = dir(`hip_${side}`, `knee_${side}`);
    out[`shin_${side}`] = dir(`knee_${side}`, `foot_${side}`);
  }

  return out;
}
