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
 * Buduje rekord pozy, uzupełniając braki wartościami domyślnymi i sprawdzając
 * literówki. Wolimy głośny błąd przy starcie niż cichą, niezauważalnie złą pozę
 * — zwłaszcza że pozycje są teraz układane ręcznie i eksportowane do plików.
 */
export function definePose(pose) {
  if (!pose.id) throw new Error('Poza wymaga pola `id`.');
  if (!pose.category) throw new Error(`Poza "${pose.id}": brakuje pola \`category\`.`);

  for (const [group, angles] of Object.entries(pose.joints ?? {})) {
    if (group === 'left' || group === 'right') {
      checkSide(pose.id, angles, group);
      continue;
    }
    checkGroup(pose.id, group, angles, '');
  }

  return {
    cues: [],
    ...pose,
    // Uzupełnienia MUSZĄ być po rozwinięciu `pose`, inaczej podanie samego
    // `body: { pitch }` kasuje domyślne roll i yaw, a te wchodzą wprost do
    // obrotów sceny — czyli poza cicho staje się NaN.
    body: { pitch: 0, roll: 0, yaw: 0, ...pose.body },
    joints: pose.joints ?? {},
  };
}

/** Nadpisania per strona mogą dotyczyć wyłącznie stawów parzystych. */
function checkSide(id, joints, side) {
  const where = ` (strona ${side})`;
  for (const [group, angles] of Object.entries(joints ?? {})) {
    if (!isSided(group)) {
      throw new Error(
        `Poza "${id}": staw "${group}"${where} nie ma osobnej lewej i prawej strony.`
      );
    }
    checkGroup(id, group, angles, where);
  }
}

function checkGroup(id, group, angles, where) {
  const def = JOINT_GROUPS[group];
  if (!def) {
    throw new Error(
      `Poza "${id}": nieznany staw "${group}"${where}. Dostępne: ${GROUPS.join(', ')}.`
    );
  }
  const known = def.rot.map(([angle]) => angle);
  for (const angle of Object.keys(angles ?? {})) {
    if (!known.includes(angle)) {
      throw new Error(
        `Poza "${id}": staw "${group}"${where} nie ma kąta "${angle}". ` +
          `Dostępne: ${known.join(', ')}.`
      );
    }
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
