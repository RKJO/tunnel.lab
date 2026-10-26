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
import { POSES as REPO_POSES } from '../src/poses/index.js';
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
import { TUNABLE, TUNABLE_GROUPS, BODY_TUNABLE, setAngle, shiftGroupAngles, applyOverrides, readAngle } from '../src/poses/tunable.js';
import { aimJoint, chainFor } from '../src/scene/aim.js';
import { JOINT_GROUPS, JOINTS } from '../src/poses/joints.js';
import {
  CHAMBER,
  DOOR,
  COMPETITION,
  JUDGE_EYE_RADIUS,
  JUDGE_FOV_DEG,
  FLIGHT_ALTITUDE,
  FLYER_REACH_H,
  FLYER_REACH_DOWN,
  FLIGHT_CEILING,
} from '../src/scene/dimensions.js';
import {
  defineClip,
  bakeOrientation,
  isLegacy,
  emptyClip,
  setWaypointPoseTurned,
  clipCurve,
  clipDuration,
  positionAt,
  sampleClip,
  moveWaypoint,
  setWaypointFacing,
  setWaypointPose,
  clampToChamber,
  flightLimit,
  scaleClipTo,
  waypointLimit,
  tuneWaypoint,
  clearPoseFromClip,
  clipToJSON,
  insertPattern,
  setWaypointTune,
  applyWaypointToAll,
  appendWaypoint,
  poseIdAt,
  FLIGHT_LIMIT,
} from '../src/anim/clip.js';
import { PATTERNS } from '../src/anim/patterns.js';
import { headingAt, aimAtAxis } from '../src/anim/orientation.js';
import {
  defineClip as defineClipOldRaw,
  sampleClip as sampleClipOldRaw,
  scaleClipTo as scaleClipToOldRaw,
  flightLimit as flightLimitOld,
} from '../src/anim/clip.PRZED.mjs';

/*
 * `clip.PRZED.mjs` celowo mówi wciąż `keys`, nie `waypoints` — to zamrożona
 * kopia kodu sprzed commita 05de3b8, która istnieje wyłącznie po to, żeby
 * PORÓWNAĆ z nią dzisiejszy silnik. Przemianowanie jej unieważniłoby pomiar:
 * kopia przestałaby być kopią. Słownictwo tłumaczymy więc tutaj, na granicy —
 * te trzy funkcje biorą i oddają klipy, `flightLimitOld` bierze pozycję i jej
 * nie dotyczy.
 */
const toOld = ({ waypoints, ...rest }) => ({ ...rest, keys: waypoints });
const toNew = ({ keys, ...rest }) => ({ ...rest, waypoints: keys });
const defineClipOld = (spec) => toNew(defineClipOldRaw(toOld(spec)));
const sampleClipOld = (clip, ...rest) => sampleClipOldRaw(toOld(clip), ...rest);
const scaleClipToOld = (clip, ...rest) => toNew(scaleClipToOldRaw(toOld(clip), ...rest));
import { definePose, poseToJSON, resolvePose, orientationOf } from '../src/poses/schema.js';
import { poseToSource } from '../src/poses/tunable.js';
import { FILES as SCHEMA_FILES, poseSchema } from './gen-schema.mjs';
import { windIdle, NAWIEW_MAX } from '../src/scene/windIdle.js';
import { loadSkeletonFromGlb } from './glb-skeleton.mjs';

/*
 * Drugie źródło pozycji: zrzut z API.
 *
 * Po migracji baza jest źródłem prawdy, a repo trzyma najwyżej katalog
 * startowy. Weryfikator musi umieć zmierzyć jedno i drugie, inaczej pozycje
 * ułożone przez instruktorów nigdy nie przechodzą testów geometrii.
 *
 *   node scripts/verify-poses.mjs --poses poses-dump.json
 */
const flag = process.argv.indexOf('--poses');
const POSES =
  flag === -1
    ? REPO_POSES
    : JSON.parse(fs.readFileSync(process.argv[flag + 1], 'utf8')).map(definePose);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODEL_PATH = path.join(HERE, '..', 'public', 'models', 'flyer-tunnel-black.glb');

/** Minimalna sensowna odpowiedź: 5 st. ruchu na 20 st. wychylenia suwaka. */
const LEVERAGE_KICK = 20;
const LEVERAGE_MIN = 5;

let failed = 0;
const notes = [];

/* --- 1. Geometria --- */

