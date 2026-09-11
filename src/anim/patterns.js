import {
  defineClip,
  clampToChamber,
  radiusForFacing,
  positionAt,
  clipDuration,
  FLIGHT_LIMIT,
} from './clip.js';
import { COMPETITION, FLIGHT_ALTITUDE } from '../scene/dimensions.js';
import { aimAtAxis, alongPath, wrap } from './orientation.js';

/**
 * Wzorce lotu — gotowe figury jako zaczyn klatek kluczowych.
 *
 * Każdy generator zwraca CAŁY klip, nie sam ruch: razem z pętlą i trybem
 * zwrotu, bo to one czynią z okręgu carving, a nie tylko okrąg. Wstawiony
 * wzorzec od tego momentu nie istnieje — zostają klatki, które rusza się jak
 * własne. Jedna reprezentacja dla wszystkiego.
 *
 * Zastępuje `travel.js`: Forward & Backward, Side Slide i Up & Down to
 * umiejętności IBA Poziom 1 z Milestone 1 i wchodzą do tej samej listy co
 * carving, zamiast być osobnym mechanizmem doklejanym do pozycji.
 *
 * Pula zawodowa (S-1…S-6, V-1…V-8, M-1…M-9) NIE jest tutaj: te prymitywy mają
 * ją umożliwić, ale sama lista wymaga sesji z instruktorem (Q5 w vaulcie).
 *
 * Domyślny rozmiar to ZAWSZE największy, jaki komora mieści przy tym zwrocie —
 * figura zawodnicza wykorzystuje całą szerokość tunelu, a zmniejszyć ją zawsze
 * można suwakiem. Ile dokładnie się mieści, zależy od zwrotu: przy locie
 * stycznym na zewnątrz idzie bok, który jest o pół metra węższy niż sylwetka
 * wzdłuż ciała.
 */

/**
 * DOMYŚLNA liczba klatek na pełny obrót — nie sufit. Zmierzone odchyłki od
 * okręgu: 8 -> 8,5 mm, 12 -> 1,7 mm, 16 -> 0,55 mm, 24 -> 0,11 mm. 12 daje
 * zapas rzędu wielkości pod próg 1 cm przy liście, którą da się jeszcze
 * przejrzeć ręcznie. Gęściej znaczy dokładniej i więcej miejsc na ułożenie
 * ciała wzdłuż toru, więc liczba jest wystawiona jako opcja.
 */
const KEYS_PER_TURN = 12;

/** Ile klatek na pełny cykl linii — tam i z powrotem. */
const KEYS_PER_LINE = 12;

/** Zamknięta krzywa Catmull-Rom potrzebuje trzech punktów. */
const atLeastLoop = (n) => Math.max(3, Math.round(n));

const spin = (direction) => (direction === 'cw' ? -1 : 1);

/**
 * Carving — okrąg w płaszczyźnie poziomej (Annex B, D-1).
 *
 * `facing` decyduje, czy to In Face czy Out Face; wg Annex B to są dwie osobne
 * figury zawodnicze, a nie ta sama z inną kosmetyką.
 */
export function carve({
  radius = Infinity,
  height = FLIGHT_ALTITUDE,
  period = 4,
  facing = 'inface',
  direction = 'ccw',
  keys = KEYS_PER_TURN,
  limit = FLIGHT_LIMIT,
  pose = null,
} = {}) {
  const r = Math.min(radius, radiusForFacing(limit, pose, facing));
  const way = spin(direction);
  const n = atLeastLoop(keys);

  const built = defineClip({
    id: 'carving',
    label: `Carving ${facing === 'inface' ? 'in face' : facing === 'outface' ? 'out face' : ''}`.trim(),
    closed: true,
    facing,
    keys: Array.from({ length: n }, (_, i) => {
      const angle = way * (i / n) * Math.PI * 2;
      return {
        t: (i / n) * period,
        at: clampToChamber({ x: Math.cos(angle) * r, y: height, z: Math.sin(angle) * r }, limit),
        /*
         * Pochylenie bierzemy z pozycji i wpisujemy RAZ, na pierwszej klatce —
         * reszta je dziedziczy. Bez tego `aimAtAxis` zaczynałby od zera, czyli
         * od sit-fly, i carving na brzuchu renderowałby się na siedząco.
         */
        ...(i === 0 ? { body: { pitch: pose?.body?.pitch ?? 90, roll: 0 } } : {}),
      };
    }),
  });

  /*
   * Zwrot WPISUJEMY w klatki, zamiast zostawiać regułę do policzenia przy
   * rysowaniu. Dzięki temu okrążenie głową do środka to widoczne 360 stopni
   * w suwaku, a nie niewidzialna reguła, która na styku z innym trybem
   * przewracała sylwetkę o pół obrotu.
   *
   * `fixed` to jedyny tryb, który niczego nie celuje — tam nie ma czego wpisać.
   */
  if (facing === 'inface' || facing === 'outface') {
    return aimAtAxis(built, { away: facing === 'outface' });
  }
  return facing === 'tangent' ? alongPath(built, {}) : built;
}

