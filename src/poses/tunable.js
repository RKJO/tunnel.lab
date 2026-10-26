import { JOINT_GROUPS, DEFAULT_JOINTS, isSided } from './joints.js';

/**
 * Parametry pozy dostępne do strojenia na żywo.
 *
 * Sens tego pliku: dokładność pozycji zna instruktor, nie kod. Zamiast zgadywać
 * kąty w plikach, ustawia się je suwakami na modelu i dopiero wynik trafia do
 * `poses/<kategoria>/`. Etykiety są w języku briefingu, nie w nazwach stawów.
 *
 * Zakresy są celowo szersze niż anatomia — lepiej pozwolić przesadzić i
 * zobaczyć, gdzie jest granica, niż odciąć poprawną wartość.
 */

/** Etykieta, zakres i podpowiedź dla każdego kąta z joints.js. */
const META = {
  /*
   * Trzy niezależne kręgi zamiast jednej wspólnej grupy (patrz joints.js) —
   * dolny to efekt przodo-/tyłopochylenia miednicy, górny to klatka piersiowa.
   * Zakresy pełne (jak dawny wspólny "Łuk pleców") — węższe, wagą-skalowane
   * zakresy były tylko pierwszą (nietrafioną) próbą naprawy testu dźwigni;
   * prawdziwą przyczyną było ucinanie łańcucha w solverze na granicy grupy
   * (aim.js/chainFor), naprawione tam, więc pełny zakres jest już bezpieczny.
   */
  'spineLower.arch': [
    'Dół pleców: łuk (miednica)',
    -40,
    70,
    'dodatnie = tyłopochylenie miednicy, ujemne = przodopochylenie',
  ],
  'spineLower.sideBend': ['Dół pleców: skłon w bok', -40, 40],
  'spineLower.twist': ['Dół pleców: skręt', -45, 45],

  'spineMid.arch': ['Środek pleców: łuk', -40, 70],
  'spineMid.sideBend': ['Środek pleców: skłon w bok', -40, 40],
  'spineMid.twist': ['Środek pleców: skręt', -45, 45],

  'spineUpper.arch': ['Góra pleców: łuk (klatka)', -40, 70, 'dodatnie = wypięta klatka piersiowa'],
  'spineUpper.sideBend': ['Góra pleców: skłon w bok', -40, 40],
  'spineUpper.twist': ['Góra pleców: skręt', -45, 45],

  /*
   * Piąty element: pasma normy `{ norm, athl }` — zakres ogółu ludzi i zakres wysportowanego flyera
   * (plan „nowe sterowanie ciałem”, tabela „Zakresy stawów ze źródłami”: AAOS/Soucie 2011, Roaas 1982,
   * Wolan-Nieroda 2020, Oyama 2010, Wilk; miękki limit z górnej części normy). Pasma tylko pokazują —
   * `min`/`max` dalej są twardym zakresem suwaka i nic nie jest obcinane; pasmo szersze niż suwak
   * po prostu kończy się na jego brzegu. Gdzie źródło podaje kierunki (zgięcie/wyprost), a znak naszego
   * kąta nie jest oczywisty z modelu, pasmo jest symetryczne — do sprawdzenia na modelu.
   */
  'head.pitch': ['Głowa: góra-dół', -60, 100, 'wyżej = patrzysz dalej przed siebie', { norm: [-60, 90], athl: [-75, 100] }],
  'head.turn': ['Głowa: na boki', -80, 80, undefined, { norm: [-80, 80], athl: [-90, 90] }],
  'head.tilt': ['Głowa: przechylenie', -40, 40, undefined, { norm: [-50, 50], athl: [-60, 60] }],

  'clavicle.lift': ['Barki: góra-dół', -20, 40, 'ściągnięte czy podniesione łopatki', { norm: [-15, 45], athl: [-15, 50] }],
  'clavicle.forward': ['Barki: przód-tył', -30, 30, undefined, { norm: [-20, 20], athl: [-30, 30] }],

  'shoulder.abduct': ['Ramiona w bok', 0, 180, undefined, { norm: [0, 170], athl: [0, 180] }],
  'shoulder.forward': [
    'Ramiona w przód',
    -120,
    120,
    'przesuwa rozłożone ramiona do przodu i do tyłu',
    { norm: [-45, 130], athl: [-60, 150] },
  ],
  'shoulder.twist': ['Ramiona: skręt', -90, 90, 'w którą stronę patrzy łokieć', { norm: [-80, 80], athl: [-90, 90] }],

  'elbow.bend': ['Łokcie', -20, 150, undefined, { norm: [-5, 150], athl: [-15, 160] }],

  'wrist.bend': ['Nadgarstki: góra-dół', -80, 80, undefined, { norm: [-80, 80], athl: [-90, 90] }],
  'wrist.deviate': ['Nadgarstki: na boki', -40, 40, undefined, { norm: [-35, 35], athl: [-45, 45] }],
  'wrist.twist': ['Nadgarstki: skręt', -90, 90, undefined, { norm: [-90, 90], athl: [-100, 100] }],

  'pelvis.tuck': [
    'Miednica: podwinięcie',
    -40,
    40,
    'dodatnie = ogon pod siebie; nogi idą z miednicą, tułów zostaje',
    { norm: [-15, 15], athl: [-20, 20] },
  ],
  'pelvis.hike': [
    'Miednica: unoszenie biodra',
    -30,
    30,
    'dodatnie = prawe biodro w górę; nogi idą z miednicą',
    { norm: [-15, 15], athl: [-25, 25] },
  ],
  // Skrętu miednicy względem klatki nie ma w tabelach — szacunek (lędźwie + biodra).
  'pelvis.spin': ['Miednica: skręt', -60, 60, 'dodatnie = w lewo; nogi idą z miednicą, klatka zostaje', { norm: [-40, 40], athl: [-55, 55] }],

  'hip.spread': ['Rozstaw nóg', -20, 90, 'działa, gdy nogi są w dół: belly, back, head-down', { norm: [-30, 45], athl: [-40, 90] }],
  // Zgięcie liczone z kolanem zgiętym (sit): 120–135 / 150; wyprost 10–30 / 30–45.
  'hip.extend': ['Nogi: przód-tył', -120, 70, 'dodatnie = nogi do tyłu', { norm: [-120, 30], athl: [-150, 45] }],
  'hip.rotate': ['Nogi: skręt', -60, 60, 'w sit-fly to jest rozstawianie kolan', { norm: [-45, 45], athl: [-60, 60] }],

  'knee.bend': ['Kolana', 0, 150, undefined, { norm: [-5, 145], athl: [-15, 160] }],

  'ankle.point': ['Stopy: palce', -40, 60, 'dodatnie = palce wyciągnięte', { norm: [-20, 55], athl: [-30, 80] }],
  'ankle.roll': ['Stopy: na boki', -30, 30, undefined, { norm: [-28, 28], athl: [-45, 45] }],
};