function checksFor(pose, p, { maxRadius, minY, span, gaze }) {
  // Po orientacji, nie po kategorii: stary rekord `sit` i nowy `head-up` to ta
  // sama orientacja i mają przechodzić te same kontrole.
  const orientation = orientationOf(pose);
  const rules = [
    ['mieści się w komorze', maxRadius < CHAMBER.radius],
    ['nie przebija siatki', minY > 0],
  ];

  if (orientation === 'belly' || orientation === 'back') {
    rules.push(
      ['ciało poziomo', span < 0.9],
      ['głowa wysunięta przed biodra', Math.abs(p.head.z - p.hips.z) > 0.3],
      ['ręce szeroko', Math.abs(p.hand_left.x) > 0.33] // próg 0,35 był pod xbota; ciało MPFB ma ramię o 3 cm krótsze, dłonie w belly 0,345–0,347
    );
  }

  // Biodra najniżej, czyli najbliżej wiatru — to warunek stabilności i dotyczy
  // TAK SAMO belly jak back. Arch i dish różnią się tym, które mięśnie to
  // robią (wyprost kontra zgięcie), a nie tym, który punkt jest najniżej.
  if (orientation === 'belly' || orientation === 'back') {
    rules.push([
      'biodra najniżej — najbliżej wiatru',
      p.hips.y < p.spineC.y && p.hips.y < p.knee_left.y,
    ]);
  }

  if (orientation === 'belly') {
    rules.push(
      ['łuk symetryczny', Math.abs(p.head.y - p.foot_left.y) < 0.2],
      // Cue mówi "patrzysz przed siebie, nie w siatkę".
      ['wzrok w przód, nie w siatkę', gaze.y > -0.3 && Math.abs(gaze.z) > 0.6]
    );
  }

  if (orientation === 'back') {
    // Na plecach twarz jest skierowana w górę, przeciwnie do wiatru.
    rules.push(['twarz od wiatru, nie w siatkę', gaze.y > 0.3]);
  }

  if (orientation === 'head-up' || orientation === 'head-down') {
    rules.push(['postać pionowo', span > 1.0]);
    // "Dłonie w polu widzenia" to cue z pozycji pionowych. W belly i back ręce
    // są z boku i nie muszą być w stożku wzroku — tam liczy się "ręce szeroko".
    const toHand = p.hand_left.clone().sub(p.hips).normalize();
    rules.push(['dłonie w polu widzenia', toHand.dot(gaze) > -0.1]);
  }

  if (orientation === 'head-up') {
    rules.push(
      ['głowa najwyżej', p.head.y > p.foot_left.y],
      ['kolana rozstawione szerzej niż biodra', Math.abs(p.knee_left.x) > Math.abs(p.hip_left.x)]
    );
  }
  if (orientation === 'head-down') {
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

    const waypoint = control.group ?? 'body';
    byGroup.set(waypoint, Math.max(byGroup.get(waypoint) ?? 0, got));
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

/**
 * Ruch "obie strony razem" przy rozjechanych stronach przesuwa obie o tę samą
 * zmianę. Wcześniej włączenie blokady wyrównywało strony do lewej i gubiło
 * ułożenie robione osobno. Koniec zakresu zatrzymuje tylko tę stronę, która
 * w niego trafia.
 */
function sharedShiftCheck(pose) {
  const control = TUNABLE.find((c) => c.path === 'joints.elbow.bend');
  const shift = (left, right, side, value) => {
    const split = setAngle(setAngle({}, control, 'left', left), control, 'right', right);
    const moved = shiftGroupAngles(applyOverrides(pose, split), split, 'elbow', side, { bend: value });
    const after = applyOverrides(pose, moved);
    return [readAngle(after, control, 'left'), readAngle(after, control, 'right')];
  };

  const slider = shift(40, 90, null, 60); // suwak liczy od lewej
  const grabbed = shift(40, 90, 'right', 100); // uchwyt od chwyconej strony
  const clamped = shift(40, 140, null, 60); // prawa dochodzi do 150

  return [
    `ruch razem zachowuje różnicę stron (${slider}, ${grabbed}, ${clamped})`,
    `${slider}` === '60,110' && `${grabbed}` === '50,100' && `${clamped}` === '60,150',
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
  // Trzy niezależne kręgi zamiast jednej grupy 'spine' (patrz joints.js) —
  // każdy testowany osobno. `chainFor` zatrzymuje łańcuch na granicy grupy
  // (patrz aim.js), więc `tip` musi być NAJBLIŻSZYM punktem w innej grupie,
  // nie zawsze 'neck' jak przy dawnej jednej wspólnej grupie — inaczej test
  // mierzy kierunek, którego solver nie ma nawet szans policzyć.
  ['spineLower', 'spineA', 'spineB', 'pelvis'],
  ['spineMid', 'spineB', 'spineC', 'spineA'],
  ['spineUpper', 'spineC', 'neck', 'spineB'],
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

  // Najgorszy przypadek suwaków: pełna turbulencja przy zadanym nawiewie.
  // Krok 1/24 s, nie 1/12 — trzepot sięga 4.3 Hz, przy 12 Hz byłby
  // niedopróbkowany (Nyquist) i ekstrema umykałyby między próbkami.
  for (let t = 0; t < 60; t += 1 / 24) {
    const { pose: animated, offset } = windIdle(pose, t, { nawiew: amount, turbulencja: 1 });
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
  console.log('Uwaga: brak public/models/flyer-tunnel-black.glb — pomijam kontrolę retargetu.');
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

  console.log(`\n${pose.name}  [${pose.orientation}]`);
  console.log(
    `  promień ${stats.maxRadius.toFixed(2)}/${CHAMBER.radius} m` +
      ` · rozpiętość pionowa ${stats.span.toFixed(2)} m` +
      ` · wzrok y=${stats.gaze.y.toFixed(2)} z=${stats.gaze.z.toFixed(2)}`
  );

  const rules = checksFor(pose, lifted, stats);

  // Nawiew przy pełnym suwaku (`NAWIEW_MAX`, od 14.10 trzy razy więcej niż wcześniejsze 100%), z pełną
  // turbulencją, której aplikacja już nie daje — zapas na górze zostaje w niej, nie w nawiewie.
  const wind = windIdleExtremes(pose, NAWIEW_MAX);
  rules.push(
    [`ruch nie wypycha poza szybę (max ${wind.maxRadius.toFixed(2)} m)`,
      wind.maxRadius < CHAMBER.radius],
    [`ruch nie wpycha w siatkę (min ${wind.minY.toFixed(2)} m)`, wind.minY > 0]
  );

  rules.push(leverageCheck(pose));
  const sym = symmetryCheck(pose);
  if (sym) rules.push(sym);
  rules.push(asymmetryCheck(pose));
  rules.push(sharedShiftCheck(pose));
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

  // Średnica kręgu widocznego na przeciwnej ścianie przez otwór bliższego Ringu.
  const eyeToWall = JUDGE_EYE_RADIUS - CHAMBER.radius;
  const seenAtFarWall = ring.hole * ((eyeToWall + 2 * CHAMBER.radius) / eyeToWall);

  // Pionowy zasięg kadru sędziowskiego na osi komory (kamera patrzy poziomo
  // z wysokości Ringu, więc pole widzenia rozkłada się symetrycznie).
  const frameHalf = Math.tan(THREE.MathUtils.degToRad(JUDGE_FOV_DEG) / 2) * JUDGE_EYE_RADIUS;
  const frameBottom = ring.height - frameHalf;
  const frameTop = ring.height + frameHalf;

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
    /*
     * Sędzia widzi przez otwór bliższego Ringu DOKŁADNIE obrys dalszego —
     * ani mniej, ani więcej (6.5.2.3.1). Liczymy z powrotem: stożek przez
     * otwór, rzutowany na ścianę przeciwną, ma trafić w promień zewnętrzny.
     * Asercja upada, gdyby ktoś wstawił tam znowu okrągłą liczbę.
     */
    [
      `oko sędziego ${JUDGE_EYE_RADIUS.toFixed(3)} m od środka — przez otwór Ringu` +
        ` widać dokładnie obrys dalszego (${(seenAtFarWall * 100).toFixed(1)} cm` +
        ` vs ${(ring.outerDiameter * 100).toFixed(1)} cm)`,
      Math.abs(seenAtFarWall - ring.outerDiameter) < 1e-9,
    ],
    /*
     * 4.2.7.2: kadr sędziowski ma pokazać pion od siatki do trzech metrów nad
     * Ringiem (albo do szczytu szyby, co większe). Liczone na osi komory, bo
     * tam lata flyer. Przy domyślnych 50° kadr urywał się na 3,82 m i zaczynał
     * dopiero 18 cm nad siatką — asercja upada, gdyby ktoś tam wrócił.
     */
    [
      `kadr sędziowski obejmuje ${frameBottom.toFixed(2)}-${frameTop.toFixed(2)} m` +
        ` na osi komory (trzeba 0-${(ring.height + 3).toFixed(2)} m, 4.2.7.2)`,
      frameBottom <= 0 && frameTop >= ring.height + 3 - 1e-9,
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
  // "door" to postawa PRZED lotem (stanie przy drzwiach), nie orientacja
  // lotu — jej naturalnie proste nogi sięgają dalej niż jakakolwiek pozycja
  // lotu, bo żadna z nich nie stoi na prostych nogach. Zasięg jest i tak
  // liczony PER POZA w runtime (flightLimit w anim/clip.js bierze
  // poseExtent(pose), nie tę stałą) — ten test pilnuje tylko wspólnego,
  // zachowawczego fallbacku dla pozycji lotu, więc "door" go nie dotyczy.
  for (const pose of POSES.filter((p) => p.orientation !== 'door')) {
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
    waypoints: [
      { t: 0, at: { x: -1, y: 1.5, z: -0.6 } },
      { t: 1.5, at: { x: -0.2, y: 1.9, z: -0.12 } },
      { t: 2, at: { x: 0.5, y: 2.25, z: 0.3 } },
      { t: 4, at: { x: 1, y: 2.5, z: 0.6 } },
    ],
  });
  const carve = circleClip(12, 1.0, 'inface');

  // 2. Waypoint wraca sobą — na klipie otwartym i na pętli.
  let recall = 0;
  for (const clip of [line, carve]) {
    for (const waypoint of clip.waypoints) {
      const got = positionAt(clip, waypoint.t);
      for (const axis of ['x', 'y', 'z']) {
        recall = Math.max(recall, Math.abs(got[axis] - waypoint.at[axis]));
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
  //    odchyłka przy 12 waypointach wynosi 34 mm, czyli trzykrotnie za dużo.
  const round = maxDeviation(carve, (p) => Math.abs(Math.hypot(p.x, p.z) - 1.0));

  // 5. Prosta jest prosta. Krzywa przez punkty współliniowe musi na nich
  //    zostać — inaczej zamówiony "lot na ukos" wychodzi łukiem. Kontrola
  //    negatywna: interpolacja biegunowa daje 0,59 m odchyłki.
  const straightClip = defineClip({
    id: 'kontrola-ukos',
    waypoints: [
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
   * z head-down na belly, postać ma się obrócić do poprawnej pozycji".
   *
   * Reguła `inface`/`outface` nie działa już przy rysowaniu — żyje wyłącznie
   * w wypaleniu starego toru. Dlatego tor jest tu STARY (goła reguła, bez
   * `body`), wypalany osobno dla każdej pozycji, a mierzymy to, co wychodzi
   * z próbki, czyli to, co zobaczy scena.
   *
   * Kierunek celujący odtwarzamy NIEZALEŻNIE od `facing.js` — z rigu w układzie
   * postaci, obróconego orientacją z próbki. Inaczej asercja porównywałaby
   * moduł sam ze sobą.
   */
  const outfaceClip = circleClip(12, 1.0, 'outface');
  let aimOff = 0;
  let aimWorst = '';
  for (const pose of POSES) {
    for (const [legacyAim, want] of [[carve, 1], [outfaceClip, -1]]) {
      const clip = bakeOrientation(legacyAim, () => pose);
      for (const waypoint of clip.waypoints) {
        const { at, orientation } = sampleClip(clip, waypoint.t, pose);
        const rig = buildRig(pose, { applyBodyOrientation: false });
        const axis = rig.position.head
          .clone()
          .sub(rig.position.pelvis)
          .normalize()
          .applyQuaternion(orientation);
        const front =
          Math.hypot(axis.x, axis.z) >= 0.5 ? axis : gazeDirection(rig).applyQuaternion(orientation);
        const dir = new THREE.Vector2(front.x, front.z).normalize();
        const toAxis = new THREE.Vector2(-at.x, -at.z).normalize();
        const off = Math.abs(dir.dot(toAxis) - want);
        if (off > aimOff) {
          aimOff = off;
          aimWorst = `${pose.id}/${legacyAim.facing}`;
        }
      }
    }
  }

  // 7. Zwrot per waypoint wygrywa z trybem klipu — na tym stoi "fragment lotu
  //    ma patrzeć do środka, reszta wzdłuż toru".
  //    Reguła żyje już tylko w wypaleniu, więc tam ją mierzymy.
  const bakedYaw = (clip, i) => bakeOrientation(clip, () => POSES[0]).waypoints[i].heading;
  const mixed = setWaypointFacing(carve, [3, 4], 'outface');
  const perWaypoint =
    Math.abs(shortest(bakedYaw(mixed, 3), bakedYaw(outfaceClip, 3))) < 1e-6 &&
    Math.abs(shortest(bakedYaw(mixed, 0), bakedYaw(carve, 0))) < 1e-6 &&
    // Kontrola negatywna w tej samej regule: in face i out face NIE są tym samym.
    Math.abs(shortest(bakedYaw(carve, 3), bakedYaw(outfaceClip, 3))) > 170;

  /*
   * 8. Zmiana zwrotu między waypointami jest PRZELICZANA, nie skokowa.
   *
   * Waypoint niesie tryb, a nie kąt, więc przy jednolitym torze zwrot płynie sam.
   * Ale na granicy fragmentu — waypoint "do środka", następna "do ściany" — bez
   * przejścia flyer obracał się o 180 stopni w jednym waypoincie animacji.
   *
   * Mierzymy największy skok zwrotu między kolejnymi próbkami. Odniesieniem
   * jest ten sam tor bez zmiany trybu: jeśli mieszany skacze jak jednolity
   * z grubsza, przejście działa.
   */
  const uniformFacing = bakeOrientation(carve, () => POSES[0]);
  const mixedFacing = bakeOrientation(setWaypointFacing(carve, [3, 4, 5], 'outface'), () => POSES[0]);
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
  const rollPose = (clip, i) => {
    const at = poseIdAt(clip, i);
    return at ? byId.get(at.poseId) ?? null : null;
  };
  /*
   * Tor jest STARY — goła reguła `inface` i dwie pozycje — więc wchodzi przez
   * wypalenie, tak jak wszedłby z bazy. Beczka brała się z reguły: przy
   * `inface` belly i back są zwrócone o 180 stopni od siebie. Wypalenie ma to
   * przenieść w kąty, a nie zgubić po drodze.
   */
  const roll = bakeOrientation(
    setWaypointPose(setWaypointPose(circleClip(4, 0.8, 'inface'), 0, 'belly-neutral'), 1, 'back-neutral'),
    rollPose
  );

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
  const rollEnds = [0, roll.waypoints[1].t].map((t) => {
    const shot = sampleClip(roll, t, POSES[0], { poseOf: rollPose });
    return Math.abs(localAxis(shot.pose).applyQuaternion(shot.orientation).y);
  });
  const uprightAllowed = Math.max(...rollEnds) + 0.15;

  for (let i = 0; i <= rollSamples; i++) {
    // Tylko przęsło 0 -> 1, czyli to, na którym zmienia się pozycja.
    const t = (i / rollSamples) * roll.waypoints[1].t;
    const shot = sampleClip(roll, t, POSES[0], { poseOf: rollPose });
    const axis = localAxis(shot.pose).applyQuaternion(shot.orientation);
    uprightWorst = Math.max(uprightWorst, Math.abs(axis.y));
    if (previousQuat) rollJump = Math.max(rollJump, previousQuat.angleTo(shot.orientation));
    previousQuat = shot.orientation.clone();
  }
  const rollJumpDeg = THREE.MathUtils.radToDeg(rollJump);

  // 10. Turn w miejscu: wszystkie waypointy w jednym punkcie. Krzywa ma nie
  //    powstać, pozycja ma stać, a zwrot ma się kręcić.
  const spin = defineClip({
    id: 'kontrola-turn',
    closed: true,
    facing: 'fixed',
    waypoints: [0, 1, 2, 3].map((i) => ({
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
   * Kontrola negatywna: zwrot ma się NAPRAWDĘ obrócić o pełny obrót. Stojący
   * w miejscu kurs też jest „monotoniczny" — i tak właśnie ta reguła przeszła
   * po cichu, kiedy waypointy niosły `heading`, którego nic już nie rysowało.
   */
  const spinTotal = headings.reduce((sum, h, i) => (i === 0 ? 0 : sum + shortest(headings[i - 1], h)), 0);
  const spinsFully = Math.abs(spinTotal - 360) < 1;

  /*
   * 11. Domyślny klip — jeden waypoint — da się próbkować.
   *
   * To jest stan, w którym aplikacja się URUCHAMIA, i stan, w którym powstają
   * pozycje statyczne. Wcześniej `sampleClip` rzucał na nim wyjątkiem, bo
   * szukał przęsła między waypointami; wyjątek w `useFrame` zabijał pętlę
   * renderowania i zamiast tunelu był czarny ekran. Weryfikator tego nie
   * łapał, bo testował wyłącznie klipy z wieloma waypointami.
   */
  let staticBroke = '';
  for (const pose of [...POSES, null]) {
    for (const clip of [emptyClip(), defineClip({ id: 'jedna', waypoints: [{ t: 2, at: { x: 0.3, y: 1.8, z: -0.4 } }] })]) {
      for (const t of [-5, 0, 2, 99]) {
        try {
          const s = sampleClip(clip, t, pose);
          const q = s.orientation;
          const spinOk = Number.isFinite(q.x + q.y + q.z + q.w);
          if (!Number.isFinite(s.at.x) || !Number.isFinite(s.heading) || !spinOk) {
            staticBroke = staticBroke || `NaN w próbce (${pose?.id ?? 'bez pozy'}, t=${t})`;
          }
          if (Math.abs(s.at.x - clip.waypoints[0].at.x) > 1e-9) {
            staticBroke = staticBroke || `postać zjechała z jedynego waypointu (t=${t})`;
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
   * ZNANY SUFIT, nie asercja: zacisk pilnuje WAYPOINTÓW, a krzywa między nimi
   * potrafi wyjść dalej. Zmierzone na ciasnym zawrocie przy samej szybie —
   * wybrzuszenie do 319 mm, czyli sylwetka przechodzi przez szybę, mimo że
   * wszystkie waypointy są legalne. Na zygzaku po krańcach zacisku wybrzuszenie
   * wynosi 0 mm, więc ręczna edycja normalnie tego nie dotyka.
   *
   * Nie zaciskamy próbki krzywej, bo to po cichu wykrzywiałoby tor, którego
   * użytkownik nie prosił o wykrzywienie. Droga wyjścia, gdy to zacznie
   * przeszkadzać: pokolorować odcinki linii wychodzące poza strefę na czerwono.
   */
  const spike = defineClip({
    id: 'kontrola-zawrot',
    waypoints: [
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
    `   krzywa między waypointami wychodzi poza zacisk do ${(bulge * 1000).toFixed(0)} mm ` +
      `na ciasnym zawrocie przy szybie — waypointy są zaciskane, tor nie`
  );

  // 10. Edycja jednego waypointu nie rusza pozostałych ani klipu wyjściowego.
  const moved = moveWaypoint(line, 1, { x: 0.4, y: 2.2, z: -0.4 });
  const others = line.waypoints.every(
    (k, i) =>
      i === 1 ||
      (k.at.x === moved.waypoints[i].at.x &&
        k.at.y === moved.waypoints[i].at.y &&
        k.at.z === moved.waypoints[i].at.z)
  );
  const sourceIntact = line.waypoints[1].at.x === -0.2;

  // 11. Zacisk łapie punkt spoza komory, i to na okręgu, nie na kwadracie.
  const clamped = clampToChamber({ x: 9, y: 99, z: 9 });
  const clampOk =
    Math.abs(Math.hypot(clamped.x, clamped.z) - FLIGHT_LIMIT.radius) < 1e-9 &&
    clamped.y === FLIGHT_LIMIT.maxY;

  // 12. Zły klip krzyczy, zamiast po cichu przesunąć flyera w nieskończoność.
  const loud = [
    [
      'czas nierosnący',
      { id: 'x', waypoints: [{ t: 1, at: { x: 0, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 0 } }] },
    ],
    ['brak wysokości', { id: 'x', waypoints: [{ t: 0, at: { x: 0, z: 0 } }] }],
    ['pusta lista waypointów', { id: 'x', waypoints: [] }],
    [
      'pętla z dwóch waypointów',
      { id: 'x', closed: true, waypoints: [{ t: 0, at: { x: 1, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 1 } }] },
    ],
    [
      'nieznany zwrot',
      { id: 'x', facing: 'dowolnie', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }] },
    ],
    [
      'strojenie waypointu z nieistniejącym stawem',
      { id: 'x', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 }, tune: { joints: { zmyslony: {} } } }] },
    ],
    [
      'strojenie waypointu nie będące obiektem',
      { id: 'x', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 }, tune: 'wyżej' }] },
    ],
    [
      'strojenie waypointu z nieistniejącą osią ciała',
      { id: 'x', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 }, tune: { body: { skret: 10 } } }] },
    ],
    [
      'null pod zwykłym stawem (działa tylko dla stron)',
      { id: 'x', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 }, tune: { joints: { spineLower: null } } }] },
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
    list.filter(({ label, make, options }) => !make({ ...options }).label.includes(label));

  const lying = patternLies(PATTERNS);
  const patternIds = new Set(PATTERNS.map((p) => p.id));

  /*
   * 14. Strojenie przypisane do waypointu PRZECHODZI między waypointami.
   *
   * Nadpisania pozycji są wspólne dla wszystkich waypointów tej samej pozycji, więc
   * "łokcie wyżej na waypoincie 3" nie miało gdzie zamieszkać — dwa waypointy tą samą
   * pozycją były dosłownie tym samym obiektem i mieszanie nie miało czego robić.
   * `waypoint.tune` daje im osobne wartości; tu sprawdzamy, że kąt w połowie przęsła
   * leży MIĘDZY wartościami z waypointów, a nie przeskakuje na końcu.
   */
  const bendOf = (pose) => resolvePose(pose, 'left').elbow.bend;
  const tunedBase = POSES.find((p) => p.orientation === 'belly');

  const tunedClip = setWaypointTune(
    defineClip({
      id: 'kontrola-strojenia-waypointu',
      waypoints: [
        { t: 0, at: { x: 0.8, y: FLIGHT_ALTITUDE, z: 0 }, poseId: tunedBase.id },
        { t: 2, at: { x: -0.8, y: FLIGHT_ALTITUDE, z: 0 }, poseId: tunedBase.id },
      ],
    }),
    1,
    { joints: { elbow: { bend: bendOf(tunedBase) + 40 } } }
  );

  // Tak samo jak w aplikacji: pozycja waypointu to jego baza z nałożonym `tune`.
  const tunedPoseOf = (clip, i) => {
    const at = poseIdAt(clip, i);
    return at ? applyOverrides(tunedBase, at.tune) : null;
  };
  const bendAt = (t, poseOf) => bendOf(sampleClip(tunedClip, t, tunedBase, { poseOf }).pose);

  const bendStart = bendAt(0, tunedPoseOf);
  const bendMid = bendAt(1, tunedPoseOf);
  const bendEnd = bendAt(1.999, tunedPoseOf);
  const tuneFlows = bendMid > bendStart + 1 && bendMid < bendEnd - 1;

  /*
   * Kontrola negatywna: gdyby `tune` był po drodze gubiony, oba waypointy miałyby
   * tę samą pozę i kąt stałby w miejscu. Ten sam pomiar z `poseOf`, które
   * ignoruje strojenie, MUSI dać płaską linię — inaczej mierzymy szum, nie tor.
   */
  const flatPoseOf = (clip, i) => (poseIdAt(clip, i) ? tunedBase : null);
  const bendFlat = [0, 1, 1.999].map((t) => bendAt(t, flatPoseOf));
  const tuneMattersForBlend = Math.max(...bendFlat) - Math.min(...bendFlat) < 1e-9;

  /*
   * 15. "Zastosuj do wszystkich waypointów": kurs zostaje, sylwetka się rozchodzi.
   */
  const spread = applyWaypointToAll(tunedClip, 1);
  const spreadSame =
    spread.waypoints.every((k) => k.tune?.joints?.elbow?.bend === bendOf(tunedBase) + 40) &&
    spread.waypoints.every((k) => k.poseId === tunedBase.id);
  const spreadKeepsTrack =
    JSON.stringify(spread.waypoints.map((k) => k.at)) ===
    JSON.stringify(tunedClip.waypoints.map((k) => k.at));

  /*
   * 16. Liczba waypointów wzorca jest opcją, nie sufitem — a pętla ma podłogę na
   *     trzech punktach, bo tyle wymaga zamknięta krzywa Catmull-Rom.
   */
  const denseOk = PATTERNS.every((p) => p.make({ ...p.options, waypoints: 24 }).waypoints.length === 24);
  const flooredOk = PATTERNS.every((p) => p.make({ ...p.options, waypoints: 1 }).waypoints.length === 3);

  /*
   * 17. Zacisk waypointu liczy się z JEJ sylwetki.
   *
   * Strojenie waypointu potrafi rozstawić ciało szerzej niż poza z panelu — wtedy
   * wspólna granica pozwala postawić waypoint za blisko szyby, i to niewidocznie:
   * na ekranie waypoint siedzi tam, gdzie go puściłeś.
   */
  const wideTune = { joints: { hip: { rotate: -60 } } };
  const wideBase = POSES.find((p) => p.orientation === 'belly');
  const clampClip = setWaypointTune(
    defineClip({
      id: 'zacisk',
      waypoints: [{ t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, poseId: wideBase.id }],
    }),
    0,
    wideTune
  );

  /*
   * Mierzymy TĘ SAMĄ drogę, którą idzie przeciąganie waypointu w aplikacji
   * (`waypointLimit`), a nie samo `flightLimit`. Inaczej asercja przechodziłaby
   * także wtedy, gdy panel wróciłby do wspólnej granicy — czyli nie pilnowałaby
   * niczego.
   */
  const withTune = (clip, i) => {
    const at = poseIdAt(clip, i);
    return at ? applyOverrides(wideBase, at.tune) : null;
  };
  const ignoresTune = (clip, i) => (poseIdAt(clip, i) ? wideBase : null);
  const pushed = (poseOf) =>
    moveWaypoint(
      clampClip,
      0,
      { x: 1.4, y: FLIGHT_ALTITUDE, z: 0 },
      waypointLimit(clampClip, 0, poseOf, wideBase)
    ).waypoints[0].at.x;

  const clampGain = pushed(ignoresTune) - pushed(withTune);
  const clampUsesWaypointPose = clampGain > 0.02;

  /*
   * 18. "Zastosuj do wszystkich" dzieli JEDNO strojenie, nie 48 kopii.
   *
   * Kopie wyglądają identycznie, ale cache pozy liczy się po tożsamości — 48
   * kopii znaczyło 48 rigów zamiast jednego, przy każdym waypoincie animacji.
   */
  const dense = defineClip({
    id: 'gesty',
    closed: true,
    waypoints: Array.from({ length: 24 }, (_, i) => ({
      t: i * 0.1,
      at: { x: Math.cos(i) * 0.8, y: FLIGHT_ALTITUDE, z: Math.sin(i) * 0.8 },
      poseId: wideBase.id,
    })),
  });
  const spreadDense = applyWaypointToAll(setWaypointTune(dense, 0, wideTune), 0);
  const sharesOneTune = new Set(spreadDense.waypoints.map((k) => k.tune)).size === 1;

  /*
   * 19. "Od tego waypointu w przód" nie rusza tego, co przed nim.
   *
   * Waypoint bez strojenia znaczy "tu ciało wygląda jak poza bazowa", więc po
   * ułożonym waypoincie sylwetka WRACA do bazy. To jest reguła, nie usterka — ale
   * bez zasięgu "od tej w przód" utrzymanie ułożenia do końca toru wymagałoby
   * ustawienia każdego waypointu z osobna.
   */
  const forward = applyWaypointToAll(setWaypointTune(dense, 10, wideTune), 10, { from: 10 });
  const forwardShape = forward.waypoints.map((k) => (k.tune ? 'X' : '.')).join('');
  const forwardOnly =
    forwardShape === '.'.repeat(10) + 'X'.repeat(dense.waypoints.length - 10) &&
    JSON.stringify(forward.waypoints.map((k) => k.at)) === JSON.stringify(dense.waypoints.map((k) => k.at));

  /*
   * 20. Zdjęcie pozycji z waypointu zabiera też jego strojenie.
   *
   * `tune` to nadpisania liczone względem KONKRETNEJ pozycji. Osierocone
   * przestaje działać (nie ma czego nadpisać), ale zostaje w danych i odżywa
   * przy następnym przypisaniu — na pozycji, dla której nigdy nie powstało.
   */
  const shaped = setWaypointTune(
    setWaypointPose(defineClip({ id: 'sierota', waypoints: [{ t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } }] }), 0, wideBase.id),
    0,
    wideTune
  );
  const cleared = setWaypointPose(shaped, 0, null);
  const noOrphanTune = !cleared.waypoints[0].tune && !setWaypointPose(cleared, 0, wideBase.id).waypoints[0].tune;

  // Podmiana pozycji to co innego niż jej zdjęcie — tam strojenie ma zostać.
  const swapKeepsTune = Boolean(setWaypointPose(shaped, 0, 'back-neutral').waypoints[0].tune);

  /*
   * 21. Ruch suwaka na waypoincie BEZ pozycji przypina jej tę z panelu.
   *
   * Panel nie ma już przełącznika "pozycja / waypoint" — suwaki zawsze układają
   * waypoint, na którym stoisz. Waypoint bez przypisanej pozycji nie ma czego
   * nadpisywać, więc albo dostaje pozycję z panelu, albo ruch suwaka przepada
   * po cichu. Przypięcie jest widoczne (kropka przy numerze), przepadnięcie nie.
   */
  const bare = defineClip({ id: 'goła', waypoints: [{ t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } }] });
  const afterTune = tuneWaypoint(bare, 0, wideBase.id, wideTune);
  const pinsPose = afterTune.waypoints[0].poseId === wideBase.id && Boolean(afterTune.waypoints[0].tune);

  // Kontrola negatywna: waypoint, który JUŻ ma pozycję, nie może jej podmienić.
  /*
   * 22. Skasowanie pozycji zdejmuje ją z waypointów toru.
   *
   * Identyfikatory powstają z nazwy (`custom-<slug>`), więc osierocone `poseId`
   * to nie tylko martwe odniesienie: zapisanie NOWEJ pozycji pod tą samą nazwą
   * wskrzesza strojenie zbudowane dla zupełnie innej sylwetki.
   */
  const withCustom = tuneWaypoint(
    defineClip({
      id: 'kasowanie',
      waypoints: [0, 1, 2].map((i) => ({ t: i, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } })),
    }),
    1,
    'custom-sit-fly',
    wideTune
  );
  const purged = clearPoseFromClip(withCustom, 'custom-sit-fly');
  const purgeWorks = purged.waypoints.every((k) => !k.poseId && !k.tune);

  // Kontrola negatywna: cudza pozycja nie może ruszyć toru (ani jego tożsamości).
  const purgeIsTargeted = clearPoseFromClip(withCustom, 'inna-pozycja') === withCustom;

  const keepsOwnPose =
    tuneWaypoint(setWaypointPose(bare, 0, 'back-neutral'), 0, wideBase.id, wideTune).waypoints[0].poseId ===
    'back-neutral';

  /*
   * Kontrola negatywna: bez zasięgu ta sama operacja MUSI objąć całość —
   * inaczej test przechodziłby także wtedy, gdy `from` jest ignorowane.
   */
  const rangeMatters =
    applyWaypointToAll(setWaypointTune(dense, 10, wideTune), 10)
      .waypoints.every((k) => k.tune) && !forward.waypoints[0].tune;

  // Zapis MUSI być kopią: inaczej zapisany tor dzieli strojenie z żywym klipem.
  const savedCopy = clipToJSON(spreadDense);
  const tuneCopied = savedCopy.waypoints[0].tune !== spreadDense.waypoints[0].tune;

  /*
   * 24. Pozycja obowiązuje OD waypointu w przód, aż do następnej zmiany.
   *
   * Tor budowany odcinkami: waypoint 1 ustawia back, waypoint 4 sit, waypointy między
   * nimi nie niosą nic. Bez dziedziczenia są "gołe" i biorą sylwetkę z panelu —
   * a wtedy ten sam zapisany tor wygląda inaczej u autora i u kursanta.
   */
  const inherit = defineClip({
    id: 'dziedziczenie',
    waypoints: [
      { t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } },
      { t: 1, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, poseId: 'back-neutral' },
      { t: 2, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } },
      { t: 3, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } },
      { t: 4, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, poseId: 'sit-neutral' },
    ],
  });
  const inheritsForward =
    poseIdAt(inherit, 2)?.poseId === 'back-neutral' &&
    poseIdAt(inherit, 3)?.poseId === 'back-neutral' &&
    poseIdAt(inherit, 4)?.poseId === 'sit-neutral';

  /*
   * Kontrola negatywna: dziedziczenie idzie WYŁĄCZNIE w przód. Waypoint 0 leży
   * przed pierwszym punktem zmiany, więc musi zostać bez pozycji. Bez tego
   * reguła wyżej przeszłaby także rezolwerowi, który zwraca pierwszą lepszą
   * pozycję znalezioną gdziekolwiek w torze.
   */
  const noBackwardInherit = poseIdAt(inherit, 0) === null;

  /*
   * Sedno całej zmiany: ta sama próbka toru, dwie różne pozycje w panelu, ten sam
   * wynik. Wcześniej waypointy 2-3 (bez własnej pozycji) brały sylwetkę z panelu, więc
   * zapisany tor wyglądał inaczej u autora niż u kursanta.
   *
   * `appPoseOf` odwzorowuje rezolwer z `src/App.jsx`: dziedziczenie, a pozycja
   * z panelu wyłącznie jako zapas na waypointy bez czegokolwiek nad sobą.
   */
  const appPoseOf = (panel) => (c, i) => {
    const at = poseIdAt(c, i);
    return at ? byId.get(at.poseId) ?? null : panel;
  };
  const sampledWith = (panel) =>
    sampleClip(inherit, 2.5, panel, { poseOf: appPoseOf(panel) }).pose;
  const panelIrrelevant =
    sampledWith(POSES[0])?.id === 'back-neutral' && sampledWith(POSES[3])?.id === 'back-neutral';

  /*
   * Kontrola negatywna, która pilnuje ZAKRESU wyjątku: pozycja z panelu nadal
   * wypełnia waypoint, nad którym nie ma żadnego punktu zmiany. Gdyby zniknął i ten,
   * świeży edytor pokazywałby flyera bez sylwetki.
   */
  /*
   * Rozprowadzenie sylwetki z waypointu DZIEDZICZĄCEJ niesie odziedziczoną pozycję
   * dalej. Wersja czytająca `source.poseId` na wprost zdejmowała w tym przypadku
   * pozycję ze WSZYSTKICH waypointów w zasięgu — bo waypoint dziedzicząca własnej nie ma.
   */
  const spreadCarriesInherited = applyWaypointToAll(inherit, 3).waypoints.every(
    (k) => k.poseId === 'back-neutral'
  );

  /*
   * 26. Trzy osie obrotu ciała pozostają NIEZALEŻNE na pozycjach bazowych.
   *
   * Kąty składają się jako Euler XYZ, więc osobliwość wypada na osi ŚRODKOWEJ,
   * czyli yaw=±90. Ta reguła pilnuje, żeby nikt jej po cichu nie przeniósł na
   * pitch=±90 — a tam leżą belly i back, czyli dwie najczęściej używane pozycje.
   * Przestawienie kolejności Eulera wygląda niewinnie i psułoby dokładnie to.
   */
  const bodyQuat = (p, y, r) =>
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...[p, y, r].map((a) => THREE.MathUtils.degToRad(a)))
    );
  const axesIndependentAt = (pitch) => {
    const nudged = [bodyQuat(pitch + 30, 0, 0), bodyQuat(pitch, 30, 0), bodyQuat(pitch, 0, 30)];
    return nudged.every((q, i) =>
      nudged.every((other, j) => i === j || THREE.MathUtils.radToDeg(q.angleTo(other)) > 1)
    );
  };
  const bodyAxesIndependent = [0, 90, -90, 180].every(axesIndependentAt);

  /*
   * Kontrola negatywna: osobliwość ISTNIEJE. Gdyby powyższa reguła przechodziła
   * przy każdym ustawieniu, nie mierzyłaby niczego — a wtedy przeniesienie jej
   * na belly przeszłoby niezauważone.
   */
  const gimbalSitsOnYaw =
    THREE.MathUtils.radToDeg(bodyQuat(30, 90, 0).angleTo(bodyQuat(0, 90, 30))) < 0.01;

  /*
   * 27. Wzorzec wstawiony w ŚRODEK toru: bez teleportu, w komorze, ze swoim zwrotem.
   *
   * Kotwica stoi blisko szyby (x = 0,9 m), więc carving o promieniu dobranym do
   * całej komory na pewno by z niej wyszedł — to jest ten przypadek, dla którego
   * wzorzec jest zmniejszany, zamiast przycinany waypoint po waypoincie.
   */
  const host = defineClip({
    id: 'gospodarz',
    waypoints: [
      { t: 0, at: { x: 0.9, y: FLIGHT_ALTITUDE, z: 0 } },
      { t: 1, at: { x: 0.9, y: FLIGHT_ALTITUDE, z: 0.2 } },
      { t: 2, at: { x: 0.9, y: FLIGHT_ALTITUDE, z: 0.4 } },
    ],
  });
  const carving = PATTERNS.find((p) => p.id === 'carve').make({ ...PATTERNS.find((p) => p.id === 'carve').options });
  const woven = insertPattern(host, 1, carving);
  const insertedWaypoints = woven.waypoints.slice(2, woven.waypoints.length - 1);

  // Czasy muszą zostać ściśle rosnące, inaczej defineClip odrzuci cały tor.
  const weaveRetimes =
    woven.waypoints.every((k, i) => i === 0 || k.t > woven.waypoints[i - 1].t) &&
    woven.waypoints.length === host.waypoints.length + carving.waypoints.length - 1;

  // Wejście we wzorzec jest kotwicą, więc na złączeniu nie ma przeskoku położenia.
  const step = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const weaveSteps = woven.waypoints.slice(1).map((k, i) => step(k.at, woven.waypoints[i].at));
  const weaveHasNoJump = Math.max(...weaveSteps) < 2 * FLIGHT_LIMIT.radius;

  const insideChamber = (at) => step(clampToChamber(at, FLIGHT_LIMIT), at) < 1e-9;
  const weaveStaysInChamber = woven.waypoints.every((k) => insideChamber(k.at));
  // Wstawione waypointy niosą KURS wzorca, a nie jego regułę zwrotu.
  const weaveCarriesFacing = insertedWaypoints.every((k) => !k.facing && Number.isFinite(k.heading));

  /*
   * Eagle niesie kurs tylko na waypoincie 0, który przy wstawianiu przepada (zastępuje
   * go kotwica). Pierwszy wstawiony waypoint ma go więc dostać wprost, a pierwszy
   * waypoint gospodarza ZA wstawką — zachować swój dawny kurs, zamiast odziedziczyć
   * kurs wzorca. Gospodarz niesie kurs tylko na waypoincie 0, żeby przypięcie miało
   * co robić.
   */
  const headedHost = { ...host, waypoints: host.waypoints.map((k, i) => (i === 0 ? { ...k, heading: 30 } : k)) };
  const eagleMade = PATTERNS.find((p) => p.id === 'eagle').make({});
  const eagleWoven = insertPattern(headedHost, 1, eagleMade);
  const afterWeave = eagleWoven.waypoints.length - 1;
  const weaveKeepsHeadings =
    headingAt(eagleWoven, 2) === headingAt(eagleMade, 1) && headingAt(eagleWoven, afterWeave) === 30;

  /*
   * Kontrola negatywna: BEZ zmniejszania ten sam wzorzec przesunięty na kotwicę
   * wychodzi za szybę. Gdyby nie wychodził, reguła wyżej nie mierzyłaby niczego —
   * przechodziłaby także wtedy, gdyby skalowania w ogóle nie było.
   */
  const unscaled = carving.waypoints.map((k) => ({
    x: host.waypoints[1].at.x + (k.at.x - carving.waypoints[0].at.x),
    y: host.waypoints[1].at.y + (k.at.y - carving.waypoints[0].at.y),
    z: host.waypoints[1].at.z + (k.at.z - carving.waypoints[0].at.z),
  }));
  const unscaledWouldEscape = unscaled.some((at) => !insideChamber(at));

  // Wstawione waypointy nie niosą własnej pozycji — sylwetka ma płynąć z kotwicy.
  const weaveInheritsPose = insertedWaypoints.every((k) => !k.poseId && !k.tune);

  /*
   * 28. Orientacja na torze PIONOWYM obraca się ciągle, a nie przewraca o pół.
   *
   * `heading` obraca wyłącznie wokół pionu, a tryb `tangent` liczył go z rzutu
   * kierunku lotu na poziom. Na pętli pionowej taki rzut zachowuje sam ZNAK ruchu
   * w poziomie: Eagle miał dokładnie dwa kursy, -165 i 15 stopni, i przewracał
   * sylwetkę o 180 stopni w punkcie zwrotnym. Carving tego nie łapał, bo jest
   * poziomy i rzut niczego tam nie gubi.
   */
  const orientationWalk = (clip, samples = 240) => {
    let worst = 0;
    let previous = null;
    for (let i = 0; i <= samples; i += 1) {
      const shot = sampleClip(clip, (i / samples) * clipDuration(clip), POSES[0]);
      if (previous) worst = Math.max(worst, previous.angleTo(shot.orientation));
      previous = shot.orientation.clone();
    }
    return THREE.MathUtils.radToDeg(worst);
  };
  const eagleClip = PATTERNS.find((x) => x.id === 'eagle').make({});
  const eagleStep = orientationWalk(eagleClip);
  const eagleTurnsSmoothly = eagleStep < 15;

  /*
   * Eagle to przelot po pętli pionowej w TEJ SAMEJ pozycji — na brzuchu, od
   * startu po szczyt i z powrotem. Zmienia się miejsce w tunelu, nie ułożenie
   * ciała. (Wcześniej wzorzec obracał sylwetkę o 360 stopni w pitch, co dawało
   * head-down na szczycie — to nie jest ta figura.)
   */
  const turnAtHalf = (clip) =>
    THREE.MathUtils.radToDeg(
      sampleClip(clip, 0, POSES[0]).orientation.angleTo(
        sampleClip(clip, 0.5 * clipDuration(clip), POSES[0]).orientation
      )
    );
  const eagleKeepsPose = turnAtHalf(eagleClip) < 1;

  // Kontrola negatywna: ten sam pomiar na carvingu, który SIĘ obraca, daje pół
  // obrotu. Inaczej reguła wyżej przeszłaby także przy próbce, która w ogóle
  // nie czyta orientacji.
  const eagleHalfTurn = turnAtHalf(PATTERNS.find((x) => x.id === 'carve').make({ facing: 'inface' })) > 150;

  /*
   * 28d. Wzorzec wstawiony w tor o INNYM trybie zwrotu nie przewraca sylwetki.
   *
   * Otwarte 2026-09-11: Eagle wstawiony w carving in face dawał na złączeniu
   * skok rzędu 130-180 stopni, bo dwie reguły renderowania stykały się bez
   * żadnego przejścia. Od kiedy wzorce wpisują kąty, nie ma czego stykać.
   */
  const weaveHost = PATTERNS.find((x) => x.id === 'carve').make({ facing: 'inface' });
  const weaveMixed = insertPattern(weaveHost, 1, PATTERNS.find((x) => x.id === 'eagle').make({}));
  const weaveFlip = orientationWalk(weaveMixed, 480);
  const weaveHasNoFlip = weaveFlip < 15;

  // Regres: tor POZIOMY ma zostać dokładnie taki, jaki był.
  const carveClip = PATTERNS.find((x) => x.id === 'carve').make({ facing: 'inface' });
  const carveStaysSmooth = orientationWalk(carveClip) < 15;

  /*
   * 28b. Kurs ZAPISANY w waypoincie rządzi próbką.
   *
   * Tor `fixed`, kurs 0 na starcie i 180 na końcu. Reguł `facing` już nie ma,
   * więc gdyby kurs z waypointów był ignorowany, sylwetka stałaby nieruchomo.
   */
  const oriented = defineClip({
    id: 'orientowany',
    waypoints: [
      { t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, heading: 0 },
      { t: 1, at: { x: 0.5, y: FLIGHT_ALTITUDE, z: 0 }, heading: 180 },
    ],
  });
  // Kierunek POZIOMY osi ciała — to jego obraca kurs. Oś belly stoi 20,5 stopnia
  // nad poziomem, więc kąt samych osi po pół obrocie wynosi 139, nie 180.
  const axisOf = (clip, t) => {
    const shot = sampleClip(clip, t, POSES[0]);
    const axis = localAxis(shot.pose).applyQuaternion(shot.orientation);
    return axis.setY(0).normalize();
  };
  const bodyDrivesOrientation =
    THREE.MathUtils.radToDeg(axisOf(oriented, 0).angleTo(axisOf(oriented, 0.999))) > 170;

  // Kontrola negatywna: ten sam tor BEZ kursu na waypointach stoi w miejscu.
  const withoutBody = defineClip({ ...oriented, waypoints: oriented.waypoints.map(({ heading: _h, ...k }) => k) });
  const withoutBodyStaysPut =
    THREE.MathUtils.radToDeg(axisOf(withoutBody, 0).angleTo(axisOf(withoutBody, 0.999))) < 1;

  /*
   * 28c. Kurs z waypointu rysuje się DOKŁADNIE jak kurs w starym trybie `fixed`.
   *
   * Wzorcem jest `clip.PRZED.mjs`, dla wszystkich czterech pozycji: ułożenie
   * idzie z `body` pozycji w kolejności `XYZ`, kurs obraca je z zewnątrz wokół
   * pionu. Inna kolejność albo inne złożenie rozjechałoby się tu o dziesiątki
   * stopni przy belly i back.
   */
  const headingLike = (h, pose, old) =>
    (old ? sampleClipOld : sampleClip)(
      (old ? defineClipOld : defineClip)({
        id: `kurs-${h}`,
        facing: 'fixed',
        waypoints: [
          { t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, heading: h },
          { t: 1, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, heading: h },
        ],
      }),
      0,
      pose
    ).orientation;
  const yawMatchesHeading = POSES.every((pose) =>
    [0, 40, 130, -75].every(
      (h) => THREE.MathUtils.radToDeg(headingLike(h, pose, true).angleTo(headingLike(h, pose, false))) < 0.01
    )
  );

  // Kontrola negatywna: INNY kurs daje inną orientację — inaczej porównanie
  // przechodziłoby przez to, że obie strony ignorują liczbę.
  const yawActuallyTurns =
    THREE.MathUtils.radToDeg(headingLike(40, POSES[0], false).angleTo(headingLike(100, POSES[0], false))) > 50;

  /*
   * 29. Orbita pionowa idzie od siatki po sufit i NIE przecina siatki.
   *
   * Zacisk dotyczy waypointów, nie toru — krzywa między waypointami wybrzusza się na
   * zewnątrz. Przy pętli rozciągniętej na całą wysokość to wybrzuszenie na dole
   * szłoby przez siatkę, a flyer nie ma prawa jej przeciąć. Mierzymy KRZYWĄ,
   * nie waypointy, bo to ona jest torem lotu.
   */
  const eagleFull = PATTERNS.find((x) => x.id === 'eagle').make({});
  const eagleYs = Array.from({ length: 2001 }, (_, i) =>
    positionAt(eagleFull, (i / 2000) * clipDuration(eagleFull)).y
  );
  const eagleLow = Math.min(...eagleYs);
  const eagleHigh = Math.max(...eagleYs);
  const eagleClearsNet = eagleLow >= FLIGHT_LIMIT.minY - 1e-6;
  const eagleUsesHeight =
    eagleHigh - eagleLow > (FLIGHT_LIMIT.maxY - FLIGHT_LIMIT.minY) * 0.97;

  /*
   * Kontrola negatywna: figura MUSI być elipsą, nie okręgiem. Tunel jest wyraźnie
   * wyższy niż szerszy, więc okrąg wziąłby mniejszą półoś — szerokość komory —
   * i zmarnował wysokość. Mierzymy rozpiętość poziomą i pionową samej krzywej:
   * jeśli są równe, półosi nie rozdzielono i reguła wyżej niczego nie pilnuje.
   */
  const eagleSpread = Array.from({ length: 2001 }, (_, i) =>
    positionAt(eagleFull, (i / 2000) * clipDuration(eagleFull))
  );
  const eagleWide =
    Math.max(...eagleSpread.map((q) => Math.hypot(q.x, q.z))) * 2;
  const eagleIsEllipse = eagleHigh - eagleLow > eagleWide * 1.5;

  /*
   * 30. Generatory WPISUJĄ kąty, zamiast ustawiać regułę zwrotu.
   *
   * Suma NAJKRÓTSZYCH kroków kąta wokół zamkniętego toru. Pełne okrążenie daje
   * 360; sumowanie różnic wprost dałoby zero, bo kąty się zawijają.
   */
  const carried360 = (clip) => {
    const angles = clip.waypoints.map((_, i) => headingAt(clip, i));
    const total = angles.reduce((sum, a, i) => (i === 0 ? 0 : sum + shortest(angles[i - 1], a)), 0);
    return Math.abs(Math.abs(total + shortest(angles[angles.length - 1], angles[0])) - 360) < 5;
  };

  // Carving głową do środka: pełne 360 w yaw na okrążenie.
  const carved = PATTERNS.find((p) => p.id === 'carve').make({ facing: 'inface' });
  const carveTurnsFully = carried360(carved);

  // Turn w miejscu: kurs co krok, pełny obrót.
  const turnTurnsFully = carried360(PATTERNS.find((p) => p.id === 'turn').make({}));

  // Orbita pionowa nie niesie ułożenia — to daje pozycja — tylko kurs, raz, na waypoincie 0.
  const orbit = PATTERNS.find((p) => p.id === 'eagle').make({ pose: POSES[0] });
  const orbitStaysOnBelly =
    orbit.waypoints.every((k) => !k.body) &&
    orbit.waypoints.filter((k) => Number.isFinite(k.heading)).length === 1 &&
    Number.isFinite(orbit.waypoints[0].heading);

  /*
   * „Głową do osi" we WSZYSTKICH kategoriach pozycji. Kurs zależy od przodu
   * pozycji — back patrzy głową w przeciwną stronę niż belly — więc carving
   * wygenerowany dla każdej z nich musi celować głową w oś.
   */
  const aimOffFor = (clip, pose, want) => {
    let worst = 0;
    for (const waypoint of clip.waypoints) {
      const shot = sampleClip(clip, waypoint.t, pose);
      const rig = buildRig(pose, { applyBodyOrientation: false });
      const axis = rig.position.head.clone().sub(rig.position.pelvis).normalize().applyQuaternion(shot.orientation);
      const front = Math.hypot(axis.x, axis.z) >= 0.5 ? axis : gazeDirection(rig).applyQuaternion(shot.orientation);
      const flat = new THREE.Vector2(front.x, front.z).normalize();
      const toAxis = new THREE.Vector2(-waypoint.at.x, -waypoint.at.z).normalize();
      worst = Math.max(worst, Math.abs(flat.dot(toAxis) - want));
    }
    return worst;
  };
  const carveAimsForEveryPose = POSES.every(
    (pose) => aimOffFor(PATTERNS.find((p) => p.id === 'carve').make({ facing: 'inface', pose }), pose, 1) < 0.02
  );
  // Kontrola negatywna: kurs policzony BEZ przodu pozycji chybia przy back.
  const backPose = POSES.find((p) => p.orientation === 'back');
  const aimWithoutFrontMisses =
    aimOffFor(aimAtAxis(PATTERNS.find((p) => p.id === 'carve').make({ facing: 'fixed', pose: backPose })), backPose, 1) > 0.5;

  /*
   * Wpisany `yaw` ma NAPRAWDĘ celować głową w oś tunelu, nie tylko rozłożyć się
   * równo. Pełne 360 na okrążeniu wyszłoby tak samo, gdyby flyer patrzył
   * w ścianę — a to jest inna figura zawodnicza. Mierzymy oś ciała po obrocie,
   * czyli to, co zobaczy scena.
   */
  const carveAimOff = (clip, want) => {
    let worst = 0;
    for (const waypoint of clip.waypoints) {
      const shot = sampleClip(clip, waypoint.t, POSES[0]);
      const dir = localAxis(shot.pose).applyQuaternion(shot.orientation);
      const flat = new THREE.Vector2(dir.x, dir.z).normalize();
      const toAxis = new THREE.Vector2(-waypoint.at.x, -waypoint.at.z).normalize();
      worst = Math.max(worst, Math.abs(flat.dot(toAxis) - want));
    }
    return worst;
  };
  const carveHeadsForAxis = carveAimOff(carved, 1) < 0.02;

  // Kontrola negatywna: out face celuje DOKŁADNIE odwrotnie.
  const carveOutfaceAimsAway =
    carveAimOff(PATTERNS.find((p) => p.id === 'carve').make({ facing: 'outface' }), -1) < 0.02;

  /*
   * 30b. Pozycja położona na waypoint trzyma głowę tam, gdzie była.
   *
   * Orientacja jest daną toru, więc sama podmiana pozycji zmieniałaby tylko
   * stawy: back na carvingu belly in face leżałby twarzą w dół i patrzył
   * w ścianę. Mierzymy to samo, co przy carvingu — oś ciała po obrocie ma
   * celować w oś tunelu — ale od waypointu zmiany w przód i z pozycją back.
   */
  const panelBelly = (c, i) => rollPose(c, i) ?? POSES[0];
  const aimFrom = (clip, from, want) => {
    let worst = 0;
    for (const waypoint of clip.waypoints.slice(from)) {
      const i = clip.waypoints.indexOf(waypoint);
      const shot = sampleClip(clip, waypoint.t, POSES[0], { poseOf: panelBelly });
      const axis = localAxis(panelBelly(clip, i)).applyQuaternion(shot.orientation);
      const flat = new THREE.Vector2(axis.x, axis.z).normalize();
      const toAxis = new THREE.Vector2(-waypoint.at.x, -waypoint.at.z).normalize();
      worst = Math.max(worst, Math.abs(flat.dot(toAxis) - want));
    }
    return worst;
  };
  const backOnCarve = setWaypointPoseTurned(carved, 3, 'back-neutral', panelBelly);
  const poseKeepsAim = aimFrom(backOnCarve, 3, 1) < 0.02;
  const poseLandsOnBack = backOnCarve.waypoints.slice(3).every((_, j) => panelBelly(backOnCarve, 3 + j).id === 'back-neutral');
  const poseLeavesEarlier = backOnCarve.waypoints.slice(0, 3).every((k, i) => k === carved.waypoints[i]);

  /*
   * Głowa belly i back celuje w to samo miejsce — różnią się tym, na którą
   * stronę patrzy TWARZ. Sam kierunek głowy przeszedłby więc także wtedy, gdyby
   * back leżał twarzą w dół. Mierzymy wzrok: na plecach ma patrzeć w górę.
   */
  const faceUpFrom = (clip, from) =>
    Math.min(
      ...clip.waypoints.slice(from).map((waypoint) => {
        const i = clip.waypoints.indexOf(waypoint);
        const shot = sampleClip(clip, waypoint.t, POSES[0], { poseOf: panelBelly });
        const rig = buildRig(panelBelly(clip, i), { applyBodyOrientation: false });
        return gazeDirection(rig).applyQuaternion(shot.orientation).y;
      })
    );
  const poseFacesUp = faceUpFrom(backOnCarve, 3) > 0.5;

  /*
   * Kontrola negatywna: SAMA podmiana pozycji, bez poprawki kursu, kładzie back
   * twarzą do góry (ułożenie niesie pozycja), ale głową DO ŚCIANY — przód back
   * jest odwrócony o pół obrotu względem belly.
   */
  const poseAloneFacesDown = aimFrom(setWaypointPose(carved, 3, 'back-neutral'), 3, 1) > 1.5;

  /*
   * Waypoint za zasięgiem — z własną pozycją — nie rusza się. Bez przypięcia
   * odziedziczyłaby już obrócone kąty i zmiana na waypoincie 3 obracałaby
   * sylwetkę także na waypoincie 6, gdzie obowiązuje zupełnie inna pozycja.
   */
  /*
   * Tor, w którym kąty ma TYLKO pierwszy waypoint — reszta dziedziczy. Na carvingu
   * kąty ma każdy waypoint, więc przypięcie nie miałoby tam czego robić i reguła
   * przechodziłaby także bez niego (sprawdzone mutacją).
   */
  const inherited = {
    ...carved,
    waypoints: carved.waypoints.map((k, i) => {
      const { heading: _h, ...rest } = k;
      return i === 0 ? { ...rest, heading: 0 } : rest;
    }),
  };
  const sitLater = setWaypointPose(inherited, 6, 'sit-neutral');
  const beforeSix = sampleClip(sitLater, sitLater.waypoints[6].t, POSES[0], { poseOf: panelBelly }).orientation;
  const afterSix = sampleClip(
    setWaypointPoseTurned(sitLater, 3, 'back-neutral', panelBelly),
    sitLater.waypoints[6].t,
    POSES[0],
    { poseOf: panelBelly }
  ).orientation;
  const poseStopsAtNextPose = THREE.MathUtils.radToDeg(beforeSix.angleTo(afterSix)) < 0.01;

  /*
   * 30c. Zacisk komory liczy się z TEGO obrotu, który się rysuje.
   *
   * Sylwetka nie jest okrągła — belly sięga dalej wzdłuż ciała niż w bok —
   * więc to, jak blisko szyby wolno podejść, zależy od obrotu. Zacisk liczony
   * z reguły, a rysunek z kursu waypointu, rozjechałyby się przy każdym ręcznie
   * obróconym kursie. Wzorcem jest stary kod z tym samym kursem w trybie `fixed`.
   */
  const clampTwin = (d) => {
    const rotated = {
      ...carved,
      waypoints: carved.waypoints.map((k) => ({ ...k, heading: k.heading + d })),
    };
    const legacyFixed = defineClipOld({
      id: 'zacisk-stary',
      closed: true,
      facing: 'fixed',
      waypoints: carved.waypoints.map((k) => ({ ...k, heading: k.heading + d })),
    });
    const now = scaleClipTo(rotated, 5, flightLimit(POSES[0]), POSES[0]).waypoints;
    const then = scaleClipToOld(legacyFixed, 5, flightLimitOld(POSES[0]), POSES[0]).waypoints;
    return {
      drift: Math.max(...now.map((k, i) => Math.hypot(k.at.x - then[i].at.x, k.at.z - then[i].at.z))),
      waypoints: now,
    };
  };
  const clampFollowsBody = [45, 90].every((d) => clampTwin(d).drift < 1e-9);

  // Kontrola negatywna: obrót NAPRAWDĘ zmienia zacisk. Inaczej porównanie wyżej
  // przechodziłoby także przy zacisku, który obrót ignoruje w obu wersjach.
  const clampDependsOnYaw = (() => {
    const a = clampTwin(0).waypoints;
    const b = clampTwin(90).waypoints;
    return Math.max(...a.map((k, i) => Math.hypot(k.at.x - b[i].at.x, k.at.z - b[i].at.z))) > 0.05;
  })();

  /*
   * Kontrola negatywna: linia NIE rusza orientacji — to kurs, nie obrót ciała.
   * Bez niej „generatory wpisują kąty" przeszłoby też wtedy, gdyby wpisywały je
   * wszędzie, także tam, gdzie ciało ma stać spokojnie.
   */
  const straightLine = PATTERNS.find((p) => p.id === 'line-forward').make({});
  const lineLeavesBodyAlone = straightLine.waypoints.every((k) => !k.body && !Number.isFinite(k.heading));

  /*
   * 31. Stary tor wypala się w kurs BEZ zmiany wyglądu.
   *
   * To jest jedyna gwarancja, że zmiana nie przepisze cudzej pracy po cichu.
   * „Przed" bierzemy z realnego kodu sprzed wpięcia (`clip.PRZED.mjs`).
   *
   * Na waypointach wypalenie liczy kurs tą samą ścieżką (`headingFor`), więc wolno
   * żądać zgodności co do setnych stopnia. Między waypointami stary kurs liczył się
   * z BIEŻĄCEGO miejsca na krzywej, a wypalony idzie liniowo między waypointami —
   * różnica to dyskretyzacja, mierzona osobno.
   */
  const alwaysBelly = () => POSES[0];
  const legacyCircle = {
    id: 'stary-inface',
    closed: true,
    facing: 'inface',
    waypoints: [0, 1, 2, 3].map((i) => ({
      t: i,
      at: {
        x: Math.cos((i / 4) * 2 * Math.PI) * 0.8,
        y: FLIGHT_ALTITUDE,
        z: Math.sin((i / 4) * 2 * Math.PI) * 0.8,
      },
    })),
  };
  const legacyTangent = { ...legacyCircle, id: 'stary-tangent', facing: 'tangent' };
  const bakeDrift = (legacy, times) => {
    const before = defineClipOld(legacy);
    const after = bakeOrientation(defineClip(legacy), alwaysBelly);
    let worst = 0;
    for (const t of times) {
      worst = Math.max(
        worst,
        THREE.MathUtils.radToDeg(
          sampleClipOld(before, t, POSES[0]).orientation.angleTo(sampleClip(after, t, POSES[0]).orientation)
        )
      );
    }
    return worst;
  };
  const waypointTimes = (legacy) => legacy.waypoints.map((k) => k.t);
  const betweenTimes = (legacy) => legacy.waypoints.map((k) => k.t + 0.5);

  const bakeOnWaypoints = bakeDrift(legacyCircle, waypointTimes(legacyCircle));
  const bakeTangentOnWaypoints = bakeDrift(legacyTangent, waypointTimes(legacyTangent));
  const bakeBetweenWaypoints = Math.max(
    bakeDrift(legacyCircle, betweenTimes(legacyCircle)),
    bakeDrift(legacyTangent, betweenTimes(legacyTangent))
  );

  // Po wypaleniu tor nie niesie reguły — ani na sobie, ani na waypointach.
  const baked = bakeOrientation(defineClip(legacyCircle), alwaysBelly);
  const bakeDropsRules = baked.facing === 'fixed' && baked.waypoints.every((k) => !k.facing && Number.isFinite(k.heading));

  /*
   * Kontrola negatywna: wypalony tor nie jest wypalany drugi raz. Bez niej każde
   * wczytanie mogłoby nadpisywać ręcznie poprawiony kurs kursem z reguły.
   */
  const bakeIsIdempotent = bakeOrientation(baked, alwaysBelly) === baked && isLegacy(legacyCircle) && !isLegacy(baked);

  // Asekuracja: kąty `body` z przejściowej wersji gałęzi przechodzą w kurs.
  const transitional = bakeOrientation(
    defineClip({ id: 'przejsciowy', waypoints: [{ t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 } }] }),
    alwaysBelly
  );
  const bodyYawBecomesHeading = (() => {
    const clip = { ...transitional, waypoints: [{ ...transitional.waypoints[0], body: { pitch: 90, yaw: 37, roll: 0 } }] };
    const out = bakeOrientation(clip, alwaysBelly);
    return out.waypoints[0].heading === 37 && !out.waypoints[0].body;
  })();

  /*
   * Nowe tory nie niosą reguły. Inaczej po zapisie i wczytaniu byłyby wzięte
   * za stare i wypalone od nowa — a przeliczony kurs nadpisałby ręczne poprawki.
   */
  const newTracksCarryNoRule =
    emptyClip().facing === 'fixed' && PATTERNS.every((p) => !isLegacy(p.make(p.options)));

  const rollAxis = BODY_TUNABLE.find((c) => c.path === 'body.roll');

  /*
   * Ułożenie ciała (`body` pozycji) to pierwsza sekcja strojenia, „Ciało",
   * z pełnym ±180 na każdej osi. Miednicy nie ma ani w strojeniu, ani wśród
   * uchwytów: jest korzeniem rigu, więc każdy jej kąt obracał CAŁĄ sylwetkę —
   * dokładnie to samo, co „Ciało", tylko drugim zapisem.
   */
  const selfSection = TUNABLE_GROUPS[0];
  const selfSectionIsBody =
    selfSection?.label === 'Ciało' &&
    selfSection.controls.map((c) => c.path).join(',') === 'body.pitch,body.yaw,body.roll' &&
    // Z miednicy w strojeniu są wyłącznie kąty lokalne (`local` w joints.js); tilt/roll/turn obracają
    // całą sylwetkę jak „Ciało”.
    TUNABLE.filter((c) => c.group === 'pelvis').map((c) => c.angle).join(',') ===
      JOINT_GROUPS.pelvis.local.join(',') &&
    !HANDLES.some(([a]) => a === 'pelvis');
  // Kontrola negatywna: sekcja ma realne kontrolki z pełnym zakresem, nie pustą listę.
  const selfAxesFullTurn =
    selfSection?.controls.length === 3 && selfSection.controls.every((c) => c.min === -180 && c.max === 180);
  const bodyAxesFullTurn =
    BODY_TUNABLE.length === 3 && rollAxis.min === -180 && rollAxis.max === 180;

  const panelFillsLeadingGap =
    sampleClip(emptyClip(), 0, POSES[3], { poseOf: appPoseOf(POSES[3]) }).pose?.id ===
    POSES[3].id;

  /*
   * 25. Dołożony waypoint dziedziczy pozycję, zamiast ją kopiować.
   *
   * Kopia zamieniała punkt zmiany w N powtórzeń — a wtedy późniejsza zmiana
   * pozycji na waypoincie 5 nie ruszała już waypointów 6+.
   */
  const appended = appendWaypoint(setWaypointPose(emptyClip(), 0, 'back-neutral'));
  const appendStaysEmpty = !appended.waypoints[1].poseId && !appended.waypoints[1].tune;
  const appendStillResolves = poseIdAt(appended, 1)?.poseId === 'back-neutral';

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
    [`waypoint wraca sobą (rozjazd ${recall.toExponential(1)} m)`, recall < 1e-9],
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
    ['zwrot ustawiony na waypoincie wygrywa z trybem klipu', perWaypoint],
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
    [`turn obraca się o pełny obrót (${spinTotal.toFixed(1)}°, kontrola negatywna)`, spinsFully],
    [
      `jeden waypoint — stan domyślny — próbkuje się bez wywalania` +
        `${staticBroke ? ` (${staticBroke})` : ''}`,
      staticBroke === '',
    ],
    [
      `zacisk zawraca każdy punkt do wnętrza komory${escaped ? ` (uciekło ${escaped}/500)` : ''}`,
      escaped === 0,
    ],
    ['edycja waypointu nie rusza pozostałych ani klipu wyjściowego', others && sourceIntact],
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
    [
      `strojenie waypointu przechodzi płynnie do następnego ` +
        `(łokieć ${bendStart.toFixed(1)}° -> ${bendMid.toFixed(1)}° -> ${bendEnd.toFixed(1)}°)`,
      tuneFlows,
    ],
    ['bez strojenia waypointu kąt stoi w miejscu (kontrola negatywna)', tuneMattersForBlend],
    ['zastosowanie waypointu do wszystkich zmienia sylwetkę, nie kurs', spreadSame && spreadKeepsTrack],
    ['liczba waypointów wzorca jest sterowalna', denseOk],
    [
      `zacisk waypointu liczy się z jego sylwetki (strojenie zacisnęło o ${(clampGain * 1000).toFixed(0)} mm)`,
      clampUsesWaypointPose,
    ],
    ['zastosowanie do wszystkich dzieli jedno strojenie, nie kopie', sharesOneTune],
    [`„od tego waypointu w przód" nie rusza wcześniejszych (${forwardShape})`, forwardOnly],
    ['zasięg naprawdę ogranicza (kontrola negatywna)', rangeMatters],
    ['zdjęcie pozycji z waypointu zabiera jego strojenie', noOrphanTune],
    ['strojenie gołego waypointu przypina mu pozycję z panelu', pinsPose],
    ['waypoint z własną pozycją nie daje jej podmienić (kontrola negatywna)', keepsOwnPose],
    ['skasowana pozycja znika z waypointów toru razem ze strojeniem', purgeWorks],
    ['kasowanie nie rusza waypointów z inną pozycją (kontrola negatywna)', purgeIsTargeted],
    ['podmiana pozycji strojenie zostawia (kontrola negatywna)', swapKeepsTune],
    ['zapisany tor kopiuje strojenie, nie dzieli referencji', tuneCopied],
    ['pętla nie schodzi poniżej trzech waypointów', flooredOk],
    ['pozycja waypointu obowiązuje od niego w przód, aż do następnej zmiany', inheritsForward],
    ['sylwetka na torze nie zależy od pozycji wybranej w panelu', panelIrrelevant],
    ['trzy osie obrotu ciała są niezależne na belly, back, sit i head-down', bodyAxesIndependent],
    ['osobliwość Eulera siedzi na yaw=±90, nie na pozycjach bazowych (kontrola negatywna)', gimbalSitsOnYaw],
    ['każda oś obrotu ciała ma pełne ±180', bodyAxesFullTurn],
    ['pierwsza sekcja strojenia to Ciało z body pozycji; z miednicy w strojeniu jest tylko podwinięcie, w uchwytach jej nie ma', selfSectionIsBody],
    ['Ciało ma trzy osie, każda z pełnym ±180 (kontrola negatywna)', selfAxesFullTurn],
    [`orientacja na pętli pionowej nie skacze (największy skok ${eagleStep.toFixed(1)}°)`, eagleTurnsSmoothly],
    ['Eagle leci całą pętlę w tej samej pozycji', eagleKeepsPose],
    ['ten sam pomiar na carvingu daje pół obrotu (kontrola negatywna)', eagleHalfTurn],
    ['tor poziomy zostaje gładki jak był', carveStaysSmooth],
    [`Eagle wstawiony w carving nie przewraca sylwetki na złączeniu (${weaveFlip.toFixed(1)}°)`, weaveHasNoFlip],
    ['carving wpisuje pełne 360 w yaw na okrążenie', carveTurnsFully],
    ['turn wpisuje pełne 360 w yaw', turnTurnsFully],
    ['carving in face celuje głową w oś tunelu', carveHeadsForAxis],
    ['carving out face celuje odwrotnie (kontrola negatywna)', carveOutfaceAimsAway],
    ['back położony na carvingu dalej celuje głową w oś', poseKeepsAim],
    ['od waypointu zmiany w przód obowiązuje back', poseLandsOnBack],
    ['waypointy przed zmianą pozycji zostają nietknięte', poseLeavesEarlier],
    ['back położony na carvingu leży twarzą do góry', poseFacesUp],
    ['sama podmiana pozycji, bez poprawki kursu, kieruje głowę w ścianę (kontrola negatywna)', poseAloneFacesDown],
    ['obrót kończy się na następnej zmianie pozycji', poseStopsAtNextPose],
    ['zacisk komory liczy się z zapisanego obrotu, tak jak liczył się z kursu', clampFollowsBody],
    ['obrót naprawdę zmienia zacisk (kontrola negatywna)', clampDependsOnYaw],
    ['orbita pionowa niesie tylko kurs, raz, na waypoincie 0 — ułożenie daje pozycja', orbitStaysOnBelly],
    ['carving celuje głową w oś we wszystkich kategoriach pozycji', carveAimsForEveryPose],
    ['kurs bez przodu pozycji chybia przy back (kontrola negatywna)', aimWithoutFrontMisses],
    ['linia zostawia orientację w spokoju (kontrola negatywna)', lineLeavesBodyAlone],
    [`na waypointach wypalony in face jest tym samym torem (${bakeOnWaypoints.toFixed(4)}°)`, bakeOnWaypoints < 0.01],
    [`na waypointach wypalony tangent jest tym samym torem (${bakeTangentOnWaypoints.toFixed(3)}°)`, bakeTangentOnWaypoints < 1],
    [
      `między waypointami wypalenie odchodzi tylko o dyskretyzację (${bakeBetweenWaypoints.toFixed(1)}°)`,
      bakeBetweenWaypoints < 5,
    ],
    ['wypalony tor nie niesie reguły ani na sobie, ani na waypointach', bakeDropsRules],
    ['wypalony tor nie jest wypalany drugi raz (kontrola negatywna)', bakeIsIdempotent],
    ['kąty body z przejściowej wersji przechodzą w kurs', bodyYawBecomesHeading],
    ['nowe tory i wzorce nie niosą reguły zwrotu', newTracksCarryNoRule],
    ['kurs zapisany w waypoincie rządzi próbką', bodyDrivesOrientation],
    ['kurs z waypointu rysuje się jak w starym trybie fixed, dla każdej pozycji', yawMatchesHeading],
    ['inny kurs daje inną orientację (kontrola negatywna)', yawActuallyTurns],
    ['bez kursu ten sam tor stoi w miejscu (kontrola negatywna)', withoutBodyStaysPut],
    [`orbita pionowa nie przecina siatki (najniżej ${eagleLow.toFixed(3)} m przy granicy ${FLIGHT_LIMIT.minY.toFixed(3)})`, eagleClearsNet],
    [`orbita pionowa idzie od siatki po sufit (${(eagleHigh - eagleLow).toFixed(2)} m z ${(FLIGHT_LIMIT.maxY - FLIGHT_LIMIT.minY).toFixed(2)})`, eagleUsesHeight],
    [`orbita jest elipsą, nie okręgiem: ${(eagleHigh - eagleLow).toFixed(2)} m w pionie na ${eagleWide.toFixed(2)} m w poziomie (kontrola negatywna)`, eagleIsEllipse],
    ['wzorzec wstawiony w środek toru przelicza czasy dalszych waypointów', weaveRetimes],
    ['na złączeniu z wzorcem nie ma przeskoku położenia', weaveHasNoJump],
    ['wstawiony wzorzec mieści się w komorze w całości', weaveStaysInChamber],
    ['bez zmniejszania ten sam wzorzec wyszedłby za szybę (kontrola negatywna)', unscaledWouldEscape],
    ['wstawiony wzorzec niesie swój kurs, a nie regułę zwrotu', weaveCarriesFacing],
    ['kurs wzorca wchodzi na pierwszą wstawiony waypoint, gospodarz za wstawką zachowuje swój', weaveKeepsHeadings],
    ['wstawione waypointy dziedziczą sylwetkę z kotwicy', weaveInheritsPose],
    ['rozprowadzenie z waypointu dziedziczącego niesie jego pozycję, nie pustkę', spreadCarriesInherited],
    ['panel nadal wypełnia waypoint bez punktu zmiany nad sobą (kontrola negatywna)', panelFillsLeadingGap],
    ['dziedziczenie nie sięga wstecz (kontrola negatywna)', noBackwardInherit],
    ['dołożony waypoint dziedziczy pozycję zamiast ją kopiować', appendStaysEmpty],
    ['dołożony waypoint nadal ma pozycję do pokazania (kontrola negatywna)', appendStillResolves],
    ['przyciski wzorców mają różne id', patternIds.size === PATTERNS.length],
  ];

  for (const [name, pass] of rules) {
    console.log(`   ${pass ? 'OK  ' : 'FAIL'}  ${name}`);
    if (!pass) failed++;
  }
}

