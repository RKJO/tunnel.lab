import { JOINT_GROUPS, DEFAULT_JOINTS, isSided } from './joints.js';

/**
 * Schemat pozy — kandydat na odpowiedź do Q30 z vaulta
 * ("czy schemat 04-Knowledge/positions/ wystarcza jako input dla rigu 3D").
 *
 * Kluczowa decyzja: rig jest zdefiniowany w pozycji STOJĄCEJ, a orientacja
 * ciała względem osi tunelu to osobne pole `body`. Dzięki temu jeden rig
 * obsługuje wszystkie cztery bazowe orientacje z taksonomii IBA:
 *
 *   body.pitch =    0  ->  head-up   (sit)
 *   body.pitch =  +90  ->  belly     (brzuch do dołu)
 *   body.pitch =  180  ->  head-down
 *   body.pitch =  -90  ->  back      (plecy do dołu)
 *
 * (Obrót wokół osi X w konwencji prawoskrętnej. Postać stojąca patrzy w +Z,
 * więc pitch +90 kładzie ją poziomo głową w +Z i brzuchem w dół.)
 *
 * Czyli "Neutral Belly" i "Neutral Back" to ta sama praca stawów przy dwóch
 * różnych orientacjach — nie dwie osobne animacje.
 *
 * Wszystkie kąty w STOPNIACH. Mają być czytelne i ręcznie strojone: to jest
 * dokładnie ten język, którym instruktor mówi na briefingu ("łokcie wyżej",
 * "nogi proste i szeroko").
 *
 * Jakie stawy istnieją i jak się składają ich obroty — patrz joints.js.
 */

export { DEFAULT_JOINTS };

const GROUPS = Object.keys(JOINT_GROUPS);

/**
 * Kategorie pozycji. Siedzą przy schemacie, a nie przy zapisie w przeglądarce,
 * bo to reguła danych — z niej wprost powstaje `enum` w JSON Schema dla backendu.
 */
export const CATEGORIES = ['belly', 'back', 'sit', 'head-down', 'dynamic', 'door'];

/** Osie orientacji ciała — te same, które schemat wymaga w `body`. */
export const BODY_AXES = ['pitch', 'roll', 'yaw'];

/**
 * Buduje rekord pozy, uzupełniając braki wartościami domyślnymi i sprawdzając
 * literówki. Wolimy głośny błąd przy starcie niż cichą, niezauważalnie złą pozę
 * — zwłaszcza że pozycje są teraz układane ręcznie i eksportowane do plików.
 */
/**
 * Orientacja ciała do strugi (FAI Annex B, A-1…A-5 + „door" poza strugą).
 * Zastępuje `category`: `sit` to pozycja w orientacji head-up, `dynamic` to
 * dyscyplina. Layout celowo NIE jest orientacją — to sylwetka w przejściu
 * (spec 2026-09-23, ustalenie 1).
 */
export const ORIENTATIONS = ['belly', 'back', 'head-up', 'head-down', 'side', 'door'];

// Odczyt starych rekordów. Zostaje na stałe — tanie, a rollback z wdrożenia B go wymaga.
const LEGACY_ORIENTATION = { sit: 'head-up', dynamic: 'belly' };

// Orientacja → wartość ze starej listy CATEGORIES; stary kod po rollbacku czyta tylko ją.
// Odwrotność LEGACY_ORIENTATION; lustro `LEGACY_CATEGORY` w server/library/models.py.
const LEGACY_CATEGORY = { 'head-up': 'sit', side: 'belly' };
export const legacyCategory = (orientation) => LEGACY_CATEGORY[orientation] ?? orientation;

/** Orientacja pozy: nowe pole, a bez niego stara kategoria przez alias. */
export function orientationOf(pose) {
  const raw = pose.orientation ?? pose.category;
  return LEGACY_ORIENTATION[raw] ?? raw;
}

