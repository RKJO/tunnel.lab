import * as THREE from 'three';
import { resolvePose, deg } from '../poses/schema.js';
import { JOINTS, JOINT_TIPS, JOINT_GROUPS } from '../poses/joints.js';

/**
 * Referencyjny szkielet zbudowany z kątów pozy — czysty three, bez Reacta.
 *
 * To jest kanoniczna interpretacja rekordu pozy. Korzystają z niego weryfikator
 * i retarget (przenosi pozę na kości Mixamo). Gdyby każde liczyło po swojemu,
 * weryfikator sprawdzałby inną pozycję, niż pokazuje model.
 *
 * Wynikiem jest dla każdego stawu OBRÓT, nie sam kierunek. Kierunek to 2 z 3
 * stopni swobody; trzeci — skręt wokół własnej osi kończyny — decyduje o tym,
 * w którą stronę patrzy kolano i łokieć. Wcześniej był nieokreślony.
 *
 * Uwaga na alokacje: poza jest liczona co klatkę, więc `poseRig` pisze do
 * przekazanego bufora zamiast tworzyć nowe wektory 60 razy na sekundę.
 */

const AXIS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

const scratch = {
  q: new THREE.Quaternion(),
  v: new THREE.Vector3(),
  euler: new THREE.Euler(),
};

/**
 * Odbicie obrotu przez płaszczyznę strzałkową (x -> -x).
 *
 * Dzięki temu jedna liczba znaczy to samo po obu stronach: "abduct 90" rozkłada
 * OBA ramiona na zewnątrz, a nie oba w lewo. Odbicie zmienia zwrot obrotu, stąd
 * minus przy y i z.
 */
function mirror(q) {
  q.y = -q.y;
  q.z = -q.z;
  return q;
}

/**
 * Obrót jednego stawu z jego kątów. Kolejność bierze się z joints.js.
 * Wystawione, bo solver chwytania (aim.js) liczy tym samym przejściem
 * kąty -> obrót, którym liczy je scena. Dwie implementacje rozjechałyby się.
 */
export function jointRotation(group, angles, weight, side, out) {
  out.identity();
  const def = JOINT_GROUPS[group];

  for (const [angle, axis, sign, zero = 0] of def.rot) {
    // `zero` przesuwa punkt zerowy suwaka. Siedzi najgłębiej w składaniu, więc
    // przesuwa wyłącznie własny kąt i nie obraca układu pozostałych.
    const value = ((angles[angle] ?? 0) + zero) * sign * weight;
    if (value === 0) continue;
    scratch.q.setFromAxisAngle(AXIS[axis], deg(value));
    // premultiply, bo lista idzie od najbardziej wewnętrznego obrotu
    out.premultiply(scratch.q);
  }

  // Neutralne ustawienie stawu — nakładane NA ZEWNĄTRZ kątów, więc daje
  // q = q_neutral · R(kąty). Skutek jest podwójny: przy kątach na zerze staw
  // stoi w swoim naturalnym ułożeniu, a osie obrotu liczą się względem tego
  // ułożenia, a nie względem układu odziedziczonego po rodzicu.
  //
  // Nie skalujemy wagą: to stałe przesunięcie stawu, a nie część pozy. Stawy
  // rozkładane na kilka kości (kręgosłup, głowa) go nie używają.
  if (def.neutral) {
    for (const [axis, value] of def.neutral) {
      scratch.q.setFromAxisAngle(AXIS[axis], deg(value));
      out.premultiply(scratch.q);
    }
  }

  return side === 'right' ? mirror(out) : out;
}

/** Kąty miednicy z wyzerowanymi kątami lokalnymi — to, na czym wisi tułów. */
const PELVIS_LOCAL_ZERO = Object.fromEntries((JOINT_GROUPS.pelvis.local ?? []).map((a) => [a, 0]));
const withoutLocal = (angles) => ({ ...angles, ...PELVIS_LOCAL_ZERO });

/** Pusty bufor na wynik `poseRig`. Trzymaj go i podawaj z powrotem. */
export function makeRigBuffer() {
  const buf = { position: {}, quaternion: {} };
  for (const { name } of [...JOINTS, ...JOINT_TIPS]) {
    buf.position[name] = new THREE.Vector3();
    buf.quaternion[name] = new THREE.Quaternion();
  }
  buf.position.root = new THREE.Vector3();
  buf.quaternion.root = new THREE.Quaternion();
  // Układ tułowia: miednica bez kątów lokalnych (`pelvis.tuck/hike/spin`) — patrz `frameOf`.
  buf.quaternion.pelvisBase = new THREE.Quaternion();
  return buf;
}

