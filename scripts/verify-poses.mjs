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
import { buildRig, gazeDirection } from '../src/scene/rig.js';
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
import { CHAMBER, DOOR, COMPETITION, FLIGHT_ALTITUDE } from '../src/scene/dimensions.js';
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

if (notes.length) {
  console.log('\nDo wiadomości (nie błędy):');
  for (const n of notes) console.log(n);
}

console.log(failed ? `\n${failed} niezgodności.` : '\nWszystkie pozycje przechodzą.');
process.exit(failed ? 1 : 0);
