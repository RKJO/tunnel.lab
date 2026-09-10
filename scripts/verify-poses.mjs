/**
 * Kontrola pozycji bez przeglądarki.
 *
 * Headless Chromium w tym środowisku nie startuje, więc screenshotów nie ma.
 * Zamiast oglądać, mierzymy. Cztery warstwy:
 *
 *  1. GEOMETRIA — czy poza opisuje to, co ma. Łapie flyera patrzącego w siatkę,
 *     kończyny poza szybą, pomylony znak przy obrocie.
 *  2. DŹWIGNIA SUWAKÓW — czy każdą częścią ciała da się faktycznie ruszyć.
 *     To jest test, który złapałby zgłoszenie "suwaki nic nie dają": stary
 *     układ kątów dawał przy pozycji belly 0,9 st. odpowiedzi na pełny zakres
 *     suwaka "Ramiona w przód".
 *  3. POKRYCIE — ile kości modelu w ogóle jest sterowanych.
 *  4. RETARGET — czy prawdziwy szkielet Mixamo przyjmuje dokładnie tę pozę.
 *
 * Uruchomienie: npm run verify
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import * as THREE from 'three';
import { POSES } from '../src/poses/index.js';
import { buildRig, gazeDirection, poseExtent } from '../src/scene/rig.js';
import {
  applyPoseToBones,
  collectBones,
  boneOf,
  JOINT_BONES,
  worldQuat,
  modelSegments,
} from '../src/scene/retarget.js';
import { HANDLES, HANDLE_NODES, handleBones } from '../src/scene/handles.js';
import { TUNABLE, setAngle, applyOverrides, readAngle } from '../src/poses/tunable.js';
import { aimJoint, chainFor } from '../src/scene/aim.js';
import { JOINT_GROUPS, JOINTS } from '../src/poses/joints.js';
import {
  CHAMBER,
  DOOR,
  COMPETITION,
  FLIGHT_ALTITUDE,
  FLYER_REACH_H,
  FLYER_REACH_DOWN,
  FLIGHT_CEILING,
} from '../src/scene/dimensions.js';
import {
  defineClip,
  emptyClip,
  clipCurve,
  clipDuration,
  positionAt,
  sampleClip,
  moveKey,
  setKeyFacing,
  setKeyPose,
  clampToChamber,
  flightLimit,
  FLIGHT_LIMIT,
} from '../src/anim/clip.js';
import { PATTERNS } from '../src/anim/patterns.js';
import { windIdle } from '../src/scene/windIdle.js';
import { loadSkeletonFromGlb } from './glb-skeleton.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODEL_PATH = path.join(HERE, '..', 'public', 'models', 'xbot.glb');

/** Minimalna sensowna odpowiedź: 5 st. ruchu na 20 st. wychylenia suwaka. */
const LEVERAGE_KICK = 20;
const LEVERAGE_MIN = 5;

let failed = 0;
const notes = [];

/* --- 1. Geometria --- */

function checksFor(pose, p, { maxRadius, minY, span, gaze }) {
  const rules = [
    ['mieści się w komorze', maxRadius < CHAMBER.radius],
    ['nie przebija siatki', minY > 0],
  ];

  if (pose.category === 'belly' || pose.category === 'back') {
    rules.push(
      ['ciało poziomo', span < 0.9],
      ['głowa wysunięta przed biodra', Math.abs(p.head.z - p.hips.z) > 0.3],
      ['ręce szeroko', Math.abs(p.hand_left.x) > 0.35]
    );
  }

  // Biodra najniżej, czyli najbliżej wiatru — to warunek stabilności i dotyczy
  // TAK SAMO belly jak back. Arch i dish różnią się tym, które mięśnie to
  // robią (wyprost kontra zgięcie), a nie tym, który punkt jest najniżej.
  if (pose.category === 'belly' || pose.category === 'back') {
    rules.push([
      'biodra najniżej — najbliżej wiatru',
      p.hips.y < p.spineC.y && p.hips.y < p.knee_left.y,
    ]);
  }

  if (pose.category === 'belly') {
    rules.push(
      ['łuk symetryczny', Math.abs(p.head.y - p.foot_left.y) < 0.2],
      // Cue mówi "patrzysz przed siebie, nie w siatkę".
      ['wzrok w przód, nie w siatkę', gaze.y > -0.3 && Math.abs(gaze.z) > 0.6]
    );
  }

  if (pose.category === 'back') {
    // Na plecach twarz jest skierowana w górę, przeciwnie do wiatru.
    rules.push(['twarz od wiatru, nie w siatkę', gaze.y > 0.3]);
  }

  if (pose.category === 'sit' || pose.category === 'head-down') {
    rules.push(['postać pionowo', span > 1.0]);
    // "Dłonie w polu widzenia" to cue z pozycji pionowych. W belly i back ręce
    // są z boku i nie muszą być w stożku wzroku — tam liczy się "ręce szeroko".
    const toHand = p.hand_left.clone().sub(p.hips).normalize();
    rules.push(['dłonie w polu widzenia', toHand.dot(gaze) > -0.1]);
  }

  if (pose.category === 'sit') {
    rules.push(
      ['głowa najwyżej', p.head.y > p.foot_left.y],
      ['kolana rozstawione szerzej niż biodra', Math.abs(p.knee_left.x) > Math.abs(p.hip_left.x)]
    );
  }
  if (pose.category === 'head-down') {
    rules.push(
      ['głowa najniżej', p.head.y < p.foot_left.y],
      ['nogi wyprostowane',
        Math.abs(p.knee_left.y - (p.hip_left.y + p.ankle_left.y) / 2) < 0.1]
    );
  }

  return rules;
}

/* --- 2. Dźwignia suwaków --- */

/** Największa zmiana obrotu któregokolwiek stawu, w stopniach. */
function response(pose, control, kick) {
  const before = buildRig(pose, { applyBodyOrientation: true });
  const value = readAngle(pose, control, 'left');
  const target = Math.min(control.max, Math.max(control.min, value + kick));
  if (Math.abs(target - value) < 1) return null; // suwak na końcu zakresu

  const moved = applyOverrides(pose, setAngle({}, control, null, target));
  const after = buildRig(moved, { applyBodyOrientation: true });

  let worst = 0;
  for (const name of Object.keys(before.quaternion)) {
    const d = THREE.MathUtils.radToDeg(before.quaternion[name].angleTo(after.quaternion[name]));
    if (d > worst) worst = d;
  }
  return worst;
}

/**
 * Każdą częścią ciała musi dać się ruszyć. Pojedynczy kąt bywa słaby przy
 * konkretnym ustawieniu (rozstaw nóg nic nie da, gdy nogi są wyprostowane
 * w przód — wtedy robi to skręt) i to jest w porządku. Nie jest w porządku,
 * gdy CAŁA grupa nie odpowiada.
 */
