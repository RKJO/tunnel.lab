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
 * Układ lokalny rigu: +Y w górę, postać patrzy w +Z.
 */

/** Neutralna postawa: stoi na baczność. Każda poza nadpisuje, co potrzebuje. */
export const DEFAULT_JOINTS = {
  /** Wygięcie kręgosłupa do tyłu. Dodatnie = łuk plecowy (arch). */
  spine: { arch: 0 },
  /** Głowa. Dodatnie = podniesiona (patrzysz w górę/przed siebie). */
  neck: { pitch: 0 },
  /** Ramię. abduct: 0 = wzdłuż ciała, 90 = w bok poziomo. forward: do przodu. */
  shoulder: { abduct: 0, forward: 0 },
  /** Łokieć. Dodatnie = zgięty. */
  elbow: { bend: 0 },
  /** Biodro. spread: rozstaw nóg. extend: noga do tyłu. */
  hip: { spread: 0, extend: 0 },
  /** Kolano. Dodatnie = pięta do pośladka. */
  knee: { bend: 0 },
};

const GROUPS = Object.keys(DEFAULT_JOINTS);

/**
 * Buduje rekord pozy, uzupełniając braki wartościami domyślnymi i sprawdzając
 * literówki w nazwach stawów. Wolimy głośny błąd przy starcie niż cichą,
 * niezauważalnie złą pozę.
 */
export function definePose(pose) {
  if (!pose.id) throw new Error('Poza wymaga pola `id`.');
  if (!pose.category) throw new Error(`Poza "${pose.id}": brakuje pola \`category\`.`);

  for (const group of Object.keys(pose.joints ?? {})) {
    if (group === 'left' || group === 'right') continue;
    if (!GROUPS.includes(group)) {
      throw new Error(
        `Poza "${pose.id}": nieznany staw "${group}". Dostępne: ${GROUPS.join(', ')}.`
      );
    }
  }

  return {
    body: { pitch: 0, roll: 0, yaw: 0, ...pose.body },
    cues: [],
    ...pose,
    joints: pose.joints ?? {},
  };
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