/**
 * Orbita pionowa — okrąg w płaszczyźnie pionowej (Annex B, D-2).
 *
 * Płaszczyzna idzie wzdłuż Centreline, a środek orbity siedzi na wysokości
 * Ringu, bo to względem niego figura jest oceniana. `lead` rozróżnia Eagle
 * (prowadzi głowa) od Reverse Eagle (prowadzą stopy).
 *
 * Promień jest ograniczony podwójnie: poziomo zaciskiem komory, pionowo tym,
 * żeby dół orbity nie wszedł w siatkę.
 */
export function verticalOrbit({
  radius = Infinity,
  centreHeight = null,
  period = 4,
  lead = 'head',
  facing = 'tangent',
  keys = KEYS_PER_TURN,
  limit = FLIGHT_LIMIT,
  pose = null,
} = {}) {
  const n = atLeastLoop(keys);
  const azimuth = COMPETITION.centrelineAngle;
  const way = lead === 'feet' ? -1 : 1;

  /*
   * Orbita pionowa to ELIPSA, nie okrąg.
   *
   * Tunel jest znacznie wyższy niż szerszy: w pionie mieści się ponad dwa metry
   * promienia, w poziomie niecały. Okrąg musiałby wziąć mniejszą z tych liczb,
   * więc pętla marnowałaby całą wysokość komory. Figura ma iść od siatki po sufit
   * lotu — dlatego półosie są liczone osobno.
   */
  const rise = (limit.maxY - limit.minY) / 2;
  const centre = centreHeight ?? limit.minY + rise;
  const rx = Math.min(radius, radiusForFacing(limit, pose, facing));
  const ryRoom = Math.min(centre - limit.minY, limit.maxY - centre);

  /*
   * Pętla obraca ciało o PEŁNE 360 stopni w pitch na okrążenie, wpisane w klatki.
   * Kiedyś niósł to tryb `tangent` i rama toru; teraz to liczby, które widać
   * w suwaku i które nie mają jak rozjechać się z innym trybem na złączeniu.
   *
   * `yaw` jest stały i równy kursowi PŁASZCZYZNY orbity: pętla idzie wzdłuż
   * Centreline, a nie wzdłuż osi Z, więc bez tego ciało obracałoby się
   * w płaszczyźnie przekręconej o te 15 stopni względem toru lotu.
   *
   * Start bierzemy z pozycji, nie z zera: pętla zaczyna się tam, gdzie flyer
   * naprawdę jest ułożony, i wraca do tego samego po okrążeniu.
   */
  const planeYaw = wrap(90 - (azimuth * 180) / Math.PI);
  const startPitch = pose?.body?.pitch ?? 90;

  const build = (ry) =>
    defineClip({
      id: 'orbita-pionowa',
      label: lead === 'feet' ? 'Reverse Eagle' : 'Eagle',
      closed: true,
      facing,
      keys: Array.from({ length: n }, (_, i) => {
        const angle = way * (i / n) * Math.PI * 2;
        const along = Math.cos(angle) * rx;
        return {
          t: (i / n) * period,
          at: clampToChamber(
            {
              x: Math.cos(azimuth) * along,
              y: centre + Math.sin(angle) * ry,
              z: Math.sin(azimuth) * along,
            },
            limit
          ),
          body: { pitch: wrap(startPitch + way * (i / n) * 360), yaw: planeYaw, roll: 0 },
        };
      }),
    });

  /*
   * Zacisk dotyczy KLATEK, nie toru: krzywa Catmull-Rom przechodzi przez punkty
   * kontrolne, ale między nimi wybrzusza się na zewnątrz (weryfikator mierzy do
   * 294 mm na ciasnych zawrotach). Przy pętli rozciągniętej na całą wysokość to
   * wybrzuszenie na dole idzie PRZEZ SIATKĘ — a flyer nie ma prawa jej przeciąć.
   *
   * Dlatego po zbudowaniu próbkujemy tor i ściągamy półoś pionową o tyle, ile
   * naprawdę wystaje. Trzy podejścia: pierwsze zbiera gros, kolejne domykają
   * resztkę, bo zmiana kształtu nieznacznie zmienia samo wybrzuszenie.
   *
   * ponytail: pomiar zamiast rozwiązania wypukłości Catmull-Roma wprost. Liczy
   * się raz na wstawienie wzorca, nie na klatkę renderowania.
   */
  const lowestOn = (clip) => {
    let lowest = Infinity;
    for (let i = 0; i <= 240; i += 1) {
      lowest = Math.min(lowest, positionAt(clip, (i / 240) * clipDuration(clip)).y);
    }
    return lowest;
  };

  let ry = ryRoom;
  let clip = build(ry);
  for (let pass = 0; pass < 3; pass += 1) {
    const dip = limit.minY - lowestOn(clip);
    if (dip <= 1e-4) break;
    ry = Math.max(0, ry - dip);
    clip = build(ry);
  }
  return clip;
}

