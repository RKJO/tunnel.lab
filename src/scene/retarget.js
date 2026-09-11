import * as THREE from 'three';
import { poseRig, makeRigBuffer } from './rig.js';
import { JOINTS, JOINT_TIPS } from '../poses/joints.js';

/**
 * Przeniesienie pozy na szkielet Mixamo.
 *
 * Problem: model z Mixamo stoi w T-pozie, a nasz schemat opisuje kąty względem
 * "ręce wzdłuż ciała". Do tego konwencje osi lokalnych różnią się między
 * kośćmi, więc ustawianie kątów wprost na kościach kończy się połamaną
 * postacią.
 *
 * Rozwiązanie w dwóch krokach:
 *
 * 1. POZA ZEROWA. Mierzymy na modelu, w którą stronę celuje każda kość
 *    w spoczynku, i liczymy obrót sprowadzający ją tam, gdzie nasz rig ma ją
 *    przy wszystkich kątach na zerze (ramiona w dół, nogi w dół). To jest
 *    jednorazowa poprawka T-poza -> na baczność, liczona z modelu, nie wpisana
 *    z palca.
 *
 * 2. OBRÓT STAWU. Kąty pozy dają obrót wyrażony w przestrzeni modelu
 *    (+X w lewo, +Y w górę, +Z przód). Docelowy obrót kości to
 *    `qStaw · qZero`, a lokalny — `qRodzic⁻¹ · qCel`.
 *
 * Dzięki temu nadal nie zgadujemy osi lokalnych kości, a w odróżnieniu od
 * poprzedniej wersji (celowanie kością w kierunek) mamy kontrolę nad skrętem
 * kończyny wokół własnej osi.
 */

export const ROOT_BONE = 'mixamorig:Hips';

/**
 * Nazwy kości trzeba porównywać z przymrużeniem oka.
 *
 * W pliku GLB kość nazywa się `mixamorig:Hips`, ale GLTFLoader przepuszcza
 * nazwy przez PropertyBinding.sanitizeNodeName i w scenie jest z niej
 * `mixamorigHips` — dwukropek znika, bo jest znakiem zastrzeżonym w ścieżkach
 * animacji. Szukanie po nazwie z pliku nie znajdowało w przeglądarce ANI
 * JEDNEJ kości, więc model stał w T-pozie, a każdy staw był po cichu pomijany.
 *
 * Porównujemy więc bez znaków niealfanumerycznych i bez wielkości liter. Działa
 * dla `mixamorig:Hips`, `mixamorigHips` i `mixamorig_Hips`.
 */
const canon = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Kość po nazwie z pliku, niezależnie od tego jak przemianował ją loader. */
export const boneOf = (bones, name) => bones[canon(name)];

/** Staw -> kość. Struktura naszego drzewa stawów odpowiada 1:1 hierarchii Mixamo. */
export const JOINT_BONES = {
  pelvis: 'mixamorig:Hips',
  spineA: 'mixamorig:Spine',
  spineB: 'mixamorig:Spine1',
  spineC: 'mixamorig:Spine2',
  neck: 'mixamorig:Neck',
  head: 'mixamorig:Head',

  clavicle_left: 'mixamorig:LeftShoulder',
  shoulder_left: 'mixamorig:LeftArm',
  elbow_left: 'mixamorig:LeftForeArm',
  wrist_left: 'mixamorig:LeftHand',

  clavicle_right: 'mixamorig:RightShoulder',
  shoulder_right: 'mixamorig:RightArm',
  elbow_right: 'mixamorig:RightForeArm',
  wrist_right: 'mixamorig:RightHand',

  hip_left: 'mixamorig:LeftUpLeg',
  knee_left: 'mixamorig:LeftLeg',
  ankle_left: 'mixamorig:LeftFoot',

  hip_right: 'mixamorig:RightUpLeg',
  knee_right: 'mixamorig:RightLeg',
  ankle_right: 'mixamorig:RightFoot',
};

/**
 * Końcówki naszego drzewa (dłoń, stopa, czubek głowy) -> kość modelu. Same nie
 * mają obrotów, ale wyznaczają kierunek kończyny i to na nich siadają uchwyty
 * pozowania.
 */
export const TIP_JOINT_BONES = {
  hand_left: 'mixamorig:LeftHandMiddle1',
  hand_right: 'mixamorig:RightHandMiddle1',
  foot_left: 'mixamorig:LeftToeBase',
  foot_right: 'mixamorig:RightToeBase',
  headTop: 'mixamorig:HeadTop_End',
};

/** Dowolny węzeł naszego drzewa — staw albo końcówka — na kość modelu. */
export const NODE_BONES = { ...JOINT_BONES, ...TIP_JOINT_BONES };

/**
 * Kość wyznaczająca kierunek kończyny tam, gdzie dziecko nie jest sterowane.
 * Bez tego nie da się wyliczyć pozy zerowej dla dłoni, stopy i głowy.
 *
 * Wyprowadzone z TIP_JOINT_BONES po rodzicu końcówki, żeby te same pięć kości
 * nie było wpisane drugi raz pod innymi kluczami — dwie kopie rozjechałyby się
 * przy podmianie modelu.
 */
