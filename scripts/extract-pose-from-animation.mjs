// scripts/extract-pose-from-animation.mjs
//
// Wyciąga statyczny waypoint z wbudowanej animacji xbot.glb (Mixamo) i
// przelicza ją na nasz słownik kątów (joints.js), żeby dało się oprzeć nową
// pozę na czymś zmierzonym z modelu zamiast zgadywać stopnie z palca.
//
// Jednorazowe narzędzie deweloperskie, nie część runtime ani weryfikatora —
// uruchamiane ręcznie: `node scripts/extract-pose-from-animation.mjs idle 0 xbot-z-mixamo.glb`.
// Plik w public/models nie ma już animacji (od 2026-12-30); oryginał:
// `git show ac4f8a3:public/models/xbot.glb > xbot-z-mixamo.glb`.
//
// Jak to działa (patrz src/scene/retarget.js dla dowodu wzoru):
//   worldQuat(kość) == want[staw] == rig.quaternion[staw] * zero[staw]
// więc  rig.quaternion[staw] = worldQuat_z_animacji(kość) * zero[staw]^-1
//
// `zero[staw]` nie trzeba liczyć samemu (kalibracja w retarget.js jest
// prywatna) — wystarczy raz wywołać applyPoseToBones z pozą zerową i
// zmierzyć worldQuat: przy wszystkich kątach na zerze rig.quaternion[staw]
// jest tożsamością (poza wrist — patrz uwaga niżej), więc want == zero.
//
// Dalej: rig.quaternion[rodzic]^-1 * rig.quaternion[staw] daje LOKALNY
// obrot grupy stawów (to, co jointRotation w rig.js buduje z kątów), a ten
// dopasowujemy numerycznie do kątów tej samej funkcji — bez ręcznego
// wyprowadzania dekompozycji Eulera osobno dla każdej z 9 grup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import { JOINT_GROUPS } from '../src/poses/joints.js';
import { jointRotation } from '../src/scene/rig.js';
import {
  JOINT_BONES,
  boneOf,
  worldQuat,
  collectBones,
  applyPoseToBones,
} from '../src/scene/retarget.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MODEL = path.join(HERE, '..', 'public', 'models', 'xbot.glb');

const [, , clipName = 'idle', timeArg = '0', MODEL_PATH = DEFAULT_MODEL] = process.argv;
const wantTime = parseFloat(timeArg);

/* --- 1. GLB -> węzły + animacje + bufor binarny (bez GLTFLoadera, tak jak glb-skeleton.mjs) --- */