export function definePose(pose) {
  if (!pose.id) throw new Error('Poza wymaga pola `id`.');
  // `category` nie jest już wymagana (rekord z samym `orientation` musi się
  // wczytać po rollbacku z wdrożenia B), ale jeśli jest — ze starej listy albo
  // z orientacji, bo tyle przyjmuje schemat backendu (gen-schema.mjs).
  if (
    pose.category !== undefined &&
    !CATEGORIES.includes(pose.category) &&
    !ORIENTATIONS.includes(pose.category)
  ) {
    throw new Error(
      `Poza "${pose.id}": nieznana kategoria "${pose.category}". ` +
        `Dostępne: ${CATEGORIES.join(', ')}.`
    );
  }
  const orientation = orientationOf(pose);
  if (!orientation) throw new Error(`Poza "${pose.id}": brakuje pola \`orientation\`.`);
  if (!ORIENTATIONS.includes(orientation)) {
    throw new Error(
      `Poza "${pose.id}": nieznana orientacja "${orientation}". ` +
        `Dostępne: ${ORIENTATIONS.join(', ')}.`
    );
  }

  for (const [group, angles] of Object.entries(pose.joints ?? {})) {
    if (group === 'left' || group === 'right') {
      checkSide(`Poza "${pose.id}"`, angles, group);
      continue;
    }
    checkGroup(`Poza "${pose.id}"`, group, angles, '');
  }

  return {
    cues: [],
    ...pose,
    // Uzupełnienia MUSZĄ być po rozwinięciu `pose`, inaczej podanie samego
    // `body: { pitch }` kasuje domyślne roll i yaw, a te wchodzą wprost do
    // obrotów sceny — czyli poza cicho staje się NaN.
    body: { pitch: 0, roll: 0, yaw: 0, ...pose.body },
    joints: pose.joints ?? {},
    orientation,
  };
}

/**
 * Nadpisania per strona mogą dotyczyć wyłącznie stawów parzystych.
 *
 * `label` wchodzi w komunikat dosłownie, bo te same kontrole obsługują dwa
 * miejsca: pełną pozę i strojenie waypointu klipu.
 */
function checkSide(label, joints, side) {
  const where = ` (strona ${side})`;
  for (const [group, angles] of Object.entries(joints ?? {})) {
    if (!isSided(group)) {
      throw new Error(`${label}: staw "${group}"${where} nie ma osobnej lewej i prawej strony.`);
    }
    checkGroup(label, group, angles, where);
  }
}

function checkGroup(label, group, angles, where) {
  const def = JOINT_GROUPS[group];
  if (!def) {
    throw new Error(
      `${label}: nieznany staw "${group}"${where}. Dostępne: ${GROUPS.join(', ')}.`
    );
  }
  const known = def.rot.map(([angle]) => angle);
  for (const angle of Object.keys(angles ?? {})) {
    if (!known.includes(angle)) {
      throw new Error(
        `${label}: staw "${group}"${where} nie ma kąta "${angle}". ` +
          `Dostępne: ${known.join(', ')}.`
      );
    }
  }
}

/**
 * Sprawdza FRAGMENT nadpisań (`tune` waypointu, strojenie panelu) tą samą białą
 * listą co pełną pozę.
 *
 * Bez tego zły staw wjeżdżał cicho: `applyOverrides` wpuszczał go do pozy, rig
 * go ignorował, a wybuchało dopiero przy „Zapisz pozycję", bo tam `definePose`
 * sprawdza nazwy. Czyli błąd z danych pokazywał się w zupełnie innym miejscu
 * niż powstał.
 */