/**
 * W czyim układzie liczy się OBRÓT stawu. Zwykle to rodzic; kręgosłup (`frame` w joints.js) wisi na
 * miednicy bez kątów lokalnych, więc `pelvis.tuck/hike/spin` obracają miednicę z nogami, a tułów zostaje w miejscu.
 * Wystawione, bo chwytanie w scenie (PoseHandles) przelicza kierunek do tego samego układu.
 */
export function frameOf(joint) {
  return joint.frame ?? joint.parent ?? 'root';
}

/**
 * Liczy pozycje i obroty wszystkich stawów w układzie postaci.
 *
 * `applyBodyOrientation` włącza obrót całej sylwetki względem osi tunelu
 * (body.pitch/yaw/roll). Retarget go NIE chce — orientację całej postaci robi
 * grupa w scenie, a nie kości.
 */
export function poseRig(pose, out = makeRigBuffer(), { applyBodyOrientation = false } = {}) {
  const sides = { left: resolvePose(pose, 'left'), right: resolvePose(pose, 'right') };

  out.position.root.set(0, 0, 0);
  if (applyBodyOrientation) {
    scratch.euler.set(deg(pose.body.pitch), deg(pose.body.yaw), deg(pose.body.roll));
    out.quaternion.root.setFromEuler(scratch.euler);
  } else {
    out.quaternion.root.identity();
  }

  for (const joint of [...JOINTS, ...JOINT_TIPS]) {
    const { name, parent, offset, side, sign } = joint;
    const parentKey = parent ?? 'root';
    const qParent = out.quaternion[parentKey];

    // Pozycja: przesunięcie w układzie rodzica, dołożone do rodzica.
    scratch.v.set(offset[0] * sign, offset[1], offset[2]).applyQuaternion(qParent);
    out.position[name].copy(out.position[parentKey]).add(scratch.v);

    if (joint.group) {
      const angles = sides[side ?? 'left'][joint.group];
      jointRotation(joint.group, angles, joint.weight ?? 1, side, out.quaternion[name]);
      out.quaternion[name].premultiply(out.quaternion[frameOf(joint)]);
      if (name === 'pelvis') {
        // Układ tułowia: miednica BEZ kątów lokalnych (`local` w joints.js) — te ruszają tylko nogi.
        jointRotation('pelvis', withoutLocal(angles), 1, side, out.quaternion.pelvisBase).premultiply(qParent);
      }
    } else {
      // Końcówka (dłoń, stopa, wzrok) — bez własnego obrotu.
      out.quaternion[name].copy(qParent);
    }
  }

  return out;
}

const turn = { q: new THREE.Quaternion(), step: new THREE.Quaternion(), euler: new THREE.Euler() };
const ANGLES = ['pitch', 'yaw', 'roll'];
const wrap180 = (v) => v - 360 * Math.round(v / 360);

/**
 * `body` obrócone o `degrees` wokół osi TUNELU `axis` ('x' | 'y' | 'z'), czyli osi stojącej w układzie
 * kursu: Y to pion tunelu, X i Z obracają się tylko z kursem waypointu (właściciel 2026-10-26: osie
 * stoją, ciało obraca się względem tunelu).
 *
 * Orientacja to `Ry(kurs) · R(body)` z `R(body) = Rx(pitch) · Ry(yaw) · Rz(roll)` (`sampleClip`), więc
 * obrót wokół osi tunelu to mnożenie z LEWEJ. Trzech kątów nie da się trzymać tak, żeby każdy obracał
 * wokół stałej osi — obroty zależą od kolejności — stąd suwak podaje przyrost, a wynik rozkłada się z
 * powrotem na kąty XYZ. Z dwóch równoważnych rozkładów bierzemy bliższy dotychczasowym kątom, żeby
 * liczby nie skakały o pół obrotu. Przy yaw ±90 pochylenie i przechył leżą na jednej osi i rozkład
 * zeruje przechył — zostawiamy dotychczasowy, a resztę bierze pochylenie. Zaokrąglenie do 0,0001 st.:
 * suwak podaje przyrosty po 1 st., więc błąd zaokrąglenia zbiera się z każdym krokiem.
 */
export function turnBody(body, axis, degrees) {
  turn.q.setFromEuler(turn.euler.set(deg(body.pitch), deg(body.yaw), deg(body.roll)));
  turn.q.premultiply(turn.step.setFromAxisAngle(AXIS[axis], deg(degrees)));
  turn.euler.setFromQuaternion(turn.q, 'XYZ');
  let [a, b, c] = [turn.euler.x, turn.euler.y, turn.euler.z].map(THREE.MathUtils.radToDeg);
  // three.js przy |yaw| od ~89,97 st. zeruje przechył (gałąź osobliwości `setFromRotationMatrix`).
  if (c === 0 && Math.abs(b) > 89.9) [a, c] = [a - Math.sign(b) * body.roll, body.roll];
  const off = (angles) => angles.reduce((sum, v, i) => sum + Math.abs(wrap180(v - body[ANGLES[i]])), 0);
  const best = [
    [a, b, c],
    [a + 180, 180 - b, c + 180],
  ]
    .map((angles) => angles.map(wrap180))
    .reduce((p, q) => (off(q) < off(p) ? q : p));
  const next = { ...body };
  ANGLES.forEach((k, i) => (next[k] = Math.round(best[i] * 1e4) / 1e4 || 0));
  return next;
}

