/**
 * Kontrola pozycji bez przeglądarki.
 *
 * Odtwarza hierarchię stawów z FlyerProxy.jsx w czystym three i sprawdza, gdzie
 * naprawdę lądują stawy w świecie. Łapie rzeczy, których build nie złapie:
 * flyera patrzącego w siatkę, kończyny wychodzące poza szybę, pomylony znak
 * przy obrocie.
 *
 * Uruchomienie: npm run verify
 */
import * as THREE from 'three';
import { POSES } from '../src/poses/index.js';
import { resolvePose, deg } from '../src/poses/schema.js';
import { CHAMBER, FLIGHT_ALTITUDE } from '../src/scene/dimensions.js';
import { SEG } from '../src/scene/segments.js';

/** Buduje szkielet i zwraca pozycje kluczowych stawów w świecie. */
function skeleton(pose) {
  const sides = [
    ['left', resolvePose(pose, 'left'), 1],
    ['right', resolvePose(pose, 'right'), -1],
  ];
  const { spine, neck } = sides[0][1]; // tors jest wspólny
  const marks = {};

  const root = new THREE.Object3D();
  root.position.y = FLIGHT_ALTITUDE;
  root.rotation.set(deg(pose.body.pitch), deg(pose.body.yaw), deg(pose.body.roll));
  marks.hips = root;

  for (const [side, j, sign] of sides) {
    const hip = new THREE.Object3D();
    hip.position.x = sign * SEG.hipSpan;
    root.add(hip);

    const thigh = new THREE.Object3D();
    thigh.rotation.set(deg(j.hip.extend), 0, sign * deg(j.hip.spread));
    hip.add(thigh);

    const knee = new THREE.Object3D();
    knee.position.y = -SEG.thigh;
    thigh.add(knee);
    marks[`knee_${side}`] = knee;

    const shin = new THREE.Object3D();
    shin.rotation.x = deg(j.knee.bend);
    knee.add(shin);

    const ankle = new THREE.Object3D();
    ankle.position.y = -SEG.shin;
    shin.add(ankle);
    marks[`foot_${side}`] = ankle;
  }

  const spinePivot = new THREE.Object3D();
  spinePivot.rotation.x = -deg(spine.arch);
  root.add(spinePivot);

  for (const [side, j, sign] of sides) {
    const shoulder = new THREE.Object3D();
    shoulder.position.set(sign * SEG.shoulderSpan, SEG.torso * 0.92, 0);
    spinePivot.add(shoulder);
    marks[`shoulder_${side}`] = shoulder;

    const arm = new THREE.Object3D();
    arm.rotation.set(-deg(j.shoulder.forward), 0, sign * deg(j.shoulder.abduct));
    shoulder.add(arm);

    const elbow = new THREE.Object3D();
    elbow.position.y = -SEG.upperArm;
    arm.add(elbow);
    marks[`elbow_${side}`] = elbow;

    const forearm = new THREE.Object3D();
    forearm.rotation.x = -deg(j.elbow.bend);
    elbow.add(forearm);

    const hand = new THREE.Object3D();
    hand.position.y = -SEG.forearm;
    forearm.add(hand);
    marks[`hand_${side}`] = hand;
  }

  const neckPivot = new THREE.Object3D();
  neckPivot.position.y = SEG.torso;
  neckPivot.rotation.x = -deg(neck.pitch);
  spinePivot.add(neckPivot);

  const head = new THREE.Object3D();
  head.position.y = SEG.neck + SEG.headRadius;
  neckPivot.add(head);
  marks.head = head;

  // Punkt metr przed twarzą — daje kierunek wzroku po wszystkich obrotach.
  const gaze = new THREE.Object3D();
  gaze.position.set(0, SEG.neck + SEG.headRadius, 1);
  neckPivot.add(gaze);
  marks._gaze = gaze;

  root.updateMatrixWorld(true);

  return Object.fromEntries(
    Object.entries(marks).map(([k, o]) => [k, o.getWorldPosition(new THREE.Vector3())])
  );
}

/** Reguły wspólne dla każdej pozycji plus reguły zależne od orientacji. */
function checksFor(pose, p, { maxRadius, minY, span, gaze }) {
  const rules = [
    ['mieści się w komorze', maxRadius < CHAMBER.radius],
    ['nie przebija siatki', minY > 0],
  ];

  if (pose.category === 'belly' || pose.category === 'back') {
    rules.push(
      ['ciało poziomo', span < 0.9],
      ['głowa wysunięta przed biodra', Math.abs(p.head.z - p.hips.z) > 0.3],
      // Łuk: biodra najniżej, głowa i stopy oba w górze, mniej więcej
      // symetrycznie. To definicja arch, nie "stopy za wysoko".
      ['łuk: biodra niżej niż głowa i stopy',
        p.hips.y < p.head.y && p.hips.y < p.foot_left.y],
      ['łuk symetryczny', Math.abs(p.head.y - p.foot_left.y) < 0.2],
      ['ręce szeroko', Math.abs(p.hand_left.x) > 0.35],
      // Cue mówi "patrzysz przed siebie, nie w siatkę".
      ['wzrok w przód, nie w siatkę', gaze.y > -0.3 && Math.abs(gaze.z) > 0.6]
    );
  }

  if (pose.category === 'sit' || pose.category === 'head-down') {
    rules.push(
      ['postać pionowo', span > 1.0],
      ['dłonie w polu widzenia', p.hand_left.z > p.hips.z - 0.1]
    );
  }

  if (pose.category === 'sit') rules.push(['głowa najwyżej', p.head.y > p.foot_left.y]);
  if (pose.category === 'head-down') rules.push(['głowa najniżej', p.head.y < p.foot_left.y]);

  return rules;
}

let failed = 0;

for (const pose of POSES) {
  const p = skeleton(pose);
  const joints = Object.entries(p).filter(([k]) => !k.startsWith('_'));
  const ys = joints.map(([, v]) => v.y);
  const stats = {
    maxRadius: Math.max(...joints.map(([, v]) => Math.hypot(v.x, v.z))),
    minY: Math.min(...ys),
    span: Math.max(...ys) - Math.min(...ys),
    gaze: p._gaze.clone().sub(p.head).normalize(),
  };

  console.log(`\n${pose.name}  [${pose.category}]`);
  console.log(
    `  promień ${stats.maxRadius.toFixed(2)}/${CHAMBER.radius} m` +
      ` · rozpiętość pionowa ${stats.span.toFixed(2)} m` +
      ` · wzrok y=${stats.gaze.y.toFixed(2)} z=${stats.gaze.z.toFixed(2)}`
  );

  for (const [name, pass] of checksFor(pose, p, stats)) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

console.log(failed ? `\n${failed} niezgodności.` : '\nWszystkie pozycje przechodzą.');
process.exit(failed ? 1 : 0);