function leverageCheck(pose) {
  const byGroup = new Map();
  const weak = [];

  for (const control of TUNABLE) {
    const got = response(pose, control, LEVERAGE_KICK) ?? response(pose, control, -LEVERAGE_KICK);
    if (got === null) continue;

    const key = control.group ?? 'body';
    byGroup.set(key, Math.max(byGroup.get(key) ?? 0, got));
    if (got < LEVERAGE_MIN) weak.push(`${control.label} ${got.toFixed(1)} st.`);
  }

  const dead = [...byGroup.entries()].filter(([, best]) => best < LEVERAGE_MIN);
  if (weak.length) notes.push(`  ${pose.name}: słaba dźwignia — ${weak.join(', ')}`);

  return [`każda część ciała reaguje na suwaki (${byGroup.size} grup)`, dead.length === 0];
}

/* --- 3. Symetria --- */

function symmetryCheck(pose) {
  const rig = buildRig(pose, { applyBodyOrientation: false });
  const symmetric = !pose.joints?.left && !pose.joints?.right;
  if (!symmetric) return null;

  let worst = 0;
  for (const name of Object.keys(rig.position)) {
    if (!name.endsWith('_left')) continue;
    const l = rig.position[name];
    const r = rig.position[name.replace(/_left$/, '_right')];
    if (!r) continue;
    worst = Math.max(worst, Math.abs(l.x + r.x), Math.abs(l.y - r.y), Math.abs(l.z - r.z));
  }
  return [`lewa i prawa strona są lustrzane (${(worst * 1000).toFixed(3)} mm)`, worst < 1e-9];
}

/** Nadpisanie jednej strony nie może ruszyć drugiej. */
function asymmetryCheck(pose) {
  const control = TUNABLE.find((c) => c.path === 'joints.elbow.bend');
  const bent = applyOverrides(pose, setAngle({}, control, 'left', 130));

  const base = buildRig(pose, { applyBodyOrientation: false });
  const after = buildRig(bent, { applyBodyOrientation: false });

  const leftMoved = base.position.hand_left.distanceTo(after.position.hand_left);
  const rightMoved = base.position.hand_right.distanceTo(after.position.hand_right);

  return [
    `strony niezależne (lewa ${leftMoved.toFixed(3)} m, prawa ${rightMoved.toFixed(3)} m)`,
    leftMoved > 0.05 && rightMoved < 1e-9,
  ];
}

/* --- 4. Chwytanie kończyny --- */

/**
 * Warunek na chwytanie w scenie: kierunek, w który przeciągasz kończynę, musi
 * dać się odtworzyć KĄTAMI — tymi samymi, które pokazują suwaki. Inaczej
 * chwytanie i suwaki byłyby dwiema równoległymi drogami sterowania pozą,
 * a poza nie dałaby się zapisać do pliku.
 *
 * Bierzemy bieżącą pozę, celujemy każdą kończyną w kilkanaście kierunków
 * wokół jej obecnego ustawienia i sprawdzamy, jak blisko dochodzi solver.
 */
const AIM_CASES = [
  ['shoulder', 'shoulder_left', 'elbow_left', 'clavicle_left'],
  ['elbow', 'elbow_left', 'wrist_left', 'shoulder_left'],
  ['wrist', 'wrist_left', 'hand_left', 'elbow_left'],
  ['hip', 'hip_right', 'knee_right', 'pelvis'],
  ['knee', 'knee_right', 'ankle_right', 'hip_right'],
  ['ankle', 'ankle_right', 'foot_right', 'knee_right'],
  ['head', 'neck', 'headTop', 'spineC'],
  ['spine', 'spineA', 'neck', 'pelvis'],
];

function aimCheck(pose) {
  let worst = 0;
  let worstWhere = '—';
  let n = 0;

  // Powtarzalny generator — test ma dawać ten sam wynik przy każdym uruchomieniu.
  let seed = 20260908;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  const dirOf = (rig, jointName, tip, parent) =>
    rig.position[tip]
      .clone()
      .sub(rig.position[jointName])
      .applyQuaternion(rig.quaternion[parent].clone().invert())
      .normalize();

  for (const [group, jointName, tip, parent] of AIM_CASES) {
    const chain = chainFor(jointName);
    if (!chain) continue;

    const names = JOINT_GROUPS[group].rot.map(([angle]) => angle);
    const ranges = Object.fromEntries(
      TUNABLE.filter((c) => c.group === group).map((c) => [c.angle, [c.min, c.max]])
    );

    for (let i = 0; i < 24; i++) {
      // Cel budujemy z PRAWDZIWYCH kątów w zakresie suwaków, więc z definicji
      // jest osiągalny. Sprawdzamy dokładnie to, na czym zależy: cokolwiek da
      // się ustawić suwakiem, musi dać się ustawić chwytem.
      const truth = {};
      for (const a of names) {
        const [lo, hi] = ranges[a] ?? [-90, 90];
        truth[a] = lo + rnd() * (hi - lo);
      }
      const wanted = buildRig(applyOverrides(pose, { joints: { [group]: truth } }), {
        applyBodyOrientation: false,
      });
      const target = dirOf(wanted, jointName, tip, parent);

      const angles = aimJoint({
        group,
        angles: { ...(pose.joints?.[group] ?? {}) },
        jointName,
        chain,
        target,
      });
      const after = buildRig(applyOverrides(pose, { joints: { [group]: angles } }), {
        applyBodyOrientation: false,
      });

      const err = THREE.MathUtils.radToDeg(dirOf(after, jointName, tip, parent).angleTo(target));
      n++;
      if (err > worst) {
        worst = err;
        worstWhere = group;
      }
    }
  }

  return [
    `chwytanie odtwarza każde ustawienie suwaków (${n} prób, najgorzej ${worstWhere}: ${worst.toFixed(2)} st.)`,
    worst < 1,
  ];
}

/* --- 5. Uchwyty pozowania --- */

/** Staw celowany uchwytem, wraz z grupą kątów i rodzicem. */
const HANDLE_CASES = HANDLES.map(([aim, tip]) => {
  const joint = JOINTS.find((j) => j.name === aim);
  return { aim, tip, group: joint.group, parent: joint.parent ?? 'root' };
});

/**
 * Uchwyt ma siedzieć NA KOŚCI modelu i przeciągać TĘ kość.
 *
 * Bez przeglądarki nikt tego nie zobaczy, a rozjazd jest cichy. Uchwyty stały
 * na rigu referencyjnym, który ma inne proporcje niż model (tors o 6,8 cm
 * krótszy, podudzie o 3,1 cm dłuższe), więc kropka odjeżdżała od stawu o 7-13 cm
 * i nic tego nie zgłaszało.
 *
 * Sprawdzamy dwie rzeczy:
 *
 *  - POKRYCIE — każdy węzeł uchwytu ma kość w modelu. Po podmianie szkieletu
 *    brak kości ma krzyczeć, a nie po cichu cofać uchwyty na rig.
 *  - CHWYT NA MODELU — kierunek, w który przeciągasz, odtwarza się na KOŚCIACH.
 *    To jest ten sam test co `aimCheck`, tylko mierzony na modelu zamiast na
 *    rigu — i tylko taki złapałby, że dłoń modelu odpowiada 90 st. obok uchwytu
 *    nadgarstka, bo `PRIMARY_CHILD` nie zna końcówek i staw końcowy zostaje
 *    z obrotem spoczynkowym.
 */