const TIP_BONES = Object.fromEntries(
  JOINT_TIPS.filter((t) => TIP_JOINT_BONES[t.name]).map((t) => [t.parent, TIP_JOINT_BONES[t.name]])
);

/** Pierwsze dziecko w drzewie stawów wyznacza kierunek "w dół kończyny". */
const PRIMARY_CHILD = {};
for (const joint of JOINTS) {
  if (joint.parent && !(joint.parent in PRIMARY_CHILD)) {
    PRIMARY_CHILD[joint.parent] = joint.name;
  }
}

const ORDER = JOINTS.filter((j) => JOINT_BONES[j.name]);

/** Kierunki kończyn przy wszystkich kątach na zerze — nasza "poza na baczność". */
const ZERO_RIG = poseRig({ body: { pitch: 0, yaw: 0, roll: 0 }, joints: {} }, makeRigBuffer());

const scratch = {
  q: new THREE.Quaternion(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  dir: new THREE.Vector3(),
};

// Poza zerowa jest cechą konkretnego szkieletu, więc liczymy ją raz na model.
// WeakMap, bo mapa kości żyje tyle co sklonowany model.
const CALIBRATION = new WeakMap();
const RIG_BUFFERS = new WeakMap();
const TARGET_BUFFERS = new WeakMap();

// Porównanie po nazwie kanonicznej, bo w scenie biodro nazywa się
// `mixamorigHips`. Inaczej marsz w górę przelatuje przez biodro i wchodzi
// w transformacje grupy modelu.
const ROOT_KEY = canon(ROOT_BONE);
const isRoot = (o) => canon(o.name) === ROOT_KEY;

/** Obrót kości w układzie rodzica biodra, z bieżących kwaternionów lokalnych. */
export function worldQuat(bone, out = new THREE.Quaternion()) {
  out.identity();
  for (let n = bone; n; n = n.parent) {
    out.premultiply(n.quaternion);
    if (isRoot(n)) break;
  }
  return out;
}

/** Pozycja kości w układzie rodzica biodra, ze spoczynkowych transformacji. */
function worldPos(bone, out = new THREE.Vector3()) {
  out.set(0, 0, 0);
  for (let n = bone; n; n = n.parent) {
    out.applyQuaternion(n.quaternion).add(n.position);
    if (isRoot(n)) break;
  }
  return out;
}

/**
 * Mierzy szkielet w spoczynku i liczy dla każdego stawu dwie rzeczy:
 *
 *  - `zero` — obrót pozy zerowej, czyli poprawkę T-poza -> na baczność,
 *  - `seg`  — WEKTOR kości modelu wyrażony w układzie lokalnym naszego stawu.
 *
 * `seg` jest po to, żeby dało się liczyć geometrię modelu naszymi kątami.
 * Z wyprowadzenia retargetu: kość dziecka leży względem rodzica na
 * `q_staw · (zero · rest⁻¹ · wektor_spoczynkowy)`, a nawias jest stały — to
 * właśnie `seg`. Dla stawów, gdzie rig i model mają tę samą geometrię, wychodzi
 * z tego zwykłe przesunięcie z `joints.js`; dla dłoni, stopy i głowy — nie,
 * i tam ta różnica ma znaczenie.
 *
 * Musi zadziałać ZANIM cokolwiek ustawi kwaterniony kości — stąd wołanie
 * z pierwszego `applyPoseToBones`, kiedy model jest świeżo sklonowany.
 */
function calibrate(bones) {
  const zero = {};
  const seg = {};

  // Nietrafiony lookup nazwy kości nie może być cichym pominięciem — dokładnie
  // tak model potrafił stać w T-pozie, a kod "działał". Jeśli nie znajdujemy
  // ani jednej kości, to jest awaria, nie brak pozy.
  const found = ORDER.filter(({ name }) => boneOf(bones, JOINT_BONES[name])).length;
  if (found < ORDER.length) {
    const missing = ORDER.filter(({ name }) => !boneOf(bones, JOINT_BONES[name])).map(
      (j) => JOINT_BONES[j.name]
    );
    console.error(
      `retarget: nie znalazłem ${missing.length} z ${ORDER.length} kości. ` +
        `Model ma: ${Object.keys(bones).slice(0, 8).join(', ')}… Brakuje: ${missing.join(', ')}`
    );
  }

  for (const { name } of ORDER) {
    const bone = boneOf(bones, JOINT_BONES[name]);
    if (!bone) continue;

    const rest = worldQuat(bone);
    const childJoint = PRIMARY_CHILD[name];
    const childBoneName = TIP_BONES[name] ?? (childJoint && JOINT_BONES[childJoint]);
    const child = childBoneName ? boneOf(bones, childBoneName) : null;

    // Wektor kości w spoczynku modelu (T-poza).
    const segRest = child
      ? new THREE.Vector3().subVectors(worldPos(child, scratch.b), worldPos(bone, scratch.a))
      : null;

    // Kierunek, w którym nasz rig trzyma tę kończynę na zerze.
    const zeroDir = childJoint
      ? scratch.dir.copy(ZERO_RIG.position[childJoint]).sub(ZERO_RIG.position[name])
      : null;

    // Bez dziecka nie ma czego celować — zostaje sam obrót spoczynkowy.
    const aimable =
      segRest && zeroDir && segRest.lengthSq() > 1e-12 && zeroDir.lengthSq() > 1e-12;

    zero[name] = aimable
      ? new THREE.Quaternion()
          .setFromUnitVectors(scratch.b.copy(segRest).normalize(), zeroDir.normalize())
          .multiply(rest)
      : rest;

    // Liczone ZAWSZE, gdy jest kość dziecka — także dla dłoni, stopy i głowy,
    // gdzie `zero` zostaje spoczynkowe, bo `PRIMARY_CHILD` nie zna końcówek.
    // To właśnie tam rig i model rozjeżdżają się najmocniej: dłoń o 90 st.,
    // stopa o 12,6 st. Uchwyty pozowania czytają `seg`, więc celują tym, co
    // widać na ekranie, a nie tym, co ma rig referencyjny.
    if (segRest) {
      seg[name] = segRest.applyQuaternion(
        new THREE.Quaternion().copy(zero[name]).multiply(rest.clone().invert())
      );
    }
  }

  return { zero, seg };
}

/** Kalibracja modelu, policzona raz i zapamiętana na czas życia mapy kości. */
function calibrationFor(bones) {
  let cal = CALIBRATION.get(bones);
  if (!cal) {
    cal = calibrate(bones);
    CALIBRATION.set(bones, cal);
  }
  return cal;
}

/**
 * Wektory kości modelu w układzie lokalnym naszych stawów: staw -> Vector3.
 * Podstawione w miejsce przesunięć z `joints.js` dają geometrię modelu liczoną
 * naszymi kątami — tego potrzebuje chwytanie kończyny w scenie.
 *
 * UWAGA NA JEDNOSTKI: to NIE są metry. `worldPos` pomija skalę węzłów, a Mixamo
 * trzyma translacje kości w centymetrach — biodro->kręgosłup wychodzi 10,18,
 * nie 0,10. Wszystkie wektory są w tej samej konwencji, więc kierunki i
 * proporcje wewnątrz łańcucha są poprawne, ale nie używać tego jako DŁUGOŚCI.
 * Długość kończyny na ekranie liczy `limbLength` w PoseHandles.jsx, z pozycji
 * światowych kości.
 */
export function modelSegments(bones) {
  return calibrationFor(bones).seg;
}

/**
 * Ustawia kwaterniony kości tak, żeby model przyjął zadaną pozę.
 * `bones` to mapa nazwa -> Object3D/Bone.
 *
 * Zwraca docelowe obroty w układzie modelu — weryfikator porównuje z nimi to,
 * co faktycznie wyszło na szkielecie.
 */
export function applyPoseToBones(bones, pose) {
  const cal = calibrationFor(bones);

  let rig = RIG_BUFFERS.get(bones);
  if (!rig) {
    rig = makeRigBuffer();
    RIG_BUFFERS.set(bones, rig);
  }
  poseRig(pose, rig);

  /*
   * Cele piszemy do bufora na `bones`, a nie do świeżych obiektów: funkcja
   * idzie co klatkę z `useFrame` (~20 stawów × 60/s), a `rig.js` ma tę samą
   * zasadę dla pozy. Zwracany obiekt jest więc WSPÓLNY dla danego szkieletu —
   * ważny do następnego wywołania na nim.
   */
  let targets = TARGET_BUFFERS.get(bones);
  if (!targets) {
    targets = {};
    TARGET_BUFFERS.set(bones, targets);
  }

  for (const { name, parent } of ORDER) {
    const bone = boneOf(bones, JOINT_BONES[name]);
    const zero = cal.zero[name];
    if (!bone || !zero) continue;

    // Cel w przestrzeni modelu: obrót stawu nałożony na pozę zerową.
    const want = (targets[name] ??= new THREE.Quaternion()).copy(rig.quaternion[name]).multiply(zero);

    const parentWant = parent ? targets[parent] : null;
    if (parentWant) {
      bone.quaternion.copy(scratch.q.copy(parentWant).invert()).multiply(want);
    } else {
      bone.quaternion.copy(want);
    }
  }

  return targets;
}

/**
 * Zbiera kości z dowolnego poddrzewa, pod kluczem odpornym na przemianowanie
 * przez loader. Czytać przez `boneOf`, nie po surowej nazwie.
 */
export function collectBones(root) {
  const bones = {};
  root.traverse((o) => {
    if (o.isBone || canon(o.name).startsWith('mixamorig')) bones[canon(o.name)] = o;
  });
  return bones;
}