/** Zapieczony carving: `n` waypointów na okręgu, jako pętla. */
function circleClip(n, radius, facing) {
  return defineClip({
    id: `kontrola-okrag-${n}-${facing}`,
    closed: true,
    facing,
    waypoints: Array.from({ length: n }, (_, i) => {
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

/** Największa wartość `measure` na całej krzywej, nie tylko w waypointach. */
function maxDeviation(clip, measure, samples = 2000) {
  const curve = clipCurve(clip);
  let worst = 0;
  for (let i = 0; i <= samples; i++) {
    worst = Math.max(worst, measure(curve.getPoint(i / samples)));
  }
  return worst;
}

/**
 * Kontrakt danych: JSON Schema i wierność serializacji.
 *
 * Backend będzie walidował zapisy tym samym schematem, co klient rysuje. Jeśli
 * schemat w repo przeterminuje się względem `JOINT_GROUPS`, rozjazd będzie
 * cichy: serwer przyjmie pozycję z nowym stawem, a przeglądarka wywali się
 * dopiero przy rysowaniu. Dlatego świeżość schematu jest asercją, nie zwyczajem.
 */
{
  console.log('\nKontrakt danych');

  const schemaDir = path.join(HERE, '..', 'schema');
  const stale = Object.entries(SCHEMA_FILES).filter(([file, build]) => {
    const onDisk = fs.readFileSync(path.join(schemaDir, file), 'utf8');
    return onDisk !== `${JSON.stringify(build(), null, 2)}\n`;
  });

  /*
   * Kontrola negatywna: dorzucony staw MUSI zmienić schemat. Bez tego test
   * porównywałby plik sam ze sobą i przechodził nawet wtedy, gdy generator
   * przestał czytać `JOINT_GROUPS`.
   */
  const doctored = poseSchema({ ...JOINT_GROUPS, zmyslony: { rot: [['kat', 'x', 1]] } });
  const noticesNewJoint =
    JSON.stringify(doctored) !== JSON.stringify(poseSchema()) &&
    Boolean(doctored.properties.joints.properties.zmyslony);

  /*
   * Serializacja musi być WIERNA — razem z zerami. `poseToSource` celowo je
   * pomija (plik ma się czytać jak notatka), więc gdyby to on karmił backend,
   * "łokieć 0" i "łokieć nieustawiony" stałyby się nierozróżnialne.
   */
  const withZero = definePose({
    id: 'kontrola-zero',
    name: 'Kontrola zero',
    category: 'belly',
    body: { pitch: 90, roll: 0, yaw: 0 },
    joints: { elbow: { bend: 0 }, left: { knee: { bend: 12.5 } } },
  });
  const round = poseToJSON(withZero);
  const zeroKept = round.joints.elbow?.bend === 0;
  const sidesKept = round.joints.left?.knee?.bend === 12.5;
  const poseFaithful = JSON.stringify(poseToJSON(definePose(round))) === JSON.stringify(round);

  // Ten sam wymóg dla toru: waypointy, pętla i zwrot przechodzą tam i z powrotem.
  const track = circleClip(6, 1, 'inface');
  const clipFaithful =
    JSON.stringify(clipToJSON(defineClip(clipToJSON(track)))) === JSON.stringify(clipToJSON(track));

  // Poza zapisana przez `poseToSource` gubi zera — dowód, że nie nadaje się
  // jako zapis do bazy, i asercja, która upadnie, gdyby ktoś je tam dołożył.
  const sourceDropsZero = !poseToSource(withZero).includes('elbow');

  /*
   * Zapis w trybie prywatnym rzuca. Brak zapisu jest do przeżycia, wywalona
   * aplikacja nie — więc to musi przejść po cichu, a nie wybuchnąć. Właścicielem
   * tej gwarancji jest `data/store.js` (Task 8 oprze na niej kopię awaryjną),
   * nie `repo.js` — ten drugi mówi dziś do `fetch`, nie do `localStorage`, więc
   * podstawianie mu magazynu nic by już nie sprawdzało.
   */
  globalThis.localStorage = {
    getItem: () => {
      throw new Error('zablokowane dane witryny');
    },
    setItem: () => {
      throw new Error('zablokowane dane witryny');
    },
  };
  const { read } = await import('../src/data/store.js');
  let survivesBlockedStorage = false;
  try {
    survivesBlockedStorage = read('dowolny-klucz', []).length === 0;
  } catch {
    survivesBlockedStorage = false;
  }

  const rules = [
    ['zablokowany localStorage nie wywraca wczytywania', survivesBlockedStorage],
    [
      `schematy w repo są świeże${stale.length ? ` (przeterminowane: ${stale.map(([f]) => f).join(', ')})` : ''}`,
      stale.length === 0,
    ],
    ['nowy staw zmienia schemat (kontrola negatywna)', noticesNewJoint],
    ['poseToJSON zachowuje zera', zeroKept],
    ['poseToJSON zachowuje nadpisania stron', sidesKept],
    ['poza przechodzi zapis i odczyt bez zmian', poseFaithful],
    ['tor przechodzi zapis i odczyt bez zmian', clipFaithful],
    ['poseToSource pomija zera, więc nie jest zapisem do bazy', sourceDropsZero],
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