/** Osie przemieszczania — nazwy z taksonomii IBA, nie z geometrii. */
export const LINE_AXES = {
  forward: { label: 'Przód / tył', vector: [0, 0, 1] },
  side: { label: 'Side slide', vector: [1, 0, 0] },
  vertical: { label: 'Góra / dół', vector: [0, 1, 0] },
};

/**
 * Linia tam i z powrotem — Forward & Backward, Side Slide, Up & Down.
 *
 * Klatki rozstawione PO SINUSIE, nie równomiernie. Zagęszczenie przy krańcach
 * odtwarza zwolnienie na zawrocie bez żadnej dodatkowej maszynerii do
 * wygładzania — dokładnie tak zachowywał się `travel.js`, gdzie wychylenie było
 * sinusem czasu. Tam i z powrotem to z definicji pętla.
 */
export function line({
  axis = 'forward',
  span = Infinity,
  height = FLIGHT_ALTITUDE,
  period = 4,
  facing = 'fixed',
  keys = KEYS_PER_LINE,
  limit = FLIGHT_LIMIT,
  pose = null,
} = {}) {
  const n = atLeastLoop(keys);
  const spec = LINE_AXES[axis] ?? LINE_AXES.forward;
  const [ux, uy, uz] = spec.vector;

  // Zasięg przycięty do tego, co komora daje NA TEJ OSI. Bez tego pionowa linia
  // o zasięgu 0,8 m z wysokości 1,5 m obcina się na dole o zacisk, klatki piętrzą
  // się w jednym punkcie i zwolnienie na zawrocie znika akurat u dołu.
  const room = uy
    ? Math.min(height - limit.minY, limit.maxY - height)
    : radiusForFacing(limit, pose, facing);
  const reach = Math.min(span, room);

  return defineClip({
    id: `linia-${axis}`,
    label: spec.label,
    closed: true,
    facing,
    keys: Array.from({ length: n }, (_, i) => {
      const phase = (i / n) * Math.PI * 2;
      const d = Math.sin(phase) * reach;
      return {
        t: (i / n) * period,
        at: clampToChamber({ x: ux * d, y: height + uy * d, z: uz * d }, limit),
      };
    }),
  });
}

/**
 * Turn — obrót wokół własnej osi bez przemieszczania (Belly Fly Turns,
 * Milestone 1).
 *
 * Jedyna figura z Poziomu 1, która nie zmienia pozycji: klatki stoją w jednym
 * punkcie, kręci się sam zwrot. Krzywa się wtedy nie tworzy (`clipCurve`
 * zwraca `null`), a obrót idzie po klatkach jako `body.yaw`.
 */
export function turn({
  at = { x: 0, y: FLIGHT_ALTITUDE, z: 0 },
  period = 4,
  direction = 'ccw',
  steps = 4,
  keys = null,
  limit = FLIGHT_LIMIT,
} = {}) {
  // Turn liczy kroki obrotu, nie punkty toru — ale suwak w panelu jest jeden,
  // więc przyjmuje tę samą nazwę opcji.
  const count = atLeastLoop(keys ?? steps);
  const way = spin(direction);
  const place = clampToChamber(at, limit);

  return defineClip({
    id: 'turn',
    label: 'Turn w miejscu',
    closed: true,
    facing: 'fixed',
    keys: Array.from({ length: count }, (_, i) => ({
      t: (i / count) * period,
      at: { ...place },
      // Sam `yaw`: pochylenie i przechył bierze pozycja, turn obraca wyłącznie
      // wokół pionu. Kąt jest daną, nie regułą — widać go w suwaku klatki.
      body: { yaw: wrap(way * (i / count) * 360) },
    })),
  });
}

/**
 * Lista wzorców do panelu — jedyne źródło etykiet i parametrów.
 *
 * Wcześniej ta lista istniała dwa razy: tutaj bez parametrów i w `App.jsx`
 * z parametrami, a etykiety linii dublowały jeszcze `LINE_AXES`. Ta sama nazwa
 * mogła się więc rozjechać w trzech miejscach, a wersja w `patterns.js` była
 * martwa — nikt jej nie importował.
 */
export const PATTERNS = [
  { id: 'carve', label: 'Carving', make: carve, options: { facing: 'inface' } },
  { id: 'eagle', label: 'Eagle', make: verticalOrbit, options: { lead: 'head' } },
  {
    id: 'reverse-eagle',
    label: 'Reverse Eagle',
    make: verticalOrbit,
    options: { lead: 'feet' },
  },
  ...Object.entries(LINE_AXES).map(([axis, spec]) => ({
    id: `line-${axis}`,
    label: spec.label,
    make: line,
    options: { axis },
  })),
  { id: 'turn', label: 'Turn w miejscu', make: turn, options: {} },
];
