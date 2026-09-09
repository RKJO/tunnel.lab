import * as THREE from 'three';
import { resolvePose, deg } from '../poses/schema.js';
import { JOINTS, JOINT_TIPS, JOINT_GROUPS } from '../poses/joints.js';

/**
 * Referencyjny szkielet zbudowany z kątów pozy — czysty three, bez Reacta.
 *
 * To jest kanoniczna interpretacja rekordu pozy. Korzystają z niego trzy
 * rzeczy: weryfikator, retarget (przenosi pozę na kości Mixamo) i FlyerProxy.
 * Gdyby każde liczyło po swojemu, model i proteza pokazywałyby dwie różne
 * pozycje.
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

/** Pusty bufor na wynik `poseRig`. Trzymaj go i podawaj z powrotem. */
export function makeRigBuffer() {
  const buf = { position: {}, quaternion: {} };
  for (const { name } of [...JOINTS, ...JOINT_TIPS]) {
    buf.position[name] = new THREE.Vector3();
    buf.quaternion[name] = new THREE.Quaternion();
  }
  buf.position.root = new THREE.Vector3();
  buf.quaternion.root = new THREE.Quaternion();
  return buf;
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
      out.quaternion[name].premultiply(qParent);
    } else {
      // Końcówka (dłoń, stopa, wzrok) — bez własnego obrotu.
      out.quaternion[name].copy(qParent);
    }
  }

  return out;
}

/**
 * Świeży bufor plus wygodne aliasy dla weryfikatora i asercji.
 * Nie używać w pętli klatek — alokuje.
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