function loadGlb(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: to nie jest GLB.`);
  const jsonLength = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8'));
  let off = 20 + jsonLength;
  const binLength = buf.readUInt32LE(off);
  const bin = buf.subarray(off + 8, off + 8 + binLength);
  return { gltf, bin };
}

const COMPONENT_SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readAccessor(gltf, bin, index) {
  const acc = gltf.accessors[index];
  const view = gltf.bufferViews[acc.bufferView];
  const compSize = COMPONENT_SIZES[acc.componentType];
  const numComponents = TYPE_COUNTS[acc.type];
  const stride = view.byteStride || compSize * numComponents;
  const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Array(acc.count);
  for (let i = 0; i < acc.count; i++) {
    const o = base + i * stride;
    const row = new Array(numComponents);
    for (let c = 0; c < numComponents; c++) {
      row[c] = bin.readFloatLE(o + c * compSize); // wszystkie kanały animacji tego modelu to FLOAT (5126)
    }
    out[i] = row;
  }
  return out;
}

function sampleChannel(gltf, bin, sampler, t) {
  const input = readAccessor(gltf, bin, sampler.input).map((r) => r[0]);
  const output = readAccessor(gltf, bin, sampler.output);
  if (t <= input[0]) return output[0];
  if (t >= input[input.length - 1]) return output[input.length - 1];
  let i = 0;
  while (i < input.length - 1 && input[i + 1] < t) i++;
  const t0 = input[i];
  const t1 = input[i + 1];
  const f = (t - t0) / (t1 - t0 || 1);
  const a = output[i];
  const b = output[i + 1];
  return a.map((v, k) => v + (b[k] - v) * f);
}

const { gltf, bin } = loadGlb(MODEL_PATH);

const objects = gltf.nodes.map((n) => {
  const o = new THREE.Object3D();
  o.name = THREE.PropertyBinding.sanitizeNodeName(n.name ?? '');
  if (n.translation) o.position.fromArray(n.translation);
  if (n.rotation) o.quaternion.fromArray(n.rotation);
  if (n.scale) o.scale.fromArray(n.scale);
  return o;
});
gltf.nodes.forEach((n, i) => {
  for (const c of n.children ?? []) objects[i].add(objects[c]);
});
const scene = new THREE.Object3D();
objects.forEach((o) => {
  if (!o.parent) scene.add(o);
});

/* --- 2. Kości i kalibracja retargetu (poza z wszystkimi kątami na zerze) --- */

const bones = collectBones(scene);
// Wywołanie z pozą zerową kalibruje retarget (na BIEŻĄCYCH, spoczynkowych
// kwaternionach — kluczowe, żeby to zrobić PRZED nałożeniem animacji) i przy
// okazji ustawia kości tak, że worldQuat(kość) == zero[staw] (patrz nagłówek
// pliku). Wyjątek: wrist ma `neutral`, więc jego "zero" jest tu zanieczyszczone
// tym przesunięciem — nie wyciągamy wrist tym narzędziem, patrz niżej.
applyPoseToBones(bones, { body: { pitch: 0, yaw: 0, roll: 0 }, joints: {} });
const ZERO = {};
for (const name of Object.keys(JOINT_BONES)) {
  const bone = boneOf(bones, JOINT_BONES[name]);
  if (bone) ZERO[name] = worldQuat(bone).clone();
}

/* --- 3. Nałożenie wybranego waypointu animacji na węzły --- */

if (!gltf.animations) {
  console.error(`${MODEL_PATH}: plik bez animacji, podaj oryginał z Mixamo (skąd go wziąć: nagłówek skryptu).`);
  process.exit(1);
}
const anim = gltf.animations.find((a) => a.name === clipName);
if (!anim) {
  console.error(`Nie ma animacji "${clipName}". Dostępne: ${gltf.animations.map((a) => a.name).join(', ')}`);
  process.exit(1);
}
for (const ch of anim.channels) {
  if (ch.target.path !== 'rotation') continue; // pozycję/skalę węzłów pomijamy — interesuje nas tylko kształt pozy
  const sampler = anim.samplers[ch.sampler];
  const q = sampleChannel(gltf, bin, sampler, wantTime);
  objects[ch.target.node].quaternion.set(q[0], q[1], q[2], q[3]);
}

/* --- 4. Docelowy lokalny obrót każdej grupy stawów, z animacji --- */

const GROUP_OF = {
  pelvis: 'pelvis',
  spineA: 'spineLower',
  spineB: 'spineMid',
  spineC: 'spineUpper',
  neck: 'head', // weight 0.5 razem z head — patrz dzielenie niżej
  head: 'head',
  clavicle_left: 'clavicle',
  clavicle_right: 'clavicle',
  shoulder_left: 'shoulder',
  shoulder_right: 'shoulder',
  elbow_left: 'elbow',
  elbow_right: 'elbow',
  hip_left: 'hip',
  hip_right: 'hip',
  knee_left: 'knee',
  knee_right: 'knee',
  ankle_left: 'ankle',
  ankle_right: 'ankle',
};

const worldNow = {};
for (const name of Object.keys(JOINT_BONES)) {
  const bone = boneOf(bones, JOINT_BONES[name]);
  worldNow[name] = bone ? worldQuat(bone) : null;
}

const rigQuat = {}; // rig.quaternion[staw], odtworzone z animacji
for (const name of Object.keys(JOINT_BONES)) {
  if (!worldNow[name] || !ZERO[name]) continue;
  rigQuat[name] = worldNow[name].clone().multiply(ZERO[name].clone().invert());
}

/* --- 5. Numeryczne dopasowanie kątów grupy do lokalnego obrotu --- */

function buildQuat(group, angles, side) {
  const out = new THREE.Quaternion();
  jointRotation(group, angles, 1, side, out);
  return out;
}

function angleNames(group) {
  return JOINT_GROUPS[group].rot.map(([a]) => a);
}

/** Dopasowanie zachłanną koordynatową optymalizacją, coarse->fine. */
function fitAngles(group, target, side) {
  const names = angleNames(group);
  let best = Object.fromEntries(names.map((n) => [n, 0]));
  let bestErr = buildQuat(group, best, side).angleTo(target);

  const tryStep = (step) => {
    let improved = true;
    while (improved) {
      improved = false;
      for (const n of names) {
        for (const d of [step, -step]) {
          const cand = { ...best, [n]: best[n] + d };
          const err = buildQuat(group, cand, side).angleTo(target);
          if (err < bestErr - 1e-9) {
            best = cand;
            bestErr = err;
            improved = true;
          }
        }
      }
    }
  };

  // Kilka losowych startów po grubym kroku, bo dla 3-parametrowych grup
  // zachłanny spadek od zera czasem utyka w lokalnym minimum.
  for (let restart = 0; restart < 6; restart++) {
    if (restart > 0) {
      best = Object.fromEntries(names.map((n) => [n, (Math.random() - 0.5) * 180]));
      bestErr = buildQuat(group, best, side).angleTo(target);
    }
    for (const step of [30, 10, 3, 1, 0.3, 0.1]) tryStep(step);
    if (bestErr < THREE.MathUtils.degToRad(0.5)) break;
  }
  return { angles: best, errDeg: THREE.MathUtils.radToDeg(bestErr) };
}

/* --- 6. Dla każdej grupy: dopasuj z lewej strony (prawa to lustro, nie liczymy osobno) --- */

function roundAngles(a) {
  return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, Math.round(v)]));
}

const RESULT = {};
const REPORT = [];

for (const [jointName, group] of Object.entries(GROUP_OF)) {
  if (jointName.endsWith('_right')) continue;
  const q = rigQuat[jointName];
  if (!q) continue;

  const { angles, errDeg } = fitAngles(group, q, 'left');

  if (!(group in RESULT)) RESULT[group] = {};
  for (const [k, v] of Object.entries(angles)) {
    // neck+head dzielą grupę `head` wagą 0.5 (joints.js) — dopasowany kąt na
    // KAŻDYM z dwu stawów jest już przeskalowany wagą, więc do prawdziwej
    // wartości suwaka trzeba go podwoić; neck i head uśredniamy, nie bierzemy
    // jednego, żeby zniwelować szum dopasowania.
    const trueValue = group === 'head' ? v * 2 : v;
    RESULT[group][k] = (RESULT[group][k] ?? 0) + trueValue / (group === 'head' ? 2 : 1);
  }
  REPORT.push(`${jointName} (${group}): ${JSON.stringify(roundAngles(angles))} — błąd ${errDeg.toFixed(2)}°`);
}

for (const g of Object.keys(RESULT)) {
  for (const k of Object.keys(RESULT[g])) RESULT[g][k] = Math.round(RESULT[g][k]);
}

console.log(`--- ${clipName} @ t=${wantTime}s ---`);
console.log(REPORT.join('\n'));
console.log('\njoints:', JSON.stringify(RESULT, null, 2));