/**
 * Świeży bufor plus wygodne aliasy dla weryfikatora i asercji.
 * Nie używać w pętli waypointów — alokuje.
 */
export function buildRig(pose, { applyBodyOrientation = true } = {}) {
  const rig = poseRig(pose, makeRigBuffer(), { applyBodyOrientation });

  const world = { ...rig.position };
  world.hips = world.pelvis;
  world.chest = world.spineC;

  return { ...rig, world };
}

/** Kierunek wzroku wynikający z pozy. Kość głowy patrzy w +Z. */
export function gazeDirection(rig) {
  return rig.position.gaze.clone().sub(rig.position.head).normalize();
}

/**
 * Jak daleko sylwetka sięga od bioder: w poziomie od własnej osi pionowej,
 * w dół i w górę.
 *
 * Potrzebne, bo tor opisuje BIODRA, a nie bryłę, i bez tego zacisk musiałby
 * traktować flyera jak kulę o promieniu równym najdalszemu punktowi. Zmierzone:
 * w head-down stopy idą 0,79 m w dół, ale tylko 0,69 m na boki — kula zabierała
 * tam 36 cm przy szybie bez żadnego powodu.
 *
 * `gaze` pominięty: to marker kierunku wzroku, nie część ciała.
 *
 * Poziom liczony od osi pionowej postaci, więc obrót w komorze (`heading`) tego
 * nie zmienia — obrót wokół pionu zachowuje odległość od tej osi.
 */
const extents = new WeakMap();

export function poseExtent(pose) {
  let extent = extents.get(pose);
  if (extent) return extent;

  const rig = buildRig(pose);
  extent = { horizontal: 0, down: 0, up: 0 };
  for (const [name, v] of Object.entries(rig.position)) {
    if (name === 'gaze') continue;
    extent.horizontal = Math.max(extent.horizontal, Math.hypot(v.x, v.z));
    extent.down = Math.max(extent.down, -v.y);
    extent.up = Math.max(extent.up, v.y);
  }

  extents.set(pose, extent);
  return extent;
}

/**
 * Funkcja podparcia sylwetki: jak daleko od osi pionowej postaci sięga ciało
 * W KONKRETNYM kierunku poziomym. Próbki co stopień, kąt liczony jak `heading`
 * — od +Z w stronę +X.
 *
 * Po co: sylwetka nie jest okrągła. Zmierzone dla belly — 0,93 m wzdłuż ciała,
 * ale tylko 0,45 m w bok. Jeden zachowawczy promień, liczony z najgorszego
 * kierunku, odbierał więc pół metra przy szybie każdemu, kto leci bokiem.
 *
 * Kierunek jest w układzie POSTACI, nie świata, więc obrót w komorze (`heading`)
 * tylko przesuwa indeks — profil zostaje ten sam i liczy się go raz na pozę.
 */
const SUPPORT_STEPS = 360;
const supports = new WeakMap();

export function poseSupport(pose) {
  let support = supports.get(pose);
  if (support) return support;

  const rig = buildRig(pose);
  const points = Object.entries(rig.position)
    .filter(([name]) => name !== 'gaze')
    .map(([, v]) => v);

  support = new Float64Array(SUPPORT_STEPS);
  for (let i = 0; i < SUPPORT_STEPS; i++) {
    const angle = (i / SUPPORT_STEPS) * Math.PI * 2;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    let far = 0;
    for (const p of points) far = Math.max(far, p.x * dx + p.z * dz);
    support[i] = far;
  }

  supports.set(pose, support);
  return support;
}

/**
 * Zasięg w zadanym kierunku (stopnie, układ postaci).
 *
 * Bierzemy WIĘKSZĄ z dwóch sąsiednich próbek, nie interpolujemy: interpolacja
 * między próbkami funkcji podparcia potrafi ją zaniżyć, a zaniżony zasięg to
 * kończyna za szybą. Zawyżenie kosztuje ułamek milimetra.
 */
export function supportAt(pose, degrees) {
  const support = poseSupport(pose);
  const raw = ((degrees % 360) + 360) % 360;
  const low = Math.floor(raw);
  return Math.max(support[low % SUPPORT_STEPS], support[(low + 1) % SUPPORT_STEPS]);
}

/** Najciaśniejszy kierunek — najdalej, dokąd ta pozycja w ogóle może podlecieć. */
export function minSupport(pose) {
  let least = Infinity;
  for (const value of poseSupport(pose)) least = Math.min(least, value);
  return least;
}
