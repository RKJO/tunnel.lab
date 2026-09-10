import { defineClip, clampToChamber, radiusForFacing, FLIGHT_LIMIT } from './clip.js';
import { COMPETITION, FLIGHT_ALTITUDE } from '../scene/dimensions.js';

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
 * Klatek na pełny obrót. Zmierzone odchyłki od okręgu: 8 -> 8,5 mm,
 * 12 -> 1,7 mm, 16 -> 0,55 mm, 24 -> 0,11 mm. 12 daje zapas rzędu wielkości
 * pod próg 1 cm i zostaje listą, którą da się poprawiać ręcznie.
 */
const KEYS_PER_TURN = 12;

/** Ile klatek na pełny cykl linii — tam i z powrotem. */
const KEYS_PER_LINE = 12;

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
  limit = FLIGHT_LIMIT,
  pose = null,
} = {}) {
  const r = Math.min(radius, radiusForFacing(limit, pose, facing));
  const way = spin(direction);

  return defineClip({
    id: 'carving',
    name: `Carving ${facing === 'inface' ? 'in face' : facing === 'outface' ? 'out face' : ''}`.trim(),
    closed: true,
    facing,
    keys: Array.from({ length: KEYS_PER_TURN }, (_, i) => {
      const angle = way * (i / KEYS_PER_TURN) * Math.PI * 2;
      return {
        t: (i / KEYS_PER_TURN) * period,
        at: clampToChamber({ x: Math.cos(angle) * r, y: height, z: Math.sin(angle) * r }, limit),
      };
    }),
  });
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
  centreHeight = COMPETITION.ring.height,
  period = 4,
  lead = 'head',
  facing = 'tangent',
  limit = FLIGHT_LIMIT,
  pose = null,
} = {}) {
  // Orbita pionowa jest ograniczona z trzech stron naraz: szybą w poziomie,
  // siatką od dołu i sufitem lotu od góry. Bierzemy najciaśniejszą.
  const room = Math.min(
    radiusForFacing(limit, pose, facing),
    centreHeight - limit.minY,
    limit.maxY - centreHeight
  );
  const r = Math.min(radius, room);
  const azimuth = COMPETITION.centrelineAngle;
  const way = lead === 'feet' ? -1 : 1;

  return defineClip({
    id: 'orbita-pionowa',
    name: lead === 'feet' ? 'Reverse Eagle' : 'Eagle',
    closed: true,
    facing,
    keys: Array.from({ length: KEYS_PER_TURN }, (_, i) => {
      const angle = way * (i / KEYS_PER_TURN) * Math.PI * 2;
      const along = Math.cos(angle) * r;
      return {
        t: (i / KEYS_PER_TURN) * period,
        at: clampToChamber(
          {
            x: Math.cos(azimuth) * along,
            y: centreHeight + Math.sin(angle) * r,
            z: Math.sin(azimuth) * along,
          },
          limit
        ),
      };
    }),
  });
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
  limit = FLIGHT_LIMIT,
  pose = null,
} = {}) {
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
    name: spec.label,
    closed: true,
    facing,
    keys: Array.from({ length: KEYS_PER_LINE }, (_, i) => {
      const phase = (i / KEYS_PER_LINE) * Math.PI * 2;
      const d = Math.sin(phase) * reach;
      return {
        t: (i / KEYS_PER_LINE) * period,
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
 * zwraca `null`), a `heading` idzie po klatkach.
 */
export function turn({
  at = { x: 0, y: FLIGHT_ALTITUDE, z: 0 },
  period = 4,
  direction = 'ccw',
  steps = 4,
  limit = FLIGHT_LIMIT,
} = {}) {
  const way = spin(direction);
  const place = clampToChamber(at, limit);

  return defineClip({
    id: 'turn',
    name: 'Turn w miejscu',
    closed: true,
    facing: 'fixed',
    keys: Array.from({ length: steps }, (_, i) => ({
      t: (i / steps) * period,
      at: { ...place },
      heading: way * (i / steps) * 360,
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