/*
 * Kręgi NIE mają pasm: literatura podaje zakres całego odcinka Th-L, nie jednego kręgu, i te liczby
 * niosą synergie tułowia (`norm`/`athl` w `synergies.js`). Dzielenie ich wagą synergii flagowało
 * zwykły belly (klatka +5°) jako „ponad normą” — fałszywy alarm.
 */

/*
 * Orientacja całej sylwetki — nie staw, więc opisana osobno.
 *
 * Trzy niezależne osie, każda pełne ±180: ciało ma dać się obrócić w każdą stronę,
 * a nie tylko przełączyć między czterema pozycjami bazowymi. Obrót zachodzi wokół
 * MIEDNICY — `pelvis` ma `parent: null, offset: [0,0,0]` (poses/joints.js:159),
 * więc korzeń rigu, na którym siedzi ten kwaternion, leży dokładnie w niej.
 *
 * Litera osi w nazwie jest celowa: przy trzech obrotach same polskie nazwy
 * ("przechył", "obrót") zlewają się ze sobą, a X/Y/Z rozstrzyga bez zgadywania.
 *
 * `axis` i `color` wiążą suwak z osią rysowaną w scenie (`BodyAxes`): ta sama litera i ten sam kolor
 * przy suwaku i na osi. Kolory z palety torów (`FLYER_COLORS`), w zwyczajowym porządku X-Y-Z = R-G-B.
 */
export const BODY_PART = 'Ciało';