function handleCheck(pose, model) {
  const { found, missing } = handleBones(model.bones);
  if (missing.length) {
    notes.push(`  ${pose.name}: brak kości pod uchwytami — ${missing.join(', ')}`);
    return [[`każdy uchwyt ma kość w modelu (0/${HANDLE_NODES.length})`, false]];
  }

  const segments = modelSegments(model.bones);

  /** Kierunek staw -> uchwyt zmierzony na kościach, w układzie rodzica stawu. */
  const dirOnModel = (c, rig) =>
    found[c.tip]
      .getWorldPosition(new THREE.Vector3())
      .sub(found[c.aim].getWorldPosition(new THREE.Vector3()))
      .applyQuaternion(rig.quaternion[c.parent].clone().invert())
      .normalize();

  let seed = 20260909;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  let worst = 0;
  let worstWhere = '—';
  let n = 0;

  for (const c of HANDLE_CASES) {
    const chain = chainFor(c.aim, c.tip);
    if (!chain) continue;

    // To samo podstawienie, które robi PoseHandles: ogniwa liczone na kościach.
    const links = chain.map((l) => (segments[l.from] ? { ...l, offset: segments[l.from] } : l));

    const names = JOINT_GROUPS[c.group].rot.map(([angle]) => angle);
    const ranges = Object.fromEntries(
      TUNABLE.filter((t) => t.group === c.group).map((t) => [t.angle, [t.min, t.max]])
    );

    for (let i = 0; i < 8; i++) {
      // Cel bierzemy z PRAWDZIWYCH wartości suwaków, więc z definicji jest
      // osiągalny — mierzymy solver, nie zakres.
      const truth = {};
      for (const angle of names) {
        const [lo, hi] = ranges[angle] ?? [-90, 90];
        truth[angle] = lo + rnd() * (hi - lo);
      }

      const wanted = applyOverrides(pose, { joints: { [c.group]: truth } });
      applyPoseToBones(model.bones, wanted);
      const target = dirOnModel(c, buildRig(wanted, { applyBodyOrientation: false }));

      const angles = aimJoint({
        group: c.group,
        angles: { ...(pose.joints?.[c.group] ?? {}) },
        jointName: c.aim,
        chain: links,
        target,
      });

      const aimed = applyOverrides(pose, { joints: { [c.group]: angles } });
      applyPoseToBones(model.bones, aimed);
      const got = dirOnModel(c, buildRig(aimed, { applyBodyOrientation: false }));

      n++;
      const err = THREE.MathUtils.radToDeg(got.angleTo(target));
      if (err > worst) {
        worst = err;
        worstWhere = `${c.aim}->${c.tip}`;
      }
    }
  }

  return [
    [`każdy uchwyt ma kość w modelu (${HANDLE_NODES.length}/${HANDLE_NODES.length})`, true],
    [
      `chwyt przeciąga kość modelu (${n} prób, najgorzej ${worstWhere}: ${worst.toFixed(2)} st.)`,
      worst < 1,
    ],
  ];
}

/* --- 6. Ruch w wietrze --- */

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
    const { position } = buildRig(animated);
    for (const [name, v] of Object.entries(position)) {
      if (name === 'gaze' || name === 'root') continue;
      maxRadius = Math.max(maxRadius, Math.hypot(v.x + offset[0], v.z + offset[2]));
      minY = Math.min(minY, v.y + FLIGHT_ALTITUDE + offset[1]);
    }
  }
  return { maxRadius, minY };
}

/* --- Przebieg --- */

const hasModel = fs.existsSync(MODEL_PATH);
const model = hasModel ? loadSkeletonFromGlb(MODEL_PATH) : null;
if (model) model.bones = collectBones(model.scene);
if (!hasModel) {
  console.log('Uwaga: brak public/models/xbot.glb — pomijam kontrolę retargetu.');
}

// Poza zerowa jako odniesienie dla pokrycia kości.
const restQuat = {};
if (model) {
  applyPoseToBones(model.bones, { id: 'zero', category: 'belly', body: {}, joints: {} });
  for (const [joint, bone] of Object.entries(JOINT_BONES)) {
    const b = boneOf(model.bones, bone);
    if (b) restQuat[joint] = worldQuat(b).clone();
  }
}
const covered = new Set();

