/**
 * Kontrola pozycji bez przeglądarki.
 *
 * Dwie warstwy:
 *  1. Szkielet referencyjny z rig.js — czy poza w ogóle opisuje to, co ma.
 *     Łapie flyera patrzącego w siatkę, kończyny poza szybą, pomylony znak
 *     przy obrocie.
 *  2. Retarget na prawdziwy szkielet Mixamo z public/models/xbot.glb — czy
 *     model przyjmuje dokładnie tę pozę, którą opisuje rekord.
 *
 * Uruchomienie: npm run verify
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import * as THREE from 'three';
import { POSES } from '../src/poses/index.js';
import { buildRig, segmentDirections } from '../src/scene/rig.js';
import { applyPoseToBones, BONE_CHAIN } from '../src/scene/retarget.js';
import { CHAMBER, FLIGHT_ALTITUDE } from '../src/scene/dimensions.js';
import { windIdle } from '../src/scene/windIdle.js';
import { loadSkeletonFromGlb } from './glb-skeleton.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODEL_PATH = path.join(HERE, '..', 'public', 'models', 'xbot.glb');

/** Reguły wspólne plus zależne od orientacji ciała. */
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

/** Największy błąd kątowy między pozą a modelem, w stopniach. */
function retargetError(bones, pose) {
  applyPoseToBones(bones, pose);
  bones['mixamorig:Hips'].updateMatrixWorld(true);

  const wanted = segmentDirections(pose);
  const at = (n) => bones[n].getWorldPosition(new THREE.Vector3());
  let worst = 0;
  let worstSegment = null;

  for (const [segment, boneName, childName] of BONE_CHAIN) {
    if (!bones[boneName] || !bones[childName]) continue;
    const got = at(childName).sub(at(boneName)).normalize();
    const err = THREE.MathUtils.radToDeg(got.angleTo(wanted[segment]));
    if (err > worst) {
      worst = err;
      worstSegment = segment;
    }
  }
  return { worst, worstSegment };
}

/**
 * Ruch w wietrze przez 60 s, co 1/12 s: czy postać zostaje w komorze i nad
 * siatką. Drgania nakładają się na pozę, więc mogą wypchnąć kończynę poza
 * szybę przy amplitudzie, która na oko wygląda niewinnie.
 */
function windIdleExtremes(pose, amount) {
  let maxRadius = 0;
  let minY = Infinity;

  for (let t = 0; t < 60; t += 1 / 12) {
    const { pose: animated, offset } = windIdle(pose, t, amount);
    const { world } = buildRig(animated);
    for (const [name, v] of Object.entries(world)) {
      if (name === 'gaze') continue;
      maxRadius = Math.max(maxRadius, Math.hypot(v.x + offset[0], v.z + offset[2]));
      minY = Math.min(minY, v.y + FLIGHT_ALTITUDE + offset[1]);
    }
  }
  return { maxRadius, minY };
}

let failed = 0;

const hasModel = fs.existsSync(MODEL_PATH);
const model = hasModel ? loadSkeletonFromGlb(MODEL_PATH) : null;
if (!hasModel) {
  console.log('Uwaga: brak public/models/xbot.glb — pomijam kontrolę retargetu.');
}

for (const pose of POSES) {
  const { world } = buildRig(pose);
  // Szkielet referencyjny ma biodra w origin; scena stawia go na wysokości lotu.
  for (const v of Object.values(world)) v.y += FLIGHT_ALTITUDE;

  const joints = Object.entries(world).filter(([k]) => k !== 'gaze' && k !== 'chest');
  const ys = joints.map(([, v]) => v.y);
  const stats = {
    maxRadius: Math.max(...joints.map(([, v]) => Math.hypot(v.x, v.z))),
    minY: Math.min(...ys),
    span: Math.max(...ys) - Math.min(...ys),
    gaze: world.gaze.clone().sub(world.head).normalize(),
  };

  console.log(`\n${pose.name}  [${pose.category}]`);
  console.log(
    `  promień ${stats.maxRadius.toFixed(2)}/${CHAMBER.radius} m` +
      ` · rozpiętość pionowa ${stats.span.toFixed(2)} m` +
      ` · wzrok y=${stats.gaze.y.toFixed(2)} z=${stats.gaze.z.toFixed(2)}`
  );

  const rules = checksFor(pose, world, stats);

  // Suwak ruchu sięga 200%, więc sprawdzamy najgorszy dopuszczalny przypadek.
  const wind = windIdleExtremes(pose, 2);
  rules.push(
    [`ruch nie wypycha poza szybę (max ${wind.maxRadius.toFixed(2)} m)`,
      wind.maxRadius < CHAMBER.radius],
    [`ruch nie wpycha w siatkę (min ${wind.minY.toFixed(2)} m)`, wind.minY > 0]
  );

  if (model) {
    const { worst, worstSegment } = retargetError(model.byName, pose);
    rules.push([
      `model trzyma pozę (najgorszy segment ${worstSegment}: ${worst.toFixed(2)} st.)`,
      worst < 0.5,
    ]);
  }

  for (const [name, pass] of rules) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

console.log(failed ? `\n${failed} niezgodności.` : '\nWszystkie pozycje przechodzą.');
process.exit(failed ? 1 : 0);