export const BODY_TUNABLE = [
  {
    path: 'body.pitch',
    axis: 'x',
    // Trzy osie Ciała w JEDNYM rzędzie, każda we własnej kolumnie (właściciel 14.10).
    col: 'Oś X',
    color: '#EF3B24',
    label: 'Pochylenie przód-tył (X)',
    min: -180,
    max: 180,
    hint: '0 sit · 90 belly · 180 head-down · -90 back',
  },
  {
    path: 'body.yaw',
    axis: 'y',
    col: 'Oś Y',
    color: '#35d07f',
    label: 'Obrót lewo-prawo (Y)',
    min: -180,
    max: 180,
    // Kąty składają się jako Euler XYZ, więc oś ŚRODKOWA jest tą, na której
    // wypada osobliwość. Zmierzone: przy yaw=90 obrót o 30 st. w pitch i o 30 st.
    // w roll dają ten sam kwaternion. Każda orientacja jest osiągalna, ale w tym
    // jednym ustawieniu dwa suwaki robią to samo — lepiej, żeby to tu pisało.
    hint: 'przy dokładnie ±90 pochylenie i przechył pokrywają się',
  },
  { path: 'body.roll', axis: 'z', col: 'Oś Z', color: '#3b82f6', label: 'Przechył na boki (Z)', min: -180, max: 180 },
];

/**
 * Sekcje panelu. Kolejność jest kolejnością czytania ciała: środek -> kończyny.
 *
 * „Ciało" to ułożenie pozycji (`body`: belly, back, sit, head-down), pełne ±180
 * na każdej osi. Kurs w tunelu jest daną waypointu toru i ma swój suwak przy
 * waypoincie. Z miednicy są tylko kąty lokalne (`local` w joints.js: podwinięcie, unoszenie biodra,
 * skręt — ruszają nogi, tułów zostaje): pozostałe jej kąty obracają całą sylwetkę — ten sam
 * obrót co „Ciało", tylko drugim zapisem. Wpis
 * `grupa.kąt` wystawia jeden kąt grupy zamiast wszystkich.
 */
const SECTIONS = [
  [BODY_PART, ['body']],
  /*
   * Układ partii z 2026-10-13 (właściciel): Ciało, Tors, Głowa i ramiona, Biodra i nogi — każda mieści
   * się w czterech kolumnach suwaków, więc nic nie jest zwinięte. Plecy: łuk, skręty, skłony — oś po osi,
   * kręgi góra → środek → dół, żeby jedną osią dało się poruszyć trzy kręgi pod rząd. Głowa: góra-dół,
   * na boki, przechylenie (w `joints.js` kąty głowy idą pitch, tilt, turn — kolejność wyświetlania
   * jest tylko tutaj). To kolejność i podział na kolumny; kąty, zakresy i uchwyty w scenie bez zmian.
   */
  [
    'Tors',
    [
      'spineUpper.arch',
      'spineMid.arch',
      'spineLower.arch',
      'spineUpper.twist',
      'spineMid.twist',
      'spineLower.twist',
      'spineUpper.sideBend',
      'spineMid.sideBend',
      'spineLower.sideBend',
    ],
  ],
  ['Głowa i ramiona', ['head.pitch', 'head.turn', 'head.tilt', 'clavicle', 'elbow', 'shoulder', 'wrist']],
  ['Biodra i nogi', ['pelvis.tuck', 'pelvis.hike', 'pelvis.spin', 'hip', 'knee', 'ankle']],
];

/*
 * Nagłówek kolumny suwaków w pasku edycji (partia = rząd kolumn). Plecy dzielimy po osi, nie po
 * kręgu — łuk trzech kręgów w jednej kolumnie — a resztę po stawie; barki z łokciami dzielą kolumnę,
 * żeby „Głowa i ramiona" miała cztery kolumny po trzy suwaki.
 */
const SPINE_AXIS = { arch: 'Łuk pleców', twist: 'Skręty pleców', sideBend: 'Skłony w bok' };
const COLUMN = {
  head: 'Głowa',
  clavicle: 'Barki i łokcie',
  elbow: 'Barki i łokcie',
  shoulder: 'Ramiona',
  wrist: 'Nadgarstki',
  pelvis: 'Miednica',
  hip: 'Biodra',
  knee: 'Kolana',
  ankle: 'Stopy',
};
const columnOf = (group, angle) => (group.startsWith('spine') ? SPINE_AXIS[angle] : COLUMN[group]);