for (const pose of POSES) {
  const rig = buildRig(pose);
  const world = { ...rig.position };
  world.hips = world.pelvis;

  // Szkielet referencyjny ma biodra w origin; scena stawia go na wysokości lotu.
  const lifted = {};
  for (const [k, v] of Object.entries(world)) lifted[k] = v.clone().setY(v.y + FLIGHT_ALTITUDE);

  const points = Object.entries(lifted).filter(([k]) => k !== 'gaze' && k !== 'root');
  const ys = points.map(([, v]) => v.y);
  const stats = {
    maxRadius: Math.max(...points.map(([, v]) => Math.hypot(v.x, v.z))),
    minY: Math.min(...ys),
    span: Math.max(...ys) - Math.min(...ys),
    gaze: gazeDirection(rig),
  };

  console.log(`\n${pose.name}  [${pose.category}]`);
  console.log(
    `  promień ${stats.maxRadius.toFixed(2)}/${CHAMBER.radius} m` +
      ` · rozpiętość pionowa ${stats.span.toFixed(2)} m` +
      ` · wzrok y=${stats.gaze.y.toFixed(2)} z=${stats.gaze.z.toFixed(2)}`
  );

  const rules = checksFor(pose, lifted, stats);

  const wind = windIdleExtremes(pose, 2);
  rules.push(
    [`ruch nie wypycha poza szybę (max ${wind.maxRadius.toFixed(2)} m)`,
      wind.maxRadius < CHAMBER.radius],
    [`ruch nie wpycha w siatkę (min ${wind.minY.toFixed(2)} m)`, wind.minY > 0]
  );

  rules.push(leverageCheck(pose));
  const sym = symmetryCheck(pose);
  if (sym) rules.push(sym);
  rules.push(asymmetryCheck(pose));
  rules.push(aimCheck(pose));

  if (model) {
    // Przed kontrolą retargetu, bo `handleCheck` pozuje model swoimi kątami.
    rules.push(...handleCheck(pose, model));

    const targets = applyPoseToBones(model.bones, pose);
    let worst = -1;
    let worstJoint = '—';
    for (const [joint, boneName] of Object.entries(JOINT_BONES)) {
      const bone = boneOf(model.bones, boneName);
      if (!bone || !targets[joint]) continue;
      const got = worldQuat(bone);
      const err = THREE.MathUtils.radToDeg(got.angleTo(targets[joint]));
      if (err > worst) {
        worst = err;
        worstJoint = joint;
      }
      if (restQuat[joint] && THREE.MathUtils.radToDeg(got.angleTo(restQuat[joint])) > 0.5) {
        covered.add(joint);
      }
    }
    rules.push([
      `model trzyma pozę (najgorszy staw ${worstJoint}: ${worst.toFixed(3)} st.)`,
      worst < 0.5,
    ]);
  }

  for (const [name, pass] of rules) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

/*
 * Nazwy kości: GLTFLoader przepuszcza je przez sanitizeNodeName, więc
 * `mixamorig:Hips` z pliku staje się w scenie `mixamorigHips`. Retarget szukał
 * po nazwie z pliku, nie trafiał w ANI JEDNĄ kość i po cichu pomijał każdy
 * staw — model stał w T-pozie, a ten weryfikator tego nie widział, bo czytał
 * surowy GLB. Test sprawdza obie konwencje i porównuje wynik.
 */
if (model) {
  console.log('\nNazwy kości po wczytaniu przez loader');

  const browser = loadSkeletonFromGlb(MODEL_PATH, { sanitizeNames: true });
  browser.bones = collectBones(browser.scene);

  const pose = POSES[0];
  const rawTargets = applyPoseToBones(model.bones, pose);
  const browserTargets = applyPoseToBones(browser.bones, pose);

  const hit = Object.keys(JOINT_BONES).filter((j) => boneOf(browser.bones, JOINT_BONES[j])).length;
  let worst = 0;
  for (const joint of Object.keys(JOINT_BONES)) {
    const bone = boneOf(browser.bones, JOINT_BONES[joint]);
    if (!bone || !browserTargets[joint]) continue;
    worst = Math.max(worst, THREE.MathUtils.radToDeg(worldQuat(bone).angleTo(browserTargets[joint])));
    if (rawTargets[joint]) {
      worst = Math.max(
        worst,
        THREE.MathUtils.radToDeg(browserTargets[joint].angleTo(rawTargets[joint]))
      );
    }
  }

  const nameRules = [
    [`wszystkie kości trafione po przemianowaniu (${hit}/${Object.keys(JOINT_BONES).length})`,
      hit === Object.keys(JOINT_BONES).length],
    [`ta sama poza przy obu konwencjach nazw (${worst.toFixed(3)} st.)`, worst < 0.5],
  ];
  for (const [name, pass] of nameRules) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

if (model) {
  const all = Object.keys(JOINT_BONES);
  const missing = all.filter((j) => !covered.has(j));
  console.log(`\nPokrycie kości: ${covered.size}/${all.length} stawów rusza się w katalogu`);
  if (missing.length) console.log(`  nieużywane: ${missing.join(', ')}`);
}

/*
 * Geometria komory kontra reguły FAI (Indoor Skydiving Dynamic 2026).
 *
 * Te liczby nie zależą od pozycji, więc sprawdzamy je raz. Sens: figury Dynamic
 * są definiowane WZGLĘDEM sidelines, Centreline i Ringu, a drzwi wyznaczają,
 * która sideline jest startowa — więc pomyłka w którejkolwiek z tych wartości
 * cicho przesuwa wszystkie trasy.
 */
{
  console.log('\nKomora kontra reguły zawodowe');

  const diameter = CHAMBER.radius * 2;
  const step = (Math.PI * 2) / CHAMBER.mullionCount;
  // Kątowa odległość środka drzwi od najbliższego słupka.
  const toMullion = Math.abs(((DOOR.angle + step / 2) % step) - step / 2);
  const doorHalf = Math.atan(DOOR.width / 2 / CHAMBER.radius);
  const clearance = (toMullion - doorHalf) * CHAMBER.radius;

  // Odległość kątowa dwóch kierunków, krótszą stroną.
  const between = (a, b) => {
    const diff = Math.abs(a - b) % (Math.PI * 2);
    return THREE.MathUtils.radToDeg(Math.min(diff, Math.PI * 2 - diff));
  };

  const [start, finish] = COMPETITION.sidelines;
  const lines = [...COMPETITION.sidelines.map((l) => l.angle), ...COMPETITION.centrelines];
  const nearestLine = Math.min(...lines.map((a) => between(a, DOOR.angle)));
  const doorHalfDeg = THREE.MathUtils.radToDeg(doorHalf);

  const { ring } = COMPETITION;
  const drawnOuter = 2 * (ring.radius + ring.tube);
  const drawnHole = 2 * (ring.radius - ring.tube);

  console.log(
    `   układ: drzwi ${THREE.MathUtils.radToDeg(DOOR.angle).toFixed(0)}° ·` +
      ` sidelines ${between(start.angle, finish.angle).toFixed(0)}° od siebie ·` +
      ` Centreline ${between(COMPETITION.centrelineAngle, start.angle).toFixed(0)}° od nich`
  );

  const rules = [
    [`średnica ${diameter.toFixed(3)} m >= minimum FAI 4,25 m (4.2.1)`, diameter >= 4.25],
    [
      `drzwi mieszczą się między słupkami (zapas ${(clearance * 100).toFixed(1)} cm z każdej strony)`,
      clearance > 0,
    ],
    [`Ring ${COMPETITION.ring.height.toFixed(2)} m nad siatką (4.2.3)`, COMPETITION.ring.height === 2],
    [
      `Ring ma średnicę ${(COMPETITION.ring.outerDiameter * 100).toFixed(0)} cm, w widełkach 15-18 cm`,
      COMPETITION.ring.outerDiameter >= 0.15 && COMPETITION.ring.outerDiameter <= 0.18,
    ],
    // Te dwie zastąpiły asercje o kątach między liniami. Tamte porównywały
    // wartości, które `dimensions.js` definiuje jedna przez drugą — były prawdą
    // z konstrukcji i nie mogły upaść. Poniższe mogą.
    [
      `Ring narysowany tak, jak zadeklarowany: zewn ${(drawnOuter * 100).toFixed(1)} cm,` +
        ` otwór ${(drawnHole * 100).toFixed(1)} cm`,
      Math.abs(drawnOuter - ring.outerDiameter) < 1e-9 && Math.abs(drawnHole - ring.hole) < 1e-9,
    ],
    [
      `żadna linia nie wypada w otworze drzwi (najbliższa ${nearestLine.toFixed(1)}°,` +
        ` półszerokość drzwi ${doorHalfDeg.toFixed(1)}°)`,
      nearestLine > doorHalfDeg,
    ],
  ];

  for (const [name, pass] of rules) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

/*
 * Tor lotu: geometria, zwrot ciała, pętla.
 *
 * Tego nie da się obejrzeć bez przeglądarki, więc mierzymy własności, od
 * których zależy, czy narysowana linia jest tym, co widać, i czy figura jest
 * tą, o którą prosiłeś. Każda asercja upada na konkretnej złej implementacji —
 * sprawdzone podstawieniem, nie założone.
 */
{
  console.log('\nTor lotu');

  /*
   * 1. Zadeklarowane zasięgi sylwetki zgadzają się ze zmierzonymi, OSOBNO
   *    w poziomie i w dół.
   *
   * Rozdzielenie osi nie jest kosmetyką: wspólna kula o promieniu najdalszego
   * punktu odbierała pozycjom pionowym 36 cm przy szybie, bo w head-down nogi
   * idą w dół, a nie na boki. Te dwie liczby są granicą zachowawczą, używaną
   * tam, gdzie pozycja nie jest znana.
   */
  let reachH = 0;
  let reachDown = 0;
  let reachWho = '';
  for (const pose of POSES) {
    const extent = poseExtent(pose);
    if (extent.horizontal > reachH) {
      reachH = extent.horizontal;
      reachWho = pose.id;
    }
    reachDown = Math.max(reachDown, extent.down);
  }

  /*
   * 2. Na granicy lotu sylwetka DOTYKA szyby i siatki, a nie przechodzi przez
   *    nie ani nie zatrzymuje się metr wcześniej.
   *
   * Sprawdzane na prawdziwej geometrii: biodra stawiane na krańcu dozwolonego
   * promienia, sylwetka obracana pełnym zakresem `heading`, i mierzona odległość
   * KAŻDEGO punktu rigu od osi komory. Przy okazji jest to test twierdzenia, na
   * którym stoi cały zacisk — że obrót wokół pionu nie zmienia odległości od tej
   * osi, więc zasięg poziomy wolno policzyć raz.
   */
  let touchGap = 0;
  let pierce = 0;
  let netGap = 0;
  let touchWho = '';
  for (const pose of POSES) {
    const bound = flightLimit(pose);
    const rig = buildRig(pose);
    const axis = new THREE.Vector3(0, 1, 0);

    // Zacisk daje JEDEN promień na wszystkie kierunki, więc z założenia jest
    // zachowawczy: przy żadnym obrocie nie wolno przebić szyby, a przy
    // najlepszym sylwetka ma jej dotknąć. Wymaganie dotknięcia przy KAŻDYM
    // obrocie byłoby błędem — nadgarstek bywa ustawiony stycznie, nie
    // promieniowo, i wtedy luz jest prawidłowy.
    let closest = Infinity;
    for (let h = 0; h < 360; h += 0.5) {
      const yaw = THREE.MathUtils.degToRad(h);
      let furthest = 0;
      for (const [name, v] of Object.entries(rig.position)) {
        if (name === 'gaze') continue;
        const p = v.clone().applyAxisAngle(axis, yaw);
        p.x += bound.radius;
        furthest = Math.max(furthest, Math.hypot(p.x, p.z));
      }
      pierce = Math.max(pierce, furthest - CHAMBER.radius);
      closest = Math.min(closest, CHAMBER.radius - furthest);
    }
    if (closest > touchGap) {
      touchGap = closest;
      touchWho = pose.id;
    }

    // Siatka jest tym samym pytaniem w pionie i tam kierunek nie ma znaczenia.
    let lowest = Infinity;
    for (const [name, v] of Object.entries(rig.position)) {
      if (name === 'gaze') continue;
      lowest = Math.min(lowest, v.y + bound.minY);
    }
    netGap = Math.max(netGap, Math.abs(lowest));
  }

  const line = defineClip({
    id: 'kontrola-prosta',
    keys: [
      { t: 0, at: { x: -1, y: 1.5, z: -0.6 } },
      { t: 1.5, at: { x: -0.2, y: 1.9, z: -0.12 } },
      { t: 2, at: { x: 0.5, y: 2.25, z: 0.3 } },
      { t: 4, at: { x: 1, y: 2.5, z: 0.6 } },
    ],
  });
  const carve = circleClip(12, 1.0, 'inface');

  // 2. Klatka wraca sobą — na klipie otwartym i na pętli.
  let recall = 0;
  for (const clip of [line, carve]) {
    for (const key of clip.keys) {
      const got = positionAt(clip, key.t);
      for (const axis of ['x', 'y', 'z']) {
        recall = Math.max(recall, Math.abs(got[axis] - key.at[axis]));
      }
    }
  }

  /*
   * 3. Pętla nie ma szwu.
   *
   * Pierwsza wersja tej asercji porównywała próbkę w `t = 0` z próbką w
   * `t = duration` — i była TAUTOLOGIĄ, bo czas w pętli zawija się modulo,
   * więc te dwie chwile są z definicji tą samą chwilą. Przeszła nawet wtedy,
   * gdy policzyłem przęsła jak dla klipu otwartego.
   *
   * Mierzymy więc ciągłość: krok między kolejnymi próbkami i skok kierunku
   * lotu, dookoła całej pętli razem z miejscem domknięcia. Zerwany szew widać
   * jako jeden krok dłuższy od reszty albo jako gwałtowny obrót.
   *
   * Ubocznie jest to pomiar RÓWNOMIERNOŚCI PRĘDKOŚCI: stosunek największego
   * kroku do średniego mówi, o ile carving pulsuje przy równych odstępach `t`.
   */
  const seamSamples = 240;
  const loopSteps = [];
  const loopDirs = [];
  for (let i = 0; i < seamSamples; i++) {
    const here = positionAt(carve, (i / seamSamples) * clipDuration(carve));
    const next = positionAt(carve, ((i + 1) / seamSamples) * clipDuration(carve));
    loopSteps.push(Math.hypot(next.x - here.x, next.y - here.y, next.z - here.z));
    loopDirs.push(sampleClip(carve, (i / seamSamples) * clipDuration(carve), POSES[0]).along);
  }
  const meanStep = loopSteps.reduce((a, b) => a + b, 0) / seamSamples;
  const stepRatio = Math.max(...loopSteps) / meanStep;
  let turnJump = 0;
  for (let i = 0; i < seamSamples; i++) {
    const a = loopDirs[i];
    const b = loopDirs[(i + 1) % seamSamples];
    turnJump = Math.max(turnJump, Math.acos(Math.min(1, a.x * b.x + a.z * b.z)));
  }
  const turnJumpDeg = THREE.MathUtils.radToDeg(turnJump);
  const evenTurn = 360 / seamSamples;

  notes.push(
    `   prędkość na carvingu pulsuje o ${((stepRatio - 1) * 100).toFixed(1)}% ` +
      `(parametr krzywej nie jest wprost długością łuku) — poniżej progu widoczności`
  );

  // 4. Zapieczony carving jest okręgiem. Ta asercja jest jednocześnie testem
  //    decyzji "Catmull-Rom centripetal, nie lerp": na interpolacji liniowej
  //    odchyłka przy 12 klatkach wynosi 34 mm, czyli trzykrotnie za dużo.
  const round = maxDeviation(carve, (p) => Math.abs(Math.hypot(p.x, p.z) - 1.0));

  // 5. Prosta jest prosta. Krzywa przez punkty współliniowe musi na nich
  //    zostać — inaczej zamówiony "lot na ukos" wychodzi łukiem. Kontrola
  //    negatywna: interpolacja biegunowa daje 0,59 m odchyłki.
  const straightClip = defineClip({
    id: 'kontrola-ukos',
    keys: [
      { t: 0, at: { x: -1, y: 1.2, z: -0.8 } },
      { t: 1, at: { x: -0.3, y: 1.62, z: -0.24 } },
      { t: 3, at: { x: 0.6, y: 2.16, z: 0.48 } },
      { t: 4, at: { x: 1, y: 2.4, z: 0.8 } },
    ],
  });
  const from = new THREE.Vector3(-1, 1.2, -0.8);
  const along = new THREE.Vector3(1, 2.4, 0.8).sub(from).normalize();
  const straight = maxDeviation(straightClip, (p) => {
    const d = p.clone().sub(from);
    return d.clone().sub(along.clone().multiplyScalar(d.dot(along))).length();
  });

  /*
   * 6. Zwrot ciała trafia w oś komory — WE WSZYSTKICH czterech kategoriach
   *    pozycji i po podmianie pozycji na tym samym torze.
   *
   * To jest ten przypadek, o który pytał użytkownik: "jeżeli zmienię pozycję
   * z head-down na belly, postać ma się obrócić do poprawnej pozycji". Kąt liczy
   * się z aktualnej pozy, więc podmiana pozycji musi go przeliczyć sama.
   *
   * Kierunek celujący odtwarzamy tu NIEZALEŻNIE od `facing.js` — z rigu, z
   * headingiem nałożonym jako obrót wokół pionu, czyli tak, jak zrobi to scena.
   * Inaczej asercja porównywałaby moduł sam ze sobą.
   */
  const outfaceClip = circleClip(12, 1.0, 'outface');
  let aimOff = 0;
  let aimWorst = '';
  for (const pose of POSES) {
    for (const [clip, want] of [[carve, 1], [outfaceClip, -1]]) {
      for (const key of clip.keys) {
        const { at, heading } = sampleClip(clip, key.t, pose);
        const rig = buildRig(pose);
        const axis = rig.position.head.clone().sub(rig.position.pelvis).normalize();
        const front = Math.hypot(axis.x, axis.z) >= 0.5 ? axis : gazeDirection(rig);
        const turned = front
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(heading));
        const dir = new THREE.Vector2(turned.x, turned.z).normalize();
        const toAxis = new THREE.Vector2(-at.x, -at.z).normalize();
        const off = Math.abs(dir.dot(toAxis) - want);
        if (off > aimOff) {
          aimOff = off;
          aimWorst = `${pose.id}/${clip.facing}`;
        }
      }
    }
  }

  // 7. Zwrot per klatka wygrywa z trybem klipu — na tym stoi "fragment lotu
  //    ma patrzeć do środka, reszta wzdłuż toru".
  const mixed = setKeyFacing(carve, [3, 4], 'outface');
  const perKey =
    sampleClip(mixed, mixed.keys[3].t, POSES[0]).heading ===
      sampleClip(outfaceClip, outfaceClip.keys[3].t, POSES[0]).heading &&
    sampleClip(mixed, mixed.keys[0].t, POSES[0]).heading ===
      sampleClip(carve, carve.keys[0].t, POSES[0]).heading;

  /*
   * 8. Zmiana zwrotu między klatkami jest PRZELICZANA, nie skokowa.
   *
   * Klatka niesie tryb, a nie kąt, więc przy jednolitym torze zwrot płynie sam.
   * Ale na granicy fragmentu — klatka "do środka", następna "do ściany" — bez
   * przejścia flyer obracał się o 180 stopni w jednej klatce animacji.
   *
   * Mierzymy największy skok zwrotu między kolejnymi próbkami. Odniesieniem
   * jest ten sam tor bez zmiany trybu: jeśli mieszany skacze jak jednolity
   * z grubsza, przejście działa.
   */
  const uniformFacing = carve;
  const mixedFacing = setKeyFacing(carve, [3, 4, 5], 'outface');
  /*
   * Gęsto, bo nieciągłość poznaje się po tym, że skok ROŚNIE przy gęstszym
   * próbkowaniu, a szybki obrót maleje. Przy 600 próbkach ta sama usterka
   * dawała 112 stopni i wyglądała jak "po prostu żwawy obrót"; dopiero 3000
   * pokazało 164 i zdradziło pik.
   */
  const headingStep = (clip) => {
    let worst = 0;
    let previous = null;
    for (let i = 0; i <= 3000; i++) {
      const h = sampleClip(clip, (i / 3000) * clipDuration(clip), POSES[0]).heading;
      if (previous !== null) worst = Math.max(worst, Math.abs(shortest(previous, h)));
      previous = h;
    }
    return worst;
  };
  const uniformStep = headingStep(uniformFacing);
  const mixedStep = headingStep(mixedFacing);

  /*
   * 9. Przejście belly -> back idzie WZDŁUŻ OSI CIAŁA, a nie przez sit-fly.
   *
   * To jest test decyzji o kwaternionach. Belly to `pitch +90`, back to
   * `pitch -90`; mieszanie tych liczb wprost przeprowadza postać przez zero,
   * czyli przez pozycję siedzącą — a to jest INNY ruch niż beczka, o którą
   * chodzi. Mierzymy dwie rzeczy: czy oś ciała nie staje pionowo w połowie
   * przejścia i czy obrót jest ciągły, bez przeskoku.
   */
  const byId = new Map(POSES.map((p) => [p.id, p]));
  const roll = setKeyPose(
    setKeyPose(circleClip(4, 0.8, 'inface'), 0, 'belly-neutral'),
    1,
    'back-neutral'
  );
  const rollPose = (key) => (key?.poseId ? byId.get(key.poseId) ?? null : null);

  // Oś ciała w układzie POSTACI — orientacja z próbki przenosi ją do świata.
  const localAxis = (pose) => {
    const local = buildRig(pose, { applyBodyOrientation: false });
    return local.position.head.clone().sub(local.position.pelvis).normalize();
  };

  /*
   * Odniesieniem są KOŃCE przejścia, nie poziom. Belly-neutral ma uniesioną
   * głowę, więc jego oś ciała stoi 20,5 stopnia nad poziomem sama z siebie —
   * porównywanie z poziomem karałoby za łuk pozycji, a nie za złą interpolację.
   * Przejście przez sit-fly postawiłoby oś pionowo, czyli na 90 stopniach.
   */
  let uprightWorst = 0;
  let rollJump = 0;
  let previousQuat = null;
  const rollSamples = 400;
  const rollEnds = [0, roll.keys[1].t].map((t) => {
    const shot = sampleClip(roll, t, POSES[0], { poseOf: rollPose });
    return Math.abs(localAxis(shot.pose).applyQuaternion(shot.orientation).y);
  });
  const uprightAllowed = Math.max(...rollEnds) + 0.15;

  for (let i = 0; i <= rollSamples; i++) {
    // Tylko przęsło 0 -> 1, czyli to, na którym zmienia się pozycja.
    const t = (i / rollSamples) * roll.keys[1].t;
    const shot = sampleClip(roll, t, POSES[0], { poseOf: rollPose });
    const axis = localAxis(shot.pose).applyQuaternion(shot.orientation);
    uprightWorst = Math.max(uprightWorst, Math.abs(axis.y));
    if (previousQuat) rollJump = Math.max(rollJump, previousQuat.angleTo(shot.orientation));
    previousQuat = shot.orientation.clone();
  }
  const rollJumpDeg = THREE.MathUtils.radToDeg(rollJump);

  // 10. Turn w miejscu: wszystkie klatki w jednym punkcie. Krzywa ma nie
  //    powstać, pozycja ma stać, a zwrot ma się kręcić.
  const spin = defineClip({
    id: 'kontrola-turn',
    closed: true,
    facing: 'fixed',
    keys: [0, 1, 2, 3].map((i) => ({
      t: i,
      at: { x: 0.4, y: FLIGHT_ALTITUDE, z: 0 },
      heading: i * 90,
    })),
  });
  let spinDrift = 0;
  const headings = [];
  for (let i = 0; i <= 40; i++) {
    const s = sampleClip(spin, (i / 40) * clipDuration(spin), POSES[0]);
    spinDrift = Math.max(spinDrift, Math.hypot(s.at.x - 0.4, s.at.z));
    headings.push(s.heading);
  }
  const spinTurns = clipCurve(spin) === null && spinDrift < 1e-9;
  // Zwrot ma iść w jedną stronę, bez zawracania — łapie slerp najkrótszą drogą
  // przez pół obrotu, czyli carving kręcący się w drugą stronę.
  const monotone = headings.every((h, i) => i === 0 || shortest(headings[i - 1], h) >= -1e-9);

  /*
   * 11. Domyślny klip — jedna klatka — da się próbkować.
   *
   * To jest stan, w którym aplikacja się URUCHAMIA, i stan, w którym powstają
   * pozycje statyczne. Wcześniej `sampleClip` rzucał na nim wyjątkiem, bo
   * szukał przęsła między klatkami; wyjątek w `useFrame` zabijał pętlę
   * renderowania i zamiast tunelu był czarny ekran. Weryfikator tego nie
   * łapał, bo testował wyłącznie klipy wieloklatkowe.
   */
  let staticBroke = '';
  for (const pose of [...POSES, null]) {
    for (const clip of [emptyClip(), defineClip({ id: 'jedna', keys: [{ t: 2, at: { x: 0.3, y: 1.8, z: -0.4 } }] })]) {
      for (const t of [-5, 0, 2, 99]) {
        try {
          const s = sampleClip(clip, t, pose);
          const q = s.orientation;
          const spinOk = Number.isFinite(q.x + q.y + q.z + q.w);
          if (!Number.isFinite(s.at.x) || !Number.isFinite(s.heading) || !spinOk) {
            staticBroke = staticBroke || `NaN w próbce (${pose?.id ?? 'bez pozy'}, t=${t})`;
          }
          if (Math.abs(s.at.x - clip.keys[0].at.x) > 1e-9) {
            staticBroke = staticBroke || `postać zjechała z jedynej klatki (t=${t})`;
          }
        } catch (e) {
          staticBroke = staticBroke || `${e.constructor.name}: ${e.message}`;
        }
      }
    }
  }

  // 12. Zacisk trzyma na dowolnym punkcie, nie tylko na wybranych.
  let escaped = 0;
  for (let i = 0; i < 500; i++) {
    const angle = (i / 500) * Math.PI * 2;
    const r = 1.2 + (i % 7);
    const at = clampToChamber({
      x: Math.cos(angle) * r,
      y: i % 2 ? -3 : 9,
      z: Math.sin(angle) * r,
    });
    if (
      Math.hypot(at.x, at.z) > FLIGHT_LIMIT.radius + 1e-9 ||
      at.y < FLIGHT_LIMIT.minY - 1e-9 ||
      at.y > FLIGHT_LIMIT.maxY + 1e-9
    ) {
      escaped++;
    }
  }

  /*
   * ZNANY SUFIT, nie asercja: zacisk pilnuje KLATEK, a krzywa między nimi
   * potrafi wyjść dalej. Zmierzone na ciasnym zawrocie przy samej szybie —
   * wybrzuszenie do 319 mm, czyli sylwetka przechodzi przez szybę, mimo że
   * wszystkie klatki są legalne. Na zygzaku po krańcach zacisku wybrzuszenie
   * wynosi 0 mm, więc ręczna edycja normalnie tego nie dotyka.
   *
   * Nie zaciskamy próbki krzywej, bo to po cichu wykrzywiałoby tor, którego
   * użytkownik nie prosił o wykrzywienie. Droga wyjścia, gdy to zacznie
   * przeszkadzać: pokolorować odcinki linii wychodzące poza strefę na czerwono.
   */
  const spike = defineClip({
    id: 'kontrola-zawrot',
    keys: [
      { t: 0, at: { x: FLIGHT_LIMIT.radius * 0.99, y: FLIGHT_ALTITUDE, z: 0 } },
      { t: 1, at: { x: FLIGHT_LIMIT.radius * 0.6, y: FLIGHT_ALTITUDE, z: 0.5 } },
      { t: 2, at: { x: FLIGHT_LIMIT.radius * 0.99, y: FLIGHT_ALTITUDE, z: 0.9 } },
      { t: 3, at: { x: 0, y: FLIGHT_ALTITUDE, z: 1.0 } },
    ],
  });
  const bulge = maxDeviation(spike, (p) =>
    Math.max(0, Math.hypot(p.x, p.z) - FLIGHT_LIMIT.radius)
  );
  notes.push(
    `   krzywa między klatkami wychodzi poza zacisk do ${(bulge * 1000).toFixed(0)} mm ` +
      `na ciasnym zawrocie przy szybie — klatki są zaciskane, tor nie`
  );

  // 10. Edycja jednej klatki nie rusza pozostałych ani klipu wyjściowego.
  const moved = moveKey(line, 1, { x: 0.4, y: 2.2, z: -0.4 });
  const others = line.keys.every(
    (k, i) =>
      i === 1 ||
      (k.at.x === moved.keys[i].at.x &&
        k.at.y === moved.keys[i].at.y &&
        k.at.z === moved.keys[i].at.z)
  );
  const sourceIntact = line.keys[1].at.x === -0.2;

  // 11. Zacisk łapie punkt spoza komory, i to na okręgu, nie na kwadracie.
  const clamped = clampToChamber({ x: 9, y: 99, z: 9 });
  const clampOk =
    Math.abs(Math.hypot(clamped.x, clamped.z) - FLIGHT_LIMIT.radius) < 1e-9 &&
    clamped.y === FLIGHT_LIMIT.maxY;

  // 12. Zły klip krzyczy, zamiast po cichu przesunąć flyera w nieskończoność.
  const loud = [
    [
      'czas nierosnący',
      { id: 'x', keys: [{ t: 1, at: { x: 0, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 0 } }] },
    ],
    ['brak wysokości', { id: 'x', keys: [{ t: 0, at: { x: 0, z: 0 } }] }],
    ['pusta lista klatek', { id: 'x', keys: [] }],
    [
      'pętla z dwóch klatek',
      { id: 'x', closed: true, keys: [{ t: 0, at: { x: 1, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 1 } }] },
    ],
    [
      'nieznany zwrot',
      { id: 'x', facing: 'dowolnie', keys: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }] },
    ],
  ];
  const silent = loud.filter(([, bad]) => {
    try {
      defineClip(bad);
      return true;
    } catch {
      return false;
    }
  });

  /*
   * 13. Wzorzec robi to, co obiecuje etykieta na przycisku.
   *
   * `PATTERNS` jest jedynym miejscem, gdzie etykieta spotyka się z parametrami
   * generatora, a trzyma je razem wyłącznie zgodność nazw kluczy. Przemianowanie
   * parametru (`lead` -> `leading`) nie jest błędem dla nikogo: generator bierze
   * wartość domyślną, `npm run build` przechodzi, a przycisk "Reverse Eagle" po
   * cichu wstawia zwykłego Eagle'a. Ta sama pułapka czeka przy `axis`, gdzie
   * wszystkie trzy linie zwinęłyby się do jednej.
   *
   * Mierzymy więc to, co widzi klikający: czy klip, który wychodzi, nazywa się
   * tym, co jest na przycisku.
   */
  const patternLies = (list) =>
    list.filter(({ label, make, options }) => !make({ ...options }).name.includes(label));

  const lying = patternLies(PATTERNS);
  const patternIds = new Set(PATTERNS.map((p) => p.id));

  // Kontrola negatywna: podstawiony rozjazd klucza musi zostać złapany.
  const driftCaught =
    patternLies(
      PATTERNS.map((p) => ('lead' in p.options ? { ...p, options: { leading: p.options.lead } } : p))
    ).length > 0;

  const rules = [
    [
      `zmierzony zasięg mieści się w zadeklarowanym: poziomo ${reachH.toFixed(3)} m` +
        ` (${reachWho}) < ${FLYER_REACH_H}, w dół ${reachDown.toFixed(3)} m < ${FLYER_REACH_DOWN}`,
      reachH < FLYER_REACH_H && reachDown < FLYER_REACH_DOWN,
    ],
    [
      `na granicy lotu sylwetka dosięga szyby, nie przebijając jej` +
        ` (największy luz ${(touchGap * 1000).toFixed(2)} mm u ${touchWho},` +
        ` przebicie ${(Math.max(pierce, 0) * 1000).toFixed(2)} mm)`,
      // Resztkowy luz to ziarnistość skanu po obrocie, nie realna szpara:
      // przy skoku 0,5 stopnia i zasięgu ~0,94 m najlepszy kierunek można
      // minąć o 0,25 stopnia, co daje ułamek milimetra. Przebicie zero.
      touchGap < 0.001 && pierce < 1e-9,
    ],
    [
      `na dolnej granicy najniższy punkt ciała siada na siatce (rozjazd ${(netGap * 1000).toFixed(2)} mm)`,
      netGap < 1e-9,
    ],
    [`sufit lotu ${FLIGHT_CEILING} m jest powyżej linii sędziowskiej`, FLIGHT_CEILING > 2],
    [`klatka wraca sobą (rozjazd ${recall.toExponential(1)} m)`, recall < 1e-9],
    [
      `pętla nie ma szwu (najdłuższy krok ${stepRatio.toFixed(3)}x średniego,` +
        ` skok kierunku ${turnJumpDeg.toFixed(2)}° przy równych ${evenTurn.toFixed(2)}°)`,
      stepRatio < 1.5 && turnJumpDeg < evenTurn * 3,
    ],
    [`zapieczony carving jest okręgiem (odchyłka ${(round * 1000).toFixed(2)} mm)`, round < 0.01],
    [`lot na ukos jest prosty (odchyłka ${straight.toExponential(1)} m)`, straight < 1e-9],
    [
      `zwrot trafia w oś we wszystkich pozycjach, inface i outface` +
        ` (najgorszy ${aimWorst}, rozjazd ${aimOff.toExponential(1)})`,
      aimOff < 1e-9,
    ],
    ['zwrot ustawiony na klatce wygrywa z trybem klipu', perKey],
    [
      `zmiana zwrotu na granicy fragmentu jest przeliczana` +
        ` (skok ${mixedStep.toFixed(1)}° przy ${uniformStep.toFixed(1)}° na torze jednolitym)`,
      mixedStep < 30,
    ],
    [
      `przejście belly-back idzie wzdłuż ciała, nie przez sit` +
        ` (oś staje o ${THREE.MathUtils.radToDeg(Math.asin(uprightWorst)).toFixed(1)}° przy` +
        ` ${THREE.MathUtils.radToDeg(Math.asin(Math.max(...rollEnds))).toFixed(1)}° na końcach,` +
        ` największy skok obrotu ${rollJumpDeg.toFixed(2)}°)`,
      uprightWorst < uprightAllowed && rollJumpDeg < 5,
    ],
    [
      `turn w miejscu: pozycja stoi (${spinDrift.toExponential(1)} m), zwrot idzie w jedną stronę`,
      spinTurns && monotone,
    ],
    [
      `jedna klatka — stan domyślny — próbkuje się bez wywalania` +
        `${staticBroke ? ` (${staticBroke})` : ''}`,
      staticBroke === '',
    ],
    [
      `zacisk zawraca każdy punkt do wnętrza komory${escaped ? ` (uciekło ${escaped}/500)` : ''}`,
      escaped === 0,
    ],
    ['edycja klatki nie rusza pozostałych ani klipu wyjściowego', others && sourceIntact],
    ['zacisk sprowadza punkt na okrąg komory, nie na róg kwadratu', clampOk],
    [
      `zły klip krzyczy${silent.length ? ` (przeszły po cichu: ${silent.map(([n]) => n).join(', ')})` : ''}`,
      silent.length === 0,
    ],
    [
      `wzorzec robi to, co obiecuje etykieta` +
        `${lying.length ? ` (kłamią: ${lying.map((p) => p.label).join(', ')})` : ''}`,
      lying.length === 0,
    ],
    ['rozjechany klucz opcji zostaje złapany (kontrola negatywna)', driftCaught],
    ['przyciski wzorców mają różne id', patternIds.size === PATTERNS.length],
  ];

  for (const [name, pass] of rules) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

/** Zapieczony carving: `n` klatek na okręgu, jako pętla. */
function circleClip(n, radius, facing) {
  return defineClip({
    id: `kontrola-okrag-${n}-${facing}`,
    closed: true,
    facing,
    keys: Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2;
      return {
        t: i * 0.5,
        at: { x: Math.cos(angle) * radius, y: FLIGHT_ALTITUDE, z: Math.sin(angle) * radius },
      };
    }),
  });
}

/** Najkrótsza droga między kątami w stopniach, ze znakiem. */
function shortest(from, to) {
  return ((to - from + 540) % 360) - 180;
}

/** Największa wartość `measure` na całej krzywej, nie tylko w klatkach. */
function maxDeviation(clip, measure, samples = 2000) {
  const curve = clipCurve(clip);
  let worst = 0;
  for (let i = 0; i <= samples; i++) {
    worst = Math.max(worst, measure(curve.getPoint(i / samples)));
  }
  return worst;
}

if (notes.length) {
  console.log('\nDo wiadomości (nie błędy):');
  for (const n of notes) console.log(n);
}

console.log(failed ? `\n${failed} niezgodności.` : '\nWszystkie pozycje przechodzą.');
process.exit(failed ? 1 : 0);