export function checkOverrides(label, overrides) {
  for (const axis of Object.keys(overrides?.body ?? {})) {
    if (!BODY_AXES.includes(axis)) {
      throw new Error(
        `${label}: ciało nie ma osi "${axis}". Dostępne: ${BODY_AXES.join(', ')}.`
      );
    }
  }

  for (const [group, angles] of Object.entries(overrides?.joints ?? {})) {
    if (group === 'left' || group === 'right') {
      // `null` kasuje gałąź — tak działa zdejmowanie asymetrii. Tylko tutaj:
      // schemat dopuszcza `null` wyłącznie pod stronami, więc `spine: null`
      // przeszłoby u klienta i wywróciło się dopiero na backendzie.
      if (angles === null) continue;
      checkSide(label, angles, group);
      continue;
    }
    if (angles === null) {
      throw new Error(`${label}: staw "${group}" nie może być \`null\` — to działa tylko dla stron.`);
    }
    checkGroup(label, group, angles, '');
  }
}

/**
 * Zwraca gotowe kąty dla jednej strony ciała.
 *
 * Pozy symetryczne (Neutral) definiują tylko wspólną bazę. Pozy asymetryczne
 * (Side Slide, Turns) nadpisują ją przez `joints.left` / `joints.right`.
 */
export function resolvePose(pose, side) {
  const override = pose.joints?.[side] ?? {};
  const resolved = {};

  for (const group of GROUPS) {
    resolved[group] = {
      ...DEFAULT_JOINTS[group],
      ...pose.joints?.[group],
      ...override[group],
    };
  }

  return resolved;
}

export const deg = (d) => (d * Math.PI) / 180;

/**
 * Poza pośrednia między dwiema — same STAWY, bez orientacji ciała.
 *
 * Orientacja idzie osobno, kwaternionem (`clip.js`), i to nie jest wygoda,
 * tylko konieczność: belly to `pitch +90`, back to `pitch -90`, więc mieszanie
 * tych liczb wprost przeprowadziłoby postać przez zero, czyli przez sit-fly.
 * A belly-to-back jest obrotem wokół osi PODŁUŻNEJ ciała i przez sit nie
 * przechodzi.
 *
 * Kąty mieszamy po rozwiązaniu na strony, tak samo jak robi to `windIdle`:
 * inaczej pozy asymetryczne (side slide, turn) gubiłyby swoją asymetrię.
 */
export function blendPoses(a, b, t) {
  if (a === b || t <= 0) return a;
  if (t >= 1) return b;

  const blendSide = (side) => {
    const from = resolvePose(a, side);
    const to = resolvePose(b, side);
    const out = {};
    for (const group of Object.keys(from)) {
      out[group] = {};
      for (const angle of Object.keys(from[group])) {
        const x = from[group][angle] ?? 0;
        const y = to[group][angle] ?? 0;
        out[group][angle] = x + (y - x) * t;
      }
    }
    return out;
  };

  return { ...a, joints: { left: blendSide('left'), right: blendSide('right') } };
}

/**
 * Poza jako czysty obiekt do zapisu — wierny, ze WSZYSTKIMI wartościami.
 *
 * To NIE jest `poseToSource` z `tunable.js`: tamten generuje tekst pliku .js
 * i celowo pomija zera, żeby plik czytał się jak notatka z briefingu. Jako
 * serializacja do bazy byłoby to stratne — brak klucza znaczyłby wtedy raz
 * "zero", a raz "nieznane". Tutaj nie gubimy niczego.
 *
 * `custom` wypada: to znacznik pochodzenia rekordu w tej przeglądarce, a nie
 * cecha samej pozycji.
 */
export function poseToJSON(pose) {
  const orientation = orientationOf(pose);
  return {
    id: pose.id,
    name: pose.name,
    orientation,
    // Lustro dla starego kodu (spec 2026-09-23, „Wdrożenie” pkt 3). Serwer liczy je i tak, ale
    // serwer sprzed Taska 12 (rollback, okno wdrożenia) wymaga go w danych.
    category: legacyCategory(orientation),
    body: { pitch: 0, roll: 0, yaw: 0, ...pose.body },
    joints: structuredClone(pose.joints ?? {}),
    cues: [...(pose.cues ?? [])],
    // Analysis behind a sketch from a video; travels with the record so editing it keeps the source.
    ...(pose.meta ? { meta: structuredClone(pose.meta) } : {}),
  };
}