function anglesOf(entry) {
  const [group, only] = entry.split('.');
  return JOINT_GROUPS[group].rot.filter(([angle]) => !only || angle === only).map(([angle]) => {
    const [label, min, max, hint, bands] = META[`${group}.${angle}`] ?? [`${group}.${angle}`, -90, 90];
    const { norm, athl } = bands ?? {};
    return {
      path: `joints.${group}.${angle}`,
      group,
      angle,
      label,
      min,
      max,
      hint,
      norm,
      athl,
      sided: isSided(group),
      col: columnOf(group, angle),
    };
  });
}

export const TUNABLE_GROUPS = SECTIONS.map(([label, groups]) => ({
  label,
  controls: groups.flatMap((group) => (group === 'body' ? BODY_TUNABLE : anglesOf(group))),
}));

/** Płaska lista wszystkich kontrolek — dla testu dźwigni w weryfikatorze. */
export const TUNABLE = TUNABLE_GROUPS.flatMap((s) => s.controls);

/* --- odczyt i zapis --- */

function getAt(obj, path) {
  return path.split('.').reduce((o, k) => o?.[k], obj);
}

/**
 * Wartość kąta widziana przez daną stronę ciała: nadpisanie strony, potem
 * wspólna baza, potem domyślne zero.
 */
export function readAngle(pose, control, side = null) {
  if (!control.group) return getAt(pose, control.path) ?? 0;
  const { group, angle } = control;
  const j = pose.joints ?? {};
  if (side && j[side]?.[group]?.[angle] !== undefined) return j[side][group][angle];
  return j[group]?.[angle] ?? DEFAULT_JOINTS[group][angle] ?? 0;
}

/** Czy strony rozjeżdżają się na tym kącie — panel pokazuje wtedy obie wartości. */
export function sidesDiffer(pose, control) {
  if (!control.sided) return false;
  return readAngle(pose, control, 'left') !== readAngle(pose, control, 'right');
}

/**
 * Nadpisania są fragmentem pozy (`{ body, joints }`), a nie mapą ścieżek.
 * Dzięki temu da się wyrazić "lewa ręka inaczej niż prawa" — a to jest warunek
 * turnów i side slide'u.
 */
export function setAngle(overrides, control, side, value) {
  const next = clone(overrides);

  if (!control.group) {
    next.body = { ...(next.body ?? {}), [control.path.split('.')[1]]: value };
    return next;
  }

  const { group, angle } = control;
  next.joints ??= {};

  if (side) {
    next.joints[side] = { ...(next.joints[side] ?? {}) };
    next.joints[side][group] = { ...(next.joints[side][group] ?? {}), [angle]: value };
  } else {
    next.joints[group] = { ...(next.joints[group] ?? {}), [angle]: value };
  }

  return next;
}

/**
 * Cały komplet kątów jednego stawu naraz — tak zapisuje wynik chwytania
 * kończyny w scenie, bo solver rusza dwoma albo trzema kątami jednocześnie.
 */
export function setGroupAngles(overrides, group, side, angles) {
  const next = clone(overrides);
  next.joints ??= {};

  if (side) {
    next.joints[side] = { ...(next.joints[side] ?? {}) };
    next.joints[side][group] = { ...(next.joints[side][group] ?? {}), ...angles };
  } else {
    next.joints[group] = { ...(next.joints[group] ?? {}), ...angles };
  }

  return next;
}

/**
 * Ruch "obie strony razem": ta sama zmiana trafia do wspólnej bazy i do każdej
 * strony, która ma własną wartość. Różnica między stronami zostaje — ułożenie
 * robione osobno nie ginie po włączeniu blokady.
 *
 * Zmiana liczy się od `side`, czyli strony chwyconej w scenie. Suwak strony nie
 * ma i pokazuje lewą, więc liczy od lewej. Stare kąty idą z `pose` (poza już
 * z nałożonym `overrides`), a nie z `overrides`: dwa zdarzenia suwaka przed
 * re-renderem liczą od tej samej migawki i nie doliczają zmiany dwa razy.
 *
 * Zakres zatrzymuje stronę, która w niego trafia. Sama wartość docelowa nie
 * jest przycinana — uchwyt w scenie bywa poza zakresem suwaka i nie może
 * odjechać od kursora tylko dlatego, że strony się różnią.
 */
export function shiftGroupAngles(pose, overrides, group, side, angles) {
  const next = clone(overrides);
  next.joints ??= {};

  for (const [angle, value] of Object.entries(angles)) {
    const control = TUNABLE.find((c) => c.group === group && c.angle === angle);
    const delta = value - readAngle(pose, control, side ?? 'left');
    const lo = Math.min(control.min, value);
    const hi = Math.max(control.max, value);
    const shifted = (v) => Math.min(hi, Math.max(lo, v + delta));

    next.joints[group] = { ...(next.joints[group] ?? {}), [angle]: shifted(readAngle(pose, control)) };

    for (const s of ['left', 'right']) {
      const own = pose.joints?.[s]?.[group]?.[angle];
      if (own === undefined) continue;
      next.joints[s] = { ...(next.joints[s] ?? {}) };
      next.joints[s][group] = { ...(next.joints[s][group] ?? {}), [angle]: shifted(own) };
    }
  }

  return next;
}

/**
 * "Wyrównaj strony": strony przestają istnieć, a wspólną wartością zostaje lewa.
 *
 * Już nie przy włączaniu blokady — tam gubiło ułożenie robione osobno. Blokada
 * rusza teraz stronami przez `shiftGroupAngles`, więc wspólny suwak nie ma
 * wartości, której nie widać.
 */
export function collapseSides(pose, overrides) {
  const next = clone(overrides);
  next.joints ??= {};

  for (const control of TUNABLE) {
    if (!control.sided) continue;
    const { group, angle } = control;
    const value = readAngle(pose, control, 'left');
    next.joints[group] = { ...(next.joints[group] ?? {}), [angle]: value };
  }

  next.joints.left = null;
  next.joints.right = null;
  return next;
}

/** Kopia `pose` z nałożonym fragmentem. Nie mutuje wejścia. */
export function applyOverrides(pose, overrides) {
  if (!overrides || Object.keys(overrides).length === 0) return pose;

  return {
    ...pose,
    body: { ...pose.body, ...overrides.body },
    joints: mergeJoints(pose.joints ?? {}, overrides.joints ?? {}),
  };
}

/** `null` po stronie nadpisania kasuje gałąź — tak działa zdejmowanie asymetrii. */
function mergeJoints(base, over) {
  const out = { ...base };
  for (const [group, angles] of Object.entries(over)) {
    if (angles === null) {
      delete out[group];
      continue;
    }
    out[group] =
      group === 'left' || group === 'right'
        ? mergeJoints(out[group] ?? {}, angles)
        : { ...(out[group] ?? {}), ...angles };
  }
  return out;
}

function clone(o) {
  return JSON.parse(JSON.stringify(o ?? {}));
}

/* --- eksport --- */

/**
 * Zrzut pozy jako fragment pliku. Generowany ze schematu, nie z ręcznej listy
 * pól — inaczej nowy staw po cichu nie trafiałby do eksportu.
 *
 * Zera pomijamy: plik pozycji ma się czytać jak notatka z briefingu, a nie jak
 * zrzut 27 parametrów, z których większość jest nieużywana.
 */
export function poseToSource(pose) {
  const n = (v) => Math.round(v * 10) / 10;
  const lines = [
    `  body: { pitch: ${n(pose.body.pitch)}, roll: ${n(pose.body.roll)}, yaw: ${n(pose.body.yaw)} },`,
    '',
    '  joints: {',
  ];

  lines.push(...groupLines(pose.joints ?? {}, '    '));

  for (const side of ['left', 'right']) {
    const inner = groupLines(pose.joints?.[side] ?? {}, '      ');
    if (inner.length === 0) continue;
    lines.push(`    ${side}: {`, ...inner, '    },');
  }

  lines.push('  },');
  return lines.join('\n');
}

function groupLines(joints, indent) {
  const n = (v) => Math.round(v * 10) / 10;
  const out = [];

  for (const group of Object.keys(JOINT_GROUPS)) {
    const angles = joints[group];
    if (!angles) continue;
    const set = Object.entries(angles).filter(([, v]) => Math.round(v * 10) !== 0);
    if (set.length === 0) continue;
    out.push(`${indent}${group}: { ${set.map(([k, v]) => `${k}: ${n(v)}`).join(', ')} },`);
  }

  return out;
}
